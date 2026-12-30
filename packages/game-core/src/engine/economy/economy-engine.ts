/**
 * EconomyEngine（SHINUAN-S3-01；Master PRD v2.1.31 §8.A.1、§8.B.1、§8.C.1、§8.C.2、§8.C.3；SPEC-03 設計 §2；
 * PO 決策 S3-01 §2 四項設計決策、§3 三點接縫鎖定）。
 *
 * 分層匯出（PO 決策 S3-01 §3 #1）：
 * ① `ECONOMY_CONSTANTS`（見 `./constants`）；
 * ② `evaluateDailyHighHealthReward`：D-B01 單次日結，於 `timestamp` 發 `CoinsChanged`；
 * ③ `advanceEconomyTimeTo`：先 `advancePetStateTo`，僅當事件含至少 1 筆 `DayRolledOver` 時以 `targetTimestamp`
 *    呼叫 `syncDailyLimitsForDate`，再至多呼叫 1 次 `evaluateDailyHighHealthReward`（絕不逐日補發）；
 * ④ `executeEconomyCommand`：純執行指令＋`syncDailyLimitsForDate`＋照護互動後 P1-4 `evaluateRecoveryState`，
 *    不隱式重跑 `advancePetStateTo`（呼叫端須先推進至指令時間點）。
 *
 * 全部為純函式、不可變：不修改輸入，回傳凍結之新狀態；時間與時區一律由呼叫端注入，零主機時鐘／時區依賴。
 */
import {
  BOWL_KINDS,
  FOOD_CATEGORIES,
  PRODUCT_STATUSES,
  PRODUCT_TYPES,
  type BowlEmptiedEvent,
  type BowlFilledEvent,
  type BowlKind,
  type BowlState,
  type ClaimDailyCheckInCommand,
  type CleanLitterBoxCommand,
  type ClockRollbackDetectedEvent,
  type CoinsChangedEvent,
  type CommandExecutedEvent,
  type CommandRejectedEvent,
  type DailyLimits,
  type DrinkWaterCommand,
  type EmptyBowlCommand,
  type FeedPetCommand,
  type FillBowlCommand,
  type FoodCatalogConfig,
  type FoodCatalogItem,
  type FoodCategory,
  type GameEvent,
  type InspectProductCommand,
  type ItemId,
  type LitterBoxCleanedEvent,
  type NeedsUpdatedEvent,
  type OpenShopCommand,
  type PetCatCommand,
  type PetNeeds,
  type PetState,
  type PlayWithPetCommand,
  type BuyItemCommand,
} from '@shinuan/contracts';
import { syncDailyLimitsForDate, toLocalDateString } from '../adoption-session';
import { emptyBowl, resolveFill, settleBowl } from '../bowl/bowl-rules';
import { addFoodKcal, applyPlay, bodyLevelEvents } from '../body/body-rules';
import { cleanLitterBox, litterBoxOf, recordIntake } from '../litter/litter-rules';
import {
  getBowl,
  settleBowlsAt,
  toPetSelfFedEvents,
} from '../time/bowl-settlement';
import { assertPetState, isPlainObject } from '../time/pet-guard';
import { evaluateRecoveryState } from '../time/recovery-state';
import { advancePetStateTo } from '../time/time-engine';
import {
  ECONOMY_COIN_REASONS,
  ECONOMY_COMMAND_TYPES,
  ECONOMY_CONSTANTS,
  ECONOMY_REJECTION_REASONS,
  type EconomyCoinReason,
  type EconomyCommandType,
  type EconomyRejectionReason,
} from './constants';
import { EconomyEngineError } from './errors';

const {
  DAILY_CHECK_IN_COINS,
  DAILY_CHECK_IN_MIN_COOLDOWN_MS,
  OPEN_SHOP_COINS,
  INSPECT_PRODUCT_COINS,
  INSPECT_PRODUCT_MIN_DWELL_MS,
  DAILY_EXPLORATION_COIN_CAP,
  INTERACTION_COINS,
  INTERACTION_MOOD_GAIN,
  DAILY_INTERACTION_COIN_CAP,
  DAILY_HIGH_HEALTH_COINS,
  DAILY_HIGH_HEALTH_MIN_HEALTH,
  DAILY_HIGH_HEALTH_MIN_MOOD,
  DEFAULT_DRINK_WATER_ITEM_ID,
} = ECONOMY_CONSTANTS;

/** 時區偏移合理性上限（±1 日；與 adoption-session／TimeEngine 一致）。 */
const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const NEED_MIN = 0;
const NEED_MAX = 100;
/** `FeedPet` 允許之商品類別（SPEC-03 §2.3 #6）。 */
const FEED_PET_CATEGORIES: readonly FoodCategory[] = Object.freeze(['kibble', 'wet_food', 'treat']);
/** `DrinkWater` 允許之商品類別。 */
const DRINK_WATER_CATEGORY: FoodCategory = 'water';

// ---------------------------------------------------------------------------
// 型別
// ---------------------------------------------------------------------------

/** EconomyEngine 最小狀態契約（`GameState` 亦相容；回傳保留展開 `...state`）。 */
export interface EconomyState {
  readonly pet: PetState;
  readonly dailyLimits: DailyLimits;
}

/** 商品目錄輸入：`FoodCatalogConfig`（`{ version, items }`）或直接 `FoodCatalogItem[]`。 */
export type EconomyCatalog = FoodCatalogConfig | readonly FoodCatalogItem[];

/** 選填指令上下文（預留給 SPEC-04 `BehaviorEngine` Priority 90 15 秒互動冷卻）。 */
export interface EconomyCommandContext {
  readonly inNegativeCooldown?: boolean;
}

/** EconomyEngine 處理之指令聯集。 */
export type EconomyCommand =
  | ClaimDailyCheckInCommand
  | OpenShopCommand
  | InspectProductCommand
  | PetCatCommand
  | PlayWithPetCommand
  | BuyItemCommand
  | FeedPetCommand
  | DrinkWaterCommand
  | FillBowlCommand
  | EmptyBowlCommand
  | CleanLitterBoxCommand;

