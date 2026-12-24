/**
 * TC-BOWL-06（365 天照護負擔；Master PRD v2.1.35 §8.E.4 第 6 點）— Issue #350。
 *
 * 9 種食性組合 × 每個照顧時刻 × 每種互動次數，各自以正式 `createGameEngine` 執行 365 次照顧，
 * 並推進到最後一次照顧後滿 24 小時。
 *
 * - 照顧指令逐筆 `dispatch`，順序為放免費乾糧、放免費飲水、再互動；不用 `dispatchBatch`，
 *   因為同 Tick 固定序會把互動排到 `FillBowl` 之前，與規格的照顧順序不同。
 * - 健康最低點：以 `advancePetStateTo(..., { traceSegments: true })` 自照顧後狀態重放同一段時間，
 *   並斷言終點與 `GameEngine.advanceTo` 完全一致。每個區段內的速率固定，健康為直線，
 *   極值必在區段端點，因此檢查所有端點即涵蓋全程，沒有取樣空隙。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/index';
import type { FeedingTraitLevel, GameCommand, GameState, PetState } from '../../packages/contracts/src/index';
import {
  adoptNewPet,
  advancePetStateTo,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  deriveFeedingTraits,
  type GameEngine,
} from '../../packages/game-core/src/index';

const CONFIG = BUILT_IN_DEFAULT_CONFIG;
const FOODS = CONFIG.foodCatalog.items;
const TZ = 480;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DAYS = 365;
const KIBBLE = 'free_basic_kibble';
const WATER = 'free_fresh_water';
/** 低心情門檻（§8.C.1）。 */
const LOW_MOOD = 40;
const TIMEOUT = 120_000;

/** Day 1（2027-01-01）台北 08:00。 */
const START = Date.UTC(2027, 0, 1, 8) - TZ * 60_000;

const LEVELS: readonly FeedingTraitLevel[] = ['low', 'normal', 'high'];
const TRAITS = LEVELS.flatMap((appetite) =>
  LEVELS.map((thirst) => ({ appetite, thirst, seed: findSeed(appetite, thirst) })),
);

/** 以正式食性函式找出符合組合的第一個真實 seed。 */
function findSeed(appetite: FeedingTraitLevel, thirst: FeedingTraitLevel): string {
  for (let i = 0; i < 1000; i += 1) {
    const seed = `tc-bowl-06-${i}`;
    const traits = deriveFeedingTraits(seed);
    if (traits.appetite === appetite && traits.thirst === thirst) return seed;
  }
  throw new Error(`no seed for ${appetite}/${thirst}`);
}

function makeEngine(seed: string): GameEngine {
  const adopted = adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(START, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed, name: '拾暖' },
    START,
  );
  if (!adopted.ok) throw new Error(`adoption failed: ${adopted.reason}`);
  const pet: PetState = {
    ...adopted.state.pet,
    needs: { hunger: 80, hydration: 80, mood: 85 },
    health: 100,
    recoveryState: 'NORMAL',
    recoveryBoostAccumulatedHours: 0,
    lowMoodDuration: { below40Hours: 0, below20Hours: 0 },
    isCarePaused: false,
    foodBowl: null,
    waterBowl: null,
    lastSimulatedAt: START,
  };
  const initialState: GameState = { ...adopted.state, pet };
  const clock = { now: () => START, getTimezoneOffsetMinutes: () => TZ };
  return createGameEngine({ clock, rng: createSeededRandom('tc-bowl-06'), config: CONFIG, initialState });
}

type Feeding = 'bowl' | 'direct';

function careCommands(timestamp: number, feeding: Feeding, interactions: number): GameCommand[] {
  const commands: GameCommand[] = [];
  if (feeding === 'bowl') {
    commands.push({ type: 'FillBowl', timestamp, bowl: 'food', itemId: KIBBLE });
    commands.push({ type: 'FillBowl', timestamp, bowl: 'water', itemId: WATER });
  } else {
    for (let i = 0; i < 3; i += 1) commands.push({ type: 'FeedPet', timestamp, itemId: KIBBLE });
    for (let i = 0; i < 4; i += 1) commands.push({ type: 'DrinkWater', timestamp });
  }
  for (let i = 0; i < interactions; i += 1) {
    commands.push({ type: i % 2 === 0 ? 'PetCat' : 'PlayWithPet', timestamp });
  }
  return commands;
}

/** 健康折線的端點 `[時間, 健康]`。 */
type HealthPoint = readonly [number, number];

/** 兩次照顧之間（照顧後起算 24 小時；第 0 段為 Day 1 08:00 至首次照顧）的紀錄。 */
interface Period {
  readonly health: readonly HealthPoint[];
  readonly minHealth: number;
  readonly maxMood: number;
}

/** 以正式引擎推進到 `to`，並取得期間明細。 */
function advance(engine: GameEngine, to: number): Period {
  const before = engine.getState().pet;
  const traced = advancePetStateTo(before, to, TZ, { traceSegments: true, foodCatalog: FOODS });
  const after = engine.advanceTo(to).state.pet;
  expect(after.lastSimulatedAt).toBe(to);
  expect([after.needs, after.health, after.foodBowl, after.waterBowl]).toEqual([
    traced.pet.needs,
    traced.pet.health,
    traced.pet.foodBowl,
    traced.pet.waterBowl,
  ]);

  const health: HealthPoint[] = [[before.lastSimulatedAt, before.health]];
  let minHealth = Math.min(before.health, after.health);
  let maxMood = Math.max(before.needs.mood, after.needs.mood);
  for (const s of traced.segments) {
    health.push([s.toTimestamp, s.healthAtEnd]);
    minHealth = Math.min(minHealth, s.healthAtStart, s.healthAtEnd);
    maxMood = Math.max(maxMood, s.needsAtStart.mood, s.needsAtEnd.mood);
  }
  return { health, minHealth, maxMood };
}

