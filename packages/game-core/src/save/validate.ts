/**
 * `validateGameState`：存檔完整值域驗證（SHINUAN-S3-02；SPEC-03 設計 §3.1 第 1 點；PO 決策 S3-02 §4、§5 Q1-A／Q2-A／Q5-A）。
 *
 * - 純函式、零平台 API；不修改輸入、不補預設值（補齊屬 `migrateGameState`）。
 * - 欄位白名單：頂層、`pet`、`genetics`、`dailyLimits`、`accountMeta`、`activePendingLitter` 及其子結構僅接受
 *   `@shinuan/contracts` 定義之欄位；未知欄位一律拒絕（Fail-Closed）。
 * - 契約選填欄位（`discoveredQuirks`、`littersGeneratedToday`、`lastLitterGeneratedAt`、`activePendingLitter`、
 *   v2.1.35 之 `foodBowl`、`waterBowl`、`selfFeedingStats`、`careStreak`、`processedWidgetCommandIds`、v2.1.41 之 `litterBox`、Issue #421 之 `body` 及 genetics v2.1.30 增量）缺失視為合法；若存在則必須合法。
 * - `accountMeta` 依設計 §3.1 為必填，且活躍 `pet.id` 必須列於 `ownedPetIds`。
 * - Q5-A：不加 `recoveryState === 'CRITICAL' && recoveryBoostAccumulatedHours >= 2.0` 跨欄位拒絕，僅驗單欄位範圍 `[0, 2.0]`。
 * - Q2-A：`processedWidgetCommandIds` 缺失合法；若存在須為無重複非空字串陣列，原樣保留（不寫入、不改寫）。
 */
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  BREED_IDS,
  COAT_AUTOSOMAL_ALLELES,
  COAT_AUTOSOMAL_LOCI,
  COAT_LENGTH_PHENOTYPES,
  COLOR_PARAMS_DELTA_RANGE,
  CURRENT_SCHEMA_VERSION,
  FOOD_CATEGORIES,
  GENETICS_EASTER_EGG_IDS,
  GROWTH_STAGES,
  IRIS_PIGMENT_LEVELS,
  BODY_LEVELS,
  LITTER_KINDS,
  LITTER_SIZES,
  MVP_QUIRK_IDS,
  ORANGE_ALLELES,
  PET_GENDERS,
  RECOVERY_STATES,
  TRAIT_IDS,
  type GameState,
} from '@shinuan/contracts';
import { BOWL_CAPACITY, CARE_STREAK_REWARD_DAYS } from '../engine/bowl/constants';
import { BODY_CONSTANTS } from '../engine/body/constants';
import { LITTER_BOX_CONSTANTS } from '../engine/litter/constants';
import { NEED_MAX, NEED_MIN, TIME_ENGINE_CONSTANTS } from '../engine/time/constants';
import { TRAIT_REVEAL_DAYS } from '../engine/traits/constants';
import { isValidPetName, PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH } from '../engine/pet-name';
import { GameStateValidationError } from './errors';

const { HEALTH_MIN_FLOOR, HEALTH_MAX, RECOVERY_BOOST_MAX_HOURS } = TIME_ENGINE_CONSTANTS;
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const PERSONALITY_MIN = 0;
const PERSONALITY_MAX = 100;
const MAX_QUIRKS = 2;

type Obj = Record<string, unknown>;

// ---------------------------------------------------------------------------
// 欄位白名單（對齊 @shinuan/contracts）
// ---------------------------------------------------------------------------

const GAME_STATE_KEYS = Object.freeze([
  'schemaVersion',
  'gameCoreVersion',
  'pet',
  'dailyLimits',
  'accountMeta',
  'activePendingLitter',
  'processedWidgetCommandIds',
] as const);

const PET_STATE_KEYS = Object.freeze([
  'id',
  'name',
  'microchipId',
  'ageInDays',
  'growthStage',
  'genetics',
  'basePersonality',
  'quirks',
  'discoveredQuirks',
  'memories',
  'needs',
  'health',
  'recoveryState',
  'recoveryBoostAccumulatedHours',
  'lowMoodDuration',
  'isCarePaused',
  'coins',
  'inventory',
  'lastSimulatedAt',
  'foodBowl',
  'waterBowl',
  'selfFeedingStats',
  'homeDoor',
  'litterBox',
  'body',
  'traitDays',
] as const);

