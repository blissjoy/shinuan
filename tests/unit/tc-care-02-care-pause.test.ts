/**
 * TC-CARE-02 Care Pause（Master PRD v2.1.35 §8.C.3 第 5 點、§8.E.5）。
 * 經由 `createGameEngine` 執行；預期值取自規格原文。
 */
import { describe, expect, it } from 'vitest';
import type { CareStreak, GameCommand, GameEvent, GameState, PetState } from '../../packages/contracts/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { createGameEngine, createSeededRandom,  type GameEngine } from '../../packages/game-core/src/index';
import { SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const MINUTE = 60_000;
const KIBBLE = 'free_basic_kibble';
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

/** 第 1、2 日完成，於 `pauseDay` 啟用、第 8 日解除。 */
function pausedEngine(pauseDay: number): GameEngine {
  const engine = engineOf();
  care(engine, 1);
  care(engine, 2);
  run(engine, pause(true, at(pauseDay, 9)));
  // 暫停期間的指令不計
  const before = streakOf(engine);
  expect(care(engine, 5)).toBe(0);
  expect(streakOf(engine)).toEqual(before);
  run(engine, pause(false, at(8, 9)));
  return engine;
}

describe('TC-CARE-02：Care Pause', () => {
  it('第 3 日啟用、第 8 日解除：天數保留並銜接至解除當日', () => {
    expect(streakOf(pausedEngine(3))).toMatchObject({ days: 2, completedDate: dateOf(2), bridgedDate: dateOf(8) });
  });

  it.each([8, 9])('第 %d 日完成照顧即為第 3 天並發放', (day) => {
    const engine = pausedEngine(3);
    expect(care(engine, day)).toBe(1);
    expect(streakOf(engine)).toMatchObject({ days: 0, completedDate: dateOf(day), bridgedDate: dateOf(day) });
  });

  it('第 10 日才完成則為第 1 天', () => {
    const engine = pausedEngine(3);
    expect(care(engine, 10)).toBe(0);
    expect(streakOf(engine)?.days).toBe(1);
  });

  it('改於第 4 日啟用（已中斷）：天數歸 0，解除後從 1 起算', () => {
    const engine = pausedEngine(4);
    expect(streakOf(engine)).toMatchObject({ days: 0, bridgedDate: null });
    expect(care(engine, 8)).toBe(0);
    expect(streakOf(engine)?.days).toBe(1);
    expect(care(engine, 9)).toBe(0);
    expect(care(engine, 10)).toBe(1);
  });

  it('開始當日在未暫停時段完成照顧，照常計算並發放', () => {
    const engine = engineOf();
    care(engine, 1);
    care(engine, 2);
    expect(care(engine, 3, 8)).toBe(1);
    run(engine, pause(true, at(3, 12)));
    expect(streakOf(engine)).toMatchObject({ days: 0, bridgedDate: dateOf(3) });
  });

  it('同一時間點以指令執行當下是否暫停為準', () => {
    const engine = engineOf();
    engine.dispatchBatch([feed(at(1, 10)), pause(true, at(1, 10))]);
    expect(streakOf(engine)).toEqual(NONE);
    engine.dispatchBatch([feed(at(1, 11)), pause(false, at(1, 11))]);
    expect(streakOf(engine)?.today).toEqual({ localDate: dateOf(1), fed: true, watered: false, interacted: false });
  });

  it('重複設定同狀態或時鐘回撥都不更動', () => {
    const engine = engineOf();
    care(engine, 1);
    const active = streakOf(engine);
    run(engine, pause(false, at(2, 9)));
    expect(streakOf(engine)).toBe(active);
    run(engine, pause(true, at(2, 8)));
    expect(engine.getState().pet.isCarePaused).toBe(false);
    expect(streakOf(engine)).toBe(active);

    run(engine, pause(true, at(2, 10)));
    const paused = streakOf(engine);
    expect(paused?.bridgedDate).toBe(dateOf(2));
    run(engine, pause(true, at(4, 10)));
    expect(streakOf(engine)).toBe(paused);
  });
});
