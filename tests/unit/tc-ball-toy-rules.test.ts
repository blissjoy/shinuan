/**
 * TC-BALL-01／02：丟玩具的三種機率、在外被叫回與睡覺打擾（PRD v2.1.42 §8.D「玩具」；SHINUAN-HOME-LIFE-01 第 3 節）。
 */
import { describe, expect, it } from 'vitest';
import type { GameCommand, GameState, PetState } from '../../packages/contracts/src/index';
import {
  createGameEngine,
  createSeededRandom,
  moodAfterSleepDisturb,
  nextRandom,
  recordSleepDisturb,
  rollToyAway,
  rollToySleep,
  sameSleepEndsAt,
  toyAwayProbability,
  toySleepProbability,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { SAVE_TZ as TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const HOUR = 3_600_000;
/** 本地 2026-12-01 的整點。 */
const local = (hour: number): number => Date.UTC(2026, 11, 1, hour) - TZ * 60_000;
const NIGHT = local(25);
const NOON = local(12);
const SEED = makeGameState().pet.genetics.seed;

const who = (curiosity: number, laziness: number, mood = 60, extra: Partial<PetState> = {}): PetState => {
  const { pet } = makeGameState();
  return { ...pet, basePersonality: { ...pet.basePersonality, curiosity, laziness }, needs: { hunger: 90, hydration: 90, mood }, ...extra };
};

/** 睡著的貓：預設天性使睡覺玩球機率最低（夜間 0.015）。 */
function engineOf(at: number, pet: PetState = who(0, 100)): GameEngine {
  const base = makeGameState();
  const initialState: GameState = { ...base, pet: { ...pet, lastSimulatedAt: at } };
  return createGameEngine({
    clock: { now: () => at, getTimezoneOffsetMinutes: () => TZ },
    rng: createSeededRandom('ball'),
    config,
    initialState,
  });
}
const toy = (timestamp: number, location: 'home' | 'away' = 'home'): GameCommand => ({ type: 'PlayToy', timestamp, location });
/** 自 `from` 起第一個會讓判定為 `joined` 的時間。 */
const find = (from: number, joined: boolean, roll: (t: number) => boolean): number => {
  for (let t = from; t < from + 20_000; t += 1) if (roll(t) === joined) return t;
  throw new Error('not found');
};
const asleep = (from: number, joined: boolean, pet: PetState) => find(from, joined, (t) => rollToySleep(pet, t, TZ));
const LAZY = who(0, 100);
/** 自 `from` 起每秒丟 1 次、共 `count` 次，都不答應。 */
function disturb(engine: GameEngine, from: number, count: number, step = 1_000) {
  return Array.from({ length: count }, (_, i) => engine.dispatch(toy(asleep(from + i * step, false, LAZY))));
}
const only = (r: ReturnType<GameEngine['dispatch']>, type: string) => r.events.filter((e) => e.type === type);

describe('TC-BALL-01 機率', () => {
  it('在外：公式、心情加減與上下限', () => {
    expect(toyAwayProbability(who(50, 50, 40))).toBeCloseTo(0.35, 12);
    expect(toyAwayProbability(who(60, 40, 69.9))).toBeCloseTo(0.47, 12);
    expect(toyAwayProbability(who(50, 50, 70))).toBeCloseTo(0.5, 12);
    expect(toyAwayProbability(who(50, 50, 39.9))).toBeCloseTo(0.2, 12);
    expect(toyAwayProbability(who(100, 0, 90))).toBe(0.95);
    expect(toyAwayProbability(who(0, 100, 10))).toBe(0.1);
  });

  it('睡覺：公式、上下限，夜間在上下限之後減半', () => {
    expect(toySleepProbability(who(60, 40), NOON, TZ)).toBeCloseTo(0.25, 12);
    expect(toySleepProbability(who(100, 0), NOON, TZ)).toBe(0.4);
    expect(toySleepProbability(who(0, 100), NOON, TZ)).toBe(0.03);
    expect(toySleepProbability(who(100, 0), NIGHT, TZ)).toBe(0.2);
    expect(toySleepProbability(who(0, 100), NIGHT, TZ)).toBe(0.015);
    expect(toySleepProbability(who(100, 0), local(23) - 1, TZ)).toBe(0.4);
    expect(toySleepProbability(who(100, 0), local(23), TZ)).toBe(0.2);
    expect(toySleepProbability(who(100, 0), local(31) - 1, TZ)).toBe(0.2);
    expect(toySleepProbability(who(100, 0), local(31), TZ)).toBe(0.4);
  });

  it('睡覺：生病為 0', () => {
    expect(toySleepProbability(who(100, 0, 60, { health: 40 }), NIGHT, TZ)).toBe(0);
    expect(toySleepProbability(who(100, 0, 60, { health: 60, recoveryState: 'NATURAL_RECOVERY' }), NIGHT, TZ)).toBe(0);
  });

  it('各用自己的種子', () => {
    const pet = who(50, 50);
    for (let t = NIGHT; t < NIGHT + 300; t += 1) {
      expect(rollToyAway(pet, t)).toBe(nextRandom(createSeededRandom(`${SEED}:toy-away:v1:${t}`)) < toyAwayProbability(pet));
      expect(rollToySleep(pet, t, TZ)).toBe(nextRandom(createSeededRandom(`${SEED}:toy-sleep:v1:${t}`)) < 0.075);
    }
  });
});

describe('TC-BALL-01 在外面', () => {
  const pet = who(50, 50);

  it('答應：只回家、不套用陪玩，出門時段不變', () => {
    const t = find(NOON, true, (at) => rollToyAway(pet, at));
    const engine = engineOf(NOON, pet);
    const idle = engineOf(NOON, pet);
    const r = engine.dispatch(toy(t, 'away'));
    idle.advanceTo(t);
    expect(r.events.filter((e) => ['ToyThrown', 'PetReturnedHome', 'CommandExecuted'].includes(e.type))).toMatchObject([
      { type: 'ToyThrown', situation: 'away', joined: true },
      { type: 'PetReturnedHome', timestamp: t, reason: 'toy' },
    ]);
    expect(engine.getState()).toEqual(idle.getState()); // 含 homeDoor
  });

  it('不答應：不回家，數值不變；夜間也不計打擾', () => {
    const engine = engineOf(NIGHT, pet);
    const idle = engineOf(NIGHT, pet);
    let t = NIGHT;
    for (let i = 0; i < 6; i += 1) {
      t = find(t + 1, false, (at) => rollToyAway(pet, at));
      const r = engine.dispatch(toy(t, 'away'));
      expect(only(r, 'ToyThrown')).toMatchObject([{ situation: 'away', joined: false }]);
      expect(only(r, 'PetReturnedHome')).toEqual([]);
      expect(only(r, 'SleepDisturbed')).toEqual([]);
      idle.advanceTo(t);
    }
    expect(engine.getState()).toEqual(idle.getState());
  });
});

describe('TC-BALL-02 睡覺', () => {
  it('答應：醒來等著，PlayWithPet 才玩，玩完回去睡', () => {
    const pet = who(100, 0);
    const t = asleep(NIGHT + 1, true, pet);
    const engine = engineOf(NIGHT, pet);
    expect(engine.getViewModel().display.isSleeping).toBe(true);
    const r = engine.dispatch(toy(t));
    expect(only(r, 'ToyThrown')).toMatchObject([{ situation: 'asleep', joined: true }]);
    expect(engine.getState().pet.needs.mood).toBeCloseTo(60, 2);
    expect(engine.getLastDecision().animationId).toBe('waking');
    engine.advanceTo(t + 5_000); // 走到球旁期間保持清醒
    expect(engine.getViewModel().display.isSleeping).toBe(false);
    const played = engine.dispatch({ type: 'PlayWithPet', timestamp: t + 6_000 });
    expect(only(played, 'PetPlayed')).toHaveLength(1);
    expect(engine.getLastDecision().animationId).toBe('play');
    expect(engine.getState().pet.needs.mood).toBeGreaterThan(60);
    engine.advanceTo(t + 8_000);
    expect(engine.getViewModel().display.isSleeping).toBe(true);
  });

  it('第 4 次生氣一次：心情 -3、Priority 90 播 4 秒後回去睡', () => {
    const engine = engineOf(NIGHT);
    const rs = disturb(engine, NIGHT + 1_000, 4);
    expect(rs.map((r) => only(r, 'ToyThrown')[0])).toMatchObject(Array(4).fill({ situation: 'asleep', joined: false }));
    expect(rs.map((r) => only(r, 'SleepDisturbed').length)).toEqual([0, 0, 0, 1]);
    const [event] = only(rs[3]!, 'SleepDisturbed') as { timestamp: number; moodDelta: number }[];
    expect(event!.moodDelta).toBeCloseTo(-3, 9);
    expect(engine.getState().pet.needs.mood).toBeCloseTo(rs[2]!.state.pet.needs.mood - 3, 2);
    expect(engine.getLastDecision()).toMatchObject({ animationId: 'turn_back_angry', durationMs: 4_000 });
    engine.advanceTo(event!.timestamp + 3_999);
    expect(engine.getLastDecision().animationId).toBe('turn_back_angry');
    expect(engine.getBehaviorState().activePriority).toBe(90);
    engine.advanceTo(event!.timestamp + 4_000);
    expect(engine.getViewModel().display.isSleeping).toBe(true);
  });

  it('窗口 10 秒，含端點', () => {
    const at = (...times: number[]) =>
      times.reduce((s, t) => recordSleepDisturb(s.state, t, TZ), { state: { timestamps: [], refusesUntil: null } as Parameters<typeof recordSleepDisturb>[0], angry: false });
    expect(at(NIGHT, NIGHT + 1, NIGHT + 2, NIGHT + 10_000).angry).toBe(true);
    expect(at(NIGHT, NIGHT + 1, NIGHT + 2, NIGHT + 10_001).angry).toBe(false);
  });

  it('心情不低於 40，原本 <= 40 不扣', () => {
    expect([60, 43, 42, 40, 20].map(moodAfterSleepDisturb)).toEqual([57, 40, 40, 40, 20]);
    const engine = engineOf(NIGHT, { ...LAZY, needs: { ...LAZY.needs, mood: 30 } });
    const last = disturb(engine, NIGHT + 1_000, 4)[3]!;
    expect(only(last, 'SleepDisturbed')).toMatchObject([{ moodDelta: 0 }]);
  });

  it('同一段睡眠：夜間到下一個 07:00，其他時段 2 小時', () => {
    expect(sameSleepEndsAt(local(23), TZ)).toBe(local(31));
    expect(sameSleepEndsAt(local(25), TZ)).toBe(local(31));
    expect(sameSleepEndsAt(local(31) - 1, TZ)).toBe(local(31));
    expect(sameSleepEndsAt(local(31), TZ)).toBe(local(33));
    expect(sameSleepEndsAt(local(23) - 1, TZ)).toBe(local(25) - 1);
    expect(sameSleepEndsAt(NOON, TZ)).toBe(NOON + 2 * HOUR);
  });

  it('生氣後同一晚不再答應，每滿 4 次再生氣；重開後重算', () => {
    const engine = engineOf(NIGHT);
    disturb(engine, NIGHT + 1_000, 4);
    const t = asleep(NIGHT + HOUR, true, LAZY); // 沒生氣過的話會答應
    const reopened = engineOf(NIGHT, engine.getState().pet);
    expect(only(engine.dispatch(toy(t)), 'ToyThrown')).toMatchObject([{ situation: 'asleep', joined: false }]);
    expect(only(reopened.dispatch(toy(t)), 'ToyThrown')).toMatchObject([{ situation: 'asleep', joined: true }]);
    const rs = [1, 2, 3].map((i) => engine.dispatch(toy(t + i * 1_000)));
    expect(rs.map((r) => only(r, 'SleepDisturbed').length)).toEqual([0, 0, 1]);
  });

  it('隔天晚上恢復', () => {
    const engine = engineOf(NIGHT);
    disturb(engine, NIGHT + 1_000, 4);
    const next = NIGHT + 24 * HOUR;
    engine.replaceState({ ...engine.getState(), pet: { ...LAZY, lastSimulatedAt: next } }, { keepBehaviorRuntime: true });
    const t = asleep(next, true, LAZY);
    expect(only(engine.dispatch(toy(t)), 'ToyThrown')).toMatchObject([{ situation: 'asleep', joined: true }]);
  });

  it('生病：只滾球，不計打擾、不扣心情', () => {
    const pet: PetState = { ...LAZY, health: 60, recoveryState: 'NATURAL_RECOVERY' };
    const engine = engineOf(NIGHT, pet);
    const idle = engineOf(NIGHT, pet);
    for (let i = 1; i <= 8; i += 1) {
      const r = engine.dispatch(toy(NIGHT + i * 500));
      idle.advanceTo(NIGHT + i * 500);
      expect(only(r, 'ToyThrown')).toMatchObject([{ situation: 'asleep', joined: false }]);
      expect(only(r, 'SleepDisturbed')).toEqual([]);
    }
    expect(engine.getState()).toEqual(idle.getState());
  });

  it('摸摸與戳貓不計入打擾', () => {
    const engine = engineOf(NIGHT);
    disturb(engine, NIGHT + 1_000, 3);
    const events = [
      ...engine.dispatch({ type: 'PokePet', timestamp: NIGHT + 4_000 }).events,
      ...engine.dispatch({ type: 'PetCat', timestamp: NIGHT + 4_100 }).events,
    ];
    expect(events.some((e) => e.type === 'SleepDisturbed')).toBe(false);
  });

  it('同一批次：第 4 次生氣後，其餘依醒著判定', () => {
    const engine = engineOf(NIGHT);
    const t = asleep(NIGHT + 1_000, false, LAZY);
    const r = engine.dispatchBatch(Array.from({ length: 5 }, () => toy(t)));
    expect(only(r, 'ToyThrown').map((e) => (e as { situation: string }).situation)).toEqual(['asleep', 'asleep', 'asleep', 'asleep', 'awake']);
    expect(only(r, 'SleepDisturbed')).toHaveLength(1);
  });

  it('跨過 23:00 後第一次丟球即依睡覺判定', () => {
    const engine = engineOf(local(22));
    const t = asleep(local(24), false, LAZY);
    expect(only(engine.dispatch(toy(t)), 'ToyThrown')).toMatchObject([{ situation: 'asleep' }]);
  });
});

describe('丙1b PlayToy 之後的 PlayWithPet', () => {
  const EAGER = who(100, 0);
  const wake = () => {
    const t = asleep(NIGHT + 1, true, EAGER);
    const engine = engineOf(NIGHT, EAGER);
    engine.dispatch(toy(t));
    return { engine, t };
  };

  it('waking 播放中就送：排在 waking 之後播放，數值立即套用', () => {
    const { engine, t } = wake();
    const r = engine.dispatch({ type: 'PlayWithPet', timestamp: t + 500 });
    expect(only(r, 'PetPlayed')).toHaveLength(1);
    expect(engine.getLastDecision().animationId).toBe('waking');
    engine.advanceTo(t + 2_300);
    expect(engine.getLastDecision().animationId).toBe('play');
    engine.advanceTo(t + 60_000);
    expect(engine.getViewModel().display.isSleeping).toBe(true);
  });

  it('等待中再丟球：依醒著判定，不計打擾', () => {
    const { engine, t } = wake();
    const rs = [0, 1, 2, 3, 4].map((i) => engine.dispatch(toy(t + i * 500)));
    expect(rs.flatMap((r) => only(r, 'ToyThrown')).map((e) => (e as { situation: string }).situation)).toEqual(Array(5).fill('awake'));
    expect(rs.flatMap((r) => only(r, 'SleepDisturbed'))).toEqual([]);
  });

  it('一直沒送：30 秒後回去睡，心情不變', () => {
    const { engine, t } = wake();
    engine.advanceTo(t + 29_999);
    expect(engine.getViewModel().display.isSleeping).toBe(false);
    engine.advanceTo(t + 30_000);
    expect(engine.getViewModel().display.isSleeping).toBe(true);
    expect(engine.getState().pet.needs.mood).toBeCloseTo(60, 1);
  });

  it('夜間在外被叫回：不當成睡著，隨後的 PlayWithPet 有效', () => {
    const t = find(NIGHT + 1, true, (at) => rollToyAway(EAGER, at));
    const engine = engineOf(NIGHT, EAGER);
    engine.dispatch(toy(t, 'away'));
    engine.advanceTo(t + 3_000);
    expect(engine.getViewModel().display.isSleeping).toBe(false);
    const r = engine.dispatch({ type: 'PlayWithPet', timestamp: t + 4_000 });
    expect(only(r, 'PetPlayed')).toHaveLength(1);
    expect(engine.getLastDecision().animationId).toBe('play');
  });

  it('沒答應或冷卻中不發 PetPlayed', () => {
    const engine = engineOf(NIGHT);
    expect(disturb(engine, NIGHT + 1_000, 4).flatMap((r) => only(r, 'PetPlayed'))).toEqual([]);
    const r = engine.dispatch({ type: 'PlayWithPet', timestamp: NIGHT + 6_000 });
    expect(only(r, 'CommandExecuted')).toHaveLength(1);
    expect(only(r, 'PetPlayed')).toEqual([]);
  });
});
