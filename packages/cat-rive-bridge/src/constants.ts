/**
 * Rive 橋接契約固定常量（SHINUAN-B2-01a）。
 *
 * 規格依據：
 * - docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.2、§2.1.1、§3.1、§3.2、§4
 * - docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md §1（舞台錨點）、§4.1（骨架樹）、§4.3（渲染雙鐵律）
 *
 * 本檔僅含零平台 I/O 之常量；名稱與值域為規格原文鎖定值，不得自行調整。
 * 標示「參考幅度（非規格鎖定）」之常數僅供契約模型與 B2-01b Rive Editor 參考，規格未定其數值。
 */

import type { AnimationId, GroomPose, TailState } from '../../contracts/src/index';
import { SLOT_NAMES } from '../../cat-compositor/src/constants';

// ---------------------------------------------------------------------------
// §3.1 檔名、Artboard、State Machine 與錨點
// ---------------------------------------------------------------------------

/** 唯一主檔名（§3.1）。 */
export const RIVE_FILE_NAME = 'shinuan_cat_core.riv' as const;
/** 唯一主 Artboard 名稱（§3.1）。 */
export const RIVE_ARTBOARD_NAME = 'ShinuanCatRoot' as const;
/** 主 Artboard 畫布尺寸（§3.1：`1024 × 1024`）。 */
export const RIVE_ARTBOARD_SIZE = Object.freeze({ width: 1024, height: 1024 } as const);
/** 唯一主 State Machine 名稱（§3.2）。 */
export const RIVE_STATE_MACHINE_NAME = 'CatMainSM' as const;
/** 頭頂圖示錨點 Bone／Node 名稱（§3.1）。 */
export const STATUS_ICON_ANCHOR = 'status_icon_anchor' as const;

/** 永不染色上眼皮／裁切邊緣線稿色（美術規範 §4.3 鐵律 A；合約 §4 第 1 點）。 */
export const EYELID_LINE_COLOR_HEX = '#3A281E' as const;

// ---------------------------------------------------------------------------
// §3.1 動態 Image Asset 槽位（17 個）
// ---------------------------------------------------------------------------

/**
 * 外部動態替換 Image Asset 槽位（§3.1，全小寫蛇形嚴格鎖定）。
 * 唯一真相來源為 `@shinuan/cat-compositor` 之 `SLOT_NAMES`；本常數直接複用，測試另斷言逐項一致。
 */
export const RIVE_DYNAMIC_SLOTS = SLOT_NAMES;
export type RiveDynamicSlot = (typeof RIVE_DYNAMIC_SLOTS)[number];

// ---------------------------------------------------------------------------
// §3.1 內建靜態線稿件（10 件；另 3 款見下）
// ---------------------------------------------------------------------------

/** `eyelid_expr` 6 款（§3.1；順序即 `eyelidExprIndex` 0..5，§3.2；`5=sleepy_half` 為 #262 提前之 Phase C 款）。 */
export const EYELID_EXPR_VARIANTS = Object.freeze([
  'neutral',
  'happy_squint',
  'sleep_closed',
  'angry_brow',
  'sad_droopy',
  'sleepy_half',
] as const);
export type EyelidExprVariant = (typeof EYELID_EXPR_VARIANTS)[number];

/** `mouth_expr` 6 款（§3.1；順序即 `mouthExprIndex` 0..5，§3.2；`4=hiss_angry`、`5=yawn` 為 #262 提前之 Phase C 款）。 */
export const MOUTH_EXPR_VARIANTS = Object.freeze([
  'smile',
  'blep_tongue',
  'eat_open',
  'grumpy_frown',
  'hiss_angry',
  'yawn',
] as const);
export type MouthExprVariant = (typeof MOUTH_EXPR_VARIANTS)[number];

export type StaticLineworkGroup = 'eyelid_expr' | 'mouth_expr' | 'whiskers';

