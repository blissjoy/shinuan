/** 裝置當地時間是不是晚上（D-HL-06）；跨越 06:00、18:00 與回前景時自動更新。判斷在共用套件，這裡只提供時間。 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isNightAt, watchDayNight } from '@shinuan/pet-session';

const msOfDay = (): number => {
  const d = new Date();
  return ((d.getHours() * 60 + d.getMinutes()) * 60 + d.getSeconds()) * 1000 + d.getMilliseconds();
};

export function useLocalNight(): boolean {
  const [night, setNight] = useState(() => isNightAt(msOfDay()));
  useEffect(() => watchDayNight({
    msOfDay,
    appState: AppState,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  }, setNight), []);
  return night;
}
