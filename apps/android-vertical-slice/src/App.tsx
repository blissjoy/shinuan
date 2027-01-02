/**
 * 垂直切片主程式（Stage 2）：入口 → 選父母（F-2）→ 配對預覽 → 一胎（F-5）→ 看小貓（Rive）→ 命名領養 → Home → 重置。
 *
 * #212 PR-3 段 B：資料來源改為 live（CORE-SIM，`boot/live-source.ts`），App 執行期不載入 FIXTURE-CORE（AC-18）；
 * 啟動為非同步（讀取 R1 育種紀錄、取得原生時鐘），R1 每日 3 胎／待領養胎／測試工具一律「先存檔、再生效」，
 * 存檔進行中停用操作（AC-19）。測試工具旗標來自原生常數（`BuildConfig.SHINUAN_TEST_TOOLS`），不使用 `__DEV__`。
 *
 * - 流程狀態只透過 `@shinuan/adoption-flow` 之 `dispatchFlowAction`（view-model/flow.ts）派發。
 * - 全站同一時間最多 1 個 Rive 實例（PIT-009）：看小貓／Home 各自只掛一個 CatStage，換頁／換貓即卸載舊的。
 * - 不呼叫任何螢幕方向 API（PIT-004）。
 * - Deep link（shinuanvslice://c?cmd=...）供 Stage 3 驗收腳本驅動，結果以 logEvent 輸出。
 */
import './platform/globals';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { normalizeBodyLevel } from '@shinuan/cat-compositor';
import type { BodyLevel } from './compose/compose-service';
import { overlayBodyOf, overlayLookOf, prepareOverlayAssetsFor } from './overlay/overlay-assets';
import {
  INITIAL_OVERLAY_STATE,
  createGridPresetStore,
  createOverlayController,
  createRnOverlayDeps,
  getRnOverlayNative,
  outingPhaseOf,
  rnSubscribeOutAgain,
  rnSubscribeOutingSlot,
  takePendingReturns,
  type OutingTrigger,
  type OverlayController,
  type OverlayKitten,
  type OverlayState,
} from './overlay/overlay-bridge';
import { bridgeTestControls } from './overlay/behavior-bridge-install';
import { roamingHabits } from './overlay/roaming-habits';
import { sessionHost, sessionLifecycle } from './game-session/session-host';
import {
  commitFlowResult,
  getSelectableParentPairs,
  resolveHubEntryState,
  type AdoptionSessionStore,
  type ClockSample,
  type FlowAction,
  type FlowState,
  type LiveAdoptionDataSource,
} from '@shinuan/adoption-flow';
import appearanceCompatibility from '../../../content/genetics/appearance-compatibility.v1.json';
import breeds from '../../../content/genetics/breeds.v1.json';
import presetParents from '../../../content/genetics/preset-parents.v1.json';
import traits from '../../../content/traits/traits.v1.json';
import foodCatalog from '../../../content/products/food-catalog.v1.json';
import { bootR1, submitPlan, type PlanStage } from './app/flow-driver';
import {
  ADOPTED_STORAGE_KEY,
  DEFAULT_HOME_TOY,
  HOME_RESET_LABEL,
  FUTURE_SAVE_NOTICE,
  createCatDiary,
  createHomeGuideSeen,
  createRoamIntro,
  INITIAL_ROAM_INTRO,
  createHomeController,
  isToyInUse,
  NO_AFFORDANCES,
  createCatPosition,
  homeDragTarget,
  awayNotificationText,
  createPetCareHost,
  loadAdoptedSave,
  type AdoptedSaveLoad,
  type HomeCareView,
  type HomeController,
  type HomeState,
  type HomeToyId,
  type NeedsAndCoins,
} from '@shinuan/pet-session';
import { buildLiveSource, layerKeysFromFileNames } from './boot/live-source';
import { COMPOSE_LOG, POOL_TIMINGS, releaseComposeCaches } from './compose/compose-service';
import { createAppEarlyStage } from './compose/early-stage';
import { PART_ASSETS, clearStaleSlotFiles, installRnComposeEnv } from './compose/parts-assets';
import { verifyDecode, verifyEncode, type VerifyDeps } from './debug/codec-verify';
import { createRnVerifyDeps } from './debug/codec-verify-rn';
import { logEvent } from './debug/deeplink';
import { R1_TIMING, STAGE_TIMING, perfNow } from './perf/stage-timing-runtime';
import { buildReadPayload } from './perf/read-payload';
import { CARDS_SHOWN } from './perf/card-shown-tracker';
import { handleDeepLink, type ActionOutcome, type DeepLinkActions } from './debug/deeplink-handler';
import { subscribeDeepLinks } from './debug/deeplink-listener';
import { createAppAudio } from './platform/app-audio';
import { createClockSampler } from './platform/clock';
import { seedButtonsEnabled, selectDiagnosticSeed } from './platform/diagnostic-seed';
import { createAsyncStorageSessionStore, createUxKeyValueStorage, instrumentSessionStore } from './platform/session-store';
import {
  abandonPendingLitter,
  stopThenClearAll,
  hasPendingLitter,
  lastParentsActions,
  loadPersistedUx,
  saveLastParents,
  startupRoute,
  type LastParents,
  type PersistedUx,
  nextDoorPrompt,
  openDoorIfPermitted,
  type DoorPrompt,
} from './view-model/adoption-ux';
import { testToolsAllowed } from './platform/test-tools';
import { ReduceMotionContext, useSystemReduceMotion } from './platform/reduce-motion';
import { resolveIntroMs } from './platform/reduce-motion-core';
import type { CatStageController, StageRect, StageSnapshot } from './rive-stage/CatStage';
import { STAGE_STATS, liveStageCount } from './rive-stage/stage-controller';
import { DiagnosticsPanel } from './screens/DiagnosticsPanel';
import {
  CorruptRecordNotice,
  LOAD_FAILED_TEXT,
  ResetConfirmModal,
  TestModeBanner,
  TestToolsSection,
} from './screens/r1-ui';
import { AdoptedCard } from './screens/adopted-card';
import { AdoptHubScreen } from './screens/hub-ui';
import { HomeAudioSwitches } from './screens/home-audio';
import { HomeDiary } from './screens/home-diary';
import { HomeGuide } from './screens/home-guide';
import { RoamCard } from './screens/roam-card';
import { HomeScreen } from './screens/screens';
import type { MenuView } from './screens/home-toolbar';
import { BirthTransition, LitterRoomScreen, NamingModal } from './screens/litter-room-ui';
import { swapParentsActions } from './view-model/hub';
import { Button, COLORS, ErrorBox, HiddenTitle, PageFooter, TopBar } from './screens/ui';
import { SCREEN_TITLES, flowErrorText, resetFlow, screenOf, type UiRoute } from './view-model/flow';
import {
  FIXTURE_SEED_OPTIONS,
  createFlowDriver,
  checkSpecifiedSeed,
  createSeedProvider,
  pendingLitterOf,
  statusOf,
  type LiveSeedProvider,
} from './view-model/r1';
import { birthNeedsAbandonConfirm } from './view-model/abandon-confirm';

let verifyDepsCache: VerifyDeps | null = null;
const verifyDeps = (): VerifyDeps => (verifyDepsCache ??= createRnVerifyDeps()); // #190 debug 比對指令用（惰性建立）

const DEFAULT_ADOPT_NAME = '小暖';
const INITIAL_HOME: HomeState = { coreAnimIndex: 0, isSleeping: false, feedback: null };
const NOTICE_CLEAR_MS = 4000;

/** 目前領養的貓交給懸浮窗的資料；未領養時為 null。 */
const overlayKittenOf = ({ adopted }: FlowState, level: BodyLevel): OverlayKitten | null => {
  if (!adopted) return null;
  const { kitten } = adopted.kitten;
  return { kittenId: kitten.kittenId, kittenName: adopted.name, look: overlayLookOf(kitten.genetics.appearance, level), body: overlayBodyOf(kitten.genetics.appearance) };
};

type Parents = { fatherParentId: string; motherParentId: string };
type ConfirmKind = 'clear' | null;

/** VFX-03 誕生過場時長：測試工具開啟時縮短，避免拖慢自動化。 */
const INTRO_MS = 1200;
const INTRO_MS_TEST = 250;

