import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGameConfig } from '@shinuan/config-loader';
import { createSandboxHandler } from './api';
import { renderStatusPage } from './status';

// 用法：
//   pnpm sandbox          -> 載入 content/ 設定後於 127.0.0.1 啟動本機看板（預設埠 5174，可用 SHINUAN_SANDBOX_PORT 覆寫）
//                            Tab 3 存檔驗證區塊之存檔資料夾預設為「系統暫存資料夾/shinuan-local-sandbox」，可用 SHINUAN_SANDBOX_SAVE_DIR 覆寫
//   pnpm sandbox --once   -> 只輸出一次健康狀態頁 HTML 後結束（供工具鏈驗證，行為與 S0-01 相容）
if (process.argv.includes('--once')) {
  console.log(renderStatusPage());
} else {
  const contentDir = fileURLToPath(new URL('../../../content', import.meta.url));
  const loaded = await loadGameConfig({ contentDir, allowFallback: true, includePresetParents: true });
  if (!loaded.ok) {
    console.error('shinuan local-sandbox: config failed validation and no fallback is available.');
    for (const e of loaded.errors) console.error(`  - ${e.file} ${e.path} [${e.code}] ${e.message}`);
    process.exitCode = 1;
  } else {
    if (loaded.source === 'fallback') {
      console.warn(`shinuan local-sandbox: content/ invalid, using BUILT_IN_DEFAULT_CONFIG (${loaded.fallbackReason.length} error(s)).`);
    }
    const port = Number(process.env['SHINUAN_SANDBOX_PORT'] ?? 5174);
    const saveDirectory = process.env['SHINUAN_SANDBOX_SAVE_DIR'] ?? join(tmpdir(), 'shinuan-local-sandbox');
    const handler = createSandboxHandler({ config: loaded.config, configSource: loaded.source, saveDirectory });
    createServer(handler).listen(port, '127.0.0.1', () => {
      console.log(`shinuan local-sandbox listening on http://127.0.0.1:${port}/ (config: ${loaded.source})`);
      console.log(`shinuan local-sandbox save directory: ${saveDirectory}`);
    });
  }
}
