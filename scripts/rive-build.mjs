#!/usr/bin/env node
// SHINUAN-B2-01b｜Rive CLI 建置／驗證工具（純 Node.js ESM，零新增依賴）。
//
// 用法：
//   node scripts/rive-build.mjs verify                          # rive --verify ＋ rive inspect --json --all ＋ .riv header 檢核
//   node scripts/rive-build.mjs inspect                         # 印出 rive inspect --summary
//   node scripts/rive-build.mjs build --publish [--keep-old]    # rive --publish（未簽章、含浮水印）→ 結構／契約／sidecar 全檢核通過後，輸出
//                                                               #   assets/rive/shinuan_cat_core.riv、shinuan_cat_core.<sha256 前 12 碼>.riv（Web 防快取，P-10）、
//                                                               #   shinuan_cat_core.manifest.json（fail-closed：任一檢核失敗不覆寫正式產物）
//                                                               #   加 --keep-old 時保留先前的 shinuan_cat_core.<雜湊>.riv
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
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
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

// ---------------------------------------------------------------------------
// #169｜發佈輸出解析、referenced 資產與 sidecar 檢核（cat 與擴充版 probe 共用；純函式，單元測試可直接呼叫）
// ---------------------------------------------------------------------------

/**
 * 解析 `rive <project> --publish` 的輸出（stdout＋stderr）。
 * - `unsigned`：出現 `writing unsigned riv`（零腳本專案不經簽章服務，P-08）。
 * - `watermarked`：出現 `watermarked:`（帳號方案附 Rive 啟動畫面）。
 * - `published`：`published <file> (<bytes> bytes, …, N errors, M warnings)` 摘要；無摘要為 `null`。
 * 本函式不回傳任何帳號識別資訊（輸出中的 `Signed in as …` 行一律忽略）。
 * @param {string} text
 * @returns {{ unsigned: boolean, watermarked: boolean, published: { bytes: number, errors: number, warnings: number } | null }}
 */
export function parsePublishOutput(text) {
  const m = /published \S.*? \((\d+) bytes,[^)]*?(\d+) errors?, (\d+) warnings?\)/.exec(text);
  return {
    unsigned: /writing unsigned riv/.test(text),
    watermarked: /watermarked:/.test(text),
    published: m ? { bytes: Number(m[1]), errors: Number(m[2]), warnings: Number(m[3]) } : null,
  };
}

/**
 * 移除 Rive CLI 輸出中可能含帳號識別資訊之行（`Signed in as …`），供寫入日誌、證據或主控台。
 * @param {string} text
 */
export function redactCliOutput(text) {
  return text
    .split(/\r?\n/)
    .filter((l) => !/^\s*Signed in as /i.test(l))
    .join('\n');
}

/**
 * 判定 publish 結果（fail-closed）：退出碼 0、含 `published` 摘要且 0 errors／0 warnings。
 * @param {number | null} status
 * @param {ReturnType<typeof parsePublishOutput>} parsed
 * @returns {{ ok: boolean, reason: string }}
 */
export function judgePublish(status, parsed) {
  if (status !== 0) return { ok: false, reason: `CLI 退出碼 ${status}（非 0）` };
  if (!parsed.published) return { ok: false, reason: '輸出中沒有 published (... bytes, ... errors, ... warnings) 摘要' };
  if (parsed.published.errors !== 0 || parsed.published.warnings !== 0) {
    return { ok: false, reason: `published 摘要為 ${parsed.published.errors} errors、${parsed.published.warnings} warnings` };
  }
  return { ok: true, reason: `published ${parsed.published.bytes} bytes、0 errors、0 warnings` };
}

/**
 * 由 `rive inspect --json --all` 結果取出全部 `ImageAsset`（roots 與巢狀皆掃描）。
 * @param {any} json
 * @returns {{ name: string, assetId: number | null, exportType: string, id: string | null }[]}
 */
export function listImageAssets(json) {
  /** @type {{ name: string, assetId: number | null, exportType: string, id: string | null }[]} */
  const out = [];
  const seen = new Set();
  const rec = (/** @type {any} */ n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const c of n) rec(c);
      return;
    }
    if (n.type === 'ImageAsset' && !seen.has(n)) {
      seen.add(n);
      out.push({
        name: String(n.name ?? ''),
        assetId: typeof n.assetId === 'number' ? n.assetId : null,
        exportType: String(n.enums?.exportTypeValue ?? (n.exportTypeValue === 1 ? 'referenced' : 'embedded')),
        id: typeof n.id === 'string' ? n.id : null,
      });
    }
    for (const v of Object.values(n)) if (v && typeof v === 'object') rec(v);
  };
  rec(json?.roots ?? []);
  rec(json?.artboards ?? []);
  return out;
}

/**
 * 檢核 referenced `ImageAsset`（fail-closed）：恰為 `expected` 列出之名稱與 `assetId`（順序不拘），
 * 不得有契約外 referenced 資產、重複名稱或缺 `assetId`。
 * @param {ReturnType<typeof listImageAssets>} assets
 * @param {ReadonlyArray<{ name: string, assetId: number }>} expected
 * @returns {{ ok: boolean, reason: string, problems: string[] }}
 */
