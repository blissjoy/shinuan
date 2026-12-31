/** #338：手機與網頁共用養成流程（建立、結算、補算、兩分頁、清除還原、危急旗標、沒互動姿勢）。開發自測不等於獨立 QA 驗收。 */
import type { KittenView } from '@shinuan/adoption-flow';
import { BEHAVIOR_CONSTANTS, HOME_DOOR_SLOT_MS, createInitialDailyLimits, favoriteSpotOf, homeDoorSlot, homeStayMs, moodHeartSlot, requestDailyLitter, rollMoodHeart, rollOuting, rollToyAway, rollToyJoin, rollToySleep } from '@shinuan/game-core';
import { describe, expect, it, vi } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../config-loader/src/defaults-preset-parents';
import {
  ADOPTED_STORAGE_KEY,
  CLOCK_ROLLBACK_MESSAGE,
  FUTURE_SAVE_NOTICE,
  NO_AFFORDANCES,
  SAVE_FAILED_MESSAGE,
  buildAdoptedGameState,
  createCatDiary,
  createPetCareHost,
  createSessionHost,
  createSessionLifecycle,
  loadAdoptedSave,
  readSnapshot,
  serializeAdopted,
  serializeAdoptedV2,
  type AdoptedGameState,
  type AsyncKeyValueStorage,
  type CatDiary,
  type HomeAffordances,
  type HomeCareView,
  type HomePose,
  type NeedsAndCoins,
} from '../src/index';

/** Game Core 的引擎是凍結物件；測試要在上面加 spy，換成可寫的同一組方法。 */
vi.mock('@shinuan/game-core', async (original) => {
  const core = await original<typeof import('@shinuan/game-core')>();
  return { ...core, createGameEngine: (...args: Parameters<typeof core.createGameEngine>) => ({ ...core.createGameEngine(...args) }) };
});

const TZ = 480;
/** 台北時間 12:00。 */
const T0 = Date.UTC(2026, 11, 1, 4, 0, 0);
const HOUR = 3_600_000;
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

function makeKitten(litterSeed: string): KittenView {
  const parent = (id: string) => BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((p) => p.parentId === id)!;
  const r = requestDailyLitter(
    config,
    { dailyLimits: createInitialDailyLimits(T0, TZ), activePendingLitter: null },
    { father: parent('sys-domestic-m-ginger-tabby'), mother: parent('sys-domestic-f-calico'), litterSeed, nowTimestamp: T0, timezoneOffsetMinutes: TZ },
  );
  if (!r.ok) throw new Error(r.reason);
  return { kitten: r.litter.kittens[0] } as unknown as KittenView;
}
const kittenA = makeKitten('pet-care-a');
const kittenB = makeKitten('pet-care-b');
const catA = { name: '小白', kitten: kittenA };
const catB = { name: '小黑', kitten: kittenB };

function stateOf(cat: typeof catA, patch: (s: AdoptedGameState) => AdoptedGameState = (s) => s): AdoptedGameState {
  const built = buildAdoptedGameState(config, cat, { wallMs: T0, timezoneOffsetMinutes: TZ });
  if (!built.ok) throw new Error(built.reason);
  return patch(built.state);
}
const saved = (cat: typeof catA, state = stateOf(cat)): string => serializeAdoptedV2({ ...cat, gameState: state });
const withHealth = (health: number) => (s: AdoptedGameState): AdoptedGameState => ({ ...s, pet: { ...s.pet, health } });
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise<void>((r) => setImmediate(r));
};

/** 一個分頁（或一支手機）；多個分頁共用同一份 `store`。 */
function page(store: Map<string, string>, opt: { diary?: Pick<CatDiary, 'record' | 'recordWentOut' | 'countHabit' | 'clear'>; reducedMotion?: () => boolean; web?: boolean; affordances?: () => HomeAffordances; clock?: () => Promise<void>; beforeSet?: () => Promise<void> } = {}) {
  const io = { now: T0, sets: 0, fail: false };
  const kv: AsyncKeyValueStorage = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      await opt.beforeSet?.();
      if (io.fail) throw new Error('quota');
      io.sets += 1;
      store.set(k, v);
    },
    removeItem: async (k) => void store.delete(k),
  };
  const app = { state: 'active', listeners: new Set<(s: string) => void>() };
  const timers = new Map<number, () => void>();
  let id = 0;
  const seen = { needs: null as NeedsAndCoins | null, care: null as HomeCareView | null, critical: [] as boolean[], notices: [] as string[], locked: false, poses: [] as HomePose[], logs: [] as string[] };
  const onReplaced = vi.fn();
  let storageChanged: () => void = () => undefined;
  let tick: () => void = () => undefined;
  const sessions = createSessionHost();
  const host = createPetCareHost({
    config,
    kv,
    sampleClock: async () => {
      const sample = { wallMs: io.now, timezoneOffsetMinutes: TZ };
      await opt.clock?.();
      return sample;
    },
    sessions,
    lifecycle: createSessionLifecycle(sessions),
    appState: {
      get currentState() {
        return app.state;
      },
      addEventListener: (_t, fn) => {
        app.listeners.add(fn as (s: string) => void);
        return { remove: () => void app.listeners.delete(fn as (s: string) => void) };
      },
    },
    setInterval: (fn) => ((tick = fn), 0),
    clearInterval: () => undefined,
    setTimer: (fn) => {
      timers.set(++id, fn);
      return id;
    },
    clearTimer: (h) => void timers.delete(h as number),
    onNeeds: (n) => (seen.needs = n),
    onCare: (c) => (seen.care = c),
    pushCritical: async (v) => {
      seen.critical.push(v);
      return true;
    },
    onNotice: (t) => seen.notices.push(t),
    onFutureLocked: (v) => (seen.locked = v),
    log: (m) => seen.logs.push(m),
    ...(opt.diary ? { diary: opt.diary } : {}),
    ...(opt.reducedMotion ? { reducedMotion: opt.reducedMotion } : {}),
    ...(opt.affordances ? { affordances: opt.affordances } : {}),
    ...(opt.web === true ? { externalSave: { subscribe: (fn: () => void) => ((storageChanged = fn), () => undefined), onReplaced } } : {}),
  });
  const boot = async (cat = catA) => {
    const stop = host.start();
    const sample = { wallMs: io.now, timezoneOffsetMinutes: TZ };
    const bootSave = await loadAdoptedSave(kv, config, sample);
    const close = host.openAdopted({ adopted: cat, bootSave, sample });
    await settle();
    return { stop, close, bootSave };
  };
  const setAppState = async (s: string) => {
    app.state = s;
    for (const fn of [...app.listeners]) fn(s);
    await settle();
  };
  const fireTimers = async () => {
    const due = [...timers.values()];
    timers.clear();
    for (const fn of due) fn();
    await settle();
  };
  const pet = () => sessions.getSession()?.getEngine().getState().pet;
  return { host, sessions, io, seen, timers, kv, onReplaced, notify: async () => (storageChanged(), settle()), tick: async () => (tick(), settle()), boot, setAppState, fireTimers, pet };
}

describe('建立與存檔', () => {
  it('新領養：寫入 v2 存檔一次，並顯示需求', async () => {
    const store = new Map<string, string>();
    const p = page(store);
    await p.boot();
    expect(JSON.parse(store.get(ADOPTED_STORAGE_KEY)!)).toMatchObject({ adoptedSaveVersion: 2, name: '小白' });
    expect(p.seen.needs).not.toBeNull();
    expect(p.pet()?.id).toBe(kittenA.kitten.kittenId);
  });

  it('重新開啟：沿用存檔進度，並立即補算離開期間的變化', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const p = page(store);
    p.io.now = T0 + 6 * HOUR;
    await p.boot();
    expect(p.pet()!.lastSimulatedAt).toBe(T0 + 6 * HOUR);
    expect(p.pet()!.needs.hunger).not.toBe(stateOf(catA).pet.needs.hunger);
    expect(p.io.sets).toBe(1);
    expect(p.seen.needs!.hunger).toBe(p.pet()!.needs.hunger);
  });

  it('較新版本的存檔：鎖定互動、不寫入', async () => {
    const text = JSON.stringify({ ...JSON.parse(saved(catA)), adoptedSaveVersion: 99 });
    const store = new Map([[ADOPTED_STORAGE_KEY, text]]);
    const p = page(store);
    await p.boot();
    expect(p.seen.locked).toBe(true);
    expect(await p.host.interact('eat')).toEqual({ ok: false, message: FUTURE_SAVE_NOTICE });
    expect(store.get(ADOPTED_STORAGE_KEY)).toBe(text);
  });

  it('存檔寫入失敗：互動回報失敗、進度不變', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]));
    await p.boot();
    const before = p.pet();
    p.io.fail = true;
    expect((await p.host.interact('eat')).ok).toBe(false);
    expect(p.pet()!.needs).toEqual(before!.needs);
  });

  it('清除存檔失敗而中止：還原原本的進度', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]));
    await p.boot();
    const before = p.pet();
    const restore = p.host.capture(catA, { wallMs: T0, timezoneOffsetMinutes: TZ });
    await p.host.release();
    expect(p.sessions.getSession()).toBeNull();
    restore();
    expect(p.pet()!.needs).toEqual(before!.needs);
  });
});