const BODY_KEYS = Object.freeze(['fatKcal', 'level', 'playDate', 'playCount'] as const);

const LITTER_BOX_KEYS = Object.freeze(['pee', 'poop', 'dirtySince', 'bladder', 'bowel', 'pending'] as const);
const PENDING_LITTER_KEYS = Object.freeze(['kind', 'dueAt'] as const);

const GENETICS_KEYS = Object.freeze([
  'seed',
  'prngAlgorithmVersion',
  'geneticsVersion',
  'rulesVersion',
  'fatherBreed',
  'motherBreed',
  'fatherPetId',
  'motherPetId',
  'gender',
  'coatGenotype',
  'coatLength',
  'noseColor',
  'pawPadColor',
  'easterEggs',
  'appearance',
] as const);

const COAT_GENOTYPE_KEYS = Object.freeze(['orange', ...COAT_AUTOSOMAL_LOCI, 'irisPigment'] as const);
const COLOR_PARAMS_KEYS = Object.freeze(['primaryHex', 'secondaryHex', 'lightnessDelta', 'saturationDelta'] as const);
const APPEARANCE_KEYS = Object.freeze([...APPEARANCE_LAYER_NAMES, 'colorParams'] as const);
const FEATURE_COLOR_KEYS = Object.freeze(['id', 'hex', 'secondaryHex'] as const);
const PERSONALITY_KEYS = Object.freeze(['affection', 'laziness', 'tsundere', 'curiosity'] as const);
const MEMORIES_KEYS = Object.freeze(['totalPets', 'totalPlays', 'foodCategoryCounts', 'dailyBuckets'] as const);
const MEMORY_BUCKET_KEYS = Object.freeze(['pets', 'plays', 'wetFoods', 'premiumFoods', 'totalInteractions'] as const);
const NEEDS_KEYS = Object.freeze(['hunger', 'hydration', 'mood'] as const);
const LOW_MOOD_KEYS = Object.freeze(['below40Hours', 'below20Hours'] as const);

const DAILY_LIMITS_KEYS = Object.freeze([
  'localDate',
  'lastClaimedLocalDate',
  'lastClaimedTimestamp',
  'lastActiveLocalDate',
  'claimedRewardIds',
  'exploredProductIds',
  'shopOpenedToday',
  'explorationCoinsEarned',
  'interactionCoinsEarned',
  'dailyHighHealthRewardClaimed',
  'littersGeneratedToday',
  'lastLitterGeneratedAt',
  'careStreak',
] as const);

const BOWL_KEYS = Object.freeze(['itemId', 'servings', 'placedAt'] as const);
const HOME_DOOR_KEYS = Object.freeze(['locked', 'lastCheckedSlot'] as const);
const SELF_FEEDING_KEYS = Object.freeze(['meals', 'drinks'] as const);
const SELF_FEEDING_TIME_KEYS = Object.freeze(['lastMealAt', 'lastDrinkAt'] as const);
const CARE_STREAK_KEYS = Object.freeze(['days', 'completedDate', 'bridgedDate', 'lastRewardAt', 'today'] as const);
const CARE_STREAK_TODAY_KEYS = Object.freeze(['localDate', 'fed', 'watered', 'interacted'] as const);

const ACCOUNT_META_KEYS = Object.freeze(['accountId', 'maxFreeOwnedPets', 'purchasedExtraPetSlots', 'ownedPetIds'] as const);
const LITTER_KEYS = Object.freeze(['litterSeed', 'litterSize', 'fatherParentId', 'motherParentId', 'kittens'] as const);
const KITTEN_KEYS = Object.freeze([
  'kittenId',
  'kittenIndex',
  'genetics',
  'basePersonality',
  'geneticsSummaryTags',
  'hasHiddenQuirks',
] as const);

// ---------------------------------------------------------------------------
// 基礎檢核工具
// ---------------------------------------------------------------------------

function fail(path: string, detail: string): never {
  throw new GameStateValidationError(path, detail);
}

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireObj(value: unknown, path: string): Obj {
  if (!isObj(value)) fail(path, 'must be a plain object');
  return value;
}

function requireKnownKeys(obj: Obj, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) fail(`${path}.${key}`, 'is not a recognised field');
  }
}

function has(obj: Obj, key: string): boolean {
  return Object.hasOwn(obj, key);
}

function requireFinite(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'must be a finite number');
  return value;
}

