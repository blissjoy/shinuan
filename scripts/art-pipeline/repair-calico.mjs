import { separateCalico } from './calico-alpha.mjs';
// #259. Run from repo root. Default verifies derived outputs against the R2 input commit.
// --write only accepts unmodified R2 inputs. No Dropbox raw files are read or written.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { computeStats, contentBBox } from './algorithms.mjs';
import { decodeImage, encodePng, sha256 } from './image-io.mjs';

const source = 'c167eb9d817c12d55e53a632df878ddee8fdfa45';
const write = process.argv.includes('--write');
const original = path => execFileSync('git', ['show', source + ':' + path], { maxBuffer: 8 << 20 });
const layers = new Map();
const outputs = new Map();
const reports = ['file,input_sha256,base_sha256,output_sha256,changed_pixels'];
const manifests = new Map();
for (const dir of ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks']) {
  const root = 'assets/cats/' + dir + '/';
  const manifest = JSON.parse(original(root + 'manifest.json'));
  manifests.set(root, manifest);
  for (const entry of manifest.assets ?? manifest.files) {
    if (layers.has(entry.file)) throw new Error(entry.file);
    layers.set(entry.file, { entry, path: root + entry.file });
  }
}
function load(file) {
  const { entry, path } = layers.get(file);
  const bytes = original(path);
  if (sha256(bytes) !== entry.sha256) throw new Error(path);
  const image = decodeImage(bytes);
  if (image.width !== 1024 || image.height !== 1024) throw new Error(path);
  return { entry, path, image, input: entry.sha256, changed: 0 };
}
for (const file of layers.keys()) {
  if (!file.endsWith('__mask_calico_patch_a.png')) continue;
  const prefix = file.split('__mask_')[0];
  const a = load(file);
  const b = load(prefix + '__mask_calico_patch_b.png');
  const base = load(prefix + '__fur_base.png');
  if (sha256(readFileSync(base.path)) !== base.input) throw new Error(base.path);
  const pixels = [a, b].map(layer => layer.image.data.slice());
  separateCalico(a.image, b.image, base.image);
  for (const [index, layer] of [a, b].entries()) {
    for (let i = 3; i < base.image.data.length; i += 4) {
      if (pixels[index][i] !== layer.image.data[i]) layer.changed++;
    }
  }
  for (const layer of [a, b]) {
    const { entry, path, image, input, changed } = layer;
    if (changed) {
      if (!contentBBox(image, 128)) throw new Error('Empty patch: ' + path);
      const bytes = encodePng(image);
      outputs.set(path, bytes);
      entry.sha256 = sha256(bytes);
      entry.bytes = bytes.length;
      if (entry.contentBBox) entry.contentBBox = contentBBox(image);
      if (entry.stats) entry.stats = computeStats(image);
    }
    reports.push([path, input, base.input, entry.sha256, changed].join(','));
  }
}
for (const [root, manifest] of manifests) {
  outputs.set(root + 'manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
}
for (const [path, bytes] of outputs) {
  if (!readFileSync(path).equals(write ? original(path) : bytes)) throw new Error('Unexpected file: ' + path);
}
if (write) for (const [path, bytes] of outputs) writeFileSync(path, bytes);
console.log(reports.join('\n'));
