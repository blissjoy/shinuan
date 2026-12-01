/**
 * 30 日滾動人格記憶常數（Master PRD v2.1.31 §3.2 第一層；SPEC-04 設計 §2.1；PO 決策 S4-01 Q1-A、Q3-A）。
 *
 * 所有人格記憶計算一律引用本常數，嚴禁各模組自訂不同數值。
 */

/** PRD §3.2 四維度後天養成記憶公式原文常數（嚴禁修改任何數值）。 */
export const PERSONALITY_MEMORY_CONSTANTS = Object.freeze({
  /** 滾動視窗：最近 30 個本地日曆日（含當日）。 */
  WINDOW_DAYS: 30,
  /** `recent7Days`：含當日在內最近 7 個本地日曆日 `[today - 6d, today]`。 */
  RECENT_DAYS: 7,

  /** 品種天性基準 60% ＋ 後天養成記憶 40%。 */
  BREED_BASE_WEIGHT: 0.6,
  MEMORY_WEIGHT: 0.4,
  /** 最近 7 天 70% ＋ 第 8～30 天 30%。 */
  RECENT_WEIGHT: 0.7,
  PRIOR_WEIGHT: 0.3,

  /** 親人度：有效摸頭（7 日目標 21、23 日目標 69，權重 60%）＋主食罐（7 日目標 7、23 日目標 23，權重 40%）。 */
  AFFECTION_PETS_TARGET_7D: 21,
  AFFECTION_PETS_TARGET_23D: 69,
  AFFECTION_WET_FOOD_TARGET_7D: 7,
  AFFECTION_WET_FOOD_TARGET_23D: 23,
  AFFECTION_PETS_WEIGHT: 0.6,
  AFFECTION_WET_FOOD_WEIGHT: 0.4,

  /** 好奇心：有效玩耍（7 日目標 14、23 日目標 46）。 */
  CURIOSITY_PLAYS_TARGET_7D: 14,
  CURIOSITY_PLAYS_TARGET_23D: 46,

  /** 慵懶度：`interactions7d <= 3` ➔ 100；`>= 14` ➔ 20；其間線性插值 `100 - ((i - 3) / 11) * 80`。 */
  LAZINESS_LOW_INTERACTIONS: 3,
  LAZINESS_HIGH_INTERACTIONS: 14,
  LAZINESS_MAX_SCORE: 100,
  LAZINESS_MIN_SCORE: 20,

  /** 傲嬌度：`interactions7d < 3` ➔ 90；否則 `60 - min(1, premiumFood7d / 7) * 50`。 */
  TSUNDERE_NEGLECT_INTERACTIONS: 3,
  TSUNDERE_NEGLECT_SCORE: 90,
  TSUNDERE_BASE_SCORE: 60,
  TSUNDERE_TREAT_REDUCTION: 50,
  TSUNDERE_PREMIUM_FOOD_TARGET_7D: 7,

  /** 最終人格範圍。 */
  PERSONALITY_MIN: 0,
  PERSONALITY_MAX: 100,
} as const);

export type PersonalityMemoryConstants = typeof PERSONALITY_MEMORY_CONSTANTS;