function requireRange(value: unknown, min: number, max: number, path: string): number {
  const n = requireFinite(value, path);
  if (n < min || n > max) fail(path, `must be within ${min}..${max}`);
  return n;
}

function requireNonNegative(value: unknown, path: string): number {
  const n = requireFinite(value, path);
  if (n < 0) fail(path, 'must be a non-negative number');
  return n;
}

function requireNonNegativeInteger(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) fail(path, 'must be a non-negative integer');
  return value;
}

function requireString(value: unknown, path: string): string {
  if (typeof value !== 'string') fail(path, 'must be a string');
  return value;
}

function requireNonEmptyString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) fail(path, 'must be a non-empty string');
  return value;
}

function requireNullableString(value: unknown, path: string): void {
  if (value !== null && typeof value !== 'string') fail(path, 'must be a string or null');
}

function requireNullableFinite(value: unknown, path: string): void {
  if (value !== null) requireFinite(value, path);
}

function requireBoolean(value: unknown, path: string): void {
  if (typeof value !== 'boolean') fail(path, 'must be a boolean');
}

function requireEnum(value: unknown, allowed: readonly unknown[], path: string): void {
  if (!allowed.includes(value)) fail(path, `must be one of ${allowed.join(', ')}`);
}

function requireLocalDate(value: unknown, path: string): void {
  if (typeof value !== 'string' || !LOCAL_DATE_PATTERN.test(value)) fail(path, 'must be a YYYY-MM-DD local date string');
}

function requireArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) fail(path, 'must be an array');
  return value;
}

function requireStringArray(value: unknown, path: string): readonly string[] {
  const arr = requireArray(value, path);
  arr.forEach((v, i) => requireString(v, `${path}[${i}]`));
  return arr as readonly string[];
}

function requireUniqueNonEmptyStringArray(value: unknown, path: string): readonly string[] {
  const arr = requireArray(value, path);
  arr.forEach((v, i) => requireNonEmptyString(v, `${path}[${i}]`));
  if (new Set(arr).size !== arr.length) fail(path, 'must not contain duplicate entries');
  return arr as readonly string[];
}

// ---------------------------------------------------------------------------
// 遺傳與外觀
// ---------------------------------------------------------------------------

function validateAppearance(value: unknown, path: string): void {
  const appearance = requireObj(value, path);
  requireKnownKeys(appearance, APPEARANCE_KEYS, path);
  for (const layer of APPEARANCE_LAYER_NAMES) {
    requireEnum(appearance[layer], APPEARANCE_LAYER_TRAITS[layer], `${path}.${layer}`);
  }
  const color = requireObj(appearance['colorParams'], `${path}.colorParams`);
  requireKnownKeys(color, COLOR_PARAMS_KEYS, `${path}.colorParams`);
  requireNonEmptyString(color['primaryHex'], `${path}.colorParams.primaryHex`);
  requireNullableString(color['secondaryHex'], `${path}.colorParams.secondaryHex`);
  requireRange(color['lightnessDelta'], COLOR_PARAMS_DELTA_RANGE.min, COLOR_PARAMS_DELTA_RANGE.max, `${path}.colorParams.lightnessDelta`);
  requireRange(color['saturationDelta'], COLOR_PARAMS_DELTA_RANGE.min, COLOR_PARAMS_DELTA_RANGE.max, `${path}.colorParams.saturationDelta`);
}

function validateAllelePair(value: unknown, allowed: readonly string[], path: string): void {
  const arr = requireArray(value, path);
  if (arr.length !== 2) fail(path, 'must be an allele pair of length 2');
  arr.forEach((allele, i) => requireEnum(allele, allowed, `${path}[${i}]`));
}

function validateCoatGenotype(value: unknown, path: string): void {
  const genotype = requireObj(value, path);
  requireKnownKeys(genotype, COAT_GENOTYPE_KEYS, path);
  const orange = requireArray(genotype['orange'], `${path}.orange`);
  if (orange.length !== 1 && orange.length !== 2) fail(`${path}.orange`, 'must contain 1 (XY) or 2 (XX/XXY) alleles');
  orange.forEach((allele, i) => requireEnum(allele, ORANGE_ALLELES, `${path}.orange[${i}]`));
  for (const locus of COAT_AUTOSOMAL_LOCI) {
    validateAllelePair(genotype[locus], COAT_AUTOSOMAL_ALLELES[locus], `${path}.${locus}`);
  }
  requireEnum(genotype['irisPigment'], IRIS_PIGMENT_LEVELS, `${path}.irisPigment`);
}

