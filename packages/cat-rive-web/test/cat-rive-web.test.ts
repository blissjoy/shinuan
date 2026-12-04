import { describe, expect, it } from 'vitest';
import { SLOT_NAMES } from '@shinuan/cat-compositor';
import { CAT_MAIN_SM_INPUTS, type CatMainSMInputs } from '@shinuan/cat-rive-bridge';
import {
  CatInputContractError,
  CatRiveLoadError,
  RUNTIME_INPUT_TYPE_NUMBERS,
  TRANSPARENT_1X1_PNG,
  checkInputContract,
  createCatRiveWeb,
  parsePngInfo,
  prepareSlotInjection,
  writeCatMainSMInputs,
  type DecodedImageLike,
  type RiveCreateParams,
  type RiveFileAssetLike,
  type RiveInstanceLike,
  type RiveRuntimeFacade,
  type SlotImageSet,
  type StateMachineInputLike,
} from '../src/index';

// ---------------------------------------------------------------------------
// 假 Runtime
// ---------------------------------------------------------------------------

class FakeInput implements StateMachineInputLike {
  fired = 0;
  private v: number | boolean;
  constructor(
    readonly name: string,
    readonly type: number,
  ) {
    this.v = type === RUNTIME_INPUT_TYPE_NUMBERS.Boolean ? false : 0;
  }
  get value(): number | boolean {
    return this.v;
  }
  set value(x: number | boolean) {
    this.v = x;
  }
  fire(): void {
    this.fired += 1;
  }
}

const TYPE_NUM = { Number: 56, Boolean: 59, Trigger: 58 } as const;

function contractInputs(): FakeInput[] {
  return CAT_MAIN_SM_INPUTS.map((s) => new FakeInput(s.name, TYPE_NUM[s.type]));
}

function inputs12(over: Partial<CatMainSMInputs> = {}): CatMainSMInputs {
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
    ...over,
  };
}

class FakeAsset implements RiveFileAssetLike {
  applied: DecodedImageLike | null = null;
  constructor(
    readonly name: string,
    readonly isImage = true,
    private readonly throwOnSet = false,
  ) {}
  setRenderImage(image: DecodedImageLike): void {
    if (this.throwOnSet) throw new Error('fake setRenderImage failure');
    this.applied = image;
  }
}

/** 假 PNG：合法簽章＋IHDR（1×1）共 33 位元組，其後附上標籤文字供假 decodeImage 辨識。 */
const FAKE_HEADER = 33;
function png(tag: string): Uint8Array {
  const head = new Uint8Array(FAKE_HEADER);
  head.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1]);
  const text = new TextEncoder().encode(tag);
  const out = new Uint8Array(FAKE_HEADER + text.length);
  out.set(head);
  out.set(text, FAKE_HEADER);
  return out;
}

function fullSources(): SlotImageSet['sources'] {
  return Object.fromEntries(SLOT_NAMES.map((s) => [s, { pngBytes: png(s), origin: `fake/${s}.png` }]));
}

interface FakeRuntimeOptions {
  readonly decodeFailsFor?: ReadonlySet<string>;
  readonly requestedAssets?: readonly RiveFileAssetLike[];
  readonly riveInputs?: StateMachineInputLike[];
  readonly artboard?: string;
  readonly stateMachines?: string[];
  readonly loadError?: boolean;
}

function fakeRuntime(opt: FakeRuntimeOptions = {}): { runtime: RiveRuntimeFacade; unrefs: string[]; decoded: string[] } {
  const unrefs: string[] = [];
  const decoded: string[] = [];
  const runtime: RiveRuntimeFacade = {
    packageName: 'fake-rive',
    version: '0.0.0-fake',
    async decodeImage(bytes) {
      const tag = new TextDecoder().decode(bytes.slice(FAKE_HEADER));
      if (opt.decodeFailsFor?.has(tag)) throw new Error(`bad png for ${tag}`);
      decoded.push(tag);
      return { unref: () => void unrefs.push(tag) };
    },
    createRive(params: RiveCreateParams): RiveInstanceLike {
      const inst: RiveInstanceLike = {
        activeArtboard: opt.artboard ?? 'ShinuanCatRoot',
        stateMachineNames: opt.stateMachines ?? ['CatMainSM'],
        stateMachineInputs: () => opt.riveInputs ?? contractInputs(),
        cleanup: () => undefined,
      };
      queueMicrotask(() => {
        if (opt.loadError) {
          params.onLoadError('boom');
          return;
        }
        for (const a of opt.requestedAssets ?? SLOT_NAMES.map((s) => new FakeAsset(s))) params.assetLoader(a, new Uint8Array());
        params.onLoad();
      });
      return inst;
    },
  };
  return { runtime, unrefs, decoded };
}

