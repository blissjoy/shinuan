/**
 * 瀏覽器內合成（E1，比照 rive-web-spike 模式 B 作法，於本 App 內重新實作，不 import `apps/*`）。
 *
 * 純 TypeScript：下載、解碼、編碼等 I/O 一律由呼叫端注入，因此可在 Node 單元測試中以真實母片驗證。
 * 合成輸入只用小貓之 `genetics.appearance`（與 FIXTURE-CORE 產生暫代警告時相同，不傳第二參數），
 * 注入解析度 1024×1024（#136 正式注入解析度）。
 */
import {
  ALL_STAGE_SLOT_NAMES,
  SLOT_NAMES,
  composeStaticWidgetSnapshot,
  createCatAssetPool,
  createCatCompositor,
  isCompositorLayerName,
  type CatAssetPool,
  type CatCompositor,
  type CompositorWarning,
  type PoseSlotName,
  type RgbaImage,
  type SlotName,
  type StageSlotName,
} from '@shinuan/cat-compositor';
import { buildCardSnapshotLayout } from '../view-model/snapshot-layout';

/** 正式注入解析度（`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2.3，#136）。 */
export const INJECT_RESOLUTION = 1024 as const;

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
  /** 母片檔名（不含路徑，含 `.png`）→ 可取得位元組之 URL／鍵。 */
  readonly files: Readonly<Record<string, string>>;
  readonly fetchBytes: (url: string) => Promise<Uint8Array>;
  readonly decodePng: (bytes: Uint8Array) => Promise<RgbaImage>;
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

/** 兩目錄合併為「檔名 → URL」；同名檔案（同名圖層）拋錯，不靜默覆蓋。 */
export function mergePartUrls(...groups: ReadonlyArray<Readonly<Record<string, string>>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const group of groups) {
    for (const [path, url] of Object.entries(group)) {
      const name = path.slice(path.lastIndexOf('/') + 1);
      if (Object.prototype.hasOwnProperty.call(out, name)) throw new Error(`資產圖層名稱重複：${name}（兩個資產目錄不得有同名檔案）`);
      out[name] = url;
    }
  }
  return out;
}

/** 只取合成器需要之圖層（`isCompositorLayerName`）。 */
export function compositorLayerFiles(files: Readonly<Record<string, string>>): Array<readonly [string, string]> {
  return Object.entries(files)
    .filter(([name]) => name.toLowerCase().endsWith('.png') && isCompositorLayerName(name.replace(/\.png$/i, '')))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** 下載＋解碼母片並建立 1024 資產池；任一檔失敗即拋 {@link CompositingError}（不靜默略過）。 */
export async function loadAssetPool(io: AssetPoolIo, now: () => number): Promise<LoadedPool> {
  const layers = compositorLayerFiles(io.files);
  if (layers.length === 0) throw new CompositingError('asset-fetch', '找不到任何合成用母片（assets/cats/exotic_flat_face、assets/cats/shared_variants）');
  const f0 = now();
  const fetched: Array<readonly [string, Uint8Array]> = [];
  for (const [file, url] of layers) {
    try {
      fetched.push([file, await io.fetchBytes(url)] as const);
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
  readonly slots: Readonly<Record<SlotName, RgbaImage>> & Readonly<Partial<Record<PoseSlotName, RgbaImage>>>;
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

/** 以 `appearance` 合成（預設 17 槽；`includePoseSlots: true` 時為 20 槽）。 */
export function composeKitten(
  compositor: CatCompositor,
  appearance: Appearance,
  now: () => number,
  includePoseSlots = false,
): ComposedKitten {
  const t0 = now();
  try {
    const parts = includePoseSlots
      ? compositor.composeCatParts(appearance, { includePoseSlots: true })
      : compositor.composeCatParts(appearance);
    return {
      cacheKey: parts.cacheKey,
      slots: parts.slots,
      warnings: parts.warnings,
      composeMs: now() - t0,
    };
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
  readonly slot: StageSlotName;
  readonly pngBytes: Uint8Array;
  readonly origin: string;
}

/** 17 槽或 20 槽（含 `poseSlots`）編碼為 PNG（供 Rive 注入）。 */
export async function encodeSlots(
  kitten: ComposedKitten,
  encodePng: (img: RgbaImage) => Promise<Uint8Array>,
): Promise<EncodedSlot[]> {
  const out: EncodedSlot[] = [];
  for (const slot of ALL_STAGE_SLOT_NAMES) {
    const img = kitten.slots[slot];
    if (!img) continue;
    try {
      out.push({ slot, pngBytes: await encodePng(img), origin: `瀏覽器內合成 ${INJECT_RESOLUTION}px cacheKey=${kitten.cacheKey.slice(0, 12)}` });
    } catch (e) {
      throw new CompositingError('encode', `PNG 編碼失敗：${slot}（${msg(e)}）`, e);
    }
  }
  return out;
}
