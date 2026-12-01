/**
 * BehaviorEngine：6 級優先仲裁、10s POKE 滑窗、15s 負面冷卻、60s 提醒冷卻、夜間喚醒與回歸睡眠、
 * 傲嬌 45% 撇頭接續進食、Priority 10 待機抽樣（Master PRD v2.1.31 §8.B.1、§8.B.2；SPEC-04 設計 §2.3；
 * PO 決策 S4-01 §1 決策 1／2、§4 Q4-A～Q8-A）。
 *
 * - `BehaviorRuntimeState` 僅存執行期記憶體、不進存檔（決策 1）；重啟以 `createBehaviorRuntimeState()` 安全初始態重新仲裁。
 * - 數值與動畫解耦（決策 2）：本引擎只決定動畫，不修改需求、健康、積分或人格；傲嬌撇頭被高優先中斷時不回滾任何數值。
 * - 仲裁模型：刺激事件（Poke／Landing／有效互動）先照常記帳（滑窗、冷卻），再由仲裁決定「此刻播放哪一支動畫」。
 * - PO 決策 S4-01 §5 Q9-A～Q13-A（Design §2.3）：Q9-A 條件持續型 `durationMs = 0`（`BEHAVIOR_CONSTANTS.CONDITION_HELD_DURATION_MS`）；
 *   Q10-A `isInNegativeCooldown(ts) = (activePriority === 90 && ts < activeEndsAt) || (ts < negativeCooldownEndsAt)`；
 *   Q11-A 被 100／90／進行中 40 擋下之 40 互動動畫直接丟棄（不排隊、數值不回滾）；
 *   Q12-A 100 期間仍觸發 90 記帳（冷卻固定為 `觸發時刻 + 4000 + 15000`），90 被 100 中斷不重算冷卻；
 *   Q13-A 90 動畫進行中或冷卻中之 Landing 自當下重播 4s，`negativeCooldownEndsAt` 不延長／不重設。
 *
 * 全部為純函式、不可變（`BehaviorEngine` 類別僅為持有執行期狀態之薄包裝）；時間、時區與亂數一律注入。
 */
import {
  BEHAVIOR_PRIORITY_BY_CATEGORY,
  type BehaviorCategory,
  type BehaviorDecidedEvent,
  type BehaviorDecision,
  type BehaviorPriority,
  type DrinkWaterCommand,
  type FeedPetCommand,
  type GameEvent,
  type IconId,
  type PetCatCommand,
  type PetState,
  type PlayWithPetCommand,
  type PokePetCommand,
  type RandomGenerator,
  type TriggerLandingCommand,
} from '@shinuan/contracts';
import { applyQuirkModifiers, discoverQuirks } from '../personality/quirk-modifiers';
import { assertPetState, isPlainObject } from '../time/pet-guard';
import {
  BEHAVIOR_CONSTANTS as C,
  BEHAVIOR_STIMULUS_TYPES,
  DRINK_DECISION,
  FEED_DECISION,
  NEGATIVE_REACTION_DECISION,
  PET_DECISION,
  PLAY_DECISION,
  PLAYER_INTERACTION_QUEUE_ORDER,
  SLEEP_MODE_DECISION,
  TSUNDERE_SNIFF_DECISION,
  criticalNeedsDecision,
  idleDecision,
  moderateNeedsDecision,
  type BehaviorVariant,
  type PlayerInteractionCommandType,
} from './constants';
import { BehaviorEngineError } from './errors';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;

// ---------------------------------------------------------------------------
// 型別
// ---------------------------------------------------------------------------

/** BehaviorEngine 接受之刺激（與 `GameCommand` 同形；Priority 40 僅限 Economy 已成功執行之指令）。 */
export type BehaviorStimulus =
  | TriggerLandingCommand
  | PokePetCommand
  | FeedPetCommand
  | DrinkWaterCommand
  | PlayWithPetCommand
  | PetCatCommand;

type InteractionStimulus = FeedPetCommand | DrinkWaterCommand | PlayWithPetCommand | PetCatCommand;

