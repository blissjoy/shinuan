/**
 * 預載資產池（PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §2.1、§2.3）。
 *
 * 預載時一次性將 `1024×1024` 母片降採樣為執行期目標解析度（預設 `512×512`，
 * 亦支援 `1024` 原始解析度模式），之後合成不再重複縮放。本模組不含任何平台 I/O，
 * 母片解碼由呼叫端（例如 `./node` 子路徑之 Node 載入器）負責。
 */

import { assertRgbaImage, resampleToResolution, type RgbaImage } from './raster';

/** 母片原生解析度（§2.1）。 */
export const MASTER_RESOLUTION = 1024;
/** 執行期預設目標解析度（§2.3）。 */
export const DEFAULT_RUNTIME_RESOLUTION = 512;
export const SUPPORTED_RESOLUTIONS = Object.freeze([512, 1024] as const);
export type CompositorResolution = (typeof SUPPORTED_RESOLUTIONS)[number];

/** 預合成器會讀取之零件前綴（其餘如 `eyelid_expr`、`mouth_expr`、`whiskers`、`ANCHOR_01` 屬 `.riv` 內建靜態件）。 */
export const COMPOSITOR_PART_IDS = Object.freeze([
  'head',
  'ear_L',
  'ear_R',
  'eye_socket_L',
  'eye_socket_R',
  'eye_iris',
  'nose',
  'body_torso',
  'chest_ruff',
  'arm_L',
  'arm_R',
  'paw_pad',
  'leg_L',
  'leg_R',
  'tail',
] as const);

const LAYER_NAME_PATTERN = /^([A-Za-z]+(?:_[A-Za-z]+)*?)__([a-z0-9_]+)__([a-z0-9_]+)$/;

/** 解析 `<part_id>__<variant_id>__<layer>`（不含副檔名）。 */
export function parseLayerName(name: string): { part: string; variant: string; layer: string } | null {
  const m = LAYER_NAME_PATTERN.exec(name);
  if (!m) return null;
  return { part: m[1]!, variant: m[2]!, layer: m[3]! };
}

/** 是否為預合成器需要預載之圖層。 */
export function isCompositorLayerName(name: string): boolean {
  const parsed = parseLayerName(name);
  return parsed !== null && (COMPOSITOR_PART_IDS as readonly string[]).includes(parsed.part);
}

export function layerKey(part: string, variant: string, layer: string): string {
  return `${part}__${variant}__${layer}`;
}

/** 已降採樣至執行期解析度之唯讀資產池。 */
export interface CatAssetPool {
  readonly resolution: CompositorResolution;
  readonly layers: ReadonlyMap<string, RgbaImage>;
}

export interface CreateCatAssetPoolOptions {
  readonly resolution?: CompositorResolution;
}

/**
 * 建立資產池：驗證每張母片為 `1024×1024` RGBA，並一次性縮放至目標解析度（深拷貝，不共用呼叫端緩衝區）。
 * 非預合成器圖層（如表情線稿）會被略過。
 */
export function createCatAssetPool(
  sources: Iterable<readonly [string, RgbaImage]>,
  options: CreateCatAssetPoolOptions = {},
): CatAssetPool {
  const resolution = options.resolution ?? DEFAULT_RUNTIME_RESOLUTION;
  if (!(SUPPORTED_RESOLUTIONS as readonly number[]).includes(resolution)) {
    throw new RangeError(`cat-compositor：不支援之執行期解析度 ${String(resolution)}（僅 512／1024）`);
  }
  const layers = new Map<string, RgbaImage>();
  for (const [name, image] of sources) {
    if (!isCompositorLayerName(name)) continue;
    assertRgbaImage(image, name);
    if (image.width !== MASTER_RESOLUTION || image.height !== MASTER_RESOLUTION) {
      throw new RangeError(`cat-compositor：${name} 必須為 1024×1024 母片，收到 ${image.width}×${image.height}`);
    }
    const resized = resampleToResolution(image, resolution);
    layers.set(name, {
      width: resized.width,
      height: resized.height,
      data: resized === image ? image.data.slice() : resized.data,
    });
  }
  return { resolution, layers };
}
