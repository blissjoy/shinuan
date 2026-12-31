/**
 * TC-DOOR-01～05、07 家門、自己出門與回家（Master PRD v2.1.39 §8.B.4、§8.E.6）中不需手機的部分。
 * 離開畫面的時機與懸浮窗啟動屬 Android，不在本檔。時鐘固定 UTC+8。
 */
import { describe, expect, it } from 'vitest';
import type { BowlState, FeedingTraitLevel, GameState, PetState } from '../../packages/contracts/src/index';
import {
  HOME_DOOR_SLOT_MS,
  createGameEngine,
  createSeededRandom,
  deriveFeedingTraits,
  deserializeAndMigrateGameState,
  homeDoorSlot,
  homeStayMinutesRange,
  homeStayMs,
  isOutingBlocked,
  isValidGameState,
  outingChance,
  rollOuting,
  serializeGameState,
  shouldReturnHome,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { makeGameState, mutable } from '../../packages/game-core/test/save-helpers';

const TZ = 480;
const HOUR = 3_600_000;
/** 本地 12 月 1 日的時刻（UTC+8）。 */
const at = (hour: number, minute = 0): number => Date.UTC(2026, 11, 1, hour - 8, minute);
const NOON = at(12);
const UNLOCKED = { locked: false, lastCheckedSlot: null } as const;

type Setup = Partial<Omit<PetState, 'needs' | 'genetics'>> & { needs?: Partial<PetState['needs']>; seed?: string };

function engineOf({ needs, seed, ...pet }: Setup = {}): GameEngine {
  const base = makeGameState();
  const initialState: GameState = {
    ...base,
    pet: {
      ...base.pet,
      lastSimulatedAt: NOON,
      homeDoor: UNLOCKED,
      ...pet,
      needs: { hunger: 90, hydration: 90, mood: 80, ...needs },
      genetics: { ...base.pet.genetics, seed: seed ?? base.pet.genetics.seed },
    },
  };
  return createGameEngine({
    clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ },
    rng: createSeededRandom('door'),
    config,
    initialState,
  });
}
const doorOf = (engine: GameEngine) => engine.getState().pet.homeDoor;
const water = (placedAt = NOON, servings = 4): BowlState => ({ itemId: 'free_fresh_water', servings, placedAt });

function seedOf(level: FeedingTraitLevel): string {
  for (let i = 0; ; i += 1) {
    const traits = deriveFeedingTraits(`door-${i}`);
    if (traits.appetite === level && traits.thirst === level) return `door-${i}`;
  }
}
/** 指定時段會（不會）出門的 seed。 */
function seedRolling(goes: boolean, slot: number): string {
  for (let i = 0; ; i += 1) {
    const seed = `roll-${i}`;
    const { pet } = engineOf({ seed }).getState();
    if (rollOuting(pet, slot) === goes) return seed;
  }
}

describe('TC-DOOR-01 機率', () => {
  const petOf = (curiosity: number, laziness: number, mood: number, seed = 's'): PetState =>
    engineOf({ basePersonality: { affection: 50, tsundere: 50, curiosity, laziness }, needs: { mood }, seed }).getState().pet;

  it.each([
    [85, 45, 80, 0.275, 0.0725, 0.655125],
    [50, 75, 80, 0.1425, 0.055, 0.379325],
    [40, 85, 80, 0.1025, 0.05, 0.29475],
    [40, 85, 30, 0.05, 0.05, 0.195],
  ])('好奇 %d、慵懶 %d、心情 %d', (curiosity, laziness, mood, nature, whim, total) => {
    const chance = outingChance(petOf(curiosity, laziness, mood));
    expect(Math.abs(chance.nature - nature)).toBeLessThan(1e-9);
    expect(Math.abs(chance.whim - whim)).toBeLessThan(1e-9);
    expect(Math.abs(chance.total - total)).toBeLessThan(1e-9);
  });

  it('心情 40、70 為邊界', () => {
    const nature = (mood: number) => outingChance(petOf(85, 45, mood)).nature;
    expect(nature(70)).toBeCloseTo(0.275, 9);
    expect(nature(69.999)).toBeCloseTo(0.225, 9);
    expect(nature(40)).toBeCloseTo(0.225, 9);
    expect(nature(39.999)).toBeCloseTo(0.175, 9);
  });

  it.each([
    [85, 45, 0.655125],
    [50, 75, 0.379325],
    [40, 85, 0.29475],
  ])('好奇 %d、慵懶 %d：連續 100,000 個時段的比例與出門機率相差不超過 1 個百分點，且結果恆定', (curiosity, laziness, total) => {
    const pet = petOf(curiosity, laziness, 80, `ratio-${curiosity}`);
    let count = 0;
    for (let slot = 990_000; slot < 1_090_000; slot += 1) if (rollOuting(pet, slot)) count += 1;
    expect(Math.abs(count / 100_000 - total)).toBeLessThanOrEqual(0.01);
    expect(rollOuting(pet, 990_000)).toBe(rollOuting(pet, 990_000));
  });

  it('判定不消耗行為決策的亂數序列', () => {
    let calls = 0;
    const make = () => {
      const { pet } = engineOf().getState();
      const source = createSeededRandom('count');
      return createGameEngine({
        clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ },
        rng: { next: () => ((calls += 1), source.next()) },
        config,
        initialState: { ...makeGameState(), pet },
      });
    };
    make().advanceTo(NOON + HOUR);
    const expected = calls;
    calls = 0;
    make().checkOuting(NOON + HOUR, true);
    expect(calls).toBe(expected);
  });
});

