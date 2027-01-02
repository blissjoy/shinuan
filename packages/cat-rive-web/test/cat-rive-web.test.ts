import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FACE_LINE_SLOT_NAMES, GROOM_SLOT_NAMES, SIDE_SLOT_NAMES, SLOT_NAMES } from '@shinuan/cat-compositor';
import type { CatMainVMProperties } from '@shinuan/cat-rive-bridge';
import {
  CatVmContractError,
  CatRiveLoadError,
  MAX_INFLATED_BYTES,
  MAX_PIXEL_BYTES,
  MAX_SLOT_PNG_DIMENSION,
  TRANSPARENT_1X1_PNG,
  checkViewModelContract,
  createCatRiveWeb,
  parsePngInfo,
  safeAdd,
  safeMul,
  validatePng,
  prepareSlotInjection,
  writeCatMainVMProperties,
  type RiveInstanceLike,
  type RiveRuntimeFacade,
} from '../src/index';
import {
  FakeAsset,
  FakeVm,
  SIG,
  TAG_PREFIX,
  TYPE_STR,
  chunk,
  concat,
  contractProps,
  contractVm,
  expectRejected,
  fakeRuntime,
  REQUIRED_NAMES,
  fullSources,
  ihdr,
  ihdrRaw,
  idatFor,
  png,
  tagChunk,
  tagOf,
} from './helpers';

// ---------------------------------------------------------------------------
// 假 Runtime
// ---------------------------------------------------------------------------


function inputs13(over: Partial<CatMainVMProperties> = {}): CatMainVMProperties {
  return {
    coreAnimIndex: 1,
    isSleeping: false,
    isHealthCritical: true,
    tailStateIndex: 3,
    eyelidExprIndex: 4,
    mouthExprIndex: 1,
    blinkTrigger: true,
    lookX: 0.5,
    lookY: -0.25,
    turnDir: 1,
    petTilt: -1,
    localMotionIndex: 2,
    bodyShapeIndex: 1,
    ...over,
  };
}


// ---------------------------------------------------------------------------
// 槽位
// ---------------------------------------------------------------------------

