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
  // N5：只有明確為 background 才不啟動；null／'unknown'／'inactive' 皆視為前景。
  if (deps.appState.currentState !== 'background') start();
  const sub = deps.appState.addEventListener('change', (st) => {
    if (st === 'background') stop();
    else start();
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

/** N1：push 失敗（含同步拋出）時呼叫 onError 記錄、不記為已送達、不向外拋出。 */
export function createCriticalPusher(push: (value: boolean) => Promise<unknown>, onError?: (e: unknown) => void): CriticalPusher {
  let delivered: boolean | null = null;
  return {
    async sync(value) {
      if (delivered === value) return;
      try {
        const r = await push(value);
        // 舞台尚未就緒時 push 回 null：不記錄為已送達，待下次 sync／舞台就緒後再送。
        if (r !== null && r !== undefined) delivered = value;
      } catch (e) {
        onError?.(e);
      }
    },
    reset() {
      delivered = null;
    },
  };
}

export interface TickRunnerDeps<S, R> {
  /** 經 session 既有佇列執行（單一寫入者）。 */
  readonly enqueue: <T>(job: () => Promise<T>) => Promise<T>;
  readonly sample: () => Promise<S>;
  /** 只能是「記憶體推進」（不寫存檔）；測試以此斷言 onTick 不碰會寫存檔的方法。 */
  readonly advanceInMemory: (sample: S) => Promise<R>;
  readonly onResult: (r: R) => void;
  readonly isDisposed: () => boolean;
  readonly onError?: (e: unknown) => void;
}

/**
 * 前景 tick 的主體（N6、N7）：上一個 tick 仍在執行（含佇列中）時略過新 tick；卸載後不再回報結果；
 * 任何失敗都以 onError 記錄，不留下未處理 rejection。
 */
export function createTickRunner<S, R>(deps: TickRunnerDeps<S, R>): () => Promise<void> {
  let running = false;
  return async () => {
    if (running || deps.isDisposed()) return;
    running = true;
    try {
      await deps.enqueue(async () => {
        if (deps.isDisposed()) return;
        let s: S;
        try {
          s = await deps.sample();
        } catch (e) {
          // Codex R1 NB：取樣失敗略過本次 tick，但交 onError 留下診斷記錄。
          deps.onError?.(e);
          return;
        }
        const r = await deps.advanceInMemory(s);
        if (deps.isDisposed()) return;
        deps.onResult(r);
      });
    } catch (e) {
      deps.onError?.(e);
    } finally {
      running = false;
    }
  };
}
