/**
 * TC-LITTER-01 貓砂盆：攝取累計、排程、到時入盆、清理、太久沒清與暫停（Master PRD v2.1.41 §8.C.5）。
 * 時鐘固定 UTC+8。
 */
import { describe, expect, it } from 'vitest';
import type { GameEvent, GameState, LitterBoxState, PendingLitter, PetState, RandomGenerator } from '../../packages/contracts/src/index';
import {
  adoptNewPet,
  advancePetStateTo,
  createGameEngine,
  createSeededRandom,
  createInitialLitterBox,
  projectLitterBoxView,
  recordIntake,
  settleLitterAt,
  toggleCarePause,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { makeHealthPet } from '../../packages/game-core/test/health-helpers';
import { makeGameState } from '../../packages/game-core/test/save-helpers';

const TZ = 480;
const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 1, 4);
const CATALOG = config.foodCatalog.items;
const EMPTY = createInitialLitterBox();

const box = (over: Partial<LitterBoxState> = {}): LitterBoxState => ({ ...EMPTY, ...over });
const pee = (dueAt: number): PendingLitter => ({ kind: 'pee', dueAt });
const poop = (dueAt: number): PendingLitter => ({ kind: 'poop', dueAt });

type Setup = Partial<Omit<PetState, 'needs'>> & { readonly needs?: Partial<PetState['needs']> };
function engineOf({ needs, ...pet }: Setup = {}, rng: RandomGenerator = createSeededRandom('litter')): GameEngine {
  const base = makeGameState();
  const initialState: GameState = {
    ...base,
    dailyLimits: { ...base.dailyLimits, localDate: '2026-12-01' },
    pet: { ...base.pet, lastSimulatedAt: T0, ...pet, needs: { hunger: 90, hydration: 90, mood: 80, ...needs } },
  };
  return createGameEngine({ clock: { now: () => T0, getTimezoneOffsetMinutes: () => TZ }, rng, config, initialState });
}
const boxOf = (engine: GameEngine): LitterBoxState => {
  const { litterBox } = engine.getState().pet;
  if (litterBox === undefined) throw new Error('litterBox missing');
  return litterBox;
};
const drink = (timestamp = T0) => ({ type: 'DrinkWater', timestamp }) as const;
const feed = (itemId = 'free_basic_kibble', timestamp = T0) => ({ type: 'FeedPet', timestamp, itemId }) as const;
const clean = (timestamp = T0) => ({ type: 'CleanLitterBox', timestamp }) as const;
const usedOf = (events: readonly GameEvent[]) => events.filter((e) => e.type === 'LitterBoxUsed');
const without = (pet: PetState): Omit<PetState, 'litterBox'> => {
  const { litterBox: _ignored, ...rest } = pet;
  return rest;
};

describe('攝取累計', () => {
  it('DrinkWater 以實際增加量計入 bladder，超過 100 的部分不計', () => {
    const engine = engineOf({ needs: { hydration: 90 } });
    engine.dispatch(drink());
    expect(boxOf(engine)).toEqual(box({ bladder: 10 }));
    engine.dispatch(drink());
    expect(boxOf(engine).bladder).toBe(10);
  });

  it('FeedPet 計入 bowel；乾糧減少的水分不影響 bladder', () => {
    const engine = engineOf({ needs: { hunger: 50 }, litterBox: box({ bladder: 5 }) });
    engine.dispatch(feed());
    expect(boxOf(engine)).toEqual(box({ bladder: 5, bowel: 25 }));
  });

  it('主食罐補的水分同樣計入 bladder', () => {
    const engine = engineOf({ needs: { hunger: 50, hydration: 50 }, inventory: { shop_chicken_can: 1 } });
    engine.dispatch(feed('shop_chicken_can'));
    expect(boxOf(engine)).toEqual(box({ bladder: 20, bowel: 25 }));
  });

  it('FillBowl 當下吃喝計入', () => {
    const engine = engineOf({ needs: { hydration: 60 } });
    engine.dispatch({ type: 'FillBowl', timestamp: T0, bowl: 'water', itemId: 'free_fresh_water' });
    const drunk = engine.getState().pet.needs.hydration - 60;
    expect(drunk).toBe(32);
    expect(boxOf(engine)).toEqual(box({ bladder: 2, pending: [pee(T0 + 2 * HOUR)] }));
  });

  it('貓碗自己吃喝計入，並以吃喝時間排程', () => {
    const pet: PetState = {
      ...makeHealthPet({ lastSimulatedAt: T0, needs: { hunger: 90, hydration: 60, mood: 80 } }),
      waterBowl: { itemId: 'free_fresh_water', servings: 4, placedAt: T0 },
    };
    const { pet: after, events } = advancePetStateTo(pet, T0 + 12 * HOUR, TZ, { foodCatalog: CATALOG });
    const firstDrink = events.find((e) => e.type === 'PetSelfFed');
    const firstPee = usedOf(events)[0];
    expect(firstDrink).toBeDefined();
    expect(firstPee?.timestamp).toBe((firstDrink?.timestamp ?? 0) + 2 * HOUR);
    expect(after.litterBox?.pee).toBeGreaterThanOrEqual(1);
  });

  it('需求自然衰退不影響累計；沒有吃喝時不新增欄位', () => {
    const pet = makeHealthPet({ lastSimulatedAt: T0 });
    expect(advancePetStateTo(pet, T0 + 48 * HOUR, TZ).pet.litterBox).toBeUndefined();
    const held = advancePetStateTo({ ...pet, litterBox: box({ bladder: 12, bowel: 34 }) }, T0 + 48 * HOUR, TZ).pet;
    expect(held.litterBox).toEqual(box({ bladder: 12, bowel: 34 }));
  });
});

