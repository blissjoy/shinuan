/**
 * 瀏覽器內合成（E1，比照 rive-web-spike 模式 B 作法，於本 App 內重新實作，不 import `apps/*`）。
 *
 * 純 TypeScript：下載、解碼、編碼等 I/O 一律由呼叫端注入，因此可在 Node 單元測試中以真實母片驗證。
 * 合成輸入為小貓的 `genetics.appearance`，加上選填的遺傳鼻色與肉球色（#391），
 * 注入解析度 1024×1024（#136 正式注入解析度）。
 */
import {
  ALL_STAGE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  FACE_LINE_SLOT_NAMES,
  SIDE_SLOT_NAMES,
  composeStaticWidgetSnapshot,
  createCatAssetPool,
  createCatCompositor,
  createCatSideAssetPool,
  faceLineColor,
  faceLineSlotColor,
  isCompositorLayerName,
  recolorFaceLine,
  resolveVisualOptions,
  type CatAssetPool,
  type CatCompositor,
  type CatSideAssetPool,
  type CompositorResolution,
  type CompositorWarning,
  type ExtendedVisualOptions,
  type FaceLineSlotName,
  type GroomSlotName,
  type PoseSlotName,
  type Rgb255,
  type RgbaImage,
  type SideSlotName,
  type SlotName,
  type StageSlotName,
} from '@shinuan/cat-compositor';
import {
  DEFAULT_HEAD_VARIANT,
  FACE_OVERLAY_FILES,
  buildCardSnapshotLayout,
  buildFaceOverlayLayers,
  resolveBodyVariant,
  type BodyVariant,
  type FaceOverlayName,
  type HeadVariant,
} from '../view-model/snapshot-layout';

/** 正式注入解析度（`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2.3，#136）。 */
export const INJECT_RESOLUTION = 1024 as const;

export type CompositingPhase = 'asset-fetch' | 'asset-decode' | 'asset-pool' | 'compose' | 'encode' | 'snapshot' | 'cancelled';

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

/**
 * 依序下載並解碼 `layers`（不含副檔名）列出的側面圖，建立這隻貓專用的側面資產池（#292）。
 * 每次讀檔前後都呼叫 `throwIfCancelled`，換貓後立即停止下載。
 */
export async function loadSidePool(
  io: AssetPoolIo,
  layers: readonly string[],
  resolution: CompositorResolution,
  throwIfCancelled: () => void = () => undefined,
): Promise<CatSideAssetPool> {
  const decoded = new Map<string, RgbaImage>();
  for (const name of layers) {
    const file = `${name}.png`;
    const url = io.files[file];
    if (url === undefined) throw new CompositingError('asset-fetch', `找不到側面圖：${file}`);
    throwIfCancelled();
    let bytes: Uint8Array;
    try {
      bytes = await io.fetchBytes(url);
    } catch (e) {
      throw new CompositingError('asset-fetch', `側面圖讀取失敗：${file}（${msg(e)}）`, e);
    }
    throwIfCancelled();
    try {
      decoded.set(name, await io.decodePng(bytes));
    } catch (e) {
      throw new CompositingError('asset-decode', `側面圖解碼失敗：${file}（${msg(e)}）`, e);
    }
  }
  throwIfCancelled();
  return createCatSideAssetPool({
    names: Object.keys(io.files).map((f) => f.replace(/\.png$/i, '')),
    resolution,
    load: (name) => {
      const image = decoded.get(name);
      if (!image) throw new Error(`側面圖未預先載入：${name}.png`);
      return image;
    },
  });
}

export interface ComposedKitten {
  readonly cacheKey: string;
  readonly slots: Readonly<Record<SlotName, RgbaImage>> & Readonly<Partial<Record<PoseSlotName | GroomSlotName | SideSlotName, RgbaImage>>>;
  readonly warnings: readonly CompositorWarning[];
  readonly composeMs: number;
  /** 體型（取自 `appearance.body`，供卡片版面調整前後腳；缺值視為預設 `normal`）。 */
  readonly bodyVariant?: BodyVariant;
  /** 嘴線的顯示色（深色貓才有值，M-395-3）；供卡片疊加嘴型線稿時換色。 */
  readonly mouthLine?: Rgb255 | null;
}

export type Appearance = Parameters<CatCompositor['composeCatParts']>[0];

export function createKittenCompositor(pool: CatAssetPool, sidePool?: CatSideAssetPool): CatCompositor {
  // 暫代警告由回傳值 `warnings` 取得；onWarning 不另行輸出（避免 console 噪音）
  try {
    return createCatCompositor(pool, { cacheCapacity: 0, onWarning: () => undefined, ...(sidePool ? { sidePool } : {}) });
  } catch (e) {
    throw new CompositingError('asset-pool', `建立合成器失敗：${msg(e)}`, e);
  }
}

/** 體型等級（PRD §8.C.6）：只改變畫面，由 `PetViewModel.bodyLevel` 決定。 */
export type BodyLevel = NonNullable<ExtendedVisualOptions['bodyLevel']>;

/**
 * 以 `appearance` 合成（預設 17 槽；`includePoseSlots` 加 7 張姿勢槽與 3 張理毛槽，`includeSideSlots` 加 20 張側面槽）。
 * `bodyLevel` 1、2 時身體變胖，軀幹、胸毛與左右後腿的圖比其他槽大（四邊等量加寬）。
 */
