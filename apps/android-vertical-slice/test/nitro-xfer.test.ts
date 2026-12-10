import { describe, expect, it } from 'vitest';
import {
  J2N_SLOTS,
  N2J_ITEMS,
  NITRO_BYTES,
  formatNitroLine,
  median,
  n2jByte,
  runNitroRound,
  runSpikeNitro,
  slotChecksum,
  verifyN2j,
  type NitroLike,
} from '../src/spike-nitro/nitro-xfer';

/** 以純 TS 模擬 Kotlin HybridShinuanNitroSpike（公式一致）。 */
function fakeNative(opts: { corruptJ2n?: boolean } = {}): NitroLike & { calls: string[] } {
  const calls: string[] = [];
  const make = (index: number): ArrayBuffer => {
    const b = new ArrayBuffer(NITRO_BYTES);
    const v = new Uint8Array(b);
    for (let i = 0; i < v.length; i++) v[i] = n2jByte(index, i);
    return b;
  };
  const sum = (slot: number, buf: ArrayBuffer): number => {
    const r = slotChecksum(new Uint8Array(buf), slot);
    return opts.corruptJ2n ? r + 1 : r;
  };
  return {
    calls,
    getBuffer(i) {
      calls.push('getBuffer');
      return make(i);
    },
    async getBufferAsync(i) {
      calls.push('getBufferAsync');
      return make(i);
    },
    sendBuffer(slot, buf) {
      calls.push('sendBuffer');
      return sum(slot, buf);
    },
    async sendBufferAsync(slot, buf) {
      calls.push('sendBufferAsync');
      return sum(slot, buf);
    },
  };
}

function clock() {
  let t = 0;
  return () => (t += 1);
}

describe('nitro-xfer', () => {
  it('median 奇偶數', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBe(0);
  });

  it('verifyN2j 驗證內容與長度', () => {
    const b = new ArrayBuffer(NITRO_BYTES);
    const v = new Uint8Array(b);
    for (let i = 0; i < v.length; i++) v[i] = n2jByte(3, i);
    expect(verifyN2j(b, 3)).toBe(true);
    expect(verifyN2j(b, 4)).toBe(false);
    expect(verifyN2j(new ArrayBuffer(8), 3)).toBe(false);
  });

  it('n2j 同步：每輪 49 件，冷 1 + 暖 runs 輪', async () => {
    const native = fakeNative();
    const r = await runNitroRound('sync', 'n2j', 2, { native, now: clock(), emit: () => {} });
    expect(r.ok).toBe(true);
    expect(r.items).toBe(N2J_ITEMS);
    expect(r.warm).toHaveLength(2);
    expect(native.calls.filter((c) => c === 'getBuffer')).toHaveLength(N2J_ITEMS * 3);
  });

  it('j2n 非同步：每輪 17 槽，使用 sendBufferAsync', async () => {
    const native = fakeNative();
    const r = await runNitroRound('async', 'j2n', 1, { native, now: clock(), emit: () => {} });
    expect(r.ok).toBe(true);
    expect(r.items).toBe(J2N_SLOTS);
    expect(native.calls.filter((c) => c === 'sendBufferAsync')).toHaveLength(J2N_SLOTS * 2);
  });

  it('原生檢查碼不符時 ok=false', async () => {
    const r = await runNitroRound('sync', 'j2n', 1, { native: fakeNative({ corruptJ2n: true }), now: clock(), emit: () => {} });
    expect(r.ok).toBe(false);
  });

  it('lag 監視器在輪次前後啟停並寫入 maxLag', async () => {
    const order: string[] = [];
    const r = await runNitroRound('sync', 'j2n', 1, {
      native: fakeNative(),
      now: clock(),
      emit: () => {},
      lag: { start: () => order.push('start'), stop: () => (order.push('stop'), 12.5) },
    });
    expect(order).toEqual(['start', 'stop']);
    expect(r.maxLag).toBe(12.5);
  });

  it('runSpikeNitro：runs 下限 10，四行、每行 ≤3000 字元', async () => {
    const emitted: string[] = [];
    const r = await runSpikeNitro(1, { native: fakeNative(), now: clock(), emit: (l) => emitted.push(l) });
    expect(r.ok).toBe(true);
    expect(emitted).toHaveLength(4);
    expect(emitted[0]).toContain('impl=N-sync|dir=n2j|items=49');
    expect(emitted[0]).toContain('runs=10');
    expect(emitted[3]).toContain('impl=N-async|dir=j2n|items=17');
    for (const l of emitted) expect(l.length).toBeLessThanOrEqual(3000);
  }, 120_000);

  it('formatNitroLine 格式', () => {
    const line = formatNitroLine({ mode: 'async', dir: 'n2j', items: 49, cold: 1, warm: [2, 4], maxLag: 3, ok: true });
    expect(line).toBe('SPIKE_XFER|impl=N-async|dir=n2j|items=49|cold=1.00|runs=2|median=3.00|max=4.00|maxLag=3.00|ok=true');
  });
});
