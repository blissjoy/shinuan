/**
 * 「拾起你我緣分」配對中控台（`SCR-ADOPT-01`）進場能力（SHINUAN-ADOPT-HUB-01 #232；PO 裁定 D3、D4、D8）。
 *
 * - `selectDefaultRecommendedPair`：首次進入時之預設推薦配對（D3）。
 * - `resolveHubEntryState`：進入中控台時之狀態決定（D4、D8-rev）：R1 只要有待領養胎即直導
 *   `LITTER_RESULT`；其餘以預設推薦配對預載並停在 `CONFIRM_PAIRING`。
 *
 * 純函式、零平台 I/O、絕不丟出例外；不新增流程動作、不改動 `LEGAL_ACTIONS`。
 * 每日額度、跨日與回撥一律委派 Game Core `getDailyLitterStatus` 判定，本層不另訂規則。
 */
import type { PresetParentCat } from '../../contracts/src/index';
import { getDailyLitterStatus, resolveCoatColorFamily } from '../../game-core/src/index';
import type { FlowState } from './flow';
import type { ClockSample } from './ports';
import { readClockSample } from './session';
import type { AdoptionDataSource, ParentPairView } from './types';

/** 預設推薦品種（對齊基準圖 `01_adoption_select_parents_v2.png`「奶油加菲 × 玳瑁加菲」）。 */
const RECOMMENDED_BREED_ID = 'exotic';
const RECOMMENDED_FATHER_FAMILY = 'cream';
const RECOMMENDED_MOTHER_FAMILY = 'tortoiseshell';

function familyOf(parent: PresetParentCat): string | null {
  try {
    return resolveCoatColorFamily(parent.coatGenotype);
  } catch {
    return null;
  }
}

/**
 * 預設推薦配對（D3）：
 * 1. 雙方皆 `exotic`，且爸爸為 `cream` 色系、媽媽為 `tortoiseshell` 色系之第一組；
 * 2. 否則雙方皆 `exotic` 之第一組；
 * 3. 否則 `pairs[0]`。
 * `pairs` 為空時回傳 `null`；未提供 `parents` 時直接回傳 `pairs[0]`。
 */
export function selectDefaultRecommendedPair(
  pairs: readonly ParentPairView[],
  parents?: readonly PresetParentCat[],
): ParentPairView | null {
  const first = pairs[0];
  if (first === undefined) return null;
  if (parents === undefined) return first;
  const byId = new Map<string, PresetParentCat>();
  for (const parent of parents) if (!byId.has(parent.parentId)) byId.set(parent.parentId, parent);

  let exoticPair: ParentPairView | null = null;
  for (const pair of pairs) {
    const father = byId.get(pair.fatherParentId);
    const mother = byId.get(pair.motherParentId);
    if (father === undefined || mother === undefined) continue;
    if (father.breedId !== RECOMMENDED_BREED_ID || mother.breedId !== RECOMMENDED_BREED_ID) continue;
    if (familyOf(father) === RECOMMENDED_FATHER_FAMILY && familyOf(mother) === RECOMMENDED_MOTHER_FAMILY) return pair;
    if (exoticPair === null) exoticPair = pair;
  }
  return exoticPair ?? first;
}

function listParentsSafely(source: AdoptionDataSource): readonly PresetParentCat[] | undefined {
  if (source.listParents === undefined) return undefined;
  try {
    return source.listParents().map((view) => view.parent);
  } catch {
    return undefined;
  }
}

function listPairsSafely(source: AdoptionDataSource): readonly ParentPairView[] {
  try {
    return source.listParentPairs();
  } catch {
    return [];
  }
}

/** 以預設推薦配對預載 `parents`＋`pairingPreview` 並停在 `CONFIRM_PAIRING`；無配對或預覽失敗時回傳原狀態。 */
function preloadRecommendedPair(source: AdoptionDataSource, state: FlowState): FlowState {
  if (state.step !== 'SELECT_PARENTS') return state;
  const pair = selectDefaultRecommendedPair(listPairsSafely(source), listParentsSafely(source));
  if (pair === null) return state;
  let preview;
  try {
    preview = source.getPairingPreview(pair.fatherParentId, pair.motherParentId);
  } catch {
    return state;
  }
  if (!preview.ok) return state;
  return Object.freeze({
    ...state,
    step: 'CONFIRM_PAIRING',
    parents: { fatherParentId: pair.fatherParentId, motherParentId: pair.motherParentId },
    pairingPreview: preview.value,
  });
}

/** 中控台可直導之步驟（首次進場或由一胎結果 `BACK` 回到中控台）。 */
const HUB_STEPS: readonly FlowState['step'][] = Object.freeze(['SELECT_PARENTS', 'CONFIRM_PAIRING'] as const);

/**
 * 進入「拾起你我緣分」中控台時之狀態決定（D4、D8）：
 * - 未啟用 R1（`state.session` 不存在）：忽略 `clock`，以預設推薦配對預載並進入 `CONFIRM_PAIRING`。
 * - 啟用 R1：`clock` 缺失／格式無效，或 Game Core 判定時鐘回撥 → 回傳原 `state`（不直導、不丟例外，
 *   交由既有 `CONFIRM_PAIRING` 路徑回報錯誤）。
 * - 啟用 R1 且非測試模式 ∧ 合法 clock ∧ 未回撥 ∧ 有待領養胎（D8-rev：不論第幾胎、不論是否跨日）→ 以
 *   `findParentPair`、`getPairingPreview`、`buildLitterView` 重建 `parents`、`pairingPreview`、`litter`，直導 `LITTER_RESULT`。
 * - 其餘（無待領養胎、測試模式）→ 以預設推薦配對預載並進入 `CONFIRM_PAIRING`。
 * 僅套用於 `SELECT_PARENTS`／`CONFIRM_PAIRING`；其他步驟（`LITTER_RESULT`／`VIEW_KITTEN`／`NAMING`／`ADOPTED`）原樣回傳。
 * 預載只在 `state.step === 'SELECT_PARENTS'` 時進行。
 */
export function resolveHubEntryState(source: AdoptionDataSource, state: FlowState, clock?: ClockSample): FlowState {
  if (!HUB_STEPS.includes(state.step)) return state;
  const session = state.session;
  if (session === undefined) return preloadRecommendedPair(source, state);

  const sample = readClockSample(clock);
  if (sample === null) return state;
  const record = session.record;
  let status;
  try {
    status = getDailyLitterStatus(
      { dailyLimits: record.dailyLimits, activePendingLitter: record.activePendingLitter },
      sample.wallMs,
      sample.timezoneOffsetMinutes,
    );
  } catch {
    return state;
  }
  if (status.rollbackDetected) return state;

  const pending = record.activePendingLitter;
  const redirect = record.testMode !== true && status.hasPendingLitter && pending !== null;
  if (!redirect) return preloadRecommendedPair(source, state);

  const caps = source.r1;
  if (caps === undefined) return state;
  try {
    const pair = caps.findParentPair(pending.fatherParentId, pending.motherParentId);
    if (pair === null) return state;
    const preview = source.getPairingPreview(pending.fatherParentId, pending.motherParentId);
    if (!preview.ok) return state;
    return Object.freeze({
      ...state,
      step: 'LITTER_RESULT',
      parents: { fatherParentId: pending.fatherParentId, motherParentId: pending.motherParentId },
      pairingPreview: preview.value,
      litter: caps.buildLitterView(pending),
      viewedKittenId: null,
    });
  } catch {
    return state;
  }
}
