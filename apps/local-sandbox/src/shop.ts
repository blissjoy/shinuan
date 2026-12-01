/**
 * Sandbox Tab 3「原生廣告商店與背包」記憶體內工作階段（SHINUAN-S3-01；SPEC-03 設計 §1 Tab 3 欄；PO 決策 S3-01 §3 #3）。
 *
 * - 與 Tab 1（領養）、Tab 2（照護，`coins: 0`）完全隔離：獨立 `shopSession`、開局 200 積分、獨立虛擬時鐘與 `dailyLimits`。
 * - 所有積分發放、上限、防重、跨日重置、購買扣款、背包消耗、Clamp、軟下架判定與 P1-4 即時重評一律呼叫
 *   `@shinuan/game-core`；S4-02 Q4-A 起 7 種經濟／照護 `GameCommand` 與時間推進統一經由 `GameEngine`
 *   （`dispatch`／`advanceTo`，與 `apps/local-cli` 共驅同一引擎），商店清單沿用 `listShopItems`；
 *   本檔只負責 Sandbox 虛擬時鐘（快轉／回撥／跳至 23:59）、指令組裝與顯示用資料整形。
 */
import {
  FOOD_CATEGORIES,
  type FoodCatalogItem,
  type FoodCategory,
  type GameEvent,
  type ItemId,
  type ValidatedGameConfig,
} from '@shinuan/contracts';
import {
  ECONOMY_CONSTANTS,
  TIME_ENGINE_CONSTANTS,
  createInitialDailyLimits,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getLocalTimeOfDayMs,
  listShopItems,
  type EconomyCommand,
  type GameEngine,
} from '@shinuan/game-core';
import type { GameState } from '@shinuan/contracts';
import { createCarePet } from './care';
import { buildSandboxGameState, createSandboxEngine } from './engine';

/** 快轉按鈕白名單（分鐘）：+2m（23:59 -> 00:01 驗收）／+15m／+1h／+6h／+24h。 */
export const SHOP_FAST_FORWARD_MINUTES = Object.freeze([2, 15, 60, 360, 1440] as const);
export type ShopFastForwardMinutes = (typeof SHOP_FAST_FORWARD_MINUTES)[number];
/** 時鐘回撥測試：預設回撥 60 分鐘，上限 1440 分鐘。 */
export const SHOP_ROLLBACK_DEFAULT_MINUTES = 60;
export const SHOP_ROLLBACK_MAX_MINUTES = 1440;
export const SHOP_PET_ID = 'sandbox-shop-pet';
export const SHOP_MAX_EVENT_LOG = 20;
/** Tab 3 GameEngine 行為仲裁固定種子（確定性亂數；重置／重載時重建）。 */
export const SHOP_RNG_SEED = 'sandbox-shop';
export const SHOP_INTERACTION_KINDS = Object.freeze(['pet', 'play'] as const);
export type ShopInteractionKind = (typeof SHOP_INTERACTION_KINDS)[number];

const { MS_PER_MINUTE, MS_PER_HOUR, MS_PER_DAY } = TIME_ENGINE_CONSTANTS;

/** 最近一次指令結果（由 game-core 事件原樣判讀）。 */
export interface ShopCommandOutcome {
  readonly commandType: EconomyCommand['type'];
  readonly status: 'executed' | 'rejected';
  readonly reason: string | null;
}

export interface ShopSession {
  /** Sandbox 虛擬時鐘（UTC ms）。 */
  readonly clockMs: number;
  /** 本工作階段專屬 GameEngine（S4-02 Q4-A）。 */
  readonly engine: GameEngine;
  /** 目前完整狀態（取自 `engine.getState()` 之快照）。 */
  readonly state: GameState;
  readonly lastEvents: readonly GameEvent[];
  readonly lastOutcome: ShopCommandOutcome | null;
}

export function createShopSession(config: ValidatedGameConfig, nowMs: number, timezoneOffsetMinutes: number): ShopSession {
  const pet = {
    ...createCarePet(config, nowMs),
    id: SHOP_PET_ID,
    name: '商店測試貓',
    coins: ECONOMY_CONSTANTS.INITIAL_COINS,
  };
  return shopSessionFromState(config, buildSandboxGameState(pet, createInitialDailyLimits(nowMs, timezoneOffsetMinutes)), nowMs, timezoneOffsetMinutes);
}

