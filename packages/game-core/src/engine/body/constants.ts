/**
 * 體型固定數值與初始狀態（SHINUAN-HOME-LIFE-01 §2）。
 */
import type { FoodCategory, PetBody } from '@shinuan/contracts';

export const BODY_CONSTANTS = Object.freeze({
  /** 每 1% 營養素換算每 100 g 的大卡。 */
  KCAL_PER_PROTEIN_PERCENT: 3.5,
  KCAL_PER_FAT_PERCENT: 8.5,
  KCAL_PER_CARB_PERCENT: 3.5,
  /** 熱量收支的共同倍率。 */
  FAT_KCAL_MULTIPLIER: 8,
  FAT_KCAL_MAX: 15000,
  /** `r` 小於此值為易胖體質。 */
  EASY_GAIN_UPPER_BOUND: 0.25,
  EASY_GAIN_DAILY_FACTOR: 0.88,
  HIGH_APPETITE_FACTOR: 1.1,
  /** 每日飽食消耗與免費乾糧一份的飽食效果，用於換算標準日需。 */
  DAILY_HUNGER_USE: 73.6,
  REFERENCE_SERVING_HUNGER: 25,
  /** 每次陪玩扣除的標準日需比例。 */
  PLAY_DAILY_RATIO: 0.03,
  PLAY_MAX_PER_DAY: 5,
  /** 升到 1、2 級的熱量（含）。 */
  LEVEL_UP_AT: Object.freeze([6000, 12000] as const),
  /** 低於此值分別降回 0、1 級。 */
  LEVEL_DOWN_BELOW: Object.freeze([4500, 10500] as const),
} as const);

/** 一份的克數與「其他」成分百分比；飲水不計熱量。 */
export const SERVING_PROFILE: Readonly<Record<Exclude<FoodCategory, 'water'>, { readonly grams: number; readonly otherPercent: number }>> =
  Object.freeze({
    kibble: Object.freeze({ grams: 20, otherPercent: 10 }),
    wet_food: Object.freeze({ grams: 80, otherPercent: 3 }),
    treat: Object.freeze({ grams: 3, otherPercent: 5 }),
  });

/** 免費乾糧的營養標示；標準日需以此換算，不依賴商品目錄。 */
export const REFERENCE_KIBBLE_NUTRITION = Object.freeze({
  crudeProteinPercent: 28,
  crudeFatPercent: 12,
  moisturePercent: 10,
});

/** 標準體型；存檔缺少 `body` 時亦視為此值。 */
export function createInitialBody(): PetBody {
  return Object.freeze({ fatKcal: 0, level: 0, playDate: null, playCount: 0 });
}
