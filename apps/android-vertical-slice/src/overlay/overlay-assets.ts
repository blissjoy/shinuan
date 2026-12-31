/**
 * 放養用資產準備（#248 Stage 2）：取得當前領養貓「已驗 SHA-256」的 .riv（base64）與 26、36 或 56 張槽位 PNG 的
 * `{ uniqueName: file:// }` 映射，交給原生 OverlayModule.prepareOverlayAssets 原子複製到 filesDir/overlay-active/。
 *
 * - uniqueName 一律由 contract.slotUniqueName(slot) 取得（與室內舞台注入相同鍵值），基本 17 槽與 9 張嘴線、閉眼線缺一即拋錯（PIT-015）。
 * - 純函式 {@link buildOverlayAssets} 由呼叫端注入 loadRivBytes／getStageSlots，Node 測試可直接載入；
 *   {@link prepareOverlayAssetsFor} 為 RN 端預設組裝（延遲 require，避免 Node 載入 react-native）。
 */

import type { KittenView } from '@shinuan/adoption-flow';
import { SIDE_WALK_LOAD_OPTIONS, runWithSideFallback, type SideLoadOptions } from '@shinuan/cat-compositor';
import { RIVE_ARTBOARD_SIZE, bodyShapeIndexOf } from '@shinuan/cat-rive-bridge';
import { bytesToBase64 } from '../compose/base64';
import type { BodyLevel } from '../compose/compose-service';
import { selectStageSlots, slotUniqueName } from '../rive-stage/contract';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import type { OverlayAssetPayload, OverlayBody, OverlayLook } from './overlay-bridge';

declare const require: (id: string) => any;

/** 原生 prepareOverlayAssets 接受的槽位名稱格式（OverlayModule.kt SAFE_UNIQUE_NAME）。 */
export const SAFE_UNIQUE_NAME = /^[A-Za-z0-9_-]+$/;

/** 槽位檔；`slot` 含側面槽名稱，是否認得由 {@link buildSlotUriMap} 檢查。 */
export interface SlotFile {
  readonly slot: string;
  readonly fileUri: string;
}

/**
 * 26、36 或 56 槽 → `{ uniqueName: file:// }`；缺槽、多出不認得的槽名、非 file:// 或名稱不合法皆拋錯。
 * 姿勢槽（18..24、54..56）與側面槽（25..44）選配，各自須齊全，側面槽另須有姿勢槽；嘴線與閉眼線（45..53）必備（{@link selectStageSlots}）。
 */
export function buildSlotUriMap(slots: readonly SlotFile[]): Record<string, string> {
  const bySlot = new Map(slots.map((s) => [s.slot as string, s.fileUri]));
  const wanted = selectStageSlots(bySlot.keys());
  const unknown = [...bySlot.keys()].filter((n) => !(wanted as readonly string[]).includes(n));
  if (unknown.length > 0) throw new Error(`不認得的槽位 ${unknown.join('、')}`);
  const out: Record<string, string> = {};
  for (const slot of wanted) {
    const uri = bySlot.get(slot);
    if (!uri) throw new Error(`缺少槽位 ${slot}`);
    if (!uri.startsWith('file://')) throw new Error(`槽位 ${slot} 非 file:// 路徑：${uri}`);
    const key = slotUniqueName(slot);
    if (!SAFE_UNIQUE_NAME.test(key)) throw new Error(`槽位 ${slot} 的 uniqueName 不合法：${key}`);
    out[key] = uri;
  }
  if (Object.keys(out).length !== wanted.length) throw new Error('槽位 uniqueName 重複');
  return out;
}

/** 放養用體型版面：與首頁同一組 `BODY_LAYOUT_OFFSETS`，位移換算為畫布比例。 */
export function overlayBodyOf(appearance: { readonly body?: unknown } | null | undefined): OverlayBody {
  const body = resolveBodyVariant(appearance);
  const o = BODY_LAYOUT_OFFSETS[body];
  return { shapeIndex: bodyShapeIndexOf(body), otherDy: o.otherDy / RIVE_ARTBOARD_SIZE.height, torsoDy: o.torsoDy / RIVE_ARTBOARD_SIZE.height };
}

/** 懸浮窗貼齊貓身所需的外觀名稱與體型等級。 */
export function overlayLookOf(appearance: { readonly body?: unknown; readonly head?: unknown; readonly tail?: unknown } | null | undefined, level: BodyLevel = 0): OverlayLook {
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  return { body: text(appearance?.body), head: text(appearance?.head), tail: text(appearance?.tail), ...(level !== 0 && { bodyLevel: level }) };
}

export interface OverlayAssetSources {
  /** 已通過 SHA-256 驗證之 .riv 位元組（rive-assets.loadRivBytes）。 */
  readonly loadRivBytes: () => Promise<Uint8Array>;
  /** 當前貓之舞台槽位 PNG；`side.enabled` 時一併回傳側面槽（compose-service.getStageImages）。 */
  readonly getStageSlots: (view: KittenView, side: SideLoadOptions) => Promise<readonly SlotFile[]>;
  /** 側走選項；未給時用三端共用的 `SIDE_WALK_LOAD_OPTIONS`。 */
  readonly sideOptions?: Partial<SideLoadOptions>;
  /** 取消（離開放養、換貓）不重試。 */
  readonly isCancelled?: (error: unknown) => boolean;
}

export async function buildOverlayAssets(view: KittenView, src: OverlayAssetSources): Promise<OverlayAssetPayload> {
  // 只有槽位會退回正面；.riv 失敗照原樣拋出。原生端 load 失敗的退回不在此處。
  const [riv, slotFileUris] = await Promise.all([
    src.loadRivBytes(),
    runWithSideFallback(src.sideOptions ?? SIDE_WALK_LOAD_OPTIONS, async (side) => buildSlotUriMap(await src.getStageSlots(view, side)), {
      isCancelled: src.isCancelled ?? (() => false),
      onFallback: (e) => console.warn(`放養側面圖無法使用，改用正面圖：${e instanceof Error ? e.message : String(e)}`),
    }),
  ]);
  return { rivSource: bytesToBase64(riv), slotFileUris };
}

/** RN 端預設：真實 loadRivBytes＋getStageImages（兩者皆已含驗證與快取）；選項與首頁相同，才會沿用首頁結果。`level` 為開始放養時的體型等級，放養途中不換圖。 */
export function prepareOverlayAssetsFor(view: KittenView, level: BodyLevel = 0): Promise<OverlayAssetPayload> {
  const { loadRivBytes } = require('../rive-stage/rive-assets') as typeof import('../rive-stage/rive-assets');
  const { getStageImages, isComposeCancelled } = require('../compose/compose-service') as typeof import('../compose/compose-service');
  return buildOverlayAssets(view, {
    loadRivBytes,
    getStageSlots: async (v, side) => {
      const images = await getStageImages(v, undefined, side, level);
      return [...images.slots, ...images.sideSlots];
    },
    isCancelled: isComposeCancelled,
  });
}
