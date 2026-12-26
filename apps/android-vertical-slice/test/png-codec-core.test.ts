/**
 * ADR-005 TS 端整合單元測試（fake native，不連真實原生模組）：
 * 正常流程、錯誤對映、失敗不回退 TS、環形緩衝區釋放／重用順序（深度 ≤ R=2）、
 * codec 未注入即丟錯、card 檔不被 slot 清除刪除、SlotFileSet 引用計數。
 * 開發自測不等於獨立 QA 驗收。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RgbaImage } from '@shinuan/cat-compositor';
import { SLOT_NAMES } from '@shinuan/cat-compositor';
import { describe, expect, it, vi } from 'vitest';
import { configureComposeEnv, getCardImageUri, getPool, getStageSlots, releaseComposeCaches } from '../src/compose/compose-service';
import { CompositingError, encodeSlots, type ComposedKitten } from '../src/compose/kitten-compositor';
import { encodePng } from '../src/codec/png';
import { DECODE_RING_SIZE, createComposeCodec, toNativeCodecError, type DecodeEachItem } from '../src/native/png-codec-core';
import { SlotFileSet } from '../src/native/slot-file-set';
import { createFakeNative } from './helpers/fake-native-codec';

function img(seed: number, w = 2, h = 2): RgbaImage {
  return { width: w, height: h, data: new Uint8Array(w * h * 4).map((_, i) => (seed * 31 + i * 7) & 255) };
}

function bytesItems(n: number): { items: DecodeEachItem[]; imgs: RgbaImage[] } {
  const imgs = Array.from({ length: n }, (_, i) => img(i + 1));
  return { imgs, items: imgs.map((m, i) => ({ layerName: `L${i}`, source: { kind: 'bytes' as const, png: encodePng(m) } })) };
}

function fakeKitten(): ComposedKitten {
  const slots = Object.fromEntries(SLOT_NAMES.map((s, i) => [s, img(i + 1)])) as ComposedKitten['slots'];
  return { cacheKey: 'abcdef0123456789', slots, warnings: [], composeMs: 0 };
}

async function caught(p: Promise<unknown>): Promise<unknown> {
  try {
    await p;
  } catch (e) {
    return e;
  }
  throw new Error('預期拋錯但成功');
}

describe('toNativeCodecError（錯誤碼對映）', () => {
  it('找不到類為 missing，其餘為 error', () => {
    expect(toNativeCodecError(new Error('E_RES_NOT_FOUND: x')).slotStatus).toBe('missing');
    expect(toNativeCodecError(new Error('E_FILE_NOT_FOUND: x')).slotStatus).toBe('missing');
    for (const c of ['E_PNG_DECODE', 'E_PNG_SIZE', 'E_PNG_ENCODE', 'E_FILE_WRITE', 'E_FILE_NAME', 'E_READ_TOO_LARGE', 'E_INTERNAL']) {
      const r = toNativeCodecError(new Error(`${c}: boom`));
      expect(r.code).toBe(c);
      expect(r.slotStatus).toBe('error');
      expect(r.reason).toBe('boom');
    }
  });
  it('未知訊息視為 E_INTERNAL，reason 截斷為 160 字', () => {
    const r = toNativeCodecError(new Error('x'.repeat(500)));
    expect(r.code).toBe('E_INTERNAL');
    expect(r.reason.length).toBe(160);
  });
});

describe('decodeEach（管線深度 ≤ R，緩衝區重用順序）', () => {
  it('正常流程：每張內容正確（環形緩衝區已被覆寫仍以 consume 當下為準），結尾 release 一次', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const { items, imgs } = bytesItems(7);
    const got: RgbaImage[] = [];
    const t = await codec.decodeEach(items, (name, im) => {
      native.log.push(`consume:${name}`);
      got.push({ width: im.width, height: im.height, data: im.data.slice() }); // 呼叫端須在 consume 內拷貝
    });
    expect(t.count).toBe(7);
    expect(got.map((g) => Array.from(g.data))).toEqual(imgs.map((g) => Array.from(g.data)));
    expect(native.stats.releaseCalls).toBe(1);
    expect(native.log[native.log.length - 1]).toBe('release');
    expect(native.stats.maxDecodeInFlight).toBeLessThanOrEqual(DECODE_RING_SIZE);
  });

  it('第 k+2 張只在第 k 張 consume 返回之後才發出', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const { items } = bytesItems(9);
    await codec.decodeEach(items, (name) => native.log.push(`consume:${name}`));
    for (let k = 0; k + DECODE_RING_SIZE < 9; k += 1) {
      expect(native.log.indexOf(`issue:${k + DECODE_RING_SIZE}`)).toBeGreaterThan(native.log.indexOf(`consume:L${k}`));
    }
    // 任何時刻已發出數 ≤ 已消費數 + R
    let issued = 0;
    let consumed = 0;
    for (const ev of native.log) {
      if (ev.startsWith('issue:')) issued += 1;
      if (ev.startsWith('consume:')) consumed += 1;
      expect(issued).toBeLessThanOrEqual(consumed + DECODE_RING_SIZE);
    }
  });

  it('resource 來源走 decodeResource；找不到資源為 missing（asset-decode），不回退 TS', async () => {
    const native = createFakeNative();
    native.resources.set('res_a', encodePng(img(1)));
    const codec = createComposeCodec(() => native);
    const ok = await codec.decodeEach([{ layerName: 'a', source: { kind: 'resource', resName: 'res_a' } }], () => undefined);
    expect(ok.count).toBe(1);
    const err = (await caught(codec.decodeEach([{ layerName: 'b', source: { kind: 'resource', resName: 'nope' } }], () => undefined))) as CompositingError;
    expect(err).toBeInstanceOf(CompositingError);
    expect(err.phase).toBe('asset-decode');
    expect((err.detail as { slotStatus: string; code: string }).slotStatus).toBe('missing');
    expect((err.detail as { code: string }).code).toBe('E_RES_NOT_FOUND');
  });

  it('原生解碼失敗：不再發出後續請求、已發出者排空後 release、丟 asset-decode（error）', async () => {
    const native = createFakeNative();
    native.fail.decodeAt = 2;
    const codec = createComposeCodec(() => native);
    const { items } = bytesItems(10);
    const consumed: string[] = [];
    const err = (await caught(codec.decodeEach(items, (n) => consumed.push(n)))) as CompositingError;
    expect(err.phase).toBe('asset-decode');
    expect((err.detail as { code: string; slotStatus: string }).code).toBe('E_PNG_DECODE');
    expect((err.detail as { slotStatus: string }).slotStatus).toBe('error');
    expect(err.message).toContain('L2');
    expect(consumed).toEqual(['L0', 'L1']);
    expect(native.stats.decodeCalls).toBeLessThanOrEqual(4); // 失敗後不再發出
    expect(native.stats.releaseCalls).toBe(1);
  });

  it('未知原生錯誤對映為 E_INTERNAL；資料長度不符為 E_PNG_SIZE', async () => {
    const a = createFakeNative();
    a.fail.decodeAt = 0;
    a.fail.decodeMessage = 'weird failure';
    const e1 = (await caught(createComposeCodec(() => a).decodeEach(bytesItems(1).items, () => undefined))) as CompositingError;
    expect((e1.detail as { code: string }).code).toBe('E_INTERNAL');
    const b = createFakeNative();
    b.fail.shortDataAt = 0;
    const e2 = (await caught(createComposeCodec(() => b).decodeEach(bytesItems(1).items, () => undefined))) as CompositingError;
    expect((e2.detail as { code: string }).code).toBe('E_PNG_SIZE');
  });

  it('consume 丟錯原樣往外丟，仍釋放緩衝區', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const boom = new Error('pool boom');
    const err = await caught(
      codec.decodeEach(bytesItems(5).items, (n) => {
        if (n === 'L1') throw boom;
      }),
    );
    expect(err).toBe(boom);
    expect(native.stats.releaseCalls).toBe(1);
  });

  it('releaseDecodeBuffers 失敗只警告，不影響結果', async () => {
    const native = createFakeNative();
    native.fail.release = true;
    const warn = vi.fn();
    const codec = createComposeCodec(() => native, { warn });
    const t = await codec.decodeEach(bytesItems(2).items, () => undefined);
    expect(t.count).toBe(2);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('原生模組缺失：asset-decode／encode 皆為 E_MODULE_MISSING，無退路', async () => {
    const codec = createComposeCodec(() => {
      throw new Error('module not linked');
    });
    const e1 = (await caught(codec.decodeEach(bytesItems(1).items, () => undefined))) as CompositingError;
    expect(e1.phase).toBe('asset-decode');
    expect((e1.detail as { code: string }).code).toBe('E_MODULE_MISSING');
    const e2 = (await caught(codec.writeSlotPng(img(1), 'x'))) as CompositingError;
    expect(e2.phase).toBe('encode');
    expect((e2.detail as { code: string }).code).toBe('E_MODULE_MISSING');
  });
});

describe('writeSlotPng／writeCardPng／目錄清除', () => {
  it('第一次寫入前各目錄只清除一次；slot 清除耗時回報一次', async () => {
    const native = createFakeNative();
    const clearMs: number[] = [];
    const codec = createComposeCodec(() => native, { onSlotClear: (ms) => clearMs.push(ms) });
    await codec.writeSlotPng(img(1), 'a');
    await codec.writeSlotPng(img(2), 'b');
    expect(native.stats.clearCalls).toEqual({ slot: 1 });
    expect(clearMs).toHaveLength(1);
    expect(native.log.indexOf('clear:slot')).toBeLessThan(native.log.findIndex((e) => e.startsWith('write:slot/')));
    await codec.writeCardPng(img(3), 'k1');
    await codec.writeCardPng(img(4), 'k2');
    expect(native.stats.clearCalls).toEqual({ slot: 1, card: 1 });
  });

  it('檔名含序號與正規化名稱，URI 為 file://', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const r = await codec.writeSlotPng(img(1), 'a b/c');
    expect(r.fileName).toBe('s1-a_b_c.png');
    expect(r.fileUri).toBe('file:///cache/rive-slots/s1-a_b_c.png');
    const card = await codec.writeCardPng(img(1), 'kid:1');
    expect(card).toBe('file:///cache/card-snapshots/c1-kid_1.png');
  });

  it('card 檔不被 slot 清除刪除（兩種順序）', async () => {
    // 順序一：先 card 再 slot（slot 首次寫入觸發 clearDir(slot)）
    const n1 = createFakeNative();
    const c1 = createComposeCodec(() => n1);
    const cardUri = await c1.writeCardPng(img(1), 'k');
    await c1.writeSlotPng(img(2), 's');
    expect(n1.files.has(`card/${cardUri.slice(cardUri.lastIndexOf('/') + 1)}`)).toBe(true);
    // 順序二：先 slot 再 card（card 首次寫入觸發 clearDir(card)）
    const n2 = createFakeNative();
    const c2 = createComposeCodec(() => n2);
    const slot = await c2.writeSlotPng(img(2), 's');
    await c2.writeCardPng(img(1), 'k');
    expect(n2.files.has(`slot/${slot.fileName}`)).toBe(true);
  });

  it('removeCardFile 只刪 card 目錄檔案，不動 slot 檔（D17.3）', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const slot = await codec.writeSlotPng(img(1), 's');
    const cardUri = await codec.writeCardPng(img(2), 'k');
    const cardName = cardUri.slice(cardUri.lastIndexOf('/') + 1);
    await codec.removeCardFile(cardName);
    expect(native.log).toContain(`remove:card/${cardName}`);
    expect(native.files.has(`card/${cardName}`)).toBe(false);
    expect(native.files.has(`slot/${slot.fileName}`)).toBe(true);
  });

  it('clearDir 失敗只警告，仍寫檔', async () => {
    const native = createFakeNative();
    native.fail.clearDir = true;
    const warn = vi.fn();
    const codec = createComposeCodec(() => native, { warn });
    const r = await codec.writeSlotPng(img(1), 'a');
    expect(native.files.has(`slot/${r.fileName}`)).toBe(true);
    expect(warn).toHaveBeenCalled();
  });

  it('寫檔失敗丟 encode（error），不退回 TS 編碼', async () => {
    const native = createFakeNative();
    native.fail.encodeAt = 0;
    const err = (await caught(createComposeCodec(() => native).writeSlotPng(img(1), 'a'))) as CompositingError;
    expect(err.phase).toBe('encode');
    expect((err.detail as { code: string }).code).toBe('E_PNG_ENCODE');
    expect(native.files.size).toBe(0);
  });

  it('RGBA 長度不符直接 E_PNG_SIZE，不呼叫原生', async () => {
    const native = createFakeNative();
    const err = (await caught(createComposeCodec(() => native).writeSlotPng({ width: 2, height: 2, data: new Uint8Array(3) }, 'a'))) as CompositingError;
    expect((err.detail as { code: string }).code).toBe('E_PNG_SIZE');
    expect(native.stats.encodeCalls).toBe(0);
  });
});

describe('encodeSlots／SlotFileSet', () => {
  it('17 槽逐槽 await（在途 ≤ 1），回傳 file:// 與同一個 fileSet', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const ms: number[] = [];
    const out = await encodeSlots(fakeKitten(), codec, (m) => ms.push(m));
    expect(out.map((o) => o.slot)).toEqual([...SLOT_NAMES]);
    expect(native.stats.maxEncodeInFlight).toBe(1);
    expect(out.every((o) => o.fileUri.startsWith('file:///cache/rive-slots/'))).toBe(true);
    expect(new Set(out.map((o) => o.fileSet)).size).toBe(1);
    expect(out[0]!.fileSet.fileNames).toHaveLength(17);
    expect(ms).toHaveLength(1);
  });

  it('部分失敗：刪除已寫入檔案並丟 encode 錯誤（含失敗槽名）', async () => {
    const native = createFakeNative();
    native.fail.encodeAt = 5;
    const codec = createComposeCodec(() => native);
    const err = (await caught(encodeSlots(fakeKitten(), codec))) as CompositingError;
    expect(err.phase).toBe('encode');
    expect(err.message).toContain(SLOT_NAMES[5]!);
    expect([...native.files.keys()].filter((k) => k.startsWith('slot/'))).toEqual([]);
    expect(native.stats.encodeCalls).toBe(6); // 失敗後不再寫
  });

  it('引用計數：歸零才刪檔；card 檔不受影響', async () => {
    const native = createFakeNative();
    const codec = createComposeCodec(() => native);
    const cardUri = await codec.writeCardPng(img(9), 'k');
    const out = await encodeSlots(fakeKitten(), codec);
    const set: SlotFileSet = out[0]!.fileSet;
    expect(set.refCount).toBe(1); // stageCache 持有
    set.retain(); // 舞台資產 1
    set.retain(); // 舞台資產 2
    set.release(); // stageCache 釋放
    set.release(); // 資產 1 dispose
    await Promise.resolve();
    expect([...native.files.keys()].filter((k) => k.startsWith('slot/'))).toHaveLength(17);
    set.release(); // 資產 2 dispose -> 0
    await new Promise((r) => setTimeout(r, 0));
    expect([...native.files.keys()].filter((k) => k.startsWith('slot/'))).toEqual([]);
    expect(native.files.has(`card/${cardUri.slice(cardUri.lastIndexOf('/') + 1)}`)).toBe(true);
    expect(() => set.retain()).toThrow();
    set.release(); // 多餘 release 無作用
  });

  it('刪檔失敗只警告', async () => {
    const warn = vi.fn();
    const set = new SlotFileSet(['a.png', 'b.png'], async () => {
      throw new Error('rm boom');
    }, warn);
    set.release();
    await new Promise((r) => setTimeout(r, 0));
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe('compose-service：codec 必填、無 TS 退路', () => {
  const dummyFetch = async (): Promise<Uint8Array> => new Uint8Array(0);

  it('codec 未注入：getPool 丟 asset-decode；getStageSlots／getCardImageUri 丟 encode', () => {
    configureComposeEnv({ files: { 'x.png': 'x' }, fetchBytes: dummyFetch, codec: undefined as never });
    const view = { kitten: { kittenId: 'k-missing', genetics: {} } } as never;
    const poolErr = (() => {
      try {
        void getPool();
      } catch (e) {
        return e as CompositingError;
      }
      return null;
    })();
    expect(poolErr).toBeInstanceOf(CompositingError);
    expect(poolErr?.phase).toBe('asset-decode');
    expect(() => getStageSlots(view)).toThrow(/未注入原生編解碼器/);
    expect(() => getCardImageUri(view)).toThrow(/未注入原生編解碼器/);
    releaseComposeCaches();
  });

  it('原生解碼失敗：getPool 拒絕（asset-decode），不靜默回退，之後可重試', async () => {
    const dir = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats', 'exotic_flat_face');
    const file = 'head__flat_face__fur_base.png';
    const native = createFakeNative();
    native.fail.decodeAt = 0;
    configureComposeEnv({
      files: { [file]: join(dir, file) },
      fetchBytes: async (p) => new Uint8Array(readFileSync(p)),
      codec: createComposeCodec(() => native),
    });
    const err = (await caught(getPool())) as CompositingError;
    expect(err.phase).toBe('asset-decode');
    expect(native.stats.releaseCalls).toBe(1);
    // 失敗後 poolPromise 已清除：再次呼叫會重新走原生（decodeAt 只對第 0 次失敗；結果不論成敗皆不重要）
    await getPool().catch(() => undefined);
    expect(native.stats.decodeCalls).toBeGreaterThanOrEqual(2);
    configureComposeEnv({ files: {}, fetchBytes: dummyFetch, codec: undefined as never });
  });
});

describe('原始碼守門：不得 import TS PNG 編解碼', () => {
  const root = join(import.meta.dirname, '..', 'src');
  const IMPORT_PNG = /(?:from|import)\s*\(?\s*['"][^'"]*codec\/png['"]/;
  for (const f of ['native/png-codec-core.ts', 'native/png-codec-rn.ts', 'native/slot-file-set.ts', 'compose/compose-service.ts', 'compose/kitten-compositor.ts', 'rive-stage/rive-factory.ts']) {
    it(`${f} 不 import codec/png`, () => {
      expect(IMPORT_PNG.test(readFileSync(join(root, f), 'utf8'))).toBe(false);
    });
  }
  it('png-codec-core.ts 不 import react-native／nitro', () => {
    expect(/from\s+['"](react-native|react-native-nitro-modules)['"]/.test(readFileSync(join(root, 'native/png-codec-core.ts'), 'utf8'))).toBe(false);
  });
});
