/**
 * L1 待機抽樣用之純查詢（#324；design.md §3.2、D-263-45 第 2 點）：不抽 rng、不改 state。
 * 邏輯取自 DesktopBehaviorEngine.kt:504-515（chooseNextAction 之選項條件）。
 */
import { canWalkOnPlatform, jumpTargets, platformById, walkRange } from './geometry';
import type { MotionState } from './state';
import type { MotionAffordances, MotionWorld } from './types';

export function queryAffordances(state: MotionState, world: MotionWorld): MotionAffordances {
  const cur = platformById(world.platforms, state.platformId);
  if (cur === null) return { canWalk: false, canJump: false, onPlatform: false };
  const canWalk = canWalkOnPlatform(cur, world.screen) && walkRange(cur, world.screen) !== null;
  const canJump = jumpTargets(cur, state.centerXNorm, world.platforms, world.screen).length > 0;
  return { canWalk, canJump, onPlatform: true };
}
