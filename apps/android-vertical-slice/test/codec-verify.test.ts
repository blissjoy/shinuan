import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { RgbaImage } from '@shinuan/cat-compositor';
import { diffRgba, ENCODE_TOTAL, MAX_BAD_ITEMS, parseBatch, partNames, syntheticCard, verifyDecode, verifyEncode, type VerifyDeps, type VerifyNative } from '../src/debug/codec-verify';
import { parseDeepLink } from '../src/debug/deeplink';
import { decodePng, encodePng } from '../src/codec/png';
import { MAX_CMD_CHARS } from '../src/perf/stage-timing';
import { createFakeNative } from './helpers/fake-native-codec';

function img(seed: number, w = 4, h = 3): RgbaImage {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 1) data[i] = (i * 7 + seed * 31) & 255;
  for (let p = 0; p < w * h; p += 1) data[p * 4 + 3] = p % 3 === 0 ? 0 : 255; // alpha 0 的像素 RGB 非 0
  return { width: w, height: h, data };
}

function setup(n = 20) {
  const native = createFakeNative();
  const bytes = new Map<string, Uint8Array>();
  const files: Record<string, string> = {};
  for (let i = 0; i < n; i += 1) {
    const name = `p${String(i).padStart(2, '0')}.png`;
    const png = encodePng(img(i));
    bytes.set(`uri-${i}`, png);
    files[name] = `uri-${i}`;
  }
  const vnative: VerifyNative = {
    decodeResource: native.decodeResource,
    decodeBytes: native.decodeBytes,
    releaseDecodeBuffers: native.releaseDecodeBuffers,
    encodePngToFile: native.encodePngToFile,
    removeFile: native.removeFile,
    async readOwnFile(t, f) {
      const b = native.files.get(`${t}/${f}`);
      if (!b) throw new Error('E_FILE_NOT_FOUND: x');
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
    },
  };
  let busy = false;
  const deps: VerifyDeps = {
    native: () => vnative,
    decodePng,
    sha256Hex: (d) => createHash('sha256').update(d).digest('hex'),
    fetchBytes: async (u) => bytes.get(u)!,
    files,
    isStageBusy: () => busy,
  };
  return { deps, native, setBusy: (b: boolean) => (busy = b) };
}

describe('parseBatch', () => {
  it('預設、上限與錯誤', () => {
    expect(parseBatch({}, 49)).toEqual({ ok: true, from: 0, count: 8 });
    expect(parseBatch({ from: '48', count: '12' }, 49)).toEqual({ ok: true, from: 48, count: 1 });
    expect(parseBatch({ count: '13' }, 49).ok).toBe(false);
    expect(parseBatch({ count: '0' }, 49).ok).toBe(false);
    expect(parseBatch({ from: '49' }, 49).ok).toBe(false);
    expect(parseBatch({ from: '-1' }, 49).ok).toBe(false);
    expect(parseBatch({ from: 'x' }, 49).ok).toBe(false);
  });
});

describe('deep link 指令名', () => {
  it('可解析且長度 ≤ MAX_CMD_CHARS', () => {
    for (const c of ['codec-verify-decode', 'codec-verify-encode']) {
      expect(c.length).toBeLessThanOrEqual(MAX_CMD_CHARS);
      expect(parseDeepLink(`shinuanvslice://c?cmd=${c}&from=0&count=8`)).toEqual({ cmd: c, params: { from: '0', count: '8' } });
    }
  });
});

describe('verifyDecode', () => {
  it('全部一致：分批 match／total，最後一批 next=null', async () => {
    const { deps, native } = setup(20);
    const a = await verifyDecode(deps, { from: '0', count: '12' });
    expect(a).toEqual({ ok: true, data: { from: 0, count: 12, total: 20, done: 12, match: 12, bad: [], next: 12 } });
    const b = await verifyDecode(deps, { from: '12', count: '12' });
    expect(b).toMatchObject({ ok: true, data: { count: 8, match: 8, next: null } });
    expect(native.stats.releaseCalls).toBe(2);
    expect(native.stats.maxDecodeInFlight).toBeLessThanOrEqual(1);
  });

  it('release 風格資源名走 decodeResource', async () => {
    const { deps, native } = setup(2);
    const files: Record<string, string> = {};
    for (const [i, name] of partNames(deps.files).entries()) {
      files[name] = `res_${i}`;
      native.resources.set(`res_${i}`, (await deps.fetchBytes(deps.files[name]!)) as Uint8Array);
    }
    const bytes = new Map(Object.entries(files).map(([, u]) => [u, native.resources.get(u)!] as const));
    const r = await verifyDecode({ ...deps, files, fetchBytes: async (u) => bytes.get(u)! }, {});
    expect(r).toMatchObject({ ok: true, data: { total: 2, match: 2, bad: [] } });
  });

  it('不一致與例外都記入 bad（上限 3 筆），且仍呼叫 release', async () => {
    const { deps, native } = setup(6);
    const orig = native.decodeBytes;
    const corrupt = (r: Awaited<ReturnType<typeof orig>>) => {
      const copy = new Uint8Array(r.data.slice(0));
      copy[0] = (copy[0]! + 1) & 255;
      return { ...r, data: copy.buffer as ArrayBuffer };
    };
    const vn = deps.native() as { decodeBytes: typeof orig; decodeResource: typeof native.decodeResource };
    vn.decodeBytes = async (png) => corrupt(await orig(png));
    const origRes = native.decodeResource;
    vn.decodeResource = async (name) => corrupt(await origRes(name));
    const r = await verifyDecode(deps, { count: '6' });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.match).toBe(0);
      expect(r.data.bad).toHaveLength(MAX_BAD_ITEMS);
      expect(r.data.bad[0]!.why).toMatch(/^sha /);
    }
    expect(native.stats.releaseCalls).toBe(1);
  });

  it('舞台載入中拒絕執行', async () => {
    const { deps, setBusy, native } = setup(3);
    setBusy(true);
    const r = await verifyDecode(deps, {});
    expect(r).toEqual({ ok: false, error: '舞台載入中，拒絕執行比對' });
    expect(native.stats.decodeCalls).toBe(0);
  });
});

