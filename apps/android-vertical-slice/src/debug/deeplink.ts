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
] as const;
/** #190 spike 專用指令（與正式 DEEPLINK_COMMANDS 分開，spike 分支不合併）。 */
export const SPIKE_COMMANDS = ['spike-decode', 'spike-encode', 'spike-xfer'] as const;
export type DeepLinkCommand = (typeof DEEPLINK_COMMANDS)[number] | (typeof SPIKE_COMMANDS)[number];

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
  if (!cmd || !([...DEEPLINK_COMMANDS, ...SPIKE_COMMANDS] as readonly string[]).includes(cmd)) return null;
  const { cmd: _omit, ...params } = q;
  return { cmd: cmd as DeepLinkCommand, params };
}

/** 結構化結果輸出：`[ShinuanVS] <事件> <JSON>`（Logcat tag ReactNativeJS）。 */
export function logEvent(event: string, data: unknown): void {
  console.log(`${LOG_PREFIX} ${event} ${JSON.stringify(data)}`);
}
