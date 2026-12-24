/**
 * 連續照顧獎勵與 Care Pause 銜接（Master PRD v2.1.35 §8.C.3 第 5 點）。
 *
 * 全部規則集中於本檔之純函式：不修改輸入；不符計入條件或無實際變化時回傳原物件。
 * 本地日期一律由呼叫端傳入之 `timezoneOffsetMinutes` 換算，不依賴主機時區。
 */
import type { CareStreak, CareStreakToday } from '@shinuan/contracts';
import { toLocalDateString } from './adoption-session';
import { CARE_STREAK_REWARD_DAYS } from './bowl/constants';

/** 每次達成之積分；不佔每日 25 積分互動上限。 */
export const CARE_STREAK_REWARD_COINS = 60;
/** 兩次發放之最短實際間隔。 */
export const CARE_STREAK_REWARD_MIN_INTERVAL_MS = 48 * 3_600_000;

const MS_PER_DAY = 86_400_000;

/** 照顧項目：給食物／給水／有效摸頭或玩耍。 */
export type CareKind = 'food' | 'water' | 'interaction';

export interface CareActionContext {
  readonly kind: CareKind;
  /** 指令時間 (Unix ms)。 */
  readonly timestamp: number;
  readonly timezoneOffsetMinutes: number;
  /** 本 Tick 推進前之 `pet.lastSimulatedAt`。 */
  readonly lastSimulatedAt: number;
  /** 指令執行當下是否照護暫停中。 */
  readonly isCarePaused: boolean;
}

export interface CareActionResult {
  readonly careStreak: CareStreak;
  /** 本次是否應發放 `CARE_STREAK_REWARD_COINS`。 */
  readonly rewarded: boolean;
}

/** `YYYY-MM-DD` 之日曆日序號（UTC 午夜固定換算）。 */
function dayNumber(localDate: string): number {
  const [year, month, day] = localDate.split('-').map(Number);
  return Date.UTC(year!, month! - 1, day!) / MS_PER_DAY;
}

/** `bridgedDate` 不為 `null` 且當天不晚於其次一日。 */
function isUnbroken(bridgedDate: string | null, day: string): bridgedDate is string {
  return bridgedDate !== null && dayNumber(day) - dayNumber(bridgedDate) <= 1;
}

function laterDate(a: string | null, b: string): string {
  return a !== null && a > b ? a : b;
}

/** 記錄一次照顧；三項湊齊當下完成當日並判定發放。 */
export function recordCareAction(careStreak: CareStreak, context: CareActionContext): CareActionResult {
  const { kind, timestamp, timezoneOffsetMinutes, lastSimulatedAt, isCarePaused } = context;
  const unchanged: CareActionResult = Object.freeze({ careStreak, rewarded: false });
  if (isCarePaused || timestamp < lastSimulatedAt) return unchanged;
  if (careStreak.lastRewardAt !== null && timestamp < careStreak.lastRewardAt) return unchanged;
  const day = toLocalDateString(timestamp, timezoneOffsetMinutes);
  if (careStreak.completedDate !== null && day <= careStreak.completedDate) return unchanged;
  if (careStreak.today !== null && day < careStreak.today.localDate) return unchanged;

  const current = careStreak.today !== null && careStreak.today.localDate === day ? careStreak.today : null;
  const today: CareStreakToday = Object.freeze({
    localDate: day,
    fed: kind === 'food' || current?.fed === true,
    watered: kind === 'water' || current?.watered === true,
    interacted: kind === 'interaction' || current?.interacted === true,
  });
  if (
    current !== null &&
    current.fed === today.fed &&
    current.watered === today.watered &&
    current.interacted === today.interacted
  ) {
    return unchanged;
  }
  if (!today.fed || !today.watered || !today.interacted) {
    return Object.freeze({ careStreak: Object.freeze({ ...careStreak, today }), rewarded: false });
  }

  const days = isUnbroken(careStreak.bridgedDate, day) ? careStreak.days + 1 : 1;
  const reached = days >= CARE_STREAK_REWARD_DAYS;
  const rewarded =
    reached &&
    (careStreak.lastRewardAt === null || timestamp - careStreak.lastRewardAt >= CARE_STREAK_REWARD_MIN_INTERVAL_MS);
  return Object.freeze({
    careStreak: Object.freeze({
      ...careStreak,
      days: reached ? 0 : days,
      completedDate: day,
      bridgedDate: laterDate(careStreak.bridgedDate, day),
      lastRewardAt: rewarded ? timestamp : careStreak.lastRewardAt,
      today,
    }),
    rewarded,
  });
}

export interface CareStreakStatus {
  /** 目前連續完成的天數（`0`～`CARE_STREAK_REWARD_DAYS`）；當天剛滿 3 天者顯示 3。 */
  readonly days: number;
  readonly fed: boolean;
  readonly watered: boolean;
  readonly interacted: boolean;
}

/** 供畫面顯示的唯讀狀態：`careStreak.days` 中斷後要到下次完成才重算，這裡先換算成實際連續天數。 */
export function careStreakStatus(
  careStreak: CareStreak | undefined,
  timestamp: number,
  timezoneOffsetMinutes: number,
  isCarePaused: boolean,
): CareStreakStatus {
  const day = toLocalDateString(timestamp, timezoneOffsetMinutes);
  const today = careStreak?.today?.localDate === day ? careStreak.today : null;
  let days = 0;
  if (careStreak !== undefined) {
    if (careStreak.completedDate === day && careStreak.days === 0) days = CARE_STREAK_REWARD_DAYS;
    else if (isCarePaused || isUnbroken(careStreak.bridgedDate, day)) days = careStreak.days;
  }
  return Object.freeze({
    days,
    fed: today?.fed === true,
    watered: today?.watered === true,
    interacted: today?.interacted === true,
  });
}

/** 啟用 Care Pause 當下：未中斷則銜接至當天，已中斷則天數歸 0。 */
export function pauseCareStreak(careStreak: CareStreak, timestamp: number, timezoneOffsetMinutes: number): CareStreak {
  const day = toLocalDateString(timestamp, timezoneOffsetMinutes);
  const unbroken = isUnbroken(careStreak.bridgedDate, day);
  const days = unbroken ? careStreak.days : 0;
  const bridgedDate = unbroken ? laterDate(careStreak.bridgedDate, day) : null;
  if (days === careStreak.days && bridgedDate === careStreak.bridgedDate) return careStreak;
  return Object.freeze({ ...careStreak, days, bridgedDate });
}

/** 解除 Care Pause 當下：`bridgedDate` 不為 `null` 時銜接至解除當日。 */
export function resumeCareStreak(careStreak: CareStreak, timestamp: number, timezoneOffsetMinutes: number): CareStreak {
  if (careStreak.bridgedDate === null) return careStreak;
  const bridgedDate = laterDate(careStreak.bridgedDate, toLocalDateString(timestamp, timezoneOffsetMinutes));
  return bridgedDate === careStreak.bridgedDate ? careStreak : Object.freeze({ ...careStreak, bridgedDate });
}
