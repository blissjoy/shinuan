/**
 * TC-BOWL-08（少量多餐，14 天；SHINUAN-HOME-LIFE-01 §1 驗收與補充規則 16）— Issue #421。
 *
 * 每天補碗 1、2、4 次三種情境，以正式 `createGameEngine` 各模擬 14 天，統計貓每天自己吃的次數
 * （`selfFeedingStats.meals`：同一時間點連吃多份計 1 次，含放入當下自己吃的）。
 * 不新鮮的先倒掉，再把免費乾糧與免費飲水補滿；一律用兩項食性皆 `normal` 的貓。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/index';
import type { BowlKind, GameState } from '../../packages/contracts/src/index';
import {
  BOWL_STALE_FRESHNESS,
  adoptNewPet,
  bowlFreshness,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  deriveFeedingTraits,
} from '../../packages/game-core/src/index';

const CONFIG = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DAYS = 14;
const CATS = 20;
const ITEMS = { food: 'free_basic_kibble', water: 'free_fresh_water' } as const;
/** Day 1 的本地 00:00；首次補碗前先推進到當天第一個補碗時刻。 */
const MIDNIGHT = Date.UTC(2027, 0, 1) - TZ * 60_000;
const REFILL_HOURS = { 1: [9], 2: [9, 21], 4: [9, 13, 17, 21] } as const;
type Refills = keyof typeof REFILL_HOURS;

const SEEDS = Array.from({ length: 1000 }, (_, i) => `tc-bowl-08-${i}`)
  .filter((seed) => Object.values(deriveFeedingTraits(seed)).every((level) => level === 'normal'))
  .slice(0, CATS);

/** 自第一次補碗起，每 24 小時自己吃的次數。 */
function mealsPerDay(seed: string, refills: Refills): number[] {
  const hours = REFILL_HOURS[refills];
  const start = MIDNIGHT + hours[0] * HOUR;
  const adopted = adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(start, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed, name: '拾暖' },
    start,
  );
  if (!adopted.ok) throw new Error(`adoption failed: ${adopted.reason}`);
  const engine = createGameEngine({
    clock: { now: () => start, getTimezoneOffsetMinutes: () => TZ },
    rng: createSeededRandom('tc-bowl-08'),
    config: CONFIG,
    initialState: adopted.state as GameState,
  });
  const meals = (): number => engine.getState().pet.selfFeedingStats?.meals ?? 0;

  const refill = (kind: BowlKind, timestamp: number): void => {
    const { foodBowl, waterBowl } = engine.getState().pet;
    const bowl = kind === 'food' ? foodBowl : waterBowl;
    if (bowl && bowlFreshness(bowl, kind === 'food' ? 'kibble' : 'water', timestamp) < BOWL_STALE_FRESHNESS) {
      engine.dispatch({ type: 'EmptyBowl', timestamp, bowl: kind });
    }
    engine.dispatch({ type: 'FillBowl', timestamp, bowl: kind, itemId: ITEMS[kind] });
  };

  return Array.from({ length: DAYS }, (_, day) => {
    const before = meals();
    for (const hour of hours) {
      const timestamp = MIDNIGHT + day * DAY + hour * HOUR;
      engine.advanceTo(timestamp);
      refill('food', timestamp);
      refill('water', timestamp);
    }
    engine.advanceTo(start + (day + 1) * DAY);
    return meals() - before;
  });
}

const average = (values: readonly number[]): number => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('TC-BOWL-08 少量多餐 14 天', () => {
  it('normal 每天自己吃 2～4 次，三種情境平均差距不超過 1 次', () => {
    expect(SEEDS).toHaveLength(CATS);
    const averages = ([1, 2, 4] as const).map((refills) => {
      const days = SEEDS.flatMap((seed) => mealsPerDay(seed, refills));
      expect(Math.min(...days), `每天補 ${refills} 次`).toBeGreaterThanOrEqual(2);
      expect(Math.max(...days), `每天補 ${refills} 次`).toBeLessThanOrEqual(4);
      return average(days);
    });
    expect(Math.max(...averages) - Math.min(...averages)).toBeLessThanOrEqual(1);
  });
});
