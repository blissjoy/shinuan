/**
 * 原生 PNG 編解碼包裝（ADR-005 §4、§6）：純 TS，不 import react-native／react-native-nitro-modules／`../codec/png`。
 *
 * - 原生實體由參數（getter）注入；任何原生失敗一律轉成 {@link CompositingError}，**不退回 TS 編解碼**（D7）。
 * - 解碼：原生自有環形緩衝區（R = 2）。{@link ComposeCodec.decodeEach} 以管線深度 ≤ R 逐張發出請求，
 *   每張結果只在同步的 `consume` 回呼內有效；第 n 張 `consume` 返回後才發出第 n+2 張（它會重用同一塊記憶體）。
 *   不論成功或失敗，結束時都會呼叫 `releaseDecodeBuffers()`。
 * - 編碼：逐槽 `await`（在途請求 ≤ 1）；同一行程第一次寫入各目錄（slot／card）前，各自只清空自己的目錄一次。
 */
import type { RgbaImage } from '@shinuan/cat-compositor';
import { CompositingError } from '../compose/kitten-compositor';

// ---------------------------------------------------------------- 原生介面（結構型別，與 ShinuanPngCodec.nitro.ts 相容）

export type CodecTarget = 'slot' | 'card';

export interface NativeDecoded {
  readonly width: number;
  readonly height: number;
  readonly data: ArrayBuffer;
  readonly seq: number;
}

export interface NativePngCodecApi {
  decodeResource(resName: string): Promise<NativeDecoded>;
  decodeBytes(png: ArrayBuffer): Promise<NativeDecoded>;
  releaseDecodeBuffers(): Promise<void>;
  encodePngToFile(rgba: ArrayBuffer, width: number, height: number, target: CodecTarget, fileName: string): Promise<string>;
  clearDir(target: CodecTarget): Promise<void>;
  removeFile(target: CodecTarget, fileName: string): Promise<void>;
}

// ---------------------------------------------------------------- 錯誤碼對映（ADR-005 §3.2）

export const NATIVE_ERROR_CODES = [
  'E_RES_NOT_FOUND',
  'E_FILE_NOT_FOUND',
  'E_PNG_DECODE',
  'E_PNG_SIZE',
  'E_PNG_ENCODE',
  'E_FILE_WRITE',
  'E_FILE_NAME',
  'E_READ_TOO_LARGE',
  'E_INTERNAL',
  'E_MODULE_MISSING',
] as const;
export type NativeCodecErrorCode = (typeof NATIVE_ERROR_CODES)[number];

/** 契約 §3.3：找不到為 `missing`，其餘為 `error`。 */
export type SlotStatus = 'missing' | 'error';

export interface NativeCodecError {
  readonly code: NativeCodecErrorCode;
  readonly slotStatus: SlotStatus;
  readonly reason: string;
}

const REASON_MAX = 160;

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** 把任意原生拒絕轉成 {@link NativeCodecError}；訊息中找不到已知錯誤碼者視為 `E_INTERNAL`。 */
export function toNativeCodecError(e: unknown, fallback: NativeCodecErrorCode = 'E_INTERNAL'): NativeCodecError {
  const text = errText(e);
  const m = /(E_[A-Z_]+)\s*:\s*([\s\S]*)/.exec(text);
  let code: NativeCodecErrorCode = fallback;
  let reason = text;
  if (m && (NATIVE_ERROR_CODES as readonly string[]).includes(m[1]!)) {
    code = m[1] as NativeCodecErrorCode;
    reason = m[2] ?? '';
  }
  const slotStatus: SlotStatus = code === 'E_RES_NOT_FOUND' || code === 'E_FILE_NOT_FOUND' ? 'missing' : 'error';
  return { code, slotStatus, reason: reason.slice(0, REASON_MAX) };
}

function describe(err: NativeCodecError): string {
  return `${err.code}［${err.slotStatus}］: ${err.reason}`;
}

// ---------------------------------------------------------------- 對外型別

export type AssetSource =
  | { readonly kind: 'resource'; readonly resName: string }
  | { readonly kind: 'bytes'; readonly png: Uint8Array };

export interface DecodeEachItem {
  readonly layerName: string;
  readonly source: AssetSource;
}

