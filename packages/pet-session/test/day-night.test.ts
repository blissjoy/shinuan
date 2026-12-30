/** 窗外日夜只看當地時間（D-HL-06）。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import { DAY_NIGHT_RECHECK_MS, isNightAt, msUntilDayNightChange, watchDayNight } from '../src/index';

const at = (h: number, m = 0, s = 0, ms = 0): number => ((h * 60 + m) * 60 + s) * 1000 + ms;

describe('日夜判斷', () => {
  it('06:00（含）到 18:00（不含）是白天，其餘是晚上', () => {
    expect([at(0), at(5, 59, 59, 999), at(18), at(23, 59, 59, 999)].map(isNightAt)).toEqual([true, true, true, true]);
    expect([at(6), at(12), at(17, 59, 59, 999)].map(isNightAt)).toEqual([false, false, false]);
  });

  it('算出到下一個交界的時間；剛好在交界時算到下一個', () => {
    expect([at(5, 59, 59), at(6), at(17, 59), at(18), at(23)].map(msUntilDayNightChange)).toEqual([1000, at(12), 60_000, at(12), at(7)]);
  });
});

describe('自動更新', () => {
  function setup(start: number, state = 'active') {
    let now = start;
    let pending: { fn: () => void; ms: number } | null = null;
    let listener: ((s: string) => void) | null = null;
    const seen: boolean[] = [];
    const remove = vi.fn(() => { listener = null; });
    const dispose = watchDayNight({
      msOfDay: () => now,
      appState: { currentState: state, addEventListener: (_t, fn) => { listener = fn; return { remove }; } },
      setTimer: (fn, ms) => (pending = { fn, ms }),
      clearTimer: (h) => { if (pending === h) pending = null; },
    }, (night) => seen.push(night));
    return {
      seen, dispose, remove,
      timer: () => pending?.ms ?? null,
      set: (v: number) => { now = v; },
      fire: () => { const p = pending!; pending = null; now += p.ms; p.fn(); },
      change: (s: string) => listener?.(s),
    };
  }

  it('立即回報目前日夜，跨越 06:00 與 18:00 時各通知一次', () => {
    const r = setup(at(17, 59, 30));
    expect([r.seen, r.timer()]).toEqual([[false], 30_000]);
    r.fire();
    expect(r.seen).toEqual([false, true]);
    r.fire();
    expect(r.seen).toEqual([false, true]);
    r.set(at(5, 58, 59));
    r.fire();
    expect(r.seen.at(-1)).toBe(true);
    r.fire();
    expect(r.seen).toEqual([false, true, false]);
  });

  it('離交界還久也會定期重看，改時間後能跟上', () => {
    const r = setup(at(12));
    expect(r.timer()).toBe(DAY_NIGHT_RECHECK_MS);
    r.set(at(21));
    r.fire();
    expect(r.seen).toEqual([false, true]);
  });

  it('背景時不計時，回前景立即更新', () => {
    const r = setup(at(17));
    r.change('background');
    expect(r.timer()).toBeNull();
    r.set(at(20));
    r.change('active');
    expect(r.seen).toEqual([false, true]);
    expect(r.timer()).not.toBeNull();
  });

  it('一開始就在背景：先回報一次，不計時', () => {
    const r = setup(at(1), 'background');
    expect([r.seen, r.timer()]).toEqual([[true], null]);
  });

  it('取消後不再計時或監聽', () => {
    const r = setup(at(12));
    r.dispose();
    expect(r.timer()).toBeNull();
    expect(r.remove).toHaveBeenCalledTimes(1);
  });
});