/** 以完整狀態建立 Tab 3 工作階段（開局或存檔重載；GameEngine 以安全初始態於 `pet.lastSimulatedAt` 仲裁）。 */
export function shopSessionFromState(
  config: ValidatedGameConfig,
  state: GameState,
  clockMs: number,
  timezoneOffsetMinutes: number,
): ShopSession {
  const engine = createSandboxEngine(config, state, clockMs, timezoneOffsetMinutes, SHOP_RNG_SEED);
  return { clockMs, engine, state: engine.getState(), lastEvents: [], lastOutcome: null };
}

/** 將虛擬時鐘移至 `clockMs` 並由 GameEngine 推進時間（含 D-B01 跨日日結；回撥由 game-core 判定並發事件）。 */
export function moveShopClock(session: ShopSession, clockMs: number, _timezoneOffsetMinutes: number): ShopSession {
  const result = session.engine.advanceTo(clockMs);
  return { clockMs, engine: session.engine, state: result.state, lastEvents: result.events.slice(-SHOP_MAX_EVENT_LOG), lastOutcome: null };
}

export function fastForwardShop(session: ShopSession, minutes: ShopFastForwardMinutes, timezoneOffsetMinutes: number): ShopSession {
  return moveShopClock(session, session.clockMs + minutes * MS_PER_MINUTE, timezoneOffsetMinutes);
}

export function rollbackShopClock(session: ShopSession, minutes: number, timezoneOffsetMinutes: number): ShopSession {
  return moveShopClock(session, session.clockMs - minutes * MS_PER_MINUTE, timezoneOffsetMinutes);
}

/** 快轉至下一個本地 23:59（本地日起點由 game-core 計算；僅為 Sandbox 測試工具）。 */
export function jumpShopToBeforeMidnight(session: ShopSession, timezoneOffsetMinutes: number): ShopSession {
  let target = getLocalDayStartUtcMs(session.clockMs, timezoneOffsetMinutes) + MS_PER_DAY - MS_PER_MINUTE;
  if (target <= session.clockMs) target += MS_PER_DAY;
  return moveShopClock(session, target, timezoneOffsetMinutes);
}

/**
 * 於虛擬時鐘時間點執行一筆經濟指令：經由 GameEngine `dispatch`（先推進至指令時間點與 D-B01 跨日結算 ➔ 指令結算 ➔
 * 記憶與人格 ➔ P1-4 ➔ 行為仲裁；PRD §8.C.1、SPEC-04 設計 §3）。
 */
export function runShopCommand(
  session: ShopSession,
  _config: ValidatedGameConfig,
  command: EconomyCommand,
  _timezoneOffsetMinutes: number,
): ShopSession {
  const result = session.engine.dispatch(command);
  const outcome = result.outcomes[0];
  return {
    clockMs: session.clockMs,
    engine: session.engine,
    state: result.state,
    lastEvents: result.events.slice(-SHOP_MAX_EVENT_LOG),
    lastOutcome: {
      commandType: command.type,
      status: outcome?.status === 'rejected' ? 'rejected' : 'executed',
      reason: outcome?.status === 'rejected' ? outcome.reason : null,
    },
  };
}

/** 指令組裝（時間點固定為虛擬時鐘）。 */
export const shopCommands = {
  checkIn: (clockMs: number): EconomyCommand => ({ type: 'ClaimDailyCheckIn', timestamp: clockMs }),
  openShop: (clockMs: number): EconomyCommand => ({ type: 'OpenShop', timestamp: clockMs }),
  inspect: (clockMs: number, itemId: ItemId, dwellMs: number): EconomyCommand => ({
    type: 'InspectProduct',
    timestamp: clockMs,
    itemId,
    dwellMs,
  }),
  buy: (clockMs: number, itemId: ItemId, quantity: number | undefined): EconomyCommand =>
    quantity === undefined ? { type: 'BuyItem', timestamp: clockMs, itemId } : { type: 'BuyItem', timestamp: clockMs, itemId, quantity },
  feed: (clockMs: number, itemId: ItemId): EconomyCommand => ({ type: 'FeedPet', timestamp: clockMs, itemId }),
  drink: (clockMs: number, itemId: ItemId | undefined): EconomyCommand =>
    itemId === undefined ? { type: 'DrinkWater', timestamp: clockMs } : { type: 'DrinkWater', timestamp: clockMs, itemId },
  interact: (clockMs: number, kind: ShopInteractionKind): EconomyCommand => ({
    type: kind === 'pet' ? 'PetCat' : 'PlayWithPet',
    timestamp: clockMs,
  }),
} as const;

