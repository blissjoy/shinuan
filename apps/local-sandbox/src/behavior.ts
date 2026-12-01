/**
 * Sandbox Tab 4「行為互動與冷卻驗證」記憶體內工作階段（SHINUAN-S4-01；SPEC-04 設計 §1 Tab 4 欄、§2）。
 *
 * - 與 Tab 1～3 完全隔離：獨立 `behaviorSession`、獨立虛擬時鐘、獨立確定性亂數（固定種子）與執行期仲裁狀態。
 * - 所有規則一律呼叫 `@shinuan/game-core`：時間推進與日結（`advanceEconomyTimeTo`）、照護／互動結算
 *   （`executeEconomyCommand`，冷卻旗標取自 `isInNegativeCooldown`）、有效互動判定與 30 日人格重算
 *   （`deriveMemoryInteraction`／`applyMemoryInteraction`／`recalculatePetPersonality`）、6 級行為仲裁
 *   （`evaluateBehavior`）與唯讀 `projectPetViewModel`；本檔只負責 Sandbox 虛擬時鐘、指令組裝與顯示用資料整形。
 * - 本檔僅為看板驗證用之最小串接，不是 `GameEngine` 總組裝（屬 SHINUAN-S4-02）。
 */
import type { GameEvent, ItemId, PetNeeds, PetState, RandomGenerator, ValidatedGameConfig } from '@shinuan/contracts';
import {
  BEHAVIOR_CONSTANTS,
  ECONOMY_CONSTANTS,
  MVP_QUIRK_DEFINITIONS,
  TIME_ENGINE_CONSTANTS,
  advanceEconomyTimeTo,
  applyMemoryInteraction,
  calculateMemoryPersonality,
  countPokesInWindow,
  createBehaviorRuntimeState,
  createInitialDailyLimits,
  createSeededRandom,
  deriveMemoryInteraction,
  evaluateBehavior,
  evaluateRecoveryState,
  executeEconomyCommand,
  getLocalDateForTimeEngine,
  getLocalDayStartUtcMs,
  getLocalTimeOfDayMs,
  getModerateReminderCooldownRemainingMs,
  getNegativeCooldownRemainingMs,
  isInNegativeCooldown,
  isSleepPeriod,
  projectPetViewModel,
  recalculatePetPersonality,
  resolveBreedBase,
  toBehaviorStimulus,
  type BehaviorEvaluation,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
  type EconomyCommand,
  type EconomyState,
} from '@shinuan/game-core';
import { createCarePet } from './care';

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

const { MS_PER_MINUTE, MS_PER_HOUR, MS_PER_DAY } = TIME_ENGINE_CONSTANTS;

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
  readonly state: EconomyState;
  readonly runtime: BehaviorRuntimeState;
  readonly evaluation: BehaviorEvaluation;
  /** 工作階段專屬確定性亂數（固定種子；重置時重建）。 */
  readonly rng: RandomGenerator;
  readonly lastEvents: readonly GameEvent[];
  readonly lastOutcome: BehaviorOutcome | null;
}

function evaluate(
  session: Pick<BehaviorSession, 'runtime' | 'rng'>,
  pet: PetState,
  clockMs: number,
  timezoneOffsetMinutes: number,
  stimuli: readonly BehaviorStimulus[] = [],
): BehaviorEvaluation {
  return evaluateBehavior({ state: session.runtime, pet, now: clockMs, timezoneOffsetMinutes, rng: session.rng, stimuli });
}

export function createBehaviorSession(config: ValidatedGameConfig, nowMs: number, timezoneOffsetMinutes: number): BehaviorSession {
  const base: PetState = {
    ...createCarePet(config, nowMs),
    id: BEHAVIOR_PET_ID,
    name: '行為測試貓',
    coins: ECONOMY_CONSTANTS.INITIAL_COINS,
    inventory: BEHAVIOR_TEST_INVENTORY,
  };
  const pet = recalculatePetPersonality(base, config.breeds, nowMs, timezoneOffsetMinutes);
  const rng = createSeededRandom(BEHAVIOR_RNG_SEED);
  const runtime = createBehaviorRuntimeState();
  const evaluation = evaluate({ runtime, rng }, pet, nowMs, timezoneOffsetMinutes);
  return {
    clockMs: nowMs,
    state: { pet: evaluation.pet, dailyLimits: createInitialDailyLimits(nowMs, timezoneOffsetMinutes) },
    runtime: evaluation.state,
    evaluation,
    rng,
    lastEvents: evaluation.events,
    lastOutcome: null,
  };
}

/** 推進至虛擬時鐘（含跨日經濟日結；偵測本地跨日時重算 30 日人格）。 */
function advanceTo(session: BehaviorSession, config: ValidatedGameConfig, clockMs: number, timezoneOffsetMinutes: number) {
  if (clockMs <= session.state.pet.lastSimulatedAt) return { state: session.state, events: [] as GameEvent[] };
  const advanced = advanceEconomyTimeTo(session.state, clockMs, timezoneOffsetMinutes);
  let state = advanced.state;
  if (advanced.events.some((e) => e.type === 'DayRolledOver')) {
    state = { ...state, pet: recalculatePetPersonality(state.pet, config.breeds, clockMs, timezoneOffsetMinutes) };
  }
  return { state, events: [...advanced.events] };
}

