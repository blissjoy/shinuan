/**
 * TC-BOWL-02 新鮮度與效果，以及放碗情形表逐格（Master PRD v2.1.35 §8.C.4 第 1～4 點）。
 * 另含 TC-BOWL-01 之純函式部分。預期值一律取自規格原文，不由程式結果反推。
 */
import { describe, expect, it } from 'vitest';
import type {
  BowlKind,
  BowlState,
  FeedingTraitLevel,
  FoodCatalogItem,
  FoodCategory,
  FoodGameEffect,
  PetState,
  ProductStatus,
} from '../../packages/contracts/src/index';
import {
  applyServing,
  bowlFreshness,
  deriveFeedingTraits,
  effectiveFeedingLevel,
  emptyBowl,
  feedingThresholds,
  freshHoursOf,
  isValidGameState,
  resolveFill,
  settleBowl,
} from '../../packages/game-core/src/index';
import { SAVE_T0, makeGameState } from '../../packages/game-core/test/save-helpers';

const HOUR = 3_600_000;
const NOW = SAVE_T0;

function item(
  itemId: string,
  category: FoodCategory,
  free: boolean,
  gameEffect: FoodGameEffect,
  status: ProductStatus = 'active',
): FoodCatalogItem {
  return {
    itemId,
    vendorInfo: { productType: free ? 'free' : 'regular', nutrition: { crudeProteinPercent: 28, crudeFatPercent: 12, moisturePercent: 10 } },
    gameBalance: { category, price: free ? 0 : 10, gameEffect, status },
  } as unknown as FoodCatalogItem;
}
const withStatus = (i: FoodCatalogItem, status: ProductStatus): FoodCatalogItem =>
  ({ ...i, gameBalance: { ...i.gameBalance, status } }) as FoodCatalogItem;

// 免費品：每份飽食／水分 25、心情 2（規格：30 → 55 → 80；全新心情 +4）
const FREE_KIBBLE = item('free_kibble', 'kibble', true, { hunger: 25, hydration: -5, mood: 2 });
const FREE_WATER = item('free_water', 'water', true, { hunger: 0, hydration: 25, mood: 2 });
const WET = item('wet_a', 'wet_food', false, { hunger: 30, hydration: 10, mood: 6 });
const KIBBLE_B = item('kibble_b', 'kibble', false, { hunger: 30, hydration: -5, mood: 4 });
const TREAT = item('treat_a', 'treat', false, { hunger: 5, hydration: 0, mood: 8 });

/** 指定新鮮度的碗。 */
const bowlAt = (i: FoodCatalogItem, servings: number, freshness: number): BowlState => ({
  itemId: i.itemId,
  servings,
  placedAt: NOW - (1 - freshness / 100) * (i.gameBalance.category === 'wet_food' ? 8 : 30) * HOUR,
});

function seedFor(kind: BowlKind, level: FeedingTraitLevel): string {
  for (let i = 0; i < 1000; i++) {
    const traits = deriveFeedingTraits(`bowl-${i}`);
    if ((kind === 'food' ? traits.appetite : traits.thirst) === level) return `bowl-${i}`;
  }
  throw new Error('seed not found');
}

function pet(kind: BowlKind, level: FeedingTraitLevel, value: number, bowl: BowlState | null, extra: Partial<PetState> = {}): PetState {
  const base = makeGameState().pet;
  return {
    ...base,
    genetics: { ...base.genetics, seed: seedFor(kind, level) },
    needs: { hunger: 50, hydration: 50, mood: 50, [kind === 'food' ? 'hunger' : 'hydration']: value },
    health: 100,
    recoveryState: 'NORMAL',
    foodBowl: kind === 'food' ? bowl : null,
    waterBowl: kind === 'water' ? bowl : null,
    selfFeedingStats: { meals: 0, drinks: 0 },
    ...extra,
  };
}

