import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_WINDOW_MS, createDoubleTap } from '../src/index';

const T0 = 1_800_000_000_000;

describe('雙擊頭部判斷（PRD §8.B.1-A）', () => {
  it('800 ms 內（含）算第 2 下，超過或時鐘倒退不算', () => {
    const taps = createDoubleTap();
    expect(DOUBLE_TAP_WINDOW_MS).toBe(800);
    expect(taps.isSecond(T0)).toBe(false);
    taps.note(T0, true);
    expect([0, 800, 801, -1].map((d) => taps.isSecond(T0 + d))).toEqual([true, true, false, false]);
  });

  it('第 2 下之後重新起算；沒有生效的摸頭不起算；倒退後以新的時間起算', () => {
    const taps = createDoubleTap();
    taps.note(T0, true);
    taps.note(T0 + 300, true);
    expect(taps.isSecond(T0 + 600)).toBe(false);
    taps.note(T0 + 600, false);
    expect(taps.isSecond(T0 + 700)).toBe(false);
    taps.note(T0 + 700, true);
    taps.note(T0 - 60_000, true);
    expect(taps.isSecond(T0 - 59_500)).toBe(true);
    taps.reset();
    expect(taps.isSecond(T0 - 59_500)).toBe(false);
  });
});
