/**
 * #325 PR-2a 批 2b：前景 60 秒計時器、危急旗標推送、Game Session 記憶體推進（不寫存檔）。開發自測不等於獨立 QA 驗收。
 */
import { describe, expect, it } from 'vitest';
import { createCriticalPusher, createForegroundTicker, FOREGROUND_TICK_MS } from '../src/app/foreground-ticker';

function fakeEnv(initial: string) {
  let listener: ((s: string) => void) | null = null;
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let nextId = 1;
  let removed = false;
  const appState = {
    currentState: initial,
    addEventListener: (_t: 'change', l: (s: string) => void) => {
      listener = l;
      return { remove: () => { removed = true; } };
    },
  };
  return {
    appState,
    timers,
    isRemoved: () => removed,
    emit: (s: string) => listener?.(s),
    setInterval: (fn: () => void, ms: number) => { const id = nextId++; timers.set(id, { fn, ms }); return id; },
    clearInterval: (h: unknown) => { timers.delete(h as number); },
  };
}

describe('createForegroundTicker', () => {
  it('前景啟動時建立 60 秒計時器並可觸發 onTick', () => {
    const env = fakeEnv('active');
    let n = 0;
    createForegroundTicker({ ...env, onTick: () => { n += 1; } });
    expect(env.timers.size).toBe(1);
    const t = [...env.timers.values()][0]!;
    expect(t.ms).toBe(FOREGROUND_TICK_MS);
    expect(FOREGROUND_TICK_MS).toBe(60_000);
    t.fn();
    expect(n).toBe(1);
  });
  it('背景時停止、回前景重啟、不重複建立', () => {
    const env = fakeEnv('active');
    createForegroundTicker({ ...env, onTick: () => undefined });
    env.emit('background');
    expect(env.timers.size).toBe(0);
    env.emit('active');
    env.emit('active');
    expect(env.timers.size).toBe(1);
  });
  it('啟動時為背景則不建立計時器；dispose 清除計時器與監聽', () => {
    const env = fakeEnv('background');
    const t = createForegroundTicker({ ...env, onTick: () => undefined });
    expect(env.timers.size).toBe(0);
    env.emit('active');
    expect(env.timers.size).toBe(1);
    t.dispose();
    expect(env.timers.size).toBe(0);
    expect(env.isRemoved()).toBe(true);
  });
});

describe('createCriticalPusher', () => {
  it('值改變才推送；相同值不重送', async () => {
    const calls: boolean[] = [];
    const p = createCriticalPusher(async (v) => { calls.push(v); return v; });
    await p.sync(false);
    await p.sync(false);
    await p.sync(true);
    await p.sync(true);
    await p.sync(false);
    expect(calls).toEqual([false, true, false]);
  });
  it('舞台未就緒（回 null）不記為已送達，下次仍會重送；reset 後重送', async () => {
    const calls: boolean[] = [];
    let ready = false;
    const p = createCriticalPusher(async (v) => { calls.push(v); return ready ? v : null; });
    await p.sync(true);
    ready = true;
    await p.sync(true);
    await p.sync(true);
    expect(calls).toEqual([true, true]);
    p.reset();
    await p.sync(true);
    expect(calls).toEqual([true, true, true]);
  });
});