describe('TC-DOOR-02 條件', () => {
  it.each<[string, Setup, boolean]>([
    ['家門上鎖', { homeDoor: { locked: true, lastCheckedSlot: null } }, true],
    ['沒有懸浮窗權限', {}, false],
    ['Care Pause', { isCarePaused: true }, true],
    ['恢復中', { recoveryState: 'NATURAL_RECOVERY', health: 60 }, true],
    ['健康 40', { health: 40 }, true],
    ['飽食低於 40', { needs: { hunger: 39.9 }, seed: seedOf('low') }, true],
    ['水分低於 40', { needs: { hydration: 39.9 }, seed: seedOf('low') }, true],
  ])('%s：不出門，也不用掉時段', (_label, setup, permitted) => {
    const engine = engineOf(setup);
    const before = doorOf(engine);
    expect(engine.checkOuting(NOON, permitted).kind).toBe('blocked');
    expect(doorOf(engine)).toEqual(before);
  });

  it.each<[FeedingTraitLevel, number, boolean]>([
    ['low', 40, false],
    ['low', 39.999, true],
    ['normal', 40, false],
    ['normal', 39.999, true],
    ['high', 40, false],
    ['high', 39.999, true],
  ])('碗是空的，食性 %s、數值 %d：不能出門=%s', (level, value, blocked) => {
    for (const key of ['hunger', 'hydration'] as const) {
      const engine = engineOf({ seed: seedOf(level), needs: { [key]: value } });
      expect(engine.checkOuting(NOON, true).kind === 'blocked').toBe(blocked);
    }
  });

  it.each<[FeedingTraitLevel, number]>([['low', 60], ['normal', 70], ['high', 75]])(
    '食性 %s：數值恰為 %d 且碗裡有可吃的才擋；略高、或碗裡沒有可吃的不擋',
    (level, start) => {
      for (const kind of ['food', 'water'] as const) {
        const petOf = (value: number) =>
          engineOf({ seed: seedOf(level), needs: { [kind === 'food' ? 'hunger' : 'hydration']: value } }).getState().pet;
        expect(isOutingBlocked(petOf(start), true, (k) => k === kind)).toBe(true);
        expect(isOutingBlocked(petOf(start), true, (k) => k !== kind)).toBe(false);
        expect(isOutingBlocked(petOf(start + 0.001), true, () => true)).toBe(false);
      }
    },
  );

  it('生病的貓一律採 low 門檻，但本來就不出門', () => {
    const { pet } = engineOf({ seed: seedOf('high'), health: 40 }).getState();
    expect(isOutingBlocked(pet, true, () => false)).toBe(true);
  });

  it('碗裡不新鮮：到開始門檻仍可出門', () => {
    const engine = engineOf({ seed: seedOf('normal'), needs: { hydration: 60 }, waterBowl: water(NOON - 29 * HOUR) });
    expect(['go', 'stay']).toContain(engine.checkOuting(NOON, true).kind);
  });

  it('先推進到當下：離開後才變餓，以推進後的狀態為準', () => {
    const engine = engineOf({ seed: seedOf('low'), needs: { hunger: 42 } });
    expect(engine.checkOuting(NOON + 6 * HOUR, true).kind).toBe('blocked');
    expect(engine.getState().pet.lastSimulatedAt).toBe(NOON + 6 * HOUR);
    expect(engine.getState().pet.needs.hunger).toBeLessThan(40);
  });

  it('深夜可以出門；跨日的結算照常進行', () => {
    const night = at(26);
    const engine = engineOf({ seed: seedRolling(true, homeDoorSlot(night)), lastSimulatedAt: at(22) });
    const { kind, result } = engine.checkOuting(night, true);
    expect(kind).toBe('go');
    expect(result.events.some((e) => e.type === 'DayRolledOver')).toBe(true);
  });
});

