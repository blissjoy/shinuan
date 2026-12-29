/**
 * GameEvent 不可變事實事件契約（Master PRD v2.1.29 §0、§8.B.1、§8.C.1、§8.C.3）。
 *
 * 引擎輸出之事實事件判別聯集，皆含 `type` 與 `timestamp`；本檔不含事件產生邏輯。
 */

import type { BehaviorDecision } from './behavior';
import type { FoodCategory, ItemId } from './catalog';
import type { GameCommandType } from './commands';
import type { BowlKind, LitterKind, PetNeeds, RecoveryState } from './pet';

export const GAME_EVENT_TYPES = Object.freeze([
  'TimeSimulated',
  'ClockRollbackDetected',
  'NeedsUpdated',
  'RecoveryStateChanged',
  'CommandExecuted',
  'CommandRejected',
  'CoinsChanged',
  'ItemPurchased',
  'ItemConsumed',
  'CarePauseToggled',
  'DailyCheckInClaimed',
  'ProductInspected',
  'DayRolledOver',
  'BehaviorDecided',
  'BowlFilled',
  'BowlEmptied',
  'PetSelfFed',
  'LitterBoxUsed',
  'LitterBoxCleaned',
] as const);
export type GameEventType = (typeof GAME_EVENT_TYPES)[number];

interface EventBase<T extends GameEventType> {
  readonly type: T;
  /** 事件發生之 Unix 時間戳 (ms)。 */
  readonly timestamp: number;
}

/** 時間差模擬已結算 [fromTimestamp, toTimestamp] 區段。 */
export interface TimeSimulatedEvent extends EventBase<'TimeSimulated'> {
  readonly fromTimestamp: number;
  readonly toTimestamp: number;
}

/** 偵測到時鐘回撥（now 早於既有權威時間戳）。 */
export interface ClockRollbackDetectedEvent extends EventBase<'ClockRollbackDetected'> {
  readonly lastKnownTimestamp: number;
  readonly observedTimestamp: number;
}

export interface NeedsUpdatedEvent extends EventBase<'NeedsUpdated'> {
  readonly needs: PetNeeds;
  readonly health: number;
}

export interface RecoveryStateChangedEvent extends EventBase<'RecoveryStateChanged'> {
  readonly from: RecoveryState;
  readonly to: RecoveryState;
}

export interface CommandExecutedEvent extends EventBase<'CommandExecuted'> {
  readonly commandType: GameCommandType;
}

export interface CommandRejectedEvent extends EventBase<'CommandRejected'> {
  readonly commandType: GameCommandType;
  /** 拒絕原因代碼（具體代碼清單由引擎任務定義）。 */
  readonly reason: string;
}

export interface CoinsChangedEvent extends EventBase<'CoinsChanged'> {
  /** 積分變動量（正為增加、負為扣減）。 */
  readonly delta: number;
  /** 變動後餘額。 */
  readonly balance: number;
  /** 變動來源代碼（具體代碼清單由引擎任務定義）。 */
  readonly reason: string;
}

export interface ItemPurchasedEvent extends EventBase<'ItemPurchased'> {
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly totalPrice: number;
}

export interface ItemConsumedEvent extends EventBase<'ItemConsumed'> {
  readonly itemId: ItemId;
  readonly category: FoodCategory;
}

export interface CarePauseToggledEvent extends EventBase<'CarePauseToggled'> {
  readonly enabled: boolean;
}

export interface DailyCheckInClaimedEvent extends EventBase<'DailyCheckInClaimed'> {
  /** 本地日期 YYYY-MM-DD。 */
  readonly localDate: string;
}

export interface ProductInspectedEvent extends EventBase<'ProductInspected'> {
  readonly itemId: ItemId;
  readonly dwellMs: number;
}

export interface DayRolledOverEvent extends EventBase<'DayRolledOver'> {
  /** 本地日期 YYYY-MM-DD。 */
  readonly fromLocalDate: string;
  /** 本地日期 YYYY-MM-DD。 */
  readonly toLocalDate: string;
}

export interface BehaviorDecidedEvent extends EventBase<'BehaviorDecided'> {
  readonly decision: BehaviorDecision;
}

/** `FillBowl` 生效（PRD v2.1.35 §8.C.4）。 */
export interface BowlFilledEvent extends EventBase<'BowlFilled'> {
  readonly bowl: BowlKind;
  readonly itemId: ItemId;
  /** 放入完成、貓尚未吃喝前之碗內份數。 */
  readonly servings: number;
}

/** `EmptyBowl` 生效（PRD v2.1.35 §8.C.4）。 */
export interface BowlEmptiedEvent extends EventBase<'BowlEmptied'> {
  readonly bowl: BowlKind;
  readonly itemId: ItemId;
  /** 被倒掉之份數（不退回庫存）。 */
  readonly servings: number;
}

/** 貓自己吃喝 1 份（PRD v2.1.35 §8.C.4；不計玩家互動、不給積分）。 */
export interface PetSelfFedEvent extends EventBase<'PetSelfFed'> {
  readonly bowl: BowlKind;
  readonly itemId: ItemId;
  /** 吃喝後之碗內剩餘份數（`0` 表示碗已空）。 */
  readonly remainingServings: number;
}

/** 貓上了一次廁所（PRD v2.1.41 §8.C.5）；`timestamp` 為如廁時間。 */
export interface LitterBoxUsedEvent extends EventBase<'LitterBoxUsed'> {
  readonly kind: LitterKind;
}

/** `CleanLitterBox` 生效（PRD v2.1.41 §8.C.5）。 */
export interface LitterBoxCleanedEvent extends EventBase<'LitterBoxCleaned'> {
  /** 被清掉的尿團數。 */
  readonly pee: number;
  /** 被清掉的便便數。 */
  readonly poop: number;
}

/** 引擎輸出之不可變事實事件判別聯集。 */
export type GameEvent =
  | TimeSimulatedEvent
  | ClockRollbackDetectedEvent
  | NeedsUpdatedEvent
  | RecoveryStateChangedEvent
  | CommandExecutedEvent
  | CommandRejectedEvent
  | CoinsChangedEvent
  | ItemPurchasedEvent
  | ItemConsumedEvent
  | CarePauseToggledEvent
  | DailyCheckInClaimedEvent
  | ProductInspectedEvent
  | DayRolledOverEvent
  | BehaviorDecidedEvent
  | BowlFilledEvent
  | BowlEmptiedEvent
  | PetSelfFedEvent
  | LitterBoxUsedEvent
  | LitterBoxCleanedEvent;
