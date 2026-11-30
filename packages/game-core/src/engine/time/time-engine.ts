/**
 * TimeEngine 完整版（SHINUAN-S2-01 基礎推進 ＋ SHINUAN-S2-02 精確交點切割、MoodHealthPenalty、RecoveryState）
 * （Master PRD v2.1.31 §8.C.1 步驟 1～5、§10.2 #2；SPEC-02 設計 §3、§4；PO 決策 S2-01 §4 Q1 = B、Q2；PO 決策 S2-02 §2）。
 *
 * - 純函式、不可變：不修改輸入 `pet`，回傳凍結之 `{ pet, events, segments }`。
 * - 時間與時區全部由呼叫端注入（`targetTimestamp`、`timezoneOffsetMinutes`），零主機時鐘／時區依賴。
 * - 每個子區段 `[t_start, t_next]`：
 *   1. 區段起點右極限評估（需求斜率 → 低心情計時 → `RecoveryState` 右極限轉換 → 救援回血 → 扣血與 40／10 地板）；
 *   2. 全 12 組門檻（需求 60／50／20／0、Mood 70／40／20／0、Health 100／40／10、`below40Hours` 72、`below20Hours` 48、
 *      Boost 2.0）以 `computeSignedCrossingMs` 收集候選交點並取最早者；
 *   3. 線性推進並於交點貼齊精確門檻、Clamp；
 *   4. 區段終點靜態評估（SPEC-02 §3.3 步驟 4）與本地跨日判定。
 * - 事件順序（PO 決策 S2-02 §2 #2）：`DayRolledOver`／`RecoveryStateChanged` 依時間順序在前，結尾固定 `TimeSimulated` → `NeedsUpdated`。
 */
import type {
  ClockRollbackDetectedEvent,
  GameEvent,
  LowMoodDuration,
  NeedsUpdatedEvent,
  PetNeeds,
  PetState,
  RecoveryState,
  TimeSimulatedEvent,
} from '@shinuan/contracts';
import { NEED_MAX, NEED_MIN, TIME_ENGINE_CONSTANTS, type PeriodFactor } from './constants';
import { TimeEngineError } from './errors';
import {
  computeEffectiveMoodHealthRate,
  computeLowMoodSegment,
  computeStarvationHealthRate,
} from './health-penalty';
import {
  assertFiniteTimestamp,
  assertSupportedTimestamp,
  assertTimezoneOffsetMinutes,
  findNextClockBoundaryMs,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getPeriodFactor,
} from './local-time';
import { assertPetState, isPlainObject } from './pet-guard';
import {
  applyRightLimitRecoveryTransitions,
  applyStaticRecoveryTransitions,
  computeRecoveryRates,
  toRecoveryEvents,
  type RecoveryWorkingState,
} from './recovery-state';
import {
  TIME_ENGINE_THRESHOLDS,
  TIME_THRESHOLD_FIELDS,
  computeSignedCrossingMs,
  isBelowRightLimit,
  snapToThresholds,
  type TimeThresholdField,
} from './threshold-crossing';

export { TimeEngineError } from './errors';
export type { TimeEngineErrorCode } from './errors';

const {
  MS_PER_HOUR,
  MS_PER_DAY,
  MAX_SIMULATION_STEP_MS,
  VALUE_EPSILON,
  TIME_EPSILON_MS,
  HUNGER_DECAY_PER_HOUR,
  HYDRATION_DECAY_PER_HOUR,
  MOOD_BASE_DECAY_PER_HOUR,
  MOOD_LOW_NEED_EXTRA_DECAY_PER_HOUR,
  LOW_NEED_THRESHOLD,
  HEALTH_MIN_FLOOR,
  HEALTH_MOOD_SAFE_FLOOR,
  HEALTH_MAX,
  RECOVERY_BOOST_MAX_HOURS,
} = TIME_ENGINE_CONSTANTS;

// ---------------------------------------------------------------------------
// 型別
// ---------------------------------------------------------------------------

