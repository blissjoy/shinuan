/**
 * 前景定時推進與危急旗標推送的純函式（#325 PR-2a 批 2b，D-263-61 P-7 T1、D-263-62）。
 *
 * - `createForegroundTicker`：App 在前景（AppState 'active'）時每 60 秒呼叫一次 `onTick`；背景時停止，回前景重啟。
 *   計時器與 AppState 皆由呼叫端注入，本檔不依賴 React Native。
 * - `createCriticalPusher`：只在 Game Core `display.isHealthCritical` 值改變（或舞台重建後重送）時才推給舞台；
 *   不以健康數值自行判斷危急。
 */

export const FOREGROUND_TICK_MS = 60_000;

export interface TickerAppState {
  readonly currentState: string | null | undefined;
  addEventListener(type: 'change', listener: (state: string) => void): { remove(): void };
}

export interface ForegroundTickerDeps {
  readonly appState: TickerAppState;
  readonly setInterval: (fn: () => void, ms: number) => unknown;
  readonly clearInterval: (handle: unknown) => void;
  readonly onTick: () => void;
  readonly intervalMs?: number;
}

export interface ForegroundTicker {
  dispose(): void;
}

export function createForegroundTicker(deps: ForegroundTickerDeps): ForegroundTicker {
  const ms = deps.intervalMs ?? FOREGROUND_TICK_MS;
  let handle: unknown = null;
  let running = false;
  const start = (): void => {
    if (running) return;
    running = true;
    handle = deps.setInterval(deps.onTick, ms);
  };
  const stop = (): void => {
    if (!running) return;
    running = false;
    deps.clearInterval(handle);
    handle = null;
  };
  if (deps.appState.currentState === 'active') start();
  const sub = deps.appState.addEventListener('change', (st) => {
    if (st === 'active') start();
    else stop();
  });
  return {
    dispose: () => {
      stop();
      sub.remove();
    },
  };
}

export interface CriticalPusher {
  /** 傳入 Game Core 的 display.isHealthCritical；值與上次已送達者相同則不推。 */
  sync(value: boolean): Promise<void>;
  /** 舞台重建後清除「已送達」記錄，下次 sync 一律重送。 */
  reset(): void;
}

export function createCriticalPusher(push: (value: boolean) => Promise<unknown>): CriticalPusher {
  let delivered: boolean | null = null;
  return {
    async sync(value) {
      if (delivered === value) return;
      const r = await push(value);
      // 舞台尚未就緒時 push 回 null：不記錄為已送達，待下次 sync／舞台就緒後再送。
      if (r !== null && r !== undefined) delivered = value;
    },
    reset() {
      delivered = null;
    },
  };
}
