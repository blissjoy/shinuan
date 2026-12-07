/**
 * 本機 Sandbox HTTP 路由（S1-03 設計 §4.6；S1-04 設計 §5）。
 *
 * - `GET /`、`GET /api/status`、`GET /api/breeds`、`POST /api/genetics/roll`、`POST /api/genetics/simulate`
 * - S1-04：`GET /api/preset-parents`、`POST /api/pairing/preview`、`GET /api/litter/state`、
 *   `POST /api/litter/generate`、`POST /api/litter/adopt`、`POST /api/litter/reset`
 * - S2-01（Tab 2 基礎版）：`GET /api/care/state`、`POST /api/care/advance`、`POST /api/care/rollback`、`POST /api/care/reset`
 *   （需求衰退、日夜係數、跨日與時鐘回撥一律呼叫 game-core `advancePetStateTo`；本檔只維護 Sandbox 虛擬時鐘）
 * - S2-02（Tab 2 完整版）：`POST /api/care/fill`（測試用需求補滿＋game-core `evaluateRecoveryState` 即時重評）、
 *   `POST /api/care/pause`（game-core `toggleCarePause`）、`POST /api/care/drill`（一鍵演練 3 天未登入 → CRITICAL → 2h Boost → 滿血）
 * - S3-01（Tab 3 原生廣告商店與背包）：`GET /api/shop/state`（`?category=` 分類篩選）、`POST /api/shop/advance`、
 *   `POST /api/shop/rollback`、`POST /api/shop/jump-before-midnight`、`POST /api/shop/reset`、`POST /api/shop/check-in`、
 *   `POST /api/shop/open`、`POST /api/shop/inspect`、`POST /api/shop/buy`、`POST /api/shop/feed`、`POST /api/shop/drink`、
 *   `POST /api/shop/interact`（積分、上限、防重、跨日重置、購買與背包消耗一律呼叫 game-core EconomyEngine；
 *   Tab 3 獨立 `shopSession`，與 Tab 1／Tab 2 狀態完全隔離）
 * - S3-02（Tab 3 存檔驗證區塊）：`GET /api/save/state`、`POST /api/save/write`（手動存檔）、`POST /api/save/reload`
 *   （以全新 Repository 實例重新載入驗證）、`POST /api/save/simulate-corruption`（截斷 save.json 後自 save.bak 回退）；
 *   防損寫檔、驗證、遷移與回退一律呼叫 `@shinuan/storage-json` `JsonGameRepository`（未設定 `saveDirectory` 時回 503）；
 *   PR #61 Code Review 修正：CR-01 本程序首次手動存檔前先載入既有存檔，磁碟已有存檔（或無法安全判讀）且尚未
 *   「重新載入」連結時拒絕覆寫（409 `EXISTING_SAVE_NOT_LOADED`）；CR-02 所有 `/api/save/*` 磁碟操作於處理器層序列化，
 *   並由 `JsonGameRepository` 依存檔資料夾做程序內跨實例互斥
 * - S4-01（Tab 4 行為互動與冷卻驗證）：`GET /api/behavior/state`、`POST /api/behavior/advance`、`POST /api/behavior/jump`、
 *   `POST /api/behavior/poke`、`POST /api/behavior/landing`、`POST /api/behavior/interact`、`POST /api/behavior/needs`、
 *   `POST /api/behavior/reset`（6 級仲裁、10s POKE 滑窗、15s／60s 冷卻、30 日人格與 PetViewModel 一律呼叫 game-core；
 *   Tab 4 獨立 `behaviorSession`，與 Tab 1～3 狀態完全隔離）
 * - S4-02（PO 決策 S4-02 Q4-A）：Tab 2～4 之 11 種 `GameCommand`（餵食、喝水、摸頭、玩耍、戳、掉落、暫停、簽到、開店、探索、購買）
 *   與時間推進一律經由 game-core `GameEngine`（與 `apps/local-cli` 共驅同一引擎）；非 GameCommand 之測試／除錯工具
 *   （Tab 2 需求補滿、3 日救援演練、`traceSegments`、虛擬時鐘回撥示範、Tab 4 需求情境預設、Tab 1 遺傳模擬）保留直接呼叫 game-core 純函式
 * - S4-03（Tab 4 長時模擬趨勢曲線）：`GET /api/longsim/scenarios`、`POST /api/longsim/run`（一鍵執行 60 天 TC-09 情境
 *   A／B-1／B-2／B-3／C 與 365 天固定種子隨機玩家模擬；照護指令與時間推進一律經由 game-core `GameEngine`，
 *   回傳四大數值取樣序列供前端以純原生 SVG 繪製趨勢曲線）
 * - 所有基因生成、配對機率、R1 每日上限與帳號名額判定一律呼叫 `@shinuan/game-core`；本檔只做輸入驗證、轉發與計數彙整。
 * - 請求體上限 16 KB；非法輸入統一 HTTP 400 `{ ok: false, code, message }`；未知路徑 404；不支援之 Method 405。
 * - 請求欄位一律只讀 JSON 自身屬性，原型鏈繼承值視為缺漏（PR #53 Review B-01）。
 * - 本機邊界（PR #53 Review NB-01）：Host 須為 loopback（127.0.0.1／localhost／[::1]），否則 403 `INVALID_HOST`；
 *   POST 若帶 `Origin` 須與 `http://<Host>` 同源，否則 403 `FORBIDDEN_ORIGIN`；
 *   POST 之 `Content-Type` 須為 `application/json`（charset 若有須為 utf-8），否則 415 `UNSUPPORTED_MEDIA_TYPE`。
 * - 未預期錯誤固定回傳 500 `INTERNAL_ERROR` 與通用訊息，詳細內容僅寫入本機 server log（PR #53 Review NB-02）。
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  APPEARANCE_LAYER_NAMES,
  BREED_IDS,
  RARE_MUTATION_TRAITS,
  type AccountMeta,
  type AdoptionLitter,
  type AppearanceLayerName,
  type BreedId,
  type DailyLimits,
  type PetGender,
  type PresetParentCat,
  type PresetParentsConfig,
  type ValidatedGameConfig,
} from '@shinuan/contracts';
import {
  BehaviorEngineError,
  EconomyEngineError,
  GENETICS_VERSION,
  GameEngineError,
  GameStateValidationError,
  GeneticsEngine,
  GeneticsError,
  PRNG_ALGORITHM_VERSION,
  PersonalityEngineError,
  TimeEngineError,
  calculateAdoptionSlotPolicy,
  calculatePairingPreviewProbability,
  confirmLitterAdoption,
  createInitialDailyLimits,
  ensureAccountMeta,
  getDailyLitterStatus,
  requestDailyLitter,
  resolveCoatColorFamily,
  resolveCoatLength,
  resolveCoatPhenotype,
  resolveGeneticsSummaryTags,
  resolveNoseAndPawPadColors,
  type GeneticsGenerationResult,
} from '@shinuan/game-core';
import {
  CARE_FAST_FORWARD_MINUTES,
  CARE_ROLLBACK_DEFAULT_MINUTES,
  CARE_ROLLBACK_MAX_MINUTES,
  createCareSession,
  describeCareSession,
  fastForwardCare,
  fillCareNeeds,
  isCareClockBehind,
  rollbackCareClock,
  runCareRecoveryDrill,
  setCarePause,
  type CareFastForwardMinutes,
  type CareSession,
} from './care';
import { JsonGameRepository, SaveCorruptedError, SaveMigrationError, SaveWriteError, withSaveDirectoryLock } from '@shinuan/storage-json';
import { renderDashboardPage } from './page';
import {
  buildShopGameState,
  canonicalJson,
  describeSaveFiles,
  readTextIfExists,
  restoreShopSession,
  summarizeDiagnostics,
  summarizeState,
  truncateMainSaveFile,
} from './save-panel';
import {
  SHOP_FAST_FORWARD_MINUTES,
  SHOP_INTERACTION_KINDS,
  SHOP_ROLLBACK_DEFAULT_MINUTES,
  SHOP_ROLLBACK_MAX_MINUTES,
  createShopSession,
  describeShopSession,
  fastForwardShop,
  isFoodCategory,
  jumpShopToBeforeMidnight,
  rollbackShopClock,
  runShopCommand,
  shopCommands,
  type ShopFastForwardMinutes,
  type ShopInteractionKind,
  type ShopSession,
} from './shop';
import {
  BEHAVIOR_ADVANCE_MS,
  BEHAVIOR_FEED_ITEM_IDS,
  BEHAVIOR_INTERACTION_KINDS,
  BEHAVIOR_JUMP_TARGETS,
  BEHAVIOR_NEEDS_PRESETS,
  advanceBehavior,
  createBehaviorSession,
  describeBehaviorSession,
  interactBehavior,
  jumpBehavior,
  setBehaviorNeeds,
  stimulateBehavior,
  type BehaviorAdvanceMs,
  type BehaviorInteractionKind,
  type BehaviorJumpTarget,
  type BehaviorNeedsPreset,
  type BehaviorSession,
} from './behavior';
import { LONG_SIM_DEFINITIONS, LONG_SIM_SCENARIOS, runLongSimulation, type LongSimScenario } from './long-sim';
import { DEFAULT_STATUS } from './status';
import { summarizeSimulation } from './simulate';

/** 現行 Master PRD 版本（純品種遺傳規則與 TC-01／TC-02 自 v2.1.29 起零變更；PR #53 Review NB-03）。 */
export const PRD_VERSION = 'v2.1.31' as const;
export const INTERNAL_ERROR_MESSAGE = 'Internal server error.';
const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]']);
export const MAX_BODY_BYTES = 16 * 1024;
export const SIMULATE_DEFAULT_COUNT = 1000;
export const SIMULATE_MAX_COUNT = 5000;
export const SIMULATE_DEFAULT_SEED_PREFIX = 'seed_';
export const MAX_SEED_LENGTH = 256;
export const MAX_SEED_PREFIX_LENGTH = 64;
export const MAX_ADOPT_KITTEN_IDS = 5;
/** Tab 3 商品 ID 長度、商品詳情停留時間與購買數量之輸入上限（僅 Sandbox 輸入邊界，非遊戲規則）。 */
export const MAX_SHOP_ITEM_ID_LENGTH = 128;
export const MAX_SHOP_DWELL_MS = 600_000;
export const MAX_SHOP_BUY_QUANTITY = 99;

