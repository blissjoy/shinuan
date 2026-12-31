/**
 * GameEngine 純同步總組裝（SHINUAN-S4-02；Master PRD v2.1.31 §5.1、§5.2、§8.B.1、§8.C.1 P1-4；
 * SPEC-04 設計 §3；PO 決策 S4-02 §1 決策 1～3、§4 Q1-A～Q5-A）。
 *
 * - 依賴注入：`{ clock: Clock, rng: RandomGenerator, config: ValidatedGameConfig, initialState: GameState }`；
 *   不持有磁碟 `GameRepository`（存檔由上層 App 呼叫 `@shinuan/storage-json` 持久化；設計 §5 決策 3）。
 * - 單一 Tick（同一 `timestamp` 之指令群組）固定順序（設計 §3 第 1 點、`dispatchBatch` 契約第 3 點）：
 *   1. 僅當「寵物目前暫停中且本 Tick 含 `ToggleCarePause(false)`」跳過先期補算（Q3-A）；其餘一律先 `advancePetStateTo`，
 *      整次推進結束後若事件含至少 1 筆 `DayRolledOver`：`syncDailyLimitsForDate` ➔ 30 日人格重算 ➔
 *      至多呼叫一次 `evaluateDailyHighHealthReward`（D-B01，絕不逐筆發放）；
 *   2. 4 層固定優先序執行指令（`ToggleCarePause`／`SetHomeDoor` ➔ `TriggerLanding`／`PokePet`／`DestinationReached`／`TapFloor` ➔
 *      `FeedPet`／`DrinkWater`／`PlayWithPet`／`PlayToy`／`PetCat`／`FillBowl`／`EmptyBowl`／`CleanLitterBox` ➔ 經濟指令；同層保留原輸入穩定序；D-B02）；
 *      負面冷卻旗標取自 `isInNegativeCooldown`，第 2 層執行完後以「丟棄型試算」預判同 Tick 冷卻（Q5-A）；
 *   3. 有效照護互動（含生效之 `FillBowl`）寫入 30 日記憶並重算人格，並判定連續照顧（`care-streak.ts`）；P1-4 `evaluateRecoveryState` 由 EconomyEngine／CarePause 於指令內即時執行；
 *   4. 全部數值結算完成後僅呼叫一次 `evaluateBehavior` 並原樣透傳至多 1 筆 `BehaviorDecidedEvent`（Q1-A）；
 *      跨呼叫時鐘回撥 Tick 略過仲裁、維持上一次決策，且 `PokePet`／`TriggerLanding` 不記帳（Q2-A）；
 *   5. 投影唯讀 `PetViewModel`。
 * - `PlayToy` 依在外面、睡覺、醒著三種情境判定（`toy-interest.ts`）；睡覺被打擾的計數比照 `BehaviorRuntimeState` 只存執行期記憶體。
 * - `BehaviorRuntimeState` 只存執行期記憶體、不進存檔；建構或載入新狀態時以安全初始態重新仲裁（設計 §5 決策 1）。
 * - 全部規則委派既有純函式；本檔不新增、不修改任何遊戲數值或公式。
 */
import {
  BOWL_KINDS,
  CURRENT_SCHEMA_VERSION,
  GAME_COMMAND_TYPES,
  type AccountMeta,
  type AdoptionLitter,
  type BehaviorAffordances,
  type BehaviorDecision,
  type BowlKind,
  type BreedId,
  type CareStreak,
  type Clock,
  type DailyLimits,
  type GameCommand,
  type GameCommandType,
  type GameEvent,
  type GameState,
  type PetState,
  type PetViewModel,
  type PresetParentCat,
  type RandomGenerator,
  type TraitId,
  type ValidatedGameConfig,
} from '@shinuan/contracts';
import { validateGameState } from '../save/validate';
import {
  calculateAdoptionSlotPolicy,
  confirmLitterAdoption,
  ensureAccountMeta,
  requestDailyLitter,
  syncDailyLimitsForDate,
  type DailyLitterRejectionReason,
  type LitterAdoptionRejectionReason,
} from './adoption-session';
import {
  createBehaviorRuntimeState,
  evaluateBehavior,
  isInNegativeCooldown,
  normalizeBehaviorAffordances,
  toBehaviorStimulus,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
  type SelfFeedingInput,
} from './behavior/behavior-engine';
import { projectPetViewModel } from './behavior/view-model';
import { BOWL_STALE_FRESHNESS, bowlFreshness, effectiveFeedingLevel, feedingThresholds, isSick } from './bowl/bowl-rules';
import { createInitialCareStreak, createInitialSelfFeedingStats } from './bowl/constants';
import { homeDoorOf, homeDoorSlot, isOutingBlocked, rollOuting, withSlotUsed } from './home-door';
import { NO_SLEEP_DISTURB, moodAfterSleepDisturb, recordSleepDisturb, rollToyAway, rollToyJoin, rollToySleep, type SleepDisturbState } from './toy-interest';
import { CARE_STREAK_REWARD_COINS, pauseCareStreak, recordCareAction, resumeCareStreak, type CareKind } from './care-streak';
import { ECONOMY_COIN_REASONS, ECONOMY_CONSTANTS, ECONOMY_REJECTION_REASONS } from './economy/constants';
import { evaluateDailyHighHealthReward, executeEconomyCommand, type EconomyCommand } from './economy/economy-engine';
import { GeneticsEngine } from './genetics-engine';
import { generateKittenFromParents } from './individual-genetics';
import { createInitialBody } from './body/constants';
import { createInitialLitterBox } from './litter/constants';
import { createSeededRandom } from './prng';
import {
  applyMemoryInteraction,
  deriveMemoryInteraction,
  recalculatePetPersonality,
  resolveBreedBase,
  type MemoryInteraction,
} from './personality/personality-memory';
import { toggleCarePause } from './time/care-pause';
import { TIME_ENGINE_CONSTANTS } from './time/constants';
import { advancePetStateTo } from './time/time-engine';
import { isPlainObject } from './time/pet-guard';
import {
  backfillTraitDays,
  initialKnownTrait,
  quirkRevealedEvents,
  recordSightings,
  sightingsOf,
  type TraitSighting,
} from './traits/trait-rules';
import { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH, isValidPetName } from './pet-name';

// ---------------------------------------------------------------------------
// 錯誤
// ---------------------------------------------------------------------------

export type GameEngineErrorCode =
  | 'INVALID_DEPENDENCIES'
  | 'INVALID_STATE'
  | 'INVALID_COMMAND'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_ADOPTION';

/** GameEngine 組裝層錯誤（Fail-Closed：非法依賴、狀態或指令一律拋出，絕不靜默修正）。 */
export class GameEngineError extends Error {
  readonly code: GameEngineErrorCode;
  constructor(code: GameEngineErrorCode, message: string) {
    super(message);
    this.name = 'GameEngineError';
    this.code = code;
  }
}

function fail(code: GameEngineErrorCode, message: string): never {
  throw new GameEngineError(code, message);
}

// ---------------------------------------------------------------------------
// 常數
// ---------------------------------------------------------------------------

/** 同 Tick 4 層固定優先序（設計 §3 `dispatchBatch` 契約第 2 點；D-B02）。數字越小越先執行。 */
export const GAME_ENGINE_COMMAND_LAYER: Readonly<Record<GameCommandType, 1 | 2 | 3 | 4>> = Object.freeze({
  ToggleCarePause: 1,
  SetHomeDoor: 1,
  TriggerLanding: 2,
  PokePet: 2,
  DestinationReached: 2,
  TapFloor: 2,
  FeedPet: 3,
  DrinkWater: 3,
  PlayWithPet: 3,
  PlayToy: 3,
  PetCat: 3,
  FillBowl: 3,
  EmptyBowl: 3,
  CleanLitterBox: 3,
  ClaimDailyCheckIn: 4,
  OpenShop: 4,
  InspectProduct: 4,
  BuyItem: 4,
});

