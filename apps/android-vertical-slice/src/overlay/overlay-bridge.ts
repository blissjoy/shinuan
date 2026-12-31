/**
 * 放養到桌面（Android 透明懸浮窗）之 RN 端橋接與純 TS 狀態機（#248 Stage 2）。
 *
 * - 狀態機 {@link createOverlayController} 不 import react-native，所有外部能力（原生模組、資產準備、
 *   通知權限、事件訂閱）皆由 {@link OverlayDeps} 注入，Node Vitest 可直接以 mock 測試。
 * - 原生模組為 `NativeModules.ShinuanOverlay`（OverlayModule.kt）；事件為 `ShinuanOverlayStateChanged`。
 * - 規則：D2 放養／在家互斥（放養中不可再啟動）、從 App 送牠出門成功後直接退到手機桌面（#395；失敗或缺權限留在 App）、
 *   D7 原生為單一真相（冷啟動與回前景呼叫 refresh）、POST_NOTIFICATIONS 被拒仍可放養。
 * - 純視覺開關：不呼叫 GameEngine.dispatch、不寫存檔；自己出門的判定與回家的記錄由呼叫端注入（#370）。
 */

import type { DiaryReturn, HomeReturnReason, HomeStay } from '@shinuan/pet-session';
import type { KeyValueStorage } from '../platform/session-store';

// tsconfig 為 `types: []`，自行宣告 Metro 的 require（僅用於延遲載入 react-native，使 Node 測試可載入本檔）。
declare const require: (id: string) => any;

export const OVERLAY_MODULE_NAME = 'ShinuanOverlay';
export const OVERLAY_EVENT = 'ShinuanOverlayStateChanged';
export const ERR_OVERLAY_PERMISSION = 'E_OVERLAY_PERMISSION';
/** #325 PR-2c：懸浮窗向 App 詢問行為決策；payload 為請求 JSON 字串。 */
export const BEHAVIOR_REQUEST_EVENT = 'ShinuanBehaviorRequest';
/** #370：App 在背景時進入新的出門判定時段。 */
export const OUTING_SLOT_EVENT = 'ShinuanOutingSlot';
/** #405：貓回家後的停留時間到（由 `scheduleOutAgain` 排定）。 */
export const OUT_AGAIN_EVENT = 'ShinuanOutAgain';
/** 原生自行停止且算貓回家的原因（CatOverlayService.kt）：通知上的「叫牠回家」、拖進小房子、自己回家吃喝或玩球。 */
export const RETURN_REASONS: Readonly<Record<string, HomeReturnReason | undefined>> = {
  'notification-stop': 'called',
  'drag-home': 'called',
  'self-feeding': 'self_feeding',
  'self-toy': 'self_toy',
};

/** 桌面跳台格線預設（Step 2 D2）：4x5 / 4x6（預設）/ 5x6。 */
export type PerchGridPresetId = '4x5' | '4x6' | '5x6';
export const DEFAULT_GRID_PRESET: PerchGridPresetId = '4x6';
export const GRID_PRESET_IDS: readonly PerchGridPresetId[] = ['4x5', '4x6', '5x6'];

export interface OverlayNativeStatus {
  readonly running: boolean;
  readonly kittenId: string | null;
}

export interface OverlayStateEvent extends OverlayNativeStatus {
  readonly reason: string;
}

/** 原生 OverlayModule 的 JS 介面（與 OverlayModule.kt 的 @ReactMethod 一一對應）。 */
export interface OverlayNative {
  canDrawOverlays(): Promise<boolean>;
  openOverlayPermissionSettings(): Promise<void>;
  moveAppToBackground(): Promise<void>;
  prepareOverlayAssets(rivSource: string, slotFileUrisJson: string): Promise<string>;
  startOverlay(configJson: string): Promise<void>;
  stopOverlay(): Promise<void>;
  getOverlayStatus(): Promise<OverlayNativeStatus>;
  /** Step 2：放養中即時套用格線；未放養時原生記住供下次啟動。舊版 APK 可能不存在。 */
  updateGridPreset?(presetId: string): Promise<void>;
  /** Step 2：5 秒非互動格線預覽（未放養亦可）。舊版 APK 可能不存在。 */
  previewGrid?(presetId: string): Promise<void>;
  /** #325 PR-2c：行為決策回覆（JSON 字串）。舊版 APK 可能不存在。 */
  submitBehaviorDecision?(replyJson: string): void;
  /** 放養通知內文（#380）。舊版 APK 可能不存在。 */
  updateStatusText?(text: string): void;
  /** 指定毫秒後以 `OUT_AGAIN_EVENT` 通知一次；重新排定會取代前一次，開始放養即取消。舊版 APK 可能不存在。 */
  scheduleOutAgain?(delayMs: number): void;
  /** 讀取原生暫存的回家紀錄（#421），不刪除。舊版 APK 可能不存在。 */
  getPendingReturns?(): Promise<readonly { readonly kittenId: string; readonly reason: string; readonly at: number }[]>;
  /** 刪除時間不晚於 `through` 的暫存回家紀錄；之後才發生的留著。 */
  clearPendingReturns?(through: number): Promise<void>;
}