describe('補算途中 session 停用（#382 N-4）', () => {
  /** 可以停在取樣或寫入途中的 A 貓；`hold` 之後的下一次會等到 `go()`。 */
  async function held(at: 'clock' | 'beforeSet') {
    let gate: Promise<void> | null = null;
    let open: () => void = () => undefined;
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const p = page(store, { [at]: async () => gate ?? undefined });
    const { close } = await p.boot();
    p.io.now = T0 + 6 * HOUR;
    p.io.sets = 0;
    p.seen.logs.length = 0;
    const hold = () => (gate = new Promise<void>((r) => (open = r)));
    const go = async () => {
      gate = null;
      open();
      await settle();
    };
    return { p, store, close, hold, go };
  }

  it('取樣時清除資料：不寫存檔、不記錯誤、不提示，舊貓不復活', async () => {
    const { p, store, close, hold, go } = await held('clock');
    hold();
    await p.setAppState('active');
    await p.host.release();
    close();
    store.clear();
    await go();
    expect(p.io.sets).toBe(0);
    expect(store.size).toBe(0);
    expect(p.seen.notices).toEqual([]);
    expect(p.seen.logs).toEqual([]);
    expect(p.seen.needs).toBeNull();
    expect(p.seen.care).toBeNull();
  });

  it('取樣時換貓：存檔與畫面都只有新貓', async () => {
    const { p, store, close, hold, go } = await held('clock');
    hold();
    await p.setAppState('active');
    close();
    p.host.openAdopted({ adopted: catB, bootSave: null, sample: { wallMs: p.io.now, timezoneOffsetMinutes: TZ } });
    await go();
    expect(JSON.parse(store.get(ADOPTED_STORAGE_KEY)!)).toMatchObject({ name: '小黑' });
    expect(p.pet()!.id).toBe(kittenB.kitten.kittenId);
    expect(p.seen.needs).toEqual(p.sessions.getSession()!.getNeedsAndCoins());
    expect(p.seen.notices).toEqual([]);
    expect(p.seen.logs).toEqual([]);
  });

  it('寫入途中重置：等寫完才算停用，之後不再更新畫面', async () => {
    const { p, store, close, hold, go } = await held('beforeSet');
    hold();
    await p.setAppState('active');
    const released = p.host.release().then(() => store.clear());
    close();
    await go();
    await released;
    expect(store.size).toBe(0);
    expect(p.seen.needs).toBeNull();
    expect(p.seen.care).toBeNull();
    expect(p.seen.notices).toEqual([]);
  });

  it('互動結算途中換貓：舊貓的數值與存檔都不會出現', async () => {
    const { p, store, close, hold, go } = await held('clock');
    hold();
    const eaten = p.host.interact('eat');
    await settle();
    await p.host.release();
    close();
    store.clear();
    await go();
    expect(await eaten).toEqual({ ok: false, message: '' });
    expect(store.size).toBe(0);
    expect(p.seen.needs).toBeNull();
    expect(p.seen.care).toBeNull();
  });

  it('真正的存檔失敗：仍記錄並提示', async () => {
    const { p } = await held('clock');
    p.io.fail = true;
    await p.setAppState('active');
    expect(p.seen.notices).toEqual([SAVE_FAILED_MESSAGE]);
    expect(p.seen.logs.join()).toContain('回前景寫回失敗');
  });
});

describe('兩個分頁', () => {
  it('另一頁互動後：這一頁載入最新進度，之後的互動不會蓋掉', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const a = page(store, { web: true });
    const b = page(store, { web: true });
    await a.boot();
    await b.boot();
    a.io.now = b.io.now = T0 + 1000;
    expect((await a.host.interact('eat')).ok).toBe(true);
    const eaten = a.pet()!.needs.hunger;
    await b.notify();
    expect(b.pet()!.needs.hunger).toBeCloseTo(eaten, 6);
    b.io.now = T0 + 2000;
    expect((await b.host.interact('pet')).ok).toBe(true);
    const text = JSON.parse(store.get(ADOPTED_STORAGE_KEY)!) as { gameState: AdoptedGameState };
    expect(text.gameState.pet.needs.hunger).toBeCloseTo(eaten, 1);
    expect(b.onReplaced).not.toHaveBeenCalled();
  });

  it('沒收到通知就互動：結算前仍會先載入最新進度', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const a = page(store, { web: true });
    const b = page(store, { web: true });
    await a.boot();
    await b.boot();
    a.io.now = b.io.now = T0 + 1000;
    await a.host.interact('eat');
    const eaten = a.pet()!.needs.hunger;
    await b.host.interact('pet');
    expect(b.pet()!.needs.hunger).toBeCloseTo(eaten, 1);
  });

  it.each([
    ['清除', undefined],
    ['換成另一隻', saved(catB)],
  ])('另一頁%s：停用本頁並要求重新載入，不寫回舊貓', async (_n, text) => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const p = page(store, { web: true });
    await p.boot();
    if (text === undefined) store.delete(ADOPTED_STORAGE_KEY);
    else store.set(ADOPTED_STORAGE_KEY, text);
    await p.notify();
    expect(p.onReplaced).toHaveBeenCalledTimes(1);
    expect((await p.host.interact('eat')).ok).toBe(false);
    expect(store.get(ADOPTED_STORAGE_KEY)).toBe(text);
  });

  it('本頁還沒領養、另一頁已領養：要求重新載入', async () => {
    const store = new Map<string, string>();
    const p = page(store, { web: true });
    p.host.start();
    store.set(ADOPTED_STORAGE_KEY, saved(catA));
    await p.notify();
    expect(p.onReplaced).toHaveBeenCalledTimes(1);
  });

  it('被舊網頁寫回 v1：保留本頁進度，下一次存檔恢復 v2', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const p = page(store, { web: true });
    await p.boot();
    p.io.now = T0 + 1000;
    await p.host.interact('eat');
    const eaten = p.pet()!.needs.hunger;
    store.set(ADOPTED_STORAGE_KEY, serializeAdopted(catA));
    await p.notify();
    expect(p.pet()!.needs.hunger).toBeCloseTo(eaten, 6);
    await p.host.interact('pet');
    expect(JSON.parse(store.get(ADOPTED_STORAGE_KEY)!)).toMatchObject({ adoptedSaveVersion: 2 });
  });
});

describe('危急旗標', () => {
  it('轉送 Game Core 的旗標；舞台重建後重送', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA, stateOf(catA, withHealth(20)))]]));
    await p.boot();
    const actual = p.sessions.getSession()!.getEngine().getViewModel().display.isHealthCritical;
    expect(actual).toBe(true);
    expect(p.seen.critical.at(-1)).toBe(true);
    const n = p.seen.critical.length;
    p.host.resyncCritical();
    await settle();
    expect(p.seen.critical.length).toBe(n + 1);
  });
});

