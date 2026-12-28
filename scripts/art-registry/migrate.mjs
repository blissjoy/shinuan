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
// S2a 範圍：build 由 runtime 清冊與實際檔案匯入；有 --dropbox-root（或環境變數 SHINUAN_ART_RAW_ROOT）時，
// 再以 Dropbox 原圖雜湊索引回填 rawPath／rawSha256／rawStage，並把比對報告寫到 --report-dir（migrate-report.md）。
// 部分批次已移出 Dropbox：--archive-root 指定封存區，Dropbox 找不到時依 curated 的 archivedDirs 對應改讀，rawPath 不變（#395）。
// 沒有 Dropbox 根時維持 S1 行為（來源欄位全標 unknown）。有 --antigravity-extract 時一併解析 Antigravity 封存並套用 S3b（須同時給 --antigravity-zip、--antigravity-sha256-list、--dropbox-root），另寫 antigravity-linkage-report.md。

import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { extractOverrides } from './overrides.mjs';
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
import { withArchiveFallback } from './dropbox-index.mjs';
import { renderLinkageReport } from './s3b.mjs';
import { renderTraceReport } from './s4b.mjs';
import { renderBlockedReport } from './evidence.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');

const VALUE_OPTIONS = new Set([
  '--as-of',
  '--dropbox-root',
  '--archive-root',
  '--antigravity-extract',
  '--antigravity-zip',
  '--antigravity-sha256-list',
  '--report-dir',
  '--fault-after-renames',
  '--repo-root',
]);
const FLAG_OPTIONS = new Set(['--i-know-this-is-a-test', '--extract-overrides']);

const USAGE = '用法：migrate.mjs <build|check> --as-of YYYY-MM-DD [--dropbox-root <路徑>] [--archive-root <路徑>] [--antigravity-extract <路徑>] [--antigravity-zip <路徑>] [--antigravity-sha256-list <路徑>] [--report-dir <路徑>]';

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
  if (command === 'check' && opts['--extract-overrides']) throw new ExitError(EXIT_INPUT, 'check 不接受 --extract-overrides');
  return { command, opts, fault };
}

const REPORT_NAME = 'migrate-report.md';
const LINKAGE_REPORT_NAME = 'antigravity-linkage-report.md';
const BLOCKED_REPORT_NAME = 'evidence-scan-blocked.md';
const TRACE_REPORT_NAME = 'traceability-report.md';
const LEGACY_FILE = 'ART-LEGACY-INVENTORY.md';

/**
 * 工具報告（內容只取決於輸入，不含時間；連跑兩次位元組相同）。
 * @param {{ s2b?: any, s3b?: any, s4?: any, trace?: any, counts: Record<string, number>, findings: string[], rawStats: Record<string, { total: number, matched: number }>, rawNotes: string[], rawUnreferenced: string[] }} plan
 */
