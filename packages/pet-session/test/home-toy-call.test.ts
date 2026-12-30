/** #416 D-LT-09：拿出玩具時貓不一定過來；毛線球會走過去玩，玩的時候冒愛心。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import {
  ANIM_PET,
  BALL_PLAY_CAT_X,
  HISS_MS,
  HOME_CAT,
  PLAY_MS,
  SLEEPING_BLOCK_FEEDBACK,
  TOY_CALL_MS,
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
  type ToyThrowOutcome,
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
async function rig(options: { toss?: () => Promise<ToyThrowOutcome>; base?: HomePose; outcome?: InteractOutcome; away?: boolean; reduced?: boolean } = {}) {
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
    ...(options.toss !== undefined && { throwToy: options.toss }),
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
const reply = (joined: boolean, situation: 'awake' | 'asleep' = 'awake', hiss = false): ToyThrowOutcome => ({ ok: true, joined, situation, hiss });
const yes = async () => reply(true);
const no = async () => reply(false);
const SLEEP = pose('sleep', 'SLEEP_MODE');
const WAKING = pose('waking', 'SLEEP_MODE');

describe('貓要玩', () => {
  it('毛線球：一丟就滾一次；貓走到球旁才結算，球再滾一次、冒愛心；玩完回到原本的姿勢', async () => {
    const r = await rig({ toss: yes });
    await r.ctrl.play('yarn');
    expect(r.interact).not.toHaveBeenCalled();
    expect(r.state().pose?.rive.coreAnimIndex).toBe(1);
    expect([isBallRolling(r.state()), isToyInUse(r.state()), homeCueIcon(r.state())]).toEqual([true, true, null]);
    expect(r.state().toyRuns).toBe(1);
    await r.untilPlaying();
    expect(Math.abs(r.x() - BALL_PLAY_CAT_X)).toBeLessThan(5);
    expect(r.interact).toHaveBeenCalledTimes(1);
    expect(r.interact).toHaveBeenCalledWith('play', undefined, true);
    expect([isBallRolling(r.state()), homeCueIcon(r.state())]).toEqual([true, 'heart']);
    expect(r.state().toyRuns).toBe(2);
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
      const r = await rig({ toss: yes, ...options });
      const at = r.x();
      await r.ctrl.play(toy);
      expect(playingToy(r.state())).toBe(toy);
      expect(r.x()).toBe(at);
      expect(r.interact).toHaveBeenCalledTimes(1);
    }
  });

  it.each(['belly_roll', 'run_chase'] as const)('待機動作 %s 也算閒著（PRD §8.B.1），會過來', async (animationId) => {
    const r = await rig({ toss: yes, base: pose(animationId) });
    await r.ctrl.play('yarn');
    await r.untilPlaying();
    expect(Math.abs(r.x() - BALL_PLAY_CAT_X)).toBeLessThan(5);
    await r.run(PLAY_MS + 200);
    expect(r.state().pose?.key).toBe(pose(animationId).key);
  });

  it('在坐墊上：先跳到地板的球旁，落地才結算一次；跳的途中再按不重來', async () => {
    const r = await rig({ toss: yes });
    await r.toCushion();
    await r.ctrl.play('yarn');
    expect([r.interact.mock.calls.length, isToyInUse(r.state()), isBallRolling(r.state())]).toEqual([0, true, true]);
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
      const r = await rig({ toss: yes });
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
    const r = await rig({ toss: yes, outcome: { ok: false, message: 'x' } });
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
    const r = await rig({ toss: yes });
    await r.ctrl.play('yarn');
    await r.run(200);
    act(r.ctrl);
    await r.run(15_000);
    expect(r.interact.mock.calls.filter(([kind]: unknown[]) => kind === 'play')).toEqual([]);
    if (name !== '銷毀') expect(isToyInUse(r.state())).toBe(false);
  });
});

describe('貓不想玩', () => {
  it.each(['yarn', 'wand'] as const)('%s 自己動一次，貓留在原地；不結算、沒有愛心；還在動時就能再丟，每次從頭動', async (toy) => {
    const r = await rig({ toss: no });
    const at = r.x();
    await r.ctrl.play(toy);
    expect([movingToy(r.state()), playingToy(r.state()), isBallRolling(r.state())]).toEqual([toy, null, toy === 'yarn']);
    expect([homeCueIcon(r.state()), isToyInUse(r.state())]).toEqual([null, false]);
    for (let i = 2; i <= 4; i++) {
      await r.run(500);
      await r.ctrl.play(toy);
      expect(r.state().toyRuns).toBe(i);
    }
    await r.run(PLAY_MS - 40);
    expect(movingToy(r.state())).toBe(toy); // 從最後一次重新算起
    await r.run(80);
    expect([movingToy(r.state()), isToyInUse(r.state())]).toEqual([null, false]);
    expect(r.x()).toBe(at);
    expect(r.interact).not.toHaveBeenCalled();
    expect(r.timers.size).toBe(0);
    await r.ctrl.play(toy);
    expect(movingToy(r.state())).toBe(toy);
  });
});

describe('玩家按了睡覺時不玩', () => {
  it.each(['yarn', 'wand'] as const)('%s：不問、不結算、玩具不動、不吵醒，只提示', async (toy) => {
    const toss = vi.fn(yes);
    const r = await rig({ toss });
    await r.ctrl.sleep();
    const before = r.state();
    await r.ctrl.play(toy);
    expect([toss.mock.calls.length, r.interact.mock.calls.length, isToyInUse(r.state()), isHomeSleeping(r.state())]).toEqual([0, 0, false, true]);
    expect(r.state()).toEqual({ ...before, feedback: SLEEPING_BLOCK_FEEDBACK });
  });

  it('自己睡著後摸醒了就能玩', async () => {
    const r = await rig({ toss: yes, base: pose('sleep', 'SLEEP_MODE') });
    r.ctrl.setBasePose(pose('cat_loaf'));
    await r.flush();
    await r.ctrl.play('wand');
    expect(r.interact).toHaveBeenCalledTimes(1);
  });
});

describe('詢問', () => {
  it('還沒問完再按只問一次；期間按了睡覺就不玩', async () => {
    let answer!: (v: ToyThrowOutcome) => void;
    const toss = vi.fn(() => new Promise<ToyThrowOutcome>((resolve) => (answer = resolve)));
    const r = await rig({ toss });
    const first = r.ctrl.play('wand');
    await r.ctrl.play('wand');
    expect(toss).toHaveBeenCalledTimes(1);
    void r.ctrl.sleep();
    answer(reply(true));
    await first;
    expect(r.interact).not.toHaveBeenCalled();
  });

  it('問的時候貓自己睡著就不玩，不提示先叫醒', async () => {
    for (const joined of [true, false]) {
      let answer!: (v: ToyThrowOutcome) => void;
      const r = await rig({ toss: () => new Promise<ToyThrowOutcome>((resolve) => (answer = resolve)) });
      const asked = r.ctrl.play('wand');
      r.ctrl.setBasePose(pose('sleep', 'SLEEP_MODE'));
      answer(reply(joined));
      await asked;
      expect([r.interact.mock.calls.length, isToyInUse(r.state()), isHomeSleeping(r.state())]).toEqual([0, false, true]);
      expect(r.state().feedback).toBeNull();
    }
  });

  it.each<[string, () => Promise<ToyThrowOutcome>, string | null]>([
    ['存不進去', async () => ({ ok: false, message: '存不進去' }), '存不進去'],
    ['拋出錯誤', async () => Promise.reject(new Error('x')), 'x'],
    ['已停用', async () => ({ ok: false, message: '' }), null],
  ])('丟出失敗（%s）：球照滾、不玩，有訊息才顯示；之後可再丟', async (_name, toss, message) => {
    const r = await rig({ toss });
    await r.ctrl.play('yarn');
    expect([isBallRolling(r.state()), isToyInUse(r.state()), r.state().feedback]).toEqual([true, false, message]);
    await r.ctrl.play('yarn');
    expect(r.state().toyRuns).toBe(2);
    await r.run(15_000);
    expect(r.interact).not.toHaveBeenCalled();
    expect(r.timers.size).toBe(0);
  });

  it('回覆前被餵食打斷就不玩', async () => {
    let answer!: (v: ToyThrowOutcome) => void;
    const r = await rig({ toss: () => new Promise<ToyThrowOutcome>((resolve) => (answer = resolve)) });
    const asked = r.ctrl.play('yarn');
    await r.ctrl.eat();
    answer(reply(true));
    await asked;
    await r.run(6000);
    expect(r.interact.mock.calls.map(([kind]: unknown[]) => kind)).toEqual(['eat']);
  });

  it('貓在生氣：播哈氣，不玩；哈氣中再按不理會', async () => {
    const toss = vi.fn(async () => reply(true, 'awake', true));
    const r = await rig({ toss });
    await r.ctrl.play('yarn');
    expect([r.state().hissing, homeCueIcon(r.state()), isBallRolling(r.state())]).toEqual([true, 'angry', true]);
    await r.ctrl.play('yarn');
    await r.run(HISS_MS + 40);
    expect([toss.mock.calls.length, r.interact.mock.calls.length, r.state().hissing]).toEqual([1, 0, false]);
  });
});

describe('貓自己睡著時', () => {
  const asleep = (joined: boolean, hiss = false) => vi.fn(async () => reply(joined, 'asleep', hiss));

  it('不答應：繼續睡，球每次都從頭滾；吵到生氣時播哈氣，之後睡回去', async () => {
    const toss = vi.fn().mockResolvedValue(reply(false, 'asleep', true)).mockResolvedValueOnce(reply(false, 'asleep')).mockResolvedValueOnce(reply(false, 'asleep')).mockResolvedValueOnce(reply(false, 'asleep'));
    const r = await rig({ toss, base: SLEEP });
    for (let i = 1; i <= 4; i++) {
      expect(isHomeSleeping(r.state())).toBe(true);
      await r.ctrl.play('yarn');
      expect([r.state().toyRuns, isBallRolling(r.state()), r.state().feedback, r.state().hissing === true]).toEqual([i, true, null, i === 4]);
      await r.run(300);
    }
    await r.run(HISS_MS);
    expect([toss.mock.calls.length, r.interact.mock.calls.length, isHomeSleeping(r.state())]).toEqual([4, 0, true]);
  });

  it('答應：醒來姿勢不中止，站起來才走到球旁，到了只結算一次；途中再按不重來', async () => {
    const toss = asleep(true);
    const r = await rig({ toss, base: SLEEP });
    const at = r.x();
    await r.ctrl.play('yarn');
    expect([isBallRolling(r.state()), isToyInUse(r.state()), isHomeSleeping(r.state())]).toEqual([true, true, true]);
    r.ctrl.setBasePose(WAKING);
    await r.run(2300);
    expect([r.x(), r.state().pose?.reaction, isToyInUse(r.state()), r.interact.mock.calls.length]).toEqual([at, 'waking', true, 0]);
    r.ctrl.setBasePose(pose('idle'));
    await r.run(200);
    expect(r.x()).not.toBe(at);
    await r.ctrl.play('wand');
    await r.untilPlaying();
    expect(Math.abs(r.x() - BALL_PLAY_CAT_X)).toBeLessThan(5);
    await r.run(PLAY_MS + 200);
    expect([toss.mock.calls.length, r.interact.mock.calls.length, r.state().toyRuns, isToyInUse(r.state())]).toEqual([1, 1, 2, false]);
    expect(r.timers.size).toBe(0);
  });

  it('姿勢比回覆先到也一樣過來', async () => {
    let answer!: (v: ToyThrowOutcome) => void;
    const r = await rig({ toss: () => new Promise<ToyThrowOutcome>((resolve) => (answer = resolve)), base: SLEEP });
    const asked = r.ctrl.play('yarn');
    r.ctrl.setBasePose(WAKING);
    answer(reply(true, 'asleep'));
    await asked;
    expect(r.interact).not.toHaveBeenCalled();
    r.ctrl.setBasePose(pose('idle'));
    await r.untilPlaying();
    expect(r.interact).toHaveBeenCalledTimes(1);
  });

  it('逗貓棒與減少動態：醒來後在原地玩', async () => {
    for (const [toy, reduced] of [['wand', false], ['yarn', true]] as const) {
      const r = await rig({ toss: asleep(true), base: SLEEP, reduced });
      const at = r.x();
      await r.ctrl.play(toy);
      r.ctrl.setBasePose(WAKING);
      await r.run(2300);
      expect(r.interact).not.toHaveBeenCalled();
      r.ctrl.setBasePose(pose('idle'));
      await r.flush();
      expect([playingToy(r.state()), r.x(), r.interact.mock.calls.length]).toEqual([toy, at, 1]);
    }
  });

  it.each<[string, (c: HomeController) => void]>([
    ['摸頭', (c) => void c.pet()],
    ['戳', (c) => void c.pet('back')],
    ['餵食', (c) => void c.eat()],
    ['睡覺', (c) => void c.sleep()],
    ['離開首頁', (c) => c.setVisible(false)],
    ['切到背景或開啟減少動態', (c) => c.cancelLitterVisit()],
    ['銷毀', (c) => c.dispose()],
  ])('等牠醒來時%s：不玩也不補玩', async (name, act) => {
    const r = await rig({ toss: asleep(true), base: SLEEP });
    await r.ctrl.play('yarn');
    r.ctrl.setBasePose(WAKING);
    await r.run(500);
    act(r.ctrl);
    await r.flush();
    expect(isToyInUse(r.state())).toBe(false);
    r.ctrl.setBasePose(pose('idle'));
    await r.run(10_000);
    expect(r.interact.mock.calls.filter(([kind]: unknown[]) => kind === 'play')).toEqual([]);
    if (name === '摸頭') expect(r.state().coreAnimIndex).not.toBe(ANIM_PET);
  });

  it('一直沒醒來：時間到就放棄，之後醒來也不補玩；放棄後可再丟', async () => {
    const toss = asleep(true);
    const r = await rig({ toss, base: SLEEP });
    await r.ctrl.play('yarn');
    expect(r.ctrl.visitLitterBox()).toBe(false);
    await r.run(TOY_CALL_MS - 40);
    expect(isToyInUse(r.state())).toBe(true);
    await r.run(80);
    expect(isToyInUse(r.state())).toBe(false);
    r.ctrl.setBasePose(pose('idle'));
    await r.run(3000);
    expect(r.interact).not.toHaveBeenCalled();
    await r.ctrl.play('yarn');
    expect(toss).toHaveBeenCalledTimes(2);
  });
});
