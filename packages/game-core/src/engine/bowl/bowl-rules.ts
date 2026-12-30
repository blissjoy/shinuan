/**
 * 貓碗規則純函式（PRD §8.C.4 第 1～4 點；門檻與放入當下的規則見 SHINUAN-HOME-LIFE-01 §1）。
 *
 * 只計算單一時間點的結果：不推進時間、不讀寫庫存、不產生照顧紀錄；Care Pause 期間不吃喝與
 * `placedAt` 順延（第 6 點）由呼叫端負責。所有函式皆不修改輸入。
 */
import type {
  BowlKind,
  BowlState,
  FeedingTraitLevel,
  FoodCatalogItem,
  FoodCategory,
  FoodGameEffect,
  PetNeeds,
  PetState,
  SelfFeedingStats,
} from '@shinuan/contracts';
import { addFoodKcal, eatenPortion } from '../body/body-rules';
import { recordIntake } from '../litter/litter-rules';
import { TIME_ENGINE_CONSTANTS } from '../time/constants';
import { BOWL_CAPACITY, createInitialSelfFeedingStats } from './constants';
import { deriveFeedingTraits } from './feeding-traits';

const { MS_PER_HOUR, VALUE_EPSILON, HEALTH_MOOD_SAFE_FLOOR, TIME_EPSILON_MS } = TIME_ENGINE_CONSTANTS;

/** 新鮮度低於此值即不新鮮，貓不吃。 */
export const BOWL_STALE_FRESHNESS = 30;
/** 新鮮度達此值時，飽食與水分採完整效果。 */
export const BOWL_FULL_EFFECT_FRESHNESS = 70;
/** 自己吃喝時，每份的心情固定加值（所有商品相同）。 */
export const BOWL_MOOD_BONUS = 2;
/** 生病時，放入當下連續吃到此值。 */
export const BOWL_FILL_EAT_BELOW = 80;

const FRESH_HOURS: Readonly<Record<FoodCategory, number>> = Object.freeze({
  kibble: 30,
  wet_food: 8,
  treat: 30,
  water: 30,
});

export interface FeedingThresholds {
  /** 數值 `<=` 此值開始吃喝。 */
  readonly start: number;
  /** 數值 `>=` 此值停止。 */
  readonly stop: number;
}

const FEEDING_THRESHOLDS: Readonly<Record<FeedingTraitLevel, FeedingThresholds>> = Object.freeze({
  low: Object.freeze({ start: 60, stop: 80 }),
  normal: Object.freeze({ start: 70, stop: 85 }),
  high: Object.freeze({ start: 75, stop: 95 }),
});

export type BowlRejectionReason =
  | 'INVALID_ITEM_CATEGORY'
  | 'ITEM_NOT_AVAILABLE'
  | 'INSUFFICIENT_INVENTORY'
  | 'BOWL_ALREADY_FULL'
  | 'BOWL_ALREADY_EMPTY';

export interface BowlRejection<R extends BowlRejectionReason = BowlRejectionReason> {
  readonly ok: false;
  readonly reason: R;
}

export type FillBowlResolution =
  | { readonly ok: true; readonly bowl: BowlState; readonly consumesInventory: boolean }
  | BowlRejection<Exclude<BowlRejectionReason, 'BOWL_ALREADY_EMPTY'>>;

export type EmptyBowlResolution =
  | { readonly ok: true; readonly bowl: null }
  | BowlRejection<'BOWL_ALREADY_EMPTY'>;

/** `auto`：依開始門檻自己吃喝；`fill`：`FillBowl` 生效當下。 */
export type SettleBowlMode = 'auto' | 'fill';

/** 吃掉一份的紀錄。 */
export interface ServingRecord {
  readonly itemId: string;
  readonly freshness: number;
  readonly needsBefore: PetNeeds;
  readonly needsAfter: PetNeeds;
}

export interface SettleBowlResult {
  /** 沒吃時為原物件。 */
  readonly pet: PetState;
  readonly servings: readonly ServingRecord[];
}

// 門檻比較：差距在容差內視為等於門檻。
const atMost = (value: number, threshold: number): boolean => value <= threshold + VALUE_EPSILON;
const atLeast = (value: number, threshold: number): boolean => value >= threshold - VALUE_EPSILON;
const clampNeed = (value: number): number => Math.min(100, Math.max(0, value));

