/**
 * TimeEngine 集中共用常數（Master PRD v2.1.31 §8.C.1；SPEC-02 設計 §2 原文）。
 *
 * 所有時間引擎模組（S2-01 基礎推進、S2-02 健康救援）一律引用本常數，嚴禁各模組自訂不同容差或數值。
 * 本單（S2-01）實際使用：時間換算、步長、容差、日夜邊界與係數、需求衰退速率；其餘為 S2-02 預留。
 */
export const TIME_ENGINE_CONSTANTS = Object.freeze({
  MS_PER_MINUTE: 60_000,
  MS_PER_HOUR: 3_600_000,
  MS_PER_DAY: 86_400_000,

  /** 一般模擬最大基礎步長：0.25 小時（15 分鐘）。 */
  MAX_SIMULATION_STEP_HOURS: 0.25,
  MAX_SIMULATION_STEP_MS: 900_000,

  /** 數值門檻比較與時間戳去重容差（PRD §8.C.1）。 */
  VALUE_EPSILON: 1e-9,
  TIME_EPSILON_MS: 1e-3,

  /** 日夜本地時間邊界與係數。 */
  DAY_START_HOUR: 7,
  NIGHT_START_HOUR: 23,
  DAY_PERIOD_FACTOR: 1.0,
  NIGHT_PERIOD_FACTOR: 0.3,

  /** 需求衰退基礎速率（/hr，乘以 periodFactor）。 */
  HUNGER_DECAY_PER_HOUR: 4.0,
  HYDRATION_DECAY_PER_HOUR: 4.0,
  MOOD_BASE_DECAY_PER_HOUR: 1.25,
  MOOD_LOW_NEED_EXTRA_DECAY_PER_HOUR: 1.5,

  /** 健康扣血速率（/hr，不受 periodFactor 減免）。 */
  STARVATION_HEALTH_RATE: -2.0,
  MOOD_BELOW_40_HEALTH_RATE: -0.05,
  MOOD_BELOW_20_HEALTH_RATE: -0.1,

  /** 健康保護下限與安全地板。 */
  HEALTH_MIN_FLOOR: 10,
  HEALTH_MOOD_SAFE_FLOOR: 40,
  HEALTH_MAX: 100,

  /** 需求與低心情門檻。 */
  LOW_NEED_THRESHOLD: 20,
  BOOST_NEED_THRESHOLD: 50,
  NATURAL_RECOVERY_NEED_THRESHOLD: 60,
  MOOD_HIGH_RECOVERY_THRESHOLD: 70,
  MOOD_LOW_40_THRESHOLD: 40,
  MOOD_LOW_20_THRESHOLD: 20,
  LOW_MOOD_40_TRIGGER_HOURS: 72.0,
  LOW_MOOD_20_TRIGGER_HOURS: 48.0,

  /** 健康救援恢復速率（/hr，不受 periodFactor 減免）與上限。 */
  RECOVERY_BOOST_RATE: 10.0,
  RECOVERY_BOOST_MAX_HOURS: 2.0,
  NATURAL_RECOVERY_HIGH_MOOD_RATE: 2.5,
  NATURAL_RECOVERY_MID_MOOD_RATE: 1.25,
} as const);

export type TimeEngineConstants = typeof TIME_ENGINE_CONSTANTS;

/** 日夜係數字面值型別（`1.0 | 0.3`）。 */
export type PeriodFactor =
  | typeof TIME_ENGINE_CONSTANTS.DAY_PERIOD_FACTOR
  | typeof TIME_ENGINE_CONSTANTS.NIGHT_PERIOD_FACTOR;

/** 本單（S2-01）之需求數值上下限（PRD §8.A.1：needs 嚴格限制 0~100）。 */
export const NEED_MIN = 0;
export const NEED_MAX = 100;
