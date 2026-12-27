/**
 * 階段 C 模式 A：在電腦端預合成 4 組外觀 × 24 槽 PNG、備妥 9 張嘴線與閉眼線，並（可選）推送到 S21。
 *
 * 用法（Repo 根目錄）：
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts sync-manifest   # manifest → src/rivManifest.generated.ts
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts check-contract
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts precompose
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts push --serial <序號>
 *
 * - 合成：`@shinuan/cat-compositor` 與其 `./node` 子路徑的公開匯出（`createCatCompositor`、
 *   `loadCatAssetPoolFromDirectories`、`encodePng`）；契約比對使用 `@shinuan/cat-rive-bridge` 的公開匯出。
 *   兩者以 `workspace:*` 宣告於本 App 的 package.json（PO 決策 H1 ④）。不匯入任何 `apps/rive-web-spike` 程式碼。
 * - 外觀參數：由 `@shinuan/cat-compositor/fixtures` 公開匯出讀取（Web／Android 共用單一來源；H1 ④、#134）。
 * - 解析度：1024（Web Spike 實測此 `.riv` 依影像原始像素排版，512 會讓貓縮小一半；見其 README §3）。
 * - 產物：`apps/android-rive-spike/build/spike-c/device/`（已被本 App 的 `.gitignore` 的 `build/` 涵蓋，不入庫）。
 */

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_STAGE_SLOT_NAMES as PKG_SLOT_NAMES, FACE_LINE_SLOT_NAMES as PKG_FACE_LINE_SLOT_NAMES, createCatCompositor, slotUniqueName as pkgSlotUniqueName } from '@shinuan/cat-compositor';
import { SPIKE_COMPOSITOR_RESOLUTION, SPIKE_VARIANTS, SPIKE_VARIANT_IDS } from '@shinuan/cat-compositor/fixtures';
import { encodePng, loadCatAssetPoolFromDirectories } from '@shinuan/cat-compositor/node';
import { CAT_MAIN_VM_PROPERTIES, RIVE_ARTBOARD_NAME, RIVE_STATE_MACHINE_NAME, RIVE_VIEW_MODEL_NAME } from '@shinuan/cat-rive-bridge';
import {
  ARTBOARD_NAME,
  DEVICE_BASE_DIR,
  FACE_LINE_SLOT_NAMES,
  INJECT_SLOT_NAMES,
  RIV_SHA256,
  RIV_SIZE,
  SLOT_NAMES,
  STATE_MACHINE_NAME,
  VARIANT_IDS,
  VIEW_MODEL_NAME,
  VM_PROPERTIES,
  slotRelPath,
  slotUniqueName,
} from '../src/contract';
import { checkManifestSlots } from './manifest-slots';
// @ts-expect-error 純 JS 模組（無型別宣告）；D-262-14 原始碼雜湊比對與建置腳本共用同一份實作
import { compareSourceSha256, computeSourceSha256 } from '../../../scripts/rive-build.mjs';
import { DEVICE_STAGE_DIR, REPO_ROOT, adb, ensureDir, writeJson } from './spike-c-lib';

const RESOLUTION = 1024 as const;
const PARTS_DIRS = ['exotic_flat_face', 'poses'].map(dir => join(REPO_ROOT, 'assets', 'cats', dir));
/** 嘴線、閉眼線原圖所在目錄（依序尋找 `<slot>.png`）。 */
const FACE_LINE_DIRS = ['exotic_flat_face', 'shared_variants'].map(dir => join(REPO_ROOT, 'assets', 'cats', dir));
const RIV_PATH = join(REPO_ROOT, 'assets', 'rive', 'shinuan_cat_core.riv');
const MANIFEST_PATH = join(REPO_ROOT, 'assets', 'rive', 'shinuan_cat_core.manifest.json');
const GENERATED_PATH = join(REPO_ROOT, 'apps', 'android-rive-spike', 'src', 'rivManifest.generated.ts');
/** 階段 1 擴充版 probe：單一來源在 assets/rive，Android `res/raw` 為副本，兩者 SHA-256 必須一致。 */
const PROBE_EXT_SOURCE = join(REPO_ROOT, 'assets', 'rive', 'databind_probe_ext.riv');
const PROBE_EXT_RAW_COPY = join(REPO_ROOT, 'apps', 'android-rive-spike', 'android', 'app', 'src', 'main', 'res', 'raw', 'databind_probe_ext.riv');

