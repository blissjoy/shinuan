/**
 * TC-BOWL-VM 貓碗與已揭露食性之 PetViewModel 投影（Master PRD v2.1.35 §3.2、§5.2、§8.D）。
 */
import { describe, expect, it } from 'vitest';
import type { BowlState, GameState, PetState } from '../../packages/contracts/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../packages/config-loader/src/defaults-preset-parents';
import {
  FEED_DECISION,
  createGameEngine,
  createSeededRandom,
  deriveFeedingTraits,
  projectPetViewModel,
} from '../../packages/game-core/src/index';
import { SAVE_T0 as T0, SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const HOUR = 3_600_000;
const KIBBLE = 'free_basic_kibble';
const WATER = 'free_fresh_water';
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
const items = config.foodCatalog.items;
const EMPTY = { itemId: null, servings: 0, fill: 'empty', freshness: null };

function stateOf(rest: Partial<PetState>): GameState {
  const state = makeGameState();
  return {
    ...state,
    pet: { ...state.pet, needs: { hunger: 100, hydration: 100, mood: 50 }, inventory: {}, ...rest },
  };
}
const engineOf = (initialState: GameState, now = T0) =>
  createGameEngine({
    initialState,
    clock: { now: () => now, getTimezoneOffsetMinutes: () => SAVE_TZ },
    rng: createSeededRandom('tc-bowl-vm'),
    config,
  });
const bowl = (itemId: string, servings: number, placedAt = T0): BowlState => ({ itemId, servings, placedAt });
const project = (rest: Partial<PetState>, updatedAt: number) =>
  projectPetViewModel(stateOf(rest).pet, FEED_DECISION, updatedAt, items);

describe('bowls', () => {
  it('四種份數情形：空、一半、滿（食物 3、水 4）', () => {
    const at = (food: BowlState | null, water: BowlState | null) =>
      project({ foodBowl: food, waterBowl: water, lastSimulatedAt: T0 }, T0).bowls!;
    expect(at(null, null)).toEqual({ food: EMPTY, water: EMPTY });
    expect(at(bowl(KIBBLE, 1), bowl(WATER, 1))).toMatchObject({ food: { fill: 'half' }, water: { fill: 'half' } });
    expect(at(bowl(KIBBLE, 2), bowl(WATER, 3))).toMatchObject({ food: { fill: 'half' }, water: { fill: 'half' } });
    expect(at(bowl(KIBBLE, 3), bowl(WATER, 4))).toEqual({
      food: { itemId: KIBBLE, servings: 3, fill: 'full', freshness: 'fresh' },
      water: { itemId: WATER, servings: 4, fill: 'full', freshness: 'fresh' },
    });
  });

  it('新鮮度 70／30 邊界與容差（乾糧 30 小時）', () => {
    // 以 placedAt = 0 避免大時間戳的浮點誤差；新鮮度差 d 相當於 d * 0.3 小時。
    const levelAt = (freshness: number) =>
      project(
        { foodBowl: bowl(KIBBLE, 1, 0), waterBowl: null, lastSimulatedAt: 0 },
        ((100 - freshness) / 100) * 30 * HOUR,
      ).bowls!.food.freshness;
    expect(levelAt(70)).toBe('fresh');
    expect(levelAt(70 - 5e-10)).toBe('fresh');
    expect(levelAt(70 - 1e-6)).toBe('stale');
    expect(levelAt(30)).toBe('stale');
    expect(levelAt(30 - 5e-10)).toBe('stale');
    expect(levelAt(30 - 1e-6)).toBe('spoiled');
  });

  it('dull：新鮮度低於 50 才輸出 true，食物與水皆同；空碗不輸出', () => {
    const at = (hours: number) =>
      project({ foodBowl: bowl(KIBBLE, 1, 0), waterBowl: bowl(WATER, 1, 0), lastSimulatedAt: 0 }, hours * HOUR).bowls!;
    expect(at(15).food).not.toHaveProperty('dull'); // 乾糧 30 小時，15 小時為 50
    expect(at(15.01).food).toMatchObject({ freshness: 'stale', dull: true });
    expect(at(25).food).toMatchObject({ freshness: 'spoiled', dull: true });
    expect(at(1).water).not.toHaveProperty('dull');
    expect(at(25).water).toMatchObject({ dull: true });
    expect(project({ foodBowl: null, waterBowl: null }, T0).bowls!.food).not.toHaveProperty('dull');
  });

  it('暫停中不變舊；未暫停依 updatedAt 且不早於 lastSimulatedAt', () => {
    const base = { foodBowl: bowl(KIBBLE, 1), waterBowl: null };
    const paused = { ...base, isCarePaused: true, lastSimulatedAt: T0 };
    expect(project(paused, T0 + 25 * HOUR).bowls!.food.freshness).toBe('fresh');
    expect(project({ ...base, lastSimulatedAt: T0 }, T0 + 25 * HOUR).bowls!.food.freshness).toBe('spoiled');
    expect(project({ ...base, lastSimulatedAt: T0 + 25 * HOUR }, T0).bowls!.food.freshness).toBe('spoiled');
  });

  it('碗內商品查不到時拋錯', () => {
    expect(() => project({ foodBowl: bowl('no_such_item', 1), lastSimulatedAt: T0 }, T0)).toThrow(/no_such_item/);
  });

  it('深度凍結、不修改輸入；未傳目錄時不輸出兩欄位', () => {
    const pet = stateOf({ foodBowl: bowl(KIBBLE, 2), waterBowl: null }).pet;
    const snapshot = structuredClone(pet);
    const vm = projectPetViewModel(pet, FEED_DECISION, T0, items);
    for (const value of [vm, vm.bowls, vm.bowls!.food, vm.bowls!.water, vm.revealedFeedingTraits]) {
      expect(Object.isFrozen(value)).toBe(true);
    }
    expect(pet).toEqual(snapshot);
    const plain = projectPetViewModel(pet, FEED_DECISION, T0);
    expect(plain).not.toHaveProperty('bowls');
    expect(plain).not.toHaveProperty('revealedFeedingTraits');
  });
});

describe('revealedFeedingTraits', () => {
  it('自己吃喝 2 個日期不揭露、3 個日期揭露，兩者各自計算；只有累計次數不揭露', () => {
    const DATES = ['2026-12-01', '2026-12-02', '2026-12-04'];
    const traitsOf = (meals: number, drinks: number) =>
      project(
        { selfFeedingStats: { meals: 9, drinks: 9 }, traitDays: { appetite: DATES.slice(0, meals), thirst: DATES.slice(0, drinks) }, lastSimulatedAt: T0 },
        T0,
      ).revealedFeedingTraits;
    const expected = deriveFeedingTraits(stateOf({}).pet.genetics.seed);
    expect(traitsOf(2, 2)).toEqual({ appetite: null, thirst: null });
    expect(traitsOf(3, 2)).toEqual({ appetite: expected.appetite, thirst: null });
    expect(traitsOf(2, 3)).toEqual({ appetite: null, thirst: expected.thirst });
  });
});

describe('GameEngine 的 PetViewModel', () => {
  const filled = stateOf({
    foodBowl: bowl(KIBBLE, 3),
    waterBowl: null,
    selfFeedingStats: { meals: 3, drinks: 0 },
    lastSimulatedAt: T0,
  });
  const expected = {
    bowls: { food: { itemId: KIBBLE, servings: 3, fill: 'full', freshness: 'fresh' }, water: EMPTY },
    revealedFeedingTraits: { appetite: deriveFeedingTraits(filled.pet.genetics.seed).appetite, thirst: null },
  };

  it('首個 ViewModel、replaceState（兩種模式）與重新載入皆帶兩欄位', () => {
    const engine = engineOf(filled);
    expect(engine.getViewModel()).toMatchObject(expected);
    for (const keepBehaviorRuntime of [false, true]) {
      engine.replaceState(stateOf({ foodBowl: null, waterBowl: null, lastSimulatedAt: T0 }), { keepBehaviorRuntime });
      expect(engine.getViewModel().bowls).toEqual({ food: EMPTY, water: EMPTY });
      engine.replaceState(filled, { keepBehaviorRuntime });
      expect(engine.getViewModel()).toMatchObject(expected);
    }
    expect(engineOf(engine.getState()).getViewModel()).toMatchObject(expected);
  });

  it('暫停中推進時間，碗不變舊', () => {
    const engine = engineOf(stateOf({ ...filled.pet, isCarePaused: true }));
    const result = engine.advanceTo(T0 + 25 * HOUR);
    expect(result.viewModel.bowls!.food.freshness).toBe('fresh');
  });
});
