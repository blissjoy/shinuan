/**
 * TC-BODY-01 體型規則（SHINUAN-HOME-LIFE-01 §2 與補充規則 17）— Issue #421。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import type { FoodCatalogItem, GameCommand, PetBody, PetState } from '../../packages/contracts/src/index';
import {
  REFERENCE_KIBBLE_NUTRITION,
  STANDARD_DAILY_KCAL,
  addFoodKcal,
  advancePetStateTo,
  applyPlay,
  bodyLevelEvents,
  bodyLevelFor,
  bodyOf,
  createInitialDailyLimits,
  createSeededRandom,
  deriveEasyGain,
  deriveFeedingTraits,
  eatenPortion,
  executeEconomyCommand,
  nextRandom,
  servingKcal,
  type EconomyCommandContext,
} from '../../packages/game-core/src/index';
import { makeHealthPet } from '../../packages/game-core/test/health-helpers';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const TZ = 480;
/** 本地 2026-12-01 12:00。 */
const T0 = Date.UTC(2026, 11, 1, 4);
const PLAY_BURN = STANDARD_DAILY_KCAL * 0.03 * 8;

const item = (id: string): FoodCatalogItem => {
  const found = config.foodCatalog.items.find((i) => i.itemId === id);
  if (found === undefined) throw new Error(`missing item ${id}`);
  return found;
};
const kibble = item('free_basic_kibble');

/** 依食性與體質挑種子。 */
function findSeed(appetite: 'low' | 'normal' | 'high', easy: boolean): string {
  for (let i = 0; i < 2000; i += 1) {
    const seed = `tc-body-${i}`;
    if (deriveFeedingTraits(seed).appetite === appetite && deriveEasyGain(seed) === easy) return seed;
  }
  throw new Error('seed not found');
}

function petWith(options: {
  seed?: string;
  body?: Partial<PetBody>;
  hunger?: number;
  isCarePaused?: boolean;
} = {}): PetState {
  const base = makeHealthPet({
    lastSimulatedAt: T0,
    needs: { hunger: options.hunger ?? 90, hydration: 90, mood: 60 },
    isCarePaused: options.isCarePaused ?? false,
  });
  return {
    ...base,
    genetics: { ...base.genetics, seed: options.seed ?? findSeed('normal', false) },
    body: { fatKcal: 0, level: 0, playDate: null, playCount: 0, ...options.body },
  };
}

function run(pet: PetState, command: GameCommand, context?: EconomyCommandContext) {
  return executeEconomyCommand(
    { pet, dailyLimits: createInitialDailyLimits(T0, TZ) },
    config.foodCatalog,
    command as Parameters<typeof executeEconomyCommand>[2],
    TZ,
    context,
  );
}
const feed = (pet: PetState) => run(pet, { type: 'FeedPet', timestamp: T0, itemId: 'free_basic_kibble' });
const play = (pet: PetState, timestamp = T0) => run(pet, { type: 'PlayWithPet', timestamp });

describe('大卡公式', () => {
  it('乾糧、主食罐、零食依各自的份量與其他成分計算；飲水為 0', () => {
    const nutrition = { crudeProteinPercent: 28, crudeFatPercent: 12, moisturePercent: 10 };
    // 碳水 40／47／45
    expect(servingKcal('kibble', nutrition)).toBeCloseTo(((98 + 102 + 40 * 3.5) * 20) / 100, 9);
    expect(servingKcal('wet_food', nutrition)).toBeCloseTo(((98 + 102 + 47 * 3.5) * 80) / 100, 9);
    expect(servingKcal('treat', nutrition)).toBeCloseTo(((98 + 102 + 45 * 3.5) * 3) / 100, 9);
    expect(servingKcal('water', nutrition)).toBe(0);
  });

  it('碳水不低於 0', () => {
    expect(servingKcal('treat', { crudeProteinPercent: 82, crudeFatPercent: 8, moisturePercent: 5 })).toBeCloseTo(10.65, 9);
  });

  it('標準日需與正式目錄的免費乾糧一致', () => {
    const { crudeProteinPercent, crudeFatPercent, moisturePercent } = kibble.vendorInfo.nutrition;
    expect({ crudeProteinPercent, crudeFatPercent, moisturePercent }).toEqual(REFERENCE_KIBBLE_NUTRITION);
    expect(kibble.gameBalance.gameEffect.hunger).toBe(25);
    expect(servingKcal('kibble', kibble.vendorInfo.nutrition)).toBeCloseTo(68, 9);
    expect(STANDARD_DAILY_KCAL).toBeCloseTo((73.6 / 25) * 68, 9);
  });
});

