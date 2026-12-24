/**
 * Game Core 行為決策 → 貓的畫面數值（懸浮窗放養、手機首頁與網頁首頁共用同一份；#325 PR-2c、#338）。
 * 平台端照寫，不自行推導；危急與睡眠只讀 `display` 的旗標。
 */
import { deriveExpressionIndices, mapViewModelToRiveInputs } from '@shinuan/cat-rive-bridge';
import type { GameEngine } from '@shinuan/game-core';
import { mapBehaviorToIntent } from '@shinuan/motion-physics/orchestration';
import type { GameSession } from './game-session';

/** 型別由 game-core 公開 API 推導，不新增 contracts 依賴（D-263-38）。 */
export type BridgeViewModel = ReturnType<GameEngine['getViewModel']>;
export type BridgeDecision = BridgeViewModel['behavior'];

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
  readonly decision: BridgeDecision;
  readonly display: Pick<BridgeViewModel['display'], 'isSleeping' | 'isHealthCritical'>;
  readonly startedAt: number;
  readonly endsAt: number | null;
  readonly motionIntent: ReturnType<typeof mapBehaviorToIntent>['kind'];
}

/** 讀取 session 目前的決策；不推進時間。 */
export function readSnapshot(session: GameSession, now: number): BehaviorSnapshot {
  const engine = session.getEngine();
  const { behavior, display } = engine.getViewModel();
  const runtime = engine.getBehaviorState();
  return {
    decision: {
      animationId: behavior.animationId,
      tailState: behavior.tailState,
      iconIds: behavior.iconIds,
      soundId: behavior.soundId,
      durationMs: behavior.durationMs,
    },
    display: { isSleeping: display.isSleeping, isHealthCritical: display.isHealthCritical },
    startedAt: runtime.activeStartedAt ?? now,
    endsAt: runtime.activeEndsAt,
    motionIntent: mapBehaviorToIntent({
      animationId: behavior.animationId,
      locomotion: engine.getLastDecision().locomotion,
    }).kind,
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