export type ConfigSource = 'content' | 'fallback';

export interface SandboxHandlerOptions {
  readonly config: ValidatedGameConfig;
  readonly configSource: ConfigSource;
  /** 產生預設盲盒種子用之時間來源（僅 Sandbox 使用；測試可注入固定值）。 */
  readonly now?: () => number;
  /** 未預期錯誤之本機 log 輸出（預設 console.error；測試可注入）。 */
  readonly logError?: (message: string, error: unknown) => void;
  /** 本地時區偏移（分鐘，台北 UTC+8 = 480；僅 Sandbox 使用；預設取主機時區，測試可注入）。 */
  readonly timezoneOffsetMinutes?: () => number;
  /** Tab 3 存檔驗證區塊之存檔資料夾（S3-02；未提供時存檔路由回 503 `SAVE_UNAVAILABLE`）。 */
  readonly saveDirectory?: string;
}

/** Sandbox 記憶體內之領養工作階段（對應存檔 dailyLimits／activePendingLitter／accountMeta）。 */
interface SandboxAdoptionSession {
  readonly dailyLimits: DailyLimits;
  readonly activePendingLitter: AdoptionLitter | null;
  readonly accountMeta: AccountMeta;
}

export type SandboxHandler = (req: IncomingMessage, res: ServerResponse) => void;

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  });
  res.end(text);
}

