// SHINUAN-B1-01｜無損後製核心演算法（純函式、無 I/O、確定性）。
//
// 對應 PHASE-B-2D-ART-PIPELINE-SPEC §6 三步 SOP 與 task-package §3.2：
//   1. white_fur  ：外圍 Flood-Fill 柔邊去背（6px 羽化）→ 強制 S=0 → 前景亮度校準至 L∈[148,240]
//                   （`fur_base` 採百分位數錨定分段映射 FUR_TONE_ANCHORS；其餘灰階底圖維持線性）。
//   2. white_line ：Color-to-Alpha（白轉透明）＋反預乘還原筆觸色（#3A281E、#E8A6A0 等）。
//   3. green_key  ：HSV 色度去綠幕 ＋ 反混色 ＋ Despill（殘綠像素 = 0）。
//   4. black_mask ：亮度 → 純白 #FFFFFF ＋ Alpha。
//   另含中線／四宮格切分、品質統計與輪廓對齊（< 1%）量測，以及 §6 步驟 2（SHINUAN-B1-01b）
//   之 fur_base 亮度分佈量測與 linework 墨色核心色準量測。
//
// 影像格式：{ width, height, data: Uint8Array(RGBA, 非預乘) }。

/** fur_base 亮度安全區間（8-bit，對應 L = 0.58 ~ 0.94）。 */
export const FUR_L_MIN = 148;
export const FUR_L_MAX = 240;

/** white_fur：外圍背景判定門檻（三通道最小值 ≥ 此值且色度 ≤ BG_MAX_CHROMA 視為白底）。 */
export const WHITE_BG_MIN = 246;
export const WHITE_BG_MAX_CHROMA = 12;
/** white_fur：邊緣羽化寬度（px，規格 5～8px）。 */
export const FUR_FEATHER_PX = 6;

/** white_line：白點（JPEG 雜訊地板），通道最小值 ≥ 此值即完全透明。 */
export const LINE_WHITE_POINT = 250;

/** black_mask：黑點／白點（亮度線性映射至 Alpha）。 */
export const MASK_BLACK_POINT = 10;
export const MASK_WHITE_POINT = 245;

/** 輪廓對齊：前景 Alpha 門檻（0.25）、閉運算半徑（px，彌合手繪線稿微小斷口）與合格上限（畫布邊長的 1%）。 */
export const ALIGN_ALPHA_THRESHOLD = 64;
export const ALIGN_CLOSE_RADIUS = 3;
export const ALIGN_MAX_ERROR = 0.01;

/**
 * 關節開放件雙指標（PO 決議第 12 條）：線稿實質像素（Alpha ≥ ALIGN_ALPHA_THRESHOLD）至少 99%
 * 須落於毛底實心剪影外擴 ≤ 5px 容差帶內。
 */
export const ALIGN_OPEN_CONTAINMENT_MIN = 0.99;
export const ALIGN_OPEN_DILATE_PX = 5;

/** 外框四邊名稱（`openSides` 合法值）。 */
export const ALIGN_SIDES = Object.freeze(['left', 'top', 'right', 'bottom']);

/**
 * fur_base 亮度分佈校準（PHASE-B-2D-ART-PIPELINE-SPEC §6 步驟 2；SHINUAN-B1-01b）：
 * 以前景內部參考像素（距外圍背景 ≥ FUR_TONE_REF_DIST_PX）之原始亮度百分位數為錨點，分段線性映射至下列 8-bit 目標值；
 * 兩端錨點固定為前景實際最小／最大亮度 → FUR_L_MIN／FUR_L_MAX。
 *   p5  → 171（0.671；TC-B1-02B `L_fur p5 ∈ [0.62, 0.72]` 中段）
 *   p40 → 220（0.863；與 p78 → 225 構成中間調平台：量測集合（另排除線稿像素、512 再經 2×2 面積降採樣）之中位數
 *         只要落於參考集合 p40～p78 之間即映射至 L8 220～224，即 `L_fur p50 ∈ [0.86, 0.88]`，純白輸出 luma ≥ 0.947）
 *   p78 → 225（`L_fur8 ≥ 225` 即 `L_fur ≥ 0.88`；面積比約 22% ＋ 同亮度並列，落於 15%～35%）
 * 單調遞增，保留臉頰／下巴陰影與毛流明暗順序（p5～p40 區段對比較線性映射更高），僅重新分配亮度分佈。
 */
export const FUR_TONE_ANCHORS = Object.freeze([
  Object.freeze({ q: 0.05, l8: 171 }),
  Object.freeze({ q: 0.4, l8: 220 }),
  Object.freeze({ q: 0.78, l8: 225 }),
]);
/** fur_base 亮度百分位數參考集合：距外圍背景 ≥ 此距離（px）之前景像素（排除羽化帶與緊鄰羽化帶之內緣）。 */
export const FUR_TONE_REF_DIST_PX = 2 * FUR_FEATHER_PX;

/**
 * TC-B1-02B／§6 步驟 2 fur_base 亮度分佈門檻（2026-12-03 PO 裁決 D2 定案；8-bit 判準 `L_fur ≥ 0.88` ↔ `L_fur8 ≥ 225`）。
 */
export const FUR_TONE_TARGET = Object.freeze({
  minSamples: 1000,
  p50Min: 0.86,
  p50Max: 0.88,
  highlightL8: 225,
  highlightRatioMin: 0.15,
  highlightRatioMax: 0.35,
  p5Min: 0.62,
  p5Max: 0.72,
});

/** linework 墨色核心色準（§6 步驟 2；2026-12-03 PO 裁決 D2 定案）：目標暖深棕 #3A281E。 */
export const LINE_INK_REF_RGB = Object.freeze([0x3a, 0x28, 0x1e]);
/** 墨色核心取樣：`a_line8 === 255 ∧ luma8 <= LINE_CORE_LUMA_MAX`。 */
export const LINE_CORE_LUMA_MAX = 0.25;
/** 每件待驗零件最低有效樣本數；不足判 INCONCLUSIVE。 */
export const LINE_CORE_MIN_SAMPLES = 20;
export const LINE_CORE_DELTA_P50_MAX = 10;
export const LINE_CORE_DELTA_P95_MAX = 25;
export const LINE_CORE_WARM_RATIO_MIN = 0.95;

/**
 * @typedef {{ width: number, height: number, data: Uint8Array }} RgbaImage
 */

/**
 * @param {number} width
 * @param {number} height
 * @returns {RgbaImage}
 */
