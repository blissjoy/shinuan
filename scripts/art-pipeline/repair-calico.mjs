import { separateCalico } from './calico-alpha.mjs';
// #259. Run from repo root. Default verifies derived outputs against the R2 input commit.
// --write accepts R2 inputs or the merged #274 derivatives. No Dropbox raw files are read or written.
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
  const calico = file.endsWith('__mask_calico_patch_a.png');
  // D04 also applies to the four non-calico masks on the original exotic masters.
  const single = /^(head__flat_face|body_torso__chubby)__mask_(tabby_mackerel|bicolor_tuxedo)\.png$/.test(file);
  if (!calico && !single) continue;
  const prefix = file.split('__mask_')[0];
  const base = load(prefix + '__fur_base.png');
  if (sha256(readFileSync(base.path)) !== base.input) throw new Error(base.path);
  const group = [load(file)];
  if (calico) group.push(load(prefix + '__mask_calico_patch_b.png'));
  const pixels = group.map(layer => Uint8Array.from(layer.image.data));
  if (calico) {
    separateCalico(group[0].image, group[1].image, base.image);
  } else {
    const data = group[0].image.data;
    for (let i = 3; i < data.length; i += 4) {
      data[i] = Math.min(data[i], base.image.data[i]);
    }
  }
  for (const [index, layer] of group.entries()) {
    for (let i = 3; i < base.image.data.length; i += 4) {
      if (pixels[index][i] !== layer.image.data[i]) layer.changed++;
    }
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
  const current = readFileSync(path);
  if (current.equals(bytes)) continue;
  if (write && (current.equals(original(path)) || current.equals(execFileSync('git',
    ['show', 'e7642ebeb17b584d8716ae8f831bcdbc862dd63f:' + path])))) continue;
  throw new Error('Unexpected file: ' + path);
}
if (write) for (const [path, bytes] of outputs) {
  if (!readFileSync(path).equals(bytes)) writeFileSync(path, bytes);
}
console.log(reports.join('\n'));
