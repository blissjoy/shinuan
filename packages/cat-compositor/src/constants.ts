/**
 * 預合成器固定常量（PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.1、§2.1、§2.2、§3.1）。
 * 本檔數值為規格原文鎖定值，不得自行調整。
 */

import type { CoatPatternTrait, PigmentedFeatureColor, PupilColorTrait } from '../../contracts/src/index';

/** 快取鍵版本（§2.3）。 */
export const COMPOSITOR_VERSION = 'v1' as const;

/** 標準高光基準常數 `L_REF`（§2.2 A）。 */
export const L_REF = 0.88;

/** 永不染色線稿暖深棕（§2.2 A 步驟 4）。 */
export const LINE_COLOR_HEX = '#3A281E';
/** 賓士白／三花白底（§2.2 A 步驟 3）。 */
export const PATTERN_WHITE_HEX = '#FAF6F0';
/** 三花／玳瑁缺省互補深色（§2.2 A 步驟 3）。 */
export const PATTERN_DARK_FALLBACK_HEX = '#2E2E2E';
/** 星空微光 Screen 色（§2.2 A 步驟 3）。 */
export const STARRY_SCREEN_HEX = '#FFF7DC';
/** 虎斑無次要色時之主色衰減係數（§2.2 A 步驟 3）。 */
export const TABBY_FALLBACK_FACTOR = 0.72;

/** Layer 2 遮罩強度係數（§2.2 A 步驟 3）。 */
export const PATTERN_STRENGTH = Object.freeze({
  colorpoint: 0.85,
  tabby_mackerel: 0.78,
  bicolor_tuxedo: 0.95,
  calico: 0.92,
  tortoiseshell: 0.88,
  starry_rare: 0.85,
} as const);

/** 虹膜查表（§2.2 B 第 1 點）：[左眼, 右眼]。 */
export const IRIS_COLOR_TABLE: Readonly<Record<PupilColorTrait, readonly [string, string]>> = Object.freeze({
  amber: Object.freeze(['#D89438', '#D89438'] as const),
  emerald: Object.freeze(['#6EA86B', '#6EA86B'] as const),
  sapphire: Object.freeze(['#5C95C9', '#5C95C9'] as const),
  copper: Object.freeze(['#B86B32', '#B86B32'] as const),
  heterochromia_blue_gold: Object.freeze(['#5C95C9', '#D89438'] as const),
});

/** 未知虹膜值之確定性回退。 */
export const FALLBACK_PUPIL_COLOR: PupilColorTrait = 'amber';
/** 未知花色值之確定性回退。 */
export const FALLBACK_COAT_PATTERN: CoatPatternTrait = 'solid';

/** 鼻頭預設（§1.1 向下相容回退）。 */
export const DEFAULT_NOSE_PINK: Readonly<Required<PigmentedFeatureColor>> = Object.freeze({
  id: 'default_pink',
  hex: '#D98E88',
  secondaryHex: null,
});
export const DEFAULT_NOSE_SEAL: Readonly<Required<PigmentedFeatureColor>> = Object.freeze({
  id: 'default_seal',
  hex: '#4A3728',
  secondaryHex: null,
});

/** Rive `ShinuanCatRoot` 動態替換 Image Asset 槽位（§3.1，全小寫蛇形嚴格鎖定）。 */
export const SLOT_NAMES = Object.freeze([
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
] as const);
export type SlotName = (typeof SLOT_NAMES)[number];

/**
 * 專用姿勢槽（SHINUAN-C-POSE-01 Stage 1；`assetId` 18..24，皆為 `body_torso` 姿勢變體）。
 * 預設 `compose` 不產出；僅 `includePoseSlots: true` 時額外合成。
 */
export const POSE_SLOT_NAMES = Object.freeze([
  'slot_pose_sleep_curl',
  'slot_pose_jump_leap',
  'slot_pose_belly_roll',
  'slot_pose_loaf',
  'slot_pose_play',
  'slot_pose_side_sleep',
  'slot_pose_stretch',
] as const);
export type PoseSlotName = (typeof POSE_SLOT_NAMES)[number];

