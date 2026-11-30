/**
 * 飢餓／缺水扣血（步驟 4，保護下限 `10`）與獨立低心情健康懲罰 `MoodHealthPenalty`（步驟 4.5，安全地板 `40`）
 * （Master PRD v2.1.31 §0、§8.C.1 步驟 4／4.5；SPEC-02 設計 §3.3 步驟 1）。
 *
 * - 全部速率由區段起點右極限（`t_start + 0⁺`）決定；扣血速率不受 `periodFactor` 減免（`TC-MH-12`）。
 * - 低心情計時 `below40Hours`／`below20Hours` 以實際經過小時數累加（同樣不受 `periodFactor` 影響）。
 * - 純函式，零平台依賴。
 */
import type { LowMoodDuration } from '@shinuan/contracts';
import { TIME_ENGINE_CONSTANTS } from './constants';
import { isAboveRightLimit, isBelowRightLimit } from './threshold-crossing';

const {
  STARVATION_HEALTH_RATE,
  MOOD_BELOW_40_HEALTH_RATE,
  MOOD_BELOW_20_HEALTH_RATE,
  HEALTH_MIN_FLOOR,
  HEALTH_MOOD_SAFE_FLOOR,
  MOOD_LOW_40_THRESHOLD,
  MOOD_LOW_20_THRESHOLD,
  LOW_MOOD_40_TRIGGER_HOURS,
  LOW_MOOD_20_TRIGGER_HOURS,
} = TIME_ENGINE_CONSTANTS;

/** 低心情計時於區段起點之狀態（含依右極限規則之即時重置）與區段內速率。 */
export interface LowMoodSegment {
  /** 區段起點（已套用重置）之計時值。 */
  readonly below40Hours: number;
  readonly below20Hours: number;
  /** 區段內計時速率（`+1` 或 `0`，單位：小時／小時）。 */
  readonly below40Rate: number;
  readonly below20Rate: number;
  /** 未套用 40 地板前之低心情扣血速率（`0`、`-0.05` 或 `-0.1`）。 */
  readonly rawMoodHealthRate: number;
}

/**
 * 步驟 4.5 前半：依 `t_start + 0⁺` 之 Mood 區間決定計時重置、計時速率與未套地板之扣血速率。
 *
 * - `Mood >= 40`（右極限）：兩計時歸零、速率 0、扣血 0。
 * - `Mood 20~39`：`below20Hours` 歸零；`below40Hours` 以 `+1` 累加；`below40Hours` 右極限 `> 72.0` 時 `-0.05/hr`。
 * - `Mood 0~19`：兩計時皆 `+1`；`below20Hours > 48.0` → `-0.1/hr`（取代、不疊加）；否則 `below40Hours > 72.0` → `-0.05/hr`。
 */
export function computeLowMoodSegment(mood: number, moodRate: number, lowMood: LowMoodDuration): LowMoodSegment {
  const moodBelow40 = isBelowRightLimit(mood, MOOD_LOW_40_THRESHOLD, moodRate);
  const moodBelow20 = isBelowRightLimit(mood, MOOD_LOW_20_THRESHOLD, moodRate);
  if (!moodBelow40) {
    return { below40Hours: 0, below20Hours: 0, below40Rate: 0, below20Rate: 0, rawMoodHealthRate: 0 };
  }
  const below40Hours = lowMood.below40Hours;
  const below40Rate = 1;
  const over72 = isAboveRightLimit(below40Hours, LOW_MOOD_40_TRIGGER_HOURS, below40Rate);
  if (!moodBelow20) {
    return {
      below40Hours,
      below20Hours: 0,
      below40Rate,
      below20Rate: 0,
      rawMoodHealthRate: over72 ? MOOD_BELOW_40_HEALTH_RATE : 0,
    };
  }
  const below20Hours = lowMood.below20Hours;
  const below20Rate = 1;
  const over48 = isAboveRightLimit(below20Hours, LOW_MOOD_20_TRIGGER_HOURS, below20Rate);
  return {
    below40Hours,
    below20Hours,
    below40Rate,
    below20Rate,
    rawMoodHealthRate: over48 ? MOOD_BELOW_20_HEALTH_RATE : over72 ? MOOD_BELOW_40_HEALTH_RATE : 0,
  };
}

/**
 * 步驟 4：飢餓／缺水扣血速率。`hunger < 20` 或 `hydration < 20`（右極限）且 `health` 右極限高於 `10` 時為 `-2.0/hr`，否則 `0`。
 */
export function computeStarvationHealthRate(lowNeedActive: boolean, health: number): number {
  return lowNeedActive && isAboveRightLimit(health, HEALTH_MIN_FLOOR, -1) ? STARVATION_HEALTH_RATE : 0;
}

/**
 * 步驟 4.5 後半：低心情扣血之 40 安全地板。
 *
 * PO 決策 S2-02 §3（BQ-01 選 A，SPEC-02 §5 決策 2 右極限語義）：以「含低心情扣血之淨速率」
 * `netWithMood = otherHealthRate + rawMoodHealthRate`（`otherHealthRate = starvation + recovery`）判定
 * `isAboveRightLimit(health, 40, netWithMood)`：
 * - `health > 40 + VALUE_EPSILON` → 套用 `rawMoodHealthRate`；
 * - `|health - 40| <= VALUE_EPSILON` 且 `netWithMood > 0`（例如 `RECOVERY_BOOST` 上升穿過 40）→ 套用；
 * - 其餘（含 `netWithMood <= 0`）→ `0`，守住 40 安全地板。
 */
export function computeEffectiveMoodHealthRate(rawMoodHealthRate: number, health: number, otherHealthRate: number): number {
  if (!(rawMoodHealthRate < 0)) return 0;
  return isAboveRightLimit(health, HEALTH_MOOD_SAFE_FLOOR, otherHealthRate + rawMoodHealthRate) ? rawMoodHealthRate : 0;
}
