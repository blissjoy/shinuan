/**
 * TC-TRAIT-01 特徵發掘（Master PRD v2.1.42 §3.3）。時鐘固定 UTC+8。
 */
import { describe, expect, it } from 'vitest';
import type { BasePersonality, GameEvent, GameState, PetState, TraitDays } from '../../packages/contracts/src/index';
import {
  BODY_CONSTANTS,
  adoptNewPet,
  createGameEngine,
  createSeededRandom,
  deriveEasyGain,
  initialKnownTrait,
  recordSightings,
  revealedTraits,
  rollToyAway,
  rollToyJoin,
  rollToySleep,
  sightingsOf,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const TZ = SAVE_TZ;
const NOON = Date.UTC(2026, 11, 3, 12) - TZ * 60_000;
const DAY = 86_400_000;
/** NOON 之前的 2 個日期；再看到 1 天即滿 3 天。 */
const TWO = ['2026-12-01', '2026-12-02'];
const TODAY = '2026-12-03';

type Setup = Partial<PetState> & { seed?: string };
function engineOf({ seed, ...pet }: Setup = {}, roll?: number): GameEngine {
  const base = makeGameState();
  const genetics = { ...(pet.genetics ?? base.pet.genetics), ...(seed === undefined ? {} : { seed }) };
  const initialState: GameState = {
    ...base,
    pet: { ...base.pet, quirks: [], traitDays: {}, lastSimulatedAt: NOON, needs: { hunger: 90, hydration: 90, mood: 60 }, ...pet, genetics },
  };
  return createGameEngine({
    clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ },
    rng: roll === undefined ? createSeededRandom('trait') : { next: () => roll },
    config,
    initialState,
  });
}
const daysOf = (engine: GameEngine): TraitDays => engine.getState().pet.traitDays!;
const reveals = (events: readonly GameEvent[]) => events.flatMap((e) => (e.type === 'TraitRevealed' ? [e.trait] : []));
/** 正午之後第一個判定為 `joined` 的時間點。 */
function toyTime(joined: boolean): number {
  const { pet } = engineOf().getState();
  for (let t = NOON + 1; ; t += 1) if (rollToyJoin(pet, t) === joined) return t;
}
/** 測試貓一開始就知道的個性。 */
const KNOWN = engineOf().getViewModel().revealedTraits![0]!;

describe('剛領養', () => {
  it.each(['domestic', 'ragdoll'] as const)('%s：traitDays 為空，畫面只有最高 1 項個性', (breed) => {
    const adopted = adoptNewPet(
      config,
      { dailyLimits: makeGameState().dailyLimits },
      { mode: 'purebred', fatherBreed: breed, motherBreed: breed, seed: 'trait', name: '拾暖' },
      NOON,
    );
    if (!adopted.ok) throw new Error(adopted.reason);
    const { pet } = adopted.state;
    expect(pet.traitDays).toEqual({});
    const engine = createGameEngine({
      clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ },
      rng: createSeededRandom('trait'),
      config,
      initialState: adopted.state,
    });
    expect(engine.getViewModel().revealedTraits).toEqual([initialKnownTrait(pet.basePersonality)]);
  });

  it('同分依親人、好奇、慵懶、傲嬌的順序', () => {
    const of = (affection: number, curiosity: number, laziness: number, tsundere: number) =>
      initialKnownTrait({ affection, curiosity, laziness, tsundere } as BasePersonality);
    expect(of(50, 50, 50, 50)).toBe('affection');
    expect(of(10, 50, 50, 50)).toBe('curiosity');
    expect(of(10, 20, 50, 50)).toBe('laziness');
    expect(of(10, 20, 30, 50)).toBe('tsundere');
  });
});