export interface StaticLineworkPiece {
  /** 對應 `assets/cats/<variant>/` 母片 id（`<part>__<variant>__linework`）。 */
  readonly assetId: string;
  readonly group: StaticLineworkGroup;
  readonly variant: string;
  /** 前向視差層掛載節點（美術規範 §4.1）。 */
  readonly mountNode: StaticLineworkGroup;
}

function linework(group: StaticLineworkGroup, variant: string): StaticLineworkPiece {
  return Object.freeze({ assetId: `${group}__${variant}__linework`, group, variant, mountNode: group });
}

/**
 * 10 個內建靜態線稿件清冊（§3.1：`eyelid_expr`×5、`mouth_expr`×4、`whiskers`×1；對應 `exotic_flat_face` 母片 manifest）。
 * #262 新增之 `sleepy_half`／`hiss_angry`／`yawn` 三款母片位於 `assets/cats/shared_variants/`，
 * 不屬本清冊（不經 exotic_flat_face 匯入計畫）；其 Rive 內建由 #262 PR-A A2 處理。
 */
export const STATIC_LINEWORK_PIECES: readonly StaticLineworkPiece[] = Object.freeze([
  ...EYELID_EXPR_VARIANTS.slice(0, 5).map((v) => linework('eyelid_expr', v)),
  ...MOUTH_EXPR_VARIANTS.slice(0, 4).map((v) => linework('mouth_expr', v)),
  linework('whiskers', 'standard'),
]);

// ---------------------------------------------------------------------------
// 美術規範 §1 舞台錨點（Rive `ShinuanCatRoot` 座標）
// ---------------------------------------------------------------------------

export interface StagePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * 舞台錨點（美術規範 §1；合約 §2.1.1 `targetAnchor.name`）。
 * `eye_center_mid` 為左右眼眶中心之中點（合約 §2.1.1 `basis = section1_midpoint`）。
 */
export const STAGE_ANCHORS = Object.freeze({
  pelvis: Object.freeze({ x: 512, y: 690 }),
  neck: Object.freeze({ x: 512, y: 520 }),
  ear_root_L: Object.freeze({ x: 340, y: 225 }),
  ear_root_R: Object.freeze({ x: 684, y: 225 }),
  eye_center_L: Object.freeze({ x: 418, y: 395 }),
  eye_center_R: Object.freeze({ x: 606, y: 395 }),
  eye_center_mid: Object.freeze({ x: 512, y: 395 }),
  nose_mouth_center: Object.freeze({ x: 512, y: 445 }),
  tail_root: Object.freeze({ x: 675, y: 765 }),
} as const);
export type StageAnchorName = keyof typeof STAGE_ANCHORS;
export const STAGE_ANCHOR_NAMES = Object.freeze(Object.keys(STAGE_ANCHORS) as StageAnchorName[]);

// ---------------------------------------------------------------------------
// 美術規範 §4.1 骨架樹
// ---------------------------------------------------------------------------

export type SkeletonNodeKind = 'bone' | 'clip_path' | 'node';

export interface SkeletonNode {
  readonly name: string;
  readonly parent: string | null;
  readonly kind: SkeletonNodeKind;
}

function node(name: string, parent: string | null, kind: SkeletonNodeKind): SkeletonNode {
  return Object.freeze({ name, parent, kind });
}

