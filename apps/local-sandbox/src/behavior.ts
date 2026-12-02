/**
 * Sandbox Tab 4「行為互動與冷卻驗證」記憶體內工作階段（SHINUAN-S4-01；SPEC-04 設計 §1 Tab 4 欄、§2；SHINUAN-S4-02 統一接軌 GameEngine）。
 *
 * - 與 Tab 1～3 完全隔離：獨立 `behaviorSession`、獨立虛擬時鐘、獨立確定性亂數（固定種子）與執行期仲裁狀態。
 * - S4-02 Q4-A：`PokePet`／`TriggerLanding`／`FeedPet`／`DrinkWater`／`PetCat`／`PlayWithPet` 與時間推進一律經由
 *   `@shinuan/game-core` `GameEngine`（`dispatch`／`advanceTo`：D-B01 日結 ➔ 冷卻旗標 ➔ 指令結算 ➔ 30 日記憶與人格 ➔ P1-4 ➔
 *   單次行為仲裁 ➔ 唯讀 PetViewModel），與 `apps/local-cli` 共驅同一引擎。
 * - 非 `GameCommand` 之測試／除錯工具保留直接呼叫 game-core 純函式（程式註解逐一標示）：
 *   開局測試貓人格初始化（`recalculatePetPersonality`）、需求情境預設（`evaluateRecoveryState`）、人格面板分解（`calculateMemoryPersonality`）。
 * - 本檔只負責 Sandbox 虛擬時鐘、指令組裝與顯示用資料整形。
 */
import type { GameCommand, GameEvent, GameState, ItemId, PetNeeds, PetState, ValidatedGameConfig } from '@shinuan/contracts';
import {
  BEHAVIOR_CONSTANTS,
  ECONOMY_CONSTANTS,
  MVP_QUIRK_DEFINITIONS,
  TIME_ENGINE_CONSTANTS,
  calculateMemoryPersonality,
  countPokesInWindow,
  createInitialDailyLimits,
  evaluateRecoveryState,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getLocalTimeOfDayMs,
  getModerateReminderCooldownRemainingMs,
  getNegativeCooldownRemainingMs,
  isInNegativeCooldown,
  isSleepPeriod,
  recalculatePetPersonality,
  resolveBreedBase,
  type BehaviorRuntimeState,
  type GameEngine,
  type GameEngineResult,
} from '@shinuan/game-core';
import { createCarePet } from './care';
import { buildSandboxGameState, createSandboxEngine } from './engine';

/** 快轉按鈕白名單（毫秒）：+1s／+5s／+15s／+1m／+1h／+24h。 */
export const BEHAVIOR_ADVANCE_MS = Object.freeze([1_000, 5_000, 15_000, 60_000, 3_600_000, 86_400_000] as const);
export type BehaviorAdvanceMs = (typeof BEHAVIOR_ADVANCE_MS)[number];
/** 時間跳轉：下一個本地 08:00（日間）／下一個本地 22:59:58（跨 23:00 驗證）。 */
export const BEHAVIOR_JUMP_TARGETS = Object.freeze(['day', 'before-night'] as const);
export type BehaviorJumpTarget = (typeof BEHAVIOR_JUMP_TARGETS)[number];
export const BEHAVIOR_INTERACTION_KINDS = Object.freeze(['feed', 'drink', 'pet', 'play'] as const);
export type BehaviorInteractionKind = (typeof BEHAVIOR_INTERACTION_KINDS)[number];
/** 測試用需求情境（僅 Sandbox 驗證工具，直接設定需求後由 game-core 即時重評狀態機與行為）。 */
export const BEHAVIOR_NEEDS_PRESETS = Object.freeze(['full', 'moderate', 'critical'] as const);
export type BehaviorNeedsPreset = (typeof BEHAVIOR_NEEDS_PRESETS)[number];
const NEEDS_PRESET_VALUES: Readonly<Record<BehaviorNeedsPreset, PetNeeds>> = Object.freeze({
  full: Object.freeze({ hunger: 100, hydration: 100, mood: 100 }),
  moderate: Object.freeze({ hunger: 35, hydration: 35, mood: 40 }),
  critical: Object.freeze({ hunger: 10, hydration: 10, mood: 40 }),
});
/** Tab 4 可餵食之商品（免費乾糧＋測試庫存主食罐／零食）。 */
export const BEHAVIOR_FEED_ITEM_IDS = Object.freeze(['free_basic_kibble', 'shop_chicken_can', 'shop_freeze_dried'] as const);
/** 測試貓開局測試庫存（僅 Sandbox 驗證用，免購買即可測試主食罐／零食之記憶計數）。 */
export const BEHAVIOR_TEST_INVENTORY: Readonly<Record<ItemId, number>> = Object.freeze({ shop_chicken_can: 30, shop_freeze_dried: 30 });
export const BEHAVIOR_PET_ID = 'sandbox-behavior-pet';
export const BEHAVIOR_RNG_SEED = 'sandbox-behavior';
export const BEHAVIOR_MAX_EVENT_LOG = 20;