interface ReadyBoot {
  readonly phase: 'ready';
  readonly source: LiveAdoptionDataSource;
  readonly flow: FlowState;
  readonly store: AdoptionSessionStore;
  readonly seedProvider: LiveSeedProvider;
  readonly clock: ClockSample;
  readonly allowed: boolean;
  readonly corruptReason: string | null;
  readonly initialError: string | null;
  /** #254：本機持久化的上次父母與已領養貓（D1／D2）。 */
  readonly persisted: PersistedUx;
  /** #323 PR-2：已領養存檔讀取結果（v1 已遷移並單次寫回；ok 時帶 GameState）。 */
  readonly save: AdoptedSaveLoad;
}
type BootState =
  | { readonly phase: 'loading' }
  | { readonly phase: 'fatal'; readonly message: string }
  | { readonly phase: 'load-failed' }
  | ReadyBoot;

/** 原生時鐘取樣（計時＋計數，供 `read` 的 clockSample 欄位）。 */
const rawSampler = createClockSampler();
const sampleClockAsync = async (): Promise<ClockSample> => {
  const t0 = perfNow();
  const c = await rawSampler();
  R1_TIMING.clockSampleCount += 1;
  R1_TIMING.clockSampleLastMs = perfNow() - t0;
  return c;
};

/** 啟動：驗證 content 設定並組裝 live 資料來源 → 取原生時鐘 → 讀取 R1 育種紀錄（失敗／損壞各有畫面）。 */
async function startup(): Promise<BootState> {
  let allowed = false;
  let source: LiveAdoptionDataSource;
  const seedProvider = createSeedProvider();
  // #395：舞台掛載（開始寫槽位檔）在本函式回傳之後，清舊檔放在最前面
  await clearStaleSlotFiles();
  try {
    installRnComposeEnv();
    allowed = testToolsAllowed();
    const built = buildLiveSource(
      { breeds, traits, appearanceCompatibility, foodCatalog, presetParents },
      layerKeysFromFileNames(Object.keys(PART_ASSETS)),
      seedProvider,
    );
    if (!built.ok) return { phase: 'fatal', message: `資料載入失敗：${built.message}` };
    source = built.source;
  } catch (e) {
    return { phase: 'fatal', message: e instanceof Error ? e.message : String(e) };
  }
  let clock: ClockSample;
  try {
    clock = await sampleClockAsync();
  } catch (e) {
    return { phase: 'fatal', message: `無法取得裝置時鐘：${e instanceof Error ? e.message : String(e)}` };
  }
  const store = instrumentSessionStore(createAsyncStorageSessionStore(), perfNow, {
    onLoad: (ms) => {
      R1_TIMING.sessionLoadMs = ms;
    },
    onSave: (ms, ok) => {
      R1_TIMING.sessionSaveCount += 1;
      if (!ok) R1_TIMING.sessionSaveFailed += 1;
      R1_TIMING.sessionSaveLastMs = ms;
    },
  });
  const booted = await bootR1({ source, store, clock, testToolsAllowed: allowed });
  R1_TIMING.sessionLoad = booted.sessionLoad;
  if (booted.kind === 'load-failed') return { phase: 'load-failed' };
  const persistedRaw = await loadPersistedUx(createUxKeyValueStorage());
  let save: AdoptedSaveLoad = { kind: 'none' };
  try {
    save = await loadAdoptedSave(createUxKeyValueStorage(), source.r1.config, clock, (m) => logEvent('ADOPTED_SAVE', { message: m }));
  } catch (e) {
    logEvent('ADOPTED_SAVE', { message: `讀取已領養存檔失敗，視同無存檔（${e instanceof Error ? e.message : String(e)}）` });
  }
  if (save.kind === 'unmigratable') logEvent('ADOPTED_SAVE', { message: `存檔無法遷移，視同無存檔（${save.reason}）` });
  // corrupt／unmigratable 視同無存檔；future 保留外觀以顯示提示（D-263-39）。
  const persisted: PersistedUx = {
    ...persistedRaw,
    adopted: save.kind === 'ok' ? save.adopted : save.kind === 'future' ? persistedRaw.adopted : null,
  };
  // SCR-ADOPT-01：啟動即決定入口（有未領養胎直導 LITTER_RESULT；否則預載推薦父母進 CONFIRM_PAIRING）
  const hubFlow = resolveHubEntryState(source, booted.flow, clock);
  const route = startupRoute({ hasPendingLitter: hasPendingLitter(hubFlow), hasAdopted: persisted.adopted !== null });
  return {
    phase: 'ready',
    source,
    // D1：未有待選育兒房且已領養→直接回貓窩首頁（ADOPTED）；有待選育兒房→hubFlow 已直導 LITTER_RESULT
    flow: route === 'HOME' && persisted.adopted !== null ? { ...booted.flow, step: 'ADOPTED', adopted: persisted.adopted } : hubFlow,
    persisted,
    save,
    store,
    seedProvider,
    clock,
    allowed,
    corruptReason: booted.holdWrite ? booted.corruptReason : null,
    initialError: booted.initialError,
  };
}

