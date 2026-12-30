/** 貓家執行中的體型等級換圖（SHINUAN-HOME-LIFE-01 F3a）。開發自測不等於獨立 QA 驗收。 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BodyLevel } from '../src/compose/compose-service';
import { SPLASH_COVER_MS, createLevelSwap, type LevelSwapState } from '../src/rive-stage/level-swap';

const CANCELLED = new Error('cancelled');
const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

function setup(level: BodyLevel = 0) {
  const jobs: { level: BodyLevel; done(): Promise<void>; fail(e?: Error): Promise<void>; cancel: ReturnType<typeof vi.fn<() => void>> }[] = [];
  const refs = new Map<string, number>();
  const states: LevelSwapState<Slot>[] = [];
  const warn = vi.fn();
  interface Slot { readonly name: string; readonly fileSet: { retain(): void; release(): void } }
  const swap = createLevelSwap<Slot>(level, {
    load(next) {
      let resolve: (s: Slot[]) => void = () => undefined;
      let reject: (e: Error) => void = () => undefined;
      const slots = new Promise<Slot[]>((res, rej) => { resolve = res; reject = rej; });
      const name = `L${next}#${jobs.length}`;
      const add = (n: number) => () => void refs.set(name, (refs.get(name) ?? 0) + n);
      jobs.push({
        level: next,
        cancel: vi.fn<() => void>(),
        done: () => { resolve([{ name, fileSet: { retain: add(1), release: add(-1) } }]); return flush(); },
        fail: (e = new Error('壞圖')) => { reject(e); return flush(); },
      });
      return { slots, cancel: jobs.at(-1)!.cancel };
    },
    isCancelled: (e) => e === CANCELLED,
    onChange: (s) => states.push(s),
    warn,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
  });
  const now = () => {
    const s = states.at(-1);
    return { slots: s?.slots?.[0]?.name ?? null, level: s?.level, cover: s?.cover };
  };
  /** 等級 0 的舞台已就緒、靜態圖可用。 */
  const home = async (): Promise<void> => {
    await jobs[0]!.done();
    swap.stage('loading');
    swap.stage('ready');
    swap.setStill(true);
  };
  /** 要等級 `to`，走到新圖交給舞台。 */
  const swapTo = async (to: BodyLevel): Promise<void> => {
    swap.setLevel(to);
    swap.coverLoaded();
    await jobs.at(-1)!.done();
  };
  return { swap, jobs, refs, states, warn, now, home, swapTo };
}

