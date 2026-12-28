/**
 * 圖片注入兩種模式（PO D4）。
 * - 模式 A：載入 Node 預先合成的 17 槽 PNG（scripts/precompose-slots.ts 產出）。
 * - 模式 B：瀏覽器內解碼母片 → cat-compositor 核心合成 → 編碼 PNG → 注入，並量測耗時。
 * 各模式都另外注入 9 張臉部線稿原圖（#395 D-395-04；`.riv` 必備，缺一張即無法載入）。
 */

import {
  ALL_STAGE_SLOT_NAMES,
  FACE_LINE_SLOT_NAMES,
  SLOT_NAMES,
  createCatAssetPool,
  createCatCompositor,
  isCompositorLayerName,
  type CatAssetPool,
  type FaceLineSlotName,
  type RgbaImage,
  type SlotName,
  type StageSlotName,
} from '@shinuan/cat-compositor';
import type { SlotImageSet, SlotSource } from '@shinuan/cat-rive-web';
import { getVariant } from './variants';

export type SlotResolution = 512 | 1024;

export type InjectMode = 'A' | 'B' | 'RAW';

export interface SlotSourceTimings {
  readonly mode: InjectMode;
  /** 模式 A：取得 17 槽與臉部線稿 PNG 的網路／檔案讀取時間。模式 B：母片下載時間。 */
  readonly fetchMs: number;
  /** 模式 B：母片解碼為 RGBA（瀏覽器 createImageBitmap＋getImageData）。 */
  readonly decodeMs: number | null;
  /** 模式 B：建立資產池（縮放至執行期解析度）。 */
  readonly poolMs: number | null;
  /** 模式 B：`composeCatParts` 合成。 */
  readonly composeMs: number | null;
  /** 模式 B：正面與姿勢 24 槽編碼為 PNG。 */
  readonly encodeMs: number | null;
  /** 模式 B 的合成＋編碼（不含下載與解碼）。 */
  readonly composeAndEncodeMs: number | null;
  readonly totalMs: number;
  readonly warnings: readonly string[];
}