describe('體質抽籤', () => {
  const seeds = Array.from({ length: 4000 }, (_, i) => `physique-${i}`);

  it('以獨立序列抽 1 次，r < 0.25 為易胖；同 seed 結果固定', () => {
    for (const seed of seeds.slice(0, 200)) {
      const expected = nextRandom(createSeededRandom(`${seed}:physique:v1`)) < 0.25;
      expect(deriveEasyGain(seed)).toBe(expected);
      expect(deriveEasyGain(seed)).toBe(expected);
    }
    const ratio = seeds.filter(deriveEasyGain).length / seeds.length;
    expect(ratio).toBeGreaterThan(0.22);
    expect(ratio).toBeLessThan(0.28);
  });

  it('空 seed 拒絕', () => {
    expect(() => deriveEasyGain('')).toThrow();
  });
});

describe('升降級與遲滯', () => {
  it.each([
    [0, 5999.99, 0],
    [0, 6000, 1],
    [0, 11999.99, 1],
    [0, 12000, 2],
    [1, 4500, 1],
    [1, 4499.99, 0],
    [1, 12000, 2],
    [2, 10500, 2],
    [2, 10499.99, 1],
    [2, 4500, 1],
    [2, 4499.99, 0],
    [0, 10500, 1],
    [0, 4500, 0],
  ] as const)('level %i、fatKcal %f 得 %i', (level, fatKcal, expected) => {
    expect(bodyLevelFor(level, fatKcal)).toBe(expected);
  });

  it('0 一次跨到 2 只發 1 筆事件，且視為已到 1（降級走 2 的門檻）', () => {
    const before = petWith();
    const after = addFoodKcal(before, kibble, 30);
    expect(bodyOf(after)).toMatchObject({ level: 2 });
    expect(bodyLevelEvents(before, after, T0)).toEqual([{ type: 'BodyLevelChanged', timestamp: T0, from: 0, to: 2 }]);
    expect(bodyLevelFor(bodyOf(after).level, 10000)).toBe(1);
  });

  it('fatKcal 限制在 0～15000', () => {
    expect(bodyOf(addFoodKcal(petWith(), kibble, 1000)).fatKcal).toBe(15000);
    expect(bodyOf(play(petWith({ body: { fatKcal: 10 } })).state.pet).fatKcal).toBe(0);
  });
});

describe('吃', () => {
  it.each([
    ['normal', 1],
    ['low', 1],
    ['high', 1.1],
  ] as const)('FeedPet 吃飽了仍計整份熱量（食量 %s 係數 %f）', (appetite, factor) => {
    const pet = petWith({ seed: findSeed(appetite, false), hunger: 100 });
    expect(bodyOf(feed(pet).state.pet).fatKcal).toBeCloseTo(68 * factor * 8, 9);
  });

  it('升級事件插在 CommandExecuted 之前', () => {
    const { events, state } = feed(petWith({ body: { fatKcal: 5900 } }));
    expect(bodyOf(state.pet).level).toBe(1);
    expect(events.filter((e) => e.type === 'BodyLevelChanged')).toHaveLength(1);
    expect(events.at(-2)).toEqual({ type: 'BodyLevelChanged', timestamp: T0, from: 0, to: 1 });
    expect(events.at(-1)?.type).toBe('CommandExecuted');
  });

  it('自己吃的比例＝實際增加的飽食 ÷ 標示效果', () => {
    const needs = { hunger: 90, hydration: 90, mood: 60 };
    expect(eatenPortion(needs, { ...needs, hunger: 100 }, kibble)).toBeCloseTo(0.4, 9);
    expect(eatenPortion(needs, needs, kibble)).toBe(0);
  });

  it('FillBowl 當下吃的部分依實際增加的飽食計熱量', () => {
    const before = petWith({ hunger: 60 });
    const { state } = run(before, { type: 'FillBowl', timestamp: T0, bowl: 'food', itemId: 'free_basic_kibble' });
    const gained = state.pet.needs.hunger - 60;
    expect(gained).toBeGreaterThan(0);
    expect(bodyOf(state.pet).fatKcal).toBeCloseTo((68 * gained * 8) / 25, 9);
  });

  it('飲水不計熱量', () => {
    const { state } = run(petWith({ hunger: 50 }), { type: 'DrinkWater', timestamp: T0 });
    expect(bodyOf(state.pet).fatKcal).toBe(0);
  });
});

