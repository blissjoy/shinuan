/** #333：首頁的貓在地板上移動——範圍、折返、速度、互動時停下與點擊判定。開發自測不等於獨立 QA 驗收。 */
import { CORE_ANIM_INDEX_MAP, LOCAL_MOTION_INDEX_MAP } from '@shinuan/cat-rive-bridge';
import { describe, expect, it, vi } from 'vitest';
import {
  BOWL_TAP_RECTS,
  CUE_MAX_OFFSET,
  HOME_CAT,
  HOME_PERCHES,
  HOME_ROOM_SIZE,
  HOME_ROOM_VIEW,
  HOME_WALK_RANGE,
  PET_MS,
  WALK_TURN,
  catRegionAt,
  catRoomRect,
  createCatPosition,
  createHomeController,
  createHomeMotion,
  cueRoomRect,
  playingToy,
  toRoomPoint,
  toStagePercent,
  type HomeController,
  type HomePose,
} from '../src/index';

function frames(start = 1000) {
  let time = start;
  let next: (() => void) | null = null;
  return {
    clock: { now: () => time, requestFrame: (fn: () => void) => (next = fn), cancelFrame: () => (next = null) },
    pending: () => next !== null,
    run(ms: number, dt = 16) {
      for (let t = 0; t < ms; t += dt) {
        time += dt;
        const fn = next;
        next = null;
        fn?.();
      }
    },
    skip: (ms: number) => (time += ms),
  };
}

describe('createHomeMotion', () => {
  function rig() {
    const f = frames();
    const position = createCatPosition();
    const seen: number[] = [];
    position.subscribe((v) => seen.push(v.x));
    const turns: number[] = [];
    const phases: (string | null)[] = [];
    const onLanded = vi.fn();
    const onStopped = vi.fn();
    const motion = createHomeMotion({ ...f.clock, position, onTurn: (v) => turns.push(v), onJumpPhase: (v) => phases.push(v), onLanded, onStopped });
    motion.setActive(true);
    return { f, position, seen, turns, phases, onLanded, onStopped, motion };
  }

  it('剛建立時在房間中央，停住時不佔用逐格計時', () => {
    const r = rig();
    expect(r.position.get().x).toBe(0);
    expect(r.f.pending()).toBe(false);
  });

  it('走兩分鐘：左右都走得到、碰邊轉向，整張貓圖不出房間', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(120_000);
    const xs = r.seen.map((v) => HOME_CAT.roomCenterX + v * HOME_ROOM_SIZE.width);
    const half = catRoomRect().width / 2;
    expect(Math.min(...xs) - half).toBeGreaterThanOrEqual(-1);
    expect(Math.max(...xs) + half).toBeLessThanOrEqual(HOME_ROOM_SIZE.width + 1);
    expect(Math.min(...xs)).toBeLessThan(HOME_WALK_RANGE.left + 5);
    expect(Math.max(...xs)).toBeGreaterThan(HOME_WALK_RANGE.right - 5);
    expect(new Set(r.turns)).toEqual(new Set([WALK_TURN, -WALK_TURN]));
  });

  it('朝向與移動方向一致；奔跑比走路快', () => {
    const speed = (mode: 'walk' | 'run'): number => {
      const r = rig();
      r.motion.setMode(mode);
      r.f.run(160);
      expect(Math.sign(r.position.get().x)).toBe(Math.sign(r.turns.at(-1)!));
      return Math.abs(r.position.get().x);
    };
    expect(speed('run')).toBeGreaterThan(speed('walk') * 1.5);
  });

  it('先減速再停：繼續往前滑一小段，停穩後回報一次並不再佔用逐格計時', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(480);
    const from = r.position.get().x;
    r.motion.setMode('hold', true);
    expect(r.motion.isWalking()).toBe(true);
    r.f.run(160);
    expect(r.onStopped).not.toHaveBeenCalled();
    expect(Math.abs(r.position.get().x)).toBeGreaterThan(Math.abs(from));
    r.f.run(320);
    expect(r.onStopped).toHaveBeenCalledTimes(1);
    expect(r.motion.isWalking()).toBe(false);
    expect(r.f.pending()).toBe(false);
  });

  it('停下時留在原地；背景很久後的第一格不會瞬間移動', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(400);
    r.motion.setMode('hold');
    const at = r.position.get().x;
    r.f.run(1000);
    expect(r.position.get().x).toBe(at);
    r.motion.setMode('walk');
    r.f.skip(600_000);
    r.f.run(16);
    expect(Math.abs(r.position.get().x - at)).toBeLessThan(0.02);
    r.motion.dispose();
    expect(r.f.pending()).toBe(false);
  });
});

