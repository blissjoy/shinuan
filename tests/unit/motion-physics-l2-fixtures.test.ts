// #324 ART-06-C 批 2｜@shinuan/motion-physics L2 fixture 對照測試（D-263-19、D-263-43；契約 §6.3）。
// 既有 15 檔由 PR-1 的 Kotlin 產生器（DesktopBehaviorEngineL2FixtureGeneratorTest.kt）在 3e2d6fb 實跑產生並凍結；該產生器已依
// D-263-52 P-5 刪除，可於 3e19dc1 重現（no-dock-floor.json 為手算，見其 provenance）。seed-*.json 4 檔（#324 PR-2 批 4，D-263-52 P-3）由 TS stepMotion 搭配
// createSeededRandom(seed) 產生，provenance.source = "ts-motion-physics"；含 seed 者以種子驅動、不含 rngSequence。離散欄位逐值相等；連續值容差取 fixture 之 tolerance.normalizedPosition（1e-6），不得放寬。
// #291 加入加減速與轉身停頓後，walk-edge-bounce、run-reverse、resize-standing-walk、seed-walk、seed-run-reverse、seed-mixed 改由 TS stepMotion 重算（見各檔 provenance），其餘 13 檔不變。
// platform-moved-walking 為 #380 新增：走路途中平台換位置，由 TS stepMotion 產生。
// side-walk-*.json 5 檔為 #292 B3-a 新增：側走時序，由 TS stepMotion 產生；input.sideWalk 省略即未啟用，frame.side 只在側走中出現。
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSeededRandom } from '../../packages/game-core/src/engine/prng';
import {
  createMotionState,
  queryAffordances,
  stepMotion,
  type MotionEvent,
  type MotionIntent,
  type MotionState,
  type MotionWorld,
  type PointerInput,
  type SideFrame,
} from '../../packages/motion-physics/src/index';

interface FixtureStep {
  atMs: number;
  dtMs: number;
  input: { intent: MotionIntent; pointer?: PointerInput; world?: MotionWorld; sideWalk?: boolean };
  expect: {
    frame: {
      phase: string;
      centerXNorm: number;
      footYNorm: number;
      facing: 1 | -1;
      platformId: string | null;
      velocityYNormPerSec: number;
      side?: SideFrame;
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
  seed?: string | null;
  rngSequence?: number[];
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
  'platform-moved-walking',
  'resize-falling',
  'resize-jump-air',
  'resize-jump-prep',
  'resize-standing-walk',
  'resize-platform-gone',
  'resize-dragging',
  'narrow-tile-affordances',
  'no-dock-floor',
  'side-walk-enter',
  'side-walk-bounce',
  'side-walk-stop',
  'side-walk-stop-reverse',
  'side-walk-interrupt',
];

function load(file: string): L2Fixture {
  return JSON.parse(readFileSync(join(FIXTURE_DIR, file), 'utf8')) as L2Fixture;
}

describe('@shinuan/motion-physics L2 fixtures（Kotlin 對照）', () => {
  it('涵蓋全部必要情境', () => {
    const names = files.map((f) => f.replace(/\.json$/, ''));
    for (const r of REQUIRED) expect(names).toContain(r);
  });

  it('種子案例 4 檔齊備且來源標示為 ts-motion-physics', () => {
    const seeded = files.filter((f) => f.startsWith('seed-'));
    expect(seeded).toEqual(['seed-jump-choose.json', 'seed-mixed.json', 'seed-run-reverse.json', 'seed-walk.json']);
    for (const f of seeded) {
      const fx = load(f) as L2Fixture & { provenance: { source: string } };
      expect(typeof fx.seed).toBe('string');
      expect(fx.provenance.source).toBe('ts-motion-physics');
    }
    expect(files.length).toBe(25);
  });

  for (const file of files) {
    it(file, () => {
      const fx = load(file);
      expect(fx.schemaVersion).toBe(1);
      expect(fx.layer).toBe('L2');
      const tol = fx.tolerance.normalizedPosition;
      expect(tol).toBe(1e-6);

      let draws = 0;
      const seq = fx.rngSequence ?? [];
      const seeded = typeof fx.seed === 'string' ? createSeededRandom(fx.seed) : null;
      if (seeded === null) expect(fx.rngSequence).toBeDefined();
      else expect(fx.rngSequence).toBeUndefined();
      const rng = {
        next(): number {
          if (seeded !== null) {
            draws++;
            return seeded.next();
          }
          if (draws >= seq.length) throw new Error(`${fx.name}: rngSequence 已用盡（第 ${draws + 1} 次抽取）`);
          return seq[draws++] as number;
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
          ...(step.input.sideWalk !== undefined ? { sideWalk: step.input.sideWalk } : {}),
          rng,
        });
        state = r.state;
        const f = r.output.frame;
        const e = step.expect.frame;
        expect({ where, phase: f.phase, facing: f.facing, platformId: f.platformId, sideStage: f.side?.stage }).toEqual({
          where,
          phase: e.phase,
          facing: e.facing,
          platformId: e.platformId,
          sideStage: e.side?.stage,
        });
        dev(f.centerXNorm, e.centerXNorm, `${where} centerXNorm`);
        dev(f.footYNorm, e.footYNorm, `${where} footYNorm`);
        dev(f.velocityYNormPerSec, e.velocityYNormPerSec, `${where} velocityYNormPerSec`);
        if (f.side !== undefined && e.side !== undefined) {
          dev(f.side.elapsedMs, e.side.elapsedMs, `${where} side.elapsedMs`);
          dev(f.side.speedCatsPerSec, e.side.speedCatsPerSec, `${where} side.speedCatsPerSec`);
        }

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
      if (seeded === null) expect(draws).toBe(seq.length);
      else expect(draws).toBe(fx.steps[fx.steps.length - 1]?.expect.rngDraws);
      // 每案最大偏差（回報用）
      console.log(`[L2] ${fx.name}: steps=${fx.steps.length} maxDeviation=${maxDev.toExponential(3)}`);
    });
  }
});