export function checkReferencedAssets(assets, expected) {
  const problems = [];
  const referenced = assets.filter((a) => a.exportType === 'referenced');
  const byName = new Map();
  for (const a of referenced) {
    if (byName.has(a.name)) problems.push(`referenced 資產名稱重複：${a.name}`);
    byName.set(a.name, a);
  }
  const expectedNames = new Set(expected.map((e) => e.name));
  for (const e of expected) {
    const a = byName.get(e.name);
    if (!a) problems.push(`缺少 referenced 資產 ${e.name}`);
    else if (a.assetId !== e.assetId) problems.push(`${e.name} assetId 為 ${a.assetId}，契約為 ${e.assetId}`);
  }
  for (const a of referenced) if (!expectedNames.has(a.name)) problems.push(`契約外 referenced 資產：${a.name}（assetId ${a.assetId}）`);
  if (referenced.length !== expected.length) problems.push(`referenced 資產數 ${referenced.length}，契約為 ${expected.length}`);
  return problems.length
    ? { ok: false, reason: problems.join('；'), problems }
    : { ok: true, reason: `referenced 資產 ${expected.length} 個，名稱與 assetId 逐一相符`, problems };
}

/**
 * 檢核建置輸出目錄的 referenced sidecar（fail-closed）：每個 `<name>-<assetId>.png` 皆存在且非空，
 * 且目錄內不得有其他 `*-<數字>.png`（契約外或漂移編號）。
 * @param {string[]} fileNames 輸出目錄的檔名清單
 * @param {ReadonlyArray<{ name: string, assetId: number }>} expected
 * @param {(name: string) => number} [sizeOf] 檔案大小查詢（測試可注入）
 * @returns {{ ok: boolean, reason: string, problems: string[], sidecars: string[] }}
 */
export function checkSidecars(fileNames, expected, sizeOf = () => 1) {
  const problems = [];
  const want = new Set(expected.map((e) => `${e.name}-${e.assetId}.png`));
  const sidecars = fileNames.filter((f) => /-\d+\.png$/.test(f)).sort();
  for (const w of want) {
    if (!fileNames.includes(w)) problems.push(`缺少 sidecar ${w}`);
    else if (!(sizeOf(w) > 0)) problems.push(`sidecar ${w} 為空檔`);
  }
  for (const f of sidecars) if (!want.has(f)) problems.push(`契約外或編號漂移之 sidecar：${f}`);
  return problems.length
    ? { ok: false, reason: problems.join('；'), problems, sidecars }
    : { ok: true, reason: `sidecar ${want.size} 個檔名逐一相符`, problems, sidecars };
}

// ---------------------------------------------------------------------------
// #169 第 2a 單｜CatMainVM 結構計數斷言、56 槽契約、manifest 與帶版本號檔名（純函式，可單元測試）
// ---------------------------------------------------------------------------

/**
 * 56 個 referenced 槽位（PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.1 順序；正面 1..17、姿勢 18..24、側面 25..44、臉部線稿 45..53、理毛 54..56）。
 * 與 packages/cat-compositor 之 SLOT_ASSET_IDS／slotUniqueName() 為同一契約；由單元測試鎖定兩者一致（R-1）。
 */
export const EXPECTED_SLOTS = Object.freeze(
  [
    'slot_head', 'slot_ear_L', 'slot_ear_R', 'slot_eye_socket_L', 'slot_eye_socket_R', 'slot_eye_iris_L', 'slot_eye_iris_R', 'slot_nose', 'slot_body_torso',
    'slot_chest_ruff', 'slot_arm_L', 'slot_arm_R', 'slot_paw_pad_L', 'slot_paw_pad_R', 'slot_leg_L', 'slot_leg_R', 'slot_tail',
    // #252 Stage 2：3 個專用姿勢槽（assetId 18..20；PO D3）
    'slot_pose_sleep_curl', 'slot_pose_jump_leap', 'slot_pose_belly_roll',
    // #262 PR-B：4 個新姿勢槽（assetId 21..24；#308／#309）
    'slot_pose_loaf', 'slot_pose_play', 'slot_pose_side_sleep', 'slot_pose_stretch',
    // #292 B2-b：20 個側面槽（assetId 25..44；契約 §3.1.2）
    'slot_side_head_right', 'slot_side_head_left', 'slot_side_ear_near_right', 'slot_side_ear_near_left', 'slot_side_ear_far_right', 'slot_side_ear_far_left',
    'slot_side_eye_open_right', 'slot_side_eye_open_left', 'slot_side_eye_closed', 'slot_side_torso', 'slot_side_arm_near', 'slot_side_arm_far',
    'slot_side_leg_near', 'slot_side_leg_far', 'slot_side_tail', 'slot_side_pose_turn_15', 'slot_side_pose_turn_34', 'slot_side_pose_turn_profile',
    'slot_side_pose_side_crouch', 'slot_side_chest_ruff',
    // #395 D-395-04：9 張嘴線、閉眼線稿（assetId 45..53；永遠必備，名稱沿用原圖件名）
    'mouth_expr__smile__linework', 'mouth_expr__blep_tongue__linework', 'mouth_expr__eat_open__linework', 'mouth_expr__grumpy_frown__linework',
    'mouth_expr__hiss_angry__linework', 'mouth_expr__yawn__linework',
    'eyelid_expr__happy_squint__linework', 'eyelid_expr__sleep_closed__linework', 'eyelid_expr__sleepy_half__linework',
    // #431：3 個理毛姿勢槽（assetId 54..56）
    'slot_pose_groom_face', 'slot_pose_groom_chest', 'slot_pose_groom_leg',
  ].map((name, i) => Object.freeze({ name, assetId: i + 1 })),
);