function renderReport(plan) {
  const L = ['# DEV-3 遷移工具報告（S2a 原圖雜湊索引＋S2b 狀態／授權／核准）', '', '本檔由 `scripts/art-registry/migrate.mjs build` 產生，內容只取決於輸入，不含時間。', ''];
  L.push('## 每集合筆數與 rawPath 相符數', '', '| 集合 | 登錄筆數 | 納入比對 | rawPath 相符 | rawPath 未相符（unknown） |', '| --- | --- | --- | --- | --- |');
  for (const [c, n] of Object.entries(plan.counts)) {
    const s = plan.rawStats[c];
    L.push(s ? `| ${c} | ${n} | ${s.total} | ${s.matched} | ${s.total - s.matched} |` : `| ${c} | ${n} | 0（S2a 不處理） | 0 | ${n} |`);
  }
  if (plan.s2b) {
    const s = plan.s2b;
    L.push('', '## S2b 狀態分布', '', '| status | 筆數 |', '| --- | --- |');
    for (const [k, v] of Object.entries(s.statusCounts).sort()) L.push(`| ${k} | ${v} |`);
    L.push('', `批次核准（Q13 B）回填筆數：${s.poFilled}；待用（D8）：${s.reservedCount}；dependsOn 回填：${s.depCount}`);
    const ok = s.d13Rows.filter((/** @type {any} */ r) => r.match).length;
    L.push('', `## D13 雜湊綁定（${s.d13Rows.length} 筆；相符 ${ok}、不符 ${s.d13Rows.length - ok}）`, '', '| 檔案 | 目前 output.sha256 | commit 內位元組 SHA-256 | 結果 |', '| --- | --- | --- | --- |');
    for (const r of s.d13Rows) L.push(`| ${r.file} | ${r.outputSha} | ${r.commitSha} | ${r.match ? '相符→approved' : '不符→processed'} |`);
  }
  if (plan.s4?.qa) {
    const s = plan.s4;
    L.push('', '## S4 證據副本與 approvals.qa 回填', '', `證據副本：本次來源 ${s.evidence.count} 檔、${s.evidence.bytes} bytes；evidence-index 共 ${s.evidence.indexed} 筆（其中 generation-transcript ${s.evidence.transcripts} 筆、沿用未變動的既有舊快照 ${s.evidence.carried} 筆）；機密掃描無命中，內嵌圖片偵測除下列 PO 例外外無命中。`);
    for (const x of s.exceptions ?? []) L.push('', `掃描例外（${x.decision}）：${x.source}｜${x.pattern}｜${x.count} 次｜${x.reason}`);
    if (s.excluded) {
      L.push('', `### 證據排除清單（只列名稱與原因）`, '');
      L.push(`- 封存內未被任何條目引用的 transcript，不複製（設計 §7.1 第 2 點：transcript 由實際被引用的對話決定）：${s.excluded.transcripts.length} 份`);
      L.push(...s.excluded.transcripts.map((/** @type {string} */ x) => `  - ${x}`));
      L.push(`- 策展表列出但沒有條目、qa 分組或 po-decision 引用的檔案：${s.excluded.curatedUnreferenced.length} 份${s.excluded.curatedUnreferenced.length ? '（目前仍複製，見交付摘要）' : ''}`);
      L.push(...s.excluded.curatedUnreferenced.map((/** @type {string} */ x) => `  - ${x}`));
      L.push('- 機密掃描或內嵌圖片偵測擋下的檔案：0 份（有命中時整批停止並另寫中止報告）');
    }
    L.push('', '| qa 分組 | 回填資產數 |', '| --- | --- |');
    for (const [k, v] of Object.entries(s.qa.perGroup)) L.push(`| ${k} | ${v} |`);
    L.push('', `approvals.qa 已回填 ${s.qa.filled} 筆；仍為 unknown ${s.qa.stillUnknown.length} 筆（查無 QA／審查報告）：`, '');
    L.push(...(s.qa.stillUnknown.length ? s.qa.stillUnknown.map((/** @type {string} */ x) => `- ${x}`) : ['無']));
    if (s.legacy) L.push('', `legacy 清冊：${s.legacy.count} 筆（${Object.entries(s.legacy.byKind).map(([k, v]) => `${k}=${v}`).join('、')}）`);
  }
  if (plan.trace) {
    const pngRows = plan.trace.rows.filter((/** @type {any} */ r) => r.png);
    L.push('', '## S4b 回填與追溯分級', '', `references／processing／prompt／dependsOn 回填明細與 L1～L7 見 ${TRACE_REPORT_NAME}；殘留 S1 占位 ${plan.trace.pending.length} 處。`);
    L.push('', `分母 ${pngRows.length}：${['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'].map((k) => `${k} ${pngRows.filter((/** @type {any} */ r) => r[k]).length}`).join('、')}`);
  }
  L.push('', `## FINDING（${plan.findings.length} 筆）`, '');
  L.push(...(plan.findings.length ? plan.findings.map((f) => `- ${f}`) : ['無']));
  L.push('', `## 多重相符（取第一個，其餘不寫進登錄；${plan.rawNotes.length} 筆）`, '');
  L.push(...(plan.rawNotes.length ? plan.rawNotes.map((f) => `- ${f}`) : ['無']));
  L.push('', `## 候選目錄內沒有任何條目引用的檔案（${plan.rawUnreferenced.length} 檔，僅供參考）`, '');
  L.push(...(plan.rawUnreferenced.length ? plan.rawUnreferenced.map((f) => `- ${f}`) : ['無']));
  return `${L.join('\n')}\n`;
}

