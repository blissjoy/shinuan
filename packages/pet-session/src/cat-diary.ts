/**
 * 貓咪日記（PRD §8.D.1）：手機與網頁共用的紀錄、合併、保存天數與文案；畫面只負責排版。
 * 存在獨立的裝置鍵，不放進貓的存檔；讀寫失敗或內容損壞都不影響遊戲。
 */
import { toLocalDateString } from '@shinuan/game-core';
import type { AsyncKeyValueStorage, SaveClockSample } from './adopted-save';
import type { GameSessionEvents } from './game-session';

/** 日記本體；換貓或重置時清空。 */
export const CAT_DIARY_STORAGE_KEY = 'shinuan.vslice.catDiary.v1';
/** 保存天數是裝置設定，重置時保留。 */
export const CAT_DIARY_DAYS_STORAGE_KEY = 'shinuan.vslice.catDiaryDays.v1';

export type DiaryKeepDays = 3 | 7;
export const DIARY_KEEP_DAYS: readonly DiaryKeepDays[] = [3, 7];
const DEFAULT_KEEP_DAYS: DiaryKeepDays = 3;
/** 同類事件在這段時間內只記一次。 */
export const DIARY_MERGE_MS = 10 * 60_000;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

type SessionEvent = GameSessionEvents[number];
type EventOf<T extends SessionEvent['type']> = Extract<SessionEvent, { type: T }>;
type TraitKind = `trait_${EventOf<'TraitRevealed'>['trait']}`;
export type DiaryKind =
  | 'out'
  | `home_${EventOf<'PetReturnedHome'>['reason']}`
  | 'ate'
  | 'drank'
  | EventOf<'LitterBoxUsed'>['kind']
  | 'played'
  | 'woken'
  | 'fatter'
  | 'slimmer'
  | TraitKind;

const DIARY_TEXT: Readonly<Record<DiaryKind, string>> = {
  out: '出門玩',
  home_self_feeding: '自己回家吃喝',
  home_called: '被你叫回家',
  home_toy: '回家玩球',
  home_self_toy: '自己回家玩球',
  ate: '自己吃了飯',
  drank: '自己喝了水',
  pee: '尿尿',
  poop: '便便',
  played: '和你一起玩',
  woken: '睡覺時被吵醒',
  fatter: '長胖了一點',
  slimmer: '瘦了一點',
  trait_affection: '你發現牠有多親人',
  trait_curiosity: '你發現牠有多好奇',
  trait_laziness: '你發現牠有多慵懶',
  trait_tsundere: '你發現牠有多傲嬌',
  trait_appetite: '你發現牠的食慾如何',
  trait_thirst: '你發現牠愛不愛喝水',
  trait_easy_gain: '你發現牠容不容易胖',
  trait_cursor_hunter: '你發現牠愛追著你的手指跑',
  trait_treat_lover: '你發現牠最愛零食',
  trait_shy_observer: '你發現牠怕生、愛在旁邊看',
  trait_sun_bather: '你發現牠愛曬太陽',
};

export const DIARY_LABELS = { title: '貓咪日記', empty: '還沒有紀錄', keep: '保存', close: '關閉' } as const;
export const diaryKeepLabel = (days: DiaryKeepDays): string => `${days} 天`;

/** 只計次、不逐筆列出的行為；鍵的順序就是合計行的順序。 */
const HABIT_TEXT = { nap: '打盹', self_play: '自己玩球', beg: '來找你撒嬌' } as const;
export type DiaryHabit = keyof typeof HABIT_TEXT;
const HABITS = Object.keys(HABIT_TEXT) as DiaryHabit[];
/** 一天的次數；`at` 是最後一次計數的時間，歸日與過期都看它。 */
type HabitDay = { readonly at: number } & Readonly<Record<DiaryHabit, number>>;

export interface DiaryEntry {
  /** 事件發生的時間。 */
  readonly at: number;
  readonly kind: DiaryKind;
}

/** 事後才拿到的回家紀錄（手機 App 程序不在時）。 */
export interface DiaryReturn {
  readonly kittenId: string;
  readonly how: EventOf<'PetReturnedHome'>['reason'];
  /** 實際回家時間。 */
  readonly at: number;
}