/** 姿勢槽對應之 `body_torso` 變體 ID（資產檔名 `body_torso__<variant>__<layer>.png`）。 */
export const POSE_SLOT_VARIANTS: Readonly<Record<PoseSlotName, string>> = Object.freeze({
  slot_pose_sleep_curl: 'pose_sleep_curl',
  slot_pose_jump_leap: 'pose_jump_leap',
  slot_pose_belly_roll: 'pose_belly_roll',
  slot_pose_loaf: 'pose_loaf',
  slot_pose_play: 'pose_play',
  slot_pose_side_sleep: 'pose_side_sleep',
  slot_pose_stretch: 'pose_stretch',
});

/** 全舞台 24 槽（17 基本槽 + 7 姿勢槽），順序即 `assetId` 1..24。 */
export const ALL_STAGE_SLOT_NAMES = Object.freeze([...SLOT_NAMES, ...POSE_SLOT_NAMES] as const);
export type StageSlotName = SlotName | PoseSlotName;

/**
 * 24 槽 `assetId`（#120 R-1、ADR-004 P-09；單一真相來源）。
 * 順序即契約 §3.1 槽位順序，`assetId` 1..17 為基本槽、18..24 為姿勢槽；`assets.rml` 與 manifest 須逐一相符。
 */
export const STAGE_SLOT_ASSET_IDS: Readonly<Record<StageSlotName, number>> = Object.freeze(
  Object.fromEntries(ALL_STAGE_SLOT_NAMES.map((name, i) => [name, i + 1])) as Record<StageSlotName, number>,
);

/** 17 基本槽 `assetId`（1..17；向後相容匯出）。 */
export const SLOT_ASSET_IDS: Readonly<Record<SlotName, number>> = Object.freeze(
  Object.fromEntries(SLOT_NAMES.map((name, i) => [name, i + 1])) as Record<SlotName, number>,
);

/**
 * 側面槽（#292 A-2；契約 §3.1.2）。順序即 `assetId` 25..44，只可往後追加。
 * 獨立清單，不併入 `ALL_STAGE_SLOT_NAMES`；僅 `includeSideSlots: true` 時合成。
 * `_right`／`_left` 為貓的朝向（非貓的左右側）；`_left` 圖未鏡射，由播放端鏡射整隻貓。
 */
export const SIDE_SLOT_NAMES = Object.freeze([
  'slot_side_head_right',
  'slot_side_head_left',
  'slot_side_ear_near_right',
  'slot_side_ear_near_left',
  'slot_side_ear_far_right',
  'slot_side_ear_far_left',
  'slot_side_eye_open_right',
  'slot_side_eye_open_left',
  'slot_side_eye_closed',
  'slot_side_torso',
  'slot_side_arm_near',
  'slot_side_arm_far',
  'slot_side_leg_near',
  'slot_side_leg_far',
  'slot_side_tail',
  'slot_side_pose_turn_15',
  'slot_side_pose_turn_34',
  'slot_side_pose_turn_profile',
  'slot_side_pose_side_crouch',
  'slot_side_chest_ruff',
] as const);
export type SideSlotName = (typeof SIDE_SLOT_NAMES)[number];

/**
 * 深色毛的側面閉眼線稿提亮（M-292-21）：毛底色亮度（0～255）低於門檻時，線稿 RGB 乘上倍率，
 * 讓可見程度接近正面閉眼。只影響 `slot_side_eye_closed`。
 */
export const SIDE_CLOSED_EYE_DARK_LUMA = 50;
export const SIDE_CLOSED_EYE_DARK_GAIN = 1.5;

/** 20 側面槽 `assetId`（25..44）。 */
export const SIDE_SLOT_ASSET_IDS: Readonly<Record<SideSlotName, number>> = Object.freeze(
  Object.fromEntries(SIDE_SLOT_NAMES.map((name, i) => [name, ALL_STAGE_SLOT_NAMES.length + i + 1])) as Record<
    SideSlotName,
    number
  >,
);