describe('TC-BOWL-02：新鮮度', () => {
  it.each([['kibble', 30], ['wet_food', 8], ['treat', 30], ['water', 30]] as const)('%s 保鮮 %i 小時', (category, hours) => {
    expect(freshHoursOf(category)).toBe(hours);
    const bowl = { itemId: 'x', servings: 1, placedAt: NOW };
    expect(bowlFreshness(bowl, category, NOW)).toBe(100);
    expect(bowlFreshness(bowl, category, NOW + (hours / 2) * HOUR)).toBeCloseTo(50, 9);
    expect(bowlFreshness(bowl, category, NOW + hours * HOUR)).toBe(0);
    expect(bowlFreshness(bowl, category, NOW + 10 * hours * HOUR)).toBe(0);
    expect(bowlFreshness(bowl, category, NOW - HOUR)).toBe(100);
  });
});

describe('TC-BOWL-02：每份效果', () => {
  const needs = { hunger: 40, hydration: 40, mood: 40 };
  // 正向係數：>= 70 為 1；50 為 0.5 + 20/80 = 0.75；30 為 0.5
  it.each([[100, 25, 4], [70, 25, 2.8], [50, 18.75, 2], [30, 12.5, 1.2]])(
    '新鮮度 %d：免費乾糧飽食 +%d、心情 +%d，負向水分照原值，扣 1 份',
    (freshness, hunger, mood) => {
      const after = applyServing(needs, FREE_KIBBLE.gameBalance.gameEffect, freshness);
      expect(after.hunger).toBeCloseTo(40 + hunger, 9);
      expect(after.mood).toBeCloseTo(40 + mood, 9);
      expect(after.hydration).toBe(35);

      const settled = settleBowl(pet('food', 'normal', 60, bowlAt(FREE_KIBBLE, 3, freshness)), 'food', FREE_KIBBLE, NOW, 'fill');
      // 新鮮度低時 1 份不足以達到停止門檻 85，會接著吃；這裡只看第 1 份的效果與扣除份數
      const first = settled.servings[0]!.needsAfter;
      expect(first.hunger).toBeCloseTo(60 + hunger, 9);
      expect(first.mood).toBeCloseTo(50 + mood, 9);
      expect(first.hydration).toBe(45);
      expect(settled.servings).toHaveLength(freshness >= 70 ? 1 : 2);
      expect(settled.pet.foodBowl?.servings).toBe(3 - settled.servings.length);
    },
  );

  it('正向水分同樣依新鮮度打折', () => {
    expect(applyServing(needs, WET.gameBalance.gameEffect, 50)).toEqual({ hunger: 62.5, hydration: 47.5, mood: 44 });
  });

  it('略低於 30：不吃、不扣份數、無效果；直接呼叫 applyServing 拋錯', () => {
    expect(() => applyServing(needs, FREE_KIBBLE.gameBalance.gameEffect, 29.99)).toThrow(RangeError);
    for (const mode of ['auto', 'fill'] as const) {
      const p = pet('food', 'high', 10, bowlAt(FREE_KIBBLE, 3, 29.99));
      const settled = settleBowl(p, 'food', FREE_KIBBLE, NOW, mode);
      expect(settled.servings).toEqual([]);
      expect(settled.pet).toBe(p);
    }
  });

  it('結果 Clamp 於 0～100', () => {
    expect(applyServing({ hunger: 90, hydration: 3, mood: 99 }, FREE_KIBBLE.gameBalance.gameEffect, 100)).toEqual({
      hunger: 100, hydration: 0, mood: 100,
    });
  });
});

