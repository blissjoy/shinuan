import type { TriggerLandingCommand } from '@shinuan/contracts';
import type { MotionEvent } from '../types';

export type LandedEvent = Extract<MotionEvent, { readonly type: 'Landed' }>;

/**
 * `MotionEvent.Landed → TriggerLandingCommand` 純映射。
 * - `source === 'fall'`（拖曳放手、平台消失等落下）：帶實際高度比；D-263-47(2) L2 保留正負號，此處夾至 ≥ 0。
 * - `source === 'jump'`（自主跳躍落地，D-263-81）：高度比固定 0，只用來結束 L1 的跳台決策；
 *   不觸發掉落反應（保留 D-263-42 之結果）。
 * - `nowMs` 由呼叫端傳入（契約 §7.3 第 2 點），函式內不取時間。
 */
export function mapLandedToCommand(event: LandedEvent, nowMs: number): TriggerLandingCommand {
  return {
    type: 'TriggerLanding',
    timestamp: nowMs,
    dropHeightRatio: event.source === 'fall' && event.dropHeightRatio > 0 ? event.dropHeightRatio : 0,
  };
}