export function createImage(width, height) {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

/** @param {RgbaImage} img @returns {RgbaImage} */
export function cloneImage(img) {
  return { width: img.width, height: img.height, data: new Uint8Array(img.data) };
}

/** @param {number} v */
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/** @param {number} v */
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Rec.601 亮度（0..255，浮點）。
 * @param {number} r @param {number} g @param {number} b
 */
export function luma(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

// ---------------------------------------------------------------------------
// 1. white_fur
// ---------------------------------------------------------------------------

/**
 * 自畫布四邊進行 4 連通 Flood-Fill，回傳外圍背景遮罩（1 = 背景）。
 * @param {RgbaImage} img
 * @param {(i: number) => boolean} isBg 像素索引（非位元組索引）是否可視為背景
 * @returns {Uint8Array}
 */
export function floodFillFromBorder(img, isBg) {
  const { width: w, height: h } = img;
  const bg = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let sp = 0;
  const push = (/** @type {number} */ p) => {
    if (!bg[p] && isBg(p)) {
      bg[p] = 1;
      stack[sp++] = p;
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (sp > 0) {
    const p = stack[--sp];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (y > 0) push(p - w);
    if (y < h - 1) push(p + w);
  }
  return bg;
}

/**
 * 兩趟 Chamfer（3-4）距離轉換：回傳每個像素到最近「來源像素」的近似歐氏距離（px）。
 * @param {Uint8Array} source 1 = 來源
 * @param {number} w @param {number} h
 * @returns {Float32Array}
 */
export function distanceTransform(source, w, h) {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = source[i] ? 0 : INF;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      let v = d[p];
      if (x > 0) v = Math.min(v, d[p - 1] + 3);
      if (y > 0) {
        v = Math.min(v, d[p - w] + 3);
        if (x > 0) v = Math.min(v, d[p - w - 1] + 4);
        if (x < w - 1) v = Math.min(v, d[p - w + 1] + 4);
      }
      d[p] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const p = y * w + x;
      let v = d[p];
      if (x < w - 1) v = Math.min(v, d[p + 1] + 3);
      if (y < h - 1) {
        v = Math.min(v, d[p + w] + 3);
        if (x < w - 1) v = Math.min(v, d[p + w + 1] + 4);
        if (x > 0) v = Math.min(v, d[p + w - 1] + 4);
      }
      d[p] = v;
    }
  }
  for (let i = 0; i < d.length; i++) d[i] = d[i] / 3;
  return d;
}

/**
 * 共用固定索引百分位數（§6 步驟 2 共用計算方法）：升冪排序後取 `idx = clamp(round(q * (N - 1)), 0, N - 1)`。
 * @param {number} n 樣本數（> 0）
 * @param {number} q 分位（0..1）
 * @returns {number}
 */
export function percentileIndex(n, q) {
  return Math.min(n - 1, Math.max(0, Math.round(q * (n - 1))));
}

/**
 * @param {ArrayLike<number>} sorted 已升冪排序之樣本
 * @param {number} q
 * @returns {number} 樣本為空時回傳 NaN
 */
export function percentileSorted(sorted, q) {
  if (sorted.length === 0) return Number.NaN;
  return sorted[percentileIndex(sorted.length, q)];
}

/**
 * gamma-encoded sRGB luma（Rec.709 係數，0..1），以非預乘 8-bit RGB 計算。
 * @param {number} r @param {number} g @param {number} b
 */
export function srgbLuma8(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * 單調分段線性求值；節點 x 須非遞減（相等節點取右側值）。
 * @param {number[]} xs @param {number[]} ys @param {number} x
 */
function piecewiseLinear(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  for (let k = 0; k < xs.length - 1; k++) {
    if (x <= xs[k + 1]) {
      const span = xs[k + 1] - xs[k];
      return span > 0 ? ys[k] + ((x - xs[k]) / span) * (ys[k + 1] - ys[k]) : ys[k + 1];
    }
  }
  return ys[ys.length - 1];
}

/**
 * 白底灰階毛底去背 ＋ S=0 ＋ L∈[148,240] 校準。
 * - 外圍白底（自四邊 Flood-Fill 可達、通道最小值 ≥ WHITE_BG_MIN）→ Alpha 0；
 *   內部淺灰毛（即使接近白色，只要不與外圍白底連通）一律保留不誤刪。
 * - 距背景 FUR_FEATHER_PX 內之邊緣帶：Alpha = max(距離羽化, 色調羽化)，保留細碎毛絲半透明。
 * - 前景 RGB 強制 r=g=b=亮度：
 *   - `toneCurve: 'linear'`（預設；eye_iris／nose／paw_pad 等灰階 base 與 ANCHOR_01）：前景實際最小／最大亮度線性映射至 [148,240]。
 *   - `toneCurve: 'fur_base'`（帶毛零件 `*_fur_base`）：最小／最大亮度仍映射至 148／240，中間以參考像素
 *     （距背景 ≥ FUR_TONE_REF_DIST_PX；不足時退回全前景）之 FUR_TONE_ANCHORS 百分位數分段線性映射。
 * @param {RgbaImage} img
 * @param {{ toneCurve?: 'linear' | 'fur_base' }} [opts]
 * @returns {RgbaImage}
 */
export function processWhiteFur(img, opts = {}) {
  const { width: w, height: h, data: src } = img;
  const n = w * h;
  const bg = floodFillFromBorder(img, (p) => {
    const i = p * 4;
    const r = src[i], g = src[i + 1], b = src[i + 2];
    const mn = Math.min(r, g, b);
    return mn >= WHITE_BG_MIN && Math.max(r, g, b) - mn <= WHITE_BG_MAX_CHROMA;
  });
  const dist = distanceTransform(bg, w, h);
  const out = createImage(w, h);
  const o = out.data;
  const lum = new Float32Array(n);
  let lo = Infinity;
  let hi = -Infinity;
  for (let p = 0; p < n; p++) {
    if (bg[p]) continue;
    const i = p * 4;
    const L = luma(src[i], src[i + 1], src[i + 2]);
    let a = 1;
    if (dist[p] < FUR_FEATHER_PX) {
      const aDist = dist[p] / FUR_FEATHER_PX;
      const aTone = clamp01((255 - L) / (255 - 200));
      a = Math.max(aDist, aTone);
    }
    const a8 = clamp255(a * 255);
    if (a8 === 0) continue;
    o[i + 3] = a8;
    lum[p] = L;
    if (L < lo) lo = L;
    if (L > hi) hi = L;
  }
  const span = hi - lo;
  /** @type {((L: number) => number) | null} */
  let curve = null;
  if (opts.toneCurve === 'fur_base' && span > 0) {
    const collect = (/** @type {number} */ minDist) => {
      let count = 0;
      for (let p = 0; p < n; p++) if (o[p * 4 + 3] !== 0 && dist[p] >= minDist) count++;
      const ref = new Float64Array(count);
      let k = 0;
      for (let p = 0; p < n; p++) if (o[p * 4 + 3] !== 0 && dist[p] >= minDist) ref[k++] = lum[p];
      return ref.sort();
    };
    let ref = collect(FUR_TONE_REF_DIST_PX);
    if (ref.length === 0) ref = collect(0);
    const xs = [lo];
    const ys = [FUR_L_MIN];
    for (const { q, l8 } of FUR_TONE_ANCHORS) {
      xs.push(Math.min(hi, Math.max(xs[xs.length - 1], percentileSorted(ref, q))));
      ys.push(l8);
    }
    xs.push(hi);
    ys.push(FUR_L_MAX);
    curve = (L) => piecewiseLinear(xs, ys, L);
  }
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    if (o[i + 3] === 0) continue;
    const t = span > 0 ? (lum[p] - lo) / span : 1;
    const mapped = curve ? curve(lum[p]) : FUR_L_MIN + t * (FUR_L_MAX - FUR_L_MIN);
    const v = Math.min(FUR_L_MAX, Math.max(FUR_L_MIN, clamp255(mapped)));
    o[i] = v;
    o[i + 1] = v;
    o[i + 2] = v;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. white_line
// ---------------------------------------------------------------------------

/** white_line：標準暖深棕線稿色 #3A281E 之亮度（作為 Alpha 參考墨色）。 */
export const LINE_INK_LUMA = 0.299 * 0x3a + 0.587 * 0x28 + 0.114 * 0x1e;

/**
 * Color-to-Alpha（白轉透明）＋反預乘還原筆觸色。
 * 視白點 W = LINE_WHITE_POINT 為紙色：
 *   a_c2a = (W - min(r,g,b)) / W                 // 傳統 Color-to-Alpha 最小合法 Alpha
 *   a_ink = clamp((W - L) / (W - L(#3A281E)))    // 以標準墨色 #3A281E 為參考之亮度 Alpha
 *   a = max(a_c2a, a_ink)；C = (c - W(1-a)) / a
 * a ≥ a_c2a 保證反預乘不截斷（疊回紙白可 100% 還原原圖），a_ink 使色鉛筆半透明紙紋筆觸還原為 #3A281E；
 * 粉紅等淺色彩筆觸由 a_c2a 主導保留色相。
 * 反預乘後再做 Despill 防護（g ≤ max(r,b)），避免 JPEG 雜訊於極低 Alpha 處還原出偏綠像素。
 * 最後執行孤立低 Alpha 雜訊清理（removeIsolatedLowAlpha；`cleanNoise: false` 僅供測試比對）。
 * @param {RgbaImage} img
 * @param {{ cleanNoise?: boolean }} [opts]
 * @returns {RgbaImage}
 */
export function processWhiteLine(img, opts = {}) {
  const { width: w, height: h, data: src } = img;
  const out = createImage(w, h);
  const o = out.data;
  const W = LINE_WHITE_POINT;
  for (let i = 0; i < w * h * 4; i += 4) {
    const r = Math.min(src[i], W), g = Math.min(src[i + 1], W), b = Math.min(src[i + 2], W);
    const mn = Math.min(r, g, b);
    const aC2a = (W - mn) / W;
    const aInk = clamp01((W - luma(r, g, b)) / (W - LINE_INK_LUMA));
    const a = Math.max(aC2a, aInk);
    const a8 = clamp255(a * 255);
    if (a8 === 0) continue;
    const ae = a8 / 255;
    let R = clamp255((r - W * (1 - ae)) / ae);
    let G = clamp255((g - W * (1 - ae)) / ae);
    let B = clamp255((b - W * (1 - ae)) / ae);
    const cap = Math.max(R, B);
    if (G > cap) G = cap;
    o[i] = R;
    o[i + 1] = G;
    o[i + 2] = B;
    o[i + 3] = a8;
  }
  if (opts.cleanNoise !== false) removeIsolatedLowAlpha(out, LINE_NOISE_CORE_ALPHA, LINE_NOISE_MIN_PIXELS);
  return out;
}

/**
 * white_line 雜訊核心門檻（8-bit Alpha）：連通元件內最大 Alpha 低於此值者，視為「低 Alpha 元件」。
 * 真實筆觸核心 ≫ 此值（#3A281E ≈ 255、粉紅填色 #E8A6A0 ≈ 92）。
 */
export const LINE_NOISE_CORE_ALPHA = 48;
/** 低 Alpha 元件之最小保留像素數：小於此值之孤立殘點一律清除；達此值且位於筆觸核心框內者視為淡筆觸保留。 */
export const LINE_NOISE_MIN_PIXELS = 24;

/**
 * 孤立低 Alpha 雜訊清理（8 連通元件分析，原地修改，回傳清除像素數）：
 *   - 以 Alpha > 0 像素建立 8 連通元件；核心框 = 全圖 Alpha ≥ coreAlpha 像素之外接框。
 *   - 元件內至少有一像素 Alpha ≥ coreAlpha（真實筆觸核心）→ 整個元件完整保留，
 *     因此緊鄰筆觸、與之連通之半透明抗鋸齒／紙紋羽化像素不受影響（不做全域截斷）；
 *   - 低 Alpha 元件（全部 < coreAlpha）：若像素數 < minPixels（孤立掃描殘點），
 *     或任一像素落於核心框之外（畫布邊角、背景殘點）→ 整個元件歸零（RGBA 皆 0）；
 *     否則（核心框內具一定長度之獨立淡筆觸，如淡毛絲）→ 保留。
 * @param {RgbaImage} img
 * @param {number} coreAlpha
 * @param {number} minPixels
 * @returns {number}
 */
export function removeIsolatedLowAlpha(img, coreAlpha, minPixels) {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const core = contentBBox(img, coreAlpha);
  const label = new Int32Array(n); // 0 = 未標記
  const stack = new Int32Array(n);
  /** @type {number[]} */
  const members = [];
  let removed = 0;
  let next = 0;
  for (let start = 0; start < n; start++) {
    if (label[start] !== 0 || data[start * 4 + 3] === 0) continue;
    next++;
    let sp = 0;
    stack[sp++] = start;
    label[start] = next;
    members.length = 0;
    let maxA = 0;
    let outsideCore = false;
    while (sp > 0) {
      const p = stack[--sp];
      members.push(p);
      const a = data[p * 4 + 3];
      if (a > maxA) maxA = a;
      const x = p % w;
      const y = (p - x) / w;
      if (!core || x < core.x || y < core.y || x >= core.x + core.width || y >= core.y + core.height) outsideCore = true;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if ((dx === 0 && dy === 0) || xx < 0 || xx >= w) continue;
          const q = yy * w + xx;
          if (label[q] === 0 && data[q * 4 + 3] !== 0) {
            label[q] = next;
            stack[sp++] = q;
          }
        }
      }
    }
    if (maxA >= coreAlpha) continue;
    if (members.length >= minPixels && !outsideCore) continue;
    for (const p of members) {
      data.fill(0, p * 4, p * 4 + 4);
      removed++;
    }
  }
  return removed;
}

// ---------------------------------------------------------------------------
// 3. green_key
// ---------------------------------------------------------------------------

/**
 * RGB(0..255) → HSV（h: 0..360，s／v: 0..1）。
 * @param {number} r @param {number} g @param {number} b
 * @returns {[number, number, number]}
 */
export function rgbToHsv(r, g, b) {
  const R = r / 255, G = g / 255, B = b / 255;
  const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
  const d = mx - mn;
  let hue = 0;
  if (d > 0) {
    if (mx === R) hue = 60 * (((G - B) / d) % 6);
    else if (mx === G) hue = 60 * ((B - R) / d + 2);
    else hue = 60 * ((R - G) / d + 4);
  }
  if (hue < 0) hue += 360;
  return [hue, mx === 0 ? 0 : d / mx, mx];
}

/** @param {number} e0 @param {number} e1 @param {number} x */
function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/**
 * HSV 綠幕強度（0 = 非綠幕前景，1 = 完全綠幕）。
 * 色相距 120° 在 ±35° 內權重 1，±60° 外為 0；同時要求飽和度與明度足夠。
 * @param {number} r @param {number} g @param {number} b
 */
export function greenKeyStrength(r, g, b) {
  const [hue, s, v] = rgbToHsv(r, g, b);
  const dh = Math.abs(hue - 120);
  const hw = 1 - smoothstep(35, 60, dh);
  return hw * smoothstep(0.2, 0.55, s) * smoothstep(0.2, 0.5, v);
}

/**
 * 綠幕去背：HSV 色度鍵 → 依 Alpha 自綠幕色反混色 → Despill（g ≤ max(r,b)）。
 * 結果保證任何 Alpha>0 像素之 g ≤ max(r,b)（殘綠像素 = 0），且 #FBF9F5／#1F1916／#FFFFFF 原色不受影響。
 * @param {RgbaImage} img
 * @returns {RgbaImage}
 */
export function processGreenKey(img) {
  const { width: w, height: h, data: src } = img;
  const out = createImage(w, h);
  const o = out.data;
  // 估計綠幕色：四邊像素中綠幕強度 ≥ 0.99 者之平均。
  let kr = 0, kg = 0, kb = 0, kn = 0;
  const sample = (/** @type {number} */ x, /** @type {number} */ y) => {
    const i = (y * w + x) * 4;
    if (greenKeyStrength(src[i], src[i + 1], src[i + 2]) >= 0.99) {
      kr += src[i]; kg += src[i + 1]; kb += src[i + 2]; kn++;
    }
  };
  for (let x = 0; x < w; x++) { sample(x, 0); sample(x, h - 1); }
  for (let y = 0; y < h; y++) { sample(0, y); sample(w - 1, y); }
  const key = kn > 0 ? [kr / kn, kg / kn, kb / kn] : [0, 255, 0];
  for (let i = 0; i < w * h * 4; i += 4) {
    const r = src[i], g = src[i + 1], b = src[i + 2];
    const k = greenKeyStrength(r, g, b);
    const a8 = clamp255((1 - k) * 255);
    if (a8 === 0) continue;
    const a = a8 / 255;
    let R = r, G = g, B = b;
    if (a < 1) {
      R = clamp255((r - key[0] * (1 - a)) / a);
      G = clamp255((g - key[1] * (1 - a)) / a);
      B = clamp255((b - key[2] * (1 - a)) / a);
    }
    const cap = Math.max(R, B);
    if (G > cap) G = cap;
    o[i] = R;
    o[i + 1] = G;
    o[i + 2] = B;
    o[i + 3] = a8;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 4. black_mask
// ---------------------------------------------------------------------------

/**
 * 黑底白紋遮罩 → 純白 #FFFFFF ＋ Alpha（亮度線性映射，黑點以下全透明）。
 * @param {RgbaImage} img
 * @returns {RgbaImage}
 */
export function processBlackMask(img) {
  const { width: w, height: h, data: src } = img;
  const out = createImage(w, h);
  const o = out.data;
  const span = MASK_WHITE_POINT - MASK_BLACK_POINT;
  for (let i = 0; i < w * h * 4; i += 4) {
    const L = luma(src[i], src[i + 1], src[i + 2]);
    const a8 = clamp255(((L - MASK_BLACK_POINT) / span) * 255);
    if (a8 === 0) continue;
    o[i] = 255;
    o[i + 1] = 255;
    o[i + 2] = 255;
    o[i + 3] = a8;
  }
  return out;
}

/**
 * @param {import('./catalog.mjs').ArtMode} mode
 * @param {RgbaImage} img
 * @param {{ furTone?: boolean }} [opts] `furTone`：white_fur 改用 fur_base 百分位數錨定亮度曲線（僅帶毛零件 `*_fur_base`）
 * @returns {RgbaImage}
 */
export function applyMode(mode, img, opts = {}) {
  switch (mode) {
    case 'white_fur':
      return processWhiteFur(img, { toneCurve: opts.furTone ? 'fur_base' : 'linear' });
    case 'white_line':
      return processWhiteLine(img);
    case 'green_key':
      return processGreenKey(img);
    case 'black_mask':
      return processBlackMask(img);
    default:
      throw new Error(`未知去背模式：${mode}`);
  }
}

// ---------------------------------------------------------------------------
// 切分
// ---------------------------------------------------------------------------

/**
 * 中線切分：回傳 [左件, 右件]，皆維持原畫布尺寸與原位（另一半清為透明），屬無損整數切割。
 * @param {RgbaImage} img
 * @returns {[RgbaImage, RgbaImage]}
 */
export function splitMidline(img) {
  const { width: w, height: h, data } = img;
  const mid = Math.floor(w / 2);
  const left = createImage(w, h);
  const right = createImage(w, h);
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    left.data.set(data.subarray(row, row + mid * 4), row);
    right.data.set(data.subarray(row + mid * 4, row + w * 4), row + mid * 4);
  }
  return [left, right];
}

/**
 * 2×2 象限切分：回傳 [左上, 右上, 左下, 右下]；每個象限 1:1 無縮放置中於同尺寸新畫布。
 * @param {RgbaImage} img
 * @returns {RgbaImage[]}
 */
export function splitQuad(img) {
  const { width: w, height: h, data } = img;
  const qw = Math.floor(w / 2);
  const qh = Math.floor(h / 2);
  const offX = Math.floor((w - qw) / 2);
  const offY = Math.floor((h - qh) / 2);
  /** @type {RgbaImage[]} */
  const outs = [];
  for (const [qx, qy] of [[0, 0], [qw, 0], [0, qh], [qw, qh]]) {
    const out = createImage(w, h);
    for (let y = 0; y < qh; y++) {
      const srcRow = ((qy + y) * w + qx) * 4;
      const dstRow = ((offY + y) * w + offX) * 4;
      out.data.set(data.subarray(srcRow, srcRow + qw * 4), dstRow);
    }
    outs.push(out);
  }
  return outs;
}

/**
 * @param {import('./catalog.mjs').ArtSplit} split
 * @param {RgbaImage} img
 * @returns {RgbaImage[]}
 */
export function applySplit(split, img) {
  if (split === 'pair') return splitMidline(img);
  if (split === 'quad') return splitQuad(img);
  return [img];
}

// ---------------------------------------------------------------------------
// 品質統計
// ---------------------------------------------------------------------------

/**
 * @typedef {{
 *   width: number, height: number,
 *   nonTransparentPixels: number,
 *   cornerAlpha: number[],
 *   maxChromaFg: number,
 *   minLumaFg: number | null,
 *   maxLumaFg: number | null,
 *   residualGreenPixels: number,
 * }} ImageStats
 */

/**
 * 殘綠像素：Alpha>0 且 g > max(r,b)。
 * @param {number} r @param {number} g @param {number} b
 */
export function isResidualGreen(r, g, b) {
  return g > Math.max(r, b);
}

/**
 * @param {RgbaImage} img
 * @returns {ImageStats}
 */
export function computeStats(img) {
  const { width: w, height: h, data } = img;
  let nonTransparent = 0, maxChroma = 0, green = 0;
  let minL = Infinity, maxL = -Infinity;
  for (let i = 0; i < w * h * 4; i += 4) {
    if (data[i + 3] === 0) continue;
    nonTransparent++;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const c = Math.max(r, g, b) - Math.min(r, g, b);
    if (c > maxChroma) maxChroma = c;
    const L = Math.round(luma(r, g, b));
    if (L < minL) minL = L;
    if (L > maxL) maxL = L;
    if (isResidualGreen(r, g, b)) green++;
  }
  const a = (/** @type {number} */ x, /** @type {number} */ y) => data[(y * w + x) * 4 + 3];
  return {
    width: w,
    height: h,
    nonTransparentPixels: nonTransparent,
    cornerAlpha: [a(0, 0), a(w - 1, 0), a(0, h - 1), a(w - 1, h - 1)],
    maxChromaFg: maxChroma,
    minLumaFg: nonTransparent ? minL : null,
    maxLumaFg: nonTransparent ? maxL : null,
    residualGreenPixels: green,
  };
}

// ---------------------------------------------------------------------------
// 輪廓對齊（< 1%）
// ---------------------------------------------------------------------------

/**
 * 實心輪廓剪影：Alpha ≥ 門檻之像素先以半徑 r 膨脹（彌合線稿斷口），再填滿自四邊無法 Flood-Fill
 * 抵達之內部區域，最後以相同半徑侵蝕回原尺度（形態學閉運算）。
 * 底圖（實心毛底）與線稿（外框線）因此可在同一基準比較；兩者套用完全相同之運算，不偏袒任一方。
 * @param {RgbaImage} img
 * @param {number} [threshold]
 * @param {number} [closeRadius]
 * @returns {Uint8Array} 1 = 剪影內
 */
export function filledSilhouette(img, threshold = ALIGN_ALPHA_THRESHOLD, closeRadius = ALIGN_CLOSE_RADIUS) {
  const { width: w, height: h, data } = img;
  const n = w * h;
  const fg = new Uint8Array(n);
  for (let p = 0; p < n; p++) fg[p] = data[p * 4 + 3] >= threshold ? 1 : 0;
  let dilated = fg;
  if (closeRadius > 0) {
    const dFg = distanceTransform(fg, w, h);
    dilated = new Uint8Array(n);
    for (let p = 0; p < n; p++) dilated[p] = dFg[p] <= closeRadius ? 1 : 0;
  }
  const outside = floodFillFromBorder(img, (p) => !dilated[p]);
  const filled = new Uint8Array(n);
  for (let p = 0; p < n; p++) filled[p] = outside[p] ? 0 : 1;
  if (closeRadius <= 0) return filled;
  const dOut = distanceTransform(outside, w, h);
  const sil = new Uint8Array(n);
  for (let p = 0; p < n; p++) sil[p] = filled[p] && dOut[p] > closeRadius ? 1 : 0;
  return sil;
}

/**
 * @typedef {{ minX: number, minY: number, maxX: number, maxY: number, cx: number, cy: number, area: number }} ShapeInfo
 */

/**
 * @param {Uint8Array} mask
 * @param {number} w @param {number} h
 * @returns {ShapeInfo | null}
 */
export function shapeInfo(mask, w, h) {
  let minX = w, minY = h, maxX = -1, maxY = -1, sx = 0, sy = 0, area = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      area++;
      sx += x;
      sy += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (area === 0) return null;
  return { minX, minY, maxX, maxY, cx: sx / area, cy: sy / area, area };
}

/**
 * @typedef {{
 *   bboxError: number,
 *   centroidError: number,
 *   error: number,
 *   pass: boolean,
 *   base: ShapeInfo | null,
 *   line: ShapeInfo | null,
 * }} AlignmentResult
 */

/**
 * 輪廓對齊誤差（以畫布邊長正規化）：
 *   bboxError     = max(|Δ左|,|Δ右|,|Δ上|,|Δ下|) / 邊長
 *   centroidError = 兩實心剪影質心歐氏距離 / 邊長
 *   error         = max(bboxError, centroidError)，須 < 1%。
 * @param {RgbaImage} base
 * @param {RgbaImage} line
 * @returns {AlignmentResult}
 */
export function measureAlignment(base, line) {
  const w = base.width, h = base.height;
  if (line.width !== w || line.height !== h) throw new Error('輪廓對齊：底圖與線稿尺寸不一致');
  const b = shapeInfo(filledSilhouette(base), w, h);
  const l = shapeInfo(filledSilhouette(line), w, h);
  if (!b || !l) return { bboxError: 1, centroidError: 1, error: 1, pass: false, base: b, line: l };
  const size = Math.max(w, h);
  const bboxError =
    Math.max(Math.abs(b.minX - l.minX), Math.abs(b.maxX - l.maxX), Math.abs(b.minY - l.minY), Math.abs(b.maxY - l.maxY)) / size;
  const centroidError = Math.hypot(b.cx - l.cx, b.cy - l.cy) / size;
  const error = Math.max(bboxError, centroidError);
  return { bboxError, centroidError, error, pass: error < ALIGN_MAX_ERROR, base: b, line: l };
}

/**
 * @typedef {'left' | 'top' | 'right' | 'bottom'} AlignSide
 * @typedef {{
 *   sideErrors: Record<AlignSide, number>,
 *   closedSideError: number,
 *   containment: number,
 *   pass: boolean,
 *   base: ShapeInfo | null,
 *   line: ShapeInfo | null,
 * }} OpenAlignmentResult
 */

/**
 * 關節開放件輪廓對齊雙指標（PO 決議第 12 條；門檻 ALIGN_MAX_ERROR 不放寬）：
 *   1. 封閉側（非 openSides）外框邊界差 / 邊長 < 1%（外框取兩者實心剪影，與 measureAlignment 同基準）；
 *   2. 線稿實質像素（Alpha ≥ ALIGN_ALPHA_THRESHOLD）落於毛底實心剪影外擴 ≤ ALIGN_OPEN_DILATE_PX 容差帶內
 *      之比例 ≥ ALIGN_OPEN_CONTAINMENT_MIN。
 * 開放側無收邊線，實心剪影無法填實，故不採質心誤差。
 * @param {RgbaImage} base
 * @param {RgbaImage} line
 * @param {ReadonlyArray<AlignSide>} openSides
 * @returns {OpenAlignmentResult}
 */
export function measureOpenAlignment(base, line, openSides) {
  const w = base.width, h = base.height;
  if (line.width !== w || line.height !== h) throw new Error('輪廓對齊：底圖與線稿尺寸不一致');
  for (const s of openSides) if (!ALIGN_SIDES.includes(s)) throw new Error(`輪廓對齊：未知 openSides 值 ${s}`);
  if (openSides.length === 0 || openSides.length >= ALIGN_SIDES.length) throw new Error('輪廓對齊：openSides 須為 1～3 邊');
  const baseSil = filledSilhouette(base);
  const b = shapeInfo(baseSil, w, h);
  const l = shapeInfo(filledSilhouette(line), w, h);
  const size = Math.max(w, h);
  /** @type {Record<AlignSide, number>} */
  const sideErrors = { left: 1, top: 1, right: 1, bottom: 1 };
  if (!b || !l) return { sideErrors, closedSideError: 1, containment: 0, pass: false, base: b, line: l };
  sideErrors.left = Math.abs(b.minX - l.minX) / size;
  sideErrors.top = Math.abs(b.minY - l.minY) / size;
  sideErrors.right = Math.abs(b.maxX - l.maxX) / size;
  sideErrors.bottom = Math.abs(b.maxY - l.maxY) / size;
  const closedSideError = Math.max(...ALIGN_SIDES.filter((s) => !openSides.includes(s)).map((s) => sideErrors[s]));
  const dist = distanceTransform(baseSil, w, h);
  let total = 0, inside = 0;
  for (let p = 0; p < w * h; p++) {
    if (line.data[p * 4 + 3] < ALIGN_ALPHA_THRESHOLD) continue;
    total++;
    if (dist[p] <= ALIGN_OPEN_DILATE_PX) inside++;
  }
  const containment = total === 0 ? 0 : inside / total;
  const pass = closedSideError < ALIGN_MAX_ERROR && containment >= ALIGN_OPEN_CONTAINMENT_MIN;
  return { sideErrors, closedSideError, containment, pass, base: b, line: l };
}

// ---------------------------------------------------------------------------
// 原圖尺寸正規化（> 1024 正方形原圖等比降採樣）
// ---------------------------------------------------------------------------

/**
 * 一維面積權重表：輸出像素 i 覆蓋來源區間 [i·s, (i+1)·s)，權重 = 重疊長度 / s（箱型濾波，總和 = 1）。
 * @param {number} srcLen @param {number} dstLen
 * @returns {{ start: Int32Array, count: Int32Array, weights: Float64Array, stride: number }}
 */
function areaWeights(srcLen, dstLen) {
  const s = srcLen / dstLen;
  const stride = Math.ceil(s) + 1;
  const start = new Int32Array(dstLen);
  const count = new Int32Array(dstLen);
  const weights = new Float64Array(dstLen * stride);
  for (let i = 0; i < dstLen; i++) {
    const a = i * s;
    const b = (i + 1) * s;
    const j0 = Math.floor(a);
    const j1 = Math.min(srcLen, Math.ceil(b));
    start[i] = j0;
    count[i] = j1 - j0;
    for (let j = j0; j < j1; j++) weights[i * stride + (j - j0)] = (Math.min(b, j + 1) - Math.max(a, j)) / s;
  }
  return { start, count, weights, stride };
}

/**
 * 高品質面積平均（箱型濾波）等比降採樣，於預乘 Alpha 空間運算以避免透明邊緣暈色；
 * 可分離兩趟（水平 → 垂直），結果為確定性。整數倍率（如 2048→1024）即為精確 2×2 平均。
 * @param {RgbaImage} img
 * @param {number} dstW @param {number} dstH
 * @returns {RgbaImage}
 */
export function resampleArea(img, dstW, dstH) {
  const { width: sw, height: sh, data: src } = img;
  if (dstW > sw || dstH > sh) throw new Error(`resampleArea 僅支援縮小（${sw}×${sh} → ${dstW}×${dstH}）`);
  const hx = areaWeights(sw, dstW);
  const tmp = new Float64Array(dstW * sh * 4);
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < dstW; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      const j0 = hx.start[x], n = hx.count[x];
      for (let k = 0; k < n; k++) {
        const w = hx.weights[x * hx.stride + k];
        const i = (y * sw + j0 + k) * 4;
        const al = src[i + 3];
        r += src[i] * al * w; g += src[i + 1] * al * w; b += src[i + 2] * al * w; a += al * w;
      }
      const o = (y * dstW + x) * 4;
      tmp[o] = r; tmp[o + 1] = g; tmp[o + 2] = b; tmp[o + 3] = a;
    }
  }
  const vy = areaWeights(sh, dstH);
  const out = createImage(dstW, dstH);
  const o = out.data;
  for (let y = 0; y < dstH; y++) {
    const j0 = vy.start[y], n = vy.count[y];
    for (let x = 0; x < dstW; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let k = 0; k < n; k++) {
        const w = vy.weights[y * vy.stride + k];
        const i = ((j0 + k) * dstW + x) * 4;
        r += tmp[i] * w; g += tmp[i + 1] * w; b += tmp[i + 2] * w; a += tmp[i + 3] * w;
      }
      const i = (y * dstW + x) * 4;
      const a8 = clamp255(a);
      if (a8 === 0) continue;
      o[i] = clamp255(r / a);
      o[i + 1] = clamp255(g / a);
      o[i + 2] = clamp255(b / a);
      o[i + 3] = a8;
    }
  }
  return out;
}

