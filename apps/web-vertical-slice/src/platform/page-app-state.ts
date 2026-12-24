/** 頁面可見狀態 → 共用養成流程的前景／背景事件（與手機 AppState 同義）：可見＝active，隱藏＝background。 */
import type { TickerAppState } from '@shinuan/pet-session';

interface PageDocument {
  readonly visibilityState: string;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
  removeEventListener(type: 'visibilitychange', fn: () => void): void;
}
interface PageWindow {
  addEventListener(type: 'pageshow', fn: (event: { readonly persisted: boolean }) => void): void;
  removeEventListener(type: 'pageshow', fn: (event: { readonly persisted: boolean }) => void): void;
}

export function createPageAppState(doc: PageDocument, win: PageWindow): TickerAppState {
  const read = (): string => (doc.visibilityState === 'visible' ? 'active' : 'background');
  return {
    get currentState() {
      return read();
    },
    addEventListener: (_type, listener) => {
      const onVisibility = (): void => listener(read());
      // 由瀏覽器返回快取恢復時不一定有 visibilitychange。
      const onShow = (event: { readonly persisted: boolean }): void => {
        if (event.persisted) listener(read());
      };
      doc.addEventListener('visibilitychange', onVisibility);
      win.addEventListener('pageshow', onShow);
      return {
        remove: () => {
          doc.removeEventListener('visibilitychange', onVisibility);
          win.removeEventListener('pageshow', onShow);
        },
      };
    },
  };
}
