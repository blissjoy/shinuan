#!/usr/bin/env node
// SHINUAN-ART-DEV3（#272）｜美術資產登錄冊遷移工具 CLI（設計 §2）。
//
//   node scripts/art-registry/migrate.mjs build --as-of YYYY-MM-DD [選項]
//   node scripts/art-registry/migrate.mjs check [--as-of YYYY-MM-DD]
//
// 結束碼：0 成功；1 發現問題（雜湊／覆蓋不一致、check 差異、驗證失敗）；
//        2 參數、路徑圍堵或輸入缺漏（此時尚未讀寫任何檔案）；
//        3 僅限測試：--fault-after-renames 注入的中斷。
//
// S1 範圍：build 只由 runtime 清冊與實際檔案匯入；--dropbox-root、--antigravity-*、--report-dir
// 目前只做參數與圍堵檢查，不讀取其內容（S2～S4 才會使用）。

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import {
  EXIT_FAULT,
  EXIT_FINDING,
  EXIT_INPUT,
  EXIT_OK,
  ExitError,
  applyPlan,
  assertRootSafe,
  createRealIo,
  createSafeFs,
  literalCheck,
} from './fs-safe.mjs';
import { buildPlan } from './build-plan.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');

const VALUE_OPTIONS = new Set([
  '--as-of',
  '--dropbox-root',
  '--antigravity-extract',
  '--antigravity-zip',
  '--antigravity-sha256-list',
  '--report-dir',
  '--fault-after-renames',
  '--repo-root',
]);
const FLAG_OPTIONS = new Set(['--i-know-this-is-a-test']);

const USAGE = '用法：migrate.mjs <build|check> --as-of YYYY-MM-DD [--dropbox-root <路徑>] [--antigravity-extract <路徑>] [--antigravity-zip <路徑>] [--antigravity-sha256-list <路徑>] [--report-dir <路徑>]';

/** @param {string[]} argv */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== 'build' && command !== 'check') throw new ExitError(EXIT_INPUT, `未知子命令：${command ?? '(無)'}\n${USAGE}`);
  /** @type {Record<string, string | boolean>} */
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (FLAG_OPTIONS.has(a)) opts[a] = true;
    else if (VALUE_OPTIONS.has(a)) {
      const v = rest[++i];
      if (v === undefined || v.startsWith('--')) throw new ExitError(EXIT_INPUT, `${a} 需要一個值`);
      opts[a] = v;
    } else throw new ExitError(EXIT_INPUT, `未知參數：${a}\n${USAGE}`);
  }
  const asOf = /** @type {string | undefined} */ (opts['--as-of']);
  if (command === 'build' && asOf === undefined) throw new ExitError(EXIT_INPUT, `build 必須指定 --as-of\n${USAGE}`);
  if (asOf !== undefined) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(asOf);
    const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
    if (!m || !d || d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) {
      throw new ExitError(EXIT_INPUT, '--as-of 須為有效的 YYYY-MM-DD');
    }
  }
  let fault = null;
  if (opts['--fault-after-renames'] !== undefined) {
    if (!opts['--i-know-this-is-a-test']) throw new ExitError(EXIT_INPUT, '--fault-after-renames 必須同時指定 --i-know-this-is-a-test');
    if (!/^\d+$/.test(String(opts['--fault-after-renames']))) throw new ExitError(EXIT_INPUT, '--fault-after-renames 須為非負整數');
    fault = Number(opts['--fault-after-renames']);
  } else if (opts['--i-know-this-is-a-test']) {
    throw new ExitError(EXIT_INPUT, '--i-know-this-is-a-test 只能與 --fault-after-renames 併用');
  }
  if (command === 'check' && fault !== null) throw new ExitError(EXIT_INPUT, 'check 不接受 --fault-after-renames');
  return { command, opts, fault };
}

/** 由 schema 與 curated 取得驗證器。 */
function loadStatic() {
  const schema = JSON.parse(readFileSync(join(DEFAULT_REPO_ROOT, 'docs', 'architecture', 'asset-registry.schema.json'), 'utf8'));
  const curated = JSON.parse(readFileSync(join(SCRIPT_DIR, 'curated-sources.json'), 'utf8'));
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const validate = ajv.compile(schema);
  return { schema, curated, validate, ajv };
}

/**
 * @param {string[]} argv
 * @param {{ io?: ReturnType<typeof createRealIo>, out?: (s: string) => void, err?: (s: string) => void }} [deps]
 * @returns {Promise<number>} 結束碼
 */