const footY = (y: number): number => Math.round(HOME_CAT.roomFeetY + y * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top));

describe('跳躍', () => {
  function rig(seed = 1000) {
    const f = frames(seed);
    const position = createCatPosition();
    const phases: (string | null)[] = [];
    const airborne: boolean[] = [];
    position.subscribe((v) => airborne.push(v.airborne));
    const onLanded = vi.fn();
    const motion = createHomeMotion({ ...f.clock, position, onTurn: vi.fn(), onJumpPhase: (v) => phases.push(v), onLanded, onStopped: vi.fn() });
    motion.setActive(true);
    const perch = () => HOME_PERCHES.find((p) => p.footY === footY(position.get().y));
    return { f, position, phases, airborne, onLanded, motion, perch };
  }

  it('連跳 300 次：每次都依序蓄力、空中、落地並回報一次，三個家具都到過，且不會從地板直接上跳台', () => {
    const r = rig();
    const visited = new Set<string>();
    let from = r.perch()!.id;
    for (let i = 1; i <= 300; i++) {
      r.phases.length = 0;
      expect(r.motion.affordances().canJump).toBe(true);
      r.motion.jump();
      r.f.run(2500);
      expect(r.phases).toEqual(['jump_prep', 'jump_air', 'landing_squash', null]);
      expect(r.onLanded).toHaveBeenCalledTimes(i);
      const to = r.perch()!;
      expect(to.id).not.toBe(from);
      expect([from, to.id]).not.toEqual(['home-floor', 'shelf']);
      const x = HOME_CAT.roomCenterX + r.position.get().x * HOME_ROOM_SIZE.width;
      // 逐格計算的落點與目標差不到 20 px
      expect(x).toBeGreaterThan(to.left + HOME_CAT.roomBodyWidth / 2 - 20);
      expect(x).toBeLessThan(to.right - HOME_CAT.roomBodyWidth / 2 + 20);
      expect(r.motion.affordances().canWalk).toBe(to.id === 'home-floor' || to.id === 'shelf');
      expect(r.position.get().airborne).toBe(false);
      visited.add(to.id);
      from = to.id;
    }
    expect(visited).toEqual(new Set(['home-floor', 'cushion', 'sill', 'shelf']));
    expect(r.airborne).toContain(true);
    expect(r.f.pending()).toBe(false);
  });

  it('空中與落地壓縮期間沿用起跳前的條件；站穩才回報落地，且回報時已是新位置的條件', () => {
    const r = rig();
    const wide = (id: string): boolean => id === 'home-floor' || id === 'shelf';
    let changed = 0;
    for (let i = 0; i < 60; i++) {
      const before = r.motion.affordances();
      let atLanding: { canWalk: boolean; phase: string | null | undefined } | null = null;
      r.onLanded.mockImplementationOnce(() => (atLanding = { canWalk: r.motion.affordances().canWalk, phase: r.phases.at(-1) }));
      r.motion.jump();
      r.f.run(32);
      while (r.phases.at(-1) !== null) {
        expect(r.motion.affordances()).toEqual(before);
        expect(atLanding).toBeNull();
        r.f.run(16);
      }
      const now = wide(r.perch()!.id);
      expect(atLanding).toEqual({ canWalk: now, phase: null });
      if (now !== before.canWalk) changed++;
    }
    expect(changed).toBeGreaterThan(5);
  });

  it('途中看不到首頁時停在半空，回來後跳完；途中改成走路不會打斷跳躍', () => {
    const r = rig();
    r.motion.jump();
    r.f.run(400);
    expect(r.phases.at(-1)).toBe('jump_air');
    const mid = r.position.get();
    r.motion.setActive(false);
    r.f.run(3000);
    expect(r.position.get()).toEqual(mid);
    expect(r.onLanded).not.toHaveBeenCalled();
    r.motion.setActive(true);
    r.motion.setMode('walk');
    r.f.run(1500);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
  });
});