function validateFeatureColor(value: unknown, path: string): void {
  const color = requireObj(value, path);
  requireKnownKeys(color, FEATURE_COLOR_KEYS, path);
  requireNonEmptyString(color['id'], `${path}.id`);
  requireNonEmptyString(color['hex'], `${path}.hex`);
  if (has(color, 'secondaryHex') && color['secondaryHex'] !== undefined) {
    requireNullableString(color['secondaryHex'], `${path}.secondaryHex`);
  }
}

function validateGenetics(value: unknown, path: string): void {
  const genetics = requireObj(value, path);
  requireKnownKeys(genetics, GENETICS_KEYS, path);
  requireNonEmptyString(genetics['seed'], `${path}.seed`);
  requireNonEmptyString(genetics['prngAlgorithmVersion'], `${path}.prngAlgorithmVersion`);
  requireNonEmptyString(genetics['geneticsVersion'], `${path}.geneticsVersion`);
  requireNonEmptyString(genetics['rulesVersion'], `${path}.rulesVersion`);
  requireEnum(genetics['fatherBreed'], BREED_IDS, `${path}.fatherBreed`);
  requireEnum(genetics['motherBreed'], BREED_IDS, `${path}.motherBreed`);
  if (!has(genetics, 'fatherPetId')) fail(`${path}.fatherPetId`, 'is required');
  requireNullableString(genetics['fatherPetId'], `${path}.fatherPetId`);
  if (!has(genetics, 'motherPetId')) fail(`${path}.motherPetId`, 'is required');
  requireNullableString(genetics['motherPetId'], `${path}.motherPetId`);
  if (genetics['gender'] !== undefined) requireEnum(genetics['gender'], PET_GENDERS, `${path}.gender`);
  if (genetics['coatGenotype'] !== undefined) validateCoatGenotype(genetics['coatGenotype'], `${path}.coatGenotype`);
  if (genetics['coatLength'] !== undefined) requireEnum(genetics['coatLength'], COAT_LENGTH_PHENOTYPES, `${path}.coatLength`);
  if (genetics['noseColor'] !== undefined) validateFeatureColor(genetics['noseColor'], `${path}.noseColor`);
  if (genetics['pawPadColor'] !== undefined) validateFeatureColor(genetics['pawPadColor'], `${path}.pawPadColor`);
  if (genetics['easterEggs'] !== undefined) {
    const eggs = requireArray(genetics['easterEggs'], `${path}.easterEggs`);
    eggs.forEach((egg, i) => requireEnum(egg, GENETICS_EASTER_EGG_IDS, `${path}.easterEggs[${i}]`));
  }
  validateAppearance(genetics['appearance'], `${path}.appearance`);
}

function validatePersonality(value: unknown, path: string): void {
  const personality = requireObj(value, path);
  requireKnownKeys(personality, PERSONALITY_KEYS, path);
  for (const key of PERSONALITY_KEYS) requireRange(personality[key], PERSONALITY_MIN, PERSONALITY_MAX, `${path}.${key}`);
}

function validateQuirkIds(value: unknown, path: string): readonly unknown[] {
  const arr = requireArray(value, path);
  arr.forEach((id, i) => requireEnum(id, MVP_QUIRK_IDS, `${path}[${i}]`));
  return arr;
}

// ---------------------------------------------------------------------------
// PetState
// ---------------------------------------------------------------------------

function validateMemories(value: unknown, path: string): void {
  const memories = requireObj(value, path);
  requireKnownKeys(memories, MEMORIES_KEYS, path);
  requireNonNegativeInteger(memories['totalPets'], `${path}.totalPets`);
  requireNonNegativeInteger(memories['totalPlays'], `${path}.totalPlays`);
  const counts = requireObj(memories['foodCategoryCounts'], `${path}.foodCategoryCounts`);
  for (const key of Object.keys(counts)) {
    requireEnum(key, FOOD_CATEGORIES, `${path}.foodCategoryCounts.${key}`);
    requireNonNegativeInteger(counts[key], `${path}.foodCategoryCounts.${key}`);
  }
  const buckets = requireObj(memories['dailyBuckets'], `${path}.dailyBuckets`);
  for (const date of Object.keys(buckets)) {
    const bucketPath = `${path}.dailyBuckets.${date}`;
    requireLocalDate(date, bucketPath);
    const bucket = requireObj(buckets[date], bucketPath);
    requireKnownKeys(bucket, MEMORY_BUCKET_KEYS, bucketPath);
    for (const key of MEMORY_BUCKET_KEYS) requireNonNegativeInteger(bucket[key], `${bucketPath}.${key}`);
  }
}