/** 以 git 讀取指定 commit 內檔案的位元組；不存在回 null。 */
function realGitShow(/** @type {string} */ repoRoot) {
  return (/** @type {string} */ commit, /** @type {string} */ path) =>
    new Promise((res) => {
      execFile('git', ['show', `${commit}:${path}`], { cwd: repoRoot, encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }, (e, stdout) => res(e ? null : stdout));
    });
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
 * @param {{ io?: ReturnType<typeof createRealIo>, out?: (s: string) => void, err?: (s: string) => void, curated?: any, gitShow?: (commit: string, path: string) => Promise<Buffer | null> }} [deps]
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
      ['--archive-root', '封存根目錄'],
      ['--antigravity-extract', 'Antigravity 解壓目錄'],
      ['--report-dir', '報告目錄'],
    ]) {
      const v = flag === '--dropbox-root' ? dropbox : opts[flag];
      if (v === undefined) continue;
      await assertRootSafe(io, String(v), label, { allowUserProfile: false, mustExist: flag !== '--report-dir' });
      if (flag !== '--report-dir') readRoots.push(resolve(String(v)));
    }
    if (opts['--archive-root'] !== undefined && dropbox === undefined) throw new ExitError(EXIT_INPUT, '--archive-root 必須搭配 --dropbox-root');
    // 預審 R1 N8：zip 與 .sha256.txt 只放行這兩個確切檔案；所在目錄仍做圍堵檢查，但不加入讀取根
    /** @type {string[]} */
    const readFiles = [];
    for (const flag of ['--antigravity-zip', '--antigravity-sha256-list']) {
      if (opts[flag] === undefined) continue;
      literalCheck(String(opts[flag]), flag);
      const file = resolve(String(opts[flag]));
      await assertRootSafe(io, dirname(file), `${flag} 所在目錄`, { allowUserProfile: false, mustExist: true });
      readFiles.push(file);
    }
    const agFlags = ['--antigravity-extract', '--antigravity-zip', '--antigravity-sha256-list'].filter((f) => opts[f] !== undefined);
    if (agFlags.length > 0 && (agFlags.length !== 3 || dropbox === undefined)) {
      throw new ExitError(EXIT_INPUT, '--antigravity-extract、--antigravity-zip、--antigravity-sha256-list 必須同時指定，且須搭配 --dropbox-root');
    }
    const antigravity =
      agFlags.length === 3
        ? { extractRoot: resolve(String(opts['--antigravity-extract'])), zipPath: resolve(String(opts['--antigravity-zip'])), shaListPath: resolve(String(opts['--antigravity-sha256-list'])) }
        : null;

    const registryRoot = join(repoRoot, 'assets', 'registry');
    const reportDir = opts['--report-dir'] !== undefined ? resolve(String(opts['--report-dir'])) : null;
    const fs = createSafeFs({
      io,
      readRoots,
      readFiles,
      writeRules: [
        { root: registryRoot, allowDir: (rel) => rel === 'evidence' || rel.startsWith('evidence/'), allow: (rel) => /^(index|[a-z_]+\.registry)\.json$/.test(rel) || /^evidence\//.test(rel) },
        ...(reportDir ? [{ root: reportDir, allow: (/** @type {string} */ rel) => rel === REPORT_NAME || rel === LINKAGE_REPORT_NAME || rel === BLOCKED_REPORT_NAME || rel === TRACE_REPORT_NAME }] : []),
        { root: join(repoRoot, 'docs', 'architecture'), allow: (/** @type {string} */ rel) => rel === LEGACY_FILE },
      ],
    });

    // 2) 建立計畫（記憶體內）
    const loaded = loadStatic();
    const { schema, ajv, validate } = loaded;
    const curated = deps.curated ?? loaded.curated;
    // 已封存的批次：Dropbox 沒有時改讀封存根（#395）
    const planFs =
      opts['--archive-root'] === undefined
        ? fs
        : withArchiveFallback(fs, { dropboxRoot: resolve(String(dropbox)), archiveRoot: resolve(String(opts['--archive-root'])), map: curated.archivedDirs?.map ?? {} });
    // --extract-overrides：以空覆寫重建，再把與 repo 清冊的差異寫回覆寫資料檔
    const extract = opts['--extract-overrides'] === true;
    let overrides = curated.overridesFile ? JSON.parse(readFileSync(join(SCRIPT_DIR, curated.overridesFile), 'utf8')) : null;
    if (extract && overrides) overrides = { ...overrides, entries: {} };
    const plan = await buildPlan({ overrides, fs: planFs, repoRoot, schema, curated, dropboxRoot: dropbox === undefined ? null : resolve(String(dropbox)), gitShow: deps.gitShow ?? realGitShow(repoRoot), antigravity, asOf: opts['--as-of'] === undefined ? null : String(opts['--as-of']) });
    const validateDoc = (/** @type {string} */ name, /** @type {any} */ doc) => {
      if (!validate(doc)) throw new ExitError(EXIT_FINDING, `${name} 未通過 schema 驗證：${ajv.errorsText(validate.errors, { dataVar: 'doc' }).slice(0, 600)}`);
    };
    for (const f of plan.files) validateDoc(f.rel, f.doc);

    // 重抽覆寫資料：只寫覆寫資料檔，不動登錄與證據
    if (extract) {
      if (!overrides) throw new ExitError(EXIT_INPUT, '策展表未指定 overridesFile');
      const entries = await extractOverrides(plan.files, async (rel) => JSON.parse((await fs.readFile(join(repoRoot, rel))).toString('utf8')));
      writeFileSync(join(SCRIPT_DIR, curated.overridesFile), `${JSON.stringify({ ...overrides, entries }, null, 2)}\n`);
      for (const f of plan.findings) err(`發現問題：${f}`);
      out(`已寫入覆寫資料：${Object.keys(entries).length} 筆`);
      return EXIT_OK;
    }

    // S4 機密掃描／內嵌圖片命中：整批停止（Q16 A），只寫中止報告
    if (plan.s4?.blocked.length > 0) {
      if (command === 'build' && reportDir && dropbox !== undefined) {
        await applyPlan({ fs, plan: [{ path: join(reportDir, BLOCKED_REPORT_NAME), bytes: Buffer.from(renderBlockedReport(plan.s4.blocked), 'utf8') }] });
      }
      for (const b of plan.s4.blocked) err(`證據掃描命中（${b.kind}）：${b.source}｜${b.pattern}｜${b.count} 次`);
      err('S4 整批停止：未寫入任何登錄或證據檔（PO 裁定 Q16 A）');
      return EXIT_FINDING;
    }
    const allOut = [...plan.extra, ...plan.files];

    // 報告（build 才寫；有 FINDING 也要寫，方便回報 Manager）
    /** @param {number | null} faultK */
    const writeReport = async (faultK) => {
      if (command !== 'build' || !reportDir || dropbox === undefined) return;
      const reports = [{ path: join(reportDir, REPORT_NAME), bytes: Buffer.from(renderReport(plan), 'utf8') }];
      if (plan.s3b) reports.push({ path: join(reportDir, LINKAGE_REPORT_NAME), bytes: Buffer.from(renderLinkageReport(plan.s3b), 'utf8') });
      if (plan.trace) reports.push({ path: join(reportDir, TRACE_REPORT_NAME), bytes: Buffer.from(renderTraceReport(plan.trace), 'utf8') });
      await applyPlan({ fs, plan: reports, faultAfterRenames: faultK });
    };

    if (plan.findings.length > 0) {
      await writeReport(null);
      for (const f of plan.findings) err(`發現問題：${f}`);
      return EXIT_FINDING;
    }

    const total = Object.values(plan.counts).reduce((a, b) => a + b, 0);

    if (command === 'check') {
      /** @type {string[]} */
      const diffs = [];
      for (const f of allOut) {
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
      out(`check 通過：${allOut.length} 份檔案、${total} 筆資產與重新產生結果完全一致`);
      return EXIT_OK;
    }

    // 3) build：暫存 → 讀回驗證 → 固定順序 rename
    const result = await applyPlan({
      fs,
      plan: allOut.map((f) => ({ path: f.path, bytes: f.bytes })),
      cleanDirs: [registryRoot],
      validate: (path, bytes) => {
        const hit = plan.files.find((f) => f.path === path);
        if (hit) validateDoc(hit.rel, JSON.parse(bytes.toString('utf8')));
      },
      faultAfterRenames: fault,
    });
    await writeReport(null);
    out(`build 完成：${total} 筆資產（${Object.entries(plan.counts).map(([k, v]) => `${k}=${v}`).join('、')}）；寫入 ${result.written.length} 份、未變動 ${result.unchanged.length} 份${plan.s4 ? `；證據 ${plan.s4.evidence.count} 檔／${plan.s4.evidence.bytes} bytes` : ''}`);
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
