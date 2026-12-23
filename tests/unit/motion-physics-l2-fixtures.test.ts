// #324 ART-06-C 批 2｜@shinuan/motion-physics L2 fixture 對照測試（D-263-19、D-263-43；契約 §6.3）。
// fixture 由 apps/android-vertical-slice/test/DesktopBehaviorEngineL2FixtureGeneratorTest.kt 實跑 Kotlin 產生
// （no-dock-floor.json 為手算，見其 provenance）。離散欄位逐值相等；連續值容差取 fixture 之 tolerance.normalizedPosition（1e-6），不得放寬。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createMotionState,
  queryAffordances,
  stepMotion,
  type MotionEvent,
  type MotionIntent,
  type MotionState,
  type MotionWorld,
  type PointerInput,
} from '../../packages/motion-physics/src/index';

interface FixtureStep {
  atMs: number;
  dtMs: number;
  input: { intent: MotionIntent; pointer?: PointerInput; world?: MotionWorld };
  expect: {
    frame: {
      phase: string;
      centerXNorm: number;
      footYNorm: number;
      facing: 1 | -1;
      platformId: string | null;
      velocityYNormPerSec: number;
    };
    events: Array<Record<string, unknown>>;
    rngDraws: number;
    affordances: { canWalk: boolean; canJump: boolean; onPlatform: boolean };
  };
}

interface L2Fixture {
  schemaVersion: number;
  layer: string;
  name: string;
  rngSequence: number[];
  initial: { centerXNorm: number; footYNorm: number; world: MotionWorld };
  steps: FixtureStep[];
  tolerance: { normalizedPosition: number };
}

const FIXTURE_DIR = join(__dirname, '..', 'fixtures', 'behavior-layer', 'l2');
const files = readdirSync(FIXTURE_DIR)
  .filter((f) => f.endsWith('.json'))
  .sort();

// design.md §6.1 必要情境（每案至少由一個 fixture 涵蓋）
const REQUIRED = [
  'walk-edge-bounce',
  'run-reverse',
  'jump-up',
  'jump-through-ignores-intents',
  'initial-fall-offside',
  'drag-drop',
  'platform-lost',
  'resize-falling',
  'resize-jump-air',
  'resize-jump-prep',
  'resize-standing-walk',
  'resize-platform-gone',
  'resize-dragging',
  'narrow-tile-affordances',
  'no-dock-floor',
];

function load(file: string): L2Fixture {
  return JSON.parse(readFileSync(join(FIXTURE_DIR, file), 'utf8')) as L2Fixture;
}

describe('@shinuan/motion-physics L2 fixtures（Kotlin 對照）', () => {
  it('涵蓋全部必要情境', () => {
    const names = files.map((f) => f.replace(/\.json$/, ''));
    for (const r of REQUIRED) expect(names).toContain(r);
  });

  for (const file of files) {
    it(file, () => {
      const fx = load(file);
      expect(fx.schemaVersion).toBe(1);
      expect(fx.layer).toBe('L2');
      const tol = fx.tolerance.normalizedPosition;
      expect(tol).toBe(1e-6);

      let draws = 0;
      const rng = {
        next(): number {
          if (draws >= fx.rngSequence.length) throw new Error(`${fx.name}: rngSequence 已用盡（第 ${draws + 1} 次抽取）`);
          return fx.rngSequence[draws++] as number;
        },
      };

      let world: MotionWorld = fx.initial.world;
      let state: MotionState = createMotionState(fx.initial.centerXNorm, fx.initial.footYNorm);
      let maxDev = 0;
      const dev = (actual: number, expected: number, where: string): void => {
        const d = Math.abs(actual - expected);
        if (d > maxDev) maxDev = d;
        if (!(d <= tol)) throw new Error(`${fx.name} ${where}: actual=${actual} expected=${expected} |Δ|=${d} > ${tol}`);
      };

      for (const step of fx.steps) {
        if (step.input.world !== undefined) world = step.input.world;
        const where = `atMs=${step.atMs}`;
        const r = stepMotion(state, {
          world,
          dtMs: step.dtMs,
          intent: step.input.intent,
          ...(step.input.pointer !== undefined ? { pointer: step.input.pointer } : {}),
          rng,
        });
        state = r.state;
        const f = r.output.frame;
        const e = step.expect.frame;
        expect({ where, phase: f.phase, facing: f.facing, platformId: f.platformId }).toEqual({
          where,
          phase: e.phase,
          facing: e.facing,
          platformId: e.platformId,
        });
        dev(f.centerXNorm, e.centerXNorm, `${where} centerXNorm`);
        dev(f.footYNorm, e.footYNorm, `${where} footYNorm`);
        dev(f.velocityYNormPerSec, e.velocityYNormPerSec, `${where} velocityYNormPerSec`);

        const actualEvents = r.output.events as ReadonlyArray<MotionEvent>;
        expect({ where, types: actualEvents.map((x) => x.type) }).toEqual({
          where,
          types: step.expect.events.map((x) => x['type']),
        });
        actualEvents.forEach((ev, i) => {
          const exp = step.expect.events[i] as Record<string, unknown>;
          const { dropHeightRatio: expDrop, ...expRest } = exp;
          const { dropHeightRatio: actDrop, ...actRest } = ev as unknown as Record<string, unknown>;
          expect({ where, ...actRest }).toEqual({ where, ...expRest });
          if (expDrop !== undefined) dev(actDrop as number, expDrop as number, `${where} ${ev.type}.dropHeightRatio`);
        });

        expect({ where, rngDraws: draws }).toEqual({ where, rngDraws: step.expect.rngDraws });
        expect({ where, ...queryAffordances(state, world) }).toEqual({ where, ...step.expect.affordances });
      }
      expect(draws).toBe(fx.rngSequence.length);
      // 每案最大偏差（回報用）
      console.log(`[L2] ${fx.name}: steps=${fx.steps.length} maxDeviation=${maxDev.toExponential(3)}`);
    });
  }
});
