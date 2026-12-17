import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { createCatCompositor } from '../../packages/cat-compositor/src/compositor';
import { loadCatAssetPoolFromDirectories } from '../../packages/cat-compositor/src/node';
import { SPIKE_VARIANTS } from '../../packages/cat-compositor/src/fixtures';
import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';

let pool: CatAssetPool;
beforeAll(() => {
  pool = loadCatAssetPoolFromDirectories(
    ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks'].map(dir => join(import.meta.dirname, '../../assets/cats', dir)),
  );
});

const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');

it.each(['chubby', 'short_legs'] as const)('batch-10 affects both patches on each %s limb only', body => {
  const render = (layers: CatAssetPool['layers'], coatPattern: 'calico' | 'tortoiseshell') =>
    createCatCompositor({ ...pool, layers }, { onWarning: () => {} })
      .composeCatParts({ ...SPIKE_VARIANTS[0]!.appearance, body, coatPattern }, { includePoseSlots: true }).slots;
  const full = render(pool.layers, 'calico');
  const baseline = new Map(pool.layers);
  const variant = body === 'chubby' ? 'standard' : 'short_legs';
  for (const limb of ['arm_L', 'arm_R', 'leg_L', 'leg_R'] as const) {
    const slot = `slot_${limb}` as const;
    for (const patch of ['a', 'b']) {
      const key = `${limb}__${variant}__mask_calico_patch_${patch}`;
      const reduced = new Map(pool.layers);
      expect(reduced.delete(key)).toBe(true);
      baseline.delete(key);
      const without = render(reduced, 'calico');
      expect(hash(without[slot].data)).not.toBe(hash(full[slot].data));
    }
  }
  const tortie = render(pool.layers, 'tortoiseshell');
  const oldTortie = render(baseline, 'tortoiseshell');
  const oldCalico = render(baseline, 'calico');
  const changed = [];
  for (const key of Object.keys(full) as Array<keyof typeof full>) {
    expect(hash(tortie[key]!.data)).toBe(hash(oldTortie[key]!.data));
    if (hash(full[key]!.data) !== hash(oldCalico[key]!.data)) changed.push(key);
  }
  expect(changed.sort()).toEqual(['slot_arm_L', 'slot_arm_R', 'slot_leg_L', 'slot_leg_R']);
});

it('batch-09: every individual pose mask affects its own slot', () => {
  const patterns = {
    mask_tabby_mackerel: 'tabby_mackerel',
    mask_bicolor_tuxedo: 'bicolor_tuxedo',
    mask_starry_rare: 'starry_rare',
    mask_calico_patch_a: 'calico',
    mask_calico_patch_b: 'calico',
  } as const;
  const complete = createCatCompositor(pool);
  for (const pose of ['pose_sleep_curl', 'pose_jump_leap', 'pose_belly_roll'] as const) {
    for (const [layer, coatPattern] of Object.entries(patterns)) {
      const reduced = new Map(pool.layers);
      expect(reduced.delete(`body_torso__${pose}__${layer}`)).toBe(true);
      const appearance = { ...SPIKE_VARIANTS[0]!.appearance, coatPattern };
      const slot = `slot_${pose}` as const;
      const expected = complete.composeCatParts(appearance, { includePoseSlots: true });
      const actual = createCatCompositor({ ...pool, layers: reduced }).composeCatParts(appearance, { includePoseSlots: true });
      expect(hash(actual.slots[slot]!.data)).not.toBe(hash(expected.slots[slot]!.data));
    }
  }
});
