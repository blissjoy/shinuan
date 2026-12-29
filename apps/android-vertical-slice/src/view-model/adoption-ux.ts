/**
 * 領養流程 UX 改版（#254 Stage 3）的純邏輯（與 Web `adoption-ux.ts` 行為對齊）：啟動分流、上次父母預設、
 * 存檔序列化／清除、「尋找下一段緣分」次數判斷、育兒房單擊聚焦／雙擊選取狀態、拉高站位。
 * 不 import react-native；儲存一律經注入的非同步 `KeyValueStorage`（實作為 AsyncStorage，見 `platform/session-store.ts`）。
 */
import { ADOPTION_SESSION_STORAGE_KEY } from '@shinuan/adoption-flow';
import type { AdoptedPet, FlowAction, FlowState, ParentPairView, R1LitterStatus } from '@shinuan/adoption-flow';
import { ADOPTED_STORAGE_KEY, parseAdopted, serializeAdopted, type AsyncKeyValueStorage, type PersistedAdopted } from '@shinuan/pet-session';

export const LAST_PARENTS_STORAGE_KEY = 'shinuan.vslice.lastParents.v1';

export const NO_FREE_LITTER_REMINDER = '今日免費緣分已用完，請明天再來喔';
export const ABANDON_ROOM_TEXT = '還沒有選定伴伴，確定要離開育兒房嗎？這一胎將不會保留。';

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

export interface PersistedUx {
  readonly lastParents: LastParents | null;
  readonly adopted: AdoptedPet | null;
}

/** 讀取失敗（儲存體丟例外）時視為沒有資料。 */
export async function loadPersistedUx(kv: AsyncKeyValueStorage): Promise<PersistedUx> {
  try {
    const [lp, ad] = await Promise.all([kv.getItem(LAST_PARENTS_STORAGE_KEY), kv.getItem(ADOPTED_STORAGE_KEY)]);
    return { lastParents: parseLastParents(lp), adopted: parseAdopted(ad) };
  } catch {
    return { lastParents: null, adopted: null };
  }
}

export async function saveLastParents(kv: AsyncKeyValueStorage, p: LastParents): Promise<void> {
  try {
    await kv.setItem(LAST_PARENTS_STORAGE_KEY, serializeLastParents(p));
  } catch {
    /* 偏好存檔失敗不影響流程 */
  }
}

export async function saveAdopted(kv: AsyncKeyValueStorage, a: PersistedAdopted): Promise<void> {
  try {
    await kv.setItem(ADOPTED_STORAGE_KEY, serializeAdopted(a));
  } catch {
    /* 同上 */
  }
}

export type ClearPersistedResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly failedKeys: readonly string[]; readonly message: string };

