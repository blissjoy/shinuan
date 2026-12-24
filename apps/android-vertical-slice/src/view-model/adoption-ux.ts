/**
 * 領養流程 UX 改版（#254 Stage 3）的純邏輯（與 Web `adoption-ux.ts` 行為對齊）：啟動分流、上次父母預設、
 * 存檔序列化／清除、「尋找下一段緣分」次數判斷、育兒房單擊聚焦／雙擊選取狀態、拉高站位。
 * 不 import react-native；儲存一律經注入的非同步 `KeyValueStorage`（實作為 AsyncStorage，見 `platform/session-store.ts`）。
 */
import { ADOPTION_SESSION_STORAGE_KEY, HOME_ANIMATION_AFTER_ADOPTION } from '@shinuan/adoption-flow';
import type { AdoptedPet, FlowAction, FlowState, KittenView, ParentPairView, R1LitterStatus } from '@shinuan/adoption-flow';
import { adoptKnownKitten, createInitialDailyLimits, validateGameState } from '@shinuan/game-core';
import type { GameEngine } from '@shinuan/game-core';

export const LAST_PARENTS_STORAGE_KEY = 'shinuan.vslice.lastParents.v1';
export const ADOPTED_STORAGE_KEY = 'shinuan.vslice.adoptedCat.v1';

export const NO_FREE_LITTER_REMINDER = '今日免費緣分已用完，請明天再來喔';
export const ABANDON_ROOM_TEXT = '還沒有選定伴伴，確定要離開育兒房嗎？這一胎將不會保留。';

/** 注入式非同步鍵值儲存（與 `platform/session-store.ts` 之 `KeyValueStorage` 結構相同）。 */
export interface AsyncKeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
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

// ---------------------------------------------------------------------------
// v2 存檔（#323 PR-2；D-263-33、37、38）：GameState 併入同一鍵、單次寫入
// ---------------------------------------------------------------------------

/** 外層存檔版本；鍵名仍為 `...adoptedCat.v1`（D-263-38）。與 `gameState.schemaVersion`（Game Core 版本）是兩個不同的版本號。 */
export const ADOPTED_SAVE_VERSION = 2;

/** 型別由 game-core 公開 API 推導，不新增 contracts 依賴（D-263-38）。 */
export type AdoptedGameState = ReturnType<GameEngine['getState']>;
export type AdoptedGameConfig = Parameters<typeof adoptKnownKitten>[0];

/** App 用的時鐘取樣（與 `@shinuan/adoption-flow` 的 `ClockSample` 相容的最小子集）。 */
export interface SaveClockSample {
  readonly wallMs: number;
  readonly timezoneOffsetMinutes: number;
}

export interface PersistedAdoptedV2 {
  readonly name: string;
  readonly kitten: KittenView;
  readonly gameState: AdoptedGameState;
}

/** v2 序列化：頂層 name 取 `pet.name`（唯一來源；頂層僅供舊版相容）。寫入前驗證 GameState。 */
export function serializeAdoptedV2(a: PersistedAdoptedV2): string {
  const gameState = validateGameState(a.gameState);
  return JSON.stringify({ adoptedSaveVersion: ADOPTED_SAVE_VERSION, name: gameState.pet.name, kitten: a.kitten, gameState });
}

