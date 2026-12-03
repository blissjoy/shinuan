#!/usr/bin/env node
// SHINUAN-B1-01｜美術後製管線 CLI。
//
// 用法：
//   node scripts/art-pipeline/cli.mjs process [--raw-dir <dir>] [--out-dir <dir>] [--allow-partial] [--only <partOrId>]... [--exclude <partOrId>]...
//     （--exclude 僅限 --allow-partial 或 --only；用於排除尚未經 PO 核可之原圖）
//     原圖格式依 Magic Bytes 判定；> 1024×1024 之正方形原圖面積平均降採樣至 1024×1024。
//   node scripts/art-pipeline/cli.mjs verify  [--out-dir <dir>] [--allow-partial] [--expect-count <n>]
//   node scripts/art-pipeline/cli.mjs preview --out-dir <dir> [--assets-dir <dir>]
//
// pnpm 入口：pnpm art:process ／ pnpm art:verify ／ pnpm art:preview -- --out-dir <dir>
// 預設嚴格完整模式（37 組原圖 → 50 張）；階段 1 以 --allow-partial 執行。
// 原圖目錄預設取環境變數 SHINUAN_ART_RAW_DIR，否則為 PO 指定之 Dropbox 素材目錄。
// 全部通過退出碼 0；驗證失敗 1；參數錯誤 2。

import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describeToneOrInk, processAssets, verifyAssets } from './pipeline.mjs';
import { generatePreviews } from './preview.mjs';

/**
 * @param {import('./pipeline.mjs').ManifestAlignment} a
 * @returns {string}
 */
function alignmentLine(a) {
  const pct = (/** @type {number | null} */ v) => `${((v ?? 1) * 100).toFixed(3)}%`;
  if (a.status === 'skipped_missing') return `輪廓對齊 ${a.part}: ${a.status}`;
  if (a.method === 'open_joint') {
    return `輪廓對齊 ${a.part}: ${a.status}（開放件 ${a.openSides.join('/')}；封閉側誤差 ${pct(a.closedSideError)}、線稿覆蓋率 ${pct(a.containment)}）`;
  }
  return `輪廓對齊 ${a.part}: ${a.status}（誤差 ${pct(a.error)}）`;
}

export const REPO_ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
export const DEFAULT_ASSETS_DIR = resolve(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');
export const DEFAULT_RAW_DIR = 'D:\\Dropbox\\ai-bridge\\shinuan\\art-assets\\phase-b-exotic-flat-face\\raw';

/**
 * @param {string[]} argv
 * @returns {{ command: string | undefined, rawDir?: string, outDir?: string, assetsDir?: string, allowPartial: boolean, only: string[], exclude: string[], expectCount?: number }}
 */
export function parseArgs(argv) {
  const args = argv.filter((a) => a !== '--');
  /** @type {ReturnType<typeof parseArgs>} */
  const out = { command: args[0], allowPartial: false, only: [], exclude: [] };
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    const next = () => {
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} 需要參數值`);
      return v;
    };
    if (a === '--allow-partial') out.allowPartial = true;
    else if (a === '--raw-dir') out.rawDir = next();
    else if (a === '--out-dir') out.outDir = next();
    else if (a === '--assets-dir') out.assetsDir = next();
    else if (a === '--only') out.only.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--exclude') out.exclude.push(...next().split(',').map((s) => s.trim()).filter(Boolean));
    else if (a === '--expect-count') {
      const n = Number(next());
      if (!Number.isInteger(n) || n < 0) throw new Error('--expect-count 須為非負整數');
      out.expectCount = n;
    } else throw new Error(`未知參數：${a}`);
  }
  return out;
}

/**
 * @param {string[]} argv
 * @param {{ log?: (m: string) => void, error?: (m: string) => void, env?: Record<string, string | undefined> }} [io]
 * @returns {number} 退出碼
 */
export function main(argv, io = {}) {
  const log = io.log ?? ((m) => console.log(m));
  const error = io.error ?? ((m) => console.error(m));
  const env = io.env ?? process.env;
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    error(`✖ ${/** @type {Error} */ (e).message}`);
    return 2;
  }
  try {
    if (opts.command === 'process') {
      const rawDir = resolve(opts.rawDir ?? env.SHINUAN_ART_RAW_DIR ?? DEFAULT_RAW_DIR);
      const outDir = resolve(opts.outDir ?? DEFAULT_ASSETS_DIR);
      const r = processAssets({ rawDir, outDir, allowPartial: opts.allowPartial, only: opts.only, exclude: opts.exclude, log });
      log(`處理原圖 ${r.processedRaw.length} 組 → 寫入 ${r.writtenOutputs.length} 張；manifest 現有 ${r.manifest.presentOutputs}/${r.manifest.catalog.outputs} 張（complete=${r.manifest.complete}）`);
      if (r.missingRaw.length > 0) log(`⚠ 階段性略過缺件原圖 ${r.missingRaw.length} 組：${r.missingRaw.join(', ')}`);
      for (const a of r.manifest.alignment) {
        log(`  ${alignmentLine(a)}`);
      }
      if (!r.ok) {
        for (const m of r.issues) error(`✖ ${m}`);
        return 1;
      }
      return 0;
    }
    if (opts.command === 'verify') {
      const outDir = resolve(opts.outDir ?? DEFAULT_ASSETS_DIR);
      const r = verifyAssets(outDir, { allowPartial: opts.allowPartial, expectCount: opts.expectCount });
      for (const a of r.alignment) {
        log(`  ${alignmentLine(a)}`);
      }
      for (const c of [...r.furTone, ...r.linework]) log(`  ${describeToneOrInk(c)}`);
      if (!r.ok) {
        for (const m of r.errors) error(`✖ ${m}`);
        error(`資產驗證失敗（${opts.allowPartial ? '階段性' : '嚴格完整'}模式，已檢 ${r.checkedAssets} 張）`);
        return 1;
      }
      log(`✔ 資產驗證通過（${opts.allowPartial ? '階段性' : '嚴格完整'}模式，${r.checkedAssets} 張，complete=${r.complete}）`);
      return 0;
    }
    if (opts.command === 'preview') {
      if (!opts.outDir) {
        error('✖ preview 必須指定 --out-dir（檢核圖不得寫入 Repo）');
        return 2;
      }
      const r = generatePreviews({ assetsDir: resolve(opts.assetsDir ?? DEFAULT_ASSETS_DIR), outDir: resolve(opts.outDir), log });
      log(`✔ 已產出 ${r.files.length} 張檢核圖（每張 ${r.cellsPerSheet} 格）`);
      return 0;
    }
    error('用法：cli.mjs <process|verify|preview> [選項]');
    return 2;
  } catch (e) {
    error(`✖ ${/** @type {Error} */ (e).message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
