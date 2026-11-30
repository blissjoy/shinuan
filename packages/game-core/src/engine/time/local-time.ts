/**
 * 注入時區本地時間換算、日夜係數與下一個固定時間邊界（Master PRD v2.1.31 §8.C.1；SPEC-02 設計 §3.1；派工包 §2.1 #1、#5）。
 *
 * - 一律以注入之 `timezoneOffsetMinutes` 換算：`localMs = utcMs + timezoneOffsetMinutes * 60_000`，
 *   並僅讀取 `Date.prototype.getUTC*` 欄位；零主機時區依賴。
 * - 本地日期字串直接複用 `adoption-session.ts` 既有之 `toLocalDateString`（不重複實作、不重複匯出）。
 * - 小數毫秒時間戳一律以 `Math.floor` 對齊本地日曆（`floor(utcMs) + offset*60_000 === floor(localMs)`，因偏移為整數毫秒），
 *   確保日夜判定、邊界搜尋與本地日期三者對同一時間點採相同日曆。
 * - 微秒邊界一致防呆（§2.1 #5）：`getPeriodFactor` 與 `findNextClockBoundaryMs` 皆以參考點 `utcMs + TIME_EPSILON_MS` 判定所在半開區間
 *   `[boundary_k, boundary_{k+1})`；距下一邊界 `<= TIME_EPSILON_MS` 時兩者一致視為已進入下一區間。
 */
import { toLocalDateString } from '../adoption-session';
import { TIME_ENGINE_CONSTANTS, type PeriodFactor } from './constants';
import { TimeEngineError } from './errors';

const {
  MS_PER_MINUTE,
  MS_PER_HOUR,
  MS_PER_DAY,
  TIME_EPSILON_MS,
  DAY_START_HOUR,
  NIGHT_START_HOUR,
  DAY_PERIOD_FACTOR,
  NIGHT_PERIOD_FACTOR,
} = TIME_ENGINE_CONSTANTS;

/** 時區偏移合理性上限（±1 日；與既有 adoption-session 防呆一致）。 */
export const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;
/** 支援之本地年份範圍（與既有 `toLocalDateString` 之 `YYYY-MM-DD` 範圍一致）。 */
const MIN_LOCAL_YEAR = 0;
const MAX_LOCAL_YEAR = 9999;

const DAY_START_MS = DAY_START_HOUR * MS_PER_HOUR;
const NIGHT_START_MS = NIGHT_START_HOUR * MS_PER_HOUR;

// ---------------------------------------------------------------------------
// 輸入檢核（Fail-Closed，拋 TimeEngineError）
// ---------------------------------------------------------------------------

export function assertFiniteTimestamp(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TimeEngineError('INVALID_TIMESTAMP', `${label} must be a finite number (Unix ms).`);
  }
}

export function assertTimezoneOffsetMinutes(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_ABS_TIMEZONE_OFFSET_MINUTES) {
    throw new TimeEngineError(
      'INVALID_TIMEZONE_OFFSET',
      `timezoneOffsetMinutes must be an integer within ±${MAX_ABS_TIMEZONE_OFFSET_MINUTES} (e.g. Taipei UTC+8 = 480).`,
    );
  }
}

/** 本地日曆年份須落於 0000～9999（超出範圍無法以 `YYYY-MM-DD` 表示，Fail-Closed）。 */
export function assertSupportedTimestamp(utcMs: number, timezoneOffsetMinutes: number, label: string): void {
  const local = new Date(Math.floor(utcMs) + timezoneOffsetMinutes * MS_PER_MINUTE);
  const year = local.getUTCFullYear();
  if (!Number.isInteger(year) || year < MIN_LOCAL_YEAR || year > MAX_LOCAL_YEAR) {
    throw new TimeEngineError('TIMESTAMP_OUT_OF_RANGE', `${label} is outside the supported local date range (0000-9999).`);
  }
}

function assertTimeInputs(utcMs: unknown, timezoneOffsetMinutes: unknown, label: string): asserts utcMs is number {
  assertFiniteTimestamp(utcMs, label);
  assertTimezoneOffsetMinutes(timezoneOffsetMinutes);
  assertSupportedTimestamp(utcMs, timezoneOffsetMinutes as number, label);
}

// ---------------------------------------------------------------------------
// 內部換算（呼叫端已完成檢核）
// ---------------------------------------------------------------------------