/** 執行期仲裁狀態（不進存檔；PO 決策 1）。 */
export interface BehaviorRuntimeState {
  /** 最近一次 `evaluateBehavior` 時間點（時鐘倒退防呆）。 */
  readonly lastEvaluatedAt: number | null;
  readonly activeDecision: BehaviorDecision | null;
  readonly activeCategory: BehaviorCategory | null;
  readonly activePriority: BehaviorPriority | null;
  readonly activeVariant: BehaviorVariant | null;
  readonly activeStartedAt: number | null;
  /** `null` = 條件持續型（Priority 100／80）。 */
  readonly activeEndsAt: number | null;
  /** 傲嬌 `sniff_and_turn_away` 2,000 ms 後自動接續之 `eat` 3,000 ms。 */
  readonly pendingFollowUp: BehaviorDecision | null;
  readonly pokeTimestampsMs: readonly number[];
  /** 15s 互動無效冷卻結束時間（`觸發時刻 + 4000 + 15000`；Q6-A 冷卻不延長）。 */
  readonly negativeCooldownEndsAt: number | null;
  /** 60s 提醒冷卻結束時間（自提醒 `startedAt` 起算）。 */
  readonly moderateReminderCooldownEndsAt: number | null;
}

export interface BehaviorEvaluation {
  readonly state: BehaviorRuntimeState;
  /** 僅 `discoveredQuirks` 可能因 Quirk 揭露而更新；其餘欄位原樣。 */
  readonly pet: PetState;
  readonly decision: BehaviorDecision;
  readonly category: BehaviorCategory;
  readonly priority: BehaviorPriority;
  readonly variant: BehaviorVariant;
  readonly startedAt: number;
  readonly endsAt: number | null;
  /** 本次是否開始新的行為決策（並產出 `BehaviorDecidedEvent`）。 */
  readonly changed: boolean;
  /** 本次是否觸發 Priority 90 負面反應（不論動畫是否被 100 壓過）。 */
  readonly negativeTriggered: 'LANDING' | 'POKE' | null;
  readonly events: readonly GameEvent[];
}

export interface EvaluateBehaviorInput {
  readonly state: BehaviorRuntimeState;
  readonly pet: PetState;
  readonly now: number;
  readonly timezoneOffsetMinutes: number;
  readonly rng: RandomGenerator;
  /** 時間戳須等於 `now`（同一 Tick）。 */
  readonly stimuli?: readonly BehaviorStimulus[];
}

// ---------------------------------------------------------------------------
// Fail-Closed 守衛
// ---------------------------------------------------------------------------

function fail(code: ConstructorParameters<typeof BehaviorEngineError>[0], message: string): never {
  throw new BehaviorEngineError(code, message);
}

function assertTimestamp(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail('INVALID_TIMESTAMP', `${label} must be a finite number (Unix ms).`);
}

function assertTimezoneOffset(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_ABS_TIMEZONE_OFFSET_MINUTES) {
    fail(
      'INVALID_TIMEZONE_OFFSET',
      `timezoneOffsetMinutes must be an integer within ±${MAX_ABS_TIMEZONE_OFFSET_MINUTES} (e.g. Taipei UTC+8 = 480).`,
    );
  }
}

function assertNullableTimestamp(value: unknown, label: string): void {
  if (value !== null) assertTimestamp(value, label);
}

function assertRuntimeState(value: unknown): asserts value is BehaviorRuntimeState {
  if (!isPlainObject(value)) fail('INVALID_STATE', 'state must be an object.');
  assertNullableTimestamp(value['lastEvaluatedAt'], 'state.lastEvaluatedAt');
  assertNullableTimestamp(value['activeStartedAt'], 'state.activeStartedAt');
  assertNullableTimestamp(value['activeEndsAt'], 'state.activeEndsAt');
  assertNullableTimestamp(value['negativeCooldownEndsAt'], 'state.negativeCooldownEndsAt');
  assertNullableTimestamp(value['moderateReminderCooldownEndsAt'], 'state.moderateReminderCooldownEndsAt');
  const pokes = value['pokeTimestampsMs'];
  if (!Array.isArray(pokes) || !pokes.every((t) => typeof t === 'number' && Number.isFinite(t))) {
    fail('INVALID_STATE', 'state.pokeTimestampsMs must be an array of finite numbers.');
  }
  const hasActive = value['activeDecision'] !== null;
  if (hasActive !== (value['activeCategory'] !== null) || hasActive !== (value['activeStartedAt'] !== null)) {
    fail('INVALID_STATE', 'state active fields must be all set or all null.');
  }
}