export interface SlotSourceResult {
  readonly set: SlotImageSet;
  readonly timings: SlotSourceTimings;
  readonly cacheKey: string | null;
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** 9 張臉部線稿原圖（1024，不換色）；下載失敗直接拋錯。`skip` 供負向測試（缺一張時轉接層拒絕載入）。 */
async function loadFaceLines(skip: ReadonlySet<string>): Promise<Partial<Record<FaceLineSlotName, SlotSource>>> {
  const out: Partial<Record<FaceLineSlotName, SlotSource>> = {};
  await Promise.all(
    FACE_LINE_SLOT_NAMES.map(async (slot) => {
      if (skip.has(slot)) return;
      const url = `/_parts/${slot}.png`;
      out[slot] = { pngBytes: await fetchBytes(url), origin: `臉部線稿原圖 ${url}` };
    }),
  );
  return out;
}

/** 模式 A：載入預合成 PNG；個別槽位下載失敗不拋錯，改為不提供來源（由轉接層回報 missing）。 */
export async function loadModeA(variantId: string, skip: ReadonlySet<string>, resolution: SlotResolution): Promise<SlotSourceResult> {
  getVariant(variantId);
  const t0 = performance.now();
  const sources: Partial<Record<SlotName, SlotSource>> = {};
  await Promise.all(
    SLOT_NAMES.map(async (slot) => {
      if (skip.has(slot)) return;
      const url = `/_slots/${resolution === 512 ? variantId : `${variantId}__r${resolution}`}/${slot}.png`;
      try {
        sources[slot] = { pngBytes: await fetchBytes(url), origin: `A:預合成 PNG ${url}` };
      } catch {
        // 不提供來源 → 轉接層回報 missing（含原因）
      }
    }),
  );
  const faceLines = await loadFaceLines(skip);
  const totalMs = performance.now() - t0;
  return {
    set: { sources: { ...sources, ...faceLines } },
    cacheKey: null,
    timings: { mode: 'A', fetchMs: totalMs, decodeMs: null, poolMs: null, composeMs: null, encodeMs: null, composeAndEncodeMs: null, totalMs, warnings: [] },
  };
}

// ---------------------------------------------------------------------------
// 基準對照模式 RAW：注入與 Rive CLI（assets/rive/shinuan-cat-rml/assets.rml）完全相同的灰階母片（正面與姿勢 24 張），
// 用來把「Runtime 渲染差異」與「合成上色差異」分開比對；不屬於 PO D4 的 A／B 兩種正式注入模式。
// ---------------------------------------------------------------------------

const RAW_FILES: Readonly<Record<StageSlotName, string>> = {
  slot_head: 'head__flat_face__fur_base.png',
  slot_ear_L: 'ear_L__small_round__fur_base.png',
  slot_ear_R: 'ear_R__small_round__fur_base.png',
  slot_eye_socket_L: 'eye_socket_L__big_round__linework.png',
  slot_eye_socket_R: 'eye_socket_R__big_round__linework.png',
  slot_eye_iris_L: 'eye_iris__standard__base.png',
  slot_eye_iris_R: 'eye_iris__standard__base.png',
  slot_nose: 'nose__standard__base.png',
  slot_body_torso: 'body_torso__chubby__fur_base.png',
  slot_chest_ruff: 'chest_ruff__fluffy__fur_base.png',
  slot_arm_L: 'arm_L__standard__fur_base.png',
  slot_arm_R: 'arm_R__standard__fur_base.png',
  slot_paw_pad_L: 'paw_pad__standard__base.png',
  slot_paw_pad_R: 'paw_pad__standard__base.png',
  slot_leg_L: 'leg_L__standard__fur_base.png',
  slot_leg_R: 'leg_R__standard__fur_base.png',
  slot_tail: 'tail__short_bobtail__fur_base.png',
  slot_pose_sleep_curl: 'body_torso__pose_sleep_curl__fur_base.png',
  slot_pose_jump_leap: 'body_torso__pose_jump_leap__fur_base.png',
  slot_pose_belly_roll: 'body_torso__pose_belly_roll__fur_base.png',
  slot_pose_loaf: 'body_torso__pose_loaf__fur_base.png',
  slot_pose_play: 'body_torso__pose_play__fur_base.png',
  slot_pose_side_sleep: 'body_torso__pose_side_sleep__fur_base.png',
  slot_pose_stretch: 'body_torso__pose_stretch__fur_base.png',
};

export async function loadModeRaw(skip: ReadonlySet<string>): Promise<SlotSourceResult> {
  const t0 = performance.now();
  const sources: Partial<Record<StageSlotName, SlotSource>> = {};
  await Promise.all(
    ALL_STAGE_SLOT_NAMES.map(async (slot) => {
      if (skip.has(slot)) return;
      const url = `/_parts/${RAW_FILES[slot]}`;
      try {
        sources[slot] = { pngBytes: await fetchBytes(url), origin: `RAW:CLI 同源母片 ${url}` };
      } catch {
        // 缺圖 → 轉接層回報 missing
      }
    }),
  );
  const faceLines = await loadFaceLines(skip);
  const totalMs = performance.now() - t0;
  return {
    set: { sources: { ...sources, ...faceLines } },
    cacheKey: null,
    timings: { mode: 'RAW', fetchMs: totalMs, decodeMs: null, poolMs: null, composeMs: null, encodeMs: null, composeAndEncodeMs: null, totalMs, warnings: [] },
  };
}

// ---------------------------------------------------------------------------
// 模式 B
// ---------------------------------------------------------------------------

let poolCache: { resolution: SlotResolution; pool: CatAssetPool; fetchMs: number; decodeMs: number; poolMs: number } | null = null;

async function decodeToRgba(bytes: Uint8Array): Promise<RgbaImage> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/png' });
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const oc = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = oc.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('OffscreenCanvas 2d context 不可用');
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const id = ctx.getImageData(0, 0, oc.width, oc.height);
  return { width: id.width, height: id.height, data: new Uint8Array(id.data.buffer, id.data.byteOffset, id.data.byteLength) };
}