/** 貓砂盆走動（#416）：Game Core 的如廁結算另案，這裡在推進結果與 view model 上補上事件與「太久沒清」。 */
describe('走去貓砂盆的時機', () => {
  async function litterPage(opt: Parameters<typeof page>[1] = {}, cat = catA) {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(cat)]]), opt);
    await p.boot(cat);
    const fake = { usedAt: null as number | null, overdue: false };
    const rig = () => {
      const sess = p.sessions.getSession()!;
      const engine = sess.getEngine();
      const rigged = { ...engine, getViewModel: () => ({ ...engine.getViewModel(), litterBox: { pee: 1, poop: 0, overdue: fake.overdue } }) };
      Object.assign(sess, { getEngine: () => rigged });
      for (const key of ['advanceInMemory', 'advanceToForeground'] as const) {
        const real: typeof sess.advanceInMemory = sess[key].bind(sess);
        Object.assign(sess, {
          [key]: async (...args: Parameters<typeof real>) => {
            const r = await real(...args);
            const at = fake.usedAt;
            if (!r.ok || at === null) return r;
            fake.usedAt = null; // 事件只會出現在推進到它的那一次
            return { ...r, result: { ...r.result, events: [...r.result.events, { type: 'LitterBoxUsed', timestamp: at, kind: 'pee' }] } };
          },
        });
      }
    };
    rig();
    const seen = { visits: 0, cancels: 0, accept: true, order: [] as string[] };
    const play = () =>
      p.host.playIdle(() => seen.order.push('pose'), {
        visit: () => {
          seen.order.push('visit');
          if (seen.accept) seen.visits++;
          return seen.accept;
        },
        cancel: () => seen.cancels++,
      });
    const stop = play();
    await settle();
    const after = async (ms: number) => {
      p.io.now += ms;
      await p.fireTimers();
    };
    return { ...p, fake, seen, stop, play, rig, after };
  }

  it('剛上完廁所：換好姿勢後走一次，之後不再走', async () => {
    const p = await litterPage();
    p.fake.usedAt = p.io.now + 500;
    p.seen.order.length = 0;
    await p.after(1000);
    expect(p.seen.order).toEqual(['pose', 'visit']);
    await p.after(1000);
    expect(p.seen.visits).toBe(1);
  });

  it('前景定時推進先結算到的如廁：下一次詢問就走', async () => {
    const p = await litterPage();
    p.fake.usedAt = p.io.now + 500;
    p.io.now += 1000;
    await p.tick();
    expect(p.seen.visits).toBe(0);
    await p.after(0);
    expect(p.seen.visits).toBe(1);
  });

  it.each([
    [90_000, 1],
    [90_001, 0],
  ])('如廁後 %i ms 才處理到：走 %i 次', async (late, visits) => {
    const p = await litterPage();
    p.fake.usedAt = p.io.now + 1;
    await p.after(late + 1);
    expect(p.seen.visits).toBe(visits);
  });

  it('不晚於開啟時第一個樣本的如廁：不走', async () => {
    const p = await litterPage();
    p.fake.usedAt = p.io.now;
    await p.after(1000);
    expect(p.seen.visits).toBe(0);
  });

  it('當下走不了：不補走', async () => {
    const p = await litterPage();
    p.seen.accept = false;
    p.fake.usedAt = p.io.now + 500;
    await p.after(1000);
    p.seen.accept = true;
    await p.after(1000);
    expect(p.seen.visits).toBe(0);
  });

  it('背景期間的如廁在回前景時結算：不走；回來之後新的如廁才走', async () => {
    const p = await litterPage();
    const cancels = p.seen.cancels;
    await p.setAppState('background');
    expect(p.seen.cancels).toBe(cancels + 1);
    p.io.now += 30_000;
    p.fake.usedAt = p.io.now - 5000;
    await p.setAppState('active');
    await p.after(1000);
    expect(p.fake.usedAt).toBeNull();
    expect(p.seen.visits).toBe(0);
    p.fake.usedAt = p.io.now + 500;
    await p.after(1000);
    expect(p.seen.visits).toBe(1);
  });

  it('進背景前取的樣本回來才處理：不當作本次回前景的起點', async () => {
    let gate: Promise<void> | null = null;
    let open = () => undefined as void;
    const p = await litterPage({ clock: async () => gate ?? undefined });
    gate = new Promise((r) => (open = r));
    p.io.now += 1000;
    await p.fireTimers(); // 停在取樣途中
    await p.setAppState('background');
    p.io.now += 30_000;
    await p.setAppState('active');
    p.fake.usedAt = p.io.now - 5000;
    gate = null;
    open();
    await settle();
    await p.after(1000);
    expect(p.seen.visits).toBe(0);
  });

  it('太久沒清：滿 2 分鐘走一次，之後每 2 分鐘一次；清掉就不走', async () => {
    const p = await litterPage();
    p.fake.overdue = true;
    await p.after(1000); // 開始計時
    await p.after(119_999);
    expect(p.seen.visits).toBe(0);
    await p.after(1);
    expect(p.seen.visits).toBe(1);
    await p.after(119_999);
    expect(p.seen.visits).toBe(1);
    await p.after(1);
    expect(p.seen.visits).toBe(2);
    p.fake.overdue = false;
    await p.after(120_000);
    p.fake.overdue = true;
    await p.after(1000);
    expect(p.seen.visits).toBe(2);
  });

  it('太久沒清但當下走不了：下次詢問再試', async () => {
    const p = await litterPage();
    p.fake.overdue = true;
    await p.after(1000);
    p.seen.accept = false;
    await p.after(120_000);
    p.seen.accept = true;
    await p.after(1000);
    expect(p.seen.visits).toBe(1);
  });

  it('太久沒清：剛上完廁所走過後重新計時；進背景也重新計時', async () => {
    const p = await litterPage();
    p.fake.overdue = true;
    await p.after(1000);
    p.fake.usedAt = p.io.now + 60_000;
    await p.after(60_000);
    expect(p.seen.visits).toBe(1);
    await p.after(119_000);
    expect(p.seen.visits).toBe(1);
    await p.setAppState('background');
    await p.setAppState('active');
    await p.after(119_000);
    expect(p.seen.visits).toBe(1);
    await p.after(1000);
    expect(p.seen.visits).toBe(2);
  });

  it('離開首頁：停止走動，計時器全部清掉；重新進入從頭計算', async () => {
    const p = await litterPage();
    p.fake.overdue = true;
    await p.after(1000);
    await p.after(60_000);
    const cancels = p.seen.cancels;
    p.stop();
    expect(p.seen.cancels).toBe(cancels + 1);
    expect(p.timers.size).toBe(0);
    p.fake.usedAt = p.io.now + 500;
    p.io.now += 1000;
    await p.tick();
    p.play();
    await settle();
    await p.after(60_000);
    expect(p.seen.visits).toBe(0);
  });

  it('換貓：前一隻的起點與計時不沿用', async () => {
    const p = await litterPage();
    p.fake.overdue = true;
    await p.after(1000);
    p.host.openAdopted({ adopted: catB, bootSave: null, sample: { wallMs: p.io.now, timezoneOffsetMinutes: TZ } });
    await settle();
    p.rig();
    expect(p.pet()?.id).toBe(kittenB.kitten.kittenId);
    p.fake.usedAt = p.io.now + 60_000;
    await p.after(120_000);
    expect(p.seen.visits).toBe(0);
    await p.after(119_999);
    expect(p.seen.visits).toBe(0);
    await p.after(1);
    expect(p.seen.visits).toBe(1);
  });

  it('開啟減少動態：停止正在進行的走動，之後如廁也不走過去；關閉後恢復', async () => {
    let reduced = false;
    const p = await litterPage({ reducedMotion: () => reduced });
    const cancels = p.seen.cancels;
    reduced = true;
    p.host.refreshPose();
    await settle();
    await p.after(1000);
    expect(p.seen.cancels).toBe(cancels + 1);
    p.fake.usedAt = p.io.now + 500;
    await p.after(1000);
    expect(p.seen.visits).toBe(0);
    reduced = false;
    p.fake.usedAt = p.io.now + 500;
    await p.after(1000);
    expect(p.seen.visits).toBe(1);
  });
});

describe('沒互動時的動作', () => {
  it('首頁可見時詢問、不寫存檔；背景停止、回前景繼續、離開後不再回報', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]));
    await p.boot();
    const sets = p.io.sets;
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    expect(p.seen.poses.length).toBe(1);
    p.io.now += 1000;
    await p.fireTimers();
    expect(p.seen.poses.length).toBe(2);
    expect(p.io.sets).toBe(sets);

    await p.setAppState('background');
    expect(p.timers.size).toBe(0);
    await p.setAppState('active');
    expect(p.seen.poses.length).toBe(3);

    stop();
    expect(p.timers.size).toBe(0);
    await p.fireTimers();
    expect(p.seen.poses.length).toBe(3);
  });

  it('深夜：貓會自己睡著', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]));
    p.io.now = T0 + 14 * HOUR; // 台北 02:00
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    for (let i = 0; i < 600 && p.seen.poses.at(-1)?.isSleeping !== true; i++) {
      p.io.now += 1000;
      const due = [...p.timers.values()];
      p.timers.clear();
      for (const fn of due) fn();
      await new Promise<void>((r) => setImmediate(r));
    }
    expect(p.seen.poses.at(-1)?.isSleeping).toBe(true);
    stop();
  });
});

