/**
 * Deep link 指令 → App 動作之對映（純 TS＋依賴注入，Node 可測；不 import react-native）。
 * 每個指令處理結果一律以 log 輸出（事件名 `DEEPLINK_RESULT`，資料含 cmd、ok、error／data）。
 *
 * 參數約定：seed 用 `value`（亦接受 `seed`）；pair 用 `father`、`mother`；adopt 用 `name`（缺省由 App 用預設名）。
 */

import type { ParsedDeepLink } from './deeplink';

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
  /** #190 spike（選用；正式路徑不提供）。 */
  spike?: {
    decode(): Promise<ActionOutcome>;
    encode(method: string | undefined, count: number, level: number): Promise<ActionOutcome>;
    xfer(impl: string | undefined, runs: number): Promise<ActionOutcome>;
  };
}

export type DeepLinkLog = (event: string, data: unknown) => void;

export async function handleDeepLink(parsed: ParsedDeepLink, actions: DeepLinkActions, log: DeepLinkLog): Promise<ActionOutcome> {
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
      case 'spike-decode':
        outcome = actions.spike ? await actions.spike.decode() : { ok: false, error: 'spike 未啟用' };
        break;
      case 'spike-encode':
        outcome = actions.spike
          ? await actions.spike.encode(params.method, Number(params.count ?? 17), Number(params.level ?? 6))
          : { ok: false, error: 'spike 未啟用' };
        break;
      case 'spike-xfer':
        outcome = actions.spike ? await actions.spike.xfer(params.impl, Number(params.runs ?? 10)) : { ok: false, error: 'spike 未啟用' };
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
