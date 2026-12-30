/**
 * 寵物狀態、人格、小怪癖、記憶與健康契約（Master PRD v2.1.29 §0、§3.1、§3.2、§8.A.1、§8.B.2）。
 *
 * 本檔只定義型別與 PRD 原文列舉常數，不含需求衰退、健康救援、人格重算等任何計算邏輯。
 */

import type { FoodCategory, ItemId } from './catalog';
import type { PetGenetics } from './genetics';

/** 外觀成長階段（PRD §3.1 第 5 點；MVP 固定為 "adult"）。 */
export const GROWTH_STAGES = Object.freeze(['kitten', 'young', 'adult', 'senior'] as const);
export type GrowthStage = (typeof GROWTH_STAGES)[number];

/** 基礎人格數值（範圍 0~100）。 */
export interface BasePersonality {
  readonly affection: number;
  readonly laziness: number;
  readonly tsundere: number;
  readonly curiosity: number;
}

// ---------------------------------------------------------------------------
// 小怪癖（PRD §3.2 第二層、§8.B.2 第 3 點）
// ---------------------------------------------------------------------------

/** Phase A MVP 小怪癖白名單（共 4 款）。 */
export const MVP_QUIRK_IDS = Object.freeze([
  'cursor_hunter',
  'sun_bather',
  'treat_lover',
  'shy_observer',
] as const);
export type QuirkId = (typeof MVP_QUIRK_IDS)[number];

export const QUIRK_MODIFIER_TYPES = Object.freeze([
  'additiveProbabilityModifier',
  'multiplicativeWeightModifier',
] as const);
export type QuirkModifierType = (typeof QUIRK_MODIFIER_TYPES)[number];

export interface QuirkDefinition {
  readonly id: QuirkId;
  readonly name: string;
  readonly modifierType: QuirkModifierType;
  readonly value: number;
  readonly targetBehavior: string;
}

// ---------------------------------------------------------------------------
// 記憶（PRD §8.A.1 `memories`）
// ---------------------------------------------------------------------------

export interface DailyMemoryBucket {
  readonly pets: number;
  readonly plays: number;
  readonly wetFoods: number;
  readonly premiumFoods: number;
  readonly totalInteractions: number;
}

export interface PetMemories {
  readonly totalPets: number;
  readonly totalPlays: number;
  readonly foodCategoryCounts: Readonly<Partial<Record<FoodCategory, number>>>;
  /** 以本地日期 YYYY-MM-DD 為鍵，保留最近 30 個本地日期。 */
  readonly dailyBuckets: Readonly<Record<string, DailyMemoryBucket>>;
}

// ---------------------------------------------------------------------------
// 需求、健康與救援狀態（PRD §0、§8.A.1）
// ---------------------------------------------------------------------------

/** 即時需求數值（嚴格限制 0~100）。 */
export interface PetNeeds {
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
}

/** 健康救援狀態機狀態枚舉。 */
export const RECOVERY_STATES = Object.freeze([
  'NORMAL',
  'CRITICAL',
  'RECOVERY_BOOST',
  'NATURAL_RECOVERY',
] as const);
export type RecoveryState = (typeof RECOVERY_STATES)[number];

/** 連續低心情持續時間（小時）。 */
export interface LowMoodDuration {
  readonly below40Hours: number;
  readonly below20Hours: number;
}

// ---------------------------------------------------------------------------
// 貓碗與食性（PRD v2.1.35 §3.2、§8.A.1、§8.C.4）
// ---------------------------------------------------------------------------

/** 貓碗種類：食物碗／水碗。 */
export const BOWL_KINDS = Object.freeze(['food', 'water'] as const);
export type BowlKind = (typeof BOWL_KINDS)[number];

/** 碗內容物；空碗一律以 `null` 表示，不以 `servings: 0` 表示。 */
export interface BowlState {
  readonly itemId: ItemId;
  /** 剩餘份數（正整數，不超過該碗容量）。 */
  readonly servings: number;
  /** 放入 Unix 時間戳 (ms)。 */
  readonly placedAt: number;
}

/** 貓自己吃喝的累計次數（供食性揭露）。 */
export interface SelfFeedingStats {
  readonly meals: number;
  readonly drinks: number;
  /** 最後一次計入 `meals` 的時間；從未計次時不存在。存檔重載後，同一時間點仍不重複計次。 */
  readonly lastMealAt?: number;
  /** 最後一次計入 `drinks` 的時間；從未計次時不存在。 */
  readonly lastDrinkAt?: number;
}

/** 食性等級（PRD §3.2）。 */
export const FEEDING_TRAIT_LEVELS = Object.freeze(['low', 'normal', 'high'] as const);
export type FeedingTraitLevel = (typeof FEEDING_TRAIT_LEVELS)[number];

/** 食性：由 `seed` 推導，不寫入存檔。 */
export interface FeedingTraits {
  readonly appetite: FeedingTraitLevel;
  readonly thirst: FeedingTraitLevel;
}

/** 家門（PRD v2.1.37 §8.B.4）。 */
export interface HomeDoor {
  readonly locked: boolean;
  /** 最後一個已用掉的出門判定時段；未判定過為 `null`。 */
  readonly lastCheckedSlot: number | null;
}

// ---------------------------------------------------------------------------
// 貓砂盆（PRD v2.1.41 §8.C.5）
// ---------------------------------------------------------------------------