export interface DiaryDay {
  /** 本地日期 `YYYY-MM-DD`。 */
  readonly key: string;
  readonly label: string;
  /** 畫面預設只展開今天。 */
  readonly today: boolean;
  /** 打盹、自己玩球、撒嬌的當天合計；都沒有時為 null。 */
  readonly summary: string | null;
  readonly items: readonly { readonly key: string; readonly time: string; readonly text: string }[];
}

export interface DiaryView {
  readonly keepDays: DiaryKeepDays;
  /** 新的在上。 */
  readonly days: readonly DiaryDay[];
}

/** 不需要記進日記的事件回 null。 */
export function diaryKindOf(event: SessionEvent): DiaryKind | null {
  switch (event.type) {
    case 'PetWentOut':
      return 'out';
    case 'PetReturnedHome':
      return `home_${event.reason}`;
    case 'PetSelfFed':
      return event.bowl === 'food' ? 'ate' : 'drank';
    case 'LitterBoxUsed':
      return event.kind;
    case 'PetPlayed':
      return 'played';
    case 'SleepDisturbed':
      return 'woken';
    case 'BodyLevelChanged':
      return event.to > event.from ? 'fatter' : 'slimmer';
    case 'TraitRevealed':
      return `trait_${event.trait}`;
    default:
      return null;
  }
}

/** 加入新紀錄；同類且相差不到 10 分鐘的只留原本那筆，補算重播的事件也因此不會重複。 */
export function mergeDiary(entries: readonly DiaryEntry[], added: readonly DiaryEntry[]): readonly DiaryEntry[] {
  const out = [...entries];
  for (const next of added) {
    if (!out.some((e) => e.kind === next.kind && Math.abs(e.at - next.at) < DIARY_MERGE_MS)) out.push(next);
  }
  return out.length === entries.length ? entries : out.sort((a, b) => a.at - b.at);
}

/** 刪除過期紀錄；裝置時間曾經調快而留下的遠期紀錄一併刪除。 */
export function pruneDiary<T extends { readonly at: number }>(entries: readonly T[], nowMs: number, keepDays: DiaryKeepDays): readonly T[] {
  const kept = entries.filter((e) => Math.abs(nowMs - e.at) <= keepDays * DAY_MS);
  return kept.length === entries.length ? entries : kept;
}

const two = (n: number): string => String(n).padStart(2, '0');

/** 今天的次數加 1。 */
function bumpHabit(days: readonly HabitDay[], habit: DiaryHabit, now: SaveClockSample): readonly HabitDay[] {
  const at = Math.floor(now.wallMs);
  const dateOf = (ms: number): string => toLocalDateString(ms, now.timezoneOffsetMinutes);
  const i = days.findIndex((d) => dateOf(d.at) === dateOf(at));
  const old = days[i] ?? { at, nap: 0, self_play: 0, beg: 0 };
  const next = { ...old, at, [habit]: old[habit] + 1 };
  return i < 0 ? [...days, next] : days.map((d, j) => (j === i ? next : d));
}

/** 依本地日期分組，日期與當天紀錄都是新的在上。 */
export function groupDiary(entries: readonly DiaryEntry[], now: SaveClockSample, habits: readonly HabitDay[] = []): readonly DiaryDay[] {
  const offset = now.timezoneOffsetMinutes;
  const today = toLocalDateString(now.wallMs, offset);
  const yesterday = toLocalDateString(now.wallMs - DAY_MS, offset);
  const days = new Map<string, DiaryDay & { items: DiaryDay['items'][number][] }>();
  const dates = [...new Set([...entries, ...habits].map((e) => toLocalDateString(e.at, offset)))].sort().reverse();
  for (const key of dates) {
    const [, month, date] = key.split('-').map(Number);
    const label = key === today ? '今天' : key === yesterday ? '昨天' : `${month} 月 ${date} 日`;
    // 時區改變後同一天可能有兩筆，相加
    const same = habits.filter((h) => toLocalDateString(h.at, offset) === key);
    const counts = HABITS.flatMap((habit) => {
      const n = same.reduce((sum, h) => sum + h[habit], 0);
      return n > 0 ? [`${HABIT_TEXT[habit]} ${n} 次`] : [];
    });
    const prefix = key === today ? '今天' : key === yesterday ? '昨天' : '這天';
    days.set(key, { key, label, today: key === today, summary: counts.length > 0 ? prefix + counts.join('、') : null, items: [] });
  }
  for (const { at, kind } of [...entries].sort((a, b) => b.at - a.at)) {
    const day = days.get(toLocalDateString(at, offset))!;
    const minute = Math.floor((at + offset * MINUTE_MS) / MINUTE_MS) % (24 * 60);
    day.items.push({ key: `${at}-${kind}`, time: `${two(Math.floor(minute / 60))}:${two(minute % 60)}`, text: DIARY_TEXT[kind] });
  }
  return [...days.values()];
}

