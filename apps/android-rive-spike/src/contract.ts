/**
 * 階段 C 驗證用的契約常數（App 端）。
 *
 * App 端（Metro／Hermes）只打包本 App 目錄與 node_modules，不把 workspace 套件原始碼納入 bundle，
 * 所以槽位名稱／`assetId`／`uniqueName`、14 個 `CatMainVM` 屬性與 `.riv` SHA-256 一律來自
 * `./rivManifest.generated.ts`——它是 `assets/rive/shinuan_cat_core.manifest.json` 的機器產生副本，
 * 由 `scripts/prepare-assets.ts sync-manifest` 產生；`check-contract`（`precompose` 也會先執行）會：
 * 1. 重新產生並逐字比對該檔（不一致即失敗）；
 * 2. 以 `@shinuan/cat-compositor`（`ALL_STAGE_SLOT_NAMES`、`STAGE_SLOT_ASSET_IDS`、`slotUniqueName`）與
 *    `@shinuan/cat-rive-bridge`（`CAT_MAIN_VM_PROPERTIES`、`RIVE_VIEW_MODEL_NAME`、`RIVE_ARTBOARD_NAME`、
 *    `RIVE_STATE_MACHINE_NAME`）的公開匯出逐項比對；
 * 3. 計算 `assets/rive/shinuan_cat_core.riv` 的 SHA-256 與 size 並與 manifest 比對（fail-closed）。
 * 本檔不再手寫任何 SHA 或 `uniqueName`，也不含舊 State Machine Input 常數。
 *
 * 本檔只含常數，不 import React Native，電腦端腳本也能直接讀取。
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
/** 綁定用 ViewModel 名稱（manifest `viewModel`）。 */
export const VIEW_MODEL_NAME = MANIFEST_VIEW_MODEL;

/**
 * 本 App 使用的 24 個正面槽位（與 `@shinuan/cat-compositor` 的 `ALL_STAGE_SLOT_NAMES` 同順序；來源為 manifest）。
 * manifest 另有 20 個側面槽（`slot_side_*`）、3 個理毛槽（`slot_pose_groom_*`），本驗證 App 皆不注入；以及 9 張嘴線、閉眼線（見 {@link FACE_LINE_SLOT_NAMES}，必備）。
 */
export type SlotName = Exclude<(typeof MANIFEST_SLOT_NAMES)[number], `slot_side_${string}` | `slot_pose_groom_${string}` | `mouth_expr__${string}` | `eyelid_expr__${string}`>;
export const SLOT_NAMES: readonly SlotName[] = MANIFEST_SLOT_NAMES.filter((s): s is SlotName => s.startsWith('slot_') && !s.startsWith('slot_side_') && !s.startsWith('slot_pose_groom_'));

/** 9 張必備嘴線、閉眼線（契約 §3.1.3：原圖 1024、不換色、不隨外觀改變；順序與 manifest 相同）。 */
export type FaceLineSlotName = Extract<(typeof MANIFEST_SLOT_NAMES)[number], `mouth_expr__${string}` | `eyelid_expr__${string}`>;
export const FACE_LINE_SLOT_NAMES: readonly FaceLineSlotName[] = MANIFEST_SLOT_NAMES.filter((s): s is FaceLineSlotName => s.startsWith('mouth_expr__') || s.startsWith('eyelid_expr__'));

/** App 實際注入的 33 槽：{@link SLOT_NAMES} 後接 {@link FACE_LINE_SLOT_NAMES}。 */
export type InjectSlotName = SlotName | FaceLineSlotName;
export const INJECT_SLOT_NAMES: readonly InjectSlotName[] = [...SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];

/** 槽位 PNG 相對於 {@link DEVICE_BASE_DIR} 的路徑：線稿四組外觀共用 `face-lines/`，其餘依外觀分目錄。 */
export function slotRelPath(slot: InjectSlotName, variant: string): string {
  return (FACE_LINE_SLOT_NAMES as readonly string[]).includes(slot) ? `face-lines/${slot}.png` : `slots/${variant}/${slot}.png`;
}

/** 沒有可交給 Runtime 之圖片（無 key）的必備線稿；非空即應拒絕載入（缺一張就失敗）。 */
export function missingFaceLines(rows: readonly { readonly slot: string; readonly key: string | null }[]): FaceLineSlotName[] {
  return FACE_LINE_SLOT_NAMES.filter((s) => !rows.some((r) => r.slot === s && r.key !== null));
}