const sha256 = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

interface ManifestShape {
  readonly sha256: string;
  readonly size: number;
  readonly viewModel: string;
  readonly slots: readonly { name: string; assetId: number; uniqueName: string }[];
  readonly vmProperties: readonly { name: string; type: string }[];
}

/** 讀取 manifest；結構缺漏一律拋錯（fail-closed）。 */
function readManifest(): ManifestShape {
  const m = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8')) as Partial<ManifestShape>;
  if (typeof m.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(m.sha256)) throw new Error('manifest.sha256 缺漏或格式錯誤');
  if (typeof m.size !== 'number' || !Number.isInteger(m.size) || m.size <= 0) throw new Error('manifest.size 缺漏或格式錯誤');
  if (typeof m.viewModel !== 'string') throw new Error('manifest.viewModel 缺漏');
  if (!Array.isArray(m.slots) || !Array.isArray(m.vmProperties)) throw new Error('manifest.slots／vmProperties 缺漏');
  return m as ManifestShape;
}

/** 由 manifest 產生 App 端常數檔內容（確定性輸出，check-contract 以逐字比對偵測漂移）。 */
function generateManifestTs(m: ManifestShape): string {
  const q = (s: string) => JSON.stringify(s);
  const names = m.slots.map((s) => `  ${q(s.name)},`).join('\n');
  const uniques = m.slots.map((s) => `  ${q(s.name)}: ${q(s.uniqueName)},`).join('\n');
  const props = m.vmProperties.map((p) => `  { name: ${q(p.name)}, type: ${q(p.type)} },`).join('\n');
  return `/**
 * 機器產生檔，請勿手改。來源：assets/rive/shinuan_cat_core.manifest.json
 * 重新產生：corepack pnpm exec tsx apps/android-rive-spike/scripts/prepare-assets.ts sync-manifest
 * \`check-contract\` 會重新產生並逐字比對本檔，並以 @shinuan/cat-compositor／@shinuan/cat-rive-bridge 公開匯出核對。
 */

export const RIV_MANIFEST_SHA256 = ${q(m.sha256)};
export const RIV_MANIFEST_SIZE = ${m.size};
export const MANIFEST_VIEW_MODEL = ${q(m.viewModel)};

export const MANIFEST_SLOT_NAMES = [
${names}
] as const;

export const MANIFEST_SLOT_UNIQUE_NAMES: Readonly<Record<(typeof MANIFEST_SLOT_NAMES)[number], string>> = {
${uniques}
};

export const MANIFEST_VM_PROPERTIES = [
${props}
] as const;
`;
}

function syncManifest(): void {
  const m = readManifest();
  writeFileSync(GENERATED_PATH, generateManifestTs(m), 'utf8');
  console.log(`[prepare-assets] 已由 manifest 產生 ${GENERATED_PATH}（sha256 ${m.sha256.slice(0, 12)}…）`);
}

