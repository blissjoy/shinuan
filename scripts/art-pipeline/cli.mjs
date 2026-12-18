#!/usr/bin/env node
// SHINUAN-B1-01／ART-01 DEV-2（#271）／DEV-4（#273）｜美術後製管線、全資產驗證與發布閘門 CLI。
//
// 用法：
//   node scripts/art-pipeline/cli.mjs process [--raw-dir <dir>] [--out-dir <dir>] [--allow-partial] [--only <partOrId>]... [--exclude <partOrId>]... [--force]
//   node scripts/art-pipeline/cli.mjs verify  [--out-dir <dir>] [--allow-partial] [--expect-count <n>]
//                                             [--raw-root <dir>] [--strict-raw] [--mode <dev|internal|production>]
//                                             [--report-json <path>] [--report-md <path>] [--force] [--impact <assetId>]
//   node scripts/art-pipeline/cli.mjs preview --out-dir <dir> [--assets-dir <dir>]
//
// pnpm 入口：pnpm art:process ／ pnpm art:verify ／ pnpm art:preview -- --out-dir <dir>
// 原圖目錄由設定檔與環境變數 SHINUAN_ART_RAW_ROOT／SHINUAN_ART_RAW_DIR 解析，不寫死本機路徑。
// 全部通過退出碼 0；驗證失敗 1；參數錯誤 2。

import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isValidReleaseMode, RELEASE_MODES } from './lifecycle.mjs';
import {
  defaultFsOps,
  isPathWithin,
  resolveConfiguredRawDir,
  validateContainedPath,
} from './path-safety.mjs';
import { describeToneOrInk, processAssets, verifyAssets } from './pipeline.mjs';
import { generatePreviews } from './preview.mjs';
import {
  queryReverseImpact,
  verifyAllAssets,
  writeVerifyReports,
} from './verify-all.mjs';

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

/**
 * @param {string[]} argv
 * @returns {{
 *   command: string | undefined,
 *   rawDir?: string,
 *   rawRoot?: string,
 *   outDir?: string,
 *   assetsDir?: string,
 *   manifest?: string,
 *   reportJson?: string,
 *   reportMd?: string,
 *   impact?: string,
 *   mode: import('./lifecycle.mjs').ReleaseMode,
 *   allowPartial: boolean,
 *   strictRaw: boolean,
 *   force: boolean,
 *   only: string[],
 *   exclude: string[],
 *   expectCount?: number,
 * }}
 */
