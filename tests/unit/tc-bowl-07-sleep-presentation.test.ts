/**
 * TC-BOWL-07 睡眠與貓自己吃喝的呈現（Master PRD v2.1.35 §8.B.1、§8.B.2、§8.E.4）。
 * 經由 `createGameEngine` 執行；預期值取自規格原文。
 */
import { describe, expect, it } from 'vitest';
import type { BowlState, GameCommand, GameState, PetState } from '../../packages/contracts/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import {
  SELF_FEEDING_PRESENTATION_MAX_ADVANCE_MS,
  createGameEngine,
  deriveFeedingTraits,
  evaluateBehavior,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const WAKING = 2_300;
const EAT = 2_000;
const SNIFF = 2_000;
const KIBBLE = 'free_basic_kibble';
const WATER = 'free_fresh_water';

/** 台北時間 2026-12-10 之時刻。 */
const at = (hour: number, minute = 0, second = 0): number => Date.UTC(2026, 11, 10, hour, minute, second) - SAVE_TZ * MINUTE;
const NIGHT = at(2);
const DAY = at(12);

/** 開始門檻 70、停止門檻 85。 */
const SEED = Array.from({ length: 1000 }, (_, i) => `sleep-${i}`).find((seed) => {
  const traits = deriveFeedingTraits(seed);
  return traits.appetite === 'normal' && traits.thirst === 'normal';
})!;

const food = (placedAt: number, servings = 3): BowlState => ({ itemId: KIBBLE, servings, placedAt });
const water = (placedAt: number, servings = 4): BowlState => ({ itemId: WATER, servings, placedAt });

interface Setup {
  readonly start: number;
  readonly needs?: Partial<PetState['needs']>;
  readonly pet?: Partial<PetState>;
  readonly tsundere?: number;
  /** 亂數固定值；預設 0.99（待機為 `walk` 8,000 ms、傲嬌不撇頭）。 */
  readonly roll?: number;
}

/** 人格會在有效互動與跨日時依品種基準重算，故傲嬌值設在品種基準。 */
const withTsundere = (tsundere: number): typeof BUILT_IN_DEFAULT_CONFIG => ({
  ...BUILT_IN_DEFAULT_CONFIG,
  breeds: {
    ...BUILT_IN_DEFAULT_CONFIG.breeds,
    breeds: BUILT_IN_DEFAULT_CONFIG.breeds.breeds.map((breed) => ({
      ...breed,
      basePersonality: { ...breed.basePersonality, tsundere },
    })),
  },
});

function setup({ start, needs, pet, tsundere = 0, roll = 0.99 }: Setup) {
  const base = makeGameState();
  const initialState: GameState = {
    ...base,
    pet: {
      ...base.pet,
      lastSimulatedAt: start,
      genetics: { ...base.pet.genetics, seed: SEED },
      basePersonality: { ...base.pet.basePersonality, tsundere },
      quirks: [],
      needs: { hunger: 90, hydration: 90, mood: 70, ...needs },
      ...pet,
    },
  };
  const random = { roll, calls: 0 };
  const engine = createGameEngine({
    initialState,
    clock: { now: () => start, getTimezoneOffsetMinutes: () => SAVE_TZ },
    rng: {
      next: () => {
        random.calls += 1;
        return random.roll;
      },
    },
    config: withTsundere(tsundere),
  });
  return { engine, random };
}

const anim = (engine: GameEngine): string => engine.getLastDecision().animationId;
const variant = (engine: GameEngine) => engine.getBehaviorState().activeVariant;
const animAt = (engine: GameEngine, timestamp: number): string => {
  engine.advanceTo(timestamp);
  return anim(engine);
};
const fillFood = (timestamp: number): GameCommand => ({ type: 'FillBowl', timestamp, bowl: 'food', itemId: KIBBLE });
const fillWater = (timestamp: number): GameCommand => ({ type: 'FillBowl', timestamp, bowl: 'water', itemId: WATER });
const petCat = (timestamp: number): GameCommand => ({ type: 'PetCat', timestamp });
const play = (timestamp: number): GameCommand => ({ type: 'PlayWithPet', timestamp });
const landing = (timestamp: number): GameCommand => ({ type: 'TriggerLanding', timestamp, dropHeightRatio: 0.5 });
const selfFed = (engine: GameEngine) => engine.getState().pet.selfFeedingStats;