describe('TC-DOOR-03 時段', () => {
  it('同一時段只判定一次，跨時段才再判定；錯過的時段不補做', () => {
    const engine = engineOf({ seed: seedRolling(false, homeDoorSlot(NOON)) });
    expect(engine.checkOuting(NOON, true).kind).toBe('stay');
    expect(engine.checkOuting(at(12, 29), true).kind).toBe('slot_used');
    expect(['go', 'stay']).toContain(engine.checkOuting(at(12, 30), true).kind);
    engine.checkOuting(at(15), true);
    expect(doorOf(engine)?.lastCheckedSlot).toBe(homeDoorSlot(at(15)));
  });

  it.each([
    ['只叫回', false],
    ['叫回後又放養、回家吃喝', true],
  ])('12:29 叫回：12:30 的時段不判定，13:00 可判定（%s）', (_label, selfFed) => {
    const engine = engineOf();
    engine.recordHomeReturn(at(12, 29), 'called');
    if (selfFed) engine.recordHomeReturn(at(12, 29), 'self_feeding');
    expect(engine.checkOuting(at(12, 30), true).kind).toBe('slot_used');
    expect(engine.checkOuting(at(12, 59), true).kind).toBe('slot_used');
    expect(['go', 'stay']).toContain(engine.checkOuting(at(13), true).kind);
  });

  it('時鐘回撥不判定、狀態不變（含尚未判定過）；時間恢復後即可判定', () => {
    const engine = engineOf();
    const before = engine.getState();
    expect(engine.checkOuting(NOON - HOUR, true).kind).toBe('clock_rollback');
    for (const how of ['called', 'self_feeding'] as const) engine.recordHomeReturn(NOON - HOUR, how);
    expect(engine.getState()).toBe(before);
    expect(['go', 'stay']).toContain(engine.checkOuting(NOON, true).kind);
    engine.recordHomeReturn(NOON - 5 * HOUR, 'called');
    expect(doorOf(engine)?.lastCheckedSlot).toBe(homeDoorSlot(NOON));
  });

  it('判定成立即用掉時段，系統拒絕啟動後同時段不重試', () => {
    const engine = engineOf({ seed: seedRolling(true, homeDoorSlot(NOON)) });
    expect(engine.checkOuting(NOON, true).kind).toBe('go');
    expect(engine.checkOuting(NOON + 1, true).kind).toBe('slot_used');
  });

  it('時段長度為 30 分鐘', () => expect(HOME_DOOR_SLOT_MS).toBe(1_800_000));
});

describe('TC-DOOR-04 回家吃喝', () => {
  it.each([true, false])('上鎖=%s：到開始門檻且碗內新鮮即回家，結算與一直在家的貓相同', (locked) => {
    const setup: Setup = { seed: seedOf('normal'), needs: { hydration: 50 }, waterBowl: water() };
    const roaming = engineOf({ ...setup, homeDoor: { locked, lastCheckedSlot: null } });
    const home = engineOf(setup);
    const { events } = roaming.advanceTo(NOON + 5 * HOUR);
    home.advanceTo(NOON + 5 * HOUR);
    expect(shouldReturnHome(events)).toBe(true);
    roaming.recordHomeReturn(NOON + 5 * HOUR, 'self_feeding');
    const { homeDoor: _a, ...a } = roaming.getState().pet;
    const { homeDoor: _b, ...b } = home.getState().pet;
    expect(a).toEqual(b);
    expect(roaming.checkOuting(NOON + 5 * HOUR, true).kind).toBe('slot_used');
    const next = roaming.checkOuting(NOON + 5.5 * HOUR, true).kind;
    if (locked) expect(next).toBe('blocked');
    else expect(['go', 'stay']).toContain(next);
  });

  it.each([
    ['空碗', null],
    ['不新鮮', water(NOON - 29 * HOUR)],
  ])('%s：不回家', (_label, waterBowl) => {
    const engine = engineOf({ seed: seedOf('normal'), needs: { hydration: 50 }, waterBowl });
    expect(shouldReturnHome(engine.advanceTo(NOON + 5 * HOUR).events)).toBe(false);
  });

  it('放養中放入貓碗且當下會吃即回家；不會吃則不回家', () => {
    const fill = { type: 'FillBowl', bowl: 'water', itemId: 'free_fresh_water', timestamp: NOON } as const;
    expect(shouldReturnHome(engineOf({ needs: { hydration: 60 } }).dispatch(fill).events)).toBe(true);
    expect(shouldReturnHome(engineOf({ needs: { hydration: 95 } }).dispatch(fill).events)).toBe(false);
  });
});