/** 同層內細部序：第 1 層 `ToggleCarePause > SetHomeDoor`；第 2 層 `TriggerLanding > PokePet > DestinationReached > TapFloor`；第 3 層 `FeedPet > DrinkWater > PlayWithPet > PlayToy > PetCat > FillBowl > EmptyBowl > CleanLitterBox`；第 4 層依原輸入序。 */
const IN_LAYER_RANK: Readonly<Partial<Record<GameCommandType, number>>> = Object.freeze({
  ToggleCarePause: 0,
  SetHomeDoor: 1,
  TriggerLanding: 0,
  PokePet: 1,
  DestinationReached: 2,
  TapFloor: 3,
  FeedPet: 0,
  DrinkWater: 1,
  PlayWithPet: 2,
  PlayToy: 3,
  PetCat: 4,
  FillBowl: 5,
  EmptyBowl: 6,
  CleanLitterBox: 7,
});

/** 新領養寵物之 `gameCoreVersion` 存檔標記（僅識別寫入來源）。 */
export const GAME_ENGINE_GAME_CORE_VERSION = '@shinuan/game-core@0.0.0' as const;

/** 寵物名稱規則已搬至葉節點模組 `./pet-name`（SHINUAN-BUG-PETNAME-01 D3），於此匯入並 re-export，對外 API 不變。 */
export { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH, isValidPetName };

/**
 * 新領養寵物之初始需求與健康值（PO 決策 S4-02 C-1；設計 §3 第 1 點：`hunger = hydration = mood = 100`、`health = 100`）。
 */
export const NEW_PET_INITIAL_NEEDS = Object.freeze({ hunger: 100, hydration: 100, mood: 100 } as const);
export const NEW_PET_INITIAL_HEALTH = 100;

/** Q5-A 丟棄型試算之替身亂數（固定回傳 0，不消耗正式 RNG 序列）。 */
const DRY_RUN_RANDOM: RandomGenerator = Object.freeze({ next: () => 0 });

/**
 * 時間推進產生的自己吃喝，只有單次推進不超過此長度時才演出；超過者視為離線補算，只結算數值。
 * 前景每 60 秒更新一次，此值留一次餘裕。
 */
export const SELF_FEEDING_PRESENTATION_MAX_ADVANCE_MS = 120_000;

// ---------------------------------------------------------------------------
// 型別
// ---------------------------------------------------------------------------

export interface GameEngineDependencies {
  readonly clock: Clock;
  readonly rng: RandomGenerator;
  readonly config: ValidatedGameConfig;
  readonly initialState: GameState;
}

export type GameEngineCommandStatus = 'executed' | 'rejected' | 'ignored';

/** 單筆指令之執行結果摘要（供上層 App 顯示；事件仍以 `events` 為準）。 */
export interface GameEngineCommandOutcome {
  readonly command: GameCommand;
  /** `ignored`：跨呼叫時鐘回撥 Tick 之 `PokePet`／`TriggerLanding` 不記帳（Q2-A），或 `ToggleCarePause` 遭時鐘回撥。 */
  readonly status: GameEngineCommandStatus;
  readonly reason: string | null;
  /** 本指令執行時採用之 Priority 90 互動無效旗標（含 Q5-A 同 Tick 預判）。 */
  readonly inNegativeCooldown: boolean;
  /** 本指令是否寫入 30 日記憶（`deriveMemoryInteraction` 判定）。 */
  readonly recordedToMemory: boolean;
  /** 本指令所屬 Tick 是否為跨呼叫時鐘回撥 Tick（Q2-A）。 */
  readonly rollbackTick: boolean;
}

export interface GameEngineResult {
  readonly state: GameState;
  /** 依執行順序累積之完整不可變事件（每個非回撥 Tick 至多 1 筆 `BehaviorDecided`，位於該 Tick 末尾）。 */
  readonly events: readonly GameEvent[];
  readonly viewModel: PetViewModel;
  readonly outcomes: readonly GameEngineCommandOutcome[];
}

/** 純品種盲盒模式（S1-03）。 */
export interface PurebredAdoptionRequest {
  readonly mode: 'purebred';
  readonly fatherBreed: BreedId;
  readonly motherBreed: BreedId;
  readonly seed: string;
  /** 寵物名稱；`pet.id` 依 C-2 由 `seed` 確定性產生標準 UUID（見 `derivePetUuid`）。 */
  readonly name: string;
}

/** 個體父母一胎選領模式（S1-04）：自 `activePendingLitter` 選定 1 隻小貓。 */
export interface LitterAdoptionPickRequest {
  readonly mode: 'litter';
  readonly kittenId: string;
  readonly name: string;
}

export type AdoptNewPetRequest = PurebredAdoptionRequest | LitterAdoptionPickRequest;

export type AdoptNewPetRejectionReason = LitterAdoptionRejectionReason | 'PRESET_PARENTS_UNAVAILABLE';

/** 領養前之帳戶／當日狀態（`GameState` 亦相容）。 */
export interface AdoptionBaseState {
  readonly dailyLimits: DailyLimits;
  readonly activePendingLitter?: AdoptionLitter | null;
  readonly accountMeta?: AccountMeta;
  readonly pet?: PetState | null;
}

export type AdoptNewPetResult =
  | { readonly ok: true; readonly state: GameState; readonly pet: PetState }
  | { readonly ok: false; readonly reason: AdoptNewPetRejectionReason };

export interface LitterRequestInput {
  readonly fatherParentId: string;
  readonly motherParentId: string;
  readonly litterSeed: string;
  readonly abandonCurrentLitter?: boolean;
}

export type LitterRequestResult =
  | { readonly ok: true; readonly litter: AdoptionLitter; readonly reused: boolean; readonly state: GameState }
  | {
      readonly ok: false;
      readonly reason: DailyLitterRejectionReason | 'PRESET_PARENTS_UNAVAILABLE' | 'PRESET_PARENT_NOT_FOUND';
      readonly state: GameState;
    };

export interface ReplaceStateOptions {
  /** 保留目前執行期仲裁狀態（供非 GameCommand 之測試／除錯工具）；預設 `false`＝重設為安全初始態並重新仲裁。 */
  readonly keepBehaviorRuntime?: boolean;
}

/**
 * 一次出門判定的結果（PRD v2.1.37 §8.B.4 第 2～4 點）。
 * - `go`／`stay`：已判定，該時段用掉；`go` 時 `result.events` 最後一筆為 `PetWentOut`。
 * - `blocked`：狀態不允許；`slot_used`：該時段已用掉。兩者都已推進時間，但不更動時段。
 * - `clock_rollback`：時鐘回撥，狀態完全不變。
 */
export interface OutingCheck {
  readonly kind: 'go' | 'stay' | 'blocked' | 'slot_used' | 'clock_rollback';
  readonly result: GameEngineResult;
}

/** 貓回家的方式：自己回家吃喝、自己回家玩球，或玩家叫牠回家。 */
export type HomeReturn = 'self_feeding' | 'self_toy' | 'called';

/** 回家吃喝後能不能再出門的結果；`go` 時 `result.events` 最後一筆為 `PetWentOut`。 */
export interface OutingAgainCheck {
  readonly kind: 'go' | 'blocked' | 'clock_rollback';
  readonly result: GameEngineResult;
}

