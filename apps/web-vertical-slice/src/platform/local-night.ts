/** 裝置所在地現在是不是晚上（D-HL-06、D-HL-21）；跨越 日出、日落、換日 與回到頁面時自動更新。判斷在共用套件，這裡只提供時間。 */
import { useEffect, useState } from 'react';
import { dayNightAt, watchDayNight, type DayNightInput } from '@shinuan/pet-session';
import { createPageAppState } from './page-app-state';

const readNow = (): DayNightInput => {
  const d = new Date();
  return { epochMs: d.getTime(), offsetMinutes: -d.getTimezoneOffset(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
};

export function useLocalNight(): boolean {
  const [night, setNight] = useState(() => dayNightAt(readNow()).night);
  useEffect(() => watchDayNight({
    now: readNow,
    appState: createPageAppState(document, window),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  }, setNight), []);
  return night;
}