describe('槽位注入 prepareSlotInjection', () => {
  it('26 個必備槽位全部提供且被 .riv 請求：逐槽 loaded，且 setRenderImage 實際被呼叫', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    const assets = REQUIRED_NAMES.map((s) => new FakeAsset(s));
    for (const a of assets) expect(inj.assetLoader(a)).toBe(true);
    const res = inj.finalize();
    expect(res.slots).toHaveLength(26);
    for (const r of res.slots) {
      expect(r.status).toBe('loaded');
      expect(r.requestedByRiv).toBe(true);
      expect(r.isPlaceholder).toBe(false);
      expect(r.origin).toBe(`fake/${r.slot}.png`);
      expect(r.reason).toBeNull();
    }
    expect(assets.every((a) => a.applied !== null)).toBe(true);
  });

  it('負向：移除 1 槽（slot_nose）須回報 missing 與可讀原因，且其餘 16 槽不受影響', async () => {
    const { runtime } = fakeRuntime();
    const sources = { ...fullSources() };
    delete (sources as Record<string, unknown>)['slot_nose'];
    const inj = await prepareSlotInjection(runtime, { sources });
    const assets = REQUIRED_NAMES.map((s) => new FakeAsset(s));
    for (const a of assets) inj.assetLoader(a);
    const res = inj.finalize();
    const nose = res.slots.find((r) => r.slot === 'slot_nose')!;
    expect(nose.status).toBe('missing');
    expect(nose.origin).toBeNull();
    expect(nose.reason).toMatch(/未提供/);
    expect(assets.find((a) => a.name === 'slot_nose')!.applied).toBeNull();
    expect(res.slots.filter((r) => r.status === 'loaded')).toHaveLength(25);
  });

  it('fallbackTransparentForMissing：缺圖以 1x1 透明暫代並回報 fallback／isPlaceholder', async () => {
    const { runtime, decoded } = fakeRuntime();
    const sources = { ...fullSources() };
    delete (sources as Record<string, unknown>)['slot_chest_ruff'];
    const inj = await prepareSlotInjection(runtime, { sources, fallbackTransparentForMissing: true });
    const a = new FakeAsset('slot_chest_ruff');
    expect(inj.assetLoader(a)).toBe(true);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_chest_ruff')!;
    expect(r.status).toBe('fallback');
    expect(r.isPlaceholder).toBe(true);
    expect(r.reason).toMatch(/暫代/);
    expect(a.applied).not.toBeNull();
    expect(decoded.length).toBeGreaterThan(0);
  });

  it('解碼失敗回報 error 並帶錯誤訊息，不注入', async () => {
    const { runtime } = fakeRuntime({ decodeFailsFor: new Set(['slot_head']) });
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    const a = new FakeAsset('slot_head');
    expect(inj.assetLoader(a)).toBe(false);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_head')!;
    expect(r.status).toBe('error');
    expect(r.reason).toMatch(/decodeImage 失敗.*bad png for slot_head/);
    expect(a.applied).toBeNull();
  });

  it('損毀 PNG（無效簽章）：回報 error 並說明，不得被誤報為 loaded，也不送交 decodeImage', async () => {
    const { runtime, decoded } = fakeRuntime();
    const sources = { ...fullSources(), slot_nose: { pngBytes: new Uint8Array([1, 2, 3, 4]), origin: 'broken.png' } };
    const inj = await prepareSlotInjection(runtime, { sources });
    const a = new FakeAsset('slot_nose');
    expect(inj.assetLoader(a)).toBe(false);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
    expect(r.status).toBe('error');
    expect(r.reason).toMatch(/無效的 PNG 檔頭或內容損毀/);
    expect(r.width).toBeNull();
    expect(decoded).not.toContain('slot_nose');
    expect(a.applied).toBeNull();
  });

  it('loaded 槽位回報 PNG 寬高（供偵測資產尺寸與 .riv 預期不符）', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    SLOT_NAMES.forEach((s) => inj.assetLoader(new FakeAsset(s)));
    const r = inj.finalize().slots[0]!;
    expect(r.width).toBe(1);
    expect(r.height).toBe(1);
  });

  it('parsePngInfo 讀得到真實 1x1 透明 PNG 的寬高', () => {
    expect(parsePngInfo(TRANSPARENT_1X1_PNG)).toEqual({ width: 1, height: 1 });
    expect(parsePngInfo(new Uint8Array(80))).toBeNull();
  });

  it('setRenderImage 拋錯回報 error', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    expect(inj.assetLoader(new FakeAsset('slot_tail', true, true))).toBe(false);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_tail')!;
    expect(r.status).toBe('error');
    expect(r.reason).toMatch(/setRenderImage 拋錯.*fake setRenderImage failure/);
  });

  it.each(FACE_LINE_SLOT_NAMES)('缺 %s：直接拋錯，不解碼也不以透明圖暫代（#395）', async (name) => {
    for (const drop of [(o: Record<string, unknown>) => void delete o[name], (o: Record<string, unknown>) => void (o[name] = undefined)]) {
      const { runtime, decoded } = fakeRuntime();
      const sources = { ...fullSources() } as Record<string, unknown>;
      drop(sources);
      await expect(prepareSlotInjection(runtime, { sources, fallbackTransparentForMissing: true })).rejects.toThrow(`缺 ${name}`);
      expect(decoded).toEqual([]);
    }
  });

  it('舊組合（只有 17 基本槽或再加側面槽，沒有嘴線與閉眼線）一律拋錯', async () => {
    for (const names of [SLOT_NAMES, [...SLOT_NAMES, ...SIDE_SLOT_NAMES]]) {
      const sources = Object.fromEntries(names.map((s) => [s, { pngBytes: png(s), origin: s }]));
      await expect(prepareSlotInjection(fakeRuntime().runtime, { sources })).rejects.toThrow(/嘴線或閉眼線不完整/);
    }
  });

  it('嘴線或閉眼線解碼失敗：createCatRiveWeb 拋錯並釋放其餘影像', async () => {
    const bad = FACE_LINE_SLOT_NAMES[8];
    const { runtime, unrefs } = fakeRuntime({ decodeFailsFor: new Set([bad]) });
    await expect(createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime })).rejects.toThrow(bad);
    expect(unrefs).toEqual(REQUIRED_NAMES.filter((n) => n !== bad));
  });

  it('.riv 沒有請求某張嘴線：報告仍列出並標為 missing', async () => {
    const inj = await prepareSlotInjection(fakeRuntime().runtime, { sources: fullSources() });
    const name = FACE_LINE_SLOT_NAMES[0];
    for (const s of REQUIRED_NAMES) if (s !== name) expect(inj.assetLoader(new FakeAsset(s))).toBe(true);
    const bad = inj.finalize().slots.filter((r) => r.status !== 'loaded');
    expect(bad.map((r) => [r.slot, r.status])).toEqual([[name, 'missing']]);
  });

  it('理毛槽：有提供就注入並回報 loaded；.riv 要求卻沒提供則回報 missing', async () => {
    const extra = Object.fromEntries(GROOM_SLOT_NAMES.map((s) => [s, fullSources()['slot_head']!]));
    for (const provided of [true, false]) {
      const inj = await prepareSlotInjection(fakeRuntime().runtime, { sources: { ...fullSources(), ...(provided ? extra : {}) } });
      const assets = GROOM_SLOT_NAMES.map((s) => new FakeAsset(s));
      for (const a of assets) expect(inj.assetLoader(a)).toBe(provided);
      expect(assets.every((a) => (a.applied !== null) === provided)).toBe(true);
      const groom = inj.finalize().slots.filter((r) => (GROOM_SLOT_NAMES as readonly string[]).includes(r.slot));
      expect(groom.map((r) => [r.slot, r.status])).toEqual(GROOM_SLOT_NAMES.map((s) => [s, provided ? 'loaded' : 'missing']));
    }
  });

  it('.riv 未請求的槽位不得被視為 loaded（回報 missing 並說明）', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    inj.assetLoader(new FakeAsset('slot_head'));
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_tail')!;
    expect(r.status).toBe('missing');
    expect(r.requestedByRiv).toBe(false);
    expect(r.reason).toMatch(/未請求/);
  });

  it('非 slot_* 或非圖片資產：記錄於 unexpectedAssets，不處理', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    expect(inj.assetLoader(new FakeAsset('slot_unknown'))).toBe(false);
    expect(inj.assetLoader(new FakeAsset('some_font', false))).toBe(false);
    const res = inj.finalize();
    expect(res.unexpectedAssets.map((u) => u.assetName)).toEqual(['slot_unknown', 'some_font']);
  });

  it('dispose 釋放全部已解碼影像；透明暫代圖為合法 PNG 檔頭', async () => {
    const { runtime, unrefs } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    inj.dispose();
    expect(unrefs).toHaveLength(26);
    expect(Array.from(TRANSPARENT_1X1_PNG.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });
});