export function parseArgs(argv) {
  const args = argv.filter((a) => a !== '--');
  /** @type {ReturnType<typeof parseArgs>} */
  const out = { command: args[0], mode: 'dev', allowPartial: false, strictRaw: false, force: false, only: [], exclude: [] };
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    const next = () => {
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} 需要參數值`);
      return v;
    };
    if (a === '--allow-partial') out.allowPartial = true;
    else if (a === '--strict-raw') out.strictRaw = true;
    else if (a === '--force') out.force = true;
    else if (a === '--raw-dir') out.rawDir = next();
    else if (a === '--raw-root') out.rawRoot = next();
    else if (a === '--out-dir') out.outDir = next();
    else if (a === '--assets-dir') out.assetsDir = next();
    else if (a === '--manifest') out.manifest = next();
    else if (a === '--report-json') out.reportJson = next();
    else if (a === '--report-md') out.reportMd = next();
    else if (a === '--impact') out.impact = next();
    else if (a === '--mode') {
      const m = next();
      if (!isValidReleaseMode(m)) throw new Error(`--mode 須為 ${RELEASE_MODES.join(' | ')}（收到：${m}）`);
      out.mode = m;
    }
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
 * 檢查輸出／輸入 CLI 參數路徑是否符合 §3.3 圍堵。
 * @param {string} rawInput
 * @param {string[]} allowedRoots
 * @param {{ label: string, mustExist: boolean, baseDir: string, fsOps: import('./path-safety.mjs').FsOps }} opts
 * @returns {string}
 */
function assertCliPath(rawInput, allowedRoots, opts) {
  const res = validateContainedPath(rawInput, allowedRoots, {
    label: opts.label,
    baseDir: opts.baseDir,
    mustExist: opts.mustExist,
    allowAbsoluteInput: true,
    allowUserProfile: opts.allowUserProfile ?? false,
    fsOps: opts.fsOps,
  });
  if (!res.ok) {
    const err = new Error(res.message);
    /** @type {any} */ (err).code = res.code;
    throw err;
  }
  return res.resolvedPath;
}

/**
 * @param {string[]} argv
 * @param {{
 *   log?: (m: string) => void,
 *   error?: (m: string) => void,
 *   env?: Record<string, string | undefined>,
 *   repoRoot?: string,
 *   allowedWriteRoots?: string[],
 *   fsOps?: import('./path-safety.mjs').FsOps,
 * }} [io]
 * @returns {number} 退出碼
 */
export function main(argv, io = {}) {
  const log = io.log ?? ((m) => console.log(m));
  const error = io.error ?? ((m) => console.error(m));
  const env = io.env ?? process.env;
  const repoRoot = resolve(io.repoRoot ?? REPO_ROOT);
  const fsOps = io.fsOps ?? defaultFsOps();
  const allowedWriteRoots = (io.allowedWriteRoots ?? [repoRoot]).map((r) => resolve(r));

  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    error(`✖ ${/** @type {Error} */ (e).message}`);
    return 2;
  }
  try {
    if (opts.command === 'process') {
      const { rawDir: cfgRawDir, allowedRawRoot } = resolveConfiguredRawDir(repoRoot, env, {
        explicitRawDir: opts.rawDir,
        fsOps,
      });
      const rawDir = assertCliPath(opts.rawDir ?? cfgRawDir, [repoRoot, allowedRawRoot], {
        label: '--raw-dir',
        mustExist: true,
        baseDir: repoRoot,
        fsOps,
      });
      const outDir = opts.outDir
        ? assertCliPath(opts.outDir, allowedWriteRoots, {
            label: '--out-dir',
            mustExist: false,
            baseDir: repoRoot,
            fsOps,
          })
        : resolve(repoRoot, 'assets', 'cats', 'exotic_flat_face');
      const r = processAssets({ rawDir, outDir, allowPartial: opts.allowPartial, only: opts.only, exclude: opts.exclude, log, fsOps });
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
      let verifiedManifestPath;
      if (opts.manifest) {
        verifiedManifestPath = assertCliPath(opts.manifest, [repoRoot], {
          label: '--manifest',
          mustExist: true,
          baseDir: repoRoot,
          fsOps,
        });
      }
      // 指定 --out-dir 時，驗證單一 exotic 目錄（向下相容既有用法，並套用 §3.3 路徑圍堵）
      if (opts.outDir) {
        const outDir = assertCliPath(opts.outDir, allowedWriteRoots, {
          label: '--out-dir',
          mustExist: true,
          baseDir: repoRoot,
          fsOps,
        });
        const r = verifyAssets(outDir, { allowPartial: opts.allowPartial, expectCount: opts.expectCount, repoRoot, fsOps });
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

      // 預設：全正式 PNG 清冊（或 --manifest 指定清冊）+ 登錄冊 Schema + 跨清冊完整性 + 路徑安全 + rawSha256 重驗 + 生命週期與發布閘門
      const r = verifyAllAssets({
        repoRoot,
        rawRoot: opts.rawRoot,
        strictRaw: opts.strictRaw,
        allowPartial: opts.allowPartial,
        manifestPath: verifiedManifestPath,
        mode: opts.mode,
        env,
        fsOps,
      });

      if (opts.reportJson || opts.reportMd) {
        const written = writeVerifyReports(r, {
          reportJsonPath: opts.reportJson,
          reportMdPath: opts.reportMd,
          allowedWriteRoots,
          force: opts.force,
          fsOps,
        });
        if (written.written.length > 0) log(`✔ 已輸出驗證報告：${written.written.join('、')}`);
      }

      for (const c of r.collections) {
        log(`  [${c.collection}] ${c.verifiedCount}/${c.expectedCount} 張（錯誤 ${c.errors.length}）`);
      }
      log(
        `  [rawSha256] ${r.rawVerification.status}（已驗 ${r.rawVerification.checked}、相符 ${r.rawVerification.matched}、失配 ${r.rawVerification.mismatched}、UNAVAILABLE ${r.rawVerification.unavailableCount}）`,
      );
      log(
        `  [cross-manifest] 登錄冊 ${r.registryAssetsTotal} 筆、循環 ${r.crossManifest.cycles.length} 環、斷鏈 ${r.crossManifest.brokenReferences.length}、重複 SHA ${r.crossManifest.duplicateShaGroups.length} 組、反向影響節點 ${r.crossManifest.reverseImpactCount}`,
      );
      log(
        `  [lifecycle] 檢核 ${r.lifecycle.checkedCount} 筆（失敗 ${r.lifecycle.failedAssetIds.length}）、下游失效標記 ${r.downstreamInvalidations.invalidatedAssets.length} 筆`,
      );
      log(
        `  [release-gate] mode=${r.releaseGate.mode}、結果=${r.releaseGate.ok ? 'PASS' : 'BLOCKED'}、可正式發布=${r.releaseGate.eligibleCount}/${r.releaseGate.evaluatedReferencedCount}、阻擋／警告=${r.releaseGate.blockedCount}、事後聲明=${r.releaseGate.afterTheFactAssets.length}`,
      );
      if (r.releaseGate.mode !== 'production' && r.releaseGate.warnings.length > 0) {
        for (const w of r.releaseGate.warnings) log(`  ⚠ ${w}`);
      }

      if (opts.impact) {
        const q = queryReverseImpact(r.reverseImpact, opts.impact);
        log(`  [impact] ${q.assetId}：直接依賴 ${q.directDependents.length} 筆（${q.directDependents.join(', ') || '無'}）；遞移依賴 ${q.transitiveDependents.length} 筆`);
      }

      if (!r.ok) {
        for (const m of r.errors) error(`✖ ${m}`);
        error(`全資產驗證失敗（正式 PNG ${r.formalPngVerified}/${r.formalPngTotal} 張，共 ${r.errors.length} 項錯誤）`);
        return 1;
      }
      log(`✔ 全資產驗證通過（正式 PNG ${r.formalPngVerified}/${r.formalPngTotal} 張、登錄冊 ${r.registryAssetsTotal} 筆）`);
      return 0;
    }
    if (opts.command === 'preview') {
      if (!opts.outDir) {
        error('✖ preview 必須指定 --out-dir（檢核圖不得寫入 Repo）');
        return 2;
      }
      const sysTmp = resolve(tmpdir());
      const rawRootEnv = env.SHINUAN_ART_RAW_ROOT?.trim();
      const previewReadRoots = [repoRoot, sysTmp, ...(rawRootEnv ? [resolve(rawRootEnv)] : [])];
      const previewWriteRoots = io.allowedWriteRoots
        ? allowedWriteRoots
        : [sysTmp, ...(rawRootEnv ? [resolve(rawRootEnv)] : [])];
      const assetsDir = opts.assetsDir
        ? assertCliPath(opts.assetsDir, previewReadRoots, {
            label: '--assets-dir',
            mustExist: true,
            baseDir: repoRoot,
            allowUserProfile: isPathWithin(sysTmp, resolve(repoRoot, opts.assetsDir)),
            fsOps,
          })
        : resolve(repoRoot, 'assets', 'cats', 'exotic_flat_face');
      const outDir = assertCliPath(opts.outDir, previewWriteRoots, {
        label: '--out-dir',
        mustExist: false,
        baseDir: repoRoot,
        allowUserProfile: isPathWithin(sysTmp, resolve(repoRoot, opts.outDir)),
        fsOps,
      });
      const r = generatePreviews({ assetsDir, outDir, log });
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