describe('3 個不同日期才揭露', () => {
  it('同日多次算 1 天；不連續的第 3 個日期揭露並只發 1 次事件，之後不再增加', () => {
    const known = 'affection';
    let { pet } = engineOf().getState();
    const see = (timestamp: number) => {
      const r = recordSightings(pet, [{ trait: 'tsundere', timestamp }, { trait: 'tsundere', timestamp: timestamp + 1 }], TZ, known);
      pet = r.pet;
      return reveals(r.events);
    };
    expect(see(NOON)).toEqual([]);
    expect(see(NOON + 5)).toEqual([]);
    expect(pet.traitDays).toEqual({ tsundere: [TODAY] });
    expect(see(NOON + 4 * DAY)).toEqual([]);
    expect(revealedTraits(pet.traitDays, known)).toEqual(['affection']);
    expect(see(NOON + 9 * DAY)).toEqual(['tsundere']);
    expect(revealedTraits(pet.traitDays, known)).toEqual(['affection', 'tsundere']);
    const full = pet;
    expect(see(NOON + 10 * DAY)).toEqual([]);
    expect(pet).toBe(full);
  });

  it('日期以本地午夜切換', () => {
    const midnight = NOON + DAY / 2;
    const seen = [midnight - 1, midnight].map((timestamp) => ({ trait: 'laziness' as const, timestamp }));
    expect(recordSightings(engineOf().getState().pet, seen, TZ, 'affection').pet.traitDays).toEqual({ laziness: [TODAY, '2026-12-04'] });
  });

  it('一開始就知道的個性照記日期，但不發揭露事件', () => {
    const { pet } = engineOf({ traitDays: { curiosity: TWO } }).getState();
    const r = recordSightings(pet, [{ trait: 'curiosity', timestamp: NOON }], TZ, 'curiosity');
    expect(r.pet.traitDays!.curiosity).toHaveLength(3);
    expect(r.events).toEqual([]);
  });
});

describe('各項行為（GameEngine）', () => {
  const near = (trait: keyof TraitDays) => ({ traitDays: { [trait]: TWO } });
  const expectRevealed = (engine: GameEngine, events: readonly GameEvent[], trait: Exclude<keyof TraitDays, undefined>) => {
    expect(daysOf(engine)[trait]).toEqual([...TWO, TODAY]);
    expect(engine.getViewModel().revealedTraits).toContain(trait);
    expect(reveals(events)).toEqual(trait === KNOWN ? [] : [trait]);
  };

  it('親人：摸摸生效', () => {
    const engine = engineOf(near('affection'));
    expectRevealed(engine, engine.dispatch({ type: 'PetCat', timestamp: NOON }).events, 'affection');
  });

  it('好奇：自己出門且真的到了桌面；只判定要出門不算', () => {
    const engine = engineOf({ ...near('curiosity'), homeDoor: { locked: false, lastCheckedSlot: null } });
    const { result } = engine.checkOutingAgain(NOON, true);
    expect(result.events.at(-1)?.type).toBe('PetWentOut');
    expect(reveals(result.events)).toEqual([]);
    expect(daysOf(engine).curiosity).toEqual(TWO);
    expectRevealed(engine, engine.recordWentOut(NOON).events, 'curiosity');
    expect(engine.recordWentOut(NOON - 1).events).toEqual([]);
  });

  /** 連續戳到生氣，進入 15 秒撫摸／玩耍冷卻。 */
  const annoy = (engine: GameEngine) =>
    Array.from({ length: 12 }, (_, i) => engine.dispatch({ type: 'PokePet', timestamp: NOON + 1 + i * 100 }).events).flat();

  it('傲嬌：被惹生氣，同日多次只計 1 天', () => {
    const engine = engineOf(near('tsundere'));
    expectRevealed(engine, annoy(engine), 'tsundere');
    const once = engineOf();
    annoy(once);
    expect(daysOf(once)).toEqual({ tsundere: [TODAY] });
  });

  it('好奇：陪玩冷卻中答應玩球仍計 1 天', () => {
    const engine = engineOf(near('curiosity'));
    annoy(engine);
    // 冷卻中第一個答應玩球的時間點
    let at = NOON + 2_000;
    while (!rollToyJoin(engine.getState().pet, at)) at += 1;
    const { events, outcomes } = engine.dispatch({ type: 'PlayToy', timestamp: at, location: 'home' });
    expect(outcomes[0]).toMatchObject({ inNegativeCooldown: true, recordedToMemory: false });
    expect(events.find((e) => e.type === 'ToyThrown')).toMatchObject({ joined: true });
    expectRevealed(engine, events, 'curiosity');
  });

  it('慵懶：醒著時不想玩球', () => {
    const engine = engineOf(near('laziness'));
    expectRevealed(engine, engine.dispatch({ type: 'PlayToy', timestamp: toyTime(false), location: 'home' }).events, 'laziness');
  });

  it('食性：自己吃喝；與累計次數無關', () => {
    const engine = engineOf({
      traitDays: { appetite: TWO, thirst: [TODAY] },
      selfFeedingStats: { meals: 9, drinks: 9 },
      needs: { hunger: 20, hydration: 20, mood: 60 },
      foodBowl: { itemId: 'free_basic_kibble', servings: 1, placedAt: NOON },
      waterBowl: { itemId: 'free_fresh_water', servings: 1, placedAt: NOON },
    });
    const events = [...engine.advanceTo(NOON + 1).events, ...engine.advanceTo(NOON + 60_000).events];
    expect(events.filter((e) => e.type === 'PetSelfFed').length).toBeGreaterThan(0);
    expect(reveals(events)).toEqual(['appetite']);
    expect(daysOf(engine)).toEqual({ appetite: [...TWO, TODAY], thirst: [TODAY] });
    expect(engine.getViewModel().revealedFeedingTraits).toMatchObject({ thirst: null });
    expect(engine.getViewModel().revealedFeedingTraits!.appetite).not.toBeNull();
  });

  it('睡覺被吵醒計傲嬌；睡著或在外沒有答應玩球不計慵懶', () => {
    const at = { timestamp: NOON };
    expect(sightingsOf([{ type: 'SleepDisturbed', ...at }] as unknown as GameEvent[], 's')).toEqual([{ trait: 'tsundere', ...at }]);
    const thrown = { type: 'ToyThrown', ...at, situation: 'asleep', joined: false };
    expect(sightingsOf([thrown] as unknown as GameEvent[], 's')).toEqual([]);
  });
});

