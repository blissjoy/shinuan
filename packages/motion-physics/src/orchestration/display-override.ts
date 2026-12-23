import type { AnimationId } from '@shinuan/contracts';
import type { MotionPhase } from '../types';

export type DisplayOverrideId = Extract<AnimationId, 'drag' | 'drop'>;

/**
 * 拖曳／放手顯示覆寫表（D-263-16、契約 §5.2 註）：dragging→drag、falling→drop，其餘 null。
 * 純映射，不屬 Game Core 規則；由 App／橋接宿主層在組裝播放輸入前呼叫。
 */
export function displayAnimationOverride(phase: MotionPhase): DisplayOverrideId | null {
  switch (phase) {
    case 'dragging':
      return 'drag';
    case 'falling':
      return 'drop';
    case 'grounded':
    case 'walking':
    case 'jump_prep':
    case 'jump_air':
    case 'landing_squash':
      return null;
  }
}