/** @param {string} name @param {number} assetId */
export function slotUniqueName(name, assetId) {
  return `${name}-${assetId}`;
}

/** `CatMainVM` 14 個屬性（Issue #349 新增 bodyShapeIndex、#292 B2-b 新增 sideWalkSpeed；其餘沿用原 Input 名稱與型別；索引類沿用 Number；ADR-004 P-03／P-04）。 */
export const EXPECTED_VM_NAME = 'CatMainVM';
export const EXPECTED_VM_PROPERTIES = Object.freeze(
  [
    ['coreAnimIndex', 'Number'], ['isSleeping', 'Boolean'], ['isHealthCritical', 'Boolean'], ['tailStateIndex', 'Number'], ['eyelidExprIndex', 'Number'],
    ['mouthExprIndex', 'Number'], ['blinkTrigger', 'Trigger'], ['lookX', 'Number'], ['lookY', 'Number'], ['turnDir', 'Number'], ['petTilt', 'Number'],
    ['localMotionIndex', 'Number'],
    ['bodyShapeIndex', 'Number'],
    ['sideWalkSpeed', 'Number'],
  ].map(([name, type]) => Object.freeze({ name, type })),
);

/**
 * 結構計數基準（P-07）。`TransitionViewModelCondition` 216 ＝ 舊 Number 214 ＋ Bool 1 ＋ Trigger 1（逐條 1:1 轉換，無增減）。
 */
export const EXPECTED_COUNTS = Object.freeze({
  TransitionViewModelCondition: 543, // #431：424 ＋ 119（CoreMotion 既有 9 態各 ＋5＝45、stretch 11→15＝4、nap／理毛 4 態各 15＝60；PoseAdjust 5 態進出 10）＝543；此前： #292 B2-b：337 ＋ 87（主狀態機 SideWalk 與 Turn25D 置中、SideRig 三層）＝424；此前： Issue #349：335 ＋ BodyShape 圖層 2（normal→short ==1、short→normal !=1）＝337；此前： #262 PR-A：235 ＋ 37；PR-B idle_stretch 轉出 5 條＋回退 idle 3 條（<0、>=6、≠0；272 ＋ 8）；idle→stretch 為 exitTime 無條件（EyelidExpr 6 態 +13、MouthExpr 6 態 +24）；B4 新主軌 6／7／14：7 個既有狀態各 +3 進場、3 個新狀態各 10 條（280 ＋ 21 ＋ 30）；B4d PoseAdjust 新增 play／side_sleep 進出各 1 條（331 ＋ 4）
  BlendState1DViewModel: 4,
  vmProperties: 14, // Issue #349：12 ＋ bodyShapeIndex；#292 B2-b：＋ sideWalkSpeed
  sideWalkSpeedBindings: 1, // #292 B2-b：側走循環速度綁定（NestedSimpleAnimation.speed，propertyKey 199），恰好 1 筆
});
/** 遷移後必須為 0 之舊式型別。 */
export const FORBIDDEN_TYPES = Object.freeze([
  'StateMachineNumber',
  'StateMachineBool',
  'StateMachineTrigger',
  'BlendState1DInput',
  'TransitionNumberCondition',
  'TransitionBoolCondition',
  'TransitionTriggerCondition',
]);
/** Bindable 型別 → { Comparator 值型別, DataBindContext propertyKey }。 */
export const BINDABLE_PAIRING = Object.freeze({
  BindablePropertyNumber: { comparator: 'TransitionValueNumberComparator', propertyKey: 636 },
  BindablePropertyBoolean: { comparator: 'TransitionValueBooleanComparator', propertyKey: 634 },
  BindablePropertyTrigger: { comparator: 'TransitionValueTriggerComparator', propertyKey: 686 },
});

/**
 * 逐一走訪 inspect JSON 之節點。
 * @param {any} json
 * @param {(n: any) => void} visit
 */
function walkInspect(json, visit) {
  const rec = (/** @type {any} */ n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (const c of n) rec(c);
      return;
    }
    if (typeof n.type === 'string') visit(n);
    for (const v of Object.values(n)) if (v && typeof v === 'object') rec(v);
  };
  rec(json?.roots ?? []);
  rec(json?.artboards ?? []);
}

