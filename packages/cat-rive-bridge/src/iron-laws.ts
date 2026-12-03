/**
 * 渲染雙鐵律（A／B）契約模型（SHINUAN-B2-01a）。
 *
 * 規格依據：
 * - docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.1、§4 第 1～2 點、§5 `TC-B2-01`／`TC-B2-02`
 * - docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md §4.1、§4.3
 *
 * 本模組為純數學不變量模型，供三端渲染層與 B2-01b Rive Editor 綁骨對照；不含任何平台 I/O。
 */

import type { CoatPatternTrait, PupilColorTrait } from '../../contracts/src/index';
import { FALLBACK_PUPIL_COLOR, IRIS_COLOR_TABLE } from '../../cat-compositor/src/constants';
import {
  EYE_CLIP_PATHS,
  EYELID_EXPR_VARIANTS,
  EYELID_LINE_COLOR_HEX,
  EYELID_REFERENCE_OPENNESS,
  STAGE_ANCHORS,
  TURN_FAR_EYE_SCALE_X,
  TURN_MIN_SCALE_X,
  TURN_REFERENCE_AMPLITUDES,
  TURN_SQUASH_SCALE_X,
  TURN_SQUASH_SCALE_Y,
  type EyelidExprVariant,
  type RiveDynamicSlot,
} from './constants';
import { clampUnit } from './state-machine';

// ---------------------------------------------------------------------------
// 鐵律 A — 眼眶 Clipping Path 裁切
// ---------------------------------------------------------------------------

export interface EyeClipWindow {
  /** Rive Vector Clipping Path 名稱（`eye_clip_L` / `eye_clip_R`）。 */
  readonly clipPath: string;
  /** 可見眼裂視窗垂直開合比例：`1` 全開、`0` 全閉。 */
  readonly clipScaleY: number;
  /** 受該裁切遮罩控制之動態槽位（眼眶＋虹膜）。 */
  readonly clippedSlots: readonly [RiveDynamicSlot, RiveDynamicSlot];
}

export interface EyelidClipState {
  /** 已消毒之 `eyelidExprIndex`（非法值歸 `0 neutral`）。 */
  readonly eyelidExprIndex: number;
  readonly eyelidExpr: EyelidExprVariant;
  /** 已 clamp 至 `[0, 1]` 之眨眼閉合量（`0` 未眨、`1` 全閉）。 */
  readonly blinkProgress: number;
  readonly left: EyeClipWindow;
  readonly right: EyeClipWindow;
  /** 只疊於裁切邊緣之上眼皮線稿資產名稱（內建靜態線稿件）。 */
  readonly lineworkAsset: string;
  /** 線稿色恆為 `#3A281E`。 */
  readonly lineColorHex: typeof EYELID_LINE_COLOR_HEX;
  /** 不變量：嚴禁以填色矩形／弧形遮蓋額頭（恆為 `false`）。 */
  readonly usesForeheadColorBlock: false;
  /** 不變量：眼皮上方不得新增任何填色遮罩層（恆為空陣列）。 */
  readonly foreheadOccluderLayers: readonly string[];
  /** 眼皮上方透出之內容：永遠是底層已合成之真實毛皮（`slot_head`，含花色）。 */
  readonly foreheadSource: 'slot_head';
  /** 呼叫端提供之額頭花色（僅回顯；裁切模型與花色無關）。 */
  readonly foreheadCoatPattern: CoatPatternTrait | null;
}

function clamp01(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const v = value < 0 ? 0 : value > 1 ? 1 : value;
  return v === 0 ? 0 : v;
}

function sanitizeEyelidExprIndex(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < EYELID_EXPR_VARIANTS.length
    ? value
    : 0;
}

/**
 * 鐵律 A：計算左右眼眶 Clipping Path 開合狀態。
 * `clipScaleY = 表情開合參考值 × (1 - blinkProgress)`；眨眼與表情僅縮放裁切視窗，
 * 絕不在額頭疊任何單色塊（`usesForeheadColorBlock === false`），輸出與額頭花色無關。
 */
export function computeEyelidClipState(
  eyelidExprIndex: number,
  blinkProgress = 0,
  foreheadCoatPattern: CoatPatternTrait | null = null,
): EyelidClipState {
  const idx = sanitizeEyelidExprIndex(eyelidExprIndex);
  const expr = EYELID_EXPR_VARIANTS[idx] as EyelidExprVariant;
  const blink = clamp01(blinkProgress);
  const openness = clamp01(EYELID_REFERENCE_OPENNESS[expr] * (1 - blink));
  return {
    eyelidExprIndex: idx,
    eyelidExpr: expr,
    blinkProgress: blink,
    left: { clipPath: EYE_CLIP_PATHS.L, clipScaleY: openness, clippedSlots: ['slot_eye_socket_L', 'slot_eye_iris_L'] },
    right: { clipPath: EYE_CLIP_PATHS.R, clipScaleY: openness, clippedSlots: ['slot_eye_socket_R', 'slot_eye_iris_R'] },
    lineworkAsset: `eyelid_expr__${expr}__linework`,
    lineColorHex: EYELID_LINE_COLOR_HEX,
    usesForeheadColorBlock: false,
    foreheadOccluderLayers: [],
    foreheadSource: 'slot_head',
    foreheadCoatPattern,
  };
}

// ---------------------------------------------------------------------------
// 鐵律 B — 2.5D 球面視差轉身
// ---------------------------------------------------------------------------

export interface Turn25DOptions {
  /** 上一影格之 `turnDir`；提供且本次跨越／抵達中線時施加微蹲。 */
  readonly previousTurnDir?: number;
  /** 指定虹膜色以驗證異色瞳槽位顏色（預設 `amber`）。 */
  readonly pupilColor?: PupilColorTrait;
}

