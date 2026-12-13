/**
 * 領養流程狀態層（SHINUAN-VS-CORE-01；PO 決策 E2、E3、E7）。
 *
 * 狀態依序：選父母 → 確認配對 → 一胎結果 → 查看單隻小貓 → 命名 → 已領養（Home 只播 `idle`）。
 * - 純函式、不可變：`dispatchFlowAction` 回傳新狀態；非法動作回傳明確錯誤（`ok: false`），絕不丟出例外，
 *   且失敗時回傳之 `state` 與輸入完全相同（零部分寫入）。
 * - 未啟用 R1（`createInitialFlowState(source)`）：只存在記憶體，不模擬每日免費額度與待領養限制（E3）。
 * - 啟用 R1（`createInitialFlowState(source, r1Options)`；#212 D1、D2）：狀態另帶 `session`，每日上限、跨日、回撥
 *   一律由 Game Core `requestDailyLitter` 判定；本層只做時間調快判定、測試模式分支與 seed 選擇。
 *   寫入由 App 經 `commitFlowResult` 與注入之 store 完成（先存檔、再生效）；仍不動帳號額度。
 * - 命名規則沿用 game-core 的 `isValidPetName`（含 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH`，以 `Array.from` 計 Unicode 碼點），本層只先 `trim()`，不另訂規則。
 * - 不含任何遺傳、胎數或領養規則；一切遺傳資料取自 {@link AdoptionDataSource}。
 */
import {
  CLOCK_FORWARD_JUMP_THRESHOLD_MS,
  PET_NAME_MAX_LENGTH,
  PET_NAME_MIN_LENGTH,
  generateLitterFromParents,
  isValidPetName,
  requestDailyLitter,
} from '../../game-core/src/index';
import type { AdoptionLitter } from '../../contracts/src/index';
import type { ClockSample } from './ports';
import {
  anchorAfterLitter,
  anchorFromClockSample,
  assessSessionClock,
  createSessionRecord,
  readClockSample,
  restoreSessionRecord,
  type AdoptionSessionRecordV1,
  type FlowSession,
  type R1SessionOptions,
} from './session';
import type {
  AdoptionDataSource,
  DataSourceTag,
  FlowError,
  FlowErrorCode,
  KittenView,
  LitterView,
  PairingPreviewView,
  ParentPairView,
} from './types';

export const FLOW_STEPS = Object.freeze([
  'SELECT_PARENTS',
  'CONFIRM_PAIRING',
  'LITTER_RESULT',
  'VIEW_KITTEN',
  'NAMING',
  'ADOPTED',
] as const);
export type FlowStep = (typeof FLOW_STEPS)[number];

/**
 * 流程動作。`clock`、`abandonCurrentLitter`、`confirmAbandon`、`enabled` 與三個新動作只在啟用 R1 時有效
 * （#212 PR-2；未啟用 R1 時新欄位一律忽略、新動作一律 `ILLEGAL_TRANSITION`）。
 */
export type FlowAction =
  | { readonly type: 'SELECT_PARENTS'; readonly fatherParentId: string; readonly motherParentId: string }
  | {
      readonly type: 'CONFIRM_PAIRING';
      readonly litterSeed?: string;
      readonly clock?: ClockSample;
      readonly abandonCurrentLitter?: boolean;
    }
  | { readonly type: 'VIEW_KITTEN'; readonly kittenId: string }
  | { readonly type: 'CHOOSE_KITTEN' }
  | { readonly type: 'CONFIRM_NAME'; readonly name: string }
  | { readonly type: 'BACK' }
  | { readonly type: 'RESET' }
  | { readonly type: 'REDRAW'; readonly clock?: ClockSample; readonly confirmAbandon?: boolean }
  | { readonly type: 'SET_TEST_MODE'; readonly enabled?: boolean; readonly clock?: ClockSample }
  | { readonly type: 'CLEAR_BREEDING_RECORD'; readonly clock?: ClockSample };

export type FlowActionType = FlowAction['type'];

