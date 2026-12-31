/**
 * 3 層動態預合成器（SHINUAN-B1-02；PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.1、§2.1～§2.3、§3.1）。
 *
 * 效能設計（與色彩無關之資料一律於預載時預先計算）：
 * - 每個零件建立「著色計畫」：完全不受毛色影響之像素（毛底全透明或線稿完全不透明）
 *   直接預先寫入模板；其餘像素記錄位移、灰階 `L`、SrcOver 權重與線稿貢獻量。
 * - 合成時僅以 256 格 `Float32Array` 查表（`primaryRGB × shade`）與單一無配置熱迴圈處理活動像素，
 *   數學上與 §2.2 逐像素非預乘公式等價（僅 `Float32` 捨入誤差，遠小於 `ΔRGB <= 1` 容忍值）。
 */

import type { PetAppearance } from '../../contracts/src/index';
import { layerKey, type CatAssetPool, type CompositorResolution } from './asset-pool';
import { BODY_LEVEL_SLOTS, fitBodyLevel } from './body-level';
import { canonicalJson } from './canonical-json';
import {
  BASELINE_VARIANTS,
  COMPOSITOR_VERSION,
  FALLBACK_COAT_PATTERN,
  FIXED_VARIANTS,
  IRIS_COLOR_TABLE,
  L_REF,
  PATTERN_APPLICABLE_PARTS,
  PATTERN_DARK_FALLBACK_HEX,
  PATTERN_MASK_LAYERS,
  PATTERN_STRENGTH,
  PATTERN_WHITE_HEX,
  SHORT_LEGS_BODY,
  SHORT_LEGS_LIMB_VARIANT,
  SIDE_CLOSED_EYE_DARK_GAIN,
  SIDE_CLOSED_EYE_DARK_LUMA,
  POSED_BODY_SLOTS,
  SLOT_NAMES,
  STARRY_SCREEN_HEX,
  TABBY_FALLBACK_FACTOR,
  type FurPartId,
  type GroomSlotName,
  type PoseSlotName,
  type SideSlotName,
  type SlotName,
} from './constants';
import { brightensHead, faceLineColor, headTone, liftedNoseColor, recolorFaceLine } from './display-colors';
import { HEAD_FRAY_UNTIL, cheekGapMask, chinFadeMask, fadesChin, fraysPose, fraysSide, furEdgeMask, placeSidePatch, silhouetteDistance } from './mask-edges';
import { extendFarEar, fillNape, liftShortPlume, trimEarRoot } from './side-touchup';
import {
  buildCacheKeyPayload,
  resolveVisualOptions,
  type CompositorWarning,
  type ExtendedVisualOptions,
  type ResolvedVisualOptions,
} from './options';
import { createTransparentPixel, parseHex, type Rgb255, type RgbaImage } from './raster';
import { sha256Utf8 } from './sha256';
import {
  assertSideAssetsComplete,
  resolveSideLayerName,
  sideBodyVariants,
  sidePatternMasks,
  type CatSideAssetPool,
} from './side-assets';
import { composeStaticWidgetSnapshot, type WidgetSnapshotLayout } from './widget-snapshot';

// ---------------------------------------------------------------------------
// 著色計畫（預載時建立，與色彩無關）
// ---------------------------------------------------------------------------

/** 單一零件之預計算著色計畫。 */
export interface TintPlan {
  readonly width: number;
  readonly height: number;
  /** 不受色彩影響像素之最終 RGBA；活動像素僅預填最終 Alpha。 */
  readonly template: Uint8Array;
  /** 活動像素（`a_base > 0 && a_overlay < 1`）之 RGBA 位移；前 `pureCount` 筆為無上層覆蓋（`a_overlay === 0`）像素。 */
  readonly offsets: Uint32Array;
  /** 無上層覆蓋之活動像素數（其輸出 RGB 恰為 `C_out`，權重恆為 1）。 */
  readonly pureCount: number;
  /** 活動像素灰階 `L`（8-bit，取 R 通道）。 */
  readonly lum: Uint8Array;
  /** 活動像素底層色權重 `a_base·(1 − a_overlay) / a_final`。 */
  readonly weight: Float32Array;
  /** 活動像素上層（線稿／瞳孔高光）貢獻 `C_overlay·a_overlay / a_final`（255 尺度）。 */
  readonly overlayR: Float32Array;
  readonly overlayG: Float32Array;
  readonly overlayB: Float32Array;
  /** 活動像素之遮罩 Alpha（8-bit），依遮罩圖層名稱索引。 */
  readonly masks: ReadonlyMap<string, Uint8Array>;
}

/**
 * 建立著色計畫。
 * @param base 灰階底層（`fur_base`／虹膜 `base`／鼻頭與肉球 `base`）
 * @param overlay 永不染色上層（`linework`／`pupil_highlight`），可為 `null`
 * @param masks 遮罩圖層（僅讀 Alpha），僅於 `a_base > 0` 之像素取樣（嚴格裁切）
 */
export function buildTintPlan(
  base: RgbaImage,
  overlay: RgbaImage | null,
  masks: ReadonlyMap<string, RgbaImage>,
): TintPlan {
  const { width, height } = base;
  const n = width * height;
  const b = base.data;
  const l = overlay ? overlay.data : null;
  if (overlay && (overlay.width !== width || overlay.height !== height)) {
    throw new RangeError('cat-compositor：底層與上層尺寸不一致');
  }
  for (const [name, m] of masks) {
    if (m.width !== width || m.height !== height) throw new RangeError(`cat-compositor：遮罩 ${name} 尺寸不一致`);
  }

  const template = new Uint8Array(n * 4);
  let active = 0;
  let pureCount = 0;
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    const fa = b[o + 3]!;
    const la = l ? l[o + 3]! : 0;
    if (fa === 0 || la === 255) {
      if (l && la > 0) {
        template[o] = l[o]!;
        template[o + 1] = l[o + 1]!;
        template[o + 2] = l[o + 2]!;
        template[o + 3] = la;
      }
    } else {
      active++;
      if (la === 0) pureCount++;
    }
  }

  const offsets = new Uint32Array(active);
  const lum = new Uint8Array(active);
  const weight = new Float32Array(active);
  const overlayR = new Float32Array(active);
  const overlayG = new Float32Array(active);
  const overlayB = new Float32Array(active);
  const maskArrays = new Map<string, Uint8Array>();
  const maskEntries: Array<[Uint8Array, Uint8Array]> = [];
  for (const [name, m] of masks) {
    const arr = new Uint8Array(active);
    maskArrays.set(name, arr);
    maskEntries.push([arr, m.data]);
  }

  let pureIndex = 0;
  let mixedIndex = pureCount;
  for (let p = 0; p < n; p++) {
    const o = p * 4;
    const faByte = b[o + 3]!;
    const laByte = l ? l[o + 3]! : 0;
    if (faByte === 0 || laByte === 255) continue;
    const j = laByte === 0 ? pureIndex++ : mixedIndex++;
    const fa = faByte / 255;
    const la = laByte / 255;
    const aFinal = la + fa * (1 - la);
    offsets[j] = o;
    lum[j] = b[o]!;
    weight[j] = (fa * (1 - la)) / aFinal;
    if (l && laByte > 0) {
      const k = la / aFinal;
      overlayR[j] = l[o]! * k;
      overlayG[j] = l[o + 1]! * k;
      overlayB[j] = l[o + 2]! * k;
    }
    template[o + 3] = Math.round(aFinal * 255);
    for (const [arr, md] of maskEntries) arr[j] = md[o + 3]!;
  }

  return { width, height, template, offsets, pureCount, lum, weight, overlayR, overlayG, overlayB, masks: maskArrays };
}