/**
 * 原圖尺寸政策（PO 決議第 9 條）：
 *   - 恰為 size×size → 原樣（無損）；
 *   - 大於 size 之正方形（如 Gemini 網頁版 2048×2048）→ 面積平均等比降採樣至 size×size；
 *   - 非正方形或小於 size → 拒絕（不放大、不裁切、不變形）。
 * @param {RgbaImage} img
 * @param {number} size
 * @returns {{ image: RgbaImage, resampled: boolean }}
 */
export function normalizeRawSize(img, size) {
  const { width: w, height: h } = img;
  if (w === size && h === size) return { image: img, resampled: false };
  if (w !== h) throw new Error(`原圖尺寸 ${w}×${h} 非正方形（僅接受 ${size}×${size} 或更大之正方形原圖）`);
  if (w < size) throw new Error(`原圖尺寸 ${w}×${h} 小於 ${size}×${size}（不做放大）`);
  return { image: resampleArea(img, size, size), resampled: true };
}

// ---------------------------------------------------------------------------
// 內容框（contentBBox）與表情件定位（方案一）
// ---------------------------------------------------------------------------

/**
 * @typedef {{ x: number, y: number, width: number, height: number }} BBox
 */

/**
 * 實際非透明像素框（Alpha ≥ threshold，預設 1 即 Alpha > 0）。
 * @param {RgbaImage} img
 * @param {number} [threshold]
 * @returns {BBox | null}
 */
