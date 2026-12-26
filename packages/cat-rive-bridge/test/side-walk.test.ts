/** #292 B4-A：側走播放規則。逐步數值與 Kotlin 版共用同一份 fixture。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMotionState, stepMotion, type MotionIntent, type MotionState, type SideStage } from '../../motion-physics/src/index';
import {
  LOCAL_MOTION_INDEX_MAP,
  SIDE_HOP_CURVES,
  SIDE_LIFT_MAX,
  SIDE_LIFT_RELEASE_MS,
  SIDE_WALK_STAGES,
  SideWalkPlayback,
  sideHopLift,
  sideWalkSpeedOf,
  type SideWalkInput,
  type SideWalkStage,
  type SideWalkView,
} from '../src/index';

type Num = number | 'NaN' | 'Infinity' | '-Infinity';
interface Step extends Omit<SideWalkInput, 'maxLift'> {
  maxLift: number | null;
  view: SideWalkView | null;
  lift: number;
}
const load = (name: string) => JSON.parse(readFileSync(join(__dirname, `../../../tests/fixtures/behavior-layer/l3/${name}.json`), 'utf8'));
const fx = load('side-walk') as {
  tolerance: number;
  liftMax: number;
  releaseMs: number;
  speeds: { speedCatsPerSec: Num; widthRatio: Num; value: number }[];
  cases: { name: string; steps: Step[] }[];
};
const hop = load('side-hop') as { maxHeight: number; curves: Record<'6' | '10', [number, number][]> };

/** 型別檢查：L2 階段名稱與播放端不同時，這兩行無法編譯。 */
const fromL2 = (s: SideStage): SideWalkStage => s;
const toL2 = (s: SideWalkStage): SideStage => s;

describe('與共用 fixture 相同', () => {
  it('曲線、最高值與放下時間', () => {
    expect({ 6: SIDE_HOP_CURVES[6], 10: SIDE_HOP_CURVES[10] }).toEqual(hop.curves);
    expect(hop.maxHeight).toBe(112);
    expect(SIDE_LIFT_MAX).toBe(fx.liftMax);
    expect(SIDE_LIFT_MAX * 1024).toBe(218);
    expect(SIDE_LIFT_RELEASE_MS).toBe(fx.releaseMs);
  });

  it.each(fx.speeds)('播放速度：$speedCatsPerSec 貓寬／秒、寬度比 $widthRatio', (s) => {
    expect(Math.abs(sideWalkSpeedOf(Number(s.speedCatsPerSec), Number(s.widthRatio)) - s.value)).toBeLessThanOrEqual(fx.tolerance);
  });

  it.each(fx.cases)('$name', (c) => {
    const playback = new SideWalkPlayback();
    c.steps.forEach(({ view, lift, maxLift, ...input }, i) => {
      const out = playback.update(maxLift === null ? input : { ...input, maxLift });
      const where = `第 ${i} 步`;
      const near = (got: number, want: number) => expect(Math.abs(got - want), where).toBeLessThanOrEqual(fx.tolerance);
      near(out.lift, lift);
      near(playback.lift, lift);
      if (view === null || out.view === null) return expect(out.view, where).toBe(view);
      expect([out.view.localMotionIndex, out.view.turnDir], where).toEqual([view.localMotionIndex, view.turnDir]);
      near(out.view.sideWalkSpeed, view.sideWalkSpeed);
      near(out.view.lift, view.lift);
    });
  });
});

describe('外加高度', () => {
  it('最高 218；灰塵出現的時段為 0；時間不合法時為 0', () => {
    for (const motion of [6, 10] as const) {
      const all = Array.from({ length: 4501 }, (_, i) => [i / 10, sideHopLift(motion, i / 10)] as const);
      expect(Math.abs(Math.max(...all.map(([, h]) => h)) * 1024 - 218)).toBeLessThan(1);
      const [from, to] = motion === 6 ? [100, 450] : [50, 333];
      for (const [t, h] of all) if (t < from || t > to) expect(h, `${motion} ${t}`).toBe(0);
      for (const t of [Number.NaN, -1, 451, Number.POSITIVE_INFINITY]) expect(sideHopLift(motion, t)).toBe(0);
    }
    expect([sideHopLift(7, 200), sideHopLift(6, 300, Number.NaN)]).toEqual([0, 0]);
  });

  it('空間不足時每一刻都是同一比例，不削平', () => {
    for (let t = 110; t < 410; t += 10) expect(sideHopLift(6, t, 0.05) / sideHopLift(6, t)).toBeCloseTo(0.05 / SIDE_LIFT_MAX, 10);
  });

  it('reset 立即歸零並忘記上一階段', () => {
    const p = new SideWalkPlayback();
    const at = (stage: SideWalkStage, elapsedMs: number) => p.update({ side: { stage, elapsedMs, speedCatsPerSec: 0 }, facing: 1, dtMs: 10, widthRatio: 0.8 });
    expect(at('turn', 300).lift).toBeGreaterThan(0.2);
    p.reset();
    expect(p.lift).toBe(0);
    expect(at('return', 0).view?.localMotionIndex).toBe(10);
    p.reset();
    expect(p.update({ side: null, facing: 1, dtMs: 10, widthRatio: 0.8 })).toEqual({ view: null, lift: 0 });
  });
});