async function encodeToPng(img: RgbaImage): Promise<Uint8Array> {
  const oc = new OffscreenCanvas(img.width, img.height);
  const ctx = oc.getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2d context 不可用');
  const copy = new Uint8ClampedArray(img.data.length);
  copy.set(img.data);
  ctx.putImageData(new ImageData(copy, img.width, img.height), 0, 0);
  const blob = await oc.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

async function getPool(resolution: SlotResolution): Promise<NonNullable<typeof poolCache>> {
  if (poolCache && poolCache.resolution === resolution) return poolCache;
  const names: string[] = await (await fetch('/_parts/index.json', { cache: 'no-cache' })).json();
  const layerFiles = names.filter((n) => isCompositorLayerName(n.replace(/\.png$/i, '')));
  const f0 = performance.now();
  const blobs = await Promise.all(layerFiles.map(async (f) => [f.replace(/\.png$/i, ''), await fetchBytes(`/_parts/${f}`)] as const));
  const fetchMs = performance.now() - f0;
  const d0 = performance.now();
  const decoded: Array<readonly [string, RgbaImage]> = [];
  for (const [name, bytes] of blobs) decoded.push([name, await decodeToRgba(bytes)] as const);
  const decodeMs = performance.now() - d0;
  const p0 = performance.now();
  const pool = createCatAssetPool(decoded, { resolution });
  const poolMs = performance.now() - p0;
  poolCache = { resolution, pool, fetchMs, decodeMs, poolMs };
  return poolCache;
}

/** 模式 B：瀏覽器內合成；`reuseCache=true` 時重用已解碼之資產池（熱路徑）。 */
export async function loadModeB(variantId: string, skip: ReadonlySet<string>, resolution: SlotResolution, reuseCache = true): Promise<SlotSourceResult> {
  const variant = getVariant(variantId);
  const t0 = performance.now();
  if (!reuseCache) poolCache = null;
  const wasCached = poolCache !== null && poolCache.resolution === resolution;
  const { pool, fetchMs, decodeMs, poolMs } = await getPool(resolution);

  const warnings: string[] = [];
  const compositor = createCatCompositor(pool, { cacheCapacity: 0, onWarning: (w) => warnings.push(w.message) });
  const c0 = performance.now();
  const parts = compositor.composeCatParts(variant.appearance, { ...variant.options, includePoseSlots: true });
  const composeMs = performance.now() - c0;

  const e0 = performance.now();
  const sources: Partial<Record<StageSlotName, SlotSource>> = {};
  for (const slot of ALL_STAGE_SLOT_NAMES) {
    if (skip.has(slot)) continue;
    const img = parts.slots[slot];
    if (!img) continue;
    sources[slot] = { pngBytes: await encodeToPng(img), origin: `B:瀏覽器內合成 cacheKey=${parts.cacheKey.slice(0, 12)}` };
  }
  const encodeMs = performance.now() - e0;
  const faceLines = await loadFaceLines(skip);
  const totalMs = performance.now() - t0;
  return {
    set: { sources: { ...sources, ...faceLines } },
    cacheKey: parts.cacheKey,
    timings: {
      mode: 'B',
      fetchMs: wasCached ? 0 : fetchMs,
      decodeMs: wasCached ? 0 : decodeMs,
      poolMs: wasCached ? 0 : poolMs,
      composeMs,
      encodeMs,
      composeAndEncodeMs: composeMs + encodeMs,
      totalMs,
      warnings,
    },
  };
}
