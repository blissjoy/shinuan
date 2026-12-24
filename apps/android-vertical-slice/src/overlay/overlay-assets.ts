/**
 * 放養用資產準備（#248 Stage 2）：取得當前領養貓「已驗 SHA-256」的 .riv（base64）與 17（或 24，含姿勢槽）張槽位 PNG 的
 * `{ uniqueName: file:// }` 映射，交給原生 OverlayModule.prepareOverlayAssets 原子複製到 filesDir/overlay-active/。
 *
 * - uniqueName 一律由 contract.slotUniqueName(slot) 取得（與室內舞台注入相同鍵值），17 槽缺一即拋錯（PIT-015）。
 * - 純函式 {@link buildOverlayAssets} 由呼叫端注入 loadRivBytes／getStageSlots，Node 測試可直接載入；
 *   {@link prepareOverlayAssetsFor} 為 RN 端預設組裝（延遲 require，避免 Node 載入 react-native）。
 */

import type { KittenView } from '@shinuan/adoption-flow';
import { RIVE_ARTBOARD_SIZE, bodyShapeIndexOf } from '@shinuan/cat-rive-bridge';
import { bytesToBase64 } from '../compose/base64';
import type { EncodedSlot } from '../compose/kitten-compositor';
import { BASE_SLOT_NAMES, POSE_SLOT_NAMES, slotUniqueName, type PoseSlotName, type SlotName } from '../rive-stage/contract';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import type { OverlayAssetPayload, OverlayBody } from './overlay-bridge';

declare const require: (id: string) => any;

/** 原生 prepareOverlayAssets 接受的槽位名稱格式（OverlayModule.kt SAFE_UNIQUE_NAME）。 */
export const SAFE_UNIQUE_NAME = /^[A-Za-z0-9_-]+$/;

/**
 * 17 槽（或 24 槽）→ `{ uniqueName: file:// }`；缺基本槽、非 file:// 或名稱不合法皆拋錯。
 * 姿勢槽（slot_pose_sleep_curl-18／jump_leap-19／belly_roll-20／loaf-21／play-22／side_sleep-23／stretch-24）選配：全無＝17 槽向後相容；
 * 有則 7 槽必須齊全（部分缺漏即拋錯，PIT-015 不靜默略過）。
 */
export function buildSlotUriMap(slots: readonly Pick<EncodedSlot, 'slot' | 'fileUri'>[]): Record<string, string> {
  const bySlot = new Map(slots.map((s) => [s.slot as string, s.fileUri]));
  const posePresent = POSE_SLOT_NAMES.filter((s) => bySlot.has(s));
  if (posePresent.length > 0 && posePresent.length !== POSE_SLOT_NAMES.length) {
    const missing = POSE_SLOT_NAMES.filter((s) => !bySlot.has(s)).join('、');
    throw new Error(`姿勢槽不齊全，缺少 ${missing}`);
  }
  const wanted: readonly (SlotName | PoseSlotName)[] = [...BASE_SLOT_NAMES, ...posePresent];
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

export interface OverlayAssetSources {
  /** 已通過 SHA-256 驗證之 .riv 位元組（rive-assets.loadRivBytes）。 */
  readonly loadRivBytes: () => Promise<Uint8Array>;
  /** 當前貓之 17 槽 PNG（compose-service.getStageSlots）。 */
  readonly getStageSlots: (view: KittenView) => Promise<readonly EncodedSlot[]>;
}

export async function buildOverlayAssets(view: KittenView, src: OverlayAssetSources): Promise<OverlayAssetPayload> {
  const [riv, slots] = await Promise.all([src.loadRivBytes(), src.getStageSlots(view)]);
  return { rivSource: bytesToBase64(riv), slotFileUris: buildSlotUriMap(slots) };
}

/** RN 端預設：真實 loadRivBytes＋getStageSlots（兩者皆已含驗證與快取）。 */
export function prepareOverlayAssetsFor(view: KittenView): Promise<OverlayAssetPayload> {
  const { loadRivBytes } = require('../rive-stage/rive-assets') as typeof import('../rive-stage/rive-assets');
  const { getStageSlots } = require('../compose/compose-service') as typeof import('../compose/compose-service');
  return buildOverlayAssets(view, { loadRivBytes, getStageSlots: (v) => getStageSlots(v) });
}