// ---------------------------------------------------------------------------
// 槽位
// ---------------------------------------------------------------------------

describe('槽位注入 prepareSlotInjection', () => {
  it('17 個槽位全部提供且被 .riv 請求：逐槽 loaded，且 setRenderImage 實際被呼叫', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    const assets = SLOT_NAMES.map((s) => new FakeAsset(s));
    for (const a of assets) expect(inj.assetLoader(a)).toBe(true);
    const res = inj.finalize();
    expect(res.slots).toHaveLength(17);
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
    const assets = SLOT_NAMES.map((s) => new FakeAsset(s));
    for (const a of assets) inj.assetLoader(a);
    const res = inj.finalize();
    const nose = res.slots.find((r) => r.slot === 'slot_nose')!;
    expect(nose.status).toBe('missing');
    expect(nose.origin).toBeNull();
    expect(nose.reason).toMatch(/未提供/);
    expect(assets.find((a) => a.name === 'slot_nose')!.applied).toBeNull();
    expect(res.slots.filter((r) => r.status === 'loaded')).toHaveLength(16);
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

  it('損毀 PNG（無效檔頭）：回報 error 並說明，不得被誤報為 loaded，也不送交 decodeImage', async () => {
    const { runtime, decoded } = fakeRuntime();
    const sources = { ...fullSources(), slot_nose: { pngBytes: new Uint8Array([1, 2, 3, 4]), origin: 'broken.png' } };
    const inj = await prepareSlotInjection(runtime, { sources });
    const a = new FakeAsset('slot_nose');
    expect(inj.assetLoader(a)).toBe(false);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
    expect(r.status).toBe('error');
    expect(r.reason).toMatch(/無效的 PNG 檔頭/);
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
    expect(parsePngInfo(new Uint8Array(40))).toBeNull();
  });

  it('setRenderImage 拋錯回報 error', async () => {
    const { runtime } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    expect(inj.assetLoader(new FakeAsset('slot_tail', true, true))).toBe(false);
    const r = inj.finalize().slots.find((x) => x.slot === 'slot_tail')!;
    expect(r.status).toBe('error');
    expect(r.reason).toMatch(/setRenderImage 拋錯.*fake setRenderImage failure/);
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
    expect(unrefs).toHaveLength(17);
    expect(Array.from(TRANSPARENT_1X1_PNG.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });
});

// ---------------------------------------------------------------------------
// Input 寫入
// ---------------------------------------------------------------------------

describe('Input 寫入 writeCatMainSMInputs', () => {
  it('12 個 Input 依名稱與型別寫入並讀回；Trigger 被 fire', () => {
    const ins = contractInputs();
    const res = writeCatMainSMInputs(ins, inputs12());
    expect(res.ok).toBe(true);
    expect(res.entries).toHaveLength(12);
    const by = new Map(ins.map((i) => [i.name, i]));
    expect(by.get('coreAnimIndex')!.value).toBe(1);
    expect(by.get('isHealthCritical')!.value).toBe(true);
    expect(by.get('lookY')!.value).toBe(-0.25);
    expect(by.get('blinkTrigger')!.fired).toBe(1);
    expect(res.entries.find((e) => e.name === 'blinkTrigger')!.status).toBe('fired');
    expect(res.entries.find((e) => e.name === 'coreAnimIndex')!.readBack).toBe(1);
  });

  it('blinkTrigger=false 不 fire', () => {
    const ins = contractInputs();
    writeCatMainSMInputs(ins, inputs12({ blinkTrigger: false }));
    expect(ins.find((i) => i.name === 'blinkTrigger')!.fired).toBe(0);
  });

  it('負向：Runtime 缺少一個 Input 名稱 → 拋 CatInputContractError，訊息含名稱', () => {
    const ins = contractInputs().filter((i) => i.name !== 'petTilt');
    expect(() => writeCatMainSMInputs(ins, inputs12())).toThrow(CatInputContractError);
    const res = writeCatMainSMInputs(ins, inputs12(), { strict: false });
    expect(res.ok).toBe(false);
    expect(res.errors.join('|')).toMatch(/petTilt：Runtime 找不到/);
    // 其餘 11 項仍照常寫入，並非整批靜默略過
    expect(res.entries.filter((e) => e.status !== 'error')).toHaveLength(11);
  });

  it('負向：型別不符（isSleeping 在 Runtime 為 Number）→ 回報型別不符且不寫入', () => {
    const ins = contractInputs().map((i) => (i.name === 'isSleeping' ? new FakeInput('isSleeping', TYPE_NUM.Number) : i));
    const res = writeCatMainSMInputs(ins, inputs12(), { strict: false });
    const e = res.entries.find((x) => x.name === 'isSleeping')!;
    expect(e.status).toBe('error');
    expect(e.runtimeType).toBe('Number');
    expect(e.reason).toMatch(/型別不符：契約 Boolean，Runtime Number/);
    expect(ins.find((i) => i.name === 'isSleeping')!.value).toBe(0);
  });

  it('負向：值型別錯誤（NaN、布林給 Number）回報錯誤', () => {
    const ins = contractInputs();
    const bad = { ...inputs12(), lookX: Number.NaN, coreAnimIndex: true as unknown as number };
    const res = writeCatMainSMInputs(ins, bad, { strict: false });
    expect(res.errors.length).toBeGreaterThanOrEqual(2);
    expect(res.errors.join('|')).toMatch(/lookX.*有限數字/);
    expect(res.errors.join('|')).toMatch(/coreAnimIndex.*有限數字/);
  });

  it('讀回值不一致（Runtime 吞掉寫入）回報錯誤', () => {
    class Stubborn extends FakeInput {
      override set value(_x: number | boolean) {
        /* 忽略寫入 */
      }
      override get value(): number | boolean {
        return 99;
      }
    }
    const ins = contractInputs().map((i) => (i.name === 'tailStateIndex' ? new Stubborn(i.name, i.type) : i));
    const res = writeCatMainSMInputs(ins, inputs12(), { strict: false });
    expect(res.errors.join('|')).toMatch(/tailStateIndex：讀回值 99/);
  });
});

describe('契約比對 checkInputContract', () => {
  it('完整 12 Inputs 通過', () => {
    const r = checkInputContract(contractInputs());
    expect(r.ok).toBe(true);
    expect(r.entries).toHaveLength(12);
    expect(r.extraRuntimeInputs).toEqual([]);
  });
  it('多出未知 Input 或缺項均不通過', () => {
    const extra = [...contractInputs(), new FakeInput('mystery', TYPE_NUM.Number)];
    const r1 = checkInputContract(extra);
    expect(r1.ok).toBe(false);
    expect(r1.extraRuntimeInputs).toEqual([{ name: 'mystery', runtimeType: 'Number' }]);
    const r2 = checkInputContract(contractInputs().slice(1));
    expect(r2.ok).toBe(false);
    expect(r2.entries[0]!.reason).toMatch(/找不到/);
  });
});

// ---------------------------------------------------------------------------
// createCatRiveWeb 整合（假 Runtime）
// ---------------------------------------------------------------------------

describe('createCatRiveWeb（假 Runtime）', () => {
  it('載入成功：診斷含 Runtime 版本、Artboard、State Machine、Input 清單與槽位報告', async () => {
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
    expect(d.inputs).toHaveLength(12);
    expect(d.inputs[0]).toEqual({ name: 'coreAnimIndex', type: 'Number', typeNumber: 56 });
    expect(d.contract.ok).toBe(true);
    expect(d.slotInjection.slots.every((s) => s.status === 'loaded')).toBe(true);
    expect(h.writeInputs(inputs12()).ok).toBe(true);
    h.dispose();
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
    expect(unrefs).toHaveLength(17);
  });

  it('載入逾時 → 拋 CatRiveLoadError', async () => {
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async () => ({}),
      createRive: () => ({ stateMachineNames: [], stateMachineInputs: () => [] }),
    };
    await expect(
      createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: {} }, runtime, loadTimeoutMs: 20 }),
    ).rejects.toThrow(/逾時/);
  });
});
