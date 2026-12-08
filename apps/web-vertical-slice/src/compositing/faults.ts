/**
 * 診斷用故障注入（只供 E2E 與人工驗證錯誤畫面；正常使用不帶參數即無作用）。
 * URL 參數 `vsFault`：
 * - `riv-missing`：`.riv` 改讀不存在之路徑（HTTP 404）
 * - `riv-corrupt`：`.riv` 位元組改為無效內容（Rive Runtime 載入失敗）
 * - `part-missing`：一張合成母片改讀不存在之路徑（資產讀取失敗）
 * - `compose`：合成階段拋錯
 */
export const FAULTS = Object.freeze(['riv-missing', 'riv-corrupt', 'part-missing', 'compose'] as const);
export type Fault = (typeof FAULTS)[number];

export function parseFault(search: string): Fault | null {
  const v = new URLSearchParams(search).get('vsFault');
  return v !== null && (FAULTS as readonly string[]).includes(v) ? (v as Fault) : null;
}

let cached: Fault | null | undefined;

export function activeFault(): Fault | null {
  if (cached === undefined) cached = typeof location === 'undefined' ? null : parseFault(location.search);
  return cached;
}
