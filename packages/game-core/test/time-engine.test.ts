/**
 * SHINUAN-S2-01：advancePetStateTo 單元測試（派工包 §2.1、§2.2 第 2～3 點；PO 決策 §1 第 5 點、§4 Q1／Q2）。
 *
 * 涵蓋：事件語義、時鐘回撥、CarePause 凍結、零時間差、微秒邊界、ULP 近端交點（Q1）、子區段跨日判定（Q2）、
 * Fail-Closed、traceSegments、不可變性與非本單欄位原樣保留。
 */
import { describe, expect, it } from 'vitest';
import type { PetState } from '@shinuan/contracts';
import { TimeEngineError, advancePetStateTo, getLocalDayStartUtcMs } from '../src/index';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, localToUtcMs, makePet, snapshot } from './time-helpers';

const TZ = 480;
const EPS = 1e-9;

function expectTimeEngineError(fn: () => unknown, code: string): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(TimeEngineError);
  expect((caught as TimeEngineError).code).toBe(code);
  expect((caught as TimeEngineError).name).toBe('TimeEngineError');
}

describe('事件發送語義（§2.1 #4）', () => {
  it('正常推進：DayRolledOver × n、RecoveryStateChanged 依時間在前 → TimeSimulated → NeedsUpdated，欄位正確（S2-02 完整版）', () => {
    const start = localToUtcMs(TZ, 2026, 3, 10, 20);
    const target = start + 2 * MS_PER_DAY + 3 * MS_PER_HOUR;
    const pet = makePet({ lastSimulatedAt: start, ageInDays: 5, health: 77 });
    const { pet: next, events, segments } = advancePetStateTo(pet, target, TZ);

    // S2-02：hunger 於 03-11 21:36 跌破 20 起 -2.0/hr 扣血（25.4h → -50.8），03-12 16:06 跌破 40 轉 CRITICAL
    expect(segments).toEqual([]);
    expect(events.map((e) => e.type)).toEqual([
      'DayRolledOver',
      'DayRolledOver',
      'RecoveryStateChanged',
      'TimeSimulated',
      'NeedsUpdated',
    ]);
    const changed = events[2]!;
    expect(changed.type).toBe('RecoveryStateChanged');
    if (changed.type === 'RecoveryStateChanged') {
      expect(changed.from).toBe('NORMAL');
      expect(changed.to).toBe('CRITICAL');
      expect(Math.abs(changed.timestamp - localToUtcMs(TZ, 2026, 3, 12, 16, 6))).toBeLessThan(1e-3);
    }
    expect(Math.abs(next.health - 26.2)).toBeLessThan(EPS);
    expect(next.recoveryState).toBe('CRITICAL');
    expect(events[0]).toEqual({
      type: 'DayRolledOver',
      timestamp: localToUtcMs(TZ, 2026, 3, 11, 0),
      fromLocalDate: '2026-03-10',
      toLocalDate: '2026-03-11',
    });
    expect(events[1]).toEqual({
      type: 'DayRolledOver',
      timestamp: localToUtcMs(TZ, 2026, 3, 12, 0),
      fromLocalDate: '2026-03-11',
      toLocalDate: '2026-03-12',
    });
    expect(events[3]).toEqual({ type: 'TimeSimulated', timestamp: target, fromTimestamp: start, toTimestamp: target });
    expect(events[4]).toEqual({ type: 'NeedsUpdated', timestamp: target, needs: next.needs, health: next.health });
    expect(next.ageInDays).toBe(7);
    expect(next.lastSimulatedAt).toBe(target);
  });

  it('時鐘回撥：不改 pet（同一參考）、發一筆 ClockRollbackDetected、segments 為空', () => {
    const last = localToUtcMs(TZ, 2026, 3, 10, 12);
    const pet = makePet({ lastSimulatedAt: last });
    const target = last - 5 * MS_PER_MINUTE;
    const result = advancePetStateTo(pet, target, TZ, { traceSegments: true });
    expect(result.pet).toBe(pet);
    expect(result.pet.lastSimulatedAt).toBe(last);
    expect(result.events).toEqual([
      { type: 'ClockRollbackDetected', timestamp: target, lastKnownTimestamp: last, observedTimestamp: target },
    ]);
    expect(result.segments).toEqual([]);
  });

  it('零時間差：target = last 或 last + 0.0005ms（<= TIME_EPSILON_MS）→ 不模擬、空事件、原 pet', () => {
    const last = localToUtcMs(TZ, 2026, 3, 10, 12);
    const pet = makePet({ lastSimulatedAt: last, needs: { hunger: 50 } });
    for (const target of [last, last + 0.0005, last + 0.001]) {
      const result = advancePetStateTo(pet, target, TZ, { traceSegments: true });
      expect(result.pet).toBe(pet);
      expect(result.events).toEqual([]);
      expect(result.segments).toEqual([]);
    }
  });

  it('剛超過 TIME_EPSILON_MS（0.002ms）即正常推進並發事件', () => {
    const last = localToUtcMs(TZ, 2026, 3, 10, 12);
    const pet = makePet({ lastSimulatedAt: last });
    const result = advancePetStateTo(pet, last + 0.002, TZ);
    expect(result.events.map((e) => e.type)).toEqual(['TimeSimulated', 'NeedsUpdated']);
    expect(result.pet.lastSimulatedAt).toBe(last + 0.002);
  });
});

