/**
 * 垂直切片主程式：入口 → 選父母（F-2）→ 配對預覽 → 一胎（F-5）→ 單隻小貓（Rive）→ 命名 → Home（養成流程與手機共用）→ 重置。
 * 流程狀態只透過 `@shinuan/adoption-flow` 派發（核心單一真相）；UI 不計算遺傳、不重抽 seed。
 * #212 PR-3：資料來源改為 live（CORE-SIM），R1 每日 3 胎／待領養胎／測試工具由 `view-model/r1.ts` 的提交佇列串接，
 * 一律「先存檔、再生效」，存檔進行中停用操作（AC-19）。
 */
import {
  commitFlowResult,
  createInitialFlowState,
  getSelectableParentPairs,
  resolveHubEntryState,
  type AdoptionSessionStore,
  type ClockSample,
  type FlowAction,
  type FlowState,
  type LiveAdoptionDataSource,
} from '@shinuan/adoption-flow';
import {
  DEFAULT_HOME_TOY,
  HOME_RESET_LABEL,
  FUTURE_SAVE_NOTICE,
  createCatDiary,
  createHomeGuideSeen,
  createHomeController,
  isToyInUse,
  NO_AFFORDANCES,
  createCatPosition,
  homeDragTarget,
  createPetCareHost,
  type AdoptedSaveLoad,
  type HomeCareView,
  type HomeController,
  type HomeState,
  type HomeToyId,
  type NeedsAndCoins,
} from '@shinuan/pet-session';
import { normalizeBodyLevel } from '@shinuan/cat-compositor';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { releaseComposeCaches } from './compositing/compose-service';
import { createWebEarlyStage } from './compositing/early-stage';
import type { BodyLevel } from './compositing/kitten-compositor';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { CorruptRecordNotice, AdoptedCard, TestModeBanner, ResetConfirmDialog, TestToolsSection } from './components/r1-ui';
import { Button, ErrorBanner, PageActions, TopBar } from './components/ui';
import { withCatRoomMock } from './debug/cat-room-mock';
import { withEasterEggMock } from './debug/litter-egg-mock';
import { VS_DEBUG, logGameSession, notifyDebug } from './debug/vs-debug';
import { createWebAudio } from './platform/audio';
import { startWebAudio } from './platform/audio-player';
import { createPageAppState } from './platform/page-app-state';
import { sessionHost, sessionLifecycle } from './platform/session-host';
import { createBrowserExternalSave, toAsyncStorage } from './platform/session-store';
import type { HomeStageHandle } from './rive-stage/RiveStage';
import { HubScreen } from './screens/hub';
import { BirthTransition, LeaveKittenImage, LitterRoomScreen, NamingModal } from './screens/litter-room';
import { HomeAudioSwitches } from './screens/home-audio';
import { HomeDiary } from './screens/home-diary';
import { HomeGuide } from './screens/home-guide';
import { HomeScreen, PlaceholderScreen } from './screens/screens';
import {
  abandonPendingLitter,
  buildLeaveDialog,
  clearAllPersisted,
  hasPendingLitter,
  lastParentsActions,
  saveLastParents,
  type KeyValueStorage,
  type LastParents,
  type PersistedUx,
} from './view-model/adoption-ux';
import { SCREEN_TITLES, flowErrorText, screenOf, type UiRoute } from './view-model/flow';
import { swapParentsActions } from './view-model/hub';
import {
  FIXTURE_SEED_OPTIONS,
  createFlowDriver,
  statusOf,
  type LiveSeedProvider,
} from './view-model/r1';
import { resumeActions } from './view-model/resume';
import { pairClass } from './view-model/ui-tokens';

interface AppProps {
  readonly source: LiveAdoptionDataSource;
  readonly initialFlow: FlowState;
  readonly store: AdoptionSessionStore;
  readonly seedProvider: LiveSeedProvider;
  readonly sampleClock: () => ClockSample;
  readonly testToolsAllowed: boolean;
  /** 開發版遇到損壞紀錄時的 reason（顯示錯誤並可清除）；其他情況為 `null`。 */
  readonly corruptReason: string | null;
  /** 啟動寫入失敗等開機錯誤文字。 */
  readonly initialError: string | null;
  /** 注入式鍵值儲存（上次父母、已領養貓）。 */
  readonly kv: KeyValueStorage;
  /** 啟動時讀到的上次父母與已領養貓（已領養貓的還原在 main 完成）。 */
  readonly persisted: PersistedUx;
  /** 啟動時的已領養存檔讀取結果（ok 時帶 GameState）與當時的時鐘樣本。 */
  readonly save: AdoptedSaveLoad;
  readonly bootClock: ClockSample;
}

