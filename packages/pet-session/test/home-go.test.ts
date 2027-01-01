/** #431 包 C：姿勢帶 `go` 時走去某處、點地板與減少動態。開發自測不等於獨立 QA 驗收。 */
import type { FavoriteSpot } from '@shinuan/game-core';
import { describe, expect, it, vi } from 'vitest';
import {
  BALL_PLAY_CAT_X,
  BOWL_CAT_X,
  HOME_CAT,
  HOME_DOOR_CAT_X,
  HOME_PERCHES,
  HOME_ROOM_VIEW,
  HOME_WALK_RANGE,
  LITTER_BOX_CAT_X,
  createCatPosition,
  createHomeController,
  resolveHomePose,
  type BehaviorDestination,
  type HomePose,
} from '../src/index';

const CAPS = { canWalk: true, canJump: true };
const pose = (over: { to?: BehaviorDestination; at?: number; canWalk?: boolean; reachable?: readonly BehaviorDestination[] } = {}): HomePose =>
  resolveHomePose(
    {
      decision: { animationId: over.to === undefined ? 'cat_loaf' : 'walk', tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0, ...(over.to === undefined ? {} : { destination: over.to }) },
      display: { isSleeping: false, isHealthCritical: false },
      startedAt: over.at ?? 0,
      endsAt: null,
      motionIntent: over.to === undefined ? 'hold' : 'walk',
    },
    'IDLE_AND_PATROL',
    0,
    0,
    { ...CAPS, canWalk: over.canWalk ?? true, ...(over.reachable === undefined ? {} : { destinations: over.reachable }) },
  ).pose;
const LOAF = pose();

