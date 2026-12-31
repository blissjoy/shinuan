/**
 * GameCommand 指令契約（Master PRD v2.1.29 §0、§8.B.1、§8.C.3）。
 *
 * 完整 18 種指令判別聯集；本檔不含任何指令執行或結算邏輯。
 */

import type { ItemId } from './catalog';
import type { BowlKind, PetLocation } from './pet';

/** Phase A 完整 GameCommand 指令類型（PRD §8.B.1）。 */
export const GAME_COMMAND_TYPES = Object.freeze([
  'FeedPet',
  'DrinkWater',
  'PetCat',
  'PlayWithPet',
  'PokePet',
  'TriggerLanding',
  'ToggleCarePause',
  'ClaimDailyCheckIn',
  'OpenShop',
  'InspectProduct',
  'BuyItem',
  'FillBowl',
  'EmptyBowl',
  'SetHomeDoor',
  'CleanLitterBox',
  'PlayToy',
  'DestinationReached',
  'TapFloor',
] as const);
export type GameCommandType = (typeof GAME_COMMAND_TYPES)[number];

interface CommandBase<T extends GameCommandType> {
  readonly type: T;
  /** 指令發生之 Unix 時間戳 (ms)。 */
  readonly timestamp: number;
}

/** 餵食（乾糧／主食罐／零食）。 */
export interface FeedPetCommand extends CommandBase<'FeedPet'> {
  readonly itemId: ItemId;
}

/** 補水；省略 itemId 時預設使用 `free_fresh_water`（PRD §8.B.1）。 */
export interface DrinkWaterCommand extends CommandBase<'DrinkWater'> {
  readonly itemId?: ItemId;
}

/**
 * 摸貓（點頭部）。
 * `gesture: 'double_tap'`：雙擊頭部之第 2 下（PRD v2.1.34 §8.B.1-A：`800 ms` 內再摸頭一次；
 * 數值沿用 PetCat 既有效果與每日上限，動畫以 `belly_roll` 取代 `pet`）。800 ms 由 App 端判斷後標記
 * （D-263-61 P-4 B＋D1）；缺省為一般摸貓。
 */
export interface PetCatCommand extends CommandBase<'PetCat'> {
  readonly gesture?: 'double_tap';
}

export type PlayWithPetCommand = CommandBase<'PlayWithPet'>;

export type PokePetCommand = CommandBase<'PokePet'>;

/** 高空掉落；dropHeightRatio 為垂直落下距離相對螢幕高度之比例。 */
export interface TriggerLandingCommand extends CommandBase<'TriggerLanding'> {
  readonly dropHeightRatio: number;
  /** 玩家拖曳放下的落地（PRD v2.1.39 §8.B.1-C）；跳躍落地、平台消失等不帶。 */
  readonly afterDrag?: boolean;
}

export interface ToggleCarePauseCommand extends CommandBase<'ToggleCarePause'> {
  readonly enabled: boolean;
}

export type ClaimDailyCheckInCommand = CommandBase<'ClaimDailyCheckIn'>;

export type OpenShopCommand = CommandBase<'OpenShop'>;

export interface InspectProductCommand extends CommandBase<'InspectProduct'> {
  readonly itemId: ItemId;
  /** 商品詳情頁停留時間 (ms)。 */
  readonly dwellMs: number;
}

export interface BuyItemCommand extends CommandBase<'BuyItem'> {
  readonly itemId: ItemId;
  readonly quantity?: number;
}

/** 放入貓碗（PRD v2.1.35 §8.C.4 第 1 點）。 */
export interface FillBowlCommand extends CommandBase<'FillBowl'> {
  readonly bowl: BowlKind;
  readonly itemId: ItemId;
}

/** 倒掉貓碗（PRD v2.1.35 §8.C.4）。 */
export interface EmptyBowlCommand extends CommandBase<'EmptyBowl'> {
  readonly bowl: BowlKind;
}

/** 切換家門（PRD v2.1.37 §8.B.4）：不改變貓的位置、不計玩家互動、不喚醒貓。 */
export interface SetHomeDoorCommand extends CommandBase<'SetHomeDoor'> {
  readonly locked: boolean;
}

/** 清理貓砂盆（PRD v2.1.41 §8.C.5）：不計玩家互動、不喚醒貓。 */
export type CleanLitterBoxCommand = CommandBase<'CleanLitterBox'>;

/**
 * 丟玩具（SHINUAN-HOME-LIFE-01 §3）：只由 Game Core 判定貓是否答應（含叫回家、醒來、打擾），不套用陪玩；
 * 貓走到球旁開始玩時，平台另送 `PlayWithPet` 套用一次。
 * 貓在家或在外由平台持有，因此隨指令帶入；是否睡著由 Game Core 判定。
 */
export interface PlayToyCommand extends CommandBase<'PlayToy'> {
  readonly location: PetLocation;
}

/** 宿主通知：貓走到 `BehaviorDecision.destination`，或到不了（PRD v2.1.44 §8.B.5）；沒有在走去某處時無作用。 */
export interface DestinationReachedCommand extends CommandBase<'DestinationReached'> {
  readonly reached: boolean;
}

/** 玩家點貓家地板空白處（PRD v2.1.44 §8.B.5 第 8 點）；位置由宿主記住，走到時對應目的地 `tap`。 */
export type TapFloorCommand = CommandBase<'TapFloor'>;

/** 完整 GameCommand 判別聯集（18 種）。 */
export type GameCommand =
  | FeedPetCommand
  | DrinkWaterCommand
  | PetCatCommand
  | PlayWithPetCommand
  | PokePetCommand
  | TriggerLandingCommand
  | ToggleCarePauseCommand
  | ClaimDailyCheckInCommand
  | OpenShopCommand
  | InspectProductCommand
  | BuyItemCommand
  | FillBowlCommand
  | EmptyBowlCommand
  | SetHomeDoorCommand
  | CleanLitterBoxCommand
  | PlayToyCommand
  | DestinationReachedCommand
  | TapFloorCommand;