describe('貓碗與連續照顧', () => {
  const HUNGRY = (s: AdoptedGameState): AdoptedGameState => ({ ...s, pet: { ...s.pet, needs: { ...s.pet.needs, hunger: 45, hydration: 90 } } });
  const bootWith = async (patch: (s: AdoptedGameState) => AdoptedGameState = (s) => s, now = T0) => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA, stateOf(catA, patch))]]));
    p.io.now = now;
    await p.boot();
    return p;
  };

  it('餵食＝裝滿免費飼料：餓了會立刻吃到飽（2 份）並播吃的姿勢；喝水同理', async () => {
    const p = await bootWith(HUNGRY);
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    expect(p.seen.care!.bowls.food).toMatchObject({ servings: 0, fill: 'empty', freshness: null });
    const r = await p.host.interact('eat');
    await settle();
    expect(r).toMatchObject({ ok: true, care: { bowl: 'filled', reward: 0 } });
    expect(p.seen.care!.bowls.food).toMatchObject({ itemId: 'free_basic_kibble', servings: 1, freshness: 'fresh' });
    expect(p.seen.poses.at(-1)!.rive.coreAnimIndex).toBe(4);
    await p.host.interact('water');
    expect(p.seen.care!.bowls.water).toMatchObject({ itemId: 'free_fresh_water', servings: 4, fill: 'full' });
    expect(p.seen.care!.streak).toMatchObject({ fed: true, watered: true, interacted: false, days: 0 });
    stop();
  });

  it('滿碗再放回報還是滿的；倒掉後為空碗；重新開啟沿用碗內份數', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA, stateOf(catA, (s) => ({ ...s, pet: { ...s.pet, needs: { ...s.pet.needs, hunger: 100, hydration: 100 } } })))]]);
    const a = page(store);
    await a.boot();
    await a.host.interact('water');
    expect(await a.host.interact('water')).toMatchObject({ ok: true, care: { bowl: 'full' } });
    const b = page(store);
    await b.boot();
    expect(b.seen.care!.bowls.water.servings).toBe(4);
    expect(await b.host.interact('empty_water')).toMatchObject({ ok: true, care: { bowl: 'emptied' } });
    expect(b.seen.care!.bowls.water).toMatchObject({ servings: 0, freshness: null });
  });

  it('連續 3 天完成餵食、喝水、陪伴：第 3 天湊齊時加 60 積分', async () => {
    const p = await bootWith();
    const rewards: number[] = [];
    for (let day = 0; day < 3; day++) {
      p.io.now = T0 + day * 24 * HOUR + 60_000;
      for (const kind of ['eat', 'water', 'pet'] as const) {
        const r = await p.host.interact(kind);
        if (!r.ok) throw new Error(r.message);
        rewards.push(r.care!.reward);
      }
      expect(p.seen.care!.streak).toEqual({ days: day + 1, fed: true, watered: true, interacted: true });
    }
    expect(rewards).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 60]);
  });

  it('玩耍走既有規則：心情與積分增加，並算入當天陪伴', async () => {
    const p = await bootWith((s) => ({ ...s, pet: { ...s.pet, needs: { ...s.pet.needs, mood: 50 } } }));
    const before = p.pet()!;
    expect((await p.host.interact('play')).ok).toBe(true);
    expect(p.pet()!.needs.mood).toBeGreaterThan(before.needs.mood);
    expect(p.pet()!.coins).toBeGreaterThan(before.coins);
    expect(p.seen.care!.streak.interacted).toBe(true);
  });

  it('中斷一天後，進度立即顯示 0 天', async () => {
    const p = await bootWith();
    for (const kind of ['eat', 'water', 'pet'] as const) await p.host.interact(kind);
    expect(p.seen.care!.streak.days).toBe(1);
    p.io.now = T0 + 48 * HOUR;
    await p.host.resume();
    expect(p.seen.care!.streak).toEqual({ days: 0, fed: false, watered: false, interacted: false });
  });

  it('碗裡是還能吃的背包食物：倒掉或換免費飼料要先確認；免費飼料不用', async () => {
    const paid = config.foodCatalog.items.find((i) => i.vendorInfo.productType !== 'free' && i.gameBalance.category !== 'water')!;
    const p = await bootWith((s) => ({ ...s, pet: { ...s.pet, needs: { ...s.pet.needs, hunger: 100, hydration: 100 }, foodBowl: { itemId: paid.itemId, servings: 1, placedAt: T0 } } }));
    expect(p.host.needsBowlConfirm('food', 'empty')).toBe(true);
    expect(p.host.needsBowlConfirm('food', 'fill')).toBe(true);
    await p.host.interact('eat');
    expect(p.seen.care!.bowls.food.itemId).toBe('free_basic_kibble');
    expect(p.host.needsBowlConfirm('food', 'empty')).toBe(false);
  });
});

describe('拖曳放下與心情愛心', () => {
  const ABLE = { canWalk: true, canJump: true, onPlatform: true };
  const boot = async (patch: (s: AdoptedGameState) => AdoptedGameState = (s) => s) => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA, stateOf(catA, patch))]]), { affordances: () => ABLE });
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    return { p, stop, last: () => p.seen.poses.at(-1)! };
  };
  const step = async (p: ReturnType<typeof page>, ms: number) => {
    p.io.now += ms;
    await p.fireTimers();
  };

  it('放下站穩後先站 1.5 秒再走，不寫存檔也不生氣；之後不再重複', async () => {
    const { p, stop, last } = await boot();
    const { sets } = p.io;
    p.host.finishJump(true);
    await settle();
    const engine = p.sessions.getSession()!.getEngine();
    expect(last()).toMatchObject({ motion: 'hold', isSleeping: false });
    expect(engine.getBehaviorState().activeCategory).toBe('IDLE_AND_PATROL');
    await step(p, 1400);
    expect(last().motion).toBe('hold');
    await step(p, 100);
    expect(last().motion).toBe('walk');
    await step(p, 3900);
    expect(last().motion).toBe('walk');
    expect(p.io.sets).toBe(sets);
    stop();
  });

  it('只有玩家放下才帶 afterDrag；推進失敗時下次詢問再送一次', async () => {
    const { p, stop } = await boot();
    const sess = p.sessions.getSession()!;
    const landed = vi.spyOn(sess, 'finishJump');
    p.host.finishJump();
    await settle();
    expect(landed.mock.calls.some((c) => c[2] === true)).toBe(false);
    landed.mockClear();
    landed.mockResolvedValueOnce({ ok: false, kind: 'ENGINE_ERROR' } as unknown as Awaited<ReturnType<typeof sess.finishJump>>);
    p.host.finishJump(true);
    await settle();
    await step(p, 10);
    await step(p, 10);
    expect(landed.mock.calls.map((c) => c[2])).toEqual([true, true]);
    stop();
  });

  it('心情好時，抽中的 30 秒段開頭顯示愛心 2 秒；決策與動作不變', async () => {
    const seed = stateOf(catA).pet.genetics.seed;
    let slot = moodHeartSlot(T0) + 1;
    while (!rollMoodHeart(seed, slot)) slot++;
    const at = slot * 30_000;
    const run = async (mood: number) => {
      const { p, stop } = await boot((s) => ({ ...s, pet: { ...s.pet, needs: { hunger: 100, hydration: 100, mood }, health: 100 } }));
      p.io.now = at - 1000;
      p.host.finishJump(true); // 先站再走，這段期間決策本身沒有圖示
      await settle();
      const sess = p.sessions.getSession()!;
      const read = (now: number) => {
        const s = readSnapshot(sess, now);
        return [s.decision.iconIds, s.iconChangesAt] as const;
      };
      const before = sess.getEngine().getLastDecision();
      const result = { category: sess.getEngine().getBehaviorState().activeCategory, reads: [at - 1, at, at + 1999, at + 2000].map(read) };
      expect(sess.getEngine().getLastDecision()).toEqual(before);
      stop();
      return result;
    };
    expect(await run(100)).toEqual({ category: 'IDLE_AND_PATROL', reads: [[[], at], [['heart'], at + 2000], [['heart'], at + 2000], [[], at + 30_000]] });
    expect((await run(60)).reads.flatMap(([icons]) => icons)).toEqual([]);
  });
});

