/**
 * 30 日滾動人格記憶：記錄器與四維度計算器（Master PRD v2.1.31 §3.2 第一層、§8.A.1 `memories`；
 * SPEC-04 設計 §2.1；PO 決策 S4-01 Q1-A、Q2-A、Q3-A）。
 *
 * - 視窗依注入 `timezoneOffsetMinutes` 之本地日期 `YYYY-MM-DD` 切分：
 *   `recent7Days = [today - 6d, today]`、`prior23Days = [today - 29d, today - 7d]`；超過 30 日之舊鍵於寫入／重算時清理。
 * - `DailyMemoryBucket` 欄位口徑（Q1-A）：`wetFoods += 1`（`wet_food`）；`premiumFoods += 1`（`wet_food`／`treat`）；
 *   `totalInteractions = pets + plays + FeedPet 次數`（不含 `DrinkWater`）；`feeds = totalInteractions − pets − plays`。
 * - 有效寫入條件（Q2-A）：僅成功執行且具正常獎勵之互動寫入；15s 負面冷卻中之 `PetCat`／`PlayWithPet` 與遭拒指令不計入。
 * - 無有效歷史回歸（Q3-A）：`affection` 看 30 日 `pets + wetFoods`；`curiosity` 看 30 日 `plays`；
 *   `laziness`／`tsundere` 看 30 日 `totalInteractions`；為 0 時 `memoryScore = breedBase[dim]`。
 * - 終身統計欄位（PO 決策 S4-01 Q14-A）：`totalPets`／`totalPlays` 依 Q2-A 有效條件累加；
 *   `foodCategoryCounts[category]` 於每次成功 `FeedPet`／`DrinkWater` 依商品類別累加（含 `water`）。
 *   `DrinkWater` 依 Q1-A 不寫入任何 `dailyBuckets` 欄位。
 *
 * 全部為純函式、不可變：不修改輸入，回傳凍結之新物件；零主機時鐘／時區依賴。
 */
import type {
  BasePersonality,
  BreedsConfig,
  DailyMemoryBucket,
  FoodCategory,
  GameEvent,
  PetMemories,
  PetState,
} from '@shinuan/contracts';
import { toLocalDateString } from '../adoption-session';
import { calculateInitialBasePersonality } from '../genetics-engine';
import { isPlainObject } from '../time/pet-guard';
import { PERSONALITY_MEMORY_CONSTANTS as C } from './constants';
import { PersonalityEngineError } from './errors';

const MS_PER_DAY = 86_400_000;
const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const BUCKET_KEYS = Object.freeze(['pets', 'plays', 'wetFoods', 'premiumFoods', 'totalInteractions'] as const);
const PERSONALITY_KEYS = Object.freeze(['affection', 'laziness', 'tsundere', 'curiosity'] as const);
/** `FeedPet` 可寫入記憶之商品類別（`water` 屬 `DrinkWater`，不計入 Q1-A 任何欄位）。 */
const FEED_CATEGORIES: readonly FoodCategory[] = Object.freeze(['kibble', 'wet_food', 'treat']);
/** `foodCategoryCounts` 合法鍵（Q14-A：含 `water`）。 */
const ALL_FOOD_CATEGORIES: readonly FoodCategory[] = Object.freeze(['water', ...FEED_CATEGORIES]);
/** Q1-A：`wetFoods` 只計 `wet_food`。 */
const WET_FOOD_CATEGORIES: readonly FoodCategory[] = Object.freeze(['wet_food']);
/** Q1-A：`premiumFoods` 計 `wet_food` 與 `treat`。 */
const PREMIUM_FOOD_CATEGORIES: readonly FoodCategory[] = Object.freeze(['wet_food', 'treat']);

// ---------------------------------------------------------------------------
// 型別
// ---------------------------------------------------------------------------

export type PersonalityDimension = keyof BasePersonality;

/** 寫入記憶之有效互動（Q1-A、Q2-A、Q14-A）。`DrinkWater` 僅累加 `foodCategoryCounts.water`。 */
export type MemoryInteraction =
  | { readonly type: 'PetCat' }
  | { readonly type: 'PlayWithPet' }
  | { readonly type: 'FeedPet'; readonly category: FoodCategory }
  | { readonly type: 'DrinkWater'; readonly category: 'water' };

