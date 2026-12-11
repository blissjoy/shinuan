/**
 * 垂直切片主程式（Stage 2）：入口 → 選父母（F-2）→ 配對預覽 → 一胎（F-5）→ 看小貓（Rive）→ 命名領養 → Home → 重置。
 *
 * - 流程狀態只透過 `@shinuan/adoption-flow` 之 `dispatchFlowAction`（view-model/flow.ts）派發。
 * - 全站同一時間最多 1 個 Rive 實例（PIT-009）：看小貓／Home 各自只掛一個 CatStage，換頁／換貓即卸載舊的。
 * - 不呼叫任何螢幕方向 API（PIT-004）。
 * - Deep link（shinuanvslice://c?cmd=...）供 Stage 3 驗收腳本驅動，結果以 logEvent 輸出。
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { createInitialFlowState, getSelectableParentPairs, type FlowAction, type FlowState } from '@shinuan/adoption-flow';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import { drive, type PlannedAction } from './app/flow-driver';
import { COMPOSE_LOG, POOL_TIMINGS, releaseComposeCaches } from './compose/compose-service';
import { installRnComposeEnv } from './compose/parts-assets';
import { verifyDecode, verifyEncode, type VerifyDeps } from './debug/codec-verify';
import { createRnVerifyDeps } from './debug/codec-verify-rn';
import { logEvent } from './debug/deeplink';
import { STAGE_TIMING, perfNow } from './perf/stage-timing-runtime';
import { buildReadPayload } from './perf/read-payload';
import { CARDS_SHOWN } from './perf/card-shown-tracker';
import { handleDeepLink, type ActionOutcome, type DeepLinkActions } from './debug/deeplink-handler';
import { subscribeDeepLinks } from './debug/deeplink-listener';
import { createHomeController, type HomeController, type HomeState } from './home/home-actions';
import type { CatStageController, StageRect, StageSnapshot } from './rive-stage/CatStage';
import { STAGE_STATS, liveStageCount } from './rive-stage/stage-controller';
import { DiagnosticsPanel } from './screens/DiagnosticsPanel';
import { ConfirmPairingScreen, EntryScreen, HomeScreen, LitterScreen, NamingScreen, SelectParentsScreen, ViewKittenScreen } from './screens/screens';
import { COLORS, ErrorBox, TopBar } from './screens/ui';
import { SCREEN_TITLES, dispatch, flowErrorText, loadFixture, resetFlow, screenOf, seedsForPair, type LoadedFixture, type UiRoute } from './view-model/flow';

let verifyDepsCache: VerifyDeps | null = null;
const verifyDeps = (): VerifyDeps => (verifyDepsCache ??= createRnVerifyDeps()); // #190 debug 比對指令用（惰性建立）

const DEFAULT_ADOPT_NAME = '小暖';
const INITIAL_HOME: HomeState = { coreAnimIndex: 0, isSleeping: false, feedback: null };

type Parents = { fatherParentId: string; motherParentId: string };
type Boot = { ok: true; loaded: LoadedFixture } | { ok: false; error: string };

function boot(): Boot {
  try {
    installRnComposeEnv();
    return { ok: true, loaded: loadFixture(fixtureJson) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export default function App(): React.JSX.Element {
  const b = useMemo(boot, []);
  return (
    <SafeAreaView style={styles.root}>
      {b.ok ? <Main loaded={b.loaded} /> : <ErrorBox title="啟動失敗" message={b.error} testID="boot-error" />}
    </SafeAreaView>
  );
}

function Main({ loaded }: { loaded: LoadedFixture }): React.JSX.Element {
  const { source, fixture } = loaded;
  const pairs = useMemo(() => getSelectableParentPairs(source), [source]);

  const [route, setRoute] = useState<UiRoute>('ENTRY');
  const [flow, setFlowState] = useState<FlowState>(() => createInitialFlowState(source));
  const [error, setError] = useState<string | null>(null);
  const [fatherId, setFatherId] = useState<string | null>(null);
  const [motherId, setMotherId] = useState<string | null>(null);
  const [seed, setSeedState] = useState('');
  const [name, setName] = useState('');
  const [home, setHome] = useState<HomeState>(INITIAL_HOME);
  const [snap, setSnap] = useState<StageSnapshot | null>(null);
  const [rect, setRect] = useState<StageRect | null>(null);

  const flowRef = useRef(flow);
  const seedRef = useRef(seed);
  const rectRef = useRef<StageRect | null>(null);
  const stageRef = useRef<CatStageController>(null);
  const homeRef = useRef<HomeController | null>(null);

  const setFlow = (f: FlowState): void => {
    flowRef.current = f;
    setFlowState(f);
  };
  const setSeed = (v: string): void => {
    seedRef.current = v;
    setSeedState(v);
  };
  const onStageRect = (r: StageRect | null): void => {
    rectRef.current = r;
    setRect(r);
  };

  const adoptedId = flow.adopted ? flow.adopted.kitten.kitten.kittenId : null;
  useEffect(() => {
    if (adoptedId === null) return undefined;
    const ctrl = createHomeController({
      apply: (i) => stageRef.current?.setCoreAnim(i) ?? Promise.resolve(null),
      setSleeping: (v) => stageRef.current?.setSleeping(v) ?? Promise.resolve(null),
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

  const act = (action: FlowAction): void => {
    const r = dispatch(source, flowRef.current, action);
    setFlow(r.state);
    setError(r.error ? flowErrorText(r.error) : null);
  };

  const doReset = (): void => {
    setFlow(resetFlow(source, flowRef.current));
    releaseComposeCaches();
    CARDS_SHOWN.reset();
    setRoute('ENTRY');
    setError(null);
    setFatherId(null);
    setMotherId(null);
    setSeed('');
    setName('');
    setSnap(null);
    setHome(INITIAL_HOME);
  };

  /** 由頭重走流程到指定步驟（seed 切換、deep link 用）。 */
  const rebuild = (parents: Parents, upTo: 'confirm' | 'litter' | 'adopted', seedValue: string, adoptName: string): ActionOutcome => {
    const plan: PlannedAction[] = [{ type: 'SELECT_PARENTS', ...parents }];
    if (upTo !== 'confirm') plan.push(seedValue === '' ? { type: 'CONFIRM_PAIRING' } : { type: 'CONFIRM_PAIRING', litterSeed: seedValue });
    if (upTo === 'adopted') {
      plan.push(
        (s) => {
          const k = s.litter?.kittens[0];
          return k ? { type: 'VIEW_KITTEN', kittenId: k.kitten.kittenId } : null;
        },
        { type: 'CHOOSE_KITTEN' },
        { type: 'CONFIRM_NAME', name: adoptName },
      );
    }
    const r = drive(source, resetFlow(source, flowRef.current), plan);
    setFlow(r.state);
    setError(r.error ? flowErrorText(r.error) : null);
    setFatherId(parents.fatherParentId);
    setMotherId(parents.motherParentId);
    setRoute('FLOW');
    setSnap(null);
    if (r.error) return { ok: false, error: flowErrorText(r.error) };
    if (upTo === 'adopted' && r.state.step !== 'ADOPTED') return { ok: false, error: '流程未能走到領養完成' };
    return { ok: true, data: upTo === 'litter' ? { step: r.state.step, kittens: r.state.litter?.kittens.length ?? 0 } : { step: r.state.step } };
  };

  const currentParents = (): Parents | null => flowRef.current.parents ?? (fatherId && motherId ? { fatherParentId: fatherId, motherParentId: motherId } : (pairs[0] ?? null));

  const switchSeed = (value: string): ActionOutcome => {
    const parents = currentParents();
    if (!parents) return { ok: false, error: '沒有可用的父母配對' };
    if (!seedsForPair(fixture, parents.fatherParentId, parents.motherParentId).includes(value)) return { ok: false, error: `此配對沒有 seed ${value}` };
    setSeed(value);
    if (flowRef.current.step === 'SELECT_PARENTS' || route === 'ENTRY') return { ok: true, data: { seed: value, applied: 'stored' } };
    return rebuild(parents, 'litter', value, name);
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
    reset: () => {
      doReset();
      return { ok: true };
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
        void handleDeepLink(cmd, a, (event, data) => {
          logEvent(event, data);
          if (event === 'DEEPLINK_RESULT') STAGE_TIMING.recordDeepLink(cmd.cmd, (data as { ok?: boolean }).ok === true, perfNow() - t0);
        });
      }),
    [],
  );

  const screen = screenOf(route, flow);
  const backAllowed: Record<string, (() => void) | null> = {
    ENTRY: null,
    SELECT_PARENTS: () => setRoute('ENTRY'),
    CONFIRM_PAIRING: () => act({ type: 'BACK' }),
    LITTER_RESULT: () => act({ type: 'BACK' }),
    VIEW_KITTEN: () => act({ type: 'BACK' }),
    NAMING: () => act({ type: 'BACK' }),
    ADOPTED: null,
  };

  const seedParents = currentParents();
  const seeds = seedParents ? seedsForPair(fixture, seedParents.fatherParentId, seedParents.motherParentId) : [];
  const viewed = flow.litter?.kittens.find((k) => k.kitten.kittenId === flow.viewedKittenId) ?? null;
  const missing = (msg: string): React.JSX.Element => <ErrorBox message={msg} testID="missing-data" />;

  let body: React.JSX.Element;
  switch (screen) {
    case 'ENTRY':
      body = <EntryScreen onStart={() => setRoute('FLOW')} />;
      break;
    case 'SELECT_PARENTS':
      body = (
        <SelectParentsScreen
          pairs={pairs}
          fatherId={fatherId}
          motherId={motherId}
          onPickFather={setFatherId}
          onPickMother={setMotherId}
          onNext={() => fatherId && motherId && act({ type: 'SELECT_PARENTS', fatherParentId: fatherId, motherParentId: motherId })}
        />
      );
      break;
    case 'CONFIRM_PAIRING':
      body = flow.pairingPreview ? (
        <ConfirmPairingScreen preview={flow.pairingPreview} onBirth={() => act(seed === '' ? { type: 'CONFIRM_PAIRING' } : { type: 'CONFIRM_PAIRING', litterSeed: seed })} />
      ) : (
        missing('缺少配對預覽資料')
      );
      break;
    case 'LITTER_RESULT':
      body = flow.litter ? <LitterScreen litter={flow.litter} onOpen={(id) => act({ type: 'VIEW_KITTEN', kittenId: id })} /> : missing('缺少一胎資料');
      break;
    case 'VIEW_KITTEN':
      body =
        viewed && flow.litter ? (
          <ViewKittenScreen
            litter={flow.litter}
            kitten={viewed}
            stageRef={stageRef}
            snapshot={snap}
            onState={setSnap}
            onStageRect={onStageRect}
            onAdopt={() => act({ type: 'CHOOSE_KITTEN' })}
            onSwitch={(id) => act({ type: 'VIEW_KITTEN', kittenId: id })}
          />
        ) : (
          missing('找不到這隻小貓')
        );
      break;
    case 'NAMING':
      body = viewed ? (
        <NamingScreen kitten={viewed} name={name} error={error} onName={setName} onConfirm={() => act({ type: 'CONFIRM_NAME', name })} />
      ) : (
        missing('找不到這隻小貓')
      );
      break;
    case 'ADOPTED':
      body = flow.adopted ? (
        <HomeScreen
          name={flow.adopted.name}
          kitten={flow.adopted.kitten}
          home={home}
          stageRef={stageRef}
          snapshot={snap}
          onState={setSnap}
          onStageRect={onStageRect}
          onPet={() => void homeRef.current?.pet()}
          onEat={() => void homeRef.current?.eat()}
          onSleepToggle={() => void (home.isSleeping ? homeRef.current?.wake() : homeRef.current?.sleep())}
          onWater={() => void homeRef.current?.water()}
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
      <TopBar title={SCREEN_TITLES[screen]} dataSource={flow.dataSource} onBack={backAllowed[screen] ?? null} onReset={doReset} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {error && screen !== 'NAMING' ? <ErrorBox message={error} testID="flow-error" /> : null}
        {body}
        <DiagnosticsPanel
          dataSource={flow.dataSource}
          seeds={seeds}
          selectedSeed={seed}
          onSeedChange={(v) => void switchSeed(v)}
          readback={snap ? { coreAnimIndex: snap.coreAnimIndex, isSleeping: snap.isSleeping } : null}
          stageStatus={snap ? `${snap.status}（${snap.kittenKey}）` : '—'}
          stageRect={rect}
        />
        <Text style={styles.footer}>拾暖伴伴垂直切片（Android）</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.paper },
  content: { padding: 12, paddingBottom: 40 },
  footer: { fontSize: 12, color: COLORS.textSecondary, textAlign: 'center', marginTop: 12 },
});
