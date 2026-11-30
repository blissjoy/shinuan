/**
 * 健康救援狀態機 `RecoveryState`（步驟 5）與指令後即時重評 `evaluateRecoveryState`（P1-4）
 * （Master PRD v2.1.31 §8.C.1 步驟 5、P1-4；SPEC-02 設計 §3.3 步驟 1／4、§4 第 1 點；PO 決策 S2-02 §2 #3）。
 *
 * 兩種評估模式：
 * - **靜態評估**（`applyStaticRecoveryTransitions`）：SPEC-02 §3.3 步驟 4 字面門檻（`>= 50 - VALUE_EPSILON` 等），
 *   用於區段終點與外部快照 `evaluateRecoveryState`。
 * - **右極限評估**（`applyRightLimitRecoveryTransitions`）：用於模擬區段 `(t_start, t_next)` 起點。
 *   依 PO 決策 §2 #3，`CRITICAL` 且需求正好 `50.0` 衰退中時不轉入 `RECOVERY_BOOST`；原已處 `RECOVERY_BOOST` 則於 `t_start`
 *   乾淨退回 `CRITICAL` 並保留 `recoveryBoostAccumulatedHours`。`NORMAL → CRITICAL` 於 `Health = 40` 精確交點且淨扣血速率
 *   `< 0` 時即於該時間點轉換（SPEC-02 §5 決策 2 右極限語義）。
 */
import type { GameEvent, PetState, RecoveryState, RecoveryStateChangedEvent } from '@shinuan/contracts';
import { TIME_ENGINE_CONSTANTS } from './constants';
import { assertFiniteTimestamp } from './local-time';
import { assertPetState } from './pet-guard';
import { isBelowRightLimit } from './threshold-crossing';

const {
  VALUE_EPSILON,
  HEALTH_MAX,
  HEALTH_MOOD_SAFE_FLOOR,
  BOOST_NEED_THRESHOLD,
  NATURAL_RECOVERY_NEED_THRESHOLD,
  MOOD_HIGH_RECOVERY_THRESHOLD,
  MOOD_LOW_40_THRESHOLD,
  MOOD_LOW_20_THRESHOLD,
  RECOVERY_BOOST_RATE,
  RECOVERY_BOOST_MAX_HOURS,
  NATURAL_RECOVERY_HIGH_MOOD_RATE,
  NATURAL_RECOVERY_MID_MOOD_RATE,
} = TIME_ENGINE_CONSTANTS;

/** 狀態機評估所需之可變工作狀態（引擎內部使用）。 */
export interface RecoveryWorkingState {
  hunger: number;
  hydration: number;
  mood: number;
  health: number;
  recoveryBoostAccumulatedHours: number;
  recoveryState: RecoveryState;
}

export interface RecoveryTransition {
  readonly from: RecoveryState;
  readonly to: RecoveryState;
}

function transition(s: RecoveryWorkingState, to: RecoveryState, out: RecoveryTransition[]): void {
  out.push(Object.freeze({ from: s.recoveryState, to }));
  s.recoveryState = to;
}

/** 全域滿血重置：`health >= 100` → Clamp 100；非 `NORMAL` 轉 `NORMAL` 並歸零 Boost 累計。 */
function applyFullHealthReset(s: RecoveryWorkingState, out: RecoveryTransition[]): boolean {
  if (s.health < HEALTH_MAX - VALUE_EPSILON) return false;
  s.health = HEALTH_MAX;
  if (s.recoveryState !== 'NORMAL') {
    transition(s, 'NORMAL', out);
    s.recoveryBoostAccumulatedHours = 0;
  }
  return true;
}

/** `RECOVERY_BOOST` 用滿 `2.0h` → `NATURAL_RECOVERY`（不退回 `CRITICAL`、不重置累計）。 */
function applyBoostExhausted(s: RecoveryWorkingState, out: RecoveryTransition[]): void {
  if (s.recoveryState === 'RECOVERY_BOOST' && s.recoveryBoostAccumulatedHours >= RECOVERY_BOOST_MAX_HOURS - VALUE_EPSILON) {
    s.recoveryBoostAccumulatedHours = RECOVERY_BOOST_MAX_HOURS;
    transition(s, 'NATURAL_RECOVERY', out);
  }
}