/** 視窗彙總計數（`feeds = totalInteractions − pets − plays`；`interactions = pets + plays + feeds`）。 */
export interface MemoryWindowCounts {
  readonly pets: number;
  readonly plays: number;
  readonly wetFoods: number;
  readonly premiumFoods: number;
  readonly feeds: number;
  readonly totalInteractions: number;
}

export interface MemoryWindowSummary {
  /** 視窗基準本地日期 `YYYY-MM-DD`。 */
  readonly today: string;
  /** `[today - 6d, today]`。 */
  readonly recent7Days: MemoryWindowCounts;
  /** `[today - 29d, today - 7d]`。 */
  readonly prior23Days: MemoryWindowCounts;
  /** `[today - 29d, today]`。 */
  readonly last30Days: MemoryWindowCounts;
}

export interface PersonalityCalculation {
  readonly personality: BasePersonality;
  readonly breedBase: BasePersonality;
  /** 各維度記憶分數（未四捨五入）。 */
  readonly memoryScores: BasePersonality;
  /** 各維度是否因 30 日有效互動為 0 而回歸 `breedBase`（Q3-A）。 */
  readonly fallbackToBreedBase: Readonly<Record<PersonalityDimension, boolean>>;
  readonly memoryWindow: MemoryWindowSummary;
}

/** `deriveMemoryInteraction` 上下文（Q2-A 15s 負面冷卻；`FillBowl` 之商品類別）。 */
export interface MemoryInteractionContext {
  readonly inNegativeCooldown?: boolean;
  /** `FillBowl` 商品於目錄之類別（`BowlFilled` 事件不含類別，由呼叫端查得）。 */
  readonly bowlItemCategory?: FoodCategory;
}

// ---------------------------------------------------------------------------
// Fail-Closed 守衛
// ---------------------------------------------------------------------------

function fail(code: ConstructorParameters<typeof PersonalityEngineError>[0], message: string): never {
  throw new PersonalityEngineError(code, message);
}

function assertTimestamp(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail('INVALID_TIMESTAMP', `${label} must be a finite number (Unix ms).`);
}

function assertTimezoneOffset(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_ABS_TIMEZONE_OFFSET_MINUTES) {
    fail(
      'INVALID_TIMEZONE_OFFSET',
      `timezoneOffsetMinutes must be an integer within ±${MAX_ABS_TIMEZONE_OFFSET_MINUTES} (e.g. Taipei UTC+8 = 480).`,
    );
  }
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** 本地日期 `YYYY-MM-DD` ➔ 自 1970-01-01 起算之日序（僅以 `Date.UTC` 換算，零主機時區依賴）。 */
function dayIndexOf(localDate: string, label: string): number {
  const match = LOCAL_DATE_PATTERN.exec(localDate);
  if (match === null) return fail('INVALID_MEMORIES', `${label} must be a YYYY-MM-DD local date.`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // 以 setUTCFullYear 建構（避免 Date.UTC 將 0～99 年映射至 1900 年代）。
  const check = new Date(0);
  check.setUTCFullYear(year, month - 1, day);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    fail('INVALID_MEMORIES', `${label} is not a valid calendar date.`);
  }
  return Math.round(check.getTime() / MS_PER_DAY);
}

function localDateOf(timestamp: number, timezoneOffsetMinutes: number): string {
  assertTimestamp(timestamp, 'timestamp');
  assertTimezoneOffset(timezoneOffsetMinutes);
  try {
    return toLocalDateString(Math.floor(timestamp), timezoneOffsetMinutes);
  } catch {
    return fail('INVALID_TIMESTAMP', 'timestamp is outside the supported local date range (0000-9999).');
  }
}

