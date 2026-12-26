/**
 * Deep link 指令 → App 動作之對映（純 TS＋依賴注入，Node 可測；不 import react-native）。
 * 每個指令處理結果一律以 log 輸出（事件名 `DEEPLINK_RESULT`，資料含 cmd、ok、error／data）。
 *
 * 參數約定：seed 用 `value`（亦接受 `seed`）；pair 用 `father`、`mother`；adopt 用 `name`（缺省由 App 用預設名）。
 * #212 PR-3：`r1-test-mode`（`value=on|off`）與 `r1-clear` 會改育種紀錄，測試工具旗標為假時一律回
 * `TEST_TOOLS_DISABLED`（不呼叫 App 動作）；`r1-status`、`litter-digest` 為唯讀。
 * #325 PR-2c：`bridge-fault`（`value=stop|delay|off`，delay 另需 `ms`=1～1000 整數）與 `health-test`（`value=on|off`）
 * 同樣只在測試工具旗標為真時呼叫 App 動作。
 * #292 D5：`side-bench`（`coat=short|long`、`runs` 預設 3）同樣受旗標限制；不需 App 狀態，未注入時直接用 `runSideBench`。
 */

import type { BridgeFault } from '../overlay/behavior-bridge-install';
import type { ParsedDeepLink } from './deeplink';
import { runSideBench } from './side-benchmark';

/** `bridge-fault` 的延遲上限（毫秒）；延遲以同步忙等實作，不可過長。 */
export const BRIDGE_FAULT_MAX_DELAY_MS = 1000;

function parseBridgeFault(params: Readonly<Record<string, string>>): BridgeFault | string {
  const v = (params.value ?? '').toLowerCase();
  if (v === 'stop' || v === 'off') return { kind: v };
  if (v !== 'delay') return '參數 value 必須為 stop、delay 或 off';
  const raw = params.ms ?? '';
  const ms = Number(raw);
  if (!/^\d+$/.test(raw) || ms < 1 || ms > BRIDGE_FAULT_MAX_DELAY_MS) return `參數 ms 必須為 1～${BRIDGE_FAULT_MAX_DELAY_MS} 的整數`;
  return { kind: 'delay', ms };
}

export type HomeCmd = 'pet' | 'eat' | 'sleep' | 'wake' | 'water';

export type ActionOutcome = { ok: true; data?: unknown } | { ok: false; error: string };

export interface DeepLinkActions {
  seed(seed: string): ActionOutcome | Promise<ActionOutcome>;
  pair(fatherId: string | undefined, motherId: string | undefined): ActionOutcome | Promise<ActionOutcome>;
  reset(): ActionOutcome | Promise<ActionOutcome>;
  adopt(name: string | undefined): ActionOutcome | Promise<ActionOutcome>;
  home(action: HomeCmd): ActionOutcome | Promise<ActionOutcome>;
  read(): ActionOutcome | Promise<ActionOutcome>;
  rect(): ActionOutcome | Promise<ActionOutcome>;
  /** #190／D21：重走流程停在小貓卡牌畫面（LITTER_RESULT），回傳 { step, kittens }；卡牌圖載入進度由 `read` 的 cardsDone 輪詢。 */
  litter?(): ActionOutcome | Promise<ActionOutcome>;
  /** #190：原生解碼 vs TS decodePng 比對（params：from、count）。 */
  verifyDecode?(params: Readonly<Record<string, string>>): ActionOutcome | Promise<ActionOutcome>;
  /** #190：原生編碼寫檔讀回 vs 輸入 RGBA 比對（params：from、count）。 */
  verifyEncode?(params: Readonly<Record<string, string>>): ActionOutcome | Promise<ActionOutcome>;
  /** #212 PR-3：目前 R1 狀態（測試模式、剩餘胎數、待領養胎、紀錄來源）；唯讀。 */
  r1Status?(): ActionOutcome | Promise<ActionOutcome>;
  /** #212 PR-3：開／關測試模式（只在測試工具旗標為真時由 handler 呼叫）。 */
  r1TestMode?(enabled: boolean): ActionOutcome | Promise<ActionOutcome>;
  /** #212 PR-3：清除育種紀錄（只在測試工具旗標為真時由 handler 呼叫）。 */
  r1Clear?(): ActionOutcome | Promise<ActionOutcome>;
  /** #212 PR-3：目前一胎的 seed、隻數與內容摘要雜湊；唯讀。 */
  litterDigest?(): ActionOutcome | Promise<ActionOutcome>;
  /** #325 PR-2c：讓懸浮窗橋接回覆停止／延遲／恢復（只在測試工具旗標為真時呼叫）。 */
  bridgeFault?(fault: BridgeFault): ActionOutcome | Promise<ActionOutcome>;
  /** #325 PR-2c：健康顯示暫視為危急值／還原（只在測試工具旗標為真時呼叫）。 */
  healthTest?(enabled: boolean): ActionOutcome | Promise<ActionOutcome>;
  /** #292 D5：側面合成量測（只在測試工具旗標為真時呼叫）；未提供時用 `runSideBench`。 */
  sideBench?(params: Readonly<Record<string, string>>): ActionOutcome | Promise<ActionOutcome>;
}

