/**
 * Android（React Native／Hermes）合成管線純 TS 部分，由 Web 版 `kitten-compositor.ts` 移植。
 *
 * 不 import react-native；下載與原生編解碼（ADR-005）一律由呼叫端注入，
 * 因此可在 Node 單元測試以 fake native 驗證。合成輸入只用小貓之 `genetics.appearance`（不傳第二參數）。
 * 注入解析度預設 1024×1024（`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2.3，#136）。
 *
 * Hermes 效能疑慮時可把 {@link INJECT_RESOLUTION} 改為 512（僅供實測對照，正式契約為 1024）。
 */
import {
  SLOT_NAMES,
  composeStaticWidgetSnapshot,
  createCatAssetPool,
  createCatCompositorAsync,
  faceLineColor,
  isCompositorLayerName,
  recolorFaceLine,
  resolveVisualOptions,
  type CatAssetPool,
  type CatCompositor,
  type CompositorWarning,
  type Rgb255,
  type RgbaImage,
  type SideSlotName,
  type SlotName,
  type FaceLineSlotName,
  type StageSlotName,
  type GroomSlotName,
} from '@shinuan/cat-compositor';
import {
  DEFAULT_HEAD_VARIANT,
  FACE_OVERLAY_FILES,
  buildCardSnapshotLayout,
  resolveBodyVariant,
  type BodyVariant,
  buildFaceOverlayLayers,
  type FaceOverlayName,
  type HeadVariant,
} from '../view-model/snapshot-layout';
import type { ComposeCodec, DecodeEachItem, DecodeEachTimings } from '../native/png-codec-core';
import { SlotFileSet } from '../native/slot-file-set';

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
  /** 母片檔名（不含路徑，含 `.png`）→ 資源名（`/^[a-z0-9_]+$/`，原生直接解碼）或可取得位元組之 URI。 */
  readonly files: Readonly<Record<string, string>>;
  readonly fetchBytes: (uri: string) => Promise<Uint8Array>;
  /** 原生解碼（ADR-005）；不提供任何 TS 解碼退路。 */
  readonly codec: Pick<ComposeCodec, 'decodeEach'>;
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

const RESOURCE_NAME = /^[a-z0-9_]+$/;

/** 讀取＋解碼母片並建立資產池；任一檔失敗即拋 {@link CompositingError}（不靜默略過）。 */
export async function loadAssetPool(io: AssetPoolIo, now: () => number): Promise<LoadedPool> {
  const layers = compositorLayerFiles(io.files);
  if (layers.length === 0) throw new CompositingError('asset-fetch', '找不到任何合成用母片（assets/cats/exotic_flat_face、assets/cats/shared_variants）');
  const f0 = now();
  const items: DecodeEachItem[] = [];
  for (const [file, uri] of layers) {
    const layerName = file.replace(/\.png$/i, '');
    if (RESOURCE_NAME.test(uri)) {
      items.push({ layerName, source: { kind: 'resource', resName: uri } });
      continue;
    }
    try {
      items.push({ layerName, source: { kind: 'bytes', png: await io.fetchBytes(uri) } });
    } catch (e) {
      throw new CompositingError('asset-fetch', `母片讀取失敗：${file}（${msg(e)}）`, e);
    }
  }
  const fetchMs = now() - f0;
  const merged = new Map<string, RgbaImage>();
  let poolMs = 0;
  let timings: DecodeEachTimings;
  try {
    timings = await io.codec.decodeEach(items, (layerName, img) => {
      const p0 = now();
      try {
        // createCatAssetPool 會深拷貝，故原生緩衝區可在 consume 返回後重用
        const one = createCatAssetPool([[layerName, img]], { resolution: INJECT_RESOLUTION });
        for (const [k, v] of one.layers) merged.set(k, v);
      } catch (e) {
        throw new CompositingError('asset-pool', `建立資產池失敗：${msg(e)}`, e);
      }
      poolMs += now() - p0;
    });
  } catch (e) {
    if (e instanceof CompositingError) throw e;
    throw new CompositingError('asset-decode', `母片解碼失敗：${msg(e)}`, e);
  }
  const pool: CatAssetPool = { resolution: INJECT_RESOLUTION, layers: merged };
  return { pool, timings: { layerCount: timings.count, fetchMs, decodeMs: timings.nativeDecodeMs, poolMs } };
}