describe('排入如廁', () => {
  const eat = (start: LitterBoxState, hydration: number, hunger: number) =>
    recordIntake(
      { ...makeHealthPet({ lastSimulatedAt: T0 }), litterBox: start },
      { hunger: 0, hydration: 0, mood: 50 },
      { hunger, hydration, mood: 50 },
      T0,
    ).litterBox;

  it.each([
    ['未達門檻', 29.999, 74.999, box({ bladder: 29.999, bowel: 74.999 })],
    ['剛好等於門檻', 30, 75, box({ pending: [pee(T0 + 2 * HOUR), poop(T0 + 8 * HOUR)] })],
    ['一次吃喝跨過多次門檻', 70, 80, box({ bladder: 10, bowel: 5, pending: [pee(T0 + 2 * HOUR), pee(T0 + 2 * HOUR), poop(T0 + 8 * HOUR)] })],
  ])('%s', (_name, hydration, hunger, expected) => {
    expect(eat(box(), hydration, hunger)).toEqual(expected);
  });

  it('浮點誤差內視為達到門檻，且累計不為負', () => {
    expect(eat(box({ bladder: 10 }), 20 - 1e-10, 0)).toEqual(box({ pending: [pee(T0 + 2 * HOUR)] }));
  });

  it('依時間由小到大，同時間先 pee 後 poop', () => {
    const same = T0 + 2 * HOUR;
    expect(eat(box({ pending: [poop(same), poop(same + 1)] }), 30, 0)?.pending).toEqual([pee(same), poop(same), poop(same + 1)]);
  });
});

describe('排程上限 64 筆', () => {
  const run = (length: number) => {
    const pending = Array.from({ length }, () => pee(T0 + HOUR));
    const before = { hunger: 0, hydration: 0, mood: 80 };
    const base: PetState = { ...makeHealthPet({ lastSimulatedAt: T0 }), litterBox: box({ pending }) };
    return recordIntake(base, before, { ...before, hunger: 80, hydration: 65 }, T0).litterBox!;
  };
  it('滿了照扣累計但不再排入；未滿時先補小便', () => {
    expect(run(64)).toMatchObject({ bladder: 5, bowel: 5 });
    expect(run(64).pending).toHaveLength(64);
    expect(run(63).pending).toHaveLength(64);
    expect(run(63).pending.at(-1)).toEqual(pee(T0 + 2 * HOUR));
    expect(run(61).pending.at(-1)).toEqual(poop(T0 + 8 * HOUR));
  });
});

