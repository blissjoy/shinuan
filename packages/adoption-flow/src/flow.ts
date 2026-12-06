/**
 * 領養流程狀態層（SHINUAN-VS-CORE-01；PO 決策 E2、E3、E7）。
 *
 * 狀態依序：選父母 → 確認配對 → 一胎結果 → 查看單隻小貓 → 命名 → 已領養（Home 只播 `idle`）。
 * - 純函式、不可變：`dispatchFlowAction` 回傳新狀態；非法動作回傳明確錯誤（`ok: false`），絕不丟出例外，
 *   且失敗時回傳之 `state` 與輸入完全相同（零部分寫入）。
 * - 只存在記憶體：不寫存檔、不寫 SQLite、不動帳號額度；不模擬每日免費額度與待領養限制（E3）。
 * - 命名長度沿用 game-core 的 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH`（以 `Array.from` 計 Unicode 碼點，同 game-core），不另訂。
 * - 不含任何遺傳、胎數或領養規則；一切遺傳資料取自 {@link AdoptionDataSource}。
 */
import { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH } from '../../game-core/src/index';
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

export type FlowAction =
  | { readonly type: 'SELECT_PARENTS'; readonly fatherParentId: string; readonly motherParentId: string }
  | { readonly type: 'CONFIRM_PAIRING'; readonly litterSeed?: string }
  | { readonly type: 'VIEW_KITTEN'; readonly kittenId: string }
  | { readonly type: 'CHOOSE_KITTEN' }
  | { readonly type: 'CONFIRM_NAME'; readonly name: string }
  | { readonly type: 'BACK' }
  | { readonly type: 'RESET' };

export type FlowActionType = FlowAction['type'];

/** 每個狀態之合法動作（唯一真相來源；其餘動作一律 `ILLEGAL_TRANSITION`）。 */
export const LEGAL_ACTIONS: Readonly<Record<FlowStep, readonly FlowActionType[]>> = Object.freeze({
  SELECT_PARENTS: Object.freeze(['SELECT_PARENTS'] as const),
  CONFIRM_PAIRING: Object.freeze(['CONFIRM_PAIRING', 'BACK'] as const),
  LITTER_RESULT: Object.freeze(['VIEW_KITTEN', 'BACK'] as const),
  VIEW_KITTEN: Object.freeze(['CHOOSE_KITTEN', 'VIEW_KITTEN', 'BACK'] as const),
  NAMING: Object.freeze(['CONFIRM_NAME', 'BACK'] as const),
  ADOPTED: Object.freeze(['RESET'] as const),
});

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
}

export type FlowResult =
  | { readonly ok: true; readonly state: FlowState }
  | { readonly ok: false; readonly error: FlowError; readonly state: FlowState };

export function createInitialFlowState(source: AdoptionDataSource): FlowState {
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
  return LEGAL_ACTIONS[state.step];
}

/** C0（U+0000～U+001F）、DEL（U+007F）與 C1（U+0080～U+009F）控制字元。 */
const PET_NAME_CONTROL_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
/** 空白與不可見格式字元（含 ZWSP U+200B、ZWNJ U+200C、ZWJ U+200D、WJ U+2060、方向標記等 `\p{Cf}`）。 */
const PET_NAME_INVISIBLE_PATTERN = /[\s\p{Cf}]/gu;
/** 雙向覆寫／隔離字元：U+202A～U+202E（LRE、RLE、PDF、LRO、RLO）與 U+2066～U+2069（LRI、RLI、FSI、PDI）；任何位置出現一律拒絕（PO D2 第 3 點）。 */
const PET_NAME_BIDI_PATTERN = /[\u202A-\u202E\u2066-\u2069]/;

/**
 * 命名正規化與驗證（SHINUAN-BUG-QA-P1-01 M7-03；PO 2026-12-06 裁定）：
 * 1. 先 `trim()` 去除首尾空白；
 * 2. 拒絕 C0／DEL／C1 控制字元；
 * 3. 拒絕純空白與純零寬／不可見格式字元（僅由 `\s`、`\p{Cf}` 組成）；
 *    另外，名稱中任何位置（頭／中／尾）出現雙向覆寫／隔離字元 U+202A～U+202E、U+2066～U+2069 一律拒絕（PO D2 第 3 點）；
 * 4. 再驗證處理後長度為 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH` 個 Unicode 碼點（`Array.from`，與 game-core 一致）。
 * 通過回傳處理後（trim 後）名稱；否則回傳 `null`。字串中段之 ZWJ（如組合 emoji）仍允許，並計入碼點長度。
 */
export function normalizePetName(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  if (PET_NAME_CONTROL_PATTERN.test(trimmed)) return null;
  if (PET_NAME_BIDI_PATTERN.test(trimmed)) return null;
  if (trimmed.replace(PET_NAME_INVISIBLE_PATTERN, '') === '') return null;
  const length = Array.from(trimmed).length;
  if (length < PET_NAME_MIN_LENGTH || length > PET_NAME_MAX_LENGTH) return null;
  return trimmed;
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

const KNOWN_ACTIONS: readonly string[] = ['SELECT_PARENTS', 'CONFIRM_PAIRING', 'VIEW_KITTEN', 'CHOOSE_KITTEN', 'CONFIRM_NAME', 'BACK', 'RESET'];

function apply(source: AdoptionDataSource, state: FlowState, action: FlowAction): FlowResult {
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
      const litter = source.getLitter(parents.fatherParentId, parents.motherParentId, action.litterSeed);
      if (!litter.ok) return { ok: false, error: litter.error, state };
      return next(state, { step: 'LITTER_RESULT', litter: litter.value, viewedKittenId: null });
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
      return next(state, {
        step: 'ADOPTED',
        adopted: Object.freeze({ name: finalName, kitten, homeAnimation: HOME_ANIMATION_AFTER_ADOPTION }),
      });
    }
    case 'BACK': {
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
      return { ok: true, state: createInitialFlowState(source) };
  }
}

/**
 * 派發流程動作；永不丟出例外。非法動作（含未知動作、格式錯誤）回傳 `ok: false` 與原狀態。
 */
export function dispatchFlowAction(source: AdoptionDataSource, state: FlowState, rawAction: FlowAction): FlowResult {
  // 一次性讀取所有欄位為純資料快照；任何 accessor／Proxy trap 拋錯一律視為畸形動作（M7-01，永不外拋）
  let action: FlowAction;
  let rawType: unknown;
  try {
    const raw = rawAction as unknown as Record<string, unknown> | null | undefined;
    rawType = raw?.['type'];
    action =
      raw === null || raw === undefined || typeof raw !== 'object'
        ? (raw as unknown as FlowAction)
        : ({
            type: rawType,
            fatherParentId: raw['fatherParentId'],
            motherParentId: raw['motherParentId'],
            litterSeed: raw['litterSeed'],
            kittenId: raw['kittenId'],
            name: raw['name'],
          } as unknown as FlowAction);
  } catch {
    return reject(state, 'INVALID_ACTION', 'Unknown or malformed action.');
  }
  if (typeof rawType !== 'string' || !KNOWN_ACTIONS.includes(rawType)) {
    return reject(state, 'INVALID_ACTION', 'Unknown or malformed action.');
  }
  if (!(LEGAL_ACTIONS[state.step] as readonly string[]).includes(rawType)) {
    return reject(state, 'ILLEGAL_TRANSITION', `${rawType} is not allowed in ${state.step}.`);
  }
  try {
    return apply(source, state, action);
  } catch (error) {
    return reject(state, 'DATA_SOURCE_ERROR', error instanceof Error ? error.message : 'Data source failed.');
  }
}