function assertBehaviorPet(pet: unknown): asserts pet is PetState {
  try {
    assertPetState(pet);
  } catch (error) {
    fail('INVALID_PET', `pet is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
  const p = pet as unknown as Record<string, unknown>;
  const personality = p['basePersonality'];
  if (!isPlainObject(personality)) fail('INVALID_PET', 'pet.basePersonality must be an object.');
  for (const key of ['affection', 'laziness', 'tsundere', 'curiosity'] as const) {
    const v = personality[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) {
      fail('INVALID_PET', `pet.basePersonality.${key} must be a finite number within 0..100.`);
    }
  }
  if (!Array.isArray(p['quirks'])) fail('INVALID_PET', 'pet.quirks must be an array.');
}

function assertStimuli(value: unknown, now: number): asserts value is readonly BehaviorStimulus[] {
  if (!Array.isArray(value)) fail('INVALID_STIMULUS', 'stimuli must be an array.');
  value.forEach((s: unknown, i) => {
    if (!isPlainObject(s)) fail('INVALID_STIMULUS', `stimuli[${i}] must be an object.`);
    const type = s['type'];
    if (typeof type !== 'string' || !(BEHAVIOR_STIMULUS_TYPES as readonly string[]).includes(type)) {
      fail('INVALID_STIMULUS', `stimuli[${i}].type must be one of ${BEHAVIOR_STIMULUS_TYPES.join(', ')}.`);
    }
    if (s['timestamp'] !== now) fail('INVALID_STIMULUS', `stimuli[${i}].timestamp must equal now (same tick).`);
    if (type === 'TriggerLanding') {
      const ratio = s['dropHeightRatio'];
      if (typeof ratio !== 'number' || !Number.isFinite(ratio)) {
        fail('INVALID_STIMULUS', `stimuli[${i}].dropHeightRatio must be a finite number.`);
      }
    }
    if (type === 'FeedPet' && typeof s['itemId'] !== 'string') fail('INVALID_STIMULUS', `stimuli[${i}].itemId must be a string.`);
  });
}

function draw(rng: RandomGenerator): number {
  if (!isPlainObject(rng) || typeof (rng as unknown as Record<string, unknown>)['next'] !== 'function') {
    fail('INVALID_RANDOM', 'rng must provide a next() function.');
  }
  const value: unknown = rng.next();
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value >= 1) {
    fail('INVALID_RANDOM', `rng.next() must return a finite number in [0, 1) but got ${String(value)}.`);
  }
  return value;
}

// ---------------------------------------------------------------------------
// 時段判定（注入時區；零主機時區依賴）
// ---------------------------------------------------------------------------

function localTimeOfDayMs(utcMs: number, timezoneOffsetMinutes: number): number {
  const local = Math.floor(utcMs) + timezoneOffsetMinutes * MS_PER_MINUTE;
  return ((local % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
}

/** 本地 `23:00:00.000 <= t` 或 `t < 07:00:00.000` 為夜間睡眠時段（Priority 80）。 */
export function isSleepPeriod(utcMs: number, timezoneOffsetMinutes: number): boolean {
  assertTimestamp(utcMs, 'utcMs');
  assertTimezoneOffset(timezoneOffsetMinutes);
  const tod = localTimeOfDayMs(utcMs, timezoneOffsetMinutes);
  return tod >= C.SLEEP_START_HOUR * MS_PER_HOUR || tod < C.SLEEP_END_HOUR * MS_PER_HOUR;
}

// ---------------------------------------------------------------------------
// 條件判定（PRD §8.B.1 嚴格運算符）
// ---------------------------------------------------------------------------

/** Priority 100 達標圖示（依 `health < 30 → hydration < 15 → hunger < 15` 序）。 */
export function resolveCriticalIcons(pet: PetState): readonly IconId[] {
  const icons: IconId[] = [];
  if (pet.health < C.CRITICAL_HEALTH_BELOW) icons.push('hospital');
  if (pet.needs.hydration < C.CRITICAL_HYDRATION_BELOW) icons.push('water');
  if (pet.needs.hunger < C.CRITICAL_HUNGER_BELOW) icons.push('fish');
  return Object.freeze(icons);
}

/** Priority 60 達標圖示（依 `hydration < 40 → hunger < 40 → mood < 45` 序）。 */
export function resolveModerateIcons(pet: PetState): readonly IconId[] {
  const icons: IconId[] = [];
  if (pet.needs.hydration < C.MODERATE_HYDRATION_BELOW) icons.push('water');
  if (pet.needs.hunger < C.MODERATE_HUNGER_BELOW) icons.push('fish');
  if (pet.needs.mood < C.MODERATE_MOOD_BELOW) icons.push('ball');
  return Object.freeze(icons);
}

function sameIcons(a: readonly IconId[], b: readonly IconId[]): boolean {
  return a.length === b.length && a.every((icon, i) => icon === b[i]);
}

// ---------------------------------------------------------------------------
// 執行期狀態工具
// ---------------------------------------------------------------------------

/** 安全初始態（重啟、重新載入存檔時使用；PO 決策 1）。 */
export function createBehaviorRuntimeState(): BehaviorRuntimeState {
  return Object.freeze({
    lastEvaluatedAt: null,
    activeDecision: null,
    activeCategory: null,
    activePriority: null,
    activeVariant: null,
    activeStartedAt: null,
    activeEndsAt: null,
    pendingFollowUp: null,
    pokeTimestampsMs: Object.freeze([]),
    negativeCooldownEndsAt: null,
    moderateReminderCooldownEndsAt: null,
  });
}

function isNegativeAnimationActive(state: BehaviorRuntimeState, ts: number): boolean {
  return state.activePriority === 90 && state.activeEndsAt !== null && ts < state.activeEndsAt;
}

/**
 * 是否處於 Priority 90 互動無效期（`PetCat`／`PlayWithPet` 照常播動畫但不給 Mood／積分；`FeedPet`／`DrinkWater` 不受限）。
 * PO 決策 S4-01 Q10-A（Design §2.3 第 3 點）：`(activePriority === 90 && ts < activeEndsAt) || (ts < negativeCooldownEndsAt)`；
 * 冷卻末期 Landing 重播之 4s 動畫超出 `negativeCooldownEndsAt` 時，時間戳不延長，但動畫結束前仍回傳 `true`。
 */
export function isInNegativeCooldown(state: BehaviorRuntimeState, ts: number): boolean {
  assertRuntimeState(state);
  assertTimestamp(ts, 'ts');
  return isNegativeAnimationActive(state, ts) || (state.negativeCooldownEndsAt !== null && ts < state.negativeCooldownEndsAt);
}

/** 15s 冷卻剩餘毫秒（供 Sandbox 倒數條；無冷卻時為 0）。 */
export function getNegativeCooldownRemainingMs(state: BehaviorRuntimeState, ts: number): number {
  assertRuntimeState(state);
  assertTimestamp(ts, 'ts');
  return state.negativeCooldownEndsAt === null ? 0 : Math.max(0, state.negativeCooldownEndsAt - ts);
}

/** 60s 提醒冷卻剩餘毫秒（無冷卻時為 0）。 */
export function getModerateReminderCooldownRemainingMs(state: BehaviorRuntimeState, ts: number): number {
  assertRuntimeState(state);
  assertTimestamp(ts, 'ts');
  return state.moderateReminderCooldownEndsAt === null ? 0 : Math.max(0, state.moderateReminderCooldownEndsAt - ts);
}

/** `[ts - 10000, ts]` 滑窗內已記錄之 Poke 次數。 */
export function countPokesInWindow(state: BehaviorRuntimeState, ts: number): number {
  assertRuntimeState(state);
  assertTimestamp(ts, 'ts');
  return state.pokeTimestampsMs.filter((t) => t >= ts - C.POKE_WINDOW_MS && t <= ts).length;
}

/**
 * 由已執行之指令與其 Economy 事件轉為行為刺激：Poke／Landing 原樣；Priority 40 互動僅於未遭拒（無 `CommandRejected`）時轉入；
 * 其餘指令回傳 `null`。
 */
export function toBehaviorStimulus(command: { readonly type: string }, events: readonly GameEvent[] = []): BehaviorStimulus | null {
  if (!isPlainObject(command) || typeof command['type'] !== 'string') fail('INVALID_STIMULUS', 'command must have a type.');
  if (!(BEHAVIOR_STIMULUS_TYPES as readonly string[]).includes(command['type'])) return null;
  const type = command['type'] as BehaviorStimulus['type'];
  if (type === 'PokePet' || type === 'TriggerLanding') return command as unknown as BehaviorStimulus;
  if (!Array.isArray(events)) fail('INVALID_STIMULUS', 'events must be an array.');
  return events.some((e) => e.type === 'CommandRejected') ? null : (command as unknown as BehaviorStimulus);
}

// ---------------------------------------------------------------------------
// 仲裁
// ---------------------------------------------------------------------------

interface Active {
  readonly decision: BehaviorDecision;
  readonly category: BehaviorCategory;
  readonly variant: BehaviorVariant;
  readonly startedAt: number;
  readonly endsAt: number | null;
}

function activeOf(state: BehaviorRuntimeState): Active | null {
  if (state.activeDecision === null || state.activeCategory === null || state.activeVariant === null || state.activeStartedAt === null) {
    return null;
  }
  return {
    decision: state.activeDecision,
    category: state.activeCategory,
    variant: state.activeVariant,
    startedAt: state.activeStartedAt,
    endsAt: state.activeEndsAt,
  };
}

function timed(decision: BehaviorDecision, category: BehaviorCategory, variant: BehaviorVariant, startedAt: number): Active {
  return { decision, category, variant, startedAt, endsAt: startedAt + decision.durationMs };
}

function held(decision: BehaviorDecision, category: BehaviorCategory, variant: BehaviorVariant, startedAt: number): Active {
  return { decision, category, variant, startedAt, endsAt: null };
}

/** 指定類別之計時行為若於 `now` 仍在播放則回傳之，否則 `null`。 */
function runningOf(active: Active | null, category: BehaviorCategory, now: number): Active | null {
  return active !== null && active.category === category && active.endsAt !== null && now < active.endsAt ? active : null;
}

function queueRank(type: PlayerInteractionCommandType): number {
  return PLAYER_INTERACTION_QUEUE_ORDER.indexOf(type);
}

/** 依 PRD §8.B.1 同 Tick 佇列序（`FeedPet > DrinkWater > PlayWithPet > PetCat`）穩定排序。 */
function sortInteractions(stimuli: readonly BehaviorStimulus[]): InteractionStimulus[] {
  const list = stimuli.filter((s): s is InteractionStimulus =>
    (PLAYER_INTERACTION_QUEUE_ORDER as readonly string[]).includes(s.type),
  );
  return list
    .map((s, index) => ({ s, index }))
    .sort((a, b) => queueRank(a.s.type) - queueRank(b.s.type) || a.index - b.index)
    .map((entry) => entry.s);
}

/**
 * 單次行為仲裁（PRD §8.B.1 Priority `100 > 90 > 80 > 60 > 40 > 10`；Q5-A～Q7-A）。
 *
 * 呼叫端須於每次指令與每個 Tick（含動畫結束時間點附近）呼叫；`stimuli` 之時間戳須等於 `now`。
 */
export function evaluateBehavior(input: EvaluateBehaviorInput): BehaviorEvaluation {
  if (!isPlainObject(input)) fail('INVALID_STATE', 'input must be an object.');
  const { state, pet: inputPet, now, timezoneOffsetMinutes, rng } = input;
  const stimuli = input.stimuli ?? [];
  assertRuntimeState(state);
  assertBehaviorPet(inputPet);
  assertTimestamp(now, 'now');
  assertTimezoneOffset(timezoneOffsetMinutes);
  assertStimuli(stimuli, now);
  if (state.lastEvaluatedAt !== null && now < state.lastEvaluatedAt) {
    fail('CLOCK_ROLLBACK', `now (${now}) is earlier than the last evaluation (${state.lastEvaluatedAt}).`);
  }

  let pet = inputPet;
  let active = activeOf(state);
  let pendingFollowUp = state.pendingFollowUp;
  let negativeCooldownEndsAt = state.negativeCooldownEndsAt;
  let moderateReminderCooldownEndsAt = state.moderateReminderCooldownEndsAt;
  let started: Active | null = null;

  // 1. 結算已到期之計時行為（傲嬌撇頭 2,000 ms 到期後自動接續 eat 3,000 ms）
  if (active !== null && active.endsAt !== null && active.endsAt <= now) {
    if (active.variant === 'TSUNDERE_SNIFF' && pendingFollowUp !== null) {
      const follow = timed(pendingFollowUp, 'PLAYER_INTERACTION', 'FEED', active.endsAt);
      pendingFollowUp = null;
      active = follow.endsAt !== null && follow.endsAt > now ? follow : null;
      if (active !== null) started = active;
    } else {
      active = null;
      pendingFollowUp = null;
    }
  }
  let pokes = state.pokeTimestampsMs.filter((t) => t >= now - C.POKE_WINDOW_MS && t <= now);

  // 2. Priority 90 刺激記帳（Q6-A、Q12-A、Q13-A：不論動畫是否被 100 壓過皆照常記帳）
  const inNegativeWindow = (): boolean =>
    (active !== null && active.category === 'NEGATIVE_REACTION' && active.endsAt !== null && now < active.endsAt) ||
    (negativeCooldownEndsAt !== null && now < negativeCooldownEndsAt);
  let negativeTriggered: 'LANDING' | 'POKE' | null = null;
  const landing = stimuli.some((s) => s.type === 'TriggerLanding' && s.dropHeightRatio > C.LANDING_DROP_HEIGHT_RATIO_MIN_EXCLUSIVE);
  if (landing) {
    // 冷卻中（或 90 動畫中）仍播 4s 動畫但不延長／不重設冷卻；否則起算新冷卻
    if (!inNegativeWindow()) negativeCooldownEndsAt = now + C.NEGATIVE_REACTION_DURATION_MS + C.NEGATIVE_COOLDOWN_MS;
    negativeTriggered = 'LANDING';
    pokes = [];
  }
  for (const s of stimuli) {
    if (s.type !== 'PokePet') continue;
    // 4s 動畫＋15s 冷卻期間之 Poke 不記錄、不重觸發（Q6-A）
    if (inNegativeWindow()) continue;
    pokes = [...pokes, now];
    if (pokes.length > C.POKE_TRIGGER_MIN_EXCLUSIVE) {
      negativeCooldownEndsAt = now + C.NEGATIVE_REACTION_DURATION_MS + C.NEGATIVE_COOLDOWN_MS;
      negativeTriggered = 'POKE';
      pokes = [];
    }
  }

  // 3. 仲裁
  const criticalIcons = resolveCriticalIcons(pet);
  const interactions = sortInteractions(stimuli);
  const night = isSleepPeriod(now, timezoneOffsetMinutes);
  let next: Active;

  if (criticalIcons.length > 0) {
    // 100：可中斷任何低優先級（含 90 與 40 eat）；持續至三者皆達標
    if (active !== null && active.category === 'CRITICAL_NEEDS' && sameIcons(active.decision.iconIds, criticalIcons)) {
      next = active;
    } else {
      next = held(criticalNeedsDecision(criticalIcons), 'CRITICAL_NEEDS', 'CRITICAL', now);
      started = next;
    }
    pendingFollowUp = null;
  } else if (negativeTriggered !== null) {
    // 90：同 Tick `LANDING > POKE`；可暫時喚醒睡眠、中斷 40
    next = timed(NEGATIVE_REACTION_DECISION, 'NEGATIVE_REACTION', negativeTriggered, now);
    started = next;
    pendingFollowUp = null;
  } else if (runningOf(active, 'NEGATIVE_REACTION', now) !== null) {
    // 進行中之 90：新到之 40 互動動畫丟棄（Q11-A）
    next = runningOf(active, 'NEGATIVE_REACTION', now)!;
  } else if (runningOf(active, 'PLAYER_INTERACTION', now) !== null) {
    // 進行中之 40 僅可被 100／90 中斷（Q5-A）；不被睡眠、提醒、待機或新到之 40 中斷（Q11-A）
    next = runningOf(active, 'PLAYER_INTERACTION', now)!;
  } else if (interactions.length > 0) {
    // 40：有效互動可喚醒睡眠、搶佔提醒與待機（Q5-A）；被延後之提醒不消耗 60s 冷卻
    const top = interactions[0]!;
    pendingFollowUp = null;
    switch (top.type) {
      case 'FeedPet': {
        const tsundere =
          top.itemId === C.TSUNDERE_SNIFF_ITEM_ID &&
          pet.basePersonality.tsundere >= C.TSUNDERE_THRESHOLD &&
          draw(rng) < C.TSUNDERE_SNIFF_PROBABILITY;
        if (tsundere) {
          next = timed(TSUNDERE_SNIFF_DECISION, 'PLAYER_INTERACTION', 'TSUNDERE_SNIFF', now);
          pendingFollowUp = FEED_DECISION;
        } else {
          next = timed(FEED_DECISION, 'PLAYER_INTERACTION', 'FEED', now);
        }
        break;
      }
      case 'DrinkWater':
        next = timed(DRINK_DECISION, 'PLAYER_INTERACTION', 'DRINK', now);
        break;
      case 'PlayWithPet':
        next = timed(PLAY_DECISION, 'PLAYER_INTERACTION', 'PLAY', now);
        break;
      case 'PetCat':
        next = timed(PET_DECISION, 'PLAYER_INTERACTION', 'PET', now);
        break;
    }
    started = next;
  } else if (night) {
    // 80：本地 23:00～07:00；40 結束後自動回歸
    if (active !== null && active.category === 'SLEEP_MODE') {
      next = active;
    } else {
      next = held(SLEEP_MODE_DECISION, 'SLEEP_MODE', 'SLEEP', now);
      started = next;
    }
  } else {
    const moderateIcons = resolveModerateIcons(pet);
    const runningReminder = runningOf(active, 'MODERATE_NEEDS', now);
    const runningIdle = runningOf(active, 'IDLE_AND_PATROL', now);
    if (runningReminder !== null && moderateIcons.length > 0) {
      next = runningReminder;
    } else if (moderateIcons.length > 0 && (moderateReminderCooldownEndsAt === null || now >= moderateReminderCooldownEndsAt)) {
      // 60：持續 5,000 ms，共用冷卻 60,000 ms 自 startedAt 起算
      next = timed(moderateNeedsDecision(moderateIcons), 'MODERATE_NEEDS', 'REMINDER', now);
      moderateReminderCooldownEndsAt = now + C.MODERATE_REMINDER_COOLDOWN_MS;
      started = next;
    } else if (runningIdle !== null) {
      next = runningIdle;
    } else {
      const idle = chooseIdle(pet, now, night, rng);
      pet = idle.pet;
      next = idle.active;
      started = next;
    }
  }

  const changed = started !== null && started === next;
  const priority = BEHAVIOR_PRIORITY_BY_CATEGORY[next.category];
  const nextState: BehaviorRuntimeState = Object.freeze({
    lastEvaluatedAt: now,
    activeDecision: next.decision,
    activeCategory: next.category,
    activePriority: priority,
    activeVariant: next.variant,
    activeStartedAt: next.startedAt,
    activeEndsAt: next.endsAt,
    pendingFollowUp,
    pokeTimestampsMs: Object.freeze(pokes),
    negativeCooldownEndsAt,
    moderateReminderCooldownEndsAt,
  });
  const events: GameEvent[] = [];
  if (changed) {
    const event: BehaviorDecidedEvent = Object.freeze({ type: 'BehaviorDecided', timestamp: next.startedAt, decision: next.decision });
    events.push(event);
  }
  return Object.freeze({
    state: nextState,
    pet,
    decision: next.decision,
    category: next.category,
    priority,
    variant: next.variant,
    startedAt: next.startedAt,
    endsAt: next.endsAt,
    changed,
    negativeTriggered,
    events: Object.freeze(events),
  });
}

/**
 * Priority 10 待機抽樣（PRD §8.B.2 第 2 點；Q4-A `sun_bather` 日間整合；Q7-A）。
 * 亂數抽取順序固定：① 臥息擲骰 ➔ ②（僅命中臥息且 `mood >= 80`）`cat_loaf`／`side_sleep` 各 50% ➔ ③ 持續時間。
 */
function chooseIdle(pet: PetState, now: number, night: boolean, rng: RandomGenerator): { pet: PetState; active: Active } {
  const base = C.IDLE_REST_BASE_PROBABILITY + pet.basePersonality.laziness * C.IDLE_REST_PROBABILITY_PER_LAZINESS;
  // sun_bather 僅於日間（07:00～23:00）參與；Phase A 其餘 3 款 Quirk 不接入仲裁（Q4-A）
  const modifier = night
    ? { probability: base, appliedQuirks: [] as const }
    : applyQuirkModifiers(base, pet.quirks.filter((q) => q === 'sun_bather'), 'idle_rest_pose');
  const rest = draw(rng) < modifier.probability;
  let nextPet = pet;
  if (rest && modifier.appliedQuirks.length > 0) nextPet = discoverQuirks(pet, modifier.appliedQuirks);
  let animationId: 'walk' | 'cat_loaf' | 'side_sleep' = 'walk';
  let variant: BehaviorVariant = 'IDLE_WALK';
  if (rest) {
    const side = pet.needs.mood >= C.IDLE_SIDE_SLEEP_MIN_MOOD && draw(rng) >= C.IDLE_SIDE_SLEEP_SHARE;
    animationId = side ? 'side_sleep' : 'cat_loaf';
    variant = side ? 'IDLE_SIDE_SLEEP' : 'IDLE_CAT_LOAF';
  }
  const span = C.IDLE_MAX_DURATION_MS - C.IDLE_MIN_DURATION_MS + 1;
  const durationMs = C.IDLE_MIN_DURATION_MS + Math.floor(draw(rng) * span);
  return { pet: nextPet, active: timed(idleDecision(animationId, durationMs), 'IDLE_AND_PATROL', variant, now) };
}

// ---------------------------------------------------------------------------
// 有狀態薄包裝
// ---------------------------------------------------------------------------

/**
 * 持有執行期仲裁狀態之薄包裝（不進存檔；PO 決策 1）。所有規則皆委派至純函式 `evaluateBehavior`。
 */
export class BehaviorEngine {
  #state: BehaviorRuntimeState = createBehaviorRuntimeState();
  readonly #rng: RandomGenerator;

  constructor(deps: { readonly rng: RandomGenerator }) {
    if (!isPlainObject(deps)) fail('INVALID_RANDOM', 'deps must be an object.');
    const rng: unknown = deps.rng;
    if (!isPlainObject(rng) || typeof (rng as Record<string, unknown>)['next'] !== 'function') {
      fail('INVALID_RANDOM', 'deps.rng must provide a next() function.');
    }
    this.#rng = deps.rng;
  }

  get state(): BehaviorRuntimeState {
    return this.#state;
  }

  /** 重啟／重新載入存檔：回到安全初始態並依當下狀態重新仲裁（PO 決策 1）。 */
  reset(): void {
    this.#state = createBehaviorRuntimeState();
  }

  isInNegativeCooldown(ts: number): boolean {
    return isInNegativeCooldown(this.#state, ts);
  }

  evaluate(pet: PetState, now: number, timezoneOffsetMinutes: number, stimuli: readonly BehaviorStimulus[] = []): BehaviorEvaluation {
    const result = evaluateBehavior({ state: this.#state, pet, now, timezoneOffsetMinutes, rng: this.#rng, stimuli });
    this.#state = result.state;
    return result;
  }
}