interface Book {
  readonly petId: string;
  readonly entries: readonly DiaryEntry[];
  /** 舊日記沒有這個欄位。 */
  readonly habits?: readonly HabitDay[];
}

/** 欄位損壞只忽略次數，其他紀錄照常讀取。 */
function parseHabits(raw: unknown): readonly HabitDay[] {
  if (!Array.isArray(raw)) return [];
  const count = (n: unknown): number => (typeof n === 'number' && Number.isSafeInteger(n) && n > 0 ? n : 0);
  return (raw as (Partial<HabitDay> | null)[]).flatMap((h): HabitDay[] => {
    const at = typeof h?.at === 'number' ? Math.floor(h.at) : NaN;
    return Number.isSafeInteger(at) && at >= 0 ? [{ at, nap: count(h!.nap), self_play: count(h!.self_play), beg: count(h!.beg) }] : [];
  });
}

/** 整體不認得時回 null，視為空日記；個別紀錄不合法時只略過那一筆。 */
export function parseDiary(text: string | null): Book | null {
  if (text === null) return null;
  try {
    const raw = JSON.parse(text) as { petId?: unknown; entries?: unknown; habits?: unknown } | null;
    if (typeof raw?.petId !== 'string' || !Array.isArray(raw.entries)) return null;
    const entries = (raw.entries as (Partial<DiaryEntry> | null)[]).flatMap((e): DiaryEntry[] => {
      const at = typeof e?.at === 'number' ? Math.floor(e.at) : NaN;
      return Number.isSafeInteger(at) && at >= 0 && Object.hasOwn(DIARY_TEXT, String(e!.kind)) ? [{ at, kind: e!.kind! }] : [];
    });
    const habits = parseHabits(raw.habits);
    return { petId: raw.petId, entries, ...(habits.length > 0 && { habits }) };
  } catch {
    return null;
  }
}

export interface CatDiary {
  /** 記下事件；沒有要記的就不讀寫。 */
  record(petId: string, events: GameSessionEvents): Promise<void>;
  /** 貓真的出門了（自動、再出門與玩家手動放養）。 */
  recordWentOut(petId: string): Promise<void>;
  /** 打盹、自己玩球、撒嬌各加 1 次；不套用 10 分鐘合併。 */
  countHabit(petId: string, habit: DiaryHabit): Promise<void>;
  /** 補記回家；別隻貓的丟棄，當下已記過的由同類合併去除。 */
  recordReturns(petId: string, returns: readonly DiaryReturn[]): Promise<boolean>;
  read(petId: string): Promise<DiaryView>;
  setKeepDays(days: DiaryKeepDays): Promise<void>;
  /** 換貓或重置。 */
  clear(): Promise<void>;
  /** 內容或保存天數改變後通知；回傳取消訂閱函式。 */
  subscribe(listener: () => void): () => void;
}

export interface CatDiaryDeps {
  readonly kv: AsyncKeyValueStorage;
  readonly sampleClock: () => Promise<SaveClockSample>;
  readonly log: (message: string) => void;
}

