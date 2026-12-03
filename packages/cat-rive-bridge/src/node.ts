/**
 * @shinuan/cat-rive-bridge/node — Node.js 專用 manifest 讀取與 Rive 匯入計畫輸出（SHINUAN-B2-01a）。
 * 核心模組不依賴本檔；行動端不得匯入本子路徑。
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { RIVE_IMPORT_PLAN_FILE_NAME, buildRiveImportPlan, type RiveImportPlan } from './rive-pack';

/** 讀取並解析 `<assetDir>/manifest.json`。 */
export function readCatManifest(assetDir: string): unknown {
  return JSON.parse(readFileSync(join(assetDir, 'manifest.json'), 'utf8')) as unknown;
}

/** 由資產目錄建立匯入計畫；`assetDirLabel` 為寫入計畫之追溯描述（預設 Repo 相對路徑）。 */
export function buildRiveImportPlanFromDirectory(
  assetDir: string,
  assetDirLabel = 'assets/cats/exotic_flat_face',
): RiveImportPlan {
  return buildRiveImportPlan(readCatManifest(assetDir), assetDirLabel);
}

/** 以穩定格式（2 空白縮排＋結尾換行）序列化計畫。 */
export function serializeRiveImportPlan(plan: RiveImportPlan): string {
  return `${JSON.stringify(plan, null, 2)}\n`;
}

/** 將計畫寫入 `<outDir>/rive-import-plan.json`（自動建立目錄），回傳實際路徑。 */
export function writeRiveImportPlan(outDir: string, plan: RiveImportPlan): string {
  const dir = resolve(outDir);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, RIVE_IMPORT_PLAN_FILE_NAME);
  writeFileSync(file, serializeRiveImportPlan(plan), 'utf8');
  return file;
}