export interface EconomyResult<S extends EconomyState> {
  readonly state: S;
  readonly events: readonly GameEvent[];
}

// ---------------------------------------------------------------------------
// Fail-Closed 輸入守衛
// ---------------------------------------------------------------------------

function fail(code: ConstructorParameters<typeof EconomyEngineError>[0], message: string): never {
  throw new EconomyEngineError(code, message);
}

function assertTimezoneOffset(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isInteger(value) || Math.abs(value) > MAX_ABS_TIMEZONE_OFFSET_MINUTES) {
    fail(
      'INVALID_TIMEZONE_OFFSET',
      `timezoneOffsetMinutes must be an integer within ±${MAX_ABS_TIMEZONE_OFFSET_MINUTES} (e.g. Taipei UTC+8 = 480).`,
    );
  }
}

function assertTimestamp(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail('INVALID_TIMESTAMP', `${label} must be a finite number (Unix ms).`);
  }
}

/** 以注入時區取本地日期；超出 0000～9999 本地年份時轉為 `EconomyEngineError`。 */
function localDateOf(timestamp: number, timezoneOffsetMinutes: number, label: string): string {
  try {
    return toLocalDateString(timestamp, timezoneOffsetMinutes);
  } catch {
    return fail('INVALID_TIMESTAMP', `${label} is outside the supported local date range.`);
  }
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function assertEconomyPet(pet: unknown): asserts pet is PetState {
  try {
    assertPetState(pet);
  } catch (error) {
    fail('INVALID_STATE', `state.pet is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
  const p = pet as unknown as Record<string, unknown>;
  if (!isFiniteNonNegative(p['coins'])) fail('INVALID_STATE', 'state.pet.coins must be a finite non-negative number.');
  const inventory = p['inventory'];
  if (!isPlainObject(inventory)) fail('INVALID_STATE', 'state.pet.inventory must be an object.');
  for (const key of Object.keys(inventory)) {
    if (!isNonNegativeSafeInteger(inventory[key])) {
      fail('INVALID_STATE', `state.pet.inventory["${key}"] must be a non-negative safe integer.`);
    }
  }
}

function isLocalDate(value: unknown): value is string {
  return typeof value === 'string' && LOCAL_DATE_PATTERN.test(value);
}

function assertEconomyDailyLimits(value: unknown): asserts value is DailyLimits {
  const bad = (detail: string): never => fail('INVALID_STATE', `state.dailyLimits.${detail}.`);
  if (!isPlainObject(value)) return fail('INVALID_STATE', 'state.dailyLimits must be an object.');
  if (!isLocalDate(value['localDate'])) bad('localDate must be a YYYY-MM-DD string');
  if (!isLocalDate(value['lastActiveLocalDate'])) bad('lastActiveLocalDate must be a YYYY-MM-DD string');
  const lastClaimedLocalDate = value['lastClaimedLocalDate'];
  if (lastClaimedLocalDate !== null && !isLocalDate(lastClaimedLocalDate)) {
    bad('lastClaimedLocalDate must be null or a YYYY-MM-DD string');
  }
  const lastClaimedTimestamp = value['lastClaimedTimestamp'];
  if (lastClaimedTimestamp !== null && (typeof lastClaimedTimestamp !== 'number' || !Number.isFinite(lastClaimedTimestamp))) {
    bad('lastClaimedTimestamp must be null or a finite number');
  }
  for (const key of ['claimedRewardIds', 'exploredProductIds'] as const) {
    const list = value[key];
    if (!Array.isArray(list) || !list.every((id) => typeof id === 'string')) bad(`${key} must be an array of strings`);
  }
  for (const key of ['shopOpenedToday', 'dailyHighHealthRewardClaimed'] as const) {
    if (typeof value[key] !== 'boolean') bad(`${key} must be a boolean`);
  }
  for (const key of ['explorationCoinsEarned', 'interactionCoinsEarned'] as const) {
    if (!isFiniteNonNegative(value[key])) bad(`${key} must be a finite non-negative number`);
  }
  const litters = value['littersGeneratedToday'];
  if (litters !== undefined && !isNonNegativeSafeInteger(litters)) bad('littersGeneratedToday must be a non-negative integer');
  const lastLitter = value['lastLitterGeneratedAt'];
  if (lastLitter !== undefined && lastLitter !== null && (typeof lastLitter !== 'number' || !Number.isFinite(lastLitter))) {
    bad('lastLitterGeneratedAt must be null or a finite number');
  }
}

function assertEconomyState(state: unknown): asserts state is EconomyState {
  if (!isPlainObject(state)) fail('INVALID_STATE', 'state must be an object.');
  assertEconomyPet(state['pet']);
  assertEconomyDailyLimits(state['dailyLimits']);
}

function assertCatalogItem(item: unknown, index: number): asserts item is FoodCatalogItem {
  const bad = (detail: string): never => fail('INVALID_CATALOG', `catalog item #${index} ${detail}.`);
  if (!isPlainObject(item)) return bad('must be an object');
  if (typeof item['itemId'] !== 'string' || item['itemId'].length === 0) bad('itemId must be a non-empty string');
  const vendorInfo = item['vendorInfo'];
  if (!isPlainObject(vendorInfo)) return bad('vendorInfo must be an object');
  if (!(PRODUCT_TYPES as readonly unknown[]).includes(vendorInfo['productType'])) bad('vendorInfo.productType is invalid');
  const balance = item['gameBalance'];
  if (!isPlainObject(balance)) return bad('gameBalance must be an object');
  if (!(FOOD_CATEGORIES as readonly unknown[]).includes(balance['category'])) bad('gameBalance.category is invalid');
  if (!(PRODUCT_STATUSES as readonly unknown[]).includes(balance['status'])) bad('gameBalance.status is invalid');
  if (!isFiniteNonNegative(balance['price'])) bad('gameBalance.price must be a finite non-negative number');
  const effect = balance['gameEffect'];
  if (!isPlainObject(effect)) return bad('gameBalance.gameEffect must be an object');
  for (const key of ['hunger', 'hydration', 'mood'] as const) {
    const v = effect[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) bad(`gameBalance.gameEffect.${key} must be a finite number`);
  }
}

/** 正規化商品目錄並逐項 Fail-Closed 檢核（含 itemId 唯一）。 */
function normalizeCatalog(catalog: unknown): readonly FoodCatalogItem[] {
  let items: unknown;
  if (Array.isArray(catalog)) items = catalog;
  else if (isPlainObject(catalog) && Array.isArray(catalog['items'])) items = catalog['items'];
  else fail('INVALID_CATALOG', 'catalog must be a FoodCatalogConfig ({ version, items }) or a FoodCatalogItem array.');
  const list = items as readonly unknown[];
  const seen = new Set<string>();
  list.forEach((item, index) => {
    assertCatalogItem(item, index);
    if (seen.has(item.itemId)) fail('INVALID_CATALOG', `catalog itemId "${item.itemId}" is duplicated.`);
    seen.add(item.itemId);
  });
  return list as readonly FoodCatalogItem[];
}

function assertContext(context: unknown): boolean {
  if (context === undefined) return false;
  if (!isPlainObject(context)) fail('INVALID_CONTEXT', 'context must be an object when provided.');
  const flag = context['inNegativeCooldown'];
  if (flag !== undefined && typeof flag !== 'boolean') {
    fail('INVALID_CONTEXT', 'context.inNegativeCooldown must be a boolean when provided.');
  }
  return flag ?? false;
}

function assertCommand(command: unknown): asserts command is EconomyCommand {
  if (!isPlainObject(command)) fail('INVALID_COMMAND', 'command must be an object.');
  const type = command['type'];
  if (typeof type !== 'string' || !(ECONOMY_COMMAND_TYPES as readonly string[]).includes(type)) {
    fail('UNSUPPORTED_COMMAND', `command.type must be one of ${ECONOMY_COMMAND_TYPES.join(', ')}.`);
  }
  assertTimestamp(command['timestamp'], 'command.timestamp');
  const itemId = command['itemId'];
  switch (type as EconomyCommandType) {
    case 'InspectProduct': {
      if (typeof itemId !== 'string') fail('INVALID_COMMAND', 'InspectProduct.itemId must be a string.');
      if (!isFiniteNonNegative(command['dwellMs'])) fail('INVALID_COMMAND', 'InspectProduct.dwellMs must be a finite non-negative number.');
      break;
    }
    case 'BuyItem':
    case 'FeedPet':
      if (typeof itemId !== 'string') fail('INVALID_COMMAND', `${type}.itemId must be a string.`);
      break;
    case 'DrinkWater':
      if (itemId !== undefined && typeof itemId !== 'string') fail('INVALID_COMMAND', 'DrinkWater.itemId must be a string when provided.');
      break;
    case 'FillBowl':
    case 'EmptyBowl':
      if (!(BOWL_KINDS as readonly unknown[]).includes(command['bowl'])) {
        fail('INVALID_COMMAND', `${type}.bowl must be one of ${BOWL_KINDS.join(', ')}.`);
      }
      if (type === 'FillBowl' && typeof itemId !== 'string') fail('INVALID_COMMAND', 'FillBowl.itemId must be a string.');
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// 共用小工具
// ---------------------------------------------------------------------------

function clampNeed(value: number): number {
  return Math.min(NEED_MAX, Math.max(NEED_MIN, value));
}

/** 只讀取背包自身屬性（原型鏈鍵一律視為 0）。 */
function inventoryCount(inventory: Readonly<Record<ItemId, number>>, itemId: ItemId): number {
  return Object.hasOwn(inventory, itemId) ? (inventory[itemId] ?? 0) : 0;
}

/** 自背包扣 1 份（歸 0 移除鍵）；呼叫端須先確認庫存足夠。 */
function takeOneFromInventory(inventory: Readonly<Record<ItemId, number>>, itemId: ItemId): Readonly<Record<ItemId, number>> {
  const remaining = inventoryCount(inventory, itemId) - 1;
  const next: Record<ItemId, number> = {};
  for (const key of Object.keys(inventory)) {
    if (key === itemId) continue;
    next[key] = inventory[key] ?? 0;
  }
  if (remaining > 0) next[itemId] = remaining;
  return Object.freeze(next);
}

function findItem(items: readonly FoodCatalogItem[], itemId: ItemId): FoodCatalogItem | undefined {
  return items.find((item) => item.itemId === itemId);
}

function executed(commandType: EconomyCommandType, timestamp: number): CommandExecutedEvent {
  return Object.freeze({ type: 'CommandExecuted', timestamp, commandType });
}

function rejected(commandType: EconomyCommandType, timestamp: number, reason: EconomyRejectionReason): CommandRejectedEvent {
  return Object.freeze({ type: 'CommandRejected', timestamp, commandType, reason });
}

function coinsChanged(timestamp: number, delta: number, balance: number, reason: EconomyCoinReason): CoinsChangedEvent {
  return Object.freeze({ type: 'CoinsChanged', timestamp, delta, balance, reason });
}

function rollbackDetected(timestamp: number, lastKnownTimestamp: number): ClockRollbackDetectedEvent {
  return Object.freeze({ type: 'ClockRollbackDetected', timestamp, lastKnownTimestamp, observedTimestamp: timestamp });
}

function needsUpdated(pet: PetState, timestamp: number): NeedsUpdatedEvent {
  return Object.freeze({ type: 'NeedsUpdated', timestamp, needs: pet.needs, health: pet.health });
}

function result<S extends EconomyState>(
  state: S,
  pet: PetState,
  dailyLimits: DailyLimits,
  events: readonly GameEvent[],
): EconomyResult<S> {
  const next =
    pet === state.pet && dailyLimits === state.dailyLimits ? state : (Object.freeze({ ...state, pet, dailyLimits }) as S);
  return Object.freeze({ state: next, events: Object.freeze([...events]) });
}

// ---------------------------------------------------------------------------
// ② evaluateDailyHighHealthReward（D-B01 單次日結）
// ---------------------------------------------------------------------------

/**
 * 高健康度日結獎勵單次判定（Master PRD v2.1.31 §8.C.3 第 4 點；SPEC-03 §2.3 #7）。
 *
 * 先以 `timestamp` 呼叫 `syncDailyLimitsForDate`（同日冪等）；時鐘／日期倒退時不發放、不改狀態。
 * 若 `!dailyHighHealthRewardClaimed && health >= 90 && mood >= 80`：`coins += 25`、標記已領取，
 * 於 `timestamp` 發 `CoinsChangedEvent`（`reason: 'DAILY_HIGH_HEALTH_REWARD'`）。本函式每次呼叫至多發放一次。
 */
export function evaluateDailyHighHealthReward<S extends EconomyState>(
  state: S,
  timestamp: number,
  timezoneOffsetMinutes: number,
): EconomyResult<S> {
  assertTimezoneOffset(timezoneOffsetMinutes);
  assertTimestamp(timestamp, 'timestamp');
  assertEconomyState(state);
  localDateOf(timestamp, timezoneOffsetMinutes, 'timestamp');

  const sync = syncDailyLimitsForDate(state.dailyLimits, timestamp, timezoneOffsetMinutes);
  if (!sync.ok) return result(state, state.pet, state.dailyLimits, []);
  const dailyLimits = sync.dailyLimits;
  const { pet } = state;
  if (
    dailyLimits.dailyHighHealthRewardClaimed ||
    pet.health < DAILY_HIGH_HEALTH_MIN_HEALTH ||
    pet.needs.mood < DAILY_HIGH_HEALTH_MIN_MOOD
  ) {
    return result(state, pet, dailyLimits, []);
  }
  const balance = pet.coins + DAILY_HIGH_HEALTH_COINS;
  const nextPet: PetState = Object.freeze({ ...pet, coins: balance });
  const nextLimits: DailyLimits = Object.freeze({ ...dailyLimits, dailyHighHealthRewardClaimed: true });
  return result(state, nextPet, nextLimits, [
    coinsChanged(timestamp, DAILY_HIGH_HEALTH_COINS, balance, ECONOMY_COIN_REASONS.DAILY_HIGH_HEALTH_REWARD),
  ]);
}

// ---------------------------------------------------------------------------
// ③ advanceEconomyTimeTo
// ---------------------------------------------------------------------------

/**
 * 推進時間並完成跨日經濟日結（PO 決策 S3-01 §3 #1 ③；SPEC-03 §2.3 #7）。
 *
 * 1. 呼叫 `advancePetStateTo(pet, targetTimestamp, tz)`（碗內有份數時須提供 `catalog`；時鐘回撥／CarePause 凍結／零時間差由 TimeEngine 判定）。
 * 2. 僅當事件含至少 1 筆 `DayRolledOverEvent` 時：以 `targetTimestamp` 呼叫 `syncDailyLimitsForDate`，
 *    再以最終結算後之 `pet` 呼叫且僅呼叫一次 `evaluateDailyHighHealthReward`（離線跨越多個午夜亦至多 `+25` 一次，不補發舊日）。
 */
export function advanceEconomyTimeTo<S extends EconomyState>(
  state: S,
  targetTimestamp: number,
  timezoneOffsetMinutes: number,
  catalog?: EconomyCatalog,
): EconomyResult<S> {
  assertTimezoneOffset(timezoneOffsetMinutes);
  assertTimestamp(targetTimestamp, 'targetTimestamp');
  assertEconomyState(state);
  localDateOf(targetTimestamp, timezoneOffsetMinutes, 'targetTimestamp');

  const advanced = advancePetStateTo(
    state.pet,
    targetTimestamp,
    timezoneOffsetMinutes,
    catalog === undefined ? undefined : { foodCatalog: normalizeCatalog(catalog) },
  );
  const events: GameEvent[] = [...advanced.events];
  let pet = advanced.pet;
  let dailyLimits = state.dailyLimits;
  if (events.some((event) => event.type === 'DayRolledOver')) {
    const sync = syncDailyLimitsForDate(dailyLimits, targetTimestamp, timezoneOffsetMinutes);
    if (sync.ok) {
      dailyLimits = sync.dailyLimits;
      const reward = evaluateDailyHighHealthReward({ pet, dailyLimits }, targetTimestamp, timezoneOffsetMinutes);
      pet = reward.state.pet;
      dailyLimits = reward.state.dailyLimits;
      events.push(...reward.events);
    }
  }
  return result(state, pet, dailyLimits, events);
}

// ---------------------------------------------------------------------------
// ④ executeEconomyCommand
// ---------------------------------------------------------------------------

/** 指令執行中間結果（尚未包裝為 EconomyResult）。 */
interface Outcome {
  readonly pet: PetState;
  readonly dailyLimits: DailyLimits;
  readonly events: readonly GameEvent[];
}

/**
 * 執行單一經濟／照護指令（PO 決策 S3-01 §3 #1 ④、#2；SPEC-03 §2.2、§2.3）。
 *
 * - Fail-Closed：非法 `state`／`catalog`／`command`／`context`／時區一律拋 `EconomyEngineError`。
 * - `command.timestamp < pet.lastSimulatedAt` ➔ 一律拒絕：`ClockRollbackDetected` ＋ `CommandRejected(CLOCK_OR_DATE_ROLLBACK)`，狀態不變。
 * - 其餘先以 `command.timestamp` 呼叫 `syncDailyLimitsForDate`；本地日期倒退時絕不重置當日上限，
 *   簽到、開店、探索回 `CommandRejected(CLOCK_OR_DATE_ROLLBACK)`；摸頭／玩耍不發積分但照常 mood +3 與 P1-4 重評
 *   （PO 決策 §4 #2 方案 (a)）；購買、餵食、補水照常執行。
 * - 改變需求之指令（`PetCat`／`PlayWithPet` 非冷卻、`FeedPet`、`DrinkWater`）完成後立即
 *   `evaluateRecoveryState(nextPet, command.timestamp)`（P1-4）。
 * - 上述指令與 `FillBowl` 完成後，數值已在開始門檻以下時立即判定貓自己吃喝（PRD v2.1.35 §8.C.4 第 3 點；Care Pause 期間不做）。
 * - 不隱式呼叫 `advancePetStateTo`；不修改 `lastSimulatedAt`。
 */
export function executeEconomyCommand<S extends EconomyState>(
  state: S,
  catalog: EconomyCatalog,
  command: EconomyCommand,
  timezoneOffsetMinutes: number,
  context?: EconomyCommandContext,
): EconomyResult<S> {
  assertTimezoneOffset(timezoneOffsetMinutes);
  assertEconomyState(state);
  assertCommand(command);
  const inNegativeCooldown = assertContext(context);
  const items = normalizeCatalog(catalog);
  const { timestamp } = command;
  localDateOf(timestamp, timezoneOffsetMinutes, 'command.timestamp');

  const { pet } = state;
  // 同日／跨日時鐘回撥第一道防線：早於時間單一權威來源 lastSimulatedAt 一律拒絕。
  if (timestamp < pet.lastSimulatedAt) {
    const rolledBack = result(state, pet, state.dailyLimits, [
      rollbackDetected(timestamp, pet.lastSimulatedAt),
      rejected(command.type, timestamp, ECONOMY_REJECTION_REASONS.CLOCK_OR_DATE_ROLLBACK),
    ]);
    return rolledBack;
  }

  const sync = syncDailyLimitsForDate(state.dailyLimits, timestamp, timezoneOffsetMinutes);
  const dailyLimits = sync.dailyLimits;
  const rollbackRejected = (): Outcome => ({
    pet,
    dailyLimits,
    events: [rejected(command.type, timestamp, ECONOMY_REJECTION_REASONS.CLOCK_OR_DATE_ROLLBACK)],
  });

  let outcome: Outcome;
  switch (command.type) {
    case 'ClaimDailyCheckIn':
      outcome = sync.ok ? claimDailyCheckIn(pet, dailyLimits, command, timezoneOffsetMinutes) : rollbackRejected();
      break;
    case 'OpenShop':
      outcome = sync.ok ? openShop(pet, dailyLimits, command) : rollbackRejected();
      break;
    case 'InspectProduct':
      outcome = sync.ok ? inspectProduct(pet, dailyLimits, items, command) : rollbackRejected();
      break;
    case 'PetCat':
    case 'PlayWithPet':
      // PO 決策 S3-01 §4 #2 方案 (a)：僅本地日期倒退時暫停發放互動積分（grant = 0、dailyLimits 不累計），
      // 但非冷卻時照常 mood +3 與 P1-4 重評，避免緊急救援被跨西時區阻斷。
      outcome = interact(pet, dailyLimits, items, command, timezoneOffsetMinutes, inNegativeCooldown, sync.ok);
      break;
    case 'BuyItem':
      outcome = buyItem(pet, dailyLimits, items, command);
      break;
    case 'FeedPet':
    case 'DrinkWater':
      outcome = consumeItem(pet, dailyLimits, items, command);
      break;
    case 'FillBowl':
      outcome = fillBowl(pet, dailyLimits, items, command);
      break;
    case 'EmptyBowl':
      outcome = clearBowl(pet, dailyLimits, command);
      break;
    case 'CleanLitterBox':
      outcome = clearLitterBox(pet, dailyLimits, command);
      break;
  }
  // 一次指令內體型至多變動 1 筆，插在結尾的 `CommandExecuted` 之前。
  const events = [...outcome.events];
  events.splice(-1, 0, ...bodyLevelEvents(pet, outcome.pet, timestamp));
  return result(state, outcome.pet, outcome.dailyLimits, events);
}

// ---------------------------------------------------------------------------
// 各指令實作
// ---------------------------------------------------------------------------

interface SettledCommand {
  readonly pet: PetState;
  /** `PetSelfFed` → `NeedsUpdated`（至多 1 筆且為最終值）→ `RecoveryStateChanged`。 */
  readonly events: readonly GameEvent[];
}

/**
 * 指令數值套用後的共同收尾：評估健康狀態機，再判定兩碗的自動吃喝。
 * `needsChanged` 為指令本身是否改變需求；兩碗皆空時結果等同只評估狀態機。
 */
function settleCommand(
  pet: PetState,
  timestamp: number,
  items: readonly FoodCatalogItem[],
  needsChanged: boolean,
  selfFed: readonly GameEvent[] = [],
): SettledCommand {
  const evaluated = evaluateRecoveryState(pet, timestamp);
  const settled = settleBowlsAt(evaluated.pet, timestamp, items);
  const ate = [...selfFed, ...settled.events.filter((e) => e.type === 'PetSelfFed')];
  return {
    pet: settled.pet,
    events: [
      ...ate,
      ...(needsChanged || ate.length > 0 ? [needsUpdated(settled.pet, timestamp)] : []),
      ...evaluated.events,
      ...settled.events.filter((e) => e.type === 'RecoveryStateChanged'),
    ],
  };
}

/** `ClaimDailyCheckIn`（`+40`，本地日期＋20 小時雙重防重；SPEC-03 §2.3 #1；PO 決策 §3 #1）。 */
function claimDailyCheckIn(
  pet: PetState,
  dailyLimits: DailyLimits,
  command: ClaimDailyCheckInCommand,
  timezoneOffsetMinutes: number,
): Outcome {
  const { timestamp } = command;
  const currentLocalDate = toLocalDateString(timestamp, timezoneOffsetMinutes);
  const { lastClaimedTimestamp, lastClaimedLocalDate } = dailyLimits;
  const reject = (reason: EconomyRejectionReason, extra: readonly GameEvent[] = []): Outcome => ({
    pet,
    dailyLimits,
    events: [...extra, rejected(command.type, timestamp, reason)],
  });
  if (lastClaimedTimestamp !== null && timestamp < lastClaimedTimestamp) {
    return reject(ECONOMY_REJECTION_REASONS.CLOCK_OR_DATE_ROLLBACK, [rollbackDetected(timestamp, lastClaimedTimestamp)]);
  }
  if (lastClaimedLocalDate !== null && currentLocalDate < lastClaimedLocalDate) {
    return reject(ECONOMY_REJECTION_REASONS.CLOCK_OR_DATE_ROLLBACK);
  }
  if (lastClaimedLocalDate !== null && currentLocalDate === lastClaimedLocalDate) {
    return reject(ECONOMY_REJECTION_REASONS.DAILY_CHECK_IN_ALREADY_CLAIMED);
  }
  if (lastClaimedTimestamp !== null && timestamp - lastClaimedTimestamp < DAILY_CHECK_IN_MIN_COOLDOWN_MS) {
    return reject(ECONOMY_REJECTION_REASONS.DAILY_CHECK_IN_COOLDOWN);
  }
  const balance = pet.coins + DAILY_CHECK_IN_COINS;
  return {
    pet: Object.freeze({ ...pet, coins: balance }),
    dailyLimits: Object.freeze({ ...dailyLimits, lastClaimedLocalDate: currentLocalDate, lastClaimedTimestamp: timestamp }),
    events: [
      Object.freeze({ type: 'DailyCheckInClaimed', timestamp, localDate: currentLocalDate }),
      coinsChanged(timestamp, DAILY_CHECK_IN_COINS, balance, ECONOMY_COIN_REASONS.DAILY_CHECK_IN),
      executed(command.type, timestamp),
    ],
  };
}

/** `OpenShop`（每日首次 `+5`，獨立於探索上限 30；PO 決策 §2 #1 方案 A）。 */
function openShop(pet: PetState, dailyLimits: DailyLimits, command: OpenShopCommand): Outcome {
  const { timestamp } = command;
  if (dailyLimits.shopOpenedToday) {
    return { pet, dailyLimits, events: [executed(command.type, timestamp)] };
  }
  const balance = pet.coins + OPEN_SHOP_COINS;
  return {
    pet: Object.freeze({ ...pet, coins: balance }),
    dailyLimits: Object.freeze({ ...dailyLimits, shopOpenedToday: true }),
    events: [coinsChanged(timestamp, OPEN_SHOP_COINS, balance, ECONOMY_COIN_REASONS.OPEN_SHOP), executed(command.type, timestamp)],
  };
}

/** `InspectProduct`（停留 `>= 3000ms`、不重複商品 `+10`，日上限 30；SPEC-03 §2.3 #3）。 */
function inspectProduct(
  pet: PetState,
  dailyLimits: DailyLimits,
  items: readonly FoodCatalogItem[],
  command: InspectProductCommand,
): Outcome {
  const { timestamp, itemId, dwellMs } = command;
  const item = findItem(items, itemId);
  if (item === undefined) {
    return { pet, dailyLimits, events: [rejected(command.type, timestamp, ECONOMY_REJECTION_REASONS.ITEM_NOT_FOUND)] };
  }
  if (item.gameBalance.status !== 'active') {
    return { pet, dailyLimits, events: [rejected(command.type, timestamp, ECONOMY_REJECTION_REASONS.ITEM_NOT_AVAILABLE)] };
  }
  const inspected = Object.freeze({ type: 'ProductInspected' as const, timestamp, itemId, dwellMs });
  const eligible =
    dwellMs >= INSPECT_PRODUCT_MIN_DWELL_MS &&
    !dailyLimits.exploredProductIds.includes(itemId) &&
    dailyLimits.explorationCoinsEarned < DAILY_EXPLORATION_COIN_CAP;
  if (!eligible) {
    return { pet, dailyLimits, events: [inspected, executed(command.type, timestamp)] };
  }
  const grant = Math.min(INSPECT_PRODUCT_COINS, DAILY_EXPLORATION_COIN_CAP - dailyLimits.explorationCoinsEarned);
  const balance = pet.coins + grant;
  return {
    pet: Object.freeze({ ...pet, coins: balance }),
    dailyLimits: Object.freeze({
      ...dailyLimits,
      explorationCoinsEarned: dailyLimits.explorationCoinsEarned + grant,
      exploredProductIds: Object.freeze([...dailyLimits.exploredProductIds, itemId]),
    }),
    events: [
      inspected,
      coinsChanged(timestamp, grant, balance, ECONOMY_COIN_REASONS.INSPECT_PRODUCT),
      executed(command.type, timestamp),
    ],
  };
}

/**
 * `PetCat`／`PlayWithPet`（`+5` 日上限 25；超額續給 `mood +3`；冷卻中僅回 `CommandExecuted`；PO 決策 §3 #2）。
 * `coinsAllowed === false`（僅本地日期倒退；PO 決策 §4 #2 方案 (a)）：`grant = 0`、`dailyLimits` 原樣不累計，其餘照常。
 */
function interact(
  pet: PetState,
  dailyLimits: DailyLimits,
  items: readonly FoodCatalogItem[],
  command: PetCatCommand | PlayWithPetCommand,
  timezoneOffsetMinutes: number,
  inNegativeCooldown: boolean,
  coinsAllowed: boolean,
): Outcome {
  const { timestamp } = command;
  if (inNegativeCooldown) {
    return { pet, dailyLimits, events: [executed(command.type, timestamp)] };
  }
  const needs: PetNeeds = Object.freeze({ ...pet.needs, mood: clampNeed(pet.needs.mood + INTERACTION_MOOD_GAIN) });
  const grant =
    coinsAllowed && dailyLimits.interactionCoinsEarned < DAILY_INTERACTION_COIN_CAP
      ? Math.min(INTERACTION_COINS, DAILY_INTERACTION_COIN_CAP - dailyLimits.interactionCoinsEarned)
      : 0;
  const balance = pet.coins + grant;
  const cared: PetState = Object.freeze({ ...pet, needs, coins: balance });
  // Care Pause 期間的陪玩不計入體型。
  const played =
    command.type === 'PlayWithPet' && !pet.isCarePaused
      ? applyPlay(cared, toLocalDateString(timestamp, timezoneOffsetMinutes))
      : cared;
  const settled = settleCommand(played, timestamp, items, true);
  const events: GameEvent[] = [];
  if (grant > 0) events.push(coinsChanged(timestamp, grant, balance, ECONOMY_COIN_REASONS.INTERACTION));
  events.push(...settled.events, executed(command.type, timestamp));
  return {
    pet: settled.pet,
    dailyLimits:
      grant > 0
        ? Object.freeze({ ...dailyLimits, interactionCoinsEarned: dailyLimits.interactionCoinsEarned + grant })
        : dailyLimits,
    events,
  };
}

/** `BuyItem`（扣款入包，積分永不為負；免費品拒買；SPEC-03 §2.3 #5；PO 決策 §2 #4）。 */
function buyItem(pet: PetState, dailyLimits: DailyLimits, items: readonly FoodCatalogItem[], command: BuyItemCommand): Outcome {
  const { timestamp, itemId } = command;
  const reject = (reason: EconomyRejectionReason): Outcome => ({
    pet,
    dailyLimits,
    events: [rejected(command.type, timestamp, reason)],
  });
  const quantity = command.quantity === undefined ? 1 : command.quantity;
  if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 1) {
    return reject(ECONOMY_REJECTION_REASONS.INVALID_QUANTITY);
  }
  const item = findItem(items, itemId);
  if (item === undefined) return reject(ECONOMY_REJECTION_REASONS.ITEM_NOT_FOUND);
  if (item.vendorInfo.productType === 'free') return reject(ECONOMY_REJECTION_REASONS.FREE_ITEM_NO_PURCHASE_REQUIRED);
  if (item.gameBalance.status !== 'active') return reject(ECONOMY_REJECTION_REASONS.ITEM_NOT_AVAILABLE);
  const totalPrice = item.gameBalance.price * quantity;
  const nextCount = inventoryCount(pet.inventory, itemId) + quantity;
  if (!Number.isSafeInteger(nextCount) || !Number.isFinite(totalPrice)) return reject(ECONOMY_REJECTION_REASONS.INVALID_QUANTITY);
  if (pet.coins < totalPrice) return reject(ECONOMY_REJECTION_REASONS.INSUFFICIENT_COINS);
  const balance = pet.coins - totalPrice;
  return {
    pet: Object.freeze({
      ...pet,
      coins: balance,
      inventory: Object.freeze({ ...pet.inventory, [itemId]: nextCount }),
    }),
    dailyLimits,
    events: [
      coinsChanged(timestamp, -totalPrice, balance, ECONOMY_COIN_REASONS.BUY_ITEM),
      Object.freeze({ type: 'ItemPurchased' as const, timestamp, itemId, quantity, totalPrice }),
      executed(command.type, timestamp),
    ],
  };
}

/** `FeedPet`／`DrinkWater`（免費品無限且不扣背包；付費品允許軟下架；歸 0 移除鍵；SPEC-03 §2.3 #6；PO 決策 §2 #3）。 */
function consumeItem(
  pet: PetState,
  dailyLimits: DailyLimits,
  items: readonly FoodCatalogItem[],
  command: FeedPetCommand | DrinkWaterCommand,
): Outcome {
  const { timestamp } = command;
  const itemId = command.type === 'DrinkWater' ? (command.itemId ?? DEFAULT_DRINK_WATER_ITEM_ID) : command.itemId;
  const reject = (reason: EconomyRejectionReason): Outcome => ({
    pet,
    dailyLimits,
    events: [rejected(command.type, timestamp, reason)],
  });
  const item = findItem(items, itemId);
  if (item === undefined) return reject(ECONOMY_REJECTION_REASONS.ITEM_NOT_FOUND);
  const { category, status, gameEffect } = item.gameBalance;
  const categoryOk = command.type === 'DrinkWater' ? category === DRINK_WATER_CATEGORY : FEED_PET_CATEGORIES.includes(category);
  if (!categoryOk) return reject(ECONOMY_REJECTION_REASONS.INVALID_ITEM_CATEGORY);

  let inventory = pet.inventory;
  if (item.vendorInfo.productType === 'free') {
    if (status !== 'active') return reject(ECONOMY_REJECTION_REASONS.ITEM_NOT_AVAILABLE);
  } else {
    if (status !== 'active' && status !== 'discontinued') return reject(ECONOMY_REJECTION_REASONS.ITEM_NOT_AVAILABLE);
    if (inventoryCount(pet.inventory, itemId) < 1) return reject(ECONOMY_REJECTION_REASONS.INSUFFICIENT_INVENTORY);
    inventory = takeOneFromInventory(pet.inventory, itemId);
  }

  const needs: PetNeeds = Object.freeze({
    hunger: clampNeed(pet.needs.hunger + gameEffect.hunger),
    hydration: clampNeed(pet.needs.hydration + gameEffect.hydration),
    mood: clampNeed(pet.needs.mood + gameEffect.mood),
  });
  // 如廁累計：Care Pause 期間比照貓碗以暫停起點計時，解除時再一併順延（PRD v2.1.41 §8.C.5）。
  const eatenAt = pet.isCarePaused ? pet.lastSimulatedAt : timestamp;
  const consumed: PetState = Object.freeze({ ...recordIntake(pet, pet.needs, needs, eatenAt), needs, inventory });
  // 手動餵食不論飽食都計整份熱量；Care Pause 期間不計入體型。
  const fed = command.type === 'FeedPet' && !pet.isCarePaused ? addFoodKcal(consumed, item, 1) : consumed;
  const settled = settleCommand(fed, timestamp, items, true);
  return {
    pet: settled.pet,
    dailyLimits,
    events: [
      Object.freeze({ type: 'ItemConsumed' as const, timestamp, itemId, category }),
      ...settled.events,
      executed(command.type, timestamp),
    ],
  };
}

function withBowl(pet: PetState, kind: BowlKind, bowl: BowlState | null): PetState {
  return Object.freeze({ ...pet, ...(kind === 'food' ? { foodBowl: bowl } : { waterBowl: bowl }) });
}

/**
 * `FillBowl`（PRD v2.1.35 §8.C.4 第 1、3、6 點）：判定一律由 `resolveFill` 決定；放入動作本身不加心情、不給積分。
 * Care Pause 期間以暫停起點（`lastSimulatedAt`）為 `bowlNow`，且不吃喝、不改需求。
 */
function fillBowl(
  pet: PetState,
  dailyLimits: DailyLimits,
  items: readonly FoodCatalogItem[],
  command: FillBowlCommand,
): Outcome {
  const { timestamp, bowl: kind, itemId } = command;
  const reject = (reason: EconomyRejectionReason): Outcome => ({
    pet,
    dailyLimits,
    events: [rejected(command.type, timestamp, reason)],
  });
  const item = findItem(items, itemId);
  if (item === undefined) return reject(ECONOMY_REJECTION_REASONS.ITEM_NOT_FOUND);
  const bowlNow = pet.isCarePaused ? pet.lastSimulatedAt : timestamp;
  const resolved = resolveFill(kind, getBowl(pet, kind), item, inventoryCount(pet.inventory, itemId), bowlNow);
  if (!resolved.ok) return reject(ECONOMY_REJECTION_REASONS[resolved.reason]);

  const placed = withBowl(pet, kind, Object.freeze(resolved.bowl));
  const filled: PetState = resolved.consumesInventory
    ? Object.freeze({ ...placed, inventory: takeOneFromInventory(pet.inventory, itemId) })
    : placed;
  const filledEvent: BowlFilledEvent = Object.freeze({
    type: 'BowlFilled',
    timestamp,
    bowl: kind,
    itemId,
    servings: resolved.bowl.servings,
  });
  if (pet.isCarePaused) {
    return { pet: filled, dailyLimits, events: [filledEvent, executed(command.type, timestamp)] };
  }

  const { pet: fed, servings } = settleBowl(filled, kind, item, bowlNow, 'fill');
  const eaten = servings.length > 0 ? Object.freeze({ ...fed, needs: Object.freeze({ ...fed.needs }) }) : filled;
  const settled = settleCommand(
    eaten,
    timestamp,
    items,
    false,
    toPetSelfFedEvents(kind, itemId, resolved.bowl.servings, servings.length, timestamp),
  );
  return {
    pet: settled.pet,
    dailyLimits,
    events: [filledEvent, ...settled.events, executed(command.type, timestamp)],
  };
}

/** `EmptyBowl`（PRD v2.1.35 §8.C.4 第 1 點）：清空碗、不退回庫存；空碗時不生效。 */
function clearBowl(pet: PetState, dailyLimits: DailyLimits, command: EmptyBowlCommand): Outcome {
  const { timestamp, bowl: kind } = command;
  const current = getBowl(pet, kind);
  const resolved = emptyBowl(current);
  if (!resolved.ok || current === null) {
    return { pet, dailyLimits, events: [rejected(command.type, timestamp, ECONOMY_REJECTION_REASONS.BOWL_ALREADY_EMPTY)] };
  }
  const emptiedEvent: BowlEmptiedEvent = Object.freeze({
    type: 'BowlEmptied',
    timestamp,
    bowl: kind,
    itemId: current.itemId,
    servings: current.servings,
  });
  return {
    pet: withBowl(pet, kind, resolved.bowl),
    dailyLimits,
    events: [emptiedEvent, executed(command.type, timestamp)],
  };
}

/** `CleanLitterBox`（PRD v2.1.41 §8.C.5）：清空貓砂盆，不給積分、不影響任何數值；盆已乾淨時不生效。 */
function clearLitterBox(pet: PetState, dailyLimits: DailyLimits, command: CleanLitterBoxCommand): Outcome {
  const { timestamp } = command;
  const box = litterBoxOf(pet);
  const cleaned = cleanLitterBox(box);
  if (cleaned === null) {
    return { pet, dailyLimits, events: [rejected(command.type, timestamp, ECONOMY_REJECTION_REASONS.LITTER_BOX_ALREADY_CLEAN)] };
  }
  const cleanedEvent: LitterBoxCleanedEvent = Object.freeze({
    type: 'LitterBoxCleaned',
    timestamp,
    pee: box.pee,
    poop: box.poop,
  });
  return {
    pet: Object.freeze({ ...pet, litterBox: cleaned }),
    dailyLimits,
    events: [cleanedEvent, executed(command.type, timestamp)],
  };
}

// ---------------------------------------------------------------------------
// 商店可見商品（軟下架隱藏）
// ---------------------------------------------------------------------------

/**
 * 商店可見商品清單：僅 `gameBalance.status === 'active'`（`pending_review` 與 `discontinued` 商店隱藏；SPEC-03 §2.3 #3）。
 * 可選依 `category` 篩選；保留目錄原順序。
 */
export function listShopItems(catalog: EconomyCatalog, category?: FoodCategory): readonly FoodCatalogItem[] {
  if (category !== undefined && !(FOOD_CATEGORIES as readonly string[]).includes(category)) {
    fail('INVALID_COMMAND', `category must be one of ${FOOD_CATEGORIES.join(', ')}.`);
  }
  const items = normalizeCatalog(catalog);
  return Object.freeze(
    items.filter((item) => item.gameBalance.status === 'active' && (category === undefined || item.gameBalance.category === category)),
  );
}