function stableStringify(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  if (typeof v === 'object' && v !== null) {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

export type BuildGameStateResult =
  | { readonly ok: true; readonly state: AdoptedGameState; readonly quirksRebuilt: boolean }
  | { readonly ok: false; readonly reason: string };

/**
 * 由「名字＋小貓外觀」建立 GameState（新領養與舊存檔遷移共用，D-263-37）：
 * 父母 ID 取自 `kitten.kitten.genetics`；以 `adoptKnownKitten` 確定性重建，結果的 genetics／basePersonality 與存檔相符才採用重建的 quirks。
 * 不符（或查不到父母）時沿用存檔的外觀與個性、quirks 為空，只呼叫 `log`、不提示玩家。需求 100、積分 200、時間自 `sample` 起算。
 */
export function buildAdoptedGameState(
  config: AdoptedGameConfig,
  adopted: { readonly name: string; readonly kitten: KittenView },
  sample: SaveClockSample,
  log: (message: string) => void = () => undefined,
): BuildGameStateResult {
  const preview = adopted.kitten.kitten;
  const fatherId = preview.genetics.fatherPetId;
  const motherId = preview.genetics.motherPetId;
  const dailyLimits = createInitialDailyLimits(sample.wallMs, sample.timezoneOffsetMinutes);
  let built: ReturnType<typeof adoptKnownKitten> | null = null;
  if (typeof fatherId === 'string' && typeof motherId === 'string') {
    try {
      built = adoptKnownKitten(
        config,
        { dailyLimits },
        { kittenId: preview.kittenId, fatherParentId: fatherId, motherParentId: motherId, name: adopted.name },
        sample.wallMs,
      );
    } catch (e) {
      log(`adopted-save: 重建拋出例外（${e instanceof Error ? e.message : String(e)}）；沿用存檔外觀、quirks 為空`);
    }
  } else {
    log('adopted-save: 存檔缺父母 ID，無法重建隱藏特質；沿用存檔外觀、quirks 為空');
  }
  if (built !== null && built.ok) {
    const same =
      stableStringify(built.pet.genetics) === stableStringify(preview.genetics) &&
      stableStringify(built.pet.basePersonality) === stableStringify(preview.basePersonality);
    if (same) return { ok: true, state: built.state, quirksRebuilt: true };
    log('adopted-save: 重建結果與存檔的 genetics／basePersonality 不符；沿用存檔外觀、quirks 為空');
  } else if (built !== null) {
    log(`adopted-save: 重建失敗（${built.reason}）；沿用存檔外觀、quirks 為空`);
  }
  // 沿用存檔外觀：以任一預設父母取得合法 GameState 骨架，再覆寫 genetics／basePersonality／quirks。
  const parentPool = config.presetParents?.parents ?? [];
  const scaffoldFather = parentPool.find((p) => p.gender === 'male');
  const scaffoldMother = parentPool.find((p) => p.gender === 'female');
  if (scaffoldFather === undefined || scaffoldMother === undefined) return { ok: false, reason: 'PRESET_PARENTS_UNAVAILABLE' };
  let scaffold: ReturnType<typeof adoptKnownKitten>;
  try {
    scaffold = adoptKnownKitten(
      config,
      { dailyLimits },
      { kittenId: preview.kittenId, fatherParentId: scaffoldFather.parentId, motherParentId: scaffoldMother.parentId, name: adopted.name },
      sample.wallMs,
    );
  } catch (e) {
    return { ok: false, reason: `SCAFFOLD_FAILED: ${e instanceof Error ? e.message : String(e)}` };
  }
  if (!scaffold.ok) return { ok: false, reason: scaffold.reason };
  try {
    const state = validateGameState({
      ...scaffold.state,
      pet: { ...scaffold.state.pet, genetics: preview.genetics, basePersonality: preview.basePersonality, quirks: [] },
    });
    return { ok: true, state, quirksRebuilt: false };
  } catch (e) {
    return { ok: false, reason: `INVALID_SAVED_APPEARANCE: ${e instanceof Error ? e.message : String(e)}` };
  }
}

export type AdoptedSaveLoad =
  | { readonly kind: 'none' }
  | { readonly kind: 'corrupt' }
  /** 外層版本高於本 App 已知版本：不遷移、不覆寫。 */
  | { readonly kind: 'future'; readonly version: number }
  | { readonly kind: 'unmigratable'; readonly reason: string }
  | {
      readonly kind: 'ok';
      readonly adopted: AdoptedPet;
      readonly gameState: AdoptedGameState;
      /** 本次由 v1（或 v2 但 gameState 不可用）遷移建立。 */
      readonly migrated: boolean;
      /** 遷移後寫回 v2 失敗：以記憶體狀態繼續，呼叫端須提示「儲存失敗，請再試一次」（D-263-38）。 */
      readonly saveFailed: boolean;
    };

/**
 * 讀取領養存檔（單次讀、遷移時單次寫）。
 * 無鍵→none；解析失敗或缺 name／kittenId→corrupt；`adoptedSaveVersion` 大於 2→future；
 * v1→遷移並寫回 v2；v2 且 gameState 可驗證且 `pet.id === kittenId`→直接用；v2 但 gameState 缺失／不合→視同 v1 重新遷移（需求重置為剛領養）。
 */
export async function loadAdoptedSave(
  kv: AsyncKeyValueStorage,
  config: AdoptedGameConfig,
  sample: SaveClockSample,
  log: (message: string) => void = () => undefined,
): Promise<AdoptedSaveLoad> {
  let text: string | null;
  try {
    text = await kv.getItem(ADOPTED_STORAGE_KEY);
  } catch {
    return { kind: 'none' };
  }
  if (text === null) return { kind: 'none' };
  // D-263-40 (1)：先解析 JSON 並讀版本；較新版本存檔（即使缺 name／kittenId）一律回 future，不呼叫 parseAdopted、不覆寫。
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: 'corrupt' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { kind: 'corrupt' };
  const raw = parsed as Record<string, unknown>;
  const version = raw.adoptedSaveVersion;
  if (typeof version === 'number' && version > ADOPTED_SAVE_VERSION) return { kind: 'future', version };
  const adopted = parseAdopted(text);
  if (adopted === null) return { kind: 'corrupt' };
  // #323 PR-2 Codex R1：外觀與個性必須是物件，否則無法遷移，視為損毀（不寫、不拋例外）；排在 future 判斷之後，避免把較新版本存檔誤判為損毀而被覆寫。
  const preview = adopted.kitten.kitten as { readonly genetics?: unknown; readonly basePersonality?: unknown };
  if (typeof preview.genetics !== 'object' || preview.genetics === null) return { kind: 'corrupt' };
  if (typeof preview.basePersonality !== 'object' || preview.basePersonality === null) return { kind: 'corrupt' };
  if (version === ADOPTED_SAVE_VERSION && raw.gameState !== undefined) {
    try {
      const gameState = validateGameState(raw.gameState);
      if (gameState.pet.id === adopted.kitten.kitten.kittenId) {
        return { kind: 'ok', adopted: { ...adopted, name: gameState.pet.name }, gameState, migrated: false, saveFailed: false };
      }
      log('adopted-save: v2 的 pet.id 與 kittenId 不符，改以存檔外觀重新建立');
    } catch (e) {
      log(`adopted-save: v2 gameState 驗證失敗，改以存檔外觀重新建立（${e instanceof Error ? e.message : String(e)}）`);
    }
  }
  let built: BuildGameStateResult;
  try {
    built = buildAdoptedGameState(config, adopted, sample, log);
  } catch (e) {
    // #323 PR-2 Codex R1：存檔內容異常導致重建拋例外時，一律歸為 unmigratable，不讓例外逸出。
    const reason = `BUILD_THREW: ${e instanceof Error ? e.message : String(e)}`;
    log(`adopted-save: 重建拋出例外，視為無法遷移（${reason}）`);
    return { kind: 'unmigratable', reason };
  }
  if (!built.ok) return { kind: 'unmigratable', reason: built.reason };
  let saveFailed = false;
  try {
    await kv.setItem(ADOPTED_STORAGE_KEY, serializeAdoptedV2({ name: adopted.name, kitten: adopted.kitten, gameState: built.state }));
  } catch {
    saveFailed = true;
  }
  return { kind: 'ok', adopted, gameState: built.state, migrated: true, saveFailed };
}

/** D-263-40 (2)／P-10 B2：首頁四顆互動按鈕（摸頭、餵食、睡覺／醒來、喝水）的停用狀態；存檔版本較新鎖定時全部停用。 */
export function homeInteractionDisabled(futureLocked: boolean): {
  readonly pet: boolean;
  readonly eat: boolean;
  readonly sleep: boolean;
  readonly water: boolean;
} {
  return { pet: futureLocked, eat: futureLocked, sleep: futureLocked, water: futureLocked };
}

/** N8：點舞台本身（摸頭）是否停用；與摸頭按鈕同一旗標（取自 homeInteractionDisabled）。 */
export function homeStageTapDisabled(futureLocked: boolean): boolean {
  return homeInteractionDisabled(futureLocked).pet;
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