// ---------------------------------------------------------------------------
// 色彩查表（每次合成建立；256 格 × 3 通道，255 尺度）
// ---------------------------------------------------------------------------

interface ColorLut {
  readonly r: Float32Array;
  readonly g: Float32Array;
  readonly b: Float32Array;
}

/** `shade = clamp(L / 0.88, 0, 1)`，`L ∈ [0,1]` 由 8-bit 灰階換算。 */
const SHADE_LUT: Float64Array = (() => {
  const lut = new Float64Array(256);
  for (let i = 0; i < 256; i++) lut[i] = Math.min(Math.max(i / 255 / L_REF, 0), 1);
  return lut;
})();

/** `color × shade`（255 尺度）。 */
function shadedLut(color: Rgb255, factor = 1): ColorLut {
  const r = new Float32Array(256);
  const g = new Float32Array(256);
  const b = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const s = SHADE_LUT[i]!;
    r[i] = color.r * factor * s;
    g[i] = color.g * factor * s;
    b[i] = color.b * factor * s;
  }
  return { r, g, b };
}

/** 頭部用的查表：明度先經 `headTone` 換算（#391）。 */
function headLut(lut: ColorLut): ColorLut {
  const pick = (src: Float32Array): Float32Array => src.map((_, l) => src[headTone(l)]!);
  return { r: pick(lut.r), g: pick(lut.g), b: pick(lut.b) };
}

/** `Screen(C, star) = 1 − (1 − C)(1 − star)`（255 尺度逐格）。 */
function screenLut(base: ColorLut, star: Rgb255): ColorLut {
  const r = new Float32Array(256);
  const g = new Float32Array(256);
  const b = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    r[i] = 255 - ((255 - base.r[i]!) * (255 - star.r)) / 255;
    g[i] = 255 - ((255 - base.g[i]!) * (255 - star.g)) / 255;
    b[i] = 255 - ((255 - base.b[i]!) * (255 - star.b)) / 255;
  }
  return { r, g, b };
}

// ---------------------------------------------------------------------------
// 熱迴圈（無配置）
// ---------------------------------------------------------------------------

/** 四捨五入至 8-bit（輸入恆為非負有限值）。 */
function roundLut(src: Float32Array): Uint8Array {
  const out = new Uint8Array(256);
  for (let i = 0; i < 256; i++) out[i] = Math.min(255, (src[i]! + 0.5) | 0);
  return out;
}

function runSolid(plan: TintPlan, out: Uint8Array, base: ColorLut): void {
  const { offsets, pureCount, lum, weight, overlayR, overlayG, overlayB } = plan;
  const pr = base.r;
  const pg = base.g;
  const pb = base.b;
  // 無線稿覆蓋：C_final = C_out，直接查 8-bit 表。
  const qr = roundLut(pr);
  const qg = roundLut(pg);
  const qb = roundLut(pb);
  for (let j = 0; j < pureCount; j++) {
    const o = offsets[j]!;
    const L = lum[j]!;
    out[o] = qr[L]!;
    out[o + 1] = qg[L]!;
    out[o + 2] = qb[L]!;
  }
  for (let j = pureCount, n = offsets.length; j < n; j++) {
    const o = offsets[j]!;
    const L = lum[j]!;
    const w = weight[j]!;
    out[o] = (overlayR[j]! + pr[L]! * w + 0.5) | 0;
    out[o + 1] = (overlayG[j]! + pg[L]! * w + 0.5) | 0;
    out[o + 2] = (overlayB[j]! + pb[L]! * w + 0.5) | 0;
  }
}

/** `C_out = lerp(base, second, a_mask × strength)`。 */
function runLerp(
  plan: TintPlan,
  out: Uint8Array,
  base: ColorLut,
  second: ColorLut,
  mask: Uint8Array,
  strength: number,
): void {
  const { offsets, pureCount, lum, weight, overlayR, overlayG, overlayB } = plan;
  const k = strength / 255;
  const pr = base.r;
  const pg = base.g;
  const pb = base.b;
  const sr = second.r;
  const sg = second.g;
  const sb = second.b;
  for (let j = 0; j < pureCount; j++) {
    const o = offsets[j]!;
    const L = lum[j]!;
    const t = mask[j]! * k;
    const r0 = pr[L]!;
    const g0 = pg[L]!;
    const b0 = pb[L]!;
    out[o] = (r0 + (sr[L]! - r0) * t + 0.5) | 0;
    out[o + 1] = (g0 + (sg[L]! - g0) * t + 0.5) | 0;
    out[o + 2] = (b0 + (sb[L]! - b0) * t + 0.5) | 0;
  }
  for (let j = pureCount, n = offsets.length; j < n; j++) {
    const o = offsets[j]!;
    const L = lum[j]!;
    const w = weight[j]!;
    const t = mask[j]! * k;
    const r0 = pr[L]!;
    const g0 = pg[L]!;
    const b0 = pb[L]!;
    out[o] = (overlayR[j]! + (r0 + (sr[L]! - r0) * t) * w + 0.5) | 0;
    out[o + 1] = (overlayG[j]! + (g0 + (sg[L]! - g0) * t) * w + 0.5) | 0;
    out[o + 2] = (overlayB[j]! + (b0 + (sb[L]! - b0) * t) * w + 0.5) | 0;
  }
}

const ZERO_MASK_CACHE = new Map<number, Uint8Array>();
function zeroMask(length: number): Uint8Array {
  let m = ZERO_MASK_CACHE.get(length);
  if (!m) {
    m = new Uint8Array(length);
    ZERO_MASK_CACHE.set(length, m);
  }
  return m;
}

/** 三花：`lerp(lerp(C_base_w, C_a, a_mask_a × k), C_b, a_mask_b × k)`。 */
function runCalico(
  plan: TintPlan,
  out: Uint8Array,
  white: ColorLut,
  patchA: ColorLut,
  patchB: ColorLut,
  maskAIn: Uint8Array | null,
  maskBIn: Uint8Array | null,
  strength: number,
): void {
  const { offsets, lum, weight, overlayR, overlayG, overlayB } = plan;
  const k = strength / 255;
  const maskA = maskAIn ?? zeroMask(offsets.length);
  const maskB = maskBIn ?? zeroMask(offsets.length);
  const wr0 = white.r;
  const wg0 = white.g;
  const wb0 = white.b;
  const ar = patchA.r;
  const ag = patchA.g;
  const ab = patchA.b;
  const br = patchB.r;
  const bg = patchB.g;
  const bb = patchB.b;
  for (let j = 0, n = offsets.length; j < n; j++) {
    const o = offsets[j]!;
    const L = lum[j]!;
    const w = weight[j]!;
    const ta = maskA[j]! * k;
    const tb = maskB[j]! * k;
    const wr = wr0[L]!;
    const wg = wg0[L]!;
    const wb = wb0[L]!;
    const r1 = wr + (ar[L]! - wr) * ta;
    const g1 = wg + (ag[L]! - wg) * ta;
    const b1 = wb + (ab[L]! - wb) * ta;
    out[o] = (overlayR[j]! + (r1 + (br[L]! - r1) * tb) * w + 0.5) | 0;
    out[o + 1] = (overlayG[j]! + (g1 + (bg[L]! - g1) * tb) * w + 0.5) | 0;
    out[o + 2] = (overlayB[j]! + (b1 + (bb[L]! - b1) * tb) * w + 0.5) | 0;
  }
}

