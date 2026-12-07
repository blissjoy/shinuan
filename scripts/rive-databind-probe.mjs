#!/usr/bin/env node
// SHINUAN-SPIKE-RIVE-DATABINDING-01（Issue #139）｜databind_probe 最小實驗資產之 Rive CLI 建置／驗證封裝（純 Node.js ESM，零新增依賴）。
//
// 用法：
//   node scripts/rive-databind-probe.mjs verify   # rive --verify ＋ rive inspect --json --all ＋ 兩份 .riv 存在／檔頭／SHA-256 一致檢核
//   node scripts/rive-databind-probe.mjs build    # 前置 verify／inspect → 刪除舊產物 → rive --publish（零腳本專案，無需簽章，
//                                                 #   輸出未簽章 riv）→ 先寫暫存檔檢核後 rename 為
//                                                 #   assets/rive/databind_probe.riv 與 Android res/raw/databind_probe.riv → 兩份 SHA-256 一致檢核
//
// pnpm 入口：pnpm rive:probe:verify ／ pnpm rive:probe:build
//
// Rive CLI 解析、啟動與 --verify 摘要判定沿用 scripts/rive-build.mjs（#163 規範：fail-closed）。
// 建置產物與日誌一律落於 test-results/_tmp/rive-databind-probe/（既有 .gitignore 已忽略）。
// 本檔之純函式（judgeInspect、sha256Hex、judgeSha256Match 等）可被單元測試直接呼叫，不需真實 Rive CLI。
// 全部通過退出碼 0；驗證失敗 1；參數或環境錯誤（含 CLI 無法啟動）2。

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { RIV_MAGIC, REPO_ROOT, RiveLaunchError, judgeVerify, parseVerifySummary, resolveRiveCli, runRive } from './rive-build.mjs';

export const PROBE_PROJECT_DIR = resolve(REPO_ROOT, 'assets', 'rive', 'databind-probe-rml');
export const PROBE_BUILD_DIR = resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-databind-probe');
export const PROBE_NAME = 'databind_probe';
export const PROBE_BUILT_RIV = resolve(PROBE_BUILD_DIR, `${PROBE_NAME}.riv`);
export const PROBE_OFFICIAL_RIV = resolve(REPO_ROOT, 'assets', 'rive', `${PROBE_NAME}.riv`);
export const PROBE_ANDROID_RIV = resolve(REPO_ROOT, 'apps', 'android-rive-spike', 'android', 'app', 'src', 'main', 'res', 'raw', `${PROBE_NAME}.riv`);

/**
 * @param {Uint8Array | Buffer} bytes
 * @returns {string} 小寫十六進位 SHA-256
 */
export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * 判定兩份 SHA-256 是否一致（fail-closed：任一為空或格式不是 64 位十六進位即未通過）。
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {{ ok: boolean, reason: string }}
 */
