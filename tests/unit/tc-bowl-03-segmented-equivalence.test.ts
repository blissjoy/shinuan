/**
 * TC-BOWL-03 分段一致（Master PRD v2.1.35 §8.C.1 交點第 6 項、§8.C.4 第 3、4 點）。
 * 含吃喝、日夜邊界、新鮮度交點與 `health` 跌破 40 的 72 小時推進，一次補算與任意分段補算誤差 < 1e-9。
 */
import { describe, expect, it } from 'vitest';
import type {
  BowlState,
  FeedingTraitLevel,
  FoodCatalogItem,
  FoodCategory,
  FoodGameEffect,
  GameEvent,
  PetState,
} from '../../packages/contracts/src/index';
import {
  TimeEngineError,
  advancePetStateTo,
  createSeededRandom,
  deriveFeedingTraits,
  settleBowlsAt,
} from '../../packages/game-core/src/index';
import { makeHealthPet, type HealthPetOverrides } from '../../packages/game-core/test/health-helpers';
import { MS_PER_HOUR as HOUR, MS_PER_MINUTE, localToUtcMs } from '../../packages/game-core/test/time-helpers';

const item = (itemId: string, category: FoodCategory, gameEffect: FoodGameEffect): FoodCatalogItem =>
  ({
    itemId,
    vendorInfo: { productType: 'free', nutrition: { crudeProteinPercent: 28, crudeFatPercent: 12, moisturePercent: 10 } },
    gameBalance: { category, price: 0, gameEffect, status: 'active' },
  }) as unknown as FoodCatalogItem;

const CATALOG = [
  item('kibble', 'kibble', { hunger: 25, hydration: -5, mood: 2 }),
  item('wet', 'wet_food', { hunger: 30, hydration: 10, mood: 6 }),
  item('water', 'water', { hunger: 0, hydration: 25, mood: 2 }),
];
const LEVELS: readonly FeedingTraitLevel[] = ['low', 'normal', 'high'];
const TIMEZONES = [480, 0, -570] as const;
const HOURS_72 = 72 * HOUR;

function seedOf(appetite: FeedingTraitLevel, thirst: FeedingTraitLevel): string {
  for (let i = 0; i < 1000; i += 1) {
    const seed = `bowl-${i}`;
    const traits = deriveFeedingTraits(seed);
    if (traits.appetite === appetite && traits.thirst === thirst) return seed;
  }
  throw new Error(`no seed for ${appetite}/${thirst}`);
}

interface BowlPetOverrides extends HealthPetOverrides {
  readonly seed?: string;
  readonly foodBowl?: BowlState | null;
  readonly waterBowl?: BowlState | null;
}
function bowlPet({ seed = seedOf('normal', 'normal'), foodBowl = null, waterBowl = null, ...rest }: BowlPetOverrides): PetState {
  const pet = makeHealthPet(rest);
  return { ...pet, genetics: { ...pet.genetics, seed }, foodBowl, waterBowl, selfFeedingStats: { meals: 0, drinks: 0 } };
}

interface Run {
  readonly pet: PetState;
  readonly events: readonly GameEvent[];
}
/** 依序推進至各時間點；`at` 的 `refill` 於抵達該時間點後直接換上滿碗。 */
function run(pet: PetState, stops: readonly number[], tz: number, refills: readonly number[] = []): Run {
  const events: GameEvent[] = [];
  let current = pet;
  for (const stop of [...new Set([...stops, ...refills])].sort((a, b) => a - b)) {
    const advanced = advancePetStateTo(current, stop, tz, { foodCatalog: CATALOG });
    events.push(...advanced.events);
    current = advanced.pet;
    if (refills.includes(stop)) {
      current = {
        ...current,
        foodBowl: { itemId: 'kibble', servings: 3, placedAt: stop },
        waterBowl: { itemId: 'water', servings: 4, placedAt: stop },
      };
    }
  }
  return { pet: current, events };
}