/** 如廁種類。 */
export const LITTER_KINDS = Object.freeze(['pee', 'poop'] as const);
export type LitterKind = (typeof LITTER_KINDS)[number];

/** 已吃喝、還沒到時間的一次如廁。 */
export interface PendingLitter {
  readonly kind: LitterKind;
  /** 如廁 Unix 時間戳 (ms)。 */
  readonly dueAt: number;
}

/** 貓砂盆與如廁進度。 */
export interface LitterBoxState {
  /** 盆裡的尿團數（0～99）。 */
  readonly pee: number;
  /** 盆裡的便便數（0～99）。 */
  readonly poop: number;
  /** 由乾淨變髒的時間；乾淨時為 `null`。 */
  readonly dirtySince: number | null;
  /** 喝進、還沒換成如廁的水分累計。 */
  readonly bladder: number;
  /** 吃進、還沒換成如廁的飽食累計。 */
  readonly bowel: number;
  /** 依 `dueAt` 由小到大，同時間先 `pee` 後 `poop`。 */
  readonly pending: readonly PendingLitter[];
}

// ---------------------------------------------------------------------------
// PetState（PRD §8.A.1 第 2 點）
// ---------------------------------------------------------------------------

/** 貓的位置：在家或在外（放養）。由平台持有，不寫入存檔。 */
export type PetLocation = 'home' | 'away';

/** 體型等級：0 標準、1 微胖、2 胖。 */
export const BODY_LEVELS = Object.freeze([0, 1, 2] as const);
export type BodyLevel = (typeof BODY_LEVELS)[number];

/** 體型（SHINUAN-HOME-LIFE-01 §2 選填增量）；只影響外觀，不影響需求、健康與積分。 */
export interface PetBody {
  /** 累積熱量（大卡），範圍 0~15000。 */
  readonly fatKcal: number;
  readonly level: BodyLevel;
  /** 陪玩消耗最近一次計數之本地日期 YYYY-MM-DD；尚未計數為 `null`。 */
  readonly playDate: string | null;
  /** `playDate` 當日已計入的陪玩次數（每日最多 5 次）。 */
  readonly playCount: number;
}

/** 可慢慢發掘的特徵（SHINUAN-HOME-LIFE-01 §5）；小怪癖另存於 `discoveredQuirks`。 */
export const TRAIT_IDS = Object.freeze([
  'affection',
  'curiosity',
  'laziness',
  'tsundere',
  'appetite',
  'thirst',
  'easy_gain',
] as const);
export type TraitId = (typeof TRAIT_IDS)[number];

/** 各特徵被看到的本地日期 YYYY-MM-DD；同日只記一次，每項最多 3 個。 */
export type TraitDays = Readonly<Partial<Record<TraitId, readonly string[]>>>;

export interface PetState {
  readonly id: string;
  readonly name: string;
  readonly microchipId: string | null;
  readonly ageInDays: number;
  readonly growthStage: GrowthStage;
  readonly genetics: PetGenetics;
  readonly basePersonality: BasePersonality;
  /** 最多 2 個。 */
  readonly quirks: readonly QuirkId[];
  /**
   * 玩家已於陪伴互動中發現並解鎖顯示之小怪癖（PRD §8.A.1；v2.1.30 選填增量，預設 `[]`）。
   * 選填以保持既有 S1-01～S3-01 夾具相容；存檔遷移層（S3-02）負責補齊 `[]`（PO 決策 S3-02 Q1-A）。
   */
  readonly discoveredQuirks?: readonly QuirkId[];
  readonly memories: PetMemories;
  readonly needs: PetNeeds;
  /** 嚴格限制 10~100。 */
  readonly health: number;
  readonly recoveryState: RecoveryState;
  /** 上限 2.0 小時。 */
  readonly recoveryBoostAccumulatedHours: number;
  readonly lowMoodDuration: LowMoodDuration;
  readonly isCarePaused: boolean;
  /** 不得為負數。 */
  readonly coins: number;
  readonly inventory: Readonly<Record<ItemId, number>>;
  /** 最後模擬結算 Unix 時間戳 (ms)，時間單一權威來源。 */
  readonly lastSimulatedAt: number;
  /** 食物碗（v2.1.35 選填增量，預設 `null`；缺失視為 `null`）。 */
  readonly foodBowl?: BowlState | null;
  /** 水碗（v2.1.35 選填增量，預設 `null`；缺失視為 `null`）。 */
  readonly waterBowl?: BowlState | null;
  /** 自己吃喝累計次數（v2.1.35 選填增量，預設 `{ meals: 0, drinks: 0 }`）。 */
  readonly selfFeedingStats?: SelfFeedingStats;
  /** 家門（v2.1.37 選填增量，預設 `{ locked: true, lastCheckedSlot: null }`）。 */
  readonly homeDoor?: HomeDoor;
  /** 貓砂盆（v2.1.41 選填增量；缺失視為乾淨、累計皆為 0）。 */
  readonly litterBox?: LitterBoxState;
  /** 體型（SHINUAN-HOME-LIFE-01 選填增量；缺失視為 `{ fatKcal: 0, level: 0, playDate: null, playCount: 0 }`）。 */
  readonly body?: PetBody;
  /** 特徵發掘紀錄（SHINUAN-HOME-LIFE-01 選填增量；缺失視為 `{}`）。 */
  readonly traitDays?: TraitDays;
}