describe('丙3 經由 GameEngine 實際流程', () => {
  /** 本地 2026-12-03 01:00（睡眠時段）。 */
  const NIGHT = NOON - DAY / 24 * 11;
  const personality = (over: Partial<BasePersonality>): BasePersonality => ({ ...makeGameState().pet.basePersonality, ...over });
  const find = (from: number, ok: (t: number) => boolean): number => {
    for (let t = from; ; t += 1) if (ok(t)) return t;
  };
  const toy = (engine: GameEngine, timestamp: number, location: 'home' | 'away' = 'home') =>
    engine.dispatch({ type: 'PlayToy', timestamp, location });
  /** 好奇低、慵懶高：睡覺時幾乎不答應；最高個性為慵懶。 */
  const sleeper = (traitDays: TraitDays) =>
    engineOf({
      traitDays,
      lastSimulatedAt: NIGHT,
      basePersonality: personality({ affection: 50, curiosity: 0, laziness: 100, tsundere: 10 }),
    });
  /** 睡著時丟 4 次都不答應，第 4 次生氣。 */
  const disturb = (engine: GameEngine) =>
    Array.from({ length: 4 }, (_, i) => {
      const { pet } = engine.getState();
      return toy(engine, find(NIGHT + 1_000 * (i + 1), (t) => !rollToySleep(pet, t, TZ)));
    });

  it('睡覺被吵到生氣：計傲嬌 1 天，同晚再生氣不重複，睡著的不答應不計慵懶', () => {
    const engine = sleeper({});
    const results = disturb(engine);
    expect(results.map((r) => r.events.filter((e) => e.type === 'SleepDisturbed').length)).toEqual([0, 0, 0, 1]);
    expect(daysOf(engine)).toEqual({ tsundere: [TODAY] });
    disturb(engine);
    expect(daysOf(engine).tsundere).toEqual([TODAY]);
  });

  it('睡覺被吵到生氣：第 3 個日期揭露傲嬌', () => {
    const engine = sleeper({ tsundere: TWO });
    const events = disturb(engine).flatMap((r) => r.events);
    expect(daysOf(engine).tsundere).toEqual([...TWO, TODAY]);
    expect(reveals(events)).toEqual(['tsundere']);
    expect(engine.getViewModel().revealedTraits).toContain('tsundere');
  });

  /** 餵食當下會依品種天性重算個性：英短傲嬌 75（可先嫌棄），米克斯 66（直接吃）；兩者剛領養知道的都不是傲嬌。 */
  const fed = (breed: 'british_shorthair' | 'domestic') => {
    const engine = engineOf(
      {
        traitDays: { tsundere: TWO },
        needs: { hunger: 50, hydration: 90, mood: 60 },
        genetics: { ...makeGameState().pet.genetics, fatherBreed: breed, motherBreed: breed },
      },
      0,
    );
    const { events } = engine.dispatch({ type: 'FeedPet', timestamp: NOON, itemId: 'free_basic_kibble' });
    return { engine, events };
  };

  it('餵食時先嫌棄再吃：計傲嬌 1 天', () => {
    const { engine, events } = fed('british_shorthair');
    expect(engine.getLastDecision().animationId).toBe('sniff_and_turn_away');
    expect(reveals(events)).toEqual(['tsundere']);
    expect(reveals(engine.advanceTo(NOON + 2_000).events)).toEqual([]);
    expect(engine.getLastDecision().animationId).toBe('eat');
    expect(daysOf(engine).tsundere).toEqual([...TWO, TODAY]);
  });

  it('餵食時直接吃：不計傲嬌', () => {
    const { engine } = fed('domestic');
    expect(engine.getLastDecision().animationId).toBe('eat');
    expect(daysOf(engine).tsundere).toEqual(TWO);
  });

  /** 傲嬌且餓了的貓，碗裡有 1 份免費乾糧；`roll` 0 嫌棄、0.99 直接吃。 */
  const selfFed = (at: number, roll = 0) =>
    engineOf(
      {
        traitDays: { tsundere: TWO },
        lastSimulatedAt: at,
        needs: { hunger: 20, hydration: 90, mood: 60 },
        basePersonality: personality({ tsundere: 100 }),
        foodBowl: { itemId: 'free_basic_kibble', servings: 1, placedAt: at },
      },
      roll,
    );

  it('白天自己吃免費乾糧、先嫌棄再吃：計傲嬌 1 天', () => {
    const engine = selfFed(NOON);
    const { events } = engine.advanceTo(NOON + 1);
    expect(engine.getLastDecision().animationId).toBe('sniff_and_turn_away');
    expect(daysOf(engine).tsundere).toEqual([...TWO, TODAY]);
    expect(reveals(events)).toEqual(['tsundere']);
    expect(reveals(engine.advanceTo(NOON + 2_001).events)).toEqual([]);
    expect(engine.getLastDecision().animationId).toBe('eat');
    expect(daysOf(engine).tsundere).toEqual([...TWO, TODAY]);
  });

  it('白天自己吃免費乾糧、直接吃：不計傲嬌', () => {
    const engine = selfFed(NOON, 0.99);
    engine.advanceTo(NOON + 1);
    expect(engine.getLastDecision().animationId).toBe('eat');
    expect(daysOf(engine).tsundere).toEqual(TWO);
  });

  it('夜間先醒來再撇頭：撇頭開始時才計傲嬌', () => {
    const engine = selfFed(NIGHT);
    engine.advanceTo(NIGHT + 1);
    expect(engine.getLastDecision().animationId).toBe('waking');
    expect(daysOf(engine).tsundere).toEqual(TWO);
    const wakingMs = engine.getLastDecision().durationMs;
    const { events } = engine.advanceTo(NIGHT + 1 + wakingMs);
    expect(engine.getLastDecision().animationId).toBe('sniff_and_turn_away');
    expect(daysOf(engine).tsundere).toEqual([...TWO, TODAY]);
    expect(reveals(events)).toEqual(['tsundere']);
  });

  it('離線補算的自己吃喝沒有演出：不計傲嬌', () => {
    const engine = selfFed(NOON);
    const { events } = engine.advanceTo(NOON + 3_600_000);
    expect(events.some((e) => e.type === 'PetSelfFed')).toBe(true);
    expect(daysOf(engine).tsundere).toEqual(TWO);
  });

  it('睡著時不答應玩球：不計慵懶', () => {
    const engine = sleeper({});
    const { pet } = engine.getState();
    const { events } = toy(engine, find(NIGHT + 1, (t) => !rollToySleep(pet, t, TZ)));
    expect(events.find((e) => e.type === 'ToyThrown')).toMatchObject({ situation: 'asleep', joined: false });
    expect(daysOf(engine)).toEqual({});
  });

  it('在外時不答應玩球：不計慵懶', () => {
    const engine = engineOf();
    const { pet } = engine.getState();
    const { events } = toy(engine, find(NOON + 1, (t) => !rollToyAway(pet, t)), 'away');
    expect(events.find((e) => e.type === 'ToyThrown')).toMatchObject({ situation: 'away', joined: false });
    expect(daysOf(engine)).toEqual({});
  });

  it('醒著在家不答應玩球：計慵懶 1 天', () => {
    const engine = engineOf();
    const { events } = toy(engine, toyTime(false));
    expect(events.find((e) => e.type === 'ToyThrown')).toMatchObject({ situation: 'awake', joined: false });
    expect(daysOf(engine)).toEqual({ laziness: [TODAY] });
  });
});