describe('PNG 完整性驗證 validatePng（B-01）', () => {
  const good = (): Uint8Array => png('x');
  const firstChunkEnd = 8 + 25; // 簽章＋IHDR

  it('合法 PNG 通過，且實際執行 zlib 解壓', async () => {
    const v = await validatePng(good());
    expect(v).toMatchObject({ ok: true, width: 1, height: 1, inflateChecked: true });
  });

  it('保留簽章＋IHDR 但截斷在 tEXt／IDAT 中間 → 失敗（不得為 ok）', async () => {
    const v = await validatePng(good().slice(0, firstChunkEnd + 14));
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/截斷|超出/);
    // 舊版只看前 24 bytes 的檢查會放行這種輸入；parsePngInfo 現在也會拒絕
    expect(parsePngInfo(good().slice(0, firstChunkEnd + 14))).toBeNull();
  });

  it('缺 IEND（在最後 chunk 前截斷）→ 失敗', async () => {
    const g = good();
    const v = await validatePng(g.slice(0, g.length - 12));
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/缺少 IEND/);
  });

  it('缺 IDAT → 失敗', async () => {
    const v = await validatePng(concat(SIG, ihdr(1, 1), chunk('IEND', new Uint8Array(0))));
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/缺少 IDAT/);
  });

  it('IDAT 資料被改一個位元組 → CRC 不符', async () => {
    const g = good().slice();
    const idatDataPos = firstChunkEnd + (12 + `${TAG_PREFIX}x`.length) + 8;
    g[idatDataPos + 2] = g[idatDataPos + 2]! ^ 0xff;
    const v = await validatePng(g);
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/CRC 不符/);
  });

  it('CRC 正確但 zlib 資料損毀（IDAT 內容為垃圾）→ 解壓失敗', async () => {
    const bad = concat(SIG, ihdr(1, 1), chunk('IDAT', Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8])), chunk('IEND', new Uint8Array(0)));
    const v = await validatePng(bad);
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/解壓/);
  });

  it('解壓長度與 IHDR 尺寸不符（宣稱 2×2 卻只有 1×1 資料）→ 失敗', async () => {
    const bad = concat(SIG, ihdr(2, 2), idatFor(1, 1), chunk('IEND', new Uint8Array(0)));
    const v = await validatePng(bad);
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/不符/);
  });

  it('IEND 後有多餘資料 → 失敗', async () => {
    const v = await validatePng(concat(good(), Uint8Array.from([0, 0])));
    expect(v.ok).toBe(false);
  });

  it('prepareSlotInjection：截斷的 PNG 回報 error，不送交 decodeImage、不得為 loaded', async () => {
    const { runtime, decoded } = fakeRuntime();
    const truncated = good().slice(0, firstChunkEnd + 14);
    const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_tail: { pngBytes: truncated, origin: 'cut.png' } } });
    const a = new FakeAsset('slot_tail');
    expect(inj.assetLoader(a)).toBe(false);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_tail')!;
    expect(r.status).toBe('error');
    expect(r.reason).toMatch(/無效的 PNG 檔頭或內容損毀/);
    expect(decoded).not.toContain('slot_tail');
    expect(a.applied).toBeNull();
  });
});

