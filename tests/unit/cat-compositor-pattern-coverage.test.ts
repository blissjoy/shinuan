import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { cpSync, mkdtempSync, rmSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { createCatCompositor } from '../../packages/cat-compositor/src/compositor';
import { decodePng, encodePng, loadCatAssetPoolFromDirectories } from '../../packages/cat-compositor/src/node';
import { SPIKE_VARIANTS } from '../../packages/cat-compositor/src/fixtures';
import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';

// PIT-023：重負載測試明定時限
const HEAVY_TIMEOUT = 120_000;

let pool: CatAssetPool;
beforeAll(() => {
  pool = loadCatAssetPoolFromDirectories(
    ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks'].map(dir => join(import.meta.dirname, '../../assets/cats', dir)),
  );
}, HEAVY_TIMEOUT);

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
}, HEAVY_TIMEOUT);

it('batch-09: every individual pose mask affects its own slot', () => {
  const patterns = {
    mask_tabby_mackerel: 'tabby_mackerel',
    mask_bicolor_tuxedo: 'bicolor_tuxedo',
    mask_starry_rare: 'starry_rare',
    mask_calico_patch_a: 'calico',
    mask_calico_patch_b: 'calico',
  } as const;
  const complete = createCatCompositor(pool);
  for (const pose of ['pose_sleep_curl', 'pose_jump_leap', 'pose_belly_roll', 'pose_loaf', 'pose_play', 'pose_side_sleep', 'pose_stretch', 'pose_groom_face', 'pose_groom_chest', 'pose_groom_leg'] as const) {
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
}, HEAVY_TIMEOUT);

// Compare each slot with only the selected layer removed, including both calico roles.
it('batch-11 to batch-14: all 68 masks affect the intended slots', () => {
  const patterns = {
    mask_colorpoint: 'colorpoint', mask_tabby_mackerel: 'tabby_mackerel',
    mask_bicolor_tuxedo: 'bicolor_tuxedo', mask_starry_rare: 'starry_rare',
    mask_calico_patch_a: 'calico', mask_calico_patch_b: 'calico',
  } as const;
  const complete = createCatCompositor(pool);
  const files = readdirSync(join(import.meta.dirname, '../../assets/cats/pattern_masks')).filter(f => f.endsWith('.png'));
  expect(files).toHaveLength(68);
  for (const file of files) {
    const key = file.slice(0, -4);
    const [part, variant, layer] = key.split('__') as [string, string, keyof typeof patterns];
    const appearance = { ...SPIKE_VARIANTS[0]!.appearance, coatPattern: patterns[layer] };
    if (part.startsWith('ear_')) appearance.ears = variant as typeof appearance.ears;
    else if (part === 'tail') appearance.tail = variant as typeof appearance.tail;
    else appearance.body = variant === 'short_legs' ? 'short_legs' : 'chubby';
    const reduced = new Map(pool.layers);
    expect(reduced.delete(key), key).toBe(true);
    const full = complete.composeCatParts(appearance).slots;
    const without = createCatCompositor({ ...pool, layers: reduced }).composeCatParts(appearance).slots;
    const slot = ('slot_' + part) as keyof typeof full;
    expect(hash(full[slot]!.data), key).not.toBe(hash(without[slot]!.data));
  }
}, HEAVY_TIMEOUT);

// Check full-resolution output, including faint feathering lost at runtime resolution.
it('keeps opaque white ink with variable alpha inside the fur and separates A/B', () => {
  const root = join(import.meta.dirname, '../../assets/cats');
  const dir = join(root, 'pattern_masks');
  const read = (file: string) => decodePng(readFileSync(join(dir, file)));
  for (const file of readdirSync(dir).filter(name => name.endsWith('.png'))) {
    const [part, variant, layer] = file.slice(0, -4).split('__');
    const baseName = [part, variant, 'fur_base'].join('__') + '.png';
    const bases = ['exotic_flat_face', 'shared_variants'].map(d => join(root, d, baseName)).filter(p => existsSync(p));
    expect(bases, file).toHaveLength(1);
    const base = decodePng(readFileSync(bases[0]!));
    const { width, height, data } = read(file);
    expect([width, height], file).toEqual([1024, 1024]);
    const a = layer === 'mask_calico_patch_b' ? read(file.replace('patch_b', 'patch_a')).data : null;
    const gap = variant === 'small_round' ? 12 : 0;
    for (let i = 3; i < data.length; i += 4) {
      if (!data[i]) continue;
      if (data[i]! > base.data[i]! || data[i - 3] !== 255 || data[i - 2] !== 255 || data[i - 1] !== 255) {
        throw new Error('Invalid white mask or spill in ' + file);
      }
      if (!a) continue;
      const x = (i >> 2) % width;
      const y = Math.floor((i >> 2) / width);
      for (let row = Math.max(0, y - gap); row <= Math.min(height - 1, y + gap); row++) {
        for (let col = Math.max(0, x - gap); col <= Math.min(width - 1, x + gap); col++) {
          if (a[4 * (row * width + col) + 3]) throw new Error('Patch separation failed in ' + file);
        }
      }
    }
  }
}, HEAVY_TIMEOUT);

it('rejects missing, corrupted and hash-valid but defective masks and accepts restoration', () => {
  const dir = mkdtempSync(join(tmpdir(), 'shinuan-259-'));
  const root = join(import.meta.dirname, '../..');
  const file = 'arm_L__short_legs__mask_colorpoint.png';
  const target = join(dir, 'pattern_masks', file);
  const check = (failures: string[]) => {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/check-pattern-coverage.ts', dir],
      { cwd: root, encoding: 'utf8' });
    expect(result.status, result.stderr).toBe(failures.length ? 1 : 0);
    const report = JSON.parse(result.stdout);
    expect(report.matrix).toHaveLength(259);
    expect(report.failures.sort()).toEqual([...failures].sort());
  };
  try {
    for (const name of ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks']) {
      cpSync(join(root, 'assets/cats', name), join(dir, name), { recursive: true });
    }
    const original = readFileSync(target);
    rmSync(target);
    check(['missing or invalid hash: ' + file]);
    writeFileSync(target, 'bad hash');
    check(['missing or invalid hash: ' + file]);
    writeFileSync(target, original);
    check([]);

    // Refresh hashes so these defects must be caught by the 1024px checks alone.
    const folder = join(dir, 'exotic_flat_face');
    const manifestPath = join(folder, 'manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    const prefix = 'head__flat_face__';
    const read = (layer: string) => decodePng(readFileSync(join(folder, prefix + layer + '.png')));
    const replace = (layer: string, image: ReturnType<typeof decodePng>) => {
      const name = prefix + layer + '.png';
      const bytes = encodePng(image);
      writeFileSync(join(folder, name), bytes);
      const entry = manifest.assets.find((asset: { file: string }) => asset.file === name);
      entry.sha256 = hash(bytes);
      entry.bytes = bytes.length;
    };
    const base = read('fur_base');
    const edge = base.data.findIndex((v, i) => i % 4 === 3 && v > 0 && v < 255);
    expect(edge).toBeGreaterThan(0);
    const tabby = read('mask_tabby_mackerel');
    tabby.data[edge] = base.data[edge]! + 1;
    replace('mask_tabby_mackerel', tabby);
    const empty = read('mask_bicolor_tuxedo');
    empty.data.fill(0);
    replace('mask_bicolor_tuxedo', empty);
    for (const layer of ['mask_calico_patch_a', 'mask_calico_patch_b']) {
      const patch = read(layer);
      patch.data[edge] = 1;
      replace(layer, patch);
    }
    replace('mask_colorpoint', { width: 1, height: 1, data: new Uint8Array(4) });
    writeFileSync(manifestPath, JSON.stringify(manifest));
    check([
      'alpha exceeds fur: head__flat_face__mask_tabby_mackerel.png (pixels: 1)',
      'empty mask: head__flat_face__mask_bicolor_tuxedo.png',
      'calico overlap: head__flat_face__mask_calico_patch_a/b (pixels: 1)',
      'expected 1024x1024: head__flat_face__mask_colorpoint.png',
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, HEAVY_TIMEOUT);

it('warns once when baseline and selected masks are both absent', () => {
  const layers = new Map(pool.layers);
  for (const variant of ['standard', 'short_legs']) {
    expect(layers.delete('arm_L__' + variant + '__mask_colorpoint')).toBe(true);
  }
  const c = createCatCompositor({ ...pool, layers }, { onWarning: () => {} });
  const result = c.composeCatParts({ ...SPIKE_VARIANTS[0]!.appearance, body: 'short_legs', coatPattern: 'colorpoint' });
  expect(result.warnings.map(w => w.code)).toEqual(['pattern_mask_missing']);
});

it('all 43 master calico pairs are disjoint and bounded by fur alpha at 1024', () => {
  const paths = new Map<string, string>();
  for (const name of ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks']) {
    const dir = join(import.meta.dirname, '../../assets/cats', name);
    for (const file of readdirSync(dir)) {
      if (file.endsWith('.png')) paths.set(file, join(dir, file));
    }
  }
  const pairs = [...paths.keys()].filter(file => file.endsWith('__mask_calico_patch_a.png'));
  expect(pairs).toHaveLength(43);
  for (const file of pairs) {
    const prefix = file.split('__mask_')[0]!;
    const read = (layer: string) => {
      const image = decodePng(readFileSync(paths.get(prefix + '__' + layer + '.png')!));
      expect([image.width, image.height], prefix).toEqual([1024, 1024]);
      return image.data;
    };
    const a = read('mask_calico_patch_a'), b = read('mask_calico_patch_b'), base = read('fur_base');
    let peakA = 0, peakB = 0;
    for (let i = 3; i < base.length; i += 4) {
      if ((a[i] && b[i]) || a[i]! > base[i]! || b[i]! > base[i]!) {
        throw new Error(prefix + ' overlap or spill at pixel ' + (i >> 2));
      }
      peakA = Math.max(peakA, a[i]!);
      peakB = Math.max(peakB, b[i]!);
    }
    expect(Math.min(peakA, peakB), prefix).toBeGreaterThanOrEqual(128);
  }
}, HEAVY_TIMEOUT);
