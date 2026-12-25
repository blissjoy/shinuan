// #292 A-1｜側面組裝素材之純影像運算（仿射取樣、多邊形、羽化、形態學）。不讀寫檔案，同輸入必得同輸出。
//
// 「平面」（plane）＝Float32Array(1024×1024)，值域 0～1；「影像」＝非預乘 RGBA8（同 algorithms.mjs 之 RgbaImage）。
// 仿射矩陣為來源 → 目的：x' = a·x + c·y + e、y' = b·x + d·y + f，陣列順序 [a, b, c, d, e, f]。

export const SIZE = 1024;
const N = SIZE * SIZE;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** @typedef {[number, number, number, number, number, number]} Affine */

/** 先套 `first` 再套 `then`。 @param {Affine} then @param {Affine} first @returns {Affine} */
export function multiply(then, first) {
  const [a, b, c, d, e, f] = then;
  const [g, h, i, j, k, l] = first;
  return [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
}

/** @param {Affine} m @returns {Affine} */
export function invert([a, b, c, d, e, f]) {
  const det = a * d - b * c;
  if (det === 0) throw new Error('仿射矩陣不可逆');
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

/**
 * 來源錨點 (ax, ay) 放到 (x, y)，先縮放再順時針旋轉 rot 度。
 * @param {{ x: number, y: number, sx: number, sy?: number, rot?: number, ax?: number, ay?: number }} p
 * @returns {Affine}
 */
export function placement({ x, y, sx, sy = sx, rot = 0, ax = SIZE / 2, ay = SIZE / 2 }) {
  const t = (rot * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const m = /** @type {Affine} */ ([c * sx, s * sx, -s * sy, c * sy, 0, 0]);
  return [m[0], m[1], m[2], m[3], x - m[0] * ax - m[2] * ay, y - m[1] * ax - m[3] * ay];
}

/** 水平鏡射。 @type {Affine} */
export const MIRROR = [-1, 0, 0, 1, SIZE, 0];

/** 外框 a 對到外框 b（[x0, y0, x1, y1]，右下不含），可先水平鏡射。 @returns {Affine} */
export function boxToBox(a, b, mirror = false, dx = 0) {
  const sx = (b[2] - b[0]) / (a[2] - a[0]);
  const sy = (b[3] - b[1]) / (a[3] - a[1]);
  return mirror
    ? [-sx, 0, 0, sy, b[2] + a[0] * sx + dx, b[1] - a[1] * sy]
    : [sx, 0, 0, sy, b[0] - a[0] * sx + dx, b[1] - a[1] * sy];
}

/** 依多通道預乘平面取樣；每個目的像素取 n×n 個雙線性樣本平均（縮小時防鋸齒）。 */
function resample(planes, m, clip) {
  const inv = invert(m);
  const scale = Math.min(Math.hypot(m[0], m[1]), Math.hypot(m[2], m[3]));
  const n = Math.min(5, Math.max(1, Math.ceil(1 / scale)) + 1);
  const [cx0, cy0, cx1, cy1] = clip ?? [0, 0, SIZE, SIZE];
  const xs = [];
  const ys = [];
  for (const [x, y] of [[cx0, cy0], [cx1, cy0], [cx0, cy1], [cx1, cy1]]) {
    xs.push(m[0] * x + m[2] * y + m[4]);
    ys.push(m[1] * x + m[3] * y + m[5]);
  }
  const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 1);
  const x1 = Math.min(SIZE, Math.ceil(Math.max(...xs)) + 1);
  const y0 = Math.max(0, Math.floor(Math.min(...ys)) - 1);
  const y1 = Math.min(SIZE, Math.ceil(Math.max(...ys)) + 1);
  const out = planes.map(() => new Float32Array(N));
  const k = planes.length;
  const acc = new Float64Array(k);
  const w = 1 / (n * n);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      acc.fill(0);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const dx = x + (i + 0.5) / n;
          const dy = y + (j + 0.5) / n;
          const u = inv[0] * dx + inv[2] * dy + inv[4];
          const v = inv[1] * dx + inv[3] * dy + inv[5];
          if (u < cx0 || v < cy0 || u >= cx1 || v >= cy1) continue;
          const fu = Math.min(SIZE - 1, Math.max(0, u - 0.5));
          const fv = Math.min(SIZE - 1, Math.max(0, v - 0.5));
          const iu = Math.min(SIZE - 2, Math.floor(fu));
          const iv = Math.min(SIZE - 2, Math.floor(fv));
          const tu = fu - iu;
          const tv = fv - iv;
          const p = iv * SIZE + iu;
          for (let c = 0; c < k; c++) {
            const s = planes[c];
            acc[c] += (s[p] * (1 - tu) + s[p + 1] * tu) * (1 - tv) + (s[p + SIZE] * (1 - tu) + s[p + SIZE + 1] * tu) * tv;
          }
        }
      }
      const q = y * SIZE + x;
      for (let c = 0; c < k; c++) out[c][q] = acc[c] * w;
    }
  }
  return out;
}

/** @param {Float32Array} plane @param {Affine} m @param {number[]} [clip] 只取來源此範圍 */
export const warpPlane = (plane, m, clip) => resample([plane], m, clip)[0];

/** RGBA8 → 四個預乘平面 [r, g, b, a]。 */
export function toPlanes(img) {
  const out = [0, 1, 2, 3].map(() => new Float32Array(N));
  for (let p = 0; p < N; p++) {
    const a = img.data[p * 4 + 3] / 255;
    out[3][p] = a;
    for (let c = 0; c < 3; c++) out[c][p] = (img.data[p * 4 + c] / 255) * a;
  }
  return out;
}

