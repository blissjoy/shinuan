import type { AnimationId, LocomotionKind } from '@shinuan/contracts';
import type { MotionIntent } from '../types';

/**
 * L1 抽象移動種類：已依 D-263-48(1) 移至 `@shinuan/contracts`；此處轉出以保持既有匯入相容。
 */
export type { LocomotionKind };

export interface BehaviorIntentInput {
  readonly animationId: AnimationId;
  /** 缺省＝L1 尚未提供 locomotion 欄位；退化為以 animationId 判斷（契約 §5.2 現況） */
  readonly locomotion?: LocomotionKind;
}

const HOLD: MotionIntent = Object.freeze({ kind: 'hold' });
const WALK: MotionIntent = Object.freeze({ kind: 'walk' });
/** D-263-41：run 意圖，速度與折返由 L2 決定 */
const RUN: MotionIntent = Object.freeze({ kind: 'run' });
/** D-263-10：platformId 缺省，由 L2 依注入 rng 自選 */
const JUMP_TO: MotionIntent = Object.freeze({ kind: 'jump_to' });

/** `BehaviorDecision → MotionIntent` 純映射（D-263-15、D-263-19）。 */
export function mapBehaviorToIntent(input: BehaviorIntentInput): MotionIntent {
  const { locomotion } = input;
  if (locomotion === undefined) return input.animationId === 'walk' ? WALK : HOLD;
  switch (locomotion) {
    case 'walk':
      return WALK;
    case 'run':
      return RUN;
    case 'jump':
      return JUMP_TO;
    case 'none':
      return HOLD;
  }
}
