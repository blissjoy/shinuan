/**
 * #194（PIT-018）：卡牌 `<Image>` 已顯示張數紀錄（純 TS，可單測）。
 * 語意（po-decisions D7-1）：自上次 reset 以來，不同 kittenId 的卡牌 Image 至少 onLoad 過一次的數量；
 * 同 kittenId 重複 onLoad 不重算；onError 不計入；reset 歸零。
 */
export interface CardShownTracker {
  /** Image onLoad：記入該 kittenId（重複不重算）。 */
  markLoaded(kittenId: string): void;
  /** Image onError：刻意不計入（保留呼叫點供畫面端明確表達）。 */
  markError(kittenId: string): void;
  /** 目前已顯示張數（不同 kittenId 數）。 */
  count(): number;
  /** reset：歸零。 */
  reset(): void;
}

export function createCardShownTracker(): CardShownTracker {
  const shown = new Set<string>();
  return {
    markLoaded: (kittenId) => {
      shown.add(kittenId);
    },
    markError: () => {
      // onError 不計入 cardsShown
    },
    count: () => shown.size,
    reset: () => {
      shown.clear();
    },
  };
}

/** App 單例：KittenCard 回報、App `read` 讀取、`doReset` 歸零。 */
export const CARDS_SHOWN: CardShownTracker = createCardShownTracker();
