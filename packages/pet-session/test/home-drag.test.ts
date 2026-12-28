/** #333：首頁拖曳貓的共用邏輯——落點、可到範圍、點擊與拖曳的分辨、不能拖的時機與安全放下。開發自測不等於獨立 QA 驗收。 */
import { CORE_ANIM_INDEX_MAP, LOCAL_MOTION_INDEX_MAP } from '@shinuan/cat-rive-bridge';
import { describe, expect, it, vi } from 'vitest';
import {
  catRoomRect,
  createCatPosition,
  createHomeController,
  createHomeDrag,
  DRAG_THRESHOLD,
  HOME_CAT,
  HOME_DRAG_FEET,
  HOME_ROOM_SIZE,
  HOME_ROOM_VIEW,
  HOME_WALK_RANGE,
  homeDragTarget,
  onDragStart,
  type HomeController,
  type HomePose,
} from '../src/index';

const { jump_prep, jump_air, land_squash } = LOCAL_MOTION_INDEX_MAP;
const FLOOR = HOME_CAT.roomFeetY;
const CENTER = HOME_CAT.roomCenterX;

const pose = (motion: HomePose['motion'], extra: Partial<HomePose> = {}): HomePose => ({
  key: motion,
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

/** 首頁顯示中、舞台就緒、貓站在房間中央。 */
function rig() {
  let time = 1000;
  let next: (() => void) | null = null;
  const timers: (() => void)[] = [];
  const locals: number[] = [];
  const cores: number[] = [];
  const position = createCatPosition();
  const onLanded = vi.fn<(afterDrag: boolean) => void>();
  const interact = vi.fn<() => Promise<{ ok: true; hiss: boolean }>>(async () => ({ ok: true, hiss: false }));
  const ctrl = createHomeController({
    apply: async (i) => cores.push(i),
    setSleeping: async () => null,
    applyPose: async (p) => locals.push(p?.rive.localMotionIndex ?? -1),
    motion: { now: () => time, requestFrame: (fn) => (next = fn), cancelFrame: () => (next = null), position },
    onLanded,
    interact,
    setTimer: (fn) => timers.push(fn),
    clearTimer: vi.fn(),
    onChange: vi.fn(),
  });
  ctrl.setVisible(true);
  void ctrl.syncStage();
  ctrl.setBasePose(pose('hold'));
  const run = async (ms: number): Promise<void> => {
    for (let t = 0; t < ms; t += 16) {
      time += 16;
      const fn = next;
      next = null;
      fn?.();
      await flush();
    }
  };
  /** 貓目前的中心 x 與腳底 y（房間座標）。 */
  const at = () => {
    const { x, y } = position.get();
    return { x: Math.round(CENTER + x * HOME_ROOM_SIZE.width), y: Math.round(FLOOR + y * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top)) };
  };
  const dragTo = (x: number, y: number): void => ctrl.dragBy(x - CENTER, y - FLOOR);
  return { ctrl, position, locals, cores, onLanded, interact, timers, run, at, dragTo, pending: () => next !== null };
}

describe('拖曳與落下', () => {
  it.each([
    ['層板', 560, 600, 650],
    ['窗台', 208, 600, 842],
    ['坐墊（在層板下方放手）', 600, 700, 1094],
    ['坐墊（剛好在上緣）', 600, 1094, 1094],
    ['地板（在坐墊下方放手）', 600, 1150, FLOOR],
    ['地板（左右都沒有家具）', 360, 600, FLOOR],
    ['地板（沒離地）', 300, FLOOR, FLOOR],
  ])('落到正下方最高的可站立位置：%s', async (_name, x, y, landing) => {
    const r = rig();
    expect(r.ctrl.startDrag()).toBe(true);
    r.dragTo(x, y);
    expect(r.at()).toEqual({ x, y });
    r.ctrl.endDrag();
    await r.run(3000);
    expect(r.at()).toEqual({ x, y: landing });
    expect(r.position.get().airborne).toBe(false);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    expect(r.pending()).toBe(false);
  });

  describe('著地回報是不是玩家放下的', () => {
    const lifted = (reduced = false) => {
      const r = rig();
      const target = homeDragTarget(() => r.ctrl, () => reduced);
      target.startDrag();
      r.dragTo(384, 700);
      return { ...r, target };
    };

    it.each([['落下後站穩', false], ['減少動態直接站穩', true]])('玩家放手：%s才回報，且只帶一次', async (_name, reduced) => {
      const r = lifted(reduced);
      r.target.endDrag();
      expect(r.onLanded).toHaveBeenCalledTimes(reduced ? 1 : 0);
      await r.run(3000);
      expect(r.onLanded.mock.calls).toEqual([[true]]);
      r.ctrl.setBasePose(pose('jump'));
      await r.run(5000);
      expect(r.onLanded.mock.calls).toEqual([[true], [false]]);
    });

    it.each([
      ['拖曳中切到背景', false, 'background'],
      ['落下中切到背景', true, 'background'],
      ['拖曳中離開首頁', false, 'leave'],
      ['落下中離開首頁', true, 'leave'],
    ] as const)('%s：不算玩家放下', async (_name, released, how) => {
      const r = lifted();
      if (released) {
        r.target.endDrag();
        await r.run(64);
      }
      if (how === 'background') r.target.endDrag(true);
      else r.ctrl.setVisible(false);
      expect(r.onLanded.mock.calls).toEqual([[false]]);
    });

    it('落下中再被抓起、之後切到背景：前一次放手不算', async () => {
      const r = lifted();
      r.target.endDrag();
      await r.run(64);
      r.target.startDrag();
      r.target.endDrag(true);
      expect(r.onLanded.mock.calls.every(([afterDrag]) => afterDrag === false)).toBe(true);
    });

    it('輪到跳躍但現在不能跳：不算玩家放下', async () => {
      const r = rig();
      r.ctrl.setVisible(false);
      await r.ctrl.pet('head');
      r.ctrl.setBasePose(pose('jump'));
      for (const fn of r.timers) fn();
      await flush();
      expect(r.onLanded.mock.calls.every(([afterDrag]) => afterDrag === false)).toBe(true);
    });
  });

  it('從下往上穿過家具不會被擋住；落下過程逐格往下，中途不越過落點', async () => {
    const r = rig();
    r.ctrl.startDrag();
    for (let y = FLOOR; y >= 600; y -= 5) {
      r.dragTo(560, y);
      expect(r.at().y).toBe(y);
    }
    r.dragTo(600, 700);
    r.ctrl.endDrag();
    let last = 700;
    let steps = 0;
    while (r.position.get().airborne && steps < 200) {
      await r.run(16);
      expect(r.at().y).toBeGreaterThanOrEqual(last);
      expect(r.at().y).toBeLessThanOrEqual(1094);
      last = r.at().y;
      steps++;
    }
    expect(r.position.get().airborne).toBe(false);
    expect(steps).toBeGreaterThan(5);
    expect(last).toBe(1094);
  });

  it('怎麼拖都留在可視範圍內，腳不低於地板；位移不是有限數時不動', () => {
    const r = rig();
    r.ctrl.startDrag();
    const cat = catRoomRect();
    for (const [dx, dy] of [[-9999, -9999], [9999, -9999], [-9999, 9999], [9999, 9999]] as const) {
      r.ctrl.dragBy(dx, dy);
      const { x, y } = r.at();
      const left = cat.left + x - CENTER;
      const top = cat.top + y - FLOOR;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + cat.width).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
      expect(top).toBeGreaterThanOrEqual(HOME_ROOM_VIEW.top);
      expect([HOME_WALK_RANGE.left, HOME_WALK_RANGE.right]).toContain(x);
      expect([HOME_DRAG_FEET.top, FLOOR]).toContain(y);
    }
    const before = r.at();
    r.ctrl.dragBy(NaN, 0);
    r.ctrl.dragBy(0, Infinity);
    expect(r.at()).toEqual(before);
  });

  it('按住不動時沒有逐格計時；拖曳、落下都算離地且用騰空姿勢，落地後回到原本的姿勢', async () => {
    const r = rig();
    await flush();
    r.locals.length = 0;
    r.ctrl.startDrag();
    expect(r.position.get().airborne).toBe(true);
    r.dragTo(384, 900);
    await r.run(500);
    expect(r.pending()).toBe(false);
    expect(r.at()).toEqual({ x: 384, y: 900 });
    r.ctrl.endDrag();
    await r.run(100);
    expect(r.position.get().airborne).toBe(true);
    await r.run(2000);
    expect(r.locals).toEqual([jump_air, land_squash, 0]);
  });

  it('落下途中可以再抓起來', async () => {
    const r = rig();
    r.ctrl.startDrag();
    r.dragTo(384, 700);
    r.ctrl.endDrag();
    await r.run(100);
    const mid = r.at();
    expect(r.ctrl.startDrag()).toBe(true);
    await r.run(500);
    expect(r.at()).toEqual(mid);
    r.ctrl.endDrag();
    await r.run(2000);
    expect(r.at().y).toBe(FLOOR);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
  });

  it('減少動態：放手直接站到落點，不播落下；已在落下中也能直接站穩', async () => {
    const r = rig();
    r.ctrl.startDrag();
    r.dragTo(208, 600);
    r.ctrl.endDrag(true);
    expect(r.at()).toEqual({ x: 208, y: 842 });
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    expect(r.pending()).toBe(false);
    await flush();
    expect(r.locals).not.toContain(land_squash);
    expect(r.locals.at(-1)).toBe(0);

    r.ctrl.startDrag();
    r.ctrl.dragBy(200, 0);
    r.ctrl.endDrag();
    await r.run(100);
    r.ctrl.endDrag(true);
    expect(r.at().y).toBe(FLOOR);
    expect(r.pending()).toBe(false);
  });
});

