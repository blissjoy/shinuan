/**
 * 階段 C 模式 A：在電腦端預合成 4 組外觀 × 17 槽 PNG，並（可選）推送到 S21。
 *
 * 用法（Repo 根目錄）：
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts check-contract
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts precompose
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts push --serial <序號>
 *
 * - 合成：`@shinuan/cat-compositor` 與其 `./node` 子路徑的公開匯出（`createCatCompositor`、
 *   `loadCatAssetPoolFromDirectory`、`encodePng`）；契約比對使用 `@shinuan/cat-rive-bridge` 的公開匯出。
 *   兩者以 `workspace:*` 宣告於本 App 的 package.json（PO 決策 H1 ④）。不匯入任何 `apps/rive-web-spike` 程式碼。
 * - 外觀參數：唯讀引用 `apps/rive-web-spike/fixtures/variants.json`（同一份資料檔，不複製；H1 ④，搬移登記於 #130）。
 * - 解析度：1024（Web Spike 實測此 `.riv` 依影像原始像素排版，512 會讓貓縮小一半；見其 README §3）。
 * - 產物：`apps/android-rive-spike/build/spike-c/device/`（已被本 App 的 `.gitignore` 的 `build/` 涵蓋，不入庫）。
 */

import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SLOT_NAMES as PKG_SLOT_NAMES, createCatCompositor } from '@shinuan/cat-compositor';
import { encodePng, loadCatAssetPoolFromDirectory } from '@shinuan/cat-compositor/node';
import { CAT_MAIN_SM_INPUTS, RIVE_ARTBOARD_NAME, RIVE_STATE_MACHINE_NAME } from '@shinuan/cat-rive-bridge';
import { ARTBOARD_NAME, DEVICE_BASE_DIR, INPUTS, SLOT_NAMES, STATE_MACHINE_NAME, VARIANT_IDS } from '../src/contract';
import { DEVICE_STAGE_DIR, REPO_ROOT, adb, ensureDir, writeJson } from './spike-c-lib';

const RESOLUTION = 1024 as const;
const PARTS_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');
const RIV_PATH = join(REPO_ROOT, 'assets', 'rive', 'shinuan_cat_core.riv');
const VARIANTS_JSON = join(REPO_ROOT, 'apps', 'rive-web-spike', 'fixtures', 'variants.json');