export interface AdvancePetStateOptions {
  /** 開啟時輸出每個子區段之起訖時間、斜率與轉換點（預設關閉，回傳空陣列）。 */
  readonly traceSegments?: boolean;
}

export type NeedField = keyof PetNeeds;

export type TimeSegmentEndReason = 'target' | 'max-step' | 'clock-boundary' | 'threshold';

export interface TimeSegmentThresholdHit {
  /** S2-01 僅需求欄位；S2-02 擴充 `health`、低心情計時與 Boost 累計。 */
  readonly field: TimeThresholdField;
  readonly threshold: number;
}

export interface TimeSegmentRates {
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
}

/** 區段內健康、低心情計時與 Boost 累計之速率（S2-02；/hr）。 */
export interface TimeSegmentHealthRates {
  /** 步驟 4 飢餓／缺水扣血（`-2.0` 或 `0`）。 */
  readonly starvation: number;
  /** 步驟 4.5 未套 40 地板之低心情扣血（`0`、`-0.05`、`-0.1`）。 */
  readonly rawMood: number;
  /** 套用 40 地板後實際生效之低心情扣血。 */
  readonly effectiveMood: number;
  /** 步驟 5 救援回血（`+10`、`+2.5`、`+1.25` 或 `0`）。 */
  readonly recovery: number;
  /** Health 淨速率。 */
  readonly net: number;
  readonly below40Hours: number;
  readonly below20Hours: number;
  readonly recoveryBoostAccumulatedHours: number;
}

/** 單一子區段 `[fromTimestamp, toTimestamp]` 追蹤紀錄（斜率於開區間內恆定）。 */
export interface TimeSegmentTrace {
  readonly fromTimestamp: number;
  readonly toTimestamp: number;
  readonly durationHours: number;
  readonly periodFactor: PeriodFactor;
  readonly lowNeedActive: boolean;
  readonly rates: TimeSegmentRates;
  readonly needsAtStart: PetNeeds;
  readonly needsAtEnd: PetNeeds;
  /** 區段終點成因（可能同時多項）。 */
  readonly endReasons: readonly TimeSegmentEndReason[];
  /** 於區段終點精確抵達之門檻。 */
  readonly thresholdHits: readonly TimeSegmentThresholdHit[];
  /** 區段起點因 IEEE 754 ULP 吸收而當下貼齊之門檻（PO 決策 §4 Q1 = B；不建立零時間區段）。 */
  readonly snappedAtStart: readonly TimeSegmentThresholdHit[];
  /** 本區段起訖本地日期是否改變（PO 決策 §4 Q2）。 */
  readonly dayRolledOver: boolean;
  // ---- S2-02 擴充（向下相容新增欄位） ----
  /** 區段內（右極限評估後）之救援狀態。 */
  readonly recoveryState: RecoveryState;
  readonly healthRates: TimeSegmentHealthRates;
  readonly healthAtStart: number;
  readonly healthAtEnd: number;
  readonly lowMoodDurationAtStart: LowMoodDuration;
  readonly lowMoodDurationAtEnd: LowMoodDuration;
  readonly recoveryBoostAccumulatedHoursAtStart: number;
  readonly recoveryBoostAccumulatedHoursAtEnd: number;
}

export interface AdvancePetStateResult {
  readonly pet: PetState;
  readonly events: readonly GameEvent[];
  readonly segments: readonly TimeSegmentTrace[];
}

// ---------------------------------------------------------------------------
// 輸入檢核（Fail-Closed）
// ---------------------------------------------------------------------------

function parseOptions(options: unknown): boolean {
  if (options === undefined) return false;
  if (!isPlainObject(options)) {
    throw new TimeEngineError('INVALID_OPTIONS', 'options must be an object when provided.');
  }
  const trace = options['traceSegments'];
  if (trace === undefined) return false;
  if (typeof trace !== 'boolean') {
    throw new TimeEngineError('INVALID_OPTIONS', 'options.traceSegments must be a boolean when provided.');
  }
  return trace;
}

// ---------------------------------------------------------------------------
// 斜率（全數由 t_start + 0⁺ 決定；SPEC-02 §3.3 步驟 1）
// ---------------------------------------------------------------------------

