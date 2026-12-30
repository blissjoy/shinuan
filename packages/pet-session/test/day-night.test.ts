/** 窗外日夜依當地日出日落，查不到時區時用固定時段（D-HL-06、D-HL-21）。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import { DAY_NIGHT_RECHECK_MS, dayNightAt, daylightAround, isNightAt, msUntilDayNightChange, watchDayNight, zoneLocation } from '../src/index';

const at = (h: number, m = 0, s = 0, ms = 0): number => ((h * 60 + m) * 60 + s) * 1000 + ms;

describe('固定時段（查不到時區時）', () => {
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
      now: () => ({ epochMs: now, offsetMinutes: 0 }),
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

const MINUTE = 60_000;
/** 當地時刻（時差以小時表示）換成 epoch 毫秒。 */
const epoch = (date: string, time: string, tz: number): number => Date.parse(`${date}T${time}:00Z`) - tz * 3_600_000;
const stateAt = (zone: string | undefined, date: string, time: string, tz: number) =>
  dayNightAt({ epochMs: epoch(date, time, tz), offsetMinutes: tz * 60, timeZone: zone });

describe('日出日落（公開值：美國海軍天文台 aa.usno.navy.mil/api/rstt/oneday，2026-12-30 取得）', () => {
  it.each([
    ['Asia/Taipei', '2026-06-21', 8, '05:05', '18:47'],
    ['Asia/Taipei', '2026-12-21', 8, '06:34', '17:09'],
    ['America/Anchorage', '2026-06-21', -8, '04:20', '23:43'],
    ['Atlantic/Reykjavik', '2026-12-21', 0, '11:22', '15:29'],
    ['Europe/Oslo', '2026-03-20', 1, '06:19', '18:31'],
    ['Australia/Sydney', '2026-12-21', 11, '05:41', '20:05'],
    ['America/Argentina/Ushuaia', '2026-06-21', -3, '09:59', '17:11'],
    // 日光節約時間切換前後
    ['Europe/London', '2026-03-28', 0, '05:45', '18:27'],
    ['Europe/London', '2026-03-29', 1, '06:43', '19:29'],
    ['America/New_York', '2026-10-31', -4, '07:25', '17:53'],
    ['America/New_York', '2026-11-01', -5, '06:26', '16:52'],
  ] as const)('%s %s 與公開值相差不超過 5 分鐘', (zone, date, tz, rise, set) => {
    const light = daylightAround(zoneLocation(zone)!, epoch(date, '12:00', tz))!;
    expect(Math.abs(light.sunrise - epoch(date, rise, tz))).toBeLessThanOrEqual(5 * MINUTE);
    expect(Math.abs(light.sunset - epoch(date, set, tz))).toBeLessThanOrEqual(5 * MINUTE);
  });

  it('日出（含）到日落（不含）是白天，下一次交界就是日出或日落', () => {
    const { sunrise, sunset } = daylightAround(zoneLocation('Asia/Taipei')!, epoch('2026-12-21', '12:00', 8))!;
    const at = (epochMs: number) => dayNightAt({ epochMs, offsetMinutes: 480, timeZone: 'Asia/Taipei' });
    expect([sunrise - 1, sunrise, sunset - 1, sunset].map((t) => at(Math.ceil(t)).night)).toEqual([true, false, false, true]);
    expect(at(sunrise - 90_000).msUntilChange).toBe(90_000);
    expect(at(sunset - 90_000).msUntilChange).toBe(90_000);
  });

  it('換日後用新一天的日出', () => {
    expect(stateAt('Asia/Taipei', '2026-06-21', '23:59', 8).night).toBe(true);
    expect(stateAt('Asia/Taipei', '2026-06-22', '05:30', 8).night).toBe(false);
    expect(stateAt('Asia/Taipei', '2026-12-22', '05:30', 8).night).toBe(true);
  });

  it('日落跨過午夜時，午夜後到日落前仍是白天（雷克雅維克 6/21 日落約 00:04）', () => {
    expect(stateAt('Atlantic/Reykjavik', '2026-06-22', '00:00', 0).night).toBe(false);
    expect(stateAt('Atlantic/Reykjavik', '2026-06-22', '01:00', 0).night).toBe(true);
  });

  it('永晝整天白天，永夜整天晚上', () => {
    for (const time of ['00:00', '01:00', '06:00', '12:00', '18:00', '23:59']) {
      expect(stateAt('Arctic/Longyearbyen', '2026-06-21', time, 2).night).toBe(false);
      expect(stateAt('Arctic/Longyearbyen', '2026-12-21', time, 1).night).toBe(true);
    }
  });

  it('永晝時相鄰兩天相接，沒有一瞬間變晚上', () => {
    // 交接在太陽子夜，約當地 00:58
    for (let day = 0; day < 40; day++) {
      const start = epoch('2026-06-01', '00:50', 2) + day * 24 * 60 * MINUTE;
      const nights = Array.from({ length: 200 }, (_, i) => start + i * 5_000).filter(
        (epochMs) => dayNightAt({ epochMs, offsetMinutes: 120, timeZone: 'Arctic/Longyearbyen' }).night,
      );
      expect(nights).toEqual([]);
    }
  });

  it('舊名稱查得到，且不因同時制合併而跑到別的地方', () => {
    expect(zoneLocation('Asia/Calcutta')).toEqual(zoneLocation('Asia/Kolkata'));
    expect(zoneLocation('US/Pacific')).toEqual(zoneLocation('America/Los_Angeles'));
    expect(zoneLocation('ROC')).toEqual(zoneLocation('Asia/Taipei'));
    expect(zoneLocation('Iceland')).toEqual(zoneLocation('Atlantic/Reykjavik'));
  });

  it.each([
    ['取不到時區', undefined, 8],
    ['查無對應', 'Etc/GMT-8', 8],
    ['不代表地點的名稱', 'EST5EDT', -5],
    ['時區與裝置時差不符', 'Europe/London', 8],
  ] as const)('%s時用 06:00～18:00', (_label, zone, tz) => {
    // 台北冬至 06:00 尚未日出、17:30 已日落，用固定時段才會是白天
    expect(['05:59', '06:00', '17:30', '18:00'].map((time) => stateAt(zone, '2026-12-21', time, tz).night)).toEqual([true, false, false, true]);
  });

  it('監看時依時區的日出日落通知', () => {
    let now = epoch('2026-12-21', '06:33', 8);
    const delays: number[] = [];
    let fire = (): void => {};
    const seen: boolean[] = [];
    watchDayNight({
      now: () => ({ epochMs: now, offsetMinutes: 480, timeZone: 'Asia/Taipei' }),
      appState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
      setTimer: (fn, ms) => { fire = fn; delays.push(ms); return ms; },
      clearTimer: () => {},
    }, (night) => seen.push(night));
    now += 2 * MINUTE;
    fire();
    expect(seen).toEqual([true, false]);
    expect(delays[0]).toBeLessThanOrEqual(DAY_NIGHT_RECHECK_MS);
  });
});
