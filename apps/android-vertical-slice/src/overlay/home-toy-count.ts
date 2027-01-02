/** 今天自己回家玩球幾次（PRD §8.B.5 第 7 點）；裝置獨立鍵，不進寵物存檔，重開 App 不歸零。 */
import { toLocalDateString } from '@shinuan/game-core';
import type { KeyValueStorage } from '../platform/session-store';

export const HOME_TOY_COUNT_STORAGE_KEY = 'shinuan.vslice.homeToyCount.v1';

export interface HomeToyCountStore {
  /** 不同本地日期或內容損壞時為 0。 */
  load(now: number, timezoneOffsetMinutes: number): Promise<number>;
  save(now: number, timezoneOffsetMinutes: number, count: number): Promise<void>;
}

export const createHomeToyCountStore = (kv: Pick<KeyValueStorage, 'getItem' | 'setItem'>): HomeToyCountStore => ({
  async load(now, timezoneOffsetMinutes) {
    const saved = /^(\d{4}-\d{2}-\d{2}):(\d+)$/.exec((await kv.getItem(HOME_TOY_COUNT_STORAGE_KEY)) ?? '');
    return saved !== null && saved[1] === toLocalDateString(now, timezoneOffsetMinutes) ? Number(saved[2]) : 0;
  },
  save: (now, timezoneOffsetMinutes, count) =>
    kv.setItem(HOME_TOY_COUNT_STORAGE_KEY, `${toLocalDateString(now, timezoneOffsetMinutes)}:${count}`),
});