function assertBucket(value: unknown, label: string): asserts value is DailyMemoryBucket {
  if (!isPlainObject(value)) fail('INVALID_MEMORIES', `${label} must be an object.`);
  for (const key of Object.keys(value)) {
    if (!(BUCKET_KEYS as readonly string[]).includes(key)) fail('INVALID_MEMORIES', `${label}.${key} is not a known bucket field.`);
  }
  for (const key of BUCKET_KEYS) {
    if (!isNonNegativeSafeInteger(value[key])) fail('INVALID_MEMORIES', `${label}.${key} must be a non-negative safe integer.`);
  }
  const bucket = value as unknown as DailyMemoryBucket;
  if (bucket.totalInteractions < bucket.pets + bucket.plays) {
    fail('INVALID_MEMORIES', `${label}.totalInteractions must be >= pets + plays (Q1-A).`);
  }
}

function assertDailyBuckets(value: unknown): asserts value is Readonly<Record<string, DailyMemoryBucket>> {
  if (!isPlainObject(value)) fail('INVALID_MEMORIES', 'dailyBuckets must be an object.');
  for (const key of Object.keys(value)) {
    dayIndexOf(key, `dailyBuckets["${key}"]`);
    assertBucket(value[key], `dailyBuckets["${key}"]`);
  }
}

function assertMemories(value: unknown): asserts value is PetMemories {
  if (!isPlainObject(value)) fail('INVALID_MEMORIES', 'memories must be an object.');
  for (const key of ['totalPets', 'totalPlays'] as const) {
    if (!isNonNegativeSafeInteger(value[key])) fail('INVALID_MEMORIES', `memories.${key} must be a non-negative safe integer.`);
  }
  const counts = value['foodCategoryCounts'];
  if (!isPlainObject(counts)) fail('INVALID_MEMORIES', 'memories.foodCategoryCounts must be an object.');
  for (const key of Object.keys(counts)) {
    if (!(ALL_FOOD_CATEGORIES as readonly string[]).includes(key)) {
      fail('INVALID_MEMORIES', `memories.foodCategoryCounts.${key} is not a known food category.`);
    }
    if (!isNonNegativeSafeInteger(counts[key])) {
      fail('INVALID_MEMORIES', `memories.foodCategoryCounts.${key} must be a non-negative safe integer.`);
    }
  }
  assertDailyBuckets(value['dailyBuckets']);
}

function assertBasePersonality(value: unknown, label: string): asserts value is BasePersonality {
  if (!isPlainObject(value)) fail('INVALID_PET', `${label} must be an object.`);
  for (const key of PERSONALITY_KEYS) {
    const v = value[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < C.PERSONALITY_MIN || v > C.PERSONALITY_MAX) {
      fail('INVALID_PET', `${label}.${key} must be a finite number within ${C.PERSONALITY_MIN}..${C.PERSONALITY_MAX}.`);
    }
  }
}

// ---------------------------------------------------------------------------
// 視窗切分與清理
// ---------------------------------------------------------------------------

/** `today − bucketDate` 之本地日曆日差（0 = 當日；負值 = 未來日期，不屬任何視窗）。 */
function dayOffset(todayIndex: number, bucketDate: string): number {
  return todayIndex - dayIndexOf(bucketDate, `dailyBuckets["${bucketDate}"]`);
}

/**
 * 清理超過 30 日之舊 `dailyBuckets` 鍵（保留 `[today - 29d, today]` 與未來日期鍵；SPEC-04 §2.1）。
 * 無需清理時回傳原物件參考。
 */
export function pruneDailyBuckets(
  dailyBuckets: Readonly<Record<string, DailyMemoryBucket>>,
  timestamp: number,
  timezoneOffsetMinutes: number,
): Readonly<Record<string, DailyMemoryBucket>> {
  assertDailyBuckets(dailyBuckets);
  const today = localDateOf(timestamp, timezoneOffsetMinutes);
  const todayIndex = dayIndexOf(today, 'today');
  const keys = Object.keys(dailyBuckets);
  const kept = keys.filter((key) => dayOffset(todayIndex, key) < C.WINDOW_DAYS);
  if (kept.length === keys.length) return dailyBuckets;
  const next: Record<string, DailyMemoryBucket> = {};
  for (const key of kept.sort()) next[key] = dailyBuckets[key]!;
  return Object.freeze(next);
}

function emptyCounts(): { -readonly [K in keyof MemoryWindowCounts]: number } {
  return { pets: 0, plays: 0, wetFoods: 0, premiumFoods: 0, feeds: 0, totalInteractions: 0 };
}