export interface Turn25DParallax {
  /** 已 clamp 之 `turnDir`。 */
  readonly turnDir: number;
  readonly crossesMidline: boolean;
  /** 跨中線微蹲（未跨中線時為 `1`）。 */
  readonly squashScaleX: number;
  readonly squashScaleY: number;
  /** 各主骨骼水平縮放，恆 `>= 0.90` 且 `> 0`（嚴禁 `+1 → 0 → -1` 翻面）。 */
  readonly rootScaleX: number;
  readonly rootScaleY: number;
  readonly pelvisScaleX: number;
  readonly torsoScaleX: number;
  readonly headScaleX: number;
  /** 五官前向視差（px，朝行進側；鼻嘴幅度大於眼眶）。 */
  readonly eyeOffsetX: number;
  readonly noseMouthOffsetX: number;
  /** 左右眼眶寬度縮放；遠側眼於完全側轉時為 `0.91`。 */
  readonly leftEyeScaleX: number;
  readonly rightEyeScaleX: number;
  readonly farEyeScaleX: number;
  /** 遠側眼（`turnDir > 0` 朝右時為左眼 `L`；正面為 `null`）。 */
  readonly farEyeSide: 'L' | 'R' | null;
  /** 雙耳反向視差（px，與 `turnDir` 反向）與微幅旋傾（度）。 */
  readonly earOffsetX: number;
  readonly earTiltDeg: number;
  /** 尾巴錨點舞台 X（身後平滑反向繞移；`turnDir = 0` 時為 §1 `tail_root.x`）。 */
  readonly tailAnchorX: number;
  readonly tailDepth: 'behind_torso';
  /** 異色瞳槽位鎖定不變量。 */
  readonly leftIrisSlot: 'slot_eye_iris_L';
  readonly rightIrisSlot: 'slot_eye_iris_R';
  readonly swapped: false;
  readonly leftIrisHex: string;
  readonly rightIrisHex: string;
}

function crossesMidline(prev: number | undefined, cur: number): boolean {
  if (prev === undefined) return false;
  const p = clampUnit(prev);
  if (p === cur) return false;
  return (p <= 0 && cur >= 0) || (p >= 0 && cur <= 0);
}

function nz(v: number): number {
  return v === 0 ? 0 : v;
}

/**
 * 鐵律 B：依 `turnDir ∈ [-1, +1]` 輸出 2.5D 球面視差參數。
 * 主骨骼僅做輕微透視縮短（最小 `0.94`），跨中線時 `root` 疊加微蹲 `1.07 / 0.94`；
 * 任何輸入下 `scaleX` 恆 `>= 0.90`，左右虹膜槽位與顏色永不互換。
 */
export function computeTurn25DParallax(turnDir: number, options: Turn25DOptions = {}): Turn25DParallax {
  const t = clampUnit(turnDir);
  const a = Math.abs(t);
  const amp = TURN_REFERENCE_AMPLITUDES;
  const crossing = crossesMidline(options.previousTurnDir, t);
  const squashScaleX = crossing ? TURN_SQUASH_SCALE_X : 1;
  const squashScaleY = crossing ? TURN_SQUASH_SCALE_Y : 1;

  const floor = (s: number): number => (s < TURN_MIN_SCALE_X ? TURN_MIN_SCALE_X : s);
  const farScale = 1 - (1 - TURN_FAR_EYE_SCALE_X) * a;
  const farEyeSide: 'L' | 'R' | null = t > 0 ? 'L' : t < 0 ? 'R' : null;

  const pupilColor = options.pupilColor ?? FALLBACK_PUPIL_COLOR;
  const iris = IRIS_COLOR_TABLE[pupilColor] ?? IRIS_COLOR_TABLE[FALLBACK_PUPIL_COLOR];

  return {
    turnDir: t,
    crossesMidline: crossing,
    squashScaleX,
    squashScaleY,
    rootScaleX: floor((1 - amp.rootForeshorten * a) * squashScaleX),
    rootScaleY: squashScaleY,
    pelvisScaleX: floor(1 - amp.pelvisForeshorten * a),
    torsoScaleX: floor(1 - amp.torsoForeshorten * a),
    headScaleX: floor(1 - amp.headForeshorten * a),
    eyeOffsetX: nz(amp.eyeOffsetPx * t),
    noseMouthOffsetX: nz(amp.noseMouthOffsetPx * t),
    leftEyeScaleX: farEyeSide === 'L' ? farScale : 1,
    rightEyeScaleX: farEyeSide === 'R' ? farScale : 1,
    farEyeScaleX: farScale,
    farEyeSide,
    earOffsetX: nz(-amp.earOffsetPx * t),
    earTiltDeg: nz(-amp.earTiltDeg * t),
    tailAnchorX: STAGE_ANCHORS.tail_root.x - amp.tailOrbitPx * Math.sin((t * Math.PI) / 2),
    tailDepth: 'behind_torso',
    leftIrisSlot: 'slot_eye_iris_L',
    rightIrisSlot: 'slot_eye_iris_R',
    swapped: false,
    leftIrisHex: iris[0],
    rightIrisHex: iris[1],
  };
}

/** 依序掃描 `turnDir` 樣本並串接 `previousTurnDir`（供 `TC-B2-02` 連續掃描）。 */
export function sweepTurn25DParallax(samples: readonly number[], pupilColor?: PupilColorTrait): Turn25DParallax[] {
  const out: Turn25DParallax[] = [];
  let prev: number | undefined;
  for (const s of samples) {
    const opts: Turn25DOptions = {
      ...(prev === undefined ? {} : { previousTurnDir: prev }),
      ...(pupilColor === undefined ? {} : { pupilColor }),
    };
    out.push(computeTurn25DParallax(s, opts));
    prev = s;
  }
  return out;
}