function fixedStops(start: number, stepMs: number): number[] {
  const stops: number[] = [];
  for (let t = start + stepMs; t < start + HOURS_72; t += stepMs) stops.push(t);
  return [...stops, start + HOURS_72];
}
function irregularStops(start: number, seed: string): number[] {
  const random = createSeededRandom(seed);
  const stops: number[] = [];
  for (let t = start; ; ) {
    t += Math.floor(random.next() ** 3 * 7 * HOUR) + 1;
    if (t >= start + HOURS_72) return [...stops, start + HOURS_72];
    stops.push(t);
  }
}

const near = (actual: number, expected: number): void => {
  expect(Math.abs(actual - expected)).toBeLessThan(1e-9);
};
const story = (events: readonly GameEvent[]): readonly GameEvent[] =>
  events.filter((e) => e.type === 'PetSelfFed' || e.type === 'RecoveryStateChanged' || e.type === 'DayRolledOver');

function expectSame(actual: Run, expected: Run): void {
  const [a, b] = [actual.pet, expected.pet];
  near(a.needs.hunger, b.needs.hunger);
  near(a.needs.hydration, b.needs.hydration);
  near(a.needs.mood, b.needs.mood);
  near(a.health, b.health);
  near(a.recoveryBoostAccumulatedHours, b.recoveryBoostAccumulatedHours);
  near(a.lowMoodDuration.below40Hours, b.lowMoodDuration.below40Hours);
  near(a.lowMoodDuration.below20Hours, b.lowMoodDuration.below20Hours);
  expect([a.recoveryState, a.ageInDays, a.foodBowl, a.waterBowl, a.selfFeedingStats, a.lastSimulatedAt]).toEqual([
    b.recoveryState, b.ageInDays, b.foodBowl, b.waterBowl, b.selfFeedingStats, b.lastSimulatedAt,
  ]);
  // 事件內容與順序相同，時間差在 1 微秒量級內
  const [sa, sb] = [story(actual.events), story(expected.events)];
  expect(sa.map((e) => ({ ...e, timestamp: 0 }))).toEqual(sb.map((e) => ({ ...e, timestamp: 0 })));
  sa.forEach((e, i) => expect(Math.abs(e.timestamp - sb[i]!.timestamp)).toBeLessThan(1e-2));
}

function expectSorted(events: readonly GameEvent[]): void {
  for (let i = 1; i < events.length; i += 1) {
    expect(events[i]!.timestamp).toBeGreaterThanOrEqual(events[i - 1]!.timestamp);
  }
}

function scenarios(start: number, seed: string): Record<string, { pet: PetState; refills: number[] }> {
  const placedAt = start - HOUR;
  return {
    健康: {
      pet: bowlPet({
        seed, lastSimulatedAt: start, needs: { hunger: 90, hydration: 85, mood: 75 },
        foodBowl: { itemId: 'kibble', servings: 3, placedAt }, waterBowl: { itemId: 'water', servings: 4, placedAt },
      }),
      refills: [],
    },
    中途補碗: {
      pet: bowlPet({
        seed, lastSimulatedAt: start, needs: { hunger: 58, hydration: 62, mood: 45 },
        foodBowl: { itemId: 'wet', servings: 2, placedAt }, waterBowl: { itemId: 'water', servings: 2, placedAt },
      }),
      refills: [start + 25 * HOUR, start + 47.3 * HOUR],
    },
    跌破40: {
      pet: bowlPet({
        seed, lastSimulatedAt: start, needs: { hunger: 46, hydration: 12, mood: 60 }, health: 48,
        foodBowl: { itemId: 'kibble', servings: 3, placedAt: start },
      }),
      refills: [],
    },
    救援: {
      pet: bowlPet({
        seed, lastSimulatedAt: start, needs: { hunger: 40, hydration: 38, mood: 30 }, health: 35, recoveryState: 'CRITICAL',
        foodBowl: { itemId: 'kibble', servings: 3, placedAt }, waterBowl: { itemId: 'water', servings: 4, placedAt },
      }),
      refills: [start + 11 * HOUR, start + 30 * HOUR],
    },
  };
}

