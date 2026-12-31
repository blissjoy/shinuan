/**
 * Game Core 行為決策 → 貓的畫面數值（懸浮窗放養、手機首頁與網頁首頁共用同一份；#325 PR-2c、#338）。
 * 平台端照寫，不自行推導；危急與睡眠只讀 `display` 的旗標。
 */
import { deriveExpressionIndices, mapViewModelToRiveInputs } from '@shinuan/cat-rive-bridge';
import { BEHAVIOR_CONSTANTS, isMoodHeartVisible, moodHeartSlot, type GameEngine } from '@shinuan/game-core';
import { mapBehaviorToIntent } from '@shinuan/motion-physics/orchestration';
import type { GameSession } from './game-session';

/** 型別由 game-core 公開 API 推導，不新增 contracts 依賴（D-263-38）。 */
export type BridgeViewModel = ReturnType<GameEngine['getViewModel']>;
export type BridgeDecision = BridgeViewModel['behavior'];
/** 貓要走去的地方。 */
export type BehaviorDestination = NonNullable<ReturnType<GameEngine['getLastDecision']>['destination']>;

/** App 算好的畫面數值，平台照寫，不自行推導。 */
export interface RiveValues {
  readonly coreAnimIndex: number;
  readonly localMotionIndex: number;
  readonly isSleeping: boolean;
  readonly tailStateIndex: number;
  readonly eyelidExprIndex: number;
  readonly mouthExprIndex: number;
}

/** `waking` 前段半瞇眼的長度，之後改為哈欠（D-263-83(2)）。 */
export const WAKING_DROWSY_MS = 800;

/** 組回覆所需的行為內容。 */
export interface BehaviorSnapshot {
  /** `destination` 只在走去某處時有值。 */
  readonly decision: BridgeDecision & { readonly destination?: BehaviorDestination };
  readonly display: Pick<BridgeViewModel['display'], 'isSleeping' | 'isHealthCritical'>;
  readonly startedAt: number;
  readonly endsAt: number | null;
  readonly motionIntent: ReturnType<typeof mapBehaviorToIntent>['kind'];
  /** 愛心圖示下一次可能出現或消失的時間，到時要重新詢問；沒有為 null。 */
  readonly iconChangesAt?: number | null;
}

/** 待機時疊加的心情愛心（PRD §8.B.1）；只加圖示，不改決策。 */
function readHeart(session: GameSession, now: number): { readonly visible: boolean; readonly changesAt: number | null } {
  const engine = session.getEngine();
  const { behavior } = engine.getViewModel();
  if (engine.getBehaviorState().activeCategory !== 'IDLE_AND_PATROL' || behavior.iconIds.length > 0) return { visible: false, changesAt: null };
  const { pet } = engine.getState();
  const visible = isMoodHeartVisible({ pet, category: 'IDLE_AND_PATROL', decision: behavior, now, timezoneOffsetMinutes: session.getTimezoneOffsetMinutes() });
  const { MOOD_HEART_SLOT_MS, MOOD_HEART_DURATION_MS } = BEHAVIOR_CONSTANTS;
  const slotStart = moodHeartSlot(now) * MOOD_HEART_SLOT_MS;
  return { visible, changesAt: slotStart + (visible ? MOOD_HEART_DURATION_MS : MOOD_HEART_SLOT_MS) };
}

/** 讀取 session 目前的決策；不推進時間。 */
export function readSnapshot(session: GameSession, now: number): BehaviorSnapshot {
  const engine = session.getEngine();
  const { behavior, display } = engine.getViewModel();
  const runtime = engine.getBehaviorState();
  const { locomotion, destination } = engine.getLastDecision();
  const heart = readHeart(session, now);
  return {
    decision: {
      animationId: behavior.animationId,
      tailState: behavior.tailState,
      iconIds: heart.visible ? ['heart'] : behavior.iconIds,
      soundId: behavior.soundId,
      durationMs: behavior.durationMs,
      ...(behavior.groomPose && { groomPose: behavior.groomPose }),
      ...(destination && { destination }),
    },
    display: { isSleeping: display.isSleeping, isHealthCritical: display.isHealthCritical },
    startedAt: runtime.activeStartedAt ?? now,
    endsAt: runtime.activeEndsAt,
    motionIntent: mapBehaviorToIntent({
      animationId: behavior.animationId,
      locomotion,
    }).kind,
    iconChangesAt: heart.changesAt,
  };
}

type ExpressionPhase = 'drowsy' | 'yawn' | null;

/** 放養採用的動作數值（#325 PR-2c）；`expression` 於危急時不套用。 */
const RIVE_OVERRIDES: Readonly<
  Partial<
    Record<
      BridgeDecision['animationId'],
      { readonly core: number; readonly local: number; readonly expression?: { readonly eyelid: number; readonly mouth: number } }
    >
  >
> = {
  run_chase: { core: 1, local: 1, expression: { eyelid: 1, mouth: 1 } },
  play_pose: { core: 7, local: 0, expression: { eyelid: 1, mouth: 1 } },
  belly_roll: { core: 0, local: 5, expression: { eyelid: 1, mouth: 0 } },
  yawn: { core: 6, local: 0 },
};

/** `drowsy` 可沿用的前一姿勢：站、坐、趴。 */
const DROWSY_CORES: readonly number[] = [0, 2, 6];

function riveValues(s: BehaviorSnapshot, phase: ExpressionPhase, previousCore: number): RiveValues {
  // 共用對照只讀 behavior 與 display 的旗標（`mapViewModelToRiveInputs`）。
  const base = mapViewModelToRiveInputs({ behavior: s.decision, display: s.display } as BridgeViewModel);
  const { animationId, soundId } = s.decision;
  const override = RIVE_OVERRIDES[animationId];
  const core =
    animationId === 'drowsy' ? (DROWSY_CORES.includes(previousCore) ? previousCore : 0) : (override?.core ?? base.coreAnimIndex);
  const { isSleeping, isHealthCritical } = s.display;
  const derived = deriveExpressionIndices(core, isSleeping, isHealthCritical, {
    hissing: soundId === 'hiss',
    drowsyTransition: phase === 'drowsy',
    yawnRequested: phase === 'yawn',
  });
  const fixed = isHealthCritical ? undefined : override?.expression;
  return {
    coreAnimIndex: core,
    localMotionIndex: override?.local ?? 0,
    isSleeping,
    tailStateIndex: base.tailStateIndex,
    eyelidExprIndex: fixed?.eyelid ?? derived.eyelidExprIndex,
    mouthExprIndex: fixed?.mouth ?? derived.mouthExprIndex,
  };
}

export interface ComposedRive {
  readonly rive: RiveValues;
  /** 只用於 `waking`：到 `atMs` 時改寫為 `rive`。 */
  readonly riveFollowUp?: { readonly atMs: number; readonly rive: RiveValues };
}

export function composeRive(s: BehaviorSnapshot, now: number, previousCore: number): ComposedRive {
  const { animationId } = s.decision;
  if (animationId === 'waking') {
    const atMs = s.startedAt + WAKING_DROWSY_MS;
    const yawning = riveValues(s, 'yawn', previousCore);
    if (now >= atMs) return { rive: yawning };
    return { rive: riveValues(s, 'drowsy', previousCore), riveFollowUp: { atMs, rive: yawning } };
  }
  const phase: ExpressionPhase = animationId === 'drowsy' ? 'drowsy' : animationId === 'yawn' ? 'yawn' : null;
  return { rive: riveValues(s, phase, previousCore) };
}
