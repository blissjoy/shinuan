/**
 * TimeEngine 基礎推進（SHINUAN-S2-01）：0.25h 步長、本地 `00:00`／`07:00`／`23:00` 邊界切割、
 * `Hunger/Hydration = 20, 0` 與 `Mood = 0` 精確交點切割、本地跨日 `ageInDays` 與需求衰退
 * （Master PRD v2.1.31 §8.C.1 步驟 1～3、§10.2 #2；SPEC-02 設計 §3；派工包 §2.1／§2.2；PO 決策 §4 Q1 = B、Q2）。
 *
 * - 純函式、不可變：不修改輸入 `pet`，回傳凍結之 `{ pet, events, segments }`。
 * - 時間與時區全部由呼叫端注入（`targetTimestamp`、`timezoneOffsetMinutes`），零主機時鐘／時區依賴。
 * - 本單不處理 `health`、`recoveryState`、`lowMoodDuration`、`recoveryBoostAccumulatedHours`（原樣保留，屬 S2-02）。
 */
import type {
  ClockRollbackDetectedEvent,
  DayRolledOverEvent,
  GameEvent,
  NeedsUpdatedEvent,
  PetNeeds,
  PetState,
  TimeSimulatedEvent,
} from '@shinuan/contracts';
import { NEED_MAX, NEED_MIN, TIME_ENGINE_CONSTANTS, type PeriodFactor } from './constants';
import { TimeEngineError } from './errors';
import {
  assertFiniteTimestamp,
  assertSupportedTimestamp,
  assertTimezoneOffsetMinutes,
  findNextClockBoundaryMs,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getPeriodFactor,
} from './local-time';
import { S2_01_NEED_THRESHOLDS, computeSignedCrossingMs, isBelowRightLimit, snapToThresholds } from './threshold-crossing';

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
  HEALTH_MAX,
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
  readonly field: NeedField;
  readonly threshold: number;
}

export interface TimeSegmentRates {
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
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
}

export interface AdvancePetStateResult {
  readonly pet: PetState;
  readonly events: readonly GameEvent[];
  readonly segments: readonly TimeSegmentTrace[];
}

// ---------------------------------------------------------------------------
// 輸入檢核（Fail-Closed）
// ---------------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function failPet(detail: string): never {
  throw new TimeEngineError('INVALID_PET_STATE', `pet ${detail}.`);
}

function assertNeedValue(value: unknown, field: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < NEED_MIN || value > NEED_MAX) {
    failPet(`needs.${field} must be a finite number within ${NEED_MIN}..${NEED_MAX}`);
  }
}

function assertPetState(pet: unknown): asserts pet is PetState {
  if (!isPlainObject(pet)) failPet('must be an object');
  const needs = pet['needs'];
  if (!isPlainObject(needs)) failPet('needs must be an object');
  assertNeedValue(needs['hunger'], 'hunger');
  assertNeedValue(needs['hydration'], 'hydration');
  assertNeedValue(needs['mood'], 'mood');
  const health = pet['health'];
  if (typeof health !== 'number' || !Number.isFinite(health) || health < HEALTH_MIN_FLOOR || health > HEALTH_MAX) {
    failPet(`health must be a finite number within ${HEALTH_MIN_FLOOR}..${HEALTH_MAX}`);
  }
  const ageInDays = pet['ageInDays'];
  if (typeof ageInDays !== 'number' || !Number.isSafeInteger(ageInDays) || ageInDays < 0) {
    failPet('ageInDays must be a non-negative safe integer');
  }
  if (typeof pet['isCarePaused'] !== 'boolean') failPet('isCarePaused must be a boolean');
  assertFiniteTimestamp(pet['lastSimulatedAt'], 'pet.lastSimulatedAt');
}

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

const NEED_FIELDS: readonly NeedField[] = Object.freeze(['hunger', 'hydration', 'mood'] as const);

function clampNeed(value: number): number {
  return Math.min(NEED_MAX, Math.max(NEED_MIN, value));
}

const EMPTY_EVENTS: readonly GameEvent[] = Object.freeze([]);
const EMPTY_SEGMENTS: readonly TimeSegmentTrace[] = Object.freeze([]);

function unchanged(pet: PetState, events: readonly GameEvent[] = EMPTY_EVENTS): AdvancePetStateResult {
  return Object.freeze({ pet, events, segments: EMPTY_SEGMENTS });
}

/** 安全防呆迴圈上限：步長區段 + 時鐘邊界區段 + 門檻交點／貼齊次數 + 寬裕常數。 */
function computeIterationLimit(durationMs: number): number {
  const steps = Math.ceil(durationMs / MAX_SIMULATION_STEP_MS);
  const days = Math.ceil(durationMs / MS_PER_DAY) + 1;
  return steps + 3 * days + 64;
}

// ---------------------------------------------------------------------------
// advancePetStateTo（唯一 Canonical Export）
// ---------------------------------------------------------------------------