export interface GameEngine {
  /** 單筆指令（等同只含 1 筆之 `dispatchBatch`）。 */
  dispatch(command: GameCommand): GameEngineResult;
  /** 批次指令：時間戳穩定升冪分組 ➔ 同 Tick 4 層固定序 ➔ 每 Tick 單次仲裁（D-B02）。 */
  dispatchBatch(commands: readonly GameCommand[]): GameEngineResult;
  /** 以注入 `clock.now()` 推進時間並重新仲裁（無指令之 Tick）。 */
  advanceToNow(): GameEngineResult;
  /** 推進至指定時間戳並重新仲裁（無指令之 Tick；上層 App 虛擬時鐘使用）。 */
  advanceTo(timestamp: number): GameEngineResult;
  /** 貓在家時判定要不要自己出門；呼叫時機由平台決定（§8.B.4 第 2 點）。 */
  checkOuting(timestamp: number, overlayPermitted: boolean): OutingCheck;
  /**
   * 回家吃喝後能不能再出門（§8.B.4 第 6 點）：先推進到當下再檢查第 3 點；不擲機率，不看也不用掉時段。
   * 時鐘回撥時狀態不變。
   */
  checkOutingAgain(timestamp: number, overlayPermitted: boolean): OutingAgainCheck;
  /** 同 `checkOutingAgain`，只回傳能不能再出門。 */
  canGoOutAgain(timestamp: number, overlayPermitted: boolean): boolean;
  /**
   * 貓自己出門且真的到了桌面：累計「好奇」（§3.3），只回傳揭露事件。判定要出門但平台沒開成時不呼叫。
   * 不推進時間；時鐘回撥時狀態不變。
   */
  recordWentOut(timestamp: number): GameEngineResult;
  /**
   * 貓回到家：用掉對應的出門時段（§8.B.4 第 7 點）並回傳 1 筆 `PetReturnedHome`。不推進時間。
   * 時鐘回撥時狀態不變，也沒有事件。
   */
  recordHomeReturn(timestamp: number, how: HomeReturn): GameEngineResult;
  getState(): GameState;
  getViewModel(): PetViewModel;
  /** 執行期仲裁狀態唯讀快照（不進存檔；供冷卻倒數等顯示）。 */
  getBehaviorState(): BehaviorRuntimeState;
  /** 最近一次仲裁之決策（含 Game Core 內部欄位，僅供上層除錯顯示；平台端請消費 `getViewModel()`）。 */
  getLastDecision(): BehaviorDecision;
  /** S1-04 個體父母一胎請求（R1 每日上限、防重入與放棄確認一律委派 `requestDailyLitter`）。 */
  requestLitter(input: LitterRequestInput): LitterRequestResult;
  /** 領養新寵物（S1-03 純品種／S1-04 一胎選領）；成功時替換目前寵物並以安全初始態重新仲裁。 */
  adoptNewPet(request: AdoptNewPetRequest): AdoptNewPetResult;
  /** 以外部狀態替換（存檔重載或非 GameCommand 之測試／除錯工具）；狀態須通過 `validateGameState`。 */
  replaceState(state: GameState, options?: ReplaceStateOptions): void;
  /**
   * 設定宿主編排層提供之環境可行性（D-263-61 P-2 A；契約 §3.1），自下一次仲裁起帶入 `evaluateBehavior`；
   * 傳入 `undefined` 回到缺省（全部不可）。不推進時間、不重新仲裁、不進存檔；非法值 Fail-Closed 拋出 `BehaviorEngineError`。
   */
  setAffordances(affordances: BehaviorAffordances | undefined): void;
  /**
   * App 進入前景時傳入該時間（同一次前景只傳一次），離開前景或放養桌面傳 `null`（缺省）；§8.B.5 第 3、6 點。
   * 不推進時間、不重新仲裁、不進存檔。
   */
  setForeground(since: number | null): void;
}

// ---------------------------------------------------------------------------
// 輸入守衛
// ---------------------------------------------------------------------------

function assertDependencies(deps: unknown): asserts deps is GameEngineDependencies {
  if (!isPlainObject(deps)) fail('INVALID_DEPENDENCIES', 'deps must be an object.');
  const clock = deps['clock'];
  if (
    !isPlainObject(clock) ||
    typeof (clock as Record<string, unknown>)['now'] !== 'function' ||
    typeof (clock as Record<string, unknown>)['getTimezoneOffsetMinutes'] !== 'function'
  ) {
    fail('INVALID_DEPENDENCIES', 'deps.clock must provide now() and getTimezoneOffsetMinutes().');
  }
  const rng = deps['rng'];
  if (!isPlainObject(rng) || typeof (rng as Record<string, unknown>)['next'] !== 'function') {
    fail('INVALID_DEPENDENCIES', 'deps.rng must provide next().');
  }
  const config = deps['config'];
  if (!isPlainObject(config) || !isPlainObject(config['breeds']) || !isPlainObject(config['foodCatalog'])) {
    fail('INVALID_DEPENDENCIES', 'deps.config must be a ValidatedGameConfig.');
  }
}

function assertTimestamp(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail('INVALID_TIMESTAMP', `${label} must be a finite number (Unix ms).`);
}

/** 指令外形預檢（整批先檢核，避免批次中途因非法外形而部分寫入）。細部規則仍由各引擎 Fail-Closed 檢核。 */
function assertCommand(command: unknown, index: number): asserts command is GameCommand {
  const label = `commands[${index}]`;
  if (!isPlainObject(command)) fail('INVALID_COMMAND', `${label} must be an object.`);
  const type = command['type'];
  if (typeof type !== 'string' || !(GAME_COMMAND_TYPES as readonly string[]).includes(type)) {
    fail('INVALID_COMMAND', `${label}.type must be one of ${GAME_COMMAND_TYPES.join(', ')}.`);
  }
  assertTimestamp(command['timestamp'], `${label}.timestamp`);
  const itemId = command['itemId'];
  switch (type as GameCommandType) {
    case 'FeedPet':
    case 'BuyItem':
      if (typeof itemId !== 'string') fail('INVALID_COMMAND', `${label}.itemId must be a string.`);
      break;
    case 'DrinkWater':
      if (itemId !== undefined && typeof itemId !== 'string') fail('INVALID_COMMAND', `${label}.itemId must be a string when provided.`);
      break;
    case 'PetCat':
      if (command['gesture'] !== undefined && command['gesture'] !== 'double_tap') {
        fail('INVALID_COMMAND', `${label}.gesture must be 'double_tap' when provided.`);
      }
      break;
    case 'InspectProduct': {
      const dwellMs = command['dwellMs'];
      if (typeof itemId !== 'string') fail('INVALID_COMMAND', `${label}.itemId must be a string.`);
      if (typeof dwellMs !== 'number' || !Number.isFinite(dwellMs) || dwellMs < 0) {
        fail('INVALID_COMMAND', `${label}.dwellMs must be a finite non-negative number.`);
      }
      break;
    }
    case 'TriggerLanding': {
      const ratio = command['dropHeightRatio'];
      if (typeof ratio !== 'number' || !Number.isFinite(ratio)) fail('INVALID_COMMAND', `${label}.dropHeightRatio must be a finite number.`);
      if (command['afterDrag'] !== undefined && typeof command['afterDrag'] !== 'boolean') {
        fail('INVALID_COMMAND', `${label}.afterDrag must be a boolean when present.`);
      }
      break;
    }
    case 'ToggleCarePause':
      if (typeof command['enabled'] !== 'boolean') fail('INVALID_COMMAND', `${label}.enabled must be a boolean.`);
      break;
    case 'SetHomeDoor':
      if (typeof command['locked'] !== 'boolean') fail('INVALID_COMMAND', `${label}.locked must be a boolean.`);
      break;
    case 'DestinationReached':
      if (typeof command['reached'] !== 'boolean') fail('INVALID_COMMAND', `${label}.reached must be a boolean.`);
      break;
    case 'PlayToy':
      if (command['location'] !== 'home' && command['location'] !== 'away') {
        fail('INVALID_COMMAND', `${label}.location must be home or away.`);
      }
      break;
    case 'FillBowl':
    case 'EmptyBowl':
      if (!(BOWL_KINDS as readonly unknown[]).includes(command['bowl'])) {
        fail('INVALID_COMMAND', `${label}.bowl must be one of ${BOWL_KINDS.join(', ')}.`);
      }
      if (type === 'FillBowl' && typeof itemId !== 'string') fail('INVALID_COMMAND', `${label}.itemId must be a string.`);
      break;
    default:
      break;
  }
}

function readTimezone(clock: Clock): number {
  const tz: unknown = clock.getTimezoneOffsetMinutes();
  if (typeof tz !== 'number' || !Number.isInteger(tz)) {
    fail('INVALID_DEPENDENCIES', 'clock.getTimezoneOffsetMinutes() must return an integer.');
  }
  return tz;
}

function readNow(clock: Clock): number {
  const now: unknown = clock.now();
  assertTimestamp(now, 'clock.now()');
  return now;
}

// ---------------------------------------------------------------------------
// 排序與分組（D-B02）
// ---------------------------------------------------------------------------

/** 依 `timestamp` 穩定升冪排序後，將相同 `timestamp` 歸併為連續 Tick 群組。 */
export function groupCommandsByTick(commands: readonly GameCommand[]): readonly (readonly GameCommand[])[] {
  const sorted = commands
    .map((command, index) => ({ command, index }))
    .sort((a, b) => a.command.timestamp - b.command.timestamp || a.index - b.index)
    .map((entry) => entry.command);
  const groups: GameCommand[][] = [];
  for (const command of sorted) {
    const last = groups[groups.length - 1];
    if (last !== undefined && last[0]!.timestamp === command.timestamp) last.push(command);
    else groups.push([command]);
  }
  return Object.freeze(groups.map((g) => Object.freeze(g)));
}

