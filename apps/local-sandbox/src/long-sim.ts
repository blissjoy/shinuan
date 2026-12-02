/**
 * Sandbox Tab 4「長時模擬趨勢曲線」（SHINUAN-S4-03；SPEC-04 設計 §1 S4-03 欄、§4 第 3 點；Master PRD v2.1.31 §8.E.2 TC-08／TC-09）。
 *
 * - 一鍵執行 60 天 TC-09 照護情境（A／B-1／B-2／B-3／C，照護排程與起手 Fixture 依 PRD §8.E.2 第 9 項及
 *   PO 2026-12-02 TC-09 勘誤基準）與 365 天固定種子隨機玩家模擬（TC-08 類型：只用免費糧水、CarePause 開關、長期未登入）。
 * - 全部照護指令（`FeedPet`／`DrinkWater`／`PetCat`／`PlayWithPet`／`ToggleCarePause`／`ClaimDailyCheckIn`）與時間推進
 *   一律經由 game-core `GameEngine.dispatchBatch`／`advanceTo`（PO 決策 S4-02 Q4-A）；本檔不含任何衰退、回血、扣血或 Clamp 規則，
 *   只負責組裝排程、依固定間隔取樣四大數值（`Hunger`／`Hydration`／`Mood`／`Health`）與彙整摘要。
 * - 起手 Fixture 直接設定需求／健康／狀態機欄位屬非 GameCommand 之測試工具（與 Tab 2 需求補滿、Tab 4 需求情境預設同性質）。
 * - 365 天玩家行為使用 game-core `createSeededRandom` 固定種子，結果完全可重現（零 `Math.random`）。
 */
import type { GameCommand, PetNeeds, PetState, RecoveryState, ValidatedGameConfig } from '@shinuan/contracts';
import { createInitialDailyLimits, createSeededRandom, type GameEngine } from '@shinuan/game-core';
import { createCarePet } from './care';
import { buildSandboxGameState, createSandboxEngine } from './engine';

export const LONG_SIM_SCENARIOS = Object.freeze(['A', 'B-1', 'B-2', 'B-3', 'C', 'RANDOM-365'] as const);
export type LongSimScenario = (typeof LONG_SIM_SCENARIOS)[number];

export const LONG_SIM_RNG_SEED = 'sandbox-long-sim';
export const LONG_SIM_PLAYER_SEED = 'sandbox-long-sim-player-v1';
export const LONG_SIM_PET_ID = 'sandbox-long-sim-pet';

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const FREE_FOOD = 'free_basic_kibble';
const TREAT = 'shop_freeze_dried';

interface CarePlan {
  readonly kibble: number;
  readonly water: number;
  readonly interactions: number;
  readonly treats?: number;
}

interface ScenarioDefinition {
  readonly title: string;
  readonly description: string;
  readonly days: number;
  /** 取樣間隔（小時）。 */
  readonly sampleIntervalHours: number;
  readonly start: { readonly needs: PetNeeds; readonly health: number; readonly recoveryState: RecoveryState; readonly inventory?: Readonly<Record<string, number>>; readonly coins?: number };
  /** 每日固定照護（本地小時 ➔ 方案）；`RANDOM-365` 改由固定種子產生。 */
  readonly daily: readonly (readonly [number, CarePlan])[];
  /** 首次照護之特殊方案（情境 C 初始救援）。 */
  readonly firstCare?: CarePlan;
}

const NORMAL_START = { needs: { hunger: 80, hydration: 80, mood: 85 }, health: 100, recoveryState: 'NORMAL' as const };
const PLAN_A: CarePlan = { kibble: 2, water: 2, interactions: 2 };
const PLAN_B: CarePlan = { kibble: 3, water: 4, interactions: 3 };