export default function App(): React.JSX.Element {
  const [boot, setBoot] = useState<BootState>({ phase: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    void startup()
      .catch((e: unknown): BootState => ({ phase: 'fatal', message: e instanceof Error ? e.message : String(e) }))
      .then((b) => {
        if (alive) setBoot(b);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  return (
    <SafeAreaView style={styles.root}>
      {boot.phase === 'loading' ? <Text style={styles.footer} testID="boot-loading">載入中…</Text> : null}
      {boot.phase === 'fatal' ? <ErrorBox title="啟動失敗" message={boot.message} testID="boot-error" /> : null}
      {boot.phase === 'load-failed' ? (
        <View testID="boot-load-failed" style={styles.content}>
          <ErrorBox message={LOAD_FAILED_TEXT} />
          <Button
            label="重新載入"
            testID="btn-boot-reload"
            onPress={() => {
              setBoot({ phase: 'loading' });
              setAttempt((n) => n + 1);
            }}
          />
        </View>
      ) : null}
      {boot.phase === 'ready' ? <Main boot={boot} /> : null}
    </SafeAreaView>
  );
}

/** 養成流程目前的體型等級；尚未開好時為 0。 */
const sessionBodyLevel = (): BodyLevel => normalizeBodyLevel(sessionHost.getSession()?.getEngine().getViewModel().bodyLevel);

function Main({ boot }: { boot: ReadyBoot }): React.JSX.Element {
  const { source, store, seedProvider, allowed } = boot;
  const pairs = useMemo(() => getSelectableParentPairs(source), [source]);
  const parentViews = useMemo(() => (typeof source.listParents === 'function' ? source.listParents() : null), [source]);

  const reduceMotion = useSystemReduceMotion();
  // D1：移除開始領養過渡頁，啟動即進流程（依 startupRoute 已決定 flow.step）
  const [route, setRoute] = useState<UiRoute>('FLOW');
  const kv = useMemo(() => createUxKeyValueStorage(), []);
  // D-HL-23：領養流程與貓家共用一份，換畫面時配樂不中斷。
  const { audio, start: startAudio } = useMemo(() => createAppAudio({ kv, appState: AppState, log: (message) => logEvent('AUDIO', { message }) }), [kv]);
  useEffect(() => startAudio(), [startAudio]);
  /** 最後一次選定的父母（D2）；僅在使用者換爸媽或按誕生時更新。 */
  const lastParentsRef = useRef<LastParents | null>(boot.persisted.lastParents);
  const [flow, setFlowState] = useState<FlowState>(boot.flow);
  const [error, setError] = useState<string | null>(boot.initialError);
  const [fatherId, setFatherId] = useState<string | null>(null);
  const [motherId, setMotherId] = useState<string | null>(null);
  const [seed, setSeedState] = useState('');
  const [name, setName] = useState('');
  const [home, setHome] = useState<HomeState>(INITIAL_HOME);
  /** 工具列目前的玩具；不寫入存檔。 */
  const [toy, setToy] = useState<HomeToyId>(DEFAULT_HOME_TOY);
  const [snap, setSnap] = useState<StageSnapshot | null>(null);
  const [rect, setRect] = useState<StageRect | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [intro, setIntro] = useState(false);
  const [corrupt, setCorrupt] = useState<string | null>(boot.corruptReason);
  const [needs, setNeeds] = useState<NeedsAndCoins | null>(null);
  const [care, setCare] = useState<HomeCareView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** #325 PR-2c：`health-test` 切換後觸發重繪。 */
  const [, setTestRevision] = useState(0);
  /** D-263-39：存檔版本較新時為 true（首頁顯示提示並停用互動，不覆寫存檔）。 */
  const [futureLocked, setFutureLocked] = useState(boot.save.kind === 'future');

  const flowRef = useRef(flow);
  const seedRef = useRef(seed);
  const rectRef = useRef<StageRect | null>(null);
  const stageRef = useRef<CatStageController>(null);
  const homeRef = useRef<HomeController | null>(null);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollY = useRef(0);
  const namingRef = useRef<React.ComponentRef<typeof View>>(null);
  /** 首頁選單的上緣在畫面外時（橫式）捲上去。 */
  const revealMenu = (menu: MenuView): void => {
    const content = scrollRef.current?.getInnerViewRef();
    if (!content) return;
    menu.measureLayout(content, (_x, y) => {
      if (y < scrollY.current) scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
    });
  };
  const namingScroll = useMemo(() => createNamingScroll(() => scrollRef.current?.scrollTo({ y: 0, animated: false })), []);
  const catPosition = useMemo(() => createCatPosition(), []);
  /** 側走（#292）：由舞台回報目前是否有完整側面圖；false 時照正面方式走路。 */
  const sideReadyRef = useRef(false);
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const dragTarget = useMemo(() => homeDragTarget(() => homeRef.current, () => reduceMotionRef.current), []);
  // #333：切到背景時手勢不一定會結束，直接放下貓。
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') homeRef.current?.endDrag(true);
    });
    return () => sub.remove();
  }, []);
  const clockRef = useRef<ClockSample>(boot.clock);
  /** 同步忙碌旗標（setState 為非同步，不能用來擋住連點）；存檔進行中任何新操作一律不執行。 */
  const busyRef = useRef(false);
  /** 本次畫面掛載中前一個領養貓 id；用以分辨「換貓／離開領養」與單純卸載。 */
  const prevAdoptedIdRef = useRef<string | null>(null);
  const bootSaveRef = useRef<AdoptedSaveLoad | null>(boot.save);
  const overlayRef = useRef<OverlayController | null>(null);
  /** 體型等級；養成流程開好以前先用存檔裡的值，第一次做圖才不會做錯等級。 */
  const [bodyLevel, setBodyLevel] = useState<BodyLevel>(() => (sessionHost.getSession() === null && boot.save.kind === 'ok' ? normalizeBodyLevel(boot.save.gameState.pet.body?.level) : sessionBodyLevel()));
  const bodyLevelRef = useRef(bodyLevel);
  /** 放養通知內文（#380）；控制器建立前就可能有值。 */
  const awayTextRef = useRef<string | null>(null);
  // #338：養成流程（session、結算、補算、定時推進、危急旗標）與網頁共用 `@shinuan/pet-session` 的同一份。
  // #325 PR-2c：session 由模組層 `sessionHost` 持有（懸浮窗橋接共用）；畫面卸載不清除，同一隻貓重新掛載時沿用。
  const diary = useMemo(() => createCatDiary({ kv, sampleClock: sampleClockAsync, log: (message) => logEvent('GAME_SESSION', { message }) }), [kv]);
  useEffect(() => roamingHabits.connect((petId, habit) => void diary.countHabit(petId, habit)), [diary]);
  const petCare = useMemo(
    () =>
      createPetCareHost({
        config: source.r1.config,
        kv,
        sampleClock: sampleClockAsync,
        diary,
        sessions: sessionHost,
        lifecycle: sessionLifecycle,
        appState: AppState,
        setInterval: (fn, ms) => setInterval(fn, ms),
        clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
        onNeeds: (n) => {
          setNeeds(n);
          bodyLevelRef.current = n === null ? 0 : sessionBodyLevel();
          setBodyLevel(bodyLevelRef.current);
          // 放養時 App 在背景，畫面不一定會重繪，通知內文直接更新。
          awayTextRef.current = n === null ? null : awayNotificationText(bridgeTestControls.displayNeeds(n));
          overlayRef.current?.setStatusText(awayTextRef.current);
        },
        onCare: setCare,
        pushCritical: (v) => stageRef.current?.setHealthCritical(v) ?? Promise.resolve(null),
        displayCritical: bridgeTestControls.displayCritical,
        onNotice: setNotice,
        onFutureLocked: setFutureLocked,
        log: (message) => logEvent('GAME_SESSION', { message }),
        affordances: () => homeRef.current?.affordances() ?? NO_AFFORDANCES,
        reducedMotion: () => reduceMotionRef.current,
      }),
    [source, kv, diary],
  );
  useEffect(() => petCare.refreshPose(), [petCare, reduceMotion]);
  const corruptRef = useRef<string | null>(boot.corruptReason);
  const driver = useMemo(() => createFlowDriver({ source, store, seedProvider, sampleClock: () => clockRef.current }), [source, store, seedProvider]);
  const locked = busy || corrupt !== null;
  const [resetAsking, setResetAsking] = useState(false);
  /** 配對頁正在挑哪一邊的貓（null＝沒在挑）。 */
  const [picking, setPicking] = useState<'father' | 'mother' | null>(null);
  /** 剛領養完成，正在顯示「愛你，喵定了！」。 */
  const [adoptedCard, setAdoptedCard] = useState(false);
  /** 新手引導：PENDING＝剛命名完成，正在確認是否看過。 */
  const [guide, setGuide] = useState<'PENDING' | 'OPEN' | null>(null);
  const guideSeen = useMemo(() => createHomeGuideSeen({ kv, log: (message) => logEvent('HOME_GUIDE', { message }) }), [kv]);
  // 啟動時已有領養存檔的是既有玩家，之後重新領養也不自動出現。
  useEffect(() => {
    if (boot.save.kind !== 'none') void guideSeen.markSeen();
  }, [guideSeen, boot.save]);
  const onNamed = (): void => {
    setAdoptedCard(true);
    audio.playCat('sfx_cat_happy_meow');
    setGuide('PENDING');
    void guideSeen.claimFirst().then((first) => setGuide((g) => (g === 'PENDING' ? (first ? 'OPEN' : null) : g)));
  };
  /** 避開系統列後的畫面大小。 */
  const [safeSize, setSafeSize] = useState({ width: 0, height: 0 });
  const resetAsk = useMemo(() => createResetAsk(() => busyRef.current || corruptRef.current !== null, setResetAsking), []);

  /** #405：領養後開門提醒（只存記憶體）。 */
  const [doorPrompt, setDoorPrompt] = useState<DoorPrompt | null>(null);
  const canDrawOverlaysRef = useRef<(() => Promise<boolean>) | null>(null);
  const setFlow = (f: FlowState): void => {
    const prev = flowRef.current; // updater 延後執行，先取舊值
    setDoorPrompt((p) => nextDoorPrompt(p, prev, f));
    flowRef.current = f;
    setFlowState(f);
  };
  const setSeed = (v: string): void => {
    seedRef.current = v;
    setSeedState(v);
  };
  const setCorruptBoth = (v: string | null): void => {
    corruptRef.current = v;
    setCorrupt(v);
  };
  const onSideReady = (ready: boolean): void => {
    sideReadyRef.current = ready;
  };
  const onStageRect = (r: StageRect | null): void => {
    rectRef.current = r;
    setRect(r);
  };

  const adoptedId = flow.adopted ? flow.adopted.kitten.kitten.kittenId : null;
  useEffect(() => {
    if (adoptedId === null) return undefined;
    const ctrl = createHomeController({
      apply: (i, region) => stageRef.current?.setCoreAnim(i, region) ?? Promise.resolve(null),
      setSleeping: (v) => stageRef.current?.setSleeping(v) ?? Promise.resolve(null),
      setHissing: (v) => stageRef.current?.setHissing(v) ?? Promise.resolve(null),
      applyPose: (pose) => stageRef.current?.applyPose(pose?.rive ?? null) ?? Promise.resolve(null),
      turn: (turnDir) => stageRef.current?.setTurn(turnDir) ?? Promise.resolve(null),
      setSideWalk: (view) => stageRef.current?.setSideWalk(view) ?? Promise.resolve(null),
      motion: { now: perfNow, requestFrame: (fn) => requestAnimationFrame(fn), cancelFrame: (h) => cancelAnimationFrame(h as number), position: catPosition, sideWalk: () => sideReadyRef.current && !reduceMotionRef.current },
      onLanded: petCare.finishJump,
      onDestination: petCare.reachDestination,
      onTapFloor: petCare.tapFloor,
      favoriteSpot: petCare.favoriteSpot,
      interact: petCare.interact,
      needsBowlConfirm: petCare.needsBowlConfirm,
      litterBox: petCare.litterBox,
      throwToy: () => petCare.throwToy(),
      // #421：貓在桌面時丟玩具；答應時 Game Core 已把貓算成在家，不再另外記錄回家。
      outing: {
        phase: () => outingPhaseOf(overlayRef.current?.getState().phase),
        throwToy: () => petCare.throwToy('away'),
        bringHome: (stay) => overlayRef.current?.returnToPlay(adoptedId, stay) ?? Promise.resolve(false),
      },
      reducedMotion: () => reduceMotionRef.current,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      onChange: setHome,
      onSfx: audio.playSfx,
      onCat: audio.playCat,
    });
    homeRef.current = ctrl;
    setHome(ctrl.getState());
    // #408、#421：選了玩具還沒開始玩就把 App 切到背景，回來不補玩；貓在外面時也要聽，所以不跟著首頁是否有貓。
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') ctrl.cancelQueuedToy();
    });
    return () => {
      sub.remove();
      ctrl.dispose();
      if (homeRef.current === ctrl) homeRef.current = null;
    };
  }, [adoptedId]);

  useEffect(() => petCare.start(), [petCare]);
  // #323 PR-2：已領養貓的 Game Session。冷啟動用存檔的 GameState；新領養由共用流程建立並以 v2 單次寫入。
  useEffect(() => {
    const previousId = prevAdoptedIdRef.current;
    prevAdoptedIdRef.current = adoptedId;
    const adopted = flowRef.current.adopted;
    // #421：App 沒收到的回家紀錄只補日記；重置、換貓時直接丟棄（別隻貓的由日記濾掉）。
    const pendingFailed = (e: unknown): void => logEvent('GAME_SESSION', { message: `補記回家失敗：${e instanceof Error ? e.message : String(e)}` });
    if (adoptedId === null || adopted === null) {
      // 本次掛載中離開領養（重置、換貓）才清除；剛掛載即無領養貓時保留持有者的 session。
      if (previousId !== null) {
        void takePendingReturns(getRnOverlayNative(), async () => true).catch(pendingFailed);
        void petCare.forget();
      }
      return undefined;
    }
    void takePendingReturns(getRnOverlayNative(), (returns) => diary.recordReturns(adoptedId, returns)).catch(pendingFailed);
    const bootSave = bootSaveRef.current;
    bootSaveRef.current = null;
    return petCare.openAdopted({ adopted, bootSave, sample: clockRef.current });
  }, [adoptedId, petCare, diary]);
  // 提示文字數秒後自動清除。
  useEffect(() => {
    if (notice === null) return undefined;
    const h = setTimeout(() => setNotice(null), NOTICE_CLEAR_MS);
    return () => clearTimeout(h);
  }, [notice]);

  // 舞台（重新）就緒時清除已送達記錄並重送危急旗標（舞台實例重建後屬性會回預設值）。
  const stageReadyKey = snap !== null && snap.status === 'ready' ? snap.kittenKey : null;
  useEffect(() => {
    if (stageReadyKey === null) return;
    petCare.resyncCritical();
  }, [stageReadyKey, petCare]);

  // #248：放養到桌面。原生服務為單一真相（D7）：初次掛載與 AppState 回前景皆 refresh()。
  const adoptedView = flow.adopted ? flow.adopted.kitten : null;
  const adoptedViewRef = useRef(adoptedView);
  adoptedViewRef.current = adoptedView;
  const [overlayState, setOverlayState] = useState<OverlayState>(INITIAL_OVERLAY_STATE);
  useEffect(() => {
    const deps = createRnOverlayDeps({
      prepareAssets: async (k) => {
        const v = adoptedViewRef.current;
        if (!v || v.kitten.kittenId !== k.kittenId) throw new Error('找不到目前領養的貓');
        return prepareOverlayAssetsFor(v, k.look.bodyLevel);
      },
      onDeparting: () => {
        homeRef.current?.cancelQueuedToy(); // 自己出門也算；只檢查、沒有出門時不取消
        return petCare.beginOuting();
      },
      onReturnedHome: (kittenId, how) => {
        if (how === 'called') audio.playSfx('sfx_cat_door_open');
        return petCare.recordHomeReturn(kittenId, how);
      },
      onWentOut: (kittenId, byItself) => {
        // 手動放養時這裡還在前景，接著才回桌面；自動出門時 App 在背景，控制器不會出聲。
        audio.playSfx('sfx_cat_door_open');
        void petCare.recordWentOut(kittenId, byItself);
      },
      gridPresetStore: createGridPresetStore(kv),
    });
    if (!deps) return undefined; // 非 Android 或 APK 未含模組：不顯示放養入口
    canDrawOverlaysRef.current = () => deps.native.canDrawOverlays();
    const ctrl = createOverlayController(deps);
    overlayRef.current = ctrl;
    ctrl.setStatusText(awayTextRef.current);
    const unsub = ctrl.subscribe(setOverlayState);
    void ctrl.refresh();
    // #370：進入背景時、以及背景中每進入新的時段，判定貓要不要自己出門；#405：回家後停留時間到再出門。
    const tryOuting = (trigger: OutingTrigger): void => {
      const kitten = overlayKittenOf(flowRef.current, bodyLevelRef.current);
      const kittenId = kitten?.kittenId ?? '';
      ctrl
        .tryOuting(trigger, kitten, {
          inBackground: () => AppState.currentState === 'background',
          checkSlot: (permitted) => petCare.checkOuting(kittenId, permitted),
          checkAgain: (permitted) => petCare.canGoOutAgain(kittenId, permitted),
        })
        .then(
          (out) => {
            if (out) logEvent('OUTING', { kittenId });
          },
          (e: unknown) => logEvent('OUTING', { error: e instanceof Error ? e.message : String(e) }),
        );
    };
    const unsubSlot = rnSubscribeOutingSlot(() => tryOuting('slot'));
    const unsubAgain = rnSubscribeOutAgain(() => tryOuting('out_again'));
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void ctrl.refresh();
      else if (st === 'background') tryOuting('background');
    });
    return () => {
      sub.remove();
      unsubSlot();
      unsubAgain();
      unsub();
      ctrl.dispose();
      if (overlayRef.current === ctrl) overlayRef.current = null;
    };
  }, [petCare, kv]);

  const canDrawOverlays = (): Promise<boolean> => canDrawOverlaysRef.current?.() ?? Promise.resolve(false);
  /** 第一次放養的泡泡、說明卡與權限說明。 */
  const [roamIntro, setRoamIntro] = useState(INITIAL_ROAM_INTRO);
  const roam = useMemo(
    () =>
      createRoamIntro({
        kv,
        canRoam: () => canDrawOverlaysRef.current?.() ?? Promise.resolve(false),
        openSettings: () => void overlayRef.current?.openPermissionSettings(),
        start: () => {
          const kitten = overlayKittenOf(flowRef.current, bodyLevelRef.current);
          if (kitten === null) return;
          homeRef.current?.cancelQueuedToy();
          void overlayRef.current?.start(kitten);
        },
        onChange: setRoamIntro,
        log: (message) => logEvent('ROAM_INTRO', { message }),
      }),
    [kv],
  );
  useEffect(() => {
    if (overlayState.phase === 'running') void roam.wentOut();
  }, [roam, overlayState.phase]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void roam.resumed();
    });
    return () => sub.remove();
  }, [roam]);
  /** 開得了門就結束提醒；沒有權限則依 `otherwise` 引導或結束（維持上鎖）。 */
  const answerDoorPrompt = async (otherwise: 'PERMISSION' | null): Promise<void> => {
    const opened = await openDoorIfPermitted(canDrawOverlays, () => homeRef.current?.setDoor(false));
    setDoorPrompt((p) => (p === null || opened || otherwise === null ? null : { ...p, step: otherwise }));
  };
  // #405：從系統設定返回時再檢查一次，仍未授權就維持上鎖。
  useEffect(() => {
    if (doorPrompt?.step !== 'SETTINGS') return undefined;
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void answerDoorPrompt(null);
    });
    return () => sub.remove();
  }, [doorPrompt?.step]);

  // #338：首頁顯示期間，沒互動時的動作由 Game Core 決定（與網頁共用）；放養中室內沒有貓，不詢問。
  const atHome = adoptedId !== null && route === 'FLOW' && overlayState.phase !== 'running' && overlayState.phase !== 'stopping';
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

  /**
   * 依序執行各階段（每階段派發後先存檔再生效；整段期間 busy）。UI 與 deep link 共用此入口。
   * 存檔進行中、紀錄損壞待處理時一律回錯誤（不排隊）；`start` 可指定起始狀態（rebuild 由重置後的狀態開始）。
   */
  const exec = async (stages: readonly PlanStage[], afterOk?: () => void, start?: FlowState): Promise<ActionOutcome> => {
    if (corruptRef.current !== null) return { ok: false, error: 'RECORD_CORRUPT' };
    if (busyRef.current) return { ok: false, error: 'BUSY' };
    busyRef.current = true;
    setBusy(true);
    const t0 = perfNow();
    try {
      try {
        clockRef.current = await sampleClockAsync();
      } catch (e) {
        const msg = `無法取得裝置時鐘：${e instanceof Error ? e.message : String(e)}`;
        setError(msg);
        return { ok: false, error: msg };
      }
      const outcome = await submitPlan(driver, start ?? flowRef.current, stages);
      if (outcome.kind === 'busy') return { ok: false, error: 'BUSY' };
      if (outcome.kind === 'seed-invalid') {
        setError(outcome.message);
        return { ok: false, error: outcome.message };
      }
      const r = outcome.result;
      setFlow(r.state);
      const err = r.ok ? null : flowErrorText(r.error);
      setError(err);
      if (stages.length > 0) R1_TIMING.litterLastMs = perfNow() - t0;
      if (!r.ok) return { ok: false, error: err ?? 'FLOW_ERROR' };
      afterOk?.();
      return { ok: true };
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  const run = (actions: readonly FlowAction[], afterOk?: () => void): void => {
    void exec([() => actions], afterOk);
  };
  const act = (action: FlowAction): void => run([action]);

  const clearUiState = (): void => {
    roam.cancel();
    releaseComposeCaches();
    CARDS_SHOWN.reset();
    setRoute('FLOW');
    setConfirm(null);
    setFatherId(null);
    setMotherId(null);
    setSeed('');
    setName('');
    setSnap(null);
    setHome(INITIAL_HOME);
    setToy(DEFAULT_HOME_TOY);
    setAdoptedCard(false);
    setGuide(null);
  };

  const doReset = async (): Promise<ActionOutcome> => {
    if (busyRef.current) return { ok: false, error: 'BUSY' };
    busyRef.current = true;
    setBusy(true);
    homeRef.current?.cancelQueuedToy();
    try {
      try {
        await overlayRef.current?.stopIfRunning(); // #248／D1：放養中重設須先確認關閉懸浮窗，失敗即中止
      } catch (e: unknown) {
        const msg = `懸浮窗未能停止，未重置（${e instanceof Error ? e.message : String(e)}）`;
        setError(msg);
        return { ok: false, error: msg };
      }
      const restoreSession = petCare.capture(flowRef.current.adopted, clockRef.current);
      await sessionLifecycle.release(); // #325 PR-2c：先停用 session 並等寫入結束，才清除存檔
      try {
        await kv.removeItem(ADOPTED_STORAGE_KEY); // D1：重設後不應再還原已領養貓，刪除失敗即中止
      } catch (e: unknown) {
        restoreSession();
        const msg = `已領養存檔清除失敗，未重置（${e instanceof Error ? e.message : String(e)}）`;
        setError(msg);
        return { ok: false, error: msg };
      }
      setFlow(resetFlow(source, flowRef.current));
      setError(null);
      clearUiState();
      return { ok: true };
    } catch (e: unknown) {
      const msg = `重設失敗（${e instanceof Error ? e.message : String(e)}）`;
      setError(msg);
      return { ok: false, error: msg };
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  /**
   * D1 測試版「清除資料重來」：先 await 停放養懸浮窗 → 清 AsyncStorage（育種紀錄／已領養／上次父母）
   * → 以 CLEAR_BREEDING_RECORD 寫入乾淨紀錄並重置流程 → 導回「拾起你我緣分」。
   */
  const clearAllAndRestart = async (): Promise<void> => {
    if (busyRef.current) return;
    homeRef.current?.cancelQueuedToy();
    const restoreSession = petCare.capture(flowRef.current.adopted, clockRef.current);
    const cleared = await stopThenClearAll(async () => {
      await overlayRef.current?.stopIfRunning();
      await sessionLifecycle.release(); // #325 PR-2c：先停用 session 並等寫入結束，才清除存檔
    }, kv);
    if (!cleared.ok) {
      if (cleared.stage === 'CLEAR') restoreSession();
      setError(cleared.message); // 停止或清除失敗：中止重置，存檔不動／不謊報
      return;
    }
    lastParentsRef.current = null;
    const start = resetFlow(source, flowRef.current);
    if (start.session === undefined) {
      setFlow(start);
      setError(null);
      clearUiState();
      return;
    }
    const out = await exec([() => [{ type: 'CLEAR_BREEDING_RECORD' }]], () => {
      setError(null);
      clearUiState();
    }, start);
    if (!out.ok) restoreSession(); // 畫面仍停在原領養貓
  };

  /** D4：放棄育兒房（已確認）→ 清待領養胎存檔並回「拾起你我緣分」，由預載 effect 套用上次父母（D2）。 */
  const abandonRoom = async (): Promise<void> => {
    if (busyRef.current || corruptRef.current !== null) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const committed = await commitFlowResult({ ok: true, state: abandonPendingLitter(flowRef.current) }, store, null);
      setFlow(committed.state);
      setError(committed.ok ? null : flowErrorText(committed.error));
      setConfirm(null);
    } catch {
      setError(flowErrorText({ code: 'SESSION_PERSIST_FAILED', message: '' }));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const clearCorrupt = async (): Promise<void> => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await store.clear();
      const committed = await commitFlowResult({ ok: true, state: flowRef.current }, store, null);
      setFlow(committed.state);
      setError(committed.ok ? null : flowErrorText(committed.error));
      if (committed.ok) setCorruptBoth(null);
    } catch {
      setError(flowErrorText({ code: 'SESSION_PERSIST_FAILED', message: '' }));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  /** 由頭重走流程到指定步驟（seed 切換、deep link 用）；保留育種紀錄，放棄待領養胎僅在「換父母或指定不同 seed」時發生。 */
  const rebuild = async (parents: Parents, upTo: 'confirm' | 'litter' | 'adopted', seedValue: string, adoptName: string): Promise<ActionOutcome> => {
    const stages: PlanStage[] = [() => [{ type: 'SELECT_PARENTS', ...parents }]];
    if (upTo !== 'confirm') {
      stages.push((s) => [
        {
          type: 'CONFIRM_PAIRING',
          ...(seedValue === '' ? {} : { litterSeed: seedValue }),
          ...(birthNeedsAbandonConfirm(s, seedValue) ? { abandonCurrentLitter: true } : {}),
        },
      ]);
    }
    if (upTo === 'adopted') {
      stages.push(
        (s) => {
          const k = s.litter?.kittens[0];
          return k ? [{ type: 'VIEW_KITTEN', kittenId: k.kitten.kittenId }] : null;
        },
        () => [{ type: 'CHOOSE_KITTEN' }, { type: 'CONFIRM_NAME', name: adoptName }],
      );
    }
    const out = await exec(stages, undefined, resetFlow(source, flowRef.current));
    if (!out.ok && (out.error === 'BUSY' || out.error === 'RECORD_CORRUPT')) return out;
    setFatherId(parents.fatherParentId);
    setMotherId(parents.motherParentId);
    setRoute('FLOW');
    setSnap(null);
    if (!out.ok) return out;
    const st = flowRef.current;
    if (upTo === 'adopted' && st.step !== 'ADOPTED') return { ok: false, error: '流程未能走到領養完成' };
    return { ok: true, data: upTo === 'litter' ? { step: st.step, kittens: st.litter?.kittens.length ?? 0 } : { step: st.step } };
  };

  const currentParents = (): Parents | null => flowRef.current.parents ?? (fatherId && motherId ? { fatherParentId: fatherId, motherParentId: motherId } : (pairs[0] ?? null));

  const switchSeed = async (value: string): Promise<ActionOutcome> => {
    const parents = currentParents();
    if (!parents) return { ok: false, error: '沒有可用的父母配對' };
    const bad = checkSpecifiedSeed(value);
    if (bad !== null) return { ok: false, error: bad };
    setSeed(value);
    if (flowRef.current.step === 'SELECT_PARENTS' || route === 'ENTRY') return { ok: true, data: { seed: value, applied: 'stored' } };
    return rebuild(parents, 'litter', value, name);
  };

  /** 診斷面板 seed 按鈕（D27）：只記住 seed；不放棄待領養胎（中控台不會同時有待領養胎）。 */
  const rememberSeed = (value: string): void => {
    const sel = selectDiagnosticSeed(value, allowed, flowRef.current.step);
    if (sel.ok) setSeed(sel.seed);
  };

  // Deep link：訂閱一次，經 ref 取最新動作。
  const actionsRef = useRef<DeepLinkActions | null>(null);
  actionsRef.current = {
    seed: (v) => switchSeed(v),
    pair: (f, m) => {
      const fallback = pairs[0];
      const parents = f && m ? { fatherParentId: f, motherParentId: m } : fallback ? { fatherParentId: fallback.fatherParentId, motherParentId: fallback.motherParentId } : null;
      if (!parents) return { ok: false, error: '沒有可用的父母配對' };
      return rebuild(parents, 'confirm', seedRef.current, name);
    },
    reset: async () => {
      if (busyRef.current) return { ok: false, error: 'BUSY' };
      return doReset();
    },
    adopt: (n) => {
      const parents = currentParents();
      if (!parents) return { ok: false, error: '沒有可用的父母配對' };
      return rebuild(parents, 'adopted', seedRef.current, n && n !== '' ? n : DEFAULT_ADOPT_NAME);
    },
    litter: () => {
      const parents = currentParents();
      if (!parents) return { ok: false, error: '沒有可用的父母配對' };
      return rebuild(parents, 'litter', seedRef.current, name);
    },
    r1Status: async () => {
      let clock = clockRef.current;
      try {
        clock = await sampleClockAsync();
        clockRef.current = clock;
      } catch {
        // 取不到新樣本時沿用上一次（唯讀查詢不改狀態）
      }
      const f = flowRef.current;
      const st = statusOf(f, clock);
      return {
        ok: true,
        data: {
          r1: f.session !== undefined,
          toolsEnabled: allowed,
          testMode: f.session?.record.testMode === true,
          remaining: st === null || st.testMode ? null : st.remainingLitters,
          limit: st === null ? null : st.limit,
          pending: pendingLitterOf(f) !== null,
          pendingSeed: pendingLitterOf(f)?.litterSeed ?? null,
          anchor: f.session?.record.clockAnchor ?? null,
          clock: { wallMs: clock.wallMs, timezoneOffsetMinutes: clock.timezoneOffsetMinutes, monotonic: clock.monotonic },
          pairing: f.parents ? { father: f.parents.fatherParentId, mother: f.parents.motherParentId } : null,
          step: f.step,
          load: R1_TIMING.sessionLoad,
          loadMs: R1_TIMING.sessionLoadMs,
          clockSamples: R1_TIMING.clockSampleCount,
          saveFailed: R1_TIMING.sessionSaveFailed,
        },
      };
    },
    r1TestMode: async (enabled) => {
      if (flowRef.current.session === undefined) return { ok: false, error: '未啟用 R1 育種紀錄' };
      const out = await exec([() => [{ type: 'SET_TEST_MODE', enabled }]]);
      return out.ok ? { ok: true, data: { testMode: flowRef.current.session?.record.testMode === true } } : out;
    },
    r1Clear: async () => {
      if (flowRef.current.session === undefined) return { ok: false, error: '未啟用 R1 育種紀錄' };
      await overlayRef.current?.stopIfRunning(); // #248：清除紀錄前先關閉懸浮窗
      const out = await exec([() => [{ type: 'CLEAR_BREEDING_RECORD' }]], () => {
        setFatherId(null);
        setMotherId(null);
        setName('');
        releaseComposeCaches();
      });
      return out.ok ? { ok: true, data: { pending: pendingLitterOf(flowRef.current) !== null } } : out;
    },
    litterDigest: () => {
      const l = flowRef.current.litter;
      if (!l) return { ok: false, error: '目前沒有一胎資料' };
      return { ok: true, data: { litterSeed: cutSeed(l.litterSeed), kittens: l.kittens.length, digest: fnv1a32(JSON.stringify(l.kittens.map((k) => k.kitten))) } };
    },
    bridgeFault: (fault) => {
      bridgeTestControls.setFault(fault);
      return { ok: true, data: fault };
    },
    healthTest: (enabled) => {
      bridgeTestControls.setHealthTest(enabled);
      setTestRevision((n) => n + 1);
      petCare.syncCritical();
      return { ok: true, data: { healthTest: enabled } };
    },
    home: async (a) => {
      const ctrl = homeRef.current;
      if (!ctrl) return { ok: false, error: '尚未進入 Home（尚無領養的小貓）' };
      await ctrl[a]();
      // 動作剛完成即讀回 Rive 實際值（Stage 3 驗收主判定：讀回值，非 UI 狀態）
      const st = (await stageRef.current?.readState()) ?? null;
      const ex = (await stageRef.current?.readExpression()) ?? null;
      return {
        ok: true,
        data: {
          ...ctrl.getState(),
          stage: st
            ? { coreAnimIndex: st.coreAnimIndex, isSleeping: st.isSleeping, eyelidExprIndex: ex?.eyelidExprIndex ?? null, mouthExprIndex: ex?.mouthExprIndex ?? null }
            : null,
        },
      };
    },
    read: async () => {
      const st = (await stageRef.current?.readState()) ?? null;
      const ex = (await stageRef.current?.readExpression()) ?? null;
      return {
        ok: true,
        // #186／D8：整個 payload 由純函式建構（compose.last 之 warnings／comparison 有上限），避免 logcat 單行截斷
        data: buildReadPayload({
          stage: st,
          expression: ex,
          home: homeRef.current?.getState() ?? null,
          step: flowRef.current.step,
          composeCount: COMPOSE_LOG.length,
          composeLast: COMPOSE_LOG[COMPOSE_LOG.length - 1] ?? null,
          cardsDone: COMPOSE_LOG.filter((e) => e.purpose === 'card').length,
          cardsShown: CARDS_SHOWN.count(),
          pool: POOL_TIMINGS,
          stageTiming: STAGE_TIMING.snapshotCompact(),
          riveInstances: { created: STAGE_STATS.created, disposed: STAGE_STATS.disposed, failed: STAGE_STATS.failed, live: liveStageCount() },
          r1: { ...R1_TIMING },
        }),
      };
    },
    verifyDecode: (p) => verifyDecode(verifyDeps(), p),
    verifyEncode: (p) => verifyEncode(verifyDeps(), p),
    rect: () => (rectRef.current ? { ok: true, data: rectRef.current } : { ok: false, error: '目前沒有舞台座標（舞台未掛載）' }),
  };
  useEffect(
    () =>
      subscribeDeepLinks((cmd) => {
        const a = actionsRef.current;
        if (!a) return;
        // #182：記錄 deep link 接獲→結果耗時（JS 執行緒被佔住時回應會延遲）
        const t0 = perfNow();
        void handleDeepLink(
          cmd,
          a,
          (event, data) => {
            logEvent(event, data);
            if (event === 'DEEPLINK_RESULT') STAGE_TIMING.recordDeepLink(cmd.cmd, (data as { ok?: boolean }).ok === true, perfNow() - t0);
          },
          { testToolsEnabled: allowed },
        );
      }),
    [],
  );

  // SCR-ADOPT-01：進入流程且仍在 SELECT_PARENTS（重置後、首次進場）時，預載預設推薦父母（或直導未領養胎）
  useEffect(() => {
    if (route !== 'FLOW' || busy || flowRef.current.step !== 'SELECT_PARENTS') return;
    const next = resolveHubEntryState(source, flowRef.current, clockRef.current);
    if (next !== flowRef.current) setFlow(next);
  }, [route, busy, flow.step]);

  // D2：回到「拾起你我緣分」且沒有待選育兒房時，預設為最後一次選擇的父母（無紀錄才用系統預設）
  useEffect(() => {
    const f = flowRef.current;
    if (route !== 'FLOW' || busy || corrupt !== null || f.step !== 'CONFIRM_PAIRING' || pendingLitterOf(f) !== null) return;
    const actions = lastParentsActions(f.parents ?? null, lastParentsRef.current, pairs);
    if (actions.length > 0) run(actions);
  }, [route, busy, flow.step, flow.session]);

  // 命名時先做貓家用圖。貓家的 effect 先執行並取用結果，這裡才交接；因此不可改在 cleanup 取消。
  const earlyStage = useMemo(createAppEarlyStage, []);
  useEffect(() => earlyStage.update(flow), [earlyStage, flow]);
  useEffect(() => earlyStage.dispose, [earlyStage]);

  const screen = screenOf(route, flow);
  useEffect(() => namingScroll.screen(screen), [namingScroll, screen]);
  // 確認視窗只屬於開啟它的畫面：換頁、忙碌或存檔損壞時關閉。
  useEffect(() => resetAsk.cancel(), [resetAsk, screen, locked]);
  // D1／D4：無「開始領養」頁；育兒房左上 ← 由 LitterRoomScreen 自行處理（確認框），故此處不提供上一步。
  const backAllowed: Record<string, (() => void) | null> = {
    ENTRY: null,
    SELECT_PARENTS: null,
    CONFIRM_PAIRING: null,
    LITTER_RESULT: null,
    VIEW_KITTEN: null,
    NAMING: null,
    ADOPTED: null,
  };

  const testMode = flow.session?.record.testMode === true;
  const viewed = flow.litter?.kittens.find((k) => k.kitten.kittenId === flow.viewedKittenId) ?? null;
  const onReset = (): void => {
    setConfirm(null);
    resetAsk.ask();
  };
  // 進不了貓家的異常畫面沒有齒輪，重置放在訊息下方，玩家才不會卡住。
  const missing = (msg: string): React.JSX.Element => (
    <>
      <ErrorBox message={msg} testID="missing-data" />
      {busy ? null : <Button label={HOME_RESET_LABEL} testID="btn-reset" variant="secondary" onPress={onReset} />}
    </>
  );

  let body: React.JSX.Element;
  switch (screen) {
    case 'ENTRY':
      // D1：已無入口頁；保險起見導入流程
      body = missing('正在準備配對中控台…');
      break;
    case 'SELECT_PARENTS':
      // 中控台入口由 effect 預載；無合法配對（預載失敗）時留在此處顯示提示
      body = missing(pairs.length === 0 ? '沒有可用的父母配對' : '正在準備配對中控台…');
      break;
    case 'CONFIRM_PAIRING':
      body = flow.pairingPreview ? (
        <AdoptHubScreen
          preview={flow.pairingPreview}
          pairs={pairs}
          parentViews={parentViews}
          status={statusOf(flow, clockRef.current)}
          picking={picking}
          onPick={setPicking}
          onSwap={(f, m) => {
            lastParentsRef.current = { fatherParentId: f, motherParentId: m };
            void saveLastParents(kv, lastParentsRef.current);
            run(swapParentsActions(f, m));
          }}
          onBirth={() => {
            const cp = currentParents();
            if (cp) {
              lastParentsRef.current = { fatherParentId: cp.fatherParentId, motherParentId: cp.motherParentId };
              void saveLastParents(kv, lastParentsRef.current);
            }
            run([seed === '' ? { type: 'CONFIRM_PAIRING' } : { type: 'CONFIRM_PAIRING', litterSeed: seed }], () => setIntro(true));
          }}
        />
      ) : (
        missing('缺少配對預覽資料')
      );
      break;
    case 'LITTER_RESULT':
    case 'VIEW_KITTEN':
    case 'NAMING': {
      // 三個步驟渲染同一個暖暖育兒房（元件型別與位置相同，選取狀態得以保留）；NAMING 時疊命名彈窗。
      if (!flow.litter) {
        body = missing('缺少一胎資料');
      } else if (screen === 'NAMING' && !viewed) {
        body = missing('找不到這隻小貓');
      } else {
        body = (
          <ReduceMotionContext.Provider value={reduceMotion}>
          <LitterRoomScreen
            key={flow.litter.litterSeed}
            litter={flow.litter}
            parentViews={parentViews ?? undefined}
            kittens={flow.litter.kittens}
            status={statusOf(flow, clockRef.current)}
            preferredKittenId={flow.viewedKittenId ?? null}
            onAbandon={() => void abandonRoom()}
            onAdopt={(id) => run([{ type: 'VIEW_KITTEN', kittenId: id }, { type: 'CHOOSE_KITTEN' }])}
            modal={
              screen === 'NAMING' && viewed ? (
                <NamingModal
                  viewRef={namingRef}
                  kitten={viewed}
                  name={name}
                  error={error}
                  onName={setName}
                  onBack={() => act({ type: 'BACK' })}
                  onConfirm={() => run([{ type: 'CONFIRM_NAME', name }], onNamed)}
                />
              ) : null
            }
            intro={intro ? <BirthTransition durationMs={resolveIntroMs(INTRO_MS, INTRO_MS_TEST, allowed, reduceMotion)} onDone={() => setIntro(false)} /> : null}
          />
          </ReduceMotionContext.Provider>
        );
      }
      break;
    }
    case 'ADOPTED':
      body = flow.adopted ? (
        <HomeScreen
          name={flow.adopted.name}
          kitten={flow.adopted.kitten}
          bodyLevel={bodyLevel}
          diary={<HomeDiary diary={diary} kittenId={flow.adopted.kitten.kitten.kittenId} />}
          audioSwitches={<HomeAudioSwitches audio={audio} />}
          home={home}
          stageRef={stageRef}
          catPosition={catPosition}
          drag={dragTarget}
          snapshot={snap}
          onState={snapshot => {
            setSnap(snapshot);
            // A replacement VM starts at idle even when Home is asleep.
            if (snapshot.justMounted) void homeRef.current?.syncStage();
          }}
          onStageRect={onStageRect}
          onSideReady={onSideReady}
          onPet={region => void homeRef.current?.pet(region)}
          onFloor={roomX => homeRef.current?.tapFloor(roomX)}
          toy={toy}
          onPlay={next => {
            if (!isToyInUse(home)) setToy(next); // 玩具還在用時不換，圖示也不換
            void homeRef.current?.play(next);
          }}
          onDoor={locked => {
            setDoorPrompt(null); // 玩家自己動了家門就不再提醒
            if (locked) return void homeRef.current?.setDoor(true);
            // §8.D：開門需要懸浮窗權限，沒有就引導授權
            void openDoorIfPermitted(canDrawOverlays, () => homeRef.current?.setDoor(false)).then((opened) => {
              if (!opened && adoptedId !== null) setDoorPrompt({ kittenId: adoptedId, step: 'PERMISSION' });
            });
          }}
          doorPrompt={doorPrompt === null || guide !== null ? undefined : { // 開門提醒排在新手引導之後
            step: doorPrompt.step,
            onOpen: () => void answerDoorPrompt('PERMISSION'),
            onOpenSettings: () => {
              setDoorPrompt({ ...doorPrompt, step: 'SETTINGS' });
              void overlayRef.current?.openPermissionSettings();
            },
            onLater: () => setDoorPrompt(null),
          }}
          needs={needs === null ? null : bridgeTestControls.displayNeeds(needs)}
          care={care}
          onBowl={(bowl) => homeRef.current?.tapBowl(bowl)}
          onBowlButton={(button) => void homeRef.current?.pressBowl(button)}
          onLitterBox={() => homeRef.current?.tapLitterBox()}
          onLitterBoxButton={(button) => void homeRef.current?.pressLitterBox(button)}
          onMenuLayout={revealMenu}
          onGuide={() => setGuide('OPEN')}
          onReset={onReset}
          menusClosed={resetAsking}
          notice={futureLocked ? FUTURE_SAVE_NOTICE : notice}
          futureLocked={futureLocked}
          overlay={
            overlayRef.current
              ? {
                  state: overlayState,
                  onStart: () => void roam.press(),
                  hint: roamIntro.bubble && guide === null && !adoptedCard, // 放養泡泡排在新手引導之後
                  onStop: () => void overlayRef.current?.stop(),
                  onOpenSettings: () => void overlayRef.current?.openPermissionSettings(),
                  onGridPreset: (p) => void overlayRef.current?.setGridPreset(p),
                  onPreviewGrid: () => void overlayRef.current?.previewGrid(),
                }
              : undefined
          }
        />
      ) : (
        missing('缺少領養資料')
      );
      break;
    default:
      body = missing('未知畫面');
  }

  const runReset = (): void => {
    void doReset().catch((e: unknown) => {
      setError(`重設失敗（${e instanceof Error ? e.message : String(e)}）`);
    });
  };
  // 首頁不顯示標題列，狀態列在最上方（#380）；避開系統列由原生 MainActivity 處理。
  const noTitleBar = screen === 'ADOPTED';
  /** 領養流程只有配對頁顯示標題（D-UP-01）；其他頁（含挑爸媽的貓屋）的頁名只給螢幕報讀。 */
  const visibleTitle = screen === 'CONFIRM_PAIRING' && picking === null ? SCREEN_TITLES[screen] : null;
  /** 資料來源標籤只在測試工具旗標開啟時顯示（#408）。 */
  const dataSourceLabel = allowed ? flow.dataSource : null;
  /** 命名時鍵盤彈出會縮小畫面：捲到整個命名視窗（含底部兩個按鈕）都看得到。 */
  const revealNaming = ({ nativeEvent }: LayoutChangeEvent): void => {
    if (screen !== 'NAMING') {
      namingScroll.layout();
      return;
    }
    const content = scrollRef.current?.getInnerViewRef();
    if (!content) return;
    const visible = nativeEvent.layout.height;
    namingRef.current?.measureLayout(content, (_x, y, _w, h) => {
      scrollRef.current?.scrollTo({ y: Math.max(0, y + h + 12 - visible), animated: false });
    });
  };
  return (
    <View style={styles.root} testID="app" onLayout={({ nativeEvent: { layout } }) => setSafeSize({ width: layout.width, height: layout.height })}>
      {/* App 只有淺色底：系統深色模式下時間與電量也要用深色字。 */}
      <StatusBar barStyle="dark-content" />
      {visibleTitle === null ? <HiddenTitle title={SCREEN_TITLES[screen]} /> : null}
      {noTitleBar ? null : (
        <View pointerEvents={locked ? 'none' : 'auto'}>
          <TopBar title={visibleTitle} dataSource={dataSourceLabel} onBack={backAllowed[screen] ?? null} />
        </View>
      )}
      {allowed && testMode ? <TestModeBanner /> : null}
      {corrupt !== null ? <CorruptRecordNotice reason={corrupt} disabled={busy} onClear={() => void clearCorrupt()} /> : null}
      <ScrollView ref={scrollRef} onLayout={revealNaming} importantForAccessibility={adoptedCard ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={adoptedCard} onScroll={e => { scrollY.current = e.nativeEvent.contentOffset.y; }} scrollEventThrottle={16} onScrollBeginDrag={namingScroll.drag} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error && screen !== 'NAMING' ? <ErrorBox message={error} testID="flow-error" /> : null}
        <View pointerEvents={locked ? 'none' : 'auto'} testID="body-lock" accessibilityState={{ busy: locked }}>
          {body}
        </View>
        {/* #408：診斷面板只在測試工具旗標開啟時顯示（release 不渲染）。 */}
        {allowed ? (
          <DiagnosticsPanel
            dataSource={flow.dataSource}
            seeds={FIXTURE_SEED_OPTIONS}
            selectedSeed={seed}
            seedEditable={seedButtonsEnabled(allowed, flow.step)}
            onSeedChange={rememberSeed}
            readback={snap ? { coreAnimIndex: snap.coreAnimIndex, isSleeping: snap.isSleeping } : null}
            stageStatus={snap ? `${snap.status}（${snap.kittenKey}）` : '—'}
            stageRect={rect}
          >
            {flow.session !== undefined ? (
              <View pointerEvents={locked ? 'none' : 'auto'}>
                <TestToolsSection
                  testMode={testMode}
                  confirmingClear={confirm === 'clear'}
                  onToggleTestMode={() => act({ type: 'SET_TEST_MODE', enabled: !testMode })}
                  onAskClear={() => setConfirm('clear')}
                  onCancelClear={() => setConfirm(null)}
                  onConfirmClear={() => {
                    setConfirm(null);
                    run([{ type: 'CLEAR_BREEDING_RECORD' }], () => {
                      setFatherId(null);
                      setMotherId(null);
                      setName('');
                      releaseComposeCaches();
                    });
                  }}
                />
              </View>
            ) : null}
            {allowed ? (
              <View pointerEvents={locked ? 'none' : 'auto'}>
                <Button label="清除資料重來（測試版）" testID="btn-clear-all-restart" onPress={() => void clearAllAndRestart()} />
              </View>
            ) : null}
          </DiagnosticsPanel>
        ) : null}
        {noTitleBar ? <PageFooter dataSource={dataSourceLabel} /> : null}
        {allowed ? <Text style={styles.footer}>拾暖伴伴垂直切片（Android）</Text> : null}
      </ScrollView>
      {adoptedCard ? <AdoptedCard reduceMotion={reduceMotion} catSettled={snap?.status === 'ready' || snap?.status === 'error'} onDone={() => setAdoptedCard(false)} /> : null}
      {guide === 'OPEN' && !adoptedCard && screen === 'ADOPTED' ? <HomeGuide roam={overlayRef.current !== null} onClose={() => setGuide(null)} /> : null}
      {screen === 'ADOPTED' && (roamIntro.step === 'ASK' || roamIntro.step === 'PERMISSION') ? <RoamCard step={roamIntro.step} onOk={() => void roam.accept()} onLater={roam.cancel} /> : null}
      <ResetConfirmModal visible={resetAsking && !locked} safeSize={safeSize} onConfirm={() => resetAsk.confirm(runReset)} onCancel={resetAsk.cancel} />
    </View>
  );
}

/**
 * #390 K-2：離開命名畫面後回到頂端；鍵盤較晚收起造成的版面變化也回頂端，直到玩家自己捲動。
 * 不依賴 React Native（test/naming-scroll.test.ts 直接執行原文）。
 */
function createNamingScroll(scrollTop: () => void) {
  let wasNaming = false;
  let pinTop = false;
  return {
    screen(id: string): void {
      if (id === 'NAMING') {
        wasNaming = true;
        pinTop = false;
      } else if (wasNaming) {
        wasNaming = false;
        pinTop = true;
        scrollTop();
      }
    },
    layout(): void {
      if (pinTop) scrollTop();
    },
    drag(): void {
      pinTop = false;
    },
  };
}

/**
 * M-382-11：「重置」先確認；確認只執行一次。
 * 不依賴 React Native（test/reset-confirm.test.ts 直接執行原文）。
 */
function createResetAsk(blocked: () => boolean, show: (open: boolean) => void) {
  let open = false;
  const set = (v: boolean): void => {
    open = v;
    show(v);
  };
  return {
    ask(): void {
      if (!blocked()) set(true);
    },
    cancel(): void {
      set(false);
    },
    confirm(reset: () => void): void {
      if (!open) return;
      set(false);
      reset();
    },
  };
}

/** 一胎摘要用：取前 16 字元避免 read／日誌過長。 */
function cutSeed(v: string): string {
  return v.length > 16 ? v.slice(0, 16) : v;
}

/** FNV-1a 32 位元雜湊（測試與比對用，非密碼學用途）。 */
function fnv1a32(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  content: { padding: 12, paddingBottom: 40 },
  footer: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', marginTop: 12 },
});
