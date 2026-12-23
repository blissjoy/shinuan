/**
 * L1 對照案例（fixture）執行器（#323；BEHAVIOR-LAYER-CONTRACT §6.3，layer = "L1"）。
 * 讀取 `tests/fixtures/behavior-layer/l1/*.json`，以 Game Core `evaluateBehavior` 逐步執行並回傳實測輸出。
 * 供對照測試與（人工核對後）產生預期值共用；僅在 TS 端執行。
 */
import { createBehaviorRuntimeState, createSeededRandom, evaluateBehavior, type BehaviorStimulus } from '../../packages/game-core/src/index';
import type { RandomGenerator } from '../../packages/contracts/src/index';
import { makeBehaviorPet } from '../../packages/game-core/test/behavior-helpers';

export interface L1FixtureStep {
  readonly atMs: number;
  readonly input: { readonly stimuli: readonly { readonly type: string; readonly itemId?: string }[] };
  readonly expect: Record<string, unknown>;
}

export interface L1Fixture {
  readonly schemaVersion: 1;
  readonly layer: 'L1';
  readonly name: string;
  readonly seed: string;
  readonly constantsRef: 'behavior-constants@1';
  readonly initial: {
    readonly pet: { readonly needs?: Record<string, number>; readonly health?: number; readonly basePersonality?: Record<string, number> };
  };
  readonly timezoneOffsetMinutes: number;
  readonly steps: readonly L1FixtureStep[];
}

/** 執行單一案例，回傳每步實測之 `expect` 形狀。 */
export function runL1Fixture(fx: L1Fixture): Record<string, unknown>[] {
  const base = createSeededRandom(fx.seed);
  let draws = 0;
  const rng: RandomGenerator = {
    next: () => {
      draws += 1;
      return base.next();
    },
  } as RandomGenerator;
  const pet = makeBehaviorPet(fx.initial.pet as never);
  let state = createBehaviorRuntimeState();
  return fx.steps.map((step) => {
    const stimuli = step.input.stimuli.map((s) => ({ ...s, timestamp: step.atMs }) as unknown as BehaviorStimulus);
    const r = evaluateBehavior({ state, pet, now: step.atMs, timezoneOffsetMinutes: fx.timezoneOffsetMinutes, rng, stimuli });
    state = r.state;
    return {
      animationId: r.decision.animationId,
      tailState: r.decision.tailState,
      iconIds: [...r.decision.iconIds],
      soundId: r.decision.soundId,
      durationMs: r.decision.durationMs,
      priority: r.priority,
      changed: r.changed,
      negativeTriggered: r.negativeTriggered,
      endsAt: r.endsAt,
      rngDraws: draws,
    };
  });
}
