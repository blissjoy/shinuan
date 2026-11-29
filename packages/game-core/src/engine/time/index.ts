/**
 * TimeEngine 模組（SHINUAN-S2-01；SPEC-02 設計 §1～§3）。
 *
 * 注意：本地日期字串複用 `../adoption-session` 既有之 `toLocalDateString`，此處不重複匯出同名符號。
 */
export * from './constants';
export * from './threshold-crossing';
export {
  MAX_ABS_TIMEZONE_OFFSET_MINUTES,
  findNextClockBoundaryMs,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getLocalTimeOfDayMs,
  getPeriodFactor,
} from './local-time';
export * from './time-engine';