type Compositor = ReturnType<typeof createCatCompositor>;
interface VariantFixture {
  id: string;
  label: string;
  appearance: Parameters<Compositor['composeCatParts']>[0];
  options: Parameters<Compositor['composeCatParts']>[1];
}

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function checkContract(): void {
  const problems: string[] = [];
  if (JSON.stringify([...SLOT_NAMES]) !== JSON.stringify([...PKG_SLOT_NAMES])) problems.push('SLOT_NAMES 與 @shinuan/cat-compositor 不一致');
  const pkgInputs = CAT_MAIN_SM_INPUTS.map((i) => `${i.name}:${i.type}`);
  const appInputs = INPUTS.map((i) => `${i.name}:${i.type}`);
  if (JSON.stringify(pkgInputs) !== JSON.stringify(appInputs)) problems.push(`INPUTS 與 @shinuan/cat-rive-bridge 不一致：${JSON.stringify({ pkgInputs, appInputs })}`);
  if (ARTBOARD_NAME !== RIVE_ARTBOARD_NAME) problems.push('ARTBOARD_NAME 不一致');
  if (STATE_MACHINE_NAME !== RIVE_STATE_MACHINE_NAME) problems.push('STATE_MACHINE_NAME 不一致');
  const fixtures = JSON.parse(readFileSync(VARIANTS_JSON, 'utf8')) as { variants: VariantFixture[] };
  if (JSON.stringify(fixtures.variants.map((v) => v.id)) !== JSON.stringify([...VARIANT_IDS])) problems.push('VARIANT_IDS 與 variants.json 不一致');
  if (problems.length) {
    console.error(`[prepare-assets] 契約比對失敗：\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`[prepare-assets] 契約比對通過：17 槽、12 Inputs、${ARTBOARD_NAME}／${STATE_MACHINE_NAME}、4 組外觀`);
}

function precompose(): void {
  checkContract();
  const fixturesBytes = readFileSync(VARIANTS_JSON);
  const fixtures = JSON.parse(fixturesBytes.toString('utf8')) as { variants: VariantFixture[] };
  const warnings: string[] = [];
  const t0 = performance.now();
  const pool = loadCatAssetPoolFromDirectory(PARTS_DIR, { resolution: RESOLUTION });
  const poolMs = performance.now() - t0;
  const compositor = createCatCompositor(pool, { cacheCapacity: 0, onWarning: (w) => warnings.push(w.message) });
  const variants: unknown[] = [];
  for (const v of fixtures.variants) {
    const dir = join(DEVICE_STAGE_DIR, 'slots', v.id);
    ensureDir(dir);
    const c0 = performance.now();
    const parts = compositor.composeCatParts(v.appearance, v.options);
    const composeMs = performance.now() - c0;
    const files: Record<string, { bytes: number; sha256: string; width: number; height: number }> = {};
    const e0 = performance.now();
    for (const slot of SLOT_NAMES) {
      const img = parts.slots[slot];
      const png = encodePng(img);
      writeFileSync(join(dir, `${slot}.png`), png);
      files[slot] = { bytes: png.length, sha256: sha256(png), width: img.width, height: img.height };
    }
    const encodeMs = performance.now() - e0;
    const manifest = { variant: v.id, label: v.label, cacheKey: parts.cacheKey, resolution: parts.resolution, composeMs, encodeMs, files };
    writeJson(join(dir, 'manifest.json'), manifest);
    variants.push({ variant: v.id, cacheKey: parts.cacheKey, composeMs, encodeMs });
    console.log(`[prepare-assets] ${v.id} @${RESOLUTION}: 17 槽（合成 ${composeMs.toFixed(1)} ms，PNG 編碼 ${encodeMs.toFixed(1)} ms，cacheKey ${parts.cacheKey.slice(0, 12)}…）`);
  }

  // 負向測試：保留合法簽章與 IHDR，其後改為固定花樣的無效位元組（IDAT／CRC 皆無效）
  const base = readFileSync(join(DEVICE_STAGE_DIR, 'slots', 'cream_tabby', 'slot_tail.png'));
  const corrupt = Buffer.from(base);
  for (let i = 33; i < corrupt.length; i++) corrupt[i] = (i * 37 + 11) & 0xff;
  ensureDir(join(DEVICE_STAGE_DIR, 'negative'));
  writeFileSync(join(DEVICE_STAGE_DIR, 'negative', 'corrupt.png'), corrupt);

  copyFileSync(RIV_PATH, join(DEVICE_STAGE_DIR, 'shinuan_cat_core.riv'));
  const riv = readFileSync(RIV_PATH);
  writeJson(join(DEVICE_STAGE_DIR, 'prepare-manifest.json'), {
    resolution: RESOLUTION,
    poolLoadMs: poolMs,
    variants,
    warnings,
    variantsJsonSha256: sha256(fixturesBytes),
    riv: { path: 'assets/rive/shinuan_cat_core.riv', bytes: riv.length, sha256: sha256(riv) },
    corruptPng: { bytes: corrupt.length, sha256: sha256(corrupt), note: '前 33 位元組（簽章＋IHDR）合法，其後為無效位元組' },
  });
  console.log(`[prepare-assets] 資產池載入 ${poolMs.toFixed(0)} ms；警告 ${warnings.length} 則；.riv SHA-256 ${sha256(riv)}`);
}

function push(): void {
  // App 專屬外部目錄必須由 App 自己建立（擁有者為 App 的 uid）；由 adb 建立時擁有者為 shell，App 無法讀取
  const filesDir = DEVICE_BASE_DIR.slice(0, DEVICE_BASE_DIR.lastIndexOf('/'));
  const owner = adb(['shell', `stat -c %U '${filesDir}' 2>/dev/null || echo ABSENT`]).trim();
  if (owner === 'ABSENT' || owner === 'shell') {
    console.error(`[prepare-assets] ${filesDir} ${owner === 'ABSENT' ? '不存在' : '的擁有者是 shell'}：請先安裝並啟動一次 App（App 啟動時會建立此目錄），再執行 push`);
    process.exit(1);
  }
  // 清掉裝置上舊的驗證資料，再整包推送（只限本 App 專屬目錄下的 spike-c）
  adb(['shell', `rm -rf '${DEVICE_BASE_DIR}'`]);
  adb(['shell', `mkdir -p '${DEVICE_BASE_DIR}'`]);
  const entries = readdirSync(DEVICE_STAGE_DIR);
  for (const name of entries) {
    adb(['push', join(DEVICE_STAGE_DIR, name), `${DEVICE_BASE_DIR}/`], { timeoutMs: 180_000 });
  }
  const listing = adb(['shell', `find '${DEVICE_BASE_DIR}' -type f | wc -l`]).trim();
  console.log(`[prepare-assets] 已推送到 ${DEVICE_BASE_DIR}（${listing} 個檔案）`);
}

const cmd = process.argv[2];
if (cmd === 'check-contract') checkContract();
else if (cmd === 'precompose') precompose();
else if (cmd === 'push') push();
else {
  console.error('用法：prepare-assets.ts <check-contract|precompose|push> [--serial <序號>]');
  process.exit(2);
}