/** 四個預乘平面 → RGBA8；全透明像素 RGB 歸零。 */
export function fromPlanes([r, g, b, a]) {
  const data = new Uint8Array(N * 4);
  for (let p = 0; p < N; p++) {
    const a8 = Math.round(clamp01(a[p]) * 255);
    if (a8 === 0) continue;
    data[p * 4] = Math.round(clamp01(r[p] / a[p]) * 255);
    data[p * 4 + 1] = Math.round(clamp01(g[p] / a[p]) * 255);
    data[p * 4 + 2] = Math.round(clamp01(b[p] / a[p]) * 255);
    data[p * 4 + 3] = a8;
  }
  return { width: SIZE, height: SIZE, data };
}

/** @param {Float32Array[]} layer @param {Affine} m */
export const warpLayer = (layer, m) => resample(layer, m);
export const emptyLayer = () => [0, 1, 2, 3].map(() => new Float32Array(N));

/** 上層疊到下層（預乘 over）。 */
export function over(top, bottom) {
  return top.map((t, c) => t.map((v, p) => v + bottom[c][p] * (1 - top[3][p])));
}
/** 圖層整體乘上平面。 */
export const maskLayer = (layer, plane) => layer.map((c) => mul(c, plane));

export const mul = (a, b) => a.map((v, p) => v * b[p]);
export const lighter = (a, b) => a.map((v, p) => Math.max(v, b[p]));
export const inverse = (a) => a.map((v) => 1 - v);
export const mix = (a, b, t) => a.map((v, p) => v + (b[p] - v) * t[p]);
export const threshold = (a, t) => a.map((v) => (v > t ? 1 : 0));

/** alpha 大於門檻（8-bit）之外框 [x0, y0, x1, y1]，右下不含。 */
export function bounds(plane, t8 = 40) {
  let x0 = SIZE;
  let y0 = SIZE;
  let x1 = 0;
  let y1 = 0;
  for (let p = 0; p < N; p++) {
    if (Math.round(plane[p] * 255) <= t8) continue;
    const x = p % SIZE;
    const y = (p - x) / SIZE;
    if (x < x0) x0 = x;
    if (x >= x1) x1 = x + 1;
    if (y < y0) y0 = y;
    if (y >= y1) y1 = y + 1;
  }
  if (x1 === 0) throw new Error('空平面沒有外框');
  return [x0, y0, x1, y1];
}

/** 高斯羽化（邊緣外視為延伸）。 */
export function blur(plane, sigma) {
  if (!sigma) return plane;
  const r = Math.ceil(sigma * 3);
  const kernel = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((s, v) => s + v, 0);
  let src = plane;
  for (const step of [1, SIZE]) {
    const out = new Float32Array(N);
    for (let p = 0; p < N; p++) {
      const pos = step === 1 ? p % SIZE : (p - (p % SIZE)) / SIZE;
      let v = 0;
      for (let i = -r; i <= r; i++) v += src[p + (Math.min(SIZE - 1, Math.max(0, pos + i)) - pos) * step] * kernel[i + r];
      out[p] = v / sum;
    }
    src = out;
  }
  return src;
}

/** 方形侵蝕（r > 0 時取最小值）／膨脹。 */
function extreme(plane, r, pick) {
  let src = plane;
  for (const step of [1, SIZE]) {
    const out = new Float32Array(N);
    for (let p = 0; p < N; p++) {
      const pos = step === 1 ? p % SIZE : (p - (p % SIZE)) / SIZE;
      let v = src[p];
      const lo = Math.max(-r, -pos);
      const hi = Math.min(r, SIZE - 1 - pos);
      for (let i = lo; i <= hi; i++) v = pick(v, src[p + i * step]);
      out[p] = v;
    }
    src = out;
  }
  return src;
}
export const erode = (plane, r) => extreme(plane, r, Math.min);
export const dilate = (plane, r) => extreme(plane, r, Math.max);

/** 多邊形（even-odd、4 條子掃描線、水平精確覆蓋率），再高斯羽化。 */
export function polygon(points, sigma = 0) {
  const out = new Float32Array(N);
  const SUB = 4;
  for (let y = 0; y < SIZE; y++) {
    for (let s = 0; s < SUB; s++) {
      const yy = y + (s + 0.5) / SUB;
      const xs = [];
      for (let i = 0; i < points.length; i++) {
        const [xa, ya] = points[i];
        const [xb, yb] = points[(i + 1) % points.length];
        if (ya <= yy !== yb <= yy) xs.push(xa + ((yy - ya) * (xb - xa)) / (yb - ya));
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const l = Math.max(0, xs[i]);
        const r = Math.min(SIZE, xs[i + 1]);
        for (let x = Math.floor(l); x < r; x++) out[y * SIZE + x] += Math.max(0, Math.min(r, x + 1) - Math.max(l, x)) / SUB;
      }
    }
  }
  return blur(out, sigma);
}

/** 由種子點取 4 連通區域（平面值為 0 者可通過）。 */
export function floodRegion(wall, x, y) {
  const out = new Float32Array(N);
  const stack = [y * SIZE + x];
  if (wall[stack[0]] !== 0) throw new Error('填色種子落在線條上');
  out[stack[0]] = 1;
  while (stack.length) {
    const p = /** @type {number} */ (stack.pop());
    const px = p % SIZE;
    for (const q of [px > 0 ? p - 1 : -1, px < SIZE - 1 ? p + 1 : -1, p - SIZE, p + SIZE]) {
      if (q >= 0 && q < N && wall[q] === 0 && out[q] === 0) {
        out[q] = 1;
        stack.push(q);
      }
    }
  }
  return out;
}

export const fromFunction = (fn) => {
  const out = new Float32Array(N);
  for (let p = 0; p < N; p++) out[p] = clamp01(fn(p % SIZE, Math.floor(p / SIZE)));
  return out;
};
