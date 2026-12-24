import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');
const PORT = 5200;
/** 正式建置（vite build + vite preview）專用埠：驗證測試工具在正式版不渲染（#212 PR-3）。 */
const PROD_PORT = 5201;
const TMP = resolve(REPO_ROOT, 'test-results', '_tmp', 'web-vertical-slice');

/**
 * WebGL 後端：Windows 預設以 ANGLE D3D11 使用實體 GPU（headless 亦可）。
 * 實測 SwiftShader 軟體 WebGL2 會在 Rive 繪製時輸出「GL Driver Message … GPU stall due to ReadPixels」效能警告，
 * 依 PO D2 Q3 規則③（E2E 不放行任何警告）會判失敗；如需改用 SwiftShader，設定 `VS_GL=swiftshader`。
 */
const GL_ARGS =
  process.env['VS_GL'] === 'swiftshader' || process.platform !== 'win32'
    ? ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

/**
 * 垂直切片 E2E 設定：headless Chromium，基準視口 390×844（E7）。`VS_HEADED=1` 改用有頭模式。
 */
export default defineConfig({
  testDir: resolve(import.meta.dirname, 'e2e'),
  outputDir: resolve(TMP, 'pw-output'),
  timeout: 5 * 60 * 1000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    headless: process.env['VS_HEADED'] !== '1',
    viewport: { width: 390, height: 844 },
    /** 首頁依當地時間決定日夜與作息；固定時區，結果不隨執行的電腦而變。 */
    timezoneId: 'Asia/Taipei',
    deviceScaleFactor: 2,
    /** #267：無限 CSS 動畫會讓 Playwright 可操作性（穩定）檢查長時間等待；僅影響 e2e，不改產品程式。 */
    reducedMotion: 'reduce',
    launchOptions: { args: GL_ARGS },
  },
  projects: [
    { name: 'dev', testIgnore: /test-tools-prod\.spec\.ts/ },
    { name: 'production', testMatch: /test-tools-prod\.spec\.ts/, use: { baseURL: `http://127.0.0.1:${PROD_PORT}` } },
  ],
  webServer: [
    {
      command: 'node node_modules/vite/bin/vite.js --config vite.config.ts',
      cwd: import.meta.dirname,
      url: `http://127.0.0.1:${PORT}/`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `node node_modules/vite/bin/vite.js build --config vite.config.ts && node node_modules/vite/bin/vite.js preview --config vite.config.ts --port ${PROD_PORT} --strictPort`,
      cwd: import.meta.dirname,
      url: `http://127.0.0.1:${PROD_PORT}/`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
