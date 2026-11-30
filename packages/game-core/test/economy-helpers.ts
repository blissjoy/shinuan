/**
 * EconomyEngine 測試共用 Fixture（SHINUAN-S3-01）。
 *
 * - `makeEconomyState`：以 S2-02 `makeHealthPet` 建立完整 `PetState`（開局 200 積分），搭配 `createInitialDailyLimits`。
 * - `ECONOMY_TEST_CATALOG`：Phase A 內建 8 款商品＋測試用軟下架（discontinued）／待審（pending_review）付費品各 1 款。
 * 時間一律以固定 UTC 時間戳注入，零主機時鐘依賴。
 */
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import type { DailyLimits, FoodCatalogConfig, FoodCatalogItem, ItemId, PetState } from '@shinuan/contracts';
import { ECONOMY_CONSTANTS, createInitialDailyLimits, type EconomyState } from '../src/index';
import { makeHealthPet, type HealthPetOverrides } from './health-helpers';

export const TZ_TAIPEI = 480;

const BUILT_IN_ITEMS = BUILT_IN_DEFAULT_CONFIG.foodCatalog.items;

function builtIn(itemId: ItemId): FoodCatalogItem {
  const item = BUILT_IN_ITEMS.find((i) => i.itemId === itemId);
  if (item === undefined) throw new Error(`missing built-in item ${itemId}`);
  return item;
}

/** 以既有商品複製出不同 itemId／status 之測試商品（遊戲效果與價格沿用原商品）。 */
export function variantItem(baseId: ItemId, itemId: ItemId, status: FoodCatalogItem['gameBalance']['status']): FoodCatalogItem {
  const base = builtIn(baseId);
  return Object.freeze({ ...base, itemId, gameBalance: Object.freeze({ ...base.gameBalance, status }) });
}

/** 軟下架付費罐頭（沿用 shop_chicken_can：60 積分、+25/+20/+5）。 */
export const DISCONTINUED_ITEM_ID = 'test_discontinued_can';
/** 待審付費零食（沿用 shop_freeze_dried）。 */
export const PENDING_ITEM_ID = 'test_pending_treat';

export const ECONOMY_TEST_CATALOG: FoodCatalogConfig = Object.freeze({
  version: 'economy-test',
  items: Object.freeze([
    ...BUILT_IN_ITEMS,
    variantItem('shop_chicken_can', DISCONTINUED_ITEM_ID, 'discontinued'),
    variantItem('shop_freeze_dried', PENDING_ITEM_ID, 'pending_review'),
  ]),
});

export interface EconomyStateOverrides extends HealthPetOverrides {
  readonly coins?: number;
  readonly inventory?: Readonly<Record<ItemId, number>>;
  readonly dailyLimits?: Partial<DailyLimits>;
  readonly tz?: number;
}

export function makeEconomyState(overrides: EconomyStateOverrides): EconomyState {
  const base = makeHealthPet(overrides);
  const pet: PetState = Object.freeze({
    ...base,
    coins: overrides.coins ?? ECONOMY_CONSTANTS.INITIAL_COINS,
    inventory: Object.freeze({ ...(overrides.inventory ?? {}) }),
  });
  const dailyLimits: DailyLimits = Object.freeze({
    ...createInitialDailyLimits(overrides.lastSimulatedAt, overrides.tz ?? TZ_TAIPEI),
    ...overrides.dailyLimits,
  });
  return Object.freeze({ pet, dailyLimits });
}

/** 依事件類型篩選。 */
export function eventsOfType<T extends { readonly type: string }>(events: readonly T[], type: string): T[] {
  return events.filter((e) => e.type === type);
}