/** 把 App 可能沒收到的回家紀錄交給 `save`（日記用實際時間補記），成功才刪除，失敗留到下次再補；不影響需求結算與停留。 */
export async function takePendingReturns(
  native: Pick<OverlayNative, 'getPendingReturns' | 'clearPendingReturns'> | null,
  save: (returns: readonly DiaryReturn[]) => Promise<boolean>,
): Promise<void> {
  const stored = (await native?.getPendingReturns?.()) ?? [];
  if (stored.length === 0) return;
  const returns = stored.flatMap(({ kittenId, reason, at }): DiaryReturn[] => {
    const how = RETURN_REASONS[reason];
    return how === undefined ? [] : [{ kittenId, how, at }];
  });
  if (await save(returns)) await native?.clearPendingReturns?.(Math.max(...stored.map((r) => r.at)));
}

export interface OverlayAssetPayload {
  /** 已驗 SHA-256 的 .riv：base64 字串或 `file://` 路徑。 */
  readonly rivSource: string;
  /** `{ uniqueName: file://… }` × 17。 */
  readonly slotFileUris: Readonly<Record<string, string>>;
}

/** 體型版面（SHINUAN-FIX-349）：骨架切換值與點擊範圍位移（畫布比例），由 `overlayBodyOf` 產生後原樣交給原生。 */
export interface OverlayBody {
  readonly shapeIndex: number;
  readonly otherDy: number;
  readonly torsoDy: number;
}

/** 決定貓身範圍的外觀名稱（#264），原生端據此縮放懸浮窗；未知或缺漏時原生端取全部款式的聯集。 */
export interface OverlayLook {
  readonly body: string;
  readonly head: string;
  readonly tail: string;
  /** 開始放養時的體型等級，同時決定視窗大小與點擊範圍；等級 0 不帶。放養圖須用同一個等級製作。 */
  readonly bodyLevel?: 1 | 2;
}

export interface OverlayKitten {
  readonly kittenId: string;
  readonly kittenName: string;
  readonly body: OverlayBody;
  readonly look: OverlayLook;
}

export interface OverlayDeps {
  readonly native: OverlayNative;
  /** 準備當前領養貓的資產（失敗拋錯）。 */
  readonly prepareAssets: (kitten: OverlayKitten) => Promise<OverlayAssetPayload>;
  /** 請求 POST_NOTIFICATIONS（Android 13+）；回傳是否已授權，不得拋錯阻擋放養（D7）。 */
  readonly requestNotificationPermission: () => Promise<boolean>;
  /** 訂閱原生狀態事件，回傳取消訂閱函式。 */
  readonly subscribe: (listener: (e: OverlayStateEvent) => void) => () => void;
  /** 即將啟動放養；完成後才啟動。 */
  readonly onDeparting?: (() => Promise<void>) | undefined;
  /**
   * 貓回家了：玩家叫回（App 按鈕或通知按鈕）或自己回來吃喝、玩球；重置、換貓、系統造成的停止不通知。
   * 回傳回家時刻與停留時間，自己回來時據以再出門；`null` 為沒有記錄成功，留在家照時段判定。
   */
  readonly onReturnedHome?: ((kittenId: string, how: HomeReturnReason) => Promise<HomeStay | null>) | undefined;
  /** 懸浮窗實際開啟後呼叫；`byItself` 為自動出門或再出門，否則是玩家手動放養。 */
  readonly onWentOut?: ((kittenId: string, byItself: boolean) => void) | undefined;
  /** 現在的 unix 毫秒，須與回家時刻同一時鐘；預設裝置時間。 */
  readonly now?: (() => number) | undefined;
  /** 記住玩家選的格線；未提供時只在本次執行有效。 */
  readonly gridPresetStore?: GridPresetStore | undefined;
}