function validateInventory(value: unknown, path: string): void {
  const inventory = requireObj(value, path);
  for (const itemId of Object.keys(inventory)) {
    if (itemId.length === 0) fail(path, 'must not contain an empty itemId key');
    requireNonNegativeInteger(inventory[itemId], `${path}.${itemId}`);
  }
}

/** 空碗為 `null`；有內容時份數必須為 `1..容量` 之整數（商品類別需目錄，不在此檢核）。 */
function validateBowl(value: unknown, capacity: number, path: string): void {
  if (value === null) return;
  const bowl = requireObj(value, path);
  requireKnownKeys(bowl, BOWL_KEYS, path);
  requireNonEmptyString(bowl['itemId'], `${path}.itemId`);
  const servings = requireNonNegativeInteger(bowl['servings'], `${path}.servings`);
  if (servings < 1 || servings > capacity) fail(`${path}.servings`, `must be an integer within 1..${capacity}`);
  requireFinite(bowl['placedAt'], `${path}.placedAt`);
}

function validateSelfFeedingStats(value: unknown, path: string): void {
  const stats = requireObj(value, path);
  requireKnownKeys(stats, [...SELF_FEEDING_KEYS, ...SELF_FEEDING_TIME_KEYS], path);
  for (const key of SELF_FEEDING_KEYS) requireNonNegativeInteger(stats[key], `${path}.${key}`);
  for (const key of SELF_FEEDING_TIME_KEYS) if (stats[key] !== undefined) requireFinite(stats[key], `${path}.${key}`);
}

function validatePetState(value: unknown, path: string): Obj {
  const pet = requireObj(value, path);
  requireKnownKeys(pet, PET_STATE_KEYS, path);
  requireNonEmptyString(pet['id'], `${path}.id`);
  requireString(pet['name'], `${path}.name`);
  if (!isValidPetName(pet['name'])) {
    fail(`${path}.name`, `must be a pet name of ${PET_NAME_MIN_LENGTH}..${PET_NAME_MAX_LENGTH} code points without control characters, bidi controls, leading/trailing whitespace or only invisible characters`);
  }
  if (!has(pet, 'microchipId')) fail(`${path}.microchipId`, 'is required');
  requireNullableString(pet['microchipId'], `${path}.microchipId`);
  requireNonNegativeInteger(pet['ageInDays'], `${path}.ageInDays`);
  requireEnum(pet['growthStage'], GROWTH_STAGES, `${path}.growthStage`);
  validateGenetics(pet['genetics'], `${path}.genetics`);
  validatePersonality(pet['basePersonality'], `${path}.basePersonality`);
  const quirks = validateQuirkIds(pet['quirks'], `${path}.quirks`);
  if (quirks.length > MAX_QUIRKS) fail(`${path}.quirks`, `must contain at most ${MAX_QUIRKS} entries`);
  if (pet['discoveredQuirks'] !== undefined) validateQuirkIds(pet['discoveredQuirks'], `${path}.discoveredQuirks`);
  validateMemories(pet['memories'], `${path}.memories`);
  const needs = requireObj(pet['needs'], `${path}.needs`);
  requireKnownKeys(needs, NEEDS_KEYS, `${path}.needs`);
  for (const key of NEEDS_KEYS) requireRange(needs[key], NEED_MIN, NEED_MAX, `${path}.needs.${key}`);
  requireRange(pet['health'], HEALTH_MIN_FLOOR, HEALTH_MAX, `${path}.health`);
  requireEnum(pet['recoveryState'], RECOVERY_STATES, `${path}.recoveryState`);
  requireRange(pet['recoveryBoostAccumulatedHours'], 0, RECOVERY_BOOST_MAX_HOURS, `${path}.recoveryBoostAccumulatedHours`);
  const lowMood = requireObj(pet['lowMoodDuration'], `${path}.lowMoodDuration`);
  requireKnownKeys(lowMood, LOW_MOOD_KEYS, `${path}.lowMoodDuration`);
  for (const key of LOW_MOOD_KEYS) requireNonNegative(lowMood[key], `${path}.lowMoodDuration.${key}`);
  requireBoolean(pet['isCarePaused'], `${path}.isCarePaused`);
  requireNonNegative(pet['coins'], `${path}.coins`);
  validateInventory(pet['inventory'], `${path}.inventory`);
  requireFinite(pet['lastSimulatedAt'], `${path}.lastSimulatedAt`);
  if (pet['foodBowl'] !== undefined) validateBowl(pet['foodBowl'], BOWL_CAPACITY.food, `${path}.foodBowl`);
  if (pet['waterBowl'] !== undefined) validateBowl(pet['waterBowl'], BOWL_CAPACITY.water, `${path}.waterBowl`);
  if (pet['selfFeedingStats'] !== undefined) validateSelfFeedingStats(pet['selfFeedingStats'], `${path}.selfFeedingStats`);
  if (pet['homeDoor'] !== undefined) validateHomeDoor(pet['homeDoor'], `${path}.homeDoor`);
  if (pet['litterBox'] !== undefined) validateLitterBox(pet['litterBox'], `${path}.litterBox`);
  if (pet['body'] !== undefined) validateBody(pet['body'], `${path}.body`);
  if (pet['traitDays'] !== undefined) validateTraitDays(pet['traitDays'], `${path}.traitDays`);
  return pet;
}

