/**
 * 貓碗與已揭露食性之唯讀呈現投影（PRD v2.1.35 §3.2、§5.2、§8.D）。
 */
import type {
  BowlKind,
  BowlFreshnessLevel,
  FoodCatalogItem,
  PetState,
  PetViewModelBowl,
  PetViewModelBowls,
  RevealedFeedingTraits,
} from '@shinuan/contracts';
import { TIME_ENGINE_CONSTANTS } from '../time/constants';
import { BOWL_FULL_EFFECT_FRESHNESS, BOWL_STALE_FRESHNESS, bowlFreshness } from './bowl-rules';
import { BOWL_CAPACITY } from './constants';
import { revealFeedingTraits } from './feeding-traits';

const { VALUE_EPSILON } = TIME_ENGINE_CONSTANTS;
/** 新鮮度低於此值即呈現 `dull`。 */
const BOWL_DULL_FRESHNESS = 50;

function freshnessLevel(freshness: number): BowlFreshnessLevel {
  if (freshness >= BOWL_FULL_EFFECT_FRESHNESS - VALUE_EPSILON) return 'fresh';
  return freshness >= BOWL_STALE_FRESHNESS - VALUE_EPSILON ? 'stale' : 'spoiled';
}

function projectBowl(pet: PetState, kind: BowlKind, items: readonly FoodCatalogItem[], now: number): PetViewModelBowl {
  const bowl = (kind === 'food' ? pet.foodBowl : pet.waterBowl) ?? null;
  if (bowl === null || bowl.servings <= 0) {
    return Object.freeze({ itemId: null, servings: 0, fill: 'empty', freshness: null });
  }
  const item = items.find((candidate) => candidate.itemId === bowl.itemId);
  if (item === undefined) throw new RangeError(`bowl item not found in catalog: ${bowl.itemId}.`);
  const freshness = bowlFreshness(bowl, item.gameBalance.category, now);
  return Object.freeze({
    itemId: bowl.itemId,
    servings: bowl.servings,
    fill: bowl.servings >= BOWL_CAPACITY[kind] ? 'full' : 'half',
    freshness: freshnessLevel(freshness),
    ...(freshness < BOWL_DULL_FRESHNESS - VALUE_EPSILON ? { dull: true } : {}),
  });
}

/**
 * 兩碗與已揭露食性。新鮮度時間：暫停中用 `pet.lastSimulatedAt`；
 * 否則用 `updatedAt`，且不早於 `pet.lastSimulatedAt`。
 */
export function projectFeedingView(
  pet: PetState,
  items: readonly FoodCatalogItem[],
  updatedAt: number,
): { readonly bowls: PetViewModelBowls; readonly revealedFeedingTraits: RevealedFeedingTraits } {
  const now = pet.isCarePaused ? pet.lastSimulatedAt : Math.max(updatedAt, pet.lastSimulatedAt);
  return Object.freeze({
    bowls: Object.freeze({ food: projectBowl(pet, 'food', items, now), water: projectBowl(pet, 'water', items, now) }),
    revealedFeedingTraits: revealFeedingTraits(pet.genetics.seed, pet.selfFeedingStats),
  });
}
