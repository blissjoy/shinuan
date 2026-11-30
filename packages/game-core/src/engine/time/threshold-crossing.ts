/**
 * 右極限（`t_start + 0⁺`）門檻比較與 Signed Rate Threshold Crossing 通用交點計算器
 * （Master PRD v2.1.31 §8.C.1；SPEC-02 設計 §3.3；PO 決策 §4 Q1 = B）。
 *
 * S2-01 使用之門檻：`Hunger = 20, 0`、`Hydration = 20, 0`、`Mood = 0`（見 `S2_01_NEED_THRESHOLDS`）；
 * S2-02 可直接擴充門檻清單（`60`、`50`、`70`、`40`、`20`、Health、低心情計時、Boost 額度），不需修改本函式。
 */
import { TIME_ENGINE_CONSTANTS } from './constants';

const { VALUE_EPSILON, MS_PER_HOUR } = TIME_ENGINE_CONSTANTS;

/** 在 `t_start + 0⁺` 時，數值是否嚴格小於 threshold（含正好等於 threshold 且正在下降）。 */
export function isBelowRightLimit(value: number, threshold: number, ratePerHour: number): boolean {
  return value < threshold - VALUE_EPSILON || (Math.abs(value - threshold) <= VALUE_EPSILON && ratePerHour < 0);
}

/** 在 `t_start + 0⁺` 時，數值是否嚴格大於 threshold（含正好等於 threshold 且正在上升）。 */
export function isAboveRightLimit(value: number, threshold: number, ratePerHour: number): boolean {
  return value > threshold + VALUE_EPSILON || (Math.abs(value - threshold) <= VALUE_EPSILON && ratePerHour > 0);
}

/**
 * 帶正負號速率之門檻交點時間戳：`t_cross = t_start + ((threshold - value) / ratePerHour) * 3_600_000`。
 *
 * 回傳 `null` 之情形：速率為 0（或非有限數）、數值已在 `VALUE_EPSILON` 內等於門檻、數值遠離門檻（`deltaHours <= 0`）、
 * 或交點晚於 `tMax`。
 *
 * PO 決策 §4 Q1 = B：不再以 `TIME_EPSILON_MS` 排除近端交點。只要 `deltaHours > 0` 且 `tCross <= tMax` 即回傳 `tCross`；
 * 極大時間戳下 IEEE 754 ULP 吸收可能使回傳值 `<= tStart`，呼叫端須於當下將該數值貼齊精確門檻並重算斜率（不執行零時間區段）。
 */
export function computeSignedCrossingMs(
  tStart: number,
  tMax: number,
  currentValue: number,
  targetThreshold: number,
  ratePerHour: number,
): number | null {
  if (ratePerHour === 0 || !Number.isFinite(ratePerHour)) return null;
  if (Math.abs(currentValue - targetThreshold) <= VALUE_EPSILON) return null;
  const deltaHours = (targetThreshold - currentValue) / ratePerHour;
  if (!(deltaHours > 0)) return null; // 遠離門檻
  const tCross = tStart + deltaHours * MS_PER_HOUR;
  if (tCross <= tMax) return tCross;
  return null;
}

/** S2-01 需求門檻清單（保留供向下相容；S2-02 完整清單見 `TIME_ENGINE_THRESHOLDS`）。 */
export const S2_01_NEED_THRESHOLDS = Object.freeze({
  hunger: Object.freeze([TIME_ENGINE_CONSTANTS.LOW_NEED_THRESHOLD, 0] as const),
  hydration: Object.freeze([TIME_ENGINE_CONSTANTS.LOW_NEED_THRESHOLD, 0] as const),
  mood: Object.freeze([0] as const),
});

/** 參與精確交點切割之連續數值欄位（S2-02）。 */
export type TimeThresholdField =
  | 'hunger'
  | 'hydration'
  | 'mood'
  | 'health'
  | 'below40Hours'
  | 'below20Hours'
  | 'recoveryBoostAccumulatedHours';

export const TIME_THRESHOLD_FIELDS: readonly TimeThresholdField[] = Object.freeze([
  'hunger',
  'hydration',
  'mood',
  'health',
  'below40Hours',
  'below20Hours',
  'recoveryBoostAccumulatedHours',
] as const);

const C = TIME_ENGINE_CONSTANTS;

/**
 * S2-02 完整門檻清單（Master PRD v2.1.31 §8.C.1 交點第 2～4 項；SPEC-02 設計 §3.3 步驟 2）：
 * - `hunger`／`hydration`：`60, 50, 20, 0`；`mood`：`70, 40, 20, 0`
 * - `health`：`100, 40, 10`
 * - `below40Hours`：`72.0`；`below20Hours`：`48.0`；`recoveryBoostAccumulatedHours`：`2.0`
 */
export const TIME_ENGINE_THRESHOLDS: Readonly<Record<TimeThresholdField, readonly number[]>> = Object.freeze({
  hunger: Object.freeze([C.NATURAL_RECOVERY_NEED_THRESHOLD, C.BOOST_NEED_THRESHOLD, C.LOW_NEED_THRESHOLD, 0]),
  hydration: Object.freeze([C.NATURAL_RECOVERY_NEED_THRESHOLD, C.BOOST_NEED_THRESHOLD, C.LOW_NEED_THRESHOLD, 0]),
  mood: Object.freeze([C.MOOD_HIGH_RECOVERY_THRESHOLD, C.MOOD_LOW_40_THRESHOLD, C.MOOD_LOW_20_THRESHOLD, 0]),
  health: Object.freeze([C.HEALTH_MAX, C.HEALTH_MOOD_SAFE_FLOOR, C.HEALTH_MIN_FLOOR]),
  below40Hours: Object.freeze([C.LOW_MOOD_40_TRIGGER_HOURS]),
  below20Hours: Object.freeze([C.LOW_MOOD_20_TRIGGER_HOURS]),
  recoveryBoostAccumulatedHours: Object.freeze([C.RECOVERY_BOOST_MAX_HOURS]),
});

/** 若數值距任一門檻 `<= VALUE_EPSILON`，貼齊該精確門檻；否則原值回傳。 */
export function snapToThresholds(value: number, thresholds: readonly number[]): number {
  for (const threshold of thresholds) {
    if (Math.abs(value - threshold) <= VALUE_EPSILON) return threshold;
  }
  return value;
}
