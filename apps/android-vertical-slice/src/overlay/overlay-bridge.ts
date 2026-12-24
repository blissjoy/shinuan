/**
 * 放養到桌面（Android 透明懸浮窗）之 RN 端橋接與純 TS 狀態機（#248 Stage 2）。
 *
 * - 狀態機 {@link createOverlayController} 不 import react-native，所有外部能力（原生模組、資產準備、
 *   通知權限、事件訂閱）皆由 {@link OverlayDeps} 注入，Node Vitest 可直接以 mock 測試。
 * - 原生模組為 `NativeModules.ShinuanOverlay`（OverlayModule.kt）；事件為 `ShinuanOverlayStateChanged`。
 * - 規則：D2 放養／在家互斥（放養中不可再啟動）、D4 啟動成功後留在 App、「去桌面看牠」才 moveAppToBackground、
 *   D7 原生為單一真相（冷啟動與回前景呼叫 refresh）、POST_NOTIFICATIONS 被拒仍可放養。
 * - 純視覺開關：不呼叫 GameEngine.dispatch、不寫存檔。
 */

// tsconfig 為 `types: []`，自行宣告 Metro 的 require（僅用於延遲載入 react-native，使 Node 測試可載入本檔）。
declare const require: (id: string) => any;

export const OVERLAY_MODULE_NAME = 'ShinuanOverlay';
export const OVERLAY_EVENT = 'ShinuanOverlayStateChanged';
export const ERR_OVERLAY_PERMISSION = 'E_OVERLAY_PERMISSION';
/** #325 PR-2c：懸浮窗向 App 詢問行為決策；payload 為請求 JSON 字串。 */
export const BEHAVIOR_REQUEST_EVENT = 'ShinuanBehaviorRequest';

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

export interface OverlayKitten {
  readonly kittenId: string;
  readonly kittenName: string;
  readonly body: OverlayBody;
}

export interface OverlayDeps {
  readonly native: OverlayNative;
  /** 準備當前領養貓的資產（失敗拋錯）。 */
  readonly prepareAssets: (kitten: OverlayKitten) => Promise<OverlayAssetPayload>;
  /** 請求 POST_NOTIFICATIONS（Android 13+）；回傳是否已授權，不得拋錯阻擋放養（D7）。 */
  readonly requestNotificationPermission: () => Promise<boolean>;
  /** 訂閱原生狀態事件，回傳取消訂閱函式。 */
  readonly subscribe: (listener: (e: OverlayStateEvent) => void) => () => void;
}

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

export type StartResult = { readonly ok: true } | { readonly ok: false; readonly reason: 'permission' | 'busy' | 'error'; readonly error?: string };

export interface OverlayController {
  getState(): OverlayState;
  subscribe(listener: (s: OverlayState) => void): () => void;
  /** 以原生狀態為單一真相同步（冷啟動、AppState 回前景；同時重檢權限）。 */
  refresh(): Promise<void>;
  start(kitten: OverlayKitten): Promise<StartResult>;
  /** 叫牠回家。 */
  stop(): Promise<void>;
  /** 去桌面看牠（D4）。僅放養中有效。 */
  goToDesktop(): Promise<void>;
  openPermissionSettings(): Promise<void>;
  /** 重設／清除紀錄前呼叫：放養中才停止；回傳是否有執行停止。 */
  stopIfRunning(): Promise<boolean>;
  /** 切換格線；原生存在則呼叫 updateGridPreset（放養中即時套用）。 */
  setGridPreset(preset: PerchGridPresetId): Promise<void>;
  /** 預覽格線 5 秒；權限未開時降級為授權提示。 */
  previewGrid(): Promise<void>;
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

  const set = (patch: Partial<OverlayState>): void => {
    state = { ...state, ...patch };
    for (const l of [...listeners]) l(state);
  };

  const applyStatus = (running: boolean, kittenId: string | null): void => {
    // 原生為單一真相；啟動／停止進行中不被事件打斷，結果由呼叫端收斂。
    if (state.phase === 'starting' || state.phase === 'stopping') return;
    set({ phase: running ? 'running' : 'idle', kittenId: running ? kittenId : null });
  };

  const unsubscribeNative = deps.subscribe((e) => {
    if (disposed) return;
    if (state.phase === 'stopping' && !e.running) {
      set({ phase: 'idle', kittenId: null });
      return;
    }
    applyStatus(e.running, e.kittenId);
  });