describe('TC-BOWL-03 一次補算與分段補算', () => {
  for (const tz of TIMEZONES) {
    for (const appetite of LEVELS) {
      for (const thirst of LEVELS) {
        it(`時區 ${tz}、食慾 ${appetite}、愛喝水 ${thirst}：72 小時誤差 < 1e-9`, () => {
          const start = localToUtcMs(tz, 2026, 3, 10, 9, 7);
          const irregular = [1, 2, 3].map((n) => irregularStops(start, `${tz}-${appetite}-${thirst}-${n}`));
          for (const { pet, refills } of Object.values(scenarios(start, seedOf(appetite, thirst)))) {
            const once = run(pet, [start + HOURS_72], tz, refills);
            expect(once.pet.selfFeedingStats!.meals).toBeGreaterThan(0);
            expectSorted(once.events);
            for (const stops of [fixedStops(start, 13 * MS_PER_MINUTE), fixedStops(start, 5 * HOUR), ...irregular]) {
              expectSame(run(pet, stops, tz, refills), once);
            }
          }
        });
      }
    }
  }

  it('情境確實涵蓋日夜邊界、新鮮度 70／30 交點與 health 由 40 以上跌破 40', () => {
    const start = localToUtcMs(480, 2026, 3, 10, 9, 7);
    const { 健康: healthy, 跌破40: falling } = scenarios(start, seedOf('high', 'normal'));
    const trace = (pet: PetState) =>
      advancePetStateTo(pet, start + HOURS_72, 480, { foodCatalog: CATALOG, traceSegments: true });

    const a = trace(healthy!.pet);
    const placedAt = start - HOUR;
    const cuts = a.segments.filter((s) => s.endReasons.includes('bowl-freshness')).map((s) => s.toTimestamp);
    expect(cuts).toEqual([placedAt + 9 * HOUR, placedAt + 21 * HOUR]);
    expect(a.segments.filter((s) => s.endReasons.includes('clock-boundary')).length).toBeGreaterThanOrEqual(6);

    const b = trace(falling!.pet);
    const cross = b.segments.find((s) => s.thresholdHits.some((h) => h.field === 'health' && h.threshold === 40))!;
    expect(cross.healthAtStart).toBeGreaterThan(40);
    expect(b.pet.health).toBeLessThan(40);
    const meals = b.events.filter((e) => e.type === 'PetSelfFed').map((e) => e.timestamp);
    expect(meals.some((t) => t < cross.toTimestamp)).toBe(true);
    expect(meals.some((t) => t > cross.toTimestamp)).toBe(true);
    // 跌破 40 後改採 low：高食慾貓經過 80 時不吃，到 60 才吃
    const later = b.segments.find((s) => meals.includes(s.toTimestamp) && s.toTimestamp > cross.toTimestamp)!;
    expect(later.needsAtEnd.hunger).toBe(60);
  });
});

