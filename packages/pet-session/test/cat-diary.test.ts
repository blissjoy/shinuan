/** PRD §8.D.1 貓咪日記：分類、合併、過期、分組、損壞與存取失敗。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import {
  CAT_DIARY_DAYS_STORAGE_KEY,
  CAT_DIARY_STORAGE_KEY,
  createCatDiary,
  diaryKindOf,
  groupDiary,
  mergeDiary,
  parseDiary,
  type DiaryKind,
  type GameSessionEvents,
} from '../src/index';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
/** 台北時間 2026-12-10 12:00。 */
const T0 = Date.UTC(2026, 11, 10, 4);
const clock = { wallMs: T0, timezoneOffsetMinutes: 480 };
const event = (e: object): GameSessionEvents[number] => ({ timestamp: T0, petId: 'a', ...e }) as unknown as GameSessionEvents[number];
const ate = (timestamp: number) => event({ type: 'PetSelfFed', bowl: 'food', timestamp });

function setup() {
  const store = new Map<string, string>();
  const io = { now: T0, fail: false };
  const logs: string[] = [];
  const check = (): void => {
    if (io.fail) throw new Error('quota');
  };
  const diary = createCatDiary({
    kv: {
      getItem: async (k) => (check(), store.get(k) ?? null),
      setItem: async (k, v) => (check(), void store.set(k, v)),
      removeItem: async (k) => (check(), void store.delete(k)),
    },
    sampleClock: async () => ({ ...clock, wallMs: io.now }),
    log: (m) => logs.push(m),
  });
  const lines = async (petId = 'a') => (await diary.read(petId)).days.flatMap((d) => d.items.map((i) => `${d.label} ${i.time} ${i.text}`));
  return { store, io, logs, diary, lines };
}

describe('事件分類', () => {
  it.each<[object, DiaryKind]>([
    [{ type: 'PetWentOut' }, 'out'],
    [{ type: 'PetReturnedHome', reason: 'called' }, 'home_called'],
    [{ type: 'PetReturnedHome', reason: 'self_feeding' }, 'home_self_feeding'],
    [{ type: 'PetReturnedHome', reason: 'toy' }, 'home_toy'],
    [{ type: 'PetSelfFed', bowl: 'food' }, 'ate'],
    [{ type: 'PetSelfFed', bowl: 'water' }, 'drank'],
    [{ type: 'LitterBoxUsed', kind: 'pee' }, 'pee'],
    [{ type: 'LitterBoxUsed', kind: 'poop' }, 'poop'],
    [{ type: 'PetPlayed' }, 'played'],
    [{ type: 'SleepDisturbed' }, 'woken'],
    [{ type: 'BodyLevelChanged', from: 0, to: 1 }, 'fatter'],
    [{ type: 'BodyLevelChanged', from: 1, to: 0 }, 'slimmer'],
    [{ type: 'TraitRevealed', trait: 'appetite' }, 'trait_appetite'],
  ])('%j 記為 %s', (e, kind) => expect(diaryKindOf(event(e))).toBe(kind));

  it('其他事件不記', () => expect(diaryKindOf(event({ type: 'NotInDiary' }))).toBeNull());
});

describe('合併與分組', () => {
  it('同類 10 分鐘內只留第一筆；滿 10 分鐘或不同類各記一筆', () => {
    const first = [{ at: T0, kind: 'pee' as const }];
    expect(mergeDiary(first, [{ at: T0 + 10 * MIN - 1, kind: 'pee' }])).toBe(first);
    expect(mergeDiary(first, [{ at: T0 + 10 * MIN, kind: 'pee' }, { at: T0 + 1, kind: 'poop' }])).toHaveLength(3);
  });

  it('依本地日期分組，日期與時間都是新的在上', () => {
    const at = (h: number, kind: DiaryKind) => ({ at: T0 + h * 60 * MIN, kind });
    expect(groupDiary([at(-60, 'out'), at(-13, 'pee'), at(-12, 'ate'), at(-1, 'drank')], clock).map((d) => [d.label, ...d.items.map((i) => `${i.time} ${i.text}`)])).toEqual([
      ['今天', '11:00 自己喝了水', '00:00 自己吃了飯'],
      ['昨天', '23:00 尿尿'],
      ['12 月 8 日', '00:00 出門玩'],
    ]);
  });
});