/** 共用單一 2D 骨架樹（美術規範 §4.1；名稱逐字對齊，不新增規格未列節點）。 */
export const SKELETON_NODES: readonly SkeletonNode[] = Object.freeze([
  node('root', null, 'bone'),
  node('pelvis', 'root', 'bone'),
  node('tail_1', 'pelvis', 'bone'),
  node('tail_2', 'tail_1', 'bone'),
  node('tail_3', 'tail_2', 'bone'),
  node('leg_L', 'pelvis', 'bone'),
  node('leg_R', 'pelvis', 'bone'),
  node('torso', 'pelvis', 'bone'),
  node('arm_L', 'torso', 'bone'),
  node('arm_R', 'torso', 'bone'),
  node('neck', 'torso', 'bone'),
  node('head', 'neck', 'bone'),
  node('ear_L', 'head', 'bone'),
  node('ear_R', 'head', 'bone'),
  node('eye_clip_L', 'head', 'clip_path'),
  node('eye_clip_R', 'head', 'clip_path'),
  node('eye_L_pupil', 'eye_clip_L', 'node'),
  node('eye_R_pupil', 'eye_clip_R', 'node'),
  node('eyelid_expr', 'head', 'node'),
  node('nose', 'head', 'node'),
  node('mouth_expr', 'head', 'node'),
  node('whiskers', 'head', 'node'),
  node(STATUS_ICON_ANCHOR, 'head', 'node'),
]);
export const SKELETON_NODE_NAMES = Object.freeze(SKELETON_NODES.map((n) => n.name));

/** 鐵律 A 裁切遮罩名稱（合約 §4 第 1 點）。 */
export const EYE_CLIP_PATHS = Object.freeze({ L: 'eye_clip_L', R: 'eye_clip_R' } as const);

// ---------------------------------------------------------------------------
// §3.2 CatMainSM 全量 14 Input
// ---------------------------------------------------------------------------

export type RiveInputType = 'Number' | 'Boolean' | 'Trigger';

export interface CatMainSMInputSpec {
  readonly name: string;
  readonly type: RiveInputType;
  readonly track: 'track1_core' | 'track1_flag' | 'track2_tail' | 'track3_expr' | 'track4_local' | 'body_shape';
}

function input(name: string, type: RiveInputType, track: CatMainSMInputSpec['track']): CatMainSMInputSpec {
  return Object.freeze({ name, type, track });
}

/** 唯一主 ViewModel 名稱（ADR-004 P-01；Rive Data Binding 驅動，取代 State Machine Inputs）。 */
export const RIVE_VIEW_MODEL_NAME = 'CatMainVM' as const;

/** VM 屬性型別（與 Rive Editor Data Binding 屬性型別一致）。 */
export type RiveVmPropertyType = RiveInputType;
/** `CatMainVM` 屬性規格（沿用 `CatMainSMInputSpec` 形狀）。 */
export type CatMainVMPropertySpec = CatMainSMInputSpec;

/** `CatMainVM` 14 個 ViewModel 屬性（§3.2 表格順序；第 13 個 `bodyShapeIndex` 為體型骨架切換，SHINUAN-FIX-349；第 14 個 `sideWalkSpeed` 為側走循環速度，#292 M-292-35）。 */
export const CAT_MAIN_VM_PROPERTIES: readonly CatMainVMPropertySpec[] = Object.freeze([
  input('coreAnimIndex', 'Number', 'track1_core'),
  input('isSleeping', 'Boolean', 'track1_flag'),
  input('isHealthCritical', 'Boolean', 'track1_flag'),
  input('tailStateIndex', 'Number', 'track2_tail'),
  input('eyelidExprIndex', 'Number', 'track3_expr'),
  input('mouthExprIndex', 'Number', 'track3_expr'),
  input('blinkTrigger', 'Trigger', 'track3_expr'),
  input('lookX', 'Number', 'track4_local'),
  input('lookY', 'Number', 'track4_local'),
  input('turnDir', 'Number', 'track4_local'),
  input('petTilt', 'Number', 'track4_local'),
  input('localMotionIndex', 'Number', 'track4_local'),
  input('bodyShapeIndex', 'Number', 'body_shape'),
  input('sideWalkSpeed', 'Number', 'track4_local'),
]);
export const CAT_MAIN_VM_PROPERTY_NAMES = Object.freeze(CAT_MAIN_VM_PROPERTIES.map((i) => i.name));

/** @deprecated 相容 alias（`apps/android-rive-spike` 沿用，第 2b 單移除）；請改用 `CAT_MAIN_VM_PROPERTIES`。 */
export const CAT_MAIN_SM_INPUTS: readonly CatMainSMInputSpec[] = CAT_MAIN_VM_PROPERTIES;
/** @deprecated 相容 alias；請改用 `CAT_MAIN_VM_PROPERTY_NAMES`。 */
export const CAT_MAIN_SM_INPUT_NAMES = CAT_MAIN_VM_PROPERTY_NAMES;

