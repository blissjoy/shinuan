import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const SPIKE_PORT = 5199;
const TMP = resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-web-spike');

/**
 * 驗證頁自動化設定。預設 headless Chromium（SwiftShader 軟體 WebGL2）；
 * 設定 `SPIKE_HEADED=1` 可改用有頭模式（可使用實體 GPU）。
 */
export default defineConfig({
  testDir: resolve(import.meta.dirname, 'e2e'),
  outputDir: resolve(TMP, 'pw-output'),
  timeout: 15 * 60 * 1000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${SPIKE_PORT}`,
    headless: process.env['SPIKE_HEADED'] !== '1',
    viewport: { width: 1100, height: 700 },
    deviceScaleFactor: 2,
    launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --config vite.config.ts',
    cwd: import.meta.dirname,
    url: `http://127.0.0.1:${SPIKE_PORT}/`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
