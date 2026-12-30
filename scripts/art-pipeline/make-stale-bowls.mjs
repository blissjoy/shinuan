// 由既有碗圖產生不新鮮的內容疊圖（PRD §8.D 貓碗）：只改飼料與水，碗本身透明不畫。
// 用法：node scripts/art-pipeline/make-stale-bowls.mjs（可重跑，輸出固定）
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readImageFile, writePngFile } from './image-io.mjs';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets/scene/furniture');

/** 飼料堆外框（512×320 碗圖座標）；框內再以顏色排除米白內壁。 */
const KIBBLE = {
  half: [[120, 140], [128, 120], [156, 100], [198, 88], [256, 83], [314, 88], [356, 101], [384, 120], [392, 142],
    [368, 156], [330, 169], [256, 176], [180, 169], [142, 156]],
  full: [[99, 118], [109, 93], [127, 82], [132, 71], [150, 57], [170, 55], [175, 42], [195, 36], [200, 28], [220, 20], [245, 15],
    [270, 9], [286, 21], [307, 27], [322, 33], [331, 46], [345, 53], [363, 56], [373, 71], [389, 73], [393, 88], [408, 92],
    [414, 113], [408, 136], [385, 153], [345, 171], [295, 179], [245, 181], [195, 176], [151, 161], [117, 141]],
};
/** 水面外框（512×320 碗圖座標）：遠端水線與近端碗內緣圍成。 */
const WATER = {
  half: [[111, 137], [123, 118], [153, 97], [197, 85], [257, 79], [313, 85], [357, 98], [387, 118], [402, 135],
    [380, 153], [330, 170], [280, 177], [230, 175], [180, 168], [147, 157]],
  full: [[103, 127], [106, 115], [123, 97], [160, 75], [207, 64], [267, 61], [330, 70], [373, 85], [405, 104], [415, 125],
    [383, 145], [347, 160], [297, 173], [247, 177], [207, 174], [163, 163], [130, 147]],
};

const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

function inPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 方形視窗取最小（侵蝕）或最大（膨脹）。 */
function morph(mask, width, height, radius, pick) {
  const out = new Float64Array(mask.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let v = mask[y * width + x];
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const yy = Math.min(height - 1, Math.max(0, y + dy));
          const xx = Math.min(width - 1, Math.max(0, x + dx));
          v = pick(v, mask[yy * width + xx]);
        }
      }
      out[y * width + x] = v;
    }
  }
  return out;
}

/** 遮罩邊緣柔化：兩次 3×3 平均。 */
function soften(mask, width, height) {
  let cur = mask;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float64Array(cur.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += cur[Math.min(height - 1, Math.max(0, y + dy)) * width + Math.min(width - 1, Math.max(0, x + dx))];
          }
        }
        out[y * width + x] = sum / 9;
      }
    }
    cur = out;
  }
  return cur;
}

function kibbleMask({ width, height, data }, level) {
  const mask = new Float64Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const [r, g, b, a] = data.subarray(i, i + 4);
      const l = luma(r, g, b);
      if (a > 200 && (r - b > 38 || l < 120) && l < 172 && inPolygon(x + 0.5, y + 0.5, KIBBLE[level])) mask[y * width + x] = 1;
    }
  }
  const opened = morph(morph(mask, width, height, 1, Math.min), width, height, 1, Math.max);
  // 閉運算補掉飼料顆粒間的亮點
  return morph(morph(opened, width, height, 4, Math.max), width, height, 3, Math.min);
}

function waterMask({ width, height }, level) {
  const mask = new Float64Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (inPolygon(x + 0.5, y + 0.5, WATER[level])) mask[y * width + x] = 1;
    }
  }
  return mask;
}

const clamp = (v) => Math.min(255, Math.max(0, Math.round(v)));

/** 飼料：往灰階混 `factor`；灰階為亮度乘 `mul` 加 `add`，藍色略低。 */
const food = (factor, mul, add) => (r, g, b) => {
  const gray = Math.min(255, add + luma(r, g, b) * mul);
  return [r + (gray - r) * factor, g + (gray - g) * factor, b + (gray - 5 - b) * factor].map(clamp);
};
/** 水：灰黑為固定明度曲線；微灰為原色與灰黑混合。 */
const darkWater = (r, g, b) => {
  const gray = Math.floor(38 + luma(r, g, b) * 0.32);
  return [gray, gray, gray - 4];
};
const dullWater = (r, g, b) => darkWater(r, g, b).map((v, i) => clamp([r, g, b][i] * 0.55 + v * 0.45));

const TONES = {
  food: { dull: food(0.6, 0.85, 8), spoiled: food(1, 0.55, 6) },
  water: { dull: dullWater, spoiled: darkWater },
};
const MASKS = { food: kibbleMask, water: waterMask };

for (const kind of ['food', 'water']) {
  for (const level of ['half', 'full']) {
    const { image: base } = readImageFile(path.join(DIR, `furn_${kind}_bowl__${level}.png`));
    const mask = soften(MASKS[kind](base, level), base.width, base.height);
    for (const [name, tone] of Object.entries(TONES[kind])) {
      const data = new Uint8Array(base.data.length);
      for (let p = 0; p < mask.length; p++) {
        const i = p * 4;
        const alpha = clamp(mask[p] * base.data[i + 3]);
        if (alpha === 0) continue;
        data.set([...tone(base.data[i], base.data[i + 1], base.data[i + 2]), alpha], i);
      }
      const file = `furn_${kind}_bowl__${level}_${name}.png`;
      writePngFile(path.join(DIR, file), { width: base.width, height: base.height, data });
      console.log(file);
    }
  }
}