export function judgeSha256Match(a, b) {
  const valid = (/** @type {string | null | undefined} */ h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
  if (!valid(a) || !valid(b)) return { ok: false, reason: `SHA-256 無效或缺漏（a=${JSON.stringify(a ?? null)}, b=${JSON.stringify(b ?? null)}）` };
  if (a !== b) return { ok: false, reason: `SHA-256 不一致（${a} ≠ ${b}）` };
  return { ok: true, reason: `SHA-256 一致（${a}）` };
}

/**
 * 判定 `rive inspect --json --all` 結果（fail-closed）：退出碼 0、JSON 可解析、`problems` 為空陣列。
 * @param {number | null} status
 * @param {any} json
 * @returns {{ ok: boolean, reason: string }}
 */
export function judgeInspect(status, json) {
  if (status !== 0) return { ok: false, reason: `CLI 退出碼 ${status}（非 0）` };
  if (json === null || typeof json !== 'object') return { ok: false, reason: '輸出不是可解析之 JSON 物件' };
  if (!Array.isArray(json.problems)) return { ok: false, reason: '缺少 problems 陣列' };
  if (json.problems.length !== 0) return { ok: false, reason: `problems 非空：${JSON.stringify(json.problems)}` };
  return { ok: true, reason: 'problems: []' };
}

/**
 * 檢核 `.riv`：存在、`RIVE` 檔頭、非空；回傳 SHA-256。
 * @param {string} file
 * @returns {{ ok: boolean, exists: boolean, size: number, magic: string, sha256: string | null }}
 */
export function inspectRivFile(file) {
  if (!existsSync(file)) return { ok: false, exists: false, size: 0, magic: '', sha256: null };
  const buf = readFileSync(file);
  const magic = buf.subarray(0, 4).toString('latin1');
  return { ok: magic === RIV_MAGIC && buf.length > 0, exists: true, size: buf.length, magic, sha256: sha256Hex(buf) };
}

/**
 * 檢核正式 `.riv` 與 Android res/raw 副本：各自有效，且 SHA-256 一致。
 * @param {string} officialFile
 * @param {string} androidFile
 * @returns {{ ok: boolean, reason: string, official: ReturnType<typeof inspectRivFile>, android: ReturnType<typeof inspectRivFile> }}
 */
export function checkRivPair(officialFile = PROBE_OFFICIAL_RIV, androidFile = PROBE_ANDROID_RIV) {
  const official = inspectRivFile(officialFile);
  const android = inspectRivFile(androidFile);
  if (!official.ok) return { ok: false, reason: `${officialFile} ${official.exists ? `檔頭 ${JSON.stringify(official.magic)} 非 RIVE 或為空` : '不存在（請先執行 pnpm rive:probe:build）'}`, official, android };
  if (!android.ok) return { ok: false, reason: `${androidFile} ${android.exists ? `檔頭 ${JSON.stringify(android.magic)} 非 RIVE 或為空` : '不存在（請先執行 pnpm rive:probe:build）'}`, official, android };
  const m = judgeSha256Match(official.sha256, android.sha256);
  return { ok: m.ok, reason: m.reason, official, android };
}

/**
 * 雙檔交易式安裝（M-1、ChatGPT R1 B-1）：先寫暫存檔並檢核（有效、與建置產物 SHA-256 一致、兩份一致），
 * 並備份既有的兩個目標；依序 rename 覆蓋；任一步 rename 失敗或最終 pair 驗證失敗，
 * 皆由備份還原兩個目標（並以 SHA-256 驗證還原結果），最後清除暫存與備份檔。
 * 原本不存在的目標於回復時刪除。還原本身失敗時保留備份檔（`.bak`）並於 reason 說明。
 * @param {string} builtFile
 * @param {string} officialFile
 * @param {string} androidFile
 * @param {{ renameSync?: typeof renameSync, checkRivPair?: typeof checkRivPair }} [deps] 測試用故障注入
 * @returns {{ ok: boolean, reason: string, pair: ReturnType<typeof checkRivPair> | null }}
 */
export function installRivPair(builtFile, officialFile, androidFile, deps = {}) {
  const rename = deps.renameSync ?? renameSync;
  const check = deps.checkRivPair ?? checkRivPair;
  const built = inspectRivFile(builtFile);
  if (!built.ok) return { ok: false, reason: `建置產物 ${builtFile} 無效或不存在`, pair: null };
  const targets = [officialFile, androidFile];
  const tmps = targets.map((t) => `${t}.tmp`);
  const baks = targets.map((t) => `${t}.bak`);
  /** @type {Array<string | null>} 既有目標之原始 SHA-256（不存在為 null） */
  const originals = targets.map((t) => (existsSync(t) ? sha256Hex(readFileSync(t)) : null));
  let keepBackups = false;
  /** 由備份還原兩個目標並驗證；回傳是否成功。 */
  const rollback = () => {
    let restored = true;
    targets.forEach((t, i) => {
      try {
        if (originals[i] === null) rmSync(t, { force: true });
        else {
          copyFileSync(baks[i], tmps[i]);
          rename(tmps[i], t);
          if (sha256Hex(readFileSync(t)) !== originals[i]) restored = false;
        }
      } catch {
        restored = false;
      }
    });
    if (!restored) keepBackups = true;
    return restored;
  };
  try {
    mkdirSync(dirname(officialFile), { recursive: true });
    mkdirSync(dirname(androidFile), { recursive: true });
    for (const t of tmps) copyFileSync(builtFile, t);
    const tmpPair = check(tmps[0], tmps[1]);
    if (!tmpPair.ok || tmpPair.official.sha256 !== built.sha256) {
      return { ok: false, reason: tmpPair.ok ? `暫存檔 SHA-256 與建置產物不符（${tmpPair.official.sha256} ≠ ${built.sha256}）` : tmpPair.reason, pair: null };
    }
    targets.forEach((t, i) => {
      if (originals[i] !== null) copyFileSync(t, baks[i]);
    });
    let failure = '';
    try {
      rename(tmps[0], officialFile);
      rename(tmps[1], androidFile);
      const pair = check(officialFile, androidFile);
      if (pair.ok && pair.official.sha256 === built.sha256) return { ok: true, reason: pair.reason, pair };
      failure = `安裝後 pair 驗證失敗：${pair.reason}`;
    } catch (e) {
      failure = `安裝失敗：${/** @type {Error} */ (e).message}`;
    }
    const restored = rollback();
    return { ok: false, reason: `${failure}（${restored ? '已還原兩份既有正式檔並驗證 SHA-256' : '還原未完全成功，備份檔 .bak 已保留，請人工檢查'}）`, pair: null };
  } catch (e) {
    return { ok: false, reason: `安裝失敗：${/** @type {Error} */ (e).message}`, pair: null };
  } finally {
    for (const f of tmps) rmSync(f, { force: true });
    if (!keepBackups) for (const f of baks) rmSync(f, { force: true });
  }
}

/**
 * @param {string[]} argv
 * @returns {{ command: string | undefined }}
 */
export function parseArgs(argv) {
  const args = argv.filter((a) => a !== '--');
  if (args.length > 1) throw new Error(`未知參數：${args[1]}`);
  return { command: args[0] };
}

/**
 * `rive --verify` 與 `rive inspect --json --all` 雙重檢核。
 * @param {string} cli
 * @returns {boolean}
 */
function checkProject(cli) {
  let ok = true;
  const v = runRive(cli, [PROBE_PROJECT_DIR, '--verify']);
  const text = `${v.stdout}\n${v.stderr}`;
  process.stdout.write(`${text.trim()}\n`);
  const verdict = judgeVerify(v.status, parseVerifySummary(text));
  if (!verdict.ok) {
    console.error(`✗ rive --verify 未通過：${verdict.reason}`);
    ok = false;
  } else console.log(`✓ rive --verify：${verdict.reason}`);

  const ins = runRive(cli, ['inspect', PROBE_PROJECT_DIR, '--json', '--all']);
  let json = null;
  try {
    json = JSON.parse(ins.stdout);
  } catch {
    json = null;
  }
  const iv = judgeInspect(ins.status, json);
  if (!iv.ok) {
    console.error(`✗ rive inspect --json --all 未通過：${iv.reason}${ins.stderr ? `（${ins.stderr.trim()}）` : ''}`);
    ok = false;
  } else console.log(`✓ rive inspect --json --all：${iv.reason}`);
  return ok;
}

/** @param {string} cli */
function cmdVerify(cli) {
  let ok = checkProject(cli);
  const pair = checkRivPair();
  if (!pair.ok) {
    console.error(`✗ databind_probe.riv 雙份檢核未通過：${pair.reason}`);
    ok = false;
  } else console.log(`✓ databind_probe.riv 雙份（assets/rive 與 Android res/raw）：${pair.official.size} bytes、RIVE 檔頭、${pair.reason}`);
  return ok ? 0 : 1;
}

/** @param {string} cli */
function cmdBuild(cli) {
  if (!checkProject(cli)) {
    console.error('✗ 前置驗證未通過，停止 build');
    return 1;
  }
  mkdirSync(PROBE_BUILD_DIR, { recursive: true });
  // publish 前先刪除舊建置產物，避免 publish 退出碼 0 卻未寫出新檔時以殘留舊檔通過檢核（M-1）。
  rmSync(PROBE_BUILT_RIV, { force: true });
  const r = runRive(cli, [PROBE_PROJECT_DIR, '--publish']);
  process.stdout.write(`${r.stdout}${r.stderr}`.trim() + '\n');
  if (r.status !== 0) {
    console.error(`✗ rive --publish 失敗（exit ${r.status}）`);
    return 1;
  }
  const built = inspectRivFile(PROBE_BUILT_RIV);
  if (!built.ok) {
    console.error(`✗ 建置產物 ${PROBE_BUILT_RIV} 無效（exists=${built.exists}, magic=${JSON.stringify(built.magic)}）`);
    return 1;
  }
  const inst = installRivPair(PROBE_BUILT_RIV, PROBE_OFFICIAL_RIV, PROBE_ANDROID_RIV);
  if (!inst.ok) {
    console.error(`✗ 複製後檢核未通過：${inst.reason}（建置產物 SHA-256 ${built.sha256}；正式檔未被覆寫）`);
    return 1;
  }
  const pair = inst.pair;
  console.log(`✓ 已輸出 assets/rive/${PROBE_NAME}.riv 與 Android res/raw/${PROBE_NAME}.riv（${pair.official.size} bytes，${pair.reason}）`);
  return 0;
}

/**
 * @param {string[]} argv
 * @returns {number}
 */
export function main(argv) {
  let opts;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    console.error(`參數錯誤：${/** @type {Error} */ (e).message}`);
    return 2;
  }
  const commands = ['verify', 'build'];
  if (!opts.command || !commands.includes(opts.command)) {
    console.error(`用法：node scripts/rive-databind-probe.mjs <${commands.join('|')}>`);
    return 2;
  }
  const cli = resolveRiveCli();
  if (!cli) {
    console.error('找不到 Rive CLI：請設定 RIVE_CLI_PATH、將 rive 加入 PATH，或安裝至 %USERPROFILE%\\.rive\\bin\\rive.exe');
    return 2;
  }
  console.log(`Rive CLI：${cli}`);
  try {
    return opts.command === 'verify' ? cmdVerify(cli) : cmdBuild(cli);
  } catch (e) {
    if (e instanceof RiveLaunchError) {
      console.error(`✗ ${e.message}`);
      return 2;
    }
    throw e;
  }
}

function isDirectRun() {
  const entry = process.argv[1];
  return Boolean(entry) && import.meta.url === pathToFileURL(resolve(entry)).href;
}

if (isDirectRun()) process.exitCode = main(process.argv.slice(2));
