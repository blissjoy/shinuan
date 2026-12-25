/** #291：走路與奔跑的加減速、折返停頓與 `stop` 意圖。預期值由等加速度公式算出。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import { createMotionState, stepMotion, walkRange, type MotionEvent, type MotionIntent, type MotionState, type MotionWorld } from '../src/index';

/** 貓寬 0.1 螢幕寬；可走範圍 0.05～0.95。 */
const WORLD: MotionWorld = {
  screen: { widthPx: 1000, heightPx: 2000, catWidthPx: 100 },
  platforms: [{ id: 'dock', kind: 'DOCK', x1Norm: 0, x2Norm: 1, yNorm: 0.9, enabled: true }],
};
const CAT = 0.1;
const SPEED = { walk: 0.7 * CAT, run: 1.6 * CAT };
const ACCEL = { walk: 2 * CAT, run: 4.6 * CAT };

interface Row {
  t: number;
  x: number;
  /** 這一步的平均速度（螢幕寬/s，往左為負）。 */
  v: number;
  facing: number;
  phase: string;
  events: readonly MotionEvent[];
}

function rig(x: number, draws: number[], dtMs = 10) {
  let state: MotionState = { ...createMotionState(x, 0.9), phase: 'grounded', platformId: 'dock', airStartFootYNorm: null, airSource: null };
  const rng = { next: () => draws.shift() ?? 0.5 };
  let t = 0;
  const step = (intent: MotionIntent, dt = dtMs): Row => {
    const before = state.centerXNorm;
    const r = stepMotion(state, { world: WORLD, dtMs: dt, intent, rng });
    state = r.state;
    t += dt;
    return { t, x: state.centerXNorm, v: dt === 0 ? 0 : ((state.centerXNorm - before) * 1000) / dt, facing: state.facing, phase: state.phase, events: r.output.events };
  };
  const run = (intent: MotionIntent, ms: number): Row[] => Array.from({ length: ms / dtMs }, () => step(intent));
  return { step, run };
}
const RIGHT = 0;
const LEFT = 0.9;