/** 格線選擇屬於裝置設定，不放進貓的存檔（#421）。 */
export const GRID_PRESET_STORAGE_KEY = 'shinuan.vslice.overlayGridPreset.v1';

export interface GridPresetStore {
  /** 沒有紀錄或內容無效時為 null。 */
  load(): Promise<PerchGridPresetId | null>;
  save(preset: PerchGridPresetId): Promise<void>;
}

export const createGridPresetStore = (kv: Pick<KeyValueStorage, 'getItem' | 'setItem'>): GridPresetStore => ({
  async load() {
    const saved = await kv.getItem(GRID_PRESET_STORAGE_KEY);
    return GRID_PRESET_IDS.find((id) => id === saved) ?? null;
  },
  save: (preset) => kv.setItem(GRID_PRESET_STORAGE_KEY, preset),
});

export type OverlayPhase = 'idle' | 'starting' | 'running' | 'stopping';

export interface OverlayState {
  readonly phase: OverlayPhase;
  readonly kittenId: string | null;
  /** 為 true 時 UI 顯示「需開啟顯示在其他應用程式上層」提示與「前往系統設定」按鈕。 */
  readonly permissionRequired: boolean;
  /** POST_NOTIFICATIONS 被拒：仍可放養，UI 附註回 App 點「叫牠回家」。 */
  readonly notificationDenied: boolean;
  readonly error: string | null;
  /** 目前選擇的桌面跳台格線（預設 '4x6'）。 */
  readonly gridPreset: PerchGridPresetId;
}

export type StartResult = { readonly ok: true } | { readonly ok: false; readonly reason: 'permission' | 'busy' | 'stopped' | 'error'; readonly error?: string };

/** 觸發出門判定的時機：進入背景、進入新時段、回家後停留時間到。 */
export type OutingTrigger = 'background' | 'slot' | 'out_again';

export interface OutingChecks {
  readonly inBackground: () => boolean;
  /** 一般時段判定；傳入有沒有懸浮窗權限。 */
  readonly checkSlot: (permitted: boolean) => Promise<boolean>;
  /** 吃完再出門的條件檢查。 */
  readonly checkAgain: (permitted: boolean) => Promise<boolean>;
}

export interface OverlayController {
  getState(): OverlayState;
  subscribe(listener: (s: OverlayState) => void): () => void;
  /** 以原生狀態為單一真相同步（冷啟動、AppState 回前景；同時重檢權限）。 */
  refresh(): Promise<void>;
  start(kitten: OverlayKitten): Promise<StartResult>;
  /**
   * 貓自己出門（#370）：在家時才以 `decide`（傳入有沒有懸浮窗權限）判定，成立即啟動；回傳是否已出門。
   * 不詢問權限、不顯示錯誤；失敗時貓留在家並向上拋錯，供呼叫端記錄。
   */
  startOuting(kitten: OverlayKitten, decide: (permitted: boolean) => Promise<boolean>): Promise<boolean>;
  /**
   * 判定貓要不要自己出門並啟動，經 `startOuting`。自己回家吃喝或回家玩後，先等停留時間到再檢查一次（#405），等待期間不做一般時段判定；
   * 到時 App 在前景就留到下次進入背景。
   */
  tryOuting(trigger: OutingTrigger, kitten: OverlayKitten | null, checks: OutingChecks): Promise<boolean>;
  /** 玩家叫牠回家。啟動途中呼叫會等啟動收尾後停下。 */
  stop(): Promise<void>;
  /**
   * 貓答應回家玩（`throwToy('away')` 的結果）：結束桌面顯示，並自回家時刻起算 `stay`，到時可再出門。
   * Game Core 已記錄回家，這裡不呼叫 `onReturnedHome`。回傳貓是否已在家；停止失敗時回 false（原因在 `error`），不排再出門。
   */
  returnToPlay(kittenId: string, stay: HomeStay): Promise<boolean>;
  openPermissionSettings(): Promise<void>;
  /** 重設／清除紀錄前呼叫：放養中才停止；回傳是否有執行停止。 */
  stopIfRunning(): Promise<boolean>;
  /** 切換格線；原生存在則呼叫 updateGridPreset（放養中即時套用）。 */
  setGridPreset(preset: PerchGridPresetId): Promise<void>;
  /** 預覽格線 5 秒；權限未開時降級為授權提示。 */
  previewGrid(): Promise<void>;
  /** 放養通知內文（#380）：啟動時一併帶給原生，放養中有變才更新；`null` 為尚無數值。 */
  setStatusText(text: string | null): void;
  dispose(): void;
}

