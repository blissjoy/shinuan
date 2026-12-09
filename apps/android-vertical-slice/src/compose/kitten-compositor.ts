/**
 * Android（React Native／Hermes）合成管線純 TS 部分，由 Web 版 `kitten-compositor.ts` 移植。
 *
 * 不 import react-native；下載、解碼、編碼一律由呼叫端注入（解碼／編碼預設使用 `../codec/png`），
 * 因此可在 Node 單元測試以真實母片驗證。合成輸入只用小貓之 `genetics.appearance`（不傳第二參數）。
 * 注入解析度預設 1024×1024（`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2.3，#136）。
 *
 * Hermes 效能疑慮時可把 {@link INJECT_RESOLUTION} 改為 512（僅供實測對照，正式契約為 1024）。
 */
import {
  SLOT_NAMES,
  composeStaticWidgetSnapshot,
  createCatAssetPool,
  createCatCompositor,
  isCompositorLayerName,
  type CatAssetPool,
  type CatCompositor,
  type CompositorWarning,
  type RgbaImage,
  type SlotName,
} from '@shinuan/cat-compositor';
import { buildCardSnapshotLayout } from '../view-model/snapshot-layout';

/** 注入解析度（契約 §2.3 規定 1024；可切換為 512 做 Hermes 效能對照，預設不改）。 */
export const INJECT_RESOLUTION = 1024 as 1024 | 512;

export type CompositingPhase = 'asset-fetch' | 'asset-decode' | 'asset-pool' | 'compose' | 'encode' | 'snapshot';

/** 合成管線錯誤（含發生階段，供畫面顯示）。 */
export class CompositingError extends Error {
  readonly phase: CompositingPhase;
  readonly detail: unknown;
  constructor(phase: CompositingPhase, message: string, detail?: unknown) {
    super(message);
    this.name = 'CompositingError';
    this.phase = phase;
    this.detail = detail;
  }
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export interface AssetPoolIo {
  /** 母片檔名（不含路徑，含 `.png`）→ 可取得位元組之 URI／鍵。 */
  readonly files: Readonly<Record<string, string>>;
  readonly fetchBytes: (uri: string) => Promise<Uint8Array>;
  readonly decodePng: (bytes: Uint8Array) => RgbaImage | Promise<RgbaImage>;
}

export interface AssetPoolTimings {
  readonly layerCount: number;
  readonly fetchMs: number;
  readonly decodeMs: number;
  readonly poolMs: number;
}

export interface LoadedPool {
  readonly pool: CatAssetPool;
  readonly timings: AssetPoolTimings;
}

/** 只取合成器需要之圖層（`isCompositorLayerName`）。 */
export function compositorLayerFiles(files: Readonly<Record<string, string>>): Array<readonly [string, string]> {
  return Object.entries(files)
    .filter(([name]) => name.toLowerCase().endsWith('.png') && isCompositorLayerName(name.replace(/\.png$/i, '')))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** 讀取＋解碼母片並建立資產池；任一檔失敗即拋 {@link CompositingError}（不靜默略過）。 */
export async function loadAssetPool(io: AssetPoolIo, now: () => number): Promise<LoadedPool> {
  const layers = compositorLayerFiles(io.files);
  if (layers.length === 0) throw new CompositingError('asset-fetch', '找不到任何合成用母片（assets/cats/exotic_flat_face）');
  const f0 = now();
  const fetched: Array<readonly [string, Uint8Array]> = [];
  for (const [file, uri] of layers) {
    try {
      fetched.push([file, await io.fetchBytes(uri)] as const);
    } catch (e) {
      throw new CompositingError('asset-fetch', `母片讀取失敗：${file}（${msg(e)}）`, e);
    }
  }
  const fetchMs = now() - f0;
  const d0 = now();
  const decoded: Array<readonly [string, RgbaImage]> = [];
  for (const [file, bytes] of fetched) {
    try {
      decoded.push([file.replace(/\.png$/i, ''), await io.decodePng(bytes)] as const);
    } catch (e) {
      throw new CompositingError('asset-decode', `母片解碼失敗：${file}（${msg(e)}）`, e);
    }
  }
  const decodeMs = now() - d0;
  const p0 = now();
  let pool: CatAssetPool;
  try {
    pool = createCatAssetPool(decoded, { resolution: INJECT_RESOLUTION });
  } catch (e) {
    throw new CompositingError('asset-pool', `建立資產池失敗：${msg(e)}`, e);
  }
  return { pool, timings: { layerCount: decoded.length, fetchMs, decodeMs, poolMs: now() - p0 } };
}

export interface ComposedKitten {
  readonly cacheKey: string;
  readonly slots: Readonly<Record<SlotName, RgbaImage>>;
  readonly warnings: readonly CompositorWarning[];
  readonly composeMs: number;
}

export type Appearance = Parameters<CatCompositor['composeCatParts']>[0];

export function createKittenCompositor(pool: CatAssetPool): CatCompositor {
  // 暫代警告由回傳值 `warnings` 取得；onWarning 不另行輸出（避免 console 噪音）
  try {
    return createCatCompositor(pool, { cacheCapacity: 0, onWarning: () => undefined });
  } catch (e) {
    throw new CompositingError('asset-pool', `建立合成器失敗：${msg(e)}`, e);
  }
}

/** 以 `appearance` 合成 17 槽（不傳第二參數，與夾具產生方式相同）。 */
export function composeKitten(compositor: CatCompositor, appearance: Appearance, now: () => number): ComposedKitten {
  const t0 = now();
  try {
    const parts = compositor.composeCatParts(appearance);
    return { cacheKey: parts.cacheKey, slots: parts.slots, warnings: parts.warnings, composeMs: now() - t0 };
  } catch (e) {
    throw new CompositingError('compose', `合成失敗：${msg(e)}`, e);
  }
}

/** 一胎卡片靜態圖（`composeStaticWidgetSnapshot`）。 */
export function composeCardSnapshot(kitten: ComposedKitten, outputSize: number): RgbaImage {
  try {
    const first = kitten.slots[SLOT_NAMES[0]];
    return composeStaticWidgetSnapshot(kitten.slots, buildCardSnapshotLayout(outputSize, first.width));
  } catch (e) {
    throw new CompositingError('snapshot', `卡片靜態圖產生失敗：${msg(e)}`, e);
  }
}

export interface EncodedSlot {
  readonly slot: SlotName;
  readonly pngBytes: Uint8Array;
  readonly origin: string;
}

/** 17 槽編碼為 PNG（供 Rive 注入）；`encodePng` 同步或非同步皆可。 */
export async function encodeSlots(
  kitten: ComposedKitten,
  encodePng: (img: RgbaImage) => Uint8Array | Promise<Uint8Array>,
): Promise<EncodedSlot[]> {
  const out: EncodedSlot[] = [];
  for (const slot of SLOT_NAMES) {
    try {
      out.push({ slot, pngBytes: await encodePng(kitten.slots[slot]), origin: `App 內合成 ${INJECT_RESOLUTION}px cacheKey=${kitten.cacheKey.slice(0, 12)}` });
    } catch (e) {
      throw new CompositingError('encode', `PNG 編碼失敗：${slot}（${msg(e)}）`, e);
    }
  }
  return out;
}