export interface DecodeEachTimings {
  readonly count: number;
  /** 等待原生解碼結果的時間總和。 */
  readonly nativeDecodeMs: number;
  /** `consume` 回呼（素材池深拷貝）時間總和。 */
  readonly consumeMs: number;
}

export interface ComposeCodec {
  /** 依序解碼，逐張同步交給 consume；`img.data` 只在 consume 執行期間有效（ADR-005 §4.1）。 */
  decodeEach(items: ReadonlyArray<DecodeEachItem>, consume: (layerName: string, img: RgbaImage) => void): Promise<DecodeEachTimings>;
  /** 編碼並寫入槽位目錄（同一行程第一次寫入前清空該目錄）。 */
  writeSlotPng(img: RgbaImage, uniqueName: string): Promise<{ fileUri: string; fileName: string }>;
  /** 編碼並寫入卡牌目錄（同一行程第一次寫入前清空該目錄）；回傳 `file://` URI。 */
  writeCardPng(img: RgbaImage, kittenId: string): Promise<string>;
  /** 刪除槽位檔（不存在視為成功）。 */
  removeSlotFile(fileName: string): Promise<void>;
  /** 刪除卡牌檔（不存在視為成功）。 */
  removeCardFile(fileName: string): Promise<void>;
}

export interface ComposeCodecOptions {
  readonly now?: () => number;
  /** 槽位目錄首次清除耗時（供 `STAGE_TIMING` 的 slotClear）。 */
  readonly onSlotClear?: (ms: number) => void;
  readonly warn?: (message: string, error: unknown) => void;
}

/** 管線深度與原生環形緩衝區數量（ADR-005 §4.1，R = 2）。 */
export const DECODE_RING_SIZE = 2;

/** 檢查注入的 codec 是否具備全部方法。 */
export function isComposeCodec(c: unknown): c is ComposeCodec {
  if (typeof c !== 'object' || c === null) return false;
  const o = c as Record<string, unknown>;
  return ['decodeEach', 'writeSlotPng', 'writeCardPng', 'removeSlotFile', 'removeCardFile'].every((k) => typeof o[k] === 'function');
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const whole = u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength;
  return (whole ? u8.buffer : u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)) as ArrayBuffer;
}

function safeName(s: string): string {
  return s.replace(/[^A-Za-z0-9_-]/g, '_');
}

type Settled = { readonly ok: true; readonly v: NativeDecoded } | { readonly ok: false; readonly e: unknown };

/**
 * 建立 {@link ComposeCodec}。`getNative` 於第一次使用時呼叫（拋錯即視為 `E_MODULE_MISSING`），結果會被快取。
 */
