/**
 * #325 PR-2c 批 3：懸浮窗行為橋接的安裝與 App 端接線（純 TS，不直接 import react-native）。
 *
 * - 安裝一次、與畫面是否掛載無關（由 `index.js` 載入時呼叫）；原生模組不存在或缺方法時只記日誌。
 * - App 畫面與橋接共用 `sessionHost` 的同一個 session；畫面卸載不清除。
 * - 重置與換貓經 `sessionLifecycle.release`：完成後才可清除或寫入存檔。
 */
import { VIEW_MODEL_HEALTH_CRITICAL_BELOW } from '@shinuan/game-core';
import type { CatCue, SessionHost } from '@shinuan/pet-session';
import { sessionHost } from '../game-session/session-host';
import { logEvent } from '../debug/deeplink';
import { createBehaviorBridgeHandler, type RoamingHabit } from './behavior-bridge-handler';
import { createUxKeyValueStorage } from '../platform/session-store';
import { createHomeToyCountStore, type HomeToyCountStore } from './home-toy-count';
import { roamingHabits } from './roaming-habits';
import { roamingSfx } from './roaming-sfx';
import { getRnOverlayNative, rnSubscribeBehaviorRequest, type OverlayNative } from './overlay-bridge';

/** `bridge-fault` 測試指令的狀態（D-263-82 Q2）。 */
export type BridgeFault = { readonly kind: 'off' } | { readonly kind: 'stop' } | { readonly kind: 'delay'; readonly ms: number };

/** `health-test` 開啟時，健康顯示視為此值。 */
export const HEALTH_TEST_VALUE = 39;

/**
 * 測試指令的狀態：只存在記憶體（重開 App 即恢復），預設無作用。
 * 健康覆寫只在讀取顯示值時套用，不改 `PetState`，不影響結算與存檔。
 */
export interface BridgeTestControls {
  setFault(fault: BridgeFault): void;
  setHealthTest(enabled: boolean): void;
  /** 送出回覆前呼叫；`delay` 時同步忙等（背景時 JS 計時器會暫停），回傳 false 表示不送。 */
  beforeReply(): boolean;
  displayCritical(actual: boolean): boolean;
  displayNeeds<T extends { readonly health: number }>(needs: T): T;
}

const monotonicNow = (): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

export function createBridgeTestControls(now: () => number = monotonicNow): BridgeTestControls {
  let fault: BridgeFault = { kind: 'off' };
  let healthTest = false;
  return {
    setFault: (next) => {
      fault = next;
    },
    setHealthTest: (enabled) => {
      healthTest = enabled;
    },
    beforeReply: () => {
      if (fault.kind === 'stop') return false;
      if (fault.kind === 'delay') {
        const until = now() + fault.ms;
        while (now() < until) {
          // 同步忙等。
        }
      }
      return true;
    },
    displayCritical: (actual) => (healthTest ? HEALTH_TEST_VALUE < VIEW_MODEL_HEALTH_CRITICAL_BELOW : actual),
    displayNeeds: (needs) => (healthTest ? { ...needs, health: HEALTH_TEST_VALUE } : needs),
  };
}

/** App 內唯一的測試指令狀態（只由測試工具旗標為真時的 deep link 改變）。 */
export const bridgeTestControls: BridgeTestControls = createBridgeTestControls();

export interface BehaviorBridgeInstallDeps {
  readonly native: Pick<OverlayNative, 'submitBehaviorDecision'> | null;
  /** 訂閱 `ShinuanBehaviorRequest`；payload 為請求 JSON 字串。 */
  readonly subscribe: (listener: (payload: unknown) => void) => () => void;
  readonly host: SessionHost;
  readonly log: (message: string) => void;
  /** 玩家點了桌面上的貓時的貓叫。 */
  readonly onCat?: (cue: CatCue) => void;
  readonly onHabit?: (petId: string, habit: RoamingHabit) => void;
  readonly homeToyCount?: HomeToyCountStore;
  /** 測試指令注入點；未提供即無作用。 */
  readonly testControls?: Pick<BridgeTestControls, 'beforeReply' | 'displayCritical'>;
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
      const handler = createBehaviorBridgeHandler({
        host: deps.host,
        log,
        ...(deps.onCat ? { onCat: deps.onCat } : {}),
        ...(deps.onHabit ? { onHabit: deps.onHabit } : {}),
        ...(deps.homeToyCount ? { homeToyCount: deps.homeToyCount } : {}),
        ...(deps.testControls ? { displayCritical: deps.testControls.displayCritical } : {}),
      });
      deps.subscribe((payload) => {
        if (typeof payload !== 'string') {
          log('請求不是字串，略過');
          return;
        }
        void handler
          .handle(payload)
          .then((reply) => {
            // 以 native 為接收者呼叫；回覆為 null（請求不處理）時不呼叫。
            if (reply !== null && (deps.testControls?.beforeReply() ?? true)) native.submitBehaviorDecision?.(reply);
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
    installOnce({
      native: getRnOverlayNative(),
      subscribe: rnSubscribeBehaviorRequest,
      host: sessionHost,
      log,
      onCat: roamingSfx.play,
      onHabit: roamingHabits.count,
      homeToyCount: createHomeToyCountStore(createUxKeyValueStorage()),
      testControls: bridgeTestControls,
    });
  } catch (e) {
    log(`安裝失敗（${errorText(e)}）`);
  }
}