function addBucket(target: { -readonly [K in keyof MemoryWindowCounts]: number }, bucket: DailyMemoryBucket): void {
  target.pets += bucket.pets;
  target.plays += bucket.plays;
  target.wetFoods += bucket.wetFoods;
  target.premiumFoods += bucket.premiumFoods;
  target.totalInteractions += bucket.totalInteractions;
  // Q1-A：feeds = Σ(totalInteractions − pets − plays)
  target.feeds += bucket.totalInteractions - bucket.pets - bucket.plays;
}

/** 依本地日期切分 `recent7Days`／`prior23Days`／`last30Days` 並彙總計數。 */
export function summarizeMemoryWindow(
  dailyBuckets: Readonly<Record<string, DailyMemoryBucket>>,
  timestamp: number,
  timezoneOffsetMinutes: number,
): MemoryWindowSummary {
  assertDailyBuckets(dailyBuckets);
  const today = localDateOf(timestamp, timezoneOffsetMinutes);
  const todayIndex = dayIndexOf(today, 'today');
  const recent = emptyCounts();
  const prior = emptyCounts();
  const all = emptyCounts();
  for (const key of Object.keys(dailyBuckets)) {
    const offset = dayOffset(todayIndex, key);
    if (offset < 0 || offset >= C.WINDOW_DAYS) continue;
    const bucket = dailyBuckets[key]!;
    addBucket(all, bucket);
    addBucket(offset < C.RECENT_DAYS ? recent : prior, bucket);
  }
  return Object.freeze({
    today,
    recent7Days: Object.freeze(recent),
    prior23Days: Object.freeze(prior),
    last30Days: Object.freeze(all),
  });
}

// ---------------------------------------------------------------------------
// 四維度計算器（PRD §3.2 原文公式）
// ---------------------------------------------------------------------------

function finalScore(breedBase: number, memoryScore: number): number {
  const raw = Math.round(breedBase * C.BREED_BASE_WEIGHT + memoryScore * C.MEMORY_WEIGHT);
  return Math.min(C.PERSONALITY_MAX, Math.max(C.PERSONALITY_MIN, raw));
}

function affectionMemoryScore(w: MemoryWindowSummary): number {
  const r7 = Math.min(
    1,
    (w.recent7Days.pets / C.AFFECTION_PETS_TARGET_7D) * C.AFFECTION_PETS_WEIGHT +
      (w.recent7Days.wetFoods / C.AFFECTION_WET_FOOD_TARGET_7D) * C.AFFECTION_WET_FOOD_WEIGHT,
  );
  const r23 = Math.min(
    1,
    (w.prior23Days.pets / C.AFFECTION_PETS_TARGET_23D) * C.AFFECTION_PETS_WEIGHT +
      (w.prior23Days.wetFoods / C.AFFECTION_WET_FOOD_TARGET_23D) * C.AFFECTION_WET_FOOD_WEIGHT,
  );
  return (r7 * C.RECENT_WEIGHT + r23 * C.PRIOR_WEIGHT) * 100;
}

function curiosityMemoryScore(w: MemoryWindowSummary): number {
  const r7 = Math.min(1, w.recent7Days.plays / C.CURIOSITY_PLAYS_TARGET_7D);
  const r23 = Math.min(1, w.prior23Days.plays / C.CURIOSITY_PLAYS_TARGET_23D);
  return (r7 * C.RECENT_WEIGHT + r23 * C.PRIOR_WEIGHT) * 100;
}

/** `interactions7d = pets7d + plays7d + feeds7d`。 */
function interactions7d(w: MemoryWindowSummary): number {
  return w.recent7Days.pets + w.recent7Days.plays + w.recent7Days.feeds;
}

function lazinessMemoryScore(w: MemoryWindowSummary): number {
  const i = interactions7d(w);
  if (i <= C.LAZINESS_LOW_INTERACTIONS) return C.LAZINESS_MAX_SCORE;
  if (i >= C.LAZINESS_HIGH_INTERACTIONS) return C.LAZINESS_MIN_SCORE;
  return (
    C.LAZINESS_MAX_SCORE -
    ((i - C.LAZINESS_LOW_INTERACTIONS) / (C.LAZINESS_HIGH_INTERACTIONS - C.LAZINESS_LOW_INTERACTIONS)) *
      (C.LAZINESS_MAX_SCORE - C.LAZINESS_MIN_SCORE)
  );
}