describe('TC-BOWL-03 交點與零時差結算', () => {
  const tz = 480;
  const start = localToUtcMs(tz, 2026, 3, 10, 9);
  const food = (servings: number, placedAt = start): BowlState => ({ itemId: 'kibble', servings, placedAt });
  const water = (servings: number, placedAt = start): BowlState => ({ itemId: 'water', servings, placedAt });
  const at = (pet: PetState, t: number) => advancePetStateTo(pet, t, tz, { foodCatalog: CATALOG, traceSegments: true });

  it.each([['low', 60, 1], ['normal', 70, 1], ['high', 75, 1]] as const)(
    '%s：抵達開始門檻 %d 才開始吃',
    (appetite, threshold, meals) => {
      const pet = bowlPet({ seed: seedOf(appetite, 'low'), lastSimulatedAt: start, needs: { hunger: threshold + 4 }, foodBowl: food(3) });
      const { events, pet: after, segments } = at(pet, start + 2 * HOUR);
      const crossing = segments.find((s) => s.thresholdHits.some((h) => h.field === 'hunger' && h.threshold === threshold))!;
      const fed = events.filter((e) => e.type === 'PetSelfFed');
      expect(fed.map((e) => e.remainingServings)).toEqual([2]); // 皆 1 份：60→85、70→95、75→100
      fed.forEach((e) => expect(e.timestamp).toBe(crossing.toTimestamp));
      expect(after.selfFeedingStats!.meals).toBe(meals);
      // 抵達門檻前一刻不吃
      expect(at(pet, crossing.toTimestamp - 1000).pet.foodBowl!.servings).toBe(3);
    },
  );

  it('health 抵達 40 後改採 low 門檻', () => {
    const base = { seed: seedOf('high', 'low'), lastSimulatedAt: start, needs: { hunger: 70 }, foodBowl: food(3) };
    expect(settleBowlsAt(bowlPet({ ...base, health: 40.5 }), start, CATALOG).pet.foodBowl!.servings).toBe(2);
    expect(settleBowlsAt(bowlPet({ ...base, health: 40 }), start, CATALOG).pet.foodBowl!.servings).toBe(3);
  });

  it('吃食物使水分降到開始門檻時，同一時間點接著喝水', () => {
    const pet = bowlPet({ lastSimulatedAt: start, needs: { hunger: 45, hydration: 74 }, foodBowl: food(3), waterBowl: water(4) });
    const { pet: after, events } = settleBowlsAt(pet, start, CATALOG);
    expect(events.map((e) => (e.type === 'PetSelfFed' ? `${e.bowl}${e.remainingServings}` : e.type))).toEqual([
      'food2', 'food1', 'water3', 'NeedsUpdated',
    ]);
    expect(after.needs.hunger).toBe(95);
    expect(after.needs.hydration).toBe(89);
    expect(after.selfFeedingStats).toMatchObject({ meals: 1, drinks: 1 });
    // 穩定後再次結算無變化
    const again = settleBowlsAt(after, start, CATALOG);
    expect(again.pet).toBe(after);
    expect(again.events).toEqual([]);
  });

  it('救援中吃飽喝足後轉換狀態並於同一時間點穩定', () => {
    const pet = bowlPet({
      lastSimulatedAt: start, health: 30, recoveryState: 'CRITICAL', needs: { hunger: 30, hydration: 30, mood: 30 },
      foodBowl: food(3), waterBowl: water(4),
    });
    const { pet: after, events } = settleBowlsAt(pet, start, CATALOG);
    expect(after.recoveryState).toBe('RECOVERY_BOOST');
    expect(events.at(-2)).toMatchObject({ type: 'RecoveryStateChanged', from: 'CRITICAL', to: 'RECOVERY_BOOST' });
    expect(events.at(-1)!.type).toBe('NeedsUpdated');
  });

  it('同一時間點已計次者不再加計，meals 與 drinks 分開', () => {
    const pet = bowlPet({ lastSimulatedAt: start, needs: { hunger: 30, hydration: 30 }, foodBowl: food(3), waterBowl: water(4) });
    const first = at({ ...pet, needs: { ...pet.needs, hydration: 90 } }, start);
    expect(first.pet.selfFeedingStats).toEqual({ meals: 1, drinks: 0, lastMealAt: start });
    const next = settleBowlsAt({ ...first.pet, needs: pet.needs }, start, CATALOG);
    expect(next.pet.foodBowl).toBeNull();
    expect(next.pet.selfFeedingStats).toMatchObject({ meals: 1, drinks: 1 });
    expect(next.pet.selfFeedingStats).toEqual({ meals: 1, drinks: 1, lastMealAt: start, lastDrinkAt: start });
  });

  it('零時差推進也會結算；吃過後再次呼叫不變', () => {
    const pet = bowlPet({ lastSimulatedAt: start, needs: { hunger: 45 }, foodBowl: food(3) });
    const first = at(pet, start);
    expect(first.events.map((e) => e.type)).toEqual(['PetSelfFed', 'PetSelfFed', 'NeedsUpdated']);
    const second = at(first.pet, start);
    expect(second.pet).toBe(first.pet);
    expect(second.events).toEqual([]);
  });

  it('碗內食物不新鮮時不吃、不建立開始門檻交點', () => {
    const pet = bowlPet({ lastSimulatedAt: start, needs: { hunger: 71 }, foodBowl: food(3, start - 22 * HOUR) });
    const { pet: after, segments } = at(pet, start + 2 * HOUR);
    expect(after.foodBowl!.servings).toBe(3);
    expect(segments.flatMap((s) => s.thresholdHits).some((h) => h.threshold === 70)).toBe(false);
  });

  it('有份數卻缺目錄、查無商品或類別不符時拋 TimeEngineError', () => {
    const pet = bowlPet({ lastSimulatedAt: start, foodBowl: food(1) });
    expect(() => advancePetStateTo(pet, start + HOUR, tz)).toThrow(TimeEngineError);
    expect(() => advancePetStateTo(pet, start + HOUR, tz, { foodCatalog: [] })).toThrow(TimeEngineError);
    expect(() => settleBowlsAt(pet, start, undefined)).toThrow(TimeEngineError);
    expect(() => at({ ...pet, foodBowl: water(1) }, start + HOUR)).toThrow(TimeEngineError);
  });

  it('碗與統計內容不合法時拋 TimeEngineError；缺失合法', () => {
    const pet = bowlPet({ lastSimulatedAt: start });
    const bad: unknown[] = [
      { foodBowl: food(0) }, { foodBowl: food(4) }, { waterBowl: water(5) }, { waterBowl: water(1.5) },
      { foodBowl: food(1, Number.NaN) }, { foodBowl: { ...food(1), itemId: '' } }, { foodBowl: 'kibble' },
      { selfFeedingStats: { meals: -1, drinks: 0 } }, { selfFeedingStats: { meals: 0 } }, { selfFeedingStats: null },
    ];
    for (const patch of bad) {
      expect(() => at({ ...pet, ...(patch as Partial<PetState>) }, start + HOUR)).toThrow(TimeEngineError);
    }
    const { foodBowl: _f, waterBowl: _w, selfFeedingStats: _s, ...legacy } = pet;
    expect(() => at(legacy, start + HOUR)).not.toThrow();
  });
});