/** 每個狀態之合法動作（未啟用 R1 時之表；唯一真相來源；其餘動作一律 `ILLEGAL_TRANSITION`）。 */
export const LEGAL_ACTIONS: Readonly<Record<FlowStep, readonly FlowActionType[]>> = Object.freeze({
  SELECT_PARENTS: Object.freeze(['SELECT_PARENTS'] as const),
  CONFIRM_PAIRING: Object.freeze(['CONFIRM_PAIRING', 'BACK'] as const),
  LITTER_RESULT: Object.freeze(['VIEW_KITTEN', 'BACK'] as const),
  VIEW_KITTEN: Object.freeze(['CHOOSE_KITTEN', 'VIEW_KITTEN', 'BACK'] as const),
  NAMING: Object.freeze(['CONFIRM_NAME', 'BACK'] as const),
  ADOPTED: Object.freeze(['RESET'] as const),
});

/** 開發測試版工具動作（設計草案 §5.6、§5.8；任一步驟可用，只在 `testToolsAllowed` 時加入）。 */
export const TEST_TOOL_ACTIONS = Object.freeze(['SET_TEST_MODE', 'CLEAR_BREEDING_RECORD'] as const);

/** 啟用 R1、且非開發測試版時之合法動作表（設計草案 §5.4：`LITTER_RESULT` 加 `REDRAW`）。 */
export const R1_LEGAL_ACTIONS_WITHOUT_TEST_TOOLS: Readonly<Record<FlowStep, readonly FlowActionType[]>> = Object.freeze({
  ...LEGAL_ACTIONS,
  LITTER_RESULT: Object.freeze(['VIEW_KITTEN', 'REDRAW', 'BACK'] as const),
});

/** 啟用 R1、且為開發測試版時之合法動作表（每一步驟另加 {@link TEST_TOOL_ACTIONS}）。 */
export const R1_LEGAL_ACTIONS: Readonly<Record<FlowStep, readonly FlowActionType[]>> = Object.freeze(
  Object.fromEntries(
    Object.entries(R1_LEGAL_ACTIONS_WITHOUT_TEST_TOOLS).map(([step, actions]) => [
      step,
      Object.freeze([...actions, ...TEST_TOOL_ACTIONS]),
    ]),
  ) as Record<FlowStep, readonly FlowActionType[]>,
);

/** 依狀態選表（`getLegalActions` 與 `dispatchFlowAction` 共用之唯一入口）。 */
function selectLegalActions(state: FlowState): readonly FlowActionType[] {
  const session = state.session;
  if (session === undefined) return LEGAL_ACTIONS[state.step];
  return (session.testToolsAllowed ? R1_LEGAL_ACTIONS : R1_LEGAL_ACTIONS_WITHOUT_TEST_TOOLS)[state.step];
}

/** Home 於已領養狀態只播 `idle`（E2）。 */
export const HOME_ANIMATION_AFTER_ADOPTION = 'idle' as const;

export interface AdoptedPet {
  readonly name: string;
  readonly kitten: KittenView;
  readonly homeAnimation: typeof HOME_ANIMATION_AFTER_ADOPTION;
}

export interface FlowState {
  readonly step: FlowStep;
  readonly dataSource: DataSourceTag;
  readonly parents: { readonly fatherParentId: string; readonly motherParentId: string } | null;
  readonly pairingPreview: PairingPreviewView | null;
  readonly litter: LitterView | null;
  readonly viewedKittenId: string | null;
  readonly adopted: AdoptedPet | null;
  /** R1 session（#212 PR-2）；只在啟用 R1 時出現，未啟用時物件上沒有這個鍵。 */
  readonly session?: FlowSession;
}

export type FlowResult =
  | { readonly ok: true; readonly state: FlowState }
  | { readonly ok: false; readonly error: FlowError; readonly state: FlowState };

/**
 * 建立初始流程狀態。
 * - 只傳 `source`：與 #212 前完全相同（R1 關閉，記憶體內流程）。
 * - 另傳 `r1`：啟用 R1（每日 3 胎、待領養胎、時間調快偵測、測試工具）。`source` 必須是提供 `r1` 能力的
 *   `CORE-SIM` 執行期來源，否則丟出 `Error`（App 組裝錯誤，非玩家操作）；`r1.clock` 格式錯誤亦丟出 `Error`。
 */