describe('食性門檻與自己吃喝', () => {
  const LEVELS = [['low', 60, 80], ['normal', 70, 85], ['high', 75, 95]] as const;
  // 每份 +5，便於觀察精確停止點
  const SMALL_FOOD = item('small_food', 'kibble', false, { hunger: 5, hydration: 0, mood: 0 });
  const SMALL_WATER = item('small_water', 'water', false, { hunger: 0, hydration: 5, mood: 0 });

  for (const [level, start, stop] of LEVELS) {
    for (const [kind, small, key, stat] of [
      ['food', SMALL_FOOD, 'hunger', 'meals'],
      ['water', SMALL_WATER, 'hydration', 'drinks'],
    ] as const) {
      it(`${level}／${kind}：<= ${start} 開始，>= ${stop} 停止，統計只加 1`, () => {
        expect(feedingThresholds(level)).toEqual({ start, stop });
        const bowl = bowlAt(small, 20, 100); // 份數刻意超過容量，只為驗證停止點
        const settled = settleBowl(pet(kind, level, start, bowl), kind, small, NOW, 'auto');
        expect(settled.pet.needs[key]).toBe(stop);
        expect(settled.servings).toHaveLength((stop - start) / 5);
        expect(settled.pet.selfFeedingStats).toMatchObject({ meals: 0, drinks: 0, [stat]: 1 });

        expect(settleBowl(pet(kind, level, start + 5e-10, bowl), kind, small, NOW, 'auto').servings).not.toHaveLength(0);
        const above = pet(kind, level, start + 0.001, bowl);
        expect(settleBowl(above, kind, small, NOW, 'auto').pet).toBe(above);
      });
    }
  }

  it('停止門檻的浮點誤差在容差內視為已達', () => {
    const settled = settleBowl(pet('food', 'normal', 35 - 5e-10, bowlAt(FREE_KIBBLE, 3, 100)), 'food', FREE_KIBBLE, NOW, 'auto');
    expect(settled.servings).toHaveLength(2); // 35 → 60 → 85
  });

  it('碗空即停並設為 null；空碗不吃', () => {
    const settled = settleBowl(pet('food', 'high', 10, bowlAt(FREE_KIBBLE, 1, 100)), 'food', FREE_KIBBLE, NOW, 'auto');
    expect(settled.pet.foodBowl).toBeNull();
    expect(settled.pet.needs.hunger).toBe(35);
    expect(settleBowl(settled.pet, 'food', FREE_KIBBLE, NOW, 'auto').pet).toBe(settled.pet);
  });

  it('生病（救援狀態或 health <= 40）一律採 low', () => {
    for (const kind of ['food', 'water'] as const) {
      expect(effectiveFeedingLevel(pet(kind, 'high', 50, null), kind)).toBe('high');
      expect(effectiveFeedingLevel(pet(kind, 'high', 50, null, { health: 40.01 }), kind)).toBe('high');
      expect(effectiveFeedingLevel(pet(kind, 'high', 50, null, { health: 40 }), kind)).toBe('low');
      for (const recoveryState of ['CRITICAL', 'RECOVERY_BOOST', 'NATURAL_RECOVERY'] as const) {
        expect(effectiveFeedingLevel(pet(kind, 'high', 50, null, { recoveryState }), kind)).toBe('low');
      }
    }
  });

  it('缺少統計欄位視為 0；不修改輸入；商品與碗不符時拋錯', () => {
    const { selfFeedingStats: _omit, ...legacy } = pet('food', 'high', 30, bowlAt(FREE_KIBBLE, 3, 100));
    const before = JSON.stringify(legacy);
    expect(settleBowl(legacy, 'food', FREE_KIBBLE, NOW, 'auto').pet.selfFeedingStats).toMatchObject({ meals: 1, drinks: 0 });
    expect(JSON.stringify(legacy)).toBe(before);
    expect(() => settleBowl(legacy, 'food', KIBBLE_B, NOW, 'auto')).toThrow(RangeError);
  });
});