function applyBoostEntryOrExit(s: RecoveryWorkingState, boostNeedsMet: boolean, out: RecoveryTransition[]): void {
  if (
    s.recoveryState === 'CRITICAL' &&
    boostNeedsMet &&
    s.recoveryBoostAccumulatedHours < RECOVERY_BOOST_MAX_HOURS - VALUE_EPSILON
  ) {
    transition(s, 'RECOVERY_BOOST', out);
  } else if (s.recoveryState === 'RECOVERY_BOOST' && !boostNeedsMet) {
    // 退回 CRITICAL：保留已累計之 Boost 時數
    transition(s, 'CRITICAL', out);
  }
}

/** SPEC-02 §3.3 步驟 4 靜態評估（區段終點／外部快照）。直接修改 `s`，回傳依序發生之轉換。 */
export function applyStaticRecoveryTransitions(s: RecoveryWorkingState): RecoveryTransition[] {
  const out: RecoveryTransition[] = [];
  if (!applyFullHealthReset(s, out) && s.recoveryState === 'NORMAL' && s.health < HEALTH_MOOD_SAFE_FLOOR - VALUE_EPSILON) {
    transition(s, 'CRITICAL', out);
    s.recoveryBoostAccumulatedHours = 0; // 僅此轉換歸零
  }
  applyBoostExhausted(s, out);
  const boostNeedsMet =
    s.hunger >= BOOST_NEED_THRESHOLD - VALUE_EPSILON && s.hydration >= BOOST_NEED_THRESHOLD - VALUE_EPSILON;
  applyBoostEntryOrExit(s, boostNeedsMet, out);
  return out;
}

/**
 * 模擬區段起點右極限評估。
 * @param needRates 區段起點需求斜率（hunger／hydration，/hr）。
 * @param normalHealthRate 若維持 `NORMAL`（無回血）時之 Health 淨扣血速率，用於判定 `Health = 40` 右極限。
 */
export function applyRightLimitRecoveryTransitions(
  s: RecoveryWorkingState,
  needRates: { readonly hunger: number; readonly hydration: number },
  normalHealthRate: number,
): RecoveryTransition[] {
  const out: RecoveryTransition[] = [];
  if (
    !applyFullHealthReset(s, out) &&
    s.recoveryState === 'NORMAL' &&
    isBelowRightLimit(s.health, HEALTH_MOOD_SAFE_FLOOR, normalHealthRate)
  ) {
    transition(s, 'CRITICAL', out);
    s.recoveryBoostAccumulatedHours = 0;
  }
  applyBoostExhausted(s, out);
  const boostNeedsMet =
    !isBelowRightLimit(s.hunger, BOOST_NEED_THRESHOLD, needRates.hunger) &&
    !isBelowRightLimit(s.hydration, BOOST_NEED_THRESHOLD, needRates.hydration);
  applyBoostEntryOrExit(s, boostNeedsMet, out);
  return out;
}

export interface RecoveryRates {
  /** 救援回血速率（/hr，不受 periodFactor 減免）。 */
  readonly recoveryHealthRate: number;
  /** Boost 累計時數速率（`+1` 或 `0`）。 */
  readonly boostAccRate: number;
}

/**
 * 區段內救援回血速率（須於右極限評估之後呼叫）。
 * - `RECOVERY_BOOST`：`+10/hr`，Boost 累計 `+1`。
 * - `NATURAL_RECOVERY` 且需求右極限 `>= 60/60`：Mood 右極限 `>= 70` → `+2.5`；`>= 40` → `+1.25`；否則 `0`。
 */
