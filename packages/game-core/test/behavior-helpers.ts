/**
 * S4-01 人格記憶／BehaviorEngine 測試共用 Fixture（SHINUAN-S4-01）。
 *
 * - `makeBehaviorPet`：以 S2-01 `makePet` 建立完整 `PetState`，可覆寫人格、小怪癖、已揭露小怪癖與記憶桶。
 * - `bucket`：建立 `DailyMemoryBucket`（Q1-A：`totalInteractions = pets + plays + feeds`）。
 * - `runBehavior`：以固定時區呼叫 `evaluateBehavior` 之便利包裝。
 * 時間一律以固定 UTC 時間戳注入，零主機時鐘依賴。
 */
import type { BasePersonality, DailyMemoryBucket, PetNeeds, PetState, QuirkId, RandomGenerator } from '@shinuan/contracts';
import { evaluateBehavior, type BehaviorEvaluation, type BehaviorRuntimeState, type BehaviorStimulus } from '../src/index';
import { localToUtcMs, makePet } from './time-helpers';

export const TZ_TAIPEI = 480;

/** 台北本地時間 2026-12-<day> <hour>:<minute>:<second>.<ms> ➔ UTC ms。 */
export function at(day: number, hour: number, minute = 0, second = 0, ms = 0): number {
  return localToUtcMs(TZ_TAIPEI, 2026, 12, day, hour, minute) + second * 1000 + ms;
}

export interface BehaviorPetOverrides {
  readonly lastSimulatedAt?: number;
  readonly needs?: Partial<PetNeeds>;
  readonly health?: number;
  readonly basePersonality?: Partial<BasePersonality>;
  readonly quirks?: readonly QuirkId[];
  readonly discoveredQuirks?: readonly QuirkId[];
  readonly dailyBuckets?: Readonly<Record<string, DailyMemoryBucket>>;
}

export function makeBehaviorPet(overrides: BehaviorPetOverrides = {}): PetState {
  const base = makePet({
    lastSimulatedAt: overrides.lastSimulatedAt ?? at(1, 8),
    needs: { hunger: 100, hydration: 100, mood: 100, ...overrides.needs },
    health: overrides.health ?? 100,
  });
  const pet: PetState = {
    ...base,
    basePersonality: Object.freeze({ ...base.basePersonality, ...overrides.basePersonality }),
    quirks: Object.freeze([...(overrides.quirks ?? [])]),
    memories: Object.freeze({ ...base.memories, dailyBuckets: Object.freeze({ ...(overrides.dailyBuckets ?? {}) }) }),
  };
  return Object.freeze(
    overrides.discoveredQuirks === undefined ? pet : { ...pet, discoveredQuirks: Object.freeze([...overrides.discoveredQuirks]) },
  );
}

/** `DailyMemoryBucket`：`feeds` 為 FeedPet 次數（Q1-A：`totalInteractions = pets + plays + feeds`）。 */
export function bucket(fields: { pets?: number; plays?: number; feeds?: number; wetFoods?: number; premiumFoods?: number }): DailyMemoryBucket {
  const pets = fields.pets ?? 0;
  const plays = fields.plays ?? 0;
  const feeds = fields.feeds ?? 0;
  return Object.freeze({
    pets,
    plays,
    wetFoods: fields.wetFoods ?? 0,
    premiumFoods: fields.premiumFoods ?? 0,
    totalInteractions: pets + plays + feeds,
  });
}

/** 固定回傳同一數值之 RNG（並計數）。 */
export function constantRng(value: number): RandomGenerator & { readonly calls: number } {
  let calls = 0;
  return {
    next() {
      calls += 1;
      return value;
    },
    get calls() {
      return calls;
    },
  };
}

export function runBehavior(
  state: BehaviorRuntimeState,
  pet: PetState,
  now: number,
  rng: RandomGenerator,
  stimuli: readonly BehaviorStimulus[] = [],
): BehaviorEvaluation {
  return evaluateBehavior({ state, pet, now, timezoneOffsetMinutes: TZ_TAIPEI, rng, stimuli });
}

/** 於 `t` 連續 `count` 次 Poke（每次間隔 `stepMs`）並逐次仲裁，回傳最後結果。 */
export function pokeTimes(
  state: BehaviorRuntimeState,
  pet: PetState,
  start: number,
  count: number,
  stepMs: number,
  rng: RandomGenerator,
): BehaviorEvaluation {
  let current = state;
  let result: BehaviorEvaluation | null = null;
  for (let i = 0; i < count; i += 1) {
    const t = start + i * stepMs;
    result = runBehavior(current, pet, t, rng, [{ type: 'PokePet', timestamp: t }]);
    current = result.state;
  }
  if (result === null) throw new Error('count must be >= 1');
  return result;
}
