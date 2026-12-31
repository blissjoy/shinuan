/**
 * 心情愛心（PRD v2.1.39 §8.B.1）：心情好的白天待機時，偶爾疊加 ❤️ 圖示。
 *
 * 純函式；只決定圖示，不改 `BehaviorDecision`，亂數獨立產生、不消耗其他亂數序列。
 */
import type { BehaviorCategory, BehaviorDecision, PetState } from '@shinuan/contracts';
import { createSeededRandom, nextRandom } from '../prng';
import { isSleepPeriod } from './behavior-engine';
import { BEHAVIOR_CONSTANTS as C } from './constants';

export function moodHeartSlot(unixMs: number): number {
  return Math.floor(unixMs / C.MOOD_HEART_SLOT_MS);
}

/** 該段是否抽中愛心；同一 `seed` 與 `slot` 結果恆定。 */
export function rollMoodHeart(seed: string, slot: number): boolean {
  return nextRandom(createSeededRandom(`${seed}:heart:v1:${slot}`)) < C.MOOD_HEART_PROBABILITY;
}

export interface MoodHeartInput {
  readonly pet: Pick<PetState, 'genetics' | 'needs'>;
  readonly category: BehaviorCategory;
  /** 帶 `animationId` 才能排除打盹。 */
  readonly decision: Pick<BehaviorDecision, 'iconIds'> & Partial<Pick<BehaviorDecision, 'animationId'>>;
  readonly now: number;
  readonly timezoneOffsetMinutes: number;
}

/** 此刻是否顯示愛心。 */
export function isMoodHeartVisible({ pet, category, decision, now, timezoneOffsetMinutes }: MoodHeartInput): boolean {
  if (category !== 'IDLE_AND_PATROL' || decision.iconIds.length > 0 || decision.animationId === 'nap' || pet.needs.mood < C.MOOD_HEART_MIN_MOOD) return false;
  if (isSleepPeriod(now, timezoneOffsetMinutes)) return false;
  const slot = moodHeartSlot(now);
  return now - slot * C.MOOD_HEART_SLOT_MS < C.MOOD_HEART_DURATION_MS && rollMoodHeart(pet.genetics.seed, slot);
}