export function computeRecoveryRates(
  s: RecoveryWorkingState,
  rates: { readonly hunger: number; readonly hydration: number; readonly mood: number },
): RecoveryRates {
  if (s.recoveryState === 'RECOVERY_BOOST') {
    return { recoveryHealthRate: RECOVERY_BOOST_RATE, boostAccRate: 1 };
  }
  if (
    s.recoveryState === 'NATURAL_RECOVERY' &&
    !isBelowRightLimit(s.hunger, NATURAL_RECOVERY_NEED_THRESHOLD, rates.hunger) &&
    !isBelowRightLimit(s.hydration, NATURAL_RECOVERY_NEED_THRESHOLD, rates.hydration)
  ) {
    if (!isBelowRightLimit(s.mood, MOOD_HIGH_RECOVERY_THRESHOLD, rates.mood)) {
      return { recoveryHealthRate: NATURAL_RECOVERY_HIGH_MOOD_RATE, boostAccRate: 0 };
    }
    if (!isBelowRightLimit(s.mood, MOOD_LOW_40_THRESHOLD, rates.mood)) {
      return { recoveryHealthRate: NATURAL_RECOVERY_MID_MOOD_RATE, boostAccRate: 0 };
    }
  }
  return { recoveryHealthRate: 0, boostAccRate: 0 };
}

export function toRecoveryEvents(transitions: readonly RecoveryTransition[], timestamp: number): RecoveryStateChangedEvent[] {
  return transitions.map((t) =>
    Object.freeze({ type: 'RecoveryStateChanged' as const, timestamp, from: t.from, to: t.to }),
  );
}

export interface EvaluateRecoveryStateResult {
  readonly pet: PetState;
  readonly events: readonly GameEvent[];
}

/**
 * 指令後即時重評（P1-4；SPEC-02 §4 第 1 點）：所有改變需求／健康之 `GameCommand` 結算後於 `timestamp` 立即呼叫。
 *
 * - 依 §3.3 步驟 4 靜態門檻評估狀態轉換（`>= 50 - VALUE_EPSILON` 轉 `RECOVERY_BOOST`；PO 決策 §2 #3）。
 * - `mood >= 40` 立即重置 `lowMoodDuration = { 0, 0 }`；`20 <= mood < 40` 重置 `below20Hours = 0`。
 * - 事件時間戳一律為 `timestamp`；無任何變更時回傳原 `pet` 與空事件。
 */
export function evaluateRecoveryState(pet: PetState, timestamp: number): EvaluateRecoveryStateResult {
  assertFiniteTimestamp(timestamp, 'timestamp');
  assertPetState(pet);
  const s: RecoveryWorkingState = {
    hunger: pet.needs.hunger,
    hydration: pet.needs.hydration,
    mood: pet.needs.mood,
    health: pet.health,
    recoveryBoostAccumulatedHours: pet.recoveryBoostAccumulatedHours,
    recoveryState: pet.recoveryState,
  };
  const transitions = applyStaticRecoveryTransitions(s);

  let { below40Hours, below20Hours } = pet.lowMoodDuration;
  if (pet.needs.mood >= MOOD_LOW_40_THRESHOLD - VALUE_EPSILON) {
    below40Hours = 0;
    below20Hours = 0;
  } else if (pet.needs.mood >= MOOD_LOW_20_THRESHOLD - VALUE_EPSILON) {
    below20Hours = 0;
  }
  const lowMoodChanged = below40Hours !== pet.lowMoodDuration.below40Hours || below20Hours !== pet.lowMoodDuration.below20Hours;
  const changed =
    transitions.length > 0 ||
    lowMoodChanged ||
    s.health !== pet.health ||
    s.recoveryBoostAccumulatedHours !== pet.recoveryBoostAccumulatedHours;
  if (!changed) return Object.freeze({ pet, events: Object.freeze([]) });

  const nextPet: PetState = Object.freeze({
    ...pet,
    health: s.health,
    recoveryState: s.recoveryState,
    recoveryBoostAccumulatedHours: s.recoveryBoostAccumulatedHours,
    lowMoodDuration: lowMoodChanged ? Object.freeze({ below40Hours, below20Hours }) : pet.lowMoodDuration,
  });
  return Object.freeze({ pet: nextPet, events: Object.freeze(toRecoveryEvents(transitions, timestamp)) });
}