/** 依序套用任意層數的遮罩換色（側面零件用）；`mask × strength` 混入 `lut`，最後疊上層。 */
interface TintStep {
  readonly lut: ColorLut;
  readonly mask: Uint8Array;
  readonly strength: number;
}

function runSteps(plan: TintPlan, out: Uint8Array, base: ColorLut, steps: readonly TintStep[]): void {
  const { offsets, lum, weight, overlayR, overlayG, overlayB } = plan;
  for (let j = 0, n = offsets.length; j < n; j++) {
    const o = offsets[j]!;
    const L = lum[j]!;
    const w = weight[j]!;
    let r = base.r[L]!;
    let g = base.g[L]!;
    let b = base.b[L]!;
    for (const step of steps) {
      const t = (step.mask[j]! * step.strength) / 255;
      r += (step.lut.r[L]! - r) * t;
      g += (step.lut.g[L]! - g) * t;
      b += (step.lut.b[L]! - b) * t;
    }
    out[o] = (overlayR[j]! + r * w + 0.5) | 0;
    out[o + 1] = (overlayG[j]! + g * w + 0.5) | 0;
    out[o + 2] = (overlayB[j]! + b * w + 0.5) | 0;
  }
}

function finish(plan: TintPlan, out: Uint8Array): RgbaImage {
  return { width: plan.width, height: plan.height, data: out };
}

// ---------------------------------------------------------------------------
// 合成器
// ---------------------------------------------------------------------------

/** 預合成結果（全部 §3.1 動態槽位）。槽位緩衝區為快取共用之唯讀資料，消費端不得就地修改。 */
export interface ComposedCatParts {
  readonly cacheKey: string;
  readonly compositorVersion: typeof COMPOSITOR_VERSION;
  readonly resolution: CompositorResolution;
  readonly resolved: ResolvedVisualOptions;
  /** 實際使用之品種變體（未知變體已回退至測試貓基準）。 */
  readonly variants: Readonly<{ head: string; ears: string; eyes: string; body: string; tail: string }>;
  /** 預設 17 槽；`includePoseSlots: true` 時另含 7 張姿勢槽與 3 張理毛槽（共 27 槽）；`includeSideSlots: true` 時另含 20 張側面槽。 */
  readonly slots: Readonly<Record<SlotName, RgbaImage>> &
    Readonly<Partial<Record<PoseSlotName | GroomSlotName | SideSlotName, RgbaImage>>>;
  readonly warnings: readonly CompositorWarning[];
  /** 建立合成器時提供 `widgetSnapshotLayout` 才會同步輸出（§2.3 iOS Widget 靜態快照），否則為 `null`。 */
  readonly widgetSnapshot: RgbaImage | null;
}

export interface CatCompositorStats {
  /** 實際執行逐像素合成之次數（快取命中不增加）。 */
  readonly composeCount: number;
  readonly cacheHits: number;
  readonly cacheSize: number;
}

export interface CreateCatCompositorOptions {
  /** LRU 快取容量（預設 16；`0` 代表停用快取）。 */
  readonly cacheCapacity?: number;
  /** 警告記錄器（預設 `console.warn`）。 */
  readonly onWarning?: (warning: CompositorWarning) => void;
  /** 提供時於每次預合成同步輸出 iOS Widget 靜態組合快照。 */
  readonly widgetSnapshotLayout?: WidgetSnapshotLayout;
  /** 側面資產池；要求 `includeSideSlots` 時必須提供且齊全。輸出尺寸由該池的 `resolution` 決定。 */
  readonly sidePool?: CatSideAssetPool;
}

export interface CatCompositor {
  readonly resolution: CompositorResolution;
  /** §1.1 輸入簽章：`composeCatParts(appearance, options?)`。 */
  composeCatParts(appearance: PetAppearance, options?: ExtendedVisualOptions): ComposedCatParts;
  computeCacheKey(appearance: PetAppearance, options?: ExtendedVisualOptions): string;
  getStats(): CatCompositorStats;
  clearCache(): void;
}

type VariantField = 'head' | 'ears' | 'eyes' | 'body' | 'tail';

const FUR_REQUIRED = ['fur_base', 'linework'] as const;

/** 圖層存在判定：`(part, variant, layer)` 對應之 `<part>__<variant>__<layer>` 圖層是否可用。 */
export type LayerPresence = (part: string, variant: string, layer: string) => boolean;

/** {@link resolveCompositorVariants} 之結果。 */
export interface ResolvedCompositorVariants {
  /** 解析後之品種變體（未產圖者已回退至測試貓基準）。 */
  readonly variants: { head: string; ears: string; eyes: string; body: string; tail: string };
  /** 四肢實際使用之變體。 */
  readonly limbVariant: string;
  /** 依序為 options 警告（`resolved.warnings`）→ 變體 → 四肢 → 遮罩；呼叫端可再附加。 */
  readonly warnings: CompositorWarning[];
}

/**
 * 變體、四肢與缺花色遮罩判定（純函式；不讀像素，只依圖層是否存在）。
 * `composeCatParts` 與 `predictCompositorWarnings` 共用本實作，確保兩者警告內容與順序一致。
 */