describe('拖曳與目前的決策', () => {
  it('走路中抓起就停止走路；拖曳中換決策不影響貓，站穩後照最新決策走', async () => {
    const r = rig();
    r.ctrl.setBasePose(pose('walk'));
    await r.run(400);
    r.ctrl.startDrag();
    const held = r.at();
    await r.run(400);
    expect(r.at()).toEqual(held);
    r.ctrl.setBasePose(pose('hold', { key: 'sit' }));
    r.ctrl.setBasePose(pose('walk', { key: 'walk2' }));
    await r.run(400);
    expect(r.at()).toEqual(held);
    r.ctrl.endDrag();
    await r.run(2000);
    expect(r.ctrl.getState().pose?.key).toBe('walk2');
    expect(r.at().x).not.toBe(held.x);
  });

  it.each([['蓄力', 64, jump_prep], ['空中', 400, jump_air]])('跳躍%s時抓起：跳躍到此為止，站穩後回報一次', async (_name, ms, local) => {
    const r = rig();
    r.ctrl.setBasePose(pose('jump'));
    await r.run(ms);
    expect(r.locals.at(-1)).toBe(local);
    expect(r.ctrl.startDrag()).toBe(true);
    r.ctrl.endDrag();
    expect(r.onLanded).not.toHaveBeenCalled();
    await r.run(3000);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    expect(r.pending()).toBe(false);
  });

  it('剛決定要跳、還沒起跳就被抓起：放手後不補跳，並回報結束', async () => {
    const r = rig();
    r.ctrl.setBasePose(pose('jump'));
    r.ctrl.startDrag();
    r.ctrl.endDrag();
    await r.run(3000);
    expect(r.locals).not.toContain(jump_prep);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
  });

  it('拖曳中不能跳；這時收到跳躍決策直接結束它，站穩後恢復', async () => {
    const r = rig();
    expect(r.ctrl.affordances().canJump).toBe(true);
    r.ctrl.startDrag();
    expect(r.ctrl.affordances().canJump).toBe(false);
    r.ctrl.setBasePose(pose('jump'));
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    r.ctrl.endDrag();
    await r.run(2000);
    expect(r.locals).not.toContain(jump_prep);
    expect(r.ctrl.affordances().canJump).toBe(true);
  });

  it('減速中抓起：站穩後直接用最新的決策', async () => {
    const r = rig();
    r.ctrl.setBasePose(pose('walk'));
    await r.run(400);
    r.ctrl.setBasePose(pose('hold', { key: 'sit' }));
    expect(r.ctrl.getState().pose?.key).toBe('walk');
    r.ctrl.startDrag();
    r.ctrl.endDrag();
    await r.run(2000);
    expect(r.ctrl.getState().pose?.key).toBe('sit');
  });

  it('全程不結算任何互動；拖曳中按摸頭、玩耍忽略，按睡覺則落地後才睡', async () => {
    const r = rig();
    r.ctrl.startDrag();
    r.dragTo(384, 700);
    await r.ctrl.pet('head');
    await r.ctrl.play();
    await r.ctrl.sleep();
    expect(r.ctrl.getState().isSleeping).toBe(false);
    r.ctrl.endDrag();
    await r.run(3000);
    expect(r.ctrl.getState().isSleeping).toBe(true);
    expect(r.at().y).toBe(FLOOR);
    expect(r.cores.at(-1)).toBe(CORE_ANIM_INDEX_MAP.sleep);
    expect(r.interact).not.toHaveBeenCalled();
  });
});

