/**
 * SHINUAN-S2-01：注入時區本地時間、日夜係數與下一邊界單元測試
 * （Master PRD v2.1.31 §8.C.1；SPEC-02 設計 §3.1；派工包 §2.1 #1、#5）。
 */
import { describe, expect, it } from 'vitest';
import {
  TIME_ENGINE_CONSTANTS,
  TimeEngineError,
  findNextClockBoundaryMs,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getLocalTimeOfDayMs,
  getPeriodFactor,
  toLocalDateString,
} from '../src/index';
import { MS_PER_DAY, MS_PER_HOUR, localToUtcMs } from './time-helpers';

const OFFSETS = [480, -300, 330, 0, 1440, -1440] as const;

describe('TIME_ENGINE_CONSTANTS（SPEC-02 §2 原文）', () => {
  it('核心常數與 SPEC-02 §2 逐值一致且凍結', () => {
    expect(Object.isFrozen(TIME_ENGINE_CONSTANTS)).toBe(true);
    expect(TIME_ENGINE_CONSTANTS).toMatchObject({
      MS_PER_MINUTE: 60_000,
      MS_PER_HOUR: 3_600_000,
      MS_PER_DAY: 86_400_000,
      MAX_SIMULATION_STEP_HOURS: 0.25,
      MAX_SIMULATION_STEP_MS: 900_000,
      VALUE_EPSILON: 1e-9,
      TIME_EPSILON_MS: 1e-3,
      DAY_START_HOUR: 7,
      NIGHT_START_HOUR: 23,
      DAY_PERIOD_FACTOR: 1.0,
      NIGHT_PERIOD_FACTOR: 0.3,
      HUNGER_DECAY_PER_HOUR: 4.0,
      HYDRATION_DECAY_PER_HOUR: 4.0,
      MOOD_BASE_DECAY_PER_HOUR: 1.25,
      MOOD_LOW_NEED_EXTRA_DECAY_PER_HOUR: 1.5,
      STARVATION_HEALTH_RATE: -2.0,
      MOOD_BELOW_40_HEALTH_RATE: -0.05,
      MOOD_BELOW_20_HEALTH_RATE: -0.1,
      HEALTH_MIN_FLOOR: 10,
      HEALTH_MOOD_SAFE_FLOOR: 40,
      HEALTH_MAX: 100,
      LOW_NEED_THRESHOLD: 20,
      BOOST_NEED_THRESHOLD: 50,
      NATURAL_RECOVERY_NEED_THRESHOLD: 60,
      MOOD_HIGH_RECOVERY_THRESHOLD: 70,
      MOOD_LOW_40_THRESHOLD: 40,
      MOOD_LOW_20_THRESHOLD: 20,
      LOW_MOOD_40_TRIGGER_HOURS: 72.0,
      LOW_MOOD_20_TRIGGER_HOURS: 48.0,
      RECOVERY_BOOST_RATE: 10.0,
      RECOVERY_BOOST_MAX_HOURS: 2.0,
      NATURAL_RECOVERY_HIGH_MOOD_RATE: 2.5,
      NATURAL_RECOVERY_MID_MOOD_RATE: 1.25,
    });
    expect(TIME_ENGINE_CONSTANTS.MAX_SIMULATION_STEP_MS).toBe(
      TIME_ENGINE_CONSTANTS.MAX_SIMULATION_STEP_HOURS * TIME_ENGINE_CONSTANTS.MS_PER_HOUR,
    );
  });
});

