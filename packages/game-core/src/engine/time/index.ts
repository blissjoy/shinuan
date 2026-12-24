/**
 * TimeEngine 模組（SHINUAN-S2-01 基礎推進；SHINUAN-S2-02 精確交點切割、MoodHealthPenalty、RecoveryState、CarePause；SPEC-02 設計 §1～§4）。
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
export {
  computeEffectiveMoodHealthRate,
  computeLowMoodSegment,
  computeStarvationHealthRate,
  type LowMoodSegment,
} from './health-penalty';
export { evaluateRecoveryState, type EvaluateRecoveryStateResult } from './recovery-state';
export {
  BOWL_NOT_COUNTED,
  bowlCountedAt,
  settleBowlsAt,
  toPetSelfFedEvents,
  type BowlCountedFlags,
  type SettleBowlsResult,
} from './bowl-settlement';
export { toggleCarePause, type ToggleCarePauseResult } from './care-pause';
