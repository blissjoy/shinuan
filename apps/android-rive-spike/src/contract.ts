/**
 * 階段 C 驗證用的契約常數（App 端）。
 *
 * App 端（Metro／Hermes）只打包本 App 目錄與 node_modules，不把 workspace 套件原始碼納入 bundle，
 * 所以這裡以字面值列出；電腦端的 `scripts/prepare-assets.ts check-contract`（`precompose` 也會先執行）
 * 會與 `@shinuan/cat-compositor`、`@shinuan/cat-rive-bridge` 的公開匯出（`SLOT_NAMES`、`CAT_MAIN_SM_INPUTS`、
 * `RIVE_ARTBOARD_NAME`、`RIVE_STATE_MACHINE_NAME`）逐項比對，不一致即失敗。
 *
 * 本檔只含常數，不 import React Native，電腦端腳本也能直接讀取。
 */

export const ARTBOARD_NAME = 'ShinuanCatRoot';
export const STATE_MACHINE_NAME = 'CatMainSM';

/** 17 個 referenced 槽位（與 `@shinuan/cat-compositor` 的 `SLOT_NAMES` 同順序）。 */
export const SLOT_NAMES = [
  'slot_head',
  'slot_ear_L',
  'slot_ear_R',
  'slot_eye_socket_L',
  'slot_eye_socket_R',
  'slot_eye_iris_L',
  'slot_eye_iris_R',
  'slot_nose',
  'slot_body_torso',
  'slot_chest_ruff',
  'slot_arm_L',
  'slot_arm_R',
  'slot_paw_pad_L',
  'slot_paw_pad_R',
  'slot_leg_L',
  'slot_leg_R',
  'slot_tail',
] as const;
export type SlotName = (typeof SLOT_NAMES)[number];

/**
 * `@rive-app/react-native` 0.5.18 新 Runtime（experimental，預設）以資產的 uniqueName
 * （`<名稱>-<assetId>`，即 uniqueFilename 去掉副檔名）比對 referenced assets，**不接受單純的資產名稱**
 * （C0 實測：以 `slot_head` 等名稱註冊 17 張圖都成功，但畫面完全沒有套用）。
 * 本 `.riv`（SHA-256 2c7c440c…0082e）的 assetId 依 RML 宣告順序為 1..17，與 SLOT_NAMES 順序一致
 * （C0 以 Rive Web Runtime 讀取 `.riv` 的 `uniqueFilename` 得知，並在 S21 以 17 張圖全部套用的畫面確認）。
 * assetId 由 Rive 匯出時指派，不在 #120 契約內；`.riv` 重新匯出後須重新確認。
 */
/** uniqueName 對照表所依據的 `.riv`（`assets/rive/shinuan_cat_core.riv`）SHA-256；App 載入前比對，不符即不注入。 */
export const RIV_SHA256 = '2c7c440c9b0eb9a2bfed986b9a8f515e32467d1906a400977d38d5dfbfb0082e';

export function slotUniqueName(slot: SlotName): string {
  return `${slot}-${SLOT_NAMES.indexOf(slot) + 1}`;
}

export type InputType = 'Number' | 'Boolean' | 'Trigger';

export interface InputSpec {
  readonly name: string;
  readonly type: InputType;
  /** 預期值域（說明用，與 Web Spike AC-1 相同）。 */
  readonly range: string;
  /** C1 逐一寫入的值（與 Web Spike AC-1 相同）。 */
  readonly values: ReadonlyArray<number | boolean>;
  /** C1 寫完後還原的中性值。 */
  readonly neutral: number | boolean;
}

/** `CatMainSM` 12 個 Input（與 `@shinuan/cat-rive-bridge` 的 `CAT_MAIN_SM_INPUTS` 同順序、同型別）。 */
export const INPUTS: readonly InputSpec[] = [
  { name: 'coreAnimIndex', type: 'Number', range: '0..5（P0-B 6 支）', values: [0, 1, 2, 3, 4, 5], neutral: 0 },
  { name: 'isSleeping', type: 'Boolean', range: 'true/false', values: [true, false], neutral: false },
  { name: 'isHealthCritical', type: 'Boolean', range: 'true/false', values: [true, false], neutral: false },
  { name: 'tailStateIndex', type: 'Number', range: '0..7', values: [0, 1, 2, 3, 4, 5, 6, 7], neutral: 0 },
  { name: 'eyelidExprIndex', type: 'Number', range: '0..4', values: [0, 1, 2, 3, 4], neutral: 0 },
  { name: 'mouthExprIndex', type: 'Number', range: '0..3', values: [0, 1, 2, 3], neutral: 0 },
  { name: 'blinkTrigger', type: 'Trigger', range: '單次觸發', values: [true], neutral: false },
  { name: 'lookX', type: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1], neutral: 0 },
  { name: 'lookY', type: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1], neutral: 0 },
  { name: 'turnDir', type: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1], neutral: 0 },
  { name: 'petTilt', type: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1], neutral: 0 },
  { name: 'localMotionIndex', type: 'Number', range: '0..4', values: [0, 1, 2, 3, 4], neutral: 0 },
];

/** P0-B 6 支動作（`coreAnimIndex` 0..5）。 */
export const ACTIONS = ['idle', 'walk', 'sit', 'sleep', 'eat', 'pet'] as const;

/** 4 組外觀 id（與 `apps/rive-web-spike/fixtures/variants.json` 相同）。 */
export const VARIANT_IDS = ['cream_tabby', 'tortoiseshell', 'pure_white', 'hetero_blue_gold'] as const;

/** App 在裝置上讀取 `.riv` 與槽位 PNG 的位置（App 專屬外部儲存，`adb push` 可寫入、App 不需權限即可讀）。 */
export const DEVICE_BASE_DIR = '/storage/emulated/0/Android/data/com.shinuan.rivespike/files/spike-c';
export const DEVICE_RIV_FILE = 'shinuan_cat_core.riv';
/** 負向測試用的損毀 PNG（電腦端產生並推送）。 */
export const DEVICE_CORRUPT_PNG = 'negative/corrupt.png';

/** Logcat 標記：App 的結構化結果一律以此前綴輸出（tag 為 ReactNativeJS）。 */
export const LOG_PREFIX = '[ShinuanSpikeC]';
