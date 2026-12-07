#!/usr/bin/env node
// SHINUAN-B2-01b｜Rive CLI 建置／驗證工具（純 Node.js ESM，零新增依賴）。
//
// 用法：
//   node scripts/rive-build.mjs verify                          # rive --verify ＋ rive inspect --json --all ＋ .riv header 檢核
//   node scripts/rive-build.mjs inspect                         # 印出 rive inspect --summary
//   node scripts/rive-build.mjs build                           # rive --publish（本機）→ 複製為 assets/rive/shinuan_cat_core.riv
//   node scripts/rive-build.mjs screenshot [--out-dir <dir>] [--frames 0,20,40,...]
//                                                               # 基準靜止圖＋ idle 多幀預覽 PNG
//
// pnpm 入口：pnpm rive:verify ／ pnpm rive:build ／ pnpm rive:screenshot -- --out-dir <dir>
//
// Rive CLI 解析順序：環境變數 RIVE_CLI_PATH → PATH 中之 rive → Windows 預設 %USERPROFILE%\.rive\bin\rive.exe。
// 建置產物、referenced sidecar PNG 與日誌一律落於 test-results/_tmp/rive-build/（既有 .gitignore 已忽略），
// 僅正式 .riv 由 build 指令複製至 assets/rive/shinuan_cat_core.riv。
// Windows PATH 命中 rive.cmd／rive.bat 時改由 %ComSpec% /d /s /c 啟動（安全引用參數）；CLI 無法啟動回報可讀訊息並以退出碼 2 結束。
// verify 判定為 fail-closed：退出碼須為 0，且輸出須含至少一筆 `verified (... N errors, M warnings)` 摘要，每一筆皆為 0／0；無摘要或任一筆非 0（含多筆不一致）即未通過。
// 全部通過退出碼 0；驗證失敗 1；參數或環境錯誤（含 CLI 無法啟動）2。

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
export const RML_PROJECT_DIR = resolve(REPO_ROOT, 'assets', 'rive', 'shinuan-cat-rml');
export const BUILD_DIR = resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-build');
export const PROJECT_NAME = 'shinuan_cat_core';
export const BUILT_RIV = resolve(BUILD_DIR, `${PROJECT_NAME}.riv`);
export const OFFICIAL_RIV = resolve(REPO_ROOT, 'assets', 'rive', `${PROJECT_NAME}.riv`);
export const DEFAULT_SCREENSHOT_DIR = resolve(BUILD_DIR, 'screenshots');
/** idle 循環 120 影格（60 fps）；預設擷取 6 幀涵蓋一個完整呼吸週期。 */
export const DEFAULT_IDLE_FRAMES = Object.freeze([0, 20, 40, 60, 80, 100]);
/** `.riv` 檔頭魔術字（ASCII `RIVE`）。 */
export const RIV_MAGIC = 'RIVE';

/**
 * 依序解析 Rive CLI 執行檔：RIVE_CLI_PATH → PATH → Windows 預設安裝路徑。
 * @param {NodeJS.ProcessEnv} [env]
 * @returns {string | null}
 */
export function resolveRiveCli(env = process.env) {
  const fromEnv = env.RIVE_CLI_PATH;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;
  const names = process.platform === 'win32' ? ['rive.exe', 'rive.cmd', 'rive'] : ['rive'];
  for (const dir of (env.PATH ?? env.Path ?? '').split(delimiter)) {
    if (!dir) continue;
    for (const n of names) {
      const p = join(dir, n);
      if (existsSync(p) && statSync(p).isFile()) return p;
    }
  }
  const fallback = join(env.USERPROFILE ?? homedir(), '.rive', 'bin', process.platform === 'win32' ? 'rive.exe' : 'rive');
  return existsSync(fallback) ? fallback : null;
}

/** Rive CLI 無法啟動（找不到、非可執行檔、cmd.exe 啟動失敗等）；與「CLI 已執行但回傳非 0」區分。 */
export class RiveLaunchError extends Error {
  /**
   * @param {string} cli
   * @param {string} reason
   */
  constructor(cli, reason) {
    super(`無法啟動 Rive CLI（${cli}）：${reason}`);
    this.name = 'RiveLaunchError';
    this.cli = cli;
  }
}