beforeEach(() => {
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

describe('執行中換體型等級', () => {
  it('新圖做好前一直是舊圖；靜態圖載好才開始做；標誌播完才移除遮蓋並釋放舊圖', async () => {
    const t = setup();
    await t.home();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'none' });
    t.swap.setLevel(1);
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'loading' });
    expect(t.jobs).toHaveLength(1);
    t.swap.coverLoaded();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'held' });
    expect(t.jobs.map((j) => j.level)).toEqual([0, 1]);
    await t.jobs[1]!.done();
    expect(t.now()).toEqual({ slots: 'L1#1', level: 1, cover: 'shown' });
    expect(t.states.filter((s) => s.level === 1 && s.cover !== 'shown')).toEqual([]);
    t.swap.stage('ready'); // 舊舞台晚到的回報不算
    vi.advanceTimersByTime(SPLASH_COVER_MS);
    expect(t.now().cover).toBe('shown');
    t.swap.stage('loading');
    t.swap.stage('ready');
    vi.advanceTimersByTime(SPLASH_COVER_MS - 1);
    expect(t.now().cover).toBe('shown');
    expect(t.refs.get('L0#0')).toBe(1);
    vi.advanceTimersByTime(1);
    expect(t.now()).toEqual({ slots: 'L1#1', level: 1, cover: 'none' });
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 0, 'L1#1': 1 });
  });

  it('做圖失敗：沿用舊圖且不重試；等級再變才再試', async () => {
    const t = setup();
    await t.home();
    t.swap.setLevel(1);
    t.swap.coverLoaded();
    await t.jobs[1]!.fail();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'none' });
    expect(t.states.at(-1)!.error).toBeNull();
    expect(t.warn).toHaveBeenCalledTimes(1);
    t.swap.stage('ready');
    t.swap.setStill(true);
    expect(t.jobs).toHaveLength(2);
    await t.swapTo(2);
    expect(t.now()).toEqual({ slots: 'L2#2', level: 2, cover: 'shown' });
  });

  it('途中等級又變：取消先前的，只採用最後一次；變回原等級就不換', async () => {
    const t = setup();
    await t.home();
    t.swap.setLevel(1);
    t.swap.coverLoaded();
    t.swap.setLevel(2);
    expect(t.jobs[1]!.cancel).toHaveBeenCalled();
    await t.jobs[1]!.done();
    expect(t.now().slots).toBe('L0#0');
    t.swap.setLevel(0);
    await t.jobs[2]!.fail(CANCELLED);
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'none' });
    expect(t.warn).not.toHaveBeenCalled();
  });

  it('重新掛載途中等級又變：先完成這次，再換到最後的等級', async () => {
    const t = setup();
    await t.home();
    await t.swapTo(1);
    t.swap.setLevel(0);
    t.swap.setLevel(2);
    expect(t.jobs).toHaveLength(2);
    t.swap.stage('loading');
    t.swap.stage('ready');
    vi.advanceTimersByTime(SPLASH_COVER_MS);
    expect(t.now()).toEqual({ slots: 'L1#1', level: 1, cover: 'loading' });
    t.swap.coverLoaded();
    expect(t.jobs.map((j) => j.level)).toEqual([0, 1, 2]);
  });

  it('新舞台載入失敗：換回舊圖且不往外回報錯誤，遮蓋到舊舞台播完標誌', async () => {
    const t = setup();
    await t.home();
    await t.swapTo(1);
    t.swap.stage('loading');
    expect(t.swap.stage('error')).toBe(false);
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'shown' });
    expect(t.swap.stage('loading')).toBe(true);
    t.swap.stage('ready');
    vi.advanceTimersByTime(SPLASH_COVER_MS);
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'none' });
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 1, 'L1#1': 0 });
    expect(t.jobs).toHaveLength(2);
  });

  it('換回舊圖也載入失敗：移除遮蓋並回報錯誤', async () => {
    const t = setup();
    await t.home();
    await t.swapTo(1);
    t.swap.stage('loading');
    t.swap.stage('error');
    t.swap.stage('loading');
    expect(t.swap.stage('error')).toBe(true);
    expect(t.now().cover).toBe('none');
  });

  it('沒有靜態圖或靜態圖載入失敗：不換，等到有圖再換', async () => {
    const t = setup();
    await t.home();
    t.swap.setStill(false);
    t.swap.setLevel(1);
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, cover: 'none' });
    t.swap.setStill(true);
    expect(t.now().cover).toBe('loading');
    t.swap.coverFailed();
    expect(t.now().cover).toBe('none');
    expect(t.jobs).toHaveLength(1);
  });

  it('貓在桌面時直接換好圖，不用遮蓋；換圖途中出門就結束換圖', async () => {
    const t = setup();
    await t.home();
    t.swap.setAway(true);
    t.swap.setLevel(1);
    await t.jobs[1]!.done();
    expect(t.now()).toEqual({ slots: 'L1#1', level: 1, cover: 'none' });
    t.swap.setAway(false);
    t.swap.stage('loading');
    t.swap.stage('ready');
    await t.swapTo(2);
    t.swap.setAway(true);
    expect(t.now()).toEqual({ slots: 'L2#2', level: 2, cover: 'none' });
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 0, 'L1#1': 0, 'L2#2': 1 });
  });

  it('App 進背景時停止計時，回來重新計滿', async () => {
    const t = setup();
    await t.home();
    await t.swapTo(1);
    t.swap.stage('loading');
    t.swap.stage('ready');
    vi.advanceTimersByTime(SPLASH_COVER_MS - 1);
    t.swap.setActive(false);
    vi.advanceTimersByTime(SPLASH_COVER_MS * 2);
    t.swap.setActive(true);
    vi.advanceTimersByTime(SPLASH_COVER_MS - 1);
    expect(t.now().cover).toBe('shown');
    vi.advanceTimersByTime(1);
    expect(t.now().cover).toBe('none');
  });

  it('第一次做圖失敗會回報錯誤；卸載時取消並釋放，之後不再回報', async () => {
    const t = setup();
    await t.jobs[0]!.fail();
    expect(t.states.at(-1)!.error).toBe('合成失敗：壞圖');
    t.swap.setLevel(1);
    expect(t.states.at(-1)!.error).toBeNull();
    t.swap.dispose();
    expect(t.jobs[1]!.cancel).toHaveBeenCalled();
    const count = t.states.length;
    await t.jobs[1]!.done();
    expect(t.states).toHaveLength(count);

    const u = setup();
    await u.home();
    await u.swapTo(1);
    u.swap.dispose();
    expect(Object.fromEntries(u.refs)).toEqual({ 'L0#0': 0, 'L1#1': 0 });
  });
});