describe('存取', () => {
  it('以事件時間記錄；補算重播同一批事件不重複；有變更才通知', async () => {
    const t = setup();
    let notices = 0;
    const stop = t.diary.subscribe(() => void (notices += 1));
    await t.diary.record('a', [ate(T0 - 90 * MIN)]);
    await t.diary.record('a', [ate(T0 - 90 * MIN)]);
    stop();
    expect(await t.lines()).toEqual(['今天 10:30 自己吃了飯']);
    expect(notices).toBe(1);
  });

  it('預設保存 3 天；改 7 天留得更久，改回 3 天立即刪除過期', async () => {
    const t = setup();
    expect((await t.diary.read('a')).keepDays).toBe(3);
    await t.diary.record('a', [ate(T0)]);
    await t.diary.setKeepDays(7);
    t.io.now = T0 + 7 * DAY;
    expect(await t.lines()).toHaveLength(1);
    await t.diary.setKeepDays(3);
    expect(parseDiary(t.store.get(CAT_DIARY_STORAGE_KEY)!)!.entries).toEqual([]);
    await t.diary.record('a', [ate(t.io.now)]);
    t.io.now += 3 * DAY + 1;
    expect(await t.lines()).toEqual([]);
  });

  it('換貓不顯示前一隻的日記；清空只刪日記，保存天數留著', async () => {
    const t = setup();
    await t.diary.setKeepDays(7);
    await t.diary.recordWentOut('a');
    expect(await t.lines('b')).toEqual([]);
    await t.diary.recordWentOut('b');
    expect(await t.lines('b')).toEqual(['今天 12:00 出門玩']);
    await t.diary.clear();
    expect([...t.store.keys()]).toEqual([CAT_DIARY_DAYS_STORAGE_KEY]);
  });

  it.each(['{', 'null', '{"petId":"a"}', '{"petId":"a","entries":[null]}', '{"petId":"a","entries":[{"at":1,"kind":"toString"}]}'])('內容損壞視為空，之後可正常記錄：%s', async (text) => {
    const t = setup();
    t.store.set(CAT_DIARY_STORAGE_KEY, text);
    expect(await t.lines()).toEqual([]);
    await t.diary.recordWentOut('a');
    expect(await t.lines()).toHaveLength(1);
  });

  it('時間帶小數（離線補算推得）也留得住，之後再寫入不影響先前內容', async () => {
    const t = setup();
    await t.diary.record('a', [ate(T0 - 30 * MIN + 0.5)]);
    await t.diary.recordWentOut('a');
    expect(await t.lines()).toHaveLength(2);
    expect(parseDiary(t.store.get(CAT_DIARY_STORAGE_KEY)!)!.entries.every((e) => Number.isInteger(e.at))).toBe(true);
  });

  it('單筆不合法只略過那一筆；已存的小數時間照樣讀得到', () => {
    const entries = [{ at: T0 + 0.25, kind: 'ate' }, null, { at: 'x', kind: 'ate' }, { at: -1, kind: 'ate' }, { at: T0, kind: 'nope' }, { at: T0 + 1, kind: 'out' }];
    expect(parseDiary(JSON.stringify({ petId: 'a', entries }))).toEqual({ petId: 'a', entries: [{ at: T0, kind: 'ate' }, { at: T0 + 1, kind: 'out' }] });
  });

  it('讀寫失敗只留記錄、不拋錯，恢復後可再用', async () => {
    const t = setup();
    t.io.fail = true;
    await t.diary.recordWentOut('a');
    await t.diary.clear();
    expect(await t.lines()).toEqual([]);
    expect(t.logs).toHaveLength(3);
    t.io.fail = false;
    await t.diary.recordWentOut('a');
    expect(await t.lines()).toHaveLength(1);
  });
});

