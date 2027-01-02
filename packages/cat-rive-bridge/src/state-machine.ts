/**
 * `PetViewModel` → `CatMainSM` 14 Input 唯讀映射（SHINUAN-B2-01a）。
 *
 * 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.1、§1.2、§3.2、§4 第 3 點。
 * - 唯讀讀取 `viewModel`，嚴禁重算需求衰退、健康救援或行為冷卻。
 * - 未實作／非法值一律確定性安全回退，不拋例外，並附回退原因供診斷。
 */

import { ANIMATION_IDS, TAIL_STATES } from '../../contracts/src/index';
import type { IconId, PetViewModel } from '../../contracts/src/index';
import {
  CORE_ANIM_FALLBACK_INDEX,
  CORE_ANIM_INDEX_MAP,
  EYELID_EXPR_INDEX_MAP,
  GROOM_CORE_ANIM_INDEX,
  LOCAL_MOTION_FALLBACK_INDEX,
  LOCAL_MOTION_INDEX_MAP,
  SIDE_WALK_SPEED_DEFAULT,
  LOOK_X_MAX_PX,
  LOOK_Y_MAX_PX,
  MOUTH_EXPR_INDEX_MAP,
  PHASE_B_IMPLEMENTED_ANIM_INDICES,
  TAIL_STATE_FALLBACK_INDEX,
  bodyShapeIndexOf,
} from './constants';

// ---------------------------------------------------------------------------
// 型別
// ---------------------------------------------------------------------------

/** 渲染層本地互動輸入（Track 4 與眨眼請求；不回寫 GameCore）。 */
export interface LocalInteractionInput {
  readonly lookX?: number;
  readonly lookY?: number;
  readonly turnDir?: number;
  readonly petTilt?: number;
  readonly localMotionIndex?: number;
  /** 側走循環播放速度（#292 M-292-35；≥0，未提供為 `1`）。 */
  readonly sideWalkSpeed?: number;
  /** 渲染層眨眼計時器請求觸發（§3.2：清醒時每 3~6 秒）；睡眠時一律不觸發。 */
  readonly blinkRequested?: boolean;
  /**
   * 過場請求（#262）：入睡前／剛醒的過場期間為 `true`，眼皮呈 `5 (sleepy_half)`。
   * 由渲染層依 `isSleeping` 變化自行計時；非 `true` 一律視為 `false`。
   */
  readonly drowsyTransition?: boolean;
  /**
   * 打哈欠請求（#262）：睡醒時播一次、臥息時低頻偶發；由渲染層計時器於需要時置 `true`，
   * 持續期間嘴型呈 `5 (yawn)`。非 `true` 一律視為 `false`。
   */
  readonly yawnRequested?: boolean;
}

/** `CatMainSM` 14 個標準 Input 值（§3.2）。 */
export interface CatMainSMInputs {
  readonly coreAnimIndex: number;
  readonly isSleeping: boolean;
  readonly isHealthCritical: boolean;
  readonly tailStateIndex: number;
  readonly eyelidExprIndex: number;
  readonly mouthExprIndex: number;
  /** Trigger：`true` 表示本次應 fire 一次。 */
  readonly blinkTrigger: boolean;
  readonly lookX: number;
  readonly lookY: number;
  readonly turnDir: number;
  readonly petTilt: number;
  readonly localMotionIndex: number;
  /** 體型骨架（0 預設、1 短腿；見 `bodyShapeIndexOf`）。選填，未提供視為 0。 */
  readonly bodyShapeIndex?: number;
  /** 側走循環播放速度（`localMotionIndex = 9` 使用）。選填，未提供視為 1。 */
  readonly sideWalkSpeed?: number;
}

/** `CatMainVM` 14 個 ViewModel 屬性值（與 `CatMainSMInputs` 同形；ADR-004 P-01）。 */
export type CatMainVMProperties = CatMainSMInputs;

export type CoreAnimFallbackReason = 'phase_c_reserved' | 'unknown_animation_id' | 'non_integer' | 'out_of_range';
export type IndexFallbackReason = 'unknown_value' | 'non_integer' | 'out_of_range';

