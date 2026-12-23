import type { TriggerLandingCommand } from '@shinuan/contracts';
import type { MotionEvent } from '../types';

export type LandedEvent = Extract<MotionEvent, { readonly type: 'Landed' }>;

/**
 * `MotionEvent.Landed → TriggerLandingCommand` 純映射。
 * - D-263-42：只有 `source === 'fall'`（拖曳放手、平台消失等落下）轉指令；自主跳躍落地（`'jump'`）回 null。
 * - D-263-47(2)：L2 `dropHeightRatio` 保留正負號，此處夾至 ≥ 0。
 * - `nowMs` 由呼叫端傳入（契約 §7.3 第 2 點），函式內不取時間。
 */
export function mapLandedToCommand(event: LandedEvent, nowMs: number): TriggerLandingCommand | null {
  if (event.source !== 'fall') return null;
  return {
    type: 'TriggerLanding',
    timestamp: nowMs,
    dropHeightRatio: event.dropHeightRatio > 0 ? event.dropHeightRatio : 0,
  };
}
