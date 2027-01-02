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
 * - v2.1.34 過場與附屬動作（§8.B.1-A；PO 裁定 D-263-70、Manager 技術裁定 D-263-71）：
 *   `drowsy` 只在待機中跨過 23:00 時播一次；`waking` 於 07:00 自然醒或夜間睡眠中被有效互動喚醒時播放，期間互動動畫排隊、
 *   播完依序執行（兩者歸 `SLEEP_MODE`，僅 100／90 可中斷 `waking`，中斷時佇列比照 Q11-A 丟棄）；`yawn` 為 `cat_loaf` 附屬；
 *   跳台決策持續到 `TriggerLanding`。過場以 23:00／07:00 實際跨越時刻起算，延遲評估而已播完者不補播。
 *
 * - v2.1.35 貓自己吃喝（§8.B.1）：白天屬 `IDLE_AND_PATROL`，遇較高優先級或玩家互動即捨棄、不補播；夜間歸 `SLEEP_MODE`，
 *   睡著時先播 `waking`，只被 100／90 中斷，期間的玩家互動排在其後。日夜依吃喝所在 Tick 判定，跨過 07:00 不改變。
 *
 * - v2.1.39 拖曳放下後（§8.B.1-C）：`TriggerLanding` 帶 `afterDrag` 時先站再走，一段時間內不躺；夜間走完直接回到 `sleep`。
 *   正在播放的 90、提醒、自己吃喝或互動先播完，才輪到站立；開始後被中斷即不補播。
 *
 * 全部為純函式、不可變（`BehaviorEngine` 類別僅為持有執行期狀態之薄包裝）；時間、時區與亂數一律注入。
 */
import {
  BEHAVIOR_PRIORITY_BY_CATEGORY,
  DEFAULT_BEHAVIOR_AFFORDANCES,
  type BehaviorAffordances,
  type BehaviorCategory,
  type BehaviorDecidedEvent,
  type BehaviorDecision,
  type BehaviorDestination,
  type BehaviorPriority,
  type DestinationReachedCommand,
  type DrinkWaterCommand,
  type FeedPetCommand,
  type GameEvent,
  type IconId,
  type PetCatCommand,
  type PetState,
  type PlayWithPetCommand,
  type PokePetCommand,
  type RandomGenerator,
  type TapFloorCommand,
  type TriggerLandingCommand,
} from '@shinuan/contracts';
import { applyQuirkModifiers, discoverQuirks } from '../personality/quirk-modifiers';
import { assertPetState, isPlainObject } from '../time/pet-guard';
import {
  begDelayAfterAnger,
  begProbability,
  begSlot,
  bowlWatchProbability,
  ignoreProbability,
  isUncomfortable,
  napProbability,
  rollBeg,
  rollIgnore,
  tapApproachProbability,
} from './autonomous';
import {
  AUTONOMOUS_CONSTANTS as A,
  BEG_DECISION,
  BEHAVIOR_CONSTANTS as C,
  BEHAVIOR_STIMULUS_TYPES,
  BOWL_WATCH_DECISION,
  DRINK_DECISION,
  DROWSY_DECISION,
  FEED_DECISION,
  IDLE_JUMP_DECISION,
  NEGATIVE_REACTION_DECISION,
  PET_DECISION,
  PET_IGNORED_DECISION,
  PLAY_DECISION,
  PLAY_POSE_DECISION,
  PLAYER_INTERACTION_QUEUE_ORDER,
  SLEEP_MODE_DECISION,
  STALE_BOWL_SNIFF_DECISION,
  STRETCH_DECISION,
  TOY_WATCH_DECISION,
  TSUNDERE_SNIFF_DECISION,
  WAKING_DECISION,
  YAWN_DECISION,
  criticalNeedsDecision,
  doubleTapBellyRollDecision,
  goDecision,
  groomDecision,
  idleBellyRollDecision,
  idleDecision,
  moderateNeedsDecision,
  napDecision,
  putDownStandDecision,
  runChaseDecision,
  selfFeedDecision,
  selfFeedSniffDecision,
  selfPlayDecision,
  type BehaviorVariant,
  type PlayerInteractionCommandType,
} from './constants';
import { BehaviorEngineError } from './errors';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;
const DESTINATIONS: readonly BehaviorDestination[] = Object.freeze(['toy', 'front', 'aside', 'favorite', 'bowl', 'tap']);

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
  | PetCatCommand
  | DestinationReachedCommand
  | TapFloorCommand;

type InteractionStimulus = FeedPetCommand | DrinkWaterCommand | PlayWithPetCommand | PetCatCommand;

/** 同一 Tick 內貓自己吃喝的內容（多份、多種合併為一次演出）。 */
export interface SelfFeedingInput {
  /** 吃到的食物商品；只喝水時為空陣列。 */
  readonly foodItemIds: readonly string[];
  readonly drank: boolean;
}

/** 尚未播放之自己吃喝演出。 */
export interface QueuedSelfFeeding {
  readonly foodItemIds: readonly string[];
  /** 吃喝所在 Tick 為夜間（歸 Priority 80）。 */
  readonly overnight: boolean;
}

/** 執行期仲裁狀態（不進存檔；PO 決策 1）。 */
export interface BehaviorRuntimeState {
  /** 最近一次 `evaluateBehavior` 時間點（時鐘倒退防呆）。 */
  readonly lastEvaluatedAt: number | null;
  readonly activeDecision: BehaviorDecision | null;
  readonly activeCategory: BehaviorCategory | null;
  readonly activePriority: BehaviorPriority | null;
  readonly activeVariant: BehaviorVariant | null;
  readonly activeStartedAt: number | null;
  /** `null` = 條件持續型（Priority 100／80）或跳台決策（持續到落地）。 */
  readonly activeEndsAt: number | null;
  /** 傲嬌 `sniff_and_turn_away` 2,000 ms 後自動接續之 `eat` 2,000 ms。 */
  readonly pendingFollowUp: BehaviorDecision | null;
  readonly pokeTimestampsMs: readonly number[];
  /** 15s 互動無效冷卻結束時間（`觸發時刻 + 4000 + 15000`；Q6-A 冷卻不延長）。 */
  readonly negativeCooldownEndsAt: number | null;
  /** 60s 提醒冷卻結束時間（自提醒 `startedAt` 起算）。 */
  readonly moderateReminderCooldownEndsAt: number | null;
  /** `waking` 期間排隊、尚未播放之互動動畫（依到達序；缺省＝無）。 */
  readonly queuedInteractions?: readonly InteractionStimulus[];
  /** `cat_loaf` 距上次哈欠擲骰之累計毫秒（跨次累計；缺省＝0）。 */
  readonly catLoafAccumulatedMs?: number;
  /** `yawn` 播放期間所屬之 `cat_loaf`，播完回到此趴姿（缺省＝無）。 */
  readonly yawningCatLoaf?: CatLoafSession;
  /** 排在目前動畫之後、玩家互動之前的自己吃喝演出（缺省＝無）。 */
  readonly queuedSelfFeedings?: readonly QueuedSelfFeeding[];
  /** 不新鮮撇頭之冷卻結束時間（自開始播放起算；缺省＝無冷卻）。 */
  readonly staleBowlSniffCooldownEndsAt?: number;
  /** 已被拖曳放下，等目前動畫結束後站立（缺省＝無）。 */
  readonly putDownPending?: boolean;
  /** 在此之前待機抽樣不選躺姿（缺省＝無）。 */
  readonly noLieUntil?: number;
  /** 答應玩球、等 `PlayWithPet` 中：此時間前夜間不入睡。 */
  readonly toyWaitUntil?: number;
  /** 自主行為的記憶（缺省＝全新）。 */
  readonly autonomous?: AutonomousMemory;
}

type IdleKind = 'rest' | ActiveIdleOption;

/** 自主行為的執行期記憶；到期或不存在的欄位省略。 */
export interface AutonomousMemory {
  /** 上一個（或進行中）待機動作；被其他行為打斷後缺省。 */
  readonly lastIdle?: IdleKind;
  readonly napReadyAt?: number;
  readonly groomReadyAt?: number;
  readonly chaseReadyAt?: number;
  readonly selfPlayReadyAt?: number;
  /** 最近 10 分鐘內玩完球的時間。 */
  readonly selfPlayEndedAt?: readonly number[];
  /** 已判定過的撒嬌時段。 */
  readonly begSlot?: number;
  /** 剛生過氣：此時間前不判定撒嬌。 */
  readonly begReadyAt?: number;
  readonly lastIgnoredAt?: number;
  /** 上次不理人之後撒嬌過。 */
  readonly begged?: boolean;
  /** 第一次摸摸已用掉的那次前景（`foregroundSince`）。 */
  readonly pettedForeground?: number;
  readonly foodPouredAt?: number;
  /** 進行中的自己吃喝包含食物。 */
  readonly eatingFood?: boolean;
}

