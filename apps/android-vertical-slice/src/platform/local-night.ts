/** 裝置所在地現在是不是晚上（D-HL-06、D-HL-21）；跨越日出、日落、換日與回前景時自動更新。判斷在共用套件，這裡只提供時間。 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { dayNightAt, watchDayNight, type DayNightInput } from '@shinuan/pet-session';

/** 現在時間、時差與時區；背景音樂選日夜曲目也用這一份。 */
export const readNow = (): DayNightInput => {
  const d = new Date();
  return { epochMs: d.getTime(), offsetMinutes: -d.getTimezoneOffset(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
};

export function useLocalNight(): boolean {
  const [night, setNight] = useState(() => dayNightAt(readNow()).night);
  useEffect(() => watchDayNight({
    now: readNow,
    appState: AppState,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  }, setNight), []);
  return night;
}
