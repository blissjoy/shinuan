/**
 * SHINUAN-S2-02：health-penalty／threshold 清單模組單元測試（SPEC-02 設計 §3.3 步驟 1～2）。
 */
import { describe, expect, it } from 'vitest';
import {
  TIME_ENGINE_THRESHOLDS,
  TIME_THRESHOLD_FIELDS,
  computeEffectiveMoodHealthRate,
  computeLowMoodSegment,
  computeStarvationHealthRate,
} from '../src/index';

describe('TIME_ENGINE_THRESHOLDS（全 12 組門檻＋低心情計時與 Boost 額度）', () => {
  it('門檻值與 PRD §8.C.1 交點清單一致', () => {
    expect(TIME_THRESHOLD_FIELDS).toEqual([
      'hunger',
      'hydration',
      'mood',
      'health',
      'below40Hours',
      'below20Hours',
      'recoveryBoostAccumulatedHours',
    ]);
    expect(TIME_ENGINE_THRESHOLDS).toEqual({
      hunger: [60, 50, 20, 0],
      hydration: [60, 50, 20, 0],
      mood: [70, 40, 20, 0],
      health: [100, 40, 10],
      below40Hours: [72],
      below20Hours: [48],
      recoveryBoostAccumulatedHours: [2],
    });
    expect(Object.isFrozen(TIME_ENGINE_THRESHOLDS)).toBe(true);
    expect(Object.isFrozen(TIME_ENGINE_THRESHOLDS.health)).toBe(true);
  });
});

describe('computeLowMoodSegment（右極限）', () => {
  const lm = { below40Hours: 80, below20Hours: 50 };
  it('Mood >= 40（含正好 40 且不下降）→ 兩計時歸零、扣血 0', () => {
    expect(computeLowMoodSegment(50, -1.25, lm)).toEqual({ below40Hours: 0, below20Hours: 0, below40Rate: 0, below20Rate: 0, rawMoodHealthRate: 0 });
    expect(computeLowMoodSegment(40, 0, lm).below40Hours).toBe(0);
  });
  it('Mood 正好 40 且下降中 → 視為 < 40 持續累計', () => {
    const s = computeLowMoodSegment(40, -1.25, lm);
    expect(s.below40Hours).toBe(80);
    expect(s.below40Rate).toBe(1);
    expect(s.below20Hours).toBe(0);
    expect(s.rawMoodHealthRate).toBe(-0.05);
  });
  it('Mood 20~39：below20 歸零；below40 正好 72 → 右極限已超過（-0.05）；71.9 → 0', () => {
    expect(computeLowMoodSegment(30, -1.25, { below40Hours: 72, below20Hours: 5 })).toEqual({
      below40Hours: 72,
      below20Hours: 0,
      below40Rate: 1,
      below20Rate: 0,
      rawMoodHealthRate: -0.05,
    });
    expect(computeLowMoodSegment(30, -1.25, { below40Hours: 71.9, below20Hours: 5 }).rawMoodHealthRate).toBe(0);
  });
  it('Mood 0~19：below20 > 48 → -0.1（不疊加）；below20 <= 48 且 below40 > 72 → -0.05；其餘 0', () => {
    expect(computeLowMoodSegment(10, -1.25, { below40Hours: 80, below20Hours: 48 }).rawMoodHealthRate).toBe(-0.1);
    expect(computeLowMoodSegment(10, -1.25, { below40Hours: 80, below20Hours: 47 }).rawMoodHealthRate).toBe(-0.05);
    expect(computeLowMoodSegment(10, -1.25, { below40Hours: 60, below20Hours: 47 }).rawMoodHealthRate).toBe(0);
    expect(computeLowMoodSegment(0, 0, { below40Hours: 60, below20Hours: 47 }).below20Rate).toBe(1);
  });
});

describe('computeStarvationHealthRate／computeEffectiveMoodHealthRate', () => {
  it('飢餓扣血 -2.0；抵達 10 下限後歸零；無低需求為 0', () => {
    expect(computeStarvationHealthRate(true, 50)).toBe(-2);
    expect(computeStarvationHealthRate(true, 10)).toBe(0);
    expect(computeStarvationHealthRate(true, 10 + 1e-10)).toBe(0);
    expect(computeStarvationHealthRate(false, 50)).toBe(0);
  });
  it('低心情扣血 40 安全地板（下降方向）：health > 40 套用；正好 40（±1e-9）且淨速率 <= 0 為 0；< 40 為 0', () => {
    expect(computeEffectiveMoodHealthRate(-0.1, 40.5, 0)).toBe(-0.1);
    expect(computeEffectiveMoodHealthRate(-0.1, 40.5, -2)).toBe(-0.1);
    expect(computeEffectiveMoodHealthRate(-0.1, 40, 0)).toBe(0);
    expect(computeEffectiveMoodHealthRate(-0.1, 40, -2)).toBe(0);
    expect(computeEffectiveMoodHealthRate(-0.05, 40 + 1e-10, 0)).toBe(0);
    expect(computeEffectiveMoodHealthRate(-0.05, 30, 10)).toBe(0);
    expect(computeEffectiveMoodHealthRate(0, 90, 0)).toBe(0);
  });

  it('PO 決策 §3（BQ-01 選 A）：正好 40（±1e-9）且含低心情之淨速率 > 0（Boost 上升）→ 套用 rawMoodHealthRate', () => {
    expect(computeEffectiveMoodHealthRate(-0.1, 40, 10)).toBe(-0.1);
    expect(computeEffectiveMoodHealthRate(-0.05, 40 - 1e-10, 10)).toBe(-0.05);
    expect(computeEffectiveMoodHealthRate(-0.1, 40, 0.1)).toBe(0); // 淨速率 = 0 → 維持地板
  });
});
