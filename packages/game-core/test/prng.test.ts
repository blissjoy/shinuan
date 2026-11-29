import { describe, expect, it } from 'vitest';
import {
  GeneticsError,
  createMulberry32,
  createSeededRandom,
  encodeUtf8,
  fnv1a32,
  nextRandom,
} from '../src/index';

// 註：本檔位於 packages/game-core/ 內，受純淨度守門約束，故 UTF-8 以固定位元組向量驗證；
// 與執行環境原生編碼器之逐位元組交叉驗證置於 tests/unit/tc-01-genetics-determinism.test.ts。

describe('encodeUtf8（純 ES2022 UTF-8 編碼）', () => {
  it.each([
    ['', []],
    ['a', [0x61]],
    ['foobar', [0x66, 0x6f, 0x6f, 0x62, 0x61, 0x72]],
    ['é', [0xc3, 0xa9]],
    ['拾暖', [0xe6, 0x8b, 0xbe, 0xe6, 0x9a, 0x96]],
    ['😺', [0xf0, 0x9f, 0x98, 0xba]],
    ['a\uD800b', [0x61, 0xef, 0xbf, 0xbd, 0x62]],
    ['\uDC00', [0xef, 0xbf, 0xbd]],
    ['\uD83D', [0xef, 0xbf, 0xbd]],
    ['􏿿', [0xf4, 0x8f, 0xbf, 0xbf]],
    ['߿ࠀ￿', [0xdf, 0xbf, 0xe0, 0xa0, 0x80, 0xef, 0xbf, 0xbf]],
  ] as const)('encodes %j', (input, expected) => {
    expect(Array.from(encodeUtf8(input))).toEqual(expected);
  });
});

describe('fnv1a32（FNV-1a 32-bit 標準向量）', () => {
  it('matches published test vectors', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(fnv1a32('foobar')).toBe(0xbf9cf968);
  });

  it('returns an unsigned 32-bit integer', () => {
    for (const s of ['test-seed-001', 'test-seed-002', '拾暖伴伴', '😺']) {
      const h = fnv1a32(s);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(0xffffffff);
    }
  });

  it('distinguishes test-seed-001 and test-seed-002', () => {
    expect(fnv1a32('test-seed-001')).not.toBe(fnv1a32('test-seed-002'));
  });
});

describe('mulberry32-v1', () => {
  it('is deterministic for the same seed', () => {
    const a = createMulberry32(123456789);
    const b = createMulberry32(123456789);
    for (let i = 0; i < 1000; i += 1) expect(a.next()).toBe(b.next());
  });

  it('createSeededRandom equals createMulberry32(fnv1a32(seed))', () => {
    const a = createSeededRandom('test-seed-001');
    const b = createMulberry32(fnv1a32('test-seed-001'));
    for (let i = 0; i < 100; i += 1) expect(a.next()).toBe(b.next());
  });

  it('always returns values in [0, 1) across many seeds', () => {
    for (const seed of [0, 1, 0x7fffffff, 0x80000000, 0xffffffff, 0x6d2b79f5]) {
      const rng = createMulberry32(seed);
      for (let i = 0; i < 20000; i += 1) {
        const v = rng.next();
        expect(v >= 0 && v < 1).toBe(true);
      }
    }
  });

  it('normalizes seeds with >>> 0 (negative and > 2^32 inputs wrap)', () => {
    const a = createMulberry32(-1);
    const b = createMulberry32(0xffffffff);
    expect(a.next()).toBe(b.next());
  });

  it('maximum possible output (2^32 - 1) / 2^32 is strictly below 1', () => {
    expect(0xffffffff / 4294967296).toBeLessThan(1);
  });

  it('createSeededRandom rejects empty / non-string seeds', () => {
    expect(() => createSeededRandom('')).toThrow(GeneticsError);
    expect(() => createSeededRandom(42 as unknown as string)).toThrow(GeneticsError);
  });
});

describe('nextRandom（亂數越界 fail-closed）', () => {
  const fixed = (v: unknown) => ({ next: () => v as number });

  it.each([Number.NaN, -0.1, 1, 1.5, Number.POSITIVE_INFINITY, '0.5', undefined])('rejects %s', (v) => {
    try {
      nextRandom(fixed(v));
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(GeneticsError);
      expect((error as GeneticsError).code).toBe('INVALID_RANDOM_VALUE');
    }
  });

  it.each([0, 0.5, 0.9999999999])('accepts %s', (v) => {
    expect(nextRandom(fixed(v))).toBe(v);
  });
});