/** 各類別的保鮮時數。 */
export function freshHoursOf(category: FoodCategory): number {
  return FRESH_HOURS[category];
}

/** 新鮮度（0～100），不分日夜。 */
export function bowlFreshness(bowl: BowlState, category: FoodCategory, bowlNow: number): number {
  const elapsedRatio = (bowlNow - bowl.placedAt) / (freshHoursOf(category) * MS_PER_HOUR);
  return Math.min(100, 100 * Math.max(0, 1 - elapsedRatio));
}

/** 食性對應的開始／停止門檻。 */
export function feedingThresholds(level: FeedingTraitLevel): FeedingThresholds {
  return FEEDING_THRESHOLDS[level];
}

/** 生病：不在 `NORMAL`，或健康 `<= 40`。 */
export function isSick(pet: Pick<PetState, 'recoveryState' | 'health'>): boolean {
  return pet.recoveryState !== 'NORMAL' || atMost(pet.health, HEALTH_MOOD_SAFE_FLOOR);
}

/** 當下實際採用的食性：健康時取天生食性，生病時一律 `low`。 */
export function effectiveFeedingLevel(pet: PetState, bowlKind: BowlKind): FeedingTraitLevel {
  if (isSick(pet)) return 'low';
  const traits = deriveFeedingTraits(pet.genetics.seed);
  return bowlKind === 'food' ? traits.appetite : traits.thirst;
}

/** 套用自己吃喝一份的效果。不新鮮（`< 30`）者不得呼叫。 */
export function applyServing(needs: PetNeeds, gameEffect: FoodGameEffect, freshness: number): PetNeeds {
  if (!atLeast(freshness, BOWL_STALE_FRESHNESS)) {
    throw new RangeError(`applyServing requires freshness >= ${BOWL_STALE_FRESHNESS}, got ${freshness}.`);
  }
  const positiveFactor = atLeast(freshness, BOWL_FULL_EFFECT_FRESHNESS)
    ? 1
    : 0.5 + (freshness - BOWL_STALE_FRESHNESS) / 80;
  const scaled = (effect: number): number => (effect > 0 ? effect * positiveFactor : effect);
  return {
    hunger: clampNeed(needs.hunger + scaled(gameEffect.hunger)),
    hydration: clampNeed(needs.hydration + scaled(gameEffect.hydration)),
    mood: clampNeed(needs.mood + ((gameEffect.mood + BOWL_MOOD_BONUS) * freshness) / 100),
  };
}

/** 累計自己吃喝次數；與上次計次為同一時間點者不重複計（§3.2），計次時間隨存檔保留。 */
function countSelfFeeding(previous: SelfFeedingStats | undefined, bowlKind: BowlKind, at: number): SelfFeedingStats {
  const stats = previous ?? createInitialSelfFeedingStats();
  const lastAt = bowlKind === 'food' ? stats.lastMealAt : stats.lastDrinkAt;
  if (lastAt !== undefined && Math.abs(at - lastAt) <= TIME_EPSILON_MS) return stats;
  return Object.freeze(
    bowlKind === 'food'
      ? { ...stats, meals: stats.meals + 1, lastMealAt: at }
      : { ...stats, drinks: stats.drinks + 1, lastDrinkAt: at },
  );
}