const { MS_PER_HOUR, MS_PER_DAY, MS_PER_MINUTE } = TIME_ENGINE_CONSTANTS;

export interface BehaviorOutcome {
  readonly action: string;
  readonly status: 'executed' | 'rejected';
  readonly reason: string | null;
  /** 本次互動是否處於 Priority 90 互動無效期（由 game-core 判定）。 */
  readonly inNegativeCooldown: boolean | null;
  /** 本次是否寫入 30 日記憶（由 game-core `deriveMemoryInteraction` 判定）。 */
  readonly recordedToMemory: boolean | null;
}

export interface BehaviorSession {
  /** Sandbox 虛擬時鐘（UTC ms）。 */
  readonly clockMs: number;
  /** 本工作階段專屬 GameEngine（固定種子確定性亂數；重置時重建；S4-02 Q4-A）。 */
  readonly engine: GameEngine;
  /** 目前完整狀態（取自 `engine.getState()` 之快照）。 */
  readonly state: GameState;
  /** 執行期仲裁狀態快照（取自 `engine.getBehaviorState()`；不進存檔）。 */
  readonly runtime: BehaviorRuntimeState;
  readonly lastEvents: readonly GameEvent[];
  readonly lastOutcome: BehaviorOutcome | null;
}

export function createBehaviorSession(config: ValidatedGameConfig, nowMs: number, timezoneOffsetMinutes: number): BehaviorSession {
  const base: PetState = {
    ...createCarePet(config, nowMs),
    id: BEHAVIOR_PET_ID,
    name: '行為測試貓',
    coins: ECONOMY_CONSTANTS.INITIAL_COINS,
    inventory: BEHAVIOR_TEST_INVENTORY,
  };
  // 測試貓開局人格初始化（非 GameCommand 之 Sandbox 準備步驟；S4-02 Q4-A 保留直接呼叫 game-core 純函式）
  const pet = recalculatePetPersonality(base, config.breeds, nowMs, timezoneOffsetMinutes);
  const state = buildSandboxGameState(pet, createInitialDailyLimits(nowMs, timezoneOffsetMinutes));
  const engine = createSandboxEngine(config, state, nowMs, timezoneOffsetMinutes, BEHAVIOR_RNG_SEED);
  return { clockMs: nowMs, engine, state: engine.getState(), runtime: engine.getBehaviorState(), lastEvents: [], lastOutcome: null };
}

function finish(
  session: BehaviorSession,
  clockMs: number,
  events: readonly GameEvent[],
  outcome: BehaviorOutcome | null,
): BehaviorSession {
  return {
    clockMs,
    engine: session.engine,
    state: session.engine.getState(),
    runtime: session.engine.getBehaviorState(),
    lastEvents: events.slice(-BEHAVIOR_MAX_EVENT_LOG),
    lastOutcome: outcome,
  };
}

/** 將虛擬時鐘移至 `clockMs`（只前進），經由 GameEngine 推進時間並重新仲裁（含 D-B01 日結與跨日人格重算）。 */
export function moveBehaviorClock(
  session: BehaviorSession,
  _config: ValidatedGameConfig,
  clockMs: number,
  _timezoneOffsetMinutes: number,
): BehaviorSession {
  const result = session.engine.advanceTo(clockMs);
  return finish(session, clockMs, result.events, null);
}

export function advanceBehavior(
  session: BehaviorSession,
  config: ValidatedGameConfig,
  ms: BehaviorAdvanceMs,
  timezoneOffsetMinutes: number,
): BehaviorSession {
  return moveBehaviorClock(session, config, session.clockMs + ms, timezoneOffsetMinutes);
}

/** 跳至下一個本地 08:00 或 22:59:58（本地日起點由 game-core 計算；僅為 Sandbox 測試工具）。 */
export function jumpBehavior(
  session: BehaviorSession,
  config: ValidatedGameConfig,
  to: BehaviorJumpTarget,
  timezoneOffsetMinutes: number,
): BehaviorSession {
  const offsetIntoDay = to === 'day' ? 8 * MS_PER_HOUR : 23 * MS_PER_HOUR - 2_000;
  let target = getLocalDayStartUtcMs(session.clockMs, timezoneOffsetMinutes) + offsetIntoDay;
  if (target <= session.clockMs) target += MS_PER_DAY;
  return moveBehaviorClock(session, config, target, timezoneOffsetMinutes);
}