/** 同 Tick 群組內 4 層固定優先序（同層保留原輸入穩定序）。 */
export function orderTickCommands(commands: readonly GameCommand[]): readonly GameCommand[] {
  return Object.freeze(
    commands
      .map((command, index) => ({ command, index }))
      .sort(
        (a, b) =>
          GAME_ENGINE_COMMAND_LAYER[a.command.type] - GAME_ENGINE_COMMAND_LAYER[b.command.type] ||
          (IN_LAYER_RANK[a.command.type] ?? 0) - (IN_LAYER_RANK[b.command.type] ?? 0) ||
          a.index - b.index,
      )
      .map((entry) => entry.command),
  );
}

// ---------------------------------------------------------------------------
// 領養（純函式；S1-03／S1-04）
// ---------------------------------------------------------------------------

function assertPetName(name: unknown): asserts name is string {
  if (!isValidPetName(name)) {
    fail(
      'INVALID_ADOPTION',
      `name must be a string of ${PET_NAME_MIN_LENGTH}..${PET_NAME_MAX_LENGTH} visible characters without control characters, bidi controls or leading/trailing whitespace.`,
    );
  }
}

/** 純品種 `pet.id` 確定性 UUID 之種子命名空間（與遺傳抽選序列隔離）。 */
export const PET_UUID_SEED_PREFIX = 'shinuan-pet-uuid:' as const;

/**
 * 依 `seed` 確定性產生標準 UUID 字串（PO 決策 S4-02 C-2；PRD §8.A.1 `id` 為 UUID）：
 * 以 `createSeededRandom(PET_UUID_SEED_PREFIX + seed)`（FNV-1a + mulberry32-v1）抽 16 位元組，
 * 套用 version 4 與 RFC 4122 variant 位元，格式 `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`（零主機亂數、不消耗引擎正式 RNG）。
 */
export function derivePetUuid(seed: string): string {
  if (typeof seed !== 'string' || seed.length === 0) fail('INVALID_ADOPTION', 'seed must be a non-empty string.');
  const rng = createSeededRandom(`${PET_UUID_SEED_PREFIX}${seed}`);
  const bytes = Array.from({ length: 16 }, () => Math.floor(rng.next() * 256));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function dedupe(ids: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(ids)]);
}

function buildNewPet(
  id: string,
  name: string,
  generated: { readonly genetics: PetState['genetics']; readonly basePersonality: PetState['basePersonality']; readonly quirks: PetState['quirks'] },
  timestamp: number,
): PetState {
  return Object.freeze({
    id,
    name,
    microchipId: null,
    ageInDays: 0,
    growthStage: 'adult',
    genetics: generated.genetics,
    basePersonality: generated.basePersonality,
    quirks: generated.quirks,
    discoveredQuirks: Object.freeze([]),
    memories: Object.freeze({ totalPets: 0, totalPlays: 0, foodCategoryCounts: Object.freeze({}), dailyBuckets: Object.freeze({}) }),
    needs: Object.freeze({ ...NEW_PET_INITIAL_NEEDS }),
    health: NEW_PET_INITIAL_HEALTH,
    recoveryState: 'NORMAL',
    recoveryBoostAccumulatedHours: 0,
    lowMoodDuration: Object.freeze({ below40Hours: 0, below20Hours: 0 }),
    isCarePaused: false,
    coins: ECONOMY_CONSTANTS.INITIAL_COINS,
    inventory: Object.freeze({}),
    foodBowl: null,
    waterBowl: null,
    selfFeedingStats: Object.freeze(createInitialSelfFeedingStats()),
    homeDoor: homeDoorOf({}),
    litterBox: createInitialLitterBox(),
    body: createInitialBody(),
    traitDays: Object.freeze({}),
    lastSimulatedAt: timestamp,
  });
}

/** 領養後的狀態補上 v2.1.35 選填欄位 `careStreak` 初始值（已有值時沿用），使存檔前後逐欄一致。 */
function withCareStreak(dailyLimits: DailyLimits): DailyLimits {
  if (dailyLimits.careStreak !== undefined) return dailyLimits;
  return Object.freeze({ ...dailyLimits, careStreak: Object.freeze(createInitialCareStreak()) });
}

/**
 * 領養新寵物（純函式）：
 * - `purebred`（S1-03）：以 `GeneticsEngine` 依 `seed` 確定性生成，`pet.id = derivePetUuid(seed)`（C-2）；帳號總免費擁有上限
 *   （PRD §8.A.5、§8.D 第 1 點）以 `calculateAdoptionSlotPolicy` 判定，名額不足回 `ADOPTION_SLOT_LIMIT_REACHED`；
 * - `litter`（S1-04）：委派 `confirmLitterAdoption`（名額、當胎、父母檢核與確定性重建），選定 1 隻小貓，`pet.id = kittenId`。
 * 新寵物採 PRD §8.A.1 預設欄位（`ageInDays: 0`、`growthStage: 'adult'`、`microchipId: null`、`discoveredQuirks: []`、
 * 開局 `coins: 200`、`isCarePaused: false`），`lastSimulatedAt = timestamp`。
 */
export function adoptNewPet(
  config: ValidatedGameConfig,
  base: AdoptionBaseState,
  request: AdoptNewPetRequest,
  timestamp: number,
): AdoptNewPetResult {
  assertTimestamp(timestamp, 'timestamp');
  if (!isPlainObject(base) || !isPlainObject(base.dailyLimits)) fail('INVALID_ADOPTION', 'base.dailyLimits must be an object.');
  if (!isPlainObject(request)) fail('INVALID_ADOPTION', 'request must be an object.');
  assertPetName(request.name);

  if (request.mode === 'purebred') {
    if (typeof request.seed !== 'string' || request.seed.length === 0) fail('INVALID_ADOPTION', 'seed must be a non-empty string.');
    const petId = derivePetUuid(request.seed);
    const accountMeta = ensureAccountMeta({ accountMeta: base.accountMeta ?? null, pet: base.pet ?? null });
    if (calculateAdoptionSlotPolicy(accountMeta).remainingSlots < 1) {
      return Object.freeze({ ok: false, reason: 'ADOPTION_SLOT_LIMIT_REACHED' });
    }
    const generated = new GeneticsEngine(config).generate({
      fatherBreed: request.fatherBreed,
      motherBreed: request.motherBreed,
      seed: request.seed,
    });
    const pet = buildNewPet(petId, request.name, generated, timestamp);
    const state: GameState = Object.freeze({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      gameCoreVersion: GAME_ENGINE_GAME_CORE_VERSION,
      pet,
      dailyLimits: withCareStreak(base.dailyLimits),
      accountMeta: Object.freeze({ ...accountMeta, ownedPetIds: dedupe([...accountMeta.ownedPetIds, petId]) }),
      activePendingLitter: base.activePendingLitter ?? null,
    });
    return Object.freeze({ ok: true, state: validateGameState(state), pet });
  }

  if (request.mode === 'litter') {
    if (typeof request.kittenId !== 'string' || request.kittenId.length === 0) fail('INVALID_ADOPTION', 'kittenId must be a non-empty string.');
    const presets = config.presetParents;
    if (presets === undefined) return Object.freeze({ ok: false, reason: 'PRESET_PARENTS_UNAVAILABLE' });
    const adoptionState = {
      dailyLimits: base.dailyLimits,
      activePendingLitter: base.activePendingLitter ?? null,
      accountMeta: ensureAccountMeta({ accountMeta: base.accountMeta ?? null, pet: base.pet ?? null }),
      pet: base.pet ?? null,
    };
    const confirmed = confirmLitterAdoption(config, adoptionState, { kittenIds: [request.kittenId], presetParents: presets.parents });
    if (!confirmed.ok) return Object.freeze({ ok: false, reason: confirmed.reason });
    const kitten = confirmed.adoptedKittens[0]!;
    const pet = buildNewPet(request.kittenId, request.name, kitten, timestamp);
    const state: GameState = Object.freeze({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      gameCoreVersion: GAME_ENGINE_GAME_CORE_VERSION,
      pet,
      dailyLimits: withCareStreak(base.dailyLimits),
      accountMeta: confirmed.state.accountMeta ?? adoptionState.accountMeta,
      activePendingLitter: null,
    });
    return Object.freeze({ ok: true, state: validateGameState(state), pet });
  }

  return fail('INVALID_ADOPTION', "request.mode must be 'purebred' or 'litter'.");
}

