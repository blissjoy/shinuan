/**
 * 網頁版生命動畫計時器（startLifeMotion）：可見時推進、不可見時停止、卸載清理、reduced 較長間隔、錯誤回報。
 * 開發自測，不等於獨立 QA 驗收。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startLifeMotion } from '../src/rive-stage/life-motion-timer';

type Listener = (event: { matches: boolean }) => void;

function setup(opts: { visible?: boolean; reduced?: boolean } = {}) {
  const docListeners = new Set<() => void>();
  const doc = {
    visibilityState: opts.visible === false ? 'hidden' : 'visible',
    addEventListener: (_: string, fn: () => void) => docListeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => docListeners.delete(fn),
  };
  const mqListeners = new Set<Listener>();
  const mq = {
    matches: opts.reduced === true,
    addEventListener: (_: string, fn: Listener) => mqListeners.add(fn),
    removeEventListener: (_: string, fn: Listener) => mqListeners.delete(fn),
  };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', { matchMedia: () => mq });
  const stage = { setMotionMode: vi.fn(), tickMotion: vi.fn() };
  return {
    doc, mq, stage, docListeners, mqListeners,
    setVisible(v: boolean) { doc.visibilityState = v ? 'visible' : 'hidden'; docListeners.forEach((f) => f()); },
    setReduced(r: boolean) { mq.matches = r; mqListeners.forEach((f) => f({ matches: r })); },
  };
}

describe('startLifeMotion', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('可見時以 50ms 間隔推進 tickMotion，dt 取自 performance.now', () => {
    const h = setup();
    startLifeMotion(h.stage, vi.fn());
    expect(h.stage.setMotionMode).toHaveBeenLastCalledWith(true, false);
    vi.advanceTimersByTime(250);
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(5);
    for (const [dt] of h.stage.tickMotion.mock.calls) expect(dt).toBeCloseTo(50, 0);
  });

  it('不可見時停止並呼叫 setMotionMode(false)，恢復可見後繼續', () => {
    const h = setup();
    startLifeMotion(h.stage, vi.fn());
    vi.advanceTimersByTime(100);
    h.setVisible(false);
    expect(h.stage.setMotionMode).toHaveBeenLastCalledWith(false, false);
    const n = h.stage.tickMotion.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(n);
    h.setVisible(true);
    expect(h.stage.setMotionMode).toHaveBeenLastCalledWith(true, false);
    vi.advanceTimersByTime(100);
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(n + 2);
  });

  it('初始不可見時不啟動計時器', () => {
    const h = setup({ visible: false });
    startLifeMotion(h.stage, vi.fn());
    vi.advanceTimersByTime(1000);
    expect(h.stage.tickMotion).not.toHaveBeenCalled();
  });

  it('卸載時清除計時器與監聽並呼叫 setMotionMode(false, reduced)', () => {
    const h = setup();
    const stop = startLifeMotion(h.stage, vi.fn());
    vi.advanceTimersByTime(100);
    stop();
    expect(h.stage.setMotionMode).toHaveBeenLastCalledWith(false, false);
    expect(h.docListeners.size).toBe(0);
    expect(h.mqListeners.size).toBe(0);
    const n = h.stage.tickMotion.mock.calls.length;
    vi.advanceTimersByTime(1000);
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(n);
  });

  it('reduced 使用 250ms 間隔，變更時切換間隔', () => {
    const h = setup({ reduced: true });
    startLifeMotion(h.stage, vi.fn());
    expect(h.stage.setMotionMode).toHaveBeenLastCalledWith(true, true);
    vi.advanceTimersByTime(1000);
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(4);
    h.setReduced(false);
    expect(h.stage.setMotionMode).toHaveBeenLastCalledWith(true, false);
    vi.advanceTimersByTime(500);
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(14);
  });

  it('tickMotion 丟錯時停止計時器並以 LifeMotion VM 前綴回報', () => {
    const h = setup();
    const onError = vi.fn();
    startLifeMotion(h.stage, onError);
    h.stage.tickMotion.mockImplementationOnce(() => { throw new Error('boom'); });
    vi.advanceTimersByTime(500);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('LifeMotion VM: boom');
    expect(h.stage.tickMotion).toHaveBeenCalledTimes(1);
  });
});