describe('getPeriodFactor（07:00 <= t < 23:00 → 1.0，其餘 0.3）', () => {
  for (const offset of OFFSETS) {
    it(`時區偏移 ${offset}：各本地時刻係數正確`, () => {
      const at = (h: number, m = 0) => localToUtcMs(offset, 2026, 3, 10, h, m);
      expect(getPeriodFactor(at(0), offset)).toBe(0.3);
      expect(getPeriodFactor(at(6, 59.99), offset)).toBe(0.3);
      expect(getPeriodFactor(at(7), offset)).toBe(1.0);
      expect(getPeriodFactor(at(12), offset)).toBe(1.0);
      expect(getPeriodFactor(at(22, 59.99), offset)).toBe(1.0);
      expect(getPeriodFactor(at(23), offset)).toBe(0.3);
      expect(getPeriodFactor(at(23, 59.99), offset)).toBe(0.3);
    });
  }

  it('同一 UTC 時間點於不同時區得到不同日夜係數（零主機時區依賴）：台北 10:00、紐約前日 21:00、UTC 02:00、印度 07:30', () => {
    const utc = Date.UTC(2026, 2, 10, 2, 0);
    expect(getPeriodFactor(utc, 480)).toBe(1.0);
    expect(getPeriodFactor(utc, -300)).toBe(1.0);
    expect(getPeriodFactor(utc, 0)).toBe(0.3);
    expect(getPeriodFactor(utc, 330)).toBe(1.0);
  });
});

describe('findNextClockBoundaryMs（嚴格 > utcMs + TIME_EPSILON_MS 之最近 00:00／07:00／23:00）', () => {
  for (const offset of OFFSETS) {
    it(`時區偏移 ${offset}：依序找到 07:00 → 23:00 → 次日 00:00 → 次日 07:00`, () => {
      const at = (d: number, h: number, m = 0) => localToUtcMs(offset, 2026, 3, d, h, m);
      expect(findNextClockBoundaryMs(at(10, 3), offset)).toBe(at(10, 7));
      expect(findNextClockBoundaryMs(at(10, 7), offset)).toBe(at(10, 23));
      expect(findNextClockBoundaryMs(at(10, 22, 50), offset)).toBe(at(10, 23));
      expect(findNextClockBoundaryMs(at(10, 23), offset)).toBe(at(11, 0));
      expect(findNextClockBoundaryMs(at(11, 0), offset)).toBe(at(11, 7));
      expect(findNextClockBoundaryMs(at(10, 0), offset)).toBe(at(10, 7));
    });
  }

  it('回傳值必為整數 UTC ms 且嚴格大於輸入', () => {
    const start = localToUtcMs(480, 2026, 3, 10, 5, 12.3456);
    const next = findNextClockBoundaryMs(start, 480);
    expect(Number.isInteger(next)).toBe(true);
    expect(next).toBeGreaterThan(start);
  });
});

describe('§2.1 #5 微秒邊界一致防呆', () => {
  for (const offset of [480, -300, 330] as const) {
    it(`時區偏移 ${offset}：23:00 - 0.0005ms 視為已進入夜間，下一邊界為次日 00:00`, () => {
      const night = localToUtcMs(offset, 2026, 3, 10, 23);
      const t = night - 0.0005;
      expect(t).toBeLessThan(night);
      expect(getPeriodFactor(t, offset)).toBe(0.3);
      expect(findNextClockBoundaryMs(t, offset)).toBe(localToUtcMs(offset, 2026, 3, 11, 0));
    });

    it(`時區偏移 ${offset}：07:00 - 0.0005ms 視為已進入日間，下一邊界為 23:00`, () => {
      const day = localToUtcMs(offset, 2026, 3, 10, 7);
      const t = day - 0.0005;
      expect(getPeriodFactor(t, offset)).toBe(1.0);
      expect(findNextClockBoundaryMs(t, offset)).toBe(localToUtcMs(offset, 2026, 3, 10, 23));
    });

    it(`時區偏移 ${offset}：23:00 - 0.01ms（> TIME_EPSILON_MS）仍屬日間，下一邊界為 23:00`, () => {
      const night = localToUtcMs(offset, 2026, 3, 10, 23);
      const t = night - 0.01;
      expect(getPeriodFactor(t, offset)).toBe(1.0);
      expect(findNextClockBoundaryMs(t, offset)).toBe(night);
    });
  }

  it('任意取樣點：getPeriodFactor 與 findNextClockBoundaryMs 所在區間一致', () => {
    const start = localToUtcMs(480, 2026, 3, 10, 0);
    for (let k = 0; k < 24 * 8; k += 1) {
      for (const delta of [-0.0009, -0.0005, 0, 0.0005, 0.002]) {
        const t = start + k * (MS_PER_HOUR / 8) + delta;
        const factor = getPeriodFactor(t, 480);
        const next = findNextClockBoundaryMs(t, 480);
        // 區間 [b_k, b_{k+1}) 中，b_{k+1} = next；區間內係數恆定，故 next 前 1ms 之係數須與 factor 相同。
        expect(getPeriodFactor(next - 1, 480)).toBe(factor);
      }
    }
  });
});