/** Track 1 `coreAnimIndex`（§3.2；嚴格對齊 `ANIMATION_IDS` 順序，測試另斷言）。 */
export const CORE_ANIM_INDEX_MAP: Readonly<Record<AnimationId, number>> = Object.freeze({
  idle: 0,
  walk: 1,
  sit: 2,
  sleep: 3,
  eat: 4,
  pet: 5,
  cat_loaf: 6,
  play: 7,
  drag: 8,
  drop: 9,
  landing: 10,
  turn_back_angry: 11,
  sniff_and_turn_away: 12,
  crouch_alert: 13,
  side_sleep: 14,
  belly_roll: 15,
  play_pose: 16,
  run_chase: 17,
  drowsy: 18,
  yawn: 19,
  waking: 20,
  nap: 21,
  stretch: 22,
  groom: 23,
});

/** `groom` 的三種姿勢各自對應 `.riv` 的一個 `coreAnimIndex`；`CORE_ANIM_INDEX_MAP.groom` 即洗臉。 */
export const GROOM_CORE_ANIM_INDEX: Readonly<Record<GroomPose, number>> = Object.freeze({ face: 23, chest: 24, leg: 25 });

/** Phase B 實作之 P0-B 6 支（§1.2 第 1 點、§3.2）。 */
export const PHASE_B_IMPLEMENTED_ANIM_INDICES = Object.freeze([0, 1, 2, 3, 4, 5] as const);
/**
 * Phase C 保留槽位（§3.2：Phase B 統一安全回退 `0=idle`）。
 * `15..20` 為 PRD v2.1.34 新增動作；現行 `.riv` 之 CoreMotion 尚無對應狀態，同樣回退 `0`。
 */
export const PHASE_C_RESERVED_ANIM_INDICES = Object.freeze([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20] as const);
/** 安全回退目標 `0 (idle)`（§4 第 3 點）。 */
export const CORE_ANIM_FALLBACK_INDEX = 0 as const;

/** Track 2 `tailStateIndex`（§3.2；嚴格對齊 `TAIL_STATES` 順序，測試另斷言）。 */
export const TAIL_STATE_INDEX_MAP: Readonly<Record<TailState, number>> = Object.freeze({
  neutral: 0,
  question_mark: 1,
  question_mark_tremble: 2,
  slow_sway: 3,
  fast_whip: 4,
  tucked_drooped: 5,
  curled_sleep: 6,
  puffed_alert: 7,
});
export const TAIL_STATE_FALLBACK_INDEX = 0 as const;

/** Track 3 `eyelidExprIndex`（§3.2）。 */
export const EYELID_EXPR_INDEX_MAP: Readonly<Record<EyelidExprVariant, number>> = Object.freeze({
  neutral: 0,
  happy_squint: 1,
  sleep_closed: 2,
  angry_brow: 3,
  sad_droopy: 4,
  sleepy_half: 5,
});

/** Track 3 `mouthExprIndex`（§3.2）。 */
export const MOUTH_EXPR_INDEX_MAP: Readonly<Record<MouthExprVariant, number>> = Object.freeze({
  smile: 0,
  blep_tongue: 1,
  eat_open: 2,
  grumpy_frown: 3,
  hiss_angry: 4,
  yawn: 5,
});

/** Track 4 `localMotionIndex`（§3.2；渲染層本地過渡，非 `AnimationId`）。 */
export const LOCAL_MOTION_INDEX_MAP = Object.freeze({
  none: 0,
  run_chase: 1,
  jump_prep: 2,
  jump_air: 3,
  land_squash: 4,
  belly_roll: 5,
  // #292 側走（SideWalk 圖層；6～10 期間正面零件與轉頭停用）
  turn_to_side: 6,
  side_crouch: 7,
  side_stand: 8,
  side_walk: 9,
  turn_to_front: 10,
} as const);
export type LocalMotionName = keyof typeof LOCAL_MOTION_INDEX_MAP;
export const LOCAL_MOTION_FALLBACK_INDEX = 0 as const;

