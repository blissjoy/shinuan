/** 雙擊頭部的時間窗，含端點（PRD §8.B.1-A）；手機首頁、網頁首頁與桌面放養共用。 */
export const DOUBLE_TAP_WINDOW_MS = 800;

/** 判斷兩次有效摸頭是否構成雙擊；時間一律由呼叫端傳入點擊當下的裝置時間。 */
export interface DoubleTap {
  /** 這一下是不是第 2 下；時鐘倒退（時間早於第 1 下）不算。 */
  isSecond(at: number): boolean;
  /** 摸頭結算後記錄：有效且不是第 2 下才成為新的第 1 下。 */
  note(at: number, executed: boolean): void;
  /** 摸了別的部位、換貓或時鐘重置：重新起算。 */
  reset(): void;
}

export function createDoubleTap(): DoubleTap {
  let firstAt: number | null = null;
  const isSecond = (at: number): boolean => firstAt !== null && at >= firstAt && at - firstAt <= DOUBLE_TAP_WINDOW_MS;
  return {
    isSecond,
    note: (at, executed) => {
      firstAt = executed && !isSecond(at) ? at : null;
    },
    reset: () => {
      firstAt = null;
    },
  };
}
