import { deflateSync } from 'node:zlib';
import { SLOT_NAMES } from '@shinuan/cat-compositor';
import { expect } from 'vitest';
import { CAT_MAIN_SM_INPUTS } from '@shinuan/cat-rive-bridge';
import {
  RUNTIME_INPUT_TYPE_NUMBERS,
  prepareSlotInjection,
  validatePng,
  type DecodedImageLike,
  type RiveCreateParams,
  type RiveFileAssetLike,
  type RiveInstanceLike,
  type RiveRuntimeFacade,
  type SlotImageSet,
  type StateMachineInputLike,
} from '../src/index';

// 共用測試輔助（自 cat-rive-web.test.ts 原樣搬出，行為不變；供解壓炸彈序列測試檔共用）。

export class FakeInput implements StateMachineInputLike {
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

export const TYPE_NUM = { Number: 56, Boolean: 59, Trigger: 58 } as const;

export function contractInputs(): FakeInput[] {
  return CAT_MAIN_SM_INPUTS.map((s) => new FakeInput(s.name, TYPE_NUM[s.type]));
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
  const m = /tag=(\w+)/.exec(new TextDecoder('latin1').decode(bytes));
  return m?.[1] ?? '';
}

export function fullSources(): SlotImageSet['sources'] {
  return Object.fromEntries(SLOT_NAMES.map((s) => [s, { pngBytes: png(s), origin: `fake/${s}.png` }]));
}

export interface FakeRuntimeOptions {
  readonly decodeFailsFor?: ReadonlySet<string>;
  readonly requestedAssets?: readonly RiveFileAssetLike[];
  readonly riveInputs?: StateMachineInputLike[];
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
  expect(SLOT_NAMES as readonly string[], '標籤不得與其他槽位 PNG 標籤相同').not.toContain(tag);
  const { runtime, decoded } = fakeRuntime();
  const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: bytes, origin: 'bad.png' } } });
  inj.assetLoader(new FakeAsset('slot_nose'));
  const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
  expect(r.status).toBe('error');
  expect(decoded).not.toContain(tag);
}
