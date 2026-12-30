/** PRD §8.D.2、TC-HOME-04 新手引導：步驟、文案與只自動出現一次。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import { createHomeGuideSeen, HOME_GUIDE_SEEN_STORAGE_KEY, homeGuideSteps } from '../src/index';

function setup() {
  const store = new Map<string, string>();
  const io = { failRead: false, failWrite: false };
  const logs: string[] = [];
  const seen = createHomeGuideSeen({
    kv: {
      getItem: async (k) => {
        if (io.failRead) throw new Error('read');
        return store.get(k) ?? null;
      },
      setItem: async (k, v) => {
        if (io.failWrite) throw new Error('quota');
        store.set(k, v);
      },
      removeItem: async (k) => void store.delete(k),
    },
    log: (m) => logs.push(m),
  });
  return { store, io, logs, seen };
}

describe('步驟', () => {
  it('依序介紹；不能放養時略過放養與貓門', () => {
    const base = ['food', 'water', 'pet', 'yarn', 'scoop'];
    expect(homeGuideSteps({ roam: true }).map((s) => s.id)).toEqual([...base, 'roam', 'door']);
    expect(homeGuideSteps({ roam: false }).map((s) => s.id)).toEqual(base);
  });

  it('每步一兩句，不顯示數值', () => {
    for (const { text } of homeGuideSteps({ roam: true })) {
      expect(text.match(/。/g)!.length).toBeLessThanOrEqual(2);
      expect(text).not.toMatch(/[0-9０-９%％]/);
    }
  });
});

describe('是否已看過', () => {
  it('第一次命名完成後只出現一次，存在獨立的裝置設定', async () => {
    const { seen, store } = setup();
    expect(await seen.claimFirst()).toBe(true);
    expect([...store.keys()]).toEqual([HOME_GUIDE_SEEN_STORAGE_KEY]);
    expect(await seen.claimFirst()).toBe(false);
  });

  it('既有玩家不自動出現', async () => {
    const { seen } = setup();
    await seen.markSeen();
    expect(await seen.claimFirst()).toBe(false);
  });

  it('讀不到就不出現；寫不進去仍出現；都只留紀錄', async () => {
    const { seen, io, logs } = setup();
    io.failRead = true;
    expect(await seen.claimFirst()).toBe(false);
    Object.assign(io, { failRead: false, failWrite: true });
    expect(await seen.claimFirst()).toBe(true);
    expect(logs).toHaveLength(2);
  });
});
