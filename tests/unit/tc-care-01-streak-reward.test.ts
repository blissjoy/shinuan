/**
 * TC-CARE-01 計數與發放（Master PRD v2.1.35 §8.C.3 第 5 點、§8.C.4 第 5 點、§8.E.5）。
 * 經由 `createGameEngine` 執行；預期值取自規格原文。
 */
import { describe, expect, it } from 'vitest';
import type { CareStreak, GameCommand, GameEvent, GameState, PetState } from '../../packages/contracts/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { createGameEngine, createSeededRandom,  type GameEngine } from '../../packages/game-core/src/index';
import { SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const MINUTE = 60_000;
const KIBBLE = 'free_basic_kibble';
const WATER = 'free_fresh_water';
/** 第 n 日之台北時間 h 時（第 1 日為 2026-11-30）。 */
const at = (day: number, hour: number): number => Date.UTC(2026, 10, 29 + day, hour) - SAVE_TZ * MINUTE;
const dateOf = (day: number): string => new Date(Date.UTC(2026, 10, 29 + day)).toISOString().slice(0, 10);

const NONE: CareStreak = { days: 0, completedDate: null, bridgedDate: null, lastRewardAt: null, today: null };
function stateOf(pet: Partial<PetState> = {}, careStreak: CareStreak = NONE): GameState {
  const state = makeGameState();
  return {
    ...state,
    pet: { ...state.pet, needs: { hunger: 100, hydration: 100, mood: 60 }, inventory: {}, ...pet },
    dailyLimits: { ...state.dailyLimits, careStreak },
  };
}
const tz = { minutes: SAVE_TZ };
const engineOf = (initialState: GameState = stateOf()): GameEngine =>
  createGameEngine({
    initialState,
    clock: { now: () => initialState.pet.lastSimulatedAt, getTimezoneOffsetMinutes: () => tz.minutes },
    rng: createSeededRandom('tc-care'),
    config: BUILT_IN_DEFAULT_CONFIG,
  });

const feed = (timestamp: number): GameCommand => ({ type: 'FeedPet', timestamp, itemId: KIBBLE });
const drink = (timestamp: number): GameCommand => ({ type: 'DrinkWater', timestamp });
const petCat = (timestamp: number): GameCommand => ({ type: 'PetCat', timestamp });
const fillFood = (timestamp: number): GameCommand => ({ type: 'FillBowl', timestamp, bowl: 'food', itemId: KIBBLE });
const fillWater = (timestamp: number): GameCommand => ({ type: 'FillBowl', timestamp, bowl: 'water', itemId: WATER });
const streakOf = (engine: GameEngine): CareStreak | undefined => engine.getState().dailyLimits.careStreak;
const rewards = (events: readonly GameEvent[]) =>
  events.filter((e) => e.type === 'CoinsChanged' && e.reason === 'CARE_STREAK_REWARD');
/** 依序執行並回傳發放次數。 */
const run = (engine: GameEngine, ...commands: readonly GameCommand[]): number =>
  commands.reduce((sum, c) => sum + rewards(engine.dispatch(c).events).length, 0);
/** 某日 h 時起完成三項照顧。 */
const care = (engine: GameEngine, day: number, hour = 10): number =>
  run(engine, feed(at(day, hour)), drink(at(day, hour) + MINUTE), petCat(at(day, hour) + 2 * MINUTE));

describe('TC-CARE-01：計數與發放', () => {
  it('連續照顧 9 天，僅於第 3、6、9 天三項湊齊的當下各給 +60', () => {
    const engine = engineOf();
    const days: number[] = [];
    for (let day = 1; day <= 9; day += 1) {
      expect(run(engine, feed(at(day, 10)), drink(at(day, 11)))).toBe(0);
      const before = engine.getState().pet.coins;
      const { events } = engine.dispatch(petCat(at(day, 12)));
      const coins = events.filter((e) => e.type === 'CoinsChanged');
      if (day % 3 === 0) {
        // 摸頭 +5 在前，獎勵接在該指令事件之後
        expect(coins).toEqual([
          { type: 'CoinsChanged', timestamp: at(day, 12), delta: 5, balance: before + 5, reason: 'INTERACTION' },
          { type: 'CoinsChanged', timestamp: at(day, 12), delta: 60, balance: before + 65, reason: 'CARE_STREAK_REWARD' },
        ]);
        const executed = events.findIndex((e) => e.type === 'CommandExecuted');
        expect(events.findIndex((e) => rewards([e]).length > 0)).toBe(executed + 1);
        expect(engine.getState().pet.coins).toBe(before + 65);
        expect(streakOf(engine)?.lastRewardAt).toBe(at(day, 12));
      } else {
        expect(rewards(events)).toEqual([]);
      }
      days.push(streakOf(engine)!.days);
    }
    expect(days).toEqual([1, 2, 0, 1, 2, 0, 1, 2, 0]);
  });

  const items = { fed: feed, watered: drink, interacted: petCat } as const;
  it.each([
    ['fed', 'watered', 'interacted'],
    ['fed', 'interacted', 'watered'],
    ['watered', 'fed', 'interacted'],
    ['watered', 'interacted', 'fed'],
    ['interacted', 'fed', 'watered'],
    ['interacted', 'watered', 'fed'],
  ] as const)('順序不拘：%s → %s → %s，第三項才完成', (a, b, c) => {
    const engine = engineOf();
    run(engine, items[a](at(1, 10)), items[b](at(1, 11)));
    expect(streakOf(engine)).toEqual({
      ...NONE,
      today: { localDate: dateOf(1), fed: c !== 'fed', watered: c !== 'watered', interacted: c !== 'interacted' },
    });
    run(engine, items[c](at(1, 12)));
    expect(streakOf(engine)).toEqual({
      days: 1,
      completedDate: dateOf(1),
      bridgedDate: dateOf(1),
      lastRewardAt: null,
      today: { localDate: dateOf(1), fed: true, watered: true, interacted: true },
    });
  });

  it('只簽到的日子不計', () => {
    const engine = engineOf();
    const { outcomes } = engine.dispatch({ type: 'ClaimDailyCheckIn', timestamp: at(1, 10) });
    expect(outcomes[0]?.status).toBe('executed');
    expect(streakOf(engine)).toEqual(NONE);
  });

  it('只靠貓自己吃喝的日子不計，也不計入照顧紀錄', () => {
    const engine = engineOf(
      stateOf({
        needs: { hunger: 10, hydration: 10, mood: 60 },
        foodBowl: { itemId: KIBBLE, servings: 3, placedAt: at(1, 8) },
        waterBowl: { itemId: WATER, servings: 4, placedAt: at(1, 8) },
      }),
    );
    const { memories } = engine.getState().pet;
    const { events } = engine.advanceTo(at(1, 9));
    expect(new Set(events.flatMap((e) => (e.type === 'PetSelfFed' ? [e.bowl] : [])))).toEqual(new Set(['food', 'water']));
    expect(streakOf(engine)).toEqual(NONE);
    expect(engine.getState().pet.memories).toEqual(memories);
  });

  it('第 2 天後缺 1 天，次日從 1 重新計，不扣積分', () => {
    const engine = engineOf();
    care(engine, 1);
    care(engine, 2);
    expect(streakOf(engine)?.days).toBe(2);
    expect(care(engine, 4)).toBe(0);
    expect(streakOf(engine)?.days).toBe(1);
    expect(care(engine, 5)).toBe(0);
    expect(care(engine, 6)).toBe(1);
  });

  it('當日互動積分已滿 25 時仍發放 +60', () => {
    const engine = engineOf();
    care(engine, 1);
    care(engine, 2);
    for (let i = 0; i < 5; i += 1) engine.dispatch(petCat(at(3, 10) + i * MINUTE));
    expect(engine.getState().dailyLimits.interactionCoinsEarned).toBe(25);
    engine.dispatch(feed(at(3, 11)));
    const { coins } = engine.getState().pet;
    expect(run(engine, drink(at(3, 12)))).toBe(1);
    expect(engine.getState().pet.coins).toBe(coins + 60);
    expect(engine.getState().dailyLimits.interactionCoinsEarned).toBe(25);
  });
});

describe('TC-CARE-01：計入條件', () => {
  it('食物碗與水碗 FillBowl、PlayWithPet 亦計入', () => {
    const engine = engineOf();
    run(engine, fillFood(at(1, 10)), fillWater(at(1, 10)), { type: 'PlayWithPet', timestamp: at(1, 10) });
    expect(streakOf(engine)?.days).toBe(1);
  });

  it('同商品已滿之 FillBowl 仍視為當天已給，但不計照顧紀錄', () => {
    const engine = engineOf(
      stateOf({
        foodBowl: { itemId: KIBBLE, servings: 3, placedAt: at(1, 8) },
        waterBowl: { itemId: WATER, servings: 4, placedAt: at(1, 8) },
      }),
    );
    const { memories } = engine.getState().pet;
    for (const command of [fillFood(at(1, 8)), fillWater(at(1, 8))]) {
      expect(engine.dispatch(command).outcomes[0]).toMatchObject({
        status: 'rejected',
        reason: 'BOWL_ALREADY_FULL',
        recordedToMemory: false,
      });
    }
    expect(streakOf(engine)?.today).toEqual({ localDate: dateOf(1), fed: true, watered: true, interacted: false });
    expect(engine.getState().pet.memories).toEqual(memories);
  });

  it('背包食物已滿碗且庫存為 0 時再放，仍視為當天已給（D-RP-14）', () => {
    const CHICKEN = 'shop_chicken_can';
    const engine = engineOf(stateOf({ inventory: {}, foodBowl: { itemId: CHICKEN, servings: 3, placedAt: at(1, 8) } }));
    const { outcomes, state } = engine.dispatch({ type: 'FillBowl', timestamp: at(1, 8), bowl: 'food', itemId: CHICKEN });
    expect(outcomes[0]).toMatchObject({ status: 'rejected', reason: 'BOWL_ALREADY_FULL', recordedToMemory: false });
    expect(streakOf(engine)?.today).toEqual({ localDate: dateOf(1), fed: true, watered: false, interacted: false });
    expect([state.pet.inventory, state.pet.foodBowl?.servings]).toEqual([{}, 3]);
  });

  it('背包食物已滿碗但不新鮮、庫存為 0 時再放被拒絕，不計當天已給且碗內不變', () => {
    const CHICKEN = 'shop_chicken_can';
    const bowl = { itemId: CHICKEN, servings: 3, placedAt: at(1, 8) - 7 * 3_600_000 }; // 濕食 7 小時 → 新鮮度 12.5
    const engine = engineOf(stateOf({ inventory: {}, foodBowl: bowl }));
    const { outcomes, state } = engine.dispatch({ type: 'FillBowl', timestamp: at(1, 8), bowl: 'food', itemId: CHICKEN });
    expect(outcomes[0]).toMatchObject({ status: 'rejected', reason: 'INSUFFICIENT_INVENTORY' });
    expect(streakOf(engine)).toEqual(NONE);
    expect(state.pet.foodBowl).toEqual(bowl);
  });

  it('其他被拒絕的指令、EmptyBowl 與冷卻中無效的互動不計', () => {
    const engine = engineOf(stateOf({ foodBowl: { itemId: KIBBLE, servings: 3, placedAt: at(1, 8) } }));
    const rejected = engine.dispatch({ type: 'FillBowl', timestamp: at(1, 8), bowl: 'food', itemId: 'shop_chicken_can' });
    expect(rejected.outcomes[0]?.reason).toBe('INSUFFICIENT_INVENTORY');
    expect(engine.dispatch({ type: 'FeedPet', timestamp: at(1, 8), itemId: 'shop_chicken_can' }).outcomes[0]?.status).toBe('rejected');
    expect(engine.dispatch({ type: 'EmptyBowl', timestamp: at(1, 8), bowl: 'food' }).outcomes[0]).toMatchObject({
      status: 'executed',
      recordedToMemory: false,
    });
    for (let i = 0; i < 12; i += 1) engine.dispatch({ type: 'PokePet', timestamp: at(1, 8) + 1000 + i * 100 });
    const cooled = engine.dispatch(petCat(at(1, 8) + 2300));
    expect(cooled.outcomes[0]?.inNegativeCooldown).toBe(true);
    expect(streakOf(engine)).toEqual(NONE);
  });
});

describe('§8.C.4 第 5 點：FillBowl 照顧紀錄', () => {
  it.each([
    ['kibble', KIBBLE],
    ['wet_food', 'shop_chicken_can'],
    ['treat', 'shop_freeze_dried'],
  ] as const)('食物 %s 不論份數計 1 次，與同商品 1 次 FeedPet 的紀錄及人格一致', (category, itemId) => {
    for (const quantity of [1, 3]) {
      const inventory = { [itemId]: quantity };
      const filled = engineOf(stateOf({ inventory }));
      const fed = engineOf(stateOf({ inventory }));
      const before = filled.getState().pet.memories.foodCategoryCounts[category] ?? 0;
      const { outcomes } = filled.dispatch({ type: 'FillBowl', timestamp: at(1, 8), bowl: 'food', itemId });
      fed.dispatch({ type: 'FeedPet', timestamp: at(1, 8), itemId });
      expect(outcomes[0]).toMatchObject({ status: 'executed', recordedToMemory: true });
      expect(filled.getState().pet.memories.foodCategoryCounts[category]).toBe(before + 1);
      expect(filled.getState().pet.memories).toEqual(fed.getState().pet.memories);
      expect(filled.getState().pet.basePersonality).toEqual(fed.getState().pet.basePersonality);
    }
  });

  it('水比照 1 次 DrinkWater；暫停中放入仍計照顧紀錄，但不計連續照顧', () => {
    const filled = engineOf(stateOf({ isCarePaused: true }));
    const drunk = engineOf(stateOf({ isCarePaused: true }));
    expect(filled.dispatch(fillWater(at(1, 9))).outcomes[0]).toMatchObject({ status: 'executed', recordedToMemory: true });
    drunk.dispatch(drink(at(1, 9)));
    expect(filled.getState().pet.memories.foodCategoryCounts.water).toBe(
      (stateOf().pet.memories.foodCategoryCounts.water ?? 0) + 1,
    );
    expect(filled.getState().pet.memories).toEqual(drunk.getState().pet.memories);
    expect(streakOf(filled)).toEqual(NONE);
  });
});