/** 「清除資料重來」：逐鍵嘗試清掉三個鍵，不吞錯；任一鍵失敗即回傳 ok:false 與失敗鍵／原因。 */
export async function clearAllPersisted(kv: AsyncKeyValueStorage): Promise<ClearPersistedResult> {
  const failedKeys: string[] = [];
  const reasons: string[] = [];
  for (const key of [ADOPTION_SESSION_STORAGE_KEY, ADOPTED_STORAGE_KEY, LAST_PARENTS_STORAGE_KEY]) {
    try {
      await kv.removeItem(key);
    } catch (e) {
      failedKeys.push(key);
      reasons.push(`${key}：${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (failedKeys.length === 0) return { ok: true };
  return { ok: false, failedKeys, message: `存檔未能完全清除（${reasons.join('；')}）` };
}

export type StopThenClearResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly stage: 'STOP' | 'CLEAR'; readonly message: string };

/** 編排「先停懸浮窗→再清存檔」：停止失敗即中止，絕不呼叫 clearAllPersisted。 */
export async function stopThenClearAll(
  stop: () => Promise<unknown> | undefined,
  kv: AsyncKeyValueStorage,
): Promise<StopThenClearResult> {
  try {
    await stop();
  } catch (e) {
    return {
      ok: false,
      stage: 'STOP',
      message: `懸浮窗未能停止，存檔未清除（${e instanceof Error ? e.message : String(e)}）`,
    };
  }
  const r = await clearAllPersisted(kv);
  return r.ok ? { ok: true } : { ok: false, stage: 'CLEAR', message: r.message };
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
// #405：領養後開門提醒（§8.D、TC-DOOR-06）；只存在記憶體，不寫入存檔
// ---------------------------------------------------------------------------

export const DOOR_PROMPT_TEXT = '打開家門後，牠偶爾會自己跑到你的手機桌面找你。';
export const DOOR_PROMPT_OPEN = '打開家門';
export const DOOR_PROMPT_LATER = '先不要';

export interface DoorPrompt {
  readonly kittenId: string;
  /** ASK＝詢問；PERMISSION＝引導授權；SETTINGS＝已前往系統設定，返回時再檢查。 */
  readonly step: 'ASK' | 'PERMISSION' | 'SETTINGS';
}

const adoptedKittenId = (f: FlowState): string | null => (f.step === 'ADOPTED' && f.adopted ? f.adopted.kitten.kitten.kittenId : null);

/** 只有本次流程剛完成領養才提醒（啟動時還原的舊貓沒有狀態轉換）；離開領養即取消。 */
export function nextDoorPrompt(current: DoorPrompt | null, prev: FlowState, next: FlowState): DoorPrompt | null {
  const id = adoptedKittenId(next);
  if (id === null) return null;
  return id === adoptedKittenId(prev) ? current : { kittenId: id, step: 'ASK' };
}

/** 有懸浮窗權限才開門；沒有權限（或查不到）回傳 false，家門維持上鎖。 */
export async function openDoorIfPermitted(canDrawOverlays: () => Promise<boolean>, unlock: () => unknown): Promise<boolean> {
  let can = false;
  try {
    can = await canDrawOverlays();
  } catch {
    can = false;
  }
  if (can) await unlock();
  return can;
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

/** D-UP-06 育兒房選定小貓（雙擊或「選這隻」）：一律選定該隻（不取消），接著直接進命名。 */
export function adoptPick(id: string): PickState {
  return { focusedId: null, pickedId: id };
}

/** D-UP-04 小貓的跳、歪頭、左右張望節奏（毫秒）；各隻週期與起始時間不同。 */
export function kittenPlayTiming(index: number): { readonly delayMs: number; readonly cycleMs: number } {
  return { delayMs: index * 700, cycleMs: 3600 + (index % 3) * 500 };
}

/** 一個週期內的姿勢（只有位置與旋轉）：at 為週期比例，lift／shift 為小貓邊長比例。 */
export const KITTEN_PLAY_FRAMES = Object.freeze([
  { at: 0, lift: 0, shift: 0, rotateDeg: 0 },
  { at: 0.08, lift: 0.12, shift: 0, rotateDeg: 0 },
  { at: 0.16, lift: 0, shift: 0, rotateDeg: 0 },
  { at: 0.32, lift: 0, shift: 0, rotateDeg: 10 },
  { at: 0.46, lift: 0, shift: 0, rotateDeg: 10 },
  { at: 0.56, lift: 0, shift: 0, rotateDeg: 0 },
  { at: 0.66, lift: 0, shift: -0.06, rotateDeg: -4 },
  { at: 0.8, lift: 0, shift: 0.06, rotateDeg: 4 },
  { at: 0.9, lift: 0, shift: 0, rotateDeg: 0 },
  { at: 1, lift: 0, shift: 0, rotateDeg: 0 },
]);

/** 回上一頁（←）時採哪種對話：有選定→「選牠當伴伴／尋找下一段緣分」；沒有→放棄確認。 */
export function backDialogKind(s: PickState): 'chosen' | 'abandon' {
  return s.pickedId === null ? 'abandon' : 'chosen';
}

/** 雙擊判定：兩次點擊間隔 ≤ windowMs 視為雙擊（時間由呼叫端注入，純函式）。 */
export const DOUBLE_TAP_WINDOW_MS = 320;
export function isDoubleTap(prev: { readonly id: string; readonly atMs: number } | null, id: string, nowMs: number, windowMs: number = DOUBLE_TAP_WINDOW_MS): boolean {
  return prev !== null && prev.id === id && nowMs - prev.atMs <= windowMs;
}

// ---------------------------------------------------------------------------
// 站位與動畫
// ---------------------------------------------------------------------------

/** 育兒房小貓拉高後的站位（y 為腳底百分比；與 Web 相同）。 */
export const RAISED_KITTEN_ANCHORS: readonly { readonly xPct: number; readonly yPct: number; readonly scale: number }[] = Object.freeze([
  { xPct: 30, yPct: 58, scale: 0.5 },
  { xPct: 70, yPct: 58, scale: 0.5 },
  { xPct: 50, yPct: 66, scale: 0.54 },
  { xPct: 16, yPct: 48, scale: 0.45 },
  { xPct: 84, yPct: 48, scale: 0.45 },
]);

export function raisedAnchorOf(index: number): { readonly xPct: number; readonly yPct: number; readonly scale: number } {
  const list = RAISED_KITTEN_ANCHORS;
  return list[index] ?? list[list.length - 1] ?? { xPct: 50, yPct: 60, scale: 0.6 };
}

/** 呼吸／搖擺錯開的延遲（秒），避免所有貓同步。 */
export function staggerDelaySeconds(index: number): number {
  return -((index * 0.7) % 3.2);
}

// ---------------------------------------------------------------------------
// D11：育兒房 ← 確認框文案（與 Web 逐字一致）
// ---------------------------------------------------------------------------

export const LEAVE_REMAINING_UNLIMITED_TEXT = '測試模式：緣分無上限';
export const LEAVE_REMAINING_EXHAUSTED_TEXT = '今日緣分次數已用完（0/3）';
export const LEAVE_TITLE_CHOSEN = '要帶牠回家嗎？';
export const LEAVE_TITLE_UNCHOSEN = '要先離開育兒房嗎？';
export const LEAVE_PRIMARY_CHOSEN = '選牠當伴伴';
export const LEAVE_PRIMARY_UNCHOSEN = '回暖暖育兒房';
export const LEAVE_SECONDARY_HAS_CHANCES = '尋找下一段緣分';
export const LEAVE_SECONDARY_EXHAUSTED = '明天繼續下一段緣分';

/** 剩餘次數文案：測試無上限／剩餘>0／剩餘===0；狀態不可得時回傳 null（不顯示）。 */
export function leaveRemainingText(status: R1LitterStatus | null): string | null {
  if (status === null) return null;
  if (status.testMode) return LEAVE_REMAINING_UNLIMITED_TEXT;
  if (status.remainingLitters > 0) return `今日還可尋找 ${status.remainingLitters} 次緣分`;
  return LEAVE_REMAINING_EXHAUSTED_TEXT;
}

export interface LeaveDialogCopy {
  readonly title: string;
  readonly remainingText: string | null;
  readonly primaryLabel: string;
  readonly secondaryLabel: string;
}

/** ← 確認框完整文案。次按鈕只看次數；任一次按鈕皆直接清除待選育兒房存檔並回「拾起你我緣分」。 */
export function leaveDialogCopy(chosen: boolean, status: R1LitterStatus | null): LeaveDialogCopy {
  const exhausted = status !== null && !status.testMode && status.remainingLitters <= 0;
  return {
    title: chosen ? LEAVE_TITLE_CHOSEN : LEAVE_TITLE_UNCHOSEN,
    remainingText: leaveRemainingText(status),
    primaryLabel: chosen ? LEAVE_PRIMARY_CHOSEN : LEAVE_PRIMARY_UNCHOSEN,
    secondaryLabel: exhausted ? LEAVE_SECONDARY_EXHAUSTED : LEAVE_SECONDARY_HAS_CHANCES,
  };
}