  return {
    getState: () => state,
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },

    async refresh() {
      try {
        const [st, can] = await Promise.all([deps.native.getOverlayStatus(), deps.native.canDrawOverlays()]);
        if (disposed) return;
        applyStatus(st.running, st.kittenId);
        // 從系統設定返回後權限已開 → 自動清除提示
        if (can && state.permissionRequired) set({ permissionRequired: false });
      } catch (e) {
        if (!disposed) set({ error: `同步放養狀態失敗：${msg(e)}` });
      }
    },

    async start(kitten) {
      if (state.phase !== 'idle') return { ok: false, reason: 'busy' }; // D2：互斥
      set({ phase: 'starting', error: null });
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
        const assets = await deps.prepareAssets(kitten);
        await deps.native.prepareOverlayAssets(assets.rivSource, JSON.stringify(assets.slotFileUris));
        await deps.native.startOverlay(JSON.stringify({ kittenId: kitten.kittenId, kittenName: kitten.kittenName, presetId: state.gridPreset, body: kitten.body }));
        set({ phase: 'running', kittenId: kitten.kittenId });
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
    },

    async stop() {
      if (state.phase === 'idle' || state.phase === 'stopping') return;
      set({ phase: 'stopping', error: null });
      try {
        await deps.native.stopOverlay();
        set({ phase: 'idle', kittenId: null });
      } catch (e) {
        // 停止失敗：以原生實況為準，避免畫面與原生不一致
        set({ phase: 'idle', error: `叫回失敗：${msg(e)}` });
        await this.refresh();
      }
    },

    async goToDesktop() {
      if (state.phase !== 'running') return;
      try {
        await deps.native.moveAppToBackground();
      } catch (e) {
        set({ error: `無法回到桌面：${msg(e)}` });
      }
    },

    async openPermissionSettings() {
      try {
        await deps.native.openOverlayPermissionSettings();
      } catch (e) {
        set({ error: `無法開啟系統設定：${msg(e)}` });
      }
    },

    async stopIfRunning() {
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
        if (!st.running) return false;
        set({ phase: 'running' });
      }
      await this.stop();
      if (state.error !== null || state.phase !== 'idle') {
        throw new Error(state.error ?? '懸浮窗未能停止');
      }
      return true;
    },

    async setGridPreset(preset) {
      if (!GRID_PRESET_IDS.includes(preset)) return;
      set({ gridPreset: preset });
      if (!deps.native.updateGridPreset) return;
      try {
        await deps.native.updateGridPreset(preset);
      } catch (e) {
        // 未授權時原生拒絕；選擇已記錄於 JS，下次 startOverlay 以 presetId 傳入，不視為錯誤。
        if (!isPermissionError(e) && !disposed) set({ error: `切換格線失敗：${msg(e)}` });
      }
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

    dispose() {
      disposed = true;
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

function rnSubscribe(listener: (e: OverlayStateEvent) => void): () => void {
  const rn = require('react-native') as {
    NativeModules: Record<string, unknown>;
    NativeEventEmitter: new (m: unknown) => { addListener(name: string, cb: (e: OverlayStateEvent) => void): { remove(): void } };
  };
  const mod = rn.NativeModules[OVERLAY_MODULE_NAME];
  if (!mod) return () => undefined;
  const sub = new rn.NativeEventEmitter(mod).addListener(OVERLAY_EVENT, listener);
  return () => sub.remove();
}

/** #325 PR-2c：訂閱行為決策請求；原生模組不存在時不訂閱。 */
export function rnSubscribeBehaviorRequest(listener: (payload: unknown) => void): () => void {
  const rn = require('react-native') as {
    NativeModules: Record<string, unknown>;
    NativeEventEmitter: new (m: unknown) => { addListener(name: string, cb: (payload: unknown) => void): { remove(): void } };
  };
  const mod = rn.NativeModules[OVERLAY_MODULE_NAME];
  if (!mod) return () => undefined;
  const sub = new rn.NativeEventEmitter(mod).addListener(BEHAVIOR_REQUEST_EVENT, listener);
  return () => sub.remove();
}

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
export function createRnOverlayDeps(prepareAssets: OverlayDeps['prepareAssets']): OverlayDeps | null {
  const native = getRnOverlayNative();
  if (!native) return null;
  return { native, prepareAssets, requestNotificationPermission: rnRequestNotificationPermission, subscribe: rnSubscribe };
}