/** 進行中之單次 `cat_loaf`（`endsAt` 不因哈欠改變）。 */
export interface CatLoafSession {
  readonly decision: BehaviorDecision;
  readonly startedAt: number;
  readonly endsAt: number;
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
  /**
   * 宿主編排層提供之環境可行性（D-263-61 P-2 A；契約 §3.1）；缺省視為全部不可（`DEFAULT_BEHAVIOR_AFFORDANCES`）。
   * 待機抽樣：`canJump: false` 時跳台權重為 `0`（PRD v2.1.34 §8.B.1-A「待機抽樣規則」）。
   */
  readonly affordances?: BehaviorAffordances;
  /** 本 Tick 貓自己吃喝的內容（缺省＝沒有吃喝）。 */
  readonly selfFeeding?: SelfFeedingInput;
  /** 需求已到開始門檻，但對應的碗有份數卻不新鮮（缺省＝`false`）。 */
  readonly staleBowl?: boolean;
  /** 本 Tick 睡覺被玩具打擾到生氣（缺省＝`false`）；沿用 Priority 90 的動畫、時長與冷卻。 */
  readonly sleepDisturbed?: boolean;
  /** 本 Tick 貓答應玩球（缺省＝`false`）：夜間睡著者播 `waking`，並保持清醒等 `PlayWithPet`。 */
  readonly toyAccepted?: boolean;
  /** App 進入前景的時間；缺省或 `null`＝不受前景條件限制（放養桌面）。 */
  readonly foregroundSince?: number | null;
  /** 本 Tick 倒了飼料或水、或在家丟玩具（缺省＝`false`）：打盹即醒。 */
  readonly nudged?: boolean;
  /** 本 Tick 倒了飼料：貓當下有沒有吃（缺省＝沒倒）。 */
  readonly foodPoured?: 'eaten' | 'uneaten';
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

/** 排隊互動逐項驗證（Fail-Closed；欄位規則同 `assertStimuli`，惟 `timestamp` 為指令當下時刻，不須等於 `now`）。 */
function assertQueuedInteraction(value: unknown, label: string): void {
  if (!isPlainObject(value)) fail('INVALID_STATE', `${label} must be an object.`);
  const type = value['type'];
  if (typeof type !== 'string' || !(PLAYER_INTERACTION_QUEUE_ORDER as readonly string[]).includes(type)) {
    fail('INVALID_STATE', `${label}.type must be one of ${PLAYER_INTERACTION_QUEUE_ORDER.join(', ')}.`);
  }
  assertTimestamp(value['timestamp'], `${label}.timestamp`);
  if (type === 'FeedPet' && typeof value['itemId'] !== 'string') fail('INVALID_STATE', `${label}.itemId must be a string.`);
  if (type === 'PetCat' && value['gesture'] !== undefined && value['gesture'] !== 'double_tap') {
    fail('INVALID_STATE', `${label}.gesture must be 'double_tap' when present.`);
  }
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/** 驗證自己吃喝輸入；沒有吃喝時回傳 `null`。 */
function toQueuedSelfFeeding(value: unknown, overnight: boolean): QueuedSelfFeeding | null {
  if (value === undefined) return null;
  if (!isPlainObject(value) || !isStringArray(value['foodItemIds']) || typeof value['drank'] !== 'boolean') {
    fail('INVALID_STIMULUS', 'selfFeeding must have foodItemIds (string[]) and drank (boolean).');
  }
  const foodItemIds = value['foodItemIds'];
  if (foodItemIds.length === 0 && !value['drank']) return null;
  return Object.freeze({ foodItemIds: Object.freeze([...foodItemIds]), overnight });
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
  const queued = value['queuedInteractions'];
  if (queued !== undefined) {
    if (!Array.isArray(queued)) fail('INVALID_STATE', 'state.queuedInteractions must be an array when present.');
    queued.forEach((item: unknown, i) => assertQueuedInteraction(item, `state.queuedInteractions[${i}]`));
  }
  const loafMs = value['catLoafAccumulatedMs'];
  if (loafMs !== undefined && (typeof loafMs !== 'number' || !(loafMs >= 0 && loafMs < C.YAWN_CHECK_INTERVAL_MS))) {
    fail('INVALID_STATE', `state.catLoafAccumulatedMs must be within [0, ${C.YAWN_CHECK_INTERVAL_MS}) when present.`);
  }
  const loaf = value['yawningCatLoaf'];
  if (loaf !== undefined) {
    if (!isPlainObject(loaf) || !isPlainObject(loaf['decision'])) fail('INVALID_STATE', 'state.yawningCatLoaf must be an object when present.');
    assertTimestamp(loaf['startedAt'], 'state.yawningCatLoaf.startedAt');
    assertTimestamp(loaf['endsAt'], 'state.yawningCatLoaf.endsAt');
  }
  const selfFeedings = value['queuedSelfFeedings'];
  if (selfFeedings !== undefined) {
    if (!Array.isArray(selfFeedings)) fail('INVALID_STATE', 'state.queuedSelfFeedings must be an array when present.');
    selfFeedings.forEach((item: unknown, i) => {
      if (!isPlainObject(item) || !isStringArray(item['foodItemIds']) || typeof item['overnight'] !== 'boolean') {
        fail('INVALID_STATE', `state.queuedSelfFeedings[${i}] must have foodItemIds (string[]) and overnight (boolean).`);
      }
    });
  }
  if (value['staleBowlSniffCooldownEndsAt'] !== undefined) {
    assertTimestamp(value['staleBowlSniffCooldownEndsAt'], 'state.staleBowlSniffCooldownEndsAt');
  }
  if (value['putDownPending'] !== undefined && typeof value['putDownPending'] !== 'boolean') {
    fail('INVALID_STATE', 'state.putDownPending must be a boolean when present.');
  }
  if (value['noLieUntil'] !== undefined) assertTimestamp(value['noLieUntil'], 'state.noLieUntil');
  if (value['toyWaitUntil'] !== undefined) assertTimestamp(value['toyWaitUntil'], 'state.toyWaitUntil');
  const memory = value['autonomous'];
  if (memory !== undefined) {
    if (!isPlainObject(memory)) fail('INVALID_STATE', 'state.autonomous must be an object when present.');
    for (const key of ['napReadyAt', 'groomReadyAt', 'chaseReadyAt', 'selfPlayReadyAt', 'begReadyAt', 'lastIgnoredAt', 'pettedForeground', 'foodPouredAt', 'begSlot'] as const) {
      if (memory[key] !== undefined) assertTimestamp(memory[key], `state.autonomous.${key}`);
    }
    const plays = memory['selfPlayEndedAt'];
    if (plays !== undefined) {
      if (!Array.isArray(plays)) fail('INVALID_STATE', 'state.autonomous.selfPlayEndedAt must be an array when present.');
      plays.forEach((t: unknown, i) => assertTimestamp(t, `state.autonomous.selfPlayEndedAt[${i}]`));
    }
    for (const key of ['begged', 'eatingFood'] as const) {
      if (memory[key] !== undefined && typeof memory[key] !== 'boolean') fail('INVALID_STATE', `state.autonomous.${key} must be a boolean when present.`);
    }
    const lastIdle = memory['lastIdle'];
    if (lastIdle !== undefined && lastIdle !== 'rest' && !(ACTIVE_IDLE_OPTION_ORDER as readonly unknown[]).includes(lastIdle)) {
      fail('INVALID_STATE', "state.autonomous.lastIdle must be 'rest' or an idle option when present.");
    }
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
      if (s['afterDrag'] !== undefined && typeof s['afterDrag'] !== 'boolean') {
        fail('INVALID_STIMULUS', `stimuli[${i}].afterDrag must be a boolean when present.`);
      }
    }
    if (type === 'DestinationReached' && typeof s['reached'] !== 'boolean') fail('INVALID_STIMULUS', `stimuli[${i}].reached must be a boolean.`);
    if (type === 'FeedPet' && typeof s['itemId'] !== 'string') fail('INVALID_STIMULUS', `stimuli[${i}].itemId must be a string.`);
    if (type === 'PetCat' && s['gesture'] !== undefined && s['gesture'] !== 'double_tap') {
      fail('INVALID_STIMULUS', `stimuli[${i}].gesture must be 'double_tap' when present.`);
    }
  });
}

/**
 * 驗證並正規化 `affordances`（D-263-61 P-2 A）：`undefined` ➔ `DEFAULT_BEHAVIOR_AFFORDANCES`（全部不可）；
 * 其餘須為含 `canWalk`／`canJump`／`onPlatform` 三個 boolean 之物件，回傳凍結副本（Fail-Closed）。
 */
