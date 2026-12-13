// 來源：apps/web-vertical-slice/src/view-model/flow.ts（#124 commit，以 git log 查不到時寫 master 84eb8a9）；Android 副本，內容須與 Web 一致，由 test/view-model-drift.test.ts 守護
/**
 * 流程與畫面對應之純 TS 檢視層。
 *
 * 流程狀態一律由 `@shinuan/adoption-flow` 之 `dispatchFlowAction` 決定（#123 核心單一真相）；
 * 本檔只負責：載入 FIXTURE-CORE、畫面路由、錯誤碼中文化、機率條區段、seed 清單（E5）與重置。
 */
import {
  createFixtureDataSource,
  createInitialFlowState,
  dispatchFlowAction,
  formatSchemaIssues,
  parseFixtureCore,
  type AdoptionDataSource,
  type FixtureCore,
  type FlowAction,
  type FlowError,
  type FlowErrorCode,
  type FlowState,
  type PairingPreviewView,
} from '@shinuan/adoption-flow';
import { PET_NAME_MAX_LENGTH_HINT } from './naming';

export interface LoadedFixture {
  readonly fixture: FixtureCore;
  readonly source: AdoptionDataSource;
}

/** 以 Schema 驗證載入夾具；失敗時拋出含錯誤路徑的訊息。 */
export function loadFixture(input: unknown): LoadedFixture {
  const parsed = parseFixtureCore(input);
  if (!parsed.ok) throw new Error(`FIXTURE-CORE 驗證失敗：\n${formatSchemaIssues(parsed.issues)}`);
  return { fixture: parsed.fixture, source: createFixtureDataSource(parsed.fixture) };
}

/** 該配對在夾具中可用之 seed（E5 診斷面板下拉；依夾具順序，不用隨機數）。 */
export function seedsForPair(fixture: FixtureCore, fatherParentId: string, motherParentId: string): readonly string[] {
  return fixture.entries.filter((e) => e.fatherParentId === fatherParentId && e.motherParentId === motherParentId).map((e) => e.seed);
}

/** 畫面（UI 層路由）：入口與 Shop／Settings 佔位頁屬 UI 層，其餘一律對應流程步驟。 */
export type ScreenId = 'ENTRY' | 'SHOP' | 'SETTINGS' | FlowState['step'];

export type UiRoute = 'ENTRY' | 'FLOW' | 'SHOP' | 'SETTINGS';

export function screenOf(route: UiRoute, state: FlowState): ScreenId {
  return route === 'FLOW' ? state.step : route;
}

export const SCREEN_TITLES: Readonly<Record<ScreenId, string>> = Object.freeze({
  ENTRY: '拾暖伴伴',
  SHOP: '商店',
  SETTINGS: '設定',
  SELECT_PARENTS: '拾暖育種室',
  CONFIRM_PAIRING: '寶寶可能會長這樣',
  LITTER_RESULT: '這一胎的小寶貝',
  VIEW_KITTEN: '看看這隻小貓',
  NAMING: '幫牠取個名字',
  ADOPTED: '我的貓家',
});

const ERROR_TEXT: Readonly<Record<FlowErrorCode, string>> = Object.freeze({
  INVALID_ACTION: '操作格式不正確',
  ILLEGAL_TRANSITION: '目前這一步不能這樣操作',
  NO_PARENTS_AVAILABLE: '目前沒有可選的父母',
  PARENT_PAIR_NOT_FOUND: '這一對父母目前不能配對',
  NO_LITTER_AVAILABLE: '目前沒有可誕生的一胎',
  LITTER_SEED_NOT_FOUND: '找不到指定的 seed',
  KITTEN_NOT_FOUND: '找不到這隻小貓',
  INVALID_NAME: `名字需為 ${PET_NAME_MAX_LENGTH_HINT}，不能只有空白或包含控制字元`,
  DATA_SOURCE_ERROR: '資料來源發生錯誤',
  DAILY_LITTER_LIMIT_REACHED: '今天的 3 胎已用完，明天再來吧',
  PENDING_LITTER_EXISTS: '還有一胎等待領養',
  CLOCK_OR_DATE_ROLLBACK: '手機時間比上次育種更早，請確認時間設定',
  CLOCK_FORWARD_JUMP: '手機時間被調快，請改回正確時間',
  SESSION_PERSIST_FAILED: '育種紀錄儲存失敗，請再試一次',
});

export function flowErrorText(error: FlowError): string {
  return `${ERROR_TEXT[error.code] ?? error.code}（${error.code}）`;
}

export interface DispatchOutcome {
  readonly state: FlowState;
  readonly error: FlowError | null;
}

export function dispatch(source: AdoptionDataSource, state: FlowState, action: FlowAction): DispatchOutcome {
  const r = dispatchFlowAction(source, state, action);
  return r.ok ? { state: r.state, error: null } : { state: r.state, error: r.error };
}

/**
 * 一鍵重置回到起點：已領養狀態走合法動作 `RESET`；其他步驟 `RESET` 不合法（`LEGAL_ACTIONS`），
 * 改用套件公開之 `createInitialFlowState`（與 `RESET` 結果相同之初始狀態）。
 */
export function resetFlow(source: AdoptionDataSource, state: FlowState): FlowState {
  if (state.step === 'ADOPTED') {
    const r = dispatchFlowAction(source, state, { type: 'RESET' });
    if (r.ok) return r.state;
  }
  const fresh = createInitialFlowState(source);
  // R1：UI 重置只回到起點，不清育種紀錄（每日胎數與待領養胎保留；清除只走測試工具的 CLEAR_BREEDING_RECORD）
  return state.session === undefined ? fresh : Object.freeze({ ...fresh, session: state.session });
}

export interface ProbabilitySegment {
  readonly key: 'likeFather' | 'likeMother' | 'likeBoth' | 'surprise';
  readonly label: string;
  readonly pct: number;
  /** 機率條色票角色（ui-tokens `probabilityBar`）。 */
  readonly colorRole: 'likeFather' | 'likeMother' | 'surprise';
}

/** 機率條區段（原樣轉述 `pairingPreview.probability`，不重新計算）。 */
export function probabilitySegments(preview: PairingPreviewView): readonly ProbabilitySegment[] {
  const p = preview.probability;
  if (p.sameFamily) {
    return [
      { key: 'likeBoth', label: '像爸媽色', pct: p.likeBothPct, colorRole: 'likeMother' },
      { key: 'surprise', label: '驚喜新色', pct: p.surprisePct, colorRole: 'surprise' },
    ];
  }
  return [
    { key: 'likeFather', label: '像爸爸色', pct: p.likeFatherPct, colorRole: 'likeFather' },
    { key: 'likeMother', label: '像媽媽色', pct: p.likeMotherPct, colorRole: 'likeMother' },
    { key: 'surprise', label: '驚喜新色', pct: p.surprisePct, colorRole: 'surprise' },
  ];
}
