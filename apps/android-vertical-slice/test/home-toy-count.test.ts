/** #431：自己回家玩球的每日次數。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import { createHomeToyCountStore, HOME_TOY_COUNT_STORAGE_KEY } from '../src/overlay/home-toy-count';

const TZ = 480;
/** 台北 2026-12-01 23:59。 */
const LATE = Date.UTC(2026, 11, 1, 15, 59);

function kvOf(initial?: string) {
  const map = new Map(initial === undefined ? [] : [[HOME_TOY_COUNT_STORAGE_KEY, initial]]);
  return { getItem: async (k: string) => map.get(k) ?? null, setItem: async (k: string, v: string) => void map.set(k, v) };
}

describe('createHomeToyCountStore', () => {
  it('重建後仍在，跨本地午夜歸零', async () => {
    const kv = kvOf();
    await createHomeToyCountStore(kv).save(LATE, TZ, 2);
    expect(await createHomeToyCountStore(kv).load(LATE, TZ)).toBe(2);
    expect(await createHomeToyCountStore(kv).load(LATE + 60_000, TZ)).toBe(0);
  });

  it.each([undefined, '', '亂碼', '2026-12-01:x'])('沒有或損壞（%j）視為 0', async (stored) => {
    expect(await createHomeToyCountStore(kvOf(stored)).load(LATE, TZ)).toBe(0);
  });
});