describe('首頁跳躍（#333）', () => {
  /** 往後推進，直到最新姿勢符合條件；回傳是否找到。 */
  const until = async (p: ReturnType<typeof page>, found: () => boolean, tries = 400): Promise<boolean> => {
    for (let i = 0; i < tries && !found(); i++) {
      p.io.now += 5000;
      await p.fireTimers();
    }
    return found();
  };

  it('能跳時會選到跳；落地前維持同一個決策，落地後換下一個動作且不寫存檔', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]), { affordances: () => ({ canWalk: true, canJump: true, onPlatform: true }) });
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    const last = () => p.seen.poses.at(-1)!;
    expect(await until(p, () => last().motion === 'jump')).toBe(true);
    const { key } = last();
    p.io.now += 5000;
    await p.fireTimers();
    expect(last().key).toBe(key);
    const { sets } = p.io;
    p.host.finishJump();
    await settle();
    expect(last().key).not.toBe(key);
    expect(p.io.sets).toBe(sets);
    stop();
  });

  it('落地後的下一個決策不會又是跳（PRD §8.B.5：同一動作不連續）；之後仍會再跳', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]), { affordances: () => ({ canWalk: true, canJump: true, onPlatform: true }) });
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    const last = () => p.seen.poses.at(-1)!;
    for (let landings = 0; landings < 8; landings++) {
      expect(await until(p, () => last().motion === 'jump')).toBe(true);
      const before = last().key;
      p.host.finishJump(); // 時間沒有前進，下一個決策與上一個同一毫秒開始
      await settle();
      expect(last().motion).not.toBe('jump');
      expect(last().key).not.toBe(before);
    }
    stop();
  });

  it('決定跳之後變成不能跳（例如開啟減少動態效果）：不會卡在跳躍決策', async () => {
    let can = true;
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]), { affordances: () => (can ? { canWalk: true, canJump: true, onPlatform: true } : NO_AFFORDANCES) });
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    expect(await until(p, () => p.seen.poses.at(-1)!.motion === 'jump')).toBe(true);
    can = false;
    await p.fireTimers();
    expect(p.sessions.getSession()!.getEngine().getLastDecision().locomotion).not.toBe('jump');
    const from = p.seen.poses.length;
    await until(p, () => false, 15);
    expect(p.seen.poses.slice(from).every((x) => x.motion === 'hold')).toBe(true);
    stop();
  });

  it('走路途中開啟減少動態效果：立即重新詢問就停下，不必等下一次定時詢問', async () => {
    let can = true;
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]), { affordances: () => (can ? { canWalk: true, canJump: false, onPlatform: true } : NO_AFFORDANCES) });
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    expect(await until(p, () => p.seen.poses.at(-1)!.motion === 'walk')).toBe(true);
    can = false;
    await settle();
    expect(p.seen.poses.at(-1)!.motion).toBe('walk');
    p.host.refreshPose();
    await settle();
    expect(p.seen.poses.at(-1)!).toMatchObject({ motion: 'hold', rive: { coreAnimIndex: 0 } });
    stop();
  });

  it('不能跳時從不選到跳', async () => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]));
    await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    await until(p, () => false, 30);
    expect(p.seen.poses.every((x) => x.motion === 'hold')).toBe(true);
    stop();
  });
});

describe('家門（#370）', () => {
  const open = async (store: Map<string, string>) => {
    const p = page(store);
    await p.boot();
    return p;
  };
  const door = (p: Awaited<ReturnType<typeof open>>) => [p.pet()!.homeDoor!.locked, p.seen.care!.doorLocked];

  it('預設上鎖；切換後存檔，重開沿用', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const p = await open(store);
    expect(door(p)).toEqual([true, true]);
    expect((await p.host.interact('unlock_door')).ok).toBe(true);
    expect(door(p)).toEqual([false, false]);
    const again = await open(store);
    expect(door(again)).toEqual([false, false]);
    expect((await again.host.interact('lock_door')).ok).toBe(true);
    expect(door(await open(store))).toEqual([true, true]);
  });

  it('存檔失敗：回到原狀並回報失敗', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const p = await open(store);
    const text = store.get(ADOPTED_STORAGE_KEY);
    p.io.fail = true;
    expect((await p.host.interact('unlock_door')).ok).toBe(false);
    expect(door(p)).toEqual([true, true]);
    expect(store.get(ADOPTED_STORAGE_KEY)).toBe(text);
  });

  it('較新版本的存檔：不能切換、不寫入', async () => {
    const text = JSON.stringify({ ...JSON.parse(saved(catA)), adoptedSaveVersion: 99 });
    const store = new Map([[ADOPTED_STORAGE_KEY, text]]);
    const p = await open(store);
    expect(await p.host.interact('unlock_door')).toEqual({ ok: false, message: FUTURE_SAVE_NOTICE });
    expect(store.get(ADOPTED_STORAGE_KEY)).toBe(text);
  });
});

describe('自己出門與叫回家（#370）', () => {
  const idA = kittenA.kitten.kittenId;
  const opened = stateOf(catA, (s) => ({ ...s, pet: { ...s.pet, homeDoor: { locked: false, lastCheckedSlot: null } } }));
  /** 從 T0 起第一個判定結果符合的時段開始時間；最多找一天，需求仍足夠。 */
  const slotTime = (go: boolean): number => {
    for (let at = T0; at < T0 + 6 * HOUR; at += HOME_DOOR_SLOT_MS) {
      const s = { ...opened, pet: { ...opened.pet, lastSimulatedAt: at } };
      if (rollOuting(s.pet, homeDoorSlot(at)) === go) return at;
    }
    throw new Error('找不到符合的時段');
  };
  const away = async (at: number, store = new Map([[ADOPTED_STORAGE_KEY, saved(catA, opened)]])) => {
    const p = page(store);
    await p.boot();
    await p.setAppState('background');
    p.io.now = at;
    p.io.sets = 0;
    return { ...p, store };
  };
  const slotOf = (store: Map<string, string>) => JSON.parse(store.get(ADOPTED_STORAGE_KEY)!).gameState.pet.homeDoor.lastCheckedSlot as number | null;

  it('判定成立：先存檔再回報出門；同一時段只判定一次', async () => {
    const at = slotTime(true);
    const p = await away(at);
    expect(await p.host.checkOuting(idA, true)).toBe(true);
    expect(slotOf(p.store)).toBe(homeDoorSlot(at));
    expect(p.pet()!.lastSimulatedAt).toBe(at);
    expect(await p.host.checkOuting(idA, true)).toBe(false);
  });

  it('判定不成立：留在家，時段照用掉', async () => {
    const at = slotTime(false);
    const p = await away(at);
    expect(await p.host.checkOuting(idA, true)).toBe(false);
    expect(slotOf(p.store)).toBe(homeDoorSlot(at));
  });

  it('沒有懸浮窗權限：不出門，不用掉時段', async () => {
    const p = await away(slotTime(true));
    expect(await p.host.checkOuting(idA, false)).toBe(false);
    expect(await p.host.checkOuting(idA, true)).toBe(true);
  });

  it('存檔失敗：不出門並還原，不顯示提示；同一時段可再判定', async () => {
    const p = await away(slotTime(true));
    const before = p.pet();
    p.io.fail = true;
    expect(await p.host.checkOuting(idA, true)).toBe(false);
    expect(p.pet()).toEqual(before);
    expect(p.seen.notices).toEqual([]);
    p.io.fail = false;
    expect(await p.host.checkOuting(idA, true)).toBe(true);
  });

  it('時鐘回撥：不判定、不寫入', async () => {
    const p = await away(T0 - HOUR);
    expect(await p.host.checkOuting(idA, true)).toBe(false);
    expect(p.io.sets).toBe(0);
  });

  it('輪到判定時已回前景：不判定、不用掉時段', async () => {
    const p = await away(slotTime(true));
    const asked = p.host.checkOuting(idA, true);
    await p.setAppState('active');
    expect(await asked).toBe(false);
    expect(p.pet()!.homeDoor!.lastCheckedSlot).toBeNull();
  });

  it('不是目前這隻貓、存檔版本較新：不判定、不記錄、不寫入', async () => {
    const at = slotTime(true);
    const p = await away(at);
    expect(await p.host.checkOuting(kittenB.kitten.kittenId, true)).toBe(false);
    expect(await p.host.recordHomeReturn(kittenB.kitten.kittenId, 'called')).toBeNull();
    expect(p.io.sets).toBe(0);
    const text = JSON.stringify({ ...JSON.parse(saved(catA)), adoptedSaveVersion: 99 });
    const locked = await away(at, new Map([[ADOPTED_STORAGE_KEY, text]]));
    expect(await locked.host.checkOuting(idA, true)).toBe(false);
    await locked.host.recordHomeReturn(idA, 'called');
    expect(locked.store.get(ADOPTED_STORAGE_KEY)).toBe(text);
  });

  it('叫回家：用掉到下一個時段；存檔失敗時由下一次存檔補上', async () => {
    const at = slotTime(true);
    const p = await away(at);
    p.io.fail = true;
    await p.host.recordHomeReturn(idA, 'called');
    expect(p.pet()!.homeDoor!.lastCheckedSlot).toBe(homeDoorSlot(at) + 1);
    p.io.fail = false;
    expect(await p.host.checkOuting(idA, true)).toBe(false);
    expect(slotOf(p.store)).toBe(homeDoorSlot(at) + 1);
  });

  it('TC-DOOR-04 自己回家吃喝：只用掉離開當下的時段，停留後可再出門，下一個時段重新判定；上鎖則留在家', async () => {
    const at = slotTime(true) - HOME_DOOR_SLOT_MS;
    const p = await away(at);
    await p.host.recordHomeReturn(idA, 'self_feeding');
    expect(slotOf(p.store)).toBe(homeDoorSlot(at));
    expect(await p.host.checkOuting(idA, true)).toBe(false);
    p.io.now = at + 60_000;
    expect(await p.host.canGoOutAgain(idA, true)).toBe(true);
    expect(slotOf(p.store)).toBe(homeDoorSlot(at));
    p.io.now = at + HOME_DOOR_SLOT_MS;
    expect(await p.host.checkOuting(idA, true)).toBe(true);

    const locked = stateOf(catA, (s) => ({ ...s, pet: { ...s.pet, homeDoor: { locked: true, lastCheckedSlot: null } } }));
    const q = await away(at, new Map([[ADOPTED_STORAGE_KEY, saved(catA, locked)]]));
    await q.host.recordHomeReturn(idA, 'self_feeding');
    q.io.now = at + 60_000;
    expect(await q.host.canGoOutAgain(idA, true)).toBe(false);
    q.io.now = at + HOME_DOOR_SLOT_MS;
    expect(await q.host.checkOuting(idA, true)).toBe(false);
  });

  it('TC-DOOR-07 吃完再出門：不擲機率、不用掉時段，補算後存檔；前景、別隻貓、沒有權限、時鐘回撥都不出門', async () => {
    const at = slotTime(false);
    const p = await away(at);
    expect(await p.host.canGoOutAgain(kittenB.kitten.kittenId, true)).toBe(false);
    expect(p.io.sets).toBe(0);
    expect(await p.host.canGoOutAgain(idA, false)).toBe(false);
    expect(await p.host.canGoOutAgain(idA, true)).toBe(true);
    expect(slotOf(p.store)).toBeNull();
    expect(JSON.parse(p.store.get(ADOPTED_STORAGE_KEY)!).gameState.pet.lastSimulatedAt).toBe(at);
    const sets = p.io.sets;
    p.io.now = T0 - HOUR;
    expect(await p.host.canGoOutAgain(idA, true)).toBe(false);
    expect(p.io.sets).toBe(sets);
    p.io.now = at;
    const asked = p.host.canGoOutAgain(idA, true);
    await p.setAppState('active');
    expect(await asked).toBe(false);
  });

  it('TC-DOOR-07 吃完再出門：存檔失敗即還原、留在家', async () => {
    const p = await away(slotTime(true));
    const before = p.pet();
    p.io.fail = true;
    expect(await p.host.canGoOutAgain(idA, true)).toBe(false);
    expect(p.pet()).toEqual(before);
    expect(p.seen.notices).toEqual([]);
  });

  it('回家時間以呼叫當下為準：排在其他工作後面也不會延後', async () => {
    const at = slotTime(true);
    const p = await away(at);
    const outing = p.host.checkOuting(kittenB.kitten.kittenId, true);
    const recorded = p.host.recordHomeReturn(idA, 'self_feeding');
    p.io.now = at + HOME_DOOR_SLOT_MS;
    await Promise.all([outing, recorded]);
    expect(slotOf(p.store)).toBe(homeDoorSlot(at));
  });

  it('回家回報回家時刻與停留時間；存檔失敗仍回報，時鐘回撥則沒有', async () => {
    const at = slotTime(true);
    const p = await away(at);
    expect(await p.host.recordHomeReturn(idA, 'self_feeding')).toEqual({ returnedAt: at, stayMs: homeStayMs(p.pet()!, at) });
    p.io.now = at + 1_000;
    p.io.fail = true;
    expect(await p.host.recordHomeReturn(idA, 'self_feeding')).toEqual({ returnedAt: at + 1_000, stayMs: homeStayMs(p.pet()!, at + 1_000) });
    p.io.fail = false;
    p.io.now = T0 - HOUR;
    expect(await p.host.recordHomeReturn(idA, 'self_feeding')).toBeNull();
  });

  it('等待回家途中叫回：以叫回為準，之後的紀錄不往回改', async () => {
    const at = slotTime(true);
    const p = await away(at);
    await p.host.recordHomeReturn(idA, 'called');
    await p.host.recordHomeReturn(idA, 'self_feeding');
    expect(slotOf(p.store)).toBe(homeDoorSlot(at) + 1);
  });
});

