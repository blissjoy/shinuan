/**
 * 窗外日夜（D-HL-06）：只看裝置當地時間，與貓睡醒無關。
 *
 * 當地時間、計時器與前景狀態都由呼叫端注入，本檔不讀系統時間。
 */
import type { TickerAppState } from './foreground-ticker';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** 白天為 06:00（含）～18:00（不含）。 */
export const DAY_START_MS = 6 * HOUR_MS;
export const NIGHT_START_MS = 18 * HOUR_MS;
/** 最久多久重看一次時間；使用者改時間、換時區或日光節約切換時，最多晚這麼久。 */
export const DAY_NIGHT_RECHECK_MS = 60_000;

/** 傳入當地時間自 00:00 起的毫秒數。 */
export function isNightAt(msOfDay: number): boolean {
  return msOfDay < DAY_START_MS || msOfDay >= NIGHT_START_MS;
}

/** 到下一個日夜交界還有幾毫秒，恆大於 0。 */
export function msUntilDayNightChange(msOfDay: number): number {
  if (msOfDay < DAY_START_MS) return DAY_START_MS - msOfDay;
  if (msOfDay < NIGHT_START_MS) return NIGHT_START_MS - msOfDay;
  return DAY_MS + DAY_START_MS - msOfDay;
}

export interface DayNightDeps {
  /** 裝置當地時間自 00:00 起的毫秒數；每次都重新讀取。 */
  readonly msOfDay: () => number;
  readonly appState: TickerAppState;
  readonly setTimer: (fn: () => void, ms: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
}

/** 日夜改變時通知；在背景時停止計時，回前景立即重看一次。回傳取消函式。 */
export function watchDayNight(deps: DayNightDeps, onNight: (night: boolean) => void): () => void {
  let timer: { readonly handle: unknown } | null = null;
  let last: boolean | null = null;
  const stop = (): void => {
    if (timer !== null) deps.clearTimer(timer.handle);
    timer = null;
  };
  const check = (): void => {
    stop();
    const now = deps.msOfDay();
    const night = isNightAt(now);
    timer = { handle: deps.setTimer(check, Math.min(msUntilDayNightChange(now), DAY_NIGHT_RECHECK_MS)) };
    if (night === last) return;
    last = night;
    onNight(night);
  };
  check();
  if (deps.appState.currentState === 'background') stop();
  const sub = deps.appState.addEventListener('change', (state) => {
    if (state === 'background') stop();
    else check();
  });
  return () => {
    stop();
    sub.remove();
  };
}