describe('接上 L2', () => {
  const world = {
    screen: { widthPx: 1000, heightPx: 2000, catWidthPx: 100 },
    platforms: [{ id: 'dock', kind: 'DOCK' as const, x1Norm: 0, x2Norm: 1, yNorm: 0.9, enabled: true }],
  };
  const PACES: [string, readonly number[]][] = [['1 ms', [1]], ['16 ms', [16]], ['33 ms', [33]], ['混合', [1, 16, 33, 7, 50]]];
  const SIDE = [6, 7, 8, 9, 10];

  function rig(x: number, pace: readonly number[]) {
    let state: MotionState = { ...createMotionState(x, 0.9), phase: 'grounded', platformId: 'dock', airStartFootYNorm: null, airSource: null };
    const playback = new SideWalkPlayback();
    let n = 0;
    const step = (kind: 'walk' | 'stop' | 'hold') => {
      const dtMs = pace[n++ % pace.length]!;
      const before = state.centerXNorm;
      const r = stepMotion(state, { world, dtMs, intent: { kind } as MotionIntent, rng: { next: () => 0 }, sideWalk: true });
      state = r.state;
      const { side, facing, centerXNorm } = r.output.frame;
      const out = playback.update({ side: side ?? null, facing, dtMs, widthRatio: 0.8 });
      return { ...out, dtMs, facing, moved: centerXNorm - before, stage: side?.stage, elapsedMs: side?.elapsedMs, edge: r.output.events.filter((e) => e.type === 'WalkReachedEdge').length };
    };
    return { step };
  }

  it('階段名稱與 L2 相同', () => {
    const seen = new Set<SideWalkStage>();
    const r = rig(0.9, [33]);
    for (let i = 0; i < 400; i++) {
      const { stage } = r.step('walk');
      if (stage) seen.add(fromL2(stage));
    }
    expect([...seen].sort()).toEqual(SIDE_WALK_STAGES.map(toL2).sort());
  });

  it.each(PACES)('間隔 %s：起步 1,500 ms、折返 1,250 ms，只有走動時有位移', (_, pace) => {
    const r = rig(0.88, pace);
    let time = 0;
    const order: number[] = [];
    let walkAt = -1;
    let edgeAt = -1;
    let edges = 0;
    for (let i = 0; i < 20_000; i++) {
      const f = r.step('walk');
      time += f.dtMs;
      const index = f.view!.localMotionIndex;
      if (f.moved !== 0) expect([9, 10], `${time}`).toContain(index); // 到邊那一步已換成 return
      if (index !== 9 && index !== 10) expect(f.moved).toBe(0);
      if (order.at(-1) !== index) order.push(index);
      if (index === 9 && walkAt < 0) walkAt = time - f.elapsedMs!;
      edges += f.edge;
      if (f.edge) edgeAt = time;
      if (edgeAt >= 0 && index === 9) {
        expect(time - f.elapsedMs! - edgeAt).toBeCloseTo(1250, 6);
        expect(f.view!.turnDir).toBe(-1);
        break;
      }
    }
    expect(walkAt).toBeCloseTo(1500, 6);
    expect(order).toEqual([2, 6, 7, 8, 9, 10, 6, 7, 9]);
    expect(edges).toBe(1);
  });

  /** 各階段開始時間：進場，以及折返（以 return 起算）。 */
  const STAGES = [['rise', 0], ['turn', 350], ['crouch', 800], ['settle', 1150], ['stride', 1500]] as const;
  const every = PACES.flatMap(([name, pace]) => STAGES.map(([stage, at]) => [name, stage, at, pace] as const));

  it.each(every)('間隔 %s，%s 中立即中斷：不再前進，不留在側面，高度單調下降並在 150 ms 內歸零', (_, stage, at, pace) => {
    for (const into of [40, 160, 300]) {
      const r = rig(0.3, pace);
      let time = 0;
      let last = r.step('walk');
      for (time = last.dtMs; time < at + into; time += last.dtMs) last = r.step('walk');
      if (into === 160) expect(last.stage).toBe(stage);
      let lift = last.lift;
      for (let t = 0; t < 200; ) {
        const f = r.step('hold');
        t += f.dtMs;
        expect([f.view, f.moved]).toEqual([null, 0]);
        expect(f.lift).toBeLessThanOrEqual(lift);
        if (t >= 150) expect(f.lift).toBe(0);
        lift = f.lift;
      }
    }
  });

  it.each(every)('間隔 %s，%s 中換動作：只有轉身完成後才播 10', (_, stage, at, pace) => {
    const r = rig(0.3, pace);
    let last = r.step('walk');
    for (let time = last.dtMs; time < at + 160; time += last.dtMs) last = r.step('walk');
    expect(last.stage).toBe(stage);
    const seen = new Set<number>();
    let end = last;
    let peak = 0;
    for (let i = 0; i < 3000 && end.view; i++) {
      end = r.step('stop');
      if (end.view) seen.add(end.view.localMotionIndex);
      if (end.view?.localMotionIndex === 0) expect(end.view.turnDir).toBe(0);
      if (end.stage === 'return') peak = Math.max(peak, end.lift);
    }
    expect([end.view, end.lift]).toEqual([null, 0]);
    const cancelled = stage === 'rise' || stage === 'turn';
    expect(seen.has(10)).toBe(!cancelled);
    if (stage === 'turn') expect([...seen]).toEqual([0]);
    if (!cancelled) expect(peak * 1024).toBeGreaterThan(150);
    for (const i of seen) expect([0, ...SIDE]).toContain(i);
  });

  it('對照表的索引與契約 §3.2 相同', () => {
    const L = LOCAL_MOTION_INDEX_MAP;
    expect([L.jump_prep, L.turn_to_side, L.side_crouch, L.side_stand, L.side_walk, L.turn_to_front]).toEqual([2, ...SIDE]);
  });
});