export function composeKitten(
  compositor: CatCompositor,
  appearance: Appearance,
  now: () => number,
  includePoseSlots = false,
  includeSideSlots = false,
  visual: Pick<ExtendedVisualOptions, 'noseColor' | 'pawPadColor' | 'bodyLevel'> = {},
): ComposedKitten {
  const t0 = now();
  try {
    const parts = compositor.composeCatParts(appearance, { ...visual, includePoseSlots, includeSideSlots });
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

/** 靜態圖疊加用之嘴／鬍鬚線稿（解碼後 RGBA；不屬合成器 17／20 槽契約）。 */
export type FaceOverlays = Readonly<Record<FaceOverlayName, RgbaImage>>;

/** 另行載入嘴（smile）與鬍鬚（standard）線稿；缺檔或失敗拋 {@link CompositingError}（不靜默略過）。 */
export async function loadFaceOverlays(io: AssetPoolIo): Promise<FaceOverlays> {
  const out: Partial<Record<FaceOverlayName, RgbaImage>> = {};
  for (const name of Object.keys(FACE_OVERLAY_FILES) as FaceOverlayName[]) {
    const file = FACE_OVERLAY_FILES[name];
    const url = io.files[file];
    if (url === undefined) throw new CompositingError('asset-fetch', `找不到五官疊加線稿：${file}`);
    let bytes: Uint8Array;
    try {
      bytes = await io.fetchBytes(url);
    } catch (e) {
      throw new CompositingError('asset-fetch', `五官疊加線稿讀取失敗：${file}（${msg(e)}）`, e);
    }
    try {
      out[name] = await io.decodePng(bytes);
    } catch (e) {
      throw new CompositingError('asset-decode', `五官疊加線稿解碼失敗：${file}（${msg(e)}）`, e);
    }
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
    // 頭不隨體型等級變大，以它的邊長為準。
    const layout = buildCardSnapshotLayout(outputSize, kitten.slots.slot_head.width, headVariant, kitten.bodyVariant, (slot) => kitten.slots[slot].width);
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
  readonly slot: StageSlotName | GroomSlotName;
  readonly pngBytes: Uint8Array;
  readonly origin: string;
}

/** 17 槽或 27 槽（含姿勢與理毛槽）編碼為 PNG（供 Rive 注入）。 */
export async function encodeSlots(
  kitten: ComposedKitten,
  encodePng: (img: RgbaImage) => Promise<Uint8Array>,
): Promise<EncodedSlot[]> {
  const out: EncodedSlot[] = [];
  for (const slot of [...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES]) {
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

export interface EncodedFaceLineSlot {
  readonly slot: FaceLineSlotName;
  readonly pngBytes: Uint8Array;
  readonly origin: string;
}

/** 讀取 9 張嘴線與閉眼線的原始 PNG 位元組（不解碼、不重新編碼）；缺任一張即拋錯，不以透明圖或舊圖代替（#395 D-395-04）。 */
export async function loadFaceLineSlots(io: Pick<AssetPoolIo, 'files' | 'fetchBytes'>): Promise<EncodedFaceLineSlot[]> {
  return Promise.all(
    FACE_LINE_SLOT_NAMES.map(async (slot) => {
      const file = `${slot}.png`;
      const url = io.files[file];
      if (url === undefined) throw new CompositingError('asset-fetch', `找不到臉部線稿：${file}`);
      try {
        return { slot, pngBytes: await io.fetchBytes(url), origin: `face-line/${file}` };
      } catch (e) {
        throw new CompositingError('asset-fetch', `臉部線稿讀取失敗：${file}（${msg(e)}）`, e);
      }
    }),
  );
}

/** 依毛色換色並重新編碼；不換色的槽原樣回傳。逐張處理，不保留解碼後的像素（每張約 4 MB）。 */
export async function recolorFaceLineSlots(
  originals: readonly EncodedFaceLineSlot[],
  coatPattern: string,
  colors: Appearance['colorParams'],
  io: Pick<AssetPoolIo, 'decodePng'> & { readonly encodePng: (img: RgbaImage) => Promise<Uint8Array> },
  checkCancelled: () => void,
): Promise<EncodedFaceLineSlot[]> {
  const out: EncodedFaceLineSlot[] = [];
  for (const original of originals) {
    const color = faceLineSlotColor(original.slot, coatPattern, colors);
    if (!color) {
      out.push(original);
      continue;
    }
    checkCancelled();
    let line: RgbaImage;
    try {
      line = await io.decodePng(original.pngBytes);
    } catch (e) {
      throw new CompositingError('asset-decode', `臉部線稿解碼失敗：${original.slot}（${msg(e)}）`, e);
    }
    try {
      out.push({ ...original, pngBytes: await io.encodePng(recolorFaceLine(line, color)) });
    } catch (e) {
      throw new CompositingError('encode', `PNG 編碼失敗：${original.slot}（${msg(e)}）`, e);
    }
  }
  return out;
}

export interface EncodedSideSlot {
  readonly slot: SideSlotName;
  readonly pngBytes: Uint8Array;
}

/** 20 張側面槽編碼為 PNG；與 {@link encodeSlots} 分開，現行 `.riv` 尚未宣告這些槽。缺任一張即拋錯。 */
export async function encodeSideSlots(
  kitten: ComposedKitten,
  encodePng: (img: RgbaImage) => Promise<Uint8Array>,
): Promise<EncodedSideSlot[]> {
  const out: EncodedSideSlot[] = [];
  for (const slot of SIDE_SLOT_NAMES) {
    const img = kitten.slots[slot];
    if (!img) throw new CompositingError('encode', `合成結果缺少側面槽：${slot}`);
    try {
      out.push({ slot, pngBytes: await encodePng(img) });
    } catch (e) {
      throw new CompositingError('encode', `PNG 編碼失敗：${slot}（${msg(e)}）`, e);
    }
  }
  return out;
}
