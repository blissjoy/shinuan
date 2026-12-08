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

//
// #169（SHINUAN-RIVE-DATABIND-MIGRATE-2A）擴充版 probe（獨立專案 assets/rive/databind-probe-ext-rml，不寫入任何 apps/ 路徑）：
//   node scripts/rive-databind-probe.mjs ext-verify    # verify＋inspect（problems: []）＋ referenced 17 槽 assetId 1..17 ＋ 已入庫 .riv 檔頭
//   node scripts/rive-databind-probe.mjs ext-build     # 前置 ext-verify 之專案檢核 → --publish（零腳本專案寫出未簽章 .riv，附浮水印）
//                                                      #   → sidecar 檔名 <name>-<assetId>.png 精確 17 個 → 安裝 assets/rive/databind_probe_ext.riv
//   node scripts/rive-databind-probe.mjs ext-runtime   # CLI Runtime 以 --data 驅動 ProbeExtVM，逐案擷取畫面並以像素斷言
//                                                      #   （Boolean／Trigger／BlendState1DViewModel／運算子／非零 duration／多 Layer 共讀）
// 擴充版 probe 證據一律寫入 test-results/_tmp/rive-databind-probe-ext/（既有 .gitignore 已忽略）。

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pngjs from 'pngjs';
import {
  RIV_MAGIC,
  REPO_ROOT,
  RiveLaunchError,
  checkReferencedAssets,
  checkSidecars,
  judgePublish,
  judgeVerify,
  listImageAssets,
  parsePublishOutput,
  parseVerifySummary,
  redactCliOutput,
  resolveRiveCli,
  runRive,
} from './rive-build.mjs';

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

// ---------------------------------------------------------------------------
// #169 擴充版 probe
// ---------------------------------------------------------------------------

export const EXT_PROJECT_DIR = resolve(REPO_ROOT, 'assets', 'rive', 'databind-probe-ext-rml');
export const EXT_BUILD_DIR = resolve(REPO_ROOT, 'test-results', '_tmp', 'rive-databind-probe-ext');
export const EXT_NAME = 'databind_probe_ext';
export const EXT_BUILT_RIV = resolve(EXT_BUILD_DIR, `${EXT_NAME}.riv`);
export const EXT_OFFICIAL_RIV = resolve(REPO_ROOT, 'assets', 'rive', `${EXT_NAME}.riv`);
export const EXT_RUNTIME_DIR = resolve(EXT_BUILD_DIR, 'runtime');

/** 契約 §3.1 順序之 17 槽位（與 `@shinuan/cat-compositor` `SLOT_NAMES`／`SLOT_ASSET_IDS` 由單元測試逐項比對）。 */
export const EXT_EXPECTED_SLOTS = Object.freeze(
  [
    'slot_head',
    'slot_ear_L',
    'slot_ear_R',
    'slot_eye_socket_L',
    'slot_eye_socket_R',
    'slot_eye_iris_L',
    'slot_eye_iris_R',
    'slot_nose',
    'slot_body_torso',
    'slot_chest_ruff',
    'slot_arm_L',
    'slot_arm_R',
    'slot_paw_pad_L',
    'slot_paw_pad_R',
    'slot_leg_L',
    'slot_leg_R',
    'slot_tail',
  ].map((name, i) => Object.freeze({ name, assetId: i + 1 })),
);

/** 擴充版 probe 方塊（Artboard 256×256 座標中心）與顏色。 */
export const EXT_BLOCKS = Object.freeze({
  lt: { x: 36, y: 36, on: 'e53935' },
  gte: { x: 100, y: 36, on: '43a047' },
  ne: { x: 164, y: 36, on: '1e88e5' },
  bool: { x: 228, y: 36, on: 'fdd835' },
  trig: { x: 36, y: 116, on: '8e24aa' },
  dur: { x: 100, y: 116, on: '00acc1' },
});
export const EXT_OFF = 'bdbdbd';
export const EXT_BLEND_ROW_Y = 204;
export const EXT_BLEND_RGB = 'ff6f00';

