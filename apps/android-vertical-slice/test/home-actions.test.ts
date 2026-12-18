import { createRequire } from 'node:module';
import { act, createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  EAT_MS,
  PET_MS,
  SLEEPING_BLOCK_FEEDBACK,
  WATER_FEEDBACK,
  WATER_MS,
  createHomeController,
  type HomeState,
} from '../src/home/home-actions';

function setup() {
  let t = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const applied: number[] = [];
  const sleeps: boolean[] = [];
  const states: HomeState[] = [];
  const c = createHomeController({
    apply: async (i) => void applied.push(i),
    setSleeping: async (b) => void sleeps.push(b),
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: t + ms, fn });
      return id;
    },
    clearTimer: (h) => void timers.delete(h as number),
    onChange: (s) => states.push(s),
  });
  const advance = (ms: number): void => {
    t += ms;
    for (const [id, tm] of [...timers]) {
      if (tm.at <= t) {
        timers.delete(id);
        tm.fn();
      }
    }
  };
  return { c, advance, applied, sleeps, states, timers };
}

describe('home-actions', () => {
  it('pet：播 5，PET_MS 後回 idle', async () => {
    const { c, advance, applied } = setup();
    await c.pet();
    expect(c.getState().coreAnimIndex).toBe(5);
    advance(PET_MS - 1);
    expect(c.getState().coreAnimIndex).toBe(5);
    advance(1);
    expect(c.getState().coreAnimIndex).toBe(0);
    expect(applied).toEqual([5, 0]);
  });

  it('eat：播 4，EAT_MS 後回 idle', async () => {
    const { c, advance, applied } = setup();
    await c.eat();
    expect(c.getState().coreAnimIndex).toBe(4);
    advance(EAT_MS);
    expect(c.getState().coreAnimIndex).toBe(0);
    expect(applied).toEqual([4, 0]);
  });

  it('動作播放中重複 pet／eat 被忽略，不重啟計時', async () => {
    const { c, advance, applied } = setup();
    await c.pet();
    advance(1000);
    await c.pet();
    await c.eat();
    expect(applied).toEqual([5]);
    advance(500);
    expect(c.getState().coreAnimIndex).toBe(0);
  });

  it('睡眠⇄醒來切換', async () => {
    const { c, applied, sleeps } = setup();
    await c.sleep();
    expect(c.getState()).toMatchObject({ coreAnimIndex: 3, isSleeping: true });
    await c.wake();
    expect(c.getState()).toMatchObject({ coreAnimIndex: 0, isSleeping: false });
    expect(applied).toEqual([3, 0]);
    expect(sleeps).toEqual([true, false]);
  });

  it('喝水只出現 feedback，不改 coreAnimIndex，約 2000ms 後清除', async () => {
    const { c, advance, applied } = setup();
    await c.water();
    expect(c.getState()).toMatchObject({ coreAnimIndex: 0, feedback: WATER_FEEDBACK });
    advance(WATER_MS);
    expect(c.getState()).toMatchObject({ coreAnimIndex: 0, feedback: null });
    expect(applied).toEqual([]);
  });

  it('睡眠中 pet／eat／water 被忽略並提示', async () => {
    const { c, advance, applied } = setup();
    await c.sleep();
    for (const act of [c.pet, c.eat, c.water]) {
      await act();
      expect(c.getState()).toMatchObject({ coreAnimIndex: 3, isSleeping: true, feedback: SLEEPING_BLOCK_FEEDBACK });
      advance(WATER_MS);
      expect(c.getState().feedback).toBeNull();
    }
    expect(applied).toEqual([3]);
  });

  it('sleep 取消播放中動作計時', async () => {
    const { c, advance } = setup();
    await c.pet();
    await c.sleep();
    advance(PET_MS * 2);
    expect(c.getState()).toMatchObject({ coreAnimIndex: 3, isSleeping: true });
  });

  it('apply 失敗時給 feedback、不拋出', async () => {
    const states: HomeState[] = [];
    const c = createHomeController({
      apply: async () => {
        throw new Error('boom');
      },
      setSleeping: async () => undefined,
      setTimer: () => 1,
      clearTimer: () => undefined,
      onChange: (s) => states.push(s),
    });
    await c.pet();
    expect(c.getState().feedback).toContain('boom');
  });

  it('dispose 清計時器且之後動作無效', async () => {
    const { c, timers, applied } = setup();
    await c.pet();
    await c.water();
    expect(timers.size).toBe(2);
    c.dispose();
    expect(timers.size).toBe(0);
    await c.eat();
    expect(applied).toEqual([5]);
  });
});

