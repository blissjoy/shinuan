/**
 * Rive 舞台契約常數（垂直切片 App 端）。
 *
 * 最小複製自 apps/android-rive-spike/src/contract.ts（只取純常數／純函式；不含 DEVICE_* 路徑與 VARIANT_IDS）。
 * 名稱、SHA-256、uniqueName、VM 屬性一律來自 ./rivManifest.generated（manifest 的副本）。
 * 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.2（宿主端值域正規化）、§3.3。
 * 本檔不 import React Native，Node 測試可直接載入。
 */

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

/** 新 Runtime 以 uniqueName（`<名稱>-<assetId>`）比對 referenced assets，不接受單純名稱。 */
export function slotUniqueName(slot: SlotName): string {
  return MANIFEST_SLOT_UNIQUE_NAMES[slot];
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
/** 契約 §3.2：Phase B 實作 `coreAnimIndex` 0..5；其餘統一安全回退 0（idle）。 */
export const CORE_ANIM_PHASE_B_MAX = 5;

/** 宿主端寫入前的值域正規化（契約 §3.2）。 */
export function hostNormalize(name: string, value: number): { value: number; adjusted: boolean; rule: string | null } {
  if ((CLAMPED_PROPERTIES as readonly string[]).includes(name)) {
    const v = Number.isNaN(value) ? 0 : Math.max(-1, Math.min(1, value));
    return { value: v, adjusted: v !== value, rule: v !== value ? 'clamp[-1,1]' : null };
  }
  if (name === 'coreAnimIndex') {
    const ok = Number.isInteger(value) && value >= 0 && value <= CORE_ANIM_PHASE_B_MAX;
    return { value: ok ? value : 0, adjusted: !ok, rule: ok ? null : 'fallback-idle(0)' };
  }
  return { value, adjusted: false, rule: null };
}

/** Logcat 標記：結構化結果一律以此前綴輸出（tag 為 ReactNativeJS）。 */
export const LOG_PREFIX = '[ShinuanVS]';
