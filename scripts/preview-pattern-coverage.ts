// #259. Redirect stdout to a PNG. Rows: standard before/after, short legs before/after.
// Columns: solid, colorpoint, tabby, bicolor, calico, tortoiseshell, starry.
import { join } from 'node:path';
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildCardSnapshotLayout } from '../apps/web-vertical-slice/src/view-model/snapshot-layout';
import { createCatCompositor } from '../packages/cat-compositor/src/compositor';
import { SPIKE_VARIANTS } from '../packages/cat-compositor/src/fixtures';
import { encodePng, loadCatAssetPoolFromDirectories } from '../packages/cat-compositor/src/node';
import { composeStaticWidgetSnapshot } from '../packages/cat-compositor/src/widget-snapshot';

const patterns = ['solid', 'colorpoint', 'tabby_mackerel', 'bicolor_tuxedo', 'calico', 'tortoiseshell', 'starry_rare'] as const;
const pool = loadCatAssetPoolFromDirectories(
  ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks'].map(dir =>
    fileURLToPath(new URL(`../assets/cats/${dir}/`, import.meta.url))),
  { resolution: 1024 },
);
const before = new Map(pool.layers);
for (const file of readdirSync(new URL('../assets/cats/pattern_masks/', import.meta.url))) {
  if (file.endsWith('.png')) before.delete(file.slice(0, -4));
}
// Optional evidence directory. Keep the original seven-pattern stdout mode.
const evidence = process.argv[2];
if (evidence) {
  const rows = ['part__variant,overlap_gt0,overlap_ge128,a_above_base,b_above_base'];
  for (const key of [...pool.layers.keys()].sort()) {
    if (!key.endsWith('__mask_calico_patch_a')) continue;
    const prefix = key.split('__mask_')[0]!;
    const a = pool.layers.get(key)!.data;
    const b = pool.layers.get(prefix + '__mask_calico_patch_b')!.data;
    const base = pool.layers.get(prefix + '__fur_base')!.data;
    let overlap = 0, strong = 0, spillA = 0, spillB = 0;
    for (let i = 3; i < a.length; i += 4) {
      if (a[i] && b[i]) overlap++;
      if (a[i]! >= 128 && b[i]! >= 128) strong++;
      if (a[i]! > base[i]!) spillA++;
      if (b[i]! > base[i]!) spillB++;
    }
    rows.push([prefix, overlap, strong, spillA, spillB].join(','));
  }
  writeFileSync(join(evidence, 'alpha.csv'), rows.join('\n') + '\n');
  const looks = [
    ['flat_face', 'small_round', 'chubby', 'short_bobtail'],
    ['standard_round', 'pointed_medium', 'short_legs', 'long_straight'],
    ['square_muzzle', 'folded_tip', 'normal', 'kinked_kirin'],
    ['chubby_round', 'tufted_large', 'large_fluffy', 'fluffy_plume'],
    ['flat_face', 'folded_tip', 'giant_fluffy', 'long_straight'],
  ] as const;
  // Simulate pre-#274 by withholding both batch-10 and batches 11–14.
  for (const file of readdirSync(new URL('../assets/cats/limb_masks/', import.meta.url))) {
    if (file.endsWith('.png')) before.delete(file.slice(0, -4));
  }
  const width = 5 * 512, height = looks.length * 512;
  const data = new Uint8Array(width * height * 4);
  for (const [stage, layers] of [before, pool.layers].entries()) {
    const compositor = createCatCompositor({ ...pool, layers }, { cacheCapacity: 0, onWarning: () => {} });
    for (const [row, [head, ears, body, tail]] of looks.entries()) {
      const appearance = { ...SPIKE_VARIANTS[0]!.appearance, head, ears, body, tail, coatPattern: 'calico' };
      const { slots, warnings } = compositor.composeCatParts(appearance);
      if (stage && warnings.length) throw new Error(JSON.stringify(warnings));
      const card = composeStaticWidgetSnapshot(slots, buildCardSnapshotLayout(1024, 1024, head));
      // Before, after, mirrored after, ear/head and torso/limb/tail details at native scale.
      const tiles: [number, number, number, number][] = stage ? [[1, 0, 0, 2], [2, 1023, 0, -2], [3, 256, 64, 1], [4, 384, 480, 1]] : [[0, 0, 0, 2]];
      for (const [col, left, top, step] of tiles) {
        for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
          const src = ((top + y * Math.abs(step)) * 1024 + left + x * step) * 4;
          const dst = ((row * 512 + y) * width + col * 512 + x) * 4;
          data.set(card.data.subarray(src, src + 4), dst);
        }
      }
    }
  }
  writeFileSync(join(evidence, 'calico-atlas.png'), encodePng({ width, height, data }));
  process.exit(0);
}
const size = 256;
const width = size * patterns.length;
const height = size * 4;
const data = new Uint8Array(width * height * 4);
const layout = buildCardSnapshotLayout(size, pool.resolution);
for (const [index, layers] of [before, pool.layers].entries()) {
  const compositor = createCatCompositor({ ...pool, layers }, { cacheCapacity: 0 });
  for (const [bodyIndex, body] of (['chubby', 'short_legs'] as const).entries()) {
    for (const [col, coatPattern] of patterns.entries()) {
      const { slots } = compositor.composeCatParts({ ...SPIKE_VARIANTS[0]!.appearance, body, coatPattern });
      const card = composeStaticWidgetSnapshot(slots, layout);
      const row = 2 * bodyIndex + index;
      for (let y = 0; y < size; y++) {
        const offset = ((row * size + y) * width + col * size) * 4;
        data.set(card.data.subarray(y * size * 4, (y + 1) * size * 4), offset);
      }
    }
  }
}
process.stdout.write(encodePng({ width, height, data }));