describe('TC-DOOR-07 吃完再出門（核心條件）', () => {
  it('不擲機率、時段已用掉也可以，且不另外用掉時段', () => {
    const engine = engineOf({ seed: seedRolling(false, homeDoorSlot(NOON)) });
    engine.recordHomeReturn(NOON, 'self_feeding');
    const before = doorOf(engine);
    expect(engine.checkOuting(NOON, true).kind).toBe('slot_used');
    expect(engine.canGoOutAgain(NOON + 60_000, true)).toBe(true);
    expect(doorOf(engine)).toEqual(before);
    expect(engine.getState().pet.lastSimulatedAt).toBe(NOON + 60_000);
  });

  it.each<[string, Setup, boolean]>([
    ['家門上鎖', { homeDoor: { locked: true, lastCheckedSlot: null } }, true],
    ['沒有懸浮窗權限', {}, false],
    ['Care Pause', { isCarePaused: true }, true],
    ['健康 40', { health: 40 }, true],
    ['還餓', { needs: { hunger: 39.9 }, seed: seedOf('low') }, true],
    ['還渴', { needs: { hydration: 39.9 }, seed: seedOf('low') }, true],
  ])('%s：留在家', (_label, setup, permitted) => {
    const engine = engineOf(setup);
    expect(engine.canGoOutAgain(NOON, permitted)).toBe(false);
    expect(doorOf(engine)?.lastCheckedSlot).toBeNull();
  });

  it('時鐘回撥：不出門，狀態不變', () => {
    const engine = engineOf();
    const before = engine.getState();
    expect(engine.canGoOutAgain(NOON - HOUR, true)).toBe(false);
    expect(engine.getState()).toBe(before);
  });
});

describe('出門與回家事件（SHINUAN-HOME-LIFE-01）', () => {
  const kinds = (events: readonly { type: string }[]) => events.map((e) => e.type).filter((t) => t === 'PetWentOut' || t === 'PetReturnedHome');

  it('自己出門：只有 go 才在最後附 1 筆 PetWentOut', () => {
    const go = engineOf({ seed: seedRolling(true, homeDoorSlot(NOON)) }).checkOuting(NOON, true);
    expect(go.kind).toBe('go');
    expect(go.result.events.at(-1)).toEqual({ type: 'PetWentOut', timestamp: NOON });
    expect(kinds(go.result.events)).toEqual(['PetWentOut']);

    const stayer = engineOf({ seed: seedRolling(false, homeDoorSlot(NOON)) });
    for (const [kind, t, permitted] of [['stay', NOON, true], ['slot_used', NOON + 1, true], ['blocked', NOON + HOUR, false], ['clock_rollback', NOON, true]] as const) {
      const check = stayer.checkOuting(t, permitted);
      expect(check.kind).toBe(kind);
      expect(kinds(check.result.events)).toEqual([]);
    }
  });

  it('回家後再出門：checkOutingAgain 的結果與 canGoOutAgain 一致，go 才有事件', () => {
    const again = engineOf().checkOutingAgain(NOON, true);
    expect(again.kind).toBe('go');
    expect(kinds(again.result.events)).toEqual(['PetWentOut']);
    expect(engineOf().canGoOutAgain(NOON, true)).toBe(true);

    const blocked = engineOf().checkOutingAgain(NOON, false);
    expect(blocked.kind).toBe('blocked');
    expect(kinds(blocked.result.events)).toEqual([]);

    const engine = engineOf();
    const before = engine.getState();
    const rollback = engine.checkOutingAgain(NOON - HOUR, true);
    expect(rollback.kind).toBe('clock_rollback');
    expect(rollback.result.events).toEqual([]);
    expect(engine.getState()).toBe(before);
  });

  it.each(['self_feeding', 'called'] as const)('回家（%s）：回傳 1 筆 PetReturnedHome；回撥時沒有事件', (reason) => {
    const engine = engineOf();
    expect(engine.recordHomeReturn(NOON, reason).events).toEqual([{ type: 'PetReturnedHome', timestamp: NOON, reason }]);
    expect(engine.recordHomeReturn(NOON - HOUR, reason).events).toEqual([]);
  });
});