describe('PNG 語意驗證（B-01-R2，D9 ①～⑤）', () => {
  const iend = (): Uint8Array => chunk('IEND', new Uint8Array(0));
  /** 資料列：每列 filter byte＋rowBytes 個 0；`filters` 可指定各列 filter byte。 */
  function idatRows(h: number, rowBytes: number, filters: readonly number[] = []): Uint8Array {
    const raw = Buffer.alloc(h * (rowBytes + 1));
    for (let y = 0; y < h; y++) raw[y * (rowBytes + 1)] = filters[y] ?? 0;
    return chunk('IDAT', new Uint8Array(deflateSync(raw)));
  }
  const plte = (n: number): Uint8Array => chunk('PLTE', new Uint8Array(n * 3));


  it('合法的各種 colorType／bitDepth 組合都通過（含 indexed＋PLTE、灰階 1 bit）', async () => {
    const cases: Array<[number, number, number]> = [
      [8, 6, 4],
      [16, 6, 4],
      [8, 2, 3],
      [8, 0, 1],
      [1, 0, 1],
      [8, 4, 2],
    ];
    for (const [bd, ct, ch] of cases) {
      const rb = Math.ceil((3 * ch * bd) / 8);
      const v = await validatePng(concat(SIG, ihdrRaw(3, 2, bd, ct), idatRows(2, rb), iend()));
      expect(v.ok, `bd=${bd} ct=${ct}: ${String(v.reason)}`).toBe(true);
    }
    const idx = await validatePng(concat(SIG, ihdrRaw(3, 2, 8, 3), plte(4), idatRows(2, 3), iend()));
    expect(idx.ok).toBe(true);
  });

  it('① 不合法的 bitDepth／colorType 組合 → 拒絕', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 16, 3), tagChunk('bad'), plte(1), idatRows(1, 2), iend()), /組合不合法/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 4, 6), tagChunk('bad'), idatRows(1, 2), iend()), /組合不合法/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 7, 0), tagChunk('bad'), idatRows(1, 1), iend()), /組合不合法/);
  });

  it('① compression／filter method 非 0 → 拒絕', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6, 1), tagChunk('bad'), idatRows(1, 4), iend()), /compression method/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6, 0, 1), tagChunk('bad'), idatRows(1, 4), iend()), /filter method/);
  });

  it('① 未知的 colorType → 拒絕', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 5), tagChunk('bad'), idatRows(1, 4), iend()), /未知的色彩型別/);
  });

  it('④ 交錯（Adam7）一律拒絕；其他 interlace 值為不合法', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6, 0, 0, 1), tagChunk('bad'), idatRows(1, 4), iend()), /交錯/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6, 0, 0, 2), tagChunk('bad'), idatRows(1, 4), iend()), /interlace method 2/);
  });

  it('② colorType 3 缺 PLTE → 拒絕', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 3), tagChunk('bad'), idatRows(1, 1), iend()), /缺少 PLTE/);
  });

  it('② colorType 2 只有一個 PLTE 且位於第一個 IDAT 之後 → 拒絕（PLTE 順序）', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 2), tagChunk('bad'), idatRows(1, 3), plte(1), iend()), /PLTE 必須位於第一個 IDAT 之前/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6), tagChunk('bad'), idatRows(1, 4), plte(1), iend()), /PLTE 必須位於第一個 IDAT 之前/);
  });

  it('② PLTE 位於 IDAT 之後、重複、長度不合法、colorType 0／4 帶 PLTE → 拒絕', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 3), tagChunk('bad'), idatRows(1, 1), plte(1), iend()), /PLTE 必須位於第一個 IDAT 之前|缺少 PLTE/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 2), tagChunk('bad'), plte(1), idatRows(1, 3), plte(1), iend()), /PLTE 必須位於第一個 IDAT 之前|多個 PLTE/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 2), tagChunk('bad'), plte(1), plte(1), idatRows(1, 3), iend()), /多個 PLTE/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 3), tagChunk('bad'), chunk('PLTE', new Uint8Array(4)), idatRows(1, 1), iend()), /PLTE 長度/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 2, 3), tagChunk('bad'), plte(5), idatRows(1, 1), iend()), /超過 bitDepth/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 0), tagChunk('bad'), plte(1), idatRows(1, 1), iend()), /不得有 PLTE/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 4), tagChunk('bad'), plte(1), idatRows(1, 2), iend()), /不得有 PLTE/);
  });

  it('② 未知的 critical chunk → 拒絕；未知的 ancillary chunk 仍可通過', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6), tagChunk('bad'), chunk('ABCD', new Uint8Array(2)), idatRows(1, 4), iend()), /未知的 critical chunk ABCD/);
    const ok = await validatePng(concat(SIG, ihdrRaw(1, 1, 8, 6), chunk('abCD', new Uint8Array(2)), idatRows(1, 4), iend()));
    expect(ok.ok).toBe(true);
  });

  it('② chunk 型別含非字母位元組 → 拒絕', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6), tagChunk('bad'), chunk('AB1D', new Uint8Array(0)), idatRows(1, 4), iend()), /非字母/);
  });

  it('N-2 解壓資料遠超預期長度 → 立即中止並回報超過預期', async () => {
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6), tagChunk('bad'), idatRows(5000, 4), iend()), /解壓資料超過預期長度 5/);
  });

  it('B-1 Fail-Closed：缺少 DecompressionStream 時回報 error 且不呼叫 decodeImage（測試後還原）', async () => {
    const g = globalThis as { DecompressionStream?: unknown };
    const original = g.DecompressionStream;
    g.DecompressionStream = undefined;
    try {
      const v = await validatePng(png('nods'));
      // R4-2（PO D3）：低階 validatePng 缺少 DecompressionStream 改回 ok:false（原斷言為 ok:true）
      expect(v).toMatchObject({ ok: false, inflateChecked: false, width: 1, height: 1 });
      expect(v.reason).toMatch(/缺少 DecompressionStream/);
      const { runtime, decoded } = fakeRuntime();
      const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: png('nods'), origin: 'good.png' } } });
      const a = new FakeAsset('slot_nose');
      expect(inj.assetLoader(a)).toBe(false);
      const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
      expect(r.status).toBe('error');
      expect(r.reason).toMatch(/執行環境缺少 DecompressionStream，無法完整驗證/);
      expect(decoded).not.toContain('nods');
      expect(a.applied).toBeNull();
    } finally {
      g.DecompressionStream = original;
    }
    expect((globalThis as { DecompressionStream?: unknown }).DecompressionStream).toBe(original);
  });

  it('③ 掃描線 filter byte 超出 0～4（任一列）→ 拒絕，並指出列號', async () => {
    await expectRejected(concat(SIG, ihdrRaw(2, 3, 8, 6), tagChunk('bad'), idatRows(3, 8, [0, 1, 5]), iend()), /第 2 列 filter byte 5/);
    await expectRejected(concat(SIG, ihdrRaw(1, 1, 8, 6), tagChunk('bad'), idatRows(1, 4, [255]), iend()), /filter byte 255/);
    const good = await validatePng(concat(SIG, ihdrRaw(2, 5, 8, 6), idatRows(5, 8, [0, 1, 2, 3, 4]), iend()));
    expect(good.ok).toBe(true);
  });

  it('D10 ① 常數：寬高上限 2048、解壓上限由 2048×(2048×8+1) 推算', () => {
    expect(MAX_SLOT_PNG_DIMENSION).toBe(2048);
    expect(MAX_PIXEL_BYTES).toBe(8);
    expect(MAX_INFLATED_BYTES).toBe(2048 * (2048 * 8 + 1));
    expect(MAX_INFLATED_BYTES).toBe(33_556_480);
  });

  it('D10 ① 極大 IHDR（0x7fffffff×0x7fffffff）→ 拒絕、error、不呼叫 decodeImage', async () => {
    await expectRejected(concat(SIG, ihdrRaw(0x7fffffff, 0x7fffffff, 16, 6), tagChunk('bad'), idatRows(1, 4), iend()), /超過槽位上限/);
    await expectRejected(concat(SIG, ihdrRaw(0xffffffff, 1, 8, 6), tagChunk('bad'), idatRows(1, 4), iend()), /超出 PNG 規格上限|超過槽位上限/);
  });

  it('D10 ① 寬或高超過 2048（2049）→ 拒絕；恰為 2048 的 IHDR 不因尺寸被拒', async () => {
    await expectRejected(concat(SIG, ihdrRaw(2049, 1, 8, 6), tagChunk('bad'), idatRows(1, 8196), iend()), /超過槽位上限 2048×2048/);
    await expectRejected(concat(SIG, ihdrRaw(1, 2049, 8, 6), tagChunk('bad'), idatRows(2049, 4), iend()), /超過槽位上限 2048×2048/);
    expect(parsePngInfo(concat(SIG, ihdrRaw(2048, 2048, 8, 6), idatRows(1, 1), iend()))).toEqual({ width: 2048, height: 2048 });
  });

  it('D10 ② 解壓預算（調低）先於 expected 生效，並指出預算', async () => {
    const bytes = concat(SIG, ihdrRaw(1, 100, 8, 6), tagChunk('bad'), idatRows(100, 4), iend());
    const ok = await validatePng(bytes);
    expect(ok.ok).toBe(true); // 預設預算下合法（500 位元組）
    const v = await validatePng(bytes, { maxInflatedBytes: 100 });
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/超過解壓預算 100/);
    // 預算只能調低，不可超過常數
    const clamped = await validatePng(bytes, { maxInflatedBytes: Number.MAX_SAFE_INTEGER });
    expect(clamped.ok).toBe(true);
  });

  it('D10 ③ safeMul／safeAdd：超出安全整數、負數、非整數一律回傳 null', () => {
    expect(safeMul(3, 4)).toBe(12);
    expect(safeMul(0x7fffffff, 0x7fffffff)).toBeNull();
    expect(safeMul(2 ** 52, 4)).toBeNull();
    expect(safeMul(-1, 2)).toBeNull();
    expect(safeMul(1.5, 2)).toBeNull();
    expect(safeMul(Number.NaN, 2)).toBeNull();
    expect(safeAdd(1, 2)).toBe(3);
    expect(safeAdd(Number.MAX_SAFE_INTEGER, 1)).toBeNull();
    expect(safeAdd(Number.POSITIVE_INFINITY, 1)).toBeNull();
  });
});