describe('走路與奔跑的加減速', () => {
  it.each(['walk', 'run'] as const)('%s：從靜止等加速到全速，之後維持全速', (kind) => {
    const rows = rig(0.1, [RIGHT, 0.99]).run({ kind }, 600);
    rows.forEach((r, i) => expect(r.v).toBeCloseTo(Math.min(SPEED[kind], ACCEL[kind] * 0.01 * (i + 1)), 9));
    expect(rows[0]!.v).toBeLessThan(SPEED[kind] / 10);
    expect(rows.at(-1)!.v).toBeCloseTo(SPEED[kind], 9);
  });

  it.each(['walk', 'run'] as const)('%s：stop 先減速，停穩才轉為站立；距離符合 v²/2a', (kind) => {
    const r = rig(0.1, [RIGHT, 0.99]);
    const from = r.run({ kind }, 500).at(-1)!;
    const rows = r.run({ kind: 'stop' }, 500);
    const stopped = rows.findIndex((x) => x.phase === 'grounded');
    expect(rows[stopped]!.t - from.t).toBeCloseTo((SPEED[kind] / ACCEL[kind]) * 1000, -1.4);
    expect(Math.abs(rows[stopped]!.x - from.x - SPEED[kind] ** 2 / (2 * ACCEL[kind]))).toBeLessThan(SPEED[kind] * 0.01);
    for (let i = 1; i <= stopped; i++) expect(rows[i]!.v).toBeLessThan(rows[i - 1]!.v);
    expect(rows.slice(stopped).every((x) => x.phase === 'grounded' && x.x === rows[stopped]!.x)).toBe(true);
    expect(rows.every((x) => x.facing === 1)).toBe(true);
  });

  it('hold 立即停住；還沒起步或停頓中的 stop 直接站立', () => {
    const r = rig(0.1, [RIGHT, RIGHT]);
    const x = r.run({ kind: 'walk' }, 300).at(-1)!.x;
    expect(r.step({ kind: 'hold' })).toMatchObject({ phase: 'grounded', x });
    r.step({ kind: 'walk' }, 0);
    expect(r.step({ kind: 'stop' }, 0).phase).toBe('grounded');
  });

  it.each([10, 16, 50])('到平台邊剛好停住、轉身並停頓 0.38 秒後才往回走（每步 %i ms）', (dt) => {
    const r = rig(0.8, [RIGHT], dt);
    const rows = r.run({ kind: 'walk' }, dt * Math.ceil(5000 / dt));
    const edge = rows.findIndex((x) => x.events.some((e) => e.type === 'WalkReachedEdge'));
    const { hi } = walkRange(WORLD.platforms[0]!, WORLD.screen)!;
    expect(rows[edge]).toMatchObject({ x: hi, facing: -1 });
    expect(Math.max(...rows.map((x) => x.x))).toBe(hi);
    // 接近邊緣時已經慢下來
    expect(rows[edge - 1]!.v).toBeLessThan(SPEED.walk * 0.7);
    const moving = rows.findIndex((x, i) => i > edge && x.v < 0);
    const pause = rows[moving]!.t - rows[edge]!.t;
    expect(pause).toBeGreaterThanOrEqual(380);
    expect(pause).toBeLessThanOrEqual(380 + 2 * dt);
    expect(rows.slice(edge + 1, moving).every((x) => x.v === 0 && x.phase === 'walking')).toBe(true);
    expect(rows.filter((x) => x.events.length > 0)).toHaveLength(1);
  });

  it('奔跑中途折返：先減速停下，再轉身並停頓 0.18 秒，折返間隔重抽一次', () => {
    const draws = [RIGHT, 0, 0.5, 0.123];
    const r = rig(0.1, draws);
    const rows = r.run({ kind: 'run' }, 1600);
    const turned = rows.findIndex((x) => x.facing === -1);
    expect(rows[turned]!.t).toBeGreaterThan(800 + 330);
    expect(rows.slice(0, turned).every((x) => x.v > 0)).toBe(true);
    const moving = rows.findIndex((x) => x.v < 0);
    expect(rows[moving]!.t - rows[turned]!.t).toBeGreaterThanOrEqual(180);
    expect(rows[moving]!.t - rows[turned]!.t).toBeLessThanOrEqual(200);
    expect(rows.every((x) => x.events.length === 0)).toBe(true);
    expect(draws).toEqual([0.123]);
  });

  it('奔跑五分鐘：相鄰兩步的速度差不超過加速度上限，不超出範圍，也不會停住不動', () => {
    let seed = 7;
    const draws = Array.from({ length: 2000 }, () => (seed = (seed * 48271) % 2147483647) / 2147483647);
    const rows = rig(0.5, draws, 16).run({ kind: 'run' }, 16 * 18750);
    let still = 0;
    for (let i = 1; i < rows.length; i++) {
      // 貼齊邊界的最後一步可能多減一格
      expect(Math.abs(rows[i]!.v - rows[i - 1]!.v)).toBeLessThanOrEqual(ACCEL.run * 0.016 * 2 + 1e-9);
      expect(rows[i]!.v * rows[i - 1]!.v).toBeGreaterThanOrEqual(0);
      still = rows[i]!.v === 0 ? still + 1 : 0;
      expect(still * 16).toBeLessThan(450);
    }
    expect(Math.min(...rows.map((r) => r.x))).toBeGreaterThanOrEqual(0.05);
    expect(Math.max(...rows.map((r) => r.x))).toBeLessThanOrEqual(0.95);
  });

  it('從邊界面向外起步時，先轉身停頓再往回走', () => {
    const rows = rig(0.05, [LEFT]).run({ kind: 'walk' }, 600);
    expect(rows[0]).toMatchObject({ x: 0.05, facing: 1 });
    expect(rows.at(-1)!.v).toBeGreaterThan(0);
  });
});
