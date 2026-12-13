/**
 * 測試工具旗標（#212 PR-3 段 B、設計 §5.8）：來自原生常數 `ShinuanClock.testToolsEnabled`
 * （= `BuildConfig.SHINUAN_TEST_TOOLS`：debug 與 measure 為真、release 為假）。不使用 `__DEV__`。
 * 讀不到原生模組或常數時一律視為假（正式行為）。
 */
import { getNativeClock, type NativeClock } from './clock';

export function testToolsAllowed(native: () => NativeClock = getNativeClock): boolean {
  try {
    return native().testToolsEnabled === true;
  } catch {
    return false;
  }
}