/** 單筆 GameCommand 經由 GameEngine `dispatch`，並由引擎回報之指令結果整形為 Tab 4 `lastOutcome`。 */
function dispatchCommand(
  session: BehaviorSession,
  command: GameCommand,
  outcomeOf: (result: GameEngineResult) => BehaviorOutcome,
): BehaviorSession {
  const result = session.engine.dispatch(command);
  return finish(session, session.clockMs, result.events, outcomeOf(result));
}

/** Priority 90 刺激：`PokePet`／`TriggerLanding`（於虛擬時鐘時間點，經由 GameEngine）。 */
export function stimulateBehavior(
  session: BehaviorSession,
  _config: ValidatedGameConfig,
  stimulus: { readonly type: 'PokePet' } | { readonly type: 'TriggerLanding'; readonly dropHeightRatio: number },
  _timezoneOffsetMinutes: number,
): BehaviorSession {
  const clockMs = session.clockMs;
  const command: GameCommand =
    stimulus.type === 'PokePet'
      ? { type: 'PokePet', timestamp: clockMs }
      : { type: 'TriggerLanding', timestamp: clockMs, dropHeightRatio: stimulus.dropHeightRatio };
  return dispatchCommand(session, command, () => ({
    action: stimulus.type,
    status: 'executed',
    reason: null,
    inNegativeCooldown: null,
    recordedToMemory: null,
  }));
}

function buildInteraction(kind: BehaviorInteractionKind, clockMs: number, itemId: ItemId | undefined): GameCommand {
  switch (kind) {
    case 'feed':
      return { type: 'FeedPet', timestamp: clockMs, itemId: itemId ?? 'free_basic_kibble' };
    case 'drink':
      return itemId === undefined ? { type: 'DrinkWater', timestamp: clockMs } : { type: 'DrinkWater', timestamp: clockMs, itemId };
    case 'pet':
      return { type: 'PetCat', timestamp: clockMs };
    case 'play':
      return { type: 'PlayWithPet', timestamp: clockMs };
  }
}

/**
 * Priority 40 互動：經由 GameEngine `dispatch`（冷卻旗標取自 game-core `isInNegativeCooldown` ➔ `executeEconomyCommand` 結算 ➔
 * `deriveMemoryInteraction`／`applyMemoryInteraction` 寫入記憶並重算人格 ➔ 單次 `evaluateBehavior`）。
 */
export function interactBehavior(
  session: BehaviorSession,
  _config: ValidatedGameConfig,
  kind: BehaviorInteractionKind,
  itemId: ItemId | undefined,
  _timezoneOffsetMinutes: number,
): BehaviorSession {
  const command = buildInteraction(kind, session.clockMs, itemId);
  return dispatchCommand(session, command, (result) => {
    const outcome = result.outcomes[0];
    return {
      action: command.type,
      status: outcome?.status === 'rejected' ? 'rejected' : 'executed',
      reason: outcome?.status === 'rejected' ? outcome.reason : null,
      inNegativeCooldown: outcome?.inNegativeCooldown ?? null,
      recordedToMemory: outcome?.recordedToMemory ?? null,
    };
  });
}

/**
 * 測試用需求情境（非 GameCommand 之除錯工具；S4-02 Q4-A 保留直接呼叫 game-core 純函式）：
 * 設定需求後呼叫 game-core `evaluateRecoveryState` 即時重評，以 `replaceState`（保留執行期仲裁狀態）寫回 GameEngine，
 * 再於同一虛擬時間點經由 GameEngine 重新仲裁行為。
 */
export function setBehaviorNeeds(
  session: BehaviorSession,
  _config: ValidatedGameConfig,
  preset: BehaviorNeedsPreset,
  _timezoneOffsetMinutes: number,
): BehaviorSession {
  const clockMs = session.clockMs;
  const events: GameEvent[] = [];
  if (session.engine.getState().pet.lastSimulatedAt < clockMs) events.push(...session.engine.advanceTo(clockMs).events);
  const current = session.engine.getState();
  const reevaluated = evaluateRecoveryState({ ...current.pet, needs: NEEDS_PRESET_VALUES[preset] }, clockMs);
  session.engine.replaceState({ ...current, pet: reevaluated.pet }, { keepBehaviorRuntime: true });
  events.push(...reevaluated.events);
  const arbitrated = session.engine.advanceTo(clockMs);
  events.push(...arbitrated.events);
  return finish(session, clockMs, events, {
    action: `needs:${preset}`,
    status: 'executed',
    reason: null,
    inNegativeCooldown: null,
    recordedToMemory: null,
  });
}