export function contentBBox(img, threshold = 1) {
  const { width: w, height: h, data } = img;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let x = 0; x < w; x++) {
      if (data[row + x * 4 + 3] < threshold) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/**
 * 內容框幾何中心（像素邊界座標，例：x=0、width=4 → 2）。
 * @param {BBox} b
 * @returns {{ x: number, y: number }}
 */
export function bboxCenter(b) {
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/**
 * @param {BBox} a @param {BBox} b
 * @returns {BBox}
 */
export function unionBBox(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
}

/**
 * 整數像素平移（無重取樣、無損）；平移後若有任何非透明像素超出畫布即拋錯（不得裁切美術內容）。
 * @param {RgbaImage} img
 * @param {number} dx @param {number} dy
 * @returns {RgbaImage}
 */
export function translateImage(img, dx, dy) {
  const { width: w, height: h, data } = img;
  const box = contentBBox(img);
  if (box && (box.x + dx < 0 || box.y + dy < 0 || box.x + box.width + dx > w || box.y + box.height + dy > h)) {
    throw new Error(`平移 (${dx}, ${dy}) 後內容超出 ${w}×${h} 畫布`);
  }
  const out = createImage(w, h);
  if (!box) return out;
  for (let y = box.y; y < box.y + box.height; y++) {
    const s = (y * w + box.x) * 4;
    out.data.set(data.subarray(s, s + box.width * 4), ((y + dy) * w + box.x + dx) * 4);
  }
  return out;
}

/**
 * 將內容框中心以整數平移對齊至目標點（四捨五入，殘差 ≤ 0.5px）。
 * @param {RgbaImage} img
 * @param {{ x: number, y: number }} target
 * @returns {{ image: RgbaImage, dx: number, dy: number }}
 */
export function alignContentCenter(img, target) {
  const box = contentBBox(img);
  if (!box) throw new Error('定位對齊：空圖無內容框');
  const c = bboxCenter(box);
  const dx = Math.round(target.x - c.x);
  const dy = Math.round(target.y - c.y);
  return { image: dx === 0 && dy === 0 ? img : translateImage(img, dx, dy), dx, dy };
}

// ---------------------------------------------------------------------------
// §6 步驟 2：fur_base 亮度分佈與 linework 墨色核心色準量測（SHINUAN-B1-01b）
// ---------------------------------------------------------------------------

/**
 * @typedef {'pass' | 'fail' | 'inconclusive'} GateStatus
 * @typedef {{
 *   n: number, p5: number | null, p50: number | null, highlightRatio: number | null,
 *   minL8: number | null, maxL8: number | null, status: GateStatus, reasons: string[],
 * }} FurToneMeasure
 * @typedef {{
 *   n: number, deltaP50: number | null, deltaP95: number | null, deltaMax: number | null,
 *   warmRatio: number | null, status: GateStatus, reasons: string[],
 * }} LineworkInkMeasure
 */

/**
 * 內部不透明遮罩：`a8 === 255` 且以該像素為中心之 (2r+1)×(2r+1) 方形視窗全數 `a8 === 255`
 * （即距不透明區邊緣與畫布邊 ≥ r 像素；方形視窗侵蝕，可分離兩趟計算）。
 * @param {RgbaImage} img
 * @param {number} r
 * @returns {Uint8Array} 1 = 內部
 */
export function interiorOpaqueMask(img, r) {
  const { width: w, height: h, data } = img;
  const horiz = new Uint8Array(w * h);
  const win = 2 * r + 1;
  const cnt = new Int32Array(Math.max(w, h) + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) cnt[x + 1] = cnt[x] + (data[(row + x) * 4 + 3] === 255 ? 1 : 0);
    for (let x = r; x < w - r; x++) horiz[row + x] = cnt[x + r + 1] - cnt[x - r] === win ? 1 : 0;
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) cnt[y + 1] = cnt[y] + horiz[y * w + x];
    for (let y = r; y < h - r; y++) out[y * w + x] = cnt[y + r + 1] - cnt[y - r] === win ? 1 : 0;
  }
  return out;
}