describe('載入失敗清理（B-02）', () => {
  function countingRuntime(mode: 'loadError' | 'timeout') {
    const unrefs: string[] = [];
    let cleanups = 0;
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async (bytes) => {
        const tag = tagOf(bytes);
        return { unref: () => void unrefs.push(tag) };
      },
      createRive: (params) => {
        const inst: RiveInstanceLike = { stateMachineNames: [], viewModelInstance: null, cleanup: () => void (cleanups += 1) };
        if (mode === 'loadError') queueMicrotask(() => params.onLoadError('boom'));
        return inst;
      },
    };
    return { runtime, unrefs, cleanups: () => cleanups };
  }

  it('onLoadError：cleanup 實例一次，且 26 張影像各 unref 一次', async () => {
    const c = countingRuntime('loadError');
    await expect(createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime: c.runtime })).rejects.toBeInstanceOf(CatRiveLoadError);
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(26);
    expect(new Set(c.unrefs).size).toBe(26);
  });

  it('逾時：cleanup 實例一次、影像各 unref 一次', async () => {
    const c = countingRuntime('timeout');
    await expect(
      createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime: c.runtime, loadTimeoutMs: 20 }),
    ).rejects.toThrow(/逾時/);
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(26);
  });

  it('onLoadError 在 createRive 回傳前同步觸發：仍會 cleanup 實例一次', async () => {
    let cleanups = 0;
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async () => ({}),
      createRive: (params) => {
        params.onLoadError('sync boom');
        return { stateMachineNames: [], viewModelInstance: null, cleanup: () => void (cleanups += 1) };
      },
    };
    await expect(createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime })).rejects.toBeInstanceOf(CatRiveLoadError);
    expect(cleanups).toBe(1);
  });

  it('載入後初始化失敗（viewModelInstance 取值拋錯）：cleanup 並重新拋出', async () => {
    let cleanups = 0;
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async () => ({}),
      createRive: (params) => {
        queueMicrotask(() => params.onLoad());
        return {
          stateMachineNames: [],
          get viewModelInstance(): never {
            throw new Error('init fail');
          },
          cleanup: () => void (cleanups += 1),
        };
      },
    };
    await expect(createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime })).rejects.toThrow(/init fail/);
    expect(cleanups).toBe(1);
  });

  it('成功載入後 dispose 冪等：多次呼叫只 cleanup、unref 一次', async () => {
    const unrefs: string[] = [];
    let cleanups = 0;
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async (b) => ({ unref: () => void unrefs.push(tagOf(b)) }),
      createRive: (params) => {
        queueMicrotask(() => params.onLoad());
        return { stateMachineNames: ['CatMainSM'], viewModelInstance: null, cleanup: () => void (cleanups += 1) };
      },
    };
    const h = await createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime });
    h.dispose();
    h.dispose();
    expect(cleanups).toBe(1);
    expect(unrefs).toHaveLength(26);
  });
});

