/**
 * EconomyEngine 模組（SHINUAN-S3-01；SPEC-03 設計 §2；PO 決策 S3-01 §2、§3）。
 *
 * 本地日期與每日上限重置直接複用 `../adoption-session` 既有之 `toLocalDateString`／`syncDailyLimitsForDate`，此處不重複匯出。
 */
export * from './constants';
export * from './errors';
export {
  advanceEconomyTimeTo,
  evaluateDailyHighHealthReward,
  executeEconomyCommand,
  listShopItems,
  type EconomyCatalog,
  type EconomyCommand,
  type EconomyCommandContext,
  type EconomyResult,
  type EconomyState,
} from './economy-engine';
