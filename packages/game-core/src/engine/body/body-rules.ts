/**
 * 體型規則純函式（SHINUAN-HOME-LIFE-01 §2）。
 *
 * 只處理熱量累計、消耗與等級；不改變需求、心情、健康、積分或外觀。所有函式皆不修改輸入。
 * Care Pause 期間不計入由呼叫端負責。
 */
import type {
  BodyLevel,
  BodyLevelChangedEvent,
  FoodCatalogItem,
  FoodCategory,
  FoodNutrition,
  PetBody,
  PetNeeds,
  PetState,
} from '@shinuan/contracts';
import { GeneticsError } from '../../domain/genetics-types';
import { deriveFeedingTraits } from '../bowl/feeding-traits';
import { createSeededRandom, nextRandom } from '../prng';
import { TIME_ENGINE_CONSTANTS } from '../time/constants';
import { BODY_CONSTANTS, createInitialBody, REFERENCE_KIBBLE_NUTRITION, SERVING_PROFILE } from './constants';

const { MS_PER_HOUR, VALUE_EPSILON } = TIME_ENGINE_CONSTANTS;
const C = BODY_CONSTANTS;

export function bodyOf(pet: Pick<PetState, 'body'>): PetBody {
  return pet.body ?? createInitialBody();
}

/** 由 `seed` 推導是否為易胖體質；使用獨立亂數序列，不寫入存檔。 */
export function deriveEasyGain(seed: string): boolean {
  // 加上後綴後必為非空字串，須先檢核原始 seed
  if (typeof seed !== 'string' || seed.length === 0) throw new GeneticsError('INVALID_SEED', 'seed must be a non-empty string.');
  return nextRandom(createSeededRandom(`${seed}:physique:v1`)) < C.EASY_GAIN_UPPER_BOUND;
}

/** 一份的大卡；所有商品使用同一算法。 */
export function servingKcal(
  category: FoodCategory,
  nutrition: Pick<FoodNutrition, 'crudeProteinPercent' | 'crudeFatPercent' | 'moisturePercent'>,
): number {
  if (category === 'water') return 0;
  const { grams, otherPercent } = SERVING_PROFILE[category];
  const { crudeProteinPercent: protein, crudeFatPercent: fat, moisturePercent: moisture } = nutrition;
  const carb = Math.max(0, 100 - protein - fat - moisture - otherPercent);
  const per100g = protein * C.KCAL_PER_PROTEIN_PERCENT + fat * C.KCAL_PER_FAT_PERCENT + carb * C.KCAL_PER_CARB_PERCENT;
  return (per100g * grams) / 100;
}

/** 標準體質每日需要的大卡。 */
export const STANDARD_DAILY_KCAL =
  (C.DAILY_HUNGER_USE / C.REFERENCE_SERVING_HUNGER) * servingKcal('kibble', REFERENCE_KIBBLE_NUTRITION);

/** 依目前等級與熱量決定等級；升降門檻不同，差距在容差內視為等於門檻。 */
export function bodyLevelFor(level: BodyLevel, fatKcal: number): BodyLevel {
  const reached = (threshold: number): boolean => fatKcal >= threshold - VALUE_EPSILON;
  if (reached(C.LEVEL_UP_AT[1]) || (level === 2 && reached(C.LEVEL_DOWN_BELOW[1]))) return 2;
  if (reached(C.LEVEL_UP_AT[0]) || (level >= 1 && reached(C.LEVEL_DOWN_BELOW[0]))) return 1;
  return 0;
}

function withFatKcal(pet: PetState, body: PetBody, fatKcal: number): PetState {
  const next = Math.min(C.FAT_KCAL_MAX, Math.max(0, fatKcal));
  return Object.freeze({ ...pet, body: Object.freeze({ ...body, fatKcal: next, level: bodyLevelFor(body.level, next) }) });
}

/** 吃下 `portion` 份的熱量；`portion` 為 0 或商品無熱量時原樣回傳。 */
export function addFoodKcal(pet: PetState, item: FoodCatalogItem, portion: number): PetState {
  const kcal = servingKcal(item.gameBalance.category, item.vendorInfo.nutrition) * portion;
  if (kcal <= 0) return pet;
  const factor = deriveFeedingTraits(pet.genetics.seed).appetite === 'high' ? C.HIGH_APPETITE_FACTOR : 1;
  const body = bodyOf(pet);
  return withFatKcal(pet, body, body.fatKcal + kcal * factor * C.FAT_KCAL_MULTIPLIER);
}

/** 吃碗裡一份的比例：實際增加的飽食 ÷ 商品標示的飽食效果。 */
export function eatenPortion(before: PetNeeds, after: PetNeeds, item: FoodCatalogItem): number {
  const labelled = item.gameBalance.gameEffect.hunger;
  return labelled > 0 ? Math.max(0, after.hunger - before.hunger) / labelled : 0;
}

/** 一次生效的陪玩；同一本地日期超過上限時原樣回傳。日期倒退時沿用原計次，不重新給額度。 */
export function applyPlay(pet: PetState, localDate: string): PetState {
  const body = bodyOf(pet);
  const isNewDay = body.playDate === null || localDate > body.playDate;
  const playCount = isNewDay ? 0 : body.playCount;
  if (playCount >= C.PLAY_MAX_PER_DAY) return pet;
  const counted: PetBody = { ...body, playDate: isNewDay ? localDate : body.playDate, playCount: playCount + 1 };
  return withFatKcal(pet, counted, body.fatKcal - STANDARD_DAILY_KCAL * C.PLAY_DAILY_RATIO * C.FAT_KCAL_MULTIPLIER);
}

/** 等級不同時的事件（至多 1 筆）。 */
export function bodyLevelEvents(before: PetState, after: PetState, timestamp: number): readonly BodyLevelChangedEvent[] {
  const from = bodyOf(before).level;
  const to = bodyOf(after).level;
  return from === to ? [] : [Object.freeze({ type: 'BodyLevelChanged' as const, timestamp, from, to })];
}

export interface BurnKcalResult {
  /** 沒有可消耗的熱量時為原物件。 */
  readonly pet: PetState;
  readonly events: readonly BodyLevelChangedEvent[];
}

/** 消耗 `[from, to]` 期間的熱量；降級事件的時間為實際降到門檻的時刻，不受分段方式影響。 */
export function burnKcal(pet: PetState, from: number, to: number): BurnKcalResult {
  const body = pet.body;
  if (body === undefined || body.fatKcal <= 0 || to <= from) return { pet, events: [] };
  const physique = deriveEasyGain(pet.genetics.seed) ? C.EASY_GAIN_DAILY_FACTOR : 1;
  const perMs = (STANDARD_DAILY_KCAL * physique * C.FAT_KCAL_MULTIPLIER) / (24 * MS_PER_HOUR);
  const next = withFatKcal(pet, body, body.fatKcal - perMs * (to - from));
  const level = bodyOf(next).level;
  const crossedAt =
    level < body.level ? from + (body.fatKcal - C.LEVEL_DOWN_BELOW[level === 0 ? 0 : 1]) / perMs : to;
  return { pet: next, events: bodyLevelEvents(pet, next, Math.min(to, Math.max(from, crossedAt))) };
}