it('快速睡醒與撫摸時，舊的非同步睡眠指令不得覆寫最新互動', async () => {
  const { c, applied, sleeps } = setup();
  await Promise.all([c.sleep(), c.wake(), c.pet()]);
  expect(applied).toEqual([3, 5]);
  expect(sleeps).toEqual([false]);
  expect(c.getState()).toMatchObject({ coreAnimIndex: 5, isSleeping: false });
});

// Use the workspace's React DOM renderer with a hostless native View.
it('CatStage subscribes without a nursery Provider and changes live cadence', async () => {
  const webRequire = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url));
  const { createRoot } = webRequire('react-dom/client');
  let change!: (v: boolean) => void;
  let app!: (s: string) => void;
  const remove = vi.fn();
  const stage = {
    setMotionMode: vi.fn(), tickMotion: vi.fn(), dispose: vi.fn(), readState: async () => ({}),
  };
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
  vi.doMock('react-native', () => ({
    View: () => null, StyleSheet: { create: (s: unknown) => s },
    AccessibilityInfo: {
      isReduceMotionEnabled: async () => true,
      addEventListener: (_: string, fn: typeof change) => { change = fn; return { remove }; },
    },
    AppState: {
      currentState: 'active',
      addEventListener: (_: string, fn: typeof app) => { app = fn; return { remove }; },
    },
  }));
  vi.doMock('@rive-app/react-native', () => ({ Fit: {}, RiveView: () => null }));
  vi.doMock('../src/rive-stage/rive-assets', () => ({ loadRivBytes: async () => [] }));
  vi.doMock('../src/rive-stage/rive-factory', () => ({ riveFactory: {} }));
  vi.doMock('../src/rive-stage/stage-controller', () => ({ mountStage: async () => stage }));
  vi.doMock('../src/perf/stage-timing-runtime', () => ({ perfNow: Date.now, STAGE_TIMING: { endStage() {} } }));
  const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
  try {
    const { CatStage } = await import('../src/rive-stage/CatStage');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const onState = vi.fn();
    await act(async () => root.render(createElement(CatStage, { kittenKey: 'a', slots: [], onState })));
    expect(onState).toHaveBeenCalledWith(expect.objectContaining({ justMounted: true }));
    expect(stage.setMotionMode).toHaveBeenLastCalledWith(true, true);
    vi.advanceTimersByTime(250);
    expect(stage.tickMotion).toHaveBeenCalledTimes(1);
    await act(async () => change(false));
    expect(stage.setMotionMode).toHaveBeenLastCalledWith(true, false);
    vi.advanceTimersByTime(250);
    expect(stage.tickMotion).toHaveBeenCalledTimes(6);
    app('background');
    vi.advanceTimersByTime(500);
    expect(stage.tickMotion).toHaveBeenCalledTimes(6);
    app('active');
    await act(async () => change(true));
    vi.advanceTimersByTime(250);
    expect(stage.tickMotion).toHaveBeenCalledTimes(7);
    stage.tickMotion.mockImplementationOnce(() => { throw new Error('blinkTrigger failed'); });
    vi.advanceTimersByTime(1000);
    expect(stage.tickMotion).toHaveBeenCalledTimes(8);
    expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({
      status: 'error', error: { phase: 'contract', message: 'LifeMotion VM: blinkTrigger failed' },
    }));
  } finally {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
  expect(remove).toHaveBeenCalled();
  expect(stage.dispose).toHaveBeenCalledOnce();
});