describe('兩碗皆空的回歸', () => {
  it('有無提供目錄，數值、事件、segments 完全相同，且不新增欄位', () => {
    for (const tz of TIMEZONES) {
      const start = localToUtcMs(tz, 2026, 3, 10, 9, 7);
      for (const overrides of [
        { needs: { hunger: 90, hydration: 60, mood: 50 } },
        { needs: { hunger: 70, hydration: 55, mood: 72 }, health: 35, recoveryState: 'RECOVERY_BOOST' as const },
      ]) {
        const legacy = makeHealthPet({ lastSimulatedAt: start, ...overrides });
        const expected = advancePetStateTo(legacy, start + HOURS_72, tz, { traceSegments: true });
        expect(advancePetStateTo(legacy, start + HOURS_72, tz, { traceSegments: true, foodCatalog: CATALOG })).toEqual(expected);
        expect(Object.keys(expected.pet)).toEqual(Object.keys(legacy));

        const empty = { ...legacy, foodBowl: null, waterBowl: null };
        const actual = advancePetStateTo(empty, start + HOURS_72, tz, { traceSegments: true });
        expect(actual.events).toEqual(expected.events);
        expect(actual.segments).toEqual(expected.segments);
        expect(actual.pet).toEqual({ ...expected.pet, foodBowl: null, waterBowl: null });
        expect(advancePetStateTo(empty, start, tz).pet).toBe(empty);
      }
    }
  });
});