describe('易胖', () => {
  const seedOf = (easy: boolean) => {
    for (let i = 0; ; i += 1) if (deriveEasyGain(`easy-${i}`) === easy) return `easy-${i}`;
  };
  const grow = (seed: string) => {
    const engine = engineOf({
      seed,
      needs: { hunger: 20, hydration: 90, mood: 60 },
      body: { fatKcal: BODY_CONSTANTS.LEVEL_UP_AT[0] - 1, level: 0, playDate: null, playCount: 0 },
      foodBowl: { itemId: 'free_basic_kibble', servings: 1, placedAt: NOON },
    });
    const { events } = engine.advanceTo(NOON + 1);
    expect(events.find((e) => e.type === 'BodyLevelChanged')).toMatchObject({ from: 0, to: 1 });
    return { engine, events };
  };

  it('第一次升到 level 1 直接揭露', () => {
    const { engine, events } = grow(seedOf(true));
    expect(reveals(events)).toEqual(['easy_gain']);
    expect(engine.getViewModel().revealedTraits).toContain('easy_gain');
  });

  it('不是易胖體質：升到 level 1 不揭露', () => {
    const { engine, events } = grow(seedOf(false));
    expect(reveals(events)).toEqual([]);
    expect(engine.getViewModel().revealedTraits).not.toContain('easy_gain');
  });
});