describe('貓咪日記（PRD §8.D.1）', () => {
  const idA = kittenA.kitten.kittenId;
  const withDiary = (store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]])) => {
    const book = new Map<string, string>();
    const clock = { now: T0 };
    const diary = createCatDiary({
      kv: { getItem: async (k) => book.get(k) ?? null, setItem: async (k, v) => void book.set(k, v), removeItem: async (k) => void book.delete(k) },
      sampleClock: async () => ({ wallMs: clock.now, timezoneOffsetMinutes: TZ }),
      log: () => undefined,
    });
    const p = page(store, { diary });
    const go = (now: number): void => void (p.io.now = clock.now = now);
    const items = async () => (await diary.read(idA)).days.flatMap((d) => d.items);
    return { ...p, go, items, texts: async () => (await items()).map((i) => i.text) };
  };

  it('離線補算的事件以發生時間記錄，不是開啟當下', async () => {
    const p = withDiary();
    await p.boot();
    await p.host.interact('eat');
    await p.host.interact('water');
    await p.setAppState('background');
    p.go(T0 + 24 * HOUR);
    await p.setAppState('active');
    const away = (await p.items()).filter((i) => Number(i.key.split('-')[0]) > T0);
    expect(away.map((i) => i.text)).toEqual(expect.arrayContaining(['自己吃了飯', '自己喝了水']));
    expect(away.every((i) => Number(i.key.split('-')[0]) < p.io.now - HOUR)).toBe(true);
  });

  it('回家連同原因記錄；存檔失敗也要記', async () => {
    const p = withDiary();
    await p.boot();
    await p.host.recordHomeReturn(idA, 'called');
    p.io.fail = true;
    await p.host.recordHomeReturn(idA, 'self_feeding');
    await settle();
    expect([...(await p.texts())].sort()).toEqual(['自己回家吃喝', '被你叫回家'].sort());
  });

  it('出門只認目前這隻貓', async () => {
    const p = withDiary();
    await p.boot();
    await p.host.recordWentOut(kittenB.kitten.kittenId, true);
    expect(await p.texts()).toEqual([]);
    await p.host.recordWentOut(idA, false);
    expect(await p.texts()).toEqual(['出門玩']);
  });

  it('自己出門才算好奇，並寫進存檔；玩家手動放養不算', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA)]]);
    const days = (): unknown => JSON.parse(store.get(ADOPTED_STORAGE_KEY)!).gameState.pet.traitDays?.curiosity;
    const p = withDiary(store);
    await p.boot();
    await p.host.recordWentOut(idA, false);
    expect(days()).toBeUndefined();
    await p.host.recordWentOut(idA, true);
    expect(days()).toHaveLength(1);
  });

  it('離開領養才清空日記；單純停用不清', async () => {
    const p = withDiary();
    await p.boot();
    await p.host.recordWentOut(idA, false);
    await p.host.release();
    expect(await p.texts()).toEqual(['出門玩']);
    await p.host.forget();
    expect(await p.texts()).toEqual([]);
  });
});