export async function main(argv, deps = {}) {
  const out = deps.out ?? ((s) => process.stdout.write(`${s}\n`));
  const err = deps.err ?? ((s) => process.stderr.write(`${s}\n`));
  const io = deps.io ?? createRealIo();
  try {
    const { command, opts, fault } = parseArgs(argv);
    const repoRoot = resolve(String(opts['--repo-root'] ?? DEFAULT_REPO_ROOT));

    // 1) 圍堵：任何讀寫之前先完成（只用 lstat／realpath）
    await assertRootSafe(io, repoRoot, 'repo 根目錄', { allowUserProfile: true, mustExist: true });
    /** @type {string[]} */
    const readRoots = [repoRoot];
    const dropbox = opts['--dropbox-root'] ?? process.env.SHINUAN_ART_RAW_ROOT;
    for (const [flag, label] of [
      ['--dropbox-root', 'Dropbox 根目錄'],
      ['--antigravity-extract', 'Antigravity 解壓目錄'],
      ['--report-dir', '報告目錄'],
    ]) {
      const v = flag === '--dropbox-root' ? dropbox : opts[flag];
      if (v === undefined) continue;
      await assertRootSafe(io, String(v), label, { allowUserProfile: false, mustExist: flag !== '--report-dir' });
      if (flag !== '--report-dir') readRoots.push(resolve(String(v)));
    }
    for (const flag of ['--antigravity-zip', '--antigravity-sha256-list']) {
      if (opts[flag] !== undefined) literalCheck(String(opts[flag]), flag);
    }

    const registryRoot = join(repoRoot, 'assets', 'registry');
    const fs = createSafeFs({
      io,
      readRoots,
      writeRules: [{ root: registryRoot, allow: (rel) => /^(index|[a-z_]+\.registry)\.json$/.test(rel) || /^evidence\//.test(rel) }],
    });

    // 2) 建立計畫（記憶體內）
    const { schema, curated, ajv, validate } = loadStatic();
    const plan = await buildPlan({ fs, repoRoot, schema, curated });
    const validateDoc = (/** @type {string} */ name, /** @type {any} */ doc) => {
      if (!validate(doc)) throw new ExitError(EXIT_FINDING, `${name} 未通過 schema 驗證：${ajv.errorsText(validate.errors, { dataVar: 'doc' }).slice(0, 600)}`);
    };
    for (const f of plan.files) validateDoc(f.rel, f.doc);

    if (plan.findings.length > 0) {
      for (const f of plan.findings) err(`發現問題：${f}`);
      return EXIT_FINDING;
    }

    const total = Object.values(plan.counts).reduce((a, b) => a + b, 0);

    if (command === 'check') {
      /** @type {string[]} */
      const diffs = [];
      for (const f of plan.files) {
        let cur = null;
        try {
          cur = await fs.readFile(f.path);
        } catch (e) {
          if (/** @type {any} */ (e)?.code !== 'ENOENT') throw e;
        }
        if (!cur || Buffer.compare(cur, f.bytes) !== 0) diffs.push(f.rel);
      }
      if (diffs.length > 0) {
        for (const d of diffs) err(`check 差異：${d}`);
        return EXIT_FINDING;
      }
      out(`check 通過：${plan.files.length} 份檔案、${total} 筆資產與重新產生結果完全一致`);
      return EXIT_OK;
    }

    // 3) build：暫存 → 讀回驗證 → 固定順序 rename
    const result = await applyPlan({
      fs,
      plan: plan.files.map((f) => ({ path: f.path, bytes: f.bytes })),
      cleanDirs: [registryRoot],
      validate: (path, bytes) => {
        const rel = plan.files.find((f) => f.path === path)?.rel ?? path;
        validateDoc(rel, JSON.parse(bytes.toString('utf8')));
      },
      faultAfterRenames: fault,
    });
    out(`build 完成：${total} 筆資產（${Object.entries(plan.counts).map(([k, v]) => `${k}=${v}`).join('、')}）；寫入 ${result.written.length} 份、未變動 ${result.unchanged.length} 份`);
    return EXIT_OK;
  } catch (e) {
    if (e instanceof ExitError) {
      err(e.message);
      return e.code;
    }
    err(`未預期錯誤：${/** @type {any} */ (e)?.message ?? e}`);
    return EXIT_FINDING;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}

export { EXIT_FAULT };