describe('回家停留時間（SHINUAN-HOME-LIFE-01 §4）', () => {
  const petOf = (curiosity: number, laziness: number, seed = 'stay'): PetState =>
    engineOf({ basePersonality: { affection: 50, tsundere: 50, curiosity, laziness }, seed }).getState().pet;

  it.each([
    [70, 50, 3, 10],
    [69.9, 50, 5, 20],
    [50, 50, 5, 20],
    [50, 69.9, 5, 20],
    [50, 70, 10, 30],
  ])('好奇 %d、慵懶 %d：%d～%d 分鐘，均勻分布且同一回家時間結果恆定', (curiosity, laziness, min, max) => {
    const pet = petOf(curiosity, laziness);
    expect(homeStayMinutesRange(pet)).toEqual([min, max]);
    const minutes = Array.from({ length: 4_000 }, (_, i) => homeStayMs(pet, NOON + i * 977) / 60_000);
    expect(Math.min(...minutes)).toBeGreaterThanOrEqual(min);
    expect(Math.max(...minutes)).toBeLessThanOrEqual(max);
    const quarter = (max - min) / 4;
    for (let q = 0; q < 4; q += 1) {
      const share = minutes.filter((m) => m >= min + q * quarter && m < min + (q + 1) * quarter).length / minutes.length;
      expect(Math.abs(share - 0.25)).toBeLessThan(0.03);
    }
    expect(homeStayMs(pet, NOON)).toBe(homeStayMs(petOf(curiosity, laziness), NOON));
  });

  it('不同的貓或不同回家時間，停留時間不同', () => {
    const pet = petOf(50, 50);
    expect(homeStayMs(pet, NOON + 1)).not.toBe(homeStayMs(pet, NOON));
    expect(homeStayMs(petOf(50, 50, 'other'), NOON)).not.toBe(homeStayMs(pet, NOON));
  });
});

describe('TC-DOOR-05 相容與切換家門', () => {
  it('舊存檔載入後為上鎖，其餘不變；存讀檔後家門與時段一致', () => {
    const legacy = mutable(makeGameState());
    delete legacy['pet']['homeDoor'];
    expect(isValidGameState(legacy)).toBe(true);
    const { state } = deserializeAndMigrateGameState(JSON.stringify(legacy));
    const { homeDoor, ...rest } = state.pet;
    expect(homeDoor).toEqual({ locked: true, lastCheckedSlot: null });
    expect(rest).toEqual(legacy['pet']);
    expect(state.schemaVersion).toBe(2);

    const engine = engineOf();
    engine.checkOuting(NOON, true);
    const reloaded = deserializeAndMigrateGameState(serializeGameState(engine.getState())).state;
    expect(reloaded).toEqual(engine.getState());
    expect(reloaded.pet.homeDoor?.lastCheckedSlot).toBe(homeDoorSlot(NOON));
  });

  it.each([{ locked: 'yes', lastCheckedSlot: null }, { locked: true, lastCheckedSlot: 1.5 }, { locked: true }, { locked: true, lastCheckedSlot: null, x: 1 }, null])(
    '不合法的家門 %j 拒絕載入',
    (homeDoor) => {
      const save = mutable(makeGameState());
      save['pet']['homeDoor'] = homeDoor;
      expect(isValidGameState(save)).toBe(false);
    },
  );

  it('切換家門：只改上鎖狀態，不喚醒貓、不計互動；回撥時不生效', () => {
    const night = at(25);
    const engine = engineOf({ homeDoor: { locked: true, lastCheckedSlot: 5 } });
    engine.advanceTo(night);
    expect(engine.getViewModel()).toMatchObject({ homeDoorLocked: true, display: { isSleeping: true } });
    const before = engine.getState();
    engine.dispatch({ type: 'SetHomeDoor', locked: false, timestamp: night });
    expect(engine.getViewModel()).toMatchObject({ homeDoorLocked: false, display: { isSleeping: true } });
    expect(engine.getState()).toEqual({ ...before, pet: { ...before.pet, homeDoor: { locked: false, lastCheckedSlot: 5 } } });
    engine.dispatch({ type: 'SetHomeDoor', locked: true, timestamp: night - HOUR });
    expect(doorOf(engine)?.locked).toBe(false);
    expect(() => engine.dispatch({ type: 'SetHomeDoor', locked: 1, timestamp: night } as never)).toThrow();
  });
});
