import { describe, expect, it } from 'vitest';
import { isValidRiveLive } from '../scripts/live-bound.mjs';

describe('isValidRiveLive（verify-s21 live 值域）', () => {
  it('0 與 1 合法', () => {
    expect(isValidRiveLive(0)).toBe(true);
    expect(isValidRiveLive(1)).toBe(true);
  });

  it('負數拒絕（QA R3 B-01）', () => {
    expect(isValidRiveLive(-1)).toBe(false);
    expect(isValidRiveLive(-0.5)).toBe(false);
  });

  it('超過上限、非整數、NaN、非數字拒絕', () => {
    for (const v of [2, 0.5, NaN, Infinity, -Infinity, undefined, null, '1']) {
      expect(isValidRiveLive(v)).toBe(false);
    }
  });
});
