// #324 PR-2 批 2（D-263-52 P-1、P-4）：mulberry32 向量檔與 game-core PRNG 完全相等。
// Kotlin 端 MotionRandomVectorTest 以同一份向量比對 createSeededMotionRandom／fnv1a32。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMulberry32, createSeededRandom, fnv1a32 } from '../../packages/game-core/src/engine/prng';

interface VectorCase {
  seed: string;
  fnv1a32: number;
  uint32: number[];
  doubles: number[];
}

const PATH = join(__dirname, '..', 'fixtures', 'behavior-layer', 'prng', 'mulberry32-vectors.json');
const fx = JSON.parse(readFileSync(PATH, 'utf8')) as { schemaVersion: number; algorithm: string; cases: VectorCase[] };

describe('mulberry32 向量', () => {
  it('檔頭與案例數', () => {
    expect(fx.schemaVersion).toBe(1);
    expect(fx.algorithm).toBe('mulberry32-v1');
    expect(fx.cases.map((c) => c.seed)).toEqual(['', 'fixture-seed-001', 'overlay:L2:0', 'l2-seed-run']);
  });

  for (const c of fx.cases) {
    it(`seed=${JSON.stringify(c.seed)}`, () => {
      expect(fnv1a32(c.seed)).toBe(c.fnv1a32);
      expect(c.uint32).toHaveLength(16);
      expect(c.doubles).toHaveLength(16);
      const rng = createMulberry32(c.fnv1a32);
      const seeded = c.seed.length > 0 ? createSeededRandom(c.seed) : null;
      for (let i = 0; i < 16; i++) {
        const v = rng.next();
        expect(v, `doubles[${i}]`).toBe(c.doubles[i]);
        expect(c.uint32[i], `uint32[${i}]`).toBe(v * 4294967296);
        if (seeded !== null) expect(seeded.next(), `seeded[${i}]`).toBe(v);
      }
    });
  }
});
