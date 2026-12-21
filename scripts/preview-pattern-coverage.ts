// #259. Redirect stdout to a PNG. Rows: standard before/after, short legs before/after.
// Columns: solid, colorpoint, tabby, bicolor, calico, tortoiseshell, starry.
import { execFileSync } from 'node:child_process';
import { POSE_SLOT_NAMES } from '../packages/cat-compositor/src/constants';
import type { RgbaImage } from '../packages/cat-compositor/src/raster';
import { join } from 'node:path';
import { readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildCardSnapshotLayout } from '../apps/web-vertical-slice/src/view-model/snapshot-layout';
import { createCatCompositor } from '../packages/cat-compositor/src/compositor';
import { SPIKE_VARIANTS } from '../packages/cat-compositor/src/fixtures';
import { decodePng, encodePng, loadCatAssetPoolFromDirectories } from '../packages/cat-compositor/src/node';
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
  // --repair compares the actual R2 masters with this checkout, including shared tortie B.
  // --d04 isolates the tabby and bicolor fixes from the earlier calico changes.
  const d04 = process.argv.includes('--d04');
  if (d04 || process.argv.includes('--repair')) {
    const source = d04 ? 'e7642ebeb17b584d8716ae8f831bcdbc862dd63f' : 'c167eb9d817c12d55e53a632df878ddee8fdfa45';
    const selected = d04
      ? /^(head__flat_face|body_torso__chubby)__mask_(tabby_mackerel|bicolor_tuxedo)\.png$/
      : /__mask_(calico_patch_[ab]|tabby_mackerel|bicolor_tuxedo)\.png$/;
    const old = new Map(pool.layers);
    for (const dir of ['exotic_flat_face', 'shared_variants', 'limb_masks', 'poses']) {
      for (const file of readdirSync(new URL(`../assets/cats/${dir}/`, import.meta.url))) {
        if (!selected.test(file)) continue;
        const path = 'assets/cats/' + dir + '/' + file;
        old.set(file.slice(0, -4), decodePng(execFileSync('git', ['show', source + ':' + path])));
      }
    }
    const renderers = [old, pool.layers].map(layers =>
      createCatCompositor({ ...pool, layers }, { cacheCapacity: 0 }));
    function compare(name: string, images: readonly RgbaImage[]) {
      const width = 4096, height = 1024;
      const data = new Uint8Array(width * height * 4);
      // Original / repaired on light, repaired / mirrored repaired on dark.
      for (const [col, image] of [images[0]!, images[1]!, images[1]!, images[1]!].entries()) {
        const bg = col < 2 ? 248 : 32;
        for (let y = 0; y < height; y++) for (let x = 0; x < 1024; x++) {
          const src = (y * 1024 + (col === 3 ? 1023 - x : x)) * 4;
          const dst = (y * width + col * 1024 + x) * 4;
          const alpha = image.data[src + 3]! / 255;
          for (let channel = 0; channel < 3; channel++) {
            data[dst + channel] = Math.round(image.data[src + channel]! * alpha + bg * (1 - alpha));
          }
          data[dst + 3] = 255;
        }
      }
      writeFileSync(join(evidence, name + '.png'), encodePng({ width, height, data }));
    }
    for (const [index, [head, ears, body, tail]] of looks.entries()) {
      for (const coatPattern of patterns) {
        const appearance = { ...SPIKE_VARIANTS[0]!.appearance, head, ears, body, tail, coatPattern };
        const poses = index === 0 && coatPattern === 'calico';
        const results = renderers.map(c => c.composeCatParts(appearance, { includePoseSlots: poses }));
        for (const result of results) if (result.warnings.length) throw new Error(JSON.stringify(result.warnings));
        const layout = buildCardSnapshotLayout(1024, 1024, head, body);
        compare(`${index + 1}-${coatPattern}`, results.map(r => composeStaticWidgetSnapshot(r.slots, layout)));
        if (poses) for (const slot of POSE_SLOT_NAMES) compare(slot, results.map(r => r.slots[slot]!));
      }
    }
    process.exit(0);
  }
  // Simulate pre-#274 by withholding both batch-10 and batches 11–14.
  for (const file of readdirSync(new URL('../assets/cats/limb_masks/', import.meta.url))) {
    if (file.endsWith('.png')) before.delete(file.slice(0, -4));
  }
  const width = 5 * 512, height = looks.length * 512;
  const data = new Uint8Array(width * height * 4);
  for (const [stage, layers] of [before, pool.layers].entries()) {
    const compositor = createCatCompositor({ ...pool, layers }, { cacheCapacity: 0, onWarning: () => {} });
    for (const [row, [head, ears, body, tail]] of looks.entries()) {
      const appearance = { ...SPIKE_VARIANTS[0]!.appearance, head, ears, body, tail, coatPattern: 'calico' as const };
      const { slots, warnings } = compositor.composeCatParts(appearance);
      if (stage && warnings.length) throw new Error(JSON.stringify(warnings));
      const card = composeStaticWidgetSnapshot(slots, buildCardSnapshotLayout(1024, 1024, head, body));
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
for (const [index, layers] of [before, pool.layers].entries()) {
  const compositor = createCatCompositor({ ...pool, layers }, { cacheCapacity: 0 });
  for (const [bodyIndex, body] of (['chubby', 'short_legs'] as const).entries()) {
    const layout = buildCardSnapshotLayout(size, pool.resolution, undefined, body);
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