export interface CoreAnimFallbackDiagnostic {
  readonly reason: CoreAnimFallbackReason;
  readonly received: unknown;
}

export interface IndexFallbackDiagnostic {
  readonly reason: IndexFallbackReason;
  readonly received: unknown;
}

export interface CatMainSMDiagnostics {
  /** `null` 表示未回退。 */
  readonly coreAnimFallback: CoreAnimFallbackDiagnostic | null;
  readonly tailStateFallback: IndexFallbackDiagnostic | null;
  readonly localMotionFallback: IndexFallbackDiagnostic | null;
  /** 原始 `blinkRequested` 因睡眠被抑制。 */
  readonly blinkSuppressedBySleep: boolean;
}

export interface CatMainSMState extends CatMainSMInputs {
  /** 原樣唯讀透傳 `viewModel.behavior.iconIds`（§4 第 3 點；同一參照，不複製、不補塞）。 */
  readonly visibleIconIds: readonly IconId[];
  /** `visibleIconIds.length > 0`；空陣列時 `status_icon_anchor` 隱藏氣泡。 */
  readonly showStatusBubble: boolean;
  /** 眼球位移像素（`lookX × 9`、`lookY × 6`，§3.2）。 */
  readonly eyeLookOffsetPx: { readonly x: number; readonly y: number };
  readonly diagnostics: CatMainSMDiagnostics;
}

// ---------------------------------------------------------------------------
// 基本消毒
// ---------------------------------------------------------------------------

/** 將任意值 clamp 至 `[-1, +1]`；非數字、`NaN`、`±Infinity` 歸 `0`；`-0` 正規化為 `0`。 */
export function clampUnit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const v = value < -1 ? -1 : value > 1 ? 1 : value;
  return v === 0 ? 0 : v;
}

function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function indexFallbackReason(value: unknown): IndexFallbackReason {
  if (typeof value !== 'number') return 'unknown_value';
  if (!Number.isInteger(value)) return 'non_integer';
  return 'out_of_range';
}

export interface SanitizedIndex<R> {
  readonly index: number;
  readonly fallback: { readonly reason: R; readonly received: unknown } | null;
}

/** #262 PR-B 放行的主軌動作：`6=cat_loaf`、`7=play`、`14=side_sleep`（其餘 `8..13`、`15..20` 仍為 Phase C 保留，回退 `0`）。 */
const PR_B_ENABLED_ANIM_INDICES: readonly number[] = Object.freeze([6, 7, 14]);

/** 自主行為（PRD §8.B.5）：nap、stretch 與理毛三姿勢。24、25 超出 `ANIMATION_IDS` 長度，須明列放行。 */
const AUTONOMOUS_ANIM_INDICES: readonly number[] = Object.freeze([
  CORE_ANIM_INDEX_MAP.nap,
  CORE_ANIM_INDEX_MAP.stretch,
  ...Object.values(GROOM_CORE_ANIM_INDEX),
]);

/**
 * `coreAnimIndex` 數值消毒（§3.2、§4 第 3 點）：`0..5` 原值；#262 PR-B 另放行 `6`（cat_loaf）、
 * `7`（play）、`14`（side_sleep）、`21..25`（nap、stretch、理毛）原值；其餘 Phase C 保留（`8..13`，及 `.riv` 尚無對應狀態之 `15..20`）、
 * 非整數（含 `NaN`／`±Infinity`）、負值或超界值一律回退 `0 (idle)`。
 */
