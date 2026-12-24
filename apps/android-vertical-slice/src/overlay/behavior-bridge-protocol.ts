/**
 * #325 PR-2c：懸浮窗行為橋接的訊息格式（純 TS，不 import react-native）。
 *
 * - Kotlin→JS：`BehaviorRequest`（JSON 字串）；JS→Kotlin：`BehaviorReply`（JSON 字串）。
 * - 依契約 §7.2、設計稿 §2.2；`rive`／`riveFollowUp` 依 D-263-61 P-5 E1、D-263-83。
 * - 解析規則：忽略未知欄位；必要欄位缺少或不合法一律拒絕。
 */
import type { GameEngine } from '@shinuan/game-core';
import type { MotionIntent, MotionPhase } from '@shinuan/motion-physics';
import type { TouchRegionId } from '@shinuan/motion-physics/orchestration';

export const BRIDGE_SCHEMA_VERSION = 1;

export type BridgeRequestReason = 'tick' | 'touch' | 'landed' | 'anim_end' | 'drag_end' | 'probe';

export type OverlayStimulus =
  | { readonly kind: 'touch'; readonly region: TouchRegionId }
  /** 保留不用：雙擊由 App 端依 `touch head` 判斷（D-263-61 P-4 B）。 */
  | { readonly kind: 'double_tap' }
  | { readonly kind: 'landed'; readonly dropHeightRatio: number };

export interface BehaviorRequest {
  readonly schemaVersion: typeof BRIDGE_SCHEMA_VERSION;
  /** 懸浮窗服務啟動識別。 */
  readonly sessionId: string;
  /** 從 1 起單調遞增。 */
  readonly seq: number;
  readonly nowMs: number;
  readonly timezoneOffsetMinutes: number;
  readonly reason: BridgeRequestReason;
  readonly stimuli: readonly OverlayStimulus[];
  readonly motion: { readonly phase: MotionPhase; readonly platformId: string | null };
  readonly affordances: { readonly canWalk: boolean; readonly canJump: boolean; readonly onPlatform: boolean };
}

/** 型別由 game-core 公開 API 推導，不新增 contracts 依賴（D-263-38）。 */
export type BridgeViewModel = ReturnType<GameEngine['getViewModel']>;
export type BridgeDecision = BridgeViewModel['behavior'];

/** App 算好的畫面數值，Kotlin 照寫，不自行推導。 */
export interface RiveValues {
  readonly coreAnimIndex: number;
  readonly localMotionIndex: number;
  readonly isSleeping: boolean;
  readonly tailStateIndex: number;
  readonly eyelidExprIndex: number;
  readonly mouthExprIndex: number;
}

export type BridgeClockState = 'ok' | 'rollback_frozen';

export interface BehaviorReply {
  readonly schemaVersion: typeof BRIDGE_SCHEMA_VERSION;
  readonly sessionId: string;
  readonly seq: number;
  /** `rollback_frozen`：手機時間大幅回退，貓的時間未推進，懸浮窗改用簡易模式（D-263-61 P-3 B）。 */
  readonly clockState: BridgeClockState;
  readonly decision: BridgeDecision;
  readonly isHealthCritical: boolean;
  readonly startedAt: number;
  /** `null`＝持續到條件改變（危急、睡眠、等待落地）。 */
  readonly endsAt: number | null;
  readonly changed: boolean;
  readonly motionIntent: MotionIntent['kind'];
  readonly rive: RiveValues;
  /** 只用於 `waking`：到 `atMs` 時改寫為 `rive`。 */
  readonly riveFollowUp?: { readonly atMs: number; readonly rive: RiveValues };
}

export type ParseRequestResult =
  | { readonly ok: true; readonly request: BehaviorRequest }
  | { readonly ok: false; readonly kind: 'INVALID_JSON' | 'UNSUPPORTED_VERSION' | 'INVALID_FIELD'; readonly detail: string };

