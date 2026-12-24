/**
 * R1 育種紀錄的 Web 儲存（#212 PR-3）：`localStorage` 只允許出現在本檔（AC-18）。
 * 失敗一律以例外／Promise 拒絕傳出，由 `commitFlowResult` 轉成 `SESSION_PERSIST_FAILED`。
 */
import { ADOPTION_SESSION_STORAGE_KEY, type AdoptionSessionStore } from '@shinuan/adoption-flow';
import { ADOPTED_STORAGE_KEY, type AsyncKeyValueStorage, type ExternalSaveDeps } from '@shinuan/pet-session';
import type { KeyValueStorage } from '../view-model/adoption-ux';

/** 注入式鍵值儲存的瀏覽器實作（上次父母、已領養貓）；`localStorage` 仍只出現在本檔。 */
export function createBrowserKeyValueStorage(): KeyValueStorage {
  return {
    getItem: (key) => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
    removeItem: (key) => window.localStorage.removeItem(key),
  };
}

/** 共用養成流程用的非同步介面；例外一律以 Promise 拒絕傳出。 */
export function toAsyncStorage(kv: KeyValueStorage): AsyncKeyValueStorage {
  return {
    getItem: async (key) => kv.getItem(key),
    setItem: async (key, value) => kv.setItem(key, value),
    removeItem: async (key) => kv.removeItem(key),
  };
}

/** 其他分頁改了領養存檔（瀏覽器只通知「其他」分頁）；換貓或清除時重新載入頁面。 */
export function createBrowserExternalSave(): ExternalSaveDeps {
  return {
    subscribe: (onChange) => {
      const listener = (event: StorageEvent): void => {
        // key 為 null：整個儲存空間被清空。
        if (event.key === ADOPTED_STORAGE_KEY || event.key === null) onChange();
      };
      window.addEventListener('storage', listener);
      return () => window.removeEventListener('storage', listener);
    },
    onReplaced: () => window.location.reload(),
  };
}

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
