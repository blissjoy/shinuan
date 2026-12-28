/** #292 B4-C：首頁側走——逐格推進、外加高度、舞台寫入順序與側面點擊。開發自測不等於獨立 QA 驗收。 */
import { LOCAL_MOTION_INDEX_MAP, SIDE_LIFT_MAX, type SideWalkView } from '@shinuan/cat-rive-bridge';
import { describe, expect, it, vi } from 'vitest';
import {
  HOME_CAT,
  HOME_PERCHES,
  HOME_ROOM_SIZE,
  HOME_ROOM_VIEW,
  HOME_WALK_RANGE,
  HISS_MS,
  PET_MS,
  catRegionAt,
  catRoomRect,
  createCatPosition,
  createHomeController,
  createHomeMotion,
  type CatOffset,
  type HomeControllerDeps,
  type HomePose,
} from '../src/index';

const CAT = catRoomRect();
const VIEW_HEIGHT = HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top;
/** 貓圖在房間裡的上緣，含外加高度。 */
const drawnTop = (o: CatOffset): number => CAT.top + o.y * VIEW_HEIGHT - o.lift * CAT.height;

function frames() {
  let time = 1000;
  let next: (() => void) | null = null;
  return {
    clock: { now: () => time, requestFrame: (fn: () => void) => (next = fn), cancelFrame: () => (next = null) },
    pending: () => next !== null,
    run(ms: number, dt = 10) {
      for (let t = 0; t < ms; t += dt) {
        time += dt;
        const fn = next;
        next = null;
        fn?.();
      }
    },
  };
}

/** 起步到開始前進：rise 350、turn 450、crouch 350、settle 350。 */
const RISE = 350;
const TURN = 450;
const TO_STRIDE = 1500;