export const LONG_SIM_DEFINITIONS: Readonly<Record<LongSimScenario, ScenarioDefinition>> = Object.freeze({
  A: {
    title: 'TC-09 情境 A（60 天）',
    description: '每日 08:00／20:00 各 2 免費乾糧 + 2 免費飲水 + 2 次互動；正常起始。',
    days: 60,
    sampleIntervalHours: 2,
    start: NORMAL_START,
    daily: [
      [8, PLAN_A],
      [20, PLAN_A],
    ],
  },
  'B-1': {
    title: 'TC-09 子情境 B-1（60 天）',
    description: '每日 08:00 3 免費乾糧 + 4 免費飲水 + 3 次互動；正常起始。',
    days: 60,
    sampleIntervalHours: 2,
    start: NORMAL_START,
    daily: [[8, PLAN_B]],
  },
  'B-2': {
    title: 'TC-09 子情境 B-2（60 天）',
    description: '每日 08:00 3 免費乾糧 + 4 免費飲水 + 3 次互動；低健康 CRITICAL 起始（長期救援）。',
    days: 60,
    sampleIntervalHours: 2,
    start: { needs: { hunger: 30, hydration: 30, mood: 50 }, health: 10, recoveryState: 'CRITICAL' },
    daily: [[8, PLAN_B]],
  },
  'B-3': {
    title: 'TC-09 子情境 B-3（延長至 60 天）',
    description: '每日 08:00 只餵 3 免費乾糧 + 3 免費飲水、不互動；驗證低心情扣血與 40 安全地板。',
    days: 60,
    sampleIntervalHours: 2,
    start: NORMAL_START,
    daily: [[8, { kibble: 3, water: 3, interactions: 0 }]],
  },
  C: {
    title: 'TC-09 情境 C（60 天）',
    description: '3 日未登入救援起手（3 乾糧 + 2 凍乾零食 + 3 飲水 + 10 次互動），之後每日 08:00／20:00 各 2 糧 + 2 水 + 2 互動。',
    days: 60,
    sampleIntervalHours: 2,
    start: { needs: { hunger: 0, hydration: 0, mood: 0 }, health: 10, recoveryState: 'CRITICAL', inventory: { [TREAT]: 2 } },
    firstCare: { kibble: 3, treats: 2, water: 3, interactions: 10 },
    daily: [
      [8, PLAN_A],
      [20, PLAN_A],
    ],
  },
  'RANDOM-365': {
    title: 'TC-08 類型 365 天隨機玩家',
    description: '固定種子隨機玩家：每日 0～3 次登入、只用免費糧水、偶爾簽到、CarePause 開關與數日未登入。',
    days: 365,
    sampleIntervalHours: 12,
    start: { ...NORMAL_START, coins: 200 },
    daily: [],
  },
});

export interface LongSimSample {
  /** 自模擬起點起算之小時數。 */
  readonly hour: number;
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
  readonly health: number;
  readonly recoveryState: RecoveryState;
  readonly isCarePaused: boolean;
  /** `care-pre`／`care-post` 為照護前後取樣；`tick` 為固定間隔取樣。 */
  readonly kind: 'tick' | 'care-pre' | 'care-post';
}

export interface LongSimSummary {
  /**
   * 本次模擬之排程事件批次數（`schedule.length`）；於 `RANDOM-365` 包含照護與 `CarePause` 切換批次，
   * 非實際「登入次數」。
   */
  readonly scheduledCareEvents: number;
  readonly commandsExecuted: number;
  readonly commandsRejected: number;
  readonly minHealth: number;
  readonly maxHealth: number;
  readonly minNeeds: PetNeeds;
  /**
   * 依 `sampleIntervalHours` 取樣間隔（含每次照護前後取樣），於取樣序列中首次觀察到 `health === 100` 之小時數；
   * 非精確交點時間（例如情境 C 精確滿血為 Day 3 12:17:30，2 小時取樣點為 hour 54）。起始即滿血之情境為 `null`。
   */
  readonly firstObservedFullHealthHour: number | null;
  readonly carePauseToggles: number;
  readonly final: { readonly needs: PetNeeds; readonly health: number; readonly recoveryState: RecoveryState; readonly coins: number };
  readonly allFinite: boolean;
}

export interface LongSimResult {
  readonly scenario: LongSimScenario;
  readonly title: string;
  readonly description: string;
  readonly days: number;
  readonly totalHours: number;
  readonly sampleIntervalHours: number;
  readonly startTimestamp: number;
  readonly samples: readonly LongSimSample[];
  readonly summary: LongSimSummary;
}