export const INITIAL_OVERLAY_STATE: OverlayState = {
  phase: 'idle',
  kittenId: null,
  permissionRequired: false,
  notificationDenied: false,
  error: null,
  gridPreset: DEFAULT_GRID_PRESET,
};

/** 首頁丟玩具時貓在哪裡；沒有放養功能（`undefined`）時一律在家。 */
export function outingPhaseOf(phase: OverlayPhase | undefined): 'home' | 'out' | 'busy' {
  if (phase === 'running') return 'out';
  return phase === 'starting' || phase === 'stopping' ? 'busy' : 'home';
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function isPermissionError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === ERR_OVERLAY_PERMISSION;
}

export function createOverlayController(deps: OverlayDeps): OverlayController {
  let state: OverlayState = INITIAL_OVERLAY_STATE;
  const listeners = new Set<(s: OverlayState) => void>();
  let disposed = false;

  let statusText: string | null = null;
  let sentStatusText: string | null = null;
  const syncStatusText = (): void => {
    if (state.phase !== 'running' || statusText === null || statusText === sentStatusText) return;
    sentStatusText = statusText;
    deps.native.updateStatusText?.(statusText);
  };

  const set = (patch: Partial<OverlayState>): void => {
    state = { ...state, ...patch };
    syncStatusText();
    for (const l of [...listeners]) l(state);
  };

  let gridChosen = false;
  let gridSaved: Promise<void> = Promise.resolve();
  /** 讀不到就維持預設；讀取途中玩家已改選則以玩家為準。 */
  const gridLoaded = deps.gridPresetStore?.load().then(
    (saved) => {
      if (saved !== null && !gridChosen && !disposed) set({ gridPreset: saved });
    },
    () => undefined,
  );

  /** 進行中的一次啟動：`cancelled` 為途中被要求停止，`ended` 為送出啟動後原生又回報停止。 */
  let launch: { cancelled: boolean; ended: boolean; done: Promise<unknown> } | null = null;

  /** 在「啟動中」執行 `job`；結束後才讓等待中的停止繼續。 */
  const runLaunch = <T>(job: () => Promise<T>): Promise<T> => {
    const run = { cancelled: false, ended: false, done: Promise.resolve() as Promise<unknown> };
    launch = run;
    set({ phase: 'starting' });
    const result = job().finally(() => {
      if (launch === run) launch = null;
    });
    run.done = result.catch(() => undefined);
    return result;
  };

  const now = deps.now ?? Date.now;
  /** 回家後等著再出門；`dueAt` 為停留結束的時刻（取得停留時間前為無限大），`due` 為已到時。只存在記憶體。 */
  let again: { readonly kittenId: string; dueAt: number; due: boolean } | null = null;

  /** 開始等待；取得停留時間後由原生計時。期間已取消或重新等待就不排定。 */
  const waitAtHome = async (kittenId: string, staying: Promise<HomeStay | null> | HomeStay | undefined): Promise<void> => {
    const wait = { kittenId, dueAt: Infinity, due: false };
    again = wait;
    const stay = await Promise.resolve(staying).catch(() => null);
    if (again !== wait) return;
    if (!stay) {
      again = null;
      return;
    }
    wait.dueAt = stay.returnedAt + stay.stayMs;
    // 裝置時間往回調時，最多等一次完整的停留時間。
    deps.native.scheduleOutAgain?.(Math.min(Math.max(0, wait.dueAt - now()), stay.stayMs));
  };

  /** 準備資產並啟動；途中被停止則回到在家並回 false。只能在 `runLaunch` 內呼叫。 */
  const sendOut = async (kitten: OverlayKitten, byItself: boolean): Promise<boolean> => {
    const run = launch!;
    again = null;
    if (gridLoaded) await gridLoaded;
    const assets = await deps.prepareAssets(kitten);
    await deps.native.prepareOverlayAssets(assets.rivSource, JSON.stringify(assets.slotFileUris));
    await deps.onDeparting?.();
    let out = false;
    if (!run.cancelled) {
      run.ended = false;
      sentStatusText = statusText;
      await deps.native.startOverlay(
        JSON.stringify({ kittenId: kitten.kittenId, kittenName: kitten.kittenName, presetId: state.gridPreset, body: kitten.body, look: kitten.look, ...(statusText !== null && { statusText }) }),
      );
      out = !run.ended || (await deps.native.getOverlayStatus()).running;
    }
    set(out ? { phase: 'running', kittenId: kitten.kittenId } : { phase: 'idle', kittenId: null });
    if (out) deps.onWentOut?.(kitten.kittenId, byItself);
    return out;
  };

  const applyStatus = (running: boolean, kittenId: string | null): void => {
    // 原生為單一真相；啟動／停止進行中不被事件打斷，結果由呼叫端收斂。
    if (state.phase === 'starting' || state.phase === 'stopping') return;
    set({ phase: running ? 'running' : 'idle', kittenId: running ? kittenId : null });
  };

  const unsubscribeNative = deps.subscribe((e) => {
    if (disposed) return;
    const how = RETURN_REASONS[e.reason];
    if (!e.running && how !== undefined && state.phase !== 'stopping' && e.kittenId !== null) {
      again = null;
      const stay = deps.onReturnedHome?.(e.kittenId, how);
      if (how === 'self_feeding' || how === 'self_toy') void waitAtHome(e.kittenId, stay);
    }
    if (launch !== null) launch.ended = !e.running;
    if (state.phase === 'stopping' && !e.running) {
      set({ phase: 'idle', kittenId: null });
      return;
    }
    applyStatus(e.running, e.kittenId);
  });

  const refresh = async (): Promise<void> => {
    try {
      const [st, can] = await Promise.all([deps.native.getOverlayStatus(), deps.native.canDrawOverlays()]);
      if (disposed) return;
      applyStatus(st.running, st.kittenId);
      // 從系統設定返回後權限已開 → 自動清除提示
      if (can && state.permissionRequired) set({ permissionRequired: false });
    } catch (e) {
      if (!disposed) set({ error: `同步放養狀態失敗：${msg(e)}` });
    }
  };

  const cancelLaunch = async (): Promise<void> => {
    while (launch !== null) {
      launch.cancelled = true;
      await launch.done;
    }
  };

  /** 停止放養；回傳貓是否已在家。 */
  const halt = async (): Promise<boolean> => {
    await cancelLaunch();
    if (state.phase !== 'running') return state.phase === 'idle';
    set({ phase: 'stopping', error: null });
    try {
      await deps.native.stopOverlay();
      set({ phase: 'idle', kittenId: null });
      return true;
    } catch (e) {
      // 停止失敗：以原生實況為準，避免畫面與原生不一致
      set({ phase: 'idle', error: `叫回失敗：${msg(e)}` });
      await refresh();
      return false;
    }
  };

  const startOuting: OverlayController['startOuting'] = async (kitten, decide) => {
    if (state.phase !== 'idle') return false;
    return runLaunch(async () => {
      try {
        const [st, can] = await Promise.all([deps.native.getOverlayStatus(), deps.native.canDrawOverlays()]);
        if (st.running) {
          set({ phase: 'running', kittenId: st.kittenId }); // 畫面尚未同步：貓本來就在外面
          return false;
        }
        if (await decide(can)) return await sendOut(kitten, true);
        set({ phase: 'idle' });
        return false;
      } catch (e) {
        set({ phase: 'idle', kittenId: null });
        throw e;
      }
    });
  };

  return {
    getState: () => state,
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },

    refresh,

    async start(kitten) {
      if (state.phase !== 'idle') return { ok: false, reason: 'busy' }; // D2：互斥
      again = null;
      set({ error: null });
      return runLaunch(async (): Promise<StartResult> => {
        try {
          const can = await deps.native.canDrawOverlays();
          if (!can) {
            set({ phase: 'idle', permissionRequired: true });
            return { ok: false, reason: 'permission' };
          }
          set({ permissionRequired: false });
          let granted = false;
          try {
            granted = await deps.requestNotificationPermission();
          } catch {
            granted = false;
          }
          set({ notificationDenied: !granted });
          if (!(await sendOut(kitten, false))) return { ok: false, reason: 'stopped' };
          if (launch?.cancelled) return { ok: true }; // 啟動途中已被叫回，留在 App
          try {
            await deps.native.moveAppToBackground();
          } catch (e) {
            set({ error: `無法回到桌面：${msg(e)}` }); // 貓已經出門，只是 App 還在前面
          }
          return { ok: true };
        } catch (e) {
          if (isPermissionError(e)) {
            set({ phase: 'idle', kittenId: null, permissionRequired: true });
            return { ok: false, reason: 'permission' };
          }
          const error = `放養失敗：${msg(e)}`;
          set({ phase: 'idle', kittenId: null, error });
          return { ok: false, reason: 'error', error };
        }
      });
    },

    startOuting,

    async tryOuting(trigger, kitten, { inBackground, checkSlot, checkAgain }) {
      if (again !== null && again.kittenId !== kitten?.kittenId) again = null; // 已重置或換貓
      if (kitten === null) return false;
      const wait = again;
      if (wait === null) return trigger === 'out_again' ? false : startOuting(kitten, checkSlot);
      if (trigger === 'out_again' || now() >= wait.dueAt) wait.due = true; // 休眠時原生計時會停，另以時刻判斷
      if (!wait.due || !inBackground() || state.phase !== 'idle') return false;
      let keep = false;
      try {
        return await startOuting(kitten, async (permitted) => {
          const go = await checkAgain(permitted);
          keep = !go && !inBackground(); // 檢查途中回到前景：留到下次進入背景
          return go && again === wait; // 途中可能已取消
        });
      } finally {
        if (again === wait && !keep) again = null; // 只檢查一次，失敗不重試
      }
    },

    async stop() {
      again = null;
      if (state.phase === 'idle' || state.phase === 'stopping') return;
      await cancelLaunch();
      // 還沒出門就取消不算叫回，不能用掉之後的出門時段。
      const kittenId = state.phase === 'running' ? state.kittenId : null;
      if ((await halt()) && kittenId !== null) deps.onReturnedHome?.(kittenId, 'called');
    },

    async returnToPlay(kittenId, stay) {
      again = null;
      const home = await halt();
      if (home && !disposed) void waitAtHome(kittenId, stay);
      return home;
    },

    async openPermissionSettings() {
      try {
        await deps.native.openOverlayPermissionSettings();
      } catch (e) {
        set({ error: `無法開啟系統設定：${msg(e)}` });
      }
    },

    async stopIfRunning() {
      again = null;
      await cancelLaunch();
      if (state.phase === 'idle') {
        // 事件可能尚未到：再以原生實況確認一次，避免孤兒懸浮窗；查詢失敗時向上拋錯，不得誤判為「未執行」
        let st: { readonly running: boolean };
        try {
          st = await deps.native.getOverlayStatus();
        } catch (e) {
          const error = `無法確認放養狀態：${msg(e)}`;
          set({ error });
          throw new Error(error);
        }
        await cancelLaunch(); // 查詢期間貓可能剛好要自己出門
        if (state.phase === 'idle') {
          if (!st.running) return false;
          set({ phase: 'running' });
        }
      }
      if (!(await halt())) throw new Error(state.error ?? '懸浮窗未能停止');
      return true;
    },

    async setGridPreset(preset) {
      if (!GRID_PRESET_IDS.includes(preset)) return;
      gridChosen = true;
      set({ gridPreset: preset });
      // 依選擇順序寫入，連續切換時留下的一定是最後一次。
      gridSaved = gridSaved.then(() => deps.gridPresetStore?.save(preset)).catch((e: unknown) => {
        if (!disposed) set({ error: `格線設定未能儲存：${msg(e)}` });
      });
      if (!deps.native.updateGridPreset) return gridSaved;
      try {
        await deps.native.updateGridPreset(preset);
      } catch (e) {
        // 未授權時原生拒絕；選擇已記錄於 JS，下次 startOverlay 以 presetId 傳入，不視為錯誤。
        if (!isPermissionError(e) && !disposed) set({ error: `切換格線失敗：${msg(e)}` });
      }
      await gridSaved;
    },

    async previewGrid() {
      if (!deps.native.previewGrid) {
        set({ error: '此版本不支援格線預覽，請更新 App' });
        return;
      }
      try {
        const can = await deps.native.canDrawOverlays();
        if (!can) {
          set({ permissionRequired: true });
          return;
        }
        set({ permissionRequired: false, error: null });
        await deps.native.previewGrid(state.gridPreset);
      } catch (e) {
        if (isPermissionError(e)) {
          set({ permissionRequired: true });
          return;
        }
        set({ error: `預覽格線失敗：${msg(e)}` });
      }
    },

    setStatusText(text) {
      statusText = text;
      syncStatusText();
    },

    dispose() {
      disposed = true;
      again = null;
      unsubscribeNative();
      listeners.clear();
    },
  };
}

