/**
 * 食性純函式（PRD v2.1.35 §3.2）。
 *
 * `appetite`、`thirst` 各以獨立 mulberry32-v1（`${seed}:appetite:v1`／`${seed}:thirst:v1`）抽 1 次，
 * 不消耗遺傳與怪癖亂數，也不寫入存檔；同一 `seed` 結果恆定。
 */
import type { FeedingTraitLevel, FeedingTraits, RevealedFeedingTraits, SelfFeedingStats } from '@shinuan/contracts';
import { GeneticsError } from '../../domain/genetics-types';
import { createSeededRandom, nextRandom } from '../prng';

/** `r` 小於此值為 `low`。 */
export const FEEDING_TRAIT_LOW_UPPER_BOUND = 0.25;
/** `r` 大於等於此值為 `high`，其餘為 `normal`。 */
export const FEEDING_TRAIT_HIGH_LOWER_BOUND = 0.75;
/** `meals`／`drinks` 累計達此次數即揭露對應食性。 */
export const FEEDING_TRAIT_REVEAL_COUNT = 3;

/** 由 `[0, 1)` 亂數值決定食性等級。 */
export function feedingTraitFromRoll(roll: number): FeedingTraitLevel {
  const r = nextRandom({ next: () => roll }); // 沿用既有 [0, 1) 檢核
  if (r < FEEDING_TRAIT_LOW_UPPER_BOUND) return 'low';
  return r < FEEDING_TRAIT_HIGH_LOWER_BOUND ? 'normal' : 'high';
}

/** 由寵物 `seed` 推導食性。空字串或非字串拋 `GeneticsError('INVALID_SEED')`。 */
export function deriveFeedingTraits(seed: string): FeedingTraits {
  // 加上後綴後必為非空字串，須先檢核原始 seed
  if (typeof seed !== 'string' || seed.length === 0) throw new GeneticsError('INVALID_SEED', 'seed must be a non-empty string.');
  return Object.freeze({
    appetite: feedingTraitFromRoll(nextRandom(createSeededRandom(`${seed}:appetite:v1`))),
    thirst: feedingTraitFromRoll(nextRandom(createSeededRandom(`${seed}:thirst:v1`))),
  });
}

/** 依累計自己吃喝次數投影可顯示之食性；缺少統計（舊存檔）視為 0 次，未揭露為 `null`。 */
export function revealFeedingTraits(seed: string, stats: SelfFeedingStats | undefined): RevealedFeedingTraits {
  const traits = deriveFeedingTraits(seed);
  return Object.freeze({
    appetite: (stats?.meals ?? 0) >= FEEDING_TRAIT_REVEAL_COUNT ? traits.appetite : null,
    thirst: (stats?.drinks ?? 0) >= FEEDING_TRAIT_REVEAL_COUNT ? traits.thirst : null,
  });
}