export type DeepLinkLog = (event: string, data: unknown) => void;

/** 旗標為假時，改變育種紀錄之指令的固定錯誤碼。 */
export const TEST_TOOLS_DISABLED = 'TEST_TOOLS_DISABLED';

export interface DeepLinkOptions {
  /** 測試工具旗標（`BuildConfig.SHINUAN_TEST_TOOLS`）；預設 false（正式行為）。 */
  readonly testToolsEnabled?: boolean;
}

export async function handleDeepLink(
  parsed: ParsedDeepLink,
  actions: DeepLinkActions,
  log: DeepLinkLog,
  options: DeepLinkOptions = {},
): Promise<ActionOutcome> {
  const testTools = options.testToolsEnabled === true;
  const { cmd, params } = parsed;
  let outcome: ActionOutcome;
  try {
    switch (cmd) {
      case 'seed': {
        const value = params.value ?? params.seed;
        outcome = value ? await actions.seed(value) : { ok: false, error: '缺少參數 value（seed）' };
        break;
      }
      case 'pair':
        outcome = await actions.pair(params.father, params.mother);
        break;
      case 'reset':
        outcome = await actions.reset();
        break;
      case 'adopt':
        outcome = await actions.adopt(params.name);
        break;
      case 'home-pet':
      case 'home-eat':
      case 'home-sleep':
      case 'home-wake':
      case 'home-water':
        outcome = await actions.home(cmd.slice('home-'.length) as HomeCmd);
        break;
      case 'read':
        outcome = await actions.read();
        break;
      case 'rect':
        outcome = await actions.rect();
        break;
      case 'litter':
        outcome = actions.litter ? await actions.litter() : { ok: false, error: '未提供 litter' };
        break;
      case 'codec-verify-decode':
        outcome = actions.verifyDecode ? await actions.verifyDecode(params) : { ok: false, error: '未提供 verifyDecode' };
        break;
      case 'codec-verify-encode':
        outcome = actions.verifyEncode ? await actions.verifyEncode(params) : { ok: false, error: '未提供 verifyEncode' };
        break;
      case 'r1-status':
        outcome = actions.r1Status ? await actions.r1Status() : { ok: false, error: '未提供 r1Status' };
        break;
      case 'r1-test-mode': {
        if (!testTools) {
          outcome = { ok: false, error: TEST_TOOLS_DISABLED };
          break;
        }
        const v = (params.value ?? params.enabled ?? '').toLowerCase();
        if (v !== 'on' && v !== 'off') {
          outcome = { ok: false, error: '參數 value 必須為 on 或 off' };
          break;
        }
        outcome = actions.r1TestMode ? await actions.r1TestMode(v === 'on') : { ok: false, error: '未提供 r1TestMode' };
        break;
      }
      case 'r1-clear':
        if (!testTools) outcome = { ok: false, error: TEST_TOOLS_DISABLED };
        else outcome = actions.r1Clear ? await actions.r1Clear() : { ok: false, error: '未提供 r1Clear' };
        break;
      case 'litter-digest':
        outcome = actions.litterDigest ? await actions.litterDigest() : { ok: false, error: '未提供 litterDigest' };
        break;
      case 'bridge-fault': {
        if (!testTools) {
          outcome = { ok: false, error: TEST_TOOLS_DISABLED };
          break;
        }
        const fault = parseBridgeFault(params);
        if (typeof fault === 'string') outcome = { ok: false, error: fault };
        else outcome = actions.bridgeFault ? await actions.bridgeFault(fault) : { ok: false, error: '未提供 bridgeFault' };
        break;
      }
      case 'health-test': {
        if (!testTools) {
          outcome = { ok: false, error: TEST_TOOLS_DISABLED };
          break;
        }
        const v = (params.value ?? '').toLowerCase();
        if (v !== 'on' && v !== 'off') {
          outcome = { ok: false, error: '參數 value 必須為 on 或 off' };
          break;
        }
        outcome = actions.healthTest ? await actions.healthTest(v === 'on') : { ok: false, error: '未提供 healthTest' };
        break;
      }
      case 'side-bench':
        if (!testTools) outcome = { ok: false, error: TEST_TOOLS_DISABLED };
        else outcome = await (actions.sideBench ? actions.sideBench(params) : runSideBench(params));
        break;
      default:
        outcome = { ok: false, error: `未知指令 ${String(cmd)}` };
    }
  } catch (e) {
    outcome = { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
  log('DEEPLINK_RESULT', outcome.ok ? { cmd, ok: true, data: outcome.data ?? null } : { cmd, ok: false, error: outcome.error });
  return outcome;
}