describe('放入當下的吃喝', () => {
  const fill = (level: FeedingTraitLevel, hunger: number, extra: Partial<PetState> = {}) =>
    settleBowl(pet('food', level, hunger, bowlAt(FREE_KIBBLE, 3, 100), extra), 'food', FREE_KIBBLE, NOW, 'fill');

  it('high、hunger 30：30 → 55 → 80 → 100 吃 3 份，meals +1', () => {
    const r = fill('high', 30);
    expect(r.servings.map((s) => s.needsAfter.hunger)).toEqual([55, 80, 100]);
    expect(r.pet.foodBowl).toBeNull();
    expect(r.pet.selfFeedingStats?.meals).toBe(1);
  });

  it('normal、hunger 35：吃 2 份至 85 即停，meals +1', () => {
    const r = fill('normal', 35);
    expect(r.servings.map((s) => s.needsAfter.hunger)).toEqual([60, 85]);
    expect(r.pet.foodBowl?.servings).toBe(1);
    expect(r.pet.selfFeedingStats?.meals).toBe(1);
  });

  it.each([['low', 60], ['normal', 70], ['high', 75]] as const)('%s：恰為開始門檻 %d 才吃，略高不吃', (level, start) => {
    expect(fill(level, start).servings).toHaveLength(1);
    expect(fill(level, start + 0.001).servings).toHaveLength(0);
  });

  it('生病：hunger 30 吃 2 份至 80；高於開始門檻仍連續吃到 80；80 以上不吃', () => {
    for (const extra of [{ recoveryState: 'CRITICAL' }, { health: 40 }] as const) {
      const r = fill('high', 30, extra);
      expect(r.servings.map((s) => s.needsAfter.hunger)).toEqual([55, 80]);
      expect(r.pet.foodBowl?.servings).toBe(1);
      expect(r.pet.selfFeedingStats?.meals).toBe(1);
      expect(fill('high', 50, extra).servings).toHaveLength(2);
      expect(fill('high', 79, extra).servings).toHaveLength(1); // 陪吃：高於 low 的開始門檻 60 也吃
      expect(fill('high', 80, extra).servings).toHaveLength(0);
    }
  });
});