/**
 * fur_base 亮度分佈量測（TC-B1-02B 資產面指標）：樣本為內部純毛底
 * `{a_fur8 === 255 ∧ a_line8 === 0 ∧ 距毛底邊緣 ≥ featherPx}`（未提供線稿時不排除線稿像素）。
 * - `n < FUR_TONE_TARGET.minSamples` → `inconclusive`（不得判 PASS）。
 * - 通過：`L_fur p50 ∈ [0.86, 0.88]`、`L_fur8 ≥ 225` 面積比 ∈ [0.15, 0.35]、`L_fur p5 ∈ [0.62, 0.72]`。
 * `minL8`／`maxL8` 為全前景（Alpha > 0）亮度範圍，供 `[148, 240]` 不變量對照（該不變量由 qualityIssues 阻擋）。
 * @param {RgbaImage} fur
 * @param {RgbaImage | null} line
 * @param {number} [featherPx]
 * @returns {FurToneMeasure}
 */
export function measureFurTone(fur, line, featherPx = FUR_FEATHER_PX) {
  const T = FUR_TONE_TARGET;
  const f = fur.data;
  const l = line && line.width === fur.width && line.height === fur.height ? line.data : null;
  const inner = interiorOpaqueMask(fur, featherPx);
  /** @type {number[]} */
  const vals = [];
  let high = 0;
  let minL8 = Infinity;
  let maxL8 = -Infinity;
  for (let p = 0; p < inner.length; p++) {
    const o = p * 4;
    if (f[o + 3] !== 0) {
      if (f[o] < minL8) minL8 = f[o];
      if (f[o] > maxL8) maxL8 = f[o];
    }
    if (!inner[p] || (l && l[o + 3] !== 0)) continue;
    vals.push(f[o]);
    if (f[o] >= T.highlightL8) high++;
  }
  vals.sort((a, b) => a - b);
  const n = vals.length;
  const range = { minL8: Number.isFinite(minL8) ? minL8 : null, maxL8: Number.isFinite(maxL8) ? maxL8 : null };
  if (n < T.minSamples) {
    return { n, p5: null, p50: null, highlightRatio: null, ...range, status: 'inconclusive', reasons: [`有效樣本 N=${n} < ${T.minSamples}（INCONCLUSIVE）`] };
  }
  const p5 = percentileSorted(vals, 0.05) / 255;
  const p50 = percentileSorted(vals, 0.5) / 255;
  const highlightRatio = high / n;
  /** @type {string[]} */
  const reasons = [];
  if (p50 < T.p50Min || p50 > T.p50Max) reasons.push(`L_fur p50 ${p50.toFixed(4)} ∉ [${T.p50Min}, ${T.p50Max}]`);
  if (highlightRatio < T.highlightRatioMin || highlightRatio > T.highlightRatioMax) {
    reasons.push(`L_fur ≥ 0.88 面積比 ${(highlightRatio * 100).toFixed(2)}% ∉ [${T.highlightRatioMin * 100}%, ${T.highlightRatioMax * 100}%]`);
  }
  if (p5 < T.p5Min || p5 > T.p5Max) reasons.push(`L_fur p5 ${p5.toFixed(4)} ∉ [${T.p5Min}, ${T.p5Max}]`);
  return { n, p5, p50, highlightRatio, ...range, status: reasons.length ? 'fail' : 'pass', reasons };
}

