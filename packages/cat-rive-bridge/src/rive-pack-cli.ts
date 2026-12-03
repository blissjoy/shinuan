/**
 * SHINUAN-B2-01a Rive 匯入計畫產生器（Node 專用；輸出預設不入主 Repo）。
 *
 * 用法：`corepack pnpm rive:pack -- <輸出目錄> [資產目錄]`
 * - 未指定輸出目錄時僅於標準輸出列印摘要，不寫入任何檔案。
 * - 預設資產目錄：`assets/cats/exotic_flat_face`。
 * - 輸出目錄位於本 Repo 內時拒絕寫入（避免產物進入追蹤目錄），退出碼 2；
 *   判定以 canonical 實體路徑為準（解析 symlink／junction 與 `..`），Repo 外連結指向 Repo 內亦拒絕。
 * - 輸出路徑無法安全解析（循環連結、連結鏈超過 `MAX_LINK_DEPTH` 等）時拒絕寫入，退出碼 3（fail-closed，不建立任何目錄）。
 * - 計畫不完整（`complete === false`）時退出碼 1。
 */

import { lstatSync, readlinkSync, realpathSync, type Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRiveImportPlanFromDirectory, writeRiveImportPlan } from './node';
import type { RiveImportPlan } from './rive-pack';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DEFAULT_ASSET_DIR = 'assets/cats/exotic_flat_face';

/** 以 OS 原生 realpath 解析既存路徑（解析 symlink／junction）；失敗時退回 JS 實作。 */
function realpathExisting(p: string): string {
  try {
    return realpathSync.native(p);
  } catch {
    return realpathSync(p);
  }
}

/** 不跟隨連結檢查目錄項目是否存在（懸空 symlink 亦視為存在）。 */
function lstatOrNull(p: string): Stats | null {
  try {
    return lstatSync(p);
  } catch {
    return null;
  }
}

/** 連結解析深度上限（防循環連結）。 */
export const MAX_LINK_DEPTH = 40;

/**
 * 取得路徑之 canonical 實體路徑（B-01 symlink 繞過防護）。
 * - 先以 `resolve()` 正規化（消除 `.`／`..` 並轉絕對路徑，與後續實際寫入所用路徑一致）。
 * - 路徑既存：直接 `realpath`（解析 symlink／junction）。
 * - 路徑尚不存在：向上找到最近既存父目錄並 `realpath`，再合併剩餘（尚不存在之）路徑段。
 * - 最近既存項目為懸空 symlink 時，改以其連結目標續行解析（目標將於寫入時被建立）。
 * 因此 Repo 外 symlink／junction 指向 Repo 內，無論輸出目錄是否已存在，皆會被還原為 Repo 內實體路徑。
 */
export function canonicalizePath(p: string, depth = 0): string {
  let current = resolve(p);
  const rest: string[] = [];
  for (;;) {
    const st = lstatOrNull(current);
    if (st !== null) {
      let real: string;
      try {
        real = realpathExisting(current);
      } catch (e) {
        if (!st.isSymbolicLink() || depth >= MAX_LINK_DEPTH) throw e;
        const target = resolve(dirname(current), readlinkSync(current));
        return canonicalizePath(join(target, ...rest.reverse()), depth + 1);
      }
      return rest.length === 0 ? real : join(real, ...rest.reverse());
    }
    const parent = dirname(current);
    if (parent === current) return resolve(p);
    rest.push(basename(current));
    current = parent;
  }
}

/** 判斷目錄（以 canonical 實體路徑比對，含 symlink／junction 與 `..`）是否位於 Repo 內。 */
export function isInsideRepo(dir: string, repoRoot: string = REPO_ROOT): boolean {
  const rel = relative(canonicalizePath(repoRoot), canonicalizePath(dir));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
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
    let canonicalOutDir: string;
    let inside: boolean;
    try {
      canonicalOutDir = canonicalizePath(outDir);
      inside = isInsideRepo(canonicalOutDir);
    } catch (e) {
      // 無法取得 canonical 實體路徑即無法證明位於 Repo 外：一律拒絕寫入（fail-closed）。
      const code = (e as NodeJS.ErrnoException | null)?.code ?? String(e);
      console.error(`拒絕寫入無法安全解析之輸出路徑：${resolve(outDir)}（${code}；可能為循環連結或連結鏈超過 ${MAX_LINK_DEPTH} 層）`);
      return 3;
    }
    if (inside) {
      console.error(
        `拒絕寫入 Repo 內目錄：${resolve(outDir)}（實體路徑 ${canonicalOutDir}；請指定 Repo 外之交接目錄）`,
      );
      return 2;
    }
    // 寫入已驗證之 canonical 實體路徑，避免檢查與寫入解析結果不一致。
    console.log(`已寫入：${writeRiveImportPlan(canonicalOutDir, plan)}`);
  }
  return plan.complete ? 0 : 1;
}

const invokedDirectly = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  process.exitCode = runRivePackCli(process.argv.slice(2));
}
