/**
 * L1 對照案例（fixture）執行器（#323；BEHAVIOR-LAYER-CONTRACT §6.3，layer = "L1"）。
 * 讀取 `tests/fixtures/behavior-layer/l1/*.json`，以 Game Core `evaluateBehavior` 逐步執行並回傳實測輸出。
 * 供對照測試與（人工核對後）產生預期值共用；僅在 TS 端執行。
 */
import { BEHAVIOR_STIMULUS_TYPES, createSeededRandom, evaluateBehavior, type BehaviorRuntimeState, type BehaviorStimulus } from '../../packages/game-core/src/index';
import type { RandomGenerator } from '../../packages/contracts/src/index';
import { makeBehaviorPet, type BehaviorPetOverrides } from '../../packages/game-core/test/behavior-helpers';

export interface L1FixtureStep {
  readonly atMs: number;
  readonly input: { readonly stimuli: readonly Record<string, unknown>[] };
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
    /** 完整 `BehaviorRuntimeState`（JSON 可表示；契約 §6.3）。 */
    readonly runtime: BehaviorRuntimeState;
  };
  readonly timezoneOffsetMinutes: number;
  readonly steps: readonly L1FixtureStep[];
}

/** 各刺激型別允許之額外欄位（`type`／`timestamp` 之外；`timestamp` 由 runner 以 `atMs` 注入）。 */
const STIMULUS_EXTRA_FIELDS: Readonly<Record<string, readonly string[]>> = {
  TriggerLanding: ['dropHeightRatio'],
  PokePet: [],
  FeedPet: ['itemId'],
  DrinkWater: ['itemId'],
  PlayWithPet: [],
  PetCat: [],
};

const PET_FIELDS = ['needs', 'health', 'basePersonality'] as const;

function buildStimulus(name: string, raw: Record<string, unknown>, atMs: number): BehaviorStimulus {
  const type = raw['type'];
  if (typeof type !== 'string' || !(BEHAVIOR_STIMULUS_TYPES as readonly string[]).includes(type)) {
    throw new Error(`[${name}] 未知 stimulus type：${String(type)}`);
  }
  const allowed = STIMULUS_EXTRA_FIELDS[type];
  if (allowed === undefined) throw new Error(`[${name}] stimulus type 無欄位定義：${type}`);
  for (const key of Object.keys(raw)) {
    if (key !== 'type' && !allowed.includes(key)) throw new Error(`[${name}] stimulus ${type} 不允許欄位：${key}`);
  }
  return { ...raw, timestamp: atMs } as BehaviorStimulus;
}

function buildPetOverrides(name: string, raw: Record<string, unknown>): BehaviorPetOverrides {
  for (const key of Object.keys(raw)) {
    if (!(PET_FIELDS as readonly string[]).includes(key)) throw new Error(`[${name}] pet 快照不允許欄位：${key}`);
  }
  return raw as BehaviorPetOverrides;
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
  const pet = makeBehaviorPet(buildPetOverrides(fx.name, fx.initial.pet));
  let state: BehaviorRuntimeState = fx.initial.runtime;
  return fx.steps.map((step) => {
    const stimuli = step.input.stimuli.map((x) => buildStimulus(fx.name, x, step.atMs));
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