function tsundereMemoryScore(w: MemoryWindowSummary): number {
  if (interactions7d(w) < C.TSUNDERE_NEGLECT_INTERACTIONS) return C.TSUNDERE_NEGLECT_SCORE;
  const treatRatio = Math.min(1, w.recent7Days.premiumFoods / C.TSUNDERE_PREMIUM_FOOD_TARGET_7D);
  return C.TSUNDERE_BASE_SCORE - treatRatio * C.TSUNDERE_TREAT_REDUCTION;
}

/**
 * 依 30 日滾動視窗計算四維度最終人格（PRD §3.2；Q3-A 各維度無有效歷史回歸 `breedBase`）。
 * 結果 `round(breedBase * 0.6 + memoryScore * 0.4)` 並 Clamp `[0, 100]`。
 */
export function calculateMemoryPersonality(
  breedBase: BasePersonality,
  dailyBuckets: Readonly<Record<string, DailyMemoryBucket>>,
  timestamp: number,
  timezoneOffsetMinutes: number,
): PersonalityCalculation {
  assertBasePersonality(breedBase, 'breedBase');
  const memoryWindow = summarizeMemoryWindow(dailyBuckets, timestamp, timezoneOffsetMinutes);
  const all = memoryWindow.last30Days;
  const fallback = Object.freeze({
    affection: all.pets + all.wetFoods === 0,
    curiosity: all.plays === 0,
    laziness: all.totalInteractions === 0,
    tsundere: all.totalInteractions === 0,
  });
  const memoryScores: BasePersonality = Object.freeze({
    affection: fallback.affection ? breedBase.affection : affectionMemoryScore(memoryWindow),
    laziness: fallback.laziness ? breedBase.laziness : lazinessMemoryScore(memoryWindow),
    tsundere: fallback.tsundere ? breedBase.tsundere : tsundereMemoryScore(memoryWindow),
    curiosity: fallback.curiosity ? breedBase.curiosity : curiosityMemoryScore(memoryWindow),
  });
  const personality: BasePersonality = Object.freeze({
    affection: finalScore(breedBase.affection, memoryScores.affection),
    laziness: finalScore(breedBase.laziness, memoryScores.laziness),
    tsundere: finalScore(breedBase.tsundere, memoryScores.tsundere),
    curiosity: finalScore(breedBase.curiosity, memoryScores.curiosity),
  });
  return Object.freeze({
    personality,
    breedBase: Object.freeze({ ...breedBase }),
    memoryScores,
    fallbackToBreedBase: fallback,
    memoryWindow,
  });
}

/**
 * 品種天性基準 `breedBase`：以 `genetics.fatherBreed／motherBreed` ＋ `BreedsConfig` 經既有
 * `calculateInitialBasePersonality()` 確定性重算（零亂數；`PetState` 不另存 `breedBase`）。
 */
export function resolveBreedBase(pet: PetState, breeds: BreedsConfig): BasePersonality {
  if (!isPlainObject(pet) || !isPlainObject((pet as unknown as Record<string, unknown>)['genetics'])) {
    fail('INVALID_PET', 'pet.genetics must be an object.');
  }
  return calculateInitialBasePersonality(pet.genetics.fatherBreed, pet.genetics.motherBreed, breeds);
}

/**
 * 重算寵物人格：先清理超過 30 日之 `dailyBuckets`，再依 30 日公式寫回 `basePersonality`
 * （每次有效互動後與每次本地跨日時呼叫；SPEC-04 §2.1「重算時機」）。
 */
export function recalculatePetPersonality(
  pet: PetState,
  breeds: BreedsConfig,
  timestamp: number,
  timezoneOffsetMinutes: number,
): PetState {
  if (!isPlainObject(pet)) fail('INVALID_PET', 'pet must be an object.');
  assertMemories(pet.memories);
  const dailyBuckets = pruneDailyBuckets(pet.memories.dailyBuckets, timestamp, timezoneOffsetMinutes);
  const { personality } = calculateMemoryPersonality(resolveBreedBase(pet, breeds), dailyBuckets, timestamp, timezoneOffsetMinutes);
  const memories: PetMemories =
    dailyBuckets === pet.memories.dailyBuckets ? pet.memories : Object.freeze({ ...pet.memories, dailyBuckets });
  return Object.freeze({ ...pet, memories, basePersonality: personality });
}