export interface ComposedKitten {
  readonly cacheKey: string;
  readonly slots: Readonly<Record<SlotName, RgbaImage>>;
  readonly warnings: readonly CompositorWarning[];
  readonly composeMs: number;
  /** 體型（取自 `appearance.body`，供卡片版面調整前後腳；缺值視為預設 `normal`）。 */
  readonly bodyVariant?: BodyVariant;
  /** 嘴線的顯示色（深色貓才有值，M-395-3）；供卡片疊加嘴型線稿時換色。 */
  readonly mouthLine?: Rgb255 | null;
}

export type Appearance = Parameters<CatCompositor['composeCatParts']>[0];

export async function createKittenCompositor(pool: CatAssetPool): Promise<CatCompositor> {
  // D16：預建 14 份 TintPlan 改為分段，每步以 setTimeout(0) 讓出事件迴圈（JS maxLag ≤ 1 s，AC-5）。
  const yieldFn = (): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, 0));
  // 暫代警告由回傳值 `warnings` 取得；onWarning 不另行輸出（避免 console 噪音）
  try {
    return await createCatCompositorAsync(pool, { cacheCapacity: 0, onWarning: () => undefined }, yieldFn);
  } catch (e) {
    throw new CompositingError('asset-pool', `建立合成器失敗：${msg(e)}`, e);
  }
}

/** 以 `appearance` 合成 17 槽（不傳第二參數，與夾具產生方式相同）。 */
export function composeKitten(compositor: CatCompositor, appearance: Appearance, now: () => number): ComposedKitten {
  const t0 = now();
  try {
    const parts = compositor.composeCatParts(appearance);
    return {
      cacheKey: parts.cacheKey,
      slots: parts.slots,
      warnings: parts.warnings,
      composeMs: now() - t0,
      bodyVariant: resolveBodyVariant(appearance),
      mouthLine: faceLineColor('mouth', resolveVisualOptions(appearance).coatPattern, appearance.colorParams),
    };
  } catch (e) {
    throw new CompositingError('compose', `合成失敗：${msg(e)}`, e);
  }
}

/** 靜態圖疊加用之嘴／鬍鬚線稿（解碼後 RGBA；不屬合成器 17／24 槽契約）。 */
export type FaceOverlays = Readonly<Record<FaceOverlayName, RgbaImage>>;

/**
 * 另行載入嘴（smile）與鬍鬚（standard）線稿（原生 `decodeEach`，與資產池相同路徑）；
 * 缺檔或失敗拋 {@link CompositingError}。解碼緩衝區於 consume 返回後會被重用，故此處深拷貝。
 */
export async function loadFaceOverlays(io: AssetPoolIo): Promise<FaceOverlays> {
  const names = Object.keys(FACE_OVERLAY_FILES) as FaceOverlayName[];
  const items: DecodeEachItem[] = [];
  for (const name of names) {
    const file = FACE_OVERLAY_FILES[name];
    const uri = io.files[file];
    if (uri === undefined) throw new CompositingError('asset-fetch', `找不到五官疊加線稿：${file}`);
    const layerName = file.replace(/\.png$/i, '');
    if (RESOURCE_NAME.test(uri)) {
      items.push({ layerName, source: { kind: 'resource', resName: uri } });
      continue;
    }
    try {
      items.push({ layerName, source: { kind: 'bytes', png: await io.fetchBytes(uri) } });
    } catch (e) {
      throw new CompositingError('asset-fetch', `五官疊加線稿讀取失敗：${file}（${msg(e)}）`, e);
    }
  }
  const byLayer = new Map<string, RgbaImage>();
  try {
    await io.codec.decodeEach(items, (layerName, img) => {
      byLayer.set(layerName, { width: img.width, height: img.height, data: new Uint8Array(img.data) });
    });
  } catch (e) {
    throw new CompositingError('asset-decode', `五官疊加線稿解碼失敗：${msg(e)}`, e);
  }
  const out: Partial<Record<FaceOverlayName, RgbaImage>> = {};
  for (const name of names) {
    const img = byLayer.get(FACE_OVERLAY_FILES[name].replace(/\.png$/i, ''));
    if (!img) throw new CompositingError('asset-decode', `五官疊加線稿未解出：${FACE_OVERLAY_FILES[name]}`);
    out[name] = img;
  }
  return out as FaceOverlays;
}

/**
 * 一胎卡片靜態圖（`composeStaticWidgetSnapshot`）。
 * `headVariant` 預設 `flat_face`（維持舊座標）；提供 `overlays` 時於最上層 alpha-over 疊加嘴與鬍鬚；深色貓的嘴線換成 `kitten.mouthLine`。
 */
