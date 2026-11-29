/**
 * Sandbox Tab 2「即時照護與時間模擬器（基礎版）」記憶體內工作階段（SHINUAN-S2-01 派工包 §2.2 第 4 點）。
 *
 * - 所有需求衰退、日夜係數、跨日與時鐘回撥判定一律呼叫 `@shinuan/game-core` 之 `advancePetStateTo` 與本地時間函式；
 *   本檔只負責 Sandbox 虛擬時鐘（快轉／回撥）、測試貓建立與顯示用資料整形（HH:MM:SS 字串）。
 * - 測試貓外觀由 GeneticsEngine 以固定種子產生；Sandbox 不實作任何遊戲規則。
 */
import type { GameEvent, PetNeeds, PetState, ValidatedGameConfig } from '@shinuan/contracts';
import {
  GeneticsEngine,
  TIME_ENGINE_CONSTANTS,
  advancePetStateTo,
  getLocalDateForTimeEngine,
  getLocalTimeOfDayMs,
  getPeriodFactor,
} from '@shinuan/game-core';

/** 快轉按鈕白名單（分鐘）：+15m／+1h／+6h／+24h。 */
export const CARE_FAST_FORWARD_MINUTES = Object.freeze([15, 60, 360, 1440] as const);
export type CareFastForwardMinutes = (typeof CARE_FAST_FORWARD_MINUTES)[number];
/** 時鐘回撥測試：預設回撥 60 分鐘，上限 1440 分鐘。 */
export const CARE_ROLLBACK_DEFAULT_MINUTES = 60;
export const CARE_ROLLBACK_MAX_MINUTES = 1440;
export const CARE_PET_SEED = 'sandbox-care-cat';
export const CARE_PET_ID = 'sandbox-care-pet';
export const CARE_MAX_EVENT_LOG = 20;

const { MS_PER_MINUTE, MS_PER_HOUR, NIGHT_PERIOD_FACTOR } = TIME_ENGINE_CONSTANTS;

export interface CareSession {
  /** Sandbox 虛擬時鐘（UTC ms）；快轉前進、回撥後退。 */
  readonly clockMs: number;
  readonly pet: PetState;
  /** 最近一次操作之事件（由 game-core 回傳原樣轉發）。 */
  readonly lastEvents: readonly GameEvent[];
  /** 最近一次推進之子區段數（traceSegments）。 */
  readonly lastSegmentCount: number;
}

export function createCarePet(config: ValidatedGameConfig, nowMs: number, needs: Partial<PetNeeds> = {}): PetState {
  const generated = new GeneticsEngine(config).generate({ fatherBreed: 'domestic', motherBreed: 'domestic', seed: CARE_PET_SEED });
  return {
    id: CARE_PET_ID,
    name: '照護測試貓',
    microchipId: null,
    ageInDays: 0,
    growthStage: 'adult',
    genetics: generated.genetics,
    basePersonality: generated.basePersonality,
    quirks: generated.quirks,
    memories: { totalPets: 0, totalPlays: 0, foodCategoryCounts: {}, dailyBuckets: {} },
    needs: { hunger: 100, hydration: 100, mood: 100, ...needs },
    health: 100,
    recoveryState: 'NORMAL',
    recoveryBoostAccumulatedHours: 0,
    lowMoodDuration: { below40Hours: 0, below20Hours: 0 },
    isCarePaused: false,
    coins: 0,
    inventory: {},
    lastSimulatedAt: nowMs,
  };
}

export function createCareSession(config: ValidatedGameConfig, nowMs: number, needs?: Partial<PetNeeds>): CareSession {
  return { clockMs: nowMs, pet: createCarePet(config, nowMs, needs), lastEvents: [], lastSegmentCount: 0 };
}

/** 將 Sandbox 虛擬時鐘移至 `clockMs` 並呼叫 game-core `advancePetStateTo`（回撥時由 game-core 判定並發事件）。 */
export function moveCareClock(session: CareSession, clockMs: number, timezoneOffsetMinutes: number): CareSession {
  const result = advancePetStateTo(session.pet, clockMs, timezoneOffsetMinutes, { traceSegments: true });
  return {
    clockMs,
    pet: result.pet,
    lastEvents: result.events.slice(-CARE_MAX_EVENT_LOG),
    lastSegmentCount: result.segments.length,
  };
}

export function fastForwardCare(session: CareSession, minutes: CareFastForwardMinutes, timezoneOffsetMinutes: number): CareSession {
  return moveCareClock(session, session.clockMs + minutes * MS_PER_MINUTE, timezoneOffsetMinutes);
}

export function rollbackCareClock(session: CareSession, minutes: number, timezoneOffsetMinutes: number): CareSession {
  return moveCareClock(session, session.clockMs - minutes * MS_PER_MINUTE, timezoneOffsetMinutes);
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** 顯示用本地時間字串（由 game-core 取得本地日期與當日毫秒數，僅格式化）。 */
function describeLocal(utcMs: number, timezoneOffsetMinutes: number) {
  const tod = Math.floor(getLocalTimeOfDayMs(utcMs, timezoneOffsetMinutes));
  const hours = Math.floor(tod / MS_PER_HOUR);
  const minutes = Math.floor((tod % MS_PER_HOUR) / MS_PER_MINUTE);
  const seconds = Math.floor((tod % MS_PER_MINUTE) / 1000);
  const periodFactor = getPeriodFactor(utcMs, timezoneOffsetMinutes);
  return {
    date: getLocalDateForTimeEngine(utcMs, timezoneOffsetMinutes),
    time: `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`,
    periodFactor,
    isNight: periodFactor === NIGHT_PERIOD_FACTOR,
  };
}

export function describeCareSession(session: CareSession, timezoneOffsetMinutes: number) {
  const { pet } = session;
  return {
    clockMs: session.clockMs,
    timezoneOffsetMinutes,
    clock: describeLocal(session.clockMs, timezoneOffsetMinutes),
    clockBehindLastSimulated: session.clockMs < pet.lastSimulatedAt,
    pet: {
      id: pet.id,
      name: pet.name,
      ageInDays: pet.ageInDays,
      needs: pet.needs,
      health: pet.health,
      recoveryState: pet.recoveryState,
      isCarePaused: pet.isCarePaused,
      lastSimulatedAt: pet.lastSimulatedAt,
      lastSimulatedLocal: describeLocal(pet.lastSimulatedAt, timezoneOffsetMinutes),
    },
    lastEvents: session.lastEvents,
    lastSegmentCount: session.lastSegmentCount,
    fastForwardMinutes: CARE_FAST_FORWARD_MINUTES,
  };
}
