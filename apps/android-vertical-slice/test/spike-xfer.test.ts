import { describe, expect, it } from 'vitest';
import {
  CHECKSUM_STRIDE,
  XFER_BLOCK,
  XFER_BYTES,
  checksum,
  expectedByte,
  fillBuffer,
  formatXferLine,
  median,
  runSpikeXfer,
  verifySampled,
  type XferNative,
} from '../src/spike/spike-xfer';
import { parseDeepLink } from '../src/debug/deeplink';

/** 以純 TS 模擬原生端（公式與 SpikeXferModule.kt 一致）。 */
function fakeNative(opts: { corruptJ2n?: boolean } = {}): XferNative & { n2jSeeds: number[]; j2nSums: number[] } {
  const n2jSeeds: number[] = [];
  const j2nSums: number[] = [];
  return {
    n2jSeeds,
    j2nSums,
    nativeToJs(seed) {
      n2jSeeds.push(seed);
      const buf = new ArrayBuffer(XFER_BYTES);
      fillBuffer(new Uint8Array(buf), seed);
      return buf;
    },
    jsToNative(buffer) {
      const v = new Uint8Array(buffer);
      let sum = 0;
      for (let i = 0; i < v.length; i += CHECKSUM_STRIDE) sum += v[i]!;
      const r = sum + v.length + (opts.corruptJ2n ? 1 : 0);
      j2nSums.push(r);
      return r;
    },
  };
}

describe('spike-xfer 純邏輯', () => {
  it('expectedByte 為每 4096 區塊遞增、同 seed 決定內容', () => {
    expect(expectedByte(1, 0)).toBe(131 & 0xff);
    expect(expectedByte(1, 1)).toBe((131 + 13) & 0xff);
    expect(expectedByte(1, XFER_BLOCK)).toBe((131 + 1) & 0xff);
    expect(expectedByte(2, 5)).not.toBe(expectedByte(1, 5));
  });

  it('不同 seed 的緩衝內容不同，checksum 不同', () => {
    const a = new Uint8Array(XFER_BYTES);
    const b = new Uint8Array(XFER_BYTES);
    fillBuffer(a, 1);
    fillBuffer(b, 2);
    expect(checksum(a)).not.toBe(checksum(b));
    expect(verifySampled(a.buffer, 1)).toBe(true);
    expect(verifySampled(a.buffer, 2)).toBe(false);
    expect(verifySampled(new ArrayBuffer(8), 1)).toBe(false);
  });

  it('median 奇偶數', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it('formatXferLine 欄位與長度', () => {
    const line = formatXferLine('T', 'n2j', 12.345, [1, 2, 3], true);
    expect(line).toBe('SPIKE_XFER|impl=T|dir=n2j|cold=12.35|runs=3|median=2.00|max=3.00|ok=true');
    expect(line.length).toBeLessThanOrEqual(3000);
  });

  it('runSpikeXfer：兩行輸出、runs 至少 10、每次 seed 不同、ok=true', () => {
    const native = fakeNative();
    let t = 0;
    const emitted: string[] = [];
    const r = runSpikeXfer('T', 3, { native, now: () => (t += 1), emit: (l) => emitted.push(l) });
    expect(r.ok).toBe(true);
    expect(emitted).toHaveLength(2);
    expect(emitted[0]).toMatch(/^SPIKE_XFER\|impl=T\|dir=n2j\|cold=1\.00\|runs=10\|median=1\.00\|max=1\.00\|ok=true$/);
    expect(emitted[1]).toMatch(/^SPIKE_XFER\|impl=T\|dir=j2n\|.*\|runs=10\|.*\|ok=true$/);
    expect(new Set(native.n2jSeeds).size).toBe(native.n2jSeeds.length);
    expect(new Set(native.j2nSums).size).toBe(native.j2nSums.length);
    expect(native.n2jSeeds).toHaveLength(11); // 1 冷 + 10 暖
  });

  it('檢查碼不符時 ok=false', () => {
    const r = runSpikeXfer('T', 10, { native: fakeNative({ corruptJ2n: true }), now: () => 0, emit: () => {} });
    expect(r.ok).toBe(false);
    expect(r.lines[1]).toContain('ok=false');
  });

  it('deep link 解析 spike-xfer，且帶 impl 參數', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=spike-xfer&impl=T')).toEqual({ cmd: 'spike-xfer', params: { impl: 'T' } });
  });
});