function checkContract(): void {
  const problems: string[] = [];
  let manifest: ManifestShape | null = null;
  try {
    manifest = readManifest();
  } catch (e) {
    problems.push(`manifest 讀取失敗：${e instanceof Error ? e.message : String(e)}`);
  }
  if (manifest) {
    // 1. 產生檔與 manifest 逐字一致
    let current = '';
    try {
      current = readFileSync(GENERATED_PATH, 'utf8');
    } catch {
      problems.push('src/rivManifest.generated.ts 不存在：請先執行 sync-manifest');
    }
    if (current && current !== generateManifestTs(manifest)) problems.push('src/rivManifest.generated.ts 與 manifest 不一致：請執行 sync-manifest');
    // 2. 實際 .riv 的 SHA-256／size 與 manifest 一致（fail-closed）
    const riv = readFileSync(RIV_PATH);
    if (sha256(riv) !== manifest.sha256) problems.push(`assets/rive/shinuan_cat_core.riv SHA-256 ${sha256(riv)} 與 manifest ${manifest.sha256} 不符`);
    if (riv.length !== manifest.size) problems.push(`assets/rive/shinuan_cat_core.riv size ${riv.length} 與 manifest ${manifest.size} 不符`);
    if (manifest.sha256 !== RIV_SHA256 || manifest.size !== RIV_SIZE) problems.push('contract RIV_SHA256／RIV_SIZE 與 manifest 不一致');
    if (manifest.viewModel !== VIEW_MODEL_NAME) problems.push('contract VIEW_MODEL_NAME 與 manifest.viewModel 不一致');
    // 2b. rml 原始碼雜湊與 manifest.sourceSha256 一致（D-262-14，fail-closed：缺欄位或不符即失敗）
    try {
      for (const p of compareSourceSha256(manifest, computeSourceSha256()) as string[]) problems.push(p);
    } catch (e) {
      problems.push(`rml 原始碼雜湊計算失敗：${e instanceof Error ? e.message : String(e)}`);
    }
    // 3. manifest 53 槽與公開匯出（asset ID／slotUniqueName）一致
    problems.push(...checkManifestSlots(manifest.slots));
  }
  if (JSON.stringify([...SLOT_NAMES]) !== JSON.stringify([...PKG_SLOT_NAMES])) problems.push('SLOT_NAMES 與 @shinuan/cat-compositor 不一致');
  if (JSON.stringify([...FACE_LINE_SLOT_NAMES]) !== JSON.stringify([...PKG_FACE_LINE_SLOT_NAMES])) problems.push('FACE_LINE_SLOT_NAMES 與 @shinuan/cat-compositor 不一致');
  for (const s of INJECT_SLOT_NAMES) if (slotUniqueName(s) !== pkgSlotUniqueName(s)) problems.push(`slotUniqueName(${s}) 與 @shinuan/cat-compositor 不一致`);
  const pkgProps = CAT_MAIN_VM_PROPERTIES.map((i) => `${i.name}:${i.type}`);
  const appProps = VM_PROPERTIES.map((i) => `${i.name}:${i.type}`);
  if (JSON.stringify(pkgProps) !== JSON.stringify(appProps)) problems.push(`VM_PROPERTIES 與 @shinuan/cat-rive-bridge 不一致：${JSON.stringify({ pkgProps, appProps })}`);
  if (VIEW_MODEL_NAME !== RIVE_VIEW_MODEL_NAME) problems.push('VIEW_MODEL_NAME 與 @shinuan/cat-rive-bridge 不一致');
  if (ARTBOARD_NAME !== RIVE_ARTBOARD_NAME) problems.push('ARTBOARD_NAME 不一致');
  if (STATE_MACHINE_NAME !== RIVE_STATE_MACHINE_NAME) problems.push('STATE_MACHINE_NAME 不一致');
  if (JSON.stringify([...SPIKE_VARIANT_IDS]) !== JSON.stringify([...VARIANT_IDS])) problems.push(`VARIANT_IDS 與 @shinuan/cat-compositor/fixtures 不一致（順序與內容須相同）：${JSON.stringify({ fixtures: SPIKE_VARIANT_IDS, contract: VARIANT_IDS })}`);
  // 4. 擴充版 probe 副本與單一來源 SHA-256 一致
  try {
    if (sha256(readFileSync(PROBE_EXT_SOURCE)) !== sha256(readFileSync(PROBE_EXT_RAW_COPY))) problems.push('res/raw/databind_probe_ext.riv 與 assets/rive/databind_probe_ext.riv SHA-256 不一致');
  } catch (e) {
    problems.push(`probe 副本核對失敗：${e instanceof Error ? e.message : String(e)}`);
  }
  if (problems.length) {
    console.error(`[prepare-assets] 契約比對失敗：\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`[prepare-assets] 契約比對通過：53 槽（assetId／uniqueName）、14 VM 屬性（${VIEW_MODEL_NAME}）、${ARTBOARD_NAME}／${STATE_MACHINE_NAME}、4 組外觀、.riv SHA-256 ${RIV_SHA256.slice(0, 12)}…`);
}

function precompose(): void {
  checkContract();
  const fixturesBytes = Buffer.from(JSON.stringify({ compositorResolution: SPIKE_COMPOSITOR_RESOLUTION, variants: SPIKE_VARIANTS }), 'utf8');
  const warnings: string[] = [];
  const t0 = performance.now();
  const pool = loadCatAssetPoolFromDirectories(PARTS_DIRS, { resolution: RESOLUTION });
  const poolMs = performance.now() - t0;
  const compositor = createCatCompositor(pool, { cacheCapacity: 0, onWarning: (w) => warnings.push(w.message) });
  const variants: unknown[] = [];
  for (const v of SPIKE_VARIANTS) {
    const dir = join(DEVICE_STAGE_DIR, 'slots', v.id);
    ensureDir(dir);
    const c0 = performance.now();
    const parts = compositor.composeCatParts(v.appearance, { ...v.options, includePoseSlots: true });
    const composeMs = performance.now() - c0;
    const files: Record<string, { bytes: number; sha256: string; width: number; height: number }> = {};
    const e0 = performance.now();
    for (const slot of SLOT_NAMES) {
      const img = parts.slots[slot];
      if (!img) throw new Error(`Missing stage slot: ${slot}`);
      const png = encodePng(img);
      writeFileSync(join(dir, `${slot}.png`), png);
      files[slot] = { bytes: png.length, sha256: sha256(png), width: img.width, height: img.height };
    }
    const encodeMs = performance.now() - e0;
    const manifest = { variant: v.id, label: v.label, cacheKey: parts.cacheKey, resolution: parts.resolution, composeMs, encodeMs, files };
    writeJson(join(dir, 'manifest.json'), manifest);
    variants.push({ variant: v.id, cacheKey: parts.cacheKey, composeMs, encodeMs });
    console.log(`[prepare-assets] ${v.id} @${RESOLUTION}: 24 槽（合成 ${composeMs.toFixed(1)} ms，PNG 編碼 ${encodeMs.toFixed(1)} ms，cacheKey ${parts.cacheKey.slice(0, 12)}…）`);
  }

  // 必備嘴線、閉眼線：原檔逐位元組複製（不換色、不重新編碼），缺檔或尺寸不符即中止
  const faceLines: Record<string, { bytes: number; sha256: string; width: number; height: number }> = {};
  ensureDir(join(DEVICE_STAGE_DIR, 'face-lines'));
  for (const slot of FACE_LINE_SLOT_NAMES) {
    const source = FACE_LINE_DIRS.map((dir) => join(dir, `${slot}.png`)).find((f) => existsSync(f));
    if (!source) throw new Error(`Missing face line source: ${slot}.png`);
    const png = readFileSync(source);
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    if (width !== RESOLUTION || height !== RESOLUTION) throw new Error(`Face line ${slot} 尺寸 ${width}×${height}，須為 ${RESOLUTION}`);
    writeFileSync(join(DEVICE_STAGE_DIR, slotRelPath(slot, '')), png);
    faceLines[slot] = { bytes: png.length, sha256: sha256(png), width, height };
  }
  console.log(`[prepare-assets] 嘴線、閉眼線 ${Object.keys(faceLines).length} 張（原圖 ${RESOLUTION}）`);

  // 負向測試：保留合法簽章與 IHDR，其後改為固定花樣的無效位元組（IDAT／CRC 皆無效）
  const base = readFileSync(join(DEVICE_STAGE_DIR, 'slots', 'cream_tabby', 'slot_tail.png'));
  const corrupt = Buffer.from(base);
  for (let i = 33; i < corrupt.length; i++) corrupt[i] = (i * 37 + 11) & 0xff;
  ensureDir(join(DEVICE_STAGE_DIR, 'negative'));
  writeFileSync(join(DEVICE_STAGE_DIR, 'negative', 'corrupt.png'), corrupt);

  copyFileSync(RIV_PATH, join(DEVICE_STAGE_DIR, 'shinuan_cat_core.riv'));
  const riv = readFileSync(RIV_PATH);
  // 複製後再核對暫存副本（fail-closed）：與 manifest／contract 的 SHA-256 一致才可推送
  const staged = sha256(readFileSync(join(DEVICE_STAGE_DIR, 'shinuan_cat_core.riv')));
  if (staged !== RIV_SHA256 || sha256(riv) !== RIV_SHA256) {
    console.error(`[prepare-assets] 暫存 .riv SHA-256 ${staged} 與 manifest ${RIV_SHA256} 不符，中止`);
    process.exit(1);
  }
  writeJson(join(DEVICE_STAGE_DIR, 'prepare-manifest.json'), {
    resolution: RESOLUTION,
    poolLoadMs: poolMs,
    variants,
    faceLines,
    warnings,
    variantsFixtureSha256: sha256(fixturesBytes),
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
else if (cmd === 'sync-manifest') syncManifest();
else if (cmd === 'precompose') precompose();
else if (cmd === 'push') push();
else {
  console.error('用法：prepare-assets.ts <check-contract|sync-manifest|precompose|push> [--serial <序號>]');
  process.exit(2);
}