describe('不能拖的時機與安全放下', () => {
  it('睡覺中（玩家按的或 Game Core 決定的）不能拖，醒來後可以', async () => {
    const r = rig();
    await r.ctrl.sleep();
    expect(r.ctrl.startDrag()).toBe(false);
    await r.ctrl.wake();
    expect(r.ctrl.canDrag()).toBe(true);
    r.ctrl.setBasePose(pose('hold', { key: 'nap', isSleeping: true }));
    expect(r.ctrl.canDrag()).toBe(false);
  });

  it('互動結算中與播放中不能拖，播完後可以', async () => {
    const r = rig();
    let done!: () => void;
    r.interact.mockImplementationOnce(() => new Promise((resolve) => (done = () => resolve({ ok: true, hiss: false }))));
    const petting = r.ctrl.pet('head');
    expect(r.ctrl.canDrag()).toBe(false);
    done();
    await flush();
    expect(r.ctrl.getState().coreAnimIndex).toBe(CORE_ANIM_INDEX_MAP.pet);
    expect(r.ctrl.canDrag()).toBe(false);
    r.timers.at(-1)!();
    await petting;
    expect(r.ctrl.canDrag()).toBe(true);
  });

  it('哈氣中不能拖', async () => {
    const r = rig();
    r.interact.mockResolvedValueOnce({ ok: true, hiss: true });
    await r.ctrl.pet('tail');
    expect(r.ctrl.getState().hissing).toBe(true);
    expect(r.ctrl.canDrag()).toBe(false);
  });

  it('首頁沒顯示、舞台還沒載入（含離開後再回來）或已釋放時不能拖', () => {
    const r = rig();
    r.ctrl.setVisible(false);
    expect(r.ctrl.canDrag()).toBe(false);
    r.ctrl.setVisible(true);
    expect(r.ctrl.canDrag()).toBe(false);
    void r.ctrl.syncStage();
    expect(r.ctrl.canDrag()).toBe(true);
    r.ctrl.dispose();
    expect(r.ctrl.startDrag()).toBe(false);
  });

  it.each([['拖曳中', false], ['落下中', true]])('%s離開首頁：直接站到落點，沒有殘留的逐格回呼', async (_name, released) => {
    const r = rig();
    r.ctrl.startDrag();
    r.dragTo(560, 700);
    if (released) {
      r.ctrl.endDrag();
      await r.run(64);
    }
    r.ctrl.setVisible(false);
    expect(r.at()).toEqual({ x: 560, y: 1094 });
    expect(r.position.get().airborne).toBe(false);
    expect(r.pending()).toBe(false);
    expect(r.onLanded).toHaveBeenCalledTimes(1);
    r.ctrl.dragBy(0, -300);
    r.ctrl.endDrag();
    expect(r.at()).toEqual({ x: 560, y: 1094 });
  });

  it.each([['拖曳中', false], ['落下中', true]])('%s釋放（換貓）：放下且不再回報', async (_name, released) => {
    const r = rig();
    r.ctrl.startDrag();
    r.dragTo(384, 700);
    if (released) {
      r.ctrl.endDrag();
      await r.run(64);
    }
    r.ctrl.dispose();
    expect(r.at().y).toBe(FLOOR);
    expect(r.position.get().airborne).toBe(false);
    expect(r.pending()).toBe(false);
    expect(r.onLanded).not.toHaveBeenCalled();
  });

  it('切到背景時強制放下後，同一次按住的後續移動不再影響貓', async () => {
    const walkAfterForcedDrop = async (strayMoves: boolean) => {
      const r = rig();
      const drag = createHomeDrag(r.ctrl);
      drag.move(0, -100, HOME_ROOM_SIZE.width);
      r.ctrl.endDrag(true);
      r.ctrl.setBasePose(pose('walk'));
      await r.run(400);
      if (strayMoves) {
        drag.move(50, -200, HOME_ROOM_SIZE.width);
        expect(drag.end()).toBe(true);
      }
      await r.run(400);
      return r.position.get();
    };
    expect(await walkAfterForcedDrop(true)).toEqual(await walkAfterForcedDrop(false));
  });
});

