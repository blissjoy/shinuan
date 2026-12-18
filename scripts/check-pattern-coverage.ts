// #259. Run with node --import tsx scripts/check-pattern-coverage.ts.
// A missing base, outline or mask blocks art acceptance, even when rendering can fall back.
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PATTERN_APPLICABLE_PARTS, PATTERN_MASK_LAYERS, POSE_SLOT_VARIANTS, type FurPartId,
} from '../packages/cat-compositor/src/constants.ts';

const root = fileURLToPath(new URL('../assets/cats/', import.meta.url));
export function checkPatternCoverage(root: string) {
  const files = new Set<string>();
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
      }
      files.add(file);
    }
  }

  const missing = new Set<string>();
  const matrix = [];
  for (const part of Object.keys(variants) as FurPartId[]) {
    for (const variant of variants[part]) {
      for (const pattern of Object.keys(PATTERN_MASK_LAYERS) as Array<keyof typeof PATTERN_MASK_LAYERS>) {
        const masks = PATTERN_APPLICABLE_PARTS[pattern].includes(part) ? PATTERN_MASK_LAYERS[pattern] : [];
        const layers = ['fur_base', 'linework', ...masks];
        const absent = layers.map(layer => [part, variant, layer].join('__') + '.png').filter(file => !files.has(file));
        for (const file of absent) missing.add(file);
        matrix.push({ part, variant, pattern, masks, absent });
      }
    }
  }
  return { matrix, missing: [...missing].sort(), failures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = checkPatternCoverage(process.argv[2] ?? root);
  console.log(JSON.stringify(result, null, 2));
  if (result.missing.length || result.failures.length) process.exitCode = 1;
}