export function sanitizeCoreAnimIndex(value: unknown): SanitizedIndex<CoreAnimFallbackReason> {
  if (isIntegerIn(value, 0, PHASE_B_IMPLEMENTED_ANIM_INDICES.length - 1)) return { index: value, fallback: null };
  if (typeof value === 'number' && PR_B_ENABLED_ANIM_INDICES.includes(value)) return { index: value, fallback: null };
  if (typeof value === 'number' && AUTONOMOUS_ANIM_INDICES.includes(value)) return { index: value, fallback: null };
  let reason: CoreAnimFallbackReason;
  if (typeof value !== 'number') reason = 'unknown_animation_id';
  else if (!Number.isInteger(value)) reason = 'non_integer';
  else if (value >= PHASE_B_IMPLEMENTED_ANIM_INDICES.length && value < ANIMATION_IDS.length) reason = 'phase_c_reserved';
  else reason = 'out_of_range';
  return { index: CORE_ANIM_FALLBACK_INDEX, fallback: { reason, received: value } };
}

/** 由 `AnimationId` 字串（或任意未知值）取得 `coreAnimIndex`，未實作／未知一律回退 `0`。 */
export function resolveCoreAnimIndex(animationId: unknown): SanitizedIndex<CoreAnimFallbackReason> {
  const idx = typeof animationId === 'string' ? (ANIMATION_IDS as readonly string[]).indexOf(animationId) : -1;
  if (idx < 0) return { index: CORE_ANIM_FALLBACK_INDEX, fallback: { reason: 'unknown_animation_id', received: animationId } };
  const s = sanitizeCoreAnimIndex(idx);
  return s.fallback ? { index: s.index, fallback: { reason: s.fallback.reason, received: animationId } } : s;
}

/** `tailStateIndex` 數值消毒：`0..7` 原值，其餘回退 `0 (neutral)`。 */
export function sanitizeTailStateIndex(value: unknown): SanitizedIndex<IndexFallbackReason> {
  if (isIntegerIn(value, 0, TAIL_STATES.length - 1)) return { index: value, fallback: null };
  return { index: TAIL_STATE_FALLBACK_INDEX, fallback: { reason: indexFallbackReason(value), received: value } };
}

/** 由 `TailState` 字串（或任意未知值）取得 `tailStateIndex`，未知回退 `0`。 */
export function resolveTailStateIndex(tailState: unknown): SanitizedIndex<IndexFallbackReason> {
  const idx = typeof tailState === 'string' ? (TAIL_STATES as readonly string[]).indexOf(tailState) : -1;
  if (idx < 0) return { index: TAIL_STATE_FALLBACK_INDEX, fallback: { reason: 'unknown_value', received: tailState } };
  return { index: idx, fallback: null };
}

const LOCAL_MOTION_MAX = Math.max(...Object.values(LOCAL_MOTION_INDEX_MAP));

/** `localMotionIndex` 消毒：`0..10` 原值，未提供視為 `0`，其餘非法值回退 `0`。 */
export function sanitizeLocalMotionIndex(value: unknown): SanitizedIndex<IndexFallbackReason> {
  if (value === undefined) return { index: LOCAL_MOTION_FALLBACK_INDEX, fallback: null };
  if (isIntegerIn(value, 0, LOCAL_MOTION_MAX)) return { index: value, fallback: null };
  return { index: LOCAL_MOTION_FALLBACK_INDEX, fallback: { reason: indexFallbackReason(value), received: value } };
}

/** `sideWalkSpeed` 消毒：有限數字且 ≥0 用原值；負數歸 `0`；其餘（含未提供、非有限數字）為預設 `1`。 */
export function sanitizeSideWalkSpeed(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return SIDE_WALK_SPEED_DEFAULT;
  return value > 0 ? value : 0;
}

// ---------------------------------------------------------------------------
// Track 3 表情推導（§3.2）
// ---------------------------------------------------------------------------

const CORE_SLEEP = 3;
const CORE_EAT = 4;
const CORE_PET = 5;
/** `cat_loaf`（臥息）；#262 PR-B 起 `sanitizeCoreAnimIndex` 放行 6，下列規則直接生效。 */
const CORE_LOAF = 6;
/** `side_sleep`（側睡，躺平閉眼）；PO D-262-09：眼皮／嘴型比照 `3 (sleep)`。 */
const CORE_SIDE_SLEEP = 14;
/** 打盹閉眼但 `isSleeping` 仍為 false。 */
const CORE_NAP = CORE_ANIM_INDEX_MAP.nap;
const CORE_STRETCH = CORE_ANIM_INDEX_MAP.stretch;
const CORE_GROOM: readonly number[] = Object.values(GROOM_CORE_ANIM_INDEX);
/** 舔胸口與舔腿會露舌；洗臉不露。 */
const CORE_LICK: readonly number[] = [GROOM_CORE_ANIM_INDEX.chest, GROOM_CORE_ANIM_INDEX.leg];