export function createComposeCodec(getNative: () => NativePngCodecApi, options: ComposeCodecOptions = {}): ComposeCodec {
  const now = options.now ?? ((): number => Date.now());
  const warn = options.warn ?? ((): void => undefined);
  let native: NativePngCodecApi | null = null;
  let slotSeq = 0;
  let cardSeq = 0;
  let slotCleared: Promise<void> | null = null;
  let cardCleared: Promise<void> | null = null;

  function resolveNative(phase: 'asset-decode' | 'encode'): NativePngCodecApi {
    if (native) return native;
    try {
      native = getNative();
    } catch (e) {
      const err = toNativeCodecError(e, 'E_MODULE_MISSING');
      throw new CompositingError(phase, `原生編解碼器不可用：${describe(err)}`, err);
    }
    return native;
  }

  function clearOnce(n: NativePngCodecApi, target: CodecTarget): Promise<void> {
    const cached = target === 'slot' ? slotCleared : cardCleared;
    if (cached) return cached;
    const t0 = now();
    const p = n.clearDir(target).then(
      () => {
        if (target === 'slot') options.onSlotClear?.(now() - t0);
      },
      (e: unknown) => {
        // 清除失敗只記錄、不阻擋流程（暫存檔僅為渲染用途）
        warn(`${target} 暫存清除失敗`, e);
      },
    );
    if (target === 'slot') slotCleared = p;
    else cardCleared = p;
    return p;
  }

  async function encodeTo(img: RgbaImage, target: CodecTarget, fileName: string): Promise<string> {
    const n = resolveNative('encode');
    if (img.data.byteLength !== img.width * img.height * 4) {
      const err: NativeCodecError = { code: 'E_PNG_SIZE', slotStatus: 'error', reason: `RGBA 長度 ${img.data.byteLength} ≠ ${img.width}×${img.height}×4` };
      throw new CompositingError('encode', describe(err), err);
    }
    await clearOnce(n, target);
    try {
      return await n.encodePngToFile(toArrayBuffer(img.data), img.width, img.height, target, fileName);
    } catch (e) {
      const err = toNativeCodecError(e);
      throw new CompositingError('encode', describe(err), err);
    }
  }

  async function removeFrom(target: CodecTarget, fileName: string): Promise<void> {
    await resolveNative('encode').removeFile(target, fileName);
  }

  return {
    async decodeEach(items, consume) {
      const n = resolveNative('asset-decode');
      const total = items.length;
      const results: Array<Promise<Settled>> = [];
      const issue = (i: number): void => {
        const it = items[i]!;
        let p: Promise<NativeDecoded>;
        try {
          p = it.source.kind === 'resource' ? n.decodeResource(it.source.resName) : n.decodeBytes(toArrayBuffer(it.source.png));
        } catch (e) {
          p = Promise.reject(e);
        }
        results[i] = p.then(
          (v): Settled => ({ ok: true, v }),
          (e: unknown): Settled => ({ ok: false, e }),
        );
      };

      let issued = 0;
      let nativeMs = 0;
      let consumeMs = 0;
      let consumed = 0;
      let failure: { kind: 'decode'; layerName: string; err: NativeCodecError } | { kind: 'consume'; e: unknown } | null = null;
      try {
        while (issued < Math.min(DECODE_RING_SIZE, total)) {
          issue(issued);
          issued += 1;
        }
        for (let i = 0; i < total; i += 1) {
          const layerName = items[i]!.layerName;
          const w0 = now();
          const r = await results[i]!;
          nativeMs += now() - w0;
          if (!r.ok) {
            failure = { kind: 'decode', layerName, err: toNativeCodecError(r.e) };
            break;
          }
          const v = r.v;
          if (!(v.data && v.data.byteLength === v.width * v.height * 4)) {
            failure = {
              kind: 'decode',
              layerName,
              err: { code: 'E_PNG_SIZE', slotStatus: 'error', reason: `RGBA 長度 ${String(v.data?.byteLength)} ≠ ${v.width}×${v.height}×4` },
            };
            break;
          }
          const c0 = now();
          try {
            consume(layerName, { width: v.width, height: v.height, data: new Uint8Array(v.data) });
          } catch (e) {
            failure = { kind: 'consume', e };
            break;
          }
          consumeMs += now() - c0;
          consumed += 1;
          // 第 i 張已消費完畢，才發出第 i+2 張（會重用同一塊環形緩衝區）
          if (issued < total) {
            issue(issued);
            issued += 1;
          }
        }
      } finally {
        // 等進行中的請求完成（結果丟棄），再放掉原生緩衝區
        for (let k = 0; k < issued; k += 1) await results[k];
        try {
          await n.releaseDecodeBuffers();
        } catch (e) {
          warn('releaseDecodeBuffers 失敗', e);
        }
      }
      if (failure) {
        if (failure.kind === 'consume') throw failure.e;
        throw new CompositingError('asset-decode', `母片解碼失敗：${failure.layerName}（${describe(failure.err)}）`, failure.err);
      }
      return { count: consumed, nativeDecodeMs: nativeMs, consumeMs };
    },

    async writeSlotPng(img, uniqueName) {
      slotSeq += 1;
      const fileName = `s${slotSeq}-${safeName(uniqueName)}.png`;
      const fileUri = await encodeTo(img, 'slot', fileName);
      return { fileUri, fileName };
    },

    async writeCardPng(img, kittenId) {
      cardSeq += 1;
      return encodeTo(img, 'card', `c${cardSeq}-${safeName(kittenId)}.png`);
    },

    removeSlotFile: (fileName) => removeFrom('slot', fileName),
    removeCardFile: (fileName) => removeFrom('card', fileName),
  };
}
