/**
 * 流程驅動（純 TS，Node 可載入）：
 * - `drive`：同步依序派發（不存檔；僅供不啟用 R1 的路徑與既有測試）。
 * - `bootR1`：啟動時讀取 R1 育種紀錄並建立初始流程狀態（#212 PR-3 段 B，與 Web `main.tsx` 同一決策）。
 * - `submitPlan`：R1 提交序列——每個階段先存檔再生效，存檔進行中不接受新動作（AC-19）。
 */
import {
  commitFlowResult,
  createInitialFlowState,
  parseSessionRecord,
  serializeSessionRecord,
  type AdoptionDataSource,
  type AdoptionSessionRecordV1,
  type AdoptionSessionStore,
  type ClockSample,
  type FlowAction,
  type FlowResult,
  type FlowState,
} from '@shinuan/adoption-flow';
import { dispatch, flowErrorText, type DispatchOutcome } from '../view-model/flow';
import type { DriverOutcome, FlowDriver } from '../view-model/r1';

export type PlannedAction = FlowAction | ((state: FlowState) => FlowAction | null);

export function drive(source: AdoptionDataSource, start: FlowState, plan: readonly PlannedAction[]): DispatchOutcome {
  let state = start;
  for (const step of plan) {
    const action = typeof step === 'function' ? step(state) : step;
    if (action === null) return { state, error: null };
    const r = dispatch(source, state, action);
    state = r.state;
    if (r.error) return r;
  }
  return { state, error: null };
}

// ---------------------------------------------------------------------------
// 啟動
// ---------------------------------------------------------------------------

export type SessionLoadKind = 'corrupt' | 'new-player' | 'restored' | 'load-failed';

export type BootR1Result =
  | { readonly kind: 'load-failed'; readonly sessionLoad: 'load-failed' }
  | {
      readonly kind: 'ready';
      readonly flow: FlowState;
      readonly sessionLoad: Exclude<SessionLoadKind, 'load-failed'>;
      readonly corruptReason: string | null;
      /** 開發版（測試工具旗標開）遇到損壞紀錄時為 true：不覆寫，等玩家「清除並重新開始」。 */
      readonly holdWrite: boolean;
      readonly initialError: string | null;
    };

export interface BootR1Deps {
  readonly source: AdoptionDataSource;
  readonly store: AdoptionSessionStore;
  /** 啟動時取得一次時鐘樣本（呼叫端已完成非同步取樣）。 */
  readonly clock: ClockSample;
  readonly testToolsAllowed: boolean;
}

export async function bootR1(deps: BootR1Deps): Promise<BootR1Result> {
  const { source, store, clock, testToolsAllowed } = deps;
  let text: string | null;
  try {
    text = await store.load();
  } catch {
    return { kind: 'load-failed', sessionLoad: 'load-failed' };
  }

  let record: AdoptionSessionRecordV1 | null = null;
  let corruptReason: string | null = null;
  if (text !== null) {
    const parsed = parseSessionRecord(text, { testToolsAllowed });
    if (parsed.ok) record = parsed.record;
    else corruptReason = parsed.reason;
  }

  let flow: FlowState = createInitialFlowState(source, { record, clock, testToolsAllowed });
  let initialError: string | null = null;
  const holdWrite = corruptReason !== null && testToolsAllowed;
  const session = flow.session;
  const needsWrite = !holdWrite && session !== undefined && (text === null || serializeSessionRecord(session.record) !== text);
  if (needsWrite) {
    const committed = await commitFlowResult({ ok: true, state: flow }, store, null);
    flow = committed.state;
    if (!committed.ok) initialError = flowErrorText(committed.error);
  }
  return {
    kind: 'ready',
    flow,
    sessionLoad: corruptReason !== null ? 'corrupt' : text === null ? 'new-player' : 'restored',
    corruptReason,
    holdWrite,
    initialError,
  };
}

// ---------------------------------------------------------------------------
// 提交序列
// ---------------------------------------------------------------------------

/** 一個階段：依目前流程狀態決定要派發的動作；回傳 `null` 代表提早結束整個序列。 */
export type PlanStage = (state: FlowState) => readonly FlowAction[] | null;

export type PlanOutcome = DriverOutcome;

/** 依序執行各階段（每階段透過 `driver.submit`，先存檔再生效）；任一階段失敗／忙碌／seed 不合即停止。 */
export async function submitPlan(driver: FlowDriver, start: FlowState, stages: readonly PlanStage[]): Promise<PlanOutcome> {
  let current = start;
  let last: FlowResult = { ok: true, state: start };
  for (const stage of stages) {
    const actions = stage(current);
    if (actions === null) break;
    const outcome = await driver.submit(current, actions);
    if (outcome.kind !== 'done') return outcome;
    last = outcome.result;
    current = last.state;
    if (!last.ok) break;
  }
  return { kind: 'done', result: last };
}