export function resolveCompositorVariants(
  appearance: PetAppearance,
  resolved: ResolvedVisualOptions,
  has: LayerPresence,
): ResolvedCompositorVariants {
  const hasAll = (part: string, variant: string, layers: readonly string[]): boolean =>
    layers.every((layer) => has(part, variant, layer));
  const warnings: CompositorWarning[] = [...resolved.warnings];

  /** 解析品種變體：未產圖之變體記錄警告並確定性回退至測試貓基準（§2.1）。 */
  const resolveVariant = (
    field: VariantField,
    requested: unknown,
    probeParts: readonly string[],
    requiredLayers: readonly string[],
  ): string => {
    const baseline = BASELINE_VARIANTS[field];
    if (typeof requested === 'string' && probeParts.every((part) => hasAll(part, requested, requiredLayers))) {
      return requested;
    }
    warnings.push({
      code: 'variant_fallback',
      field: `appearance.${field}`,
      requested,
      fallback: baseline,
      message: `appearance.${field}=${JSON.stringify(requested)} 尚無母片，確定性回退至測試貓基準變體 ${baseline}`,
    });
    return baseline;
  };

  const variants = {
    head: resolveVariant('head', appearance.head, ['head'], FUR_REQUIRED),
    ears: resolveVariant('ears', appearance.ears, ['ear_L', 'ear_R'], FUR_REQUIRED),
    eyes: resolveVariant('eyes', appearance.eyes, ['eye_socket_L', 'eye_socket_R'], ['linework']),
    body: resolveVariant('body', appearance.body, ['body_torso'], FUR_REQUIRED),
    tail: resolveVariant('tail', appearance.tail, ['tail'], FUR_REQUIRED),
  };

  // 四肢（AC-3）：解析後 body 為 short_legs 時用短腿四肢；資產缺漏則回退 standard 並發出至多 1 筆警告。
  const limbParts = ['arm_L', 'arm_R', 'leg_L', 'leg_R'] as const;
  let limbVariant: string = FIXED_VARIANTS.limb;
  if (variants.body === SHORT_LEGS_BODY) {
    if (limbParts.every((part) => hasAll(part, SHORT_LEGS_LIMB_VARIANT, FUR_REQUIRED))) {
      limbVariant = SHORT_LEGS_LIMB_VARIANT;
    } else {
      warnings.push({
        code: 'variant_fallback',
        field: 'appearance.body',
        requested: appearance.body,
        fallback: FIXED_VARIANTS.limb,
        message: `appearance.body=${JSON.stringify(appearance.body)} 尚無短腿四肢母片，四肢確定性回退至 ${FIXED_VARIANTS.limb}`,
      });
    }
  }

  // #259 依實際使用的變體判斷，基準也缺件時仍須警告。每次合成最多一筆。
  const maskPattern = resolved.coatPattern;
  const patternMaskNames = PATTERN_MASK_LAYERS[maskPattern];
  if (patternMaskNames.length > 0) {
    const partVariants: Record<FurPartId, string> = {
      head: variants.head, ear_L: variants.ears, ear_R: variants.ears,
      body_torso: variants.body, chest_ruff: FIXED_VARIANTS.chestRuff,
      arm_L: limbVariant, arm_R: limbVariant, leg_L: limbVariant, leg_R: limbVariant,
      tail: variants.tail,
    };
    const missing = PATTERN_APPLICABLE_PARTS[maskPattern].some(part =>
      patternMaskNames.some(layer => !has(part, partVariants[part], layer)) ||
      (part === 'body_torso' && resolved.includePoseSlots && POSED_BODY_SLOTS.some(([, variant]) =>
        patternMaskNames.some(layer => !has(part, variant, layer)))));
    if (missing) {
      warnings.push({
        code: 'pattern_mask_missing',
        field: 'appearance.coatPattern',
        requested: maskPattern,
        fallback: FALLBACK_COAT_PATTERN,
        message: `appearance.coatPattern=${JSON.stringify(maskPattern)} 部分零件缺少花色遮罩，缺少的花紋區塊呈純色`,
      });
    }
  }

  return { variants, limbVariant, warnings };
}

function defaultWarn(warning: CompositorWarning): void {
  const c = (globalThis as { console?: { warn?: (...args: unknown[]) => void } }).console;
  c?.warn?.(`[cat-compositor] ${warning.message}`);
}

