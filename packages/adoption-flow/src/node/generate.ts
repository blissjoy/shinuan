/**
 * FIXTURE-CORE Node 端產生流程：讀取 `content/` 設定（經 config-loader 驗證）、計算 `content/genetics/*.json` SHA-256、
 * 載入 cat-compositor 母片資產池（exotic_flat_face＋shared_variants＋四肢與花色遮罩），呼叫 {@link renderFixtureCoreText} 取得固定排序 JSON。
 * 本檔屬 `./node` 子路徑，可使用 `node:*`；核心（`../index`）不得 import 本檔。
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ValidatedGameConfig } from '../../../contracts/src/index';
import { createCatCompositor } from '../../../cat-compositor/src/index';
import { loadCatAssetPoolFromDirectories } from '../../../cat-compositor/src/node';
import { loadGameConfig } from '../../../config-loader/src/index';
import { renderFixtureCoreText, type CollectWarnings } from './fixture-builder';

/** 儲存庫根目錄（自 packages/adoption-flow/src/node/ 上溯四層）。 */
export const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const FIXTURE_RELATIVE_PATH = 'packages/adoption-flow/fixtures/fixture-core.v1.json';
export const FIXTURE_ABSOLUTE_PATH = join(REPO_ROOT, ...FIXTURE_RELATIVE_PATH.split('/'));
const GENETICS_DIR = join(REPO_ROOT, 'content', 'genetics');
/** 合成器母片目錄：加菲基準（exotic_flat_face）＋ B 組共用品種變體（shared_variants）及遮罩。 */
export const ASSET_DIRS = [
  join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face'),
  join(REPO_ROOT, 'assets', 'cats', 'shared_variants'),
  join(REPO_ROOT, 'assets', 'cats', 'limb_masks'),
  join(REPO_ROOT, 'assets', 'cats', 'pattern_masks'),
];

/** `content/genetics/*.json` 之 SHA-256（依檔名排序）。 */
export function hashGeneticsContent(dir: string = GENETICS_DIR): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    result[name] = createHash('sha256').update(readFileSync(join(dir, name))).digest('hex');
  }
  return result;
}

export async function loadGeneticsConfig(): Promise<ValidatedGameConfig> {
  const loaded = await loadGameConfig({
    contentDir: join(REPO_ROOT, 'content'),
    allowFallback: false,
    includePresetParents: true,
  });
  if (!loaded.ok) {
    throw new Error(`content/ config failed validation: ${loaded.errors.map((e) => `${e.file} ${e.path} [${e.code}]`).join('; ')}`);
  }
  return loaded.config;
}

/** 以真實母片資產池建立暫代警告收集器（只轉述 cat-compositor 輸出，不過濾）。 */
export function createCompositorWarningCollector(): CollectWarnings {
  const pool = loadCatAssetPoolFromDirectories(ASSET_DIRS, { resolution: 512 });
  const compositor = createCatCompositor(pool, { onWarning: () => undefined, cacheCapacity: 0 });
  return (appearance) => compositor.composeCatParts(appearance).warnings;
}

/** 即時重新產生夾具文字（供 CLI 與過期偵測測試共用）。 */
export async function regenerateFixtureCoreText(): Promise<string> {
  const config = await loadGeneticsConfig();
  return renderFixtureCoreText({
    config,
    configSha256: hashGeneticsContent(),
    collectWarnings: createCompositorWarningCollector(),
  });
}

export function writeFixtureCoreFile(text: string): void {
  writeFileSync(FIXTURE_ABSOLUTE_PATH, text, { encoding: 'utf8' });
}