// ---------------------------------------------------------------------------
// DailyLimits、AccountMeta、AdoptionLitter
// ---------------------------------------------------------------------------

/** 特徵發掘紀錄（PRD v2.1.42 §3.3）。 */
function validateTraitDays(value: unknown, path: string): void {
  const traitDays = requireObj(value, path);
  requireKnownKeys(traitDays, TRAIT_IDS, path);
  for (const trait of TRAIT_IDS) {
    if (traitDays[trait] === undefined) continue;
    const dates = requireUniqueNonEmptyStringArray(traitDays[trait], `${path}.${trait}`);
    dates.forEach((date, i) => requireLocalDate(date, `${path}.${trait}[${i}]`));
    if (dates.length > TRAIT_REVEAL_DAYS) fail(`${path}.${trait}`, `must have at most ${TRAIT_REVEAL_DAYS} entries`);
  }
}

/** 貓砂盆（PRD v2.1.41 §8.C.5）；與「一窩幼貓」的 `validateAdoptionLitter` 無關。 */
function validateLitterBox(value: unknown, path: string): void {
  const { MAX_COUNT, MAX_PENDING, PEE_THRESHOLD, POOP_THRESHOLD } = LITTER_BOX_CONSTANTS;
  const box = requireObj(value, path);
  requireKnownKeys(box, LITTER_BOX_KEYS, path);
  const pee = requireNonNegativeInteger(box['pee'], `${path}.pee`);
  const poop = requireNonNegativeInteger(box['poop'], `${path}.poop`);
  if (pee > MAX_COUNT) fail(`${path}.pee`, `must be an integer within 0..${MAX_COUNT}`);
  if (poop > MAX_COUNT) fail(`${path}.poop`, `must be an integer within 0..${MAX_COUNT}`);
  if (box['dirtySince'] !== null) requireNonNegative(box['dirtySince'], `${path}.dirtySince`);
  if ((pee + poop === 0) !== (box['dirtySince'] === null)) {
    fail(`${path}.dirtySince`, 'must be null exactly when the litter box is clean');
  }
  if (requireNonNegative(box['bladder'], `${path}.bladder`) >= PEE_THRESHOLD) fail(`${path}.bladder`, `must be less than ${PEE_THRESHOLD}`);
  if (requireNonNegative(box['bowel'], `${path}.bowel`) >= POOP_THRESHOLD) fail(`${path}.bowel`, `must be less than ${POOP_THRESHOLD}`);
  const pending = requireArray(box['pending'], `${path}.pending`);
  if (pending.length > MAX_PENDING) fail(`${path}.pending`, `must have at most ${MAX_PENDING} entries`);
  pending.forEach((item, i) => {
    const entry = requireObj(item, `${path}.pending[${i}]`);
    requireKnownKeys(entry, PENDING_LITTER_KEYS, `${path}.pending[${i}]`);
    requireEnum(entry['kind'], LITTER_KINDS, `${path}.pending[${i}].kind`);
    requireNonNegative(entry['dueAt'], `${path}.pending[${i}].dueAt`);
  });
}