/**
 * 結構計數與配對斷言（fail-closed）：舊式型別 0、TransitionViewModelCondition／BlendState1DViewModel 精確數量、
 * CatMainVM 14 屬性（名稱／型別逐一）、每個條件的 Bindable 與 Comparator 配對及 DataBindContext propertyKey。
 * @param {any} json `rive inspect --json --all` 結果
 * @returns {{ ok: boolean, problems: string[], counts: Record<string, number>, vmProperties: { name: string, type: string }[] }}
 */
export function checkStructure(json) {
  /** @type {string[]} */
  const problems = [];
  /** @type {Record<string, number>} */
  const counts = {};
  walkInspect(json, (n) => {
    counts[n.type] = (counts[n.type] ?? 0) + 1;
  });
  for (const t of FORBIDDEN_TYPES) if ((counts[t] ?? 0) !== 0) problems.push(`舊式型別 ${t} 應為 0，實得 ${counts[t]}`);
  for (const [t, want] of Object.entries(EXPECTED_COUNTS)) {
    if (t === 'vmProperties' || t === 'sideWalkSpeedBindings') continue;
    if ((counts[t] ?? 0) !== want) problems.push(`${t} 應為 ${want}，實得 ${counts[t] ?? 0}`);
  }
  /** @type {any[]} */
  const vms = [];
  /** @type {any[]} */
  const conditions = [];
  /** @type {any[]} */
  const blends = [];
  /** @type {any[]} */
  const nestedAnims = [];
  walkInspect(json, (n) => {
    if (n.type === 'ViewModel') vms.push(n);
    else if (n.type === 'TransitionViewModelCondition') conditions.push(n);
    else if (n.type === 'BlendState1DViewModel') blends.push(n);
    else if (n.type === 'NestedSimpleAnimation') nestedAnims.push(n);
  });
  const catVms = vms.filter((v) => v.name === EXPECTED_VM_NAME);
  if (vms.length !== 1 || catVms.length !== 1) problems.push(`ViewModel 應恰有 1 個且名為 ${EXPECTED_VM_NAME}，實得 ${vms.map((v) => v.name).join(',') || '無'}`);
  const vmProperties = (catVms[0]?.children ?? [])
    .filter((/** @type {any} */ c) => typeof c.type === 'string' && c.type.startsWith('ViewModelProperty'))
    .map((/** @type {any} */ c) => ({ name: String(c.name), type: String(c.type).replace('ViewModelProperty', '') }));
  if (vmProperties.length !== EXPECTED_COUNTS.vmProperties) problems.push(`${EXPECTED_VM_NAME} 屬性應為 ${EXPECTED_COUNTS.vmProperties}，實得 ${vmProperties.length}`);
  for (const e of EXPECTED_VM_PROPERTIES) {
    const p = vmProperties.find((/** @type {any} */ x) => x.name === e.name);
    if (!p) problems.push(`缺少 VM 屬性 ${e.name}`);
    else if (p.type !== e.type) problems.push(`VM 屬性 ${e.name} 型別為 ${p.type}，契約為 ${e.type}`);
  }
  for (const p of vmProperties) if (!EXPECTED_VM_PROPERTIES.some((e) => e.name === p.name)) problems.push(`契約外 VM 屬性 ${p.name}`);
  /** @type {Record<string, number>} */
  const pairs = { Number: 0, Boolean: 0, Trigger: 0 };
  conditions.forEach((c, i) => {
    const kids = c.children ?? [];
    const cmp = kids.find((/** @type {any} */ k) => k.type === 'TransitionPropertyViewModelComparator');
    const bind = (cmp?.children ?? []).find((/** @type {any} */ k) => typeof k.type === 'string' && k.type in BINDABLE_PAIRING);
    const val = kids.find((/** @type {any} */ k) => typeof k.type === 'string' && /^TransitionValue\w+Comparator$/.test(k.type));
    if (!bind || !val) {
      problems.push(`條件 #${i + 1}（line ${c.line}）缺少 Bindable 或 Comparator`);
      return;
    }
    const want = BINDABLE_PAIRING[/** @type {keyof typeof BINDABLE_PAIRING} */ (bind.type)];
    if (val.type !== want.comparator) problems.push(`條件 #${i + 1}（line ${c.line}）${bind.type} 配對 ${val.type}，應為 ${want.comparator}`);
    const ctx = (bind.children ?? []).find((/** @type {any} */ k) => k.type === 'DataBindContext');
    if (!ctx) problems.push(`條件 #${i + 1}（line ${c.line}）缺少 DataBindContext`);
    else if (ctx.propertyKey !== want.propertyKey) problems.push(`條件 #${i + 1}（line ${c.line}）propertyKey ${ctx.propertyKey}，應為 ${want.propertyKey}`);
    pairs[bind.type.replace('BindableProperty', '')]++;
  });
  blends.forEach((b, i) => {
    const bind = (b.children ?? []).find((/** @type {any} */ k) => k.type === 'BindablePropertyNumber');
    const ctx = (bind?.children ?? []).find((/** @type {any} */ k) => k.type === 'DataBindContext');
    if (!bind || !ctx || ctx.propertyKey !== 636) problems.push(`BlendState1DViewModel #${i + 1}（line ${b.line}）缺少 Number Bindable／DataBindContext(636)`);
  });
  // #292 B2-b：走路循環的播放速度是唯一不在條件／Blend 內的綁定，必須恰好掛在 NestedSimpleAnimation.speed（199）
  const speedBinds = nestedAnims.flatMap((n) => (n.children ?? []).filter((/** @type {any} */ k) => k.type === 'DataBindContext'));
  if (speedBinds.length !== EXPECTED_COUNTS.sideWalkSpeedBindings || speedBinds.some((k) => k.propertyKey !== 199)) {
    problems.push(`NestedSimpleAnimation 速度綁定應恰有 ${EXPECTED_COUNTS.sideWalkSpeedBindings} 筆且 propertyKey 為 199，實得 ${speedBinds.map((k) => k.propertyKey).join(',') || '無'}`);
  }
  const expectedContexts = conditions.length + blends.length + EXPECTED_COUNTS.sideWalkSpeedBindings;
  if ((counts.DataBindContext ?? 0) !== expectedContexts) problems.push(`DataBindContext ${counts.DataBindContext ?? 0} 個，應等於條件＋Blend＋側走速度綁定 ${expectedContexts}`);
  counts['pair.Number'] = pairs.Number;
  counts['pair.Boolean'] = pairs.Boolean;
  counts['pair.Trigger'] = pairs.Trigger;
  return { ok: problems.length === 0, problems, counts, vmProperties };
}