describe('首頁移動：側走', () => {
  function rig(able: { on: boolean } = { on: true }) {
    const f = frames();
    const position = createCatPosition();
    const views: (SideWalkView | null)[] = [];
    const seen: CatOffset[] = [];
    position.subscribe((v) => seen.push(v));
    const onStopped = vi.fn();
    const onJumpPhase = vi.fn();
    const motion = createHomeMotion({
      ...f.clock,
      position,
      sideWalk: () => able.on,
      onSideWalk: (v) => views.push(v),
      onTurn: vi.fn(),
      onJumpPhase,
      onLanded: vi.fn(),
      onStopped,
    });
    motion.setActive(true);
    const locals = () => views.map((v) => v?.localMotionIndex ?? null).filter((v, i, all) => i === 0 || v !== all[i - 1]);
    return { f, able, position, views, seen, locals, onStopped, onJumpPhase, motion };
  }

  it('改成走路的當下就進入起步，依序播完起步、轉身、壓低、站穩、前進', () => {
    const r = rig();
    r.motion.setMode('walk');
    expect(r.locals()).toEqual([2]); // 還沒到下一格
    expect(r.position.get().side).toMatchObject({ localMotionIndex: 2 });
    r.f.run(TO_STRIDE - 20);
    expect(r.position.get().x).toBe(0);
    r.f.run(800);
    expect(r.locals()).toEqual([2, 6, 7, 8, 9]);
    const { x, side } = r.position.get();
    expect(Math.sign(x)).toBe(side!.facing);
    expect(r.views.at(-1)).toMatchObject({ localMotionIndex: 9, turnDir: side!.facing });
    expect(r.views.at(-1)!.sideWalkSpeed).toBeCloseTo((0.7 * 630) / 456, 2);
    expect(r.onJumpPhase).not.toHaveBeenCalled();
    expect(r.seen.every((v) => !v.airborne)).toBe(true); // 小跳不隱藏影子
  });

  it('轉身的小跳把貓抬高約 0.213 個貓圖邊長，落地後歸零；位置不變', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + TURN + 100);
    expect(Math.max(...r.seen.map((v) => v.lift))).toBeCloseTo(SIDE_LIFT_MAX, 2);
    expect(r.position.get()).toMatchObject({ x: 0, y: 0, lift: 0 });
  });

  it('先減速、轉回正面再停住；轉回來時也有小跳', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(TO_STRIDE + 600);
    r.motion.setMode('hold', true);
    r.f.run(400);
    const x = r.position.get().x;
    r.seen.length = 0;
    r.f.run(1000);
    expect(r.locals()).toEqual([2, 6, 7, 8, 9, 10, null]);
    expect(Math.max(...r.seen.map((v) => v.lift))).toBeGreaterThan(0.2);
    expect(r.position.get()).toEqual({ x, y: 0, airborne: false, lift: 0, side: null });
    expect(r.onStopped).toHaveBeenCalledTimes(1);
    expect(r.f.pending()).toBe(false);
  });

  it('走到底折返：轉回正面、換邊轉身、壓低、前進，不重新起步也不經過站立', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(20000);
    const seq = r.locals();
    expect(seq.slice(0, 9)).toEqual([2, 6, 7, 8, 9, 10, 6, 7, 9]);
    expect(seq).not.toContain(null);
    const edge = Math.max(...r.seen.map((v) => Math.abs(v.x))) * HOME_ROOM_SIZE.width;
    expect(edge).toBeLessThanOrEqual(HOME_WALK_RANGE.right - HOME_CAT.roomCenterX + 0.01);
    expect(new Set(r.seen.map((v) => v.side?.facing).filter(Boolean))).toEqual(new Set([-1, 1]));
  });

  it('轉回正面時又要走路：直接重新起步，中間不出現正面走路', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(TO_STRIDE + 600);
    r.motion.setMode('hold', true);
    r.f.run(600);
    expect(r.locals().at(-1)).toBe(10);
    r.motion.setMode('walk');
    r.f.run(300); // 轉回剩不到 100 毫秒，起步 350 毫秒還沒播完
    expect(r.locals()).toEqual([2, 6, 7, 8, 9, 10, 2]);
    expect(r.onStopped).not.toHaveBeenCalled();
  });

  it('轉身途中取消：立刻回正面，高度平滑放下，走完轉回的時間才算停住', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + 300);
    const high = r.position.get().lift;
    expect(high).toBeGreaterThan(0.2);
    r.motion.setMode('hold', true);
    r.f.run(10);
    expect(r.views.at(-1)).toMatchObject({ localMotionIndex: 0, turnDir: 0 });
    expect(r.position.get().lift).toBeGreaterThan(high * 0.85);
    r.f.run(70);
    expect(r.position.get().lift).toBeGreaterThan(0);
    expect(r.motion.isWalking()).toBe(true);
    r.f.run(80);
    expect(r.position.get().lift).toBe(0);
    r.f.run(400);
    expect(r.locals()).toEqual([2, 6, 0, null]);
    expect(r.motion.isWalking()).toBe(false);
  });

  it('立即停住時高度仍在 150 毫秒內放到地面，不會停在半空', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + 300);
    const high = r.position.get().lift;
    r.motion.setMode('hold');
    expect(r.position.get()).toMatchObject({ lift: high, side: null });
    expect(r.views.at(-1)).toBeNull();
    expect(r.motion.isWalking()).toBe(false);
    expect(r.f.pending()).toBe(true);
    r.f.run(80);
    expect(r.position.get().lift).toBeGreaterThan(0);
    expect(r.position.get().lift).toBeLessThan(high * 0.7);
    r.f.run(80);
    expect(r.position.get().lift).toBe(0);
    expect(r.f.pending()).toBe(false);
  });

  it('小跳途中抓起貓：從目前看到的位置接手，畫面不跳動；放手後照常落下', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + 300);
    const top = drawnTop(r.position.get());
    expect(top).toBeLessThan(CAT.top - 40);
    r.seen.length = 0;
    r.motion.grab();
    for (const v of r.seen) expect(drawnTop(v)).toBeCloseTo(top, 6);
    expect(r.position.get()).toMatchObject({ lift: 0, side: null, airborne: true });
    expect(r.views.at(-1)).toBeNull();
    r.motion.dragTo(0, 0);
    expect(drawnTop(r.position.get())).toBeCloseTo(top, 6);
    r.motion.dragTo(0, -30);
    expect(drawnTop(r.position.get())).toBeCloseTo(top - 30, 6);
    r.motion.setMode('hold');
    r.motion.drop();
    r.f.run(1500);
    expect(r.position.get()).toMatchObject({ y: 0, airborne: false });
  });

  it('每個階段都能立即停住：下一次更新起不再前進，也不留在側面', () => {
    for (const ms of [100, RISE + 200, RISE + TURN + 100, 1300, TO_STRIDE + 500]) {
      const r = rig();
      r.motion.setMode('walk');
      r.f.run(ms);
      const x = r.position.get().x;
      r.motion.setMode('hold');
      expect(r.views.at(-1)).toBeNull();
      r.f.run(500);
      expect(r.position.get()).toEqual({ x, y: 0, airborne: false, lift: 0, side: null });
      expect(r.onStopped).toHaveBeenCalledTimes(1);
    }
  });

  it.each([[[1]], [[16]], [[33]], [[7, 33, 16, 1]]])('更新間隔 %j 毫秒：前 1,500 毫秒位置不變，之後才前進', (steps) => {
    const r = rig();
    r.motion.setMode('walk');
    let t = 0;
    for (let i = 0; t < TO_STRIDE + 200; i++) {
      const dt = steps[i % steps.length]!;
      r.f.run(dt, dt);
      t += dt;
      if (t <= TO_STRIDE) expect(r.position.get().x).toBe(0);
      expect(r.position.get().side!.localMotionIndex === 9).toBe(t >= TO_STRIDE);
    }
    expect(r.position.get().x).not.toBe(0);
  });

  it('側走中要跳：先停穩並轉回正面才起跳', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(TO_STRIDE + 600);
    r.motion.jump();
    for (let i = 0; i < 200 && r.onJumpPhase.mock.calls.length === 0; i++) r.f.run(10);
    expect(r.locals()).toEqual([2, 6, 7, 8, 9, 10, null]);
    expect(r.onJumpPhase).toHaveBeenCalledWith('jump_prep');
    expect(r.position.get()).toMatchObject({ lift: 0, side: null });
  });

  it('在最高的跳台上轉身：小跳高度完整，貓圖不超出可視範圍', () => {
    const r = rig();
    r.motion.grab();
    r.motion.dragTo(200, -700);
    r.motion.drop();
    r.f.run(2000);
    const y = r.position.get().y;
    expect(HOME_CAT.roomFeetY + y * VIEW_HEIGHT).toBeCloseTo(HOME_PERCHES.find((p) => p.id === 'shelf')!.footY, 6);
    r.seen.length = 0;
    r.motion.setMode('walk');
    r.f.run(RISE + TURN);
    expect(r.seen.every((v) => v.y === y)).toBe(true);
    expect(Math.max(...r.seen.map((v) => v.lift))).toBeCloseTo(SIDE_LIFT_MAX, 2);
    for (const v of r.seen) expect(drawnTop(v)).toBeGreaterThanOrEqual(HOME_ROOM_VIEW.top - 1e-6);
  });

  it('途中開啟減少動態：立即回正面，高度直接歸零；關閉後這一趟維持正面', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + 300);
    r.able.on = false;
    r.f.run(10);
    expect(r.position.get()).toMatchObject({ lift: 0, side: null });
    expect(r.views.at(-1)).toBeNull();
    r.able.on = true;
    const n = r.views.length;
    r.f.run(1000);
    expect(r.views.length).toBe(n);
    expect(r.position.get().x).not.toBe(0);
    r.motion.setMode('hold');
    r.motion.setMode('walk');
    expect(r.views.at(-1)).toMatchObject({ localMotionIndex: 2 });
  });

  it('放下高度途中開啟減少動態也直接歸零', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + 300);
    r.motion.setMode('hold');
    r.able.on = false;
    r.f.run(10);
    expect(r.position.get().lift).toBe(0);
    expect(r.f.pending()).toBe(false);
  });

  it.each([['離開首頁', (m: ReturnType<typeof rig>['motion']) => m.setActive(false), false], ['切到背景', (m: ReturnType<typeof rig>['motion']) => m.drop(true), true]] as const)(
    '%s：回正面、高度直接歸零、位置保留',
    (_name, leave, again) => {
      for (const ms of [RISE + 300, TO_STRIDE + 800]) {
        const r = rig();
        r.motion.setMode('walk');
        r.f.run(ms);
        const x = r.position.get().x;
        leave(r.motion);
        expect(r.position.get()).toMatchObject({ x, y: 0, lift: 0 });
        expect(r.views).toContain(null);
        // 切到背景後仍是走路：重新起步，畫面為正面
        expect(r.views.at(-1)?.localMotionIndex ?? null).toBe(again ? 2 : null);
        expect(r.f.pending()).toBe(again);
      }
    },
  );

  it('離開首頁時正在放下高度：也直接歸零', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(RISE + 300);
    r.motion.setMode('hold');
    r.motion.setActive(false);
    expect(r.position.get().lift).toBe(0);
    expect(r.f.pending()).toBe(false);
  });

  it('不能側走時和現在一樣：同一組亂數與時間，每一格位置相同，也不回報側面', () => {
    const run = (sideWalk: boolean) => {
      const f = frames();
      const position = createCatPosition();
      const xs: number[] = [];
      const onSideWalk = vi.fn();
      position.subscribe((v) => xs.push(v.x, v.y, v.lift));
      const motion = createHomeMotion({
        ...f.clock,
        position,
        ...(sideWalk && { sideWalk: () => false, onSideWalk }),
        onTurn: (v) => xs.push(v),
        onJumpPhase: vi.fn(),
        onLanded: vi.fn(),
        onStopped: vi.fn(),
      });
      motion.setActive(true);
      motion.setMode('walk');
      f.run(6000);
      motion.setMode('hold', true);
      f.run(600);
      motion.jump();
      f.run(2000);
      expect(onSideWalk).not.toHaveBeenCalled();
      return xs;
    };
    expect(run(true)).toEqual(run(false));
  });
});

