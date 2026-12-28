import { ADOPTED_CARD } from './home-toolbar';

/** 領養完成畫面何時關閉（手機與網頁共用，#404）：貓準備好且至少顯示 `ms` 才關；先點過的，貓一準備好就關。 */
export interface AdoptedCardTimer {
  /** 貓家舞台是否已就緒，或確定載入失敗（要讓玩家看到錯誤）；換貓重新載入時會變回 false。 */
  settled(value: boolean): void;
  tap(): void;
  dispose(): void;
}

export function createAdoptedCardTimer(deps: {
  readonly setTimer: (fn: () => void, ms: number) => unknown;
  readonly clearTimer: (handle: unknown) => void;
  readonly onDone: () => void;
}): AdoptedCardTimer {
  let settled = false;
  /** 已顯示夠久，或玩家點過。 */
  let mayClose = false;
  let ended = false;
  const dispose = (): void => {
    ended = true;
    deps.clearTimer(minTimer);
    deps.clearTimer(maxTimer);
  };
  const close = (): void => {
    if (ended) return;
    dispose();
    deps.onDone();
  };
  const allowClose = (): void => {
    mayClose = true;
    if (settled) close();
  };
  const minTimer = deps.setTimer(allowClose, ADOPTED_CARD.ms);
  const maxTimer = deps.setTimer(close, ADOPTED_CARD.maxMs);
  return {
    settled: (value) => {
      settled = value;
      if (settled && mayClose) close();
    },
    tap: allowClose,
    dispose,
  };
}
