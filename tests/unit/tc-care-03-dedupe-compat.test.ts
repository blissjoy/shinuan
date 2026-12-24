/**
 * TC-CARE-03 防重複與相容（Master PRD v2.1.35 §8.C.3 第 5 點、§8.E.5）。
 * 經由 `createGameEngine` 執行；預期值取自規格原文。
 */
import { describe, expect, it } from 'vitest';
import type { CareStreak, GameCommand, GameEvent, GameState, PetState } from '../../packages/contracts/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { createGameEngine, createSeededRandom, deserializeAndMigrateGameState, serializeGameState, type GameEngine } from '../../packages/game-core/src/index';
import { SAVE_TZ, mutable, makeGameState } from '../../packages/game-core/test/save-helpers';

const HOUR = 3_600_000;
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
const fillWater = (timestamp: number): GameCommand => ({ type: 'FillBowl', timestamp, bowl: 'water', itemId: WATER });
const pause = (enabled: boolean, timestamp: number): GameCommand => ({ type: 'ToggleCarePause', timestamp, enabled });
const streakOf = (engine: GameEngine): CareStreak | undefined => engine.getState().dailyLimits.careStreak;
const rewards = (events: readonly GameEvent[]) =>
  events.filter((e) => e.type === 'CoinsChanged' && e.reason === 'CARE_STREAK_REWARD');
/** 依序執行並回傳發放次數。 */
const run = (engine: GameEngine, ...commands: readonly GameCommand[]): number =>
  commands.reduce((sum, c) => sum + rewards(engine.dispatch(c).events).length, 0);
/** 某日 h 時起完成三項照顧。 */
const care = (engine: GameEngine, day: number, hour = 10): number =>
  run(engine, feed(at(day, hour)), drink(at(day, hour) + MINUTE), petCat(at(day, hour) + 2 * MINUTE));

describe('TC-CARE-03：防重複', () => {
  it('同日重複不計', () => {
    const engine = engineOf();
    care(engine, 1, 10);
    const done = streakOf(engine);
    care(engine, 1, 15);
    expect(streakOf(engine)).toBe(done);
    expect(done?.days).toBe(1);
  });

  it('時鐘回撥不計，且不覆寫當日已記錄的進度', () => {
    const engine = engineOf();
    run(engine, feed(at(2, 10)));
    const progress = streakOf(engine);
    run(engine, drink(at(2, 9)), petCat(at(2, 9)), drink(at(1, 10)), fillWater(at(1, 10)));
    expect(streakOf(engine)).toBe(progress);
    run(engine, drink(at(2, 11)), petCat(at(2, 12)));
    expect(streakOf(engine)?.days).toBe(1);
  });

  it('跨時區使本地日期倒退時不計，且不覆寫當日已記錄的進度', () => {
    const engine = engineOf();
    try {
      run(engine, feed(at(2, 1)));
      const progress = streakOf(engine);
      expect(progress?.today?.localDate).toBe(dateOf(2));
      tz.minutes = -600; // 實際時間前進，本地日期退回第 1 日
      const { outcomes } = engine.dispatch(fillWater(at(2, 2)));
      expect(outcomes[0]).toMatchObject({ status: 'executed', rollbackTick: false });
      expect(streakOf(engine)).toBe(progress);
      tz.minutes = SAVE_TZ;
      run(engine, drink(at(2, 10)), petCat(at(2, 10)));
      const done = streakOf(engine);
      expect(done?.days).toBe(1);
      tz.minutes = -600; // 已完成後倒退亦不得再次完成
      run(engine, feed(at(2, 11)), drink(at(2, 11)), petCat(at(2, 11)));
      expect(streakOf(engine)).toBe(done);
    } finally {
      tz.minutes = SAVE_TZ;
    }
  });

  it.each([
    ['不足 48 小時不發放', 48 * HOUR - 1, 0],
    ['恰滿 48 小時發放', 48 * HOUR, 1],
  ] as const)('%s，天數照常歸 0', (_label, elapsed, expected) => {
    const now = at(3, 10);
    const lastRewardAt = now - elapsed;
    const engine = engineOf(
      stateOf({}, {
        days: 2,
        completedDate: dateOf(2),
        bridgedDate: dateOf(2),
        lastRewardAt,
        today: { localDate: dateOf(3), fed: true, watered: true, interacted: false },
      }),
    );
    const { coins } = engine.getState().pet;
    engine.advanceTo(now - 1);
    const settled = engine.getState().pet.coins;
    expect(settled).toBeGreaterThanOrEqual(coins);
    expect(run(engine, petCat(now))).toBe(expected);
    expect(engine.getState().pet.coins).toBe(settled + 5 + 60 * expected);
    expect(streakOf(engine)).toMatchObject({
      days: 0,
      completedDate: dateOf(3),
      lastRewardAt: expected === 1 ? now : lastRewardAt,
    });
  });

  it('指令時間早於 lastRewardAt 不計', () => {
    const streak: CareStreak = { ...NONE, lastRewardAt: at(1, 12) };
    const engine = engineOf(stateOf({}, streak));
    run(engine, feed(at(1, 11)));
    expect(streakOf(engine)).toEqual(streak);
    run(engine, feed(at(1, 12)));
    expect(streakOf(engine)?.today?.fed).toBe(true);
  });
});

describe('TC-CARE-03：相容與保存', () => {
  function legacyState(): Record<string, any> {
    const legacy = mutable(stateOf());
    delete legacy['dailyLimits']['careStreak'];
    return legacy;
  }

  it('缺少 careStreak 的既有存檔載入後採預設值，積分不變', () => {
    const legacy = legacyState();
    const { state } = deserializeAndMigrateGameState(JSON.stringify(legacy));
    expect(state.dailyLimits.careStreak).toEqual(NONE);
    expect(state.pet.coins).toBe(legacy['pet']['coins']);
  });

  it('未遷移而缺少 careStreak：無計入或切換時不補欄位，計入時以預設值起算', () => {
    const engine = engineOf(legacyState() as unknown as GameState);
    const { dailyLimits } = engine.getState();
    engine.dispatch({ type: 'PokePet', timestamp: at(1, 9) });
    run(engine, pause(false, at(1, 9)));
    expect(engine.getState().dailyLimits).toBe(dailyLimits);
    care(engine, 1);
    expect(streakOf(engine)?.days).toBe(1);
  });

  it('跨日不清除，存讀檔後天數一致並可接續發放', () => {
    const engine = engineOf();
    care(engine, 1);
    care(engine, 2);
    const streak = streakOf(engine);
    const { events } = engine.advanceTo(at(3, 1));
    expect(events.some((e) => e.type === 'DayRolledOver')).toBe(true);
    expect(engine.getState().dailyLimits.localDate).toBe(dateOf(3));
    expect(streakOf(engine)).toEqual(streak);

    const { state } = deserializeAndMigrateGameState(serializeGameState(engine.getState()));
    expect(state.dailyLimits.careStreak).toEqual(streak);
    expect(care(engineOf(state), 3)).toBe(1);
  });
});