// ---------------------------------------------------------------------------
// RN 端預設相依（延遲載入 react-native；Node 測試不會呼叫）
// ---------------------------------------------------------------------------

/** 取得原生模組；非 Android 或 APK 未含模組時回傳 null（UI 隱藏放養入口）。 */
export function getRnOverlayNative(): OverlayNative | null {
  const rn = require('react-native') as { NativeModules: Record<string, unknown>; Platform: { OS: string } };
  if (rn.Platform.OS !== 'android') return null;
  return (rn.NativeModules[OVERLAY_MODULE_NAME] as OverlayNative | undefined) ?? null;
}

/** 訂閱原生模組事件；原生模組不存在時不訂閱。 */
function rnSubscribeEvent<T>(event: string, listener: (payload: T) => void): () => void {
  const rn = require('react-native') as {
    NativeModules: Record<string, unknown>;
    NativeEventEmitter: new (m: unknown) => { addListener(name: string, cb: (payload: T) => void): { remove(): void } };
  };
  const mod = rn.NativeModules[OVERLAY_MODULE_NAME];
  if (!mod) return () => undefined;
  const sub = new rn.NativeEventEmitter(mod).addListener(event, listener);
  return () => sub.remove();
}

/** #325 PR-2c：訂閱行為決策請求。 */
export const rnSubscribeBehaviorRequest = (listener: (payload: unknown) => void): (() => void) => rnSubscribeEvent(BEHAVIOR_REQUEST_EVENT, listener);