/**
 * 嘴線與閉眼線槽（#395 D-395-04）。順序即 `assetId` 45..53，只可往後追加；名稱等於線稿檔名（不含副檔名）。
 * 九張永遠必備，缺任何一張都不得載入。獨立清單，不併入 `ALL_STAGE_SLOT_NAMES`。
 */
export const FACE_LINE_SLOT_NAMES = Object.freeze([
  'mouth_expr__smile__linework',
  'mouth_expr__blep_tongue__linework',
  'mouth_expr__eat_open__linework',
  'mouth_expr__grumpy_frown__linework',
  'mouth_expr__hiss_angry__linework',
  'mouth_expr__yawn__linework',
  'eyelid_expr__happy_squint__linework',
  'eyelid_expr__sleep_closed__linework',
  'eyelid_expr__sleepy_half__linework',
] as const);
export type FaceLineSlotName = (typeof FACE_LINE_SLOT_NAMES)[number];

/** 9 張嘴線與閉眼線 `assetId`（45..53）。 */
export const FACE_LINE_SLOT_ASSET_IDS: Readonly<Record<FaceLineSlotName, number>> = Object.freeze(
  Object.fromEntries(
    FACE_LINE_SLOT_NAMES.map((name, i) => [name, ALL_STAGE_SLOT_NAMES.length + SIDE_SLOT_NAMES.length + i + 1]),
  ) as Record<FaceLineSlotName, number>,
);

/** 列出缺少的嘴線與閉眼線；空陣列＝齊全。各端載入 `.riv` 前都要檢查。 */
export function missingFaceLineSlots(slotNames: Iterable<string>): readonly FaceLineSlotName[] {
  const have = new Set(slotNames);
  return FACE_LINE_SLOT_NAMES.filter((name) => !have.has(name));
}

/**
 * 理毛姿勢槽：洗臉、舔胸、舔腿。順序即 `assetId` 54..56，只可往後追加；皆為 `body_torso` 姿勢變體。
 * 獨立清單，不併入 `ALL_STAGE_SLOT_NAMES`（1..24 固定）；`includePoseSlots: true` 時與 7 張姿勢槽一併合成。
 */
export const GROOM_SLOT_NAMES = Object.freeze(['slot_pose_groom_face', 'slot_pose_groom_chest', 'slot_pose_groom_leg'] as const);
export type GroomSlotName = (typeof GROOM_SLOT_NAMES)[number];

/** 理毛槽對應的 `body_torso` 變體。 */
export const GROOM_SLOT_VARIANTS: Readonly<Record<GroomSlotName, string>> = Object.freeze({
  slot_pose_groom_face: 'pose_groom_face',
  slot_pose_groom_chest: 'pose_groom_chest',
  slot_pose_groom_leg: 'pose_groom_leg',
});

/** 3 張理毛槽 `assetId`（54..56）。 */
export const GROOM_SLOT_ASSET_IDS: Readonly<Record<GroomSlotName, number>> = Object.freeze(
  Object.fromEntries(
    GROOM_SLOT_NAMES.map((name, i) => [name, ALL_STAGE_SLOT_NAMES.length + SIDE_SLOT_NAMES.length + FACE_LINE_SLOT_NAMES.length + i + 1]),
  ) as Record<GroomSlotName, number>,
);

/** `includePoseSlots: true` 時合成的全部姿勢圖：[槽名, `body_torso` 變體]，7 張姿勢在前、3 張理毛在後。 */
export const POSED_BODY_SLOTS: ReadonlyArray<readonly [PoseSlotName | GroomSlotName, string]> = Object.freeze([
  ...POSE_SLOT_NAMES.map((slot) => [slot, POSE_SLOT_VARIANTS[slot]] as const),
  ...GROOM_SLOT_NAMES.map((slot) => [slot, GROOM_SLOT_VARIANTS[slot]] as const),
]);

/** `.riv` 的全部外部圖片槽，順序即 `assetId` 1..56。 */
export const RIV_SLOT_NAMES = Object.freeze([
  ...ALL_STAGE_SLOT_NAMES,
  ...SIDE_SLOT_NAMES,
  ...FACE_LINE_SLOT_NAMES,
  ...GROOM_SLOT_NAMES,
] as const);
export type RivSlotName = StageSlotName | SideSlotName | FaceLineSlotName | GroomSlotName;

