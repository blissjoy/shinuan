/**
 * #190 第 1 段 (c)：原生 PNG 編解碼 vs TS 的真機比對邏輯（ADR-005 §9）。純 TS＋依賴注入，Node 可測；不 import react-native。
 *
 * - 解碼比對（`codec-verify-decode`）：原生 decodeResource／decodeBytes 的 RGBA（寬、高、SHA-256）對照 TS `decodePng`
 *   之基準（位元組由 fetchBytes 取得）；完全一致才算 match，不容差。
 * - 編碼讀回（`codec-verify-encode`）：以原生 encodePngToFile 寫檔 → readOwnFile 讀回 → TS `decodePng` 解碼，
 *   與輸入 RGBA 逐位元組比對（含 alpha）。輸入：前 17 件母片 RGBA（真實 alpha 內容）＋ 1 張 256×256 合成卡片圖。
 *   驗證用檔名以 `vfy-` 開頭，驗後即刪；不呼叫 clearDir，不碰 App 的槽位／卡片快取檔。
 * - 兩者皆分批（from／count）以免單次佔用 JS 執行緒過久；舞台載入期間拒絕執行。
 * - 輸出資料極小（bad 最多 {@link MAX_BAD_ITEMS} 筆、每筆名稱 ≤ {@link MAX_NAME_CHARS} 字元），遠低於 #186 的行長度限制。
 */
import type { RgbaImage } from '@shinuan/cat-compositor';
import type { CodecTarget, NativeDecoded } from '../native/png-codec-core';

export const MAX_BAD_ITEMS = 3;
export const MAX_NAME_CHARS = 32;
export const MAX_REASON_CHARS = 40;
export const DEFAULT_BATCH = 8;
export const MAX_BATCH = 12;
/** 編碼讀回比對的槽位件數（契約 §3.1：17 個槽位）＋ 1 張卡片圖。 */
export const ENCODE_SLOT_COUNT = 17;
export const ENCODE_TOTAL = ENCODE_SLOT_COUNT + 1;
export const CARD_SIZE = 256;

export interface VerifyNative {
  decodeResource(resName: string): Promise<NativeDecoded>;
  decodeBytes(png: ArrayBuffer): Promise<NativeDecoded>;
  releaseDecodeBuffers(): Promise<void>;
  encodePngToFile(rgba: ArrayBuffer, width: number, height: number, target: CodecTarget, fileName: string): Promise<string>;
  readOwnFile(target: CodecTarget, fileName: string): Promise<ArrayBuffer>;
  removeFile(target: CodecTarget, fileName: string): Promise<void>;
}

export interface VerifyDeps {
  readonly native: () => VerifyNative;
  readonly decodePng: (bytes: Uint8Array) => RgbaImage;
  readonly sha256Hex: (data: Uint8Array) => string;
  readonly fetchBytes: (uri: string) => Promise<Uint8Array>;
  /** 母片檔名 → URI／資源名（與 ComposeEnv.files 相同）。 */
  readonly files: Readonly<Record<string, string>>;
  /** 舞台載入中（STAGE_TIMING.isActive()）。 */
  readonly isStageBusy: () => boolean;
  /**
   * D17.1：實際合成輸出（17 槽 RGBA＋卡片靜態圖 RGBA）。提供時，編碼讀回比對以此為輸入（而非母片／合成卡片）；
   * `fresh` 為 true（第一批）時重新合成，其餘批次沿用快取。
   */
  readonly composeActual?: (fresh: boolean) => Promise<{ slots: readonly (readonly [string, RgbaImage])[]; card: RgbaImage }>;
  /** 最後一批結束後釋放 {@link composeActual} 的快取。 */
  readonly dropActual?: () => void;
}

export interface VerifyBad {
  readonly n: string;
  readonly why: string;
}