describe('點擊與拖曳的分辨', () => {
  it('剛好 8 仍算點擊；超過才抓起，之後移回原點也還是拖曳', () => {
    const r = rig();
    const tap = createHomeDrag(r.ctrl);
    expect(tap.move(DRAG_THRESHOLD, 0, 384)).toBe(false);
    expect(tap.end()).toBe(false);
    expect(r.position.get().airborne).toBe(false);

    const drag = createHomeDrag(r.ctrl);
    expect(drag.move(6, -6, 384)).toBe(true); // 直線距離約 8.5
    expect(drag.move(0, 0, 384)).toBe(true);
    expect(drag.end(true)).toBe(true);
  });

  it('依舞台寬換算：貓跟著手指走一樣的距離', () => {
    const r = rig();
    const drag = createHomeDrag(r.ctrl);
    drag.move(50, -100, HOME_ROOM_SIZE.width / 2);
    expect(r.at()).toEqual({ x: CENTER + 100, y: FLOOR - 200 });
  });

  it('超過門檻當下不能拖：這次按住一直算點擊，之後能拖了也不會突然抓起', async () => {
    const r = rig();
    await r.ctrl.sleep();
    const drag = createHomeDrag(r.ctrl);
    expect(drag.move(20, 0, 384)).toBe(false);
    await r.ctrl.wake();
    expect(drag.move(40, 0, 384)).toBe(false);
    expect(drag.end()).toBe(false);
    expect(r.at()).toEqual({ x: CENTER, y: FLOOR });
  });
});

