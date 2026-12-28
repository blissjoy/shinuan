import { deflateSync } from 'node:zlib';
import { FACE_LINE_SLOT_NAMES, SLOT_NAMES } from '@shinuan/cat-compositor';
import { expect } from 'vitest';
import { CAT_MAIN_VM_PROPERTIES } from '@shinuan/cat-rive-bridge';
import {
  prepareSlotInjection,
  validatePng,
  type DecodedImageLike,
  type RiveCreateParams,
  type RiveFileAssetLike,
  type RiveInstanceLike,
  type RiveRuntimeFacade,
  type SlotImageSet,
  type ViewModelInstanceLike,
  type ViewModelPropertyInfo,
  type VmBooleanLike,
  type VmNumberLike,
  type VmTriggerLike,
} from '../src/index';

// 共用測試輔助（供解壓炸彈序列測試檔共用）。ADR-004：Fake Runtime 改為 ViewModel（Data Binding）。

/** Runtime `DataType` 字串（Rive Web 2.52.0）。 */
export const TYPE_STR = { Number: 'number', Boolean: 'boolean', Trigger: 'trigger' } as const;

/** 假 ViewModelInstance：以屬性清單建立；Number／Boolean 保存值，Trigger 計次。 */
export class FakeVm implements ViewModelInstanceLike {
  readonly viewModelName = 'CatMainVM';
  readonly numbers = new Map<string, number>();
  readonly booleans = new Map<string, boolean>();
  readonly fired = new Map<string, number>();
  constructor(readonly properties: readonly ViewModelPropertyInfo[]) {
    for (const p of properties) {
      if (p.type === TYPE_STR.Number) this.numbers.set(p.name, 0);
      else if (p.type === TYPE_STR.Boolean) this.booleans.set(p.name, false);
      else if (p.type === TYPE_STR.Trigger) this.fired.set(p.name, 0);
    }
  }
  /** 依名稱找第一個符合「名稱＋型別」的屬性；型別不符回 null（與 Runtime 行為一致）。 */
  private has(path: string, type: string): boolean {
    return this.properties.some((p) => p.name === path && p.type === type);
  }
  number(path: string): VmNumberLike | null {
    if (!this.has(path, TYPE_STR.Number)) return null;
    const m = this.numbers;
    return {
      get value(): number {
        return m.get(path) ?? 0;
      },
      set value(x: number) {
        m.set(path, x);
      },
    };
  }
  boolean(path: string): VmBooleanLike | null {
    if (!this.has(path, TYPE_STR.Boolean)) return null;
    const m = this.booleans;
    return {
      get value(): boolean {
        return m.get(path) ?? false;
      },
      set value(x: boolean) {
        m.set(path, x);
      },
    };
  }
  trigger(path: string): VmTriggerLike | null {
    if (!this.has(path, TYPE_STR.Trigger)) return null;
    const f = this.fired;
    return { trigger: () => void f.set(path, (f.get(path) ?? 0) + 1) };
  }
}

/** 契約 14 屬性（名稱與型別皆依 CAT_MAIN_VM_PROPERTIES）。 */
export function contractProps(): ViewModelPropertyInfo[] {
  return CAT_MAIN_VM_PROPERTIES.map((s) => ({ name: s.name, type: TYPE_STR[s.type] }));
}

export function contractVm(): FakeVm {
  return new FakeVm(contractProps());
}