/** #370：訂閱「背景中進入新的出門判定時段」。 */
export const rnSubscribeOutingSlot = (listener: () => void): (() => void) => rnSubscribeEvent(OUTING_SLOT_EVENT, listener);

/** #405：訂閱「回家後停留時間到」。 */
export const rnSubscribeOutAgain = (listener: () => void): (() => void) => rnSubscribeEvent(OUT_AGAIN_EVENT, listener);

async function rnRequestNotificationPermission(): Promise<boolean> {
  const rn = require('react-native') as {
    Platform: { OS: string; Version: number | string };
    PermissionsAndroid: { PERMISSIONS: Record<string, string>; RESULTS: Record<string, string>; request(p: string): Promise<string> };
  };
  if (rn.Platform.OS !== 'android' || Number(rn.Platform.Version) < 33) return true; // 13 以前無執行期通知權限
  const perm = rn.PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  if (!perm) return true;
  const r = await rn.PermissionsAndroid.request(perm);
  return r === rn.PermissionsAndroid.RESULTS.GRANTED;
}

/** 建立 RN 預設相依；原生模組不存在時回傳 null。 */
export function createRnOverlayDeps({ prepareAssets, onDeparting, onReturnedHome, onWentOut, gridPresetStore }: Pick<OverlayDeps, 'prepareAssets' | 'onDeparting' | 'onReturnedHome' | 'onWentOut' | 'gridPresetStore'>): OverlayDeps | null {
  const native = getRnOverlayNative();
  if (!native) return null;
  return {
    native,
    prepareAssets,
    requestNotificationPermission: rnRequestNotificationPermission,
    subscribe: (listener) => rnSubscribeEvent(OVERLAY_EVENT, listener),
    onDeparting,
    onReturnedHome,
    onWentOut,
    gridPresetStore,
  };
}