/**
 * 文字層級檢核「無未解析 bind 路徑」：scene.rml 內每個 `sourcePathIds="<vmId>-<propId>"` 皆須指向
 * 已宣告之 ViewModel 屬性，且 Bindable 型別與屬性型別相同。
 * @param {string} sceneText
 * @returns {{ ok: boolean, problems: string[], bindCount: number }}
 */
export function checkBindPaths(sceneText) {
  /** @type {string[]} */
  const problems = [];
  const vm = /<ViewModel [^>]*?id="([^"]+)"[^>]*>([\s\S]*?)<\/ViewModel>/.exec(sceneText);
  if (!vm) return { ok: false, problems: ['找不到 <ViewModel>'], bindCount: 0 };
  const vmId = /name="CatMainVM"/.test(vm[0]) ? vm[1] : null;
  if (!vmId) problems.push(`ViewModel 非 ${EXPECTED_VM_NAME}`);
  /** @type {Map<string, string>} */
  const propTypes = new Map();
  for (const m of vm[2].matchAll(/<ViewModelProperty(Number|Boolean|Trigger) name="[^"]+" id="([^"]+)"\/>/g)) propTypes.set(m[2], m[1]);
  let bindCount = 0;
  for (const m of sceneText.matchAll(/<BindableProperty(Number|Boolean|Trigger)>\s*<DataBindContext sourcePathIds="([^"]+)" propertyKey="(\d+)"\/>/g)) {
    bindCount++;
    const [v, p] = m[2].split('-');
    if (v !== vmId) problems.push(`bind 路徑 ${m[2]} 之 ViewModel id 非 ${vmId}`);
    else if (!propTypes.has(p)) problems.push(`bind 路徑 ${m[2]} 指向未宣告之屬性`);
    else if (propTypes.get(p) !== m[1]) problems.push(`bind 路徑 ${m[2]} 之 Bindable 型別 ${m[1]} 與屬性型別 ${propTypes.get(p)} 不符`);
  }
  // #292 B2-b：側走速度綁定（NestedSimpleAnimation.speed）直接掛 DataBindContext，不經 Bindable；只允許指向 sideWalkSpeed
  const speedId = /<ViewModelPropertyNumber name="sideWalkSpeed" id="([^"]+)"\/>/.exec(vm[2])?.[1];
  let speedCount = 0;
  for (const m of sceneText.matchAll(/<NestedSimpleAnimation [^>]*[^/]>\s*<DataBindContext sourcePathIds="([^"]+)" propertyKey="(\d+)"\/>/g)) {
    speedCount++;
    if (speedId === undefined || m[1] !== `${vmId}-${speedId}` || m[2] !== '199') problems.push(`走路循環速度綁定 ${m[1]}（${m[2]}）應為 sideWalkSpeed（199）`);
  }
  if (speedCount > EXPECTED_COUNTS.sideWalkSpeedBindings) problems.push(`走路循環速度綁定 ${speedCount} 筆，應至多 ${EXPECTED_COUNTS.sideWalkSpeedBindings} 筆`);
  const allSources = [...sceneText.matchAll(/sourcePathIds="/g)].length;
  if (allSources !== bindCount + speedCount) problems.push(`sourcePathIds ${allSources} 筆，其中僅 ${bindCount} 筆位於 Bindable 內、${speedCount} 筆為走路速度綁定`);
  return { ok: problems.length === 0, problems, bindCount };
}

/**
 * 逐一比對 referenced ImageAsset 之 `name`／`assetId`／`uniqueName`（`<name>-<assetId>`）與契約常數。
 * @param {ReturnType<typeof listImageAssets>} assets
 * @returns {{ ok: boolean, reason: string, problems: string[], slots: { name: string, assetId: number, uniqueName: string }[] }}
 */
export function checkSlotContract(assets) {
  const base = checkReferencedAssets(assets, EXPECTED_SLOTS);
  const slots = EXPECTED_SLOTS.map((s) => ({ name: s.name, assetId: s.assetId, uniqueName: slotUniqueName(s.name, s.assetId) }));
  return { ...base, slots };
}

/** @param {Buffer | Uint8Array} bytes */
export function sha256Of(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** 版本識別 ＝ SHA-256 前 12 碼（內容雜湊；P-10 防快取）。 */
export const VERSION_HEX_LENGTH = 12;
/** @param {string} sha256 */
export function versionOf(sha256) {
  return sha256.slice(0, VERSION_HEX_LENGTH);
}
/** 帶版本號檔名：`shinuan_cat_core.<sha256 前 12 碼>.riv`。 */
export function versionedFileName(sha256) {
  return `${PROJECT_NAME}.${versionOf(sha256)}.riv`;
}
export const VERSIONED_FILE_RE = new RegExp(`^${PROJECT_NAME}\\.[0-9a-f]{${VERSION_HEX_LENGTH}}\\.riv$`);
export const MANIFEST_PATH = resolve(REPO_ROOT, 'assets', 'rive', `${PROJECT_NAME}.manifest.json`);
export const SCENE_RML = resolve(RML_PROJECT_DIR, 'scene.rml');

/** D-262-14：納入原始碼雜湊的三檔（manifest.sourceSha256 的鍵 → rml 專案內檔名）。 */
export const SOURCE_FILES = Object.freeze({ scene: 'scene.rml', assets: 'assets.rml', project: 'rive.yaml' });

/** 雜湊前把 CRLF 正規化為 LF（避免不同機器 checkout 換行不同）。 */
export function normalizeEol(text) {
  return String(text).replace(/\r\n/g, '\n');
}
/** @param {string | Buffer | Uint8Array} content 以 UTF-8 解讀、正規化換行後的 SHA-256。 */
export function sourceSha256Of(content) {
  const text = typeof content === 'string' ? content : Buffer.from(content).toString('utf8');
  return sha256Of(Buffer.from(normalizeEol(text), 'utf8'));
}
/** 計算 rml 專案三檔的原始碼雜湊（純讀檔，不呼叫 Rive CLI）。 */
export function computeSourceSha256(dir = RML_PROJECT_DIR) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [key, name] of Object.entries(SOURCE_FILES)) out[key] = sourceSha256Of(readFileSync(resolve(dir, name)));
  return /** @type {{ scene: string, assets: string, project: string }} */ (out);
}
/**
 * 比對 manifest.sourceSha256 與目前原始碼雜湊（fail-closed：缺欄位或不一致皆列為問題）。
 * @param {any} manifest
 * @param {{ scene: string, assets: string, project: string }} actual
 * @returns {string[]}
 */