export function createInitialFlowState(source: AdoptionDataSource, r1?: R1SessionOptions): FlowState {
  const base = createBaseFlowState(source);
  if (r1 === undefined) return base;
  if (source.dataSource !== 'CORE-SIM' || source.r1 === undefined) {
    throw new Error('R1 requires a CORE-SIM runtime data source that provides r1 capabilities; fixture sources cannot enable R1.');
  }
  const clock = readClockSample(r1.clock);
  if (clock === null) throw new Error('R1 requires a valid clock sample ({ wallMs, timezoneOffsetMinutes, monotonic }).');
  const testToolsAllowed = r1.testToolsAllowed === true;
  const record = restoreSessionRecord(r1.record, clock, testToolsAllowed);
  return Object.freeze({ ...base, session: Object.freeze({ record, testToolsAllowed }) });
}

function createBaseFlowState(source: AdoptionDataSource): FlowState {
  return Object.freeze({
    step: 'SELECT_PARENTS',
    dataSource: source.dataSource,
    parents: null,
    pairingPreview: null,
    litter: null,
    viewedKittenId: null,
    adopted: null,
  });
}

/** 選父母畫面可選之配對；空陣列代表資料來源沒有資料（空狀態）。 */
export function getSelectableParentPairs(source: AdoptionDataSource): readonly ParentPairView[] {
  try {
    return source.listParentPairs();
  } catch {
    return [];
  }
}

export function getLegalActions(state: FlowState): readonly FlowActionType[] {
  return selectLegalActions(state);
}

/**
 * 命名正規化與驗證（SHINUAN-BUG-QA-P1-01 M7-03；SHINUAN-BUG-PETNAME-01 D1）：
 * 1. 非字串回傳 `null`；
 * 2. 先 `trim()` 去除首尾空白；
 * 3. 再交由 game-core {@link isValidPetName} 判定（名稱規則唯一來源：拒絕 C0／DEL／C1 控制字元、
 *    任何位置之雙向覆寫／隔離字元 U+202A～U+202E、U+2066～U+2069、純空白／純 `\p{Cf}`，
 *    並驗證長度為 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH` 個 Unicode 碼點）。
 * 通過回傳處理後（trim 後）名稱；否則回傳 `null`。字串中段之 ZWJ（如組合 emoji）仍允許，並計入碼點長度。
 */
export function normalizePetName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return isValidPetName(trimmed) ? trimmed : null;
}

/** 命名驗證（見 {@link normalizePetName}；回傳 `null` 代表通過）。 */
export function validatePetName(name: unknown): FlowError | null {
  if (normalizePetName(name) === null) {
    return {
      code: 'INVALID_NAME',
      message: `name must be a string of ${PET_NAME_MIN_LENGTH}..${PET_NAME_MAX_LENGTH} visible characters without control characters (after trimming).`,
    };
  }
  return null;
}

function reject(state: FlowState, code: FlowErrorCode, message: string): FlowResult {
  return { ok: false, error: { code, message }, state };
}

function next(state: FlowState, patch: Partial<FlowState>): FlowResult {
  return { ok: true, state: Object.freeze({ ...state, ...patch }) };
}

const KNOWN_ACTIONS: readonly string[] = [
  'SELECT_PARENTS',
  'CONFIRM_PAIRING',
  'VIEW_KITTEN',
  'CHOOSE_KITTEN',
  'CONFIRM_NAME',
  'BACK',
  'RESET',
  'REDRAW',
  'SET_TEST_MODE',
  'CLEAR_BREEDING_RECORD',
];

/** 動作快照（純資料）。R1 欄位只在啟用 R1 時讀取；`clock` 已深層快照，格式錯誤為 `null`。 */
type ActionSnapshot = FlowAction & {
  readonly clockSample?: ClockSample | null;
  readonly abandonCurrentLitter?: unknown;
  readonly confirmAbandon?: unknown;
  readonly enabled?: unknown;
};

function withRecord(session: FlowSession, record: AdoptionSessionRecordV1): FlowSession {
  return Object.freeze({ ...session, record });
}

/**
 * R1 生胎（`CONFIRM_PAIRING`／`REDRAW` 共用；設計草案 §5.4～§5.6；2-2.1a B3）。
 * - `reenter`：`CONFIRM_PAIRING` 為 true（同父母已有待領養胎且未放棄時傳該胎 seed 重入）；`REDRAW` 為 false（一律新 seed）。
 * - 非測試模式：只先做時間調快判定，其餘（回撥、重入、上限、待領養胎、放棄）原樣交給 Game Core `requestDailyLitter`。
 * - 測試模式：不呼叫 `requestDailyLitter`、不做時鐘檢查，`dailyLimits` 與錨點不變；放棄目前這胎仍須明確確認。
 */
