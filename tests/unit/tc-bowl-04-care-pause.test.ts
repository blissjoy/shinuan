/**
 * TC-BOWL-04 Care Pause（Master PRD v2.1.35 §8.C.4 第 2、6 點）。
 * 暫停期間需求與新鮮度皆不變、貓不吃喝，解除後接續；混合情形新鮮度不超過 100。
 */
import { describe, expect, it } from 'vitest';
import type { BowlState, FoodCatalogItem, PetState } from '../../packages/contracts/src/index';
import {
  TimeEngineError,
  advancePetStateTo,
  bowlFreshness,
  deriveFeedingTraits,
  settleBowlsAt,
  toggleCarePause,
} from '../../packages/game-core/src/index';
import { makeHealthPet } from '../../packages/game-core/test/health-helpers';
import { MS_PER_HOUR as HOUR, localToUtcMs } from '../../packages/game-core/test/time-helpers';

const TZ = 480;
const START = localToUtcMs(TZ, 2026, 3, 10, 9);
const PAUSE_HOURS = 50;

const CATALOG = [
  { itemId: 'kibble', vendorInfo: { productType: 'free', nutrition: { crudeProteinPercent: 28, crudeFatPercent: 12, moisturePercent: 10 } }, gameBalance: { category: 'kibble', price: 0, status: 'active', gameEffect: { hunger: 25, hydration: -5, mood: 2 } } },
  { itemId: 'water', vendorInfo: { productType: 'free' }, gameBalance: { category: 'water', price: 0, status: 'active', gameEffect: { hunger: 0, hydration: 25, mood: 2 } } },
] as unknown as readonly FoodCatalogItem[];

const SEED = Array.from({ length: 1000 }, (_, i) => `pause-${i}`).find((seed) => {
  const traits = deriveFeedingTraits(seed);
  return traits.appetite === 'normal' && traits.thirst === 'normal';
})!;

function makePet(needs: Partial<PetState['needs']>, bowls: Partial<PetState> = {}): PetState {
  const pet = makeHealthPet({ lastSimulatedAt: START, needs });
  return { ...pet, genetics: { ...pet.genetics, seed: SEED }, selfFeedingStats: { meals: 0, drinks: 0 }, ...bowls };
}
const food = (servings: number, placedAt: number): BowlState => ({ itemId: 'kibble', servings, placedAt });
const water = (servings: number, placedAt: number): BowlState => ({ itemId: 'water', servings, placedAt });
const pause = (pet: PetState, at: number) => toggleCarePause(pet, true, at, TZ, CATALOG);
const resume = (pet: PetState, at: number) => toggleCarePause(pet, false, at, TZ, CATALOG);
const foodFreshness = (pet: PetState, at: number): number => bowlFreshness(pet.foodBowl!, 'kibble', at);