/** 內部共用建構：回傳實例與尚未執行的預建步驟清單（呼叫端負責依序執行全部步驟）。 */
function buildCatCompositor(
  pool: CatAssetPool,
  options: CreateCatCompositorOptions,
): { compositor: CatCompositor; steps: ReadonlyArray<() => void> } {
  const cacheCapacity = options.cacheCapacity ?? 16;
  const onWarning = options.onWarning ?? defaultWarn;
  const layout = options.widgetSnapshotLayout ?? null;
  const sidePool = options.sidePool;
  const cache = new Map<string, ComposedCatParts>();
  const plans = new Map<string, TintPlan>();
  let composeCount = 0;
  let cacheHits = 0;

  const has = (part: string, variant: string, layer: string): boolean => pool.layers.has(layerKey(part, variant, layer));
  const get = (part: string, variant: string, layer: string): RgbaImage => {
    const img = pool.layers.get(layerKey(part, variant, layer));
    if (!img) throw new Error(`cat-compositor：資產池缺少 ${layerKey(part, variant, layer)}`);
    return img;
  };
  const hasAll = (part: string, variant: string, layers: readonly string[]): boolean =>
    layers.every((layer) => has(part, variant, layer));

  /** 帶毛零件計畫（含該零件所有可用花色遮罩）。 */
  const furPlan = (part: FurPartId, variant: string): TintPlan => {
    const key = `fur:${part}__${variant}`;
    let plan = plans.get(key);
    if (!plan) {
      const masks = new Map<string, RgbaImage>();
      for (const layers of Object.values(PATTERN_MASK_LAYERS)) {
        for (const layer of layers) {
          const img = pool.layers.get(layerKey(part, variant, layer));
          if (img) masks.set(layer, img);
        }
      }
      plan = buildTintPlan(get(part, variant, 'fur_base'), get(part, variant, 'linework'), masks);
      plans.set(key, plan);
    }
    return plan;
  };
  const featurePlan = (part: 'eye_iris' | 'nose' | 'paw_pad'): TintPlan => {
    const key = `feature:${part}`;
    let plan = plans.get(key);
    if (!plan) {
      if (part === 'eye_iris') {
        plan = buildTintPlan(get(part, FIXED_VARIANTS.iris, 'base'), get(part, FIXED_VARIANTS.iris, 'pupil_highlight'), new Map());
      } else if (part === 'nose') {
        plan = buildTintPlan(get(part, FIXED_VARIANTS.nose, 'base'), get(part, FIXED_VARIANTS.nose, 'linework'), new Map());
      } else {
        const masks = new Map<string, RgbaImage>();
        const mottle = pool.layers.get(layerKey(part, FIXED_VARIANTS.pawPad, 'mottle_mask'));
        if (mottle) masks.set('mottle_mask', mottle);
        plan = buildTintPlan(get(part, FIXED_VARIANTS.pawPad, 'base'), null, masks);
      }
      plans.set(key, plan);
    }
    return plan;
  };

  // --- 預載驗證與預建計畫（測試貓基準變體） ---
  const baselineFur: Array<[FurPartId, string]> = [
    ['head', BASELINE_VARIANTS.head],
    ['ear_L', BASELINE_VARIANTS.ears],
    ['ear_R', BASELINE_VARIANTS.ears],
    ['body_torso', BASELINE_VARIANTS.body],
    ['arm_L', FIXED_VARIANTS.limb],
    ['arm_R', FIXED_VARIANTS.limb],
    ['leg_L', FIXED_VARIANTS.limb],
    ['leg_R', FIXED_VARIANTS.limb],
    ['tail', BASELINE_VARIANTS.tail],
  ];
  /** 預建步驟清單（順序即原同步預建順序；同步版一次跑完，非同步版逐步讓出）。 */
  const steps: Array<() => void> = [];
  for (const [part, variant] of baselineFur) steps.push(() => void furPlan(part, variant));
  steps.push(() => {
    if (hasAll('chest_ruff', FIXED_VARIANTS.chestRuff, FUR_REQUIRED)) furPlan('chest_ruff', FIXED_VARIANTS.chestRuff);
  });
  steps.push(() => void get('eye_socket_L', BASELINE_VARIANTS.eyes, 'linework'));
  steps.push(() => void get('eye_socket_R', BASELINE_VARIANTS.eyes, 'linework'));
  steps.push(() => void featurePlan('eye_iris'));
  steps.push(() => void featurePlan('nose'));
  steps.push(() => void featurePlan('paw_pad'));

  const computeKey = (appearance: PetAppearance, resolved: ResolvedVisualOptions): string =>
    sha256Utf8(canonicalJson(buildCacheKeyPayload(appearance, resolved)));

  const compose = (appearance: PetAppearance, resolved: ResolvedVisualOptions, cacheKey: string): ComposedCatParts => {
    if (resolved.includeSideSlots) assertSideAssetsComplete(sidePool);
    // 變體、四肢與缺遮罩判定與 `predictCompositorWarnings` 共用同一實作（#212 §6 W-A）。
    const { variants, limbVariant, warnings } = resolveCompositorVariants(appearance, resolved, has);

    // 色彩（直接採用 colorParams HEX，嚴禁再次疊加 lightnessDelta／saturationDelta；§1.1）。
    const primary = parseHex(appearance.colorParams.primaryHex, 'colorParams.primaryHex');
    const secondaryHex = appearance.colorParams.secondaryHex;
    const secondary = secondaryHex == null ? null : parseHex(secondaryHex, 'colorParams.secondaryHex');
    const geneticNose = parseHex(resolved.noseColor.hex, 'noseColor.hex');
    const nose = liftedNoseColor(resolved.coatPattern, appearance.colorParams, resolved.noseColor.hex) ?? geneticNose;
    const noseSecondary =
      resolved.noseColor.secondaryHex == null ? null : parseHex(resolved.noseColor.secondaryHex, 'noseColor.secondaryHex');
    const paw = parseHex(resolved.pawPadColor.hex, 'pawPadColor.hex');
    const pawSecondary =
      resolved.pawPadColor.secondaryHex == null ? null : parseHex(resolved.pawPadColor.secondaryHex, 'pawPadColor.secondaryHex');
    const [irisLeftHex, irisRightHex] = IRIS_COLOR_TABLE[resolved.pupilColor];

    const pattern = resolved.coatPattern;
    const primaryLut = shadedLut(primary);
    let secondLut: ColorLut | null = null;
    let calicoLuts: { white: ColorLut; a: ColorLut; b: ColorLut } | null = null;
    switch (pattern) {
      case 'solid':
        break;
      case 'colorpoint':
        secondLut = secondary ? shadedLut(secondary) : primaryLut;
        break;
      case 'tabby_mackerel':
        secondLut = secondary ? shadedLut(secondary) : shadedLut(primary, TABBY_FALLBACK_FACTOR);
        break;
      case 'bicolor_tuxedo':
        secondLut = shadedLut(parseHex(PATTERN_WHITE_HEX, 'PATTERN_WHITE_HEX'));
        break;
      case 'calico':
        calicoLuts = {
          white: shadedLut(parseHex(PATTERN_WHITE_HEX, 'PATTERN_WHITE_HEX')),
          a: primaryLut,
          b: shadedLut(secondary ?? parseHex(PATTERN_DARK_FALLBACK_HEX, 'PATTERN_DARK_FALLBACK_HEX')),
        };
        break;
      case 'tortoiseshell':
        secondLut = shadedLut(secondary ?? parseHex(PATTERN_DARK_FALLBACK_HEX, 'PATTERN_DARK_FALLBACK_HEX'));
        break;
      case 'starry_rare':
        secondLut = screenLut(primaryLut, parseHex(STARRY_SCREEN_HEX, 'STARRY_SCREEN_HEX'));
        break;
    }
    const applicable = PATTERN_APPLICABLE_PARTS[pattern];
    const maskLayers = PATTERN_MASK_LAYERS[pattern];

    /** 上色用的遮罩：需要時修整邊緣（#391）；沒有遮罩時回傳 `null`。 */
    const shownMask = (plan: TintPlan, part: FurPartId, variant: string, layer: string): Uint8Array | null => {
      const mask = plan.masks.get(layer);
      if (!mask) return null;
      const { width, height, template, offsets } = plan;
      if (part === 'head' && fadesChin(pattern, variant)) return chinFadeMask(width, height, template, offsets, mask);
      const until = part === 'body_torso' ? fraysPose(pattern, variant) : 0;
      if (until) return furEdgeMask(width, height, template, offsets, mask, 1, until);
      return mask;
    };

    /** 頭部毛底偏暗的頭型，淺色毛改用提亮的查表；其他部位與顏色照原樣（#391）。`ref` 第 255 格為判斷深淺用的毛色。 */
    const toned = (part: FurPartId, variant: string, lut: ColorLut, ref = lut): ColorLut =>
      part === 'head' && brightensHead(variant, { r: ref.r[255]!, g: ref.g[255]!, b: ref.b[255]! }) ? headLut(lut) : lut;

    const composeFur = (part: FurPartId, variant: string): RgbaImage => {
      const plan = furPlan(part, variant);
      const out = plan.template.slice();
      const base = toned(part, variant, primaryLut);
      const second = secondLut && toned(part, variant, secondLut, pattern === 'starry_rare' ? primaryLut : secondLut);
      const paws = pattern === 'colorpoint' && part === 'body_torso' ? POSE_PAWS[variant] : undefined;
      if (paws && second) {
        const socks = plan.masks.get('mask_bicolor_tuxedo');
        if (!socks) throw new Error('Missing pose sock mask: ' + variant);
        runLerp(plan, out, base, second, pawMask(plan, socks, paws), PATTERN_STRENGTH.colorpoint);
      } else if (!applicable.includes(part)) {
        runSolid(plan, out, base);
      } else if (calicoLuts) {
        const maskA = shownMask(plan, part, variant, maskLayers[0]!);
        const maskB = shownMask(plan, part, variant, maskLayers[1]!);
        if (!maskA && !maskB) runSolid(plan, out, base); // 無專屬遮罩：安全略過 Layer 2
        else {
          const white = toned(part, variant, calicoLuts.white);
          const b = toned(part, variant, calicoLuts.b);
          runCalico(plan, out, white, base, b, maskA, maskB, PATTERN_STRENGTH.calico);
        }
      } else {
        const mask = shownMask(plan, part, variant, maskLayers[0]!);
        if (!mask || !second || pattern === 'solid') runSolid(plan, out, base);
        else runLerp(plan, out, base, second, mask, PATTERN_STRENGTH[pattern]);
      }
      return finish(plan, out);
    };

    const composeIris = (hex: string): RgbaImage => {
      const plan = featurePlan('eye_iris');
      const out = plan.template.slice();
      runSolid(plan, out, shadedLut(parseHex(hex, 'iris')));
      return finish(plan, out);
    };

    const composeNose = (): RgbaImage => {
      // 鼻頭無專屬花斑遮罩資產時，secondaryHex 安全略過（§2.2 B；比照 Layer 2 缺遮罩規則）。
      const plan = featurePlan('nose');
      const out = plan.template.slice();
      const mask = plan.masks.get('mottle_mask');
      if (noseSecondary && mask) runLerp(plan, out, shadedLut(nose), shadedLut(noseSecondary), mask, 1);
      else runSolid(plan, out, shadedLut(nose));
      return finish(plan, out);
    };

    const pawLut = shadedLut(paw);
    const pawSecondLut = pawSecondary ? shadedLut(pawSecondary) : null;
    const composePaw = (): RgbaImage => {
      const plan = featurePlan('paw_pad');
      const out = plan.template.slice();
      const mask = plan.masks.get('mottle_mask');
      if (pawSecondLut && mask) runLerp(plan, out, pawLut, pawSecondLut, mask, 1);
      else runSolid(plan, out, pawLut);
      return finish(plan, out);
    };

    const copyLayer = (img: RgbaImage): RgbaImage => ({ width: img.width, height: img.height, data: img.data.slice() });

    const chestRuff =
      resolved.coatLength === 'long' && hasAll('chest_ruff', FIXED_VARIANTS.chestRuff, FUR_REQUIRED)
        ? composeFur('chest_ruff', FIXED_VARIANTS.chestRuff)
        : createTransparentPixel();

    // 左右肉球共用同一母片與色彩，結果相同：合成一次後複製獨立緩衝區。
    const pawPad = composePaw();

    const slots: Record<SlotName, RgbaImage> = {
      slot_head: composeFur('head', variants.head),
      slot_ear_L: composeFur('ear_L', variants.ears),
      slot_ear_R: composeFur('ear_R', variants.ears),
      slot_eye_socket_L: copyLayer(get('eye_socket_L', variants.eyes, 'linework')),
      slot_eye_socket_R: copyLayer(get('eye_socket_R', variants.eyes, 'linework')),
      slot_eye_iris_L: composeIris(irisLeftHex),
      slot_eye_iris_R: composeIris(irisRightHex),
      slot_nose: composeNose(),
      slot_body_torso: composeFur('body_torso', variants.body),
      slot_chest_ruff: chestRuff,
      slot_arm_L: composeFur('arm_L', limbVariant),
      slot_arm_R: composeFur('arm_R', limbVariant),
      slot_paw_pad_L: pawPad,
      slot_paw_pad_R: { width: pawPad.width, height: pawPad.height, data: pawPad.data.slice() },
      slot_leg_L: composeFur('leg_L', limbVariant),
      slot_leg_R: composeFur('leg_R', limbVariant),
      slot_tail: fitSlot(composeFur('tail', variants.tail), variants.tail, true),
    };
    // 防呆：槽位集合必須與 §3.1 鎖定清單完全一致。
    if (Object.keys(slots).length !== SLOT_NAMES.length) throw new Error('cat-compositor：槽位數量與 §3.1 不符');

    // 專用姿勢槽（預設不合成，保護 TC-B1-04 < 20ms）：同一套 composeFur、同一貓毛色／花色。
    const outSlots: Record<string, RgbaImage> = slots;
    if (resolved.includePoseSlots) {
      for (const [poseSlot, variant] of POSED_BODY_SLOTS) {
        if (!hasAll('body_torso', variant, FUR_REQUIRED)) {
          throw new Error(`cat-compositor：includePoseSlots 需要資產池含 body_torso__${variant}__{fur_base,linework}`);
        }
        outSlots[poseSlot] = fitSlot(composeFur('body_torso', variant), variants.body, false);
      }
    }

    if (resolved.includeSideSlots) {
      Object.assign(
        outSlots,
        // 開頭已檢查過 sidePool 存在且齊全。
        composeSideSlots(sidePool!, variants, resolved, {
          primary: primaryLut,
          second: secondLut,
          calico: calicoLuts,
          nose: shadedLut(nose),
          irisLeft: shadedLut(parseHex(irisLeftHex, 'iris')),
          irisRight: shadedLut(parseHex(irisRightHex, 'iris')),
          furBase: calicoLuts ? parseHex(PATTERN_WHITE_HEX, 'PATTERN_WHITE_HEX') : primary,
          eyeLine: faceLineColor('eyes', pattern, appearance.colorParams),
        }),
      );
    }

    // 最後才變形，讓花紋與線稿跟著身體一起變寬；等級 0 不進入。
    if (resolved.bodyLevel !== 0) {
      for (const slot of BODY_LEVEL_SLOTS) {
        const image = outSlots[slot];
        if (image) outSlots[slot] = fitBodyLevel(image, slot, resolved.bodyLevel, variants.body);
      }
    }

    for (const w of warnings) onWarning(w);

    const frozenSlots = Object.freeze(slots) as ComposedCatParts['slots'];
    return Object.freeze({
      cacheKey,
      compositorVersion: COMPOSITOR_VERSION,
      resolution: pool.resolution,
      resolved,
      variants: Object.freeze(variants),
      slots: frozenSlots,
      warnings: Object.freeze(warnings),
      widgetSnapshot: layout ? composeStaticWidgetSnapshot(frozenSlots, centerEnlarged(layout, frozenSlots, pool.resolution)) : null,
    });
  };

  const compositor: CatCompositor = {
    resolution: pool.resolution,
    composeCatParts(appearance: PetAppearance, visualOptions?: ExtendedVisualOptions): ComposedCatParts {
      const resolved = resolveVisualOptions(appearance, visualOptions);
      const cacheKey = computeKey(appearance, resolved);
      const hit = cache.get(cacheKey);
      if (hit) {
        cacheHits++;
        cache.delete(cacheKey);
        cache.set(cacheKey, hit);
        return hit;
      }
      const result = compose(appearance, resolved, cacheKey);
      composeCount++;
      if (cacheCapacity > 0) {
        cache.set(cacheKey, result);
        while (cache.size > cacheCapacity) {
          const oldest = cache.keys().next().value as string;
          cache.delete(oldest);
        }
      }
      return result;
    },
    computeCacheKey(appearance: PetAppearance, visualOptions?: ExtendedVisualOptions): string {
      return computeKey(appearance, resolveVisualOptions(appearance, visualOptions));
    },
    getStats(): CatCompositorStats {
      return { composeCount, cacheHits, cacheSize: cache.size };
    },
    clearCache(): void {
      cache.clear();
    },
  };
  return { compositor, steps };
}

