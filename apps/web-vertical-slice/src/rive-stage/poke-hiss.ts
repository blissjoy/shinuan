/**
 * 連戳哈氣計數（純邏輯，時間由外部注入；數值引用 Game Core BEHAVIOR_CONSTANTS）。
 * 10 秒閉區間內第 4 次（超過 3 次）戳 back／tail → 哈氣 4 秒；哈氣中與冷卻中（自觸發起 4s＋15s）不計。
 * 開發自測，不等於獨立 QA 驗收。
 */
import { TAIL_STATE_INDEX_MAP, deriveExpressionIndices } from '../../../../packages/cat-rive-bridge/src/index';
import { BEHAVIOR_CONSTANTS } from '@shinuan/game-core';
import type { StageVmPatch } from './stage-controller';

export const POKE_WINDOW_MS = BEHAVIOR_CONSTANTS.POKE_WINDOW_MS;
export const POKE_TRIGGER_MIN_EXCLUSIVE = BEHAVIOR_CONSTANTS.POKE_TRIGGER_MIN_EXCLUSIVE;
export const HISS_MS = BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS;
export const HISS_COOLDOWN_MS = BEHAVIOR_CONSTANTS.NEGATIVE_COOLDOWN_MS;

export type PokeRegion = 'head' | 'back' | 'tail';
export type PokeResult = 'hiss' | 'normal' | 'ignored';

export interface PokeHissTracker {
  /** 記錄一次戳：'hiss'＝觸發哈氣（取代摸摸）；'ignored'＝哈氣中（不處理）；'normal'＝照原反應。 */
  poke(region: PokeRegion): PokeResult;
  isHissing(): boolean;
  /** 立即結束哈氣（如睡覺）；冷卻保留。 */
  cancel(): void;
}

export function createPokeHissTracker(now: () => number): PokeHissTracker {
  let pokes: number[] = [];
  let hissUntil = -Infinity;
  let cooldownUntil = -Infinity;
  return {
    isHissing: () => now() < hissUntil,
    cancel: () => {
      hissUntil = -Infinity;
    },
    poke(region) {
      const t = now();
      if (t < hissUntil) return 'ignored';
      if (region === 'head' || t < cooldownUntil) return 'normal';
      pokes = pokes.filter((x) => t - x <= POKE_WINDOW_MS);
      pokes.push(t);
      if (pokes.length > POKE_TRIGGER_MIN_EXCLUSIVE) {
        pokes = [];
        hissUntil = t + HISS_MS;
        cooldownUntil = t + HISS_MS + HISS_COOLDOWN_MS;
        return 'hiss';
      }
      return 'normal';
    },
  };
}

/** 哈氣舞台值：mouth hiss_angry、tail fast_whip、look／turn 歸 0、眼皮依 deriveExpressionIndices(hissing)。 */
export function buildHissPatch(): StageVmPatch {
  const expr = deriveExpressionIndices(0, false, false, { hissing: true });
  return {
    coreAnimIndex: 0,
    isSleeping: false,
    isHealthCritical: false,
    tailStateIndex: TAIL_STATE_INDEX_MAP.fast_whip,
    eyelidExprIndex: expr.eyelidExprIndex,
    mouthExprIndex: expr.mouthExprIndex,
    blinkTrigger: false,
    lookX: 0,
    lookY: 0,
    turnDir: 0,
    petTilt: 0,
    localMotionIndex: 0,
  };
}

/** 哈氣中的摸摸反應（比照 App）：保留該區域 pose，嘴型／眼皮改哈氣、尾巴 fast_whip、不觸發眨眼。 */
export function composeHissPoke(pose: StageVmPatch): StageVmPatch {
  const expr = deriveExpressionIndices(pose.coreAnimIndex ?? 0, false, false, { hissing: true });
  return {
    ...pose,
    isSleeping: false,
    tailStateIndex: TAIL_STATE_INDEX_MAP.fast_whip,
    eyelidExprIndex: expr.eyelidExprIndex,
    mouthExprIndex: expr.mouthExprIndex,
    blinkTrigger: false,
  };
}
