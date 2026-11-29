/**
 * 確定性 PRNG：純 ES2022 UTF-8 編碼 + FNV-1a 32-bit + mulberry32-v1
 * （Master PRD v2.1.29 §0、§5.1、§8.A.1、§11.1；S1-03 設計 §4.2）。
 *
 * 零平台全域依賴，跨 Node / Browser / React Native 位元層級一致。
 */
import type { RandomGenerator } from '@shinuan/contracts';
import { GeneticsError } from '../domain/genetics-types';

const FNV1A_32_OFFSET_BASIS = 0x811c9dc5;
const FNV1A_32_PRIME = 0x01000193;
const REPLACEMENT_CHARACTER = 0xfffd;

/**
 * 依 UTF-8 / WHATWG Encoding 規範將 JS UTF-16 字串轉為位元組序列；
 * 孤立代理碼位（lone surrogate）替換為 U+FFFD。
 */
export function encodeUtf8(input: string): Uint8Array {
  const bytes: number[] = [];
  const length = input.length;
  for (let i = 0; i < length; i += 1) {
    let codePoint = input.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff) {
      const low = i + 1 < length ? input.charCodeAt(i + 1) : -1;
      if (low >= 0xdc00 && low <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (low - 0xdc00);
        i += 1;
      } else {
        codePoint = REPLACEMENT_CHARACTER;
      }
    } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
      codePoint = REPLACEMENT_CHARACTER;
    }

    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return Uint8Array.from(bytes);
}

/** FNV-1a 32-bit 字串雜湊（以 UTF-8 位元組計算），回傳 32-bit 無號整數。 */
export function fnv1a32(seed: string): number {
  const bytes = encodeUtf8(seed);
  let hash = FNV1A_32_OFFSET_BASIS;
  for (let i = 0; i < bytes.length; i += 1) {
    hash ^= bytes[i]!;
    hash = Math.imul(hash, FNV1A_32_PRIME);
  }
  return hash >>> 0;
}

/** mulberry32-v1：輸入 32-bit 無號整數種子，回傳 `[0, 1)` 之確定性 RandomGenerator。 */
export function createMulberry32(seedUint32: number): RandomGenerator {
  let state = seedUint32 >>> 0;
  return {
    next(): number {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** 以 FNV-1a 32-bit 雜湊 seed 後建立 mulberry32-v1 實例。 */
export function createSeededRandom(seed: string): RandomGenerator {
  if (typeof seed !== 'string' || seed.length === 0) {
    throw new GeneticsError('INVALID_SEED', 'seed must be a non-empty string.');
  }
  return createMulberry32(fnv1a32(seed));
}

/**
 * 取下一個亂數並檢查其落於 `[0, 1)`（S1-03 設計 §4.1 第 6 點）；
 * 外部注入之 rng 回傳 NaN、負數或 >= 1 時 fail-closed 拋出 `INVALID_RANDOM_VALUE`。
 */
export function nextRandom(rng: RandomGenerator): number {
  const value: unknown = rng.next();
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value >= 1) {
    throw new GeneticsError('INVALID_RANDOM_VALUE', `rng.next() must return a finite number in [0, 1) but got ${String(value)}.`);
  }
  return value;
}
