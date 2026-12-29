/** #416 D-LT-09：拿出玩具時貓不一定過來；毛線球會走過去玩，玩的時候冒愛心。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import {
  BALL_PLAY_CAT_X,
  HOME_CAT,
  PLAY_MS,
  SLEEPING_BLOCK_FEEDBACK,
  createCatPosition,
  createHomeController,
  homeCueIcon,
  isBallRolling,
  isHomeSleeping,
  isToyInUse,
  movingToy,
  playingToy,
  resolveHomePose,
  type BehaviorSnapshot,
  type HomeController,
  type HomePose,
  type InteractOutcome,
} from '../src/index';

const pose = (animationId: BehaviorSnapshot['decision']['animationId'], category: Parameters<typeof resolveHomePose>[1] = 'IDLE_AND_PATROL'): HomePose =>
  resolveHomePose(
    {
      decision: { animationId, tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 },
      display: { isSleeping: animationId === 'sleep', isHealthCritical: false },
      startedAt: 0,
      endsAt: null,
      motionIntent: animationId === 'walk' ? 'walk' : 'hold',
    },
    category,
    0,
    0,
    { canWalk: true, canJump: true },
  ).pose;

/** 逐格與計時器共用同一個時鐘；`away` 為 true 時貓先被放到房間左側。 */
async function rig(options: { joins?: () => Promise<boolean>; base?: HomePose; outcome?: InteractOutcome; away?: boolean; reduced?: boolean } = {}) {
  let time = 1000;
  let frame: (() => void) | null = null;
  let id = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const position = createCatPosition();
  const interact = vi.fn(async () => options.outcome ?? ({ ok: true, hiss: false } as InteractOutcome));
  const ctrl: HomeController = createHomeController({
    apply: async () => undefined,
    setSleeping: async () => undefined,
    setHissing: async () => undefined,
    applyPose: async () => undefined,
    setSideWalk: async () => undefined,
    motion: { now: () => time, requestFrame: (fn) => (frame = fn), cancelFrame: () => (frame = null), position, sideWalk: () => false },
    interact,
    ...(options.joins !== undefined && { joinsPlay: options.joins }),
    reducedMotion: () => options.reduced === true,
    setTimer: (fn, ms) => (timers.set(++id, { at: time + ms, fn }), id),
    clearTimer: (h) => void timers.delete(h as number),
    onChange: vi.fn(),
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  const run = async (ms: number): Promise<void> => {
    for (let t = 0; t < ms; t += 20) {
      time += 20;
      const fn = frame;
      frame = null;
      fn?.();
      for (const [h, v] of [...timers]) if (v.at <= time && timers.delete(h)) v.fn();
      await flush();
    }
  };
  const x = (): number => HOME_CAT.roomCenterX + position.get().x * 768;
  ctrl.setVisible(true);
  await ctrl.syncStage();
  ctrl.setBasePose(pose('cat_loaf'));
  await flush();
  if (options.away !== false) {
    // 借走到貓砂盆的演出把貓帶離球旁
    ctrl.visitLitterBox();
    await run(2000);
    ctrl.cancelLitterVisit();
    await flush();
    expect(Math.abs(x() - BALL_PLAY_CAT_X)).toBeGreaterThan(20);
  }
  if (options.base !== undefined) ctrl.setBasePose(options.base);
  await flush();
  const feet = (): number => position.get().y;
  /** 把貓拖到坐墊上放下。 */
  const toCushion = async (): Promise<void> => {
    expect(ctrl.startDrag()).toBe(true);
    ctrl.dragBy(400, -120);
    ctrl.endDrag(false, true);
    await run(3000);
    expect(feet()).toBeLessThan(0);
  };
  const state = () => ctrl.getState();
  const untilPlaying = async (): Promise<void> => {
    for (let i = 0; i < 1000 && playingToy(state()) === null; i++) await run(20);
    expect(playingToy(state())).not.toBeNull();
  };
  return { ctrl, run, flush, x, feet, toCushion, state, interact, untilPlaying, timers };
}
const yes = async () => true;
const no = async () => false;

describe('貓要玩', () => {
  it('毛線球：先走到球旁，到了才結算、球才滾、冒愛心；玩完回到原本的姿勢', async () => {
    const r = await rig({ joins: yes });
    await r.ctrl.play('yarn');
    expect(r.interact).not.toHaveBeenCalled();
    expect(r.state().pose?.rive.coreAnimIndex).toBe(1);
    expect([isBallRolling(r.state()), isToyInUse(r.state()), homeCueIcon(r.state())]).toEqual([false, true, null]);
    await r.untilPlaying();
    expect(Math.abs(r.x() - BALL_PLAY_CAT_X)).toBeLessThan(5);
    expect(r.interact).toHaveBeenCalledTimes(1);
    expect(r.interact).toHaveBeenCalledWith('play', undefined, true);
    expect([isBallRolling(r.state()), homeCueIcon(r.state())]).toEqual([true, 'heart']);
    await r.run(PLAY_MS + 200);
    expect([movingToy(r.state()), isToyInUse(r.state()), homeCueIcon(r.state())]).toEqual([null, false, null]);
    expect(r.state().pose?.key).toBe(pose('cat_loaf').key);
    expect(r.timers.size).toBe(0);
    await r.ctrl.play('wand');
    expect(r.interact).toHaveBeenCalledTimes(2);
  });

  it('逗貓棒、已在球旁、不是閒著、減少動態：在原地玩', async () => {
    for (const [toy, options] of [
      ['wand', {}],
      ['yarn', { away: false }],
      ['yarn', { reduced: true }],
      ['yarn', { base: pose('sit', 'MODERATE_NEEDS') }],
      ['yarn', { base: pose('belly_roll', 'PLAYER_INTERACTION') }],
    ] as const) {
      const r = await rig({ joins: yes, ...options });
      const at = r.x();
      await r.ctrl.play(toy);
      expect(playingToy(r.state())).toBe(toy);
      expect(r.x()).toBe(at);
      expect(r.interact).toHaveBeenCalledTimes(1);
    }
  });

  it.each(['belly_roll', 'run_chase'] as const)('待機動作 %s 也算閒著（PRD §8.B.1），會過來', async (animationId) => {
    const r = await rig({ joins: yes, base: pose(animationId) });
    await r.ctrl.play('yarn');
    await r.untilPlaying();
    expect(Math.abs(r.x() - BALL_PLAY_CAT_X)).toBeLessThan(5);
    await r.run(PLAY_MS + 200);
    expect(r.state().pose?.key).toBe(pose(animationId).key);
  });

  it('在坐墊上：先跳到地板的球旁，落地才結算一次；跳的途中再按不重來', async () => {
    const r = await rig({ joins: yes });
    await r.toCushion();
    await r.ctrl.play('yarn');
    expect([r.interact.mock.calls.length, isToyInUse(r.state()), isBallRolling(r.state())]).toEqual([0, true, false]);
    await r.run(200);
    await r.ctrl.play('wand');
    await r.untilPlaying();
    expect([playingToy(r.state()), r.feet()]).toEqual(['yarn', 0]);
    expect(Math.abs(r.x() - BALL_PLAY_CAT_X)).toBeLessThan(5);
    await r.run(PLAY_MS + 200);
    expect(r.interact).toHaveBeenCalledTimes(1);
    expect([isToyInUse(r.state()), r.state().pose?.key]).toEqual([false, pose('cat_loaf').key]);
  });

  it.each<[string, (c: HomeController) => void]>([
    ['睡覺', (c) => void c.sleep()],
    ['離開首頁', (c) => c.setVisible(false)],
    ['拖曳', (c) => void (c.startDrag() && c.endDrag(false, true))],
  ])('從坐墊下來前後%s：不玩也不補玩', async (_name, act) => {
    for (const wait of [0, 200]) {
      const r = await rig({ joins: yes });
      await r.toCushion();
      await r.ctrl.play('yarn');
      await r.run(wait);
      act(r.ctrl);
      await r.run(6000);
      if (_name === '拖曳' && wait > 0) continue; // 跳到一半抓不起來，照常落地去玩
      expect([r.interact.mock.calls.length, isToyInUse(r.state())]).toEqual([0, false]);
    }
  });

  it('走過去途中再按玩具不重來也不換；結算失敗就停下，之後可再玩', async () => {
    const r = await rig({ joins: yes, outcome: { ok: false, message: 'x' } });
    await r.ctrl.play('yarn');
    await r.run(200);
    await r.ctrl.play('wand');
    expect(r.interact).not.toHaveBeenCalled();
    for (let i = 0; i < 1000 && r.interact.mock.calls.length === 0; i++) await r.run(20);
    await r.flush();
    expect([playingToy(r.state()), isToyInUse(r.state())]).toEqual([null, false]);
    expect(r.state().pose?.key).toBe(pose('cat_loaf').key);
    await r.ctrl.play('wand');
    expect(r.interact).toHaveBeenCalledTimes(2);
  });

  it.each<[string, (c: HomeController) => void]>([
    ['摸頭', (c) => void c.pet()],
    ['餵食', (c) => void c.eat()],
    ['睡覺', (c) => void c.sleep()],
    ['拖曳', (c) => void c.startDrag()],
    ['離開首頁', (c) => c.setVisible(false)],
    ['切到背景或開啟減少動態', (c) => c.cancelLitterVisit()],
    ['貓自己去吃', (c) => c.setBasePose(pose('eat'))],
    ['貓自己睡著', (c) => c.setBasePose(pose('sleep', 'SLEEP_MODE'))],
    ['銷毀', (c) => c.dispose()],
  ])('走過去途中%s：不玩也不補玩', async (name, act) => {
    const r = await rig({ joins: yes });
    await r.ctrl.play('yarn');
    await r.run(200);
    act(r.ctrl);
    await r.run(15_000);
    expect(r.interact.mock.calls.filter(([kind]: unknown[]) => kind === 'play')).toEqual([]);
    if (name !== '銷毀') expect(isToyInUse(r.state())).toBe(false);
  });
});

describe('貓不想玩', () => {
  it.each(['yarn', 'wand'] as const)('%s 自己動一次，貓留在原地；不結算、沒有愛心；結束後可再試', async (toy) => {
    const r = await rig({ joins: no });
    const at = r.x();
    await r.ctrl.play(toy);
    expect([movingToy(r.state()), playingToy(r.state()), isBallRolling(r.state())]).toEqual([toy, null, toy === 'yarn']);
    expect([homeCueIcon(r.state()), isToyInUse(r.state())]).toEqual([null, true]);
    await r.run(PLAY_MS + 40);
    expect([movingToy(r.state()), isToyInUse(r.state())]).toEqual([null, false]);
    expect(r.x()).toBe(at);
    expect(r.interact).not.toHaveBeenCalled();
    expect(r.timers.size).toBe(0);
    await r.ctrl.play(toy);
    expect(movingToy(r.state())).toBe(toy);
  });
});

describe('睡覺時不玩', () => {
  it.each([
    ['貓自己睡著', 'yarn'],
    ['貓自己睡著', 'wand'],
    ['玩家按了睡覺', 'yarn'],
    ['玩家按了睡覺', 'wand'],
  ] as const)('%s（%s）：不問、不結算、玩具不動、不吵醒，只提示', async (how, toy) => {
    const joins = vi.fn(yes);
    const natural = how === '貓自己睡著';
    const r = await rig({ joins, ...(natural && { base: pose('sleep', 'SLEEP_MODE') }) });
    if (!natural) await r.ctrl.sleep();
    const before = r.state();
    await r.ctrl.play(toy);
    expect([joins.mock.calls.length, r.interact.mock.calls.length, isToyInUse(r.state()), isHomeSleeping(r.state())]).toEqual([0, 0, false, true]);
    expect(r.state()).toEqual({ ...before, feedback: SLEEPING_BLOCK_FEEDBACK });
  });

  it('自己睡著後摸醒了就能玩', async () => {
    const r = await rig({ joins: yes, base: pose('sleep', 'SLEEP_MODE') });
    r.ctrl.setBasePose(pose('cat_loaf'));
    await r.flush();
    await r.ctrl.play('wand');
    expect(r.interact).toHaveBeenCalledTimes(1);
  });
});

describe('詢問', () => {
  it('還沒問完再按只問一次；期間按了睡覺就不玩', async () => {
    let answer!: (v: boolean) => void;
    const joins = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    const r = await rig({ joins });
    const first = r.ctrl.play('wand');
    await r.ctrl.play('wand');
    expect(joins).toHaveBeenCalledTimes(1);
    void r.ctrl.sleep();
    answer(true);
    await first;
    expect(r.interact).not.toHaveBeenCalled();
  });

  it('問的時候貓自己睡著就不玩，並提示先叫醒', async () => {
    for (const joined of [true, false]) {
      let answer!: (v: boolean) => void;
      const r = await rig({ joins: () => new Promise<boolean>((resolve) => (answer = resolve)) });
      const asked = r.ctrl.play('wand');
      r.ctrl.setBasePose(pose('sleep', 'SLEEP_MODE'));
      expect(r.state().feedback).not.toBe('睡覺中，先叫醒牠');
      answer(joined);
      await asked;
      expect([r.interact.mock.calls.length, isToyInUse(r.state()), isHomeSleeping(r.state())]).toEqual([0, false, true]);
      expect(r.state().feedback).toBe('睡覺中，先叫醒牠');
    }
  });

  it('問不到就當作要玩', async () => {
    const r = await rig({ joins: async () => Promise.reject(new Error('x')) });
    await r.ctrl.play('wand');
    expect(r.interact).toHaveBeenCalledTimes(1);
  });
});