describe('TC-BOWL-07 夜間自己吃喝', () => {
  it('睡眠中數值抵達開始門檻：waking → eat → sleep', () => {
    const { engine, random } = setup({ start: NIGHT, needs: { hunger: 70.001 }, pet: { foodBowl: food(NIGHT) } });
    expect(anim(engine)).toBe('sleep');
    const t = NIGHT + MINUTE;
    engine.advanceTo(t);
    expect(selfFed(engine)!.meals).toBe(1);
    expect(engine.getLastDecision()).toMatchObject({ animationId: 'waking', durationMs: WAKING });
    expect(animAt(engine, t + WAKING - 1)).toBe('waking');
    engine.advanceTo(t + WAKING);
    expect(engine.getLastDecision()).toEqual({
      animationId: 'eat',
      tailState: 'question_mark_tremble',
      iconIds: [],
      soundId: 'eat_crunch',
      durationMs: EAT,
      interruptible: false,
      cooldownMs: 0,
      locomotion: 'none',
    });
    expect(engine.getBehaviorState().activePriority).toBe(80);
    expect(animAt(engine, t + WAKING + EAT - 1)).toBe('eat');
    expect(animAt(engine, t + WAKING + EAT)).toBe('sleep');
    expect(random.calls).toBe(0);
  });

  it('睡眠中放入且數值在開始門檻以下：當下先播 waking，不由 sleep 直接進入 eat', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 70 } });
    engine.dispatch(fillFood(NIGHT)); // 與首次仲裁同一時間點
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, NIGHT + WAKING)).toBe('eat');
    expect(animAt(engine, NIGHT + WAKING + EAT)).toBe('sleep');
  });

  it('睡眠中只喝水同樣播 waking → eat', () => {
    const { engine } = setup({ start: NIGHT, needs: { hydration: 60 }, tsundere: 90, roll: 0 });
    engine.dispatch(fillWater(NIGHT + SECOND));
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, NIGHT + SECOND + WAKING)).toBe('eat');
  });

  it.each([
    [0.44, ['waking', 'sniff_and_turn_away', 'eat', 'sleep']],
    [0.45, ['waking', 'eat', 'sleep']],
  ] as const)('傲嬌貓吃免費乾糧，亂數 %s：%j', (roll, expected) => {
    const { engine, random } = setup({ start: NIGHT, needs: { hunger: 60 }, tsundere: 70, roll });
    engine.dispatch(fillFood(NIGHT + SECOND));
    const seen = [anim(engine)];
    let t = NIGHT + SECOND;
    while (seen.at(-1) !== 'sleep') {
      t += engine.getLastDecision().durationMs;
      seen.push(animAt(engine, t));
    }
    expect(seen).toEqual(expected);
    expect(random.calls).toBe(1);
  });

  // 以時間推進觸發，避開互動後的人格重算，使傲嬌值恰為邊界值。
  it.each([
    [69, 'eat', 0],
    [70, 'sniff_and_turn_away', 1],
  ] as const)('傲嬌 %i：waking 後播 %s，抽亂數 %i 次', (tsundere, expected, calls) => {
    const { engine, random } = setup({ start: NIGHT, needs: { hunger: 70.001 }, pet: { foodBowl: food(NIGHT) }, tsundere, roll: 0 });
    engine.advanceTo(NIGHT + MINUTE);
    expect(engine.getState().pet.basePersonality.tsundere).toBe(tsundere);
    expect(animAt(engine, NIGHT + MINUTE + WAKING)).toBe(expected);
    expect(random.calls).toBe(calls);
  });

  it('mood < 45 時演出不被 Priority 60 搶佔', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60, mood: 20 } });
    const t = NIGHT + SECOND;
    engine.dispatch(fillFood(t));
    const seen = [0, 1_000, 2_300, 3_300, 4_300].map((ms) => animAt(engine, t + ms));
    expect(seen).toEqual(['waking', 'waking', 'eat', 'eat', 'sleep']);
  });

  it('演出期間的玩家互動依序排隊，演出播完立即執行且不遺失', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatch(fillFood(t));
    engine.dispatch(petCat(t + 500));
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, t + WAKING)).toBe('eat');
    engine.dispatch(play(t + WAKING + 500));
    expect(anim(engine)).toBe('eat');
    const end = t + WAKING + EAT;
    expect(animAt(engine, end)).toBe('pet');
    expect(animAt(engine, end + 1_500)).toBe('play');
    expect(animAt(engine, end + 1_500 + 2_000)).toBe('sleep');
  });

  it('同一 Tick 同時有玩家互動與自己吃喝：先播自己吃喝', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatchBatch([petCat(t), fillFood(t)]);
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, t + WAKING)).toBe('eat');
    expect(animAt(engine, t + WAKING + EAT)).toBe('pet');
  });

  it('玩家互動喚醒的 waking 期間：自己吃喝排在 waking 之後、玩家互動之前', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatch(petCat(t));
    engine.dispatch(fillFood(t + 1_000));
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, t + WAKING)).toBe('eat');
    expect(animAt(engine, t + WAKING + EAT)).toBe('pet');
  });

  it('玩家互動播放中：排在該動畫之後，且貓已醒著，不再播 waking', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatch(petCat(t));
    expect(animAt(engine, t + WAKING)).toBe('pet');
    engine.dispatch(fillFood(t + WAKING + 100));
    expect(anim(engine)).toBe('pet');
    expect(animAt(engine, t + WAKING + 1_500)).toBe('eat');
    expect(engine.getBehaviorState().activePriority).toBe(80);
    expect(animAt(engine, t + WAKING + 1_500 + EAT)).toBe('sleep');
  });

  it('drowsy 時尚未入睡：省略 waking', () => {
    const start = at(22, 59, 58);
    const { engine } = setup({ start, needs: { hunger: 60 } });
    const t = at(23) + 500;
    expect(animAt(engine, t)).toBe('drowsy');
    engine.dispatch(fillFood(t + 100));
    expect(anim(engine)).toBe('eat');
    expect(animAt(engine, t + 100 + EAT)).toBe('sleep');
  });

  it('評估間隔較長：接續動畫自前一段結束時刻起算', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatch(fillFood(t));
    expect(animAt(engine, t + 3_000)).toBe('eat');
    expect(engine.getBehaviorState()).toMatchObject({ activeStartedAt: t + WAKING, activeEndsAt: t + WAKING + EAT });
  });

  it('被 90 中斷後不補播，數值不回滾', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatch(fillFood(t));
    engine.dispatch(landing(t + 1_000));
    expect(anim(engine)).toBe('turn_back_angry');
    expect(animAt(engine, t + 5_000)).toBe('sleep');
    expect(animAt(engine, t + 8_000)).toBe('sleep');
    expect(selfFed(engine)!.meals).toBe(1);
    expect(engine.getState().pet.needs.hunger).toBeGreaterThan(80);
  });

  it('被 100 中斷後不補播', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 60 } });
    const t = NIGHT + SECOND;
    engine.dispatch(fillFood(t));
    const { pet } = engine.getState();
    const common = { timezoneOffsetMinutes: SAVE_TZ, rng: { next: () => 0.99 } };
    const critical = evaluateBehavior({ ...common, state: engine.getBehaviorState(), pet: { ...pet, health: 20 }, now: t + 1_000 });
    expect(critical.decision.animationId).toBe('crouch_alert');
    const healed = evaluateBehavior({ ...common, state: critical.state, pet, now: t + 1_500 });
    expect(healed.decision.animationId).toBe('sleep');
    expect(healed.state.queuedSelfFeedings).toBeUndefined();
  });

  it('跨過 07:00：照常播完，期間互動仍排隊，之後不補播自然醒的 waking', () => {
    const t = at(6, 59, 58);
    const { engine } = setup({ start: at(6, 59, 50), needs: { hunger: 60, mood: 20 } });
    engine.dispatch(fillFood(t));
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, t + WAKING)).toBe('eat'); // 07:00:00.3
    engine.dispatch(petCat(t + WAKING + 100));
    expect(anim(engine)).toBe('eat');
    expect(animAt(engine, t + WAKING + EAT)).toBe('pet');
    expect(animAt(engine, t + WAKING + EAT + 1_500)).toBe('sit');
  });
});