const INITIAL_HOME: HomeState = { coreAnimIndex: 0, isSleeping: false, feedback: null };
const NOTICE_CLEAR_MS = 4000;

type ConfirmKind = 'clear' | 'reset' | 'leave-chosen' | 'leave-abandon' | null;

/** VFX-03 誕生過場時長：一般 1.2 秒；prefers-reduced-motion 或測試工具開啟時縮短（保留可觀測）。 */
function introDurationMs(testToolsAllowed: boolean): number {
  const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reduced || testToolsAllowed ? 350 : 1200;
}

/** fieldset 以 inline style 去除預設外觀（`app.css` 不在本單授權範圍）。 */
const BUSY_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minWidth: 0, display: 'contents' } as const;

export function App({ source, initialFlow, store, seedProvider, sampleClock, testToolsAllowed, corruptReason, initialError, kv, persisted, save, bootClock }: AppProps): React.JSX.Element {
  // 啟動分流（#254）：不再有「開始領養」入口頁；未領養→拾起你我緣分，已領養→貓咪首頁，待領養胎→育兒房。
  const [route, setRoute] = useState<UiRoute>('FLOW');
  const [toy, setToy] = useState<HomeToyId>(DEFAULT_HOME_TOY);
  /** 剛領養完成，正在顯示「愛你，喵定了！」。 */
  const [adoptedCard, setAdoptedCard] = useState(false);
  /** 新手引導：PENDING＝剛命名完成，正在確認是否看過。 */
  const [guide, setGuide] = useState<'PENDING' | 'OPEN' | null>(null);
  /** 目前貓家的舞台已就緒或載入失敗。 */
  const [catSettled, setCatSettled] = useState(false);
  const [returnRoute, setReturnRoute] = useState<UiRoute>('FLOW');
  const pickedRef = useRef<string | null>(null);
  const lastParentsRef = useRef<LastParents | null>(persisted.lastParents);
  const startedRef = useRef(false);
  const resettingRef = useRef(false);
  const [flow, setFlow] = useState<FlowState>(initialFlow);
  const flowRef = useRef<FlowState>(initialFlow);
  const [error, setError] = useState<string | null>(initialError);
  const [picking, setPicking] = useState<'father' | 'mother' | null>(null);
  const [seed, setSeed] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [intro, setIntro] = useState(false);
  const [corrupt, setCorrupt] = useState<string | null>(corruptReason);
  const [home, setHome] = useState<HomeState>(INITIAL_HOME);
  const [needs, setNeeds] = useState<NeedsAndCoins | null>(null);
  /** 目前這隻貓的體型等級；換成另一隻貓時不沿用。 */
  const [fatness, setFatness] = useState<{ readonly petId: string; readonly level: BodyLevel } | null>(() =>
    save.kind === 'ok' ? { petId: save.gameState.pet.id, level: normalizeBodyLevel(save.gameState.pet.body?.level) } : null,
  );
  const [care, setCare] = useState<HomeCareView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [futureLocked, setFutureLocked] = useState(save.kind === 'future');
  const stageRef = useRef<HomeStageHandle>(null);
  /** 側走（#292）：由舞台回報目前是否有完整側面圖；false 時照正面方式走路。 */
  const sideReadyRef = useRef(false);
  const homeRef = useRef<HomeController | null>(null);
  const catPosition = useMemo(() => createCatPosition(), []);
  const bootSaveRef = useRef<AdoptedSaveLoad | null>(save);
  const prevAdoptedIdRef = useRef<string | null>(null);
  const lastClockRef = useRef<ClockSample>(bootClock);
  // #338：養成流程（session、結算、補算、定時推進、危急旗標）與手機共用 `@shinuan/pet-session` 的同一份。
  const diary = useMemo(() => createCatDiary({ kv: toAsyncStorage(kv), sampleClock: async () => sampleClock(), log: logGameSession }), [kv, sampleClock]);
  const guideSeen = useMemo(() => createHomeGuideSeen({ kv: toAsyncStorage(kv), log: logGameSession }), [kv]);
  // 啟動時已有領養存檔的是既有玩家，之後重新領養也不自動出現。
  useEffect(() => {
    if (save.kind !== 'none') void guideSeen.markSeen();
  }, [guideSeen, save]);
  const onNamed = (): void => {
    setAdoptedCard(true);
    audio.playCat('sfx_cat_happy_meow');
    setGuide('PENDING');
    void guideSeen.claimFirst().then((first) => setGuide((g) => (g === 'PENDING' ? (first ? 'OPEN' : null) : g)));
  };
  // D-HL-23：領養流程與貓家共用同一個聲音控制；瀏覽器要等使用者操作後才能出聲。
  const audio = useMemo(() => createWebAudio(toAsyncStorage(kv), logGameSession), [kv]);
  useEffect(() => startWebAudio(audio, document, () => navigator.userActivation?.hasBeenActive ?? true), [audio]);
  const petCare = useMemo(
    () =>
      createPetCareHost({
        config: source.r1.config,
        kv: toAsyncStorage(kv),
        sampleClock: async () => (lastClockRef.current = sampleClock()),
        diary,
        sessions: sessionHost,
        lifecycle: sessionLifecycle,
        appState: createPageAppState(document, window),
        setInterval: (fn, ms) => window.setInterval(fn, ms),
        clearInterval: (h) => window.clearInterval(h as number),
        setTimer: (fn, ms) => window.setTimeout(fn, ms),
        clearTimer: (h) => window.clearTimeout(h as number),
        onNeeds: (next) => {
          setNeeds(next);
          // 離開貓家時沒有 session，等級維持不變，回來才不會先看到瘦的貓。
          const engine = sessionHost.getSession()?.getEngine();
          if (!engine) return;
          const petId = engine.getState().pet.id;
          const level = normalizeBodyLevel(engine.getViewModel().bodyLevel);
          setFatness((cur) => (cur?.petId === petId && cur.level === level ? cur : { petId, level }));
        },
        onCare: setCare,
        pushCritical: (v) => stageRef.current?.setHealthCritical(v) ?? Promise.resolve(null),
        onNotice: setNotice,
        onFutureLocked: setFutureLocked,
        log: logGameSession,
        affordances: () => homeRef.current?.affordances() ?? NO_AFFORDANCES,
        reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        externalSave: createBrowserExternalSave(),
      }),
    [source, kv, sampleClock, diary],
  );
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    query.addEventListener('change', petCare.refreshPose);
    return () => query.removeEventListener('change', petCare.refreshPose);
  }, [petCare]);
  const dragTarget = useMemo(() => homeDragTarget(() => homeRef.current, () => window.matchMedia('(prefers-reduced-motion: reduce)').matches), []);
  // #333：切到背景時手勢不一定會結束，直接放下貓。
  useEffect(() => {
    const sub = createPageAppState(document, window).addEventListener('change', (st) => {
      if (st !== 'active') homeRef.current?.endDrag(true);
    });
    return () => sub.remove();
  }, []);
  const pairs = useMemo(() => getSelectableParentPairs(source), [source]);
  const driver = useMemo(() => createFlowDriver({ source, store, seedProvider, sampleClock }), [source, store, seedProvider, sampleClock]);
  const locked = busy || corrupt !== null;
  const roomKittens = useMemo(
    () => (flow.litter ? withEasterEggMock(flow.litter.kittens, typeof window === 'undefined' ? '' : window.location.search, testToolsAllowed) : []),
    [flow.litter, testToolsAllowed],
  );

  useEffect(() => {
    VS_DEBUG.flow = flow;
    notifyDebug();
  }, [flow]);

  // 備援：位於流程但停在 SELECT_PARENTS（例如清除繁育紀錄後）時，自動預載預設推薦配對。
  useEffect(() => {
    if (!startedRef.current || route !== 'FLOW' || flow.step !== 'SELECT_PARENTS') return;
    const next = resolveHubEntryState(source, flow, sampleClock());
    if (next !== flow) {
      flowRef.current = next;
      setFlow(next);
    }
  }, [route, flow, source, sampleClock]);

  const apply = (state: FlowState, err: string | null): void => {
    flowRef.current = state;
    setFlow(state);
    setError(err);
  };

  /** 以上次父母為預設（僅在該配對仍可選且與目前不同時換上）。 */
  const applyLastParents = (state: FlowState): void => {
    const current = state.pairingPreview ?? state.parents;
    if (lastParentsActions(current, lastParentsRef.current, pairs).length === 0) return;
    const last = lastParentsRef.current;
    if (last === null || state.step !== 'CONFIRM_PAIRING') return;
    void run(swapParentsActions(last.fatherParentId, last.motherParentId));
  };

  // 啟動只跑一次：待領養胎→育兒房（測試模式用 resumeActions，不扣次數）；否則預載推薦配對並套上次父母。
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    const cur = flowRef.current;
    if (cur.step !== 'SELECT_PARENTS' && cur.step !== 'CONFIRM_PAIRING') return;
    if (hasPendingLitter(cur) && cur.session?.record.testMode === true) {
      void run(resumeActions(cur));
      return;
    }
    const next = resolveHubEntryState(source, cur, sampleClock());
    if (next !== cur) apply(next, null);
    if (next.step === 'CONFIRM_PAIRING') applyLastParents(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 存「上次父母」：只在實際生了一胎（育兒房以後）才記，預載的推薦配對不覆寫。
  useEffect(() => {
    if (flow.step === 'SELECT_PARENTS' || flow.step === 'CONFIRM_PAIRING' || flow.litter === null) return;
    const last = { fatherParentId: flow.litter.fatherParentId, motherParentId: flow.litter.motherParentId };
    lastParentsRef.current = last;
    saveLastParents(kv, last);
  }, [flow.step, flow.litter, kv]);

  const adoptedId = flow.step === 'ADOPTED' ? (flow.adopted?.kitten.kitten.kittenId ?? null) : null;

  // 首頁控制器跟著已領養的貓存在；進商店再回來，手動睡眠仍保留（與手機相同）。
  useEffect(() => {
    if (adoptedId === null) return undefined;
    const ctrl = createHomeController({
      apply: (index, region) => stageRef.current?.setCoreAnim(index, region) ?? Promise.resolve(null),
      setSleeping: (v) => stageRef.current?.setSleeping(v) ?? Promise.resolve(null),
      setHissing: (v) => stageRef.current?.setHissing(v) ?? Promise.resolve(null),
      applyPose: (pose) => stageRef.current?.applyPose(pose?.rive ?? null) ?? Promise.resolve(null),
      turn: (turnDir) => stageRef.current?.setTurn(turnDir) ?? Promise.resolve(null),
      setSideWalk: (view) => stageRef.current?.setSideWalk(view) ?? Promise.resolve(null),
      motion: { now: () => performance.now(), requestFrame: (fn) => requestAnimationFrame(fn), cancelFrame: (h) => cancelAnimationFrame(h as number), position: catPosition, sideWalk: () => sideReadyRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches },
      onLanded: petCare.finishJump,
      onDestination: petCare.reachDestination,
      onTapFloor: petCare.tapFloor,
      favoriteSpot: petCare.favoriteSpot,
      interact: petCare.interact,
      needsBowlConfirm: petCare.needsBowlConfirm,
      litterBox: petCare.litterBox,
      throwToy: () => petCare.throwToy(),
      reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (h) => window.clearTimeout(h as number),
      onSfx: audio.playSfx,
      onCat: audio.playCat,
      onChange: setHome,
    });
    homeRef.current = ctrl;
    setHome(ctrl.getState());
    setToy(DEFAULT_HOME_TOY);
    return () => {
      ctrl.dispose();
      if (homeRef.current === ctrl) homeRef.current = null;
    };
  }, [adoptedId, petCare, catPosition, audio]);

  // 進命名畫面就先在背景製作貓家用圖（TC-HOME-06）；返回或改選時取消，領養後交給貓家。
  const earlyStage = useMemo(createWebEarlyStage, []);
  useEffect(() => earlyStage.update(flow), [earlyStage, flow]);
  useEffect(() => earlyStage.dispose, [earlyStage]);

  useEffect(() => petCare.start(), [petCare]);
  // 已領養貓的 Game Session：啟動用存檔的 GameState；新領養由共用流程建立並寫入存檔。
  useEffect(() => {
    const previousId = prevAdoptedIdRef.current;
    prevAdoptedIdRef.current = adoptedId;
    const adopted = flowRef.current.adopted;
    if (adoptedId === null || adopted === null) {
      if (previousId !== null) void petCare.forget();
      return undefined;
    }
    const bootSave = bootSaveRef.current;
    bootSaveRef.current = null;
    return petCare.openAdopted({ adopted, bootSave, sample: lastClockRef.current });
  }, [adoptedId, petCare]);

  // 首頁顯示期間，沒互動時的動作由 Game Core 決定。
  const atHome = adoptedId !== null && route === 'FLOW';
  useEffect(() => {
    if (!atHome) return undefined;
    const ctrl = homeRef.current;
    ctrl?.setVisible(true);
    const stopIdle = petCare.playIdle((pose) => homeRef.current?.setBasePose(pose), {
      visit: () => homeRef.current?.visitLitterBox() ?? false,
      cancel: () => homeRef.current?.cancelLitterVisit(),
    });
    return () => {
      stopIdle();
      ctrl?.setVisible(false);
    };
  }, [atHome, adoptedId, petCare]);

  useEffect(() => {
    if (notice === null) return undefined;
    const h = window.setTimeout(() => setNotice(null), NOTICE_CLEAR_MS);
    return () => window.clearTimeout(h);
  }, [notice]);

  /** 舞台（重新）就緒：新的舞台從站立開始，重送目前姿勢與危急旗標。 */
  const onSideReady = (ready: boolean): void => {
    sideReadyRef.current = ready;
  };
  const onStageReady = (): void => {
    void homeRef.current?.syncStage();
    petCare.resyncCritical();
  };

  /** 依序派發動作並先存檔再生效；存檔進行中（busy）直接忽略。 */
  const run = async (actions: readonly FlowAction[], afterOk?: () => void): Promise<void> => {
    if (driver.isBusy() || corrupt !== null) return;
    setBusy(true);
    try {
      const outcome = await driver.submit(flowRef.current, actions);
      if (outcome.kind === 'busy') return;
      if (outcome.kind === 'seed-invalid') {
        setError(outcome.message);
        return;
      }
      const r = outcome.result;
      apply(r.state, r.ok ? null : flowErrorText(r.error));
      if (r.ok) afterOk?.();
    } finally {
      setBusy(false);
    }
  };
  const act = (action: FlowAction): void => {
    void run([action]);
  };

  /** 清除資料重來：清掉全部存檔（待領養胎、次數、已領養貓、上次父母），回到「拾起你我緣分」。 */
  const reset = async (): Promise<void> => {
    if (resettingRef.current || driver.isBusy()) return;
    resettingRef.current = true;
    setBusy(true);
    try {
      // 先停用 session 並等寫入結束，才清除存檔，避免舊貓被寫回；清除失敗時還原。
      const restoreSession = petCare.capture(flowRef.current.adopted, lastClockRef.current);
      await petCare.release();
      const cleared = clearAllPersisted(kv);
      if (!cleared.ok) {
        restoreSession();
        setError(cleared.message); // 存檔未清乾淨：中止重置，不回「拾起你我緣分」
        return;
      }
      const fresh = createInitialFlowState(source, { record: null, clock: sampleClock(), testToolsAllowed });
      const committed = await commitFlowResult({ ok: true, state: fresh }, store, null);
      const landed = resolveHubEntryState(source, committed.state, sampleClock());
      apply(landed, committed.ok ? null : flowErrorText(committed.error));
      releaseComposeCaches();
      lastParentsRef.current = null;
      pickedRef.current = null;
      setRoute('FLOW');
      setReturnRoute('FLOW');
      setConfirm(null);
      setGuide(null);
      setPicking(null);
      setSeed('');
      setName('');
    } finally {
      resettingRef.current = false;
      setBusy(false);
    }
  };

  /**
   * 放棄育兒房（←、沒有選定任何貓、已確認）：清掉待領養胎存檔（今日次數不動），回到「拾起你我緣分」並以上次父母為預設。
   */
  const abandonRoom = async (): Promise<void> => {
    setConfirm(null);
    if (driver.isBusy()) return;
    setBusy(true);
    let landed: FlowState | null = null;
    try {
      const prev = flowRef.current;
      const committed = await commitFlowResult({ ok: true, state: abandonPendingLitter(prev) }, store, prev);
      if (!committed.ok) {
        apply(committed.state, flowErrorText(committed.error));
        return;
      }
      landed = resolveHubEntryState(source, committed.state, sampleClock());
      apply(landed, null);
      setPicking(null);
      pickedRef.current = null;
    } finally {
      setBusy(false);
    }
    if (landed !== null && landed.step === 'CONFIRM_PAIRING') applyLastParents(landed);
  };

  /** ←：已選定→「選牠當伴伴／尋找下一段緣分」；未選定→放棄確認。 */
  const leaveRoom = (): void => {
    setConfirm(pickedRef.current !== null ? 'leave-chosen' : 'leave-abandon');
  };

  const clearCorrupt = async (): Promise<void> => {
    if (driver.isBusy()) return;
    setBusy(true);
    try {
      await store.clear();
      const committed = await commitFlowResult({ ok: true, state: flowRef.current }, store, null);
      apply(committed.state, committed.ok ? null : flowErrorText(committed.error));
      if (committed.ok) setCorrupt(null);
    } catch {
      setError(flowErrorText({ code: 'SESSION_PERSIST_FAILED', message: '' }));
    } finally {
      setBusy(false);
    }
  };

  const openPlaceholder = (target: 'SHOP' | 'SETTINGS'): void => {
    setReturnRoute(route);
    setRoute(target);
  };

  const screen = screenOf(route, flow);
  // 換到另一頁（含開關選爸媽的貓屋）時從頂端開始；育兒房的看貓、命名疊在同一頁上，不重設捲動。
  const page = screen === 'VIEW_KITTEN' || screen === 'NAMING' ? 'LITTER_RESULT' : screen;
  useLayoutEffect(() => {
    // 不可直接回傳：新版 Chromium 的 scrollTo 會回傳 Promise，React 會誤當清理函式
    window.scrollTo(0, 0);
  }, [page, picking]);
  // 換頁、忙碌中或存檔損壞時收掉「清除資料重來」確認，之後也不會自己跳回來。
  useEffect(() => {
    setConfirm((c) => (c === 'reset' ? null : c));
  }, [screen, locked]);
  const backAllowed: Record<string, (() => void) | null> = {
    ENTRY: null,
    SHOP: () => setRoute(returnRoute),
    SETTINGS: () => setRoute(returnRoute),
    SELECT_PARENTS: null,
    CONFIRM_PAIRING: picking !== null ? () => setPicking(null) : null,
    LITTER_RESULT: null,
    VIEW_KITTEN: null,
    NAMING: null,
    ADOPTED: null,
  };

  const viewed = flow.litter?.kittens.find((k) => k.kitten.kittenId === flow.viewedKittenId) ?? null;
  const litterStatus = statusOf(flow, sampleClock());
  const freeText = litterStatus === null ? null : litterStatus.testMode ? '今日不限胎（測試）' : `今日 ${litterStatus.remainingLitters}/${litterStatus.limit} 胎`;
  const testMode = flow.session?.record.testMode === true;
  const leaveDialog = confirm === 'leave-chosen' || confirm === 'leave-abandon' ? buildLeaveDialog(confirm === 'leave-chosen', litterStatus) : null;
  const leavePickedKitten = roomKittens.find((k) => k.kitten.kittenId === pickedRef.current) ?? null;

  // 進不了貓家的異常畫面沒有齒輪，重置放在訊息下方，玩家才不會卡住。
  const stuck = (message: string, testId: string): React.JSX.Element => (
    <>
      <ErrorBanner message={message} testId={testId} />
      <Button kind="secondary" onClick={() => setConfirm('reset')} testId="btn-reset">
        {HOME_RESET_LABEL}
      </Button>
    </>
  );

  let body: React.JSX.Element;
  switch (screen) {
    case 'ENTRY':
      // 已移除「開始領養」頁；保留列舉分支僅為型別完整，實際不會進入（route 起點為 FLOW）。
      body = stuck('入口頁已移除', 'entry-removed');
      break;
    case 'SHOP':
      body = <PlaceholderScreen name="商店" testId="screen-shop" />;
      break;
    case 'SETTINGS':
      body = <PlaceholderScreen name="設定" testId="screen-settings" />;
      break;
    case 'SELECT_PARENTS':
      // 中控台沒有獨立的選父母頁；此處僅在沒有可預載配對時（例如資料來源無父母）出現。
      body = stuck('資料來源目前沒有可選的父母', 'no-parents');
      break;
    case 'CONFIRM_PAIRING':
      body = flow.pairingPreview ? (
        <HubScreen
          preview={flow.pairingPreview}
          pairs={pairs}
          parentViews={withCatRoomMock(source.listParents?.(), window.location.search, testToolsAllowed)}
          picking={picking}
          onOpenPicker={setPicking}
          onClosePicker={() => setPicking(null)}
          onPick={(role, id) => {
            const p = flow.pairingPreview;
            if (!p) return;
            const f = role === 'father' ? id : p.fatherParentId;
            const m = role === 'mother' ? id : p.motherParentId;
            if (f === p.fatherParentId && m === p.motherParentId) {
              setPicking(null);
              return;
            }
            void run(swapParentsActions(f, m), () => setPicking(null));
          }}
          freeText={freeText}
          onBirth={() => void run([seed === '' ? { type: 'CONFIRM_PAIRING' } : { type: 'CONFIRM_PAIRING', litterSeed: seed }], () => setIntro(true))}
        />
      ) : (
        stuck('缺少配對預覽資料', 'missing-preview')
      );
      break;
    case 'LITTER_RESULT':
    case 'VIEW_KITTEN':
    case 'NAMING':
      // 三個步驟渲染同一個暖暖育兒房（元件型別與位置相同，選取狀態得以保留）；NAMING 時疊命名彈窗。
      if (!flow.litter) {
        body = stuck('缺少一胎資料', 'missing-litter');
      } else if (screen === 'NAMING' && !viewed) {
        body = stuck('找不到這隻小貓', 'missing-kitten');
      } else {
        body = (
          <LitterRoomScreen
            key={flow.litter.litterSeed}
            litter={flow.litter}
            parentViews={source.listParents?.()}
            kittens={roomKittens}
            status={litterStatus}
            preferredKittenId={flow.viewedKittenId}
            onBack={leaveRoom}
            onAdopt={(id) => void run([{ type: 'VIEW_KITTEN', kittenId: id }, { type: 'CHOOSE_KITTEN' }])}
            onPickedChange={(id) => {
              pickedRef.current = id;
            }}
            modal={
              screen === 'NAMING' && viewed ? (
                <NamingModal
                  kitten={viewed}
                  name={name}
                  error={error}
                  onName={setName}
                  onBack={() => act({ type: 'BACK' })}
                  onConfirm={() => void run([{ type: 'CONFIRM_NAME', name }], onNamed)}
                />
              ) : null
            }
            intro={intro ? <BirthTransition durationMs={introDurationMs(testToolsAllowed)} onDone={() => setIntro(false)} /> : null}
          />
        );
      }
      break;
    case 'ADOPTED':
      body = flow.adopted ? (
        <HomeScreen
          name={flow.adopted.name}
          kitten={flow.adopted.kitten}
          bodyLevel={fatness?.petId === flow.adopted.kitten.kitten.kittenId ? fatness.level : 0}
          audioSwitches={<HomeAudioSwitches audio={audio} />}
          diary={<HomeDiary diary={diary} kittenId={flow.adopted.kitten.kitten.kittenId} />}
          home={home}
          needs={needs}
          care={care}
          onBowl={(bowl) => homeRef.current?.tapBowl(bowl)}
          onBowlButton={(button) => void homeRef.current?.pressBowl(button)}
          onLitterBox={() => homeRef.current?.tapLitterBox()}
          onLitterBoxButton={(button) => void homeRef.current?.pressLitterBox(button)}
          notice={futureLocked ? FUTURE_SAVE_NOTICE : notice}
          futureLocked={futureLocked}
          stageRef={stageRef}
          catPosition={catPosition}
          drag={dragTarget}
          onStageReady={onStageReady}
          onStageSettled={setCatSettled}
          onSideReady={onSideReady}
          onPet={(region) => void homeRef.current?.pet(region)}
          onFloor={(roomX) => homeRef.current?.tapFloor(roomX)}
          toy={toy}
          onPlay={(next) => {
            if (!isToyInUse(home)) setToy(next); // 玩具還在用時不換，圖示也不換
            void homeRef.current?.play(next);
          }}
          onGuide={() => setGuide('OPEN')}
          onReset={() => setConfirm('reset')}
          onShop={() => openPlaceholder('SHOP')} onSettings={() => openPlaceholder('SETTINGS')}
        />
      ) : (
        stuck('缺少領養資料', 'missing-adopted')
      );
      break;
  }

  const title = SCREEN_TITLES[screen];
  /** 領養流程只有配對頁顯示標題（D-UP-01）。 */
  const showTitle = route !== 'FLOW' || (screen === 'CONFIRM_PAIRING' && picking === null);
  /** 資料來源標籤只在測試工具旗標開啟時顯示（#408）。 */
  const dataSource = testToolsAllowed ? flow.dataSource : null;
  // 首頁不顯示標題列，狀態列在最上方（#380）；頁面名稱仍給螢幕報讀。
  const noTitleBar = screen === 'ADOPTED';
  return (
    <div className="app-column" data-testid="app" data-screen={screen} data-busy={locked ? '1' : '0'}>
      {noTitleBar ? <h1 className="visually-hidden" data-testid="screen-title">{title}</h1> : <TopBar title={title} showTitle={showTitle} onBack={backAllowed[screen] ?? null} dataSource={dataSource} disabled={locked} />}
      {testToolsAllowed && testMode ? <TestModeBanner /> : null}
      {corrupt !== null ? <CorruptRecordNotice reason={corrupt} disabled={busy} onClear={() => void clearCorrupt()} /> : null}
      {error && screen !== 'NAMING' ? <ErrorBanner message={error} testId="flow-error" /> : null}
      <main className="app-main">
        <fieldset disabled={locked} style={BUSY_FIELDSET_STYLE}>
          {confirm === 'leave-chosen' || confirm === 'leave-abandon' ? (
            <div className="litter-dialog-backdrop">
              <div
                role="alertdialog"
                aria-modal="true"
                className={`card ${pairClass('sheet.text')}`}
                data-testid={confirm === 'leave-chosen' ? 'leave-chosen-dialog' : 'leave-abandon-dialog'}
              >
                {leaveDialog !== null ? (
                  <>
                    <h3 data-testid="leave-title">{leaveDialog.title}</h3>
                    {confirm === 'leave-chosen' && leavePickedKitten !== null ? <LeaveKittenImage view={leavePickedKitten} /> : null}
                    {leaveDialog.remainingText !== null ? <p data-testid="leave-remaining">{leaveDialog.remainingText}</p> : null}
                    <Button
                      kind="primary"
                      testId={confirm === 'leave-chosen' ? 'btn-leave-choose' : 'btn-leave-stay'}
                      onClick={() => {
                        const id = pickedRef.current;
                        setConfirm(null);
                        if (confirm === 'leave-chosen' && id !== null) void run([{ type: 'VIEW_KITTEN', kittenId: id }, { type: 'CHOOSE_KITTEN' }]);
                      }}
                    >
                      {leaveDialog.primaryLabel}
                    </Button>
                    <Button kind="secondary" testId="btn-leave-next" onClick={() => void abandonRoom()}>
                      {leaveDialog.nextLabel}
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          ) : null}
          {body}
        </fieldset>
      </main>
      {/* #408：診斷面板只在測試工具旗標開啟時顯示（正式建置不渲染）。 */}
      {testToolsAllowed ? (
        <DiagnosticsPanel
          flow={flow}
          seeds={FIXTURE_SEED_OPTIONS}
          selectedSeed={seed}
          seedEditable={flow.step === 'SELECT_PARENTS' || flow.step === 'CONFIRM_PAIRING'}
          onSeedChange={setSeed}
        >
          {flow.session !== undefined ? (
            <fieldset disabled={locked} style={BUSY_FIELDSET_STYLE}>
              <TestToolsSection
                testMode={testMode}
                confirmingClear={confirm === 'clear'}
                onToggleTestMode={() => act({ type: 'SET_TEST_MODE', enabled: !testMode })}
                onAskClear={() => setConfirm('clear')}
                onCancelClear={() => setConfirm(null)}
                onConfirmClear={() => {
                  setConfirm(null);
                  void run([{ type: 'CLEAR_BREEDING_RECORD' }], () => {
                    setPicking(null);
                    setName('');
                    releaseComposeCaches();
                  });
                }}
              />
            </fieldset>
          ) : null}
        </DiagnosticsPanel>
      ) : null}
      {noTitleBar && <PageActions dataSource={dataSource} />}
      {adoptedCard && <AdoptedCard catSettled={catSettled} onDone={() => setAdoptedCard(false)} />}
      {guide === 'OPEN' && !adoptedCard && screen === 'ADOPTED' && <HomeGuide onClose={() => setGuide(null)} />}
      {confirm === 'reset' && !locked ? (
        <ResetConfirmDialog
          onConfirm={() => {
            setConfirm(null);
            void reset();
          }}
          onCancel={() => setConfirm(null)}
        />
      ) : null}
    </div>
  );
}