const REASONS: Readonly<Record<BridgeRequestReason, true>> = {
  tick: true,
  touch: true,
  landed: true,
  anim_end: true,
  drag_end: true,
  probe: true,
};
const PHASES: Readonly<Record<MotionPhase, true>> = {
  grounded: true,
  walking: true,
  jump_prep: true,
  jump_air: true,
  landing_squash: true,
  falling: true,
  dragging: true,
};
const REGIONS: Readonly<Record<TouchRegionId, true>> = { head: true, back: true, tail: true };
/** 時區偏移上限，與 Game Core 相同；超出者傳入會拋例外。 */
const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isKeyOf = <K extends string>(table: Readonly<Record<K, true>>, v: unknown): v is K =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v);

function parseStimulus(v: unknown): OverlayStimulus | null {
  if (!isObject(v)) return null;
  switch (v['kind']) {
    case 'touch':
      return isKeyOf(REGIONS, v['region']) ? { kind: 'touch', region: v['region'] } : null;
    case 'double_tap':
      return { kind: 'double_tap' };
    case 'landed': {
      const ratio = v['dropHeightRatio'];
      return typeof ratio === 'number' && Number.isFinite(ratio) ? { kind: 'landed', dropHeightRatio: ratio } : null;
    }
    default:
      return null;
  }
}

export function parseRequest(json: string): ParseRequestResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, kind: 'INVALID_JSON', detail: 'JSON' };
  }
  const invalid = (detail: string): ParseRequestResult => ({ ok: false, kind: 'INVALID_FIELD', detail });
  if (!isObject(raw)) return invalid('root');
  if (raw['schemaVersion'] !== BRIDGE_SCHEMA_VERSION) {
    return raw['schemaVersion'] === undefined
      ? invalid('schemaVersion')
      : { ok: false, kind: 'UNSUPPORTED_VERSION', detail: 'schemaVersion' };
  }
  const { sessionId, seq, nowMs, timezoneOffsetMinutes: tz, reason, stimuli: rawStimuli, motion, affordances } = raw;
  if (typeof sessionId !== 'string' || sessionId === '') return invalid('sessionId');
  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 1) return invalid('seq');
  if (typeof nowMs !== 'number' || !Number.isSafeInteger(nowMs) || nowMs < 0) return invalid('nowMs');
  if (typeof tz !== 'number' || !Number.isInteger(tz) || Math.abs(tz) > MAX_ABS_TIMEZONE_OFFSET_MINUTES) {
    return invalid('timezoneOffsetMinutes');
  }
  if (!isKeyOf(REASONS, reason)) return invalid('reason');
  if (!Array.isArray(rawStimuli)) return invalid('stimuli');
  const stimuli: OverlayStimulus[] = [];
  for (const item of rawStimuli as readonly unknown[]) {
    const stimulus = parseStimulus(item);
    if (stimulus === null) return invalid('stimuli');
    stimuli.push(stimulus);
  }
  if (!isObject(motion) || !isKeyOf(PHASES, motion['phase'])) return invalid('motion.phase');
  const platformId = motion['platformId'];
  if (platformId !== null && typeof platformId !== 'string') return invalid('motion.platformId');
  if (!isObject(affordances)) return invalid('affordances');
  const { canWalk, canJump, onPlatform } = affordances;
  if (typeof canWalk !== 'boolean' || typeof canJump !== 'boolean' || typeof onPlatform !== 'boolean') return invalid('affordances');
  return {
    ok: true,
    request: {
      schemaVersion: BRIDGE_SCHEMA_VERSION,
      sessionId,
      seq,
      nowMs,
      timezoneOffsetMinutes: tz,
      reason,
      stimuli,
      motion: { phase: motion['phase'], platformId },
      affordances: { canWalk, canJump, onPlatform },
    },
  };
}

export function serializeReply(reply: BehaviorReply): string {
  return JSON.stringify(reply);
}
