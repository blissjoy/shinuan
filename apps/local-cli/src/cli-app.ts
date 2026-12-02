/**
 * Windows 終端機互動養貓 CLI 指令直譯器（SHINUAN-S4-02；SPEC-04 設計 §3 第 2 點；PO 決策 S4-02 §1 決策 2、3）。
 *
 * - 所有遊戲規則一律經由 `@shinuan/game-core` `GameEngine`（11 種 `GameCommand` 與時間推進）與領養純函式；
 *   本檔只負責指令解析、虛擬時鐘位移（`advance <hours>`）、輸出整形與呼叫 `@shinuan/storage-json` 存檔。
 * - 與輸入來源無關（互動 REPL 與 `--script` 共用 `execute(line)`），便於自動化端對端測試。
 */
import {
  BREED_IDS,
  type BreedId,
  type Clock,
  type GameCommand,
  type GameState,
  type ValidatedGameConfig,
} from '@shinuan/contracts';
import {
  BehaviorEngineError,
  EconomyEngineError,
  GameEngineError,
  GameStateValidationError,
  GeneticsError,
  PersonalityEngineError,
  TimeEngineError,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  ensureAccountMeta,
  adoptNewPet,
  listShopItems,
  requestDailyLitter,
  type AdoptNewPetRequest,
  type GameEngine,
  type GameEngineResult,
} from '@shinuan/game-core';
import type { GameRepository } from '@shinuan/contracts';
import { describeEvents, describeLitter, describeOutcomes, describeShop, describeStatus } from './format';

const MS_PER_HOUR = 3_600_000;
/** `advance <hours>` 單次上限（僅 CLI 輸入邊界，非遊戲規則）。 */
export const CLI_MAX_ADVANCE_HOURS = 24 * 400;
/** `inspect <itemId> <sec>` 停留秒數上限（僅 CLI 輸入邊界）。 */
export const CLI_MAX_INSPECT_SECONDS = 600;
export const CLI_MAX_BUY_QUANTITY = 99;
export const CLI_DEFAULT_RNG_SEED = 'shinuan-local-cli';

export const CLI_HELP_LINES: readonly string[] = Object.freeze([
  '可用指令：',
  '  adopt breed <爸爸品種> <媽媽品種> <seed> <名字>      純品種領養（品種：' + BREED_IDS.join(' / ') + '）',
  '  adopt litter <爸爸 parentId> <媽媽 parentId> <litterSeed> [abandon]  請求一胎 3～5 隻並預覽',
  '  adopt pick <小貓序號> <名字>                       自目前一胎選領 1 隻',
  '  status                 顯示貓咪狀態與 PetViewModel',
  '  feed <itemId>          餵食（FeedPet）',
  '  water [itemId]         補水（DrinkWater，預設 free_fresh_water）',
  '  pet / play / poke      摸頭（PetCat）／玩耍（PlayWithPet）／戳（PokePet）',
  '  advance <hours>        虛擬時鐘快轉（可含小數）並推進時間',
  '  pause on|off           照護暫停（ToggleCarePause）',
  '  shop                   開啟商店（OpenShop）並列出上架商品',
  '  inspect <itemId> <sec> 查看商品詳情停留秒數（InspectProduct）',
  '  buy <itemId> [數量]    購買（BuyItem）',
  '  save                   手動存檔',
  '  quit                   離開（不自動存檔）',
]);

export interface CliAppOptions {
  readonly config: ValidatedGameConfig;
  /** 主機時鐘（ms）；`--script` 測試可注入固定值。 */
  readonly now: () => number;
  /** 本地時區偏移（分鐘，台北 UTC+8 = 480）。 */
  readonly timezoneOffsetMinutes: () => number;
  /** 存檔 Repository（`null` 表示停用存檔）。 */
  readonly repository: GameRepository | null;
  /** 啟動時已載入之存檔（無則 `null`）。 */
  readonly initialState: GameState | null;
  /** 行為仲裁亂數種子（預設固定值，確保 `--script` 可重現）。 */
  readonly rngSeed?: string;
}

export interface CliResult {
  readonly lines: readonly string[];
  readonly quit: boolean;
  /** 指令格式錯誤（非遊戲規則拒絕）。 */
  readonly error: boolean;
}

export interface CliApp {
  execute(line: string): Promise<CliResult>;
  /** 目前 GameEngine（尚未領養時為 `null`）。 */
  getEngine(): GameEngine | null;
  /** 目前虛擬時鐘（主機時鐘＋快轉位移）。 */
  nowMs(): number;
}

class CliUsageError extends Error {}

function usage(message: string): never {
  throw new CliUsageError(message);
}

function parseFiniteNumber(raw: string | undefined, label: string): number {
  const value = raw === undefined ? Number.NaN : Number(raw);
  if (!Number.isFinite(value)) usage(`${label} 必須為數字。`);
  return value;
}