describe('小怪癖', () => {
  it('sun_bather 第一次出現即寫入 discoveredQuirks 並發 1 次事件；載入時揭露者隨下一次 Tick 送出', () => {
    const engine = engineOf({ quirks: ['sun_bather'] }, 0);
    expect(engine.getState().pet.discoveredQuirks).toEqual(['sun_bather']);
    expect(reveals(engine.advanceTo(NOON + 1).events)).toEqual(['sun_bather']);
    expect(reveals(engine.advanceTo(NOON + 3_600_000).events)).toEqual([]);
  });

  it('遊戲進行中第一次出現也發事件', () => {
    let roll = 0.999;
    const base = makeGameState();
    const engine = createGameEngine({
      clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ },
      rng: { next: () => roll },
      config,
      initialState: {
        ...base,
        pet: { ...base.pet, quirks: ['sun_bather'], lastSimulatedAt: NOON, needs: { hunger: 90, hydration: 90, mood: 60 } },
      },
    });
    expect(engine.getState().pet.discoveredQuirks).toEqual([]);
    roll = 0;
    // 每次推進只輪到一次；抽中撒嬌的那次不躺
    const events = [1, 4, 7].flatMap((m) => engine.advanceTo(NOON + m * 60_000).events);
    expect(reveals(events)).toEqual(['sun_bather']);
    expect(engine.getState().pet.discoveredQuirks).toEqual(['sun_bather']);
  });
});