describe('TC-BOWL-07 睡眠中不喚醒的情形', () => {
  it('放入時數值高於開始門檻', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 71 } });
    engine.dispatch(fillFood(NIGHT + SECOND));
    expect(engine.getState().pet.foodBowl?.servings).toBe(3);
    expect(anim(engine)).toBe('sleep');
  });

  it('EmptyBowl', () => {
    const { engine } = setup({ start: NIGHT, pet: { foodBowl: food(NIGHT) } });
    engine.dispatch({ type: 'EmptyBowl', timestamp: NIGHT + SECOND, bowl: 'food' });
    expect(engine.getState().pet.foodBowl).toBeNull();
    expect(anim(engine)).toBe('sleep');
  });

  it('食物不新鮮', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 40 }, pet: { foodBowl: food(NIGHT - 25 * HOUR) } });
    expect(animAt(engine, NIGHT + SECOND)).toBe('sleep');
    expect(animAt(engine, NIGHT + MINUTE)).toBe('sleep');
    expect(engine.getBehaviorState().staleBowlSniffCooldownEndsAt).toBeUndefined();
  });
});

describe('白天自己吃喝', () => {
  it('取代一般待機，同一 Tick 吃與喝只播一次 eat，屬 Priority 10', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60, hydration: 60 } });
    expect(anim(engine)).toBe('walk');
    const t = DAY + SECOND;
    engine.dispatchBatch([fillFood(t), fillWater(t)]);
    expect(selfFed(engine)).toMatchObject({ meals: 1, drinks: 1 });
    expect(engine.getLastDecision()).toMatchObject({ animationId: 'eat', durationMs: EAT, interruptible: true, soundId: 'eat_crunch' });
    expect(engine.getBehaviorState().activePriority).toBe(10);
    expect(animAt(engine, t + EAT)).toBe('walk');
  });

  it.each([
    [0.44, 'sniff_and_turn_away'],
    [0.45, 'eat'],
  ] as const)('傲嬌貓吃免費乾糧，亂數 %s 先播 %s', (roll, first) => {
    const { engine, random } = setup({ start: DAY, needs: { hunger: 60 }, tsundere: 70 });
    random.roll = roll;
    const before = random.calls;
    const t = DAY + SECOND;
    engine.dispatch(fillFood(t));
    expect(anim(engine)).toBe(first);
    expect(random.calls).toBe(before + 1);
    if (first === 'eat') return;
    expect(engine.getLastDecision()).toMatchObject({ iconIds: ['sweat'], durationMs: SNIFF, interruptible: true });
    expect(animAt(engine, t + SNIFF)).toBe('eat');
    expect(animAt(engine, t + SNIFF + EAT - 1)).toBe('eat');
    expect(variant(engine)).toBe('SELF_FEED');
  });

  it('Priority 60 到期時優先，本次演出捨棄、不補播', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60, mood: 20 } });
    expect(anim(engine)).toBe('sit');
    engine.dispatch(fillFood(DAY + SECOND));
    expect(anim(engine)).toBe('sit');
    expect(selfFed(engine)!.meals).toBe(1);
    expect(animAt(engine, DAY + 5 * SECOND)).toBe('walk');
  });

  it('演出途中提醒冷卻結束：被 Priority 60 中斷', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60, mood: 20 } });
    const t = DAY + 59 * SECOND;
    engine.dispatch(fillFood(t));
    expect(anim(engine)).toBe('eat');
    expect(animAt(engine, DAY + 60 * SECOND)).toBe('sit');
    expect(animAt(engine, DAY + 65 * SECOND)).toBe('walk');
  });

  it('同一 Tick 有玩家互動：只播互動', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60 } });
    const t = DAY + SECOND;
    engine.dispatchBatch([petCat(t), fillFood(t)]);
    expect(anim(engine)).toBe('pet');
    expect(animAt(engine, t + 1_500)).toBe('walk');
  });

  it('演出中到達的玩家互動立即中斷它；互動播放中的自己吃喝則捨棄', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60 } });
    const t = DAY + SECOND;
    engine.dispatch(fillWater(t)); // 水分 90，不喝
    expect(anim(engine)).toBe('walk');
    engine.dispatch(fillFood(t));
    expect(anim(engine)).toBe('eat');
    engine.dispatch(petCat(t + 500));
    expect(anim(engine)).toBe('pet');
    expect(animAt(engine, t + 2_000)).toBe('walk');

    const other = setup({ start: DAY, needs: { hunger: 60 } }).engine;
    other.dispatch(petCat(t));
    other.dispatch(fillFood(t + 500));
    expect(anim(other)).toBe('pet');
    expect(animAt(other, t + 1_500)).toBe('walk');
  });

  it('被 90 中斷後不補播', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60 } });
    engine.dispatch(fillFood(DAY + SECOND));
    engine.dispatch(landing(DAY + 2 * SECOND));
    expect(anim(engine)).toBe('turn_back_angry');
    expect(animAt(engine, DAY + 6 * SECOND)).toBe('walk');
  });

  it('不取代跳台決策', () => {
    const { engine, random } = setup({ start: DAY, needs: { hunger: 60 } });
    engine.setAffordances({ canWalk: true, canJump: true, onPlatform: true });
    random.roll = 0.5;
    for (let ms = 8_001; engine.getLastDecision().locomotion !== 'jump'; ms += 8_001) {
      expect(ms).toBeLessThan(2 * MINUTE);
      random.roll = 0.3 + (random.roll * 7 + 0.13) % 0.6;
      engine.advanceTo(DAY + ms);
    }
    const t = DAY + 2 * MINUTE;
    engine.dispatch(fillFood(t));
    expect(selfFed(engine)!.meals).toBe(1);
    expect(engine.getLastDecision().locomotion).toBe('jump');
  });

  it('自然醒的 waking 期間：waking → 自己吃喝 → 排隊的玩家互動', () => {
    const { engine } = setup({ start: at(6, 59, 30), needs: { hunger: 60 } });
    expect(animAt(engine, at(7))).toBe('waking');
    engine.dispatch(petCat(at(7) + 500));
    engine.dispatch(fillFood(at(7) + 1_000));
    expect(anim(engine)).toBe('waking');
    expect(animAt(engine, at(7) + WAKING)).toBe('eat');
    expect(engine.getBehaviorState().activePriority).toBe(10);
    // 新互動照常中斷，先到者先播
    engine.dispatch(play(at(7) + WAKING + 500));
    expect(anim(engine)).toBe('pet');
    expect(animAt(engine, at(7) + WAKING + 500 + 1_500)).toBe('play');
  });

  it('自然醒之後 Priority 60 中斷自己吃喝時，排隊的玩家互動不遺失', () => {
    const { engine } = setup({ start: at(6, 59, 30), needs: { hunger: 60, mood: 20 } });
    engine.advanceTo(at(7));
    engine.dispatch(petCat(at(7) + 500));
    engine.dispatch(fillFood(at(7) + 1_000));
    expect(animAt(engine, at(7) + WAKING)).toBe('pet');
    expect(animAt(engine, at(7) + WAKING + 1_500)).toBe('sit');
  });
});

