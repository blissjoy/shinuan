/**
 * #325 PR-2c 批 3：懸浮窗行為橋接的安裝與 App 端接線（純 TS，不直接 import react-native）。
 *
 * - 安裝一次、與畫面是否掛載無關（由 `index.js` 載入時呼叫）；原生模組不存在或缺方法時只記日誌。
 * - App 畫面與橋接共用 `sessionHost` 的同一個 session；畫面卸載不清除。
 * - 重置與換貓經 {@link SessionLifecycle.release}：完成後才可清除或寫入存檔。
 */
import { sessionHost, type SessionHost } from '../game-session/session-host';
import { logEvent } from '../debug/deeplink';
import type { AdoptedSaveLoad } from '../view-model/adoption-ux';
import { createBehaviorBridgeHandler } from './behavior-bridge-handler';
import { getRnOverlayNative, rnSubscribeBehaviorRequest, type OverlayNative } from './overlay-bridge';

export interface BehaviorBridgeInstallDeps {
  readonly native: Pick<OverlayNative, 'submitBehaviorDecision'> | null;
  /** 訂閱 `ShinuanBehaviorRequest`；payload 為請求 JSON 字串。 */
  readonly subscribe: (listener: (payload: unknown) => void) => () => void;
  readonly host: SessionHost;
  readonly log: (message: string) => void;
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** 每個安裝器只會訂閱一次；回傳值表示橋接是否已安裝。不會拋錯。 */
export function createBehaviorBridgeInstaller(): (deps: BehaviorBridgeInstallDeps) => boolean {
  let installed = false;
  return (deps) => {
    if (installed) return true;
    const { native, log } = deps;
    try {
      if (native === null) {
        log('未安裝：沒有懸浮窗原生模組');
        return false;
      }
      if (typeof native.submitBehaviorDecision !== 'function') {
        log('未安裝：原生模組缺 submitBehaviorDecision');
        return false;
      }
      const handler = createBehaviorBridgeHandler({ host: deps.host, log });
      deps.subscribe((payload) => {
        if (typeof payload !== 'string') {
          log('請求不是字串，略過');
          return;
        }
        void handler
          .handle(payload)
          .then((reply) => {
            // 以 native 為接收者呼叫；回覆為 null（請求不處理）時不呼叫。
            if (reply !== null) native.submitBehaviorDecision?.(reply);
          })
          .catch((e: unknown) => log(`回覆失敗（${errorText(e)}）`));
      });
      installed = true;
      return true;
    } catch (e) {
      log(`安裝失敗（${errorText(e)}）`);
      return false;
    }
  };
}

const installOnce = createBehaviorBridgeInstaller();

/** App 進入點呼叫；任何失敗只記日誌，不得讓 App 啟動失敗。 */
export function installRnBehaviorBridge(): void {
  const log = (message: string): void => logEvent('BEHAVIOR_BRIDGE', { message });
  try {
    installOnce({ native: getRnOverlayNative(), subscribe: rnSubscribeBehaviorRequest, host: sessionHost, log });
  } catch (e) {
    log(`安裝失敗（${errorText(e)}）`);
  }
}

/** 畫面掛載（或領養的貓改變）時，session 的取得方式。 */
export type SessionAttach =
  /** 存檔版本較新：鎖住。 */
  | 'future'
  /** 持有者已有同一隻貓：沿用目前數值，不以較舊的存檔覆蓋。 */
  | 'reuse'
  /** 以啟動時讀到的存檔建立。 */
  | 'boot'
  /** 新領養：建立 GameState 並寫存檔。 */
  | 'create';

export function planSessionAttach(input: {
  readonly bootSave: AdoptedSaveLoad | null;
  readonly heldPetId: string | null;
  readonly adoptedId: string;
}): SessionAttach {
  const { bootSave, heldPetId, adoptedId } = input;
  if (bootSave?.kind === 'future') return 'future';
  if (heldPetId === adoptedId) return 'reuse';
  if (bootSave?.kind === 'ok' && bootSave.adopted.kitten.kitten.kittenId === adoptedId) return 'boot';
  return 'create';
}

export interface SessionLifecycle {
  /** 重置／換貓：停用 session 並作廢先前的建立工作；完成（含進行中的寫入）後才可清除或寫入存檔。 */
  release(): Promise<void>;
  /** 取得查詢函式：此後未再 `release` 時回 true。 */
  token(): () => boolean;
  /** 畫面端的存檔寫入；之後的 `release` 會等它結束。 */
  write(job: () => Promise<void>): Promise<void>;
}

export function createSessionLifecycle(host: SessionHost): SessionLifecycle {
  let generation = 0;
  let writing: Promise<unknown> = Promise.resolve();
  return {
    release: () => {
      generation += 1;
      return Promise.all([writing, host.clear()]).then(() => undefined);
    },
    token: () => {
      const mine = generation;
      return () => mine === generation;
    },
    write: (job) => {
      const run = job();
      writing = Promise.all([writing, run.catch(() => undefined)]);
      return run;
    },
  };
}

/** App 內唯一的生命週期（模組層：畫面卸載重開仍是同一個）。 */
export const sessionLifecycle: SessionLifecycle = createSessionLifecycle(sessionHost);