function sendError(res: ServerResponse, status: number, code: string, message: string, headers?: Record<string, string>): void {
  sendJson(res, status, { ok: false, code, message }, headers);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(new HttpError(400, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${MAX_BODY_BYTES} bytes.`));
        return;
      }
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    req.on('error', (error) => reject(error));
  });
}

/** 只讀取自身屬性；原型鏈繼承值一律視為缺漏（B-01）。 */
function ownField(body: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.hasOwn(body, key) ? body[key] : undefined;
}

/**
 * POST 之 Content-Type 須為 application/json；所有名稱為 charset 的參數（名稱去空白、不分大小寫）
 * 其值（去外側空白、僅頭尾成對時去外層雙引號且引號內不再 trim、不分大小寫）皆須為 utf-8／utf8；
 * 空值、單側引號、無 `=` 的 charset 參數皆視為不合法（NB-01、Issue #153）。其他名稱之參數不受限。
 */
function requireJsonContentType(req: IncomingMessage): void {
  const header = req.headers['content-type'];
  const [mediaType = '', ...params] = (header ?? '').split(';').map((part) => part.trim().toLowerCase());
  const charsetValues: string[] = [];
  for (const param of params) {
    const eq = param.indexOf('=');
    const name = (eq < 0 ? param : param.slice(0, eq)).trim();
    if (name !== 'charset') continue;
    let value = eq < 0 ? '' : param.slice(eq + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    charsetValues.push(value);
  }
  const charsetOk = charsetValues.every((v) => v === 'utf-8' || v === 'utf8');
  if (mediaType !== 'application/json' || !charsetOk) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json (UTF-8).');
  }
}

/** Host 須為 loopback 主機名稱（防 DNS rebinding；NB-01）。回傳正規化之 Host 值。 */
function requireLoopbackHost(req: IncomingMessage): string {
  const host = (req.headers.host ?? '').trim().toLowerCase();
  let hostname = '';
  try {
    hostname = new URL(`http://${host}`).hostname;
  } catch {
    hostname = '';
  }
  if (host === '' || !LOOPBACK_HOSTNAMES.has(hostname)) {
    throw new HttpError(403, 'INVALID_HOST', 'Sandbox only accepts loopback Host headers.');
  }
  return host;
}

/** POST 若帶 Origin，須與 http://<Host> 同源（拒絕跨站表單／fetch；NB-01）。 */
function requireSameOrigin(req: IncomingMessage, host: string): void {
  const origin = req.headers.origin;
  if (origin === undefined) return; // 非瀏覽器本機工具（curl／測試）不帶 Origin
  if (origin.trim().toLowerCase() !== `http://${host}`) {
    throw new HttpError(403, 'FORBIDDEN_ORIGIN', 'Cross-origin requests are not allowed.');
  }
}

async function readJsonObject(req: IncomingMessage): Promise<Readonly<Record<string, unknown>>> {
  const text = await readBody(req);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body must be valid JSON.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.');
  }
  const snapshot = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(parsed)) snapshot[key] = (parsed as Record<string, unknown>)[key];
  return snapshot;
}

function optionalBoolean(value: unknown, field: string): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') throw new HttpError(400, 'INVALID_FIELD', `${field} must be a boolean.`);
  return value;
}

function requireBreed(value: unknown, field: string): BreedId {
  if (typeof value !== 'string' || !(BREED_IDS as readonly string[]).includes(value)) {
    throw new HttpError(400, 'INVALID_BREED', `${field} must be one of ${BREED_IDS.join(', ')}.`);
  }
  return value as BreedId;
}

/** 單貓顯示標註（純比對既有結果欄位，不含遺傳規則）。 */
function annotate(result: GeneticsGenerationResult): {
  readonly rareLayers: readonly AppearanceLayerName[];
  readonly correctedLayers: readonly AppearanceLayerName[];
} {
  const rareMap = RARE_MUTATION_TRAITS as Readonly<Partial<Record<AppearanceLayerName, string>>>;
  const appearance = result.genetics.appearance;
  return {
    rareLayers: APPEARANCE_LAYER_NAMES.filter((layer) => rareMap[layer] === appearance[layer]),
    correctedLayers: APPEARANCE_LAYER_NAMES.filter((layer) => result.trace.rawLayers[layer] !== appearance[layer]),
  };
}