describe('首頁控制器：側走的舞台寫入', () => {
  const pose = (motion: HomePose['motion'], key: string = motion, extra: Partial<HomePose> = {}): HomePose => ({
    key,
    motion,
    stopNow: false,
    isSleeping: false,
    iconId: null,
    rive: { coreAnimIndex: motion === 'walk' ? 1 : 0, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
    ...extra,
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  };
  function rig(over: Partial<HomeControllerDeps> = {}) {
    const f = frames();
    const position = createCatPosition();
    const log: string[] = [];
    const timers = new Map<number, () => void>();
    const ctrl = createHomeController({
      apply: async (i) => log.push(`core:${i}`),
      setSleeping: async (v) => log.push(`sleep:${v}`),
      setHissing: async (v) => log.push(`hiss:${v}`),
      applyPose: async (p) => log.push(`pose:${p?.key ?? 'none'}`),
      turn: async () => log.push('turn'),
      setSideWalk: async (v) => log.push(`side:${v === null ? 'off' : v.localMotionIndex}`),
      motion: { ...f.clock, position, sideWalk: () => true },
      setTimer: (fn, ms) => (timers.set(ms, fn), ms),
      clearTimer: vi.fn(),
      onChange: vi.fn(),
      ...over,
    });
    ctrl.setVisible(true);
    /** 一格一格推進，每格都讓舞台寫入完成。 */
    const play = async (ms: number): Promise<void> => {
      for (let t = 0; t < ms; t += 10) {
        f.run(10);
        await flush();
      }
    };
    /** 取出目前的寫入紀錄；連續相同的只留一筆。 */
    const take = (): string[] => log.splice(0).filter((v, i, all) => v !== all[i - 1]);
    return { f, position, log, timers, ctrl, play, take };
  }
  const walking = async (ms: number, over: Partial<HomeControllerDeps> = {}) => {
    const r = rig(over);
    await r.ctrl.syncStage();
    r.ctrl.setBasePose(pose('hold', 'idle'));
    await flush();
    r.log.length = 0;
    r.ctrl.setBasePose(pose('walk'));
    await r.play(ms);
    return r;
  };

  it('起步先寫蓄力，不出現正面走路；側走期間不寫姿勢與轉身', async () => {
    const r = await walking(2500);
    expect(r.take()).toEqual(['side:2', 'side:6', 'side:7', 'side:8', 'side:9']);
    expect(r.ctrl.getState().pose?.key).toBe('walk');
  });

  it('側走中換了走路的樣子：只更新目前姿勢，停下後才寫，不被舊的蓋掉', async () => {
    const r = await walking(2500);
    r.take();
    r.ctrl.setBasePose(pose('walk', 'walk-angry'));
    await r.play(200);
    expect(r.take().filter((v) => v !== 'side:9')).toEqual([]);
    expect(r.ctrl.getState().pose?.key).toBe('walk-angry');
    r.ctrl.setBasePose(pose('hold', 'sit'));
    await r.play(1200);
    expect(r.take()).toEqual(['side:9', 'side:10', 'side:off', 'pose:sit']);
  });

  it('走路與減速途中圖示出現、消失：舞台寫入與每一格位置都和沒有圖示時相同', async () => {
    const run = async (withIcon: boolean) => {
      const r = await walking(1500);
      const track: unknown[] = [];
      r.position.subscribe((p) => track.push(p));
      const icon = (motion: HomePose['motion'], key: string, iconId: HomePose['iconId']) => {
        if (withIcon) r.ctrl.setBasePose(pose(motion, key, { iconId }));
      };
      const seen: unknown[] = [];
      const note = () => seen.push(r.ctrl.getState().pose?.iconId);
      icon('walk', 'walk', 'heart');
      note();
      await r.play(500);
      icon('walk', 'walk', null);
      note();
      await r.play(500);
      r.ctrl.setBasePose(pose('hold', 'sit'));
      await r.play(100);
      icon('hold', 'sit', 'heart');
      note();
      expect(r.ctrl.getState().pose?.key).toBe('walk'); // 還在減速
      await r.play(1200);
      note();
      return { track, log: r.log, seen };
    };
    const plain = await run(false);
    const icons = await run(true);
    expect(icons.track.length).toBeGreaterThan(50);
    expect(icons.track).toEqual(plain.track);
    expect(icons.log).toEqual(plain.log);
    expect(icons.seen).toEqual(['heart', null, 'heart', 'heart']);
  });

  it('轉回正面時又換動作：播完才套用最新的一個', async () => {
    const r = await walking(2500);
    r.ctrl.setBasePose(pose('hold', 'sit'));
    await r.play(500);
    r.take();
    r.ctrl.setBasePose(pose('hold', 'loaf'));
    r.ctrl.setBasePose(pose('hold', 'groom'));
    await r.play(700);
    expect(r.take().filter((v) => !v.startsWith('side:1'))).toEqual(['side:off', 'pose:groom']);
  });

  it('離開側面只補寫一次目前姿勢', async () => {
    const r = await walking(2500);
    r.ctrl.setBasePose(pose('hold', 'sit'));
    await r.play(1200);
    expect(r.log.filter((v) => v === 'pose:sit')).toHaveLength(1);
  });

  it('摸頭：先離開側面再播，播完重新起步', async () => {
    const r = await walking(2500);
    r.take();
    await r.ctrl.pet('head');
    await r.play(200);
    expect(r.take()).toEqual(['side:off', 'pose:none', 'core:5']);
    r.timers.get(PET_MS)!();
    await r.play(100);
    // 舞台還停在摸頭動作，要先回到站立才能起步
    expect(r.take()).toEqual(['pose:none', 'side:2']);
  });

  it('睡覺與哈氣：先離開側面再套新動作', async () => {
    const s = await walking(2500);
    s.take();
    await s.ctrl.sleep();
    expect(s.take()).toEqual(['side:off', 'pose:none', 'core:3', 'sleep:true']);

    const h = await walking(2500, { interact: async () => ({ ok: true, hiss: true }) });
    h.take();
    await h.ctrl.pet('tail');
    expect(h.take()).toEqual(['side:off', 'pose:none', 'hiss:true']);
    h.timers.get(HISS_MS)!();
    await h.play(20);
    expect(h.take()).toEqual(['hiss:false', 'pose:none', 'side:2']);

    await s.ctrl.wake();
    await s.play(20);
    expect(s.take()).toEqual(['sleep:false', 'pose:none', 'side:2']);
  });

  it('從睡姿、坐姿起步：先回到站立再側走，不留下睡姿', async () => {
    for (const rive of [{ coreAnimIndex: 3, isSleeping: true }, { coreAnimIndex: 2 }, { tailStateIndex: 4 }]) {
      const r = rig();
      await r.ctrl.syncStage();
      const from = pose('hold', 'before');
      r.ctrl.setBasePose({ ...from, rive: { ...from.rive, ...rive } });
      await flush();
      r.take();
      r.ctrl.setBasePose(pose('walk'));
      await flush();
      expect(r.take()).toEqual(['pose:none', 'side:2']);
    }
  });

  it('離開首頁再回來：回正面後重新起步，舞台重建後仍是側面', async () => {
    const r = await walking(2500);
    r.take();
    r.ctrl.setVisible(false);
    await flush();
    expect(r.take()).toEqual(['side:off', 'pose:walk', 'turn']);
    r.ctrl.setVisible(true);
    await flush();
    r.take();
    await r.ctrl.syncStage();
    expect(r.take()).toEqual(['side:2']);
  });

  it('起步的寫入還在排隊就摸頭又播完：仍會回到側走，不停在摸頭', async () => {
    const gate: { open: (() => void) | null } = { open: null };
    const log: string[] = [];
    const r = await walking(0, {
      apply: async (i) => log.push(`core:${i}`),
      applyPose: async (p) => log.push(`pose:${p?.key ?? 'none'}`),
      setSideWalk: (v) => {
        log.push(`side:${v?.localMotionIndex ?? 'off'}`);
        return gate.open === null ? new Promise<void>((resolve) => (gate.open = resolve)) : Promise.resolve();
      },
    });
    log.length = 0;
    await r.play(500);
    void r.ctrl.pet('head');
    await flush();
    r.timers.get(PET_MS)!();
    await flush();
    gate.open!();
    for (let i = 0; i < 5; i++) await flush();
    expect(log).toEqual(['side:2', 'side:off', 'pose:none', 'core:5', 'pose:none', 'side:2']);
  });

  it('拖曳：先離開側面，再換成騰空姿勢', async () => {
    const r = await walking(2500);
    r.take();
    expect(r.ctrl.startDrag()).toBe(true);
    await flush();
    expect(r.take()).toEqual(['side:off', 'pose:jump_air', 'turn']);
  });

  it('放下後直接側走：起步後不再寫轉身', async () => {
    const r = await walking(2500);
    r.take();
    r.ctrl.startDrag();
    r.ctrl.dragBy(0, -200);
    r.ctrl.endDrag();
    await r.play(4000);
    const log = r.take();
    expect(log).toContain('pose:landing_squash');
    expect(log).not.toContain('pose:walk');
    // 之後可能走到邊折返，只看到開始前進為止
    const start = log.indexOf('side:2');
    expect(log.slice(start, start + 5)).toEqual(['side:2', 'side:6', 'side:7', 'side:8', 'side:9']);
  });

  it('途中不能側走：補寫正面走路，接著寫轉身', async () => {
    let on = true;
    const r = await walking(2500, {});
    r.ctrl.dispose();
    const f = frames();
    const q = await walking(2500, { motion: { ...f.clock, position: createCatPosition(), sideWalk: () => on } });
    for (let i = 0; i < 250; i++) {
      f.run(10);
      await flush();
    }
    q.take();
    on = false;
    f.run(10);
    await flush();
    expect(q.take()).toEqual(['side:off', 'pose:walk', 'turn']);
  });

  it('舞台慢半拍時只送最新的一筆，不累積每一格', async () => {
    const gate: { open: (() => void) | null } = { open: null };
    const sent: (number | null)[] = [];
    const r = await walking(0, {
      setSideWalk: (v) => {
        sent.push(v?.localMotionIndex ?? null);
        return new Promise<void>((resolve) => (gate.open = resolve));
      },
    });
    await r.play(1900); // 第一筆還沒寫完
    expect(sent).toEqual([2]);
    gate.open!();
    await flush();
    expect(sent).toEqual([2, 9]);
    gate.open!();
    await flush();
    expect(sent).toEqual([2, 9]);
  });

  it('舞台重建後補寫側面', async () => {
    const r = await walking(2500);
    r.take();
    await r.ctrl.syncStage();
    expect(r.take()).toEqual(['side:9']);
  });

  it('沒有提供 setSideWalk 時維持正面走路', async () => {
    const f = frames();
    const log: string[] = [];
    const position = createCatPosition();
    const ctrl = createHomeController({
      apply: async () => null,
      setSleeping: async () => null,
      applyPose: async (p) => log.push(`pose:${p?.key ?? 'none'}`),
      motion: { ...f.clock, position, sideWalk: () => true },
      setTimer: () => 1,
      clearTimer: vi.fn(),
      onChange: vi.fn(),
    });
    ctrl.setVisible(true);
    ctrl.setBasePose(pose('walk'));
    f.run(1000);
    await flush();
    expect(log).toEqual(['pose:walk']);
    expect(position.get().x).not.toBe(0);
    expect(position.get().side).toBeNull();
  });
});

describe('側面的點擊範圍', () => {
  const L = LOCAL_MOTION_INDEX_MAP;
  const NORMAL = { offsets: { otherDy: 0, torsoDy: 0 }, coreAnimIndex: 1 };
  const SHORT = { offsets: { otherDy: 95, torsoDy: 35 }, coreAnimIndex: 1 };
  const hit = (u: number, v: number, localMotionIndex: number, facing: -1 | 1, body = NORMAL, lift = 0) =>
    catRegionAt({ x: CAT.left + u * CAT.width, y: CAT.top + (v - lift) * CAT.height }, { x: 0, y: 0, airborne: false, lift, side: { localMotionIndex, facing } }, body);

  it('朝右時頭在右、尾巴在左；朝左時左右相反', () => {
    for (const local of [L.side_stand, L.side_walk]) {
      expect(hit(0.71, 0.4, local, 1)).toBe('head');
      expect(hit(0.14, 0.25, local, 1)).toBe('tail');
      expect(hit(0.5, 0.65, local, 1)).toBe('back');
      expect(hit(0.29, 0.4, local, -1)).toBe('head');
      expect(hit(0.86, 0.25, local, -1)).toBe('tail');
      expect(hit(0.86, 0.25, local, 1)).toBeNull();
      expect(hit(0.14, 0.25, local, -1)).toBeNull();
    }
  });

  it('頭與尾巴之間的上方空白不算貓', () => {
    for (const facing of [-1, 1] as const) expect(hit(facing === 1 ? 0.35 : 0.65, 0.3, L.side_walk, facing)).toBeNull();
  });

  it('短腿較矮：一般體型的頭頂、短腿已是空白；腳的高度相同', () => {
    // v 0.2 時 u 0.71 是兩耳之間的空隙，取樣改在耳根下方
    expect(hit(0.71, 0.23, L.side_stand, 1)).not.toBeNull();
    expect(hit(0.71, 0.23, L.side_stand, 1, SHORT)).toBeNull();
    expect(hit(0.71, 0.45, L.side_stand, 1, SHORT)).toBe('head');
    for (const body of [NORMAL, SHORT]) {
      expect(hit(0.62, 0.88, L.side_stand, 1, body)).not.toBeNull();
      expect(hit(0.5, 0.95, L.side_stand, 1, body)).toBeNull();
    }
  });

  it('轉身的範圍涵蓋小跳的高度，壓低時沒有那麼高', () => {
    for (const local of [L.turn_to_side, L.turn_to_front]) expect(hit(0.62, 0.12, local, 1)).toBe('head');
    expect(hit(0.62, 0.12, L.side_crouch, 1)).toBeNull();
    expect(hit(0.71, 0.4, L.side_crouch, 1)).toBe('head');
  });

  it('貓被抬高時，點擊範圍跟著上移', () => {
    expect(hit(0.5, 0.36, L.turn_to_side, 1, NORMAL, 0.2)).toBe('head');
    const { left, top, width, height } = CAT;
    const at = (lift: number) => catRegionAt({ x: left + 0.5 * width, y: top + 0.02 * height }, { x: 0, y: 0, airborne: false, lift, side: null }, NORMAL);
    expect(at(0)).toBeNull();
    expect(at(0.2)).toBe('head');
  });

  it('四組側面範圍都左右鏡射，短腿的最高點都較低', () => {
    const grid = Array.from({ length: 50 }, (_, i) => (i + 0.5137) / 51); // 避開橢圓與輪廓邊界上的浮點誤差
    for (const local of [L.turn_to_side, L.side_crouch, L.side_stand, L.turn_to_front]) {
      const top = (body: typeof NORMAL, facing: -1 | 1) => grid.find((v) => grid.some((u) => hit(u, v, local, facing, body) !== null))!;
      for (const body of [NORMAL, SHORT]) {
        for (const v of grid) expect(grid.map((u) => hit(1 - u, v, local, -1, body))).toEqual(grid.map((u) => hit(u, v, local, 1, body)));
      }
      for (const facing of [-1, 1] as const) expect(top(SHORT, facing)).toBeGreaterThan(top(NORMAL, facing));
    }
  });

  it('蓄力與取消轉身時是正面站立的範圍', () => {
    for (const local of [L.jump_prep, L.none]) {
      expect(hit(0.31, 0.15, local, 1)).toBe('head');
      expect(hit(0.69, 0.15, local, 1)).toBe('head');
      // 畫面姿勢仍是坐（2）或睡（3）時，也不沿用該姿勢的輪廓
      for (const coreAnimIndex of [2, 3]) expect(hit(0.31, 0.15, local, 1, { ...NORMAL, coreAnimIndex })).toBe('head');
    }
  });
});
