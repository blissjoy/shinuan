/**
 * SHINUAN-S2-01：右極限門檻比較與 Signed Rate Threshold Crossing 單元測試
 * （Master PRD v2.1.31 §8.C.1；SPEC-02 設計 §3.3；PO 決策 §4 Q1 = B）。
 */
import { describe, expect, it } from 'vitest';
import {
  S2_01_NEED_THRESHOLDS,
  computeSignedCrossingMs,
  isAboveRightLimit,
  isBelowRightLimit,
  snapToThresholds,
} from '../src/index';

const H = 3_600_000;

describe('isBelowRightLimit / isAboveRightLimit（t_start + 0⁺ 語義）', () => {
  it('嚴格低於／高於門檻時與速率無關', () => {
    expect(isBelowRightLimit(19, 20, 0)).toBe(true);
    expect(isBelowRightLimit(19, 20, 5)).toBe(true);
    expect(isBelowRightLimit(21, 20, -5)).toBe(false);
    expect(isAboveRightLimit(21, 20, 0)).toBe(true);
    expect(isAboveRightLimit(19, 20, 5)).toBe(false);
  });

  it('等於門檻（含 VALUE_EPSILON 內）時由速率方向決定', () => {
    expect(isBelowRightLimit(20, 20, -4)).toBe(true);
    expect(isBelowRightLimit(20, 20, 0)).toBe(false);
    expect(isBelowRightLimit(20, 20, 4)).toBe(false);
    expect(isBelowRightLimit(20 + 5e-10, 20, -4)).toBe(true);
    expect(isAboveRightLimit(20, 20, 4)).toBe(true);
    expect(isAboveRightLimit(20, 20, 0)).toBe(false);
    expect(isAboveRightLimit(20 - 5e-10, 20, 1)).toBe(true);
  });

  it('距門檻超過 VALUE_EPSILON 時不視為等於門檻', () => {
    expect(isBelowRightLimit(20 + 1.1e-9, 20, -4)).toBe(false);
    expect(isAboveRightLimit(20 - 1.1e-9, 20, 4)).toBe(false);
  });
});

describe('computeSignedCrossingMs', () => {
  const t0 = 1_000_000;

  it('朝門檻移動且交點落在區段內 → 回傳精確交點', () => {
    // 30 → 20，速率 -4/hr → 2.5h
    expect(computeSignedCrossingMs(t0, t0 + 3 * H, 30, 20, -4)).toBe(t0 + 2.5 * H);
    // 上升：10 → 20，速率 +10/hr → 1h
    expect(computeSignedCrossingMs(t0, t0 + 3 * H, 10, 20, 10)).toBe(t0 + H);
  });

  it('交點正好等於 tMax → 採用', () => {
    expect(computeSignedCrossingMs(t0, t0 + 2.5 * H, 30, 20, -4)).toBe(t0 + 2.5 * H);
  });

  it('速率為 0、遠離門檻、已在門檻、交點超出區段 → null', () => {
    expect(computeSignedCrossingMs(t0, t0 + H, 30, 20, 0)).toBeNull();
    expect(computeSignedCrossingMs(t0, t0 + H, 30, 20, 4)).toBeNull();
    expect(computeSignedCrossingMs(t0, t0 + H, 20, 20, -4)).toBeNull();
    expect(computeSignedCrossingMs(t0, t0 + H, 20 + 5e-10, 20, -4)).toBeNull();
    expect(computeSignedCrossingMs(t0, t0 + H, 30, 20, -4)).toBeNull();
    expect(computeSignedCrossingMs(t0, t0 + H, 30, 20, Number.NaN)).toBeNull();
  });

  it('PO Q1 = B：現實時間戳下近端交點（< TIME_EPSILON_MS）不再被排除', () => {
    // 20 + 1.05e-9 → 20，速率 -4/hr：deltaHours = 2.625e-10h ≈ 0.000945 ms
    const real = Date.UTC(2026, 2, 10, 12);
    const cross = computeSignedCrossingMs(real, real + 900_000, 20 + 1.05e-9, 20, -4);
    expect(cross).not.toBeNull();
    expect(cross!).toBeGreaterThan(real);
    expect(cross! - real).toBeLessThan(1e-3);
  });

  it('PO Q1 = B：極大時間戳下 ULP 吸收時回傳值 <= tStart（交由呼叫端當下貼齊）', () => {
    const big = Date.UTC(9000, 2, 10, 12);
    const cross = computeSignedCrossingMs(big, big + 900_000, 20 + 1.05e-9, 20, -4);
    expect(cross).not.toBeNull();
    expect(cross!).toBeLessThanOrEqual(big);
  });
});

describe('S2_01_NEED_THRESHOLDS 與 snapToThresholds', () => {
  it('本單門檻：Hunger/Hydration = 20, 0；Mood = 0', () => {
    expect(S2_01_NEED_THRESHOLDS).toEqual({ hunger: [20, 0], hydration: [20, 0], mood: [0] });
    expect(Object.isFrozen(S2_01_NEED_THRESHOLDS)).toBe(true);
  });

  it('VALUE_EPSILON 內貼齊精確門檻，範圍外原值回傳', () => {
    expect(snapToThresholds(19.9999999999, [20, 0])).toBe(20);
    expect(snapToThresholds(20.0000000005, [20, 0])).toBe(20);
    expect(snapToThresholds(-1e-12, [20, 0])).toBe(0);
    expect(snapToThresholds(19.99, [20, 0])).toBe(19.99);
  });
});
