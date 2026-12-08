/**
 * 可收合診斷面板（透明與可重現）：資料來源、流程步驟、seed 下拉（E5）、Rive 控制方式（Q3 規則③）、
 * 舞台與合成診斷、字型載入狀態。只讀取、不改變任何核心資料。
 */
import type { FixtureCore, FlowState } from '@shinuan/adoption-flow';
import { useEffect, useState } from 'react';
import { COMPOSE_LOG, POOL_TIMINGS } from '../compositing/compose-service';
import { INJECT_RESOLUTION } from '../compositing/kitten-compositor';
import { VS_DEBUG } from '../debug/vs-debug';
import { RIVE_CONTROL_MODE_LABEL, STAGE_STATS, liveStageCount } from '../rive-stage/stage-controller';
import { pairClass, primaryFontCheckDescriptor } from '../view-model/ui-tokens';

interface DiagnosticsPanelProps {
  readonly fixture: FixtureCore;
  readonly flow: FlowState;
  readonly seeds: readonly string[];
  readonly selectedSeed: string;
  readonly seedEditable: boolean;
  readonly onSeedChange: (seed: string) => void;
}

function useDebugTick(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const l = (): void => setTick((t) => t + 1);
    VS_DEBUG.listeners.add(l);
    const timer = setInterval(l, 1000);
    return () => {
      VS_DEBUG.listeners.delete(l);
      clearInterval(timer);
    };
  }, []);
  return tick;
}

function fontStatus(): string {
  try {
    return document.fonts.check(primaryFontCheckDescriptor()) ? '已載入' : '載入中或未套用';
  } catch {
    return '無法檢查';
  }
}

export function DiagnosticsPanel({ fixture, flow, seeds, selectedSeed, seedEditable, onSeedChange }: DiagnosticsPanelProps): React.JSX.Element {
  useDebugTick();
  const stage = VS_DEBUG.stage;
  const loaded = stage ? stage.slotStatuses.filter((s) => s.status === 'loaded').length : 0;
  const rows: Array<readonly [string, string]> = [
    ['資料來源', flow.dataSource],
    ['夾具', `${fixture.metadata.fixtureId}（PRNG ${fixture.metadata.prngAlgorithmVersion}，${fixture.entries.length} 組 seed）`],
    ['流程步驟', flow.step],
    ['目前一胎 seed', flow.litter?.litterSeed ?? '—'],
    ['檢視中小貓', flow.viewedKittenId ?? '—'],
    ['Rive 控制方式', RIVE_CONTROL_MODE_LABEL],
    ['注入解析度', `${INJECT_RESOLUTION}×${INJECT_RESOLUTION}（瀏覽器內合成）`],
    ['Rive 舞台', stage ? `${stage.phase}${stage.error ? `：${stage.error.phase} ${stage.error.message}` : ''}` : '未建立'],
    ['Runtime', stage?.runtimeVersion ? `@rive-app/webgl2 ${stage.runtimeVersion}` : '—'],
    ['Artboard／State Machine', stage?.artboard ? `${stage.artboard}／${stage.stateMachineFound ? 'CatMainSM 已找到' : '未找到'}` : '—'],
    ['ViewModel 契約', stage?.contractOk === null || stage === null ? '—' : stage.contractOk ? '通過' : '不符'],
    ['槽位注入', stage && stage.slotStatuses.length > 0 ? `${loaded}/${stage.slotStatuses.length} loaded` : '—'],
    ['coreAnimIndex（讀取）', stage?.coreAnimIndex === null || stage === null ? '—' : `${stage.coreAnimIndex}${stage.isIdle ? '（idle）' : ''}`],
    ['舞台耗時', stage?.mountMs ? `合成＋編碼 ${Math.round(stage.prepareMs ?? 0)} ms；Rive 載入 ${Math.round(stage.mountMs)} ms` : '—'],
    ['Rive 實例', `建立 ${STAGE_STATS.created}／釋放 ${STAGE_STATS.disposed}／存活 ${liveStageCount()}／失敗 ${STAGE_STATS.failed}`],
    ['資產池', POOL_TIMINGS ? `${POOL_TIMINGS.layerCount} 張母片；下載 ${Math.round(POOL_TIMINGS.fetchMs)} ms、解碼 ${Math.round(POOL_TIMINGS.decodeMs)} ms、建池 ${Math.round(POOL_TIMINGS.poolMs)} ms` : '尚未載入'],
    ['暫代警告 vs 夾具', COMPOSE_LOG.length === 0 ? '—' : COMPOSE_LOG.every((e) => e.comparison.equal) ? `一致（${COMPOSE_LOG.length} 次合成）` : '不一致'],
    ['字型 jf-openhuninn', fontStatus()],
  ];
  return (
    <details className={`diag ${pairClass('sheet.text')}`} data-testid="diag-panel">
      <summary className="diag-summary" data-testid="diag-toggle">
        🔧 診斷面板
      </summary>
      <label className="diag-seed">
        <span>一胎 seed（E5，經 CONFIRM_PAIRING 之 litterSeed）</span>
        <select data-testid="diag-seed-select" value={selectedSeed} disabled={!seedEditable} onChange={(e) => onSeedChange(e.target.value)}>
          <option value="">預設（資料來源第一筆）</option>
          {seeds.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <dl className="diag-list" data-testid="diag-list">
        {rows.map(([k, v]) => (
          <div key={k} className="diag-row">
            <dt className={pairClass('sheet.textSecondary')}>{k}</dt>
            <dd data-diag={k}>{v}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