// ---------------------------------------------------------------------------
// 記錄器（Q1-A、Q2-A）
// ---------------------------------------------------------------------------

function assertInteraction(value: unknown): asserts value is MemoryInteraction {
  if (!isPlainObject(value)) fail('INVALID_INTERACTION', 'interaction must be an object.');
  const type = value['type'];
  if (type === 'PetCat' || type === 'PlayWithPet') return;
  if (type === 'DrinkWater') {
    if (value['category'] !== 'water') fail('INVALID_INTERACTION', 'DrinkWater.category must be water.');
    return;
  }
  if (type === 'FeedPet') {
    const category = value['category'];
    if (typeof category !== 'string' || !(FEED_CATEGORIES as readonly string[]).includes(category)) {
      fail('INVALID_INTERACTION', `FeedPet.category must be one of ${FEED_CATEGORIES.join(', ')}.`);
    }
    return;
  }
  fail('INVALID_INTERACTION', 'interaction.type must be PetCat, PlayWithPet, FeedPet or DrinkWater.');
}

/**
 * 將單筆有效互動寫入記憶並清理超過 30 日之舊 `dailyBuckets` 鍵：
 * - 當日（注入時區之本地日期）`dailyBuckets` 依 Q1-A 欄位口徑累加（`DrinkWater` 不寫入任何桶欄位）；
 * - 終身統計（Q14-A）：`PetCat` ➔ `totalPets + 1`；`PlayWithPet` ➔ `totalPlays + 1`；
 *   `FeedPet`／`DrinkWater` ➔ `foodCategoryCounts[category] + 1`（含 `water`）。
 */
export function recordMemoryInteraction(
  memories: PetMemories,
  interaction: MemoryInteraction,
  timestamp: number,
  timezoneOffsetMinutes: number,
): PetMemories {
  assertMemories(memories);
  assertInteraction(interaction);
  const today = localDateOf(timestamp, timezoneOffsetMinutes);
  const pruned = pruneDailyBuckets(memories.dailyBuckets, timestamp, timezoneOffsetMinutes);
  const lifetime = {
    totalPets: memories.totalPets + (interaction.type === 'PetCat' ? 1 : 0),
    totalPlays: memories.totalPlays + (interaction.type === 'PlayWithPet' ? 1 : 0),
    foodCategoryCounts:
      interaction.type === 'FeedPet' || interaction.type === 'DrinkWater'
        ? Object.freeze({
            ...memories.foodCategoryCounts,
            [interaction.category]: (memories.foodCategoryCounts[interaction.category] ?? 0) + 1,
          })
        : memories.foodCategoryCounts,
  };
  if (interaction.type === 'DrinkWater') {
    return Object.freeze({ ...memories, ...lifetime, dailyBuckets: pruned });
  }
  const current: DailyMemoryBucket = Object.hasOwn(pruned, today)
    ? pruned[today]!
    : { pets: 0, plays: 0, wetFoods: 0, premiumFoods: 0, totalInteractions: 0 };
  let next: DailyMemoryBucket;
  switch (interaction.type) {
    case 'PetCat':
      next = { ...current, pets: current.pets + 1, totalInteractions: current.totalInteractions + 1 };
      break;
    case 'PlayWithPet':
      next = { ...current, plays: current.plays + 1, totalInteractions: current.totalInteractions + 1 };
      break;
    case 'FeedPet':
      next = {
        ...current,
        wetFoods: current.wetFoods + (WET_FOOD_CATEGORIES.includes(interaction.category) ? 1 : 0),
        premiumFoods: current.premiumFoods + (PREMIUM_FOOD_CATEGORIES.includes(interaction.category) ? 1 : 0),
        totalInteractions: current.totalInteractions + 1,
      };
      break;
  }
  const buckets: Record<string, DailyMemoryBucket> = {};
  for (const key of Object.keys(pruned)) buckets[key] = pruned[key]!;
  buckets[today] = Object.freeze(next);
  const sorted: Record<string, DailyMemoryBucket> = {};
  for (const key of Object.keys(buckets).sort()) sorted[key] = buckets[key]!;
  return Object.freeze({ ...memories, ...lifetime, dailyBuckets: Object.freeze(sorted) });
}