interface NeedRates extends TimeSegmentRates {
  readonly lowNeedActive: boolean;
}

function computeNeedRates(needs: PetNeeds, periodFactor: PeriodFactor): NeedRates {
  const hunger = needs.hunger > VALUE_EPSILON ? -HUNGER_DECAY_PER_HOUR * periodFactor : 0;
  const hydration = needs.hydration > VALUE_EPSILON ? -HYDRATION_DECAY_PER_HOUR * periodFactor : 0;
  const lowNeedActive =
    isBelowRightLimit(needs.hunger, LOW_NEED_THRESHOLD, hunger) ||
    isBelowRightLimit(needs.hydration, LOW_NEED_THRESHOLD, hydration);
  const mood =
    needs.mood > VALUE_EPSILON
      ? -(MOOD_BASE_DECAY_PER_HOUR + (lowNeedActive ? MOOD_LOW_NEED_EXTRA_DECAY_PER_HOUR : 0)) * periodFactor
      : 0;
  return { hunger, hydration, mood, lowNeedActive };
}

const EMPTY_EVENTS: readonly GameEvent[] = Object.freeze([]);
const EMPTY_SEGMENTS: readonly TimeSegmentTrace[] = Object.freeze([]);

function unchanged(pet: PetState, events: readonly GameEvent[] = EMPTY_EVENTS): AdvancePetStateResult {
  return Object.freeze({ pet, events, segments: EMPTY_SEGMENTS });
}

/** 安全防呆迴圈上限（PO 決策 S2-02 §2 #5：至少 `steps + 3 * days + 128`）。 */
function computeIterationLimit(durationMs: number): number {
  const steps = Math.ceil(durationMs / MAX_SIMULATION_STEP_MS);
  const days = Math.ceil(durationMs / MS_PER_DAY) + 1;
  return steps + 3 * days + 256;
}

/** 模擬中之可變工作狀態。 */
interface SimState extends RecoveryWorkingState {
  below40Hours: number;
  below20Hours: number;
}

type FieldRates = Record<TimeThresholdField, number>;

function readField(s: SimState, field: TimeThresholdField): number {
  return s[field];
}

function writeField(s: SimState, field: TimeThresholdField, value: number): void {
  s[field] = value;
}

function clampField(field: TimeThresholdField, value: number): number {
  switch (field) {
    case 'hunger':
    case 'hydration':
    case 'mood':
      return Math.min(NEED_MAX, Math.max(NEED_MIN, value));
    case 'health':
      return Math.min(HEALTH_MAX, Math.max(HEALTH_MIN_FLOOR, value));
    case 'recoveryBoostAccumulatedHours':
      return Math.min(RECOVERY_BOOST_MAX_HOURS, Math.max(0, value));
    case 'below40Hours':
    case 'below20Hours':
      return Math.max(0, value);
  }
}

interface SegmentRates {
  readonly need: NeedRates;
  readonly field: FieldRates;
  readonly health: TimeSegmentHealthRates;
}

/**
 * 區段起點右極限評估（SPEC-02 §3.3 步驟 1）：依序決定需求斜率、低心情計時（含重置）、`RecoveryState` 右極限轉換、
 * 救援回血、飢餓扣血與 40 地板。直接修改 `s`（低心情計時重置、狀態轉換），回傳斜率與本時間點之狀態轉換。
 */
