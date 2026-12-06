/**
 * Vitest setupFiles 進入點（SHINUAN-TEST-RUNTIME-GUARD-01，Issue #147）。
 *
 * 範圍：只對 `packages/game-core/test/` 底下的測試檔啟用；其他套件的測試檔完全不安裝任何包裝。
 * 以目前執行的測試檔絕對路徑判定：優先使用 Vitest 公開 API `expect.getState().testPath`，
 * 後備為內部屬性 `__vitest_worker__.filepath`。兩者皆取不到時採 fail-closed：直接拋錯讓測試執行失敗，
 * 不得靜默略過（避免 Vitest 升級後護欄無聲失效）。範圍判定函式 isGameCoreTestFile 與路徑解析函式
 * resolveCurrentTestPath 由 tests/unit/runtime-guard.test.ts 測試；「game-core 測試檔執行時護欄確實啟用」
 * 由 tests/unit/runtime-guard-wiring.test.ts 以子行程執行 fixture 取得自動化證據。
 *
 * 生命週期：測試檔載入前安裝包裝（armed=false）；每個測試的 beforeEach 啟用、afterEach 停用；
 * 檔案結束於 afterAll 完整還原。護欄只涵蓋測試主體與其 beforeEach／afterEach 之間，
 * 不涵蓋 Vitest 執行器的計時、逾時與報告流程。
 */
import { afterAll, afterEach, beforeEach, expect } from 'vitest';
import {
  armRuntimeGuard,
  disarmRuntimeGuard,
  isGameCoreTestFile,
  installRuntimeGuard,
  resolveCurrentTestPath,
  uninstallRuntimeGuard,
} from './runtime-guard';

const worker = (globalThis as { __vitest_worker__?: { filepath?: unknown } }).__vitest_worker__;
const filepath = resolveCurrentTestPath(expect.getState().testPath, worker?.filepath);

if (isGameCoreTestFile(filepath)) {
  installRuntimeGuard();
  beforeEach(() => {
    armRuntimeGuard();
  });
  afterEach(() => {
    disarmRuntimeGuard();
  });
  afterAll(() => {
    uninstallRuntimeGuard();
  });
}