describe('丟玩具（PRD §8.D；SHINUAN-HOME-LIFE-01 球 A）', () => {
  /** 台北時間 02:00，貓在睡覺。 */
  const NIGHT = T0 + 14 * HOUR;
  const who = (at: number, curiosity: number, laziness: number) =>
    stateOf(catA, (s) => ({
      ...s,
      pet: { ...s.pet, lastSimulatedAt: at, basePersonality: { ...s.pet.basePersonality, curiosity, laziness }, needs: { hunger: 90, hydration: 90, mood: 60 } },
    }));
  type Pet = AdoptedGameState['pet'];
  const awake = rollToyJoin;
  const asleep = (pet: Pet, t: number) => rollToySleep(pet, t, TZ);
  /** 自 `from` 起第一個判定結果為 `joined` 的時間。 */
  const find = (pet: Pet, roll: (pet: Pet, t: number) => boolean, from: number, joined: boolean): number => {
    for (let t = from; t < from + 2_000; t++) if (roll(pet, t) === joined) return t;
    throw new Error('找不到符合的時間');
  };
  const bootAt = async (state: AdoptedGameState, opt: Parameters<typeof page>[1] = {}) => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA, state)]]);
    const types: string[] = [];
    const diary = { record: async (_id: string, events: readonly { readonly type: string }[]) => void types.push(...events.map((e) => e.type)), recordWentOut: async () => undefined, countHabit: async () => undefined, clear: async () => undefined };
    const p = page(store, { diary, ...opt });
    p.io.now = state.pet.lastSimulatedAt;
    await p.boot();
    p.io.sets = 0;
    types.length = 0;
    return { ...p, store, types, count: (type: string) => types.filter((t) => t === type).length };
  };

  it('在家醒著：照 Game Core 判定回報並存檔；答應本身不加心情與積分，開始玩才套用一次', async () => {
    const state = who(T0, 50, 50);
    const p = await bootAt(state);
    p.io.now = find(state.pet, awake, T0 + 1, false);
    expect(await p.host.throwToy()).toEqual({ ok: true, joined: false, situation: 'awake', hiss: false });
    p.io.now = find(state.pet, awake, p.io.now + 1, true);
    expect(await p.host.throwToy()).toEqual({ ok: true, joined: true, situation: 'awake', hiss: false });
    expect(p.io.sets).toBe(2);
    expect(p.pet()!.needs.mood).toBeCloseTo(60, 2);
    expect(p.pet()!.coins).toBe(state.pet.coins);
    expect(p.seen.care!.streak.interacted).toBe(false);
    expect(p.count('PetPlayed')).toBe(0);
    p.io.now += 2_000;
    expect((await p.host.interact('play')).ok).toBe(true);
    expect(p.count('PetPlayed')).toBe(1);
    expect(p.pet()!.needs.mood).toBeGreaterThan(60);
    expect(p.seen.care!.streak.interacted).toBe(true);
  });

  it('睡著答應：立即播醒來的姿勢，隨後的陪玩有效；已排入陪玩時不再判定、不存檔', async () => {
    const state = who(NIGHT, 100, 0);
    const p = await bootAt(state);
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    expect(p.seen.poses.at(-1)!.isSleeping).toBe(true);
    p.io.now = find(state.pet, asleep, NIGHT + 1, true);
    expect(await p.host.throwToy()).toEqual({ ok: true, joined: true, situation: 'asleep', hiss: false });
    await settle();
    expect(p.seen.poses.at(-1)!.isSleeping).toBe(false);
    p.io.now += 100; // 還在醒來：陪玩排在後面播
    expect((await p.host.interact('play')).ok).toBe(true);
    expect(p.count('PetPlayed')).toBe(1);
    const sets = p.io.sets;
    p.io.now += 1;
    expect(await p.host.throwToy()).toMatchObject({ ok: true, joined: true });
    expect(p.io.sets).toBe(sets);
    expect(p.count('ToyThrown')).toBe(1);
    stop();
  });

  it('睡著一直被吵：第 4 次生氣並回報哈氣，心情 -3，只生氣一次', async () => {
    const state = who(NIGHT, 0, 100);
    const p = await bootAt(state);
    const hisses: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      p.io.now = find(state.pet, asleep, NIGHT + 1 + i * 1_000, false);
      const r = await p.host.throwToy();
      if (!r.ok) throw new Error(r.message);
      expect(r).toMatchObject({ joined: false, situation: 'asleep' });
      hisses.push(r.hiss);
    }
    expect(hisses).toEqual([false, false, false, true]);
    expect(p.pet()!.needs.mood).toBeCloseTo(57, 1);
    expect(p.seen.needs!.mood).toBe(p.pet()!.needs.mood);
    expect(p.count('SleepDisturbed')).toBe(1);
  });

  it('在外面：依在外的機率判定；答應才有因玩球回家的事件，出門時段不變', async () => {
    const state = who(T0, 50, 50);
    const p = await bootAt(state);
    const door = p.pet()!.homeDoor;
    p.io.now = find(state.pet, rollToyAway, T0 + 1, false);
    expect(await p.host.throwToy('away')).toEqual({ ok: true, joined: false, situation: 'away', hiss: false });
    expect(p.count('PetReturnedHome')).toBe(0);
    p.io.now = find(state.pet, rollToyAway, p.io.now + 1, true);
    const stay = { returnedAt: p.io.now, stayMs: homeStayMs(state.pet, p.io.now) };
    expect(await p.host.throwToy('away')).toMatchObject({ ok: true, joined: true, situation: 'away', stay });
    expect(p.count('PetReturnedHome')).toBe(1);
    expect(p.pet()!.homeDoor).toEqual(door);
  });

  it('在外面正生氣：本來會答應也不回家，回報生氣；氣完照常判定', async () => {
    const state = who(T0, 50, 50);
    const p = await bootAt(state);
    for (let i = 1; i <= 4; i++) {
      p.io.now = T0 + i * 300;
      await p.host.interact('poke');
    }
    const angryAt = p.io.now;
    p.io.now = find(state.pet, rollToyAway, angryAt + 1, true);
    expect(p.io.now).toBeLessThan(angryAt + BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS);
    expect(await p.host.throwToy('away')).toEqual({ ok: true, joined: false, situation: 'away', hiss: true });
    expect([p.count('ToyThrown'), p.count('PetReturnedHome')]).toEqual([0, 0]);
    p.io.now = find(state.pet, rollToyAway, angryAt + BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS, true);
    expect(await p.host.throwToy('away')).toMatchObject({ joined: true, hiss: false });
  });

  it('存檔失敗、時鐘回撥：回報訊息、狀態不變、沒有事件', async () => {
    const state = who(T0, 100, 0);
    const p = await bootAt(state);
    const before = p.pet();
    p.io.now = T0 + 1_000;
    p.io.fail = true;
    expect(await p.host.throwToy()).toEqual({ ok: false, message: SAVE_FAILED_MESSAGE });
    p.io.fail = false;
    p.io.now = T0 - HOUR;
    expect(await p.host.throwToy()).toEqual({ ok: false, message: CLOCK_ROLLBACK_MESSAGE });
    expect(p.pet()).toEqual(before);
    expect(p.io.sets).toBe(0);
    expect(p.count('ToyThrown')).toBe(0);
  });

  it('取不到時鐘：回報訊息、不存檔', async () => {
    let broken = false;
    const p = await bootAt(who(T0, 100, 0), { clock: async () => (broken ? Promise.reject(new Error('no clock')) : undefined) });
    broken = true;
    expect(await p.host.throwToy()).toEqual({ ok: false, message: '無法取得裝置時鐘：no clock' });
    expect(p.io.sets).toBe(0);
  });

  it('取樣途中重置：回空訊息，不寫入舊貓', async () => {
    let gate: Promise<void> | undefined;
    let open: () => void = () => undefined;
    const p = await bootAt(who(T0, 100, 0), { clock: async () => gate });
    gate = new Promise<void>((r) => (open = r));
    const pending = p.host.throwToy();
    await settle();
    const released = p.host.release();
    open();
    await released;
    expect(await pending).toEqual({ ok: false, message: '' });
    expect(p.io.sets).toBe(0);
  });

  it('存檔版本較新：不判定、不寫入', async () => {
    const text = JSON.stringify({ ...JSON.parse(saved(catA)), adoptedSaveVersion: 99 });
    const store = new Map([[ADOPTED_STORAGE_KEY, text]]);
    const p = page(store);
    await p.boot();
    expect(await p.host.throwToy()).toEqual({ ok: false, message: FUTURE_SAVE_NOTICE });
    expect(store.get(ADOPTED_STORAGE_KEY)).toBe(text);
  });

  it('網頁另一分頁剛互動：先載入最新進度再判定，不蓋掉', async () => {
    const store = new Map([[ADOPTED_STORAGE_KEY, saved(catA, who(T0, 50, 50))]]);
    const a = page(store, { web: true });
    const b = page(store, { web: true });
    await a.boot();
    await b.boot();
    a.io.now = b.io.now = T0 + 1_000;
    await b.host.interact('water');
    const servings = b.seen.care!.bowls.water.servings;
    a.io.now = T0 + 2_000;
    expect((await a.host.throwToy()).ok).toBe(true);
    expect(a.seen.care!.bowls.water.servings).toBe(servings);
    expect(JSON.parse(store.get(ADOPTED_STORAGE_KEY)!).gameState.pet.waterBowl.servings).toBe(servings);
  });
});

