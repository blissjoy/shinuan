/**
 * R1 育種紀錄的 Web 儲存（#212 PR-3）：`localStorage` 只允許出現在本檔（AC-18）。
 * 失敗一律以例外／Promise 拒絕傳出，由 `commitFlowResult` 轉成 `SESSION_PERSIST_FAILED`。
 */
import { ADOPTION_SESSION_STORAGE_KEY, type AdoptionSessionStore } from '@shinuan/adoption-flow';

export function createLocalStorageSessionStore(): AdoptionSessionStore {
  return {
    load: () => Promise.resolve(window.localStorage.getItem(ADOPTION_SESSION_STORAGE_KEY)),
    save: (text) => {
      window.localStorage.setItem(ADOPTION_SESSION_STORAGE_KEY, text);
      return Promise.resolve();
    },
    clear: () => {
      window.localStorage.removeItem(ADOPTION_SESSION_STORAGE_KEY);
      return Promise.resolve();
    },
  };
}