// ---------------------------------------------------------------------------
// Input 寫入
// ---------------------------------------------------------------------------

describe('ViewModel 屬性寫入 writeCatMainVMProperties', () => {
  it('14 個 VM 屬性依名稱與型別寫入並讀回；Trigger 被 fire', () => {
    const vm = contractVm();
    const res = writeCatMainVMProperties(vm, inputs13());
    expect(res.ok).toBe(true);
    expect(res.entries).toHaveLength(14);
    expect(vm.numbers.get('coreAnimIndex')).toBe(1);
    expect(vm.booleans.get('isHealthCritical')).toBe(true);
    expect(vm.numbers.get('lookY')).toBe(-0.25);
    expect(vm.numbers.get('bodyShapeIndex')).toBe(1);
    expect(vm.fired.get('blinkTrigger')).toBe(1);
    expect(res.entries.find((e) => e.name === 'blinkTrigger')!.status).toBe('fired');
    expect(res.entries.find((e) => e.name === 'coreAnimIndex')!.readBack).toBe(1);
  });

  it('blinkTrigger=false 不 fire', () => {
    const vm = contractVm();
    writeCatMainVMProperties(vm, inputs13({ blinkTrigger: false }));
    expect(vm.fired.get('blinkTrigger')).toBe(0);
  });

  it('負向：Runtime 缺少一個屬性名稱 → 拋 CatVmContractError，訊息含名稱', () => {
    const vm = new FakeVm(contractProps().filter((p) => p.name !== 'petTilt'));
    expect(() => writeCatMainVMProperties(vm, inputs13())).toThrow(CatVmContractError);
    const res = writeCatMainVMProperties(vm, inputs13(), { strict: false });
    expect(res.ok).toBe(false);
    expect(res.errors.join('|')).toMatch(/petTilt：Runtime 找不到/);
    // 其餘 12 項仍照常寫入，並非整批靜默略過
    expect(res.entries.filter((e) => e.status !== 'error')).toHaveLength(13);
  });

  it('負向：viewModelInstance 未綁定（null）→ 全部 error 並拋錯', () => {
    expect(() => writeCatMainVMProperties(null, inputs13())).toThrow(CatVmContractError);
    const res = writeCatMainVMProperties(null, inputs13(), { strict: false });
    expect(res.ok).toBe(false);
    expect(res.entries.every((e) => e.status === 'error')).toBe(true);
    expect(res.errors.join('|')).toMatch(/viewModelInstance 未綁定/);
  });

  it('負向：型別不符（isSleeping 在 Runtime 為 number）→ 回報型別不符且不寫入', () => {
    const vm = new FakeVm(contractProps().map((p) => (p.name === 'isSleeping' ? { name: 'isSleeping', type: TYPE_STR.Number } : p)));
    const res = writeCatMainVMProperties(vm, inputs13(), { strict: false });
    const e = res.entries.find((x) => x.name === 'isSleeping')!;
    expect(e.status).toBe('error');
    expect(e.runtimeType).toBe('Number');
    expect(e.reason).toMatch(/型別不符：契約 Boolean，Runtime Number/);
    expect(vm.numbers.get('isSleeping')).toBe(0);
  });

  it('負向：值型別錯誤（NaN、布林給 Number）回報錯誤', () => {
    const vm = contractVm();
    const bad = { ...inputs13(), lookX: Number.NaN, coreAnimIndex: true as unknown as number };
    const res = writeCatMainVMProperties(vm, bad, { strict: false });
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
    expect(res.errors.join('|')).toMatch(/lookX.*有限數字/);
    expect(res.errors.join('|')).toMatch(/coreAnimIndex.*有限數字/);
  });

  it('讀回值不一致（Runtime 吞掉寫入）回報錯誤', () => {
    class Stubborn extends FakeVm {
      override number(path: string): { value: number } | null {
        const base = super.number(path);
        if (!base || path !== 'tailStateIndex') return base;
        return {
          get value(): number {
            return 99;
          },
          set value(_x: number) {
            /* 忽略寫入 */
          },
        };
      }
    }
    const vm = new Stubborn(contractProps());
    const res = writeCatMainVMProperties(vm, inputs13(), { strict: false });
    expect(res.errors.join('|')).toMatch(/tailStateIndex：讀回值 99/);
  });
});