describe('isCarePaused 凍結守衛（§2.1 #3）', () => {
  it('未回撥且暫停：完全凍結、不更新 lastSimulatedAt、空事件', () => {
    const last = localToUtcMs(TZ, 2026, 3, 10, 12);
    const pet = makePet({ lastSimulatedAt: last, isCarePaused: true, needs: { hunger: 30, hydration: 30, mood: 30 } });
    const result = advancePetStateTo(pet, last + 3 * MS_PER_DAY, TZ, { traceSegments: true });
    expect(result.pet).toBe(pet);
    expect(result.pet.lastSimulatedAt).toBe(last);
    expect(result.pet.ageInDays).toBe(0);
    expect(result.events).toEqual([]);
    expect(result.segments).toEqual([]);
  });

  it('暫停中仍先檢核時鐘回撥並發 ClockRollbackDetected', () => {
    const last = localToUtcMs(TZ, 2026, 3, 10, 12);
    const pet = makePet({ lastSimulatedAt: last, isCarePaused: true });
    const result = advancePetStateTo(pet, last - 1, TZ);
    expect(result.pet).toBe(pet);
    expect(result.events.map((e) => e.type)).toEqual(['ClockRollbackDetected']);
  });
});

describe('需求衰退公式（PRD §8.C.1 步驟 2～3）', () => {
  it('日間 1h：hunger/hydration -4、mood -1.25；夜間 1h：-1.2、-0.375', () => {
    const day = localToUtcMs(TZ, 2026, 3, 10, 9);
    const r1 = advancePetStateTo(makePet({ lastSimulatedAt: day, needs: { hunger: 80, hydration: 70, mood: 60 } }), day + MS_PER_HOUR, TZ);
    expect(r1.pet.needs.hunger).toBeCloseTo(76, 12);
    expect(r1.pet.needs.hydration).toBeCloseTo(66, 12);
    expect(r1.pet.needs.mood).toBeCloseTo(58.75, 12);

    const night = localToUtcMs(TZ, 2026, 3, 10, 1);
    const r2 = advancePetStateTo(makePet({ lastSimulatedAt: night, needs: { hunger: 80, hydration: 70, mood: 60 } }), night + MS_PER_HOUR, TZ);
    expect(r2.pet.needs.hunger).toBeCloseTo(78.8, 12);
    expect(r2.pet.needs.hydration).toBeCloseTo(68.8, 12);
    expect(r2.pet.needs.mood).toBeCloseTo(59.625, 12);
  });

  it('hunger 或 hydration < 20 時 mood 額外 -1.5 × periodFactor', () => {
    const day = localToUtcMs(TZ, 2026, 3, 10, 9);
    const r = advancePetStateTo(makePet({ lastSimulatedAt: day, needs: { hunger: 100, hydration: 10, mood: 60 } }), day + MS_PER_HOUR, TZ);
    expect(r.pet.needs.mood).toBeCloseTo(60 - 2.75, 12);
    expect(r.pet.needs.hydration).toBeCloseTo(6, 12);
  });

  it('hunger 跨 20 於精確交點切割：之前 1.25/hr、之後 2.75/hr', () => {
    const day = localToUtcMs(TZ, 2026, 3, 10, 9);
    // hunger 22 → 20 需 0.5h；之後 0.5h 有額外懲罰
    const pet = makePet({ lastSimulatedAt: day, needs: { hunger: 22, hydration: 100, mood: 60 } });
    const r = advancePetStateTo(pet, day + MS_PER_HOUR, TZ, { traceSegments: true });
    expect(r.pet.needs.hunger).toBeCloseTo(18, 12);
    expect(r.pet.needs.mood).toBeCloseTo(60 - 0.5 * 1.25 - 0.5 * 2.75, 12);
    const hit = r.segments.find((s) => s.thresholdHits.some((h) => h.field === 'hunger' && h.threshold === 20));
    expect(hit).toBeDefined();
    expect(hit!.toTimestamp).toBe(day + 0.5 * MS_PER_HOUR);
    expect(hit!.needsAtEnd.hunger).toBe(20);
  });

  it('需求於 0 精確停止（不為負）；mood 於 0 停止', () => {
    const day = localToUtcMs(TZ, 2026, 3, 10, 9);
    const pet = makePet({ lastSimulatedAt: day, needs: { hunger: 1, hydration: 2, mood: 0.5 } });
    const r = advancePetStateTo(pet, day + 2 * MS_PER_HOUR, TZ, { traceSegments: true });
    expect(r.pet.needs).toEqual({ hunger: 0, hydration: 0, mood: 0 });
    for (const s of r.segments) {
      expect(s.needsAtEnd.hunger).toBeGreaterThanOrEqual(0);
      expect(s.needsAtEnd.mood).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('PO 決策 §4 Q1 = B：hunger／hydration ∈ (20 + 1e-9, 20 + 1.11e-9] 精確切割不漏扣額外心情懲罰', () => {
  const offsets = [1.05e-9, 1.1e-9, 1.11e-9];
  // 現實時間戳（2026 年）：交點距 t_start 約 0.00095ms（< TIME_EPSILON_MS，舊規則會排除），Q1 = B 下直接採用並切出極短區段
  const realStart = localToUtcMs(TZ, 2026, 3, 10, 9);
  // 極大時間戳（9000 年，ULP = 2^-5 ms）：IEEE 754 ULP 吸收使 tCross <= t_start → 當下貼齊精確門檻（snappedAtStart）
  const ulpStart = localToUtcMs(TZ, 9000, 3, 10, 9);

  for (const delta of offsets) {
    for (const field of ['hunger', 'hydration'] as const) {
      it(`${field} = 20 + ${delta}，現實時間戳（直接交點路徑）：15 分鐘 mood 扣 2.75 × 0.25`, () => {
        const pet = makePet({ lastSimulatedAt: realStart, needs: { hunger: 100, hydration: 100, mood: 60, [field]: 20 + delta } });
        const r = advancePetStateTo(pet, realStart + 15 * MS_PER_MINUTE, TZ, { traceSegments: true });
        expect(Math.abs(r.pet.needs.mood - (60 - 0.6875))).toBeLessThan(EPS);
        // 精確線性：15 分鐘共扣 1.0（自 20 + delta 起算）
        expect(Math.abs(r.pet.needs[field] - (19 + delta))).toBeLessThan(EPS);
        const first = r.segments[0]!;
        expect(first.thresholdHits).toEqual([{ field, threshold: 20 }]);
        expect(first.snappedAtStart).toEqual([]);
        expect(first.toTimestamp).toBeGreaterThan(first.fromTimestamp);
        expect(first.toTimestamp - first.fromTimestamp).toBeLessThan(1e-3);
        expect(first.needsAtEnd[field]).toBe(20);
        expect(r.segments[1]!.lowNeedActive).toBe(true);
      });

      it(`${field} = 20 + ${delta}，極大時間戳（ULP 吸收路徑）：當下貼齊 20，15 分鐘 mood 扣 2.75 × 0.25`, () => {
        const pet = makePet({ lastSimulatedAt: ulpStart, needs: { hunger: 100, hydration: 100, mood: 60, [field]: 20 + delta } });
        const r = advancePetStateTo(pet, ulpStart + 15 * MS_PER_MINUTE, TZ, { traceSegments: true });
        expect(Math.abs(r.pet.needs.mood - (60 - 0.6875))).toBeLessThan(EPS);
        expect(Math.abs(r.pet.needs[field] - 19)).toBeLessThan(EPS);
        expect(r.segments[0]!.snappedAtStart).toEqual([{ field, threshold: 20 }]);
        expect(r.segments[0]!.needsAtStart[field]).toBe(20);
        expect(r.segments[0]!.lowNeedActive).toBe(true);
        // 不建立零時間區段
        for (const s of r.segments) expect(s.toTimestamp).toBeGreaterThan(s.fromTimestamp);
      });
    }
  }
});

describe('PO 決策 §4 Q2：以子區段起訖本地日期變化判定跨日', () => {
  for (const tz of [480, -300, 330] as const) {
    it(`時區 ${tz}：tStart = 本地 00:00 - 0.0005ms 時跨日恰計 1 次且事件時間戳為本地 00:00`, () => {
      const midnight = localToUtcMs(tz, 2026, 3, 11, 0);
      const pet = makePet({ lastSimulatedAt: midnight - 0.0005, ageInDays: 3 });
      const r = advancePetStateTo(pet, midnight + 2 * MS_PER_HOUR, tz, { traceSegments: true });
      expect(r.pet.ageInDays).toBe(4);
      const days = r.events.filter((e) => e.type === 'DayRolledOver');
      expect(days).toEqual([{ type: 'DayRolledOver', timestamp: midnight, fromLocalDate: '2026-03-10', toLocalDate: '2026-03-11' }]);
      // 第一子區段因 §2.1 #5 對齊直接以夜間係數推進至 07:00 前之步長
      expect(r.segments[0]!.periodFactor).toBe(0.3);
      expect(r.segments[0]!.dayRolledOver).toBe(true);
    });

    it(`時區 ${tz}：先推進至 00:00 - 0.0005ms 再續推，與單次推進之 ageInDays 一致（不漏、不重複）`, () => {
      const midnight = localToUtcMs(tz, 2026, 3, 11, 0);
      const start = midnight - 5 * MS_PER_HOUR;
      const target = midnight + 5 * MS_PER_HOUR;
      const pet = makePet({ lastSimulatedAt: start });
      const single = advancePetStateTo(pet, target, tz);
      const a = advancePetStateTo(pet, midnight - 0.0005, tz);
      const b = advancePetStateTo(a.pet, target, tz);
      expect(a.pet.ageInDays).toBe(0);
      expect(b.pet.ageInDays).toBe(1);
      expect(single.pet.ageInDays).toBe(1);
      for (const k of ['hunger', 'hydration', 'mood'] as const) {
        expect(Math.abs(b.pet.needs[k] - single.pet.needs[k])).toBeLessThan(EPS);
      }
    });
  }

  it('結束於本地 00:00 整：該次即計入跨日，下一次自 00:00 起推進不重複', () => {
    const midnight = localToUtcMs(TZ, 2026, 3, 11, 0);
    const pet = makePet({ lastSimulatedAt: midnight - MS_PER_HOUR });
    const a = advancePetStateTo(pet, midnight, TZ);
    expect(a.pet.ageInDays).toBe(1);
    expect(a.events[0]).toMatchObject({ type: 'DayRolledOver', timestamp: midnight });
    const b = advancePetStateTo(a.pet, midnight + 6 * MS_PER_HOUR, TZ);
    expect(b.pet.ageInDays).toBe(1);
    expect(b.events.some((e) => e.type === 'DayRolledOver')).toBe(false);
  });
});

describe('微秒邊界防呆（§2.1 #5）：23:00 - 0.0005ms', () => {
  for (const tz of [480, -300, 330] as const) {
    it(`時區 ${tz}：自 23:00 - 0.0005ms 推進 1h 全段以夜間 0.3 計算（不誤用日間 1.0 算整小時）`, () => {
      const night = localToUtcMs(tz, 2026, 3, 10, 23);
      const start = night - 0.0005;
      const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 80, hydration: 80, mood: 80 } });
      const r = advancePetStateTo(pet, start + MS_PER_HOUR, tz, { traceSegments: true });
      expect(Math.abs(r.pet.needs.hunger - (80 - 1.2))).toBeLessThan(EPS);
      expect(Math.abs(r.pet.needs.mood - (80 - 0.375))).toBeLessThan(EPS);
      expect(r.segments.every((s) => s.periodFactor === 0.3)).toBe(true);
      for (const s of r.segments) expect(s.toTimestamp).toBeGreaterThan(s.fromTimestamp);
    });
  }
});

describe('traceSegments', () => {
  it('未開啟回傳空陣列；開啟時子區段首尾相接、每段 <= 15 分鐘且總時長一致', () => {
    const start = localToUtcMs(TZ, 2026, 3, 10, 21, 7);
    const target = start + 30 * MS_PER_HOUR + 13 * MS_PER_MINUTE;
    const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 40, hydration: 60, mood: 30 } });
    expect(advancePetStateTo(pet, target, TZ).segments).toEqual([]);
    expect(advancePetStateTo(pet, target, TZ, {}).segments).toEqual([]);
    expect(advancePetStateTo(pet, target, TZ, { traceSegments: false }).segments).toEqual([]);

    const { segments, pet: next } = advancePetStateTo(pet, target, TZ, { traceSegments: true });
    expect(segments.length).toBeGreaterThan(0);
    expect(segments[0]!.fromTimestamp).toBe(start);
    expect(segments[segments.length - 1]!.toTimestamp).toBe(target);
    expect(segments[segments.length - 1]!.endReasons).toContain('target');
    let total = 0;
    for (let i = 0; i < segments.length; i += 1) {
      const s = segments[i]!;
      expect(s.toTimestamp).toBeGreaterThan(s.fromTimestamp);
      expect(s.toTimestamp - s.fromTimestamp).toBeLessThanOrEqual(15 * MS_PER_MINUTE);
      expect(s.endReasons.length).toBeGreaterThan(0);
      if (i > 0) expect(s.fromTimestamp).toBe(segments[i - 1]!.toTimestamp);
      total += s.durationHours;
    }
    expect(Math.abs(total - (target - start) / MS_PER_HOUR)).toBeLessThan(1e-9);
    expect(segments[segments.length - 1]!.needsAtEnd).toEqual(next.needs);
    expect(segments.some((s) => s.endReasons.includes('clock-boundary'))).toBe(true);
    expect(segments.some((s) => s.endReasons.includes('max-step'))).toBe(true);
    expect(Object.isFrozen(segments)).toBe(true);
    expect(Object.isFrozen(segments[0])).toBe(true);
  });
});

