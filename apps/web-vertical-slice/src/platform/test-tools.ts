/**
 * 測試工具旗標（#212 PR-3、設計 §5.8）：只有開發版（`import.meta.env.DEV`）或明確設定
 * `VITE_SHINUAN_TEST_TOOLS=1` 的建置才允許；正式建置（vite build）兩者皆為假，測試工具與橫幅皆不渲染。
 */
export function testToolsAllowed(): boolean {
  return import.meta.env.DEV === true || import.meta.env.VITE_SHINUAN_TEST_TOOLS === '1';
}