export function compareSourceSha256(manifest, actual) {
  const rec = manifest?.sourceSha256;
  if (!rec || typeof rec !== 'object') return ['manifest.sourceSha256 缺漏'];
  /** @type {string[]} */
  const problems = [];
  for (const [key, name] of Object.entries(SOURCE_FILES)) {
    const want = rec[key];
    if (typeof want !== 'string' || !/^[0-9a-f]{64}$/.test(want)) problems.push(`manifest.sourceSha256.${key} 缺漏或格式錯誤（${name}）`);
    else if (want !== actual[/** @type {'scene'|'assets'|'project'} */ (key)]) problems.push(`${name} 原始碼雜湊與 manifest.sourceSha256.${key} 不符（manifest ${want}，目前 ${actual[/** @type {'scene'|'assets'|'project'} */ (key)]}）`);
  }
  return problems;
}

/**
 * 組出 manifest 物件（欄位順序固定）。
 * @param {{ sha256: string, size: number, sourceSha256: { scene: string, assets: string, project: string }, riveCliVersion: string, watermarked: boolean, signed: boolean, vmProperties: { name: string, type: string }[], slots: { name: string, assetId: number, uniqueName: string }[] }} i
 */
export function buildManifest(i) {
  return {
    schemaVersion: 1,
    file: `${PROJECT_NAME}.riv`,
    versionedFile: versionedFileName(i.sha256),
    version: versionOf(i.sha256),
    sha256: i.sha256,
    size: i.size,
    sourceSha256: i.sourceSha256,
    riveCliVersion: i.riveCliVersion,
    watermarked: i.watermarked,
    signed: i.signed,
    viewModel: EXPECTED_VM_NAME,
    slots: i.slots,
    vmProperties: i.vmProperties,
  };
}