function rig(options: { spot?: FavoriteSpot; reduced?: boolean; bowl?: boolean } = {}) {
  let time = 1000;
  let frame: (() => void) | null = null;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let id = 0;
  let reduced = options.reduced === true;
  const position = createCatPosition();
  const onDestination = vi.fn();
  const onTapFloor = vi.fn();
  const onLanded = vi.fn();
  const onSfx = vi.fn();
  const ctrl = createHomeController({
    apply: async () => undefined,
    setSleeping: async () => undefined,
    setHissing: async () => undefined,
    applyPose: async () => undefined,
    motion: {
      now: () => time,
      requestFrame: (fn) => (frame = fn),
      cancelFrame: () => (frame = null),
      position,
    },
    interact: async () => ({ ok: true, hiss: false }),
    onLanded,
    onDestination,
    onTapFloor,
    onSfx,
    favoriteSpot: () => options.spot ?? null,
    reducedMotion: () => reduced,
    setTimer: (fn, ms) => {
      timers.set(++id, { at: time + ms, fn });
      return id;
    },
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
  const footY = (): number => HOME_CAT.roomFeetY + position.get().y * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top);
  const boot = async (): Promise<void> => {
    ctrl.setVisible(true);
    await ctrl.syncStage();
    ctrl.setBasePose(LOAF);
    await flush();
  };
  return { ctrl, run, flush, x, footY, boot, onDestination, onTapFloor, onLanded, onSfx, setReduced: (v: boolean) => (reduced = v) };
}
const FAR = 20_000;

describe('走去某處', () => {
  it.each([
    ['toy', undefined, BALL_PLAY_CAT_X],
    ['front', undefined, HOME_CAT.roomCenterX],
    ['aside', undefined, HOME_WALK_RANGE.right],
    ['bowl', undefined, BOWL_CAT_X],
    ['favorite', 'bowl', BOWL_CAT_X],
    ['favorite', 'door', HOME_DOOR_CAT_X],
  ] as const)('%s（%s）：走到後只回報一次', async (to, spot, target) => {
    const r = rig(spot === undefined ? {} : { spot });
    await r.boot();
    expect(r.ctrl.affordances().destinations).toContain(to);
    r.ctrl.setBasePose(pose({ to, at: 1 }));
    await r.run(FAR);
    expect(r.onDestination.mock.calls).toEqual([[true]]);
    expect(Math.abs(r.x() - target)).toBeLessThan(20);
    expect(r.ctrl.getState().pose?.rive.coreAnimIndex).not.toBe(1); // 不原地踏步
    r.ctrl.setBasePose(pose({ to, at: 1 }));
    await r.run(1000);
    expect(r.onDestination).toHaveBeenCalledTimes(1);
  });

  it.each([['windowsill', 'sill'], ['shelf', 'shelf']] as const)('%s：跳上去（層板經窗台），落地不當成跳躍決策結束', async (spot, perch) => {
    const r = rig(spot === undefined ? {} : { spot });
    await r.boot();
    expect(r.ctrl.affordances().destinations).toContain('favorite');
    r.ctrl.setBasePose(pose({ to: 'favorite', at: 1 }));
    await r.run(FAR);
    expect(r.onDestination.mock.calls).toEqual([[true]]);
    expect(Math.abs(r.footY() - HOME_PERCHES.find((p) => p.id === perch)!.footY)).toBeLessThan(5);
    expect(r.ctrl.affordances().destinations).toEqual(['toy', 'front', 'aside', 'bowl']);
    expect(r.onLanded).not.toHaveBeenCalled();
  });

  it('走不過去（hold）立即回報 false', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.setBasePose(pose({ to: 'front', at: 1, canWalk: false }));
    expect(r.onDestination.mock.calls).toEqual([[false]]);
  });

  it('沒有最愛位置或沒點過地板：不列出，要求了回報 false', async () => {
    const r = rig();
    await r.boot();
    expect(r.ctrl.affordances().destinations).toEqual(['toy', 'front', 'aside', 'bowl']);
    r.ctrl.setBasePose(pose({ to: 'tap', at: 1 }));
    expect(r.onDestination.mock.calls).toEqual([[false]]);
  });

  it.each(['pet', 'drag', 'sleep', 'leave'] as const)('途中 %s：放棄，不回報也不補走', async (how) => {
    const r = rig();
    await r.boot();
    const go = pose({ to: 'aside', at: 1 });
    r.ctrl.setBasePose(go);
    await r.run(200);
    if (how === 'pet') r.ctrl.pet();
    if (how === 'drag') {
      r.ctrl.startDrag();
      r.ctrl.endDrag();
    }
    if (how === 'sleep') r.ctrl.sleep();
    if (how === 'leave') r.ctrl.setVisible(false);
    await r.run(FAR);
    if (how === 'leave') r.ctrl.setVisible(true);
    r.ctrl.setBasePose(go);
    await r.run(FAR);
    expect(r.onDestination).not.toHaveBeenCalled();
  });

  it('走到後又在同一時間點出發另一趟，照樣出發', async () => {
    const r = rig({ spot: 'door' });
    await r.boot();
    r.ctrl.setBasePose(pose({ to: 'favorite', at: 1 }));
    await r.run(FAR);
    r.ctrl.setBasePose(LOAF);
    r.ctrl.tapFloor(600);
    r.ctrl.setBasePose(pose({ to: 'tap', at: 1 }));
    await r.run(FAR);
    expect(r.onDestination.mock.calls).toEqual([[true], [true]]);
    expect(Math.abs(r.x() - 600)).toBeLessThan(20);
  });

  it('貓砂盆演出中只記住，走回原位後才出發', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.visitLitterBox();
    await r.run(500);
    expect(r.ctrl.affordances().destinations).toEqual([]);
    r.ctrl.setBasePose(pose({ to: 'bowl', at: 1 }));
    expect(r.onDestination).not.toHaveBeenCalled();
    await r.run(FAR * 2);
    expect(r.onDestination.mock.calls).toEqual([[true]]);
    expect(Math.abs(r.x() - BOWL_CAT_X)).toBeLessThan(20);
    expect(Math.abs(r.x() - LITTER_BOX_CAT_X)).toBeGreaterThan(20);
  });

  it('自己玩球不出聲', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.setBasePose({ ...pose({ to: 'toy', at: 1 }), selfPlay: true, key: 'self-play' });
    await r.run(FAR);
    expect(r.onSfx).not.toHaveBeenCalled();
  });
});