export function createSandboxHandler(options: SandboxHandlerOptions): SandboxHandler {
  const { config, configSource } = options;
  const now = options.now ?? (() => Date.now());
  const timezoneOffsetMinutes = options.timezoneOffsetMinutes ?? (() => -new Date().getTimezoneOffset());
  const logError = options.logError ?? ((message: string, error: unknown) => console.error(message, error));
  const engine = new GeneticsEngine(config);
  let seedSequence = 0;
  let litterSeedSequence = 0;
  // 延遲初始化：首次呼叫領養路由時才讀取注入時鐘
  let session: SandboxAdoptionSession | null = null;
  // S2-01 Tab 2：延遲初始化之照護工作階段（首次呼叫照護路由時才讀取注入時鐘）
  let careSession: CareSession | null = null;
  const getCareSession = (): CareSession => {
    if (careSession === null) careSession = createCareSession(config, now(), timezoneOffsetMinutes());
    return careSession;
  };
  const careBody = (current: CareSession) => describeCareSession(current, timezoneOffsetMinutes());
  // S3-01 Tab 3：延遲初始化之商店工作階段（獨立虛擬時鐘、開局 200 積分；與 Tab 1／Tab 2 完全隔離）
  let shopSession: ShopSession | null = null;
  const getShopSession = (): ShopSession => {
    if (shopSession === null) shopSession = createShopSession(config, now(), timezoneOffsetMinutes());
    return shopSession;
  };
  const shopBody = (current: ShopSession) => ({ ok: true, ...describeShopSession(current, config, timezoneOffsetMinutes()) });
  // S4-01 Tab 4：延遲初始化之行為工作階段（獨立虛擬時鐘、固定種子亂數與執行期仲裁狀態；與 Tab 1～3 完全隔離）
  let behaviorSession: BehaviorSession | null = null;
  const getBehaviorSession = (): BehaviorSession => {
    if (behaviorSession === null) behaviorSession = createBehaviorSession(config, now(), timezoneOffsetMinutes());
    return behaviorSession;
  };
  const behaviorBody = (current: BehaviorSession) => ({ ok: true, ...describeBehaviorSession(current, config, timezoneOffsetMinutes()) });
  /** Tab 4 指令共用流程：讀取 JSON → 驗證輸入 → 呼叫 game-core（經 behavior.ts）→ 回傳最新工作階段。 */
  const runBehavior = async (
    req: IncomingMessage,
    res: ServerResponse,
    step: (body: Readonly<Record<string, unknown>>, current: BehaviorSession) => BehaviorSession,
  ): Promise<void> => {
    const body = await readJsonObject(req);
    const next = step(body, getBehaviorSession());
    behaviorSession = next;
    sendJson(res, 200, behaviorBody(next));
  };
  // S3-02 Tab 3 存檔驗證：帳戶層隨存檔沿用；記錄最後一次手動存檔內容供重載比對
  const saveDirectory = options.saveDirectory;
  let saveAccountMeta: AccountMeta | null = null;
  let lastSavedCanonical: string | null = null;
  // CR-01：本程序之 Tab 3 工作階段是否已與磁碟存檔連結（成功重新載入或成功手動存檔後為 true）
  let saveLinked = false;
  // CR-02：所有 /api/save/* 複合磁碟操作（探測＋寫入＋讀回、截斷＋重載）於處理器層依序執行
  let saveQueue: Promise<void> = Promise.resolve();
  const serializeSave = (task: () => Promise<void>): Promise<void> => {
    const run = saveQueue.then(task);
    saveQueue = run.catch(() => undefined);
    return run;
  };
  const requireSaveRepository = (): JsonGameRepository => {
    if (saveDirectory === undefined || saveDirectory.length === 0) {
      throw new HttpError(503, 'SAVE_UNAVAILABLE', 'Sandbox save directory is not configured.');
    }
    // 每次操作建立全新 Repository 實例，模擬關閉後重新開啟（不共用記憶體快取）
    return new JsonGameRepository({ directory: saveDirectory });
  };
  const saveFilesBody = async (repository: JsonGameRepository) => ({
    directory: repository.directory,
    files: await describeSaveFiles(repository),
  });
  /** 以全新 Repository 讀檔並還原 Tab 3 工作階段（回傳診斷與是否與最後一次手動存檔一致）。 */
  const reloadFromDisk = async (res: ServerResponse, extra: Record<string, unknown> = {}): Promise<void> => {
    const repository = requireSaveRepository();
    const result = await repository.loadWithDiagnostics();
    if (result.state === null) {
      sendJson(res, 409, { ok: false, code: 'NO_SAVE_FOUND', message: 'No save.json or save.bak exists yet.', ...(await saveFilesBody(repository)) });
      return;
    }
    const restored = restoreShopSession(result.state, config, timezoneOffsetMinutes());
    shopSession = restored;
    saveAccountMeta = result.state.accountMeta ?? null;
    saveLinked = true;
    sendJson(res, 200, {
      ok: true,
      ...extra,
      diagnostics: summarizeDiagnostics(result),
      loaded: summarizeState(result.state),
      matchesLastSave: lastSavedCanonical === null ? null : canonicalJson(result.state) === lastSavedCanonical,
      ...(await saveFilesBody(repository)),
      shop: shopBody(restored),
    });
  };
  const requireShopItemId = (value: unknown, field: string): string => {
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_SHOP_ITEM_ID_LENGTH) {
      throw new HttpError(400, 'INVALID_ITEM_ID', `${field} must be a non-empty string of at most ${MAX_SHOP_ITEM_ID_LENGTH} characters.`);
    }
    return value;
  };
  /** Tab 3 指令共用流程：讀取 JSON → 組裝指令 → 呼叫 game-core（經 shop.ts）→ 回傳最新工作階段。 */
  const runShop = async (
    req: IncomingMessage,
    res: ServerResponse,
    build: (body: Readonly<Record<string, unknown>>, clockMs: number) => Parameters<typeof runShopCommand>[2],
  ): Promise<void> => {
    const body = await readJsonObject(req);
    const current = getShopSession();
    const next = runShopCommand(current, config, build(body, current.clockMs), timezoneOffsetMinutes());
    shopSession = next;
    sendJson(res, 200, shopBody(next));
  };

  const requirePresetParents = (): PresetParentsConfig => {
    const presets = config.presetParents;
    if (presets === undefined) {
      throw new HttpError(503, 'PRESET_PARENTS_UNAVAILABLE', 'preset-parents.v1.json is not loaded.');
    }
    return presets;
  };

  const requireParent = (value: unknown, field: string, gender: PetGender): PresetParentCat => {
    const presets = requirePresetParents();
    if (typeof value !== 'string' || value.length === 0) {
      throw new HttpError(400, 'INVALID_PARENT_ID', `${field} must be a non-empty string.`);
    }
    const parent = presets.parents.find((p) => p.parentId === value);
    if (parent === undefined) throw new HttpError(400, 'INVALID_PARENT_ID', `${field} does not match any preset parent.`);
    if (parent.gender !== gender) throw new HttpError(400, 'INVALID_PARENT_GENDER', `${field} must reference a ${gender} parent.`);
    return parent;
  };

  const getSession = (): SandboxAdoptionSession => {
    if (session === null) {
      session = {
        dailyLimits: createInitialDailyLimits(now(), timezoneOffsetMinutes()),
        activePendingLitter: null,
        accountMeta: ensureAccountMeta({}),
      };
    }
    return session;
  };

  const sessionBody = (current: SandboxAdoptionSession) => ({
    dailyLitter: getDailyLitterStatus(current, now(), timezoneOffsetMinutes()),
    activePendingLitter: current.activePendingLitter,
    accountMeta: current.accountMeta,
    slotPolicy: calculateAdoptionSlotPolicy(current.accountMeta),
  });

  /** 父母顯示資料：外觀圖層取自設定檔，毛色／鼻頭／肉球／標籤全部由 game-core 自基因型推導。 */
  const describeParent = (parent: PresetParentCat) => {
    const phenotype = resolveCoatPhenotype(parent.coatGenotype);
    const breed = config.breeds.breeds.find((b) => b.id === parent.breedId);
    return {
      parentId: parent.parentId,
      name: parent.name,
      breedId: parent.breedId,
      breedDisplayName: breed?.displayName ?? parent.breedId,
      gender: parent.gender,
      sourceType: parent.sourceType,
      portraitAssetId: parent.portraitAssetId ?? null,
      appearanceLayers: parent.appearanceLayers,
      coatGenotype: parent.coatGenotype,
      coatLength: resolveCoatLength(parent.coatGenotype),
      coatColorKey: phenotype.coatColorKey,
      coatColorFamily: resolveCoatColorFamily(parent.coatGenotype),
      phenotypeCoatPattern: phenotype.coatPattern,
      colors: { primaryHex: phenotype.primaryHex, secondaryHex: phenotype.secondaryHex },
      ...resolveNoseAndPawPadColors(parent.coatGenotype),
      geneticsSummaryTags: resolveGeneticsSummaryTags(parent.coatGenotype),
    };
  };

  const versions = {
    prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
    geneticsVersion: GENETICS_VERSION,
    rulesVersion: config.breeds.version,
  };

  const statusBody = () => ({
    ok: true,
    name: DEFAULT_STATUS.name,
    phase: 'Phase A / S2-01',
    healthy: true,
    configSource,
    prdVersion: PRD_VERSION,
    versions,
    breedCount: config.breeds.breeds.length,
    foodCount: config.foodCatalog.items.length,
    presetParentCount: config.presetParents?.parents.length ?? 0,
  });

  const routes: Record<string, { readonly method: 'GET' | 'POST'; readonly handle: (req: IncomingMessage, res: ServerResponse) => Promise<void> }> = {
    '/': {
      method: 'GET',
      handle: async (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(renderDashboardPage({ configSource, prdVersion: PRD_VERSION, versions, breedCount: config.breeds.breeds.length }));
      },
    },
    '/api/status': {
      method: 'GET',
      handle: async (_req, res) => sendJson(res, 200, statusBody()),
    },
    '/api/breeds': {
      method: 'GET',
      handle: async (_req, res) => sendJson(res, 200, { ok: true, version: config.breeds.version, breeds: config.breeds.breeds }),
    },
    '/api/genetics/roll': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const fatherBreed = requireBreed(ownField(body, 'fatherBreed'), 'fatherBreed');
        const motherBreed = requireBreed(ownField(body, 'motherBreed'), 'motherBreed');
        const rawSeed = ownField(body, 'seed');
        let seed: string;
        let seedGenerated = false;
        if (rawSeed === undefined || rawSeed === null || (typeof rawSeed === 'string' && rawSeed.trim() === '')) {
          seedSequence += 1;
          seed = `blindbox-${now()}-${seedSequence}`;
          seedGenerated = true;
        } else if (typeof rawSeed === 'string' && rawSeed.length <= MAX_SEED_LENGTH) {
          seed = rawSeed;
        } else {
          throw new HttpError(400, 'INVALID_SEED', `seed must be a string of at most ${MAX_SEED_LENGTH} characters.`);
        }
        const result = engine.generate({ fatherBreed, motherBreed, seed });
        sendJson(res, 200, { ok: true, seedGenerated, ...result, annotations: annotate(result) });
      },
    },
    '/api/genetics/simulate': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const fatherBreed = requireBreed(ownField(body, 'fatherBreed'), 'fatherBreed');
        const motherBreed = requireBreed(ownField(body, 'motherBreed'), 'motherBreed');
        const rawCount = ownField(body, 'count');
        const count = rawCount === undefined ? SIMULATE_DEFAULT_COUNT : rawCount;
        if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > SIMULATE_MAX_COUNT) {
          throw new HttpError(400, 'INVALID_COUNT', `count must be an integer in 1..${SIMULATE_MAX_COUNT}.`);
        }
        const rawPrefix = ownField(body, 'seedPrefix');
        const seedPrefix = rawPrefix === undefined ? SIMULATE_DEFAULT_SEED_PREFIX : rawPrefix;
        if (typeof seedPrefix !== 'string' || seedPrefix.length > MAX_SEED_PREFIX_LENGTH) {
          throw new HttpError(
            400,
            'INVALID_SEED_PREFIX',
            `seedPrefix must be a string of at most ${MAX_SEED_PREFIX_LENGTH} characters.`,
          );
        }
        const seeds = Array.from({ length: count }, (_, i) => `${seedPrefix}${String(i + 1).padStart(4, '0')}`);
        const results = seeds.map((seed) => engine.generate({ fatherBreed, motherBreed, seed }));
        const summary = summarizeSimulation(results, {
          fatherBreed,
          motherBreed,
          seedPrefix,
          seeds,
          compatibility: config.appearanceCompatibility,
        });
        sendJson(res, 200, { ok: true, ...summary });
      },
    },
    '/api/preset-parents': {
      method: 'GET',
      handle: async (_req, res) => {
        const presets = requirePresetParents();
        sendJson(res, 200, { ok: true, version: presets.version, parents: presets.parents.map(describeParent) });
      },
    },
    '/api/pairing/preview': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const father = requireParent(ownField(body, 'fatherParentId'), 'fatherParentId', 'male');
        const mother = requireParent(ownField(body, 'motherParentId'), 'motherParentId', 'female');
        sendJson(res, 200, {
          ok: true,
          fatherParentId: father.parentId,
          motherParentId: mother.parentId,
          fatherFamily: resolveCoatColorFamily(father.coatGenotype),
          motherFamily: resolveCoatColorFamily(mother.coatGenotype),
          probability: calculatePairingPreviewProbability(father, mother),
        });
      },
    },
    '/api/litter/state': {
      method: 'GET',
      handle: async (_req, res) => {
        requirePresetParents();
        sendJson(res, 200, { ok: true, ...sessionBody(getSession()) });
      },
    },
    '/api/litter/generate': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const father = requireParent(ownField(body, 'fatherParentId'), 'fatherParentId', 'male');
        const mother = requireParent(ownField(body, 'motherParentId'), 'motherParentId', 'female');
        const abandonCurrentLitter = optionalBoolean(ownField(body, 'abandonCurrentLitter'), 'abandonCurrentLitter');
        const unlimited = optionalBoolean(ownField(body, 'unlimited'), 'unlimited');
        const rawSeed = ownField(body, 'litterSeed');
        let litterSeed: string;
        if (rawSeed === undefined || rawSeed === null || (typeof rawSeed === 'string' && rawSeed.trim() === '')) {
          litterSeed = `litter-${now()}-${litterSeedSequence + 1}`;
        } else if (typeof rawSeed === 'string' && rawSeed.length <= MAX_SEED_LENGTH) {
          litterSeed = rawSeed;
        } else {
          throw new HttpError(400, 'INVALID_SEED', `litterSeed must be a string of at most ${MAX_SEED_LENGTH} characters.`);
        }
        const current = getSession();
        // 測試無上限開關（僅 Sandbox）：繁育前將記憶體內當日胎數歸零，其餘規則仍完全由 game-core 判定
        const input: SandboxAdoptionSession = unlimited
          ? { ...current, dailyLimits: { ...current.dailyLimits, littersGeneratedToday: 0 } }
          : current;
        const result = requestDailyLitter(config, input, {
          father,
          mother,
          litterSeed,
          nowTimestamp: now(),
          timezoneOffsetMinutes: timezoneOffsetMinutes(),
          abandonCurrentLitter,
        });
        if (!result.ok) {
          sendJson(res, 409, { ok: false, code: result.reason, message: `Litter request rejected: ${result.reason}.`, ...sessionBody(current) });
          return;
        }
        if (rawSeed === undefined || rawSeed === null || (typeof rawSeed === 'string' && rawSeed.trim() === '')) {
          litterSeedSequence += 1;
        }
        session = result.state;
        sendJson(res, 200, { ok: true, reused: result.reused, litter: result.litter, ...sessionBody(result.state) });
      },
    },
    '/api/litter/adopt': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const presets = requirePresetParents();
        const rawIds = ownField(body, 'kittenIds');
        if (
          !Array.isArray(rawIds) ||
          rawIds.length === 0 ||
          rawIds.length > MAX_ADOPT_KITTEN_IDS ||
          !rawIds.every((id) => typeof id === 'string' && id.length > 0 && id.length <= MAX_SEED_LENGTH + 16)
        ) {
          throw new HttpError(400, 'INVALID_KITTEN_IDS', `kittenIds must be 1..${MAX_ADOPT_KITTEN_IDS} non-empty strings.`);
        }
        const current = getSession();
        const result = confirmLitterAdoption(config, current, { kittenIds: rawIds as string[], presetParents: presets.parents });
        if (!result.ok) {
          sendJson(res, 409, { ok: false, code: result.reason, message: `Adoption rejected: ${result.reason}.`, ...sessionBody(current) });
          return;
        }
        const next: SandboxAdoptionSession = {
          dailyLimits: result.state.dailyLimits,
          activePendingLitter: null,
          accountMeta: result.state.accountMeta ?? current.accountMeta,
        };
        session = next;
        sendJson(res, 200, {
          ok: true,
          adoptedKittens: result.adoptedKittens,
          unadoptedSiblingCount: result.unadoptedSiblingCount,
          ...sessionBody(next),
        });
      },
    },
    '/api/litter/reset': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        requirePresetParents();
        session = null;
        sendJson(res, 200, { ok: true, ...sessionBody(getSession()) });
      },
    },
    '/api/care/state': {
      method: 'GET',
      handle: async (_req, res) => sendJson(res, 200, { ok: true, ...careBody(getCareSession()) }),
    },
    '/api/care/advance': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const minutes = ownField(body, 'minutes');
        if (typeof minutes !== 'number' || !(CARE_FAST_FORWARD_MINUTES as readonly number[]).includes(minutes)) {
          throw new HttpError(400, 'INVALID_MINUTES', `minutes must be one of ${CARE_FAST_FORWARD_MINUTES.join(', ')}.`);
        }
        const next = fastForwardCare(getCareSession(), minutes as CareFastForwardMinutes, timezoneOffsetMinutes());
        careSession = next;
        sendJson(res, 200, { ok: true, ...careBody(next) });
      },
    },
    '/api/care/rollback': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const raw = ownField(body, 'minutes');
        const minutes = raw === undefined ? CARE_ROLLBACK_DEFAULT_MINUTES : raw;
        if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > CARE_ROLLBACK_MAX_MINUTES) {
          throw new HttpError(400, 'INVALID_MINUTES', `minutes must be an integer in 1..${CARE_ROLLBACK_MAX_MINUTES}.`);
        }
        const next = rollbackCareClock(getCareSession(), minutes, timezoneOffsetMinutes());
        careSession = next;
        sendJson(res, 200, { ok: true, ...careBody(next) });
      },
    },
    '/api/care/reset': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const needs: { hunger?: number; hydration?: number; mood?: number } = {};
        for (const key of ['hunger', 'hydration', 'mood'] as const) {
          const value = ownField(body, key);
          if (value === undefined) continue;
          if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
            throw new HttpError(400, 'INVALID_NEED', `${key} must be a finite number within 0..100.`);
          }
          needs[key] = value;
        }
        const next = createCareSession(config, now(), timezoneOffsetMinutes(), needs);
        careSession = next;
        sendJson(res, 200, { ok: true, ...careBody(next) });
      },
    },
    '/api/care/fill': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        const current = getCareSession();
        if (isCareClockBehind(current)) {
          throw new HttpError(409, 'CLOCK_BEHIND', 'Virtual clock is behind lastSimulatedAt; fast-forward before caring.');
        }
        const next = fillCareNeeds(current, timezoneOffsetMinutes());
        careSession = next;
        sendJson(res, 200, { ok: true, ...careBody(next) });
      },
    },
    '/api/care/pause': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const enabled = ownField(body, 'enabled');
        if (typeof enabled !== 'boolean') {
          throw new HttpError(400, 'INVALID_FIELD', 'enabled must be a boolean.');
        }
        const next = setCarePause(getCareSession(), enabled);
        careSession = next;
        sendJson(res, 200, { ok: true, ...careBody(next) });
      },
    },
    '/api/care/drill': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        const tz = timezoneOffsetMinutes();
        const drill = runCareRecoveryDrill(config, now(), tz);
        careSession = drill.session;
        sendJson(res, 200, {
          ok: true,
          ...careBody(drill.session),
          drill: { stages: drill.stages, careRounds: drill.careRounds, reachedFullRecovery: drill.reachedFullRecovery },
        });
      },
    },
    '/api/shop/state': {
      method: 'GET',
      handle: async (req, res) => {
        const raw = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('category');
        if (raw !== null && raw !== '' && !isFoodCategory(raw)) {
          throw new HttpError(400, 'INVALID_CATEGORY', 'category must be one of water, kibble, wet_food, treat.');
        }
        const category = raw !== null && isFoodCategory(raw) ? raw : undefined;
        sendJson(res, 200, { ok: true, ...describeShopSession(getShopSession(), config, timezoneOffsetMinutes(), category) });
      },
    },
    '/api/shop/advance': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const minutes = ownField(body, 'minutes');
        if (typeof minutes !== 'number' || !(SHOP_FAST_FORWARD_MINUTES as readonly number[]).includes(minutes)) {
          throw new HttpError(400, 'INVALID_MINUTES', `minutes must be one of ${SHOP_FAST_FORWARD_MINUTES.join(', ')}.`);
        }
        const next = fastForwardShop(getShopSession(), minutes as ShopFastForwardMinutes, timezoneOffsetMinutes());
        shopSession = next;
        sendJson(res, 200, shopBody(next));
      },
    },
    '/api/shop/rollback': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const raw = ownField(body, 'minutes');
        const minutes = raw === undefined ? SHOP_ROLLBACK_DEFAULT_MINUTES : raw;
        if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > SHOP_ROLLBACK_MAX_MINUTES) {
          throw new HttpError(400, 'INVALID_MINUTES', `minutes must be an integer in 1..${SHOP_ROLLBACK_MAX_MINUTES}.`);
        }
        const next = rollbackShopClock(getShopSession(), minutes, timezoneOffsetMinutes());
        shopSession = next;
        sendJson(res, 200, shopBody(next));
      },
    },
    '/api/shop/jump-before-midnight': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        const next = jumpShopToBeforeMidnight(getShopSession(), timezoneOffsetMinutes());
        shopSession = next;
        sendJson(res, 200, shopBody(next));
      },
    },
    '/api/shop/reset': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        const next = createShopSession(config, now(), timezoneOffsetMinutes());
        shopSession = next;
        sendJson(res, 200, shopBody(next));
      },
    },
    '/api/shop/check-in': {
      method: 'POST',
      handle: async (req, res) => runShop(req, res, (_body, clockMs) => shopCommands.checkIn(clockMs)),
    },
    '/api/shop/open': {
      method: 'POST',
      handle: async (req, res) => runShop(req, res, (_body, clockMs) => shopCommands.openShop(clockMs)),
    },
    '/api/shop/inspect': {
      method: 'POST',
      handle: async (req, res) =>
        runShop(req, res, (body, clockMs) => {
          const itemId = requireShopItemId(ownField(body, 'itemId'), 'itemId');
          const dwellMs = ownField(body, 'dwellMs');
          if (typeof dwellMs !== 'number' || !Number.isFinite(dwellMs) || dwellMs < 0 || dwellMs > MAX_SHOP_DWELL_MS) {
            throw new HttpError(400, 'INVALID_DWELL_MS', `dwellMs must be a finite number within 0..${MAX_SHOP_DWELL_MS}.`);
          }
          return shopCommands.inspect(clockMs, itemId, dwellMs);
        }),
    },
    '/api/shop/buy': {
      method: 'POST',
      handle: async (req, res) =>
        runShop(req, res, (body, clockMs) => {
          const itemId = requireShopItemId(ownField(body, 'itemId'), 'itemId');
          const quantity = ownField(body, 'quantity');
          if (quantity !== undefined && (typeof quantity !== 'number' || Math.abs(quantity) > MAX_SHOP_BUY_QUANTITY)) {
            throw new HttpError(400, 'INVALID_QUANTITY', `quantity must be a number within ±${MAX_SHOP_BUY_QUANTITY} when provided.`);
          }
          return shopCommands.buy(clockMs, itemId, quantity);
        }),
    },
    '/api/shop/feed': {
      method: 'POST',
      handle: async (req, res) =>
        runShop(req, res, (body, clockMs) => shopCommands.feed(clockMs, requireShopItemId(ownField(body, 'itemId'), 'itemId'))),
    },
    '/api/shop/drink': {
      method: 'POST',
      handle: async (req, res) =>
        runShop(req, res, (body, clockMs) => {
          const raw = ownField(body, 'itemId');
          return shopCommands.drink(clockMs, raw === undefined ? undefined : requireShopItemId(raw, 'itemId'));
        }),
    },
    '/api/shop/interact': {
      method: 'POST',
      handle: async (req, res) =>
        runShop(req, res, (body, clockMs) => {
          const kind = ownField(body, 'kind');
          if (typeof kind !== 'string' || !(SHOP_INTERACTION_KINDS as readonly string[]).includes(kind)) {
            throw new HttpError(400, 'INVALID_FIELD', `kind must be one of ${SHOP_INTERACTION_KINDS.join(', ')}.`);
          }
          return shopCommands.interact(clockMs, kind as ShopInteractionKind);
        }),
    },
    '/api/behavior/state': {
      method: 'GET',
      handle: async (_req, res) => sendJson(res, 200, behaviorBody(getBehaviorSession())),
    },
    '/api/behavior/advance': {
      method: 'POST',
      handle: async (req, res) =>
        runBehavior(req, res, (body, current) => {
          const ms = ownField(body, 'ms');
          if (typeof ms !== 'number' || !(BEHAVIOR_ADVANCE_MS as readonly number[]).includes(ms)) {
            throw new HttpError(400, 'INVALID_MS', `ms must be one of ${BEHAVIOR_ADVANCE_MS.join(', ')}.`);
          }
          return advanceBehavior(current, config, ms as BehaviorAdvanceMs, timezoneOffsetMinutes());
        }),
    },
    '/api/behavior/jump': {
      method: 'POST',
      handle: async (req, res) =>
        runBehavior(req, res, (body, current) => {
          const to = ownField(body, 'to');
          if (typeof to !== 'string' || !(BEHAVIOR_JUMP_TARGETS as readonly string[]).includes(to)) {
            throw new HttpError(400, 'INVALID_FIELD', `to must be one of ${BEHAVIOR_JUMP_TARGETS.join(', ')}.`);
          }
          return jumpBehavior(current, config, to as BehaviorJumpTarget, timezoneOffsetMinutes());
        }),
    },
    '/api/behavior/poke': {
      method: 'POST',
      handle: async (req, res) =>
        runBehavior(req, res, (_body, current) => stimulateBehavior(current, config, { type: 'PokePet' }, timezoneOffsetMinutes())),
    },
    '/api/behavior/landing': {
      method: 'POST',
      handle: async (req, res) =>
        runBehavior(req, res, (body, current) => {
          const ratio = ownField(body, 'dropHeightRatio');
          if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio < 0 || ratio > 1) {
            throw new HttpError(400, 'INVALID_DROP_HEIGHT_RATIO', 'dropHeightRatio must be a finite number within 0..1.');
          }
          return stimulateBehavior(current, config, { type: 'TriggerLanding', dropHeightRatio: ratio }, timezoneOffsetMinutes());
        }),
    },
    '/api/behavior/interact': {
      method: 'POST',
      handle: async (req, res) =>
        runBehavior(req, res, (body, current) => {
          const kind = ownField(body, 'kind');
          if (typeof kind !== 'string' || !(BEHAVIOR_INTERACTION_KINDS as readonly string[]).includes(kind)) {
            throw new HttpError(400, 'INVALID_FIELD', `kind must be one of ${BEHAVIOR_INTERACTION_KINDS.join(', ')}.`);
          }
          const rawItemId = ownField(body, 'itemId');
          let itemId: string | undefined;
          if (rawItemId !== undefined) {
            if (kind !== 'feed' || typeof rawItemId !== 'string' || !(BEHAVIOR_FEED_ITEM_IDS as readonly string[]).includes(rawItemId)) {
              throw new HttpError(
                400,
                'INVALID_ITEM_ID',
                `itemId is only allowed for feed and must be one of ${BEHAVIOR_FEED_ITEM_IDS.join(', ')}.`,
              );
            }
            itemId = rawItemId;
          }
          return interactBehavior(current, config, kind as BehaviorInteractionKind, itemId, timezoneOffsetMinutes());
        }),
    },
    '/api/behavior/needs': {
      method: 'POST',
      handle: async (req, res) =>
        runBehavior(req, res, (body, current) => {
          const preset = ownField(body, 'preset');
          if (typeof preset !== 'string' || !(BEHAVIOR_NEEDS_PRESETS as readonly string[]).includes(preset)) {
            throw new HttpError(400, 'INVALID_FIELD', `preset must be one of ${BEHAVIOR_NEEDS_PRESETS.join(', ')}.`);
          }
          return setBehaviorNeeds(current, config, preset as BehaviorNeedsPreset, timezoneOffsetMinutes());
        }),
    },
    '/api/behavior/reset': {
      method: 'POST',
      handle: async (req, res) => runBehavior(req, res, () => createBehaviorSession(config, now(), timezoneOffsetMinutes())),
    },
    '/api/longsim/scenarios': {
      method: 'GET',
      handle: async (_req, res) =>
        sendJson(res, 200, {
          ok: true,
          scenarios: LONG_SIM_SCENARIOS.map((id) => ({
            id,
            title: LONG_SIM_DEFINITIONS[id].title,
            description: LONG_SIM_DEFINITIONS[id].description,
            days: LONG_SIM_DEFINITIONS[id].days,
          })),
        }),
    },
    '/api/longsim/run': {
      method: 'POST',
      handle: async (req, res) => {
        const body = await readJsonObject(req);
        const scenario = ownField(body, 'scenario');
        if (typeof scenario !== 'string' || !(LONG_SIM_SCENARIOS as readonly string[]).includes(scenario)) {
          throw new HttpError(400, 'INVALID_SCENARIO', `scenario must be one of ${LONG_SIM_SCENARIOS.join(', ')}.`);
        }
        sendJson(res, 200, { ok: true, ...runLongSimulation(config, scenario as LongSimScenario, timezoneOffsetMinutes()) });
      },
    },
    '/api/save/state': {
      method: 'GET',
      handle: async (_req, res) => {
        if (saveDirectory === undefined || saveDirectory.length === 0) {
          sendJson(res, 200, { ok: true, available: false, hasManualSave: false });
          return;
        }
        const repository = requireSaveRepository();
        await serializeSave(async () => {
          sendJson(res, 200, {
            ok: true,
            available: true,
            hasManualSave: lastSavedCanonical !== null,
            sessionLinkedToSave: saveLinked,
            ...(await saveFilesBody(repository)),
          });
        });
      },
    },
    '/api/save/write': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        const repository = requireSaveRepository();
        await serializeSave(async () => {
          const state = buildShopGameState(getShopSession(), saveAccountMeta);
          if (!saveLinked) {
            // CR-01／CR-03：未連結工作階段之首次存檔改用 initializeIfAbsent，於同一把存檔資料夾互斥區段內
            // 「確認無既有存檔＋建立第一份存檔」（跨 handler／Repository 實例原子）；磁碟已有存檔則拒絕覆寫。
            // （損毀或未支援版本時拋錯 → 409 Fail-Closed，同樣不覆寫）
            const init = await repository.initializeIfAbsent(state);
            if (!init.created) {
              const { existing } = init;
              sendJson(res, 409, {
                ok: false,
                code: 'EXISTING_SAVE_NOT_LOADED',
                message: 'An existing save was found on disk; reload it before saving so existing progress is not overwritten.',
                existing: summarizeState(existing.state),
                diagnostics: summarizeDiagnostics(existing),
                ...(await saveFilesBody(repository)),
              });
              return;
            }
          } else {
            await repository.save(state);
          }
          saveAccountMeta = state.accountMeta ?? null;
          saveLinked = true;
          // 以讀檔後之正規化結果（含遷移補齊之預設欄位）作為比對基準
          const verify = await new JsonGameRepository({ directory: repository.directory }).loadWithDiagnostics();
          lastSavedCanonical = verify.state === null ? null : canonicalJson(verify.state);
          sendJson(res, 200, {
            ok: true,
            saved: summarizeState(state),
            ...(await saveFilesBody(repository)),
            shop: shopBody(getShopSession()),
          });
        });
      },
    },
    '/api/save/reload': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        requireSaveRepository();
        await serializeSave(() => reloadFromDisk(res));
      },
    },
    '/api/save/simulate-corruption': {
      method: 'POST',
      handle: async (req, res) => {
        await readJsonObject(req);
        const repository = requireSaveRepository();
        await serializeSave(async () => {
          // 截斷 save.json 亦於存檔資料夾互斥區段內執行，避免與其他 Repository 實例之讀寫交錯（CR-02）
          const truncatedBytes = await withSaveDirectoryLock(repository.directory, async () => {
            const original = await readTextIfExists(repository.paths.main);
            return original === null ? null : truncateMainSaveFile(repository, original);
          });
          if (truncatedBytes === null) {
            sendJson(res, 409, { ok: false, code: 'NO_SAVE_FOUND', message: 'save.json does not exist; save first.', ...(await saveFilesBody(repository)) });
            return;
          }
          await reloadFromDisk(res, { corruption: { file: 'save.json', truncatedBytes } });
        });
      },
    },
  };

  const fail = (res: ServerResponse, error: unknown): void => {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof HttpError) {
      sendError(res, error.status, error.code, error.message);
    } else if (
      error instanceof GeneticsError ||
      error instanceof TimeEngineError ||
      error instanceof EconomyEngineError ||
      error instanceof BehaviorEngineError ||
      error instanceof PersonalityEngineError ||
      error instanceof GameEngineError
    ) {
      sendError(res, 400, error.code, error.message);
    } else if (error instanceof GameStateValidationError) {
      sendError(res, 400, error.code, error.message);
    } else if (error instanceof SaveCorruptedError || error instanceof SaveMigrationError) {
      // 存檔 Fail-Closed：原始檔案保持不變，提示看板
      sendError(res, 409, error.code, error.message);
    } else if (error instanceof SaveWriteError) {
      // 磁碟錯誤細節（可能含本機路徑）只寫入本機 log（NB-02）
      logError('shinuan local-sandbox: save write failed', error);
      sendError(res, 500, error.code, 'Save write failed; save.json was left unchanged.');
    } else {
      // 內部例外細節只寫入本機 log，不回傳呼叫端（NB-02）
      logError('shinuan local-sandbox: unexpected error', error);
      sendError(res, 500, 'INTERNAL_ERROR', INTERNAL_ERROR_MESSAGE);
    }
  };

  return (req, res) => {
    let host: string;
    try {
      host = requireLoopbackHost(req);
    } catch (error) {
      req.resume();
      fail(res, error);
      return;
    }
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    const route = Object.hasOwn(routes, pathname) ? routes[pathname] : undefined;
    if (route === undefined) {
      req.resume();
      sendError(res, 404, 'NOT_FOUND', `No route for ${pathname}.`);
      return;
    }
    if (req.method !== route.method) {
      req.resume();
      sendError(res, 405, 'METHOD_NOT_ALLOWED', `${req.method ?? ''} is not allowed for ${pathname}.`, {
        allow: route.method,
      });
      return;
    }
    if (route.method === 'POST') {
      try {
        requireSameOrigin(req, host);
        requireJsonContentType(req);
      } catch (error) {
        req.resume();
        fail(res, error);
        return;
      }
    }
    let pending: Promise<void>;
    try {
      pending = route.handle(req, res);
    } catch (error) {
      fail(res, error);
      return;
    }
    pending.catch((error: unknown) => fail(res, error));
  };
}
