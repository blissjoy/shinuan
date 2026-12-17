// #259. Redirect stdout to a PNG. Rows: standard before/after, short legs before/after.
// Columns: solid, colorpoint, tabby, bicolor, calico, tortoiseshell, starry.
import { fileURLToPath } from 'node:url';
import { buildCardSnapshotLayout } from '../apps/web-vertical-slice/src/view-model/snapshot-layout';
import { createCatCompositor } from '../packages/cat-compositor/src/compositor';
import { SPIKE_VARIANTS } from '../packages/cat-compositor/src/fixtures';
import { encodePng, loadCatAssetPoolFromDirectories } from '../packages/cat-compositor/src/node';
import { composeStaticWidgetSnapshot } from '../packages/cat-compositor/src/widget-snapshot';

const patterns = ['solid', 'colorpoint', 'tabby_mackerel', 'bicolor_tuxedo', 'calico', 'tortoiseshell', 'starry_rare'] as const;
const pool = loadCatAssetPoolFromDirectories(
  ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks'].map(dir =>
    fileURLToPath(new URL(`../assets/cats/${dir}/`, import.meta.url))),
  { resolution: 1024 },
);
const before = new Map(pool.layers);
for (const key of before.keys()) {
  if (/^(arm|leg)_[LR]__.*__mask_calico_patch_[ab]$/.test(key)) before.delete(key);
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
