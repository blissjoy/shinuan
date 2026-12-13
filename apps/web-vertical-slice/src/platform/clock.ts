/** Web 時鐘取樣（#212 PR-3）：只在此讀取 `Date.now()` 與時區；Web 沒有單調時鐘，`monotonic` 恆為 `null`（Q18 A）。 */
import type { ClockSample } from '@shinuan/adoption-flow';
import { buildClockSample } from '../view-model/r1';

export function sampleClock(): ClockSample {
  return buildClockSample(Date.now(), new Date().getTimezoneOffset());
}
