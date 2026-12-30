/** 裝置當地時間是不是晚上（D-HL-06）；跨越 06:00、18:00 與回到頁面時自動更新。判斷在共用套件，這裡只提供時間。 */
import { useEffect, useState } from 'react';
import { isNightAt, watchDayNight } from '@shinuan/pet-session';
import { createPageAppState } from './page-app-state';

const msOfDay = (): number => {
  const d = new Date();
  return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds();
};

export function useLocalNight(): boolean {
  const [night, setNight] = useState(() => isNightAt(msOfDay()));
  useEffect(() => watchDayNight({
    msOfDay,
    appState: createPageAppState(document, window),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
  }, setNight), []);
  return night;
}
