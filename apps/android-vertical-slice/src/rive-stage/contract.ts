/**
 * Rive 舞台契約常數（垂直切片 App 端）。
 *
 * 最小複製自 apps/android-rive-spike/src/contract.ts（只取純常數／純函式；不含 DEVICE_* 路徑與 VARIANT_IDS）。
 * 名稱、SHA-256、uniqueName、VM 屬性一律來自 ./rivManifest.generated（manifest 的副本）。
 * 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.2（宿主端值域正規化）、§3.3。
 * 本檔不 import React Native，Node 測試可直接載入。
 */

import {
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  POSE_SLOT_NAMES as CC_POSE_SLOT_NAMES,
  SIDE_SLOT_NAMES,
  missingFaceLineSlots,
  resolveSideReady,
  slotUniqueName as ccSlotUniqueName,
  type FaceLineSlotName,
  type GroomSlotName,
  type PoseSlotName,
  type RivSlotName,
  type SideSlotName,
} from '@shinuan/cat-compositor';
import {
  MANIFEST_SLOT_NAMES,
  MANIFEST_SLOT_UNIQUE_NAMES,
  MANIFEST_VIEW_MODEL,
  MANIFEST_VM_PROPERTIES,
  RIV_MANIFEST_SHA256,
  RIV_MANIFEST_SIZE,
} from './rivManifest.generated';

export const ARTBOARD_NAME = 'ShinuanCatRoot';
export const STATE_MACHINE_NAME = 'CatMainSM';
export const VIEW_MODEL_NAME = MANIFEST_VIEW_MODEL;

export const SLOT_NAMES = MANIFEST_SLOT_NAMES;
export type SlotName = (typeof SLOT_NAMES)[number];

/**
 * 專用姿勢槽（SHINUAN-C-POSE-01；assetId 18..24，來源為 cat-compositor 單一真相）。
 * 姿勢槽為「選配」：傳入則必須全部齊全（部分缺漏即拋錯，PIT-015 不靜默略過）。
 */
export type { PoseSlotName };
export const POSE_SLOT_NAMES: readonly PoseSlotName[] = CC_POSE_SLOT_NAMES;
/** 姿勢組：7 張姿勢槽與 3 張理毛槽（assetId 54..56），合成時一併產出，注入時須整組齊全。 */
export const POSED_SLOT_NAMES: readonly (PoseSlotName | GroomSlotName)[] = [...CC_POSE_SLOT_NAMES, ...GROOM_SLOT_NAMES];

export type { SideSlotName };
export type StageInjectSlotName = SlotName | PoseSlotName | GroomSlotName | SideSlotName | FaceLineSlotName;

/** 必備基本槽（assetId 1..17）：manifest 槽名扣除姿勢組、側面槽與 9 張嘴線、閉眼線。 */
export type BaseSlotName = Exclude<SlotName, PoseSlotName | GroomSlotName | SideSlotName | FaceLineSlotName>;
const NON_BASE_SLOT_NAMES: readonly string[] = [...POSED_SLOT_NAMES, ...SIDE_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];
export const BASE_SLOT_NAMES: readonly BaseSlotName[] = SLOT_NAMES.filter((s): s is BaseSlotName => !NON_BASE_SLOT_NAMES.includes(s));

/**
 * 依實際提供的槽名決定要注入哪些槽：26（基本＋9 張嘴線、閉眼線）、36（再含整組姿勢與理毛槽）或 56（再含全部側面槽）。
 * 9 張嘴線與閉眼線永遠必備，缺任何一張即拋錯：`.riv` 沒有內嵌預設圖，缺圖會讓該嘴型或閉眼不顯示（#391）。
 * 姿勢槽或側面槽只給一部分、或有側面槽卻缺姿勢槽，皆拋錯（PIT-015）。基本槽是否齊全由呼叫端逐槽檢查。
 */