describe('貓的自主行為：結算與宿主（PRD §8.B.5、#431）', () => {
  const ABLE: HomeAffordances = { canWalk: true, canJump: false, onPlatform: true };
  const GO = { ...ABLE, destinations: ['toy', 'front', 'aside', 'favorite', 'bowl', 'tap'] } as const;
  const content = stateOf(catA, (s) => ({ ...s, pet: { ...s.pet, needs: { hunger: 100, hydration: 100, mood: 100 }, health: 100 } }));
  const home = async (opt: Parameters<typeof page>[1] = {}) => {
    const p = page(new Map([[ADOPTED_STORAGE_KEY, saved(catA, content)]]), { affordances: () => GO, ...opt });
    const { stop: dispose } = await p.boot();
    const stop = p.host.playIdle((pose) => p.seen.poses.push(pose));
    await settle();
    const sess = p.sessions.getSession()!;
    const engine = sess.getEngine();
    const step = async (ms: number) => {
      p.io.now += ms;
      await p.fireTimers();
    };
    const until = async (found: () => boolean, tries = 3000, ms = 1000): Promise<boolean> => {
      for (let i = 0; i < tries && !found(); i++) await step(ms);
      return found();
    };
    return { ...p, sess, engine, step, until, stop, dispose, variant: () => engine.getBehaviorState().activeVariant };
  };

  it('首頁的互動、丟玩具、定時推進與回前景都帶目前能去的地方；貓在外面時不帶', async () => {
    const p = await home();
    const given = vi.spyOn(p.engine, 'setAffordances');
    const sent = () => given.mock.calls.map((c) => c[0]).filter((a) => a !== undefined);
    const runs: [string, () => Promise<unknown>][] = [
      ['摸', () => p.host.interact('pet')],
      ['倒碗', () => p.host.interact('eat')],
      ['丟玩具', () => p.host.throwToy()],
      ['定時推進', () => p.tick()],
      ['回前景', () => p.host.resume()],
      ['點地板', () => p.host.tapFloor()],
    ];
    for (const [name, run] of runs) {
      given.mockClear();
      await run();
      expect(sent()[0], name).toEqual(GO);
      expect(given.mock.calls.at(-1), name).toEqual([undefined]);
    }
    p.stop();
    await settle();
    given.mockClear();
    await p.host.throwToy('away');
    await p.tick();
    await p.host.resume();
    expect(sent()).toEqual([]);
  });

  it('減少動態：不能走、不能跳、沒有目的地；一路只有靜止姿勢', async () => {
    const p = await home({ reducedMotion: () => true, affordances: () => ({ ...GO, canJump: true }) });
    const given = vi.spyOn(p.engine, 'setAffordances');
    await p.step(1000);
    expect(given.mock.calls[0]![0]).toEqual({ canWalk: false, canJump: false, onPlatform: true, destinations: [] });
    await p.until(() => false, 300, 5000);
    expect(p.seen.poses.every((x) => x.motion === 'hold')).toBe(true);
    p.stop();
  });

  it.each(['walk', 'run_chase'] as const)('途中開啟減少動態：%s 立即停下；關閉後可再走', async (animation) => {
    let reduced = false;
    const p = await home({ reducedMotion: () => reduced, affordances: () => ABLE });
    expect(await p.until(() => p.engine.getLastDecision().animationId === animation && p.seen.poses.at(-1)!.motion !== 'hold')).toBe(true);
    reduced = true;
    p.host.refreshPose();
    await settle();
    expect(p.seen.poses.at(-1)!).toMatchObject({ motion: 'hold', rive: { coreAnimIndex: 0 } });
    const from = p.seen.poses.length;
    await p.until(() => false, 60, 5000);
    expect(p.seen.poses.slice(from).every((x) => x.motion === 'hold')).toBe(true);
    reduced = false;
    expect(await p.until(() => p.seen.poses.at(-1)!.motion !== 'hold')).toBe(true);
    p.stop();
  });

  it('走到或到不了都交給 Game Core 決定下一步，不寫存檔；貓已改做別的事就不送', async () => {
    const p = await home();
    const going = () => p.engine.getLastDecision().destination !== undefined;
    for (const reached of [true, false]) {
      expect(await p.until(going)).toBe(true);
      const { sets } = p.io;
      const from = p.engine.getBehaviorState().activeStartedAt;
      p.io.now += 500;
      await p.host.reachDestination(reached);
      expect(p.engine.getBehaviorState().activeStartedAt).not.toBe(from);
      expect(p.io.sets).toBe(sets);
      p.io.now += 1;
    }
    expect(await p.until(going)).toBe(true);
    const told = vi.spyOn(p.sess, 'reachDestination');
    p.io.now += 500;
    const petted = p.host.interact('pet');
    await Promise.all([petted, p.host.reachDestination(true)]);
    expect(told).not.toHaveBeenCalled();
    p.stop();
  });

  it('點地板：送出 TapFloor、不寫存檔；首頁沒開著時不送', async () => {
    const p = await home();
    const sent = vi.spyOn(p.engine, 'dispatch');
    const { sets } = p.io;
    p.io.now += 500;
    await p.host.tapFloor();
    expect(sent).toHaveBeenCalledWith({ type: 'TapFloor', timestamp: p.io.now });
    expect(p.io.sets).toBe(sets);
    p.stop();
    sent.mockClear();
    await p.host.tapFloor();
    expect(sent).not.toHaveBeenCalled();
  });

  it('最愛的位置：照 Game Core；還沒有貓為 null', async () => {
    expect(page(new Map()).host.favoriteSpot()).toBeNull();
    const p = await home();
    expect(p.host.favoriteSpot()).toBe(favoriteSpotOf(p.pet()!, p.pet()!.lastSimulatedAt, TZ));
    p.stop();
  });

  it('同一次前景只告知一次；進背景與出門時取消，回家或回前景再告知', async () => {
    const p = await home();
    const told = vi.spyOn(p.engine, 'setForeground');
    await p.step(1000);
    await p.tick();
    await p.host.interact('pet');
    expect(told).not.toHaveBeenCalled(); // 開啟時已告知

    await p.setAppState('background');
    expect(told.mock.calls).toEqual([[null]]);
    p.io.now += 60_000;
    await p.setAppState('active');
    expect(told.mock.calls).toEqual([[null], [p.io.now]]);

    told.mockClear();
    await p.host.beginOuting();
    p.stop();
    await p.tick();
    expect(told.mock.calls).toEqual([[null]]);
    p.io.now += 60_000;
    await p.host.recordHomeReturn(kittenA.kitten.kittenId, 'called');
    p.host.playIdle(() => undefined);
    await settle();
    expect(told.mock.calls).toEqual([[null], [p.io.now]]);
  });

  it('出門後在外面切換前景與背景：都不算在首頁的前景；放養沒開成則回前景時恢復', async () => {
    const p = await home();
    await p.host.beginOuting();
    p.stop();
    const told = vi.spyOn(p.engine, 'setForeground');
    await p.setAppState('background');
    await p.setAppState('active');
    expect(told.mock.calls.every((c) => c[0] === null)).toBe(true);

    const q = await home();
    await q.host.beginOuting();
    await q.setAppState('background');
    const again = vi.spyOn(q.engine, 'setForeground');
    await q.setAppState('active');
    expect(again.mock.calls).toEqual([[q.io.now]]);
    q.stop();
  });

  it('不想理你：照決策播放、不發出滿足的叫聲；一般的摸仍會叫', async () => {
    const p = await home();
    let ignored = 0;
    let pleased = 0;
    for (let i = 0; i < 40 && (ignored === 0 || pleased === 0); i++) {
      expect(await p.until(() => p.variant() === 'IDLE_BEG')).toBe(true);
      expect(await p.until(() => p.variant() !== 'IDLE_BEG')).toBe(true);
      p.io.now += 1000;
      const r = await p.host.interact('pet');
      if (p.variant() === 'PET_IGNORED') {
        ignored++;
        expect(r).toMatchObject({ ok: true, hiss: false, shown: true });
        expect(r).not.toHaveProperty('cue');
        await settle();
        expect(p.seen.poses.at(-1)!.reaction).toBe('interaction');
      } else if (r.ok && r.cue !== undefined) pleased++;
    }
    expect(ignored).toBeGreaterThan(0);
    expect(pleased).toBeGreaterThan(0);
    p.stop();
  }, 60_000);

  it('打盹、自己玩球、撒嬌：每次開始各計 1，只看球不計；放養中不由這裡計', async () => {
    const counted: string[] = [];
    const diary = { record: async () => undefined, recordWentOut: async () => undefined, clear: async () => undefined, countHabit: async (_id: string, habit: string) => void counted.push(habit) };
    const p = await home({ diary });
    const kinds: Record<string, string> = { IDLE_NAP: 'nap', IDLE_SELF_PLAY: 'self_play', IDLE_BEG: 'beg' };
    const seen = new Map<string, string>();
    for (let i = 0; i < 12_000 && new Set(seen.values()).size < 3; i++) {
      await p.step(1000);
      if (p.engine.getLastDecision().destination !== undefined) await p.host.reachDestination(true);
      if (i % 30 === 0) await p.tick();
      const { activeVariant, activeStartedAt } = p.engine.getBehaviorState();
      const kind = kinds[activeVariant ?? ''];
      if (kind !== undefined) seen.set(`${kind}:${activeStartedAt}`, kind);
    }
    expect(new Set(seen.values()).size).toBe(3);
    expect(counted).toEqual([...seen.values()]);

    expect(await p.until(() => p.variant() !== 'IDLE_BEG' && p.variant() !== 'IDLE_NAP' && p.variant() !== 'IDLE_SELF_PLAY')).toBe(true);
    p.stop();
    const state = p.engine.getBehaviorState();
    vi.spyOn(p.engine, 'getBehaviorState').mockReturnValue({ ...state, activeVariant: 'IDLE_NAP', activeStartedAt: p.io.now });
    const { length } = counted;
    await p.tick();
    expect(counted.length).toBe(length);
  }, 60_000);
});