/** 版面以原畫布左上角定位；四邊加寬過的圖要往左上移，貓才會留在原位。 */
function centerEnlarged(layout: WidgetSnapshotLayout, slots: ComposedCatParts['slots'], resolution: number): WidgetSnapshotLayout {
  return {
    ...layout,
    layers: layout.layers.map((layer) => {
      const pad = Math.max(0, ((slots[layer.slot]?.width ?? 0) - resolution) / 2);
      return pad === 0 ? layer : { ...layer, dx: layer.dx - pad * layer.scale, dy: layer.dy - pad * layer.scale };
    }),
  };
}

/**
 * 建立預合成器實例（預載資產池並預建全部著色計畫）。
 * 資產池缺少測試貓基準變體之必要圖層時立即拋錯（於預載階段失敗，不延遲至合成）。
 */
export function createCatCompositor(pool: CatAssetPool, options: CreateCatCompositorOptions = {}): CatCompositor {
  const { compositor, steps } = buildCatCompositor(pool, options);
  for (const step of steps) step();
  return compositor;
}

/**
 * 非同步版 `createCatCompositor`：預建步驟與同步版相同且同序，每完成一步即 `await yieldFn()`
 * （讓出方式由呼叫端注入；本套件不使用計時器）。缺基準圖層時以 rejected promise 呈現。
 */
