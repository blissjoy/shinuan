/**
 * 貓碗、自己吃喝與連續照顧之契約常數與初始值（PRD v2.1.35 §8.A.1、§8.C.3 第 5 點、§8.C.4）。
 *
 * 本檔為葉節點模組（只依賴 contracts），供存檔驗證／遷移層直接匯入而不形成循環依賴。
 */
import type { BowlKind, CareStreak, SelfFeedingStats } from '@shinuan/contracts';

/** 各碗容量（份）。 */
export const BOWL_CAPACITY: Readonly<Record<BowlKind, number>> = Object.freeze({ food: 3, water: 4 });

/** 連續照顧達此天數即歸 0（故保存值必小於此數）。 */
export const CARE_STREAK_REWARD_DAYS = 3;

/** `selfFeedingStats` 預設值。 */
export function createInitialSelfFeedingStats(): SelfFeedingStats {
  return { meals: 0, drinks: 0 };
}

/** `dailyLimits.careStreak` 預設值。 */
export function createInitialCareStreak(): CareStreak {
  return { days: 0, completedDate: null, bridgedDate: null, lastRewardAt: null, today: null };
}
