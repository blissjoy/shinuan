import { resolve } from 'node:path';
import { defineConfig } from 'vite';

const APP_DIR = import.meta.dirname;
const REPO_ROOT = resolve(APP_DIR, '..', '..');
/** 開發伺服器埠（PO D2 白名單第 1 點）。 */
export const VS_WEB_PORT = 5200;

/**
 * 不使用 @vitejs/plugin-react（PO D2 第 1 點未授權）：Vite 8 內建轉譯即可處理 .tsx（React automatic JSX runtime），
 * 但沒有 React Fast Refresh（修改元件後整頁重新載入）。
 * 唯讀資產（assets/、content/、packages/adoption-flow/fixtures/）以相對路徑 import，由 fs.allow 放行 Repo 根目錄。
 */
export default defineConfig({
  root: APP_DIR,
  // 非 SPA：不存在之路徑一律 404（不回退 index.html），資產讀取失敗才能被正確偵測
  appType: 'mpa',
  server: { port: VS_WEB_PORT, strictPort: true, host: '127.0.0.1', fs: { allow: [REPO_ROOT] } },
  preview: { port: VS_WEB_PORT, strictPort: true, host: '127.0.0.1' },
  assetsInclude: ['**/*.riv'],
  build: { outDir: resolve(REPO_ROOT, 'test-results', '_tmp', 'web-vertical-slice', 'dist'), emptyOutDir: true },
});