/** Track 3 表情推導的額外訊號（#262；皆為渲染層可得之現有訊號，不新增 Game Core 契約）。 */
export interface ExpressionSignals {
  /** `viewModel.behavior.soundId === 'hiss'`。 */
  readonly hissing?: boolean;
  /** 入睡前／剛醒過場。 */
  readonly drowsyTransition?: boolean;
  /** 打哈欠請求（睡醒一次、臥息低頻）。 */
  readonly yawnRequested?: boolean;
}

export interface ExpressionIndices {
  readonly eyelidExprIndex: number;
  readonly mouthExprIndex: number;
}

/**
 * Track 3 眼皮／嘴型推導（§3.2，2026-12-03 Q2 定案：眼皮／嘴型**分軌獨立優先序**，各自由高至低取首次命中）。
 *
 * 眼皮 `eyelidExprIndex`：
 * 1. `isSleeping`、`coreAnimIndex === 3 (sleep)`、`14 (side_sleep)` 或 `21 (nap)` → `2 (sleep_closed)`
 * 2. `isHealthCritical` → `4 (sad_droopy)`
 * 3. `coreAnimIndex === 5 (pet)`、`22 (stretch)` 或 `23..25 (groom)` → `1 (happy_squint)`
 * 4. `drowsyTransition`（入睡前／剛醒過場）、`coreAnimIndex === 6 (cat_loaf)` → `5 (sleepy_half)`
 * 5. 其他 → `0 (neutral)`
 *
 * 連動規則（PO D-262-03）：嘴型判定為 `5 (yawn)` 時，眼皮一律 `1 (happy_squint)`，覆蓋下列眼皮優先序。
 *
 * 嘴型 `mouthExprIndex`：
 * 1. `isSleeping`、`coreAnimIndex === 3 (sleep)`、`14 (side_sleep)` 或 `21 (nap)` → `0 (smile)`
 * 2. `hissing`（`soundId === 'hiss'`）→ `4 (hiss_angry)`
 * 3. `coreAnimIndex === 4 (eat)` → `2 (eat_open)`（危急進食呈現「委屈眼＋張嘴吃」）
 * 4. `yawnRequested` → `5 (yawn)`
 * 5. `isHealthCritical` 或舔毛（`24`、`25`）→ `1 (blep_tongue)`
 * 6. 其他 → `0 (smile)`
 *
 * `3=angry_brow`／`3=grumpy_frown` 留待 Phase C，目前不產生。
 * `coreAnimIndex` 未消毒值會先經 `sanitizeCoreAnimIndex`（Phase C／非法值視同 `0 idle`）；
 * 臥息（`6 (cat_loaf)`）自 PR-B 起為放行值，消毒前後相同。
 */
export function deriveExpressionIndices(
  coreAnimIndex: number,
  isSleeping: boolean,
  isHealthCritical: boolean,
  signals: ExpressionSignals = {},
): ExpressionIndices {
  const core = sanitizeCoreAnimIndex(coreAnimIndex).index;
  const loaf = coreAnimIndex === CORE_LOAF;
  const sleeping = isSleeping === true || core === CORE_SLEEP || core === CORE_SIDE_SLEEP || core === CORE_NAP;
  const critical = isHealthCritical === true;
  const hissing = signals.hissing === true;
  const drowsy = signals.drowsyTransition === true;
  const yawning = signals.yawnRequested === true;
  const mouthExprIndex = deriveMouthExprIndex(core, sleeping, critical, hissing, yawning);
  // 打哈欠連動瞇眼（PO D-262-03）：嘴型判定為 yawn 時眼皮一律 happy_squint。
  const eyelidExprIndex =
    mouthExprIndex === MOUTH_EXPR_INDEX_MAP.yawn
      ? EYELID_EXPR_INDEX_MAP.happy_squint
      : deriveEyelidExprIndex(core, sleeping, critical, drowsy || loaf);
  return { eyelidExprIndex, mouthExprIndex };
}