describe('本地日期與日起點（複用既有 toLocalDateString）', () => {
  it('getLocalDateForTimeEngine 與既有 toLocalDateString 結果一致（整數 ms）', () => {
    for (const offset of OFFSETS) {
      for (const utc of [Date.UTC(2026, 0, 1, 0, 0), Date.UTC(2026, 11, 31, 23, 59, 59, 999), Date.UTC(2024, 1, 29, 12)]) {
        expect(getLocalDateForTimeEngine(utc, offset)).toBe(toLocalDateString(utc, offset));
      }
    }
  });

  it('小數毫秒以 floor 對齊：本地 00:00 - 0.0005ms 仍屬前一日', () => {
    const midnight = localToUtcMs(480, 2026, 3, 11, 0);
    expect(getLocalDateForTimeEngine(midnight - 0.0005, 480)).toBe('2026-03-10');
    expect(getLocalDateForTimeEngine(midnight, 480)).toBe('2026-03-11');
  });

  it('getLocalDayStartUtcMs 回傳本地 00:00 對應 UTC ms；getLocalTimeOfDayMs 保留小數', () => {
    for (const offset of OFFSETS) {
      const t = localToUtcMs(offset, 2026, 3, 10, 13, 30.5);
      expect(getLocalDayStartUtcMs(t, offset)).toBe(localToUtcMs(offset, 2026, 3, 10, 0));
      expect(getLocalTimeOfDayMs(t, offset)).toBeCloseTo(13.5 * MS_PER_HOUR + 30_000, 6);
      expect(getLocalTimeOfDayMs(t, offset)).toBeLessThan(MS_PER_DAY);
    }
  });
});

describe('非法輸入 Fail-Closed（TimeEngineError）', () => {
  const valid = Date.UTC(2026, 2, 10, 12);
  const fns = [getPeriodFactor, findNextClockBoundaryMs, getLocalDateForTimeEngine, getLocalDayStartUtcMs, getLocalTimeOfDayMs];

  for (const fn of fns) {
    it(`${fn.name}：非有限時間戳、非法時區偏移與超出年份範圍皆拋 TimeEngineError`, () => {
      const cases: [unknown, unknown, string][] = [
        [Number.NaN, 480, 'INVALID_TIMESTAMP'],
        [Number.POSITIVE_INFINITY, 480, 'INVALID_TIMESTAMP'],
        ['123', 480, 'INVALID_TIMESTAMP'],
        [valid, 1441, 'INVALID_TIMEZONE_OFFSET'],
        [valid, -1441, 'INVALID_TIMEZONE_OFFSET'],
        [valid, 1.5, 'INVALID_TIMEZONE_OFFSET'],
        [valid, Number.NaN, 'INVALID_TIMEZONE_OFFSET'],
        [8.64e15, 0, 'TIMESTAMP_OUT_OF_RANGE'],
        [Date.UTC(10000, 0, 1), 0, 'TIMESTAMP_OUT_OF_RANGE'],
      ];
      for (const [utc, offset, code] of cases) {
        let caught: unknown;
        try {
          (fn as (a: unknown, b: unknown) => unknown)(utc, offset);
        } catch (error) {
          caught = error;
        }
        expect(caught).toBeInstanceOf(TimeEngineError);
        expect(caught).toBeInstanceOf(Error);
        expect((caught as TimeEngineError).code).toBe(code);
      }
    });
  }
});
