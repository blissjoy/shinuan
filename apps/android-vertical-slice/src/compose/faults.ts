/**
 * 診斷用故障注入（只供人工驗證錯誤畫面；預設無作用）。以 module 變數設定，不讀 URL。
 * - `riv-missing`：`.riv` 改讀不存在之資源
 * - `riv-corrupt`：`.riv` 位元組改為無效內容
 * - `part-missing`：一張合成母片改讀不存在之 URI（資產讀取失敗）
 * - `compose`：合成階段拋錯
 */
export const FAULTS = Object.freeze(['riv-missing', 'riv-corrupt', 'part-missing', 'compose'] as const);
export type Fault = (typeof FAULTS)[number];

let current: Fault | null = null;

export function setFault(fault: Fault | null): void {
  current = fault;
}

export function activeFault(): Fault | null {
  return current;
}
