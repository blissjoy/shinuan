#!/usr/bin/env node
/**
 * #212 PR-3 段 B：R1（每日 3 胎、測試模式、本機存檔）實機輔助驗收腳本（S21）。
 *
 * 執行（需裝置與 debug／measure 版 App；測試工具旗標為真）：
 *   corepack pnpm exec tsx apps/android-vertical-slice/scripts/verify-r1-s21.mjs --father <id> --mother <id> [--seed <字串>] [--out <目錄>]
 *
 * 做的事（以 deep link 驅動，Logcat 讀回）：
 *  1. 讀 r1-status 原測試模式，開啟後回讀；結束（含例外）還原並回讀（不留下測試模式）。
 *  2. 以同一 seed 連送兩次 litter（再以 litter-digest 讀 digest），兩次 digest 必須相同，且與本機 Node 以
 *     `@shinuan/adoption-flow`＋`@shinuan/config-loader/pure` 重算的 digest 相同（AC-7b、H-9）。
 *  3. 強制停止並重啟 App，r1-status 讀回測試模式與次數仍與重啟前一致（AC-11 本機存檔往返、H-10）。
 * digest 定義與 App 相同：FNV-1a 32 位元（JSON.stringify(kittens.map(k => k.kitten))）；seed 在輸出前截 16 字元。
 *
 * 結束碼：0＝全部通過；1＝有項目失敗；2＝前置條件不符。
 * 沒有裝置時不可執行；僅 `node --check` 通過不代表實機驗證。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(HERE, '..');
const ROOT = resolve(APP_DIR, '..', '..');
const PACKAGE = 'com.shinuan.vslice';
const LOG_MARK = 'DEEPLINK_RESULT ';

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`--${name} 缺少值`);
  return v;
}
const FATHER = arg('father', undefined);
const MOTHER = arg('mother', undefined);
const SEED = arg('seed', 'r1-s21-seed-A');
const OUT = resolve(arg('out', join(APP_DIR, 'build', 'verify-r1-s21', String(Date.now()))));
class Prereq extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function adb(args, allowFail = false) {
  try {
    return execFileSync(process.env.ADB ?? 'adb', args, { encoding: 'utf8', timeout: 120_000, maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    if (allowFail) return String(e.stdout ?? '');
    throw new Prereq(`adb ${args.join(' ')} 失敗：${String(e.stderr || e.message).slice(0, 200)}`);
  }
}
const shell = (c, allowFail) => adb(['shell', c], allowFail);

function sendDeepLink(name, params = {}) {
  const q = Object.entries({ cmd: name, ...params })
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  shell(`am start -a android.intent.action.VIEW -d 'shinuanvslice://c?${q}' ${PACKAGE}`);
}

function results() {
  const out = [];
  for (const line of adb(['logcat', '-d'], true).split(/\r?\n/)) {
    const i = line.indexOf(LOG_MARK);
    if (i < 0) continue;
    try {
      out.push(JSON.parse(line.slice(i + LOG_MARK.length)));
    } catch {
      /* 非完整 JSON 行略過 */
    }
  }
  return out;
}

/** 送指令並等對應結果（送出前清 logcat，取清除後最後一筆同名結果）。 */
async function cmd(name, params = {}, timeoutMs = 30_000) {
  adb(['logcat', '-c'], true);
  sendDeepLink(name, params);
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const hit = results().filter((r) => r.cmd === name).pop();
    if (hit) return hit;
    await sleep(500);
  }
  throw new Error(`指令 ${name} 在 ${timeoutMs}ms 內沒有 DEEPLINK_RESULT`);
}

async function waitReady() {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await cmd('read', {}, 8000);
      if (r.ok === true) return;
    } catch {
      /* 重試 */
    }
    await sleep(1000);
  }
  throw new Error('App 未就緒');
}

