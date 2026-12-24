/**
 * 定時詢問 Game Core 並把沒互動時的姿勢交給首頁（手機與網頁共用，#338；D-338-03 (7)）。
 * 計時器由呼叫端注入；同時間最多一次詢問，停止後不再回報。
 */
import type { HomePose } from './home-pose';

/** 首頁可見時最慢的詢問間隔。 */
export const DECISION_POLL_MS = 1000;
/** 決策即將到期時的最短間隔，避免連續詢問。 */
export const DECISION_POLL_MIN_MS = 50;

export interface PolledPose {
  readonly pose: HomePose;
  readonly nextAt: number | null;
  readonly now: number;
}

export interface DecisionPlayerDeps {
  /** 推進到現在並回傳姿勢（不寫存檔）；無法取得時回 null，畫面維持上一個姿勢。 */
  readonly poll: () => Promise<PolledPose | null>;
  readonly onPose: (pose: HomePose) => void;
  readonly setTimer: (fn: () => void, ms: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
  readonly onError?: (e: unknown) => void;
}

export interface DecisionPlayer {
  start(): void;
  stop(): void;
  /** 立即詢問一次（互動結算後）；未啟動時無作用。 */
  pollNow(): void;
}

export function createDecisionPlayer(deps: DecisionPlayerDeps): DecisionPlayer {
  let running = false;
  /** 每次 start／stop 遞增，讓已在途中的詢問失效。 */
  let generation = 0;
  let timer: unknown = null;
  let polling = false;

  const clear = (): void => {
    if (timer !== null) deps.clearTimer(timer);
    timer = null;
  };
  const schedule = (ms: number): void => {
    clear();
    timer = deps.setTimer(() => {
      timer = null;
      void run();
    }, ms);
  };
  const run = async (): Promise<void> => {
    if (!running) return;
    if (polling) return; // 途中的詢問結束後會重新開始
    clear();
    polling = true;
    const mine = generation;
    let delay = DECISION_POLL_MS;
    try {
      const r = await deps.poll();
      if (r !== null && running && mine === generation) {
        deps.onPose(r.pose);
        if (r.nextAt !== null) delay = Math.max(DECISION_POLL_MIN_MS, Math.min(delay, r.nextAt - r.now));
      }
    } catch (e) {
      deps.onError?.(e);
    } finally {
      polling = false;
    }
    if (!running) return;
    if (mine !== generation) {
      void run();
      return;
    }
    schedule(delay);
  };

  return {
    start: () => {
      if (running) return;
      running = true;
      generation += 1;
      void run();
    },
    pollNow: () => {
      if (!running) return;
      generation += 1; // 途中的詢問是結算前的結果，作廢後重問
      void run();
    },
    stop: () => {
      running = false;
      generation += 1;
      clear();
    },
  };
}