export const RIV_SLOT_ASSET_IDS: Readonly<Record<RivSlotName, number>> = Object.freeze({
  ...STAGE_SLOT_ASSET_IDS,
  ...SIDE_SLOT_ASSET_IDS,
  ...FACE_LINE_SLOT_ASSET_IDS,
  ...GROOM_SLOT_ASSET_IDS,
});

/** 槽位 `uniqueName`（`<name>-<assetId>`，例：`slot_head-1`..`slot_pose_stretch-24`、`slot_side_chest_ruff-44`、`eyelid_expr__sleepy_half__linework-53`、`slot_pose_groom_leg-56`）。 */
export function slotUniqueName(slot: RivSlotName): string {
  return `${slot}-${RIV_SLOT_ASSET_IDS[slot]}`;
}

/** 帶毛零件（§2.2 A）。 */
export const FUR_PART_IDS = Object.freeze([
  'head',
  'ear_L',
  'ear_R',
  'body_torso',
  'chest_ruff',
  'arm_L',
  'arm_R',
  'leg_L',
  'leg_R',
  'tail',
] as const);
export type FurPartId = (typeof FUR_PART_IDS)[number];

/** Layer 2 各花色適用零件（§2.2 A 步驟 3 表格「適用零件」欄）。 */
export const PATTERN_APPLICABLE_PARTS: Readonly<Record<CoatPatternTrait, readonly FurPartId[]>> = Object.freeze({
  solid: Object.freeze([] as FurPartId[]),
  colorpoint: Object.freeze(['head', 'ear_L', 'ear_R', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'tail'] as FurPartId[]),
  tabby_mackerel: Object.freeze(['head', 'body_torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'tail'] as FurPartId[]),
  bicolor_tuxedo: Object.freeze(['head', 'body_torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R'] as FurPartId[]),
  calico: Object.freeze(['head', 'body_torso', 'ear_L', 'ear_R', 'tail', 'arm_L', 'arm_R', 'leg_L', 'leg_R'] as FurPartId[]),
  tortoiseshell: Object.freeze(['head', 'body_torso', 'ear_L', 'ear_R', 'tail'] as FurPartId[]),
  starry_rare: Object.freeze(['head', 'body_torso', 'tail'] as FurPartId[]),
});

/** 各花色使用之遮罩圖層名稱（§2.2 A 步驟 3；`calico` 依序為 patch_a、patch_b）。 */
export const PATTERN_MASK_LAYERS: Readonly<Record<CoatPatternTrait, readonly string[]>> = Object.freeze({
  solid: Object.freeze([] as string[]),
  colorpoint: Object.freeze(['mask_colorpoint']),
  tabby_mackerel: Object.freeze(['mask_tabby_mackerel']),
  bicolor_tuxedo: Object.freeze(['mask_bicolor_tuxedo']),
  calico: Object.freeze(['mask_calico_patch_a', 'mask_calico_patch_b']),
  tortoiseshell: Object.freeze(['mask_calico_patch_b']),
  starry_rare: Object.freeze(['mask_starry_rare']),
});

/** Phase B 測試貓基準變體（§2.1 未知變體安全回退目標）。 */
export const BASELINE_VARIANTS = Object.freeze({
  head: 'flat_face',
  ears: 'small_round',
  eyes: 'big_round',
  body: 'chubby',
  tail: 'short_bobtail',
} as const);

/** 曼赤肯短腿：解析後 `body` 為此值時，四肢改用短腿變體（PHASE-B-2D-ART-PIPELINE-SPEC §3.1 第 10、11 列）。 */
export const SHORT_LEGS_BODY = 'short_legs' as const;
export const SHORT_LEGS_LIMB_VARIANT = 'short_legs' as const;

/** 固定變體零件（§2.1 表格）。 */
export const FIXED_VARIANTS = Object.freeze({
  limb: 'standard',
  iris: 'standard',
  nose: 'standard',
  pawPad: 'standard',
  chestRuff: 'fluffy',
} as const);