describe('放碗情形表', () => {
  for (const [kind, free, other, capacity] of [
    ['food', FREE_KIBBLE, WET, 3],
    ['water', FREE_WATER, item('water_b', 'water', false, { hunger: 0, hydration: 30, mood: 4 }), 4],
  ] as const) {
    describe(`免費品（${kind}）`, () => {
      const full = { ok: true, bowl: { itemId: free.itemId, servings: capacity, placedAt: NOW }, consumesInventory: false };
      it.each([
        ['空碗', null],
        ['不同商品', bowlAt(other, 1, 100)],
        ['不同商品且已滿', bowlAt(other, capacity, 100)],
        ['同商品，不新鮮、未滿', bowlAt(free, 1, 29.99)],
        ['同商品，不新鮮、已滿', bowlAt(free, capacity, 29.99)],
        ['同商品，已滿，新鮮度 < 70', bowlAt(free, capacity, 69.99)],
        ['同商品，未滿', bowlAt(free, capacity - 1, 100)],
      ])('%s：補到全滿且不扣庫存', (_label, bowl) => {
        expect(resolveFill(kind, bowl, free, 0, NOW)).toEqual(full);
      });
      it.each([70, 100])('同商品，已滿，新鮮度 %d：不生效', (freshness) => {
        expect(resolveFill(kind, bowlAt(free, capacity, freshness), free, 0, NOW)).toEqual({ ok: false, reason: 'BOWL_ALREADY_FULL' });
      });
    });
  }

  describe('背包食物', () => {
    const one = { ok: true, bowl: { itemId: WET.itemId, servings: 1, placedAt: NOW }, consumesInventory: true };
    it.each([
      ['空碗', null],
      ['不同商品', bowlAt(KIBBLE_B, 1, 100)],
      ['不同商品且已滿', bowlAt(FREE_KIBBLE, 3, 100)],
      ['同商品，不新鮮、未滿', bowlAt(WET, 1, 29.99)],
      ['同商品，不新鮮、已滿', bowlAt(WET, 3, 29.99)],
    ])('%s：放入 1 份、扣 1 份庫存', (_label, bowl) => {
      expect(resolveFill('food', bowl, WET, 1, NOW)).toEqual(one);
    });
    it.each([30, 69.99, 100])('同商品，已滿，新鮮度 %d：不生效', (freshness) => {
      expect(resolveFill('food', bowlAt(WET, 3, freshness), WET, 1, NOW)).toEqual({ ok: false, reason: 'BOWL_ALREADY_FULL' });
    });
    it('同商品，未滿：加 1 份，placedAt 取份數加權平均，新鮮度剛好 30 仍可加入', () => {
      const old = { itemId: WET.itemId, servings: 2, placedAt: NOW - 3 * HOUR };
      expect(resolveFill('food', old, WET, 1, NOW)).toEqual({
        ok: true, bowl: { itemId: WET.itemId, servings: 3, placedAt: NOW - 2 * HOUR }, consumesInventory: true,
      });
      expect(old).toEqual({ itemId: WET.itemId, servings: 2, placedAt: NOW - 3 * HOUR });
      expect(resolveFill('food', bowlAt(WET, 1, 30), WET, 1, NOW)).toMatchObject({ ok: true, bowl: { servings: 2 } });
    });
    it('加權平均產生非整數 placedAt 時，存檔驗證仍接受', () => {
      const r = resolveFill('food', { itemId: WET.itemId, servings: 2, placedAt: NOW - 1000 }, WET, 1, NOW);
      if (!r.ok) throw new Error(r.reason);
      expect(Number.isInteger(r.bowl.placedAt)).toBe(false);
      const state = makeGameState();
      const withBowl = { ...state, pet: { ...state.pet, foodBowl: r.bowl } };
      expect(isValidGameState(withBowl)).toBe(true);
    });
  });

  it('類別、商品狀態、庫存依序檢查', () => {
    for (const i of [FREE_KIBBLE, WET, KIBBLE_B, TREAT]) {
      expect(resolveFill('food', null, i, 1, NOW).ok).toBe(true);
      expect(resolveFill('water', null, withStatus(i, 'pending_review'), 0, NOW)).toEqual({ ok: false, reason: 'INVALID_ITEM_CATEGORY' });
    }
    expect(resolveFill('food', null, FREE_WATER, 1, NOW)).toEqual({ ok: false, reason: 'INVALID_ITEM_CATEGORY' });
    expect(resolveFill('food', null, withStatus(WET, 'pending_review'), 0, NOW)).toEqual({ ok: false, reason: 'ITEM_NOT_AVAILABLE' });
    expect(resolveFill('food', null, withStatus(FREE_KIBBLE, 'discontinued'), 1, NOW)).toEqual({ ok: false, reason: 'ITEM_NOT_AVAILABLE' });
    expect(resolveFill('food', null, withStatus(WET, 'discontinued'), 1, NOW).ok).toBe(true);
    // 同商品已滿先於庫存判定（D-RP-14）；未滿、已不新鮮或不同商品仍須有庫存
    expect(resolveFill('food', bowlAt(WET, 3, 100), WET, 0, NOW)).toEqual({ ok: false, reason: 'BOWL_ALREADY_FULL' });
    expect(resolveFill('food', bowlAt(WET, 3, 30), WET, 0, NOW)).toEqual({ ok: false, reason: 'BOWL_ALREADY_FULL' });
    expect(resolveFill('food', bowlAt(WET, 3, 30), withStatus(WET, 'discontinued'), 0, NOW)).toEqual({ ok: false, reason: 'BOWL_ALREADY_FULL' });
    for (const bowl of [bowlAt(WET, 2, 100), bowlAt(WET, 3, 29), bowlAt(TREAT, 3, 100)]) {
      expect(resolveFill('food', bowl, WET, 0, NOW)).toEqual({ ok: false, reason: 'INSUFFICIENT_INVENTORY' });
    }
  });

  it('EmptyBowl：清空；空碗不生效', () => {
    expect(emptyBowl(bowlAt(WET, 2, 100))).toEqual({ ok: true, bowl: null });
    expect(emptyBowl(null)).toEqual({ ok: false, reason: 'BOWL_ALREADY_EMPTY' });
  });
});