describe('到時間上廁所', () => {
  const due = T0 + 2 * HOUR;
  const petOf = (litterBox: LitterBoxState) => ({ ...makeHealthPet({ lastSimulatedAt: T0 }), litterBox });

  it('差 1 ms 不發生，剛好到時間即發生', () => {
    const pet = petOf(box({ pending: [pee(due)] }));
    const early = advancePetStateTo(pet, due - 1, TZ);
    expect(usedOf(early.events)).toEqual([]);
    expect(early.pet.litterBox).toEqual(pet.litterBox);
    const onTime = advancePetStateTo(pet, due, TZ);
    expect(usedOf(onTime.events)).toEqual([{ type: 'LitterBoxUsed', timestamp: due, kind: 'pee' }]);
    expect(onTime.pet.litterBox).toEqual(box({ pee: 1, dirtySince: due }));
  });

  it('離線長時間：依序發生、事件用各自的時間、dirtySince 為第一次', () => {
    const pet = petOf(box({ pending: [pee(due), pee(due + HOUR), poop(due + HOUR), poop(T0 + 400 * HOUR)] }));
    const { pet: after, events } = advancePetStateTo(pet, T0 + 240 * HOUR, TZ);
    expect(usedOf(events).map((e) => [e.type === 'LitterBoxUsed' && e.kind, e.timestamp])).toEqual([
      ['pee', due],
      ['pee', due + HOUR],
      ['poop', due + HOUR],
    ]);
    expect(after.litterBox).toEqual(box({ pee: 2, poop: 1, dirtySince: due, pending: [poop(T0 + 400 * HOUR)] }));
  });

  it('事件依時間排序，不落在較晚的跨日事件之後', () => {
    const pet = petOf(box({ pending: [pee(due), poop(T0 + 30 * HOUR)] }));
    const times = advancePetStateTo(pet, T0 + 72 * HOUR, TZ)
      .events.filter((e) => e.type === 'LitterBoxUsed' || e.type === 'DayRolledOver')
      .map((e) => e.timestamp);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('次數上限 99，仍發出事件；已髒時不改 dirtySince', () => {
    const pet = petOf(box({ pee: 99, poop: 98, dirtySince: T0 - 5, pending: [pee(due), poop(due), poop(due)] }));
    const { pet: after, events } = settleLitterAt(pet, due);
    expect(events).toHaveLength(3);
    expect(after.litterBox).toEqual(box({ pee: 99, poop: 99, dirtySince: T0 - 5 }));
  });
});

describe('CleanLitterBox', () => {
  const dirty = box({ pee: 2, poop: 1, dirtySince: T0 - HOUR, bladder: 7, bowel: 8, pending: [pee(T0 + HOUR)] });

  it('清空次數，累計與排程不變，只回報清掉的數量', () => {
    const engine = engineOf({ litterBox: dirty });
    const { events } = engine.dispatch(clean());
    expect(events).toContainEqual({ type: 'LitterBoxCleaned', timestamp: T0, pee: 2, poop: 1 });
    expect(boxOf(engine)).toEqual({ ...dirty, pee: 0, poop: 0, dirtySince: null });
  });

  it('不改變其他任何狀態：積分、心情、照顧天數、記憶、當日上限', () => {
    const engine = engineOf({ litterBox: dirty });
    const before = engine.getState();
    const { events } = engine.dispatch(clean());
    const after = engine.getState();
    expect(without(after.pet)).toEqual(without(before.pet));
    expect(after.dailyLimits).toEqual(before.dailyLimits);
    expect(events.some((e) => e.type === 'CoinsChanged' || e.type === 'NeedsUpdated')).toBe(false);
  });

  it('已乾淨時被拒，狀態不變', () => {
    const engine = engineOf({ litterBox: box({ bladder: 7, pending: [pee(T0 + HOUR)] }) });
    const before = boxOf(engine);
    const { events } = engine.dispatch(clean());
    expect(events).toContainEqual({
      type: 'CommandRejected',
      timestamp: T0,
      commandType: 'CleanLitterBox',
      reason: 'LITTER_BOX_ALREADY_CLEAN',
    });
    expect(events.some((e) => e.type === 'LitterBoxCleaned')).toBe(false);
    expect(boxOf(engine)).toEqual(before);
  });

  it('清理時先入盆當下到期的如廁，再一起清掉；之後再髒時重新計時', () => {
    const engine = engineOf({ litterBox: box({ pending: [pee(T0 + HOUR), pee(T0 + 3 * HOUR)] }) });
    const { events } = engine.dispatch(clean(T0 + HOUR));
    expect(events).toContainEqual({ type: 'LitterBoxCleaned', timestamp: T0 + HOUR, pee: 1, poop: 0 });
    engine.advanceTo(T0 + 5 * HOUR);
    expect(boxOf(engine)).toEqual(box({ pee: 1, dirtySince: T0 + 3 * HOUR }));
  });

  it('早於最後結算時間的清理被拒', () => {
    const engine = engineOf({ litterBox: dirty });
    engine.dispatch(clean(T0 - 1));
    expect(boxOf(engine)).toEqual(dirty);
  });

  it('不喚醒睡著的貓', () => {
    const night = Date.UTC(2026, 11, 1, 18);
    const engine = engineOf({ lastSimulatedAt: night, litterBox: { ...dirty, pending: [] } });
    engine.advanceTo(night);
    expect(engine.getViewModel().display.isSleeping).toBe(true);
    engine.dispatch(clean(night + 1000));
    expect(engine.getViewModel().display.isSleeping).toBe(true);
  });
});

describe('呈現', () => {
  it.each([
    [0, 0, 'clean'],
    [1, 0, 'pee'],
    [0, 2, 'poop'],
    [3, 1, 'both'],
  ] as const)('pee %i、poop %i 為 %s', (p, q, level) => {
    const engine = engineOf({ litterBox: box({ pee: p, poop: q, dirtySince: p + q > 0 ? T0 : null }) });
    expect(engine.getViewModel().litterBox).toEqual({ pee: p, poop: q, level, overdue: false });
  });

  it('滿 24 小時為太久沒清，差 1 ms 不算', () => {
    const pet = { ...makeHealthPet({ lastSimulatedAt: T0 }), litterBox: box({ pee: 1, dirtySince: T0 }) };
    expect(projectLitterBoxView(pet, T0 + 24 * HOUR - 1).overdue).toBe(false);
    expect(projectLitterBoxView(pet, T0 + 24 * HOUR).overdue).toBe(true);
    expect(projectLitterBoxView({ ...pet, isCarePaused: true }, T0 + 24 * HOUR).overdue).toBe(false);
  });
});

describe('Care Pause', () => {
  it('暫停期間凍結；解除時排程與 dirtySince 同步順延', () => {
    const start = box({ pee: 1, dirtySince: T0 - HOUR, bladder: 3, pending: [pee(T0 + HOUR), poop(T0 + 5 * HOUR)] });
    const pet = { ...makeHealthPet({ lastSimulatedAt: T0 }), litterBox: start };
    const paused = toggleCarePause(pet, true, T0, TZ).pet;
    const frozen = advancePetStateTo(paused, T0 + 50 * HOUR, TZ);
    expect(frozen.events).toEqual([]);
    expect(frozen.pet.litterBox).toEqual(start);
    const resumed = toggleCarePause(frozen.pet, false, T0 + 50 * HOUR, TZ);
    expect(usedOf(resumed.events)).toEqual([]);
    expect(resumed.pet.litterBox).toEqual({
      ...start,
      dirtySince: T0 + 49 * HOUR,
      pending: [pee(T0 + 51 * HOUR), poop(T0 + 55 * HOUR)],
    });
  });

  it('暫停中可以清理', () => {
    const engine = engineOf({ isCarePaused: true, litterBox: box({ poop: 1, dirtySince: T0 - HOUR }) });
    engine.dispatch(clean(T0 + 10 * HOUR));
    expect(boxOf(engine)).toEqual(EMPTY);
    engine.dispatch({ type: 'ToggleCarePause', timestamp: T0 + 20 * HOUR, enabled: false });
    expect(boxOf(engine)).toEqual(EMPTY);
  });

  it('暫停中餵水：解除後 2 小時才上廁所', () => {
    const engine = engineOf({ isCarePaused: true, needs: { hydration: 50 } });
    engine.dispatch(drink(T0 + 10 * HOUR));
    engine.dispatch({ type: 'ToggleCarePause', timestamp: T0 + 20 * HOUR, enabled: false });
    expect(boxOf(engine).pending).toEqual([pee(T0 + 22 * HOUR)]);
  });
});

describe('不影響其他數值與隨機數', () => {
  it('有無如廁排程，推進後其餘狀態與隨機數消耗完全相同', () => {
    const counted = () => {
      const inner = createSeededRandom('order');
      let calls = 0;
      const rng = Object.assign(Object.create(inner) as RandomGenerator, {
        next: () => {
          calls += 1;
          return inner.next();
        },
      });
      return { rng, calls: () => calls };
    };
    const run = (litterBox: LitterBoxState) => {
      const { rng, calls } = counted();
      const engine = engineOf({ litterBox, needs: { hunger: 40, hydration: 40, mood: 45 }, health: 60 }, rng);
      for (let h = 1; h <= 60; h += 1) engine.advanceTo(T0 + h * HOUR);
      return { state: engine.getState(), decision: engine.getLastDecision(), calls: calls() };
    };
    const quiet = run(EMPTY);
    const busy = run(box({ pending: [pee(T0 + 1.5 * HOUR), poop(T0 + 7.3 * HOUR), pee(T0 + 30 * HOUR)] }));
    expect(busy.state.pet.litterBox?.pee).toBe(2);
    expect(without(busy.state.pet)).toEqual(without(quiet.state.pet));
    expect(busy.state.dailyLimits).toEqual(quiet.state.dailyLimits);
    expect(busy.decision).toEqual(quiet.decision);
    expect(busy.calls).toBe(quiet.calls);
  });
});

describe('新領養的貓', () => {
  it('從乾淨的貓砂盆開始', () => {
    const { dailyLimits } = makeGameState();
    const adopted = adoptNewPet(
      config,
      { dailyLimits },
      { mode: 'purebred', name: '小暖', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'litter-new' },
      T0,
    );
    expect(adopted.ok && adopted.state.pet.litterBox).toEqual(EMPTY);
  });
});
