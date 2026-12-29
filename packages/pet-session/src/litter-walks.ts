/**
 * 何時讓貓走去貓砂盆（#416；手機與網頁共用）。只決定時機，走路與中止由首頁控制器負責。
 *
 * - 剛上完廁所：事件晚於本次回前景的第一個樣本，且到處理當下不超過 90 秒才走一次；沒走成不補。
 * - 太久沒清：每 2 分鐘走一次；當下走不了時，下次詢問再試。
 */
import type { GameEngineResult } from '@shinuan/game-core';

/** 前景每 60 秒推進一次，超過這個時間的事件不算剛發生。 */
export const LITTER_EVENT_FRESH_MS = 90_000;
/** 太久沒清時，兩次走去貓砂盆的間隔。 */
export const LITTER_OVERDUE_WALK_MS = 120_000;

export interface LitterWalkStage {
  /** 走去貓砂盆；現在不能走時回 false。 */
  readonly visit: () => boolean;
  /** 立即停止正在進行的走動。 */
  readonly cancel: () => void;
}

export interface LitterWalks {
  /** 每次重設遞增；詢問開始時記下，供 `polled` 認出重設前取的樣本。 */
  epoch(): number;
  /** 詢問動作時的樣本；重設後的第一次即為本次回前景的起點。 */
  polled(epoch: number, owner: unknown, now: number, events: GameEngineResult['events'], overdue: boolean): void;
  /** 前景定時推進產生的事件；還沒有起點時忽略。 */
  ticked(owner: unknown, now: number, events: GameEngineResult['events']): void;
  /** 畫面換好姿勢後呼叫：該走就走。 */
  play(): void;
  /** 只停止正在進行的走動（剛開啟減少動態）。 */
  halt(): void;
  /** 停止走動，還沒走的不再補；開啟、換貓、進背景與離開首頁時呼叫。 */
  reset(): void;
}

export function createLitterWalks(stage: LitterWalkStage): LitterWalks {
  let epoch = 0;
  let since: { readonly owner: unknown; readonly at: number } | null = null;
  let now = 0;
  let usedAt: number | null = null;
  let overdueFrom: number | null = null;

  const reset = (): void => {
    epoch++;
    since = null;
    usedAt = null;
    overdueFrom = null;
    stage.cancel();
  };
  const ticked: LitterWalks['ticked'] = (owner, at, events) => {
    if (since === null || since.owner !== owner) return;
    now = at;
    for (const ev of events) if (ev.type === 'LitterBoxUsed' && ev.timestamp > since.at) usedAt = ev.timestamp;
  };

  return {
    epoch: () => epoch,
    polled: (startedIn, owner, at, events, overdue) => {
      if (startedIn !== epoch) return;
      if (since !== null && since.owner !== owner) reset();
      if (since === null || at < since.at) {
        since = { owner, at };
        usedAt = null;
      }
      ticked(owner, at, events);
      if (!overdue) overdueFrom = null;
      else if (overdueFrom === null || at < overdueFrom) overdueFrom = at;
    },
    ticked,
    play: () => {
      const fresh = usedAt !== null && now - usedAt <= LITTER_EVENT_FRESH_MS;
      usedAt = null;
      const due = overdueFrom !== null && now - overdueFrom >= LITTER_OVERDUE_WALK_MS;
      if ((fresh || due) && stage.visit() && overdueFrom !== null) overdueFrom = now;
    },
    halt: () => stage.cancel(),
    reset,
  };
}
