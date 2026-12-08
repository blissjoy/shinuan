/**
 * 診斷登錄表：供診斷面板與 Playwright（`window.__vs`）讀取目前狀態；不含任何業務規則。
 */
import type { FlowState } from '@shinuan/adoption-flow';

export interface StageDebugInfo {
  readonly kittenId: string;
  readonly phase: 'composing' | 'loading' | 'ready' | 'error';
  readonly error: { readonly phase: string; readonly message: string } | null;
  /** 合成＋編碼 17 槽（毫秒）。 */
  readonly prepareMs: number | null;
  /** `mountCatStage` 呼叫到完成（毫秒，含 wasm 初始化、解碼、解析 .riv）。 */
  readonly mountMs: number | null;
  readonly slotStatuses: ReadonlyArray<{ readonly slot: string; readonly status: string }>;
  readonly contractOk: boolean | null;
  readonly artboard: string | null;
  readonly stateMachineFound: boolean | null;
  readonly runtimeVersion: string | null;
  readonly coreAnimIndex: number | null;
  readonly isIdle: boolean | null;
}

export interface VsDebugState {
  flow: FlowState | null;
  stage: StageDebugInfo | null;
  advanceCount: number;
  /** 每次狀態更新時呼叫（診斷面板重新整理）。 */
  listeners: Set<() => void>;
}

export const VS_DEBUG: VsDebugState = {
  flow: null,
  stage: null,
  advanceCount: 0,
  listeners: new Set(),
};

export function notifyDebug(): void {
  for (const l of VS_DEBUG.listeners) l();
}
