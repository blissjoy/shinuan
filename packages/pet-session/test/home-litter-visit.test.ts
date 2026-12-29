/** #416 B：貓走到貓砂盆、坐一會兒、走回原位，以及每一種中止。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import {
  HOME_CAT,
  LITTER_BOX_CAT_X,
  LITTER_SIT_MS,
  createCatPosition,
  createHomeController,
  resolveHomePose,
  type BehaviorSnapshot,
  type HomeController,
  type HomePose,
} from '../src/index';

type Decision = BehaviorSnapshot['decision'];
type Category = Parameters<typeof resolveHomePose>[1];
const pose = (animationId: Decision['animationId'], category: Category = 'IDLE_AND_PATROL', over: Partial<BehaviorSnapshot> = {}): HomePose =>
  resolveHomePose(
    {
      decision: { animationId, tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 },
      display: { isSleeping: animationId === 'sleep', isHealthCritical: false },
      startedAt: 0,
      endsAt: null,
      motionIntent: animationId === 'walk' ? 'walk' : 'hold',
      ...over,
    },
    category,
    0,
    0,
    { canWalk: true, canJump: true },
  ).pose;
const LOAF = pose('cat_loaf');
const FAR = 15_000;

/** 逐格與計時器共用同一個時鐘。 */
function rig(options: { side?: boolean; base?: HomePose; interact?: () => Promise<{ ok: true; hiss: boolean }> } = {}) {
  let time = 1000;
  let frame: (() => void) | null = null;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let id = 0;
  const position = createCatPosition();
  const written: string[] = [];
  const onLanded = vi.fn();
  const name = (p: HomePose | null): string => (p === null ? 'null' : p.rive.coreAnimIndex === 1 ? 'walk' : p.rive.coreAnimIndex === 2 ? 'sit' : 'other');
  const ctrl: HomeController = createHomeController({
    apply: async (i) => void written.push(`core${i}`),
    setSleeping: async () => undefined,
    setHissing: async () => undefined,
    applyPose: async (p) => void written.push(name(p)),
    setSideWalk: async (v) => void written.push(v === null ? 'front' : 'side'),
    motion: {
      now: () => time,
      requestFrame: (fn) => (frame = fn),
      cancelFrame: () => (frame = null),
      position,
      sideWalk: () => options.side === true,
    },
    interact: options.interact ?? (async () => ({ ok: true, hiss: false })),
    onLanded,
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
  const boot = async (): Promise<void> => {
    ctrl.setVisible(true);
    await ctrl.syncStage();
    ctrl.setBasePose(options.base ?? LOAF);
    await flush();
    written.length = 0;
  };
  return { ctrl, run, flush, x, boot, written, onLanded, timers, framePending: () => frame !== null };
}
const core = (r: ReturnType<typeof rig>): number | undefined => r.ctrl.getState().pose?.rive.coreAnimIndex;
/** 推進到剛坐下。 */
const untilSit = async (r: ReturnType<typeof rig>): Promise<void> => {
  for (let i = 0; i < 500 && core(r) !== 2; i++) await r.run(20);
  expect(core(r)).toBe(2);
};

describe('走到貓砂盆', () => {
  it.each([['正面走', false], ['側走', true]] as const)('%s：走到盆邊、坐 4 秒、走回原位，換回目前的姿勢', async (_name, side) => {
    const r = rig({ side });
    await r.boot();
    expect(r.ctrl.visitLitterBox()).toBe(true);
    expect(core(r)).toBe(1);
    await untilSit(r);
    expect(Math.abs(r.x() - LITTER_BOX_CAT_X)).toBeLessThan(5);
    await r.run(LITTER_SIT_MS - 100);
    expect(core(r)).toBe(2);
    await r.run(200);
    expect(core(r)).toBe(1);
    await r.run(FAR);
    expect(Math.abs(r.x() - HOME_CAT.roomCenterX)).toBeLessThan(5);
    expect(r.ctrl.getState().pose?.key).toBe(LOAF.key);
    expect(r.timers.size).toBe(0);
    expect(r.framePending()).toBe(false);
    expect(r.written.includes('side')).toBe(side);
    expect(r.written.at(-1)).toBe('other');
  });

  it('途中換成其他閒置姿勢：先記住，走回原位才換；圖示立即更新；跳躍決策直接結束', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.visitLitterBox();
    await untilSit(r);
    r.ctrl.setBasePose(pose('belly_roll'));
    expect(core(r)).toBe(2);
    r.ctrl.setBasePose(pose('idle', 'IDLE_AND_PATROL', { motionIntent: 'jump_to' }));
    expect(r.onLanded).toHaveBeenCalledWith(false);
    const heart = { ...pose('sit'), iconId: 'heart' as const };
    r.ctrl.setBasePose(heart);
    expect(r.ctrl.getState().pose?.iconId).toBe('heart');
    await r.run(FAR);
    expect(r.ctrl.getState().pose?.key).toBe(heart.key);
    expect(Math.abs(r.x() - HOME_CAT.roomCenterX)).toBeLessThan(5);
  });

  it('演出中不能跳躍，也不能重複開始；閒置走路途中可以開始', async () => {
    const r = rig({ base: pose('walk') });
    await r.boot();
    await r.run(1500);
    expect(r.ctrl.affordances().canJump).toBe(true);
    expect(r.ctrl.visitLitterBox()).toBe(true);
    expect(r.ctrl.affordances().canJump).toBe(false);
    expect(r.ctrl.visitLitterBox()).toBe(false);
    await untilSit(r);
    expect(Math.abs(r.x() - LITTER_BOX_CAT_X)).toBeLessThan(5);
  });
});

describe('已在盆邊', () => {
  it('直接坐下，坐滿 4 秒後換回目前的姿勢，位置不變', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.visitLitterBox();
    await untilSit(r);
    r.ctrl.cancelLitterVisit();
    await r.run(1000);
    const at = r.x();
    expect(Math.abs(at - LITTER_BOX_CAT_X)).toBeLessThan(5);
    r.written.length = 0;
    expect(r.ctrl.visitLitterBox()).toBe(true);
    expect(core(r)).toBe(2);
    await r.run(LITTER_SIT_MS + 200);
    expect(r.ctrl.getState().pose?.key).toBe(LOAF.key);
    expect(r.written).not.toContain('walk');
    expect(r.x()).toBe(at);
    expect(r.timers.size).toBe(0);
  });
});