export function composeCardSnapshot(
  kitten: ComposedKitten,
  outputSize: number,
  headVariant: HeadVariant = DEFAULT_HEAD_VARIANT,
  overlays?: FaceOverlays,
): RgbaImage {
  try {
    const first = kitten.slots[SLOT_NAMES[0]];
    const base = buildCardSnapshotLayout(outputSize, first.width, headVariant, kitten.bodyVariant);
    // 體型等級 1、2 的部分圖層四邊加大（body-level.ts），往左上移回同一個中心
    const layout = {
      ...base,
      layers: base.layers.map((l) => {
        const pad = Math.max(0, (kitten.slots[l.slot].width - first.width) / 2);
        return pad === 0 ? l : { ...l, dx: l.dx - pad * l.scale, dy: l.dy - pad * l.scale };
      }),
    };
    if (!overlays) return composeStaticWidgetSnapshot(kitten.slots, layout);
    // 疊加層以偽槽位鍵（`__overlay_*`）併入版面；composeStaticWidgetSnapshot 不驗證槽位名稱，只依鍵取圖。
    const ext: Record<string, RgbaImage> = { ...kitten.slots };
    const extra = buildFaceOverlayLayers(outputSize, overlays.mouth.width, headVariant, kitten.bodyVariant).map((o) => {
      const key = `__overlay_${o.overlay}`;
      const line = overlays[o.overlay];
      ext[key] = o.overlay === 'mouth' ? recolorFaceLine(line, kitten.mouthLine ?? null) : line;
      return { slot: key as SlotName, scale: o.scale, dx: o.dx, dy: o.dy };
    });
    return composeStaticWidgetSnapshot(ext as Record<SlotName, RgbaImage>, { ...layout, layers: [...layout.layers, ...extra] });
  } catch (e) {
    throw new CompositingError('snapshot', `卡片靜態圖產生失敗：${msg(e)}`, e);
  }
}

export interface EncodedSlot {
  /** 基本槽、姿勢槽（assetId 18..24）、理毛槽（54..56），或 9 張嘴線與閉眼線（assetId 45..53）；後兩者僅舞台出現。 */
  readonly slot: StageSlotName | GroomSlotName | FaceLineSlotName;
  /** 原生寫入的 `file://` URI（Rive 以此載入，不再傳位元組）。 */
  readonly fileUri: string;
  readonly fileName: string;
  readonly origin: string;
  /** 同一次合成全部檔案的引用計數；刪檔時機見 {@link SlotFileSet}。 */
  readonly fileSet: SlotFileSet;
}

/** 側面槽圖檔（`assetId` 25..44）；`fileSet` 與同一次合成的正面槽共用，一起刪檔。 */
export interface EncodedSideSlot extends Omit<EncodedSlot, 'slot'> {
  readonly slot: SideSlotName;
}

/** 17 槽經原生編碼寫檔（逐槽 await，在途 ≤ 1）；部分失敗時刪除已寫入檔案並拋 `encode` 錯誤。 */
export async function encodeSlots(
  kitten: ComposedKitten,
  codec: Pick<ComposeCodec, 'writeSlotPng' | 'removeSlotFile'>,
  onSlotMs?: (ms: number) => void,
  warn: (message: string, error: unknown) => void = () => undefined,
  now: () => number = () => Date.now(),
): Promise<EncodedSlot[]> {
  const written: Array<{ slot: SlotName; fileUri: string; fileName: string }> = [];
  const t0 = now();
  try {
    for (const slot of SLOT_NAMES) {
      try {
        const r = await codec.writeSlotPng(kitten.slots[slot], slot);
        written.push({ slot, fileUri: r.fileUri, fileName: r.fileName });
      } catch (e) {
        if (e instanceof CompositingError && e.phase === 'encode') throw new CompositingError('encode', `PNG 編碼失敗：${slot}（${e.message}）`, e.detail);
        throw new CompositingError('encode', `PNG 編碼失敗：${slot}（${msg(e)}）`, e);
      }
    }
  } catch (e) {
    for (const w of written) {
      try {
        await codec.removeSlotFile(w.fileName);
      } catch (re) {
        warn(`清理已寫入槽位檔失敗：${w.fileName}`, re);
      }
    }
    throw e;
  }
  onSlotMs?.(now() - t0);
  const fileSet = new SlotFileSet(written.map((w) => w.fileName), (n) => codec.removeSlotFile(n), warn);
  const origin = `App 內合成 ${INJECT_RESOLUTION}px cacheKey=${kitten.cacheKey.slice(0, 12)}`;
  return written.map((w) => ({ ...w, origin, fileSet }));
}