function evaluateSegmentStart(s: SimState, periodFactor: PeriodFactor) {
  const need = computeNeedRates({ hunger: s.hunger, hydration: s.hydration, mood: s.mood }, periodFactor);
  const lowMood = computeLowMoodSegment(s.mood, need.mood, { below40Hours: s.below40Hours, below20Hours: s.below20Hours });
  s.below40Hours = lowMood.below40Hours;
  s.below20Hours = lowMood.below20Hours;

  // 若維持 NORMAL（無回血）之淨扣血速率：用於 NORMAL → CRITICAL 之 Health = 40 右極限判定。
  const starvationNow = computeStarvationHealthRate(need.lowNeedActive, s.health);
  const normalHealthRate = starvationNow + computeEffectiveMoodHealthRate(lowMood.rawMoodHealthRate, s.health, starvationNow);
  const transitions = applyRightLimitRecoveryTransitions(s, need, normalHealthRate);

  const recovery = computeRecoveryRates(s, need);
  const starvation = computeStarvationHealthRate(need.lowNeedActive, s.health);
  const effectiveMood = computeEffectiveMoodHealthRate(
    lowMood.rawMoodHealthRate,
    s.health,
    starvation + recovery.recoveryHealthRate,
  );
  const net = starvation + effectiveMood + recovery.recoveryHealthRate;

  const health: TimeSegmentHealthRates = Object.freeze({
    starvation,
    rawMood: lowMood.rawMoodHealthRate,
    effectiveMood,
    recovery: recovery.recoveryHealthRate,
    net,
    below40Hours: lowMood.below40Rate,
    below20Hours: lowMood.below20Rate,
    recoveryBoostAccumulatedHours: recovery.boostAccRate,
  });
  const field: FieldRates = {
    hunger: need.hunger,
    hydration: need.hydration,
    mood: need.mood,
    health: net,
    below40Hours: lowMood.below40Rate,
    below20Hours: lowMood.below20Rate,
    recoveryBoostAccumulatedHours: recovery.boostAccRate,
  };
  return { rates: { need, field, health } as SegmentRates, transitions };
}

function snapshotNeeds(s: SimState): PetNeeds {
  return Object.freeze({ hunger: s.hunger, hydration: s.hydration, mood: s.mood });
}

function snapshotLowMood(s: SimState): LowMoodDuration {
  return Object.freeze({ below40Hours: s.below40Hours, below20Hours: s.below20Hours });
}

// ---------------------------------------------------------------------------
// advancePetStateTo（唯一 Canonical Export）
// ---------------------------------------------------------------------------

/**
 * 將寵物狀態推進至 `targetTimestamp`（注入時區 `timezoneOffsetMinutes`）。
 *
 * 1. 非有限數／非法 `pet`／非法時區偏移／超出 0000～9999 本地年份 → 拋 `TimeEngineError`。
 * 2. 時鐘回撥（`targetTimestamp < pet.lastSimulatedAt`）→ 不改 `pet`，回傳一筆 `ClockRollbackDetectedEvent`。
 * 3. `pet.isCarePaused === true` → 完全凍結，不改 `lastSimulatedAt`，回傳空事件。
 * 4. 零時間差（`targetTimestamp - lastSimulatedAt <= TIME_EPSILON_MS`）→ 不執行模擬區段、回傳原 `pet` 與空事件。
 * 5. 正常推進 → 依時間順序之 `DayRolledOverEvent`／`RecoveryStateChangedEvent`，結尾 `TimeSimulatedEvent` → `NeedsUpdatedEvent`。
 */