describe('首頁控制器與走動', () => {
  const pose = (motion: HomePose['motion'], key: string = motion): HomePose => ({
    key,
    motion,
    stopNow: false,
    isSleeping: false,
    iconId: null,
    rive: { coreAnimIndex: motion === 'walk' || motion === 'run' ? 1 : 0, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 12; i++) await Promise.resolve();
  };

  it('姿勢套用後才寫朝向；摸頭時停住，結束後從原處繼續；離開首頁時停止並保留位置', async () => {
    const f = frames();
    const position = createCatPosition();
    const log: string[] = [];
    const timers = new Map<number, () => void>();
    const ctrl = createHomeController({
      apply: async () => null,
      setSleeping: async () => null,
      applyPose: async (p) => log.push(`pose:${p?.motion ?? 'none'}`),
      turn: async (v) => log.push(`turn:${Math.abs(v)}`),
      motion: { ...f.clock, position },
      setTimer: (fn, ms) => (timers.set(ms, fn), ms),
      clearTimer: vi.fn(),
      onChange: vi.fn(),
    });
    ctrl.setBasePose(pose('walk'));
    await flush();
    expect(f.pending()).toBe(false);
    ctrl.setVisible(true);
    await flush();
    f.run(16);
    await flush();
    expect(log[0]).toBe('pose:walk');
    expect(log.at(-1)).toBe(`turn:${WALK_TURN}`);
    f.run(320);
    const walked = position.get().x;
    expect(walked).not.toBe(0);

    await ctrl.pet('head');
    f.run(320);
    expect(position.get().x).toBe(walked);
    timers.get(PET_MS)!();
    await flush();
    expect(log.slice(-2)).toEqual(['pose:walk', `turn:${WALK_TURN}`]);
    f.run(320);
    const resumed = position.get().x;
    expect(resumed).not.toBe(walked);

    ctrl.setVisible(false);
    f.run(320);
    expect(position.get().x).toBe(resumed);
    ctrl.setVisible(true);
    f.run(320);
    ctrl.setBasePose(pose('hold'));
    await flush();
    expect(ctrl.getState().pose?.motion).toBe('walk'); // 減速中維持走路的樣子
    f.run(480);
    await flush();
    expect(f.pending()).toBe(false);
    expect(ctrl.getState().pose?.motion).toBe('hold');
    expect(log.at(-1)).toBe('pose:hold');
    ctrl.dispose();
  });

  describe('換動作前先停穩（#291）', () => {
    const walking = async () => {
      const f = frames();
      const position = createCatPosition();
      const log: string[] = [];
      const onLanded = vi.fn();
      const ctrl = createHomeController({
        apply: async (index) => log.push(`core:${index}`),
        setSleeping: async () => null,
        applyPose: async (p) => log.push(`pose:${p?.key ?? 'none'}`),
        turn: async () => null,
        motion: { ...f.clock, position },
        onLanded,
        setTimer: (fn, ms) => [fn, ms],
        clearTimer: vi.fn(),
        onChange: vi.fn(),
      });
      ctrl.setVisible(true);
      ctrl.setBasePose(pose('walk'));
      f.run(480);
      await flush();
      const at = () => position.get().x;
      return { f, at, log, onLanded, ctrl };
    };

    it('走路中重新詢問到同樣的決策：之後換動作仍會先減速', async () => {
      const r = await walking();
      r.ctrl.setBasePose(pose('walk'));
      const before = r.at();
      r.ctrl.setBasePose(pose('hold', 'loaf'));
      expect(r.ctrl.getState().pose?.key).toBe('walk');
      r.f.run(100);
      await flush();
      expect(r.at()).not.toBe(before);
      r.f.run(480);
      await flush();
      expect(r.log).toEqual(['pose:walk', 'pose:loaf']);
    });

    it('減速中又換決策：停穩後直接套用最新的姿勢，中間的不出現', async () => {
      const r = await walking();
      r.ctrl.setBasePose(pose('hold', 'sit'));
      r.f.run(100);
      r.ctrl.setBasePose(pose('hold', 'loaf'));
      r.f.run(480);
      await flush();
      expect(r.log).toEqual(['pose:walk', 'pose:loaf']);
    });

    it('走路換成追逐或跳躍：先停穩再開始', async () => {
      const run = await walking();
      run.ctrl.setBasePose(pose('run'));
      expect(run.ctrl.getState().pose?.key).toBe('walk');
      run.f.run(480);
      expect(run.ctrl.getState().pose?.key).toBe('run');
      expect(run.f.pending()).toBe(true);

      const jump = await walking();
      jump.ctrl.setBasePose({ ...pose('jump'), key: 'j1' });
      jump.f.run(160);
      expect(jump.ctrl.getState().pose?.key).toBe('walk');
      jump.f.run(3000);
      expect(jump.onLanded).toHaveBeenCalledTimes(1);
    });

    it('減速中決策又回到走路：繼續走，不會停住', async () => {
      const r = await walking();
      r.ctrl.setBasePose(pose('hold'));
      r.f.run(100);
      r.ctrl.setBasePose(pose('walk'));
      const x = r.at();
      r.f.run(320);
      expect(r.at()).not.toBe(x);
      expect(r.f.pending()).toBe(true);
    });

    it('點貓、睡覺、離開首頁或不能走時立即停住，減速中也一樣', async () => {
      const stops: ((c: Awaited<ReturnType<typeof walking>>) => unknown)[] = [
        (r) => r.ctrl.pet('head'),
        (r) => r.ctrl.sleep(),
        (r) => r.ctrl.setVisible(false),
        (r) => r.ctrl.setBasePose({ ...pose('hold', 'still'), stopNow: true }),
        (r) => r.ctrl.setBasePose({ ...pose('hold'), stopNow: true }), // 與減速前要換的姿勢相同
      ];
      for (const braking of [false, true]) {
        for (const stop of stops) {
          const r = await walking();
          if (braking) {
            r.ctrl.setBasePose(pose('hold'));
            r.f.run(100);
          }
          const x = r.at();
          await stop(r);
          r.f.run(480);
          expect(r.at()).toBe(x);
          expect(r.f.pending()).toBe(false);
        }
      }
    });
  });
});

describe('首頁控制器與跳躍', () => {
  const jumpPose = (key: string): HomePose => ({
    key,
    motion: 'jump',
    stopNow: false,
    isSleeping: false,
    iconId: null,
    rive: { coreAnimIndex: 0, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  function rig() {
    const f = frames();
    const locals: number[] = [];
    const onLanded = vi.fn();
    const interact = vi.fn<() => Promise<{ ok: true; hiss: false }>>(async () => ({ ok: true, hiss: false }));
    const cores: number[] = [];
    const position = createCatPosition();
    const ctrl = createHomeController({
      apply: async (i) => cores.push(i),
      setSleeping: async () => null,
      applyPose: async (p) => locals.push(p?.rive.localMotionIndex ?? -1),
      motion: { ...f.clock, position },
      onLanded,
      interact,
      setTimer: () => 1,
      clearTimer: vi.fn(),
      onChange: vi.fn(),
    });
    /** 小步推進，每一步都讓舞台寫入完成。 */
    const play = async (ms: number): Promise<void> => {
      for (let t = 0; t < ms; t += 32) {
        f.run(32);
        await flush();
      }
    };
    return { f, locals, cores, position, onLanded, interact, ctrl, play };
  }

  it('舞台依序播蓄力、空中、落地再回到站立；途中點貓不結算；同一個決策只跳一次', async () => {
    const r = rig();
    r.ctrl.setVisible(true);
    r.ctrl.setBasePose(jumpPose('j1'));
    await r.play(400);
    await r.ctrl.pet('head');
    expect(r.interact).not.toHaveBeenCalled();
    await r.play(2000);
    const { jump_prep, jump_air, land_squash } = LOCAL_MOTION_INDEX_MAP;
    expect(r.locals.filter((v, i) => v !== r.locals[i - 1])).toEqual([0, jump_prep, jump_air, land_squash, 0]);
    r.ctrl.setBasePose(jumpPose('j1'));
    r.f.run(1000);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    r.ctrl.setBasePose(jumpPose('j2'));
    r.f.run(2500);
    expect(r.onLanded).toHaveBeenCalledTimes(2);
    await r.ctrl.pet('head');
    expect(r.interact).toHaveBeenCalledTimes(1);
  });

  it.each([['蓄力', 64], ['空中', 400]])('%s時按睡覺：先跳完，落地後才睡，睡著後位置不再變', async (_name, ms) => {
    const r = rig();
    r.ctrl.setVisible(true);
    r.ctrl.setBasePose(jumpPose('j1'));
    await r.play(ms);
    await r.ctrl.sleep();
    expect(r.ctrl.getState().isSleeping).toBe(false);
    for (let i = 0; i < 100 && !r.ctrl.getState().isSleeping; i++) await r.play(32);
    const landed = r.position.get();
    expect(HOME_PERCHES.some((p) => p.footY === footY(landed.y))).toBe(true);
    expect(landed.airborne).toBe(false);
    expect(r.cores).toEqual([CORE_ANIM_INDEX_MAP.sleep]);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    await r.play(1000);
    expect(r.position.get()).toEqual(landed);
    await r.ctrl.wake();
    expect(r.ctrl.getState().isSleeping).toBe(false);
  });

  it.each([['蓄力', 64], ['空中', 400]])('%s時選玩具：落地後用最後選的玩具玩一次', async (_name, ms) => {
    const r = rig();
    r.ctrl.setVisible(true);
    r.ctrl.setBasePose(jumpPose('j1'));
    await r.play(ms);
    await r.ctrl.play('yarn');
    await r.ctrl.play('wand');
    expect(r.interact).not.toHaveBeenCalled();
    await r.play(2500);
    expect(r.position.get().airborne).toBe(false);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    expect((r.interact.mock.calls as unknown[][]).map(([kind]) => kind)).toEqual(['play']);
    expect(playingToy(r.ctrl.getState())).toBe('wand');
    expect(r.cores).toEqual([CORE_ANIM_INDEX_MAP.play]);
  });

  it('跳躍途中選玩具後又按睡覺，或離開首頁：落地後不玩', async () => {
    for (const leave of [(c: HomeController) => void c.sleep(), (c: HomeController) => c.setVisible(false)]) {
      const r = rig();
      r.ctrl.setVisible(true);
      r.ctrl.setBasePose(jumpPose('j1'));
      await r.play(400);
      await r.ctrl.play('wand');
      leave(r.ctrl);
      await r.play(2500);
      expect(r.interact).not.toHaveBeenCalled();
    }
  });

  it('跳躍途中選玩具後 App 切到背景：照常落地但不玩，之後仍可再玩（#408）', async () => {
    const r = rig();
    r.ctrl.setVisible(true);
    r.ctrl.setBasePose(jumpPose('j1'));
    await r.play(400);
    await r.ctrl.play('wand');
    r.ctrl.cancelQueuedToy();
    await r.play(2500);
    expect(r.position.get().airborne).toBe(false);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    expect(r.interact).not.toHaveBeenCalled();
    await r.ctrl.play('yarn');
    expect(r.interact).toHaveBeenCalledTimes(1);
  });

  it('摸頭結算中、播放中都不起跳，也不回報能跳；結束後恢復', async () => {
    const r = rig();
    r.ctrl.setVisible(true);
    expect(r.ctrl.affordances().canJump).toBe(true);
    let done!: () => void;
    r.interact.mockImplementationOnce(() => new Promise((resolve) => (done = () => resolve({ ok: true, hiss: false }))));
    // 起跳前一刻摸頭：已排定的這一跳取消
    r.ctrl.setBasePose(jumpPose('j1'));
    const petting = r.ctrl.pet('head');
    expect(r.ctrl.affordances().canJump).toBe(false);
    await r.play(100);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    r.ctrl.setBasePose(jumpPose('j2'));
    expect(r.onLanded).toHaveBeenCalledTimes(2);
    done();
    await petting;
    expect(r.ctrl.affordances().canJump).toBe(false);
    await r.play(1000);
    expect(r.position.get()).toEqual({ x: 0, y: 0, airborne: false, side: null });
    expect(r.cores).toEqual([CORE_ANIM_INDEX_MAP.pet]);
  });

  it('手動睡覺中收到跳躍決策：不跳，直接結束該決策', async () => {
    const r = rig();
    r.ctrl.setVisible(true);
    await r.ctrl.sleep();
    r.ctrl.setBasePose(jumpPose('j1'));
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    expect(r.f.pending()).toBe(false);
  });
});

describe('走動時的點擊與圖示', () => {
  it('兩耳之間露出的地方不算貓，兩隻耳朵都算', () => {
    const cat = catRoomRect();
    const of = (u: number) => catRegionAt({ x: cat.left + u * cat.width, y: cat.top + 0.15 * cat.height }, at(0), NORMAL);
    expect(of(0.31)).not.toBeNull();
    expect(of(0.5)).toBeNull();
    expect(of(0.69)).not.toBeNull();
  });

  it('貓在飼料碗前面：睡覺、趴著、側睡時碗上緣露出，點了不算摸貓；站著時點到的是貓', () => {
    const bowl = BOWL_TAP_RECTS.food_bowl;
    const top = { x: bowl.left + 20, y: bowl.top + 20 };
    const low = { x: top.x, y: bowl.top + bowl.height - 4 };
    const of = (coreAnimIndex: number, point: { x: number; y: number }, otherDy = 0) =>
      catRegionAt(point, at(-0.27), { offsets: { otherDy, torsoDy: 0 }, coreAnimIndex });
    for (const core of [CORE_ANIM_INDEX_MAP.sleep, CORE_ANIM_INDEX_MAP.cat_loaf]) {
      expect(of(core, top)).toBeNull();
      expect(of(core, low)).not.toBeNull();
    }
    expect(of(CORE_ANIM_INDEX_MAP.side_sleep, low)).toBeNull();
    for (const core of [CORE_ANIM_INDEX_MAP.idle, CORE_ANIM_INDEX_MAP.walk]) expect(of(core, top)).not.toBeNull();
    // 短腿貓較矮，同一點已經露出
    expect(of(CORE_ANIM_INDEX_MAP.idle, top, 95)).toBeNull();
    expect(of(CORE_ANIM_INDEX_MAP.idle, low, 95)).toBe('head');
  });

  it('每個位置都站得下，貓中心在兩端時整張貓圖仍在房間內（#384）', () => {
    const half = HOME_CAT.roomBodyWidth / 2;
    for (const p of HOME_PERCHES) {
      expect(p.right - p.left, p.id).toBeGreaterThanOrEqual(HOME_CAT.roomBodyWidth);
      expect(p.left + half - catRoomRect().width / 2, `${p.id} 左端`).toBeGreaterThanOrEqual(0);
      expect(p.right - half + catRoomRect().width / 2, `${p.id} 右端`).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
    }
  });

  it('側躺睡和蜷睡差不多寬；頭、身體、尾巴都點得到，上方空白處不算貓（#384）', () => {
    const cat = catRoomRect();
    const on = (coreAnimIndex: number, u: number, v: number) =>
      catRegionAt({ x: cat.left + u * cat.width, y: cat.top + v * cat.height }, at(0), { ...NORMAL, coreAnimIndex }) !== null;
    const width = (core: number) => {
      const us = Array.from({ length: 101 }, (_, i) => i / 100).filter((u) => Array.from({ length: 50 }, (_, j) => j / 50).some((v) => on(core, u, v)));
      return us.at(-1)! - us[0]!;
    };
    const { side_sleep, sleep } = CORE_ANIM_INDEX_MAP;
    expect(width(side_sleep) / width(sleep)).toBeGreaterThan(0.95);
    expect(width(side_sleep) / width(sleep)).toBeLessThan(1.1);
    for (const [u, v] of [[0.3, 0.55], [0.55, 0.75], [0.88, 0.75]] as const) expect(on(side_sleep, u, v), `${u},${v}`).toBe(true);
    expect(on(side_sleep, 0.5, 0.42)).toBe(false);
  });

  const NORMAL = { offsets: { otherDy: 0, torsoDy: 0 } };
  const at = (x: number, y = 0) => ({ x, y, airborne: false, side: null });

  it('點擊範圍跟著貓', () => {
    const { left, top, width } = catRoomRect();
    const head = { x: left + width / 2, y: top + width * 0.36 };
    expect(catRegionAt(head, at(0), NORMAL)).toBe('head');
    expect(catRegionAt(head, at(0.3), NORMAL)).toBeNull();
    expect(catRegionAt({ ...head, x: head.x + 0.3 * HOME_ROOM_SIZE.width }, at(0.3), NORMAL)).toBe('head');
    expect(catRegionAt({ ...head, y: head.y - 0.2 * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top) }, at(0, -0.2), NORMAL)).toBe('head');
  });

  it('貓在中央時兩個碗的中心都點得到碗，變胖後也一樣', () => {
    for (const r of Object.values(BOWL_TAP_RECTS))
      for (const bodyLevel of [undefined, 1, 2] as const)
        for (const otherDy of [0, 95])
          expect(catRegionAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, at(0), { offsets: { otherDy, torsoDy: 0 }, bodyLevel })).toBeNull();
  });

  it('舞台比例與房間座標互相換算一致', () => {
    const p = toRoomPoint(0.25, 0.5);
    const back = toStagePercent({ left: p.x, top: p.y, width: 0, height: 0 });
    expect(back.left).toBeCloseTo(25);
    expect(back.top).toBeCloseTo(50);
    expect(toRoomPoint(0, 0)).toEqual({ x: 0, y: HOME_ROOM_VIEW.top });
  });

  it('頭上圖示跟到最右邊仍在房間內', () => {
    const cue = cueRoomRect(true);
    expect(CUE_MAX_OFFSET).toBeGreaterThan(0);
    expect(cue.left + CUE_MAX_OFFSET * HOME_ROOM_SIZE.width + cue.width).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
    expect(cue.left + (HOME_WALK_RANGE.left - HOME_CAT.roomCenterX)).toBeGreaterThanOrEqual(0);
  });
});