/**
 * 驗證 manifest 與實體 `.riv` 位元組一致（fail-closed；供建置後自檢、單元測試與 Web 測試期共用）。
 * @param {any} manifest
 * @param {Buffer | Uint8Array} rivBytes
 * @returns {{ ok: boolean, problems: string[] }}
 */
export function verifyManifestAgainstRiv(manifest, rivBytes) {
  /** @type {string[]} */
  const problems = [];
  const sha = sha256Of(rivBytes);
  if (manifest?.sha256 !== sha) problems.push(`sha256 不符（manifest ${manifest?.sha256}，實體 ${sha}）`);
  if (manifest?.size !== rivBytes.length) problems.push(`size 不符（manifest ${manifest?.size}，實體 ${rivBytes.length}）`);
  if (manifest?.versionedFile !== versionedFileName(sha)) problems.push(`versionedFile 與 sha256 不符：${manifest?.versionedFile}`);
  return { ok: problems.length === 0, problems };
}

/**
 * 解析 `rive --version` 輸出之版本字串（如 `1.12.0`）。
 * @param {string} text
 * @returns {string | null}
 */
export function parseCliVersion(text) {
  const m = /(\d+\.\d+\.\d+(?:[-+][\w.]+)?)/.exec(text);
  return m ? m[1] : null;
}

/**
 * @param {string[]} argv
 * @returns {{ command: string | undefined, outDir?: string, frames?: number[], publish?: boolean }}
 */
