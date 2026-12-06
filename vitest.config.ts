import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/*/test/**/*.test.ts',
      'apps/*/test/**/*.test.ts',
      'tests/**/*.test.ts',
    ],
    exclude: ['**/node_modules/**', '**/dist/**', 'docs/**'],
    environment: 'node',
    // SHINUAN-S3-02 R4（PO 決策 §6 選項 2）：既有重算測試（TC-02 組 7(e)、time-health property test）
    // 於預設高併行下可能超過 Vitest 預設 5s，放寬單測逾時並為後續長時模擬（S4-03）預留緩衝；不更動任何測試內容。
    testTimeout: 20_000,
    // SHINUAN-TEST-RUNTIME-GUARD-01（Issue #147）：game-core 測試期執行期護欄；僅對 packages/game-core/test/ 的測試檔生效。
    setupFiles: ['./tests/support/runtime-guard-setup.ts'],
  },
});