export interface VerifyResult {
  readonly from: number;
  readonly count: number;
  readonly total: number;
  readonly done: number;
  readonly match: number;
  readonly bad: readonly VerifyBad[];
  /** 本批之後是否還有未比對者（下一批 from）。 */
  readonly next: number | null;
}

export type BatchParse = { ok: true; from: number; count: number } | { ok: false; error: string };

/** 解析分批參數 from／count（皆為非負整數；count 預設 8、上限 12、至少 1）。 */
export function parseBatch(params: Readonly<Record<string, string>>, total: number): BatchParse {
  const toInt = (v: string | undefined, fallback: number, name: string): number | string => {
    if (v === undefined || v === '') return fallback;
    if (!/^\d+$/.test(v)) return `${name} 必須是非負整數`;
    return Number(v);
  };
  const from = toInt(params.from, 0, 'from');
  if (typeof from === 'string') return { ok: false, error: from };
  const count = toInt(params.count, DEFAULT_BATCH, 'count');
  if (typeof count === 'string') return { ok: false, error: count };
  if (count < 1 || count > MAX_BATCH) return { ok: false, error: `count 必須介於 1～${MAX_BATCH}` };
  if (from >= total) return { ok: false, error: `from 必須 < ${total}` };
  return { ok: true, from, count: Math.min(count, total - from) };
}

const cut = (s: string, n: number): string => (s.length > n ? s.slice(0, n) : s);
const errText = (e: unknown): string => cut(e instanceof Error ? e.message : String(e), MAX_REASON_CHARS);

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const whole = u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength;
  return (whole ? u8.buffer : u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength)) as ArrayBuffer;
}

function summarize(from: number, count: number, total: number, match: number, bad: VerifyBad[]): VerifyResult {
  const end = from + count;
  return { from, count, total, done: end, match, bad: bad.slice(0, MAX_BAD_ITEMS), next: end < total ? end : null };
}

/** 母片檔名清單（排序後固定順序，供分批索引）。 */
export function partNames(files: Readonly<Record<string, string>>): string[] {
  return Object.keys(files).sort();
}

/** 兩份 RGBA 完全一致則回傳 null，否則回傳第一個差異的說明（含該像素 alpha 是否為 0）。 */
export function diffRgba(a: RgbaImage, b: RgbaImage): string | null {
  if (a.width !== b.width || a.height !== b.height) return `size ${a.width}x${a.height}≠${b.width}x${b.height}`;
  if (a.data.length !== b.data.length) return `len ${a.data.length}≠${b.data.length}`;
  for (let i = 0; i < a.data.length; i += 1) {
    if (a.data[i] !== b.data[i]) {
      const px = i >> 2;
      return `px${px} ch${i & 3} ${a.data[i]}≠${b.data[i]} a=${a.data[px * 4 + 3]}`;
    }
  }
  return null;
}

// ---------------------------------------------------------------- (a) 解碼比對

export async function verifyDecode(deps: VerifyDeps, params: Readonly<Record<string, string>>): Promise<{ ok: true; data: VerifyResult } | { ok: false; error: string }> {
  if (deps.isStageBusy()) return { ok: false, error: '舞台載入中，拒絕執行比對' };
  const names = partNames(deps.files);
  const b = parseBatch(params, names.length);
  if (!b.ok) return b;
  const native = deps.native();
  let match = 0;
  const bad: VerifyBad[] = [];
  try {
    // 逐張循序：每張雜湊在同步區段內完成後才發出下一張（原生環形緩衝區 R=2，不會被覆蓋）
    for (const name of names.slice(b.from, b.from + b.count)) {
      try {
        const uri = deps.files[name]!;
        const bytes = await deps.fetchBytes(uri);
        const base = deps.decodePng(bytes);
        const baseHash = deps.sha256Hex(base.data);
        const nat = /^[a-z0-9_]+$/.test(uri) ? await native.decodeResource(uri) : await native.decodeBytes(toArrayBuffer(bytes));
        const natHash = deps.sha256Hex(new Uint8Array(nat.data));
        if (nat.width !== base.width || nat.height !== base.height) {
          bad.push({ n: cut(name, MAX_NAME_CHARS), why: `size ${nat.width}x${nat.height}≠${base.width}x${base.height}` });
        } else if (natHash !== baseHash) {
          bad.push({ n: cut(name, MAX_NAME_CHARS), why: `sha ${natHash.slice(0, 8)}≠${baseHash.slice(0, 8)}` });
        } else {
          match += 1;
        }
      } catch (e) {
        bad.push({ n: cut(name, MAX_NAME_CHARS), why: errText(e) });
      }
    }
  } finally {
    await native.releaseDecodeBuffers().catch(() => undefined);
  }
  return { ok: true, data: summarize(b.from, b.count, names.length, match, bad) };
}