/** `sideWalkSpeed` 預設值：走路循環以原速播放（M-292-35）。 */
export const SIDE_WALK_SPEED_DEFAULT = 1 as const;

/** `bodyShapeIndex`（骨架 BodyShape 圖層）：短腿以外之體型共用預設骨架。 */
export const BODY_SHAPE_INDEX_MAP = Object.freeze({ normal: 0, short_legs: 1 } as const);
export type BodyShapeIndex = (typeof BODY_SHAPE_INDEX_MAP)[keyof typeof BODY_SHAPE_INDEX_MAP];

/** 由體型（`PetAppearance.body`）取得 `bodyShapeIndex`：`short_legs` → 1，其他體型與未提供 → 0。 */
export function bodyShapeIndexOf(body: unknown): BodyShapeIndex {
  return body === 'short_legs' ? BODY_SHAPE_INDEX_MAP.short_legs : BODY_SHAPE_INDEX_MAP.normal;
}

/** Track 4 眼球位移幅度（§3.2：`lookX` ↔ `±9px`、`lookY` ↔ `±6px`）。 */
export const LOOK_X_MAX_PX = 9 as const;
export const LOOK_Y_MAX_PX = 6 as const;

// ---------------------------------------------------------------------------
// §4 鐵律 B 數值（規格鎖定）
// ---------------------------------------------------------------------------

/** `root`／`pelvis`／`torso`／`head` 水平縮放下限（合約 §4 第 2 點）。 */
export const TURN_MIN_SCALE_X = 0.9 as const;
/** 跨中線彈性微蹲（合約 §4 第 2 點；美術規範 §4.3）。 */
export const TURN_SQUASH_SCALE_X = 1.07 as const;
export const TURN_SQUASH_SCALE_Y = 0.94 as const;
/** 遠側眼眶寬度於完全側轉（`|turnDir| = 1`）之縮放（「微縮約 9%」）。 */
export const TURN_FAR_EYE_SCALE_X = 0.91 as const;

// ---------------------------------------------------------------------------
// 契約模型參考幅度（非規格鎖定；僅供 B2-01b Rive Editor 參考，規格未定其數值）
// ---------------------------------------------------------------------------

export const TURN_REFERENCE_AMPLITUDES = Object.freeze({
  /** `root` 不做透視縮短（只承載跨中線微蹲）。 */
  rootForeshorten: 0,
  /** `pelvis`／`torso`／`head` 於 `|turnDir| = 1` 之透視縮短比例（皆遠小於 `1 - 0.90`）。 */
  pelvisForeshorten: 0.03,
  torsoForeshorten: 0.04,
  headForeshorten: 0.06,
  /** 五官前向視差位移（px，`|turnDir| = 1`）；鼻嘴 > 眼眶。 */
  eyeOffsetPx: 16,
  noseMouthOffsetPx: 24,
  /** 雙耳反向視差位移（px）與微幅旋傾（度）。 */
  earOffsetPx: 8,
  earTiltDeg: 4,
  /** 尾巴錨點身後繞移半徑（px）。 */
  tailOrbitPx: 60,
} as const);

/** 鐵律 A 各眼皮表情之眼裂開合比例參考值（非規格鎖定；`sleep_closed` 必為全閉 `0`）。 */
export const EYELID_REFERENCE_OPENNESS: Readonly<Record<EyelidExprVariant, number>> = Object.freeze({
  neutral: 1,
  happy_squint: 0,
  sleep_closed: 0,
  angry_brow: 0.7,
  sad_droopy: 0.6,
  /** 半瞇眼（PO D-262-02 定案 0.35）。 */
  sleepy_half: 0.35,
});
