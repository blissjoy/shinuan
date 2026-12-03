/**
 * SHINUAN-B2-01a Rive 匯入計畫產生器（Node 專用；輸出預設不入主 Repo）。
 *
 * 用法：`corepack pnpm rive:pack -- <輸出目錄> [資產目錄]`
 * - 未指定輸出目錄時僅於標準輸出列印摘要，不寫入任何檔案。
 * - 預設資產目錄：`assets/cats/exotic_flat_face`。
 * - 輸出目錄位於本 Repo 內時拒絕寫入（避免產物進入追蹤目錄），退出碼 2。
 * - 計畫不完整（`complete === false`）時退出碼 1。
 */

import { relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRiveImportPlanFromDirectory, writeRiveImportPlan } from './node';
import type { RiveImportPlan } from './rive-pack';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DEFAULT_ASSET_DIR = 'assets/cats/exotic_flat_face';

/** 判斷目錄是否位於 Repo 內。 */
export function isInsideRepo(dir: string, repoRoot: string = REPO_ROOT): boolean {
  const rel = relative(resolve(repoRoot), resolve(dir));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

export function summarizePlan(plan: RiveImportPlan): string {
  const c = plan.coverage;
  return [
    `schema=${plan.schema} complete=${plan.complete}`,
    `dynamicSlots ${c.dynamicSlots.matched}/${c.dynamicSlots.expected} missing=[${c.dynamicSlots.missing.join(',')}]`,
    `staticLinework ${c.staticLinework.matched}/${c.staticLinework.expected} missing=[${c.staticLinework.missing.join(',')}]`,
    `stageAnchors ${c.stageAnchors.matched}/${c.stageAnchors.expected} missing=[${c.stageAnchors.missing.join(',')}]`,
    `referenceAssets=${plan.referenceAssets.length} errors=${plan.errors.length} warnings=${plan.warnings.length}`,
    ...plan.warnings.map((w) => `  WARN ${w}`),
    ...plan.errors.map((e) => `  ERROR ${e}`),
  ].join('\n');
}

export function runRivePackCli(argv: readonly string[]): number {
  const args = argv.filter((a) => a !== '--');
  const outDir = args[0];
  const assetDir = resolve(REPO_ROOT, args[1] ?? DEFAULT_ASSET_DIR);
  const label = isInsideRepo(assetDir) ? relative(REPO_ROOT, assetDir).replace(/\\/g, '/') : assetDir;
  const plan = buildRiveImportPlanFromDirectory(assetDir, label);
  console.log(summarizePlan(plan));
  if (outDir !== undefined) {
    if (isInsideRepo(outDir)) {
      console.error(`拒絕寫入 Repo 內目錄：${resolve(outDir)}（請指定 Repo 外之交接目錄）`);
      return 2;
    }
    console.log(`已寫入：${writeRiveImportPlan(outDir, plan)}`);
  }
  return plan.complete ? 0 : 1;
}

const invokedDirectly = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = runRivePackCli(process.argv.slice(2));
}
