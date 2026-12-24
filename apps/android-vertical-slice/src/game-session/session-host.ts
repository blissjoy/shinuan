/**
 * #325 PR-2c：Game Session 持有者（純 TS，不 import react-native）。
 *
 * 模組層單例，讓 session 不隨 React 畫面卸載而消失（D-263-61 P-6 A'）；畫面與懸浮窗橋接都從這裡取用同一個 session。
 * - 已持有同一隻貓的 session 時一律沿用，不得另建，否則未存檔的推進與行為狀態會遺失。
 * - 畫面不在時不會自動讀存檔：沒有 session 就回 null，由橋接回安全決策。
 * - 重置與換貓：`clear()` 停用舊 session，等進行中的寫入結束後才可清除存檔。
 */
import { logEvent } from '../debug/deeplink';
import type { GameSession } from './game-session';

export interface SessionHost {
  /** 目前可用的 session；沒有或存檔版本較新而鎖住時為 null。 */
  getSession(): GameSession | null;
  /** 取得 `kittenId` 的 session：同一隻貓沿用，否則停用舊的並以 `create` 建立。鎖住時回 null 且不呼叫 `create`。 */
  ensure(kittenId: string, create: () => GameSession): GameSession | null;
  /** 停用並移除 session、解除鎖定；完成後才可清除存檔。 */
  clear(): Promise<void>;
  /** 存檔版本較新（D-263-39）：停用 session，不計需求與積分、不寫存檔；由 `clear()` 解除。 */
  lockForFutureSave(): void;
  isFutureLocked(): boolean;
  /** 橋接結算後通知畫面更新；回傳取消訂閱函式。 */
  subscribe(listener: (session: GameSession) => void): () => void;
  notifySettled(session: GameSession): void;
}

export function createSessionHost(log: (message: string) => void = () => undefined): SessionHost {
  let current: { readonly kittenId: string; readonly session: GameSession } | null = null;
  let futureLocked = false;
  const listeners = new Set<(session: GameSession) => void>();

  /** 所有已停用 session 的收尾；`clear()` 須連同先前換貓／鎖定時停用者一起等。 */
  let closing: Promise<void> = Promise.resolve();
  const drop = (): Promise<void> => {
    const old = current;
    current = null;
    if (old !== null) closing = Promise.all([closing, old.session.close()]).then(() => undefined);
    return closing;
  };

  return {
    getSession: () => current?.session ?? null,
    ensure: (kittenId, create) => {
      if (futureLocked) return null;
      if (current !== null && current.kittenId === kittenId) return current.session;
      void drop();
      const session = create();
      current = { kittenId, session };
      return session;
    },
    clear: () => {
      futureLocked = false;
      return drop();
    },
    lockForFutureSave: () => {
      futureLocked = true;
      void drop();
    },
    isFutureLocked: () => futureLocked,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notifySettled: (session) => {
      if (current?.session !== session) return;
      for (const listener of [...listeners]) {
        try {
          listener(session);
        } catch (e) {
          log(`session-host: 訂閱者例外（${e instanceof Error ? e.message : String(e)}）`);
        }
      }
    },
  };
}

/** App 內唯一的持有者。 */
export const sessionHost: SessionHost = createSessionHost((message) => logEvent('SESSION_HOST', { message }));