export function createCliApp(options: CliAppOptions): CliApp {
  const { config, repository } = options;
  let offsetMs = 0;
  const nowMs = (): number => options.now() + offsetMs;
  const clock: Clock = { now: nowMs, getTimezoneOffsetMinutes: () => options.timezoneOffsetMinutes() };
  const rng = createSeededRandom(options.rngSeed ?? CLI_DEFAULT_RNG_SEED);
  let engine: GameEngine | null =
    options.initialState === null ? null : createGameEngine({ clock, rng, config, initialState: options.initialState });
  // 尚未領養時之帳戶／當日領養工作階段（R1 每日胎數與帳號名額；領養後併入 GameState）
  let preAdoption: {
    dailyLimits: GameState['dailyLimits'];
    activePendingLitter: NonNullable<GameState['activePendingLitter']> | null;
    accountMeta: NonNullable<GameState['accountMeta']>;
  } | null = null;
  const getPreAdoption = () => {
    if (preAdoption === null) {
      preAdoption = {
        dailyLimits: createInitialDailyLimits(nowMs(), clock.getTimezoneOffsetMinutes()),
        activePendingLitter: null,
        accountMeta: ensureAccountMeta({}),
      };
    }
    return preAdoption;
  };

  const requireEngine = (): GameEngine => {
    if (engine === null) usage('尚未領養貓咪，請先使用 adopt 指令。');
    return engine;
  };

  const dispatch = (command: GameCommand): string[] => {
    const result: GameEngineResult = requireEngine().dispatch(command);
    return [...describeOutcomes(result.outcomes), ...describeEvents(result.events), ...describeStatus(result.state, result.viewModel, clock)];
  };

  const handleAdopt = (args: readonly string[]): string[] => {
    const sub = args[0];
    const tz = clock.getTimezoneOffsetMinutes();
    if (sub === 'breed') {
      const [, father, mother, seed, name] = args;
      if (father === undefined || mother === undefined || seed === undefined || name === undefined) {
        usage('用法：adopt breed <爸爸品種> <媽媽品種> <seed> <名字>');
      }
      if (!(BREED_IDS as readonly string[]).includes(father) || !(BREED_IDS as readonly string[]).includes(mother)) {
        usage(`品種必須為 ${BREED_IDS.join(' / ')}。`);
      }
      return adopt({ mode: 'purebred', fatherBreed: father as BreedId, motherBreed: mother as BreedId, seed, name });
    }
    if (sub === 'litter') {
      const [, fatherParentId, motherParentId, litterSeed, flag] = args;
      if (fatherParentId === undefined || motherParentId === undefined || litterSeed === undefined) {
        usage('用法：adopt litter <爸爸 parentId> <媽媽 parentId> <litterSeed> [abandon]');
      }
      const abandonCurrentLitter = flag === 'abandon';
      if (engine !== null) {
        const requested = engine.requestLitter({ fatherParentId, motherParentId, litterSeed, abandonCurrentLitter });
        if (!requested.ok) return [`一胎請求遭拒：${requested.reason}`];
        return describeLitter(requested.litter, requested.reused);
      }
      const presets = config.presetParents;
      if (presets === undefined) return ['一胎請求遭拒：PRESET_PARENTS_UNAVAILABLE'];
      const father = presets.parents.find((p) => p.parentId === fatherParentId && p.gender === 'male');
      const mother = presets.parents.find((p) => p.parentId === motherParentId && p.gender === 'female');
      if (father === undefined || mother === undefined) return ['一胎請求遭拒：PRESET_PARENT_NOT_FOUND'];
      const requested = requestDailyLitter(config, getPreAdoption(), {
        father,
        mother,
        litterSeed,
        nowTimestamp: nowMs(),
        timezoneOffsetMinutes: tz,
        abandonCurrentLitter,
      });
      if (!requested.ok) return [`一胎請求遭拒：${requested.reason}`];
      preAdoption = { ...getPreAdoption(), dailyLimits: requested.state.dailyLimits, activePendingLitter: requested.litter };
      return describeLitter(requested.litter, requested.reused);
    }
    if (sub === 'pick') {
      const [, rawIndex, name] = args;
      if (rawIndex === undefined || name === undefined) usage('用法：adopt pick <小貓序號> <名字>');
      const index = parseFiniteNumber(rawIndex, '小貓序號');
      const litter = engine !== null ? (engine.getState().activePendingLitter ?? null) : getPreAdoption().activePendingLitter;
      if (litter === null) return ['領養遭拒：NO_PENDING_LITTER（請先 adopt litter）'];
      const kitten = litter.kittens.find((k) => k.kittenIndex === index);
      if (kitten === undefined) usage(`小貓序號必須為 0..${litter.kittens.length - 1}。`);
      return adopt({ mode: 'litter', kittenId: kitten.kittenId, name });
    }
    return usage('用法：adopt breed|litter|pick ...（輸入 help 查看說明）');
  };

  const adopt = (request: AdoptNewPetRequest): string[] => {
    if (engine !== null) {
      const adopted = engine.adoptNewPet(request);
      if (!adopted.ok) return [`領養遭拒：${adopted.reason}`];
      return ['領養成功！', ...describeStatus(engine.getState(), engine.getViewModel(), clock)];
    }
    const base = getPreAdoption();
    const adopted = adoptNewPet(config, base, request, nowMs());
    if (!adopted.ok) return [`領養遭拒：${adopted.reason}`];
    engine = createGameEngine({ clock, rng, config, initialState: adopted.state });
    preAdoption = null;
    return ['領養成功！', ...describeStatus(engine.getState(), engine.getViewModel(), clock)];
  };

  const run = async (line: string): Promise<{ lines: string[]; quit?: boolean }> => {
    const tokens = line.trim().split(/\s+/).filter((t) => t.length > 0);
    const [name, ...args] = tokens;
    if (name === undefined || name.startsWith('#')) return { lines: [] };
    switch (name.toLowerCase()) {
      case 'help':
        return { lines: [...CLI_HELP_LINES] };
      case 'adopt':
        return { lines: handleAdopt(args) };
      case 'status': {
        const current = requireEngine();
        return { lines: describeStatus(current.getState(), current.getViewModel(), clock) };
      }
      case 'feed': {
        const itemId = args[0];
        if (itemId === undefined) usage('用法：feed <itemId>');
        return { lines: dispatch({ type: 'FeedPet', timestamp: nowMs(), itemId }) };
      }
      case 'water': {
        const itemId = args[0];
        return {
          lines: dispatch(itemId === undefined ? { type: 'DrinkWater', timestamp: nowMs() } : { type: 'DrinkWater', timestamp: nowMs(), itemId }),
        };
      }
      case 'pet':
        return { lines: dispatch({ type: 'PetCat', timestamp: nowMs() }) };
      case 'play':
        return { lines: dispatch({ type: 'PlayWithPet', timestamp: nowMs() }) };
      case 'poke':
        return { lines: dispatch({ type: 'PokePet', timestamp: nowMs() }) };
      case 'advance': {
        const hours = parseFiniteNumber(args[0], 'hours');
        if (hours <= 0 || hours > CLI_MAX_ADVANCE_HOURS) usage(`hours 必須介於 0（不含）～${CLI_MAX_ADVANCE_HOURS}。`);
        const current = requireEngine();
        offsetMs += Math.round(hours * MS_PER_HOUR);
        const result = current.advanceToNow();
        return { lines: [...describeEvents(result.events), ...describeStatus(result.state, result.viewModel, clock)] };
      }
      case 'pause': {
        const mode = args[0];
        if (mode !== 'on' && mode !== 'off') usage('用法：pause on|off');
        return { lines: dispatch({ type: 'ToggleCarePause', timestamp: nowMs(), enabled: mode === 'on' }) };
      }
      case 'shop': {
        const lines = dispatch({ type: 'OpenShop', timestamp: nowMs() });
        return { lines: [...lines, ...describeShop(listShopItems(config.foodCatalog))] };
      }
      case 'inspect': {
        const [itemId, rawSec] = args;
        if (itemId === undefined) usage('用法：inspect <itemId> <sec>');
        const sec = parseFiniteNumber(rawSec, 'sec');
        if (sec < 0 || sec > CLI_MAX_INSPECT_SECONDS) usage(`sec 必須介於 0～${CLI_MAX_INSPECT_SECONDS}。`);
        return { lines: dispatch({ type: 'InspectProduct', timestamp: nowMs(), itemId, dwellMs: Math.round(sec * 1000) }) };
      }
      case 'buy': {
        const [itemId, rawQty] = args;
        if (itemId === undefined) usage('用法：buy <itemId> [數量]');
        if (rawQty === undefined) return { lines: dispatch({ type: 'BuyItem', timestamp: nowMs(), itemId }) };
        const quantity = parseFiniteNumber(rawQty, '數量');
        if (Math.abs(quantity) > CLI_MAX_BUY_QUANTITY) usage(`數量絕對值不得超過 ${CLI_MAX_BUY_QUANTITY}。`);
        return { lines: dispatch({ type: 'BuyItem', timestamp: nowMs(), itemId, quantity }) };
      }
      case 'save': {
        const current = requireEngine();
        if (repository === null) return { lines: ['存檔已停用（未設定存檔資料夾）。'] };
        await repository.save(current.getState());
        return { lines: ['已存檔。'] };
      }
      case 'quit':
      case 'exit':
        return { lines: ['再見！'], quit: true };
      default:
        return usage(`未知指令：${name}（輸入 help 查看說明）`);
    }
  };

  return {
    execute: async (line: string): Promise<CliResult> => {
      try {
        const out = await run(line);
        return { lines: out.lines, quit: out.quit === true, error: false };
      } catch (error) {
        if (error instanceof CliUsageError) return { lines: [`錯誤：${error.message}`], quit: false, error: true };
        if (
          error instanceof GameEngineError ||
          error instanceof GeneticsError ||
          error instanceof TimeEngineError ||
          error instanceof EconomyEngineError ||
          error instanceof BehaviorEngineError ||
          error instanceof PersonalityEngineError ||
          error instanceof GameStateValidationError
        ) {
          // game-core Fail-Closed 輸入檢核失敗：狀態未變更，回報錯誤碼
          return { lines: [`錯誤：${error.code} ${error.message}`], quit: false, error: true };
        }
        throw error;
      }
    },
    getEngine: () => engine,
    nowMs,
  };
}
