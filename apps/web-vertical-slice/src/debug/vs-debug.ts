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
  /** 舞台目前顯示的體型等級；尚未就緒為 null。 */
  readonly bodyLevel: number | null;
}

export interface BootDebugInfo {
  readonly sessionLoad: 'new-player' | 'restored' | 'corrupt' | 'load-failed';
  readonly corruptReason: string | null;
  readonly testToolsAllowed: boolean;
}

export interface VsDebugState {
  flow: FlowState | null;
  stage: StageDebugInfo | null;
  advanceCount: number;
  /** R1 啟動資訊（#212 PR-3）：紀錄載入結果；損壞時含 reason（正式版不輸出 console，只由此讀取）。 */
  boot: BootDebugInfo | null;
  /** 養成流程的診斷訊息（只留最近幾筆；正式版不輸出 console）。 */
  sessionLog: string[];
  /** 每次狀態更新時呼叫（診斷面板重新整理）。 */
  listeners: Set<() => void>;
}

export const VS_DEBUG: VsDebugState = {
  flow: null,
  stage: null,
  advanceCount: 0,
  boot: null,
  sessionLog: [],
  listeners: new Set(),
};

export function notifyDebug(): void {
  for (const l of VS_DEBUG.listeners) l();
}

const SESSION_LOG_LIMIT = 50;

export function logGameSession(message: string): void {
  VS_DEBUG.sessionLog.push(message);
  if (VS_DEBUG.sessionLog.length > SESSION_LOG_LIMIT) VS_DEBUG.sessionLog.shift();
}
