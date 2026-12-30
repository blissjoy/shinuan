/** #416 B：首頁的貓走到指定位置再停下。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import { HOME_CAT, HOME_WALK_RANGE, createCatPosition, createHomeMotion, type CatOffset } from '../src/index';

function rig(side: boolean) {
  let time = 1000;
  let next: (() => void) | null = null;
  const position = createCatPosition();
  const seen: CatOffset[] = [];
  position.subscribe((v) => seen.push(v));
  const onStopped = vi.fn();
  const onLanded = vi.fn();
  const motion = createHomeMotion({
    now: () => time,
    requestFrame: (fn) => (next = fn),
    cancelFrame: () => (next = null),
    position,
    sideWalk: () => side,
    onTurn: vi.fn(),
    onJumpPhase: vi.fn(),
    onLanded,
    onStopped,
  });
  motion.setActive(true);
  const run = (ms: number, dt = 16): void => {
    for (let t = 0; t < ms; t += dt) {
      time += dt;
      const fn = next;
      next = null;
      fn?.();
    }
  };
  return { motion, run, seen, onStopped, onLanded, pending: () => next !== null };
}
const FAR = 20_000;

describe.each([['正面走', false], ['側走', true]] as const)('走到指定位置：%s', (_name, side) => {
  it.each([HOME_CAT.roomCenterX - 40, HOME_WALK_RANGE.left, HOME_WALK_RANGE.right, 0])('走到 %i 停下、只回報一次，再走回原位', (target) => {
    const r = rig(side);
    const want = Math.min(HOME_WALK_RANGE.right, Math.max(HOME_WALK_RANGE.left, target));
    expect(r.motion.walkTo(target)).toBe('walking');
    r.run(FAR);
    expect(Math.abs(r.motion.roomX() - want)).toBeLessThan(5);
    expect(r.motion.isWalking()).toBe(false);
    expect(r.onStopped).toHaveBeenCalledTimes(1);
    expect(r.pending()).toBe(false);
    expect(r.motion.walkTo(HOME_CAT.roomCenterX)).toBe('walking');
    r.run(FAR);
    expect(Math.abs(r.motion.roomX() - HOME_CAT.roomCenterX)).toBeLessThan(5);
    expect(r.onStopped).toHaveBeenCalledTimes(2);
  });

  it('一路朝目標前進，不繞路；側走時面向目標，正面走時不出現側面', () => {
    const r = rig(side);
    r.motion.walkTo(HOME_WALK_RANGE.left);
    r.run(FAR);
    const xs = r.seen.map((v) => v.x);
    expect(xs.every((x, i) => i === 0 || x <= xs[i - 1]! + 1e-9)).toBe(true);
    const facings = new Set(r.seen.map((v) => v.side?.facing).filter((v) => v !== undefined));
    expect(facings).toEqual(new Set(side ? [-1] : []));
  });

  it('閒置走路途中：先停穩再出發，途中的停步不回報', () => {
    const r = rig(side);
    r.motion.setMode('walk');
    r.run(1500);
    expect(r.motion.walkTo(HOME_WALK_RANGE.left)).toBe('walking');
    r.run(FAR);
    expect(Math.abs(r.motion.roomX() - HOME_WALK_RANGE.left)).toBeLessThan(5);
    expect(r.onStopped).toHaveBeenCalledTimes(1);
    expect(r.motion.isWalking()).toBe(false); // 不會又自己走起來
  });

  it('途中設為停住：當下停在原地，計時清掉', () => {
    const r = rig(side);
    r.motion.walkTo(HOME_WALK_RANGE.left);
    r.run(1200);
    r.motion.setMode('hold');
    const x = r.motion.roomX();
    expect(r.motion.isWalking()).toBe(false);
    expect(r.pending()).toBe(false);
    r.run(3000);
    expect(r.motion.roomX()).toBe(x);
  });

  it('離開首頁：停在原地，回來也不會繼續走', () => {
    const r = rig(side);
    r.motion.walkTo(HOME_WALK_RANGE.left);
    r.run(1200);
    r.motion.setActive(false);
    expect(r.pending()).toBe(false);
    const x = r.motion.roomX();
    r.motion.setActive(true);
    r.run(3000);
    expect(r.motion.roomX()).toBe(x);
  });

  it('途中被抓起：取消目標', () => {
    const r = rig(side);
    r.motion.walkTo(HOME_WALK_RANGE.left);
    r.run(1200);
    r.motion.grab();
    r.motion.drop(true);
    const x = r.motion.roomX();
    r.run(3000);
    expect(r.motion.roomX()).toBe(x);
    expect(r.motion.isWalking()).toBe(false);
  });
});

describe('走到指定位置：不移動的情況', () => {
  it('已經在那裡', () => {
    const r = rig(false);
    expect(r.motion.walkTo(HOME_CAT.roomCenterX + 5)).toBe('there');
    expect(r.pending()).toBe(false);
  });

  it('看不到首頁、被抓著、等著跳或站在家具上', () => {
    const hidden = rig(false);
    hidden.motion.setActive(false);
    expect(hidden.motion.walkTo(HOME_WALK_RANGE.left)).toBe('blocked');
    const held = rig(false);
    held.motion.grab();
    expect(held.motion.walkTo(HOME_WALK_RANGE.left)).toBe('blocked');
    const jumping = rig(false);
    jumping.motion.jump();
    expect(jumping.motion.walkTo(HOME_WALK_RANGE.left)).toBe('blocked');
    jumping.run(5000);
    expect(jumping.onLanded).toHaveBeenCalledTimes(1);
    expect(jumping.seen.at(-1)!.y).not.toBe(0); // 站在家具上
    expect(jumping.motion.walkTo(HOME_WALK_RANGE.left)).toBe('blocked');
  });
});

describe.each([['正面走', false], ['側走', true]] as const)('直接放到地板：%s', (_name, side) => {
  it.each<[string, (m: ReturnType<typeof rig>['motion']) => void]>([
    ['站著', () => undefined],
    ['走路途中', (m) => void m.walkTo(HOME_WALK_RANGE.left)],
    ['跳躍途中', (m) => m.jump()],
    ['拖曳途中', (m) => (m.grab(), m.dragTo(100, -200))],
    ['看不到首頁', (m) => m.setActive(false)],
  ])('%s：立刻站在該處、停止移動，不回報走到或落地；之後能走', (name, before) => {
    const r = rig(side);
    before(r.motion);
    r.run(400);
    r.motion.placeOnFloor(348);
    expect(r.motion.roomX()).toBeCloseTo(348, 5);
    expect(r.seen.at(-1)).toMatchObject({ y: 0, airborne: false, side: null });
    expect([r.motion.isWalking(), r.motion.isHeld(), r.pending()]).toEqual([false, false, false]);
    r.run(2000);
    expect(r.motion.roomX()).toBeCloseTo(348, 5);
    expect([r.onStopped.mock.calls.length, r.onLanded.mock.calls.length]).toEqual([0, 0]);
    if (name === '看不到首頁') r.motion.setActive(true);
    expect(r.motion.walkTo(HOME_CAT.roomCenterX)).toBe('walking');
    r.run(FAR);
    expect(Math.abs(r.motion.roomX() - HOME_CAT.roomCenterX)).toBeLessThan(5);
  });

  it('超出範圍時夾在可走範圍內', () => {
    const r = rig(side);
    r.motion.placeOnFloor(0);
    expect(r.motion.roomX()).toBeCloseTo(HOME_WALK_RANGE.left, 5);
    r.motion.placeOnFloor(9999);
    expect(r.motion.roomX()).toBeCloseTo(HOME_WALK_RANGE.right, 5);
  });
});
