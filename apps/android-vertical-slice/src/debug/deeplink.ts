/**
 * 驗收用深層連結解析：`shinuanvslice://c?cmd=<指令>&k=v`（純函式，Node 可測；不 import react-native）。
 * scheme／host 已由 android/app/src/debug/AndroidManifest.xml 註冊（僅 debug 建置）。
 * 解析寫法參考 apps/android-rive-spike/src/DatabindProbe.tsx 的 parseDbCommand，並加強：
 * 非法百分比編碼、未知指令、空 cmd 一律回傳 null，不拋例外。
 */

import { LOG_PREFIX } from '../rive-stage/contract';

export const DEEPLINK_COMMANDS = [
  'seed',
  'pair',
  'reset',
  'adopt',
  'home-pet',
  'home-eat',
  'home-sleep',
  'home-wake',
  'home-water',
  'read',
  'rect',
  // #190／D21：停在小貓卡牌畫面（LITTER_RESULT）
  'litter',
  // #190：原生 PNG 編解碼真機比對（指令名 ≤ 24 字元；分批 from／count）
  'codec-verify-decode',
  'codec-verify-encode',
  // #212 PR-3：R1 育種紀錄（指令名 ≤ 24 字元）。r1-test-mode／r1-clear 只在測試工具旗標為真的建置可用。
  'r1-status',
  'r1-test-mode',
  'r1-clear',
  'litter-digest',
  // #325 PR-2c（D-263-82 Q2）：懸浮窗橋接測試指令，只在測試工具旗標為真的建置可用。
  'bridge-fault',
  'health-test',
  // #292 D5：側面合成 512／1024 量測（params：coat、runs）；只限測試版。
  'side-bench',
] as const;
export type DeepLinkCommand = (typeof DEEPLINK_COMMANDS)[number];

export interface ParsedDeepLink {
  cmd: DeepLinkCommand;
  params: Record<string, string>;
}

const URL_RE = /^shinuanvslice:\/\/c\?([^#]*)(#.*)?$/;

function decode(s: string): string {
  return decodeURIComponent(s); // 不把 '+' 當空白（與 spike 一致；空白請用 %20）
}

export function parseDeepLink(url: string): ParsedDeepLink | null {
  if (typeof url !== 'string') return null;
  const m = URL_RE.exec(url);
  if (!m) return null;
  const q: Record<string, string> = {};
  try {
    for (const part of (m[1] ?? '').split('&')) {
      if (!part) continue;
      const i = part.indexOf('=');
      const key = decode(i < 0 ? part : part.slice(0, i));
      const value = i < 0 ? '' : decode(part.slice(i + 1));
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      q[key] = value;
    }
  } catch {
    return null; // 非法百分比編碼
  }
  const cmd = q.cmd;
  if (!cmd || !(DEEPLINK_COMMANDS as readonly string[]).includes(cmd)) return null;
  const { cmd: _omit, ...params } = q;
  return { cmd: cmd as DeepLinkCommand, params };
}

/** 結構化結果輸出：`[ShinuanVS] <事件> <JSON>`（Logcat tag ReactNativeJS）。 */
export function logEvent(event: string, data: unknown): void {
  console.log(`${LOG_PREFIX} ${event} ${JSON.stringify(data)}`);
}
