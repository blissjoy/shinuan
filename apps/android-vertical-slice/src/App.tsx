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
import { AppState, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { overlayBodyOf, prepareOverlayAssetsFor } from './overlay/overlay-assets';
import {
  INITIAL_OVERLAY_STATE,
  createOverlayController,
  createRnOverlayDeps,
  type OverlayController,
  type OverlayState,
} from './overlay/overlay-bridge';
import { bridgeTestControls, planSessionAttach, sessionLifecycle } from './overlay/behavior-bridge-install';
import { sessionHost } from './game-session/session-host';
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
import { createCriticalPusher, createForegroundTicker, createTickRunner } from './app/foreground-ticker';
import { buildLiveSource, layerKeysFromFileNames } from './boot/live-source';
import { COMPOSE_LOG, POOL_TIMINGS, releaseComposeCaches } from './compose/compose-service';
import { PART_ASSETS, installRnComposeEnv } from './compose/parts-assets';
import { verifyDecode, verifyEncode, type VerifyDeps } from './debug/codec-verify';
import { createRnVerifyDeps } from './debug/codec-verify-rn';
import { logEvent } from './debug/deeplink';
import { R1_TIMING, STAGE_TIMING, perfNow } from './perf/stage-timing-runtime';
import { buildReadPayload } from './perf/read-payload';
import { CARDS_SHOWN } from './perf/card-shown-tracker';
import { handleDeepLink, type ActionOutcome, type DeepLinkActions } from './debug/deeplink-handler';
import { subscribeDeepLinks } from './debug/deeplink-listener';
import { createSeededRandom } from '@shinuan/game-core';
import type { KittenView } from '@shinuan/adoption-flow';
import { createGameSession, SAVE_FAILED_MESSAGE, type GameSession, type NeedsAndCoins } from './game-session/game-session';
import { createHomeController, keepShownNeeds, outcomeFromSession, type HomeController, type HomeState, type InteractKind, type InteractOutcome } from './home/home-actions';
import { createClockSampler } from './platform/clock';
import { seedButtonsEnabled, selectDiagnosticSeed } from './platform/diagnostic-seed';
import { createAsyncStorageSessionStore, createUxKeyValueStorage, instrumentSessionStore } from './platform/session-store';
import {
  ADOPTED_STORAGE_KEY,
  abandonPendingLitter,
  buildAdoptedGameState,
  loadAdoptedSave,
  serializeAdoptedV2,
  stopThenClearAll,
  hasPendingLitter,
  lastParentsActions,
  loadPersistedUx,
  saveLastParents,
  startupRoute,
  type AdoptedSaveLoad,
  type LastParents,
  type PersistedUx,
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
  TestModeBanner,
  TestToolsSection,
} from './screens/r1-ui';
import { AdoptHubScreen } from './screens/hub-ui';
import { HomeScreen } from './screens/screens';
import { BirthTransition, LitterRoomScreen, NamingModal } from './screens/litter-room-ui';
import { swapParentsActions } from './view-model/hub';
import { Button, COLORS, ErrorBox, TopBar } from './screens/ui';
import { SCREEN_TITLES, flowErrorText, resetFlow, screenOf, type UiRoute } from './view-model/flow';
import {
  FIXTURE_SEED_OPTIONS,
  createFlowDriver,
  checkSpecifiedSeed,
  createSeedProvider,
  pendingLitterOf,
  showSiblingNotice,
  statusOf,
  type LiveSeedProvider,
} from './view-model/r1';
import { birthNeedsAbandonConfirm } from './view-model/abandon-confirm';

let verifyDepsCache: VerifyDeps | null = null;
const verifyDeps = (): VerifyDeps => (verifyDepsCache ??= createRnVerifyDeps()); // #190 debug 比對指令用（惰性建立）

const DEFAULT_ADOPT_NAME = '小暖';
const INITIAL_HOME: HomeState = { coreAnimIndex: 0, isSleeping: false, feedback: null };
/** D-263-39：存檔為較新版本時不遷移、不覆寫，首頁顯示此提示並停用互動。 */
export const FUTURE_SAVE_NOTICE = '存檔版本較新，請更新 App';
const NOTICE_CLEAR_MS = 4000;

/** 執行期 rng 種子（D-263-10）：由呼叫端以時鐘樣本提供，Game Core 內不取亂數種子。 */
const runtimeRng = (wallMs: number) => createSeededRandom(`runtime-${Math.max(0, Math.floor(wallMs)).toString(36)}`);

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

function Main({ boot }: { boot: ReadyBoot }): React.JSX.Element {
  const { source, store, seedProvider, allowed } = boot;
  const pairs = useMemo(() => getSelectableParentPairs(source), [source]);
  const parentViews = useMemo(() => (typeof source.listParents === 'function' ? source.listParents() : null), [source]);

  const reduceMotion = useSystemReduceMotion();
  // D1：移除開始領養過渡頁，啟動即進流程（依 startupRoute 已決定 flow.step）
  const [route, setRoute] = useState<UiRoute>('FLOW');
  const kv = useMemo(() => createUxKeyValueStorage(), []);
  /** 最後一次選定的父母（D2）；僅在使用者換爸媽或按誕生時更新。 */
  const lastParentsRef = useRef<LastParents | null>(boot.persisted.lastParents);
  const [flow, setFlowState] = useState<FlowState>(boot.flow);
  const [error, setError] = useState<string | null>(boot.initialError);
  const [fatherId, setFatherId] = useState<string | null>(null);
  const [motherId, setMotherId] = useState<string | null>(null);
  const [seed, setSeedState] = useState('');
  const [name, setName] = useState('');
  const [home, setHome] = useState<HomeState>(INITIAL_HOME);
  const [snap, setSnap] = useState<StageSnapshot | null>(null);
  const [rect, setRect] = useState<StageRect | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [intro, setIntro] = useState(false);
  const [corrupt, setCorrupt] = useState<string | null>(boot.corruptReason);
  const [needs, setNeeds] = useState<NeedsAndCoins | null>(null);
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
  const clockRef = useRef<ClockSample>(boot.clock);
  /** 同步忙碌旗標（setState 為非同步，不能用來擋住連點）；存檔進行中任何新操作一律不執行。 */
  const busyRef = useRef(false);
  /** 本次畫面掛載中前一個領養貓 id；用以分辨「換貓／離開領養」與單純卸載。 */
  const prevAdoptedIdRef = useRef<string | null>(null);
  const bootSaveRef = useRef<AdoptedSaveLoad | null>(boot.save);
  const futureLockedRef = useRef(boot.save.kind === 'future');
  /** 單一寫入者：取樣＋dispatch＋存檔（含回前景補算）依序執行，避免兩次取樣亂序而造成人為時鐘回撥。 */
  const chainRef = useRef<Promise<unknown>>(Promise.resolve());
  const runSerial = <T,>(job: () => Promise<T>): Promise<T> => {
    const p = chainRef.current.then(job, job);
    chainRef.current = p.catch(() => undefined);
    return p;
  };
  const logSession = (m: string): void => logEvent('GAME_SESSION', { message: m });
  // #188：每次 session 結算後讀 Game Core display.isHealthCritical 推給舞台（值變才寫入；App 不以健康數值自行判斷）。
  const criticalPusher = useMemo(
    () => createCriticalPusher((v) => stageRef.current?.setHealthCritical(v) ?? Promise.resolve(null), (e) => logEvent('GAME_SESSION', { message: `危急旗標推送失敗：${e instanceof Error ? e.message : String(e)}` })),
    [],
  );
  const syncCritical = (): void => {
    const sess = sessionHost.getSession();
    if (sess === null) return;
    // N1：讀 getViewModel() 的同步例外也不得成為未處理 rejection。
    try {
      void criticalPusher.sync(bridgeTestControls.displayCritical(sess.getEngine().getViewModel().display.isHealthCritical)).catch(() => undefined);
    } catch (e) {
      logEvent('GAME_SESSION', { message: `讀取危急旗標失敗：${e instanceof Error ? e.message : String(e)}` });
    }
  };
  const syncCriticalRef = useRef(syncCritical);
  syncCriticalRef.current = syncCritical;
  /**
   * 互動結算入口（D-263-34；與懸浮窗橋接共用同一 session 與寫入佇列）：
   * 先取樣時鐘，再交 Game Session 的 `applyInteraction`；失敗（儲存失敗／時鐘回撥／存檔版本較新）回 `ok:false` 與提示文字。
   */
  const interact = (kind: InteractKind): Promise<InteractOutcome> =>
    runSerial(async (): Promise<InteractOutcome> => {
      const sess = sessionHost.getSession();
      if (sess === null) return { ok: false, message: futureLockedRef.current ? FUTURE_SAVE_NOTICE : SAVE_FAILED_MESSAGE };
      let sample: ClockSample;
      try {
        sample = await sampleClockAsync();
      } catch (e) {
        return { ok: false, message: `無法取得裝置時鐘：${e instanceof Error ? e.message : String(e)}` };
      }
      const r = await sess.applyInteraction(kind, sample);
      setNeeds(r.needsAndCoins);
      syncCritical();
      return outcomeFromSession(r);
    });
  const interactRef = useRef(interact);
  interactRef.current = interact;
  const corruptRef = useRef<string | null>(boot.corruptReason);
  const driver = useMemo(() => createFlowDriver({ source, store, seedProvider, sampleClock: () => clockRef.current }), [source, store, seedProvider]);
  const locked = busy || corrupt !== null;

  const setFlow = (f: FlowState): void => {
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
      interact: (k) => interactRef.current(k),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      onChange: setHome,
    });
    homeRef.current = ctrl;
    setHome(ctrl.getState());
    return () => {
      ctrl.dispose();
      if (homeRef.current === ctrl) homeRef.current = null;
    };
  }, [adoptedId]);

  // #323 PR-2：已領養貓的 Game Session。冷啟動用存檔的 GameState（v1 已於啟動時遷移）；新領養以 adoptKnownKitten 建立並以 v2 單次寫入。
  // #325 PR-2c：session 由模組層 `sessionHost` 持有（懸浮窗橋接共用）；畫面卸載不清除，同一隻貓重新掛載時沿用。
  const showSession = (sess: GameSession): void => {
    setNeeds(sess.getNeedsAndCoins());
    syncCriticalRef.current();
  };
  const attachSession = (initialState: Parameters<typeof createGameSession>[0]['initialState'], sample: ClockSample, kitten: KittenView): void => {
    const sess = sessionHost.ensure(kitten.kitten.kittenId, () =>
      createGameSession({ config: source.r1.config, initialState, kitten, kv, rng: runtimeRng(sample.wallMs), initialSample: sample, log: logSession }),
    );
    if (sess !== null) showSession(sess);
  };
  useEffect(() => {
    const previousId = prevAdoptedIdRef.current;
    prevAdoptedIdRef.current = adoptedId;
    if (adoptedId === null) {
      // 本次掛載中離開領養（重置、換貓）才清除；剛掛載即無領養貓時保留持有者的 session。
      if (previousId !== null) void sessionLifecycle.release();
      return undefined;
    }
    let cancelled = false;
    const config = source.r1.config;
    const bs = bootSaveRef.current;
    bootSaveRef.current = null;
    const a = flowRef.current.adopted;
    if (a === null) return undefined;
    const held = sessionHost.getSession();
    const plan = planSessionAttach({ bootSave: bs, heldPetId: held?.getEngine().getState().pet.id ?? null, adoptedId });
    if (plan === 'future') {
      sessionHost.lockForFutureSave();
      futureLockedRef.current = true;
      setFutureLocked(true);
    } else if (plan === 'reuse' && held !== null) {
      showSession(held);
    } else if (plan === 'boot' && bs?.kind === 'ok') {
      attachSession(bs.gameState, boot.clock, bs.adopted.kitten);
      if (bs.saveFailed) setNotice(SAVE_FAILED_MESSAGE);
    } else {
      // 換貓：先停用舊 session 並等其寫入結束，才寫入新貓的存檔。
      const released = sessionLifecycle.release();
      const alive = sessionLifecycle.token();
      void (async () => {
        await released;
        let sample = clockRef.current;
        try {
          sample = await sampleClockAsync();
        } catch {
          // 取不到新樣本時沿用最近一次（領養當下已取樣）
        }
        if (cancelled || !alive()) return;
        const built = buildAdoptedGameState(config, { name: a.name, kitten: a.kitten }, sample, logSession);
        if (!built.ok) {
          logSession(`領養後建立 GameState 失敗（${built.reason}）`);
          setNotice(SAVE_FAILED_MESSAGE);
          return;
        }
        let saveFailed = false;
        try {
          await sessionLifecycle.write(() => kv.setItem(ADOPTED_STORAGE_KEY, serializeAdoptedV2({ name: a.name, kitten: a.kitten, gameState: built.state })));
        } catch (e) {
          logSession(`領養存檔寫入失敗（${e instanceof Error ? e.message : String(e)}）；以記憶體狀態繼續`);
          saveFailed = true;
        }
        if (cancelled || !alive()) return;
        attachSession(built.state, sample, a.kitten);
        if (saveFailed) setNotice(SAVE_FAILED_MESSAGE);
      })();
    }
    return () => {
      cancelled = true;
      futureLockedRef.current = false;
      setFutureLocked(false);
      setNeeds(null);
    };
  }, [adoptedId]);

  // #325 PR-2c：懸浮窗橋接結算後更新需求列與危急旗標（叫回家後首頁數值即為最新）。
  useEffect(
    () =>
      sessionHost.subscribe((sess) => {
        const next = sess.getNeedsAndCoins();
        setNeeds((prev) => keepShownNeeds(prev, next));
        syncCriticalRef.current();
      }),
    [],
  );

  /** 重置前記下目前 session；清除存檔失敗而中止時呼叫回傳的函式還原。 */
  const captureSession = (): (() => void) => {
    const held = sessionHost.getSession();
    const locked = sessionHost.isFutureLocked();
    const adopted = flowRef.current.adopted;
    return () => {
      if (locked) sessionHost.lockForFutureSave();
      else if (held !== null && adopted !== null) attachSession(held.getEngine().getState(), clockRef.current, adopted.kitten);
    };
  };

  // 提示文字數秒後自動清除。
  useEffect(() => {
    if (notice === null) return undefined;
    const h = setTimeout(() => setNotice(null), NOTICE_CLEAR_MS);
    return () => clearTimeout(h);
  }, [notice]);

  // 回前景：advanceTo(now) 依 Game Core 規則一次補算並寫回（D-263-36、38；不設上限、不限制時間調快）。
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      void runSerial(async () => {
        const sess = sessionHost.getSession();
        if (sess === null) return;
        let sample: ClockSample;
        try {
          sample = await sampleClockAsync();
        } catch {
          return;
        }
        const r = await sess.advanceToForeground(sample);
        setNeeds(r.needsAndCoins);
        syncCriticalRef.current();
        if (!r.ok) setNotice(r.message);
        else if (r.saveFailed) setNotice(SAVE_FAILED_MESSAGE);
      }).catch((e: unknown) => logEvent('GAME_SESSION', { message: `回前景補算失敗：${e instanceof Error ? e.message : String(e)}` }));
    });
    return () => sub.remove();
  }, []);

  // P-7 T1：前景每 60 秒推進時間（不寫存檔）；背景停止，回前景重啟（回前景另有 advanceToForeground 補算並寫回）。
  useEffect(() => {
    let disposed = false;
    const tick = createTickRunner({
      enqueue: runSerial,
      sample: () => sampleClockAsync(),
      advanceInMemory: async (sample: ClockSample) => {
        const sess = sessionHost.getSession();
        return sess === null ? null : sess.advanceInMemory(sample);
      },
      onResult: (r) => {
        if (r === null) return;
        setNeeds(r.needsAndCoins);
        syncCriticalRef.current();
      },
      isDisposed: () => disposed,
      onError: (e) => logEvent('GAME_SESSION', { message: `前景推進失敗：${e instanceof Error ? e.message : String(e)}` }),
    });
    const ticker = createForegroundTicker({
      appState: AppState,
      setInterval: (fn, ms) => setInterval(fn, ms),
      clearInterval: (h) => clearInterval(h as ReturnType<typeof setInterval>),
      onTick: () => {
        void tick();
      },
    });
    return () => {
      disposed = true;
      ticker.dispose();
    };
  }, []);

  // 舞台（重新）就緒時清除已送達記錄並重送危急旗標（舞台實例重建後屬性會回預設值）。
  const stageReadyKey = snap !== null && snap.status === 'ready' ? snap.kittenKey : null;
  useEffect(() => {
    if (stageReadyKey === null) return;
    criticalPusher.reset();
    syncCriticalRef.current();
  }, [stageReadyKey, criticalPusher]);

  // #248：放養到桌面。原生服務為單一真相（D7）：初次掛載與 AppState 回前景皆 refresh()。
  const adoptedView = flow.adopted ? flow.adopted.kitten : null;
  const adoptedViewRef = useRef(adoptedView);
  adoptedViewRef.current = adoptedView;
  const overlayRef = useRef<OverlayController | null>(null);
  const [overlayState, setOverlayState] = useState<OverlayState>(INITIAL_OVERLAY_STATE);
  useEffect(() => {
    const deps = createRnOverlayDeps(async (k) => {
      const v = adoptedViewRef.current;
      if (!v || v.kitten.kittenId !== k.kittenId) throw new Error('找不到目前領養的貓');
      return prepareOverlayAssetsFor(v);
    });
    if (!deps) return undefined; // 非 Android 或 APK 未含模組：不顯示放養入口
    const ctrl = createOverlayController(deps);
    overlayRef.current = ctrl;
    const unsub = ctrl.subscribe(setOverlayState);
    void ctrl.refresh();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') void ctrl.refresh();
    });
    return () => {
      sub.remove();
      unsub();
      ctrl.dispose();
      if (overlayRef.current === ctrl) overlayRef.current = null;
    };
  }, []);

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
  };

  const doReset = async (): Promise<ActionOutcome> => {
    if (busyRef.current) return { ok: false, error: 'BUSY' };
    busyRef.current = true;
    setBusy(true);
    try {
      try {
        await overlayRef.current?.stopIfRunning(); // #248／D1：放養中重設須先確認關閉懸浮窗，失敗即中止
      } catch (e: unknown) {
        const msg = `懸浮窗未能停止，未重置（${e instanceof Error ? e.message : String(e)}）`;
        setError(msg);
        return { ok: false, error: msg };
      }
      const restoreSession = captureSession();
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
    const restoreSession = captureSession();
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
      syncCriticalRef.current();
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

  const screen = screenOf(route, flow);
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
  const missing = (msg: string): React.JSX.Element => <ErrorBox message={msg} testID="missing-data" />;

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
                  kitten={viewed}
                  name={name}
                  error={error}
                  showSibling={showSiblingNotice(flow)}
                  onName={setName}
                  onBack={() => act({ type: 'BACK' })}
                  onConfirm={() => act({ type: 'CONFIRM_NAME', name })}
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
          home={home}
          stageRef={stageRef}
          snapshot={snap}
          onState={snapshot => {
            setSnap(snapshot);
            // A replacement VM starts at idle even when Home is asleep.
            if (snapshot.justMounted) void homeRef.current?.syncStage();
          }}
          onStageRect={onStageRect}
          onPet={region => void homeRef.current?.pet(region)}
          onEat={() => void homeRef.current?.eat()}
          onSleepToggle={() => void (home.isSleeping ? homeRef.current?.wake() : homeRef.current?.sleep())}
          onWater={() => void homeRef.current?.water()}
          needs={needs === null ? null : bridgeTestControls.displayNeeds(needs)}
          notice={futureLocked ? FUTURE_SAVE_NOTICE : notice}
          futureLocked={futureLocked}
          overlay={
            overlayRef.current
              ? {
                  state: overlayState,
                  onStart: () => {
                    const { kitten } = flow.adopted!.kitten;
                    void overlayRef.current?.start({ kittenId: kitten.kittenId, kittenName: flow.adopted!.name, body: overlayBodyOf(kitten.genetics.appearance) });
                  },
                  onStop: () => void overlayRef.current?.stop(),
                  onGoDesktop: () => void overlayRef.current?.goToDesktop(),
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

  return (
    <View style={styles.root} testID="app">
      <View pointerEvents={locked ? 'none' : 'auto'}>
        <TopBar
          title={SCREEN_TITLES[screen]}
          dataSource={flow.dataSource}
          onBack={backAllowed[screen] ?? null}
          onReset={() => {
            void doReset().catch((e: unknown) => {
              setError(`重設失敗（${e instanceof Error ? e.message : String(e)}）`);
            });
          }}
        />
      </View>
      {allowed && testMode ? <TestModeBanner /> : null}
      {corrupt !== null ? <CorruptRecordNotice reason={corrupt} disabled={busy} onClear={() => void clearCorrupt()} /> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error && screen !== 'NAMING' ? <ErrorBox message={error} testID="flow-error" /> : null}
        <View pointerEvents={locked ? 'none' : 'auto'} testID="body-lock" accessibilityState={{ busy: locked }}>
          {body}
        </View>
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
          {allowed && flow.session !== undefined ? (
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
        <Text style={styles.footer}>拾暖伴伴垂直切片（Android）</Text>
      </ScrollView>
    </View>
  );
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