function finish(
  session: BehaviorSession,
  clockMs: number,
  state: EconomyState,
  evaluation: BehaviorEvaluation,
  events: readonly GameEvent[],
  outcome: BehaviorOutcome | null,
): BehaviorSession {
  return {
    clockMs,
    state: { ...state, pet: evaluation.pet },
    runtime: evaluation.state,
    evaluation,
    rng: session.rng,
    lastEvents: [...events, ...evaluation.events].slice(-BEHAVIOR_MAX_EVENT_LOG),
    lastOutcome: outcome,
  };
}

/** 將虛擬時鐘移至 `clockMs`（只前進），推進時間並重新仲裁。 */
export function moveBehaviorClock(
  session: BehaviorSession,
  config: ValidatedGameConfig,
  clockMs: number,
  timezoneOffsetMinutes: number,
): BehaviorSession {
  const advanced = advanceTo(session, config, clockMs, timezoneOffsetMinutes);
  const evaluation = evaluate(session, advanced.state.pet, clockMs, timezoneOffsetMinutes);
  return finish(session, clockMs, advanced.state, evaluation, advanced.events, null);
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

/** Priority 90 刺激：`PokePet`／`TriggerLanding`（於虛擬時鐘時間點）。 */
export function stimulateBehavior(
  session: BehaviorSession,
  config: ValidatedGameConfig,
  stimulus: { readonly type: 'PokePet' } | { readonly type: 'TriggerLanding'; readonly dropHeightRatio: number },
  timezoneOffsetMinutes: number,
): BehaviorSession {
  const clockMs = session.clockMs;
  const advanced = advanceTo(session, config, clockMs, timezoneOffsetMinutes);
  const command: BehaviorStimulus =
    stimulus.type === 'PokePet'
      ? { type: 'PokePet', timestamp: clockMs }
      : { type: 'TriggerLanding', timestamp: clockMs, dropHeightRatio: stimulus.dropHeightRatio };
  const evaluation = evaluate(session, advanced.state.pet, clockMs, timezoneOffsetMinutes, [command]);
  return finish(session, clockMs, advanced.state, evaluation, advanced.events, {
    action: stimulus.type,
    status: 'executed',
    reason: null,
    inNegativeCooldown: null,
    recordedToMemory: null,
  });
}

function buildInteraction(kind: BehaviorInteractionKind, clockMs: number, itemId: ItemId | undefined): EconomyCommand {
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
 * Priority 40 互動：冷卻旗標取自 game-core `isInNegativeCooldown` ➔ `executeEconomyCommand` 結算 ➔
 * `deriveMemoryInteraction` 判定有效互動並 `applyMemoryInteraction`（寫入記憶後立即重算人格）➔ `evaluateBehavior`。
 */
export function interactBehavior(
  session: BehaviorSession,
  config: ValidatedGameConfig,
  kind: BehaviorInteractionKind,
  itemId: ItemId | undefined,
  timezoneOffsetMinutes: number,
): BehaviorSession {
  const clockMs = session.clockMs;
  const advanced = advanceTo(session, config, clockMs, timezoneOffsetMinutes);
  const command = buildInteraction(kind, clockMs, itemId);
  const inNegativeCooldown = isInNegativeCooldown(session.runtime, clockMs);
  const executed = executeEconomyCommand(advanced.state, config.foodCatalog, command, timezoneOffsetMinutes, { inNegativeCooldown });
  const rejectedEvent = executed.events.find((e) => e.type === 'CommandRejected');
  let state = executed.state;
  const memory = deriveMemoryInteraction(command, executed.events, { inNegativeCooldown });
  if (memory !== null) {
    state = { ...state, pet: applyMemoryInteraction(state.pet, memory, config.breeds, clockMs, timezoneOffsetMinutes) };
  }
  const stimulus = toBehaviorStimulus(command, executed.events);
  const evaluation = evaluate(session, state.pet, clockMs, timezoneOffsetMinutes, stimulus === null ? [] : [stimulus]);
  return finish(session, clockMs, state, evaluation, [...advanced.events, ...executed.events], {
    action: command.type,
    status: rejectedEvent === undefined ? 'executed' : 'rejected',
    reason: rejectedEvent?.type === 'CommandRejected' ? rejectedEvent.reason : null,
    inNegativeCooldown,
    recordedToMemory: memory !== null,
  });
}

/** 測試用需求情境：推進至虛擬時鐘後設定需求，呼叫 game-core `evaluateRecoveryState` 即時重評，再重新仲裁行為。 */
export function setBehaviorNeeds(
  session: BehaviorSession,
  config: ValidatedGameConfig,
  preset: BehaviorNeedsPreset,
  timezoneOffsetMinutes: number,
): BehaviorSession {
  const clockMs = session.clockMs;
  const advanced = advanceTo(session, config, clockMs, timezoneOffsetMinutes);
  const cared: PetState = { ...advanced.state.pet, needs: NEEDS_PRESET_VALUES[preset] };
  const reevaluated = evaluateRecoveryState(cared, clockMs);
  const state: EconomyState = { ...advanced.state, pet: reevaluated.pet };
  const evaluation = evaluate(session, state.pet, clockMs, timezoneOffsetMinutes);
  return finish(session, clockMs, state, evaluation, [...advanced.events, ...reevaluated.events], {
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
  const { clockMs, state, runtime, evaluation } = session;
  const { pet } = state;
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
    viewModel: projectPetViewModel(pet, evaluation.decision, clockMs),
    arbitration: {
      category: evaluation.category,
      priority: evaluation.priority,
      variant: evaluation.variant,
      startedAt: evaluation.startedAt,
      endsAt: evaluation.endsAt,
      remainingMs: evaluation.endsAt === null ? null : Math.max(0, evaluation.endsAt - clockMs),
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