describe('verifyEncode', () => {
  it('17 槽＋卡片全部讀回一致，且驗證檔已清除', async () => {
    const { deps, native } = setup(20);
    const a = await verifyEncode(deps, { from: '0', count: '12' });
    const b = await verifyEncode(deps, { from: '12', count: '12' });
    expect(a).toMatchObject({ ok: true, data: { total: ENCODE_TOTAL, match: 12, next: 12 } });
    expect(b).toMatchObject({ ok: true, data: { from: 12, count: 6, match: 6, bad: [], next: null } });
    expect(native.files.size).toBe(0);
    expect(native.log.some((l) => l.startsWith('clear:'))).toBe(false);
  });

  it('讀回與輸入不同時回報差異（含 alpha）', async () => {
    const { deps } = setup(20);
    const tampered: VerifyDeps = {
      ...deps,
      native: () => ({
        ...deps.native(),
        readOwnFile: async () => {
          const bad = img(99);
          return encodePng(bad).buffer as ArrayBuffer;
        },
      }),
    };
    const r = await verifyEncode(tampered, { from: '0', count: '1' });
    expect(r).toMatchObject({ ok: true, data: { match: 0 } });
    if (r.ok) expect(r.data.bad[0]!.why).toMatch(/px\d+ ch\d+ .* a=\d+|size/);
  });

  it('D17.1：提供 composeActual 時以實際合成 17 槽＋卡片為輸入，並在最後一批釋放', async () => {
    const { deps, native } = setup(20);
    const slots = Array.from({ length: 17 }, (_, i) => [`slot_${i}`, img(100 + i, 8, 8)] as const);
    const card = img(200, 16, 16);
    const calls: boolean[] = [];
    let dropped = 0;
    const d: VerifyDeps = {
      ...deps,
      composeActual: async (fresh) => {
        calls.push(fresh);
        return { slots, card };
      },
      dropActual: () => {
        dropped += 1;
      },
    };
    const a = await verifyEncode(d, { from: '0', count: '12' });
    const b = await verifyEncode(d, { from: '12', count: '12' });
    expect(a).toMatchObject({ ok: true, data: { match: 12, next: 12 } });
    expect(b).toMatchObject({ ok: true, data: { match: 6, bad: [], next: null } });
    expect(calls).toEqual([true, false]);
    expect(dropped).toBe(1);
    expect(native.files.size).toBe(0);
  });

  it('D17.1：composeActual 失敗回報錯誤並釋放', async () => {
    const { deps } = setup(20);
    let dropped = 0;
    const r = await verifyEncode({ ...deps, composeActual: async () => { throw new Error('boom'); }, dropActual: () => { dropped += 1; } }, {});
    expect(r).toEqual({ ok: false, error: '實際合成失敗：boom' });
    expect(dropped).toBe(1);
  });

  it('母片不足 17 件則拒絕', async () => {
    const { deps } = setup(5);
    expect((await verifyEncode(deps, {})).ok).toBe(false);
  });
});

describe('diffRgba／syntheticCard', () => {
  it('相同為 null；尺寸與像素差異有說明', () => {
    const a = img(1);
    expect(diffRgba(a, { ...a, data: a.data.slice() })).toBeNull();
    expect(diffRgba(a, img(1, 3, 4))).toMatch(/^size/);
    const c = { ...a, data: a.data.slice() };
    c.data[5] = (c.data[5]! + 1) & 255;
    expect(diffRgba(a, c)).toMatch(/^px1 ch1 /);
  });
  it('卡片圖含全透明／半透明／不透明', () => {
    const c = syntheticCard();
    expect(c.data.length).toBe(256 * 256 * 4);
    expect(new Set([c.data[3], c.data[(100 * 256 + 100) * 4 + 3], c.data[(0 * 256 + 255) * 4 + 3]])).toEqual(new Set([0, 128, 255]));
  });
});