describe('TC-BOWL-04 照護暫停', () => {
  it('啟用時先推進並吃喝，之後凍結', () => {
    const { pet, events } = pause(makePet({ hunger: 46 }, { foodBowl: food(3, START) }), START + 3 * HOUR);
    expect(pet.isCarePaused).toBe(true);
    expect(pet.foodBowl!.servings).toBe(1); // 45 → 70 → 95
    expect(pet.selfFeedingStats!.meals).toBe(1);
    expect(events.at(-1)!.type).toBe('CarePauseToggled');

    const later = advancePetStateTo(pet, START + 40 * HOUR, TZ, { foodCatalog: CATALOG });
    expect(later.pet).toBe(pet);
    expect(later.events).toEqual([]);
  });

  it('暫停中即使數值低於開始門檻也不吃喝', () => {
    const paused = pause(makePet({ hunger: 80 }), START).pet;
    const hungry: PetState = { ...paused, needs: { ...paused.needs, hunger: 10 }, foodBowl: food(3, START) };
    const settled = settleBowlsAt(hungry, START, CATALOG);
    expect(settled.pet).toBe(hungry);
    expect(settled.events).toEqual([]);
  });

  it('暫停前放入：解除後需求與新鮮度由暫停起點接續', () => {
    const pausedAt = START + 6 * HOUR;
    const resumedAt = pausedAt + PAUSE_HOURS * HOUR;
    const paused = pause(makePet({}, { foodBowl: food(3, START), waterBowl: water(4, START) }), pausedAt).pet;
    const { pet, events } = resume(paused, resumedAt);
    expect(foodFreshness(pet, resumedAt)).toBeCloseTo(80, 9); // 30 小時中已過 6 小時
    expect(pet.waterBowl!.placedAt).toBe(START + PAUSE_HOURS * HOUR);
    expect(pet.needs).toEqual(paused.needs);
    expect(pet.lastSimulatedAt).toBe(resumedAt);
    expect(events.map((e) => e.type)).toEqual(['CarePauseToggled']);
  });

  it('暫停中補入：自解除時起算，新鮮度為 100', () => {
    const pausedAt = START + 6 * HOUR;
    const resumedAt = pausedAt + PAUSE_HOURS * HOUR;
    const paused = pause(makePet({}), pausedAt).pet;
    const { pet } = resume({ ...paused, foodBowl: food(3, paused.lastSimulatedAt) }, resumedAt);
    expect(pet.foodBowl!.placedAt).toBe(resumedAt);
    expect(foodFreshness(pet, resumedAt)).toBe(100);
  });

  it('混合：暫停前 1 份、暫停中加入 1 份，新鮮度為加權平均且不超過 100', () => {
    const pausedAt = START + 6 * HOUR;
    const resumedAt = pausedAt + PAUSE_HOURS * HOUR;
    const paused = pause(makePet({}, { foodBowl: food(1, START) }), pausedAt).pet;
    const mixed: PetState = { ...paused, foodBowl: food(2, (START + pausedAt) / 2) };
    const { pet } = resume(mixed, resumedAt);
    expect(foodFreshness(pet, resumedAt)).toBeCloseTo(90, 9);
    for (let h = 0; h <= 30; h += 1) expect(foodFreshness(pet, resumedAt + h * HOUR)).toBeLessThanOrEqual(100);
  });

  it('解除時數值已達開始門檻則立即吃喝；高於門檻不補做放入當下的吃喝', () => {
    const resumedAt = START + PAUSE_HOURS * HOUR;
    const refill = (hunger: number): PetState => ({
      ...pause(makePet({ hunger, hydration: 90 }), START).pet,
      foodBowl: food(3, START),
    });
    const hungry = resume(refill(40), resumedAt);
    expect(hungry.pet.needs.hunger).toBe(90);
    expect(hungry.pet.needs.mood).toBe(100);
    expect(hungry.pet.selfFeedingStats).toMatchObject({ meals: 1, drinks: 0 });
    expect(hungry.events.map((e) => e.type)).toEqual(['CarePauseToggled', 'PetSelfFed', 'PetSelfFed', 'NeedsUpdated']);
    hungry.events.forEach((e) => expect(e.timestamp).toBe(resumedAt));

    const full = resume(refill(71), resumedAt).pet; // 高於開始門檻 70，不補做
    expect(full.needs.hunger).toBe(71);
    expect(full.foodBowl!.servings).toBe(3);
  });

  it('含暫停的推進等於扣除暫停時長的連續推進', () => {
    const pet = makePet({ hunger: 70, hydration: 60 }, { foodBowl: food(3, START), waterBowl: water(4, START) });
    // 暫停整 48 小時，日夜時段對齊
    const paused = pause(pet, START + 5 * HOUR).pet;
    const resumed = resume(paused, START + 53 * HOUR).pet;
    const actual = advancePetStateTo(resumed, START + 78 * HOUR, TZ, { foodCatalog: CATALOG }).pet;
    const expected = advancePetStateTo(pet, START + 30 * HOUR, TZ, { foodCatalog: CATALOG }).pet;
    expect(expected.selfFeedingStats!.meals).toBeGreaterThan(0);
    for (const key of ['hunger', 'hydration', 'mood'] as const) {
      expect(Math.abs(actual.needs[key] - expected.needs[key])).toBeLessThan(1e-9);
    }
    const { lastMealAt, lastDrinkAt, ...counts } = actual.selfFeedingStats!;
    const { lastMealAt: mealAt, lastDrinkAt: drinkAt, ...expectedCounts } = expected.selfFeedingStats!;
    expect(counts).toEqual(expectedCounts);
    // 吃喝都在解除暫停之後，時間點順延整段暫停
    expect(lastMealAt).toBeCloseTo(mealAt! + 48 * HOUR, 0);
    expect(lastDrinkAt).toBeCloseTo(drinkAt! + 48 * HOUR, 0);
    expect(actual.foodBowl?.servings).toBe(expected.foodBowl?.servings);
    expect(actual.waterBowl?.servings).toBe(expected.waterBowl?.servings);
  });

  it('碗內有份數卻未提供目錄時，啟用與解除皆拋 TimeEngineError', () => {
    const pet = makePet({}, { foodBowl: food(1, START) });
    expect(() => toggleCarePause(pet, true, START + HOUR, TZ)).toThrow(TimeEngineError);
    expect(() => toggleCarePause({ ...pet, isCarePaused: true }, false, START + HOUR, TZ)).toThrow(TimeEngineError);
  });

  it('兩碗皆空時與未提供目錄的結果相同', () => {
    const pet = makePet({ hunger: 40 });
    const a = pause(pet, START + HOUR);
    const b = toggleCarePause(pet, true, START + HOUR, TZ);
    expect(a).toEqual(b);
    expect(resume(a.pet, START + 9 * HOUR)).toEqual(toggleCarePause(b.pet, false, START + 9 * HOUR, TZ));
  });
});