export function createCatDiary({ kv, sampleClock, log }: CatDiaryDeps): CatDiary {
  const listeners = new Set<() => void>();
  let chain: Promise<unknown> = Promise.resolve();
  /** 依序讀寫；失敗只留記錄。 */
  const enqueue = <T>(label: string, fallback: T, job: () => Promise<T>): Promise<T> => {
    const run = chain.then(job).catch((e: unknown) => {
      log(`日記${label}失敗：${e instanceof Error ? e.message : String(e)}`);
      return fallback;
    });
    chain = run;
    return run;
  };
  const notify = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const readKeepDays = async (): Promise<DiaryKeepDays> => {
    const text = await kv.getItem(CAT_DIARY_DAYS_STORAGE_KEY);
    return DIARY_KEEP_DAYS.find((d) => String(d) === text) ?? DEFAULT_KEEP_DAYS;
  };
  /** 每次都重新讀取（網頁可能開著兩個分頁），刪過期後有改變才寫回。 */
  const update = async (
    petId: string | null,
    added: readonly DiaryEntry[],
    nowMs: number,
    keepDays: DiaryKeepDays,
    bump?: (days: readonly HabitDay[]) => readonly HabitDay[],
  ): Promise<Required<Pick<Book, 'entries' | 'habits'>>> => {
    const book = parseDiary(await kv.getItem(CAT_DIARY_STORAGE_KEY));
    const owner = petId ?? book?.petId;
    if (owner === undefined) return { entries: [], habits: [] };
    const own = book?.petId === owner ? book : null;
    const old = own?.entries ?? [];
    const oldHabits = own?.habits ?? [];
    const entries = pruneDiary(mergeDiary(old, added), nowMs, keepDays);
    const habits = pruneDiary(bump?.(oldHabits) ?? oldHabits, nowMs, keepDays);
    if (entries !== old || habits !== oldHabits) {
      await kv.setItem(CAT_DIARY_STORAGE_KEY, JSON.stringify({ petId: owner, entries, ...(habits.length > 0 && { habits }) } satisfies Book));
      if (added.length > 0 || bump !== undefined) notify();
    }
    return { entries, habits };
  };
  /** 回傳是否寫入成功。 */
  const add = (petId: string, added: (nowMs: number) => readonly DiaryEntry[], habit?: DiaryHabit): Promise<boolean> =>
    enqueue('寫入', false, async () => {
      const now = await sampleClock();
      await update(petId, added(now.wallMs), now.wallMs, await readKeepDays(), habit && ((days) => bumpHabit(days, habit, now)));
      return true;
    });

  return {
    record: async (petId, events) => {
      // 離線補算推得的時間可能帶小數
      const added = events.flatMap((e): DiaryEntry[] => {
        const kind = diaryKindOf(e);
        return kind === null ? [] : [{ at: Math.floor(e.timestamp), kind }];
      });
      if (added.length > 0) await add(petId, () => added);
    },
    recordWentOut: async (petId) => void (await add(petId, (at) => [{ at, kind: 'out' }])),
    countHabit: async (petId, habit) => void (await add(petId, () => [], habit)),
    recordReturns: async (petId, returns) => {
      const added = returns.flatMap((r): DiaryEntry[] =>
        r.kittenId === petId && Number.isSafeInteger(r.at) && r.at >= 0 ? [{ at: r.at, kind: `home_${r.how}` }] : [],
      );
      return added.length === 0 || add(petId, () => added);
    },
    read: (petId) =>
      enqueue<DiaryView>('讀取', { keepDays: DEFAULT_KEEP_DAYS, days: [] }, async () => {
        const now = await sampleClock();
        const keepDays = await readKeepDays();
        const { entries, habits } = await update(petId, [], now.wallMs, keepDays);
        return { keepDays, days: groupDiary(entries, now, habits) };
      }),
    setKeepDays: (days) =>
      enqueue('設定', undefined, async () => {
        await kv.setItem(CAT_DIARY_DAYS_STORAGE_KEY, String(days));
        await update(null, [], (await sampleClock()).wallMs, days);
        notify();
      }),
    clear: () =>
      enqueue('清空', undefined, async () => {
        await kv.removeItem(CAT_DIARY_STORAGE_KEY);
        notify();
      }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
