/**
 * 領養流程 UX 改版（#254 Stage 2）的純邏輯：啟動分流、上次父母預設、存檔序列化／清除、
 * 「尋找下一段緣分」次數判斷、育兒房單擊聚焦／雙擊選取狀態、拉高站位。
 * 不碰 `window`／`localStorage`：儲存一律經注入的 `KeyValueStorage`（實作在 `platform/session-store.ts`）。
 * 本檔為新檔，Android Stage 3 可原樣複製。
 */
import { ADOPTION_SESSION_STORAGE_KEY, HOME_ANIMATION_AFTER_ADOPTION } from '@shinuan/adoption-flow';
import type { AdoptedPet, FlowAction, FlowState, KittenView, ParentPairView } from '@shinuan/adoption-flow';
import type { R1LitterStatus } from '@shinuan/adoption-flow';

export const LAST_PARENTS_STORAGE_KEY = 'shinuan.vslice.lastParents.v1';
export const ADOPTED_STORAGE_KEY = 'shinuan.vslice.adoptedCat.v1';

export const NO_FREE_LITTER_REMINDER = '今日免費緣分已用完，請明天再來喔';
export const ABANDON_ROOM_TEXT = '還沒有選定伴伴，確定要離開育兒房嗎？這一胎將不會保留。';

/** 注入式鍵值儲存（瀏覽器實作見 `platform/session-store.ts`）。 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LastParents {
  readonly fatherParentId: string;
  readonly motherParentId: string;
}

export function serializeLastParents(p: LastParents): string {
  return JSON.stringify({ fatherParentId: p.fatherParentId, motherParentId: p.motherParentId });
}

export function parseLastParents(text: string | null): LastParents | null {
  if (text === null) return null;
  try {
    const v: unknown = JSON.parse(text);
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    if (typeof o.fatherParentId !== 'string' || typeof o.motherParentId !== 'string') return null;
    return { fatherParentId: o.fatherParentId, motherParentId: o.motherParentId };
  } catch {
    return null;
  }
}

export interface PersistedAdopted {
  readonly name: string;
  readonly kitten: KittenView;
}

export function serializeAdopted(a: PersistedAdopted): string {
  return JSON.stringify({ name: a.name, kitten: a.kitten });
}

export function parseAdopted(text: string | null): AdoptedPet | null {
  if (text === null) return null;
  try {
    const v: unknown = JSON.parse(text);
    if (typeof v !== 'object' || v === null) return null;
    const o = v as Record<string, unknown>;
    if (typeof o.name !== 'string' || o.name === '') return null;
    const k = o.kitten as { kitten?: { kittenId?: unknown } } | null | undefined;
    if (typeof k !== 'object' || k === null || typeof k.kitten !== 'object' || k.kitten === null || typeof k.kitten.kittenId !== 'string') return null;
    return { name: o.name, kitten: o.kitten as KittenView, homeAnimation: HOME_ANIMATION_AFTER_ADOPTION };
  } catch {
    return null;
  }
}

export interface PersistedUx {
  readonly lastParents: LastParents | null;
  readonly adopted: AdoptedPet | null;
}

/** 讀取失敗（儲存體丟例外）時視為沒有資料。 */
export function loadPersistedUx(kv: KeyValueStorage): PersistedUx {
  try {
    return { lastParents: parseLastParents(kv.getItem(LAST_PARENTS_STORAGE_KEY)), adopted: parseAdopted(kv.getItem(ADOPTED_STORAGE_KEY)) };
  } catch {
    return { lastParents: null, adopted: null };
  }
}

export function saveLastParents(kv: KeyValueStorage, p: LastParents): void {
  try {
    kv.setItem(LAST_PARENTS_STORAGE_KEY, serializeLastParents(p));
  } catch {
    /* 偏好存檔失敗不影響流程 */
  }
}

export function saveAdopted(kv: KeyValueStorage, a: PersistedAdopted): void {
  try {
    kv.setItem(ADOPTED_STORAGE_KEY, serializeAdopted(a));
  } catch {
    /* 同上 */
  }
}