export class FakeAsset implements RiveFileAssetLike {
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

/** 以 node:zlib 產生合法 PNG（RGBA 1×1），並以 tEXt chunk 附上標籤供假 decodeImage 辨識。 */
export function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}
export function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
export const SIG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export function ihdr(w: number, h: number): Uint8Array {
  const d = new Uint8Array(13);
  const dv = new DataView(d.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  d[8] = 8;
  d[9] = 6;
  return chunk('IHDR', d);
}
export function idatFor(w: number, h: number): Uint8Array {
  return chunk('IDAT', new Uint8Array(deflateSync(Buffer.alloc(h * (w * 4 + 1)))));
}
export const TAG_PREFIX = 'tag=';
export function png(tag: string): Uint8Array {
  return concat(SIG, ihdr(1, 1), chunk('tEXt', new TextEncoder().encode(`${TAG_PREFIX}${tag}`)), idatFor(1, 1), chunk('IEND', new Uint8Array(0)));
}
export function tagOf(bytes: Uint8Array): string {
  // 不用展開運算子，避免大型輸入超出呼叫堆疊
  const text = new TextDecoder('latin1').decode(bytes);
  const at = text.indexOf(`tEXt${TAG_PREFIX}`);
  if (at < 0) return '';
  // 依 chunk 長度取值，避免把緊接在後的 CRC 位元組當成標籤
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(at - 4);
  return text.slice(at + 4 + TAG_PREFIX.length, at + 4 + length);
}

/** 17 基本槽＋9 張必備的嘴線與閉眼線（26 槽）。 */
export const REQUIRED_NAMES = [...SLOT_NAMES, ...FACE_LINE_SLOT_NAMES] as const;

export function fullSources(): SlotImageSet['sources'] {
  return Object.fromEntries(REQUIRED_NAMES.map((s) => [s, { pngBytes: png(s), origin: `fake/${s}.png` }]));
}

export interface FakeRuntimeOptions {
  readonly decodeFailsFor?: ReadonlySet<string>;
  readonly requestedAssets?: readonly RiveFileAssetLike[];
  /** 注入的 viewModelInstance；未提供用契約 14 屬性；傳 `null` 代表 autoBind 失敗。 */
  readonly vm?: ViewModelInstanceLike | null;
  readonly artboard?: string;
  readonly stateMachines?: string[];
  readonly loadError?: boolean;
}

export function fakeRuntime(opt: FakeRuntimeOptions = {}): { runtime: RiveRuntimeFacade; unrefs: string[]; decoded: string[] } {
  const unrefs: string[] = [];
  const decoded: string[] = [];
  const runtime: RiveRuntimeFacade = {
    packageName: 'fake-rive',
    version: '0.0.0-fake',
    async decodeImage(bytes) {
      const tag = tagOf(bytes);
      if (opt.decodeFailsFor?.has(tag)) throw new Error(`bad png for ${tag}`);
      decoded.push(tag);
      return { unref: () => void unrefs.push(tag) };
    },
    createRive(params: RiveCreateParams): RiveInstanceLike {
      const inst: RiveInstanceLike = {
        activeArtboard: opt.artboard ?? 'ShinuanCatRoot',
        stateMachineNames: opt.stateMachines ?? ['CatMainSM'],
        viewModelInstance: opt.vm === undefined ? contractVm() : opt.vm,
        cleanup: () => undefined,
      };
      queueMicrotask(() => {
        if (opt.loadError) {
          params.onLoadError('boom');
          return;
        }
        for (const a of opt.requestedAssets ?? REQUIRED_NAMES.map((s) => new FakeAsset(s))) params.assetLoader(a, new Uint8Array());
        params.onLoad();
      });
      return inst;
    },
  };
  return { runtime, unrefs, decoded };
}

export function ihdrRaw(w: number, h: number, bitDepth: number, colorType: number, comp = 0, filt = 0, interlace = 0): Uint8Array {
  const d = new Uint8Array(13);
  const dv = new DataView(d.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  d[8] = bitDepth;
  d[9] = colorType;
  d[10] = comp;
  d[11] = filt;
  d[12] = interlace;
  return chunk('IHDR', d);
}
export const tagChunk = (tag: string): Uint8Array => chunk('tEXt', new TextEncoder().encode(`${TAG_PREFIX}${tag}`));

/** 驗證回報錯誤，且經 prepareSlotInjection 時不會呼叫 decodeImage、狀態為 error。 */
export async function expectRejected(bytes: Uint8Array, reason: RegExp): Promise<void> {
  const v = await validatePng(bytes);
  expect(v.ok, `應拒絕，reason=${String(v.reason)}`).toBe(false);
  expect(v.reason).toMatch(reason);
  // 以實際被拒絕那張 PNG 的 tEXt 標籤判斷是否被解碼（不再寫死 'bad'）。
  const tag = tagOf(bytes);
  expect(tag, '被拒絕的 PNG 必須帶有可辨識的 tEXt 標籤').not.toBe('');
  expect(REQUIRED_NAMES as readonly string[], '標籤不得與其他槽位 PNG 標籤相同').not.toContain(tag);
  const { runtime, decoded } = fakeRuntime();
  const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: bytes, origin: 'bad.png' } } });
  inj.assetLoader(new FakeAsset('slot_nose'));
  const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
  expect(r.status).toBe('error');
  expect(decoded).not.toContain(tag);
}