/**
 * Windows 命令列腳本（.cmd／.bat）無法由 `spawn` 直接執行，須交給 cmd.exe。
 * @param {string} cli
 * @param {string} [platform]
 */
export function isWindowsBatchScript(cli, platform = process.platform) {
  return platform === 'win32' && /\.(cmd|bat)$/i.test(cli);
}

/**
 * 以雙引號包覆 cmd.exe 參數。含雙引號、百分號（環境變數展開）或換行者無法在 cmd.exe 安全引用，一律拒絕。
 * @param {string} arg
 */
export function quoteCmdArg(arg) {
  if (/["%\r\n]/.test(arg) || arg.includes(String.fromCharCode(0))) throw new Error(`參數含 cmd.exe 無法安全引用之字元（雙引號、百分號、換行或 NUL）：${JSON.stringify(arg)}`);
  return `"${arg}"`;
}

/**
 * 決定實際 spawn 之命令、參數與選項：一般執行檔直接啟動；Windows .cmd／.bat 以
 * `%ComSpec% /d /s /c "<已引用命令列>"` 啟動（verbatim 參數，由 quoteCmdArg 安全引用）。
 * @param {string} cli
 * @param {string[]} args
 * @param {{ platform?: string, env?: NodeJS.ProcessEnv }} [opts]
 * @returns {{ command: string, args: string[], verbatim: boolean }}
 */
export function buildSpawnPlan(cli, args, opts = {}) {
  const platform = opts.platform ?? process.platform;
  const env = opts.env ?? process.env;
  if (!isWindowsBatchScript(cli, platform)) return { command: cli, args, verbatim: false };
  const commandLine = [cli, ...args].map(quoteCmdArg).join(' ');
  return { command: env.ComSpec ?? env.COMSPEC ?? 'cmd.exe', args: ['/d', '/s', '/c', `"${commandLine}"`], verbatim: true };
}

/**
 * 執行 Rive CLI（不經 shell；Windows .cmd／.bat 例外，見 buildSpawnPlan）。
 * 啟動失敗拋出 RiveLaunchError；CLI 已執行者回傳其 status（可能非 0）。
 * @param {string} cli
 * @param {string[]} args
 * @returns {{ status: number | null, stdout: string, stderr: string }}
 */
export function runRive(cli, args) {
  let plan;
  try {
    plan = buildSpawnPlan(cli, args);
  } catch (e) {
    throw new RiveLaunchError(cli, /** @type {Error} */ (e).message);
  }
  const r = spawnSync(plan.command, plan.args, {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
    windowsVerbatimArguments: plan.verbatim,
  });
  if (r.error) throw new RiveLaunchError(cli, /** @type {NodeJS.ErrnoException} */ (r.error).code ? `${/** @type {NodeJS.ErrnoException} */ (r.error).code}（${r.error.message}）` : r.error.message);
  if (r.status === null) throw new RiveLaunchError(cli, `程序被訊號終止（${r.signal ?? 'unknown'}）`);
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/**
 * 解析 `rive --verify` 輸出中「全部」`verified (... N errors, M warnings)` 摘要（依出現順序）。
 * 無任何摘要時回傳空陣列。
 * @param {string} text
 * @returns {{ errors: number, warnings: number }[]}
 */
export function parseVerifySummary(text) {
  const re = /verified \([^)]*?(\d+) errors?, (\d+) warnings?\)/g;
  return [...text.matchAll(re)].map((m) => ({ errors: Number(m[1]), warnings: Number(m[2]) }));
}

/**
 * 判定 verify 結果（fail-closed）：退出碼須為 0，且至少一筆摘要、每一筆皆為 0 errors、0 warnings。
 * 無摘要、任一筆非 0（含多筆不一致）一律未通過，並回傳可讀原因。
 * @param {number | null} status
 * @param {{ errors: number, warnings: number }[]} summaries
 * @returns {{ ok: boolean, reason: string }}
 */
export function judgeVerify(status, summaries) {
  if (status !== 0) return { ok: false, reason: `CLI 退出碼 ${status}（非 0）` };
  if (summaries.length === 0) return { ok: false, reason: '輸出中沒有任何 verified (... errors, ... warnings) 摘要' };
  const bad = summaries.map((s, i) => ({ s, i })).filter(({ s }) => s.errors !== 0 || s.warnings !== 0);
  if (bad.length > 0) {
    const detail = bad.map(({ s, i }) => `第 ${i + 1}/${summaries.length} 筆為 ${s.errors} errors、${s.warnings} warnings`).join('；');
    const mixed = bad.length < summaries.length ? '（多筆摘要不一致）' : '';
    return { ok: false, reason: `${detail}${mixed}` };
  }
  return { ok: true, reason: `${summaries.length} 筆摘要皆為 0 errors、0 warnings` };
}

/**
 * `rive <project> --verify`。
 * @param {string} cli
 */
export function riveVerify(cli) {
  const r = runRive(cli, [RML_PROJECT_DIR, '--verify']);
  const text = `${r.stdout}\n${r.stderr}`;
  return { ...r, text, summaries: parseVerifySummary(text) };
}

/**
 * `rive inspect <project> --json --all`，回傳解析後 JSON（含 editor-only 欄位如 exportTypeValue）。
 * @param {string} cli
 * @returns {{ status: number | null, json: any, stderr: string }}
 */
export function riveInspect(cli) {
  const r = runRive(cli, ['inspect', RML_PROJECT_DIR, '--json', '--all']);
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {
    json = null;
  }
  return { status: r.status, json, stderr: r.stderr };
}

/**
 * 檢核 `.riv`：存在、`RIVE` 檔頭、體積。
 * @param {string} file
 * @returns {{ ok: boolean, exists: boolean, size: number, magic: string }}
 */
export function checkRivFile(file) {
  if (!existsSync(file)) return { ok: false, exists: false, size: 0, magic: '' };
  const buf = readFileSync(file);
  const magic = buf.subarray(0, 4).toString('latin1');
  return { ok: magic === RIV_MAGIC && buf.length > 0, exists: true, size: buf.length, magic };
}

/**
 * @param {string[]} argv
 * @returns {{ command: string | undefined, outDir?: string, frames?: number[] }}
 */
export function parseArgs(argv) {
  const args = argv.filter((a) => a !== '--');
  /** @type {{ command: string | undefined, outDir?: string, frames?: number[] }} */
  const out = { command: args[0] };
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    const next = () => {
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} 需要參數值`);
      return v;
    };
    if (a === '--out-dir') out.outDir = next();
    else if (a === '--frames') {
      const frames = next()
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number);
      if (!frames.length || frames.some((n) => !Number.isInteger(n) || n < 0)) throw new Error('--frames 須為逗號分隔之非負整數');
      out.frames = frames;
    } else throw new Error(`未知參數：${a}`);
  }
  return out;
}

/**
 * `rive --verify` 與 `rive inspect --json --all` 雙重檢核（兩者涵蓋範圍互不包含，須同時執行）。
 * @param {string} cli
 * @returns {boolean} 是否通過
 */
function checkProject(cli) {
  let ok = true;
  const v = riveVerify(cli);
  process.stdout.write(`${v.text.trim()}\n`);
  const verdict = judgeVerify(v.status, v.summaries);
  if (!verdict.ok) {
    console.error(`✗ rive --verify 未通過：${verdict.reason}`);
    ok = false;
  } else console.log(`✓ rive --verify：${verdict.reason}`);

  const ins = riveInspect(cli);
  if (ins.status !== 0 || !ins.json) {
    console.error(`✗ rive inspect --json 失敗（exit ${ins.status}）${ins.stderr ? `：${ins.stderr.trim()}` : ''}`);
    ok = false;
  } else if (!Array.isArray(ins.json.problems) || ins.json.problems.length !== 0) {
    console.error(`✗ rive inspect problems 非空：${JSON.stringify(ins.json.problems)}`);
    ok = false;
  } else console.log('✓ rive inspect --json：problems: []');
  return ok;
}

/** @param {string} cli */
function cmdVerify(cli) {
  let ok = checkProject(cli);
  const riv = checkRivFile(OFFICIAL_RIV);
  if (!riv.ok) {
    console.error(`✗ ${OFFICIAL_RIV} ${riv.exists ? `檔頭 ${JSON.stringify(riv.magic)} 非 RIVE` : '不存在（請先執行 pnpm rive:build）'}`);
    ok = false;
  } else console.log(`✓ assets/rive/${PROJECT_NAME}.riv：RIVE 檔頭、${riv.size} bytes`);
  return ok ? 0 : 1;
}

/** @param {string} cli */
function cmdInspect(cli) {
  const r = runRive(cli, ['inspect', RML_PROJECT_DIR, '--summary']);
  process.stdout.write(r.stdout);
  if (r.stderr.trim()) process.stderr.write(r.stderr);
  return r.status === 0 ? 0 : 1;
}

/** @param {string} cli */
function cmdBuild(cli) {
  if (!checkProject(cli)) {
    console.error('✗ 前置驗證未通過，停止 build');
    return 1;
  }
  mkdirSync(BUILD_DIR, { recursive: true });
  const r = runRive(cli, [RML_PROJECT_DIR, '--publish']);
  process.stdout.write(`${r.stdout}${r.stderr}`.trim() + '\n');
  if (r.status !== 0) {
    console.error(`✗ rive --publish 失敗（exit ${r.status}）`);
    return 1;
  }
  const built = checkRivFile(BUILT_RIV);
  if (!built.ok) {
    console.error(`✗ 建置產物 ${BUILT_RIV} 無效（exists=${built.exists}, magic=${JSON.stringify(built.magic)}）`);
    return 1;
  }
  copyFileSync(BUILT_RIV, OFFICIAL_RIV);
  const official = checkRivFile(OFFICIAL_RIV);
  console.log(`✓ 已輸出 assets/rive/${PROJECT_NAME}.riv（${official.size} bytes，檔頭 ${official.magic}）`);
  return official.ok ? 0 : 1;
}

/**
 * @param {string} cli
 * @param {{ outDir?: string, frames?: number[] }} opts
 */
function cmdScreenshot(cli, opts) {
  const outDir = resolve(opts.outDir ?? DEFAULT_SCREENSHOT_DIR);
  mkdirSync(outDir, { recursive: true });
  const frames = opts.frames ?? [...DEFAULT_IDLE_FRAMES];
  /** @type {{ file: string, advance: number }[]} */
  const shots = [{ file: join(outDir, `${PROJECT_NAME}_base.png`), advance: 0 }];
  for (const f of frames) shots.push({ file: join(outDir, `${PROJECT_NAME}_idle_f${String(f).padStart(3, '0')}.png`), advance: f });
  let failed = false;
  for (const s of shots) {
    const r = runRive(cli, [RML_PROJECT_DIR, `--screenshot=${s.file}`, `--advance=${s.advance}`]);
    if (r.status !== 0 || !existsSync(s.file)) {
      console.error(`✗ 擷取失敗 ${s.file}（exit ${r.status}）\n${r.stdout}${r.stderr}`);
      failed = true;
    } else console.log(`✓ ${s.file}（advance=${s.advance}）`);
  }
  return failed ? 1 : 0;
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
  const commands = ['verify', 'inspect', 'build', 'screenshot'];
  if (!opts.command || !commands.includes(opts.command)) {
    console.error(`用法：node scripts/rive-build.mjs <${commands.join('|')}> [--out-dir <dir>] [--frames 0,20,...]`);
    return 2;
  }
  const cli = resolveRiveCli();
  if (!cli) {
    console.error('找不到 Rive CLI：請設定 RIVE_CLI_PATH、將 rive 加入 PATH，或安裝至 %USERPROFILE%\\.rive\\bin\\rive.exe');
    return 2;
  }
  console.log(`Rive CLI：${cli}`);
  try {
    if (opts.command === 'verify') return cmdVerify(cli);
    if (opts.command === 'inspect') return cmdInspect(cli);
    if (opts.command === 'build') return cmdBuild(cli);
    return cmdScreenshot(cli, opts);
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