/**
 * CLI Runtime 驗證案例：`args` 為 `--data`／`--advance` 序列；`expect` 為方塊狀態（`on`／`off`／`mid`）與 blend 塊 x 座標。
 * `mid` 表示非零 duration 過渡中：顏色須與 off、on 皆不同，且落在兩者之間。
 * @type {ReadonlyArray<{ id: string, item: string, args: string[], expect: Partial<Record<keyof typeof EXT_BLOCKS, 'on' | 'off' | 'mid'>>, blendX?: number | [number, number] }>}
 */
export const EXT_CLI_CASES = Object.freeze([
  { id: 'base', item: '基準：num=0、flag=false、blend=0', args: ['--advance=10'], expect: { lt: 'off', gte: 'off', ne: 'on', bool: 'off', trig: 'off', dur: 'off' }, blendX: 128 },
  { id: 'op_lessThan', item: '運算子 lessThan／notEqual＋多 Layer 共讀（num=-1）', args: ['--data=num=-1', '--advance=10'], expect: { lt: 'on', gte: 'off', ne: 'on', dur: 'off' } },
  { id: 'op_greaterThanOrEqual_6', item: '運算子 greaterThanOrEqual 邊界（num=6）', args: ['--data=num=6', '--advance=10'], expect: { lt: 'off', gte: 'on', ne: 'on' } },
  { id: 'op_greaterThanOrEqual_7', item: '運算子 greaterThanOrEqual（num=7）', args: ['--data=num=7', '--advance=10'], expect: { lt: 'off', gte: 'on', ne: 'on' } },
  { id: 'op_equal_1', item: '運算子 equal／notEqual 反向（num=1，三層皆 off）', args: ['--data=num=1', '--advance=10'], expect: { lt: 'off', gte: 'off', ne: 'off' } },
  { id: 'op_back_from_lt', item: '運算子反向轉換：num=-1 → 0（greaterThanOrEqual 0 回 off）', args: ['--data=num=-1', '--advance=10', '--data=num=0', '--advance=10'], expect: { lt: 'off', ne: 'on' } },
  { id: 'bool_true', item: 'Boolean equal true', args: ['--data=flag=true', '--advance=10'], expect: { bool: 'on' } },
  { id: 'bool_back_false', item: 'Boolean notEqual true（true → false 回 off）', args: ['--data=flag=true', '--advance=10', '--data=flag=false', '--advance=10'], expect: { bool: 'off' } },
  { id: 'trigger_fire', item: 'Trigger 觸發（flag=false、num≠2）', args: ['--advance=10', '--data=fire=1', '--advance=5'], expect: { trig: 'on' } },
  { id: 'trigger_gated_flag', item: 'Trigger＋Boolean 組合：flag=true 時不觸發', args: ['--data=flag=true', '--advance=10', '--data=fire=1', '--advance=5'], expect: { trig: 'off', bool: 'on' } },
  { id: 'trigger_gated_num2', item: 'Trigger＋Number notEqual 2 組合：num=2 時不觸發', args: ['--data=num=2', '--advance=10', '--data=fire=1', '--advance=5'], expect: { trig: 'off' } },
  { id: 'trigger_returns', item: 'Trigger 單次：播畢（exitTime 100%）回 rest', args: ['--advance=10', '--data=fire=1', '--advance=80'], expect: { trig: 'off' } },
  { id: 'trigger_refire', item: 'Trigger 連續兩次（回 rest 後再觸發）', args: ['--advance=10', '--data=fire=1', '--advance=80', '--data=fire=1', '--advance=5'], expect: { trig: 'on' } },
  { id: 'duration_mid', item: '非零 duration（500 ms）過渡中', args: ['--advance=10', '--data=num=5', '--advance=15'], expect: { dur: 'mid' } },
  { id: 'duration_end', item: '非零 duration 過渡完成', args: ['--advance=10', '--data=num=5', '--advance=60'], expect: { dur: 'on' } },
  { id: 'duration_back_mid', item: '非零 duration 反向過渡中（num 5 → 0）', args: ['--advance=10', '--data=num=5', '--advance=60', '--data=num=0', '--advance=15'], expect: { dur: 'mid' } },
  { id: 'blend_m1', item: 'BlendState1DViewModel blend=-1', args: ['--data=blend=-1', '--advance=10'], expect: {}, blendX: 32 },
  { id: 'blend_m05', item: 'BlendState1DViewModel blend=-0.5', args: ['--data=blend=-0.5', '--advance=10'], expect: {}, blendX: [33, 127] },
  { id: 'blend_0', item: 'BlendState1DViewModel blend=0', args: ['--data=blend=0', '--advance=10'], expect: {}, blendX: 128 },
  { id: 'blend_05', item: 'BlendState1DViewModel blend=0.5', args: ['--data=blend=0.5', '--advance=10'], expect: {}, blendX: [129, 223] },
  { id: 'blend_1', item: 'BlendState1DViewModel blend=1', args: ['--data=blend=1', '--advance=10'], expect: {}, blendX: 224 },
  { id: 'blend_midrun', item: 'BlendState1DViewModel 執行中改值（0 → -1）', args: ['--advance=10', '--data=blend=-1', '--advance=10'], expect: {}, blendX: 32 },
]);