/** 體型（SHINUAN-HOME-LIFE-01 §2）。 */
function validateBody(value: unknown, path: string): void {
  const { FAT_KCAL_MAX, PLAY_MAX_PER_DAY } = BODY_CONSTANTS;
  const body = requireObj(value, path);
  requireKnownKeys(body, BODY_KEYS, path);
  if (requireNonNegative(body['fatKcal'], `${path}.fatKcal`) > FAT_KCAL_MAX) fail(`${path}.fatKcal`, `must be within 0..${FAT_KCAL_MAX}`);
  if (!(BODY_LEVELS as readonly unknown[]).includes(body['level'])) fail(`${path}.level`, `must be one of ${BODY_LEVELS.join(', ')}`);
  const playCount = requireNonNegativeInteger(body['playCount'], `${path}.playCount`);
  if (playCount > PLAY_MAX_PER_DAY) fail(`${path}.playCount`, `must be an integer within 0..${PLAY_MAX_PER_DAY}`);
  if (body['playDate'] !== null) requireLocalDate(body['playDate'], `${path}.playDate`);
  else if (playCount !== 0) fail(`${path}.playDate`, 'must not be null when playCount is greater than 0');
}

function validateHomeDoor(value: unknown, path: string): void {
  const door = requireObj(value, path);
  requireKnownKeys(door, HOME_DOOR_KEYS, path);
  requireBoolean(door['locked'], `${path}.locked`);
  if (door['lastCheckedSlot'] !== null && !Number.isSafeInteger(door['lastCheckedSlot'])) {
    fail(`${path}.lastCheckedSlot`, 'must be null or a safe integer');
  }
}

function validateCareStreak(value: unknown, path: string): void {
  const streak = requireObj(value, path);
  requireKnownKeys(streak, CARE_STREAK_KEYS, path);
  const days = requireNonNegativeInteger(streak['days'], `${path}.days`);
  if (days >= CARE_STREAK_REWARD_DAYS) fail(`${path}.days`, `must be an integer within 0..${CARE_STREAK_REWARD_DAYS - 1}`);
  if (streak['completedDate'] !== null) requireLocalDate(streak['completedDate'], `${path}.completedDate`);
  if (streak['bridgedDate'] !== null) requireLocalDate(streak['bridgedDate'], `${path}.bridgedDate`);
  requireNullableFinite(streak['lastRewardAt'], `${path}.lastRewardAt`);
  if (streak['today'] === null) return;
  const today = requireObj(streak['today'], `${path}.today`);
  requireKnownKeys(today, CARE_STREAK_TODAY_KEYS, `${path}.today`);
  requireLocalDate(today['localDate'], `${path}.today.localDate`);
  for (const key of ['fed', 'watered', 'interacted'] as const) requireBoolean(today[key], `${path}.today.${key}`);
}

function validateDailyLimits(value: unknown, path: string): void {
  const limits = requireObj(value, path);
  requireKnownKeys(limits, DAILY_LIMITS_KEYS, path);
  requireLocalDate(limits['localDate'], `${path}.localDate`);
  if (limits['lastClaimedLocalDate'] !== null) requireLocalDate(limits['lastClaimedLocalDate'], `${path}.lastClaimedLocalDate`);
  requireNullableFinite(limits['lastClaimedTimestamp'], `${path}.lastClaimedTimestamp`);
  requireLocalDate(limits['lastActiveLocalDate'], `${path}.lastActiveLocalDate`);
  requireStringArray(limits['claimedRewardIds'], `${path}.claimedRewardIds`);
  requireStringArray(limits['exploredProductIds'], `${path}.exploredProductIds`);
  requireBoolean(limits['shopOpenedToday'], `${path}.shopOpenedToday`);
  requireNonNegative(limits['explorationCoinsEarned'], `${path}.explorationCoinsEarned`);
  requireNonNegative(limits['interactionCoinsEarned'], `${path}.interactionCoinsEarned`);
  requireBoolean(limits['dailyHighHealthRewardClaimed'], `${path}.dailyHighHealthRewardClaimed`);
  if (limits['littersGeneratedToday'] !== undefined) {
    requireNonNegativeInteger(limits['littersGeneratedToday'], `${path}.littersGeneratedToday`);
  }
  if (limits['lastLitterGeneratedAt'] !== undefined) {
    requireNullableFinite(limits['lastLitterGeneratedAt'], `${path}.lastLitterGeneratedAt`);
  }
  if (limits['careStreak'] !== undefined) validateCareStreak(limits['careStreak'], `${path}.careStreak`);
}