// ---------------------------------------------------------------------------
// 顯示用資料整形（不含任何規則判定）
// ---------------------------------------------------------------------------

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function describeLocal(utcMs: number, timezoneOffsetMinutes: number) {
  const tod = Math.floor(getLocalTimeOfDayMs(utcMs, timezoneOffsetMinutes));
  return {
    date: getLocalDateForTimeEngine(utcMs, timezoneOffsetMinutes),
    time: `${pad2(Math.floor(tod / MS_PER_HOUR))}:${pad2(Math.floor((tod % MS_PER_HOUR) / MS_PER_MINUTE))}:${pad2(Math.floor((tod % MS_PER_MINUTE) / 1000))}`,
  };
}

const PERSONALITY_LABELS = Object.freeze({ affection: '親人', laziness: '慵懶', tsundere: '傲嬌', curiosity: '好奇' } as const);

export function describeBehaviorSession(session: BehaviorSession, config: ValidatedGameConfig, timezoneOffsetMinutes: number) {
  const { clockMs, state, runtime } = session;
  const { pet } = state;
  // 人格面板分解（顯示用；非 GameCommand，S4-02 Q4-A 保留直接呼叫 game-core 純函式）
  const personality = calculateMemoryPersonality(
    resolveBreedBase(pet, config.breeds),
    pet.memories.dailyBuckets,
    clockMs,
    timezoneOffsetMinutes,
  );
  const discovered = pet.discoveredQuirks ?? [];
  return {
    clockMs,
    timezoneOffsetMinutes,
    clock: describeLocal(clockMs, timezoneOffsetMinutes),
    isSleepPeriod: isSleepPeriod(clockMs, timezoneOffsetMinutes),
    pet: {
      id: pet.id,
      name: pet.name,
      coins: pet.coins,
      needs: pet.needs,
      health: pet.health,
      recoveryState: pet.recoveryState,
      inventory: pet.inventory,
      hasHiddenQuirks: pet.quirks.some((q) => !discovered.includes(q)),
      discoveredQuirks: discovered.map((id) => ({ id, name: MVP_QUIRK_DEFINITIONS[id].name })),
    },
    personality: {
      labels: PERSONALITY_LABELS,
      current: pet.basePersonality,
      breedBase: personality.breedBase,
      memoryScores: personality.memoryScores,
      fallbackToBreedBase: personality.fallbackToBreedBase,
      memoryWindow: personality.memoryWindow,
    },
    viewModel: session.engine.getViewModel(),
    arbitration: {
      category: runtime.activeCategory,
      priority: runtime.activePriority,
      variant: runtime.activeVariant,
      startedAt: runtime.activeStartedAt,
      endsAt: runtime.activeEndsAt,
      remainingMs: runtime.activeEndsAt === null ? null : Math.max(0, runtime.activeEndsAt - clockMs),
    },
    negativeCooldown: {
      active: isInNegativeCooldown(runtime, clockMs),
      remainingMs: getNegativeCooldownRemainingMs(runtime, clockMs),
      /** 15 秒冷卻段剩餘（顯示用：負面動畫播放中維持 15 秒滿格，動畫結束後倒數）。 */
      cooldownPhaseRemainingMs: Math.min(getNegativeCooldownRemainingMs(runtime, clockMs), BEHAVIOR_CONSTANTS.NEGATIVE_COOLDOWN_MS),
      totalMs: BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS + BEHAVIOR_CONSTANTS.NEGATIVE_COOLDOWN_MS,
      cooldownMs: BEHAVIOR_CONSTANTS.NEGATIVE_COOLDOWN_MS,
      endsAt: runtime.negativeCooldownEndsAt,
    },
    reminderCooldown: {
      remainingMs: getModerateReminderCooldownRemainingMs(runtime, clockMs),
      totalMs: BEHAVIOR_CONSTANTS.MODERATE_REMINDER_COOLDOWN_MS,
    },
    pokes: {
      inWindow: countPokesInWindow(runtime, clockMs),
      windowMs: BEHAVIOR_CONSTANTS.POKE_WINDOW_MS,
      triggerCount: BEHAVIOR_CONSTANTS.POKE_TRIGGER_MIN_EXCLUSIVE + 1,
    },
    feedItemIds: BEHAVIOR_FEED_ITEM_IDS,
    advanceMs: BEHAVIOR_ADVANCE_MS,
    lastEvents: session.lastEvents,
    lastOutcome: session.lastOutcome,
  };
}