describe('不可變性與非時間欄位原樣保留（S2-02 完整版：健康與低心情計時依規則推進）', () => {
  it('不修改輸入 pet；回傳物件凍結；CRITICAL 低需求 3 日：health 停在 10、保留 Boost 累計、低心情計時累加', () => {
    const start = localToUtcMs(TZ, 2026, 3, 10, 8);
    const base = makePet({ lastSimulatedAt: start, needs: { hunger: 15, hydration: 15, mood: 15 }, health: 55 });
    const pet: PetState = {
      ...base,
      recoveryState: 'CRITICAL',
      recoveryBoostAccumulatedHours: 1.25,
      lowMoodDuration: { below40Hours: 10, below20Hours: 5 },
      coins: 42,
    };
    const before = snapshot(pet);
    const r = advancePetStateTo(pet, start + 3 * MS_PER_DAY, TZ);
    expect(snapshot(pet)).toBe(before);
    expect(r.pet).not.toBe(pet);
    expect(Object.isFrozen(r)).toBe(true);
    expect(Object.isFrozen(r.pet)).toBe(true);
    expect(Object.isFrozen(r.pet.needs)).toBe(true);
    expect(Object.isFrozen(r.events)).toBe(true);
    for (const e of r.events) expect(Object.isFrozen(e)).toBe(true);
    // 飢餓／缺水 -2.0/hr 於 22.5h 抵達保護下限 10 後停住；需求 < 50 維持 CRITICAL 並保留 Boost 累計
    expect(r.pet.health).toBe(10);
    expect(r.pet.recoveryState).toBe('CRITICAL');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(1.25);
    // Mood 全程 < 20：兩計時各 +72h
    expect(Math.abs(r.pet.lowMoodDuration.below40Hours - 82)).toBeLessThan(EPS);
    expect(Math.abs(r.pet.lowMoodDuration.below20Hours - 77)).toBeLessThan(EPS);
    expect(Object.isFrozen(r.pet.lowMoodDuration)).toBe(true);
    expect(r.events.some((e) => e.type === 'RecoveryStateChanged')).toBe(false);
    expect(r.pet.coins).toBe(42);
    expect(r.pet.genetics).toBe(pet.genetics);
  });
});

