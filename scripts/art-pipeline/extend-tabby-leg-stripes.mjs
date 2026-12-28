// #265（PO 裁定 D-265-02）：虎斑後腿遮罩只有下段條紋，把最上面那一段沿腿形往上複製兩條。
// 由 import-pattern-masks.mjs 在黑底遮罩後製之後套用；本模組為純函式、不讀寫檔案。
import { createImage } from './algorithms.mjs';

// cutRow：此列以上的既有條紋作為複製來源；offsets：往上平移的列數。兩者依毛底形狀逐體型設定。
export const TABBY_LEG_STRIPES = {
  standard: { cutRow: 610, offsets: [125, 245] },
  short_legs: { cutRow: 604, offsets: [110, 215] },
};
const EDGE_ALPHA = 100; // 毛底每列左右緣的判定門檻
const SOLID_ALPHA = 200; // 取條紋顏色的門檻

// 與核准預覽（numpy）一致的四捨六入五成雙。
const roundHalfEven = (v) => {
  const f = Math.floor(v);
  const d = v - f;
  return d > 0.5 || (d === 0.5 && f % 2 !== 0) ? f + 1 : f;
};

/** 回傳新影像；原遮罩與毛底不被修改。新像素的 alpha 不超過同位置毛底 alpha。 */
export function extendTabbyLegStripes(mask, furBase, { cutRow, offsets }) {
  const { width, height } = mask;
  if (furBase.width !== width || furBase.height !== height) throw new Error('Mask and fur base size differ');
  const out = createImage(width, height);
  out.data.set(mask.data);

  const edges = Array.from({ length: height }, (_, y) => {
    let left = -1;
    let right = -1;
    for (let x = 0; x < width; x++) {
      if (furBase.data[4 * (y * width + x) + 3] <= EDGE_ALPHA) continue;
      if (left < 0) left = x;
      right = x;
    }
    return left < 0 ? null : [left, right];
  });

  const sum = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < mask.data.length; i += 4) {
    if (mask.data[i + 3] <= SOLID_ALPHA) continue;
    for (let c = 0; c < 3; c++) sum[c] += mask.data[i + c];
    count++;
  }
  if (!count) throw new Error('Tabby leg mask has no solid stripe');
  const color = sum.map((v) => roundHalfEven(v / count));

  for (const offset of offsets) {
    for (let y = 0; y < height - offset; y++) {
      const to = edges[y];
      const from = edges[y + offset];
      if (!to || !from || y + offset >= cutRow) continue;
      // 依兩列毛底寬度比例對應，讓條紋貼合腿形。
      const span = Math.max(to[1] - to[0], 1);
      for (let x = to[0]; x <= to[1]; x++) {
        const sx = roundHalfEven(from[0] + ((x - to[0]) / span) * (from[1] - from[0]));
        const i = 4 * (y * width + x);
        const alpha = Math.min(mask.data[4 * ((y + offset) * width + sx) + 3], furBase.data[i + 3]);
        // 原有條紋（含反鋸齒邊緣）一律不動，只填原本透明的像素。
        if (mask.data[i + 3] || alpha <= out.data[i + 3]) continue;
        out.data.set(color, i);
        out.data[i + 3] = alpha;
      }
    }
  }
  return out;
}
