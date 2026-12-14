/**
 * 垂直切片主程式：入口 → 選父母（F-2）→ 配對預覽 → 一胎（F-5）→ 單隻小貓（Rive）→ 命名 → Home（只播 idle）→ 重置。
 * 流程狀態只透過 `@shinuan/adoption-flow` 派發（核心單一真相）；UI 不計算遺傳、不重抽 seed。
 * #212 PR-3：資料來源改為 live（CORE-SIM），R1 每日 3 胎／待領養胎／測試工具由 `view-model/r1.ts` 的提交佇列串接，
 * 一律「先存檔、再生效」，存檔進行中停用操作（AC-19）。
 */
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
import { useEffect, useMemo, useRef, useState } from 'react';
import { releaseComposeCaches } from './compositing/compose-service';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { AbandonConfirm, CorruptRecordNotice, NextLitterOptions, RemainingLitters, TestModeBanner, TestToolsSection } from './components/r1-ui';
import { Button, ErrorBanner, TopBar } from './components/ui';
import { withCatRoomMock } from './debug/cat-room-mock';
import { withEasterEggMock } from './debug/litter-egg-mock';
import { VS_DEBUG, notifyDebug } from './debug/vs-debug';
import { HubScreen } from './screens/hub';
import { BirthTransition, LitterRoomScreen, NamingModal } from './screens/litter-room';
import { EntryScreen, HomeScreen, PlaceholderScreen } from './screens/screens';
import { SCREEN_TITLES, flowErrorText, resetFlow, screenOf, type UiRoute } from './view-model/flow';
import { swapParentsActions } from './view-model/hub';
import {
  FIXTURE_SEED_OPTIONS,
  birthIsResume,
  birthNeedsAbandonConfirm,
  canResumePendingLitter,
  createFlowDriver,
  remainingLittersText,
  resumeActions,
  showSiblingNotice,
  statusOf,
  type LiveSeedProvider,
} from './view-model/r1';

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
}

type ConfirmKind = 'redraw' | 'next-options' | 'birth' | 'clear' | null;

/** VFX-03 誕生過場時長：一般 1.2 秒；prefers-reduced-motion 或測試工具開啟時縮短（保留可觀測）。 */
function introDurationMs(testToolsAllowed: boolean): number {
  const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return reduced || testToolsAllowed ? 350 : 1200;
}

/** fieldset 以 inline style 去除預設外觀（`app.css` 不在本單授權範圍）。 */
const BUSY_FIELDSET_STYLE = { border: 0, margin: 0, padding: 0, minWidth: 0, display: 'contents' } as const;