export function advancePetStateTo(
  pet: PetState,
  targetTimestamp: number,
  timezoneOffsetMinutes: number,
  options?: AdvancePetStateOptions,
): AdvancePetStateResult {
  assertFiniteTimestamp(targetTimestamp, 'targetTimestamp');
  assertTimezoneOffsetMinutes(timezoneOffsetMinutes);
  assertPetState(pet);
  const traceSegments = parseOptions(options);
  const fromTimestamp = pet.lastSimulatedAt;
  assertSupportedTimestamp(fromTimestamp, timezoneOffsetMinutes, 'pet.lastSimulatedAt');
  assertSupportedTimestamp(targetTimestamp, timezoneOffsetMinutes, 'targetTimestamp');

  // 時鐘回撥（PRD §10.2 #2）：優先於 CarePause 判定，仍發事件。
  if (targetTimestamp < fromTimestamp) {
    const rollback: ClockRollbackDetectedEvent = Object.freeze({
      type: 'ClockRollbackDetected',
      timestamp: targetTimestamp,
      lastKnownTimestamp: fromTimestamp,
      observedTimestamp: targetTimestamp,
    });
    return unchanged(pet, Object.freeze([rollback]));
  }
  // CarePause 凍結守衛（SPEC-02 §3.2 第 4 點）。
  if (pet.isCarePaused) return unchanged(pet);
  // 零時間差。
  if (targetTimestamp - fromTimestamp <= TIME_EPSILON_MS) return unchanged(pet);

  const s: SimState = {
    hunger: pet.needs.hunger,
    hydration: pet.needs.hydration,
    mood: pet.needs.mood,
    health: pet.health,
    recoveryBoostAccumulatedHours: pet.recoveryBoostAccumulatedHours,
    recoveryState: pet.recoveryState,
    below40Hours: pet.lowMoodDuration.below40Hours,
    below20Hours: pet.lowMoodDuration.below20Hours,
  };
  let ageInDays = pet.ageInDays;
  let t = fromTimestamp;
  let currentLocalDate = getLocalDateForTimeEngine(t, timezoneOffsetMinutes);
  const timeline: GameEvent[] = [];
  const segments: TimeSegmentTrace[] = [];
  let pendingSnaps: TimeSegmentThresholdHit[] = [];
  const iterationLimit = computeIterationLimit(targetTimestamp - fromTimestamp);
  let iterations = 0;

  while (t < targetTimestamp) {
    iterations += 1;
    if (iterations > iterationLimit) {
      throw new TimeEngineError('SIMULATION_LOOP_LIMIT', `TimeEngine exceeded the safety iteration limit (${iterationLimit}).`);
    }

    const periodFactor = getPeriodFactor(t, timezoneOffsetMinutes);
    const startEval = evaluateSegmentStart(s, periodFactor);
    timeline.push(...toRecoveryEvents(startEval.transitions, t));
    const { rates } = startEval;
    const clockBoundary = findNextClockBoundaryMs(t, timezoneOffsetMinutes);
    const stepEnd = t + MAX_SIMULATION_STEP_MS;
    const tMax = Math.min(targetTimestamp, stepEnd, clockBoundary);

    // 收集候選交點（Signed Rate Threshold Crossing；全 12 組門檻）。
    const crossings: { readonly field: TimeThresholdField; readonly threshold: number; readonly at: number }[] = [];
    let snappedNow = false;
    for (const field of TIME_THRESHOLD_FIELDS) {
      for (const threshold of TIME_ENGINE_THRESHOLDS[field]) {
        const at = computeSignedCrossingMs(t, tMax, readField(s, field), threshold, rates.field[field]);
        if (at === null) continue;
        if (at <= t) {
          // PO 決策 S2-01 §4 Q1 = B：ULP 吸收 → 當下貼齊精確門檻並重算斜率，不執行零時間區段。
          writeField(s, field, threshold);
          pendingSnaps.push(Object.freeze({ field, threshold }));
          snappedNow = true;
          break;
        }
        crossings.push({ field, threshold, at });
      }
    }
    if (snappedNow) continue;

    let tNext = tMax;
    for (const c of crossings) if (c.at < tNext) tNext = c.at;

    const needsAtStart = snapshotNeeds(s);
    const healthAtStart = s.health;
    const lowMoodAtStart = snapshotLowMood(s);
    const boostAtStart = s.recoveryBoostAccumulatedHours;
    const segmentState = s.recoveryState;
    const durationHours = (tNext - t) / MS_PER_HOUR;
    const hits: TimeSegmentThresholdHit[] = [];
    for (const field of TIME_THRESHOLD_FIELDS) {
      const hit = crossings.find((c) => c.field === field && c.at === tNext);
      if (hit !== undefined) {
        // 交點處貼齊精確門檻（SPEC-02 §3.3 步驟 3）。
        writeField(s, field, hit.threshold);
        hits.push(Object.freeze({ field, threshold: hit.threshold }));
      } else {
        const advanced = readField(s, field) + rates.field[field] * durationHours;
        writeField(s, field, clampField(field, snapToThresholds(advanced, TIME_ENGINE_THRESHOLDS[field])));
      }
    }
    // 僅低心情扣血作用時，Health 嚴格受 40 地板保護（PRD §8.C.1 步驟 4.5）。
    if (
      rates.health.effectiveMood < 0 &&
      rates.health.starvation === 0 &&
      rates.health.recovery === 0 &&
      healthAtStart >= HEALTH_MOOD_SAFE_FLOOR
    ) {
      s.health = Math.max(HEALTH_MOOD_SAFE_FLOOR, s.health);
    }

    // 跨日：以子區段起訖本地日期是否改變判定（PO 決策 S2-01 §4 Q2）。
    const nextLocalDate = getLocalDateForTimeEngine(tNext, timezoneOffsetMinutes);
    const dayRolledOver = nextLocalDate !== currentLocalDate;
    if (dayRolledOver) {
      ageInDays += 1;
      timeline.push(
        Object.freeze({
          type: 'DayRolledOver',
          timestamp: getLocalDayStartUtcMs(tNext, timezoneOffsetMinutes),
          fromLocalDate: currentLocalDate,
          toLocalDate: nextLocalDate,
        }),
      );
      currentLocalDate = nextLocalDate;
    }

    // 區段終點靜態評估（SPEC-02 §3.3 步驟 4）。
    timeline.push(...toRecoveryEvents(applyStaticRecoveryTransitions(s), tNext));

    if (traceSegments) {
      const endReasons: TimeSegmentEndReason[] = [];
      if (tNext === targetTimestamp) endReasons.push('target');
      if (tNext === stepEnd) endReasons.push('max-step');
      if (tNext === clockBoundary) endReasons.push('clock-boundary');
      if (hits.length > 0) endReasons.push('threshold');
      segments.push(
        Object.freeze({
          fromTimestamp: t,
          toTimestamp: tNext,
          durationHours,
          periodFactor,
          lowNeedActive: rates.need.lowNeedActive,
          rates: Object.freeze({ hunger: rates.need.hunger, hydration: rates.need.hydration, mood: rates.need.mood }),
          needsAtStart,
          needsAtEnd: snapshotNeeds(s),
          endReasons: Object.freeze(endReasons),
          thresholdHits: Object.freeze(hits),
          snappedAtStart: Object.freeze(pendingSnaps),
          dayRolledOver,
          recoveryState: segmentState,
          healthRates: rates.health,
          healthAtStart,
          healthAtEnd: s.health,
          lowMoodDurationAtStart: lowMoodAtStart,
          lowMoodDurationAtEnd: snapshotLowMood(s),
          recoveryBoostAccumulatedHoursAtStart: boostAtStart,
          recoveryBoostAccumulatedHoursAtEnd: s.recoveryBoostAccumulatedHours,
        }),
      );
    }
    pendingSnaps = [];
    t = tNext;
  }

  const finalNeeds = snapshotNeeds(s);
  const lowMoodUnchanged =
    s.below40Hours === pet.lowMoodDuration.below40Hours && s.below20Hours === pet.lowMoodDuration.below20Hours;
  const nextPet: PetState = Object.freeze({
    ...pet,
    needs: finalNeeds,
    health: s.health,
    recoveryState: s.recoveryState,
    recoveryBoostAccumulatedHours: s.recoveryBoostAccumulatedHours,
    lowMoodDuration: lowMoodUnchanged ? pet.lowMoodDuration : snapshotLowMood(s),
    ageInDays,
    lastSimulatedAt: targetTimestamp,
  });
  const timeSimulated: TimeSimulatedEvent = Object.freeze({
    type: 'TimeSimulated',
    timestamp: targetTimestamp,
    fromTimestamp,
    toTimestamp: targetTimestamp,
  });
  const needsUpdated: NeedsUpdatedEvent = Object.freeze({
    type: 'NeedsUpdated',
    timestamp: targetTimestamp,
    needs: finalNeeds,
    health: s.health,
  });
  return Object.freeze({
    pet: nextPet,
    events: Object.freeze([...timeline, timeSimulated, needsUpdated]),
    segments: traceSegments ? Object.freeze(segments) : EMPTY_SEGMENTS,
  });
}