describe('點地板', () => {
  it('記住位置後通知 App，tap 走到點的地方', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.tapFloor(150);
    expect(r.onTapFloor).toHaveBeenCalledTimes(1);
    expect(r.ctrl.affordances().destinations).toContain('tap');
    r.ctrl.setBasePose(pose({ to: 'tap', at: 1 }));
    await r.run(FAR);
    expect(r.onDestination.mock.calls).toEqual([[true]]);
    expect(Math.abs(r.x() - 150)).toBeLessThan(20);
  });

  it('面板開著、睡覺中、拖曳中、離開首頁不算', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.tapBowl('food');
    r.ctrl.tapFloor(150);
    await r.run(100);
    r.ctrl.pressBowl('close');
    r.ctrl.tapLitterBox();
    r.ctrl.tapFloor(150);
    r.ctrl.startDrag();
    r.ctrl.tapFloor(150);
    r.ctrl.endDrag();
    await r.run(3000);
    r.ctrl.sleep();
    await r.flush();
    r.ctrl.tapFloor(150);
    r.ctrl.setVisible(false);
    r.ctrl.tapFloor(150);
    expect(r.onTapFloor).not.toHaveBeenCalled();
  });
});

describe('在窗台、坐墊等高處', () => {
  it.each([
    ['windowsill', 'sill', 'toy', BALL_PLAY_CAT_X],
    ['windowsill', 'sill', 'front', HOME_CAT.roomCenterX],
    ['windowsill', 'sill', 'tap', 600],
    ['shelf', 'shelf', 'bowl', BOWL_CAT_X],
  ] as const)('在 %s（%s）要去 %s：先跳下地板再走過去，只回報一次', async (spot, perch, to, target) => {
    const r = rig({ spot });
    await r.boot();
    r.ctrl.setBasePose(pose({ to: 'favorite', at: 1 }));
    await r.run(FAR);
    r.ctrl.setBasePose(LOAF);
    await r.run(500);
    expect(r.footY()).toBeLessThan(HOME_CAT.roomFeetY - 20);
    r.onDestination.mockClear();
    if (to === 'tap') r.ctrl.tapFloor(target);
    const able = r.ctrl.affordances();
    expect(able.destinations).toContain(to);
    expect(able.destinations).not.toContain('favorite'); // 已經在那裡
    const go = pose({ to, at: 2, canWalk: able.canWalk, reachable: able.destinations! });
    expect(go.motion).toBe('walk');
    r.ctrl.setBasePose(go);
    await r.run(200);
    expect(r.ctrl.affordances().destinations).toEqual([to]); // 途中重算姿勢也不會站住
    await r.run(FAR);
    expect(r.onDestination.mock.calls).toEqual([[true]]);
    expect(r.onLanded).not.toHaveBeenCalled();
    expect(Math.abs(r.x() - target)).toBeLessThan(20);
    expect(Math.abs(r.footY() - HOME_CAT.roomFeetY)).toBeLessThan(5);
    expect(perch).not.toBe('home-floor');
  });

  it('跳到一半被拖曳：放棄，不回報', async () => {
    const r = rig({ spot: 'windowsill' });
    await r.boot();
    r.ctrl.setBasePose(pose({ to: 'favorite', at: 1 }));
    await r.run(FAR);
    r.onDestination.mockClear();
    r.ctrl.setBasePose({ ...LOAF, key: 'loaf-2' });
    await r.run(500);
    r.ctrl.setBasePose(pose({ to: 'front', at: 2 }));
    await r.run(100);
    r.ctrl.startDrag();
    r.ctrl.endDrag();
    await r.run(FAR);
    expect(r.onDestination).not.toHaveBeenCalled();
  });
});

describe('減少動態（D-CB-11）', () => {
  it('不走、不跳：沒有目的地，點地板無效，要求走去回報 false', async () => {
    const r = rig({ reduced: true, spot: 'windowsill' });
    await r.boot();
    expect(r.ctrl.affordances()).toMatchObject({ canWalk: false, canJump: false, destinations: [] });
    r.ctrl.tapFloor(150);
    expect(r.onTapFloor).not.toHaveBeenCalled();
    const x = r.x();
    r.ctrl.setBasePose(pose({ to: 'aside', at: 1 }));
    await r.run(FAR);
    expect(r.onDestination.mock.calls).toEqual([[false]]);
    r.ctrl.setBasePose({ ...LOAF, motion: 'run', key: 'run' });
    await r.run(FAR);
    expect(r.x()).toBe(x);
  });
});