/**
 * `@rive-app/react-native` 0.5.18 新 Runtime（experimental，預設）以資產的 uniqueName
 * （`<名稱>-<assetId>`）比對 referenced assets，**不接受單純的資產名稱**（C0 實測：以名稱註冊畫面完全沒有套用）。
 * `uniqueName` 取自 manifest（2a 單於 RML 明寫 `assetId` 1..20，經 `--publish` 浮水印後保留，階段 1 實測確認）。
 */
export function slotUniqueName(slot: InjectSlotName): string {
  return MANIFEST_SLOT_UNIQUE_NAMES[slot];
}

/** 載入前比對用的 `.riv` SHA-256（manifest `sha256`）；App 載入前以原生模組計算，不符即全部槽位判 error、不注入。 */
export const RIV_SHA256 = RIV_MANIFEST_SHA256;
/** `.riv` 位元組數（manifest `size`），供電腦端核對。 */
export const RIV_SIZE = RIV_MANIFEST_SIZE;

export type VmPropertyType = 'Number' | 'Boolean' | 'Trigger';

export interface VmPropertySpec {
  readonly name: string;
  readonly type: VmPropertyType;
}

/** `CatMainVM` 14 個 ViewModel 屬性（與 `@shinuan/cat-rive-bridge` 的 `CAT_MAIN_VM_PROPERTIES` 同順序、同型別；來源為 manifest）。 */
export const VM_PROPERTIES: readonly VmPropertySpec[] = MANIFEST_VM_PROPERTIES;

/** 契約 §3.2「超出範圍強制 clamp」的 Number 屬性（值域 [-1,+1]）。 */
export const CLAMPED_PROPERTIES = ['lookX', 'lookY', 'turnDir', 'petTilt'] as const;
/** 契約 §3.2：`coreAnimIndex` 0..5（Phase B）加 6／7／14（PR-B 放行）；8..13 為 Phase C 保留槽位，統一安全回退 0（idle）。 */
export const CORE_ANIM_PHASE_B_MAX = 5;
/** PR-B（#262）放行的 Phase C 主軌：6=cat_loaf、7=play、14=side_sleep；8..13 仍回退 0。 */
export const CORE_ANIM_PR_B_EXTRA: readonly number[] = [6, 7, 14];

/**
 * 宿主端寫入前的值域正規化（契約 §3.2）：
 * lookX／lookY／turnDir／petTilt clamp 至 [-1,1]（NaN→0）；coreAnimIndex 非 0..5／6／7／14 整數一律回退 0（idle）。
 * 其餘屬性不改值（契約未定義宿主端正規化）。
 */
export function hostNormalize(name: string, value: number): { value: number; adjusted: boolean; rule: string | null } {
  if ((CLAMPED_PROPERTIES as readonly string[]).includes(name)) {
    const v = Number.isNaN(value) ? 0 : Math.max(-1, Math.min(1, value));
    return { value: v, adjusted: v !== value, rule: v !== value ? 'clamp[-1,1]' : null };
  }
  if (name === 'coreAnimIndex') {
    const ok = Number.isInteger(value) && ((value >= 0 && value <= CORE_ANIM_PHASE_B_MAX) || CORE_ANIM_PR_B_EXTRA.includes(value));
    return { value: ok ? value : 0, adjusted: !ok, rule: ok ? null : 'fallback-idle(0)' };
  }
  return { value, adjusted: false, rule: null };
}

/** 4 組外觀 id（與 `@shinuan/cat-compositor/fixtures` 的 `SPIKE_VARIANT_IDS` 相同，由 `prepare-assets.ts check-contract` 檢核順序與內容）。 */
export const VARIANT_IDS = ['cream_tabby', 'tortoiseshell', 'pure_white', 'hetero_blue_gold'] as const;

/** App 在裝置上讀取 `.riv` 與槽位 PNG 的位置（App 專屬外部儲存，`adb push` 可寫入、App 不需權限即可讀）。 */
export const DEVICE_BASE_DIR = '/storage/emulated/0/Android/data/com.shinuan.rivespike/files/spike-c';
export const DEVICE_RIV_FILE = 'shinuan_cat_core.riv';
/** 負向測試用的損毀 PNG（電腦端產生並推送）。 */
export const DEVICE_CORRUPT_PNG = 'negative/corrupt.png';

/** Logcat 標記：App 的結構化結果一律以此前綴輸出（tag 為 ReactNativeJS）。 */
export const LOG_PREFIX = '[ShinuanSpikeC]';