describe('消耗', () => {
  it.each([
    [false, 1],
    [true, 0.88],
  ] as const)('每日消耗 標準日需×8（易胖 %s 係數 %f）；沒有商品目錄也能推進', (easy, factor) => {
    const pet = petWith({ seed: findSeed('normal', easy), body: { fatKcal: 5000 } });
    const next = advancePetStateTo(pet, T0 + DAY, TZ).pet;
    expect(bodyOf(next).fatKcal).toBeCloseTo(5000 - STANDARD_DAILY_KCAL * factor * 8, 6);
  });

  it('不低於 0', () => {
    const next = advancePetStateTo(petWith({ body: { fatKcal: 100 } }), T0 + 3 * DAY, TZ).pet;
    expect(bodyOf(next).fatKcal).toBe(0);
  });
});

describe('陪玩', () => {
  it('每個本地日期最多扣 5 次，換日重新計', () => {
    let pet = petWith({ body: { fatKcal: 5000 } });
    for (let i = 0; i < 7; i += 1) pet = play(pet).state.pet;
    expect(bodyOf(pet)).toMatchObject({ playDate: '2026-12-01', playCount: 5 });
    expect(bodyOf(pet).fatKcal).toBeCloseTo(5000 - 5 * PLAY_BURN, 6);
    // 本地 12-02 00:00
    pet = play(pet, T0 + 12 * HOUR).state.pet;
    expect(bodyOf(pet)).toMatchObject({ playDate: '2026-12-02', playCount: 1 });
    expect(bodyOf(pet).fatKcal).toBeCloseTo(5000 - 6 * PLAY_BURN, 6);
  });

  it('換日依本地日期判定', () => {
    const played = applyPlay(petWith({ body: { fatKcal: 5000, playDate: '2026-12-02', playCount: 4 } }), '2026-12-02');
    expect(bodyOf(played).playCount).toBe(5);
    expect(applyPlay(played, '2026-12-02')).toBe(played);
  });

  it('日期倒退沿用原計次', () => {
    const pet = petWith({ body: { fatKcal: 5000, playDate: '2026-12-02', playCount: 5 } });
    expect(applyPlay(pet, '2026-12-01')).toBe(pet);
  });

  it('冷卻中未生效的陪玩不計', () => {
    const pet = petWith({ body: { fatKcal: 5000 } });
    expect(bodyOf(run(pet, { type: 'PlayWithPet', timestamp: T0 }, { inNegativeCooldown: true }).state.pet)).toEqual(pet.body);
  });
});

describe('Care Pause 凍結', () => {
  const paused = petWith({ isCarePaused: true, hunger: 40, body: { fatKcal: 5000 } });

  it('時間推進不消耗', () => {
    expect(advancePetStateTo(paused, T0 + 7 * DAY, TZ).pet.body).toEqual(paused.body);
  });

  it.each([
    ['FeedPet', { type: 'FeedPet', timestamp: T0, itemId: 'free_basic_kibble' }],
    ['PlayWithPet', { type: 'PlayWithPet', timestamp: T0 }],
    ['FillBowl', { type: 'FillBowl', timestamp: T0, bowl: 'food', itemId: 'free_basic_kibble' }],
  ] as const)('%s 不計入體型', (_name, command) => {
    expect(run(paused, command).state.pet.body).toEqual(paused.body);
  });
});

describe('不影響其他數值', () => {
  const strip = (pet: PetState) => ({ ...pet, body: undefined });

  it('體型不同的兩隻貓，推進與指令後其他欄位完全相同', () => {
    const lean = petWith({ hunger: 50 });
    const heavy = petWith({ hunger: 50, body: { fatKcal: 14000, level: 2 } });
    const advance = (pet: PetState) => advancePetStateTo(pet, T0 + 5 * DAY, TZ, { foodCatalog: config.foodCatalog.items }).pet;
    expect(strip(advance(heavy))).toEqual(strip(advance(lean)));
    for (const act of [feed, play]) {
      const [a, b] = [act(heavy), act(lean)];
      expect(strip(a.state.pet)).toEqual(strip(b.state.pet));
      expect(a.state.dailyLimits).toEqual(b.state.dailyLimits);
    }
  });
});