/** @param {string} hex */
export function hexRgb(hex) {
  return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

/**
 * 判定方塊顏色狀態：與 on／off 色每通道差 ≤ `tol` 判 `on`／`off`；兩者皆不符但每通道落在兩者之間（含容差）判 `mid`；否則 `unknown`。
 * @param {number[]} rgb
 * @param {string} onHex
 * @param {string} [offHex]
 * @param {number} [tol]
 * @returns {'on' | 'off' | 'mid' | 'unknown'}
 */
export function classifyBlockColor(rgb, onHex, offHex = EXT_OFF, tol = 10) {
  const on = hexRgb(onHex);
  const off = hexRgb(offHex);
  const near = (/** @type {number[]} */ c) => c.every((v, i) => Math.abs(v - (rgb[i] ?? -999)) <= tol);
  if (near(on)) return 'on';
  if (near(off)) return 'off';
  const between = rgb.every((v, i) => v >= Math.min(on[i], off[i]) - tol && v <= Math.max(on[i], off[i]) + tol);
  return between ? 'mid' : 'unknown';
}

/**
 * 讀取 PNG（Artboard 256 座標）：方塊中心色與 blend 塊 x 質心。
 * @param {Buffer} pngBytes
 */
export function readExtProbePixels(pngBytes) {
  const png = pngjs.PNG.sync.read(pngBytes);
  const k = png.width / 256;
  const at = (/** @type {number} */ x, /** @type {number} */ y) => {
    const o = (Math.round(y * k) * png.width + Math.round(x * k)) * 4;
    return [png.data[o] ?? 0, png.data[o + 1] ?? 0, png.data[o + 2] ?? 0];
  };
  /** @type {Record<string, number[]>} */
  const blocks = {};
  for (const [name, b] of Object.entries(EXT_BLOCKS)) blocks[name] = at(b.x, b.y);
  const [br, bg, bb] = hexRgb(EXT_BLEND_RGB);
  const yy = Math.round(EXT_BLEND_ROW_Y * k);
  let sx = 0;
  let n = 0;
  for (let x = 0; x < png.width; x++) {
    const o = (yy * png.width + x) * 4;
    if (Math.abs((png.data[o] ?? 0) - br) <= 24 && Math.abs((png.data[o + 1] ?? 0) - bg) <= 24 && Math.abs((png.data[o + 2] ?? 0) - bb) <= 24) {
      sx += x;
      n++;
    }
  }
  return { width: png.width, height: png.height, blocks, blendX: n ? (sx / n + 0.5) / k : null };
}

/**
 * 判定單一 CLI 案例（fail-closed）。
 * @param {(typeof EXT_CLI_CASES)[number]} c
 * @param {ReturnType<typeof readExtProbePixels>} px
 * @returns {{ ok: boolean, problems: string[], observed: Record<string, string> }}
 */
export function judgeExtCase(c, px) {
  const problems = [];
  /** @type {Record<string, string>} */
  const observed = {};
  for (const [name, b] of Object.entries(EXT_BLOCKS)) {
    observed[name] = classifyBlockColor(px.blocks[name] ?? [], b.on);
  }
  for (const [name, want] of Object.entries(c.expect)) {
    if (observed[name] !== want) problems.push(`${name} 應為 ${want}，實際 ${observed[name]}（rgb ${JSON.stringify(px.blocks[name])}）`);
  }
  if (c.blendX !== undefined) {
    if (px.blendX === null) problems.push('找不到 blend 塊');
    else if (Array.isArray(c.blendX)) {
      if (px.blendX < c.blendX[0] || px.blendX > c.blendX[1]) problems.push(`blend x ${px.blendX.toFixed(1)} 不在 [${c.blendX[0]}, ${c.blendX[1]}]`);
    } else if (Math.abs(px.blendX - c.blendX) > 3) problems.push(`blend x ${px.blendX.toFixed(1)}，預期 ${c.blendX}±3`);
  }
  return { ok: problems.length === 0, problems, observed };
}

/**
 * 擴充版 probe 專案檢核：verify（0/0）＋ inspect（problems: []）＋ referenced 17 槽 assetId 1..17。
 * @param {string} cli
 * @returns {{ ok: boolean, inspect: any }}
 */
function checkExtProject(cli) {
  let ok = checkProjectDir(cli, EXT_PROJECT_DIR);
  const ins = runRive(cli, ['inspect', EXT_PROJECT_DIR, '--json', '--all']);
  let json = null;
  try {
    json = JSON.parse(ins.stdout);
  } catch {
    json = null;
  }
  const refs = checkReferencedAssets(listImageAssets(json), EXT_EXPECTED_SLOTS);
  if (!refs.ok) {
    console.error(`✗ referenced 槽位檢核未通過：${refs.reason}`);
    ok = false;
  } else console.log(`✓ inspect：${refs.reason}（assetId 1..17）`);
  return { ok, inspect: json };
}

/** @param {string} cli */
function cmdExtVerify(cli) {
  let { ok } = checkExtProject(cli);
  const riv = inspectRivFile(EXT_OFFICIAL_RIV);
  if (!riv.ok) {
    console.error(`✗ ${EXT_OFFICIAL_RIV} ${riv.exists ? '檔頭非 RIVE 或為空' : '不存在（請先執行 pnpm rive:probe-ext:build）'}`);
    ok = false;
  } else console.log(`✓ assets/rive/${EXT_NAME}.riv：RIVE 檔頭、${riv.size} bytes、SHA-256 ${riv.sha256}`);
  return ok ? 0 : 1;
}

/** @param {string} cli */
function cmdExtBuild(cli) {
  if (!checkExtProject(cli).ok) {
    console.error('✗ 前置驗證未通過，停止 build');
    return 1;
  }
  mkdirSync(EXT_BUILD_DIR, { recursive: true });
  rmSync(EXT_BUILT_RIV, { force: true });
  for (const f of readdirSync(EXT_BUILD_DIR)) if (/-\d+\.png$/.test(f)) rmSync(join(EXT_BUILD_DIR, f), { force: true });
  const r = runRive(cli, [EXT_PROJECT_DIR, '--publish']);
  const text = redactCliOutput(`${r.stdout}\n${r.stderr}`).trim();
  process.stdout.write(`${text}\n`);
  const parsed = parsePublishOutput(text);
  const pub = judgePublish(r.status, parsed);
  if (!pub.ok) {
    console.error(`✗ rive --publish 未通過：${pub.reason}`);
    return 1;
  }
  console.log(`✓ rive --publish：${pub.reason}；unsigned=${parsed.unsigned}、watermarked=${parsed.watermarked}`);
  const files = readdirSync(EXT_BUILD_DIR);
  const sc = checkSidecars(files, EXT_EXPECTED_SLOTS, (f) => statSync(join(EXT_BUILD_DIR, f)).size);
  if (!sc.ok) {
    console.error(`✗ sidecar 檢核未通過：${sc.reason}`);
    return 1;
  }
  console.log(`✓ ${sc.reason}：${sc.sidecars.join(', ')}`);
  const built = inspectRivFile(EXT_BUILT_RIV);
  if (!built.ok) {
    console.error(`✗ 建置產物 ${EXT_BUILT_RIV} 無效`);
    return 1;
  }
  const tmp = `${EXT_OFFICIAL_RIV}.tmp`;
  copyFileSync(EXT_BUILT_RIV, tmp);
  const t = inspectRivFile(tmp);
  if (!t.ok || t.sha256 !== built.sha256) {
    rmSync(tmp, { force: true });
    console.error('✗ 暫存檔與建置產物 SHA-256 不符，未覆寫正式檔');
    return 1;
  }
  renameSync(tmp, EXT_OFFICIAL_RIV);
  writeFileSync(
    join(EXT_BUILD_DIR, 'build-evidence.json'),
    JSON.stringify({ publish: { ...parsed, reason: pub.reason }, sidecars: sc.sidecars, riv: { size: built.size, sha256: built.sha256 } }, null, 2),
    'utf8',
  );
  console.log(`✓ 已輸出 assets/rive/${EXT_NAME}.riv（${built.size} bytes，SHA-256 ${built.sha256}）`);
  return 0;
}

/** @param {string} cli */
function cmdExtRuntime(cli) {
  mkdirSync(EXT_RUNTIME_DIR, { recursive: true });
  const results = [];
  let ok = true;
  for (const c of EXT_CLI_CASES) {
    const file = join(EXT_RUNTIME_DIR, `${c.id}.png`);
    rmSync(file, { force: true });
    const r = runRive(cli, [EXT_PROJECT_DIR, `--screenshot=${file}`, ...c.args]);
    const log = redactCliOutput(`${r.stdout}\n${r.stderr}`)
      .split('\n')
      .filter((l) => /data:|error|warn/i.test(l))
      .map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim());
    if (r.status !== 0 || !existsSync(file)) {
      results.push({ ...c, ok: false, problems: [`CLI 退出碼 ${r.status} 或未寫出擷取檔`], log });
      ok = false;
      console.error(`✗ ${c.id}：CLI 退出碼 ${r.status}`);
      continue;
    }
    const px = readExtProbePixels(readFileSync(file));
    const j = judgeExtCase(c, px);
    results.push({ id: c.id, item: c.item, args: c.args, expect: c.expect, blendXExpected: c.blendX ?? null, ok: j.ok, observed: j.observed, blendX: px.blendX, rgb: px.blocks, problems: j.problems, log, screenshot: file });
    if (!j.ok) ok = false;
    console.log(`${j.ok ? '✓' : '✗'} ${c.id}（${c.item}）${j.ok ? '' : `：${j.problems.join('；')}`}`);
  }
  writeFileSync(join(EXT_RUNTIME_DIR, 'result.json'), JSON.stringify({ cases: results, ok }, null, 2), 'utf8');
  console.log(`${ok ? '✓' : '✗'} CLI Runtime 擴充版 probe：${results.filter((x) => x.ok).length}/${results.length} 案通過（證據：${EXT_RUNTIME_DIR}）`);
  return ok ? 0 : 1;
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
 * 指定專案之 `rive --verify` 與 `rive inspect --json --all` 雙重檢核。
 * @param {string} cli
 * @param {string} projectDir
 * @returns {boolean}
 */
function checkProjectDir(cli, projectDir) {
  let ok = true;
  const v = runRive(cli, [projectDir, '--verify']);
  const text = `${v.stdout}\n${v.stderr}`;
  process.stdout.write(`${text.trim()}\n`);
  const verdict = judgeVerify(v.status, parseVerifySummary(text));
  if (!verdict.ok) {
    console.error(`✗ rive --verify 未通過：${verdict.reason}`);
    ok = false;
  } else console.log(`✓ rive --verify：${verdict.reason}`);

  const ins = runRive(cli, ['inspect', projectDir, '--json', '--all']);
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
  const commands = ['verify', 'build', 'ext-verify', 'ext-build', 'ext-runtime'];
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
    if (opts.command === 'ext-verify') return cmdExtVerify(cli);
    if (opts.command === 'ext-build') return cmdExtBuild(cli);
    if (opts.command === 'ext-runtime') return cmdExtRuntime(cli);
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