function fnv1a32(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** 本機以 Node 重算同 seed 的 litter digest（與 App 同口徑）。 */
async function recomputeDigest() {
  const { createLiveDataSource } = await import('@shinuan/adoption-flow');
  const { validateGameConfigWithPresetParents } = await import('@shinuan/config-loader/pure');
  const { predictCompositorWarnings } = await import('@shinuan/cat-compositor');
  const rd = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
  const validated = validateGameConfigWithPresetParents({
    breeds: rd('content/genetics/breeds.v1.json'),
    traits: rd('content/traits/traits.v1.json'),
    appearanceCompatibility: rd('content/genetics/appearance-compatibility.v1.json'),
    foodCatalog: rd('content/products/food-catalog.v1.json'),
    presetParents: rd('content/genetics/preset-parents.v1.json'),
  });
  if (!validated.ok) throw new Error('設定驗證失敗');
  const source = createLiveDataSource({
    config: validated.data,
    collectWarnings: (a) => predictCompositorWarnings(a, new Set()),
    seedProvider: { next: () => SEED },
  });
  const got = source.getLitter(FATHER, MOTHER, SEED);
  if (!got.ok) throw new Error(`Node 重算失敗：${got.error.message}`);
  return { kittens: got.value.kittens.length, digest: fnv1a32(JSON.stringify(got.value.kittens.map((k) => k.kitten))) };
}

async function main() {
  if (!FATHER || !MOTHER) throw new Prereq('需要 --father 與 --mother（預設父母 id）');
  if (!/\tdevice\b/.test(adb(['devices']))) throw new Prereq('找不到 state=device 的裝置');
  mkdirSync(OUT, { recursive: true });
  const rec = { seed: SEED, father: FATHER, mother: MOTHER, checks: [], testMode: {} };
  const check = (name, pass, detail) => {
    rec.checks.push({ name, pass: pass === true, detail });
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`);
  };
  shell(`am force-stop ${PACKAGE}`);
  shell(`am start -n ${PACKAGE}/.MainActivity`);
  await waitReady();
  let original;
  try {
    const st0 = await cmd('r1-status');
    original = st0.data?.testMode === true;
    rec.testMode.original = original;
    if (st0.data?.toolsEnabled !== true) throw new Prereq('此建置未開測試工具（需 debug 或 measure）');
    const on = await cmd('r1-test-mode', { value: 'on' });
    const st1 = await cmd('r1-status');
    rec.testMode.set = on.ok === true;
    rec.testMode.readBack = st1.data?.testMode === true;
    check('開啟測試模式並回讀', rec.testMode.set && rec.testMode.readBack);

    // AC-7b／H-9：同 seed 兩次 digest 相同，且等於 Node 重算
    const digests = [];
    for (let i = 0; i < 2; i++) {
      await cmd('reset');
      await cmd('seed', { value: SEED });
      const p = await cmd('pair', { father: FATHER, mother: MOTHER }, 40_000);
      await cmd('litter');
      const l = await cmd('litter-digest');
      digests.push({ pairOk: p.ok === true, ...(l.data ?? {}) });
    }
    const node = await recomputeDigest();
    rec.digests = digests;
    rec.node = node;
    check('同 seed 兩次 digest 相同', digests[0].digest && digests[0].digest === digests[1].digest, digests);
    check('裝置 digest 等於 Node 重算', digests[0].digest === node.digest && digests[0].kittens === node.kittens, { device: digests[0], node });

    // AC-11／H-10：重啟後 r1-status 的測試模式與次數維持
    const before = await cmd('r1-status');
    shell(`am force-stop ${PACKAGE}`);
    shell(`am start -n ${PACKAGE}/.MainActivity`);
    await waitReady();
    const after = await cmd('r1-status');
    rec.restart = { before: before.data, after: after.data };
    check(
      '重啟後存檔往返（testMode／remaining／limit 不變）',
      after.data?.testMode === before.data?.testMode && after.data?.remaining === before.data?.remaining && after.data?.limit === before.data?.limit,
    );
  } finally {
    if (original !== undefined) {
      try {
        const rv = await cmd('r1-test-mode', { value: original ? 'on' : 'off' });
        const rs = await cmd('r1-status');
        rec.testMode.restored = rv.ok === true && (rs.data?.testMode === true) === original;
      } catch (e) {
        rec.testMode.restored = false;
        rec.testMode.restoreError = String(e.message);
      }
      check('還原測試模式並回讀', rec.testMode.restored === true);
    }
    writeFileSync(join(OUT, 'result.json'), JSON.stringify(rec, null, 2));
    console.log(`輸出：${OUT}`);
  }
  process.exit(rec.checks.every((c) => c.pass) ? 0 : 1);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(e instanceof Prereq ? 2 : 1);
});