// ---------------------------------------------------------------- (b) 編碼讀回比對

/** 256×256 合成卡片圖：含全透明、半透明與不透明區（確定性，無隨機）。 */
export function syntheticCard(size: number = CARD_SIZE): RgbaImage {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const o = (y * size + x) * 4;
      data[o] = x & 255;
      data[o + 1] = y & 255;
      data[o + 2] = (x * 3 + y * 5) & 255;
      data[o + 3] = x < size / 4 ? 0 : x < size / 2 ? 128 : 255;
    }
  }
  return { width: size, height: size, data };
}

export async function verifyEncode(deps: VerifyDeps, params: Readonly<Record<string, string>>): Promise<{ ok: true; data: VerifyResult } | { ok: false; error: string }> {
  if (deps.isStageBusy()) return { ok: false, error: '舞台載入中，拒絕執行比對' };
  const names = partNames(deps.files);
  if (names.length < ENCODE_SLOT_COUNT) return { ok: false, error: `母片數 ${names.length} < ${ENCODE_SLOT_COUNT}` };
  const b = parseBatch(params, ENCODE_TOTAL);
  if (!b.ok) return b;
  const native = deps.native();
  let match = 0;
  const bad: VerifyBad[] = [];
  let actual: Awaited<ReturnType<NonNullable<VerifyDeps['composeActual']>>> | null = null;
  if (deps.composeActual) {
    try {
      actual = await deps.composeActual(b.from === 0);
    } catch (e) {
      deps.dropActual?.();
      return { ok: false, error: `實際合成失敗：${errText(e)}` };
    }
  }
  for (let i = b.from; i < b.from + b.count; i += 1) {
    const isCard = i === ENCODE_SLOT_COUNT;
    const slotName = actual && !isCard ? actual.slots[i]?.[0] : undefined;
    const label = isCard ? (actual ? 'card-actual' : 'card-synthetic') : (slotName ?? names[i]!);
    const target: CodecTarget = isCard ? 'card' : 'slot';
    const fileName = `vfy-${i}.png`;
    try {
      const src = actual
        ? isCard
          ? actual.card
          : actual.slots[i]![1]
        : isCard
          ? syntheticCard()
          : deps.decodePng(await deps.fetchBytes(deps.files[names[i]!]!));
      await native.encodePngToFile(toArrayBuffer(src.data), src.width, src.height, target, fileName);
      const back = deps.decodePng(new Uint8Array(await native.readOwnFile(target, fileName)));
      const d = diffRgba(src, back);
      if (d === null) match += 1;
      else bad.push({ n: cut(label, MAX_NAME_CHARS), why: cut(d, MAX_REASON_CHARS) });
    } catch (e) {
      bad.push({ n: cut(label, MAX_NAME_CHARS), why: errText(e) });
    } finally {
      await native.removeFile(target, fileName).catch(() => undefined);
    }
  }
  if (b.from + b.count >= ENCODE_TOTAL) deps.dropActual?.();
  return { ok: true, data: summarize(b.from, b.count, ENCODE_TOTAL, match, bad) };
}