function deriveEyelidExprIndex(core: number, sleeping: boolean, critical: boolean, drowsy: boolean): number {
  if (sleeping) return EYELID_EXPR_INDEX_MAP.sleep_closed;
  if (critical) return EYELID_EXPR_INDEX_MAP.sad_droopy;
  // 理毛用瞇眼：半閉眼在實際畫面像生氣。
  if (core === CORE_PET || core === CORE_STRETCH || CORE_GROOM.includes(core)) return EYELID_EXPR_INDEX_MAP.happy_squint;
  if (drowsy) return EYELID_EXPR_INDEX_MAP.sleepy_half;
  return EYELID_EXPR_INDEX_MAP.neutral;
}

function deriveMouthExprIndex(
  core: number,
  sleeping: boolean,
  critical: boolean,
  hissing: boolean,
  yawning: boolean,
): number {
  if (sleeping) return MOUTH_EXPR_INDEX_MAP.smile;
  if (hissing) return MOUTH_EXPR_INDEX_MAP.hiss_angry;
  if (core === CORE_EAT) return MOUTH_EXPR_INDEX_MAP.eat_open;
  if (yawning) return MOUTH_EXPR_INDEX_MAP.yawn;
  if (critical || CORE_LICK.includes(core)) return MOUTH_EXPR_INDEX_MAP.blep_tongue;
  return MOUTH_EXPR_INDEX_MAP.smile;
}

// ---------------------------------------------------------------------------
// 主映射
// ---------------------------------------------------------------------------

