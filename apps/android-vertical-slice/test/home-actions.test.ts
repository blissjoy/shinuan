import { createRequire } from 'node:module';
import { act, createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  FEEDBACK_MS,
  HISS_MS,
  NOTICE_MS,
  PET_MS,
  PLAY_MS,
  homeCueIcon,
  isBallRolling,
  SLEEPING_BLOCK_FEEDBACK,
  createHomeController,
  keepShownNeeds,
  outcomeFromSession,
  type HomeControllerDeps,
  type HomeState,
  type InteractKind,
  type InteractOutcome,
} from '@shinuan/pet-session';

function setup(interact?: HomeControllerDeps['interact']) {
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
    ...(interact ? { interact } : {}),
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

  it('玩耍：貓播 7、球滾動並冒愛心；播放中重複按不重複結算；結束後回到站立', async () => {
    const calls: InteractKind[] = [];
    const { c, advance, applied } = setup(async (k) => (calls.push(k), { ok: true, hiss: false }));
    await c.play();
    await c.play();
    expect(calls).toEqual(['play']);
    expect(isBallRolling(c.getState())).toBe(true);
    expect(homeCueIcon(c.getState())).toBe('heart');
    advance(PLAY_MS);
    expect(isBallRolling(c.getState())).toBe(false);
    expect(applied).toEqual([7, 0]);
  });

  it.each(['pet', 'play'] as const)('%s：結算還沒回覆前連按，只結算一次；回覆後可再按', async (kind) => {
    const replies: ((r: InteractOutcome) => void)[] = [];
    const interact = vi.fn(() => new Promise<InteractOutcome>((resolve) => replies.push(resolve)));
    const { c, advance } = setup(interact);
    const first = c[kind]();
    await Promise.all([c[kind](), c[kind]()]);
    expect(interact).toHaveBeenCalledTimes(1);
    replies[0]!({ ok: true, hiss: false });
    await first;
    advance(kind === 'pet' ? PET_MS : PLAY_MS);
    void c[kind]();
    expect(interact).toHaveBeenCalledTimes(2);
  });

  it('睡覺中與哈氣中不能玩；結算失敗時球照滾，貓不做玩耍動作', async () => {
    const calls: InteractKind[] = [];
    const asleep = setup(async (k) => (calls.push(k), { ok: true, hiss: false }));
    await asleep.c.sleep();
    await asleep.c.play();
    expect(calls).toEqual([]);
    const angry = setup(async () => ({ ok: true, hiss: true }));
    await angry.c.pet('tail');
    await angry.c.play();
    expect(isBallRolling(angry.c.getState())).toBe(false);
    const failed = setup(async () => ({ ok: false, message: 'x' }));
    await failed.c.play();
    expect(isBallRolling(failed.c.getState())).toBe(true);
    expect(failed.applied).toEqual([]);
  });

  it('播放中重複 pet 被忽略，不重啟計時；餵食不打斷摸頭', async () => {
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

  it('餵食、喝水只放碗並提示，不自行播吃喝動作', async () => {
    const care: InteractOutcome = { ok: true, hiss: false, care: { bowl: 'filled', reward: 0 } };
    const { c, advance, applied } = setup(async () => care);
    await c.eat();
    expect(c.getState()).toMatchObject({ coreAnimIndex: 0, feedback: '飼料裝滿了 🐟' });
    await c.water();
    expect(c.getState()).toMatchObject({ coreAnimIndex: 0, feedback: '水裝滿了 💧' });
    advance(FEEDBACK_MS);
    expect(c.getState().feedback).toBeNull();
    expect(applied).toEqual([]);
  });

  it('睡眠中 pet／eat／water 被忽略並提示', async () => {
    const { c, advance, applied } = setup();
    await c.sleep();
    for (const act of [c.pet, c.eat, c.water]) {
      await act();
      expect(c.getState()).toMatchObject({ coreAnimIndex: 3, isSleeping: true, feedback: SLEEPING_BLOCK_FEEDBACK });
      advance(FEEDBACK_MS);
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
    const { c, timers, applied } = setup(async () => ({ ok: true, hiss: false, care: { bowl: 'filled', reward: 0 } }));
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
    await act(async () => root.render(createElement(CatStage, { kittenKey: 'a', slots: [], bodyShapeIndex: 0, onState })));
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

describe('互動改走 Game Core（D-263-37）', () => {
  const okNoHiss: InteractOutcome = { ok: true, hiss: false };
  const okHiss: InteractOutcome = { ok: true, hiss: true };

  it('點頭走 pet、摸背／尾巴走 poke、餵食走 eat、喝水走 water', async () => {
    const calls: InteractKind[] = [];
    const { c, advance } = setup(async (k) => (calls.push(k), okNoHiss));
    await c.pet('head');
    advance(PET_MS);
    await c.pet('back');
    advance(PET_MS);
    await c.pet('tail');
    advance(PET_MS);
    await c.pet();
    advance(PET_MS);
    await c.eat();
    await c.water();
    expect(calls).toEqual(['pet', 'poke', 'poke', 'pet', 'eat', 'water']);
  });

  it('engine 回哈氣決策才哈氣：4 秒後恢復 idle，且中斷進行中動畫', async () => {
    let n = 0;
    const { c, advance, hisses } = setup(async () => (++n === 4 ? okHiss : okNoHiss));
    for (let i = 0; i < 3; i++) {
      await c.pet('tail');
      advance(100);
    }
    expect(c.getState().hissing).toBeFalsy();
    await c.pet('tail');
    expect(c.getState()).toMatchObject({ hissing: true, coreAnimIndex: 0 });
    expect(hisses).toEqual([true]);
    advance(PET_MS); // 被中斷的摸摸計時器不得提前結束哈氣
    expect(c.getState().hissing).toBe(true);
    advance(HISS_MS - PET_MS);
    expect(c.getState().hissing).toBe(false);
    expect(hisses).toEqual([true, false]);
  });

  it('哈氣中顯示生氣圖示，結束後消失；哈氣中按睡覺改顯示 Zzz（#395）', async () => {
    const { c, advance } = setup(async () => okHiss);
    await c.pet('head');
    expect(homeCueIcon(c.getState())).toBe('heart');
    await c.pet('tail');
    expect(homeCueIcon(c.getState())).toBe('angry');
    await c.pet('head'); // 哈氣中摸頭不換圖示
    expect(homeCueIcon(c.getState())).toBe('angry');
    advance(HISS_MS);
    expect(homeCueIcon(c.getState())).toBeNull();
    await c.pet('tail');
    await c.sleep();
    expect(homeCueIcon(c.getState())).toBe('sleep_zzz');
  });

  it('App 不自行判斷連戳：即使連戳多次，engine 未回哈氣就不哈氣', async () => {
    const { c, advance, hisses } = setup(async () => okNoHiss);
    for (let i = 0; i < 8; i++) {
      await c.pet('tail');
      advance(PET_MS);
    }
    expect(c.getState().hissing).toBeFalsy();
    expect(hisses).toEqual([]);
  });

  it('點頭即使 engine 回哈氣決策也不觸發哈氣；哈氣中再戳不重啟哈氣', async () => {
    const { c, hisses } = setup(async () => okHiss);
    await c.pet('head');
    expect(c.getState().hissing).toBeFalsy();
    await c.pet('tail'); // 播放中的摸頭動畫被連戳中斷
    expect(c.getState().hissing).toBe(true);
    await c.pet('tail');
    expect(hisses).toEqual([true]);
  });

  it('互動失敗（儲存失敗／時鐘回撥）：只顯示提示，不播動畫、不哈氣', async () => {
    const msg = '儲存失敗，請再試一次';
    const { c, advance, applied, hisses } = setup(async () => ({ ok: false, message: msg }));
    for (const act of [() => c.pet('head'), () => c.pet('tail'), () => c.eat(), () => c.water()]) {
      await act();
      expect(c.getState()).toMatchObject({ coreAnimIndex: 0, feedback: msg });
      advance(NOTICE_MS);
      expect(c.getState().feedback).toBeNull();
    }
    expect(applied).toEqual([]);
    expect(hisses).toEqual([]);
  });

  it('睡眠中不結算互動；摸頭播放中重複摸頭不重複結算，餵食照常結算', async () => {
    const calls: InteractKind[] = [];
    const { c, advance } = setup(async (k) => (calls.push(k), okNoHiss));
    await c.pet();
    await c.pet();
    await c.eat();
    expect(calls).toEqual(['pet', 'eat']);
    advance(PET_MS);
    await c.sleep();
    await c.pet('tail');
    await c.eat();
    await c.water();
    expect(calls).toEqual(['pet', 'eat']);
  });

  it('outcomeFromSession：失敗帶訊息、成功依行為決策判斷哈氣', () => {
    const base = { needsAndCoins: { hunger: 1, hydration: 1, mood: 1, health: 1, coins: 1 } };
    expect(outcomeFromSession({ ok: false, kind: 'SAVE_FAILED', message: 'x', ...base })).toEqual({ ok: false, message: 'x' });
    const okWith = (animationId: string, soundId: string | null) =>
      ({
        ok: true, outcome: null, saveFailed: false, ...base,
        result: { events: [], viewModel: { behavior: { animationId, soundId } } },
      }) as unknown as Parameters<typeof outcomeFromSession>[0];
    expect(outcomeFromSession(okWith('turn_back_angry', 'hiss'))).toMatchObject({ ok: true, hiss: true });
    expect(outcomeFromSession(okWith('pet', null))).toMatchObject({ ok: true, hiss: false });
  });

  it('keepShownNeeds：顯示內容沒變沿用舊物件，變了才換新', () => {
    const prev = { hunger: 50.9, hydration: 50, mood: 50, health: 80, coins: 5 };
    expect(keepShownNeeds(prev, { ...prev, hunger: 50.1 })).toBe(prev);
    const next = { ...prev, hunger: 49.9 };
    expect(keepShownNeeds(prev, next)).toBe(next);
    expect(keepShownNeeds(null, next)).toBe(next);
  });
});

describe('家門切換（#370）', () => {
  it('成功時說明顯示 3 秒後消失；睡覺中也能切換且不叫醒', async () => {
    const calls: InteractKind[] = [];
    const { c, advance } = setup(async (k) => (calls.push(k), { ok: true, hiss: false }));
    await c.sleep();
    await c.setDoor(false);
    expect(c.getState()).toMatchObject({ isSleeping: true, feedback: '門沒上鎖，牠可以自己出門' });
    advance(2999);
    expect(c.getState().feedback).not.toBeNull();
    advance(1);
    expect(c.getState().feedback).toBeNull();
    await c.setDoor(true);
    expect(c.getState().feedback).toBe('門上鎖了，牠不會自己出門');
    expect(calls).toEqual(['unlock_door', 'lock_door']);
  });

  it('失敗時顯示失敗原因', async () => {
    const { c } = setup(async () => ({ ok: false, message: '儲存失敗，請再試一次' }));
    await c.setDoor(false);
    expect(c.getState().feedback).toBe('儲存失敗，請再試一次');
  });
});