describe('補記 App 沒收到的回家（PRD §8.D.1）', () => {
  const at = T0 - 90 * MIN;

  it('用實際時間記錄；別隻貓的丟棄', async () => {
    const t = setup();
    await t.diary.recordReturns('a', [
      { kittenId: 'old', how: 'called', at },
      { kittenId: 'a', how: 'self_feeding', at },
    ]);
    expect(await t.lines()).toEqual(['今天 10:30 自己回家吃喝']);
  });

  it('當下已記過的不重複，重複取到也只有一筆', async () => {
    const t = setup();
    await t.diary.record('a', [event({ type: 'PetReturnedHome', reason: 'called', timestamp: at + 200 })]);
    await t.diary.recordReturns('a', [{ kittenId: 'a', how: 'called', at }]);
    await t.diary.recordReturns('a', [{ kittenId: 'a', how: 'called', at }]);
    expect(await t.lines()).toHaveLength(1);
  });

  it('回報有沒有寫入成功，失敗時由呼叫端保留', async () => {
    const t = setup();
    const back = [{ kittenId: 'a', how: 'called', at }] as const;
    t.io.fail = true;
    expect(await t.diary.recordReturns('a', back)).toBe(false);
    t.io.fail = false;
    expect(await t.diary.recordReturns('a', back)).toBe(true);
    expect(await t.diary.recordReturns('a', [])).toBe(true);
  });

  it('沒有這隻貓的紀錄時不動既有日記', async () => {
    const t = setup();
    await t.diary.recordWentOut('a');
    const before = t.store.get(CAT_DIARY_STORAGE_KEY);
    await t.diary.recordReturns('a', [{ kittenId: 'old', how: 'called', at }]);
    expect(t.store.get(CAT_DIARY_STORAGE_KEY)).toBe(before);
  });
});

describe('每天一行的次數（PRD §8.D.1、TC-DIARY-01）', () => {
  const today = async (t: ReturnType<typeof setup>) => (await t.diary.read('a')).days.map((d) => [d.label, d.today, d.summary, d.items.length]);

  it('打盹、自己玩球、撒嬌合成一行；不套用 10 分鐘合併；沒有其他紀錄的日子也列出', async () => {
    const t = setup();
    for (const habit of ['beg', 'nap', 'nap', 'self_play'] as const) await t.diary.countHabit('a', habit);
    expect(await today(t)).toEqual([['今天', true, '今天打盹 2 次、自己玩球 1 次、來找你撒嬌 1 次', 0]]);
    t.io.now = T0 + DAY;
    await t.diary.countHabit('a', 'nap');
    expect((await t.diary.read('a')).days.map((d) => d.summary)).toEqual(['今天打盹 1 次', '昨天打盹 2 次、自己玩球 1 次、來找你撒嬌 1 次']);
    t.io.now = T0 + 2 * DAY;
    expect((await t.diary.read('a')).days.map((d) => d.summary)).toEqual(['昨天打盹 1 次', '這天打盹 2 次、自己玩球 1 次、來找你撒嬌 1 次']);
  });

  it('沒發生就沒有這行；自己回家玩球逐筆列出', async () => {
    const t = setup();
    for (const at of [T0, T0 + 20 * MIN]) await t.diary.record('a', [event({ type: 'PetReturnedHome', reason: 'self_toy', timestamp: at })]);
    t.io.now = T0 + 20 * MIN;
    expect(await today(t)).toEqual([['今天', true, null, 2]]);
    expect(await t.lines()).toEqual(['今天 12:20 自己回家玩球', '今天 12:00 自己回家玩球']);
  });

  it('過期、換貓、清空一併處理', async () => {
    const t = setup();
    await t.diary.countHabit('a', 'nap');
    t.io.now = T0 + 3 * DAY + 1;
    expect(await today(t)).toEqual([]);
    expect(t.store.get(CAT_DIARY_STORAGE_KEY)).not.toContain('habits');
    await t.diary.countHabit('a', 'nap');
    await t.diary.countHabit('b', 'beg');
    expect((await t.diary.read('b')).days.map((d) => d.summary)).toEqual(['今天來找你撒嬌 1 次']);
    await t.diary.clear();
    expect(t.store.has(CAT_DIARY_STORAGE_KEY)).toBe(false);
  });

  it('次數欄位損壞只忽略該欄位', async () => {
    const t = setup();
    const entries = [{ at: T0, kind: 'ate' }];
    expect(parseDiary(JSON.stringify({ petId: 'a', entries, habits: 'x' }))).toEqual({ petId: 'a', entries });
    t.store.set(CAT_DIARY_STORAGE_KEY, JSON.stringify({ petId: 'a', entries, habits: [null, { at: T0, nap: -1, beg: '2', self_play: 3 }] }));
    expect(await today(t)).toEqual([['今天', true, '今天自己玩球 3 次', 1]]);
  });
});
