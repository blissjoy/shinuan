/** #292 B4-A：側走播放規則。逐步數值與 Kotlin 版共用同一份 fixture。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMotionState, stepMotion, type MotionIntent, type MotionState, type SideStage } from '../../motion-physics/src/index';
import {
  LOCAL_MOTION_INDEX_MAP,
  SIDE_WALK_STAGES,
  SideWalkPlayback,
  sideWalkSpeedOf,
  type SideWalkInput,
  type SideWalkStage,
  type SideWalkView,
} from '../src/index';

type Num = number | 'NaN' | 'Infinity' | '-Infinity';
interface Step extends SideWalkInput {
  view: SideWalkView | null;
}
const load = (name: string) => JSON.parse(readFileSync(join(__dirname, `../../../tests/fixtures/behavior-layer/l3/${name}.json`), 'utf8'));
const fx = load('side-walk') as {
  tolerance: number;
  speeds: { speedCatsPerSec: Num; widthRatio: Num; value: number }[];
  cases: { name: string; steps: Step[] }[];
};

/** 型別檢查：L2 階段名稱與播放端不同時，這兩行無法編譯。 */
const fromL2 = (s: SideStage): SideWalkStage => s;
const toL2 = (s: SideWalkStage): SideStage => s;

describe('與共用 fixture 相同', () => {
  it.each(fx.speeds)('播放速度：$speedCatsPerSec 貓寬／秒、寬度比 $widthRatio', (s) => {
    expect(Math.abs(sideWalkSpeedOf(Number(s.speedCatsPerSec), Number(s.widthRatio)) - s.value)).toBeLessThanOrEqual(fx.tolerance);
  });

  it.each(fx.cases)('$name', (c) => {
    const playback = new SideWalkPlayback();
    c.steps.forEach(({ view, ...input }, i) => {
      const out = playback.update(input);
      const where = `第 ${i} 步`;
      if (view === null || out === null) return expect(out, where).toBe(view);
      expect([out.localMotionIndex, out.turnDir], where).toEqual([view.localMotionIndex, view.turnDir]);
      expect(Math.abs(out.sideWalkSpeed - view.sideWalkSpeed), where).toBeLessThanOrEqual(fx.tolerance);
    });
  });
});

describe('重置', () => {
  it('reset 忘記上一階段', () => {
    const p = new SideWalkPlayback();
    const at = (stage: SideWalkStage) => p.update({ side: { stage, elapsedMs: 0, speedCatsPerSec: 0 }, facing: 1, widthRatio: 0.8 });
    at('turn');
    p.reset();
    expect(at('return')?.localMotionIndex).toBe(10);
    p.reset();
    expect(p.update({ side: null, facing: 1, widthRatio: 0.8 })).toBeNull();
  });
});

describe('接上 L2', () => {
  const world = {
    screen: { widthPx: 1000, heightPx: 2000, catWidthPx: 100 },
    platforms: [{ id: 'dock', kind: 'DOCK' as const, x1Norm: 0, x2Norm: 1, yNorm: 0.9, enabled: true }],
  };
  const PACES: [string, readonly number[]][] = [['1 ms', [1]], ['16 ms', [16]], ['33 ms', [33]], ['混合', [1, 16, 33, 7, 50]]];
  const SIDE = [6, 8, 9, 10];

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
      const view = playback.update({ side: side ?? null, facing, widthRatio: 0.8 });
      return { view, dtMs, facing, moved: centerXNorm - before, stage: side?.stage, elapsedMs: side?.elapsedMs, edge: r.output.events.filter((e) => e.type === 'WalkReachedEdge').length };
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

  it.each(PACES)('間隔 %s：起步 600 ms、折返 900 ms，只有走動時有位移', (_, pace) => {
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
        expect(time - f.elapsedMs! - edgeAt).toBeCloseTo(900, 6);
        expect(f.view!.turnDir).toBe(-1);
        break;
      }
    }
    expect(walkAt).toBeCloseTo(600, 6);
    expect(order).toEqual([6, 8, 9, 10, 6, 9]);
    expect(edges).toBe(1);
  });

  /** 各階段開始時間與長度：進場，以及折返（以 return 起算）。 */
  const STAGES = [['turn', 0, 450], ['settle', 450, 150], ['stride', 600, 450]] as const;
  const every = PACES.flatMap(([name, pace]) => STAGES.map(([stage, at, ms]) => [name, stage, at, ms, pace] as const));

  it.each(every)('間隔 %s，%s 中立即中斷：不再前進，不留在側面', (_, stage, at, ms, pace) => {
    for (const into of [ms * 0.1, ms * 0.4, ms * 0.6]) {
      const r = rig(0.3, pace);
      let last = r.step('walk');
      for (let time = last.dtMs; time < at + into; time += last.dtMs) last = r.step('walk');
      if (into === ms * 0.4) expect(last.stage).toBe(stage);
      for (let t = 0; t < 200; ) {
        const f = r.step('hold');
        t += f.dtMs;
        expect([f.view, f.moved]).toEqual([null, 0]);
      }
    }
  });

  it.each(every)('間隔 %s，%s 中換動作：只有轉身完成後才播 10', (_, stage, at, ms, pace) => {
    const r = rig(0.3, pace);
    let last = r.step('walk');
    for (let time = last.dtMs; time < at + ms * 0.4; time += last.dtMs) last = r.step('walk');
    expect(last.stage).toBe(stage);
    const seen = new Set<number>();
    let end = last;
    for (let i = 0; i < 3000 && end.view; i++) {
      end = r.step('stop');
      if (end.view) seen.add(end.view.localMotionIndex);
      if (end.view?.localMotionIndex === 0) expect(end.view.turnDir).toBe(0);
    }
    expect(end.view).toBeNull();
    expect(seen.has(10)).toBe(stage !== 'turn');
    if (stage === 'turn') expect([...seen]).toEqual([0]);
    for (const i of seen) expect([0, ...SIDE]).toContain(i);
  });

  it('對照表的索引與契約 §3.2 相同', () => {
    const L = LOCAL_MOTION_INDEX_MAP;
    expect([L.turn_to_side, L.side_stand, L.side_walk, L.turn_to_front]).toEqual(SIDE);
  });
});