describe('不新鮮而不吃', () => {
  it.each([
    ['食物碗', { hunger: 44 }, { foodBowl: food(DAY - 25 * HOUR) }],
    ['水碗', { hydration: 44 }, { waterBowl: water(DAY - 25 * HOUR) }],
  ] as const)('%s：輪到待機時撇頭，冷卻 10 秒自開始播放起算', (_, needs, pet) => {
    const { engine, random } = setup({ start: DAY, needs, pet });
    expect(animAt(engine, DAY + SECOND)).toBe('walk'); // 不打斷進行中的動作
    const t = DAY + 8 * SECOND;
    engine.advanceTo(t);
    expect(engine.getLastDecision()).toMatchObject({
      animationId: 'sniff_and_turn_away',
      iconIds: ['sweat'],
      durationMs: 2_000,
      cooldownMs: 10_000,
    });
    random.roll = 0; // 待機改為最短 20,000 ms 臥息
    expect(animAt(engine, t + 2_000)).toBe('cat_loaf');
    expect(animAt(engine, t + 21_999)).toBe('cat_loaf');
    expect(animAt(engine, t + 22_000)).toBe('sniff_and_turn_away');
    expect(engine.getState().pet.selfFeedingStats).toEqual({ meals: 0, drinks: 0 });
  });

  it.each([
    [7_999, 'walk'],
    [8_000, 'sniff_and_turn_away'],
  ])('冷卻 10 秒邊界：%i ms 後喝水、喝完輪到待機時為 %s', (drinkAfter, expected) => {
    const { engine } = setup({ start: DAY, needs: { hunger: 44 }, pet: { foodBowl: food(DAY - 25 * HOUR) } });
    const t = DAY + 8 * SECOND;
    engine.advanceTo(t);
    engine.dispatch({ type: 'DrinkWater', timestamp: t + drinkAfter }); // 喝 2,000 ms
    expect(animAt(engine, t + drinkAfter + 2_000)).toBe(expected);
  });

  it.each([
    ['需求高於開始門檻', { hunger: 71 }, {}],
    ['暫停中', { hunger: 44 }, { isCarePaused: true }],
  ] as const)('%s時不撇頭', (_, needs, pet) => {
    const { engine } = setup({ start: DAY, needs, pet: { foodBowl: food(DAY - 25 * HOUR), ...pet } });
    expect(animAt(engine, DAY + 8 * SECOND)).toBe('groom');
  });
});

