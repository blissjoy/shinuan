/**
 * 執行期全域補丁（Hermes 不一定內建 structuredClone）。
 * `@shinuan/config-loader/pure` 的驗證成功路徑會呼叫 `structuredClone(validated)`；
 * 驗證後資料皆為純 JSON 值，故缺少時以 JSON 往返複製補上。已有原生實作時不覆蓋。
 * App 啟動路徑不呼叫 TextDecoder（只有讀檔載入器會用到，Android 不使用）。
 */
export function installStructuredCloneFallback(target: { structuredClone?: unknown } = globalThis as { structuredClone?: unknown }): boolean {
  if (typeof target.structuredClone === 'function') return false;
  target.structuredClone = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));
  return true;
}

installStructuredCloneFallback();
