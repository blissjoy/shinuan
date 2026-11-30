/**
 * Sandbox Tab 2「即時照護與時間模擬器（完整版）」記憶體內工作階段（SHINUAN-S2-01 基礎版；SHINUAN-S2-02 完整版）。
 *
 * - 所有需求衰退、日夜係數、跨日、時鐘回撥、健康扣減／回血、`RecoveryState`、低心情計時與 `CarePause` 判定一律呼叫
 *   `@shinuan/game-core`（`advancePetStateTo`、`evaluateRecoveryState`、`toggleCarePause`）；
 *   本檔只負責 Sandbox 虛擬時鐘（快轉／回撥）、測試貓建立、測試用「需求補滿」指令與顯示用資料整形。
 * - 一鍵演練「3 天未登入 → CRITICAL → 2h Boost → 滿血復活」僅串接上述 game-core 呼叫與固定時間步，零規則計算。
 * - 測試貓外觀由 GeneticsEngine 以固定種子產生；Sandbox 不實作任何遊戲規則。
 */
import type { GameEvent, PetNeeds, PetState, ValidatedGameConfig } from '@shinuan/contracts';
import {
  GeneticsEngine,
  TIME_ENGINE_CONSTANTS,
  advancePetStateTo,
  evaluateRecoveryState,
  getLocalDateForTimeEngine,
  getLocalTimeOfDayMs,
  getPeriodFactor,
  toggleCarePause,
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

const {
  MS_PER_MINUTE,
  MS_PER_HOUR,
  NIGHT_PERIOD_FACTOR,
  HEALTH_MAX,
  RECOVERY_BOOST_MAX_HOURS,
  LOW_MOOD_40_TRIGGER_HOURS,
  LOW_MOOD_20_TRIGGER_HOURS,
} = TIME_ENGINE_CONSTANTS;

/** 一鍵演練固定時間步（僅為演練腳本參數，非遊戲規則）。 */
export const CARE_DRILL_UNATTENDED_HOURS = 72;
export const CARE_DRILL_BOOST_HOURS = 2;
export const CARE_DRILL_CARE_INTERVAL_HOURS = 4;
export const CARE_DRILL_MAX_CARE_ROUNDS = 40;
/** 測試用「需求補滿」指令之設定值（模擬玩家餵食／補水／陪伴至滿值）。 */
export const CARE_FILL_NEEDS: PetNeeds = Object.freeze({ hunger: 100, hydration: 100, mood: 100 });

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

/** 時鐘回撥中（虛擬時鐘早於 lastSimulatedAt）。 */
export function isCareClockBehind(session: CareSession): boolean {
  return session.clockMs < session.pet.lastSimulatedAt;
}

/**
 * 測試用「需求補滿」指令（P1-4）：先以 game-core 推進至虛擬時鐘，再將需求設為滿值，並呼叫 game-core
 * `evaluateRecoveryState` 於同一時間點即時重評狀態機。呼叫端須先確認時鐘未回撥。
 */
export function fillCareNeeds(session: CareSession, timezoneOffsetMinutes: number): CareSession {
  const advanced = advancePetStateTo(session.pet, session.clockMs, timezoneOffsetMinutes, { traceSegments: true });
  const cared: PetState = { ...advanced.pet, needs: CARE_FILL_NEEDS };
  const evaluated = evaluateRecoveryState(cared, session.clockMs);
  return {
    clockMs: session.clockMs,
    pet: evaluated.pet,
    lastEvents: [...advanced.events, ...evaluated.events].slice(-CARE_MAX_EVENT_LOG),
    lastSegmentCount: advanced.segments.length,
  };
}

/** `CarePause` 開關：直接轉呼叫 game-core `toggleCarePause`（以虛擬時鐘為時間點）。 */
export function setCarePause(session: CareSession, enabled: boolean, timezoneOffsetMinutes: number): CareSession {
  const result = toggleCarePause(session.pet, enabled, session.clockMs, timezoneOffsetMinutes);
  return {
    clockMs: session.clockMs,
    pet: result.pet,
    lastEvents: result.events.slice(-CARE_MAX_EVENT_LOG),
    lastSegmentCount: 0,
  };
}

export type CareDrillStageId = 'start' | 'unattended' | 'rescue-care' | 'boost' | 'care-round' | 'full-recovery';

export interface CareDrillStage {
  readonly id: CareDrillStageId;
  readonly label: string;
  readonly clockMs: number;
  readonly pet: CarePetPanel;
  readonly events: readonly GameEvent[];
}

export interface CareDrillResult {
  readonly session: CareSession;
  readonly stages: readonly CareDrillStage[];
  readonly careRounds: number;
  readonly reachedFullRecovery: boolean;
}

/**
 * 一鍵演練「3 天未登入 → CRITICAL → 2h Boost → 滿血復活」（僅串接 game-core 呼叫）：
 * 1. 以注入時鐘建立滿值測試貓；2. 推進 72h（未登入）；3. 需求補滿並即時重評（救援照護）；4. 推進 2h（Boost）；
 * 5. 每 4h 需求補滿一次後推進 4h，直到 game-core 回報 `NORMAL` 且 Health 滿值（上限 40 輪）。
 */
export function runCareRecoveryDrill(config: ValidatedGameConfig, nowMs: number, timezoneOffsetMinutes: number): CareDrillResult {
  const stages: CareDrillStage[] = [];
  const record = (id: CareDrillStageId, label: string, session: CareSession, events: readonly GameEvent[]): void => {
    stages.push({ id, label, clockMs: session.clockMs, pet: describePetPanel(session.pet), events });
  };
  const changes = (events: readonly GameEvent[]) => events.filter((e) => e.type === 'RecoveryStateChanged');
  const isFull = (s: CareSession) => s.pet.recoveryState === 'NORMAL' && s.pet.health === HEALTH_MAX;

  let session = createCareSession(config, nowMs);
  record('start', '起點：滿值測試貓', session, []);

  session = moveCareClock(session, session.clockMs + CARE_DRILL_UNATTENDED_HOURS * MS_PER_HOUR, timezoneOffsetMinutes);
  record('unattended', `${CARE_DRILL_UNATTENDED_HOURS} 小時（3 天）未登入`, session, changes(session.lastEvents));

  session = fillCareNeeds(session, timezoneOffsetMinutes);
  record('rescue-care', '救援照護：需求補滿並即時重評', session, changes(session.lastEvents));

  session = moveCareClock(session, session.clockMs + CARE_DRILL_BOOST_HOURS * MS_PER_HOUR, timezoneOffsetMinutes);
  record('boost', `${CARE_DRILL_BOOST_HOURS} 小時 Boost 後`, session, changes(session.lastEvents));

  let careRounds = 0;
  while (!isFull(session) && careRounds < CARE_DRILL_MAX_CARE_ROUNDS) {
    careRounds += 1;
    session = fillCareNeeds(session, timezoneOffsetMinutes);
    session = moveCareClock(session, session.clockMs + CARE_DRILL_CARE_INTERVAL_HOURS * MS_PER_HOUR, timezoneOffsetMinutes);
    const changed = changes(session.lastEvents);
    if (changed.length > 0) {
      record('care-round', `第 ${careRounds} 輪照護（每 ${CARE_DRILL_CARE_INTERVAL_HOURS} 小時補滿）後`, session, changed);
    }
  }
  const reachedFullRecovery = isFull(session);
  record(
    'full-recovery',
    reachedFullRecovery ? `滿血復活（共 ${careRounds} 輪照護）` : `已達演練輪數上限（${careRounds} 輪）`,
    session,
    [],
  );
  return { session, stages, careRounds, reachedFullRecovery };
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

/** 顯示用：RecoveryState、Boost 進度與低心情面板資料（數值原樣取自 game-core 結果，僅做百分比整形）。 */
export function describePetPanel(pet: PetState) {
  return {
    needs: pet.needs,
    health: pet.health,
    recoveryState: pet.recoveryState,
    isCarePaused: pet.isCarePaused,
    recoveryBoost: {
      accumulatedHours: pet.recoveryBoostAccumulatedHours,
      maxHours: RECOVERY_BOOST_MAX_HOURS,
      percent: (pet.recoveryBoostAccumulatedHours / RECOVERY_BOOST_MAX_HOURS) * 100,
    },
    lowMoodDuration: pet.lowMoodDuration,
    lowMoodTriggerHours: { below40Hours: LOW_MOOD_40_TRIGGER_HOURS, below20Hours: LOW_MOOD_20_TRIGGER_HOURS },
    lastSimulatedAt: pet.lastSimulatedAt,
  };
}

export type CarePetPanel = ReturnType<typeof describePetPanel>;

export function describeCareSession(session: CareSession, timezoneOffsetMinutes: number) {
  const { pet } = session;
  const panel = describePetPanel(pet);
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
      recoveryBoost: panel.recoveryBoost,
      lowMoodDuration: panel.lowMoodDuration,
      lowMoodTriggerHours: panel.lowMoodTriggerHours,
      lastSimulatedAt: pet.lastSimulatedAt,
      lastSimulatedLocal: describeLocal(pet.lastSimulatedAt, timezoneOffsetMinutes),
    },
    lastEvents: session.lastEvents,
    lastSegmentCount: session.lastSegmentCount,
    fastForwardMinutes: CARE_FAST_FORWARD_MINUTES,
  };
}
