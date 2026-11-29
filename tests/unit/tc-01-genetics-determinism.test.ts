/**
 * TC-01：基因確定性與 Golden Test（Master PRD v2.1.29 §8.E.2 第 1 點；S1-03 設計 §4.5）。
 *
 * 1. 固定 seed "test-seed-001" 連續生成 10 次結果 100% 一致。
 * 2. "test-seed-001" 與 "test-seed-002" 之 FNV-1a 雜湊與 PRNG 抽取序列確實不同（不要求外觀相異）。
 * 3. 步驟 5 小怪癖抽取之有無不影響步驟 1～4 外觀輸出。
 * 4. 比對 Golden Fixture `tests/fixtures/genetics-golden-v1.json`。
 * 5. 純 ES2022 UTF-8 編碼器與 Node 原生 TextEncoder 逐位元組交叉驗證（設計 §4.2 第 1 點）。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BreedId, RandomGenerator, ValidatedGameConfig } from '../../packages/contracts/src/index';
import { loadGameConfig } from '../../packages/config-loader/src/index';
import {
  GENETICS_VERSION,
  PRNG_ALGORITHM_VERSION,
  createMulberry32,
  createSeededRandom,
  encodeUtf8,
  fnv1a32,
  generateCatGenetics,
} from '../../packages/game-core/src/index';

const CONTENT_DIR = fileURLToPath(new URL('../../content', import.meta.url));
const FIXTURE_PATH = fileURLToPath(new URL('../fixtures/genetics-golden-v1.json', import.meta.url));

interface GoldenCase {
  readonly id: string;
  readonly input: { readonly fatherBreed: BreedId; readonly motherBreed: BreedId; readonly seed: string };
  readonly seedUint32: number;
  readonly seedUint32Hex: string;
  readonly firstFivePrng: readonly number[];
  readonly prngDrawCount: number;
  readonly expectedGenetics: unknown;
  readonly expectedBasePersonality: unknown;
  readonly expectedQuirks: unknown;
  readonly expectedTrace: unknown;
}

interface GoldenFixture {
  readonly fixture: string;
  /** 演算法凍結基線 PRD 版本（非現行 PRD 版本；PR #53 Review NB-03）。 */
  readonly algorithmBaselinePrdVersion: string;
  readonly prngAlgorithmVersion: string;
  readonly geneticsVersion: string;
  readonly rulesVersion: string;
  readonly cases: readonly GoldenCase[];
}

const fixture = JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as GoldenFixture;

let config: ValidatedGameConfig;

beforeAll(async () => {
  const loaded = await loadGameConfig({ contentDir: CONTENT_DIR });
  if (!loaded.ok) throw new Error(`content config failed validation: ${JSON.stringify(loaded.errors)}`);
  config = loaded.config;
});

/** 獨立參考實作：Node 原生 TextEncoder + BigInt 運算之 FNV-1a 32-bit（不經 game-core）。 */
function referenceFnv1a32(input: string): number {
  let hash = 0x811c9dc5n;
  for (const byte of new TextEncoder().encode(input)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x01000193n) & 0xffffffffn;
  }
  return Number(hash);
}

function countingRng(inner: RandomGenerator): { readonly rng: RandomGenerator; readonly count: () => number } {
  let n = 0;
  return {
    rng: {
      next() {
        n += 1;
        return inner.next();
      },
    },
    count: () => n,
  };
}

describe('TC-01 (1)：test-seed-001 連續 10 次確定性', () => {
  it('produces identical results 10 times with fixed version identifiers', () => {
    const input = { fatherBreed: 'domestic', motherBreed: 'ragdoll', seed: 'test-seed-001' } as const;
    const first = generateCatGenetics(config, input);
    expect(first.genetics.prngAlgorithmVersion).toBe('mulberry32-v1');
    expect(first.genetics.geneticsVersion).toBe('1.0.0');
    expect(first.genetics.rulesVersion).toBe('v1');
    const serialized = JSON.stringify(first);
    for (let i = 0; i < 10; i += 1) {
      const again = generateCatGenetics(config, input);
      expect(again).toStrictEqual(first);
      expect(JSON.stringify(again)).toBe(serialized);
    }
  });
});

describe('TC-01 (2)：不同 seed 之 PRNG 序列相異', () => {
  it('test-seed-001 and test-seed-002 have different FNV-1a hashes and PRNG sequences', () => {
    expect(fnv1a32('test-seed-001')).not.toBe(fnv1a32('test-seed-002'));
    const a = createSeededRandom('test-seed-001');
    const b = createSeededRandom('test-seed-002');
    const seqA = Array.from({ length: 10 }, () => a.next());
    const seqB = Array.from({ length: 10 }, () => b.next());
    expect(seqA).not.toEqual(seqB);
    for (let i = 0; i < 10; i += 1) expect(seqA[i]).not.toBe(seqB[i]);
  });
});

