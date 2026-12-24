/**
 * TC-BOWL-01 開始、停止與放入（Master PRD v2.1.35 §8.C.4 第 1～4、6 點；§8.C.1 指令執行順序）。
 * 經由 `createGameEngine` 執行；預期值依規格門檻與內建商品效果手算：
 * 免費乾糧 `+25/-2/+2`、飲水 `0/+32/+2`，自己吃喝另加心情 `2`。
 */
import { describe, expect, it } from 'vitest';
import type {
  BowlKind,
  BowlState,
  FeedingTraitLevel,
  FoodCatalogItem,
  GameCommand,
  GameEvent,
  GameState,
  PetState,
  ValidatedGameConfig,
} from '../../packages/contracts/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../packages/config-loader/src/defaults-preset-parents';
import {
  createGameEngine,
  createSeededRandom,
  deriveFeedingTraits,
  deserializeAndMigrateGameState,
  executeEconomyCommand,
  serializeGameState,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { SAVE_T0 as T0, SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const HOUR = 3_600_000;
const KIBBLE = 'free_basic_kibble';
const WATER = 'free_fresh_water';
const CHICKEN = 'shop_chicken_can';
const SALMON = 'shop_salmon_mousse';
const TREAT = 'shop_freeze_dried';
const PAID_WATER = 'test_paid_water';
const OTHER_WATER = 'test_other_water';
const RETIRED = 'test_retired_can';
const PENDING = 'test_pending_can';

const base = BUILT_IN_DEFAULT_CONFIG.foodCatalog;
function variant(sourceId: string, itemId: string, status: FoodCatalogItem['gameBalance']['status'] = 'active'): FoodCatalogItem {
  const source = base.items.find((i) => i.itemId === sourceId)!;
  return {
    ...source,
    itemId,
    vendorInfo: { ...source.vendorInfo, productType: 'regular' },
    gameBalance: { ...source.gameBalance, status },
  };
}
const config: ValidatedGameConfig = {
  ...BUILT_IN_DEFAULT_CONFIG,
  presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS,
  foodCatalog: {
    ...base,
    items: [
      ...base.items,
      variant(WATER, PAID_WATER),
      variant(WATER, OTHER_WATER),
      variant(CHICKEN, RETIRED, 'discontinued'),
      variant(CHICKEN, PENDING, 'pending_review'),
    ],
  },
};

function seedOf(level: FeedingTraitLevel): string {
  for (let i = 0; i < 1000; i += 1) {
    const traits = deriveFeedingTraits(`fill-${i}`);
    if (traits.appetite === level && traits.thirst === level) return `fill-${i}`;
  }
  throw new Error(`no seed for ${level}`);
}

interface Setup extends Partial<Omit<PetState, 'needs' | 'genetics'>> {
  readonly level?: FeedingTraitLevel;
  readonly needs?: Partial<PetState['needs']>;
}
function stateOf({ level = 'normal', needs = {}, ...rest }: Setup): GameState {
  const state = makeGameState();
  return {
    ...state,
    pet: {
      ...state.pet,
      genetics: { ...state.pet.genetics, seed: seedOf(level) },
      needs: { hunger: 100, hydration: 100, mood: 50, ...needs },
      inventory: {},
      ...rest,
    },
  };
}
const engineOf = (setup: Setup): GameEngine =>
  createGameEngine({
    initialState: stateOf(setup),
    clock: { now: () => T0, getTimezoneOffsetMinutes: () => SAVE_TZ },
    rng: createSeededRandom('tc-bowl-01'),
    config,
  });

const fill = (bowl: BowlKind, itemId: string, timestamp = T0): GameCommand => ({ type: 'FillBowl', timestamp, bowl, itemId });
const empty = (bowl: BowlKind, timestamp = T0): GameCommand => ({ type: 'EmptyBowl', timestamp, bowl });
const pause = (enabled: boolean, timestamp: number): GameCommand => ({ type: 'ToggleCarePause', timestamp, enabled });
const petCat = (timestamp = T0): GameCommand => ({ type: 'PetCat', timestamp });
const feed = (itemId: string, timestamp = T0): GameCommand => ({ type: 'FeedPet', timestamp, itemId });

const full = (itemId: string, servings: number, ageHours = 0): BowlState => ({ itemId, servings, placedAt: T0 - ageHours * HOUR });
const selfFed = (events: readonly GameEvent[], bowl: BowlKind = 'food') =>
  events.filter((e) => e.type === 'PetSelfFed' && e.bowl === bowl).length;
/** 指令與吃喝相關的事件（略過行為仲裁與時間推進紀錄）。 */
const core = (events: readonly GameEvent[]) => events.filter((e) => e.type !== 'BehaviorDecided' && e.type !== 'TimeSimulated');
const types = (events: readonly GameEvent[]) => core(events).map((e) => e.type);
const petOf = (engine: GameEngine): PetState => engine.getState().pet;

describe('TC-BOWL-01：三種食性於門檻精確開始與停止', () => {
  // [食性, 起始數值, 預期份數, 預期數值]
  const food: readonly [FeedingTraitLevel, number, number, number][] = [
    ['low', 35, 2, 85], // 35 → 60 → 85
    ['low', 35.001, 0, 35.001],
    ['low', 15, 2, 65], // 恰達停止門檻 65
    ['normal', 45, 2, 95],
    ['normal', 45.001, 0, 45.001],
    ['normal', 30, 2, 80], // 恰達 80
    ['high', 55, 2, 100], // 55 → 80 → 100
    ['high', 55.001, 0, 55.001],
    ['high', 40, 2, 90], // 恰達 90
  ];
  it.each(food)('食慾 %s：hunger %d 吃 %d 份至 %d', (level, hunger, servings, after) => {
    const engine = engineOf({ level, needs: { hunger }, foodBowl: full(KIBBLE, 3) });
    const { events } = engine.advanceTo(T0);
    expect(selfFed(events)).toBe(servings);
    expect(petOf(engine).needs.hunger).toBeCloseTo(after, 9);
    expect(petOf(engine).foodBowl?.servings).toBe(3 - servings);
    expect(petOf(engine).selfFeedingStats).toMatchObject({ meals: servings > 0 ? 1 : 0, drinks: 0 });
  });

  const water: readonly [FeedingTraitLevel, number, number, number][] = [
    ['low', 35, 1, 67],
    ['low', 33, 1, 65],
    ['low', 35.001, 0, 35.001],
    ['normal', 45, 2, 100], // 45 → 77 → 100
    ['normal', 16, 2, 80],
    ['normal', 45.001, 0, 45.001],
    ['high', 55, 2, 100], // 55 → 87 → 100
    ['high', 26, 2, 90],
    ['high', 55.001, 0, 55.001],
  ];
  it.each(water)('愛喝水 %s：hydration %d 喝 %d 份至 %d', (level, hydration, servings, after) => {
    const engine = engineOf({ level, needs: { hydration }, waterBowl: full(WATER, 4) });
    const { events } = engine.advanceTo(T0);
    expect(selfFed(events, 'water')).toBe(servings);
    expect(petOf(engine).needs.hydration).toBeCloseTo(after, 9);
    expect(petOf(engine).waterBowl?.servings).toBe(4 - servings);
    expect(petOf(engine).selfFeedingStats).toMatchObject({ meals: 0, drinks: servings > 0 ? 1 : 0 });
  });
});

describe('TC-BOWL-01：放入當下', () => {
  it('high 於 hunger 30 放入 3 份免費乾糧，30 → 55 → 80 → 100 吃 3 份', () => {
    const engine = engineOf({ level: 'high', needs: { hunger: 30, mood: 50 } });
    const before = petOf(engine);
    const { events, outcomes } = engine.dispatch(fill('food', KIBBLE));
    const pet = petOf(engine);
    expect(outcomes[0]).toMatchObject({ status: 'executed', recordedToMemory: true });
    expect(pet.needs).toEqual({ hunger: 100, hydration: 94, mood: 62 });
    expect(pet.foodBowl).toBeNull();
    expect(pet.selfFeedingStats).toMatchObject({ meals: 1, drinks: 0 });
    expect(pet.coins).toBe(before.coins);
    // 不論份數計 1 次照顧紀錄，比照 1 次 FeedPet（§8.C.4 第 5 點）
    expect(pet.memories.foodCategoryCounts.kibble).toBe((before.memories.foodCategoryCounts.kibble ?? 0) + 1);
    expect(core(events)).toEqual([
      { type: 'BowlFilled', timestamp: T0, bowl: 'food', itemId: KIBBLE, servings: 3 },
      ...[2, 1, 0].map((remainingServings) => ({ type: 'PetSelfFed', timestamp: T0, bowl: 'food', itemId: KIBBLE, remainingServings })),
      { type: 'NeedsUpdated', timestamp: T0, needs: pet.needs, health: pet.health },
      { type: 'CommandExecuted', timestamp: T0, commandType: 'FillBowl' },
    ]);
  });

  it('high 於 hunger 31 吃 1 份至 56 即停', () => {
    const engine = engineOf({ level: 'high', needs: { hunger: 31 } });
    engine.dispatch(fill('food', KIBBLE));
    expect(petOf(engine).needs.hunger).toBe(56);
    expect(petOf(engine).foodBowl?.servings).toBe(2);
    expect(petOf(engine).selfFeedingStats?.meals).toBe(1);
  });

  it('數值 79 吃 1 份、80 不吃；沒吃時不發 NeedsUpdated 也不加心情', () => {
    const hungry = engineOf({ needs: { hunger: 79 } });
    hungry.dispatch(fill('food', KIBBLE));
    expect(petOf(hungry).foodBowl?.servings).toBe(2);

    const sated = engineOf({ needs: { hunger: 80 } });
    const { events } = sated.dispatch(fill('food', KIBBLE));
    expect(types(events)).toEqual(['BowlFilled', 'CommandExecuted']);
    expect(petOf(sated).needs).toEqual({ hunger: 80, hydration: 100, mood: 50 });
    expect(petOf(sated).selfFeedingStats?.meals).toBe(0);
  });

  it.each([
    ['health = 40', { health: 40 }],
    ['CRITICAL', { health: 30, recoveryState: 'CRITICAL' }],
    ['NATURAL_RECOVERY', { health: 70, recoveryState: 'NATURAL_RECOVERY' }],
  ] as const)('生病（%s）：hunger 30 吃 2 份至 80；55 吃 1 份至 80；自動吃喝採 low 門檻', (_label, sick) => {
    const engine = engineOf({ level: 'high', needs: { hunger: 30 }, ...sick });
    const { events } = engine.dispatch(fill('food', KIBBLE));
    expect(petOf(engine).needs.hunger).toBe(80);
    expect(petOf(engine).foodBowl?.servings).toBe(1);
    expect(petOf(engine).selfFeedingStats?.meals).toBe(1);
    const order = types(events).slice(types(events).indexOf('BowlFilled'));
    expect(order.slice(0, 4)).toEqual(['BowlFilled', 'PetSelfFed', 'PetSelfFed', 'NeedsUpdated']);
    expect(order.at(-1)).toBe('CommandExecuted');
    expect(order.slice(4, -1).every((t) => t === 'RecoveryStateChanged')).toBe(true);

    const mild = engineOf({ level: 'high', needs: { hunger: 55 }, ...sick });
    mild.dispatch(fill('food', KIBBLE));
    expect(petOf(mild).needs.hunger).toBe(80);

    for (const [hunger, eaten] of [[35.001, 0], [35, 2]] as const) {
      const auto = engineOf({ level: 'high', needs: { hunger }, foodBowl: full(KIBBLE, 3), ...sick });
      expect(selfFed(auto.advanceTo(T0).events)).toBe(eaten);
    }
  });

  it('CRITICAL 時放入食物吃到 80，於同一時間點進入 RECOVERY_BOOST', () => {
    const engine = engineOf({ needs: { hunger: 30 }, health: 30, recoveryState: 'CRITICAL' });
    const { events } = engine.dispatch(fill('food', KIBBLE));
    expect(petOf(engine).recoveryState).toBe('RECOVERY_BOOST');
    expect(types(events)).toEqual(['BowlFilled', 'PetSelfFed', 'PetSelfFed', 'NeedsUpdated', 'RecoveryStateChanged', 'CommandExecuted']);
  });
});

describe('TC-BOWL-01：放碗情形表逐格（數值 100，不觸發吃喝）', () => {
  interface Cell {
    readonly name: string;
    readonly kind: BowlKind;
    readonly itemId: string;
    readonly bowl: BowlState | null;
    /** `null` 表示不生效。 */
    readonly expected: BowlState | null;
    readonly cost: 0 | 1;
  }
  const cells: readonly Cell[] = [
    // 免費品
    { name: '空碗 × 免費', kind: 'food', itemId: KIBBLE, bowl: null, expected: full(KIBBLE, 3), cost: 0 },
    { name: '不同商品 × 免費', kind: 'food', itemId: KIBBLE, bowl: full(CHICKEN, 2), expected: full(KIBBLE, 3), cost: 0 },
    { name: '不新鮮 × 免費', kind: 'food', itemId: KIBBLE, bowl: full(KIBBLE, 2, 22), expected: full(KIBBLE, 3), cost: 0 },
    { name: '已滿、新鮮度 70 × 免費', kind: 'food', itemId: KIBBLE, bowl: full(KIBBLE, 3, 9), expected: null, cost: 0 },
    { name: '已滿、新鮮度略低於 70 × 免費', kind: 'food', itemId: KIBBLE, bowl: full(KIBBLE, 3, 9.01), expected: full(KIBBLE, 3), cost: 0 },
    { name: '未滿 × 免費', kind: 'food', itemId: KIBBLE, bowl: full(KIBBLE, 1, 3), expected: full(KIBBLE, 3), cost: 0 },
    { name: '空碗 × 免費', kind: 'water', itemId: WATER, bowl: null, expected: full(WATER, 4), cost: 0 },
    { name: '不同商品 × 免費', kind: 'water', itemId: WATER, bowl: full(OTHER_WATER, 4), expected: full(WATER, 4), cost: 0 },
    { name: '不新鮮 × 免費', kind: 'water', itemId: WATER, bowl: full(WATER, 4, 25), expected: full(WATER, 4), cost: 0 },
    { name: '已滿、全新 × 免費', kind: 'water', itemId: WATER, bowl: full(WATER, 4), expected: null, cost: 0 },
    { name: '已滿、新鮮度 50 × 免費', kind: 'water', itemId: WATER, bowl: full(WATER, 4, 15), expected: full(WATER, 4), cost: 0 },
    { name: '未滿 × 免費', kind: 'water', itemId: WATER, bowl: full(WATER, 3), expected: full(WATER, 4), cost: 0 },
    // 背包商品
    { name: '空碗 × 背包', kind: 'food', itemId: CHICKEN, bowl: null, expected: full(CHICKEN, 1), cost: 1 },
    { name: '不同商品且已滿 × 背包', kind: 'food', itemId: CHICKEN, bowl: full(SALMON, 3), expected: full(CHICKEN, 1), cost: 1 },
    { name: '不新鮮且已滿 × 背包', kind: 'food', itemId: CHICKEN, bowl: full(CHICKEN, 3, 6), expected: full(CHICKEN, 1), cost: 1 },
    { name: '已滿、全新 × 背包', kind: 'food', itemId: CHICKEN, bowl: full(CHICKEN, 3), expected: null, cost: 0 },
    { name: '已滿、新鮮度 50 × 背包', kind: 'food', itemId: CHICKEN, bowl: full(CHICKEN, 3, 4), expected: null, cost: 0 },
    // 加權平均：(4h × 1 + 0) / 2 = 2h；(3h × 2 + 0) / 3 = 2h
    { name: '未滿 1 份 × 背包', kind: 'food', itemId: CHICKEN, bowl: full(CHICKEN, 1, 4), expected: full(CHICKEN, 2, 2), cost: 1 },
    { name: '未滿 2 份 × 背包', kind: 'food', itemId: CHICKEN, bowl: full(CHICKEN, 2, 3), expected: full(CHICKEN, 3, 2), cost: 1 },
    { name: '空碗 × 背包零食', kind: 'food', itemId: TREAT, bowl: null, expected: full(TREAT, 1), cost: 1 },
    { name: '空碗 × 背包', kind: 'water', itemId: PAID_WATER, bowl: null, expected: full(PAID_WATER, 1), cost: 1 },
    { name: '未滿 3 份 × 背包', kind: 'water', itemId: PAID_WATER, bowl: full(PAID_WATER, 3, 8), expected: full(PAID_WATER, 4, 6), cost: 1 },
    { name: '已滿 × 背包', kind: 'water', itemId: PAID_WATER, bowl: full(PAID_WATER, 4, 8), expected: null, cost: 0 },
  ];

  it.each(cells)('$kind：$name', ({ kind, itemId, bowl, expected, cost }) => {
    const key = kind === 'food' ? 'foodBowl' : 'waterBowl';
    const engine = engineOf({ [key]: bowl, inventory: { [CHICKEN]: 2, [SALMON]: 2, [TREAT]: 2, [PAID_WATER]: 2 } });
    const before = petOf(engine);
    const { events, outcomes } = engine.dispatch(fill(kind, itemId));
    const pet = petOf(engine);
    expect(pet.needs).toEqual(before.needs);
    expect(pet.inventory).toEqual({ ...before.inventory, ...(cost === 1 ? { [itemId]: 1 } : {}) });
    if (expected === null) {
      expect(outcomes[0]).toMatchObject({ status: 'rejected', reason: 'BOWL_ALREADY_FULL' });
      expect(pet[key]).toEqual(bowl);
    } else {
      expect(outcomes[0]).toMatchObject({ status: 'executed', reason: null });
      expect(pet[key]).toEqual(expected);
      expect(core(events)[0]).toMatchObject({ type: 'BowlFilled', bowl: kind, itemId, servings: expected.servings });
    }
  });

  it('類別不符、庫存不足、未上架與查無商品時不生效；停售但有庫存者可放入，扣到 0 時移除鍵', () => {
    const engine = engineOf({ inventory: { [RETIRED]: 1, [PENDING]: 1 } });
    const before = petOf(engine);
    const reasonOf = (command: GameCommand) => engine.dispatch(command).outcomes[0]!.reason;
    expect(reasonOf(fill('food', WATER))).toBe('INVALID_ITEM_CATEGORY');
    expect(reasonOf(fill('water', KIBBLE))).toBe('INVALID_ITEM_CATEGORY');
    expect(reasonOf(fill('food', CHICKEN))).toBe('INSUFFICIENT_INVENTORY');
    expect(reasonOf(fill('food', PENDING))).toBe('ITEM_NOT_AVAILABLE');
    expect(reasonOf(fill('food', 'no_such_item'))).toBe('ITEM_NOT_FOUND');
    expect(petOf(engine)).toEqual(before);
    expect(reasonOf(fill('food', RETIRED))).toBeNull();
    expect(petOf(engine).inventory).toEqual({ [PENDING]: 1 });
  });

  it('早於 lastSimulatedAt 的放入與倒掉依時鐘回撥拒絕', () => {
    const engine = engineOf({ foodBowl: full(KIBBLE, 1) });
    for (const command of [fill('food', KIBBLE, T0 - 1), empty('food', T0 - 1)]) {
      const { events, outcomes } = engine.dispatch(command);
      expect(outcomes[0]).toMatchObject({ status: 'rejected', reason: 'CLOCK_OR_DATE_ROLLBACK' });
      expect(types(events)).toContain('ClockRollbackDetected');
    }
    expect(petOf(engine).foodBowl).toEqual(full(KIBBLE, 1));
  });
});

describe('TC-BOWL-01：EmptyBowl', () => {
  it('清空碗、不退庫存、不加心情、不計照顧；空碗時不生效', () => {
    const engine = engineOf({ foodBowl: full(CHICKEN, 2, 1), waterBowl: full(WATER, 4), inventory: { [CHICKEN]: 1 } });
    const before = petOf(engine);
    const { events, outcomes } = engine.dispatch(empty('food'));
    expect(core(events)).toEqual([
      { type: 'BowlEmptied', timestamp: T0, bowl: 'food', itemId: CHICKEN, servings: 2 },
      { type: 'CommandExecuted', timestamp: T0, commandType: 'EmptyBowl' },
    ]);
    expect(outcomes[0]!.recordedToMemory).toBe(false);
    expect(petOf(engine)).toEqual({ ...before, foodBowl: null });
    expect(engine.dispatch(empty('food')).outcomes[0]).toMatchObject({ status: 'rejected', reason: 'BOWL_ALREADY_EMPTY' });
    engine.dispatch(empty('water'));
    expect(petOf(engine).waterBowl).toBeNull();
  });
});

describe('Care Pause 期間的放入與倒掉', () => {
  it('暫停中放入不吃喝，placedAt 取暫停起點；解除後自解除時起算並依開始門檻判定', () => {
    const engine = engineOf({ needs: { hunger: 30 } });
    engine.dispatch(pause(true, T0));
    const { events } = engine.dispatch(fill('food', KIBBLE, T0 + 5 * HOUR));
    expect(types(events)).toEqual(['BowlFilled', 'CommandExecuted']);
    expect(petOf(engine).foodBowl).toEqual(full(KIBBLE, 3));
    expect(petOf(engine).needs.hunger).toBe(30);

    const resumeAt = T0 + 10 * HOUR;
    engine.dispatch(pause(false, resumeAt));
    // normal：30 → 55 → 80
    expect(petOf(engine).needs.hunger).toBe(80);
    expect(petOf(engine).foodBowl).toEqual({ itemId: KIBBLE, servings: 1, placedAt: resumeAt });
    expect(petOf(engine).selfFeedingStats?.meals).toBe(1);
  });

  it('解除後不補做放入當下的吃喝（數值高於開始門檻時不吃）', () => {
    const engine = engineOf({ needs: { hunger: 46 } });
    engine.dispatch(pause(true, T0));
    engine.dispatch(fill('food', KIBBLE, T0 + HOUR));
    engine.dispatch(pause(false, T0 + 2 * HOUR));
    expect(petOf(engine).needs.hunger).toBe(46);
    expect(petOf(engine).foodBowl?.servings).toBe(3);
  });

  it('暫停中同商品加入以暫停起點計算加權平均；其他指令不觸發吃喝；倒掉照常生效', () => {
    const engine = engineOf({ needs: { hunger: 50 }, foodBowl: full(CHICKEN, 1, 4), waterBowl: full(WATER, 4), inventory: { [CHICKEN]: 1 } });
    engine.dispatch(pause(true, T0));
    engine.dispatch(fill('food', CHICKEN, T0 + 6 * HOUR));
    expect(petOf(engine).foodBowl).toEqual(full(CHICKEN, 2, 2));
    expect(petOf(engine).inventory).toEqual({});

    const { events } = engine.dispatch(petCat(T0 + 7 * HOUR));
    expect(selfFed(events)).toBe(0);
    engine.dispatch(empty('food', T0 + 8 * HOUR));
    expect(petOf(engine).foodBowl).toBeNull();
    expect(petOf(engine).needs.hunger).toBe(50);

    engine.dispatch(pause(false, T0 + 10 * HOUR));
    expect(petOf(engine).waterBowl?.placedAt).toBe(T0 + 10 * HOUR);
  });

  it('暫停中餵食使 hydration 低於開始門檻也不喝水，解除時才喝', () => {
    const engine = engineOf({ needs: { hydration: 46 }, waterBowl: full(WATER, 4) });
    engine.dispatch(pause(true, T0));
    expect(selfFed(engine.dispatch(feed(KIBBLE, T0 + HOUR)).events, 'water')).toBe(0);
    expect(petOf(engine).needs.hydration).toBe(44);
    // 44 → 76 → 100
    expect(selfFed(engine.dispatch(pause(false, T0 + 2 * HOUR)).events, 'water')).toBe(2);
  });
});

describe('同一時間點同一碗最多計 1 次', () => {
  // low：40 → 65（高於 35 即停）；再放入 65 → 90
  it.each(['連續兩次呼叫', '同一批'] as const)('%s時間戳相同只計 1 次', (mode) => {
    const engine = engineOf({ level: 'low', needs: { hunger: 40 } });
    const commands = [fill('food', KIBBLE), fill('food', KIBBLE)];
    if (mode === '同一批') engine.dispatchBatch(commands);
    else commands.forEach((c) => engine.dispatch(c));
    expect(petOf(engine).needs.hunger).toBe(90);
    expect(petOf(engine).foodBowl?.servings).toBe(2);
    expect(petOf(engine).selfFeedingStats?.meals).toBe(1);
  });

  it('時間推進時已計次，同一時間點再放入不重複計次；不同時間點另計', () => {
    const engine = engineOf({ level: 'low', needs: { hunger: 35 }, foodBowl: full(KIBBLE, 1) });
    engine.advanceTo(T0); // 35 → 60，碗空
    expect(petOf(engine).selfFeedingStats?.meals).toBe(1);
    engine.dispatch(fill('food', KIBBLE)); // 60 → 85
    expect(petOf(engine).needs.hunger).toBe(85);
    expect(petOf(engine).selfFeedingStats?.meals).toBe(1);

    const later = engineOf({ level: 'low', needs: { hunger: 40 } });
    later.dispatch(fill('food', KIBBLE));
    later.dispatch(fill('food', KIBBLE, T0 + HOUR));
    expect(petOf(later).selfFeedingStats?.meals).toBe(2);
  });

  it.each([
    ['食物', 'food', KIBBLE, { hunger: 40 }, 'meals'],
    ['水', 'water', WATER, { hydration: 35 }, 'drinks'],
  ] as const)('%s：存檔重載後於同一時間點再放入，不重複計次（D-RP-14）', (_label, bowl, itemId, needs, stat) => {
    const engine = engineOf({ level: 'low', needs });
    engine.dispatch(fill(bowl, itemId));
    expect(petOf(engine).selfFeedingStats?.[stat]).toBe(1);
    const { state } = deserializeAndMigrateGameState(serializeGameState(engine.getState()));
    expect(state).toEqual(engine.getState());
    const servingsOf = (e: GameEngine) => (bowl === 'food' ? petOf(e).foodBowl : petOf(e).waterBowl)?.servings;

    const reloaded = engineOf({ ...state.pet, level: 'low' });
    const { events } = reloaded.dispatch(fill(bowl, itemId));
    expect(events.some((e) => e.type === 'PetSelfFed')).toBe(true);
    expect(servingsOf(reloaded)).toBeDefined();
    expect(petOf(reloaded).selfFeedingStats).toEqual(petOf(engine).selfFeedingStats);

    const later = engineOf({ ...state.pet, level: 'low' });
    later.dispatch(fill(bowl, itemId, T0 + 1));
    expect(petOf(later).selfFeedingStats?.[stat]).toBe(2);
  });

  it('已有次數但缺少計次時間的存檔：載入後次數不變，下一次吃喝加 1 並寫入時間', () => {
    const old = stateOf({ level: 'low', needs: { hunger: 40 }, selfFeedingStats: { meals: 5, drinks: 2 } });
    const { state } = deserializeAndMigrateGameState(serializeGameState(old));
    expect(state.pet.selfFeedingStats).toEqual({ meals: 5, drinks: 2 });
    const engine = engineOf({ ...state.pet, level: 'low' });
    engine.dispatch(fill('food', KIBBLE));
    engine.dispatch(fill('food', KIBBLE));
    expect(petOf(engine).selfFeedingStats).toEqual({ meals: 6, drinks: 2, lastMealAt: T0 });
  });

  it('被拒絕的回撥呼叫不清除旗標；食物與水分開計次', () => {
    const engine = engineOf({ level: 'low', needs: { hunger: 40, hydration: 40 } });
    engine.dispatch(fill('food', KIBBLE));
    engine.dispatch(fill('food', KIBBLE, T0 - 1));
    engine.dispatch(fill('water', WATER));
    engine.dispatch(fill('food', KIBBLE));
    expect(petOf(engine).selfFeedingStats).toMatchObject({ meals: 1, drinks: 1 });
  });

  it('同一時間點暫停後解除，已計次的碗不重複計次', () => {
    // 推進時先喝過水；暫停中餵食使 hydration 降回門檻，同一時間點解除時再喝，仍只計 1 次
    const engine = engineOf({ level: 'low', needs: { hydration: 35 }, waterBowl: full(WATER, 4) });
    engine.advanceTo(T0); // 35 → 67
    engine.dispatch(pause(true, T0));
    for (let i = 0; i < 16; i += 1) engine.dispatch(feed(KIBBLE)); // 67 → 35
    expect(petOf(engine).needs.hydration).toBe(35);
    engine.dispatch(pause(false, T0));
    expect(petOf(engine).needs.hydration).toBe(67);
    expect(petOf(engine).selfFeedingStats).toMatchObject({ meals: 0, drinks: 1 });
  });

  it('replaceState 後重新計次', () => {
    const engine = engineOf({ level: 'low', needs: { hunger: 40 } });
    engine.dispatch(fill('food', KIBBLE));
    for (const options of [undefined, { keepBehaviorRuntime: true }]) {
      engine.replaceState(stateOf({ level: 'low', needs: { hunger: 40 } }), options);
      engine.dispatch(fill('food', KIBBLE));
      expect(petOf(engine).selfFeedingStats?.meals).toBe(1);
    }
  });
});

describe('吃食物使 hydration 降到門檻時，同一時間點接著喝水', () => {
  const thirsty = { needs: { hunger: 45, hydration: 46 }, waterBowl: full(WATER, 4) } as const;

  it('FillBowl：先食物後水，只發 1 筆最終的 NeedsUpdated', () => {
    const engine = engineOf(thirsty);
    const { events } = engine.dispatch(fill('food', KIBBLE));
    // hunger 45 → 70；hydration 46 → 44 → 76 → 100
    expect(petOf(engine).needs).toEqual({ hunger: 70, hydration: 100, mood: 62 });
    expect(petOf(engine).selfFeedingStats).toMatchObject({ meals: 1, drinks: 1 });
    expect(types(events)).toEqual(['BowlFilled', 'PetSelfFed', 'PetSelfFed', 'PetSelfFed', 'NeedsUpdated', 'CommandExecuted']);
    expect(events.filter((e) => e.type === 'PetSelfFed').map((e) => e.type === 'PetSelfFed' && e.bowl)).toEqual(['food', 'water', 'water']);
    expect(events.find((e) => e.type === 'NeedsUpdated')).toMatchObject({ needs: petOf(engine).needs });
  });

  it('FeedPet：餵食後接著喝水', () => {
    const engine = engineOf(thirsty);
    const { events } = engine.dispatch(feed(KIBBLE));
    expect(petOf(engine).needs.hydration).toBe(100);
    expect(types(events)).toEqual(['ItemConsumed', 'PetSelfFed', 'PetSelfFed', 'NeedsUpdated', 'CommandExecuted']);
  });
});

describe('既有照護指令', () => {
  it('兩碗皆空時 FeedPet、DrinkWater、PetCat 的事件不變', () => {
    const needs = { hunger: 30, hydration: 30, mood: 50 };
    const run = (command: GameCommand) => {
      const engine = engineOf({ needs });
      return core(engine.dispatch(command).events);
    };
    const health = stateOf({}).pet.health;
    const coins = stateOf({}).pet.coins;
    const done = (commandType: string) => ({ type: 'CommandExecuted', timestamp: T0, commandType });
    const updated = (next: object) => ({ type: 'NeedsUpdated', timestamp: T0, needs: { ...needs, ...next }, health });
    expect(run(feed(KIBBLE))).toEqual([
      { type: 'ItemConsumed', timestamp: T0, itemId: KIBBLE, category: 'kibble' },
      updated({ hunger: 55, hydration: 28, mood: 52 }),
      done('FeedPet'),
    ]);
    expect(run({ type: 'DrinkWater', timestamp: T0 })).toEqual([
      { type: 'ItemConsumed', timestamp: T0, itemId: WATER, category: 'water' },
      updated({ hydration: 62, mood: 52 }),
      done('DrinkWater'),
    ]);
    expect(run(petCat())).toEqual([
      { type: 'CoinsChanged', timestamp: T0, delta: 5, balance: coins + 5, reason: 'INTERACTION' },
      updated({ mood: 53 }),
      done('PetCat'),
    ]);
  });

  it('直接呼叫 executeEconomyCommand 時，互動後數值已在門檻以下即判定吃喝；同一時間點已計次者不重複計', () => {
    const state = stateOf({ needs: { hunger: 45 }, foodBowl: full(KIBBLE, 3) });
    for (const type of ['PetCat', 'PlayWithPet'] as const) {
      const direct = executeEconomyCommand(state, config.foodCatalog, { type, timestamp: T0 }, SAVE_TZ);
      expect(direct.state.pet.needs.hunger).toBe(95);
      expect(Object.keys(direct).sort()).toEqual(['events', 'state']);
      const already = { ...state, pet: { ...state.pet, selfFeedingStats: { meals: 1, drinks: 0, lastMealAt: T0 } } };
      const counted = executeEconomyCommand(already, config.foodCatalog, { type, timestamp: T0 }, SAVE_TZ);
      expect(counted.state.pet.needs.hunger).toBe(95);
      expect(counted.state.pet.selfFeedingStats).toEqual({ meals: 1, drinks: 0, lastMealAt: T0 });
    }
  });
});

describe('指令穿插時的分段一致', () => {
  const commands: readonly GameCommand[] = [
    fill('food', KIBBLE, T0 + 3 * HOUR),
    fill('water', WATER, T0 + 3 * HOUR),
    petCat(T0 + 7.3 * HOUR),
    fill('food', CHICKEN, T0 + 20.1 * HOUR),
    fill('food', CHICKEN, T0 + 21.7 * HOUR),
    fill('water', WATER, T0 + 30 * HOUR),
    empty('food', T0 + 33 * HOUR),
    fill('food', KIBBLE, T0 + 40 * HOUR),
  ];
  const END = T0 + 72 * HOUR;
  const play = (level: FeedingTraitLevel, health: number, stops: readonly number[]): PetState => {
    const engine = engineOf({ level, health, needs: { hunger: 60, hydration: 55, mood: 60 }, inventory: { [CHICKEN]: 2 } });
    const steps = [...commands.map((c) => ({ at: c.timestamp, run: () => engine.dispatch(c) })), ...stops.map((at) => ({ at, run: () => engine.advanceTo(at) }))];
    steps.sort((a, b) => a.at - b.at).forEach((s) => s.run());
    engine.advanceTo(END);
    return petOf(engine);
  };

  it.each(['low', 'normal', 'high'] as const)('%s：推進切段方式不同，數值、份數與計次一致', (level) => {
    for (const health of [100, 45]) {
      const whole = play(level, health, []);
      expect(whole.selfFeedingStats!.meals).toBeGreaterThan(0);
      expect(whole.selfFeedingStats!.drinks).toBeGreaterThan(0);
      const rng = createSeededRandom(`cuts-${level}`);
      const cuts = [
        Array.from({ length: 71 }, (_, i) => T0 + (i + 1) * HOUR),
        Array.from({ length: 40 }, () => T0 + Math.floor(rng.next() * 72 * HOUR)),
      ];
      for (const stops of cuts) {
        const split = play(level, health, stops);
        for (const key of ['hunger', 'hydration', 'mood'] as const) {
          expect(Math.abs(split.needs[key] - whole.needs[key])).toBeLessThan(1e-9);
        }
        expect(Math.abs(split.health - whole.health)).toBeLessThan(1e-9);
        expect(split.recoveryState).toBe(whole.recoveryState);
        expect(split.foodBowl).toEqual(whole.foodBowl);
        expect(split.waterBowl).toEqual(whole.waterBowl);
        expect(split.selfFeedingStats).toEqual(whole.selfFeedingStats);
      }
    }
  });
});
