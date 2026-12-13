/**
 * Android 時鐘取樣（#212 PR-3 段 B）：只在此讀取原生 `ShinuanClock.sample()` 與 JS 時區。
 * 原生回傳 `{wallMs, elapsedMs, bootId}`；時區由 JS 於 `await sample()` 回來之後取得（非同一 tick，見下），`monotonic` 由
 * `bootId` 與 `elapsedMs` 組成（任一缺漏即為 `null`）。
 * 注意：JS 時區是在 `await sample()` 回來之後才取得，與原生讀數並非同一 tick（只在夏令時邊界有差，台灣不受影響）。
 * 本檔可在 Node 載入：`react-native` 只在預設綁定被呼叫時才延遲 require。
 */
import type { ClockSample } from '@shinuan/adoption-flow';
import { timezoneOffsetMinutesFromJs } from '../view-model/r1';

export interface NativeClockReading {
  readonly wallMs: number;
  readonly elapsedMs: number;
  readonly bootId: string | null;
}

export interface NativeClock {
  sample(): Promise<NativeClockReading>;
  readonly testToolsEnabled?: boolean;
}

/** 純組合：原生讀數 + JS 時區 → ClockSample。 */
export function composeClockSample(reading: NativeClockReading, timezoneOffsetMinutes: number): ClockSample {
  const hasMono =
    typeof reading.bootId === 'string' && reading.bootId.length > 0 && Number.isFinite(reading.elapsedMs);
  return {
    wallMs: reading.wallMs,
    timezoneOffsetMinutes,
    monotonic: hasMono ? { bootId: reading.bootId as string, elapsedMs: reading.elapsedMs } : null,
  };
}

/** 預設綁定：延遲取得 `NativeModules.ShinuanClock`；找不到時拋出（呼叫端轉成可見錯誤）。 */
export function getNativeClock(): NativeClock {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const rn = require('react-native') as { NativeModules: Record<string, unknown> };
  const mod = rn.NativeModules['ShinuanClock'] as NativeClock | undefined;
  if (mod === undefined) throw new Error('ShinuanClock native module is not linked');
  return mod;
}

export type AsyncClockSampler = () => Promise<ClockSample>;

export function createClockSampler(
  native: () => NativeClock = getNativeClock,
  getTimezoneOffset: () => number = () => new Date().getTimezoneOffset(),
): AsyncClockSampler {
  return async () => {
    const reading = await native().sample();
    // JS 時區於 await 之後才取得（非同一 tick，N4）；符號轉換沿用 r1.ts（getTimezoneOffset 與 UTC 偏移相反）。
    return composeClockSample(reading, timezoneOffsetMinutesFromJs(getTimezoneOffset()));
  };
}
