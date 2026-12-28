// #259 / #275. Run from repo root with the Dropbox batches directory as argument.
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createImage, contentBBox, processBlackMask, removeIsolatedLowAlpha } from './algorithms.mjs';
import { readImageFile, encodePng, sha256 } from './image-io.mjs';
import { extendTabbyLegStripes, TABBY_LEG_STRIPES } from './extend-tabby-leg-stripes.mjs';

const size = 1024;
const root = 'assets/cats';
const target = root + '/pattern_masks';
const verify = process.argv.includes('--verify');
const batches = process.argv[2];
if (!batches) throw new Error('Pass the batches directory');
const limbs = ['bicolor_tuxedo', 'colorpoint', 'tabby_mackerel'];
const patches = ['calico_patch_a', 'calico_patch_b', 'colorpoint'];
const catalog = [
  [11, ['arm_L', 'arm_R'], ['short_legs', 'standard'], limbs],
  [12, ['ear_L', 'ear_R'], ['folded_tip', 'pointed_medium', 'small_round', 'tufted_large'], patches],
  [13, ['leg_L', 'leg_R'], ['short_legs', 'standard'], limbs],
  [14, ['tail'], ['fluffy_plume', 'kinked_kirin', 'long_straight', 'short_bobtail'], [...patches, 'starry_rare', 'tabby_mackerel']],
];

// Average each aligned 2x2 block before applying the shared black/white points.
function downsample({ width, height, data }) {
  if (width !== 2 * size || height !== width) throw new Error('Expected a 2048-square source');
  const out = createImage(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = 8 * (y * width + x);
      for (let c = 0; c < 4; c++) {
        const j = i + c;
        const k = j + width * 4;
        out.data[4 * (y * size + x) + c] = Math.round((data[j] + data[j + 4] + data[k] + data[k + 4]) / 4);
      }
    }
  }
  return out;
}

// For small round ears keep 12 transparent pixels even at the feathered edges.
// A square dilation is conservative at diagonals. Fade B in over the next 3 px.
function exclusion(a, gap) {
  const weights = new Uint8Array(size * size);
  weights.fill(255);
  for (let p = 0; p < weights.length; p++) {
    if (!a.data[p * 4 + 3]) continue;
    const x = p % size;
    const y = Math.floor(p / size);
    const r = gap + 2;
    for (let dy = Math.max(-r, -y); dy <= Math.min(r, size - 1 - y); dy++) {
      for (let dx = Math.max(-r, -x); dx <= Math.min(r, size - 1 - x); dx++) {
        const q = p + dy * size + dx;
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        weights[q] = Math.min(weights[q], Math.max(0, distance - gap) * 85);
      }
    }
  }
  return weights;
}

const outputs = new Map();
const files = [];
for (const [batch, parts, variants, patterns] of catalog) {
  for (const partId of parts) for (const variantId of variants) {
    const prefix = partId + '__' + variantId + '__';
    const refs = ['exotic_flat_face', 'shared_variants'].map(dir =>
      root + '/' + dir + '/' + prefix + 'fur_base.png').filter(path => existsSync(path));
    if (refs.length !== 1) throw new Error(prefix);
    const base = readImageFile(refs[0]);
    if (base.image.width !== size || base.image.height !== size) throw new Error(refs[0]);
    let patchA;
    for (const pattern of patterns) {
      const layer = 'mask_' + pattern;
      const file = prefix + layer + '.png';
      const source = 'batch-' + batch + '/' + file;
      const raw = readImageFile(join(batches, source));
      let mask = processBlackMask(downsample(raw.image));
      const gap = variantId === 'small_round' ? 12 : 0;
      const weights = pattern === 'calico_patch_b' ? exclusion(patchA, gap) : null;
      for (let i = 3; i < mask.data.length; i += 4) {
        const alpha = Math.min(mask.data[i], base.image.data[i]);
        mask.data[i] = weights ? Math.round(alpha * weights[i >> 2] / 255) : alpha;
        if (!mask.data[i]) mask.data.fill(0, i - 3, i);
      }
      removeIsolatedLowAlpha(mask, 48, 24);
      // #265：虎斑後腿往上補兩條紋。
      const stripes = pattern === 'tabby_mackerel' && partId.startsWith('leg_') ? TABBY_LEG_STRIPES[variantId] : null;
      if (stripes) mask = extendTabbyLegStripes(mask, base.image, stripes);
      if (!contentBBox(mask, 128)) throw new Error('Empty mask: ' + file);
      if (pattern === 'calico_patch_a') patchA = mask;
      const bytes = encodePng(mask);
      outputs.set(file, bytes);
      files.push({ file, partId, variantId, layer, source, sourceFormat: raw.format, sourceSha256: raw.sha256,
        referenceFurBase: refs[0], referenceSha256: base.sha256, width: size, height: size, bitDepth: 8,
        colorType: 6, bytes: bytes.length, sha256: sha256(bytes), contentBBox: contentBBox(mask),
        ...(stripes ? { extendStripes: stripes } : {}) });
    }
  }
}
if (outputs.size !== 68) throw new Error('Incomplete batch');
const manifest = { schemaVersion: 2, task: 'SHINUAN-ART-02', pipelineVersion: 'shinuan-art-intake/v1',
  mode: 'black_mask', filesCount: files.length, files };
if (verify) {
  const saved = JSON.parse(readFileSync(join(target, 'manifest.json'), 'utf8'));
  if (JSON.stringify(saved) !== JSON.stringify(manifest)) throw new Error('Rebuilt manifest differs');
  for (const [file, bytes] of outputs) {
    if (!bytes.equals(readFileSync(join(target, file)))) throw new Error(file);
  }
  console.log('Verified', files.length, 'masks');
} else {
  mkdirSync(target, { recursive: true });
  for (const [file, bytes] of outputs) writeFileSync(join(target, file), bytes);
  writeFileSync(join(target, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Imported', files.length, 'masks');
}