/** 自 Day 1 08:00 起，`firstCareHours` 小時後首次照顧，之後每 24 小時一次，共 365 次。 */
function simulate(seed: string, firstCareHours: number, feeding: Feeding, interactions: number): Period[] {
  const engine = makeEngine(seed);
  const firstCare = START + firstCareHours * HOUR;
  const periods = [advance(engine, firstCare)];
  for (let day = 0; day < DAYS; day += 1) {
    const ts = firstCare + day * DAY;
    for (const command of careCommands(ts, feeding, interactions)) engine.dispatch(command);
    periods.push(advance(engine, ts + DAY));
  }
  expect(periods).toHaveLength(DAYS + 1);
  return periods;
}

/**
 * 兩條健康折線在相同時刻的最大落後值（`direct - bowl`；負值代表貓碗全程較高）。
 * 差值也是折線，極值必在任一方的端點，故比對兩者端點的聯集。
 */
function maxShortfall(bowl: readonly HealthPoint[], direct: readonly HealthPoint[]): number {
  const times = [...bowl, ...direct].map(([t]) => t).sort((a, b) => a - b);
  const reader = (points: readonly HealthPoint[]) => {
    let i = 0;
    return (t: number): number => {
      while (i < points.length - 2 && points[i + 1]![0] < t) i += 1;
      const [t0, h0] = points[i]!;
      const [t1, h1] = points[i + 1]!;
      return t1 === t0 ? h1 : h0 + ((h1 - h0) * (t - t0)) / (t1 - t0);
    };
  };
  const bowlAt = reader(bowl);
  const directAt = reader(direct);
  return times.reduce((max, t) => Math.max(max, directAt(t) - bowlAt(t)), -Infinity);
}

it('9 種食性組合各有一個真實 seed，且領養後的寵物沿用該 seed', () => {
  expect(new Set(TRAITS.map((t) => `${t.appetite}/${t.thirst}`)).size).toBe(9);
  for (const { appetite, thirst, seed } of TRAITS) {
    expect(deriveFeedingTraits(makeEngine(seed).getState().pet.genetics.seed)).toEqual({ appetite, thirst });
  }
});

describe.each(TRAITS)('TC-BOWL-06 食慾 $appetite／愛喝水 $thirst', ({ seed }) => {
  // [時刻, 距 Day 1 08:00 的小時數, 互動次數]
  it.each([
    ['08:00', 0, 2],
    ['08:00', 0, 3],
    ['20:00', 12, 2],
    ['20:00', 12, 3],
    ['12:00', 4, 3],
  ] as const)(
    '(1) 每日 %s 照顧一次（首次於 %d 小時後）互動 %d 次：健康全程 100',
    (_time, hours, interactions) => {
      const periods = simulate(seed, hours, 'bowl', interactions);
      periods.forEach((p, day) => expect(p.minHealth, `第 ${day} 段健康最低點`).toBe(100));
    },
    TIMEOUT,
  );

  it.each([
    ['23:30', 15.5],
    ['00:30', 16.5],
  ] as const)(
    '(2) 每日 %s 照顧一次（首次於 %d 小時後）互動 3 次：健康不低於直接照顧',
    (_time, hours) => {
      const bowl = simulate(seed, hours, 'bowl', 3);
      const direct = simulate(seed, hours, 'direct', 3);
      const gaps = bowl.map((p, day) => maxShortfall(p.health, direct[day]!.health));
      gaps.forEach((gap, day) => expect(gap, `第 ${day} 段相同時刻的健康落後值`).toBeLessThanOrEqual(0.1));
    },
    TIMEOUT,
  );

  it(
    '(3) 每日 08:00 照顧但完全不互動：心情持續低落，健康不維持 100',
    () => {
      const periods = simulate(seed, 0, 'bowl', 0);
      // 心情降到低心情門檻 40 以下後，直到第 365 次照顧後滿 24 小時都不再回到 40。
      const firstLow = periods.findIndex((p) => p.maxMood < LOW_MOOD);
      expect(firstLow, '全日心情低於 40 的第一段').toBeGreaterThan(0);
      periods.slice(firstLow).forEach((p, i) => expect(p.maxMood, `第 ${firstLow + i} 段心情最高點`).toBeLessThan(LOW_MOOD));
      // 健康跌破 100 後不再回到 100。
      const firstDrop = periods.findIndex((p) => p.minHealth < 100);
      expect(firstDrop, '健康跌破 100 的第一段').toBeGreaterThan(0);
      periods.slice(firstDrop + 1).forEach((p, i) => {
        expect(Math.max(...p.health.map(([, h]) => h)), `第 ${firstDrop + 1 + i} 段健康最高點`).toBeLessThan(100);
      });
    },
    TIMEOUT,
  );
});