/**
 * linework 墨色核心色準量測（§6 步驟 2）：取樣集合 `{a_line8 === 255 ∧ luma8 <= 0.25}`
 * （排除透明背景、半透明抗鋸齒／羽化邊緣與內耳粉紅、眼白、高光、舌頭等非墨色像素），
 * 對 #3A281E 計算 `ΔRGB = max(|ΔR|, |ΔG|, |ΔB|)`。
 * - `n < LINE_CORE_MIN_SAMPLES` → `inconclusive`（不得判 PASS）。
 * - 通過：`ΔRGB p50 <= 10`、`p95 <= 25`、`R >= G >= B` 比例 `>= 95%`。
 * @param {RgbaImage} line
 * @returns {LineworkInkMeasure}
 */
export function measureLineworkInk(line) {
  const d = line.data;
  const [R0, G0, B0] = LINE_INK_REF_RGB;
  /** @type {number[]} */
  const deltas = [];
  let warm = 0;
  for (let o = 0; o < d.length; o += 4) {
    if (d[o + 3] !== 255) continue;
    const r = d[o], g = d[o + 1], b = d[o + 2];
    if (srgbLuma8(r, g, b) > LINE_CORE_LUMA_MAX) continue;
    deltas.push(Math.max(Math.abs(r - R0), Math.abs(g - G0), Math.abs(b - B0)));
    if (r >= g && g >= b) warm++;
  }
  deltas.sort((a, b) => a - b);
  const n = deltas.length;
  if (n < LINE_CORE_MIN_SAMPLES) {
    return { n, deltaP50: null, deltaP95: null, deltaMax: null, warmRatio: null, status: 'inconclusive', reasons: [`墨色核心樣本 N=${n} < ${LINE_CORE_MIN_SAMPLES}（INCONCLUSIVE）`] };
  }
  const deltaP50 = percentileSorted(deltas, 0.5);
  const deltaP95 = percentileSorted(deltas, 0.95);
  const warmRatio = warm / n;
  /** @type {string[]} */
  const reasons = [];
  if (deltaP50 > LINE_CORE_DELTA_P50_MAX) reasons.push(`ΔRGB p50 ${deltaP50} > ${LINE_CORE_DELTA_P50_MAX}`);
  if (deltaP95 > LINE_CORE_DELTA_P95_MAX) reasons.push(`ΔRGB p95 ${deltaP95} > ${LINE_CORE_DELTA_P95_MAX}`);
  if (warmRatio < LINE_CORE_WARM_RATIO_MIN) reasons.push(`R≥G≥B 比例 ${(warmRatio * 100).toFixed(2)}% < ${LINE_CORE_WARM_RATIO_MIN * 100}%`);
  return { n, deltaP50, deltaP95, deltaMax: deltas[n - 1], warmRatio, status: reasons.length ? 'fail' : 'pass', reasons };
}
