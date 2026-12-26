/**
 * SHINUAN-PERF-01 黃金基準產生腳本（不入庫之輸出）。
 * 以 packages/cat-compositor（TypeScript，唯讀）產生原生 Kotlin 合成核心之逐像素比對基準：
 *   ① 17 槽 1024×1024（TS resolution=1024）
 *   ② 靜態卡片 256×256（TS resolution=256 合成 ＋ slotResolution=256 拼裝，參照 widget-snapshot）
 *   ③ 側面 20 槽（side/ 子目錄，見 side-golden.ts）
 * 用法：corepack pnpm exec tsx tests/golden/gen-native-compositor-golden.ts [輸出目錄]
 *   預設輸出 D:\Temp\shinuan-perf-01-golden\
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import {
  SLOT_NAMES,
  composeStaticWidgetSnapshot,
  createCatCompositor,
  isCompositorLayerName,
  resampleToResolution,
  type CatAssetPool,
  type ExtendedVisualOptions,
  type RgbaImage,
} from '../../packages/cat-compositor/src/index';
import type { PetAppearance } from '../../packages/contracts/src/index';
import { decodePng, listCompositorAssetFiles, loadCatAssetPoolFromDirectories, writePngFile } from '../../packages/cat-compositor/src/node';
import { buildCardSnapshotLayout } from '../../apps/android-vertical-slice/src/view-model/snapshot-layout';
import { writeSideGolden } from './side-golden';

const outRoot = resolve(process.argv[2] ?? 'D:\\Temp\\shinuan-perf-01-golden');
const assetDirs = ['assets/cats/exotic_flat_face', 'assets/cats/shared_variants'].map((d) => resolve(d));

function app(
  coatPattern: PetAppearance['coatPattern'],
  primaryHex: string,
  secondaryHex: string | null,
  pupilColor: PetAppearance['pupilColor'],
  lightnessDelta = 0,
  saturationDelta = 0,
): PetAppearance {
  return {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor,
    coatPattern,
    tail: 'short_bobtail',
    body: 'chubby',
    colorParams: { primaryHex, secondaryHex, lightnessDelta, saturationDelta },
  };
}

interface GoldenCase {
  id: string;
  appearance: PetAppearance;
  options?: ExtendedVisualOptions;
}

const CASES: GoldenCase[] = [
  { id: 'pure_white', appearance: app('solid', '#FAF6F0', null, 'sapphire') },
  { id: 'cream_solid', appearance: app('solid', '#F7E2BC', null, 'amber') },
  { id: 'colorpoint_seal', appearance: app('colorpoint', '#F2E6D8', '#5C3D2E', 'sapphire') },
  { id: 'tabby_mackerel', appearance: app('tabby_mackerel', '#E89246', '#A8572A', 'emerald') },
  { id: 'calico_long', appearance: app('calico', '#E89246', '#2E2E2E', 'copper'), options: { coatLength: 'long' } },
  { id: 'tortoiseshell', appearance: app('tortoiseshell', '#D9822B', '#3B2A20', 'copper') },
  { id: 'bicolor_tuxedo', appearance: app('bicolor_tuxedo', '#2E2E2E', null, 'emerald') },
  { id: 'starry_hetero', appearance: app('starry_rare', '#9EABB8', null, 'heterochromia_blue_gold') },
  // D10：非 0 微調值（TS 合成器依契約 §1.1 直接採用 HEX、不再疊加；原生須同樣忽略，輸出須與 TS 一致）
  { id: 'delta_plus', appearance: app('tabby_mackerel', '#E89246', '#A8572A', 'emerald', 0.08, 0.08) },
  { id: 'delta_minus', appearance: app('solid', '#F7E2BC', null, 'amber', -0.08, -0.08) },
];

function loadPool256(): CatAssetPool {
  const layers = new Map<string, RgbaImage>();
  for (const dir of assetDirs) {
    for (const f of listCompositorAssetFiles(dir)) {
      const name = basename(f, extname(f));
      if (!isCompositorLayerName(name)) continue;
      layers.set(name, resampleToResolution(decodePng(readFileSync(join(dir, f))), 256));
    }
  }
  return { resolution: 256 as unknown as CatAssetPool['resolution'], layers };
}

mkdirSync(outRoot, { recursive: true });
const pool1024 = loadCatAssetPoolFromDirectories(assetDirs, { resolution: 1024 });
const pool256 = loadPool256();
const stage = createCatCompositor(pool1024, { onWarning: () => undefined, cacheCapacity: 0 });
const card = createCatCompositor(pool256, { onWarning: () => undefined, cacheCapacity: 0 });
const layout = buildCardSnapshotLayout(256, 256);

const manifest: unknown[] = [];
for (const c of CASES) {
  const dir = join(outRoot, c.id);
  mkdirSync(dir, { recursive: true });
  const p = c.appearance;
  const s = stage.composeCatParts(p, c.options);
  for (const slot of SLOT_NAMES) writePngFile(join(dir, `stage__${slot}.png`), s.slots[slot]);
  const k = card.composeCatParts(p, c.options);
  writePngFile(join(dir, 'card256.png'), composeStaticWidgetSnapshot(k.slots, layout as never));
  const params = {
    id: c.id,
    head: p.head,
    ears: p.ears,
    eyes: p.eyes,
    body: p.body,
    tail: p.tail,
    coatPattern: p.coatPattern,
    pupilColor: p.pupilColor,
    primaryHex: p.colorParams.primaryHex,
    secondaryHex: p.colorParams.secondaryHex,
    lightnessDelta: p.colorParams.lightnessDelta,
    saturationDelta: p.colorParams.saturationDelta,
    coatLength: c.options?.coatLength ?? null,
    warnings: s.warnings.length,
  };
  writeFileSync(join(dir, 'params.json'), JSON.stringify(params, null, 2), 'utf8');
  manifest.push(params);
  console.log(`golden ${c.id}: ok (warnings=${s.warnings.length})`);
}
writeFileSync(join(outRoot, 'cases.json'), JSON.stringify(manifest, null, 2), 'utf8');
console.log(`輸出 ${CASES.length} 組至 ${outRoot}`);
writeSideGolden(outRoot, pool1024);