/** 結算單一碗在 `bowlNow` 當下的吃喝。`item` 須為碗內商品。 */
export function settleBowl(
  pet: PetState,
  bowlKind: BowlKind,
  item: FoodCatalogItem,
  bowlNow: number,
  mode: SettleBowlMode,
): SettleBowlResult {
  const bowl = (bowlKind === 'food' ? pet.foodBowl : pet.waterBowl) ?? null;
  if (bowl === null) return { pet, servings: [] };
  if (bowl.itemId !== item.itemId) {
    throw new RangeError(`settleBowl item mismatch: bowl has ${bowl.itemId}, got ${item.itemId}.`);
  }
  const { category, gameEffect } = item.gameBalance;
  const freshness = bowlFreshness(bowl, category, bowlNow);
  if (!atLeast(freshness, BOWL_STALE_FRESHNESS)) return { pet, servings: [] };

  const needKey = bowlKind === 'food' ? 'hunger' : 'hydration';
  const { start, stop } = feedingThresholds(effectiveFeedingLevel(pet, bowlKind));
  const servings: ServingRecord[] = [];
  let needs = pet.needs;

  const eatOne = (): void => {
    const needsAfter = applyServing(needs, gameEffect, freshness);
    servings.push({ itemId: item.itemId, freshness, needsBefore: needs, needsAfter });
    needs = needsAfter;
  };
  const eatUntil = (target: number): void => {
    while (servings.length < bowl.servings && !atLeast(needs[needKey], target)) eatOne();
  };

  if (mode === 'fill' && isSick(pet)) eatUntil(BOWL_FILL_EAT_BELOW);
  else if (atMost(needs[needKey], start)) eatUntil(stop);
  if (servings.length === 0) return { pet, servings };

  const remaining = bowl.servings - servings.length;
  const nextBowl: BowlState | null = remaining > 0 ? { ...bowl, servings: remaining } : null;
  // 每份各自以套用上下限後的實際增加量計入如廁累計（PRD v2.1.41 §8.C.5）。
  const digested = servings.reduce((acc, s) => recordIntake(acc, s.needsBefore, s.needsAfter, bowlNow), pet);
  const fed =
    bowlKind === 'food'
      ? addFoodKcal(digested, item, servings.reduce((sum, s) => sum + eatenPortion(s.needsBefore, s.needsAfter, item), 0))
      : digested;
  return {
    pet: {
      ...fed,
      needs,
      ...(bowlKind === 'food' ? { foodBowl: nextBowl } : { waterBowl: nextBowl }),
      selfFeedingStats: countSelfFeeding(pet.selfFeedingStats, bowlKind, bowlNow),
    },
    servings,
  };
}

/** 判定 `FillBowl` 的結果（第 1 點情形表）；不含放入當下的吃喝。 */
export function resolveFill(
  bowlKind: BowlKind,
  bowl: BowlState | null,
  item: FoodCatalogItem,
  inventoryCount: number,
  bowlNow: number,
): FillBowlResolution {
  const { category, status } = item.gameBalance;
  const isFree = item.vendorInfo.productType === 'free';

  if ((category === 'water') !== (bowlKind === 'water')) return { ok: false, reason: 'INVALID_ITEM_CATEGORY' };
  if (status !== 'active' && (isFree || status !== 'discontinued')) return { ok: false, reason: 'ITEM_NOT_AVAILABLE' };
  const capacity = BOWL_CAPACITY[bowlKind];
  const freshness = bowl !== null && bowl.itemId === item.itemId ? bowlFreshness(bowl, category, bowlNow) : 0;
  const sameAndFresh = atLeast(freshness, BOWL_STALE_FRESHNESS);
  // 同商品已滿者先判定：不需要庫存，且仍視為當天已給（§8.C.3 第 5 點）。
  const fillHasNoEffect = isFree ? atLeast(freshness, BOWL_FULL_EFFECT_FRESHNESS) : sameAndFresh;
  if (bowl !== null && bowl.servings >= capacity && fillHasNoEffect) {
    return { ok: false, reason: 'BOWL_ALREADY_FULL' };
  }
  if (!isFree && !(inventoryCount >= 1)) return { ok: false, reason: 'INSUFFICIENT_INVENTORY' };

  const placeNew = (): FillBowlResolution => ({
    ok: true,
    bowl: { itemId: item.itemId, servings: isFree ? capacity : 1, placedAt: bowlNow },
    consumesInventory: !isFree,
  });

  if (bowl === null || !sameAndFresh || isFree) return placeNew();

  const servings = bowl.servings + 1;
  return {
    ok: true,
    // 等同 (舊 placedAt × 舊份數 + bowlNow × 1) / 新份數，改以差值計算避免大數相乘失去精度。
    bowl: { itemId: bowl.itemId, servings, placedAt: bowl.placedAt + (bowlNow - bowl.placedAt) / servings },
    consumesInventory: true,
  };
}

/** 判定 `EmptyBowl` 的結果。 */
export function emptyBowl(bowl: BowlState | null): EmptyBowlResolution {
  return bowl === null ? { ok: false, reason: 'BOWL_ALREADY_EMPTY' } : { ok: true, bowl: null };
}