export async function createCatCompositorAsync(
  pool: CatAssetPool,
  options: CreateCatCompositorOptions,
  yieldFn: () => Promise<void>,
): Promise<CatCompositor> {
  const { compositor, steps } = buildCatCompositor(pool, options);
  for (const step of steps) {
    step();
    await yieldFn();
  }
  return compositor;
}

interface SideLuts {
  readonly primary: ColorLut;
  readonly second: ColorLut | null;
  readonly calico: { readonly white: ColorLut; readonly a: ColorLut; readonly b: ColorLut } | null;
  readonly nose: ColorLut;
  readonly irisLeft: ColorLut;
  readonly irisRight: ColorLut;
  /** 毛底色：三花為白色，其餘為主色；閉眼線未啟用換色時，決定閉眼線稿是否提亮。 */
  readonly furBase: Rgb255;
  /** 閉眼線的顯示色；`null` 表示不啟用。 */
  readonly eyeLine: Rgb255 | null;
}

/**
 * 合成 20 張側面槽（#292 A-2；契約 §3.1.2）。影像幾何已在素材內完成，此處只上色與疊合，
 * 不做任何位移；短腿貓的整組下移由 Rive 處理（M-292-11）。側面圖無花色遮罩的零件依規則呈主色，不發警告。
 */
function composeSideSlots(
  pool: CatSideAssetPool,
  variants: ComposedCatParts['variants'],
  resolved: ResolvedVisualOptions,
  luts: SideLuts,
): Record<SideSlotName, RgbaImage> {
  const pattern = resolved.coatPattern;
  const { torso, limb } = sideBodyVariants(variants.body);
  const long = resolved.coatLength === 'long';

  // 左右朝向共用毛底與線稿：單次合成內重用，結束即釋放。
  const loaded = new Map<string, RgbaImage>();
  const layer = (name: string): RgbaImage | null => {
    const actual = resolveSideLayerName(name);
    if (actual === null) return null;
    let img = loaded.get(actual);
    if (!img) {
      img = pool.loadLayer(actual);
      loaded.set(actual, img);
    }
    return img;
  };
  const need = (name: string): RgbaImage => {
    const img = layer(name);
    if (!img) throw new Error(`cat-compositor：側面零件清單沒有 ${name}`);
    return img;
  };

  /** `steps` 為 [遮罩圖層, 顏色, 強度]；沒有該遮罩時略過。 */
  const tint = (
    key: string,
    baseLayer: string,
    base: ColorLut,
    steps: ReadonlyArray<readonly [string, ColorLut, number]>,
    frays = 0,
  ): RgbaImage => {
    const masks = new Map<string, RgbaImage>();
    for (const [name] of steps) {
      const img = layer(`${key}__${name}`);
      if (img) masks.set(name, img);
    }
    const plan = buildTintPlan(trimEarRoot(key, need(`${key}__${baseLayer}`)), need(`${key}__linework`), masks);
    const out = plan.template.slice();
    let distance: Int32Array | undefined;
    const until = key.startsWith('side_head') ? HEAD_FRAY_UNTIL : undefined;
    const active = steps.flatMap(([name, lut, strength]) => {
      const mask = plan.masks.get(name);
      if (!mask) return [];
      // 色塊先對齊位置（#395），直線邊緣再改成毛邊（#391）。
      if (!frays || name === 'mask_nose') return [{ lut, mask, strength }];
      const { width, height, template, offsets } = plan;
      distance ??= silhouetteDistance(width, height, template);
      const placed = placeSidePatch(key, name, width, height, offsets, mask);
      const frayed = furEdgeMask(width, height, template, offsets, placed, frays, until, distance);
      return [{ lut, mask: cheekGapMask(key, name, width, offsets, frayed), strength }];
    });
    runSteps(plan, out, base, active);
    return finish(plan, out);
  };

  const fur = (part: string, variant: string, facingLeft = false): RgbaImage => {
    const masks = sidePatternMasks(part, pattern, facingLeft);
    const steps: Array<readonly [string, ColorLut, number]> = [];
    let base = luts.primary;
    if (luts.calico) {
      base = luts.calico.white; // 胸毛沒有色塊遮罩，側面固定白底（M-292-10）
      steps.push([masks[0]!, luts.calico.a, PATTERN_STRENGTH.calico]);
      steps.push([masks[1]!, luts.calico.b, PATTERN_STRENGTH.calico]);
    } else if (luts.second && pattern !== 'solid' && pattern !== 'calico') {
      steps.push([masks[0]!, luts.second, PATTERN_STRENGTH[pattern]]);
    }
    if (part === 'side_head') steps.push(['mask_nose', luts.nose, 1]);
    return tint(`${part}__${variant}`, 'fur_base', base, steps, fraysSide(pattern, part));
  };

  // 近側眼：朝右為貓的左眼，朝左為右眼（D-SW03-11）；遠側眼只有標準圓頭看得到。
  const eye = (near: ColorLut, far: ColorLut): RgbaImage =>
    tint(`side_eye_open__${variants.head}_${variants.eyes}`, 'base', near, [['mask_iris_far', far, 1]]);

  /** 轉身與蹲伏是含腳的整身圖；長毛直接疊上該姿勢的胸毛。 */
  const pose = (variant: string): RgbaImage => {
    const whole = fur('side_torso', variant);
    const body = variant === 'pose_turn_34' ? fillNape(whole) : whole;
    return long ? alphaOver(body, fur('side_chest_ruff', variant)) : body;
  };

  const closed = need(`side_eye_closed__${variants.head}__linework`);
  return {
    slot_side_head_right: fur('side_head', variants.head),
    slot_side_head_left: fur('side_head', variants.head, true),
    slot_side_ear_near_right: fur('side_ear_near', variants.ears),
    slot_side_ear_near_left: fur('side_ear_near', variants.ears, true),
    slot_side_ear_far_right: extendFarEar(variants.ears, fur('side_ear_far', variants.ears)),
    slot_side_ear_far_left: extendFarEar(variants.ears, fur('side_ear_far', variants.ears, true)),
    slot_side_eye_open_right: eye(luts.irisLeft, luts.irisRight),
    slot_side_eye_open_left: eye(luts.irisRight, luts.irisLeft),
    slot_side_eye_closed: closedEye(closed, luts.furBase, luts.eyeLine),
    slot_side_torso: fur('side_torso', torso),
    slot_side_arm_near: fur('side_arm_near', limb),
    slot_side_arm_far: fur('side_arm_far', limb),
    slot_side_leg_near: fur('side_leg_near', limb),
    slot_side_leg_far: fur('side_leg_far', limb),
    slot_side_tail: liftShortPlume(variants.body, variants.tail, fur('side_tail', variants.tail)),
    slot_side_pose_turn_15: pose('pose_turn_15'),
    slot_side_pose_turn_34: pose('pose_turn_34'),
    slot_side_pose_turn_profile: pose('pose_turn_profile'),
    slot_side_pose_side_crouch: pose('pose_side_crouch'),
    slot_side_chest_ruff: long ? fur('side_chest_ruff', 'side') : createTransparentPixel(),
  };
}