interface CareEvent {
  readonly timestamp: number;
  readonly commands: readonly GameCommand[];
}

function careCommands(ts: number, plan: CarePlan): GameCommand[] {
  const commands: GameCommand[] = [];
  for (let i = 0; i < plan.kibble; i += 1) commands.push({ type: 'FeedPet', timestamp: ts, itemId: FREE_FOOD });
  for (let i = 0; i < (plan.treats ?? 0); i += 1) commands.push({ type: 'FeedPet', timestamp: ts, itemId: TREAT });
  for (let i = 0; i < plan.water; i += 1) commands.push({ type: 'DrinkWater', timestamp: ts });
  for (let i = 0; i < plan.interactions; i += 1) commands.push({ type: i % 2 === 0 ? 'PetCat' : 'PlayWithPet', timestamp: ts });
  return commands;
}

function fixedSchedule(def: ScenarioDefinition, start: number): CareEvent[] {
  const events: CareEvent[] = [];
  for (let day = 0; day < def.days; day += 1) {
    for (const [hour, plan] of def.daily) {
      // 起點為 Day 1 08:00；每日照護時刻以起點加整數小時表示
      const ts = start + day * DAY + (hour - 8) * HOUR;
      const useFirst = events.length === 0 && def.firstCare !== undefined;
      events.push({ timestamp: ts, commands: careCommands(ts, useFirst ? def.firstCare! : plan) });
    }
  }
  return events;
}

/** 365 天固定種子隨機玩家排程（只產生指令清單；指令結算一律交由 GameEngine）。 */
function randomSchedule(days: number, start: number): CareEvent[] {
  const rng = createSeededRandom(LONG_SIM_PLAYER_SEED);
  const int = (min: number, max: number) => min + Math.floor(rng.next() * (max - min + 1));
  const events: CareEvent[] = [];
  let skipUntilDay = 0;
  let paused = false;
  let pauseUntilDay = 0;
  for (let day = 0; day < days; day += 1) {
    if (day < skipUntilDay) continue;
    if (!paused && day > 0 && rng.next() < 0.03) {
      skipUntilDay = day + int(2, 6);
      continue;
    }
    const logins = int(0, 3);
    const offsets = Array.from({ length: logins }, () => int(0, 14) * HOUR + int(0, 59) * MINUTE).sort((a, b) => a - b);
    let last = -1;
    for (const offset of offsets) {
      const ts = start + day * DAY + (offset <= last ? last + MINUTE : offset);
      last = ts - start - day * DAY;
      if (paused) {
        if (day >= pauseUntilDay) {
          paused = false;
          events.push({ timestamp: ts, commands: [{ type: 'ToggleCarePause', timestamp: ts, enabled: false }] });
        }
        continue;
      }
      if (rng.next() < 0.04) {
        paused = true;
        pauseUntilDay = day + int(1, 4);
        events.push({ timestamp: ts, commands: [{ type: 'ToggleCarePause', timestamp: ts, enabled: true }] });
        continue;
      }
      const commands = careCommands(ts, { kibble: int(0, 3), water: int(0, 4), interactions: int(0, 3) });
      if (rng.next() < 0.35) commands.push({ type: 'ClaimDailyCheckIn', timestamp: ts });
      if (commands.length > 0) events.push({ timestamp: ts, commands });
    }
  }
  return events;
}

function buildEngine(config: ValidatedGameConfig, def: ScenarioDefinition, start: number, timezoneOffsetMinutes: number): GameEngine {
  const base = createCarePet(config, start);
  const pet: PetState = {
    ...base,
    id: LONG_SIM_PET_ID,
    name: '長時模擬貓',
    needs: { ...def.start.needs },
    health: def.start.health,
    recoveryState: def.start.recoveryState,
    coins: def.start.coins ?? 0,
    inventory: { ...(def.start.inventory ?? {}) },
  };
  const state = buildSandboxGameState(pet, createInitialDailyLimits(start, timezoneOffsetMinutes));
  return createSandboxEngine(config, state, start, timezoneOffsetMinutes, LONG_SIM_RNG_SEED);
}