function requestR1Litter(
  source: AdoptionDataSource,
  state: FlowState,
  session: FlowSession,
  parents: { readonly fatherParentId: string; readonly motherParentId: string },
  clock: ClockSample,
  options: { readonly reenter: boolean; readonly abandon: boolean; readonly litterSeed: string | undefined },
): FlowResult {
  const caps = source.r1;
  if (caps === undefined) return reject(state, 'DATA_SOURCE_ERROR', 'The data source does not provide r1 capabilities.');
  const pair = caps.findParentPair(parents.fatherParentId, parents.motherParentId);
  if (pair === null) return reject(state, 'PARENT_PAIR_NOT_FOUND', 'The selected parent pair is not offered by the data source.');
  const record = session.record;
  const pending = record.activePendingLitter;
  const samePending =
    pending !== null && pending.fatherParentId === parents.fatherParentId && pending.motherParentId === parents.motherParentId;
  const reuseSeed = options.reenter && samePending && !options.abandon;

  let litter: AdoptionLitter;
  let nextRecord: AdoptionSessionRecordV1;
  if (record.testMode) {
    if (pending !== null && !options.abandon && !reuseSeed) {
      return reject(state, 'PENDING_LITTER_EXISTS', 'A litter is waiting for adoption; confirm abandoning it first.');
    }
    litter = reuseSeed
      ? (pending as AdoptionLitter)
      : generateLitterFromParents(caps.config, {
          father: pair.father,
          mother: pair.mother,
          litterSeed: options.litterSeed ?? caps.nextLitterSeed(),
        });
    nextRecord = Object.freeze({ ...record, activePendingLitter: litter });
  } else {
    const assessment = assessSessionClock(record, clock);
    if (assessment.kind === 'FORWARD_JUMP') {
      return reject(state, 'CLOCK_FORWARD_JUMP', 'The device wall clock moved ahead of its monotonic clock beyond the threshold.');
    }
    const litterSeed = reuseSeed ? (pending as AdoptionLitter).litterSeed : (options.litterSeed ?? caps.nextLitterSeed());
    const result = requestDailyLitter(
      caps.config,
      { dailyLimits: record.dailyLimits, activePendingLitter: pending },
      {
        father: pair.father,
        mother: pair.mother,
        litterSeed,
        nowTimestamp: clock.wallMs,
        timezoneOffsetMinutes: clock.timezoneOffsetMinutes,
        abandonCurrentLitter: options.abandon,
      },
    );
    if (!result.ok) return reject(state, result.reason, `Game Core rejected the litter request: ${result.reason}.`);
    litter = result.litter;
    const clockAnchor = result.reused
      ? record.clockAnchor
      : anchorAfterLitter(record.clockAnchor, assessment, clock, CLOCK_FORWARD_JUMP_THRESHOLD_MS);
    nextRecord = Object.freeze({
      ...record,
      dailyLimits: result.state.dailyLimits,
      activePendingLitter: litter,
      clockAnchor,
    });
  }
  return next(state, {
    step: 'LITTER_RESULT',
    litter: caps.buildLitterView(litter),
    viewedKittenId: null,
    session: withRecord(session, nextRecord),
  });
}

function requireClock(state: FlowState, clock: ClockSample | null | undefined): ClockSample | FlowResult {
  if (clock === null || clock === undefined) {
    return reject(state, 'INVALID_ACTION', 'clock must be { wallMs, timezoneOffsetMinutes, monotonic } when R1 is enabled.');
  }
  return clock;
}

function isFlowResult(value: ClockSample | FlowResult): value is FlowResult {
  return 'state' in value;
}