/**
 * 側面閉眼線稿：深色毛改用閉眼線的顯示色（M-395-3、M-395-6）。
 * 未啟用時（重點色、三花、玳瑁與較淺的主色）沿用 M-292-21：深色毛提亮 RGB，其餘原樣複製。透明度都不變。
 */
function closedEye(line: RgbaImage, fur: Rgb255, eyeLine: Rgb255 | null): RgbaImage {
  if (eyeLine) return recolorFaceLine(line, eyeLine);
  const data = line.data.slice();
  if (0.2126 * fur.r + 0.7152 * fur.g + 0.0722 * fur.b < SIDE_CLOSED_EYE_DARK_LUMA) {
    for (let i = 0; i < data.length; i++) {
      if (i % 4 !== 3) data[i] = Math.min(255, Math.floor(data[i]! * SIDE_CLOSED_EYE_DARK_GAIN + 0.5));
    }
  }
  return { width: line.width, height: line.height, data };
}

/** 非預乘 RGBA 的 SrcOver 疊合，回傳新圖。 */
function alphaOver(under: RgbaImage, over: RgbaImage): RgbaImage {
  const data = under.data.slice();
  const o = over.data;
  for (let i = 0; i < data.length; i += 4) {
    const oa = o[i + 3]! / 255;
    if (oa === 0) continue;
    const ua = (data[i + 3]! / 255) * (1 - oa);
    const a = oa + ua;
    for (let c = 0; c < 3; c++) data[i + c] = ((o[i + c]! * oa + data[i + c]! * ua) / a + 0.5) | 0;
    data[i + 3] = Math.round(a * 255);
  }
  return { width: under.width, height: under.height, data };
}

// #260. Map the painted tail root to (116,512) in the rig's 1024px
// texture. Coefficients are inverse rotation / scale, shared with Android.
// Pose scaling is about the torso centre, after tint, masks and linework.
function fitSlot(src: RgbaImage, variant: string, tail: boolean): RgbaImage {
  let xx = 1, xy = 0, yy = 1, rootX = 512, rootY = 512;
  if (tail) {
    switch (variant) {
      // #391. Length 0.45, thickness 0.75; the root cut (148, 625) lands at (330, 625), behind the body.
      case 'short_bobtail': xx = 1 / 0.45; yy = 1 / 0.75; rootX = -327.56; rootY = 474.33; break;
      case 'long_straight': xx = yy = 0.94; xy = 0.85; rootX = 148; rootY = 830; break;
      // #391. Turned upwards and enlarged, so more than the tip shows beside the body.
      case 'fluffy_plume': xx = yy = 1.05; xy = 0.30; rootX = 172; rootY = 790; break;
      case 'kinked_kirin': xx = yy = 0.38; xy = 1.04; rootX = 325; rootY = 870; break;
      default: return src;
    }
  } else {
    switch (variant) {
      case 'chubby': xx = 0.94; break;
      case 'large_fluffy': xx = 0.96; yy = 0.96; break;
      case 'giant_fluffy': xx = 0.93; yy = 0.94; break;
      case 'short_legs': yy = 1.08; break;
      default: return src;
    }
  }
  const bobtail = tail && variant === 'short_bobtail';
  const { width, height } = src;
  const data = new Uint8Array(src.data.length);
  // Copy whole pixels at once; the copy only happens for an unaligned view.
  const bytes = src.data.byteOffset % 4 === 0 ? src.data : new Uint8Array(src.data);
  const from = new Uint32Array(bytes.buffer, bytes.byteOffset, width * height);
  const to = new Uint32Array(data.buffer);
  const unit = width / 1024;
  // The bobtail has no shear, so its source column depends on x alone and is computed once.
  const columns = new Int32Array(bobtail ? width : 0);
  for (let x = 0; x < columns.length; x++) {
    let px = rootX * unit + xx * (x + 0.5 - 116 * unit);
    // #391. Lengthen only the hidden root and squeeze its flat cut, so no pose uncovers the cut.
    if (px < 260 * unit) px = Math.min(232.6 * unit + 0.1054 * px, 8 * px + 2601 * unit);
    columns[x] = Math.floor(px);
  }
  for (let y = 0; y < height; y++) {
    const dy = y + 0.5 - height / 2;
    if (bobtail) {
      const sy = Math.floor(rootY * unit + yy * dy);
      if (sy < 0 || sy >= height) continue;
      for (let x = 0; x < width; x++) {
        const sx = columns[x]!;
        if (sx >= 0 && sx < width) to[y * width + x] = from[sy * width + sx]!;
      }
      continue;
    }
    for (let x = 0; x < width; x++) {
      const dx = x + 0.5 - (tail ? 116 : 512) * unit;
      const sx = Math.floor(rootX * unit + xx * dx + xy * dy);
      const sy = Math.floor(rootY * unit - xy * dx + yy * dy);
      if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
      to[y * width + x] = from[sy * width + sx]!;
    }
  }
  return { width, height, data };
}

// #260. Paw centres and feather radii in a 300-unit square, before pose fitting.
// Limit the existing sock alpha to visible feet so chest and neck stay untouched.
type Paw = readonly [number, number, number, number];
const POSE_PAWS: Readonly<Record<string, readonly Paw[]>> = {
  pose_belly_roll: [[113, 134, 24, 28], [157, 112, 22, 24], [251, 176, 26, 32], [183, 212, 22, 33]],
  pose_jump_leap: [[33, 228, 22, 30], [77, 237, 24, 28], [228, 176, 27, 20], [265, 153, 22, 19]],
  pose_sleep_curl: [[60, 214, 22, 18], [92, 224, 26, 16], [192, 217, 36, 18]],
  pose_loaf: [[100, 217, 20, 14]],
  pose_play: [[32, 215, 24, 18], [85, 223, 26, 19], [235, 215, 24, 22], [192, 208, 18, 12]],
  pose_side_sleep: [[25, 187, 22, 16], [65, 200, 24, 16], [272, 185, 20, 16], [245, 195, 22, 16]],
  pose_stretch: [[40, 252, 26, 19], [102, 265, 28, 19], [242, 215, 24, 22]],
  pose_groom_face: [[96, 164, 20, 18], [89, 231, 26, 18], [129, 226, 17, 12], [199, 231, 28, 17]],
  pose_groom_chest: [[92, 258, 22, 18], [127, 264, 26, 19], [188, 259, 27, 17]],
  pose_groom_leg: [[56, 235, 24, 17], [111, 247, 26, 18], [189, 250, 28, 22], [201, 70, 24, 28]],
};

function pawMask(plan: TintPlan, socks: Uint8Array, paws: readonly Paw[]): Uint8Array {
  return socks.map((alpha, i) => {
    if (!alpha) return 0;
    const pixel = plan.offsets[i]! / 4;
    const x = ((pixel % plan.width) + 0.5) * 300 / plan.width;
    const y = (Math.floor(pixel / plan.width) + 0.5) * 300 / plan.height;
    let weight = 0;
    for (const [cx, cy, rx, ry] of paws) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      weight = Math.max(weight, 1 - dx * dx - dy * dy);
    }
    return Math.round(alpha * Math.min(1, weight * 1.5));
  });
}