describe('補算、暫停與相容', () => {
  it('推進長度 120,000 ms 內演出，超過則只結算數值', () => {
    expect(SELF_FEEDING_PRESENTATION_MAX_ADVANCE_MS).toBe(120_000);
    const run = (ms: number): GameEngine => {
      const { engine } = setup({ start: NIGHT, needs: { hunger: 70.001 }, pet: { foodBowl: food(NIGHT) } });
      engine.advanceTo(NIGHT + ms);
      expect(selfFed(engine)!.meals).toBe(1);
      return engine;
    };
    expect(anim(run(120_000))).toBe('waking');
    expect(anim(run(120_001))).toBe('sleep');
    const offline = run(3 * HOUR);
    expect(anim(offline)).toBe('sleep');
    expect(offline.getState().pet.needs.hunger).toBeGreaterThan(80);
  });

  it('長時間補算的同一 Tick 放碗：指令觸發者照常演出', () => {
    const { engine } = setup({ start: NIGHT, needs: { hunger: 70 } });
    engine.dispatch(fillFood(NIGHT + HOUR));
    expect(anim(engine)).toBe('waking');
  });

  it('解除暫停當下吃喝會演出；暫停中不演出', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 40 }, pet: { isCarePaused: true, foodBowl: food(DAY) } });
    engine.advanceTo(DAY + MINUTE);
    expect(anim(engine)).toBe('groom');
    engine.dispatch({ type: 'ToggleCarePause', timestamp: DAY + HOUR, enabled: false });
    expect(selfFed(engine)!.meals).toBe(1);
    expect(anim(engine)).toBe('eat');
  });

  it('時鐘回撥的 Tick 不演出', () => {
    const { engine } = setup({ start: DAY, needs: { hunger: 60 } });
    engine.dispatch(fillFood(DAY - SECOND));
    expect(anim(engine)).toBe('walk');
    expect(engine.getBehaviorState().queuedSelfFeedings).toBeUndefined();
  });

  it('兩碗皆空：決策序列與亂數抽取次數和未傳入新輸入時相同', () => {
    const { engine, random } = setup({ start: at(6), roll: 0.5, needs: { hunger: 44 } });
    const reference = { calls: 0 };
    const rng = {
      next: () => {
        reference.calls += 1;
        return 0.5;
      },
    };
    const pet = engine.getState().pet;
    let state = evaluateBehavior({
      state: {
        lastEvaluatedAt: null, activeDecision: null, activeCategory: null, activePriority: null, activeVariant: null,
        activeStartedAt: null, activeEndsAt: null, pendingFollowUp: null, pokeTimestampsMs: [],
        negativeCooldownEndsAt: null, moderateReminderCooldownEndsAt: null,
      },
      pet, now: at(6), timezoneOffsetMinutes: SAVE_TZ, rng,
    }).state;
    for (let t = at(6) + MINUTE; t <= at(8); t += t < at(7) ? MINUTE : SECOND) {
      engine.advanceTo(t);
      state = evaluateBehavior({ state, pet: engine.getState().pet, now: t, timezoneOffsetMinutes: SAVE_TZ, rng }).state;
      expect(engine.getBehaviorState()).toEqual(state);
    }
    expect(random.calls).toBe(reference.calls);
    expect(random.calls).toBeGreaterThan(100);
  });
});