describe('homeDragTarget（兩端畫面共用的控制器入口）', () => {
  const spy = () => ({ canDrag: vi.fn(() => true), startDrag: vi.fn(() => true), dragBy: vi.fn(), endDrag: vi.fn() });

  it('每次呼叫時才取控制器；還沒有控制器時不能拖', () => {
    let current: ReturnType<typeof spy> | null = null;
    const target = homeDragTarget(() => current as unknown as HomeController | null, () => false);
    expect([target.canDrag(), target.startDrag()]).toEqual([false, false]);
    current = spy();
    expect([target.canDrag(), target.startDrag()]).toEqual([true, true]);
    target.dragBy(3, 4);
    expect(current.dragBy).toHaveBeenCalledWith(3, 4);
  });

  it('減少動態時放手直接落定，否則播落下；指定立即放下的不算玩家放手', () => {
    const home = spy();
    let reduced = false;
    const target = homeDragTarget(() => home as unknown as HomeController, () => reduced);
    target.endDrag();
    reduced = true;
    target.endDrag();
    target.endDrag(true);
    expect(home.endDrag.mock.calls).toEqual([[false, true], [true, true], [true, false]]);
  });
});

describe('onDragStart（#380）', () => {
  it('真的拖起貓才通知一次；點擊或不能拖時不通知，其餘操作照原樣轉交', () => {
    const target = { canDrag: () => true, startDrag: vi.fn(() => true), dragBy: vi.fn(), endDrag: vi.fn() };
    const started = vi.fn();
    const press = () => createHomeDrag(onDragStart(target, started));
    const tap = press();
    tap.move(DRAG_THRESHOLD, 0, 300);
    expect(tap.end()).toBe(false);
    target.startDrag.mockReturnValueOnce(false);
    press().move(DRAG_THRESHOLD + 1, 0, 300);
    expect(started).not.toHaveBeenCalled();
    const drag = press();
    drag.move(20, 0, 300);
    drag.move(30, 0, 300);
    expect(drag.end()).toBe(true);
    expect(started).toHaveBeenCalledTimes(1);
    expect(target.dragBy).toHaveBeenCalledTimes(2);
    expect(target.endDrag).toHaveBeenCalledTimes(1);
  });
});