export function isFoodCategory(value: unknown): value is FoodCategory {
  return typeof value === 'string' && (FOOD_CATEGORIES as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// 顯示用資料整形（不含任何規則判定）
// ---------------------------------------------------------------------------

const CATEGORY_LABELS: Readonly<Record<FoodCategory, string>> = Object.freeze({
  water: '飲水',
  kibble: '乾糧',
  wet_food: '主食罐',
  treat: '零食',
});

const PRODUCT_TYPE_LABELS = Object.freeze({ regular: '一般商品', sponsored: '品牌合作', free: '免費基礎品' } as const);
const DATA_TYPE_LABELS = Object.freeze({ mock: '測試商品（模擬資料）', real: '真實商品資料' } as const);

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function describeLocal(utcMs: number, timezoneOffsetMinutes: number) {
  const tod = Math.floor(getLocalTimeOfDayMs(utcMs, timezoneOffsetMinutes));
  return {
    date: getLocalDateForTimeEngine(utcMs, timezoneOffsetMinutes),
    time: `${pad2(Math.floor(tod / MS_PER_HOUR))}:${pad2(Math.floor((tod % MS_PER_HOUR) / MS_PER_MINUTE))}:${pad2(Math.floor((tod % MS_PER_MINUTE) / 1000))}`,
  };
}

function describeItem(item: FoodCatalogItem) {
  const { vendorInfo, gameBalance } = item;
  return {
    itemId: item.itemId,
    name: vendorInfo.name,
    category: gameBalance.category,
    categoryLabel: CATEGORY_LABELS[gameBalance.category],
    price: gameBalance.price,
    status: gameBalance.status,
    productType: vendorInfo.productType,
    dataType: vendorInfo.dataType,
    labels: [PRODUCT_TYPE_LABELS[vendorInfo.productType], DATA_TYPE_LABELS[vendorInfo.dataType]],
    gameEffect: gameBalance.gameEffect,
    nutrition: vendorInfo.nutrition,
    ingredients: vendorInfo.ingredients,
    sourceName: vendorInfo.sourceName,
    disclaimer: vendorInfo.disclaimer,
    useAction: gameBalance.category === 'water' ? 'drink' : 'feed',
  };
}

export function describeShopSession(
  session: ShopSession,
  config: ValidatedGameConfig,
  timezoneOffsetMinutes: number,
  category?: FoodCategory,
) {
  const { pet, dailyLimits } = session.state;
  const items = config.foodCatalog.items;
  const shopItems = listShopItems(config.foodCatalog, category).map((item) => ({
    ...describeItem(item),
    exploredToday: dailyLimits.exploredProductIds.includes(item.itemId),
  }));
  // 背包免費基礎品：僅列 game-core `listShopItems` 判定為上架（active）之免費品（不套分類篩選）；
  // 非 active 免費品於 game-core 無法 FeedPet／DrinkWater，故不列入可用清單（PR #58 外部審查意見 2）。
  const freeItems = listShopItems(config.foodCatalog)
    .filter((item) => item.vendorInfo.productType === 'free')
    .map((item) => ({ ...describeItem(item), count: null }));
  const ownedItems = Object.keys(pet.inventory).map((itemId) => {
    const item = items.find((i) => i.itemId === itemId);
    const count = pet.inventory[itemId] ?? 0;
    return item === undefined
      ? { itemId, name: itemId, category: null, categoryLabel: '未知商品', status: 'unknown', labels: [], useAction: 'feed', count }
      : { ...describeItem(item), count };
  });
  return {
    clockMs: session.clockMs,
    timezoneOffsetMinutes,
    clock: describeLocal(session.clockMs, timezoneOffsetMinutes),
    clockBehindLastSimulated: session.clockMs < pet.lastSimulatedAt,
    pet: {
      id: pet.id,
      name: pet.name,
      coins: pet.coins,
      needs: pet.needs,
      health: pet.health,
      recoveryState: pet.recoveryState,
      lastSimulatedAt: pet.lastSimulatedAt,
      lastSimulatedLocal: describeLocal(pet.lastSimulatedAt, timezoneOffsetMinutes),
    },
    dailyLimits,
    economy: {
      inspectMinDwellMs: ECONOMY_CONSTANTS.INSPECT_PRODUCT_MIN_DWELL_MS,
      dailyExplorationCoinCap: ECONOMY_CONSTANTS.DAILY_EXPLORATION_COIN_CAP,
      dailyInteractionCoinCap: ECONOMY_CONSTANTS.DAILY_INTERACTION_COIN_CAP,
    },
    categoryFilter: category ?? null,
    categories: FOOD_CATEGORIES.map((id) => ({ id, label: CATEGORY_LABELS[id] })),
    shopItems,
    backpack: { freeItems, ownedItems },
    lastEvents: session.lastEvents,
    lastOutcome: session.lastOutcome,
    fastForwardMinutes: SHOP_FAST_FORWARD_MINUTES,
  };
}