export function normalizeBehaviorAffordances(value: unknown): Readonly<BehaviorAffordances> {
  if (value === undefined) return DEFAULT_BEHAVIOR_AFFORDANCES;
  if (!isPlainObject(value)) fail('INVALID_STATE', 'affordances must be an object when present.');
  for (const key of ['canWalk', 'canJump', 'onPlatform'] as const) {
    if (typeof value[key] !== 'boolean') fail('INVALID_STATE', `affordances.${key} must be a boolean.`);
  }
  const destinations = value['destinations'];
  if (destinations !== undefined && !(Array.isArray(destinations) && destinations.every((d) => (DESTINATIONS as readonly unknown[]).includes(d)))) {
    fail('INVALID_STATE', `affordances.destinations must only contain ${DESTINATIONS.join(', ')}.`);
  }
  return Object.freeze({
    ...(destinations === undefined ? {} : { destinations: Object.freeze([...(destinations as BehaviorDestination[])]) }),
    canWalk: value['canWalk'] as boolean,
    canJump: value['canJump'] as boolean,
    onPlatform: value['onPlatform'] as boolean,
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

/** `utcMs`（含）之前最近一次本地 `hour:00:00.000` 之 UTC 毫秒。 */
export function lastLocalHour(utcMs: number, timezoneOffsetMinutes: number, hour: number): number {
  const elapsed = localTimeOfDayMs(utcMs, timezoneOffsetMinutes) - hour * MS_PER_HOUR;
  return Math.floor(utcMs) - (elapsed < 0 ? elapsed + MS_PER_DAY : elapsed);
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
  if (type === 'PokePet' || type === 'TriggerLanding' || type === 'DestinationReached' || type === 'TapFloor') return command as unknown as BehaviorStimulus;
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

function isDoubleTap(stimulus: InteractionStimulus): boolean {
  return stimulus.type === 'PetCat' && stimulus.gesture === 'double_tap';
}

/** 入列用凍結副本：呼叫端事後改動或重用指令物件，不影響稍後播放之動畫。 */
function frozenCopies(interactions: readonly InteractionStimulus[]): InteractionStimulus[] {
  return interactions.map((s) => Object.freeze({ ...s }));
}

/** 傲嬌先拒後吃（§8.B.2 第 1 點）；只在前兩項條件成立時抽 1 次亂數。 */
function rollsTsundereSniff(foodItemIds: readonly string[], pet: PetState, rng: RandomGenerator): boolean {
  return (
    foodItemIds.includes(C.TSUNDERE_SNIFF_ITEM_ID) &&
    pet.basePersonality.tsundere >= C.TSUNDERE_THRESHOLD &&
    draw(rng) < C.TSUNDERE_SNIFF_PROBABILITY
  );
}

/** 開始一次自己吃喝的演出（傲嬌撇頭後之 `eat` 於撇頭播完時接續）。 */
function startSelfFeeding(item: QueuedSelfFeeding, at: number, pet: PetState, rng: RandomGenerator): Active {
  const category: BehaviorCategory = item.overnight ? 'SLEEP_MODE' : 'IDLE_AND_PATROL';
  return rollsTsundereSniff(item.foodItemIds, pet, rng)
    ? timed(selfFeedSniffDecision(item.overnight), category, 'SELF_FEED_SNIFF', at)
    : timed(selfFeedDecision(item.overnight), category, 'SELF_FEED', at);
}

function isSelfFeedingPerformance(active: Active | null): boolean {
  return active !== null && (active.variant === 'SELF_FEED' || active.variant === 'SELF_FEED_SNIFF');
}

function isPutDown(active: Active): boolean {
  return active.variant === 'PUT_DOWN_STAND' || active.variant === 'PUT_DOWN_WALK';
}

/** 放下後站完接著走；不能走時再站同樣長度。 */
function startPutDownWalk(at: number, night: boolean, canWalk: boolean, rng: RandomGenerator): Active {
  const durationMs = night
    ? C.PUT_DOWN_NIGHT_WALK_DURATION_MS
    : uniformDuration(rng, C.PUT_DOWN_WALK_MIN_DURATION_MS, C.PUT_DOWN_WALK_MAX_DURATION_MS);
  return timed(canWalk ? idleDecision('walk', durationMs) : putDownStandDecision(durationMs), 'IDLE_AND_PATROL', 'PUT_DOWN_WALK', at);
}

/** 開始一個 Priority 40 互動動畫；`followUp` 為傲嬌撇頭後接續之 `eat`。 */
function startInteraction(
  stimulus: InteractionStimulus,
  at: number,
  pet: PetState,
  rng: RandomGenerator,
): { readonly active: Active; readonly followUp: BehaviorDecision | null } {
  const play = (decision: BehaviorDecision, variant: BehaviorVariant, followUp: BehaviorDecision | null = null) => ({
    active: timed(decision, 'PLAYER_INTERACTION', variant, at),
    followUp,
  });
  switch (stimulus.type) {
    case 'FeedPet': {
      return rollsTsundereSniff([stimulus.itemId], pet, rng) ? play(TSUNDERE_SNIFF_DECISION, 'TSUNDERE_SNIFF', FEED_DECISION) : play(FEED_DECISION, 'FEED');
    }
    case 'DrinkWater':
      return play(DRINK_DECISION, 'DRINK');
    case 'PlayWithPet':
      return play(PLAY_DECISION, 'PLAY');
    case 'PetCat':
      // 雙擊頭部（App 端判斷 800 ms 後標記 `gesture: 'double_tap'`；D-263-61 P-4 B＋D1）➔ `belly_roll` 取代 `pet`
      return stimulus.gesture === 'double_tap'
        ? play(doubleTapBellyRollDecision(uniformDuration(rng, C.BELLY_ROLL_MIN_DURATION_MS, C.BELLY_ROLL_MAX_DURATION_MS)), 'PET_DOUBLE_TAP')
        : play(PET_DECISION, 'PET');
  }
}

/**
 * 推算貓咪於 `nightStart` 起之該夜何時入睡。`last` 為結算後仍進行中（`running`）或最後結束之行為。
 * 回傳 `null` 表示未入睡；`drowsy` 表示待機中跨過 23:00，`nightStart` 起先播 `drowsy`（D-263-70(2)）。
 */
function sleepOnset(
  last: Active | null,
  running: boolean,
  lastEvaluatedAt: number | null,
  nightStart: number,
): { readonly at: number; readonly drowsy: boolean } | null {
  if (last === null || lastEvaluatedAt === null) return null;
  if (last.variant === 'SLEEP') return { at: Math.min(last.startedAt, lastEvaluatedAt), drowsy: false };
  if (last.category === 'CRITICAL_NEEDS') return null;
  // 夜間放下後的站立、走路播完即入睡；23:00 前開始者比照待機
  if (isPutDown(last) && lastEvaluatedAt >= nightStart) return running || last.endsAt === null ? null : { at: last.endsAt, drowsy: false };
  const viaDrowsy = { at: nightStart + C.DROWSY_DURATION_MS, drowsy: true };
  if (last.category === 'IDLE_AND_PATROL') return lastEvaluatedAt < nightStart ? viaDrowsy : null;
  // 其他計時行為於 23:00 前結束 ➔ 其後已回到待機
  if (last.endsAt === null || last.endsAt < nightStart) return last.endsAt === null ? null : viaDrowsy;
  // 提醒（60）於 23:00 被睡眠（80）取代；40／90／`waking`／夜間自己吃喝播完才入睡
  if (last.category === 'MODERATE_NEEDS') return lastEvaluatedAt < nightStart ? { at: nightStart, drowsy: false } : null;
  return running ? null : { at: last.endsAt, drowsy: false };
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
  const affordances = normalizeBehaviorAffordances(input.affordances);
  if (state.lastEvaluatedAt !== null && now < state.lastEvaluatedAt) {
    fail('CLOCK_ROLLBACK', `now (${now}) is earlier than the last evaluation (${state.lastEvaluatedAt}).`);
  }

  let pet = inputPet;
  let active = activeOf(state);
  let pendingFollowUp = state.pendingFollowUp;
  let negativeCooldownEndsAt = state.negativeCooldownEndsAt;
  let moderateReminderCooldownEndsAt = state.moderateReminderCooldownEndsAt;
  let started: Active | null = null;

  let queue: readonly InteractionStimulus[] = state.queuedInteractions ?? [];
  let catLoafMs = state.catLoafAccumulatedMs ?? 0;
  let yawningCatLoaf: Active | null =
    state.yawningCatLoaf === undefined ? null : { ...state.yawningCatLoaf, category: 'IDLE_AND_PATROL', variant: 'IDLE_CAT_LOAF' };
  /** 事件時間戳覆寫（哈欠播完回到原趴姿時，`startedAt` 仍為原趴姿起點）。 */
  let resumedAt: number | null = null;
  const night = isSleepPeriod(now, timezoneOffsetMinutes);
  const nightStart = lastLocalHour(now, timezoneOffsetMinutes, C.SLEEP_START_HOUR);
  const selfFeeding = toQueuedSelfFeeding(input.selfFeeding, night);
  if (input.staleBowl !== undefined && typeof input.staleBowl !== 'boolean') fail('INVALID_STIMULUS', 'staleBowl must be a boolean when present.');
  if (input.sleepDisturbed !== undefined && typeof input.sleepDisturbed !== 'boolean') fail('INVALID_STIMULUS', 'sleepDisturbed must be a boolean when present.');
  if (input.toyAccepted !== undefined && typeof input.toyAccepted !== 'boolean') fail('INVALID_STIMULUS', 'toyAccepted must be a boolean when present.');
  let toyWaitUntil = state.toyWaitUntil !== undefined && now < state.toyWaitUntil ? state.toyWaitUntil : null;
  let selfFeedings: readonly QueuedSelfFeeding[] = state.queuedSelfFeedings ?? [];
  let staleSniffCooldownEndsAt = state.staleBowlSniffCooldownEndsAt ?? null;
  if (input.nudged !== undefined && typeof input.nudged !== 'boolean') fail('INVALID_STIMULUS', 'nudged must be a boolean when present.');
  const foregroundSince = input.foregroundSince ?? null;
  if (foregroundSince !== null) assertTimestamp(foregroundSince, 'foregroundSince');
  const memory: AutonomousMemory = state.autonomous ?? {};
  let foodPouredAt = memory.foodPouredAt !== undefined && now - memory.foodPouredAt < A.FOOD_POURED_WINDOW_MS ? memory.foodPouredAt : undefined;
  if (input.foodPoured !== undefined) foodPouredAt = now;
  let { begSlot: lastBegSlot, begReadyAt, lastIgnoredAt, begged = false, pettedForeground } = memory;
  let eatingFood = memory.eatingFood === true;
  const beginSelfFeeding = (item: QueuedSelfFeeding, at: number): Active => {
    if (item.foodItemIds.length > 0) eatingFood = true;
    return startSelfFeeding(item, at, pet, rng);
  };
  let noLieUntil = state.noLieUntil !== undefined && now < state.noLieUntil ? state.noLieUntil : null;
  /** 先前放下、仍在等目前動畫結束（逾時不補播）。 */
  const putDownWaiting = state.putDownPending === true && noLieUntil !== null;

  // 1a. `cat_loaf` 累計與哈欠擲骰（每累計滿 8,000 ms 擲一次 20%；哈欠時間計入，趴姿總時長不變；D-263-70(4)）
  const loaf = yawningCatLoaf ?? (active !== null && active.variant === 'IDLE_CAT_LOAF' ? active : null);
  if (loaf !== null && loaf.endsAt !== null && state.lastEvaluatedAt !== null) {
    const from = Math.max(state.lastEvaluatedAt, loaf.startedAt);
    // 跨過 23:00 即離開 `cat_loaf`，不再累計
    const to = Math.min(now, loaf.endsAt, from < nightStart ? nightStart : Number.POSITIVE_INFINITY);
    if (to > from) {
      const firstRollAt = from + (C.YAWN_CHECK_INTERVAL_MS - catLoafMs);
      catLoafMs = (catLoafMs + to - from) % C.YAWN_CHECK_INTERVAL_MS;
      for (let rollAt = firstRollAt; rollAt <= to; rollAt += C.YAWN_CHECK_INTERVAL_MS) {
        const endsAt = Math.min(rollAt + C.YAWN_DURATION_MS, loaf.endsAt);
        // 哈欠不得延長 `cat_loaf`；本次評估前已整段播完者不補播
        if (draw(rng) < C.YAWN_PROBABILITY && endsAt > now) {
          active = { decision: YAWN_DECISION, category: 'IDLE_AND_PATROL', variant: 'IDLE_YAWN', startedAt: rollAt, endsAt };
          started = active;
          yawningCatLoaf = loaf;
        }
      }
    }
  }
  if (yawningCatLoaf !== null && active !== null && active.endsAt !== null && active.endsAt <= now) {
    resumedAt = active.endsAt;
    active = yawningCatLoaf;
    started = active;
    yawningCatLoaf = null;
  }

  // 打盹跨過 23:00：直接接 `sleep`，不經 `drowsy`
  if (active !== null && active.variant === 'IDLE_NAP' && active.endsAt !== null) {
    const bedtime = lastLocalHour(Math.min(now, active.endsAt), timezoneOffsetMinutes, C.SLEEP_START_HOUR);
    if (bedtime > active.startedAt) {
      active = held(SLEEP_MODE_DECISION, 'SLEEP_MODE', 'SLEEP', bedtime);
      started = active;
    }
  }

  // 1b. 結算已到期之計時行為，接續者一律自前一段 `endsAt` 起算：傲嬌撇頭 ➔ eat；`run_chase` 正常結束 ➔ `play_pose`
  //     （被中斷者已非進行中、不接續）；`drowsy` ➔ `sleep`；其餘 ➔ 排隊中之自己吃喝，再輪到排隊互動
  let lastEnded: Active | null = null;
  while (active !== null && active.endsAt !== null && active.endsAt <= now) {
    const ended: Active = active;
    const at = active.endsAt;
    let follow: Active | null = null;
    if (ended.variant === 'TSUNDERE_SNIFF' && pendingFollowUp !== null) {
      follow = timed(pendingFollowUp, 'PLAYER_INTERACTION', 'FEED', at);
      pendingFollowUp = null;
    } else if (ended.variant === 'IDLE_RUN_CHASE') {
      follow = timed(PLAY_POSE_DECISION, 'IDLE_AND_PATROL', 'IDLE_PLAY_POSE', at);
    } else if (ended.variant === 'PUT_DOWN_STAND') {
      follow = startPutDownWalk(at, isSleepPeriod(ended.startedAt, timezoneOffsetMinutes), affordances.canWalk, rng);
    } else if (ended.variant === 'DROWSY') {
      follow = held(SLEEP_MODE_DECISION, 'SLEEP_MODE', 'SLEEP', at);
    } else if (ended.variant === 'SELF_FEED_SNIFF') {
      follow = timed(selfFeedDecision(ended.category === 'SLEEP_MODE'), ended.category, 'SELF_FEED', at);
    } else if (selfFeedings.length > 0) {
      follow = beginSelfFeeding(selfFeedings[0]!, at);
      selfFeedings = selfFeedings.slice(1);
      pendingFollowUp = null;
    } else if (queue.length > 0) {
      const begun = startInteraction(queue[0]!, at, pet, rng);
      queue = queue.slice(1);
      follow = begun.active;
      pendingFollowUp = begun.followUp;
    } else if ((ended.variant === 'PET_IGNORED' || ended.variant === 'IDLE_TOY_WATCH') && affordances.canWalk && !isSleepPeriod(at, timezoneOffsetMinutes)) {
      // 不理人、只看球：之後走開
      follow = startWalk(at, rng);
    } else if (ended.variant === 'WAKING' && ended.startedAt === lastLocalHour(ended.startedAt, timezoneOffsetMinutes, C.SLEEP_END_HOUR)) {
      follow = timed(STRETCH_DECISION, 'IDLE_AND_PATROL', 'IDLE_STRETCH', at);
    }
    if (follow === null) {
      pendingFollowUp = null;
      lastEnded = ended;
    } else {
      started = follow;
    }
    active = follow;
  }

  // 1c. 07:00 自然醒：睡眠中跨過 07:00 ➔ `waking`（自 07:00 起算；已播完者不補播）
  if (!night && !putDownWaiting && state.lastEvaluatedAt !== null) {
    const dayStart = lastLocalHour(now, timezoneOffsetMinutes, C.SLEEP_END_HOUR);
    if (state.lastEvaluatedAt < dayStart) {
      const lastNightStart = lastLocalHour(dayStart, timezoneOffsetMinutes, C.SLEEP_START_HOUR);
      const onset = sleepOnset(active ?? lastEnded, active !== null, state.lastEvaluatedAt, lastNightStart);
      if (onset !== null && onset.at < dayStart) {
        const waking = timed(WAKING_DECISION, 'SLEEP_MODE', 'WAKING', dayStart);
        const stretch = timed(STRETCH_DECISION, 'IDLE_AND_PATROL', 'IDLE_STRETCH', dayStart + C.WAKING_DURATION_MS);
        active = now < stretch.startedAt ? waking : now < stretch.endsAt! ? stretch : null;
        lastEnded = null;
        if (active !== null) started = active;
      }
    }
  }
  let pokes = state.pokeTimestampsMs.filter((t) => t >= now - C.POKE_WINDOW_MS && t <= now);

  // 2. Priority 90 刺激記帳（Q6-A、Q12-A、Q13-A：不論動畫是否被 100 壓過皆照常記帳）
  const inNegativeWindow = (): boolean =>
    (active !== null && active.category === 'NEGATIVE_REACTION' && active.endsAt !== null && now < active.endsAt) ||
    (negativeCooldownEndsAt !== null && now < negativeCooldownEndsAt);
  let negativeTriggered: 'LANDING' | 'POKE' | null = null;
  const landing = stimuli.some((s) => s.type === 'TriggerLanding' && s.dropHeightRatio > C.LANDING_DROP_HEIGHT_RATIO_MIN_EXCLUSIVE);
  if (landing || input.sleepDisturbed === true) {
    // 冷卻中（或 90 動畫中）仍播 4s 動畫但不延長／不重設冷卻；否則起算新冷卻
    if (!inNegativeWindow()) negativeCooldownEndsAt = now + C.NEGATIVE_REACTION_DURATION_MS + C.NEGATIVE_COOLDOWN_MS;
    negativeTriggered = landing ? 'LANDING' : 'POKE';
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

  // 開始玩或被惹生氣即不再等；同 Tick 已送 `PlayWithPet` 者不需要等
  if (negativeTriggered !== null || stimuli.some((s) => s.type === 'PlayWithPet')) toyWaitUntil = null;
  else if (input.toyAccepted === true) toyWaitUntil = now + C.TOY_WAIT_MS;

  // 3. 仲裁
  const criticalIcons = resolveCriticalIcons(pet);
  const interactions = sortInteractions(stimuli);
  // 雙擊只在佇列首位為 `PetCat` 時生效：同 Tick 有 `FeedPet`／`DrinkWater`／`PlayWithPet` 時仍以其為先（PRD §8.B.1）
  const doubleTap = interactions[0]?.type === 'PetCat' ? interactions.find(isDoubleTap) : undefined;
  const onset = night && !putDownWaiting ? sleepOnset(active ?? lastEnded, active !== null, state.lastEvaluatedAt, nightStart) : null;
  const putDown = stimuli.some((s) => s.type === 'TriggerLanding' && s.afterDrag === true);
  let putDownPending = putDown || putDownWaiting;
  let next: Active;
  const beginPutDown = (): Active => {
    putDownPending = false;
    return timed(putDownStandDecision(C.PUT_DOWN_STAND_DURATION_MS), 'IDLE_AND_PATROL', 'PUT_DOWN_STAND', now);
  };
  /** 將本 Tick 的自己吃喝排到目前動畫之後。 */
  const enqueueSelfFeeding = (): void => {
    if (selfFeeding !== null) selfFeedings = [...selfFeedings, selfFeeding];
  };
  /** 立即開始佇列首位之互動，其餘留在佇列。 */
  const beginQueued = (): Active => {
    const begun = startInteraction(queue[0]!, now, pet, rng);
    queue = queue.slice(1);
    pendingFollowUp = begun.followUp;
    return begun.active;
  };

  if (criticalIcons.length > 0) {
    // 100：可中斷任何低優先級（含 90 與 40 eat）；持續至三者皆達標
    if (active !== null && active.category === 'CRITICAL_NEEDS' && sameIcons(active.decision.iconIds, criticalIcons)) {
      next = active;
    } else {
      next = held(criticalNeedsDecision(criticalIcons), 'CRITICAL_NEEDS', 'CRITICAL', now);
      started = next;
    }
    pendingFollowUp = null;
    queue = [];
    putDownPending = false;
  } else if (negativeTriggered !== null) {
    // 90：同 Tick `LANDING > POKE`；可暫時喚醒睡眠、中斷 40
    next = timed(NEGATIVE_REACTION_DECISION, 'NEGATIVE_REACTION', negativeTriggered, now);
    started = next;
    pendingFollowUp = null;
    queue = [];
  } else if (runningOf(active, 'NEGATIVE_REACTION', now) !== null) {
    // 進行中之 90：新到之 40 互動動畫丟棄（Q11-A）
    next = runningOf(active, 'NEGATIVE_REACTION', now)!;
  } else if (doubleTap !== undefined && runningOf(active, 'PLAYER_INTERACTION', now)?.variant === 'PET') {
    // Q11-A 例外 (a)：雙擊之第 2 下撞上進行中之一般 `pet` ➔ 自當下以 `belly_roll` 取代（800 ms 由 App 端判斷，此處不重複計時）
    next = startInteraction(doubleTap, now, pet, rng).active;
    started = next;
    enqueueSelfFeeding();
  } else if (runningOf(active, 'PLAYER_INTERACTION', now) !== null) {
    // 進行中之 40 僅可被 100／90 中斷（Q5-A）；不被睡眠、提醒、待機或新到之 40 中斷（Q11-A）
    next = runningOf(active, 'PLAYER_INTERACTION', now)!;
    enqueueSelfFeeding();
  } else if (active !== null && (active.variant === 'WAKING' || (isSelfFeedingPerformance(active) && active.category === 'SLEEP_MODE'))) {
    // 進行中之 `waking` 或夜間自己吃喝：期間到達之有效互動排隊、不丟棄（PRD §8.B.1、§8.B.1-A）
    enqueueSelfFeeding();
    queue = [...queue, ...frozenCopies(interactions)];
    next = active;
  } else if (selfFeeding !== null && night) {
    // 夜間自己吃喝：睡著時先播 `waking`，醒著（含 `drowsy`）直接開始；同 Tick 之玩家互動排在其後
    const asleep = (active !== null && active.variant === 'SLEEP') || (onset !== null && onset.at < now);
    if (asleep) {
      next = timed(WAKING_DECISION, 'SLEEP_MODE', 'WAKING', now);
      selfFeedings = [selfFeeding];
    } else {
      next = beginSelfFeeding(selfFeeding, now);
    }
    started = next;
    queue = frozenCopies(interactions);
    pendingFollowUp = null;
  } else if (interactions.length > 0 && onset !== null && onset.at < now) {
    // 夜間睡眠中被有效互動喚醒：先播 `waking` 再依序播互動動畫（數值已由 Economy 立即結算；D-263-70(3)）
    next = timed(WAKING_DECISION, 'SLEEP_MODE', 'WAKING', now);
    started = next;
    queue = frozenCopies(interactions);
    pendingFollowUp = null;
  } else if (interactions.length > 0 && queue.length > 0) {
    // 白天自己吃喝被新互動中斷，而 `waking` 期間排隊之互動尚未播放：依到達序執行、不丟棄
    queue = [...queue, ...frozenCopies(interactions)];
    next = beginQueued();
    started = next;
  } else if (interactions.length > 0) {
    // 40：有效互動可搶佔 `drowsy`、提醒與待機（Q5-A）；被延後之提醒不消耗 60s 冷卻
    // 同 Tick 同時有一般 `PetCat` 與雙擊 ➔ 播雙擊；不影響 `FeedPet > DrinkWater > PlayWithPet > PetCat` 佇列序
    const first = interactions[0]!;
    const ignored =
      !night &&
      first.type === 'PetCat' &&
      doubleTap === undefined &&
      begged &&
      (lastIgnoredAt === undefined || now - lastIgnoredAt >= A.IGNORE_COOLDOWN_MS) &&
      (foregroundSince === null || pettedForeground === foregroundSince) &&
      active?.variant !== 'IDLE_GO_BEG' &&
      active?.variant !== 'IDLE_BEG' &&
      !(negativeCooldownEndsAt !== null && now < negativeCooldownEndsAt) &&
      !isUncomfortable(pet) &&
      rollIgnore(pet.genetics.seed, now, ignoreProbability(pet));
    if (ignored) {
      next = timed(PET_IGNORED_DECISION, 'PLAYER_INTERACTION', 'PET_IGNORED', now);
      pendingFollowUp = null;
      lastIgnoredAt = now;
      begged = false;
    } else {
      const begun = startInteraction(doubleTap ?? first, now, pet, rng);
      next = begun.active;
      pendingFollowUp = begun.followUp;
    }
    started = next;
  } else if (night) {
    // 80：本地 23:00～07:00；40 結束後自動回歸；待機中跨過 23:00 先播 `drowsy`（自 23:00 起算，已播完者直接 `sleep`）
    if (putDownPending) {
      next = beginPutDown();
      started = next;
    } else if (toyWaitUntil !== null) {
      // 答應玩球：睡著者先播 `waking`，之後站著等 `PlayWithPet`
      const asleep = active?.variant === 'SLEEP' || (onset !== null && onset.at < now);
      if (input.toyAccepted === true && asleep) {
        next = timed(WAKING_DECISION, 'SLEEP_MODE', 'WAKING', now);
        started = next;
      } else if (input.toyAccepted !== true && active?.variant === 'TOY_WAIT') {
        next = active;
      } else {
        next = timed(putDownStandDecision(toyWaitUntil - now), 'IDLE_AND_PATROL', 'TOY_WAIT', now);
        started = next;
      }
    } else if (active !== null && (active.category === 'SLEEP_MODE' || (isPutDown(active) && onset?.drowsy !== true))) {
      next = active;
    } else if (onset !== null && onset.drowsy && now < onset.at) {
      next = timed(DROWSY_DECISION, 'SLEEP_MODE', 'DROWSY', nightStart);
      started = next;
    } else {
      next = held(SLEEP_MODE_DECISION, 'SLEEP_MODE', 'SLEEP', now);
      started = next;
    }
  } else {
    const moderateIcons = resolveModerateIcons(pet);
    const runningReminder = runningOf(active, 'MODERATE_NEEDS', now);
    // 跳台決策持續到落地：未收到 `TriggerLanding`（不論高度比）前不重抽（D-263-71(2)）
    const jumping = active !== null && active.variant === 'IDLE_JUMP' && !stimuli.some((s) => s.type === 'TriggerLanding');
    let runningIdle = jumping ? active : runningOf(active, 'IDLE_AND_PATROL', now);
    const uncomfortable = isUncomfortable(pet);
    const waitingToy = toyWaitUntil !== null;
    /** 走去某處的結果；逾時沒通知視同到不了。 */
    let arrival: { readonly variant: BehaviorVariant; readonly reached: boolean } | null = null;
    if (lastEnded !== null && lastEnded.decision.destination !== undefined) arrival = { variant: lastEnded.variant, reached: false };
    if (runningIdle !== null && runningIdle.decision.destination !== undefined) {
      const report = stimuli.find((s): s is DestinationReachedCommand => s.type === 'DestinationReached');
      if (report !== undefined) {
        arrival = { variant: runningIdle.variant, reached: report.reached };
        runningIdle = null;
      }
    }
    if (
      runningIdle !== null &&
      ((runningIdle.variant === 'IDLE_NAP' &&
        (input.nudged === true || input.staleBowl === true || uncomfortable || stimuli.some((s) => s.type === 'PokePet'))) ||
        (input.toyAccepted === true && STOPPED_BY_TOY.has(runningIdle.variant)))
    ) {
      runningIdle = null;
    }
    const canGo = (destination: BehaviorDestination): boolean => affordances.destinations?.includes(destination) === true;
    const go = (destination: BehaviorDestination, variant: BehaviorVariant): Active => timed(goDecision(destination), 'IDLE_AND_PATROL', variant, now);
    /** 倒了飼料沒吃 ➔ 去看碗；點地板 ➔ 走過去。 */
    const lured = (): Active | null => {
      if (waitingToy || (runningIdle !== null && NOT_LURED.has(runningIdle.variant))) return null;
      if (input.foodPoured === 'uneaten' && canGo('bowl')) {
        const probability = bowlWatchProbability(pet);
        if (probability >= 1 || draw(rng) < probability) return go('bowl', 'IDLE_GO_BOWL');
      }
      if (stimuli.some((s) => s.type === 'TapFloor') && canGo('tap') && draw(rng) < tapApproachProbability(pet)) {
        pet = discoverQuirks(pet, pet.quirks.filter((q) => q === 'cursor_hunter'));
        return go('tap', 'IDLE_GO_TAP');
      }
      return null;
    };
    /** 前一個動作結束後輪到的自主行為；都沒有則待機抽樣。 */
    const pickNext = (): Active => {
      const canGroom = !uncomfortable && !(memory.groomReadyAt !== undefined && now < memory.groomReadyAt);
      const lastIdle = lastEnded === null ? memory.lastIdle : idleKindAfter(lastEnded.variant, memory.lastIdle);
      const idle = (mealRest = false): Active => {
        const canPlayBall =
          !waitingToy && canGo('toy') && lastIdle !== 'self_play' && !(memory.selfPlayReadyAt !== undefined && now < memory.selfPlayReadyAt);
        const chosen = chooseIdle(pet, now, rng, affordances, {
          canLie: noLieUntil === null && !waitingToy,
          mealRest,
          lastIdle,
          blocked: {
            groom: waitingToy || !canGroom,
            run_chase: memory.chaseReadyAt !== undefined && now < memory.chaseReadyAt,
            self_play: !canPlayBall,
          },
          canGoFavorite: canGo('favorite'),
        });
        pet = chosen.pet;
        return chosen.active;
      };
      const beg = (): Active => {
        pet = discoverQuirks(pet, pet.quirks.filter((q) => q === 'shy_observer'));
        begged = true;
        return timed(BEG_DECISION, 'IDLE_AND_PATROL', 'IDLE_BEG', now);
      };
      if (waitingToy) return idle();
      switch (arrival?.variant) {
        case 'IDLE_GO_FAVORITE':
          return startRest(pet, now, rng);
        case 'IDLE_GO_BEG':
          return beg();
        case 'IDLE_GO_TOY':
          if (!arrival!.reached) return idle();
          return draw(rng) < A.TOY_WATCH_PROBABILITY
            ? timed(TOY_WATCH_DECISION, 'IDLE_AND_PATROL', 'IDLE_TOY_WATCH', now)
            : timed(selfPlayDecision(uniformDuration(rng, A.SELF_PLAY_MIN_DURATION_MS, A.SELF_PLAY_MAX_DURATION_MS)), 'IDLE_AND_PATROL', 'IDLE_SELF_PLAY', now);
        case 'IDLE_GO_BOWL':
          if (!arrival!.reached) return idle();
          pet = discoverQuirks(pet, pet.quirks.filter((q) => q === 'treat_lover'));
          return timed(BOWL_WATCH_DECISION, 'IDLE_AND_PATROL', 'IDLE_BOWL_WATCH', now);
      }
      switch (lastEnded?.variant) {
        case 'FEED':
        case 'SELF_FEED':
          if (lastEnded.variant === 'SELF_FEED' && !eatingFood) break;
          if (!canGroom || draw(rng) >= A.MEAL_WASH_PROBABILITY) return idle(true);
          return timed(groomDecision('face', uniformDuration(rng, A.GROOM_MIN_DURATION_MS, A.GROOM_MAX_DURATION_MS)), 'IDLE_AND_PATROL', 'IDLE_WASH', now);
        case 'IDLE_WASH':
          return idle(true);
        case 'IDLE_CAT_LOAF':
        case 'IDLE_SIDE_SLEEP': {
          const justOpened = foregroundSince !== null && now >= foregroundSince && now - foregroundSince < A.NAP_FOREGROUND_GUARD_MS;
          const canNap = !uncomfortable && !justOpened && !(memory.napReadyAt !== undefined && now < memory.napReadyAt);
          if (canNap && draw(rng) < napProbability(pet)) {
            return timed(napDecision(uniformDuration(rng, A.NAP_MIN_DURATION_MS, A.NAP_MAX_DURATION_MS)), 'IDLE_AND_PATROL', 'IDLE_NAP', now);
          }
          if (draw(rng) < A.STRETCH_AFTER_REST_PROBABILITY) return timed(STRETCH_DECISION, 'IDLE_AND_PATROL', 'IDLE_STRETCH', now);
          break;
        }
        case 'IDLE_NAP':
          return timed(STRETCH_DECISION, 'IDLE_AND_PATROL', 'IDLE_NAP_STRETCH', now);
        case 'IDLE_NAP_STRETCH':
          if (canGroom && draw(rng) < A.GROOM_AFTER_NAP_PROBABILITY) return startGroom(now, rng);
          break;
      }
      const slot = begSlot(now);
      const calm = begReadyAt === undefined || now >= begReadyAt;
      if (state.lastEvaluatedAt !== null && calm && lastBegSlot !== slot && pet.needs.mood >= A.BEG_MIN_MOOD && !uncomfortable) {
        lastBegSlot = slot;
        if (rollBeg(pet.genetics.seed, slot, begProbability(pet, foodPouredAt !== undefined))) {
          const spot = pet.quirks.includes('shy_observer') ? 'aside' : 'front';
          return canGo(spot) ? go(spot, 'IDLE_GO_BEG') : beg();
        }
      }
      return idle();
    };
    let luredTo: Active | null = null;
    if (runningReminder !== null && moderateIcons.length > 0) {
      next = runningReminder;
    } else if (moderateIcons.length > 0 && (moderateReminderCooldownEndsAt === null || now >= moderateReminderCooldownEndsAt)) {
      if (queue.length > 0) {
        // 提醒中斷白天自己吃喝，但已有排隊互動：互動可搶佔提醒，故直接執行，不消耗提醒冷卻
        next = beginQueued();
      } else {
        // 60：持續 5,000 ms，共用冷卻 60,000 ms 自 startedAt 起算
        next = timed(moderateNeedsDecision(moderateIcons), 'MODERATE_NEEDS', 'REMINDER', now);
        moderateReminderCooldownEndsAt = now + C.MODERATE_REMINDER_COOLDOWN_MS;
      }
      started = next;
    } else if (selfFeeding !== null && !jumping && !isSelfFeedingPerformance(runningIdle)) {
      // 白天自己吃喝：可取代一般待機，不取代跳台決策
      next = beginSelfFeeding(selfFeeding, now);
      started = next;
    } else if (putDownPending && !isSelfFeedingPerformance(runningIdle)) {
      next = beginPutDown();
      started = next;
    } else if ((luredTo = lured()) !== null) {
      next = luredTo;
      started = next;
    } else if (runningIdle !== null) {
      next = runningIdle;
      if (isSelfFeedingPerformance(runningIdle)) enqueueSelfFeeding();
    } else if (input.staleBowl === true && arrival === null && (staleSniffCooldownEndsAt === null || now >= staleSniffCooldownEndsAt)) {
      // 不新鮮而不吃：只在輪到待機抽樣時觸發，冷卻自開始播放起算
      next = timed(STALE_BOWL_SNIFF_DECISION, 'IDLE_AND_PATROL', 'STALE_BOWL_SNIFF', now);
      staleSniffCooldownEndsAt = now + C.STALE_BOWL_SNIFF_COOLDOWN_MS;
      started = next;
    } else {
      next = pickNext();
      started = next;
    }
  }

  // 演出被中斷後不補播；玩家互動只保留夜間排隊者
  if (next.variant !== 'WAKING' && !isSelfFeedingPerformance(next)) {
    selfFeedings = next.category === 'PLAYER_INTERACTION' ? selfFeedings.filter((item) => item.overnight) : [];
  }

  if (foregroundSince !== null && interactions.some((s) => s.type === 'PetCat')) pettedForeground = foregroundSince;
  if (next.category === 'NEGATIVE_REACTION' && next.endsAt !== null) begReadyAt = next.endsAt + begDelayAfterAnger(pet);
  const autonomous = rememberAutonomous(activeOf(state), next, now, memory, {
    ...(lastBegSlot === begSlot(now) ? { begSlot: lastBegSlot } : {}),
    ...(begReadyAt !== undefined && begReadyAt > now ? { begReadyAt } : {}),
    ...(lastIgnoredAt !== undefined && now - lastIgnoredAt < A.IGNORE_COOLDOWN_MS ? { lastIgnoredAt } : {}),
    ...(begged ? { begged } : {}),
    ...(pettedForeground !== undefined && pettedForeground === foregroundSince ? { pettedForeground } : {}),
    ...(foodPouredAt !== undefined ? { foodPouredAt } : {}),
    ...(eatingFood && isSelfFeedingPerformance(next) ? { eatingFood } : {}),
  });

  // 不躺的時間自著地起算；要先生氣者自生氣結束起算
  if (putDown || (putDownPending && started === next)) {
    if (next.category === 'NEGATIVE_REACTION' && next.endsAt !== null) noLieUntil = next.endsAt + C.PUT_DOWN_NO_LIE_MS;
    else if (putDown) noLieUntil = now + C.PUT_DOWN_NO_LIE_MS;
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
    ...(queue.length > 0 ? { queuedInteractions: Object.freeze([...queue]) } : {}),
    ...(catLoafMs > 0 ? { catLoafAccumulatedMs: catLoafMs } : {}),
    ...(next.variant === 'IDLE_YAWN' && yawningCatLoaf !== null && yawningCatLoaf.endsAt !== null
      ? {
          yawningCatLoaf: Object.freeze({
            decision: yawningCatLoaf.decision,
            startedAt: yawningCatLoaf.startedAt,
            endsAt: yawningCatLoaf.endsAt,
          }),
        }
      : {}),
    ...(selfFeedings.length > 0 ? { queuedSelfFeedings: Object.freeze([...selfFeedings]) } : {}),
    ...(staleSniffCooldownEndsAt !== null ? { staleBowlSniffCooldownEndsAt: staleSniffCooldownEndsAt } : {}),
    ...(putDownPending ? { putDownPending } : {}),
    ...(noLieUntil !== null ? { noLieUntil } : {}),
    ...(toyWaitUntil !== null ? { toyWaitUntil } : {}),
    ...(Object.keys(autonomous).length > 0 ? { autonomous } : {}),
  });
  const events: GameEvent[] = [];
  if (changed) {
    const timestamp = resumedAt !== null && next.variant === 'IDLE_CAT_LOAF' && next.startedAt < resumedAt ? resumedAt : next.startedAt;
    const event: BehaviorDecidedEvent = Object.freeze({ type: 'BehaviorDecided', timestamp, decision: next.decision });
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

/** `[min, max]` 均勻整數毫秒（抽 1 次亂數）。 */
function uniformDuration(rng: RandomGenerator, min: number, max: number): number {
  return min + Math.floor(draw(rng) * (max - min + 1));
}

/** 答應玩球即放下手邊的事。 */
const STOPPED_BY_TOY: ReadonlySet<BehaviorVariant> = new Set<BehaviorVariant>([
  'IDLE_CAT_LOAF',
  'IDLE_YAWN',
  'IDLE_SIDE_SLEEP',
  'IDLE_NAP',
  'IDLE_STRETCH',
  'IDLE_NAP_STRETCH',
  'IDLE_GROOM',
  'IDLE_WASH',
  'IDLE_SELF_PLAY',
  'IDLE_TOY_WATCH',
  'IDLE_BEG',
  'IDLE_BOWL_WATCH',
  'IDLE_GO_TOY',
  'IDLE_GO_BEG',
  'IDLE_GO_FAVORITE',
  'IDLE_GO_BOWL',
  'IDLE_GO_TAP',
]);

/** 進行中不因點地板或倒飼料而走開。 */
const NOT_LURED: ReadonlySet<BehaviorVariant> = new Set<BehaviorVariant>([
  'IDLE_JUMP',
  'IDLE_NAP',
  'SELF_FEED',
  'SELF_FEED_SNIFF',
  'STALE_BOWL_SNIFF',
  'PUT_DOWN_STAND',
  'PUT_DOWN_WALK',
]);

/** 某行為之後，待機抽樣視為「上一個動作」的是什麼；打盹、伸懶腰不改變。 */
function idleKindAfter(variant: BehaviorVariant, previous: IdleKind | undefined): IdleKind | undefined {
  switch (variant) {
    case 'IDLE_CAT_LOAF':
    case 'IDLE_SIDE_SLEEP':
      return 'rest';
    case 'IDLE_YAWN':
    case 'IDLE_NAP':
    case 'IDLE_STRETCH':
    case 'IDLE_NAP_STRETCH':
    case 'IDLE_GO_FAVORITE':
      return previous;
    case 'IDLE_WALK':
    case 'IDLE_GO_TAP':
      return 'walk';
    case 'IDLE_JUMP':
      return 'jump';
    case 'IDLE_RUN_CHASE':
    case 'IDLE_PLAY_POSE':
      return 'run_chase';
    case 'IDLE_BELLY_ROLL':
      return 'belly_roll';
    case 'IDLE_GROOM':
    case 'IDLE_WASH':
      return 'groom';
    case 'IDLE_GO_TOY':
    case 'IDLE_SELF_PLAY':
    case 'IDLE_TOY_WATCH':
      return 'self_play';
    default:
      return undefined;
  }
}

/** 依剛結束的行為更新各動作冷卻，並丟掉已到期者。 */
function rememberAutonomous(
  previous: Active | null,
  next: Active,
  now: number,
  memory: AutonomousMemory,
  rest: Partial<AutonomousMemory>,
): AutonomousMemory {
  const ended = previous !== null && (previous.variant !== next.variant || previous.startedAt !== next.startedAt) ? previous : null;
  const endedAt = Math.min(now, ended?.endsAt ?? now);
  const readyAt = (old: number | undefined, variants: readonly BehaviorVariant[], cooldownMs: number): number | undefined => {
    const at = ended !== null && variants.includes(ended.variant) ? endedAt + cooldownMs : old;
    return at !== undefined && at > now ? at : undefined;
  };
  let plays = (memory.selfPlayEndedAt ?? []).filter((t) => endedAt - t < A.SELF_PLAY_WINDOW_MS);
  let selfPlayReadyAt = readyAt(memory.selfPlayReadyAt, [], 0);
  if (ended?.variant === 'IDLE_SELF_PLAY') {
    plays = [...plays, endedAt];
    if (plays.length >= A.SELF_PLAY_WINDOW_LIMIT) {
      plays = [];
      selfPlayReadyAt = readyAt(undefined, ['IDLE_SELF_PLAY'], A.SELF_PLAY_COOLDOWN_MS);
    }
  }
  const all = {
    ...rest,
    lastIdle: idleKindAfter(next.variant, memory.lastIdle),
    napReadyAt: readyAt(memory.napReadyAt, ['IDLE_NAP'], A.NAP_COOLDOWN_MS),
    groomReadyAt: readyAt(memory.groomReadyAt, ['IDLE_GROOM', 'IDLE_WASH'], A.GROOM_COOLDOWN_MS),
    chaseReadyAt: readyAt(memory.chaseReadyAt, ['IDLE_RUN_CHASE'], A.RUN_CHASE_COOLDOWN_MS),
    selfPlayReadyAt,
    selfPlayEndedAt: plays.length > 0 ? Object.freeze(plays) : undefined,
  };
  return Object.freeze(Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined))) as AutonomousMemory;
}

function startWalk(at: number, rng: RandomGenerator): Active {
  return timed(idleDecision('walk', uniformDuration(rng, C.IDLE_MIN_DURATION_MS, C.IDLE_MAX_DURATION_MS)), 'IDLE_AND_PATROL', 'IDLE_WALK', at);
}

function startGroom(at: number, rng: RandomGenerator): Active {
  const roll = draw(rng);
  const pose = roll < A.GROOM_FACE_SHARE ? 'face' : roll < A.GROOM_FACE_SHARE + A.GROOM_CHEST_SHARE ? 'chest' : 'leg';
  return timed(groomDecision(pose, uniformDuration(rng, A.GROOM_MIN_DURATION_MS, A.GROOM_MAX_DURATION_MS)), 'IDLE_AND_PATROL', 'IDLE_GROOM', at);
}

function startRest(pet: PetState, at: number, rng: RandomGenerator): Active {
  const side = pet.needs.mood >= C.IDLE_SIDE_SLEEP_MIN_MOOD && draw(rng) >= C.IDLE_SIDE_SLEEP_SHARE;
  const durationMs = uniformDuration(rng, C.IDLE_REST_MIN_DURATION_MS, C.IDLE_REST_MAX_DURATION_MS);
  return timed(idleDecision(side ? 'side_sleep' : 'cat_loaf', durationMs), 'IDLE_AND_PATROL', side ? 'IDLE_SIDE_SLEEP' : 'IDLE_CAT_LOAF', at);
}

type ActiveIdleOption = 'jump' | 'run_chase' | 'belly_roll' | 'groom' | 'self_play' | 'walk';

const ACTIVE_IDLE_OPTION_ORDER: readonly ActiveIdleOption[] = Object.freeze(['jump', 'run_chase', 'belly_roll', 'groom', 'self_play', 'walk']);

/**
 * 累加比較之區段順序（PRD 未規定順序；Manager 技術裁定 D-263-71(1)）：`walk` 權重對半拆於首尾兩段，
 * 其餘依 PRD 列舉序居中。各選項總權重不變（機率分布照 PRD），僅決定擲骰值對應位置，使臥息邊界（條件均勻值 0）
 * 與高擲骰值（接近 1）皆落在 `walk`，既有亂數序列之預期值不變。
 */
const ACTIVE_IDLE_SEGMENTS: readonly (readonly [ActiveIdleOption, number])[] = Object.freeze([
  Object.freeze(['walk', 0.5] as const),
  Object.freeze(['jump', 1] as const),
  Object.freeze(['run_chase', 1] as const),
  Object.freeze(['belly_roll', 1] as const),
  Object.freeze(['groom', 1] as const),
  Object.freeze(['self_play', 1] as const),
  Object.freeze(['walk', 0.5] as const),
]);

function personalityWeight(value: number): number {
  return C.IDLE_PERSONALITY_WEIGHT_UNIT * (C.IDLE_PERSONALITY_WEIGHT_BASE + value / C.IDLE_PERSONALITY_WEIGHT_DIVISOR);
}

/** §8.B.1-A「待機抽樣規則」權重（到不了的動作為 `0`；未計「不連續」與冷卻）。 */
export function idleOptionWeights(pet: PetState, affordances: BehaviorAffordances = DEFAULT_BEHAVIOR_AFFORDANCES): Readonly<Record<ActiveIdleOption, number>> {
  return Object.freeze({
    jump: affordances.canJump ? C.IDLE_JUMP_WEIGHT : 0,
    run_chase: personalityWeight(pet.basePersonality.curiosity),
    belly_roll: personalityWeight(pet.basePersonality.affection),
    groom: A.GROOM_WEIGHT,
    self_play: affordances.destinations?.includes('toy') ? personalityWeight(pet.basePersonality.curiosity) : 0,
    walk: C.IDLE_WALK_WEIGHT,
  });
}

/**
 * 依權重挑選未臥息動作。`unit` 為臥息擲骰未命中時之條件均勻值 `(u - p) / (1 - p) ∈ [0, 1)`，
 * 重用同一次擲骰、不另抽亂數（使既有亂數序列與 TC 預期值不受影響；見批 4 報告）。
 */
function pickActiveIdle(pet: PetState, affordances: BehaviorAffordances, unit: number, options: IdleOptions): ActiveIdleOption {
  const weights = { ...idleOptionWeights(pet, affordances) };
  if (!options.canLie) weights.belly_roll = 0;
  for (const option of ['groom', 'run_chase', 'self_play'] as const) if (options.blocked[option]) weights[option] = 0;
  if (options.lastIdle !== undefined && options.lastIdle !== 'rest') weights[options.lastIdle] = 0;
  const total = ACTIVE_IDLE_OPTION_ORDER.reduce((sum, option) => sum + weights[option], 0);
  const target = unit * total;
  let acc = 0;
  let last: ActiveIdleOption = 'walk';
  for (const [option, share] of ACTIVE_IDLE_SEGMENTS) {
    const weight = weights[option] * share;
    if (weight <= 0) continue;
    acc += weight;
    if (target < acc) return option;
    last = option;
  }
  return last;
}

interface IdleOptions {
  /** `false`（剛被放下、等玩球）時不臥息、不翻肚。 */
  readonly canLie: boolean;
  /** 剛吃完：臥息機率改用固定值，不套用小怪癖。 */
  readonly mealRest: boolean;
  /** 不得連續的上一個動作。 */
  readonly lastIdle: IdleKind | undefined;
  readonly blocked: Readonly<Record<'groom' | 'run_chase' | 'self_play', boolean>>;
  readonly canGoFavorite: boolean;
}

/**
 * Priority 10 待機抽樣（PRD v2.1.34 §8.B.2 第 2 點、§8.B.1-A「待機抽樣規則」；Q4-A `sun_bather` 日間整合；Q7-A）。
 * 亂數抽取順序固定：① 臥息擲骰 ➔ 命中臥息：②（僅去得了最愛位置）50% 先走過去 ➔ ③（僅 `mood >= 80`）`cat_loaf`／`side_sleep` 各 50% ➔ ④ 持續時間；
 * 未臥息：重用 ① 之擲骰值作權重抽樣（不另抽）➔ ② 理毛先抽姿勢 ➔ ③ 持續時間（跳台、走去玩球無固定時長、不抽）。
 * `canLie: false`（剛被放下，§8.B.1-C）時臥息機率與 `belly_roll` 權重為 `0`，擲骰值直接作權重抽樣。
 */
function chooseIdle(
  pet: PetState,
  now: number,
  rng: RandomGenerator,
  affordances: BehaviorAffordances,
  options: IdleOptions,
): { pet: PetState; active: Active } {
  const base = C.IDLE_REST_BASE_PROBABILITY + pet.basePersonality.laziness * C.IDLE_REST_PROBABILITY_PER_LAZINESS;
  const modifier = options.mealRest
    ? { probability: A.MEAL_REST_PROBABILITY, appliedQuirks: [] as const }
    : applyQuirkModifiers(base, pet.quirks.filter((q) => q === 'sun_bather'), 'idle_rest_pose');
  const roll = draw(rng);
  const restProbability = options.canLie && options.lastIdle !== 'rest' ? modifier.probability : 0;
  const rest = roll < restProbability;
  if (rest) {
    const nextPet = modifier.appliedQuirks.length > 0 ? discoverQuirks(pet, modifier.appliedQuirks) : pet;
    const goes = options.canGoFavorite && draw(rng) < A.FAVORITE_PROBABILITY;
    return { pet: nextPet, active: goes ? timed(goDecision('favorite'), 'IDLE_AND_PATROL', 'IDLE_GO_FAVORITE', now) : startRest(pet, now, rng) };
  }
  // 未命中時 roll ∈ [p, 1)，條件均勻化後供權重抽樣（不另抽亂數）
  const unit = (roll - restProbability) / (1 - restProbability);
  switch (pickActiveIdle(pet, affordances, unit, options)) {
    case 'jump':
      // 持續到落地：無固定時長（endsAt = null），收到 `TriggerLanding` 前不重抽（契約 §3.1）
      return { pet, active: held(IDLE_JUMP_DECISION, 'IDLE_AND_PATROL', 'IDLE_JUMP', now) };
    case 'run_chase': {
      const durationMs = uniformDuration(rng, C.RUN_CHASE_MIN_DURATION_MS, C.RUN_CHASE_MAX_DURATION_MS);
      return { pet, active: timed(runChaseDecision(durationMs), 'IDLE_AND_PATROL', 'IDLE_RUN_CHASE', now) };
    }
    case 'belly_roll': {
      const durationMs = uniformDuration(rng, C.BELLY_ROLL_MIN_DURATION_MS, C.BELLY_ROLL_MAX_DURATION_MS);
      return { pet, active: timed(idleBellyRollDecision(durationMs), 'IDLE_AND_PATROL', 'IDLE_BELLY_ROLL', now) };
    }
    case 'groom':
      return { pet, active: startGroom(now, rng) };
    case 'self_play':
      return { pet, active: timed(goDecision('toy'), 'IDLE_AND_PATROL', 'IDLE_GO_TOY', now) };
    case 'walk':
      return { pet, active: startWalk(now, rng) };
  }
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

  evaluate(
    pet: PetState,
    now: number,
    timezoneOffsetMinutes: number,
    stimuli: readonly BehaviorStimulus[] = [],
    affordances?: BehaviorAffordances,
  ): BehaviorEvaluation {
    const result = evaluateBehavior({
      state: this.#state,
      pet,
      now,
      timezoneOffsetMinutes,
      rng: this.#rng,
      stimuli,
      ...(affordances === undefined ? {} : { affordances }),
    });
    this.#state = result.state;
    return result;
  }
}