export function parseArgs(argv) {
  const args = argv.filter((a) => a !== '--');
  /** @type {{ command: string | undefined, outDir?: string, frames?: number[], publish?: boolean, keepOld?: boolean }} */
  const out = { command: args[0] };
  for (let i = 1; i < args.length; i++) {
    const a = args[i];
    const next = () => {
      const v = args[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} 需要參數值`);
      return v;
    };
    if (a === '--publish') out.publish = true;
    else if (a === '--keep-old') out.keepOld = true;
    else if (a === '--out-dir') out.outDir = next();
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
  } else {
    console.log('✓ rive inspect --json：problems: []');
    const st = checkStructure(ins.json);
    if (!st.ok) {
      for (const p of st.problems) console.error(`✗ 結構斷言：${p}`);
      ok = false;
    } else {
      const c = st.counts;
      console.log(
        `✓ 結構計數：舊 Input/Condition/BlendState1DInput = 0；TransitionViewModelCondition = ${c.TransitionViewModelCondition}（Number ${c['pair.Number']}／Boolean ${c['pair.Boolean']}／Trigger ${c['pair.Trigger']}，Bindable/Comparator 配對通過）；BlendState1DViewModel = ${c.BlendState1DViewModel}；${EXPECTED_VM_NAME} 屬性 = ${st.vmProperties.length}`,
      );
    }
    const bp = checkBindPaths(readFileSync(SCENE_RML, 'utf8'));
    if (!bp.ok) {
      for (const p of bp.problems) console.error(`✗ bind 路徑：${p}`);
      ok = false;
    } else console.log(`✓ bind 路徑：${bp.bindCount} 筆皆解析至 ${EXPECTED_VM_NAME} 已宣告屬性且型別相符，無未解析路徑`);
    const sc = checkSlotContract(listImageAssets(ins.json));
    if (!sc.ok) {
      for (const p of sc.problems) console.error(`✗ ${EXPECTED_SLOTS.length} 槽 referenced：${p}`);
      ok = false;
    } else console.log(`✓ ${EXPECTED_SLOTS.length} 槽 referenced：${sc.reason}`);
  }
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
  if (!existsSync(MANIFEST_PATH)) {
    console.error(`✗ ${MANIFEST_PATH} 不存在（請先執行 pnpm rive:build）`);
    ok = false;
  } else if (riv.ok) {
    try {
      const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
      const m = verifyManifestAgainstRiv(manifest, readFileSync(OFFICIAL_RIV));
      const vfile = resolve(REPO_ROOT, 'assets', 'rive', String(manifest.versionedFile));
      if (!m.ok) {
        for (const p of m.problems) console.error(`✗ manifest：${p}`);
        ok = false;
      } else if (!existsSync(vfile) || sha256Of(readFileSync(vfile)) !== manifest.sha256) {
        console.error(`✗ manifest：帶版本號檔 ${manifest.versionedFile} 不存在或 SHA-256 不符`);
        ok = false;
      } else console.log(`✓ manifest：與 ${PROJECT_NAME}.riv 及 ${manifest.versionedFile} 之 SHA-256／size 一致（${manifest.sha256}）`);
    } catch (e) {
      console.error(`✗ manifest 無法解析：${/** @type {Error} */ (e).message}`);
      ok = false;
    }
  }
  return ok ? 0 : 1;
}

/** @param {string} cli */
function cmdInspect(cli) {
  const r = runRive(cli, ['inspect', RML_PROJECT_DIR, '--summary']);
  process.stdout.write(r.stdout);
  if (r.stderr.trim()) process.stderr.write(r.stderr);
  return r.status === 0 ? 0 : 1;
}

/** @param {string} cli @param {{ keepOld?: boolean }} opts */
function cmdBuild(cli, opts) {
  if (!checkProject(cli)) {
    console.error('✗ 前置驗證未通過，停止 build');
    return 1;
  }
  mkdirSync(BUILD_DIR, { recursive: true });
  rmSync(BUILT_RIV, { force: true });
  for (const f of readdirSync(BUILD_DIR)) if (/-\d+\.png$/.test(f)) rmSync(join(BUILD_DIR, f), { force: true });
  // P-08：零腳本專案 --publish 寫出未簽章 .riv（含浮水印）
  const r = runRive(cli, [RML_PROJECT_DIR, '--publish']);
  const text = redactCliOutput(`${r.stdout}\n${r.stderr}`).trim();
  process.stdout.write(`${text}\n`);
  const parsed = parsePublishOutput(text);
  const pub = judgePublish(r.status, parsed);
  if (!pub.ok) {
    console.error(`✗ rive --publish 未通過：${pub.reason}`);
    return 1;
  }
  console.log(`✓ rive --publish：${pub.reason}；unsigned=${parsed.unsigned}、watermarked=${parsed.watermarked}`);
  const built = checkRivFile(BUILT_RIV);
  if (!built.ok) {
    console.error(`✗ 建置產物 ${BUILT_RIV} 無效（exists=${built.exists}, magic=${JSON.stringify(built.magic)}）`);
    return 1;
  }
  const sc = checkSidecars(readdirSync(BUILD_DIR), EXPECTED_SLOTS, (f) => statSync(join(BUILD_DIR, f)).size);
  if (!sc.ok) {
    console.error(`✗ sidecar 檢核未通過：${sc.reason}`);
    return 1;
  }
  console.log(`✓ ${sc.reason}`);
  // 結構／契約以專案檢核為準（建置前已通過）；此處取同一份 inspect 結果供 manifest 使用。
  const ins = riveInspect(cli);
  if (ins.status !== 0 || !ins.json) {
    console.error('✗ rive inspect --json 失敗，停止輸出');
    return 1;
  }
  const st = checkStructure(ins.json);
  const slotCheck = checkSlotContract(listImageAssets(ins.json));
  if (!st.ok || !slotCheck.ok) {
    for (const p of [...st.problems, ...slotCheck.problems]) console.error(`✗ ${p}`);
    return 1;
  }
  const ver = runRive(cli, ['--version']);
  const riveCliVersion = parseCliVersion(`${ver.stdout}\n${ver.stderr}`);
  if (ver.status !== 0 || !riveCliVersion) {
    console.error(`✗ 無法取得 Rive CLI 版本（exit ${ver.status}）`);
    return 1;
  }
  const bytes = readFileSync(BUILT_RIV);
  const sha256 = sha256Of(bytes);
  const manifest = buildManifest({
    sha256,
    size: bytes.length,
    sourceSha256: computeSourceSha256(),
    riveCliVersion,
    watermarked: parsed.watermarked,
    signed: !parsed.unsigned,
    vmProperties: st.vmProperties,
    slots: slotCheck.slots,
  });
  const selfCheck = verifyManifestAgainstRiv(manifest, bytes);
  if (!selfCheck.ok) {
    for (const p of selfCheck.problems) console.error(`✗ manifest 自檢：${p}`);
    return 1;
  }
  // 全部檢核通過後才寫入正式產物（fail-closed：任一失敗上方已 return，不覆寫正式檔）。
  const assetsDir = resolve(REPO_ROOT, 'assets', 'rive');
  const versioned = resolve(assetsDir, manifest.versionedFile);
  /** @param {string} dest @param {Buffer | string} data */
  const atomicWrite = (dest, data) => {
    const tmp = `${dest}.tmp`;
    writeFileSync(tmp, data);
    renameSync(tmp, dest);
  };
  atomicWrite(OFFICIAL_RIV, bytes);
  atomicWrite(versioned, bytes);
  if (!opts.keepOld) for (const f of readdirSync(assetsDir)) if (VERSIONED_FILE_RE.test(f) && f !== manifest.versionedFile) rmSync(resolve(assetsDir, f), { force: true });
  atomicWrite(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  writeFileSync(join(BUILD_DIR, 'build-evidence.json'), JSON.stringify({ publish: { ...parsed, reason: pub.reason }, structure: st.counts, sidecars: sc.sidecars }, null, 2), 'utf8');
  const official = checkRivFile(OFFICIAL_RIV);
  console.log(`✓ 已輸出 assets/rive/${PROJECT_NAME}.riv（${official.size} bytes，檔頭 ${official.magic}）`);
  console.log(`✓ 已輸出 assets/rive/${manifest.versionedFile}（版本 ${manifest.version}，SHA-256 ${sha256}）`);
  console.log(`✓ 已輸出 assets/rive/${PROJECT_NAME}.manifest.json（Rive CLI ${riveCliVersion}、watermarked=${manifest.watermarked}、signed=${manifest.signed}）`);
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
    if (opts.command === 'build') return cmdBuild(cli, opts);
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
