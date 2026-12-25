#!/usr/bin/env node
// #371｜無耳標準圓頭入庫：白底 RGB 原檔 → 去背、去頭外雜點、校準毛色亮度後的正式母片。
// 用法（Repo 根目錄）：node scripts/art-pipeline/import-side-earless.mjs <batch 目錄> [--verify]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cloneImage, distanceTransform, filledSilhouette, FUR_L_MAX, processWhiteFur, processWhiteLine } from './algorithms.mjs';
import { encodePng, readImageFile, sha256 } from './image-io.mjs';

const NAME = 'side_head__normal_earless';
const TARGET = 'assets/cats/side_walk';
/** 原檔雜湊鎖定，避免拿錯檔。 */
const RAW_SHA = JSON.parse(readFileSync(new URL('./side-rig/earless-raw.json', import.meta.url), 'utf8'));
const SEED = { x: 560, y: 520 };

const batch = process.argv[2];
const verify = process.argv.includes('--verify');
if (!batch || batch.startsWith('--')) throw new Error('請指定 batch 目錄');
const read = (layer) => {
  const r = readImageFile(join(batch, `${NAME}__${layer}.png`));
  if (r.sha256 !== RAW_SHA[layer]) throw new Error(`${layer} 原檔雜湊不符：${r.sha256}`);
  return r.image;
};

const line = processWhiteLine(read('linework'));
const fur = processWhiteFur(read('fur_base'), { toneCurve: 'fur_base' });
const { width: w, height: h } = fur;

// 頭的實心剪影（毛底與線稿聯集），只留與種子點相連的一塊
const both = cloneImage(fur);
for (let i = 3; i < both.data.length; i += 4) both.data[i] = Math.max(fur.data[i], line.data[i]);
const solid = filledSilhouette(both);
const head = new Uint8Array(w * h);
const stack = [SEED.y * w + SEED.x];
if (!solid[stack[0]]) throw new Error('種子點不在頭內');
head[stack[0]] = 1;
while (stack.length) {
  const p = /** @type {number} */ (stack.pop());
  for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < head.length && solid[q] && !head[q]) { head[q] = 1; stack.push(q); }
}
const outside = distanceTransform(head.map((v) => (v ? 0 : 1)), w, h);
const inside = distanceTransform(head, w, h);
for (let p = 0; p < head.length; p++) {
  const i = p * 4;
  if (!head[p]) fur.data.fill(0, i, i + 4);
  else {
    if (fur.data[i + 3] === 0) fur.data.fill(FUR_L_MAX, i, i + 3); // 頭內接近白色而被當成背景的毛
    fur.data[i + 3] = Math.round(255 * Math.min(1, outside[p] / 2));
  }
  if (inside[p] > 5) line.data.fill(0, i, i + 4); // 頭外雜點（保留外緣 5px 內的毛尖）
}

for (const [layer, img] of Object.entries({ fur_base: fur, linework: line })) {
  const file = join(TARGET, `${NAME}__${layer}.png`);
  const bytes = encodePng(img);
  if (!verify) writeFileSync(file, bytes);
  else if (!readFileSync(file).equals(bytes)) throw new Error(`重算結果與現檔不同：${file}`);
  process.stdout.write(`${verify ? '相符' : '寫入'} ${file} ${bytes.length} ${sha256(bytes)}\n`);
}