/** 以已知小貓 ID 與父母 ID 確定性重建領養（不需 `activePendingLitter`）。 */
export interface AdoptKnownKittenRequest {
  /** 小貓種子（與一胎選領之 `kittenId` 相同）。 */
  readonly kittenId: string;
  readonly fatherParentId: string;
  readonly motherParentId: string;
  readonly name: string;
}

/**
 * 以已知 kittenId＋父母 parentId 領養（純函式，D-263-37）：供新領養與舊存檔遷移共用。
 * 不要求 `activePendingLitter`；其餘與 `adoptNewPet` 一胎選領模式相同——名稱檢核、帳號總名額檢查、
 * 以 `generateKittenFromParents`（種子規則同 `confirmLitterAdoption`：`seed: kittenId`）確定性重建、
 * `buildNewPet` 預設欄位、`validateGameState`。不改任何數值、機率或規則。
 * 父母池缺失回 `PRESET_PARENTS_UNAVAILABLE`；父母 ID 查無回 `PRESET_PARENT_NOT_FOUND`（同 `confirmLitterAdoption`）。
 * 既有 `activePendingLitter` 不被消耗，原樣保留。
 */
export function adoptKnownKitten(
  config: ValidatedGameConfig,
  base: AdoptionBaseState,
  request: AdoptKnownKittenRequest,
  timestamp: number,
): AdoptNewPetResult {
  assertTimestamp(timestamp, 'timestamp');
  if (!isPlainObject(base) || !isPlainObject(base.dailyLimits)) fail('INVALID_ADOPTION', 'base.dailyLimits must be an object.');
  if (!isPlainObject(request)) fail('INVALID_ADOPTION', 'request must be an object.');
  assertPetName(request.name);
  if (typeof request.kittenId !== 'string' || request.kittenId.length === 0) fail('INVALID_ADOPTION', 'kittenId must be a non-empty string.');
  const presets = config.presetParents;
  if (presets === undefined) return Object.freeze({ ok: false, reason: 'PRESET_PARENTS_UNAVAILABLE' });
  const accountMeta = ensureAccountMeta({ accountMeta: base.accountMeta ?? null, pet: base.pet ?? null });
  if (calculateAdoptionSlotPolicy(accountMeta).remainingSlots < 1) {
    return Object.freeze({ ok: false, reason: 'ADOPTION_SLOT_LIMIT_REACHED' });
  }
  const father = presets.parents.find((p) => p.parentId === request.fatherParentId);
  const mother = presets.parents.find((p) => p.parentId === request.motherParentId);
  if (father === undefined || mother === undefined) return Object.freeze({ ok: false, reason: 'PRESET_PARENT_NOT_FOUND' });
  const kitten = generateKittenFromParents(config, { father, mother, seed: request.kittenId });
  const pet = buildNewPet(request.kittenId, request.name, kitten, timestamp);
  const state: GameState = Object.freeze({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    gameCoreVersion: GAME_ENGINE_GAME_CORE_VERSION,
    pet,
    dailyLimits: withCareStreak(base.dailyLimits),
    accountMeta: Object.freeze({ ...accountMeta, ownedPetIds: dedupe([...accountMeta.ownedPetIds, request.kittenId]) }),
    activePendingLitter: base.activePendingLitter ?? null,
  });
  return Object.freeze({ ok: true, state: validateGameState(state), pet });
}

function findPresetParent(parents: readonly PresetParentCat[], parentId: unknown, gender: 'male' | 'female'): PresetParentCat | null {
  if (typeof parentId !== 'string') return null;
  const parent = parents.find((p) => p.parentId === parentId);
  return parent !== undefined && parent.gender === gender ? parent : null;
}

// ---------------------------------------------------------------------------
// GameEngine
// ---------------------------------------------------------------------------

interface TickOutput {
  readonly events: readonly GameEvent[];
  readonly outcomes: readonly GameEngineCommandOutcome[];
}

/** 指令屬於哪一項照顧（PRD v2.1.35 §8.C.3 第 5 點）；同商品已滿之 `FillBowl` 仍視為已給，其餘被拒或無效者為 `null`。 */
function careKindOf(command: GameCommand, commandEvents: readonly GameEvent[], memory: MemoryInteraction | null): CareKind | null {
  if (memory !== null) {
    if (memory.type === 'FeedPet') return 'food';
    return memory.type === 'DrinkWater' ? 'water' : 'interaction';
  }
  if (command.type !== 'FillBowl') return null;
  const alreadyFull = commandEvents.some(
    (e) => e.type === 'CommandRejected' && e.reason === ECONOMY_REJECTION_REASONS.BOWL_ALREADY_FULL,
  );
  return alreadyFull ? command.bowl : null;
}

function outcomeOf(
  command: GameCommand,
  commandEvents: readonly GameEvent[],
  extra: { readonly inNegativeCooldown: boolean; readonly recordedToMemory: boolean; readonly rollbackTick: boolean; readonly ignored: boolean },
): GameEngineCommandOutcome {
  const rejectedEvent = commandEvents.find((e) => e.type === 'CommandRejected');
  const status: GameEngineCommandStatus = rejectedEvent !== undefined ? 'rejected' : extra.ignored ? 'ignored' : 'executed';
  return Object.freeze({
    command,
    status,
    reason: rejectedEvent?.type === 'CommandRejected' ? rejectedEvent.reason : null,
    inNegativeCooldown: extra.inNegativeCooldown,
    recordedToMemory: extra.recordedToMemory,
    rollbackTick: extra.rollbackTick,
  });
}

/** 合併本 Tick 之 `PetSelfFed` 事件；沒有吃喝時回傳 `undefined`。 */
function selfFeedingOf(events: readonly GameEvent[]): SelfFeedingInput | undefined {
  const fed = events.filter((e) => e.type === 'PetSelfFed');
  if (fed.length === 0) return undefined;
  return {
    foodItemIds: [...new Set(fed.filter((e) => e.bowl === 'food').map((e) => e.itemId))],
    drank: fed.some((e) => e.bowl === 'water'),
  };
}

/** 碗內狀況：沒有份數或查無商品為 `empty`，新鮮度 `>= 30` 為 `edible`，其餘為 `stale`（比較容差同 `bowl-rules`）。 */
function bowlCondition(pet: PetState, kind: BowlKind, config: ValidatedGameConfig, now: number): 'empty' | 'edible' | 'stale' {
  const bowl = (kind === 'food' ? pet.foodBowl : pet.waterBowl) ?? null;
  if (bowl === null || bowl.servings <= 0) return 'empty';
  const item = config.foodCatalog.items.find((candidate) => candidate.itemId === bowl.itemId);
  if (item === undefined) return 'empty';
  const freshness = bowlFreshness(bowl, item.gameBalance.category, now);
  return freshness >= BOWL_STALE_FRESHNESS - TIME_ENGINE_CONSTANTS.VALUE_EPSILON ? 'edible' : 'stale';
}

/** 任一碗有份數但不新鮮，且對應需求 `<=` 當下開始門檻（比較容差同 `bowl-rules`）。 */
function hasUnwantedStaleBowl(pet: PetState, config: ValidatedGameConfig, now: number): boolean {
  const { VALUE_EPSILON } = TIME_ENGINE_CONSTANTS;
  return BOWL_KINDS.some((kind) => {
    if (bowlCondition(pet, kind, config, now) !== 'stale') return false;
    const need = kind === 'food' ? pet.needs.hunger : pet.needs.hydration;
    return need <= feedingThresholds(effectiveFeedingLevel(pet, kind)).start + VALUE_EPSILON;
  });
}

/**
 * 建立純同步 GameEngine（設計 §3；PO 決策 S4-02 §1 決策 1）。
 *
 * 建構時以 `validateGameState` 驗證初始狀態，並以安全初始仲裁狀態於 `pet.lastSimulatedAt` 執行一次仲裁取得首個決策
 * （不推進時間、不發放任何獎勵；設計 §5 決策 1「重啟依當下生理狀態與時段重新仲裁」）。
 */