function apply(source: AdoptionDataSource, state: FlowState, action: ActionSnapshot): FlowResult {
  const session = state.session;
  switch (action.type) {
    case 'SELECT_PARENTS': {
      const pairs = source.listParentPairs();
      if (pairs.length === 0) return reject(state, 'NO_PARENTS_AVAILABLE', 'The data source has no selectable parents.');
      if (typeof action.fatherParentId !== 'string' || typeof action.motherParentId !== 'string') {
        return reject(state, 'INVALID_ACTION', 'fatherParentId and motherParentId must be strings.');
      }
      const found = pairs.some((p) => p.fatherParentId === action.fatherParentId && p.motherParentId === action.motherParentId);
      if (!found) return reject(state, 'PARENT_PAIR_NOT_FOUND', 'The selected parent pair is not offered by the data source.');
      const preview = source.getPairingPreview(action.fatherParentId, action.motherParentId);
      if (!preview.ok) return { ok: false, error: preview.error, state };
      return next(state, {
        step: 'CONFIRM_PAIRING',
        parents: { fatherParentId: action.fatherParentId, motherParentId: action.motherParentId },
        pairingPreview: preview.value,
      });
    }
    case 'CONFIRM_PAIRING': {
      const parents = state.parents;
      if (parents === null) return reject(state, 'ILLEGAL_TRANSITION', 'No parents selected.');
      if (session !== undefined) {
        const clock = requireClock(state, action.clockSample);
        if (isFlowResult(clock)) return clock;
        const litterSeed = action.litterSeed as unknown;
        if (litterSeed !== undefined && (typeof litterSeed !== 'string' || litterSeed.length === 0)) {
          return reject(state, 'INVALID_ACTION', 'litterSeed must be a non-empty string when provided.');
        }
        const abandon = action.abandonCurrentLitter;
        if (abandon !== undefined && typeof abandon !== 'boolean') {
          return reject(state, 'INVALID_ACTION', 'abandonCurrentLitter must be a boolean when provided.');
        }
        return requestR1Litter(source, state, session, parents, clock, {
          reenter: true,
          abandon: abandon === true,
          litterSeed: litterSeed as string | undefined,
        });
      }
      const litter = source.getLitter(parents.fatherParentId, parents.motherParentId, action.litterSeed);
      if (!litter.ok) return { ok: false, error: litter.error, state };
      return next(state, { step: 'LITTER_RESULT', litter: litter.value, viewedKittenId: null });
    }
    case 'REDRAW': {
      const parents = state.parents;
      if (session === undefined || parents === null) return reject(state, 'ILLEGAL_TRANSITION', 'REDRAW requires R1 and selected parents.');
      const clock = requireClock(state, action.clockSample);
      if (isFlowResult(clock)) return clock;
      const confirm = action.confirmAbandon;
      if (confirm !== undefined && typeof confirm !== 'boolean') {
        return reject(state, 'INVALID_ACTION', 'confirmAbandon must be a boolean when provided.');
      }
      return requestR1Litter(source, state, session, parents, clock, {
        reenter: false,
        abandon: confirm === true,
        litterSeed: undefined,
      });
    }
    case 'SET_TEST_MODE': {
      if (session === undefined) return reject(state, 'ILLEGAL_TRANSITION', 'SET_TEST_MODE requires R1.');
      if (typeof action.enabled !== 'boolean') return reject(state, 'INVALID_ACTION', 'enabled must be a boolean.');
      if (action.enabled) {
        return next(state, { session: withRecord(session, Object.freeze({ ...session.record, testMode: true })) });
      }
      const clock = requireClock(state, action.clockSample);
      if (isFlowResult(clock)) return clock;
      const record = Object.freeze({ ...session.record, testMode: false, clockAnchor: anchorFromClockSample(clock) });
      return next(state, { session: withRecord(session, record) });
    }
    case 'CLEAR_BREEDING_RECORD': {
      if (session === undefined) return reject(state, 'ILLEGAL_TRANSITION', 'CLEAR_BREEDING_RECORD requires R1.');
      const clock = requireClock(state, action.clockSample);
      if (isFlowResult(clock)) return clock;
      const record = createSessionRecord(clock, session.record.testMode);
      return { ok: true, state: Object.freeze({ ...createBaseFlowState(source), session: withRecord(session, record) }) };
    }
    case 'VIEW_KITTEN': {
      const litter = state.litter;
      if (litter === null) return reject(state, 'ILLEGAL_TRANSITION', 'No litter to view.');
      const found = litter.kittens.some((k) => k.kitten.kittenId === action.kittenId);
      if (!found) return reject(state, 'KITTEN_NOT_FOUND', 'The kitten is not part of the current litter.');
      return next(state, { step: 'VIEW_KITTEN', viewedKittenId: action.kittenId });
    }
    case 'CHOOSE_KITTEN':
      return next(state, { step: 'NAMING' });
    case 'CONFIRM_NAME': {
      const nameError = validatePetName(action.name);
      if (nameError !== null) return { ok: false, error: nameError, state };
      const finalName = normalizePetName(action.name) as string;
      const kitten = state.litter?.kittens.find((k) => k.kitten.kittenId === state.viewedKittenId);
      if (kitten === undefined) return reject(state, 'KITTEN_NOT_FOUND', 'No kitten selected for adoption.');
      const adopted = Object.freeze({ name: finalName, kitten, homeAnimation: HOME_ANIMATION_AFTER_ADOPTION });
      if (session !== undefined) {
        // R1：領養成功即清除待領養胎（設計草案 §5.4；Q4 A：不呼叫 Game Core 帳號額度函式）
        const record = Object.freeze({ ...session.record, activePendingLitter: null });
        return next(state, { step: 'ADOPTED', adopted, session: withRecord(session, record) });
      }
      return next(state, { step: 'ADOPTED', adopted });
    }
    case 'BACK': {
      // R1：session 隨狀態展開保留（LITTER_RESULT 返回時待領養胎仍在 session 中，設計草案 §5.4）
      switch (state.step) {
        case 'CONFIRM_PAIRING':
          return next(state, { step: 'SELECT_PARENTS', parents: null, pairingPreview: null });
        case 'LITTER_RESULT':
          return next(state, { step: 'CONFIRM_PAIRING', litter: null, viewedKittenId: null });
        case 'VIEW_KITTEN':
          return next(state, { step: 'LITTER_RESULT', viewedKittenId: null });
        case 'NAMING':
          return next(state, { step: 'VIEW_KITTEN' });
        default:
          return reject(state, 'ILLEGAL_TRANSITION', `BACK is not allowed in ${state.step}.`);
      }
    }
    case 'RESET':
      if (session !== undefined) return { ok: true, state: Object.freeze({ ...createBaseFlowState(source), session }) };
      return { ok: true, state: createInitialFlowState(source) };
  }
}