describe('不開始', () => {
  it.each([
    ['睡覺', pose('sleep', 'SLEEP_MODE')],
    ['自己吃喝', pose('eat')],
    ['聞碗', pose('sniff_and_turn_away')],
    ['有需求', pose('sit', 'MODERATE_NEEDS')],
    ['危急', pose('crouch_alert', 'CRITICAL_NEEDS')],
    ['回應玩家', pose('pet', 'PLAYER_INTERACTION')],
    ['打滾', pose('belly_roll')],
    ['追逐', pose('run_chase', 'IDLE_AND_PATROL', { motionIntent: 'run' })],
    ['側躺', pose('side_sleep')],
  ])('%s', async (_name, base) => {
    const r = rig({ base });
    await r.boot();
    expect(r.ctrl.visitLitterBox()).toBe(false);
  });

  it('姿勢看起來一樣、但決策已不是閒置', async () => {
    const r = rig({ base: pose('sit') });
    await r.boot();
    const need = pose('sit', 'MODERATE_NEEDS');
    expect(need.key).toBe(pose('sit').key);
    r.ctrl.setBasePose(need);
    expect(r.ctrl.visitLitterBox()).toBe(false);
  });

  it('看不到首頁、還沒收到姿勢、摸頭播放中、被抓著', async () => {
    const hidden = rig();
    expect(hidden.ctrl.visitLitterBox()).toBe(false);
    await hidden.boot();
    hidden.ctrl.setVisible(false);
    expect(hidden.ctrl.visitLitterBox()).toBe(false);
    const petted = rig();
    await petted.boot();
    void petted.ctrl.pet();
    expect(petted.ctrl.visitLitterBox()).toBe(false); // 結算中
    await petted.flush();
    expect(petted.ctrl.visitLitterBox()).toBe(false); // 播放中
    const held = rig();
    await held.boot();
    held.ctrl.startDrag();
    expect(held.ctrl.visitLitterBox()).toBe(false);
  });
});

describe('中止：停在原地、計時清掉，之後不補演', () => {
  const ways: readonly (readonly [string, (c: HomeController) => void])[] = [
    ['摸頭', (c) => void c.pet()],
    ['戳', (c) => void c.pet('tail')],
    ['玩耍', (c) => void c.play('wand')],
    ['餵食', (c) => void c.eat()],
    ['喝水', (c) => void c.water()],
    ['玩家按睡覺', (c) => void c.sleep()],
    ['拖曳', (c) => void c.startDrag()],
    ['離開首頁', (c) => c.setVisible(false)],
    ['切到背景或開啟減少動態', (c) => c.cancelLitterVisit()],
    ['貓自己睡著', (c) => c.setBasePose(pose('sleep', 'SLEEP_MODE'))],
    ['貓自己去吃', (c) => c.setBasePose(pose('eat'))],
    ['出現需求', (c) => c.setBasePose(pose('sit', 'MODERATE_NEEDS'))],
    ['負面反應', (c) => c.setBasePose(pose('turn_back_angry', 'NEGATIVE_REACTION'))],
    ['銷毀', (c) => c.dispose()],
  ];
  const stages = [['走去', 0], ['坐著', 1], ['走回', 2]] as const;
  it.each(ways.flatMap(([n, act]) => stages.map(([s, stage]) => [n, s, stage, act] as const)))('%s（%s）', async (n, _s, stage, act) => {
    const r = rig();
    await r.boot();
    r.ctrl.visitLitterBox();
    if (stage === 0) await r.run(500);
    else await untilSit(r);
    if (stage === 2) await r.run(LITTER_SIT_MS + 400);
    act(r.ctrl);
    await r.flush();
    const x = r.x();
    await r.run(FAR);
    expect(r.x()).toBe(x);
    expect(r.framePending()).toBe(false);
    r.ctrl.endDrag(true);
    await r.run(FAR);
    expect(r.x()).toBe(x);
    expect(r.framePending()).toBe(false);
    expect(r.timers.size).toBe(0);
    if (n !== '銷毀') expect(core(r)).not.toBe(1); // 銷毀後不再更新畫面狀態
  });

  it('離開首頁再回來：顯示目前的姿勢，可以重新開始', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.visitLitterBox();
    await r.run(500);
    r.ctrl.setVisible(false);
    expect(r.ctrl.getState().pose?.key).toBe(LOAF.key);
    r.ctrl.setVisible(true);
    await r.ctrl.syncStage();
    await r.run(3000);
    expect(r.ctrl.getState().pose?.key).toBe(LOAF.key);
    expect(r.ctrl.visitLitterBox()).toBe(true);
  });

  it('切換家門不中止', async () => {
    const r = rig();
    await r.boot();
    r.ctrl.visitLitterBox();
    await r.run(500);
    await r.ctrl.setDoor(true);
    await untilSit(r);
  });
});
