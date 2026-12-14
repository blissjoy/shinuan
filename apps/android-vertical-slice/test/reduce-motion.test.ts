import { describe, expect, it } from 'vitest';
import { REDUCED_INTRO_MS, resolveIntroMs, watchReduceMotion, type ReduceMotionSource } from '../src/platform/reduce-motion-core';

describe('resolveIntroMs', () => {
  it('一般模式維持正常時長，測試模式縮短，減少動態更短且優先', () => {
    expect(resolveIntroMs(1200, 250, false, false)).toBe(1200);
    expect(resolveIntroMs(1200, 250, true, false)).toBe(250);
    expect(resolveIntroMs(1200, 250, false, true)).toBe(REDUCED_INTRO_MS);
    expect(resolveIntroMs(1200, 250, true, true)).toBe(REDUCED_INTRO_MS);
  });
});

describe('watchReduceMotion', () => {
  it('讀取初值、接收變更、取消後不再回呼', async () => {
    let handler: ((e: boolean) => void) | null = null;
    let removed = false;
    const src: ReduceMotionSource = {
      isReduceMotionEnabled: () => Promise.resolve(true),
      addEventListener: (_n, h) => { handler = h; return { remove: () => { removed = true; } }; },
    };
    const seen: boolean[] = [];
    const stop = watchReduceMotion(src, (v) => seen.push(v));
    await Promise.resolve();
    await Promise.resolve();
    expect(seen).toEqual([true]);
    handler!(false);
    expect(seen).toEqual([true, false]);
    stop();
    expect(removed).toBe(true);
    handler!(true);
    expect(seen).toEqual([true, false]);
  });

  it('事件先於初值 resolve 到達時，不套用過期初值，最終值為事件值', async () => {
    let handler: ((e: boolean) => void) | null = null;
    let resolveInit: (v: boolean) => void = () => {};
    const src: ReduceMotionSource = {
      isReduceMotionEnabled: () => new Promise<boolean>((r) => { resolveInit = r; }),
      addEventListener: (_n, h) => { handler = h; return { remove: () => {} }; },
    };
    const seen: boolean[] = [];
    watchReduceMotion(src, (v) => seen.push(v));
    handler!(true);
    resolveInit(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(seen).toEqual([true]);
  });
});
