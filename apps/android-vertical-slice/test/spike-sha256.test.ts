import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/spike/sha256';

describe('spike sha256Hex（與 node:crypto 對照）', () => {
  it('空、短、邊界長度與大塊資料皆一致', () => {
    for (const len of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100000]) {
      const b = new Uint8Array(len);
      for (let i = 0; i < len; i++) b[i] = (i * 31 + 7) & 0xff;
      expect(sha256Hex(b)).toBe(createHash('sha256').update(b).digest('hex'));
    }
  });
});
