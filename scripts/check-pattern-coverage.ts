// #259. Run with node --import tsx scripts/check-pattern-coverage.ts.
// A missing base, outline or mask blocks art acceptance, even when rendering can fall back.
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PATTERN_APPLICABLE_PARTS, PATTERN_MASK_LAYERS, POSE_SLOT_VARIANTS, type FurPartId,
} from '../packages/cat-compositor/src/constants.ts';
import { decodePng } from '../packages/cat-compositor/src/node.ts';

// D04 applies to the 1024 masters. Runtime downsampling can hide faint spills and overlaps.
function checkMaskPixels(prefix: string, masks: Set<string>, paths: Map<string, string>, failures: string[]) {
  function read(layer: string) {
    const file = prefix + layer + '.png';
    const path = paths.get(file);
    if (!path) return; // Already reported by the manifest or matrix checks.
    try {
      const image = decodePng(readFileSync(path));
      if (image.width === 1024 && image.height === 1024) return image.data;
      failures.push('expected 1024x1024: ' + file);
    } catch {
      failures.push('invalid PNG: ' + file);
    }
  }

  const base = read('fur_base');
  if (!base) return;
  let patchA: Uint8Array | undefined;
  let patchB: Uint8Array | undefined;
  for (const layer of masks) {
    const mask = read(layer);
    if (!mask) continue;
    const file = prefix + layer + '.png';
    let spill = 0;
    let nonempty = false;
    for (let i = 3; i < mask.length; i += 4) {
      if (mask[i]) nonempty = true;
      if (mask[i]! > base[i]!) spill++;
    }
    if (!nonempty) failures.push('empty mask: ' + file);
    if (spill) failures.push('alpha exceeds fur: ' + file + ' (pixels: ' + spill + ')');
    if (layer === 'mask_calico_patch_a') patchA = mask;
    if (layer === 'mask_calico_patch_b') patchB = mask;
  }
  if (patchA && patchB) {
    let overlap = 0;
    for (let i = 3; i < patchA.length; i += 4) {
      if (patchA[i] && patchB[i]) overlap++;
    }
    if (overlap) failures.push('calico overlap: ' + prefix + 'mask_calico_patch_a/b (pixels: ' + overlap + ')');
  }
}

const root = fileURLToPath(new URL('../assets/cats/', import.meta.url));
export function checkPatternCoverage(root: string) {
  const files = new Set<string>();
  const paths = new Map<string, string>();
  const failures: string[] = [];
  const variants: Record<FurPartId, string[]> = {
    head: ['flat_face', 'standard_round', 'square_muzzle', 'chubby_round'],
    ear_L: ['small_round', 'folded_tip', 'pointed_medium', 'tufted_large'],
    ear_R: ['small_round', 'folded_tip', 'pointed_medium', 'tufted_large'],
    body_torso: ['chubby', 'normal', 'short_legs', 'large_fluffy', 'giant_fluffy', ...Object.values(POSE_SLOT_VARIANTS)],
    chest_ruff: ['fluffy'],
    arm_L: ['standard', 'short_legs'], arm_R: ['standard', 'short_legs'],
    leg_L: ['standard', 'short_legs'], leg_R: ['standard', 'short_legs'],
    tail: ['short_bobtail', 'fluffy_plume', 'kinked_kirin', 'long_straight'],
  };

  for (const dir of ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks']) {
    const manifest = JSON.parse(readFileSync(join(root, dir, 'manifest.json'), 'utf8'));
    for (const { file, sha256 } of manifest.assets ?? manifest.files) {
      if (!/^[a-zA-Z0-9_]+\.png$/.test(file)) throw new Error('Invalid file name: ' + file);
      const path = join(root, dir, file);
      if (files.has(file)) failures.push('duplicate: ' + file);
      if (!existsSync(path) || createHash('sha256').update(readFileSync(path)).digest('hex') !== sha256) {
        failures.push('missing or invalid hash: ' + file);
      } else {
        paths.set(file, path);
      }
      files.add(file);
    }
  }

  const missing = new Set<string>();
  const matrix = [];
  for (const part of Object.keys(variants) as FurPartId[]) {
    for (const variant of variants[part]) {
      const requiredMasks = new Set<string>();
      for (const pattern of Object.keys(PATTERN_MASK_LAYERS) as Array<keyof typeof PATTERN_MASK_LAYERS>) {
        const masks = PATTERN_APPLICABLE_PARTS[pattern].includes(part) ? PATTERN_MASK_LAYERS[pattern] : [];
        for (const mask of masks) requiredMasks.add(mask);
        const layers = ['fur_base', 'linework', ...masks];
        const absent = layers.map(layer => [part, variant, layer].join('__') + '.png').filter(file => !files.has(file));
        for (const file of absent) missing.add(file);
        matrix.push({ part, variant, pattern, masks, absent });
      }
      checkMaskPixels(part + '__' + variant + '__', requiredMasks, paths, failures);
    }
  }
  return { matrix, missing: [...missing].sort(), failures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = checkPatternCoverage(process.argv[2] ?? root);
  console.log(JSON.stringify(result, null, 2));
  if (result.missing.length || result.failures.length) process.exitCode = 1;
}