/**
 * 將寵物需求狀態推進至 `targetTimestamp`（注入時區 `timezoneOffsetMinutes`）。
 *
 * 1. 非有限數／非法 `pet`／非法時區偏移／超出 0000～9999 本地年份 → 拋 `TimeEngineError`。
 * 2. 時鐘回撥（`targetTimestamp < pet.lastSimulatedAt`）→ 不改 `pet`，回傳一筆 `ClockRollbackDetectedEvent`。
 * 3. `pet.isCarePaused === true` → 完全凍結，不改 `lastSimulatedAt`，回傳空事件。
 * 4. 零時間差（`targetTimestamp - lastSimulatedAt <= TIME_EPSILON_MS`）→ 不執行模擬區段、回傳原 `pet` 與空事件
 *    （不推進 `lastSimulatedAt`，避免反覆微小呼叫遺失衰退時間）。
 * 5. 正常推進 → 依序 `DayRolledOverEvent × n`、`TimeSimulatedEvent`、`NeedsUpdatedEvent`。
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

  const thresholds: Readonly<Record<NeedField, readonly number[]>> = S2_01_NEED_THRESHOLDS;
  const needs: { hunger: number; hydration: number; mood: number } = {
    hunger: pet.needs.hunger,
    hydration: pet.needs.hydration,
    mood: pet.needs.mood,
  };
  let ageInDays = pet.ageInDays;
  let t = fromTimestamp;
  let currentLocalDate = getLocalDateForTimeEngine(t, timezoneOffsetMinutes);
  const dayEvents: DayRolledOverEvent[] = [];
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
    const rates = computeNeedRates(needs, periodFactor);
    const clockBoundary = findNextClockBoundaryMs(t, timezoneOffsetMinutes);
    const stepEnd = t + MAX_SIMULATION_STEP_MS;
    const tMax = Math.min(targetTimestamp, stepEnd, clockBoundary);

    // 收集候選交點（Signed Rate Threshold Crossing）。
    const crossings: { readonly field: NeedField; readonly threshold: number; readonly at: number }[] = [];
    let snappedNow = false;
    for (const field of NEED_FIELDS) {
      for (const threshold of thresholds[field]) {
        const at = computeSignedCrossingMs(t, tMax, needs[field], threshold, rates[field]);
        if (at === null) continue;
        if (at <= t) {
          // PO 決策 §4 Q1 = B：ULP 吸收 → 當下貼齊精確門檻並重算斜率，不執行零時間區段。
          needs[field] = threshold;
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

    const needsAtStart: PetNeeds = Object.freeze({ ...needs });
    const durationHours = (tNext - t) / MS_PER_HOUR;
    const hits: TimeSegmentThresholdHit[] = [];
    for (const field of NEED_FIELDS) {
      const hit = crossings.find((c) => c.field === field && c.at === tNext);
      if (hit !== undefined) {
        // 交點處貼齊精確門檻（SPEC-02 §3.3 步驟 3）。
        needs[field] = hit.threshold;
        hits.push(Object.freeze({ field, threshold: hit.threshold }));
      } else {
        needs[field] = clampNeed(snapToThresholds(needs[field] + rates[field] * durationHours, thresholds[field]));
      }
    }

    // 跨日：以子區段起訖本地日期是否改變判定（PO 決策 §4 Q2）。
    const nextLocalDate = getLocalDateForTimeEngine(tNext, timezoneOffsetMinutes);
    const dayRolledOver = nextLocalDate !== currentLocalDate;
    if (dayRolledOver) {
      ageInDays += 1;
      dayEvents.push(
        Object.freeze({
          type: 'DayRolledOver',
          timestamp: getLocalDayStartUtcMs(tNext, timezoneOffsetMinutes),
          fromLocalDate: currentLocalDate,
          toLocalDate: nextLocalDate,
        }),
      );
      currentLocalDate = nextLocalDate;
    }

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
          lowNeedActive: rates.lowNeedActive,
          rates: Object.freeze({ hunger: rates.hunger, hydration: rates.hydration, mood: rates.mood }),
          needsAtStart,
          needsAtEnd: Object.freeze({ ...needs }),
          endReasons: Object.freeze(endReasons),
          thresholdHits: Object.freeze(hits),
          snappedAtStart: Object.freeze(pendingSnaps),
          dayRolledOver,
        }),
      );
    }
    pendingSnaps = [];
    t = tNext;
  }

  const finalNeeds: PetNeeds = Object.freeze({ hunger: needs.hunger, hydration: needs.hydration, mood: needs.mood });
  const nextPet: PetState = Object.freeze({
    ...pet,
    needs: finalNeeds,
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
    health: pet.health,
  });
  return Object.freeze({
    pet: nextPet,
    events: Object.freeze([...dayEvents, timeSimulated, needsUpdated]),
    segments: traceSegments ? Object.freeze(segments) : EMPTY_SEGMENTS,
  });
}