/** 單次安全讀取：來源非物件、或 accessor／proxy 拋錯時回 `undefined`，不向外拋出。 */
function safeRead(source: unknown, key: string): unknown {
  try {
    if (typeof source !== 'object' || source === null) return undefined;
    return (source as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

/**
 * `behavior.iconIds` 安全解析：合法陣列（`.length` 單次讀取不拋錯）原樣透傳同一參照；
 * 其餘一律回退凍結空陣列且隱藏氣泡。
 */
function resolveVisibleIcons(raw: unknown): { visibleIconIds: readonly IconId[]; showStatusBubble: boolean } {
  try {
    if (Array.isArray(raw)) {
      const len: unknown = raw.length;
      if (typeof len === 'number' && Number.isFinite(len)) {
        return { visibleIconIds: raw as readonly IconId[], showStatusBubble: len > 0 };
      }
    }
  } catch {
    // 落入安全回退
  }
  return { visibleIconIds: Object.freeze([]) as readonly IconId[], showStatusBubble: false };
}

/**
 * 唯讀將 `PetViewModel`（＋可選本地互動）映射為 `CatMainSM` 14 Input 與圖示透傳狀態。
 * 本函式不修改輸入、不讀時間、不使用亂數，相同輸入恆得相同輸出。
 */
export function mapViewModelToRiveInputs(viewModel: PetViewModel, local: LocalInteractionInput = {}): CatMainSMState {
  // D-03：每個物件／欄位至多讀取 1 次；任何 accessor 拋錯或結構異常皆確定性回退，不向外拋出。
  const behavior = safeRead(viewModel, 'behavior');
  const display = safeRead(viewModel, 'display');
  const animationId = safeRead(behavior, 'animationId');
  const tailState = safeRead(behavior, 'tailState');
  const rawIconIds = safeRead(behavior, 'iconIds');
  const rawSleeping = safeRead(display, 'isSleeping');
  const rawCritical = safeRead(display, 'isHealthCritical');
  const rawLookX = safeRead(local, 'lookX');
  const rawLookY = safeRead(local, 'lookY');
  const rawTurnDir = safeRead(local, 'turnDir');
  const rawPetTilt = safeRead(local, 'petTilt');
  const rawMotion = safeRead(local, 'localMotionIndex');
  const rawSideWalkSpeed = safeRead(local, 'sideWalkSpeed');
  const rawBlink = safeRead(local, 'blinkRequested');
  const rawDrowsy = safeRead(local, 'drowsyTransition');
  const rawYawn = safeRead(local, 'yawnRequested');
  const rawSound = safeRead(behavior, 'soundId');
  const rawBody = safeRead(safeRead(viewModel, 'appearance'), 'body');

  const resolved = resolveCoreAnimIndex(animationId);
  // 姿勢缺漏或不認得時沿用洗臉（`CORE_ANIM_INDEX_MAP.groom`）。
  const groomPose = safeRead(behavior, 'groomPose');
  const core =
    animationId === 'groom' && (groomPose === 'chest' || groomPose === 'leg')
      ? { index: GROOM_CORE_ANIM_INDEX[groomPose], fallback: null }
      : resolved;
  const tail = resolveTailStateIndex(tailState);
  const isSleeping = rawSleeping === true;
  const isHealthCritical = rawCritical === true;
  // 臥息以原始 animationId 判定，不受 Phase C 主軌回退影響（Codex R1 Blocking 1）。
  const exprCore = animationId === 'cat_loaf' ? CORE_LOAF : core.index;
  const expr = deriveExpressionIndices(exprCore, isSleeping, isHealthCritical, {
    hissing: rawSound === 'hiss',
    drowsyTransition: rawDrowsy === true,
    yawnRequested: rawYawn === true,
  });

  const lookX = clampUnit(rawLookX);
  const lookY = clampUnit(rawLookY);
  const motion = sanitizeLocalMotionIndex(rawMotion);
  const blinkRequested = rawBlink === true;
  const eyesClosed = isSleeping || core.index === CORE_NAP;
  const blinkTrigger = blinkRequested && !eyesClosed;

  const icons = resolveVisibleIcons(rawIconIds);
  const visibleIconIds = icons.visibleIconIds;

  return {
    coreAnimIndex: core.index,
    isSleeping,
    isHealthCritical,
    tailStateIndex: tail.index,
    eyelidExprIndex: expr.eyelidExprIndex,
    mouthExprIndex: expr.mouthExprIndex,
    blinkTrigger,
    lookX,
    lookY,
    turnDir: clampUnit(rawTurnDir),
    petTilt: clampUnit(rawPetTilt),
    localMotionIndex: motion.index,
    bodyShapeIndex: bodyShapeIndexOf(rawBody),
    sideWalkSpeed: sanitizeSideWalkSpeed(rawSideWalkSpeed),
    visibleIconIds,
    showStatusBubble: icons.showStatusBubble,
    eyeLookOffsetPx: { x: lookX * LOOK_X_MAX_PX, y: lookY * LOOK_Y_MAX_PX },
    diagnostics: {
      coreAnimFallback: core.fallback,
      tailStateFallback: tail.fallback,
      localMotionFallback: motion.fallback,
      blinkSuppressedBySleep: blinkRequested && eyesClosed,
    },
  };
}

/** 擷取純 14 Input（供 Rive runtime 逐一 set／fire）。 */
export function toCatMainSMInputs(state: CatMainSMInputs): CatMainSMInputs {
  return {
    coreAnimIndex: state.coreAnimIndex,
    isSleeping: state.isSleeping,
    isHealthCritical: state.isHealthCritical,
    tailStateIndex: state.tailStateIndex,
    eyelidExprIndex: state.eyelidExprIndex,
    mouthExprIndex: state.mouthExprIndex,
    blinkTrigger: state.blinkTrigger,
    lookX: state.lookX,
    lookY: state.lookY,
    turnDir: state.turnDir,
    petTilt: state.petTilt,
    localMotionIndex: state.localMotionIndex,
    bodyShapeIndex: state.bodyShapeIndex ?? 0,
    sideWalkSpeed: state.sideWalkSpeed ?? SIDE_WALK_SPEED_DEFAULT,
  };
}