/** 本地日 `00:00:00.000` 對應之 UTC ms（整數）。 */
function localDayStartUtcMsUnchecked(utcMs: number, timezoneOffsetMinutes: number): number {
  const offsetMs = timezoneOffsetMinutes * MS_PER_MINUTE;
  const localFloor = Math.floor(utcMs) + offsetMs;
  const d = new Date(localFloor);
  const msIntoDay =
    d.getUTCHours() * MS_PER_HOUR + d.getUTCMinutes() * MS_PER_MINUTE + d.getUTCSeconds() * 1000 + d.getUTCMilliseconds();
  return localFloor - msIntoDay - offsetMs;
}

/** 本地當日已經過毫秒數（保留小數毫秒；範圍 `[0, 86_400_000)`）。 */
function localTimeOfDayMsUnchecked(utcMs: number, timezoneOffsetMinutes: number): number {
  return utcMs - localDayStartUtcMsUnchecked(utcMs, timezoneOffsetMinutes);
}

function periodFactorAtUnchecked(utcMs: number, timezoneOffsetMinutes: number): PeriodFactor {
  const tod = localTimeOfDayMsUnchecked(utcMs, timezoneOffsetMinutes);
  return tod >= DAY_START_MS && tod < NIGHT_START_MS ? DAY_PERIOD_FACTOR : NIGHT_PERIOD_FACTOR;
}

// ---------------------------------------------------------------------------
// 對外 API
// ---------------------------------------------------------------------------

/**
 * 日夜係數：本地 `07:00:00.000 <= t < 23:00:00.000` 為 `1.0`，其餘為 `0.3`。
 * 以 `utcMs + TIME_EPSILON_MS` 判定所在區間（§2.1 #5：距下一邊界 `<= 0.001ms` 視為已進入下一區間）。
 */
export function getPeriodFactor(utcMs: number, timezoneOffsetMinutes: number): PeriodFactor {
  assertTimeInputs(utcMs, timezoneOffsetMinutes, 'utcMs');
  return periodFactorAtUnchecked(utcMs + TIME_EPSILON_MS, timezoneOffsetMinutes);
}

/**
 * 下一個本地固定時間邊界（`00:00`／`07:00`／`23:00`）之 UTC ms：嚴格大於 `utcMs + TIME_EPSILON_MS` 之最近者。
 * 與 `getPeriodFactor` 採同一參考點，滿足 §2.1 #5 邊界一致。
 */
export function findNextClockBoundaryMs(utcMs: number, timezoneOffsetMinutes: number): number {
  assertTimeInputs(utcMs, timezoneOffsetMinutes, 'utcMs');
  const ref = utcMs + TIME_EPSILON_MS;
  const dayStart = localDayStartUtcMsUnchecked(ref, timezoneOffsetMinutes);
  const candidates = [dayStart + DAY_START_MS, dayStart + NIGHT_START_MS, dayStart + MS_PER_DAY];
  for (const candidate of candidates) {
    if (candidate > ref) return candidate;
  }
  // 理論上不可達（ref 必小於 dayStart + 24h）；保守 Fail-Closed。
  throw new TimeEngineError('TIMESTAMP_OUT_OF_RANGE', 'Unable to resolve the next local clock boundary.');
}

/** 本地日 `00:00:00.000` 對應之 UTC ms（供 `DayRolledOverEvent.timestamp`）。 */
export function getLocalDayStartUtcMs(utcMs: number, timezoneOffsetMinutes: number): number {
  assertTimeInputs(utcMs, timezoneOffsetMinutes, 'utcMs');
  return localDayStartUtcMsUnchecked(utcMs, timezoneOffsetMinutes);
}

/** 本地當日已經過毫秒數（保留小數毫秒；不套用 §2.1 #5 對齊，僅供顯示）。 */
export function getLocalTimeOfDayMs(utcMs: number, timezoneOffsetMinutes: number): number {
  assertTimeInputs(utcMs, timezoneOffsetMinutes, 'utcMs');
  return localTimeOfDayMsUnchecked(utcMs, timezoneOffsetMinutes);
}

/**
 * 本地日期 `YYYY-MM-DD`：先以 TimeEngineError 檢核，再複用既有 `toLocalDateString`（以 `Math.floor(utcMs)` 對齊小數毫秒）。
 */
export function getLocalDateForTimeEngine(utcMs: number, timezoneOffsetMinutes: number): string {
  assertTimeInputs(utcMs, timezoneOffsetMinutes, 'utcMs');
  return toLocalDateString(Math.floor(utcMs), timezoneOffsetMinutes);
}