export type ClearPersistedResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly failedKeys: readonly string[]; readonly message: string };

/** 「清除資料重來」：逐鍵嘗試清掉三個鍵，不吞錯；任一鍵失敗即回傳 ok:false 與失敗鍵／原因。 */
export function clearAllPersisted(kv: KeyValueStorage): ClearPersistedResult {
  const failedKeys: string[] = [];
  const reasons: string[] = [];
  for (const key of [ADOPTION_SESSION_STORAGE_KEY, ADOPTED_STORAGE_KEY, LAST_PARENTS_STORAGE_KEY]) {
    try {
      kv.removeItem(key);
    } catch (e) {
      failedKeys.push(key);
      reasons.push(`${key}：${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (failedKeys.length === 0) return { ok: true };
  return { ok: false, failedKeys, message: `存檔未能完全清除（${reasons.join('；')}）` };
}

export type StartupRoute = 'HOME' | 'LITTER_ROOM' | 'HUB';

/** 啟動分流：有待領養胎→育兒房；已領養→貓咪首頁；否則直接進「拾起你我緣分」。 */
export function startupRoute(input: { readonly hasPendingLitter: boolean; readonly hasAdopted: boolean }): StartupRoute {
  if (input.hasPendingLitter) return 'LITTER_ROOM';
  if (input.hasAdopted) return 'HOME';
  return 'HUB';
}

export function hasPendingLitter(flow: FlowState): boolean {
  return flow.session?.record.activePendingLitter != null;
}

/** 以上次父母為預設：僅在該配對仍在可選清單且與目前不同時回傳要派發的動作。 */
export function lastParentsActions(
  current: { readonly fatherParentId: string; readonly motherParentId: string } | null,
  last: LastParents | null,
  pairs: readonly ParentPairView[],
): readonly FlowAction[] {
  if (last === null) return [];
  if (current !== null && current.fatherParentId === last.fatherParentId && current.motherParentId === last.motherParentId) return [];
  const offered = pairs.some((p) => p.fatherParentId === last.fatherParentId && p.motherParentId === last.motherParentId);
  if (!offered) return [];
  return [{ type: 'SELECT_PARENTS', fatherParentId: last.fatherParentId, motherParentId: last.motherParentId }];
}

/** 放棄育兒房：清掉待領養胎存檔（每日次數不動），回到 SELECT_PARENTS 由中控台重新預載。 */
export function abandonPendingLitter(flow: FlowState): FlowState {
  const session = flow.session;
  const base: FlowState = { ...flow, step: 'SELECT_PARENTS', pairingPreview: null, litter: null, viewedKittenId: null };
  if (session === undefined) return base;
  return { ...base, session: { ...session, record: { ...session.record, activePendingLitter: null } } };
}

export type FindNextDecision = { readonly kind: 'proceed' } | { readonly kind: 'blocked'; readonly message: string };

/** 「尋找下一段緣分」：剩餘 0 胎且未開測試模式時只提醒、不進入流程。 */
export function findNextDecision(status: R1LitterStatus | null): FindNextDecision {
  if (status !== null && !status.testMode && status.remainingLitters <= 0) return { kind: 'blocked', message: NO_FREE_LITTER_REMINDER };
  return { kind: 'proceed' };
}

// ---------------------------------------------------------------------------
// 育兒房／貓咪房：單擊聚焦、雙擊選取
// ---------------------------------------------------------------------------

export interface PickState {
  /** 單擊拉到中央放大檢視的貓（null＝沒有）。 */
  readonly focusedId: string | null;
  /** 已選定（✓）的貓（null＝沒有）。 */
  readonly pickedId: string | null;
}

export const EMPTY_PICK_STATE: PickState = Object.freeze({ focusedId: null, pickedId: null });

export function focusCat(s: PickState, id: string): PickState {
  return { ...s, focusedId: id };
}

export function cancelFocus(s: PickState): PickState {
  return { ...s, focusedId: null };
}

/** 放大檢視下按「♡ 選這隻」。 */
export function confirmFocus(s: PickState): PickState {
  return s.focusedId === null ? s : { focusedId: null, pickedId: s.focusedId };
}

/** 雙擊：選取；已選同一隻則取消選取。 */
export function togglePick(s: PickState, id: string): PickState {
  return { focusedId: null, pickedId: s.pickedId === id ? null : id };
}

/** 回上一頁（←）時採哪種對話：有選定→「選牠當伴伴／尋找下一段緣分」；沒有→放棄確認。 */
export function backDialogKind(s: PickState): 'chosen' | 'abandon' {
  return s.pickedId === null ? 'abandon' : 'chosen';
}

// ---------------------------------------------------------------------------
// 站位與動畫
// ---------------------------------------------------------------------------

/** 育兒房小貓拉高後的站位（y 為腳底百分比；原 70/70/78/60/60 各提高約 12）。 */
export const RAISED_KITTEN_ANCHORS: readonly { readonly xPct: number; readonly yPct: number; readonly scale: number }[] = Object.freeze([
  { xPct: 30, yPct: 58, scale: 0.62 },
  { xPct: 70, yPct: 58, scale: 0.62 },
  { xPct: 50, yPct: 66, scale: 0.68 },
  { xPct: 16, yPct: 48, scale: 0.55 },
  { xPct: 84, yPct: 48, scale: 0.55 },
]);

export function raisedAnchorOf(index: number): { readonly xPct: number; readonly yPct: number; readonly scale: number } {
  const list = RAISED_KITTEN_ANCHORS;
  return list[index] ?? list[list.length - 1] ?? { xPct: 50, yPct: 60, scale: 0.6 };
}

/** 呼吸／搖擺錯開的延遲（秒），避免所有貓同步。 */
export function staggerDelaySeconds(index: number): number {
  return -((index * 0.7) % 3.2);
}

/** 中央檢視卡的取消鈕文字（D11）。 */
export const FOCUS_CANCEL_LABEL = '取消選擇';

// ---------------------------------------------------------------------------
// 育兒房「←」離開確認框文案（D11）
// ---------------------------------------------------------------------------

export const LEAVE_TITLE_CHOSEN = '要帶牠回家嗎？';
export const LEAVE_TITLE_UNCHOSEN = '要先離開育兒房嗎？';
export const LEAVE_PRIMARY_CHOSEN = '選牠當伴伴';
export const LEAVE_PRIMARY_UNCHOSEN = '回暖暖育兒房';
export const LEAVE_NEXT_AVAILABLE = '尋找下一段緣分';
export const LEAVE_NEXT_EXHAUSTED = '明天繼續下一段緣分';

/** 確認框內文：測試無上限／剩餘 >0／剩餘 0。狀態不可得時回傳 null（不顯示）。 */
export function leaveRemainingText(status: R1LitterStatus | null): string | null {
  if (status === null) return null;
  if (status.testMode) return '測試模式：緣分無上限';
  if (status.remainingLitters > 0) return `今日還可尋找 ${status.remainingLitters} 次緣分`;
  return `今日緣分次數已用完（0/${status.limit}）`;
}

/** 次要按鈕文字：有次數或測試無上限＝尋找下一段緣分；次數=0＝明天繼續下一段緣分。 */
export function leaveNextLabel(status: R1LitterStatus | null): string {
  return status !== null && !status.testMode && status.remainingLitters <= 0 ? LEAVE_NEXT_EXHAUSTED : LEAVE_NEXT_AVAILABLE;
}

export interface LeaveDialogModel {
  readonly title: string;
  readonly remainingText: string | null;
  readonly primaryLabel: string;
  readonly nextLabel: string;
}

export function buildLeaveDialog(chosen: boolean, status: R1LitterStatus | null): LeaveDialogModel {
  return {
    title: chosen ? LEAVE_TITLE_CHOSEN : LEAVE_TITLE_UNCHOSEN,
    remainingText: leaveRemainingText(status),
    primaryLabel: chosen ? LEAVE_PRIMARY_CHOSEN : LEAVE_PRIMARY_UNCHOSEN,
    nextLabel: leaveNextLabel(status),
  };
}
