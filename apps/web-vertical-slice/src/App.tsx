/**
 * 垂直切片主程式：入口 → 選父母（F-2）→ 配對預覽 → 一胎（F-5）→ 單隻小貓（Rive）→ 命名 → Home（只播 idle）→ 重置。
 * 流程狀態只透過 `@shinuan/adoption-flow` 派發（核心單一真相）；UI 不計算遺傳、不重抽 seed。
 */
import { createInitialFlowState, getSelectableParentPairs, type FlowAction, type FlowState } from '@shinuan/adoption-flow';
import { useEffect, useMemo, useState } from 'react';
import { releaseComposeCaches } from './compositing/compose-service';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { ErrorBanner, TopBar } from './components/ui';
import { VS_DEBUG, notifyDebug } from './debug/vs-debug';
import {
  ConfirmPairingScreen,
  EntryScreen,
  HomeScreen,
  LitterScreen,
  NamingScreen,
  PlaceholderScreen,
  SelectParentsScreen,
  ViewKittenScreen,
} from './screens/screens';
import { SCREEN_TITLES, dispatch, flowErrorText, resetFlow, screenOf, seedsForPair, type LoadedFixture, type UiRoute } from './view-model/flow';

export function App({ loaded }: { loaded: LoadedFixture }): React.JSX.Element {
  const { source, fixture } = loaded;
  const [route, setRoute] = useState<UiRoute>('ENTRY');
  const [returnRoute, setReturnRoute] = useState<UiRoute>('ENTRY');
  const [flow, setFlow] = useState<FlowState>(() => createInitialFlowState(source));
  const [error, setError] = useState<string | null>(null);
  const [fatherId, setFatherId] = useState<string | null>(null);
  const [motherId, setMotherId] = useState<string | null>(null);
  const [seed, setSeed] = useState('');
  const [name, setName] = useState('');
  const pairs = useMemo(() => getSelectableParentPairs(source), [source]);

  useEffect(() => {
    VS_DEBUG.flow = flow;
    notifyDebug();
  }, [flow]);

  const act = (action: FlowAction): void => {
    const r = dispatch(source, flow, action);
    setFlow(r.state);
    setError(r.error ? flowErrorText(r.error) : null);
  };

  const reset = (): void => {
    setFlow(resetFlow(source, flow));
    releaseComposeCaches();
    setRoute('ENTRY');
    setReturnRoute('ENTRY');
    setError(null);
    setFatherId(null);
    setMotherId(null);
    setSeed('');
    setName('');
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
    CONFIRM_PAIRING: () => act({ type: 'BACK' }),
    LITTER_RESULT: () => act({ type: 'BACK' }),
    VIEW_KITTEN: () => act({ type: 'BACK' }),
    NAMING: () => act({ type: 'BACK' }),
    ADOPTED: null,
  };

  const seedPairs = flow.parents ?? (fatherId && motherId ? { fatherParentId: fatherId, motherParentId: motherId } : pairs[0] ?? null);
  const seeds = seedPairs ? seedsForPair(fixture, seedPairs.fatherParentId, seedPairs.motherParentId) : [];
  const viewed = flow.litter?.kittens.find((k) => k.kitten.kittenId === flow.viewedKittenId) ?? null;

  let body: React.JSX.Element;
  switch (screen) {
    case 'ENTRY':
      body = <EntryScreen onStart={() => setRoute('FLOW')} onShop={() => openPlaceholder('SHOP')} onSettings={() => openPlaceholder('SETTINGS')} />;
      break;
    case 'SHOP':
      body = <PlaceholderScreen name="商店" testId="screen-shop" />;
      break;
    case 'SETTINGS':
      body = <PlaceholderScreen name="設定" testId="screen-settings" />;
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
        <ErrorBanner message="缺少配對預覽資料" testId="missing-preview" />
      );
      break;
    case 'LITTER_RESULT':
      body = flow.litter ? (
        <LitterScreen litter={flow.litter} onOpen={(id) => act({ type: 'VIEW_KITTEN', kittenId: id })} onBack={() => act({ type: 'BACK' })} />
      ) : (
        <ErrorBanner message="缺少一胎資料" testId="missing-litter" />
      );
      break;
    case 'VIEW_KITTEN':
      body =
        viewed && flow.litter ? (
          <ViewKittenScreen kitten={viewed} litter={flow.litter} onAdopt={() => act({ type: 'CHOOSE_KITTEN' })} onSwitch={(id) => act({ type: 'VIEW_KITTEN', kittenId: id })} />
        ) : (
          <ErrorBanner message="找不到這隻小貓" testId="missing-kitten" />
        );
      break;
    case 'NAMING':
      body = viewed ? (
        <NamingScreen kitten={viewed} name={name} error={error} onName={setName} onConfirm={() => act({ type: 'CONFIRM_NAME', name })} />
      ) : (
        <ErrorBanner message="找不到這隻小貓" testId="missing-kitten" />
      );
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
    <div className="app-column" data-testid="app" data-screen={screen}>
      <TopBar title={SCREEN_TITLES[screen]} onBack={backAllowed[screen] ?? null} dataSource={flow.dataSource} onReset={reset} />
      {error && screen !== 'NAMING' ? <ErrorBanner message={error} testId="flow-error" /> : null}
      <main className="app-main">{body}</main>
      <DiagnosticsPanel
        fixture={fixture}
        flow={flow}
        seeds={seeds}
        selectedSeed={seed}
        seedEditable={flow.step === 'SELECT_PARENTS' || flow.step === 'CONFIRM_PAIRING'}
        onSeedChange={setSeed}
      />
    </div>
  );
}
