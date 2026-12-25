/** #333：首頁的貓在地板上移動——範圍、折返、速度、互動時停下與點擊判定。開發自測不等於獨立 QA 驗收。 */
import { CORE_ANIM_INDEX_MAP } from '@shinuan/cat-rive-bridge';
import { describe, expect, it, vi } from 'vitest';
import {
  BOWL_TAP_RECTS,
  CUE_MAX_OFFSET,
  HOME_CAT,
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
  toRoomPoint,
  toStagePercent,
  type HomePose,
} from '../src/index';

function frames() {
  let time = 1000;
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
    position.subscribe((v) => seen.push(v));
    const turns: number[] = [];
    const motion = createHomeMotion({ ...f.clock, position, onTurn: (v) => turns.push(v) });
    return { f, position, seen, turns, motion };
  }

  it('剛建立時在房間中央，停住時不佔用逐格計時', () => {
    const r = rig();
    expect(r.position.get()).toBe(0);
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
      expect(Math.sign(r.position.get())).toBe(Math.sign(r.turns.at(-1)!));
      return Math.abs(r.position.get());
    };
    expect(speed('run')).toBeGreaterThan(speed('walk') * 1.5);
  });

  it('停下時留在原地；背景很久後的第一格不會瞬間移動', () => {
    const r = rig();
    r.motion.setMode('walk');
    r.f.run(400);
    r.motion.setMode('hold');
    const at = r.position.get();
    r.f.run(1000);
    expect(r.position.get()).toBe(at);
    r.motion.setMode('walk');
    r.f.skip(600_000);
    r.f.run(16);
    expect(Math.abs(r.position.get() - at)).toBeLessThan(0.02);
    r.motion.dispose();
    expect(r.f.pending()).toBe(false);
  });
});

describe('首頁控制器與走動', () => {
  const pose = (motion: HomePose['motion']): HomePose => ({
    key: motion,
    motion,
    isSleeping: false,
    iconId: null,
    rive: { coreAnimIndex: motion === 'hold' ? 0 : 1, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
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
    expect(log[0]).toBe('pose:walk');
    expect(log.at(-1)).toBe(`turn:${WALK_TURN}`);
    f.run(320);
    const walked = position.get();
    expect(walked).not.toBe(0);

    await ctrl.pet('head');
    f.run(320);
    expect(position.get()).toBe(walked);
    timers.get(PET_MS)!();
    await flush();
    expect(log.slice(-2)).toEqual(['pose:walk', `turn:${WALK_TURN}`]);
    f.run(320);
    const resumed = position.get();
    expect(resumed).not.toBe(walked);

    ctrl.setVisible(false);
    f.run(320);
    expect(position.get()).toBe(resumed);
    ctrl.setVisible(true);
    ctrl.setBasePose(pose('hold'));
    await flush();
    expect(f.pending()).toBe(false);
    expect(log.at(-1)).toBe('pose:hold');
    ctrl.dispose();
  });
});

describe('走動時的點擊與圖示', () => {
  it('貓在飼料碗前面：睡覺、趴著、側睡時碗上緣露出，點了不算摸貓；站著時點到的是貓', () => {
    const bowl = BOWL_TAP_RECTS.food_bowl;
    const top = { x: bowl.left + 20, y: bowl.top + 20 };
    const low = { x: top.x, y: bowl.top + bowl.height - 4 };
    const of = (coreAnimIndex: number, point: { x: number; y: number }, otherDy = 0) =>
      catRegionAt(point, -0.27, { offsets: { otherDy, torsoDy: 0 }, coreAnimIndex });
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

  const NORMAL = { offsets: { otherDy: 0, torsoDy: 0 } };

  it('點擊範圍跟著貓', () => {
    const { left, top, width } = catRoomRect();
    const head = { x: left + width / 2, y: top + width * 0.36 };
    expect(catRegionAt(head, 0, NORMAL)).toBe('head');
    expect(catRegionAt(head, 0.3, NORMAL)).toBeNull();
    expect(catRegionAt({ ...head, x: head.x + 0.3 * HOME_ROOM_SIZE.width }, 0.3, NORMAL)).toBe('head');
  });

  it('貓在中央時兩個碗的中心都點得到碗', () => {
    for (const r of Object.values(BOWL_TAP_RECTS)) {
      expect(catRegionAt({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, 0, NORMAL)).toBeNull();
    }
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
