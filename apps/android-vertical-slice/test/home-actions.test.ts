import { createRequire } from 'node:module';
import { act, createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  EAT_MS,
  HISS_COOLDOWN_MS,
  HISS_MS,
  PET_MS,
  POKE_WINDOW_MS,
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
  const hisses: boolean[] = [];
  const states: HomeState[] = [];
  const c = createHomeController({
    apply: async (i) => void applied.push(i),
    setSleeping: async (b) => void sleeps.push(b),
    setHissing: async (b) => void hisses.push(b),
    now: () => t,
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
  return { c, advance, applied, sleeps, hisses, states, timers };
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

describe('連戳尾巴哈氣（D-262-16）', () => {
  const tapTail = async (c: ReturnType<typeof setup>['c'], advance: (ms: number) => void): Promise<void> => {
    await c.pet('tail');
    advance(PET_MS);
  };

  it('摸背 4 次觸發哈氣（D-262-18）', async () => {
    const { c, advance, hisses } = setup();
    for (let i = 0; i < 3; i++) { await c.pet('back'); advance(PET_MS); }
    expect(c.getState().hissing).toBeFalsy();
    await c.pet('back');
    expect(c.getState().hissing).toBe(true);
    expect(hisses).toEqual([true]);
  });

  it('背＋尾混合 4 次觸發哈氣', async () => {
    const { c, advance } = setup();
    for (const r of ['back', 'tail', 'back'] as const) { await c.pet(r); advance(PET_MS); }
    expect(c.getState().hissing).toBeFalsy();
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
  });

  it('點頭不計入戳', async () => {
    const { c, advance, hisses } = setup();
    for (let i = 0; i < 6; i++) { await c.pet('head'); advance(PET_MS); }
    expect(c.getState().hissing).toBeFalsy();
    for (let i = 0; i < 3; i++) { await c.pet('back'); advance(PET_MS); }
    expect(c.getState().hissing).toBeFalsy();
    expect(hisses).toEqual([]);
  });

  it('第 3 次不觸發、第 4 次觸發哈氣，4 秒後恢復 idle', async () => {
    const { c, advance, hisses } = setup();
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    expect(c.getState().hissing).toBeFalsy();
    expect(hisses).toEqual([]);
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
    expect(c.getState().coreAnimIndex).toBe(0);
    expect(hisses).toEqual([true]);
    advance(HISS_MS - 1);
    expect(c.getState().hissing).toBe(true);
    advance(1);
    expect(c.getState().hissing).toBe(false);
    expect(c.getState().coreAnimIndex).toBe(0);
    expect(hisses).toEqual([true, false]);
  });

  it('動畫播放中的連點也計數：快速連戳 4 次即哈氣並中斷摸尾巴動畫', async () => {
    const { c, advance, hisses } = setup();
    for (let i = 0; i < 3; i++) {
      await c.pet('tail');
      advance(100);
    }
    expect(c.getState().hissing).toBeFalsy();
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
    expect(c.getState().coreAnimIndex).toBe(0);
    expect(hisses).toEqual([true]);
    advance(PET_MS); // 被中斷的摸摸計時器不得提前結束哈氣
    expect(c.getState().hissing).toBe(true);
    advance(HISS_MS - PET_MS);
    expect(c.getState().hissing).toBe(false);
  });

  it('第 1 次戳剛好在 10 秒前仍計入（閉區間，同 Game Core）', async () => {
    const { c, advance } = setup();
    for (let i = 0; i < 3; i++) await tapTail(c, advance); // 戳於 0、1.5、3 秒，現在 4.5 秒
    advance(POKE_WINDOW_MS - 3 * PET_MS); // 現在剛好 10 秒
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
  });

  it('超過 10 秒的戳不計入', async () => {
    const { c, advance, hisses } = setup();
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    advance(POKE_WINDOW_MS); // 前三次皆已出窗
    await c.pet('tail');
    expect(c.getState().hissing).toBeFalsy();
    expect(hisses).toEqual([]);
  });

  it('哈氣結束後 15 秒冷卻內不再觸發，冷卻後可再觸發', async () => {
    const { c, advance } = setup();
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    await c.pet('tail');
    advance(HISS_MS);
    for (let i = 0; i < 4; i++) await tapTail(c, advance); // 冷卻內第 4 次
    expect(c.getState().hissing).toBeFalsy();
    advance(HISS_COOLDOWN_MS);
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
  });

  it('冷卻中的戳不記錄：冷卻結束後需重新累計 4 次', async () => {
    const { c, advance } = setup();
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    await c.pet('tail');
    advance(HISS_MS + HISS_COOLDOWN_MS - 3_000);
    for (let i = 0; i < 3; i++) {
      await c.pet('tail'); // 冷卻最後 3 秒內連戳，不記錄
      advance(500);
    }
    advance(1_500); // 冷卻已過
    await c.pet('tail');
    expect(c.getState().hissing).toBeFalsy();
  });

  it('哈氣被睡覺中斷，冷卻仍自觸發起算 19 秒（同 Game Core）', async () => {
    const { c, advance } = setup();
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
    advance(1_000);
    await c.sleep();
    await c.wake();
    for (let i = 0; i < 4; i++) await tapTail(c, advance); // 觸發後 1～7 秒內，冷卻中
    expect(c.getState().hissing).toBeFalsy();
    advance(HISS_MS + HISS_COOLDOWN_MS); // 冷卻已過
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
  });

  it('睡覺中摸尾巴被擋且不計數；哈氣中其他互動被忽略；睡覺會結束哈氣', async () => {
    const { c, advance, hisses } = setup();
    await c.sleep();
    for (let i = 0; i < 5; i++) await c.pet('tail');
    await c.wake();
    for (let i = 0; i < 3; i++) await tapTail(c, advance);
    expect(c.getState().hissing).toBeFalsy();
    await c.pet('tail');
    expect(c.getState().hissing).toBe(true);
    await c.eat();
    expect(c.getState().coreAnimIndex).toBe(0);
    await c.sleep();
    expect(c.getState().hissing).toBe(false);
    expect(hisses).toEqual([true, false]);
  });
});