describe('非法輸入 Fail-Closed（TimeEngineError）', () => {
  const last = localToUtcMs(TZ, 2026, 3, 10, 12);
  const pet = makePet({ lastSimulatedAt: last });

  it('targetTimestamp 非有限數', () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '1' as unknown as number]) {
      expectTimeEngineError(() => advancePetStateTo(pet, bad, TZ), 'INVALID_TIMESTAMP');
    }
  });

  it('timezoneOffsetMinutes 非整數或超出 ±1440', () => {
    for (const bad of [1441, -1441, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expectTimeEngineError(() => advancePetStateTo(pet, last + 1000, bad), 'INVALID_TIMEZONE_OFFSET');
    }
  });

  it('pet 結構或數值非法', () => {
    const bads: unknown[] = [
      null,
      42,
      [],
      { ...pet, needs: null },
      { ...pet, needs: { ...pet.needs, hunger: 101 } },
      { ...pet, needs: { ...pet.needs, hydration: -0.1 } },
      { ...pet, needs: { ...pet.needs, mood: Number.NaN } },
      { ...pet, health: 9 },
      { ...pet, health: Number.POSITIVE_INFINITY },
      { ...pet, ageInDays: -1 },
      { ...pet, ageInDays: 1.5 },
      { ...pet, isCarePaused: 'no' },
    ];
    for (const bad of bads) {
      expectTimeEngineError(() => advancePetStateTo(bad as PetState, last + 1000, TZ), 'INVALID_PET_STATE');
    }
    expectTimeEngineError(() => advancePetStateTo({ ...pet, lastSimulatedAt: Number.NaN }, last + 1000, TZ), 'INVALID_TIMESTAMP');
  });

  it('options 非法', () => {
    expectTimeEngineError(() => advancePetStateTo(pet, last + 1000, TZ, { traceSegments: 'yes' as unknown as boolean }), 'INVALID_OPTIONS');
    expectTimeEngineError(() => advancePetStateTo(pet, last + 1000, TZ, 1 as unknown as { traceSegments?: boolean }), 'INVALID_OPTIONS');
  });

  it('時間戳超出 0000～9999 本地年份', () => {
    expectTimeEngineError(() => advancePetStateTo(pet, Date.UTC(10000, 0, 1), TZ), 'TIMESTAMP_OUT_OF_RANGE');
    expectTimeEngineError(() => advancePetStateTo({ ...pet, lastSimulatedAt: -8.64e15 }, last, TZ), 'TIMESTAMP_OUT_OF_RANGE');
  });
});

describe('極大時間戳穩定性（安全迴圈上限不誤觸）', () => {
  it('9999 年本地時間推進 2 日：正常結束、ageInDays +2、數值有限', () => {
    const start = localToUtcMs(0, 9999, 12, 1, 6, 59.9);
    const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 20.5, hydration: 100, mood: 50 } });
    const r = advancePetStateTo(pet, start + 2 * MS_PER_DAY, 0);
    expect(r.pet.ageInDays).toBe(2);
    for (const v of Object.values(r.pet.needs)) expect(Number.isFinite(v)).toBe(true);
    expect(getLocalDayStartUtcMs(start, 0)).toBe(localToUtcMs(0, 9999, 12, 1, 0));
  });
});
