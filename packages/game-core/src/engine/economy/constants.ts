/**
 * EconomyEngine 常數契約與統一代碼（Master PRD v2.1.31 §8.C.3；SPEC-03 設計 §2.1；PO 決策 S3-01 §2、§3 #2）。
 *
 * 所有經濟數值一律引用本常數，嚴禁各模組自訂不同數值。
 */

/** SPEC-03 設計 §2.1 原文常數（嚴禁修改任何數值）。 */
export const ECONOMY_CONSTANTS = Object.freeze({
  INITIAL_COINS: 200,
  DAILY_CHECK_IN_COINS: 40,
  DAILY_CHECK_IN_MIN_COOLDOWN_MS: 20 * 3_600_000,
  OPEN_SHOP_COINS: 5,
  INSPECT_PRODUCT_COINS: 10,
  INSPECT_PRODUCT_MIN_DWELL_MS: 3_000,
  DAILY_EXPLORATION_COIN_CAP: 30,
  INTERACTION_COINS: 5,
  INTERACTION_MOOD_GAIN: 3,
  DAILY_INTERACTION_COIN_CAP: 25,
  DAILY_HIGH_HEALTH_COINS: 25,
  DAILY_HIGH_HEALTH_MIN_HEALTH: 90,
  DAILY_HIGH_HEALTH_MIN_MOOD: 80,
  DEFAULT_DRINK_WATER_ITEM_ID: 'free_fresh_water',
} as const);

export type EconomyConstants = typeof ECONOMY_CONSTANTS;

/** `CoinsChangedEvent.reason` 統一固定代碼（PO 決策 S3-01 §3 #2）。 */
export const ECONOMY_COIN_REASONS = Object.freeze({
  DAILY_CHECK_IN: 'DAILY_CHECK_IN',
  OPEN_SHOP: 'OPEN_SHOP',
  INSPECT_PRODUCT: 'INSPECT_PRODUCT',
  INTERACTION: 'INTERACTION',
  BUY_ITEM: 'BUY_ITEM',
  DAILY_HIGH_HEALTH_REWARD: 'DAILY_HIGH_HEALTH_REWARD',
} as const);

export type EconomyCoinReason = (typeof ECONOMY_COIN_REASONS)[keyof typeof ECONOMY_COIN_REASONS];

/** `CommandRejectedEvent.reason` 統一固定代碼（PO 決策 S3-01 §3 #1、#2；回撥一律 `CLOCK_OR_DATE_ROLLBACK`）。 */
export const ECONOMY_REJECTION_REASONS = Object.freeze({
  CLOCK_OR_DATE_ROLLBACK: 'CLOCK_OR_DATE_ROLLBACK',
  DAILY_CHECK_IN_ALREADY_CLAIMED: 'DAILY_CHECK_IN_ALREADY_CLAIMED',
  DAILY_CHECK_IN_COOLDOWN: 'DAILY_CHECK_IN_COOLDOWN',
  FREE_ITEM_NO_PURCHASE_REQUIRED: 'FREE_ITEM_NO_PURCHASE_REQUIRED',
  ITEM_NOT_FOUND: 'ITEM_NOT_FOUND',
  ITEM_NOT_AVAILABLE: 'ITEM_NOT_AVAILABLE',
  INVALID_QUANTITY: 'INVALID_QUANTITY',
  INSUFFICIENT_COINS: 'INSUFFICIENT_COINS',
  INVALID_ITEM_CATEGORY: 'INVALID_ITEM_CATEGORY',
  INSUFFICIENT_INVENTORY: 'INSUFFICIENT_INVENTORY',
} as const);

export type EconomyRejectionReason = (typeof ECONOMY_REJECTION_REASONS)[keyof typeof ECONOMY_REJECTION_REASONS];

/** EconomyEngine 處理之 8 種指令（其餘 `PokePet`／`TriggerLanding`／`ToggleCarePause` 屬其他引擎）。 */
export const ECONOMY_COMMAND_TYPES = Object.freeze([
  'ClaimDailyCheckIn',
  'OpenShop',
  'InspectProduct',
  'PetCat',
  'PlayWithPet',
  'BuyItem',
  'FeedPet',
  'DrinkWater',
] as const);

export type EconomyCommandType = (typeof ECONOMY_COMMAND_TYPES)[number];