describe('TC-01 (3)：步驟 5 隔離性', () => {
  const pairs: readonly (readonly [BreedId, BreedId])[] = [
    ['domestic', 'ragdoll'],
    ['ragdoll', 'domestic'],
    ['ragdoll', 'ragdoll'],
    ['munchkin', 'maine_coon'],
    ['munchkin', 'munchkin'],
    ['exotic', 'domestic'],
    ['exotic', 'exotic'],
    ['munchkin', 'exotic'],
    ['ragdoll', 'british_shorthair'],
    ['domestic', 'domestic'],
  ];

  it('genetics (7 layers + colorParams) are identical with and without quirk drawing', () => {
    for (const [fatherBreed, motherBreed] of pairs) {
      for (let i = 1; i <= 50; i += 1) {
        const seed = `tc01-isolation-${String(i).padStart(3, '0')}`;
        const withQuirks = generateCatGenetics(config, { fatherBreed, motherBreed, seed });
        const withoutQuirks = generateCatGenetics(config, { fatherBreed, motherBreed, seed, includeQuirks: false });
        expect(withoutQuirks.genetics).toStrictEqual(withQuirks.genetics);
        expect(withoutQuirks.basePersonality).toStrictEqual(withQuirks.basePersonality);
        expect(withoutQuirks.trace).toStrictEqual(withQuirks.trace);
        expect(withoutQuirks.quirks).toEqual([]);
      }
    }
  });
});

describe('TC-01 (4)：Golden Fixture genetics-golden-v1.json', () => {
  it('declares version identifiers and at least the 8 representative cases', () => {
    expect(fixture.fixture).toBe('genetics-golden-v1');
    // 演算法凍結基線固定為 v2.1.29（v2.1.31 宣告純品種規則零變更）；不得以含糊之 prdVersion 欄位表示現行 PRD
    expect(fixture.algorithmBaselinePrdVersion).toBe('v2.1.29');
    expect(Object.hasOwn(fixture, 'prdVersion')).toBe(false);
    expect(fixture.prngAlgorithmVersion).toBe(PRNG_ALGORITHM_VERSION);
    expect(fixture.geneticsVersion).toBe(GENETICS_VERSION);
    expect(fixture.rulesVersion).toBe('v1');
    expect(fixture.cases.length).toBeGreaterThanOrEqual(8);
    const has = (f: BreedId, m: BreedId, seed?: string) =>
      fixture.cases.some(
        (c) => c.input.fatherBreed === f && c.input.motherBreed === m && (seed === undefined || c.input.seed === seed),
      );
    expect(has('domestic', 'ragdoll', 'test-seed-001')).toBe(true);
    expect(has('domestic', 'ragdoll', 'test-seed-002')).toBe(true);
    expect(has('ragdoll', 'ragdoll')).toBe(true);
    expect(has('munchkin', 'munchkin')).toBe(true);
    expect(has('exotic', 'exotic')).toBe(true);
    expect(has('munchkin', 'maine_coon')).toBe(true);
    expect(has('exotic', 'domestic')).toBe(true);
    expect(has('munchkin', 'exotic')).toBe(true);
    expect(new Set(fixture.cases.map((c) => c.id)).size).toBe(fixture.cases.length);
  });

  for (const golden of fixture.cases) {
    it(`matches golden case ${golden.id}`, () => {
      const { seed } = golden.input;
      expect(fnv1a32(seed)).toBe(golden.seedUint32);
      expect(referenceFnv1a32(seed)).toBe(golden.seedUint32);
      expect(`0x${golden.seedUint32.toString(16).padStart(8, '0')}`).toBe(golden.seedUint32Hex);

      const prng = createMulberry32(golden.seedUint32);
      expect(Array.from({ length: 5 }, () => prng.next())).toEqual(golden.firstFivePrng);

      const counter = countingRng(createSeededRandom(seed));
      const counted = generateCatGenetics(config, { ...golden.input, rng: counter.rng });
      expect(counter.count()).toBe(golden.prngDrawCount);

      const result = generateCatGenetics(config, golden.input);
      expect(result).toStrictEqual(counted);
      expect(result.genetics).toEqual(golden.expectedGenetics);
      expect(result.basePersonality).toEqual(golden.expectedBasePersonality);
      expect(result.quirks).toEqual(golden.expectedQuirks);
      expect(result.trace).toEqual(golden.expectedTrace);
    });
  }
});

describe('TC-01 (5)：UTF-8 編碼器與 Node TextEncoder 交叉驗證', () => {
  const encoder = new TextEncoder();

  it.each([
    '',
    'test-seed-001',
    'seed_0001',
    '拾暖伴伴 shinuan',
    '貓咪🐱😺🧶',
    'a\uD800b',
    '\uDC00\uD800',
    '\uD83D',
    '􏿿\u0000\u007F\u0080߿ࠀ￿',
  ])('matches TextEncoder for %j', (input) => {
    expect(Array.from(encodeUtf8(input))).toEqual(Array.from(encoder.encode(input)));
    expect(fnv1a32(input)).toBe(referenceFnv1a32(input));
  });

  it('matches TextEncoder for 2,000 deterministic pseudo-random UTF-16 strings (incl. lone surrogates)', () => {
    const rng = createMulberry32(0x5eed);
    for (let i = 0; i < 2000; i += 1) {
      const length = Math.floor(rng.next() * 12);
      let s = '';
      for (let j = 0; j < length; j += 1) {
        const bucket = rng.next();
        const unit =
          bucket < 0.4
            ? Math.floor(rng.next() * 0x80)
            : bucket < 0.6
              ? 0xd800 + Math.floor(rng.next() * 0x800)
              : Math.floor(rng.next() * 0x10000);
        s += String.fromCharCode(unit);
      }
      expect(Array.from(encodeUtf8(s))).toEqual(Array.from(encoder.encode(s)));
      expect(fnv1a32(s)).toBe(referenceFnv1a32(s));
    }
  });
});
