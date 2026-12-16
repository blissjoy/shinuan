/**
 * R1 育種紀錄的 Android 儲存（#212 PR-3 段 B）：`@react-native-async-storage/async-storage`
 * 只允許出現在本檔（AC-18）。失敗一律以 Promise 拒絕傳出，由 `commitFlowResult` 轉成 `SESSION_PERSIST_FAILED`。
 * 本檔可在 Node 載入：套件只在預設綁定被呼叫時才延遲 require；測試注入 fake。
 */
import { ADOPTION_SESSION_STORAGE_KEY, type AdoptionSessionStore } from '@shinuan/adoption-flow';

export interface KeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

function defaultStorage(): KeyValueStorage {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require('@react-native-async-storage/async-storage') as { default: KeyValueStorage };
  return mod.default;
}

/** #254 Stage 3：UX 偏好／已領養貓存檔共用的 AsyncStorage 鍵值儲存（惰性載入套件；與 `AsyncKeyValueStorage` 結構相同）。 */
export const createUxKeyValueStorage = (): KeyValueStorage => ({
  getItem: (k) => defaultStorage().getItem(k),
  setItem: (k, v) => defaultStorage().setItem(k, v),
  removeItem: (k) => defaultStorage().removeItem(k),
});

export function createAsyncStorageSessionStore(storage: () => KeyValueStorage = defaultStorage): AdoptionSessionStore {
  return {
    load: () => storage().getItem(ADOPTION_SESSION_STORAGE_KEY),
    save: (text) => storage().setItem(ADOPTION_SESSION_STORAGE_KEY, text),
    clear: () => storage().removeItem(ADOPTION_SESSION_STORAGE_KEY),
  };
}

export interface StoreTimingHooks {
  onLoad?(ms: number, ok: boolean): void;
  onSave?(ms: number, ok: boolean): void;
}

/** 包一層計時（供 `read` 的 sessionLoad／sessionSave 欄位）；不改變成功／失敗語意。 */
export function instrumentSessionStore(store: AdoptionSessionStore, now: () => number, hooks: StoreTimingHooks): AdoptionSessionStore {
  const timed = async <T>(op: () => Promise<T>, report: ((ms: number, ok: boolean) => void) | undefined): Promise<T> => {
    const t0 = now();
    try {
      const r = await op();
      report?.(now() - t0, true);
      return r;
    } catch (e) {
      report?.(now() - t0, false);
      throw e;
    }
  };
  return {
    load: () => timed(() => store.load(), hooks.onLoad),
    save: (text) => timed(() => store.save(text), hooks.onSave),
    clear: () => store.clear(),
  };
}