/**
 * 由已執行之 Economy 指令與其事件判定是否屬「有效互動」（Q2-A）：
 * - `PetCat`／`PlayWithPet`：未遭拒且不在 15s 負面冷卻中 ➔ 計入；
 * - `FeedPet`：有 `ItemConsumed` 事件（成功消耗）➔ 依商品類別計入；
 * - `DrinkWater`：有 `ItemConsumed`（`water`）事件 ➔ 計入（Q14-A 僅累加 `foodCategoryCounts.water`，不寫入桶欄位）；
 * - `FillBowl`：有 `BowlFilled` 事件 ➔ 不論份數計 1 次，食物比照 `FeedPet`、水比照 `DrinkWater`（v2.1.35 §8.C.4 第 5 點）；
 * - 其餘 ➔ `null`。
 */
export function deriveMemoryInteraction(
  command: { readonly type: string },
  events: readonly GameEvent[],
  context: MemoryInteractionContext = {},
): MemoryInteraction | null {
  if (!isPlainObject(command) || typeof command['type'] !== 'string') fail('INVALID_INTERACTION', 'command must have a type.');
  if (!Array.isArray(events)) fail('INVALID_INTERACTION', 'events must be an array.');
  if (!isPlainObject(context)) fail('INVALID_INTERACTION', 'context must be an object.');
  const cooldown = context['inNegativeCooldown'];
  if (cooldown !== undefined && typeof cooldown !== 'boolean') {
    fail('INVALID_INTERACTION', 'context.inNegativeCooldown must be a boolean when provided.');
  }
  const type = command['type'];
  const rejected = events.some((e) => e.type === 'CommandRejected');
  if (rejected) return null;
  if (type === 'PetCat' || type === 'PlayWithPet') {
    if (cooldown === true) return null;
    const executed = events.some((e) => e.type === 'CommandExecuted' && e.commandType === type);
    return executed ? Object.freeze({ type }) : null;
  }
  if (type === 'FeedPet') {
    const consumed = events.find((e) => e.type === 'ItemConsumed');
    if (consumed === undefined || consumed.type !== 'ItemConsumed') return null;
    if (!FEED_CATEGORIES.includes(consumed.category)) return null;
    return Object.freeze({ type: 'FeedPet', category: consumed.category });
  }
  if (type === 'DrinkWater') {
    const consumed = events.find((e) => e.type === 'ItemConsumed');
    if (consumed === undefined || consumed.type !== 'ItemConsumed' || consumed.category !== 'water') return null;
    return Object.freeze({ type: 'DrinkWater', category: 'water' });
  }
  if (type === 'FillBowl') {
    if (!events.some((e) => e.type === 'BowlFilled')) return null;
    const category = context['bowlItemCategory'] as FoodCategory | undefined;
    if (category === 'water') return Object.freeze({ type: 'DrinkWater', category });
    if (category === undefined || !FEED_CATEGORIES.includes(category)) {
      fail('INVALID_INTERACTION', 'context.bowlItemCategory must be a known food category for an effective FillBowl.');
    }
    return Object.freeze({ type: 'FeedPet', category });
  }
  return null;
}

/** 寫入有效互動並立即重算人格（SPEC-04 §2.1「每次有效互動後立即重算」）。 */
export function applyMemoryInteraction(
  pet: PetState,
  interaction: MemoryInteraction,
  breeds: BreedsConfig,
  timestamp: number,
  timezoneOffsetMinutes: number,
): PetState {
  if (!isPlainObject(pet)) fail('INVALID_PET', 'pet must be an object.');
  const memories = recordMemoryInteraction(pet.memories, interaction, timestamp, timezoneOffsetMinutes);
  return recalculatePetPersonality(Object.freeze({ ...pet, memories }), breeds, timestamp, timezoneOffsetMinutes);
}