export function selectStageSlots(available: Iterable<string>): readonly StageInjectSlotName[] {
  const names = new Set(available);
  const missingLines = missingFaceLineSlots(names);
  if (missingLines.length > 0) throw new Error(`嘴線與閉眼線不齊全，缺少 ${missingLines.join('、')}`);
  const posePresent = POSED_SLOT_NAMES.filter((s) => names.has(s));
  if (posePresent.length > 0 && posePresent.length !== POSED_SLOT_NAMES.length) {
    throw new Error(`姿勢槽不齊全，缺少 ${POSED_SLOT_NAMES.filter((s) => !names.has(s)).join('、')}`);
  }
  const sideReady = resolveSideReady(names);
  if (sideReady && posePresent.length === 0) throw new Error(`姿勢槽不齊全，缺少 ${POSED_SLOT_NAMES.join('、')}（側面槽須與姿勢槽一起提供）`);
  return [...BASE_SLOT_NAMES, ...posePresent, ...(sideReady ? SIDE_SLOT_NAMES : []), ...FACE_LINE_SLOT_NAMES];
}

/** 新 Runtime 以 uniqueName（`<名稱>-<assetId>`）比對 referenced assets，不接受單純名稱。 */
export function slotUniqueName(slot: StageInjectSlotName): string {
  const fromManifest = (MANIFEST_SLOT_UNIQUE_NAMES as Readonly<Record<string, string | undefined>>)[slot];
  return fromManifest ?? ccSlotUniqueName(slot as RivSlotName);
}

export const RIV_SHA256 = RIV_MANIFEST_SHA256;
export const RIV_SIZE = RIV_MANIFEST_SIZE;

export type VmPropertyType = 'Number' | 'Boolean' | 'Trigger';

export interface VmPropertySpec {
  readonly name: string;
  readonly type: VmPropertyType;
}

export const VM_PROPERTIES: readonly VmPropertySpec[] = MANIFEST_VM_PROPERTIES;

/** 契約 §3.2「超出範圍強制 clamp」的 Number 屬性（值域 [-1,+1]）。 */
export const CLAMPED_PROPERTIES = ['lookX', 'lookY', 'turnDir', 'petTilt'] as const;
/** 契約 §3.2：`coreAnimIndex` 0..5（Phase B）加 6／7／14（PR-B 放行）與 21..25（自主行為）；其餘統一安全回退 0（idle）。 */
export const CORE_ANIM_PHASE_B_MAX = 5;
/** PR-B（#262）放行的 Phase C 主軌：6=cat_loaf、7=play、14=side_sleep；8..13 仍回退 0。 */
export const CORE_ANIM_PR_B_EXTRA: readonly number[] = [6, 7, 14];
/** 自主行為主軌（PRD §8.B.5）：21=nap、22=stretch、23..25=理毛三姿勢。 */
export const CORE_ANIM_AUTONOMOUS: readonly number[] = [21, 22, 23, 24, 25];

/** 宿主端寫入前的值域正規化（契約 §3.2）。 */
export function hostNormalize(name: string, value: number): { value: number; adjusted: boolean; rule: string | null } {
  if ((CLAMPED_PROPERTIES as readonly string[]).includes(name)) {
    const v = Number.isNaN(value) ? 0 : Math.max(-1, Math.min(1, value));
    return { value: v, adjusted: v !== value, rule: v !== value ? 'clamp[-1,1]' : null };
  }
  if (name === 'coreAnimIndex') {
    const ok = Number.isInteger(value) && ((value >= 0 && value <= CORE_ANIM_PHASE_B_MAX) || CORE_ANIM_PR_B_EXTRA.includes(value) || CORE_ANIM_AUTONOMOUS.includes(value));
    return { value: ok ? value : 0, adjusted: !ok, rule: ok ? null : 'fallback-idle(0)' };
  }
  return { value, adjusted: false, rule: null };
}

/** Logcat 標記：結構化結果一律以此前綴輸出（tag 為 ReactNativeJS）。 */
export const LOG_PREFIX = '[ShinuanVS]';
