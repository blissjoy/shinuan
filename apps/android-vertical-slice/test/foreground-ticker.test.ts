/**
 * #325 PR-2a 批 2b／批 3：前景 60 秒計時器、危急旗標推送、前景 tick 主體的純函式測試。
 * （Game Session 記憶體推進 advanceInMemory 的測試在 game-session.test.ts。）開發自測不等於獨立 QA 驗收。
 */
import { describe, expect, it } from 'vitest';
import { createCriticalPusher, createForegroundTicker, createTickRunner, FOREGROUND_TICK_MS } from '../src/app/foreground-ticker';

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

describe('N5 前景判定', () => {
  for (const st of [null, undefined, 'unknown', 'inactive']) {
    it(`啟動時狀態為 ${String(st)} 視為前景並建立計時器`, () => {
      const env = fakeEnv('x');
      (env.appState as { currentState: string | null | undefined }).currentState = st;
      createForegroundTicker({ ...env, onTick: () => undefined });
      expect(env.timers.size).toBe(1);
    });
  }
  it('change 為 inactive 視為前景；僅 background 停止', () => {
    const env = fakeEnv('background');
    createForegroundTicker({ ...env, onTick: () => undefined });
    env.emit('inactive');
    expect(env.timers.size).toBe(1);
    env.emit('background');
    expect(env.timers.size).toBe(0);
  });
});

describe('N1／N7 createCriticalPusher', () => {
  it('push 拋例外（同步或非同步）：不記為已送達、不向外拋出、回報 onError，之後同值仍會重送', async () => {
    const errors: unknown[] = [];
    let mode: 'sync' | 'async' | 'ok' = 'sync';
    const pushed: boolean[] = [];
    const p = createCriticalPusher((v) => {
      if (mode === 'sync') throw new Error('sync boom');
      if (mode === 'async') return Promise.reject(new Error('async boom'));
      pushed.push(v);
      return Promise.resolve(v);
    }, (e) => errors.push(e));
    await expect(p.sync(true)).resolves.toBeUndefined();
    mode = 'async';
    await expect(p.sync(true)).resolves.toBeUndefined();
    expect(errors).toHaveLength(2);
    mode = 'ok';
    await p.sync(true);
    await p.sync(true);
    expect(pushed).toEqual([true]);
  });
});

describe('N6／N7 createTickRunner', () => {
  function rig() {
    const calls: string[] = [];
    const results: number[] = [];
    let disposed = false;
    let release: (() => void) | null = null;
    const base = {
      enqueue: <T,>(job: () => Promise<T>) => job(),
      sample: async () => { calls.push('sample'); return 1; },
      advanceInMemory: async (s: number) => { calls.push('advanceInMemory'); return s + 1; },
      onResult: (r: number) => { results.push(r); },
      isDisposed: () => disposed,
    };
    return { calls, results, base, dispose: () => { disposed = true; }, gate: () => new Promise<void>((r) => { release = r; }), open: () => release?.() };
  }
  it('tick 只呼叫記憶體推進與取樣，並回報結果（不經任何寫存檔方法）', async () => {
    const r = rig();
    await createTickRunner(r.base)();
    expect(r.calls).toEqual(['sample', 'advanceInMemory']);
    expect(r.results).toEqual([2]);
  });
  it('上一個 tick 仍在執行時略過新 tick；完成後可再執行', async () => {
    const r = rig();
    const g = r.gate();
    const run = createTickRunner({ ...r.base, sample: async () => { await g; r.calls.push('sample'); return 1; } });
    const first = run();
    await run();
    r.open();
    await first;
    expect(r.calls).toEqual(['sample', 'advanceInMemory']);
    await run();
    expect(r.calls.length).toBe(4);
  });
  it('卸載後不再回報結果；推進拋例外交 onError、不外拋', async () => {
    const r = rig();
    const g = r.gate();
    const run = createTickRunner({ ...r.base, advanceInMemory: async (s: number) => { await g; return s; } });
    const p = run();
    r.dispose();
    r.open();
    await p;
    expect(r.results).toEqual([]);
    const r2 = rig();
    const errs: unknown[] = [];
    await createTickRunner({ ...r2.base, advanceInMemory: async () => { throw new Error('boom'); }, onError: (e) => errs.push(e) })();
    expect(errs).toHaveLength(1);
    expect(r2.results).toEqual([]);
  });
  it('取樣失敗時略過本次 tick、不推進，並交 onError 記錄', async () => {
    const r = rig();
    const errs: unknown[] = [];
    await createTickRunner({ ...r.base, sample: async () => { throw new Error('clock'); }, onError: (e) => errs.push(e) })();
    expect(r.results).toEqual([]);
    expect(r.calls).toEqual([]);
    expect(errs).toHaveLength(1);
    expect((errs[0] as Error).message).toBe('clock');
  });
});
