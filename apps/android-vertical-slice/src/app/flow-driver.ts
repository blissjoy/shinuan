/** 依序派發多個流程動作（純 TS）；遇到第一個錯誤即停止並回傳該錯誤與當下狀態。動作可為函式以取用中間狀態。 */
import type { AdoptionDataSource, FlowAction, FlowState } from '@shinuan/adoption-flow';
import { dispatch, type DispatchOutcome } from '../view-model/flow';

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