export function createGameEngine(deps: GameEngineDependencies): GameEngine {
  assertDependencies(deps);
  const { clock, rng, config } = deps;
  /** 驗證狀態，並為沒有 `traitDays` 的既有存檔補記特徵。 */
  const loadState = (next: GameState): GameState => {
    const valid = validateGameState(next);
    const pet = backfillTraitDays(valid.pet, resolveBreedBase(valid.pet, config.breeds), readTimezone(clock));
    return pet === valid.pet ? valid : Object.freeze({ ...valid, pet });
  };
  let state: GameState = loadState(deps.initialState);
  let runtime: BehaviorRuntimeState = createBehaviorRuntimeState();
  let sleepDisturb: SleepDisturbState = NO_SLEEP_DISTURB;
  let lastDecision!: BehaviorDecision;
  let viewModel!: PetViewModel;
  /** 執行期環境可行性（不進存檔；缺省全部不可）。 */
  let affordances: Readonly<BehaviorAffordances> = normalizeBehaviorAffordances(undefined);
  let foregroundSince: number | null = null;

  /** 載入時重新仲裁所揭露的小怪癖事件，隨下一次 Tick 送出。 */
  let pendingReveals: readonly GameEvent[] = [];

  const knownTraitOf = (pet: PetState): TraitId => initialKnownTrait(resolveBreedBase(pet, config.breeds));
  const project = (pet: PetState, decision: BehaviorDecision, updatedAt: number): PetViewModel =>
    projectPetViewModel(pet, decision, updatedAt, config.foodCatalog.items, knownTraitOf(pet));

  /** 以安全初始態於 `pet.lastSimulatedAt` 重新仲裁（不推進時間）。 */
  const resetBehavior = (): void => {
    const tz = readTimezone(clock);
    runtime = createBehaviorRuntimeState();
    sleepDisturb = NO_SLEEP_DISTURB;
    const at = state.pet.lastSimulatedAt;
    const evaluation = evaluateBehavior({ state: runtime, pet: state.pet, now: at, timezoneOffsetMinutes: tz, rng, affordances, foregroundSince });
    runtime = evaluation.state;
    lastDecision = evaluation.decision;
    pendingReveals = quirkRevealedEvents(state.pet, evaluation.pet, at);
    if (evaluation.pet !== state.pet) state = Object.freeze({ ...state, pet: evaluation.pet });
    viewModel = project(state.pet, lastDecision, at);
  };
  resetBehavior();

  /** 執行單一 Tick（同一 `timestamp`；`commands` 已依 4 層序排列）。全部以區域變數計算，成功後才提交。 */
  const runTick = (ts: number, commands: readonly GameCommand[]): TickOutput => {
    const tz = readTimezone(clock);
    let pet = state.pet;
    let dailyLimits = state.dailyLimits;
    let nextRuntime = runtime;
    let nextSleepDisturb = sleepDisturb;
    /** 本 Tick 睡覺被打擾到生氣。 */
    let sleepDisturbed = false;
    /** 本 Tick 貓答應玩球。 */
    let toyAccepted = false;
    /** 本 Tick 倒了飼料或水、在家丟玩具（打盹即醒）。 */
    let nudged = false;
    let foodPoured: 'eaten' | 'uneaten' | undefined;
    let nextDecision = lastDecision;
    let nextViewModelAt = viewModel.updatedAt;
    const events: GameEvent[] = [];
    const outcomes: GameEngineCommandOutcome[] = [];
    /** 本 Tick 推進前之時間（連續照顧防回撥判定用）。 */
    const lastSimulatedAt = pet.lastSimulatedAt;
    /** 僅在連續照顧紀錄實際變動時寫回 `dailyLimits`。 */
    const updateCareStreak = (update: (streak: CareStreak) => CareStreak): void => {
      const before = dailyLimits.careStreak ?? createInitialCareStreak();
      const after = update(before);
      if (after !== before) dailyLimits = Object.freeze({ ...dailyLimits, careStreak: after });
    };

    // Q2-A、C-3-A：`tickTs < max(lastSimulatedAt, lastEvaluatedAt)` ➔ 跨呼叫時鐘回撥 Tick
    const lastEvaluatedAt = nextRuntime.lastEvaluatedAt;
    const rollbackTick = ts < pet.lastSimulatedAt || (lastEvaluatedAt !== null && ts < lastEvaluatedAt);

    // C-3-A：暫停中 lastSimulatedAt 凍結、Tick 早於上次仲裁時間但不早於 lastSimulatedAt（TimeEngine／EconomyEngine 無從判定回撥）
    // ➔ GameEngine 補發 ClockRollbackDetected；經濟指令一律 CommandRejected(CLOCK_OR_DATE_ROLLBACK)；
    //   ToggleCarePause／PokePet／TriggerLanding 不執行、不記帳；略過仲裁；狀態完全不變。
    if (rollbackTick && ts >= pet.lastSimulatedAt && lastEvaluatedAt !== null) {
      events.push(
        Object.freeze({ type: 'ClockRollbackDetected', timestamp: ts, lastKnownTimestamp: lastEvaluatedAt, observedTimestamp: ts }),
      );
      const inNegativeCooldown = isInNegativeCooldown(nextRuntime, ts);
      for (const command of commands) {
        const layer = GAME_ENGINE_COMMAND_LAYER[command.type];
        const commandEvents: GameEvent[] =
          layer >= 3
            ? [
                Object.freeze({
                  type: 'CommandRejected',
                  timestamp: ts,
                  commandType: command.type,
                  reason: ECONOMY_REJECTION_REASONS.CLOCK_OR_DATE_ROLLBACK,
                }),
              ]
            : [];
        events.push(...commandEvents);
        outcomes.push(outcomeOf(command, commandEvents, { inNegativeCooldown, recordedToMemory: false, rollbackTick, ignored: layer < 3 }));
      }
      return { events, outcomes };
    }

    // 步驟 1：先期補算（Q3-A：僅「目前暫停中」且本 Tick 含 ToggleCarePause(false) 時跳過）＋ D-B01 單次跨日結算
    /** 本 Tick 推進中不演出之事件筆數（離線補算；位於 `events` 開頭）。 */
    let unpresentedEvents = 0;
    const realUnpause = pet.isCarePaused && commands.some((c) => c.type === 'ToggleCarePause' && c.enabled === false);
    if (!realUnpause) {
      const advanced = advancePetStateTo(pet, ts, tz, { foodCatalog: config.foodCatalog.items });
      pet = advanced.pet;
      events.push(...advanced.events);
      if (ts - lastSimulatedAt > SELF_FEEDING_PRESENTATION_MAX_ADVANCE_MS) unpresentedEvents = events.length;
      if (advanced.events.some((e) => e.type === 'DayRolledOver')) {
        const sync = syncDailyLimitsForDate(dailyLimits, ts, tz);
        if (sync.ok) dailyLimits = sync.dailyLimits;
        pet = recalculatePetPersonality(pet, config.breeds, ts, tz);
        if (sync.ok) {
          const reward = evaluateDailyHighHealthReward({ pet, dailyLimits }, ts, tz);
          pet = reward.state.pet;
          dailyLimits = reward.state.dailyLimits;
          events.push(...reward.events);
        }
      }
    }

    const stimuli: BehaviorStimulus[] = [];
    /** 沒有專屬事件的特徵相關行為。 */
    const sightings: TraitSighting[] = [];
    let inNegativeCooldown = isInNegativeCooldown(nextRuntime, ts);
    let predicted = false;
    /** 貓此刻是否睡著（丟棄型試算；含本 Tick 稍早的指令，剛被叫醒或生氣者不算睡著）。 */
    const isAsleepNow = (): boolean =>
      evaluateBehavior({ state: nextRuntime, pet, now: ts, timezoneOffsetMinutes: tz, rng: DRY_RUN_RANDOM, stimuli, affordances, sleepDisturbed, toyAccepted })
        .decision.animationId === 'sleep';

    for (const command of commands) {
      const layer = GAME_ENGINE_COMMAND_LAYER[command.type];

      // Q5-A：第 2 層執行完畢、進入第 3／4 層前，以丟棄型試算預判同 Tick 負面冷卻（不消耗正式 RNG、不改正式仲裁狀態）
      if (layer >= 3 && !predicted) {
        predicted = true;
        if (!rollbackTick && stimuli.length > 0) {
          const dryRun = evaluateBehavior({ state: nextRuntime, pet, now: ts, timezoneOffsetMinutes: tz, rng: DRY_RUN_RANDOM, stimuli, affordances });
          inNegativeCooldown = isInNegativeCooldown(dryRun.state, ts);
        }
      }

      if (command.type === 'ToggleCarePause') {
        const wasPaused = pet.isCarePaused;
        const toggled = toggleCarePause(pet, command.enabled, ts, tz, config.foodCatalog.items);
        pet = toggled.pet;
        events.push(...toggled.events);
        if (pet.isCarePaused !== wasPaused) {
          updateCareStreak((streak) => (command.enabled ? pauseCareStreak(streak, ts, tz) : resumeCareStreak(streak, ts, tz)));
        }
        const ignored = toggled.events.some((e) => e.type === 'ClockRollbackDetected');
        outcomes.push(outcomeOf(command, toggled.events, { inNegativeCooldown, recordedToMemory: false, rollbackTick, ignored }));
        continue;
      }

      if (command.type === 'SetHomeDoor') {
        const door = homeDoorOf(pet);
        if (!rollbackTick && door.locked !== command.locked) {
          pet = Object.freeze({ ...pet, homeDoor: Object.freeze({ ...door, locked: command.locked }) });
        }
        outcomes.push(outcomeOf(command, [], { inNegativeCooldown, recordedToMemory: false, rollbackTick, ignored: rollbackTick }));
        continue;
      }

      if (
        command.type === 'TriggerLanding' ||
        command.type === 'PokePet' ||
        command.type === 'DestinationReached' ||
        command.type === 'TapFloor'
      ) {
        // Q2-A：回撥 Tick 之第 2 層指令不記帳
        if (!rollbackTick) stimuli.push(command);
        outcomes.push(outcomeOf(command, [], { inNegativeCooldown, recordedToMemory: false, rollbackTick, ignored: rollbackTick }));
        continue;
      }

      // 丟玩具：只判定是否答應（在外面者回家，不動出門時段），不套用陪玩——平台於貓開始玩時另送 `PlayWithPet`；
      // 回撥 Tick 不判定，交由 EconomyEngine 拒絕。
      if (command.type === 'PlayToy' && !rollbackTick) {
        if (command.location === 'home') nudged = true;
        const situation = command.location === 'away' ? 'away' : isAsleepNow() ? 'asleep' : 'awake';
        const joined =
          situation === 'away'
            ? rollToyAway(pet, ts)
            : situation === 'awake'
              ? rollToyJoin(pet, ts)
              : (nextSleepDisturb.refusesUntil === null || ts >= nextSleepDisturb.refusesUntil) && rollToySleep(pet, ts, tz);
        events.push(Object.freeze({ type: 'ToyThrown', timestamp: ts, situation, joined }));
        if (joined && situation === 'away') events.push(Object.freeze({ type: 'PetReturnedHome', timestamp: ts, reason: 'toy' }));
        if (joined) {
          toyAccepted = true;
        } else {
          if (situation === 'asleep' && !isSick(pet)) {
            const disturb = recordSleepDisturb(nextSleepDisturb, ts, tz);
            nextSleepDisturb = disturb.state;
            if (disturb.angry) {
              const before = pet.needs.mood;
              const mood = moodAfterSleepDisturb(before);
              if (mood !== before) pet = Object.freeze({ ...pet, needs: Object.freeze({ ...pet.needs, mood }) });
              events.push(Object.freeze({ type: 'SleepDisturbed', timestamp: ts, moodDelta: mood - before }));
              sleepDisturbed = true;
              inNegativeCooldown = true;
            }
          }
        }
        outcomes.push(outcomeOf(command, [], { inNegativeCooldown, recordedToMemory: false, rollbackTick, ignored: false }));
        continue;
      }

      // 第 3、4 層：EconomyEngine（P1-4 evaluateRecoveryState 於指令內即時執行）
      const economyCommand: EconomyCommand = command.type === 'PlayToy' ? { type: 'PlayWithPet', timestamp: ts } : command;
      const executed = executeEconomyCommand({ pet, dailyLimits }, config.foodCatalog, economyCommand, tz, { inNegativeCooldown });
      pet = executed.state.pet;
      dailyLimits = executed.state.dailyLimits;
      events.push(
        ...(command.type === 'PlayToy'
          ? executed.events.map((e) => (e.type === 'CommandRejected' ? Object.freeze({ ...e, commandType: command.type }) : e))
          : executed.events),
      );
      // 冷卻中只回 `CommandExecuted`、沒有效果，不算陪玩
      if (command.type === 'PlayWithPet' && !inNegativeCooldown && executed.events.some((e) => e.type === 'CommandExecuted')) {
        events.push(Object.freeze({ type: 'PetPlayed', timestamp: ts }));
      }
      const bowlItem =
        command.type === 'FillBowl' ? config.foodCatalog.items.find((item) => item.itemId === command.itemId) : undefined;
      const memory = deriveMemoryInteraction(economyCommand, executed.events, {
        inNegativeCooldown,
        ...(bowlItem !== undefined ? { bowlItemCategory: bowlItem.gameBalance.category } : {}),
      });
      if (bowlItem !== undefined && memory !== null) {
        nudged = true;
        if (bowlItem.gameBalance.category !== 'water') {
          foodPoured = executed.events.some((e) => e.type === 'PetSelfFed' && e.bowl === 'food') ? 'eaten' : 'uneaten';
        }
      }
      if (memory?.type === 'PetCat') sightings.push({ trait: 'affection', timestamp: ts });
      if (memory !== null) pet = applyMemoryInteraction(pet, memory, config.breeds, ts, tz);
      const kind = careKindOf(command, executed.events, memory);
      if (kind !== null) {
        let rewarded = false;
        updateCareStreak((streak) => {
          const care = recordCareAction(streak, {
            kind,
            timestamp: ts,
            timezoneOffsetMinutes: tz,
            lastSimulatedAt,
            isCarePaused: pet.isCarePaused,
          });
          rewarded = care.rewarded;
          return care.careStreak;
        });
        if (rewarded) {
          pet = Object.freeze({ ...pet, coins: pet.coins + CARE_STREAK_REWARD_COINS });
          events.push(
            Object.freeze({
              type: 'CoinsChanged',
              timestamp: ts,
              delta: CARE_STREAK_REWARD_COINS,
              balance: pet.coins,
              reason: ECONOMY_COIN_REASONS.CARE_STREAK_REWARD,
            }),
          );
        }
      }
      const stimulus = toBehaviorStimulus(economyCommand, executed.events);
      if (stimulus !== null && !rollbackTick) stimuli.push(stimulus);
      outcomes.push(outcomeOf(command, executed.events, { inNegativeCooldown, recordedToMemory: memory !== null, rollbackTick, ignored: false }));
    }

    // 步驟 5：全部數值結算後，每 Tick 僅一次正式仲裁（Q1-A）；回撥 Tick 略過並維持上一次決策（Q2-A）
    if (!rollbackTick) {
      const selfFeeding = pet.isCarePaused ? undefined : selfFeedingOf(events.slice(unpresentedEvents));
      const evaluation = evaluateBehavior({
        state: nextRuntime,
        pet,
        now: ts,
        timezoneOffsetMinutes: tz,
        rng,
        stimuli,
        affordances,
        ...(selfFeeding !== undefined ? { selfFeeding } : {}),
        staleBowl: !pet.isCarePaused && hasUnwantedStaleBowl(pet, config, ts),
        sleepDisturbed,
        toyAccepted,
        nudged,
        foregroundSince,
        ...(foodPoured !== undefined ? { foodPoured } : {}),
      });
      nextRuntime = evaluation.state;
      nextDecision = evaluation.decision;
      const quirkEvents = quirkRevealedEvents(pet, evaluation.pet, ts);
      pet = evaluation.pet;
      nextViewModelAt = ts;
      events.push(...evaluation.events, ...quirkEvents);
      // 傲嬌：開始播放先嫌棄再吃，或被惹生氣
      if (evaluation.changed && (evaluation.variant === 'TSUNDERE_SNIFF' || evaluation.category === 'NEGATIVE_REACTION')) {
        sightings.push({ trait: 'tsundere', timestamp: ts });
      }
      // 自己吃免費乾糧的嫌棄：以演出開始時間的日期計（夜間在 `waking` 之後）
      if (evaluation.changed && evaluation.variant === 'SELF_FEED_SNIFF') {
        sightings.push({ trait: 'tsundere', timestamp: evaluation.startedAt });
      }
    }

    // 特徵發掘：只記日期，不影響以上任何結算
    const recorded = recordSightings(pet, [...sightingsOf(events, pet.genetics.seed), ...sightings], tz, knownTraitOf(pet));
    pet = recorded.pet;
    events.push(...recorded.events);

    // 步驟 6：提交並投影唯讀 PetViewModel
    const nextState: GameState =
      pet === state.pet && dailyLimits === state.dailyLimits ? state : Object.freeze({ ...state, pet, dailyLimits });
    const nextViewModel = project(nextState.pet, nextDecision, nextViewModelAt);
    state = nextState;
    runtime = nextRuntime;
    sleepDisturb = nextSleepDisturb;
    lastDecision = nextDecision;
    viewModel = nextViewModel;
    const reveals = pendingReveals;
    pendingReveals = [];
    return { events: [...reveals, ...events], outcomes };
  };

  const result = (events: readonly GameEvent[], outcomes: readonly GameEngineCommandOutcome[]): GameEngineResult =>
    Object.freeze({ state, events: Object.freeze([...events]), viewModel, outcomes: Object.freeze([...outcomes]) });

  const dispatchBatch = (commands: readonly GameCommand[]): GameEngineResult => {
    if (!Array.isArray(commands)) fail('INVALID_COMMAND', 'commands must be an array.');
    commands.forEach((command, index) => assertCommand(command, index));
    const events: GameEvent[] = [];
    const outcomes: GameEngineCommandOutcome[] = [];
    for (const group of groupCommandsByTick(commands)) {
      const tick = runTick(group[0]!.timestamp, orderTickCommands(group));
      events.push(...tick.events);
      outcomes.push(...tick.outcomes);
    }
    return result(events, outcomes);
  };

  const advanceTo = (timestamp: number): GameEngineResult => {
    assertTimestamp(timestamp, 'timestamp');
    const tick = runTick(timestamp, []);
    return result(tick.events, tick.outcomes);
  };

  const spendHomeDoorSlot = (slot: number): void => {
    const door = homeDoorOf(state.pet);
    const next = withSlotUsed(door, slot);
    if (next !== door) state = Object.freeze({ ...state, pet: Object.freeze({ ...state.pet, homeDoor: next }) });
  };

  const isClockRollback = (timestamp: number): boolean =>
    timestamp < state.pet.lastSimulatedAt || (runtime.lastEvaluatedAt !== null && timestamp < runtime.lastEvaluatedAt);

  const isBlocked = (timestamp: number, overlayPermitted: boolean): boolean =>
    isOutingBlocked(state.pet, overlayPermitted, (kind) => bowlCondition(state.pet, kind, config, timestamp) === 'edible');

  const wentOutAt = (timestamp: number): GameEvent => Object.freeze({ type: 'PetWentOut', timestamp });

  const checkOuting = (timestamp: number, overlayPermitted: boolean): OutingCheck => {
    assertTimestamp(timestamp, 'timestamp');
    if (isClockRollback(timestamp)) {
      return Object.freeze({ kind: 'clock_rollback', result: result([], []) });
    }
    const { events } = runTick(timestamp, []);
    const slot = homeDoorSlot(timestamp);
    const { lastCheckedSlot } = homeDoorOf(state.pet);
    let kind: OutingCheck['kind'];
    if (lastCheckedSlot !== null && slot <= lastCheckedSlot) kind = 'slot_used';
    else if (isBlocked(timestamp, overlayPermitted)) kind = 'blocked';
    else {
      kind = rollOuting(state.pet, slot) ? 'go' : 'stay';
      spendHomeDoorSlot(slot);
    }
    return Object.freeze({ kind, result: result(kind === 'go' ? [...events, wentOutAt(timestamp)] : events, []) });
  };

  const checkOutingAgain = (timestamp: number, overlayPermitted: boolean): OutingAgainCheck => {
    assertTimestamp(timestamp, 'timestamp');
    if (isClockRollback(timestamp)) return Object.freeze({ kind: 'clock_rollback', result: result([], []) });
    const { events } = runTick(timestamp, []);
    if (isBlocked(timestamp, overlayPermitted)) return Object.freeze({ kind: 'blocked', result: result(events, []) });
    return Object.freeze({ kind: 'go', result: result([...events, wentOutAt(timestamp)], []) });
  };

  return Object.freeze({
    checkOuting,
    checkOutingAgain,
    canGoOutAgain: (timestamp: number, overlayPermitted: boolean) => checkOutingAgain(timestamp, overlayPermitted).kind === 'go',
    recordWentOut: (timestamp: number): GameEngineResult => {
      assertTimestamp(timestamp, 'timestamp');
      if (isClockRollback(timestamp)) return result([], []);
      const seen = sightingsOf([wentOutAt(timestamp)], state.pet.genetics.seed);
      const recorded = recordSightings(state.pet, seen, readTimezone(clock), knownTraitOf(state.pet));
      if (recorded.pet !== state.pet) {
        state = Object.freeze({ ...state, pet: recorded.pet });
        viewModel = project(state.pet, lastDecision, viewModel.updatedAt);
      }
      return result(recorded.events, []);
    },
    recordHomeReturn: (timestamp: number, how: HomeReturn): GameEngineResult => {
      assertTimestamp(timestamp, 'timestamp');
      if (isClockRollback(timestamp)) return result([], []);
      spendHomeDoorSlot(homeDoorSlot(timestamp) + (how === 'called' ? 1 : 0));
      return result([Object.freeze({ type: 'PetReturnedHome', timestamp, reason: how })], []);
    },
    dispatch: (command: GameCommand) => dispatchBatch([command]),
    dispatchBatch,
    advanceToNow: () => advanceTo(readNow(clock)),
    advanceTo,
    getState: () => state,
    getViewModel: () => viewModel,
    getBehaviorState: () => runtime,
    getLastDecision: () => lastDecision,
    setAffordances: (next: BehaviorAffordances | undefined): void => {
      affordances = normalizeBehaviorAffordances(next);
    },
    setForeground: (since: number | null): void => {
      if (since !== null) assertTimestamp(since, 'since');
      foregroundSince = since;
    },
    requestLitter: (input: LitterRequestInput): LitterRequestResult => {
      if (!isPlainObject(input)) fail('INVALID_ADOPTION', 'input must be an object.');
      const presets = config.presetParents;
      if (presets === undefined) return Object.freeze({ ok: false, reason: 'PRESET_PARENTS_UNAVAILABLE', state });
      const father = findPresetParent(presets.parents, input.fatherParentId, 'male');
      const mother = findPresetParent(presets.parents, input.motherParentId, 'female');
      if (father === null || mother === null) return Object.freeze({ ok: false, reason: 'PRESET_PARENT_NOT_FOUND', state });
      const requested = requestDailyLitter(config, state, {
        father,
        mother,
        litterSeed: input.litterSeed,
        nowTimestamp: readNow(clock),
        timezoneOffsetMinutes: readTimezone(clock),
        abandonCurrentLitter: input.abandonCurrentLitter === true,
      });
      if (!requested.ok) return Object.freeze({ ok: false, reason: requested.reason, state });
      state = validateGameState(requested.state);
      return Object.freeze({ ok: true, litter: requested.litter, reused: requested.reused, state });
    },
    adoptNewPet: (request: AdoptNewPetRequest): AdoptNewPetResult => {
      const adopted = adoptNewPet(config, state, request, readNow(clock));
      if (!adopted.ok) return adopted;
      state = adopted.state;
      resetBehavior();
      return Object.freeze({ ok: true, state, pet: state.pet });
    },
    replaceState: (next: GameState, options?: ReplaceStateOptions): void => {
      const validated = loadState(next);
      if (options?.keepBehaviorRuntime === true) {
        state = validated;
        viewModel = project(state.pet, lastDecision, viewModel.updatedAt);
        return;
      }
      state = validated;
      resetBehavior();
    },
  });
}