function validateAccountMeta(value: unknown, path: string, petId: string): void {
  const meta = requireObj(value, path);
  requireKnownKeys(meta, ACCOUNT_META_KEYS, path);
  requireNonEmptyString(meta['accountId'], `${path}.accountId`);
  const maxFree = requireNonNegativeInteger(meta['maxFreeOwnedPets'], `${path}.maxFreeOwnedPets`);
  if (maxFree < 1) fail(`${path}.maxFreeOwnedPets`, 'must be an integer >= 1');
  requireNonNegativeInteger(meta['purchasedExtraPetSlots'], `${path}.purchasedExtraPetSlots`);
  const owned = requireUniqueNonEmptyStringArray(meta['ownedPetIds'], `${path}.ownedPetIds`);
  if (!owned.includes(petId)) fail(`${path}.ownedPetIds`, 'must include the active pet.id');
}

function validateAdoptionLitter(value: unknown, path: string): void {
  const litter = requireObj(value, path);
  requireKnownKeys(litter, LITTER_KEYS, path);
  requireNonEmptyString(litter['litterSeed'], `${path}.litterSeed`);
  requireEnum(litter['litterSize'], LITTER_SIZES, `${path}.litterSize`);
  requireNonEmptyString(litter['fatherParentId'], `${path}.fatherParentId`);
  requireNonEmptyString(litter['motherParentId'], `${path}.motherParentId`);
  const kittens = requireArray(litter['kittens'], `${path}.kittens`);
  if (kittens.length !== litter['litterSize']) fail(`${path}.kittens`, 'length must equal litterSize');
  const ids = new Set<string>();
  kittens.forEach((raw, i) => {
    const kittenPath = `${path}.kittens[${i}]`;
    const kitten = requireObj(raw, kittenPath);
    requireKnownKeys(kitten, KITTEN_KEYS, kittenPath);
    ids.add(requireNonEmptyString(kitten['kittenId'], `${kittenPath}.kittenId`));
    const index = requireNonNegativeInteger(kitten['kittenIndex'], `${kittenPath}.kittenIndex`);
    if (index >= kittens.length) fail(`${kittenPath}.kittenIndex`, 'must be less than litterSize');
    validateGenetics(kitten['genetics'], `${kittenPath}.genetics`);
    validatePersonality(kitten['basePersonality'], `${kittenPath}.basePersonality`);
    requireStringArray(kitten['geneticsSummaryTags'], `${kittenPath}.geneticsSummaryTags`);
    requireBoolean(kitten['hasHiddenQuirks'], `${kittenPath}.hasHiddenQuirks`);
  });
  if (ids.size !== kittens.length) fail(`${path}.kittens`, 'kittenId must be unique within the litter');
}

// ---------------------------------------------------------------------------
// 對外 API
// ---------------------------------------------------------------------------

/**
 * 驗證任意輸入為合法 `schemaVersion 2` 存檔；通過時原樣回傳（同一參考，不複製、不補值），失敗拋 `GameStateValidationError`。
 */
export function validateGameState(raw: unknown): GameState {
  const state = requireObj(raw, 'root');
  requireKnownKeys(state, GAME_STATE_KEYS, 'root');
  if (state['schemaVersion'] !== CURRENT_SCHEMA_VERSION) fail('root.schemaVersion', `must be ${CURRENT_SCHEMA_VERSION}`);
  requireString(state['gameCoreVersion'], 'root.gameCoreVersion');
  const pet = validatePetState(state['pet'], 'pet');
  validateDailyLimits(state['dailyLimits'], 'dailyLimits');
  if (state['accountMeta'] === undefined) fail('accountMeta', 'is required');
  validateAccountMeta(state['accountMeta'], 'accountMeta', pet['id'] as string);
  const litter = state['activePendingLitter'];
  if (litter !== undefined && litter !== null) validateAdoptionLitter(litter, 'activePendingLitter');
  if (state['processedWidgetCommandIds'] !== undefined) {
    requireUniqueNonEmptyStringArray(state['processedWidgetCommandIds'], 'processedWidgetCommandIds');
  }
  return state as unknown as GameState;
}

/** 布林版驗證（不拋錯）。 */
export function isValidGameState(raw: unknown): raw is GameState {
  try {
    validateGameState(raw);
    return true;
  } catch (error) {
    if (error instanceof GameStateValidationError) return false;
    throw error;
  }
}