/** 模擬起點：本地 2027-01-01 08:00（固定日期，結果與執行當下時間無關）。 */
export function longSimStartTimestamp(timezoneOffsetMinutes: number): number {
  return Date.UTC(2027, 0, 1, 8, 0) - timezoneOffsetMinutes * MINUTE;
}

export function runLongSimulation(config: ValidatedGameConfig, scenario: LongSimScenario, timezoneOffsetMinutes: number): LongSimResult {
  const def = LONG_SIM_DEFINITIONS[scenario];
  const start = longSimStartTimestamp(timezoneOffsetMinutes);
  const end = start + def.days * DAY;
  const engine = buildEngine(config, def, start, timezoneOffsetMinutes);
  const schedule = scenario === 'RANDOM-365' ? randomSchedule(def.days, start) : fixedSchedule(def, start);
  const samples: LongSimSample[] = [];
  let commandsExecuted = 0;
  let commandsRejected = 0;
  let carePauseToggles = 0;
  let firstObservedFullHealthHour: number | null = null;
  let allFinite = true;

  const record = (ts: number, kind: LongSimSample['kind']): void => {
    const pet = engine.getState().pet;
    const values = [pet.needs.hunger, pet.needs.hydration, pet.needs.mood, pet.health];
    if (!values.every(Number.isFinite)) allFinite = false;
    if (firstObservedFullHealthHour === null && def.start.health < 100 && pet.health === 100) firstObservedFullHealthHour = (ts - start) / HOUR;
    samples.push({
      hour: (ts - start) / HOUR,
      hunger: pet.needs.hunger,
      hydration: pet.needs.hydration,
      mood: pet.needs.mood,
      health: pet.health,
      recoveryState: pet.recoveryState,
      isCarePaused: pet.isCarePaused,
      kind,
    });
  };

  const step = def.sampleIntervalHours * HOUR;
  let nextTick = start;
  const advanceTicksBefore = (limit: number): void => {
    while (nextTick < limit && nextTick <= end) {
      if (nextTick > engine.getState().pet.lastSimulatedAt || nextTick === start) {
        if (nextTick > start) engine.advanceTo(nextTick);
        record(nextTick, 'tick');
      }
      nextTick += step;
    }
  };

  for (const care of schedule) {
    advanceTicksBefore(care.timestamp);
    if (care.timestamp > engine.getState().pet.lastSimulatedAt) engine.advanceTo(care.timestamp);
    record(care.timestamp, 'care-pre');
    const result = engine.dispatchBatch(care.commands);
    for (const outcome of result.outcomes) {
      if (outcome.status === 'executed') commandsExecuted += 1;
      else if (outcome.status === 'rejected') commandsRejected += 1;
      if (outcome.command.type === 'ToggleCarePause' && outcome.status === 'executed') carePauseToggles += 1;
    }
    record(care.timestamp, 'care-post');
  }
  advanceTicksBefore(end + 1);
  if (samples[samples.length - 1]?.hour !== def.days * 24) {
    engine.advanceTo(end);
    record(end, 'tick');
  }

  const pet = engine.getState().pet;
  const min = (key: 'hunger' | 'hydration' | 'mood' | 'health') => Math.min(...samples.map((s) => s[key]));
  return {
    scenario,
    title: def.title,
    description: def.description,
    days: def.days,
    totalHours: def.days * 24,
    sampleIntervalHours: def.sampleIntervalHours,
    startTimestamp: start,
    samples,
    summary: {
      scheduledCareEvents: schedule.length,
      commandsExecuted,
      commandsRejected,
      minHealth: min('health'),
      maxHealth: Math.max(...samples.map((s) => s.health)),
      minNeeds: { hunger: min('hunger'), hydration: min('hydration'), mood: min('mood') },
      firstObservedFullHealthHour,
      carePauseToggles,
      final: { needs: { ...pet.needs }, health: pet.health, recoveryState: pet.recoveryState, coins: pet.coins },
      allFinite,
    },
  };
}