/**
 * 派發流程動作；永不丟出例外。非法動作（含未知動作、格式錯誤）回傳 `ok: false` 與原狀態。
 * 啟用 R1 時，成功結果須再經 `commitFlowResult`（先存檔、再生效）才可採用。
 */
export function dispatchFlowAction(source: AdoptionDataSource, state: FlowState, rawAction: FlowAction): FlowResult {
  // 一次性讀取所有欄位為純資料快照；任何 accessor／Proxy trap 拋錯一律視為畸形動作（M7-01，永不外拋）
  let action: ActionSnapshot;
  let rawType: unknown;
  try {
    const raw = rawAction as unknown as Record<string, unknown> | null | undefined;
    rawType = raw?.['type'];
    if (raw === null || raw === undefined || typeof raw !== 'object') {
      action = raw as unknown as ActionSnapshot;
    } else {
      const base = {
        type: rawType,
        fatherParentId: raw['fatherParentId'],
        motherParentId: raw['motherParentId'],
        litterSeed: raw['litterSeed'],
        kittenId: raw['kittenId'],
        name: raw['name'],
      };
      action = (
        state.session === undefined
          ? base
          : {
              ...base,
              clockSample: raw['clock'] === undefined ? undefined : readClockSample(raw['clock']),
              abandonCurrentLitter: raw['abandonCurrentLitter'],
              confirmAbandon: raw['confirmAbandon'],
              enabled: raw['enabled'],
            }
      ) as unknown as ActionSnapshot;
    }
  } catch {
    return reject(state, 'INVALID_ACTION', 'Unknown or malformed action.');
  }
  if (typeof rawType !== 'string' || !KNOWN_ACTIONS.includes(rawType)) {
    return reject(state, 'INVALID_ACTION', 'Unknown or malformed action.');
  }
  if (!(selectLegalActions(state) as readonly string[]).includes(rawType)) {
    return reject(state, 'ILLEGAL_TRANSITION', `${rawType} is not allowed in ${state.step}.`);
  }
  try {
    return apply(source, state, action);
  } catch (error) {
    return reject(state, 'DATA_SOURCE_ERROR', error instanceof Error ? error.message : 'Data source failed.');
  }
}