export function App({ source, initialFlow, store, seedProvider, sampleClock, testToolsAllowed, corruptReason, initialError }: AppProps): React.JSX.Element {
  const [route, setRoute] = useState<UiRoute>('ENTRY');
  const [returnRoute, setReturnRoute] = useState<UiRoute>('ENTRY');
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
    if (route !== 'FLOW' || flow.step !== 'SELECT_PARENTS') return;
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

  const reset = (): void => {
    if (driver.isBusy()) return;
    apply(resetFlow(source, flowRef.current), null);
    releaseComposeCaches();
    setRoute('ENTRY');
    setReturnRoute('ENTRY');
    setConfirm(null);
    setPicking(null);
    setSeed('');
    setName('');
  };

  /** 進入中控台：未領養胎直導 LITTER_RESULT，否則預載預設推薦配對（`resolveHubEntryState`）。 */
  const enterHub = (): void => {
    setRoute('FLOW');
    const cur = flowRef.current;
    if (cur.step !== 'SELECT_PARENTS' && cur.step !== 'CONFIRM_PAIRING') return;
    const next = resolveHubEntryState(source, cur, sampleClock());
    if (next !== cur) apply(next, null);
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
  const backAllowed: Record<string, (() => void) | null> = {
    ENTRY: null,
    SHOP: () => setRoute(returnRoute),
    SETTINGS: () => setRoute(returnRoute),
    SELECT_PARENTS: () => setRoute('ENTRY'),
    CONFIRM_PAIRING: () => (picking !== null ? setPicking(null) : setRoute('ENTRY')),
    LITTER_RESULT: () => act({ type: 'BACK' }),
    VIEW_KITTEN: () => void run([{ type: 'BACK' }, { type: 'BACK' }]),
    NAMING: () => act({ type: 'BACK' }),
    ADOPTED: null,
  };

  const viewed = flow.litter?.kittens.find((k) => k.kitten.kittenId === flow.viewedKittenId) ?? null;
  const remaining = remainingLittersText(statusOf(flow, sampleClock()));
  const litterStatus = statusOf(flow, sampleClock());
  const freeText = litterStatus === null ? null : litterStatus.testMode ? '今日不限胎（測試）' : `今日 ${litterStatus.remainingLitters}/${litterStatus.limit} 胎`;
  const remainingNode =remaining === null ? null : <RemainingLitters text={remaining} />;
  const resumeNode = canResumePendingLitter(flow) ? (
    <Button
      kind="primary"
      testId="btn-resume-litter"
      onClick={() => {
        setRoute('FLOW');
        void run(resumeActions(flowRef.current));
      }}
    >
      繼續上次那一胎
    </Button>
  ) : null;
  const testMode = flow.session?.record.testMode === true;

  const confirmBirth = (): void => {
    setConfirm(null);
    void run([{ type: 'CONFIRM_PAIRING', ...(seed === '' ? {} : { litterSeed: seed }), abandonCurrentLitter: true }], () => setIntro(true));
  };
  /** 同對爸媽再生一胎：REDRAW 只在 LITTER_RESULT 合法，VIEW_KITTEN 下先 BACK。 */
  const redrawSameParents = (): void => {
    setConfirm(null);
    const back: readonly FlowAction[] = flowRef.current.step === 'VIEW_KITTEN' ? [{ type: 'BACK' }] : [];
    void run([...back, { type: 'REDRAW', confirmAbandon: true }], () => setIntro(true));
  };
  /** 返回拾起你我緣分換爸媽：回中控台（保留待領養胎與已選父母）。 */
  const backToHub = (): void => {
    setConfirm(null);
    void run(flowRef.current.step === 'VIEW_KITTEN' ? [{ type: 'BACK' }, { type: 'BACK' }] : [{ type: 'BACK' }]);
  };

  let body: React.JSX.Element;
  switch (screen) {
    case 'ENTRY':
      body = (
        <EntryScreen
          onStart={enterHub}
          onShop={() => openPlaceholder('SHOP')}
          onSettings={() => openPlaceholder('SETTINGS')}
          extra={
            <>
              {remainingNode}
              {resumeNode}
            </>
          }
        />
      );
      break;
    case 'SHOP':
      body = <PlaceholderScreen name="商店" testId="screen-shop" />;
      break;
    case 'SETTINGS':
      body = <PlaceholderScreen name="設定" testId="screen-settings" />;
      break;
    case 'SELECT_PARENTS':
      // 中控台沒有獨立的選父母頁；此處僅在沒有可預載配對時（例如資料來源無父母）出現。
      body = <ErrorBanner message="資料來源目前沒有可選的父母" testId="no-parents" />;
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
          birthLabel={birthIsResume(flow, seed) ? '繼續上次那一胎' : undefined}
          onBirth={() => {
            if (birthNeedsAbandonConfirm(flow, seed)) setConfirm('birth');
            else {
              const resume = birthIsResume(flow, seed);
              void run([seed === '' ? { type: 'CONFIRM_PAIRING' } : { type: 'CONFIRM_PAIRING', litterSeed: seed }], resume ? undefined : () => setIntro(true));
            }
          }}
        />
      ) : (
        <ErrorBanner message="缺少配對預覽資料" testId="missing-preview" />
      );
      break;
    case 'LITTER_RESULT':
    case 'VIEW_KITTEN':
    case 'NAMING':
      // 三個步驟渲染同一個暖暖育兒房（元件型別與位置相同，選取狀態得以保留）；NAMING 時疊命名彈窗。
      if (!flow.litter) {
        body = <ErrorBanner message="缺少一胎資料" testId="missing-litter" />;
      } else if (screen === 'NAMING' && !viewed) {
        body = <ErrorBanner message="找不到這隻小貓" testId="missing-kitten" />;
      } else {
        body = (
          <LitterRoomScreen
            key={flow.litter.litterSeed}
            litter={flow.litter}
            parentViews={source.listParents?.()}
            kittens={roomKittens}
            status={litterStatus}
            preferredKittenId={flow.viewedKittenId}
            onBack={() => (screen === 'VIEW_KITTEN' ? void run([{ type: 'BACK' }, { type: 'BACK' }]) : act({ type: 'BACK' }))}
            onAdopt={(id) => void run([{ type: 'VIEW_KITTEN', kittenId: id }, { type: 'CHOOSE_KITTEN' }])}
            onFindNext={() => setConfirm('redraw')}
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
            intro={intro ? <BirthTransition durationMs={introDurationMs(testToolsAllowed)} onDone={() => setIntro(false)} /> : null}
          />
        );
      }
      break;
    case 'ADOPTED':
      body = flow.adopted ? (
        <HomeScreen name={flow.adopted.name} kitten={flow.adopted.kitten} onShop={() => openPlaceholder('SHOP')} onSettings={() => openPlaceholder('SETTINGS')} />
      ) : (
        <ErrorBanner message="缺少領養資料" testId="missing-adopted" />
      );
      break;
  }

  return (
    <div className="app-column" data-testid="app" data-screen={screen} data-busy={locked ? '1' : '0'}>
      <TopBar title={screen === 'CONFIRM_PAIRING' ? '拾起你我緣分' : SCREEN_TITLES[screen]} onBack={backAllowed[screen] ?? null} dataSource={flow.dataSource} onReset={reset} disabled={locked} />
      {testToolsAllowed && testMode ? <TestModeBanner /> : null}
      {corrupt !== null ? <CorruptRecordNotice reason={corrupt} disabled={busy} onClear={() => void clearCorrupt()} /> : null}
      {error && screen !== 'NAMING' ? <ErrorBanner message={error} testId="flow-error" /> : null}
      <main className="app-main">
        <fieldset disabled={locked} style={BUSY_FIELDSET_STYLE}>
          {confirm === 'redraw' ? (
            <div className="litter-dialog-backdrop">
              <AbandonConfirm onConfirm={() => setConfirm('next-options')} onCancel={() => setConfirm(null)} />
            </div>
          ) : null}
          {confirm === 'next-options' ? (
            <div className="litter-dialog-backdrop">
              <NextLitterOptions onRedraw={flow.session ? redrawSameParents : null} onBackToHub={backToHub} onCancel={() => setConfirm(null)} />
            </div>
          ) : null}
          {confirm === 'birth' ? <AbandonConfirm onConfirm={confirmBirth} onCancel={() => setConfirm(null)} /> : null}
          {body}
        </fieldset>
      </main>
      <DiagnosticsPanel
        flow={flow}
        seeds={FIXTURE_SEED_OPTIONS}
        selectedSeed={seed}
        seedEditable={flow.step === 'SELECT_PARENTS' || flow.step === 'CONFIRM_PAIRING'}
        onSeedChange={setSeed}
      >
        {testToolsAllowed && flow.session !== undefined ? (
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
    </div>
  );
}