describe('契約比對 checkViewModelContract', () => {
  it('完整 14 VM 屬性通過', () => {
    const r = checkViewModelContract(contractVm());
    expect(r.ok).toBe(true);
    expect(r.entries).toHaveLength(14);
    expect(r.extraRuntimeProperties).toEqual([]);
  });
  it('多出未知屬性或缺項均不通過', () => {
    const extra = new FakeVm([...contractProps(), { name: 'mystery', type: TYPE_STR.Number }]);
    const r1 = checkViewModelContract(extra);
    expect(r1.ok).toBe(false);
    expect(r1.extraRuntimeProperties).toEqual([{ name: 'mystery', runtimeType: 'Number' }]);
    const r2 = checkViewModelContract(new FakeVm(contractProps().slice(1)));
    expect(r2.ok).toBe(false);
    expect(r2.entries[0]!.reason).toMatch(/找不到/);
  });
  it('viewModelInstance 為 null：整體不通過、13 項皆失敗', () => {
    const r = checkViewModelContract(null);
    expect(r.ok).toBe(false);
    expect(r.entries.every((e) => !e.ok)).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// createCatRiveWeb 整合（假 Runtime）
// ---------------------------------------------------------------------------

describe('createCatRiveWeb（假 Runtime）', () => {
  it('載入成功：診斷含 Runtime 版本、Artboard、State Machine、VM 屬性清單與槽位報告', async () => {
    const { runtime } = fakeRuntime();
    const h = await createCatRiveWeb({
      canvas: {},
      rivBytes: new Uint8Array([1, 2, 3]),
      slotImages: { sources: fullSources() },
      runtime,
    });
    const d = h.diagnostics;
    expect(d.runtime).toEqual({ packageName: 'fake-rive', version: '0.0.0-fake' });
    expect(d.artboard).toBe('ShinuanCatRoot');
    expect(d.artboardMatches).toBe(true);
    expect(d.stateMachineFound).toBe(true);
    expect(d.viewModelBound).toBe(true);
    expect(d.viewModelName).toBe('CatMainVM');
    expect(d.properties).toHaveLength(14);
    expect(d.properties[0]).toEqual({ name: 'coreAnimIndex', type: 'Number', typeName: 'number' });
    expect(d.contract.ok).toBe(true);
    expect(d.slotInjection.slots.every((s) => s.status === 'loaded')).toBe(true);
    expect(h.writeProperties(inputs13()).ok).toBe(true);
    expect(h.readProperties()['coreAnimIndex']).toBe(1);
    h.dispose();
  });

  it('initialBodyShapeIndex：於 onLoad 返回前（第一格之前）寫入；未提供時維持預設 0', async () => {
    const mountWith = async (initialBodyShapeIndex?: number) => {
      const vm = contractVm();
      const base = fakeRuntime({ vm }).runtime;
      let atFirstFrame: number | undefined;
      const runtime: RiveRuntimeFacade = {
        ...base,
        createRive: (p) => base.createRive({ ...p, onLoad: () => { p.onLoad(); atFirstFrame = vm.numbers.get('bodyShapeIndex'); } }),
      };
      const h = await createCatRiveWeb({
        canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime,
        ...(initialBodyShapeIndex === undefined ? {} : { initialBodyShapeIndex }),
      });
      h.dispose();
      return atFirstFrame;
    };
    expect(await mountWith(1)).toBe(1);
    expect(await mountWith(0)).toBe(0);
    expect(await mountWith()).toBe(0);
  });

  it('initialBodyShapeIndex 寫入拋錯 → 拋 CatRiveLoadError 並釋放影像', async () => {
    const vm = contractVm();
    vm.number = () => { throw new Error('vm boom'); };
    const { runtime, unrefs } = fakeRuntime({ vm });
    await expect(
      createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime, initialBodyShapeIndex: 1 }),
    ).rejects.toBeInstanceOf(CatRiveLoadError);
    expect(unrefs).toHaveLength(26);
  });

  it('Artboard 名稱不符時 diagnostics 標示 artboardMatches=false', async () => {
    const { runtime } = fakeRuntime({ artboard: 'Other' });
    const h = await createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime });
    expect(h.diagnostics.artboardMatches).toBe(false);
    expect(h.diagnostics.artboard).toBe('Other');
  });

  it('Runtime 回報載入失敗 → 拋 CatRiveLoadError 並釋放影像', async () => {
    const { runtime, unrefs } = fakeRuntime({ loadError: true });
    await expect(
      createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime }),
    ).rejects.toBeInstanceOf(CatRiveLoadError);
    expect(unrefs).toHaveLength(26);
  });

  it('載入逾時 → 拋 CatRiveLoadError', async () => {
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async () => ({}),
      createRive: () => ({ stateMachineNames: [], viewModelInstance: null }),
    };
    await expect(
      createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime, loadTimeoutMs: 20 }),
    ).rejects.toThrow(/逾時/);
  });
});
