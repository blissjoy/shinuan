/**
 * 點陣基礎型別與無平台依賴之影像工具（非預乘 RGBA 8-bit）。
 */

/** 非預乘 Alpha、sRGB、8-bit RGBA 點陣（`data.length === width * height * 4`）。 */
export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

export interface Rgb255 {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const HEX_PATTERN = /^#([0-9a-fA-F]{6})$/;

/** 解析 `#RRGGBB`（大小寫不拘）；格式不符拋出 `TypeError`（輸入契約違反，非變體回退範圍）。 */
export function parseHex(hex: string, field: string): Rgb255 {
  const m = typeof hex === 'string' ? HEX_PATTERN.exec(hex) : null;
  if (!m) throw new TypeError(`cat-compositor：${field} 必須為 #RRGGBB 格式，收到 ${JSON.stringify(hex)}`);
  const v = parseInt(m[1]!, 16);
  return { r: (v >> 16) & 0xff, g: (v >> 8) & 0xff, b: v & 0xff };
}

export function createImage(width: number, height: number): RgbaImage {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

/** `1×1` 全透明 RGBA（短毛 `slot_chest_ruff`，§3.1）。 */
export function createTransparentPixel(): RgbaImage {
  return createImage(1, 1);
}

export function assertRgbaImage(image: RgbaImage, label: string): void {
  if (
    !image ||
    !Number.isInteger(image.width) ||
    !Number.isInteger(image.height) ||
    image.width <= 0 ||
    image.height <= 0 ||
    !(image.data instanceof Uint8Array) ||
    image.data.length !== image.width * image.height * 4
  ) {
    throw new TypeError(`cat-compositor：${label} 不是合法的 RGBA 點陣`);
  }
}

/**
 * 以 Alpha 加權（預乘空間）2×2 盒狀濾波將影像縮為一半解析度，輸出仍為非預乘 RGBA。
 * 灰階輸入（r == g == b）縮放後仍維持灰階；全透明區塊輸出 `(0,0,0,0)`。
 */
export function downsampleHalf(src: RgbaImage): RgbaImage {
  if (src.width % 2 !== 0 || src.height % 2 !== 0) {
    throw new RangeError(`cat-compositor：downsampleHalf 需偶數尺寸，收到 ${src.width}×${src.height}`);
  }
  const w = src.width / 2;
  const h = src.height / 2;
  const out = new Uint8Array(w * h * 4);
  const s = src.data;
  const rowStride = src.width * 4;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p0 = (y * 2) * rowStride + x * 8;
      const p1 = p0 + 4;
      const p2 = p0 + rowStride;
      const p3 = p2 + 4;
      const a0 = s[p0 + 3]!;
      const a1 = s[p1 + 3]!;
      const a2 = s[p2 + 3]!;
      const a3 = s[p3 + 3]!;
      const sumA = a0 + a1 + a2 + a3;
      const o = (y * w + x) * 4;
      if (sumA === 0) continue;
      out[o] = Math.round((s[p0]! * a0 + s[p1]! * a1 + s[p2]! * a2 + s[p3]! * a3) / sumA);
      out[o + 1] = Math.round((s[p0 + 1]! * a0 + s[p1 + 1]! * a1 + s[p2 + 1]! * a2 + s[p3 + 1]! * a3) / sumA);
      out[o + 2] = Math.round((s[p0 + 2]! * a0 + s[p1 + 2]! * a1 + s[p2 + 2]! * a2 + s[p3 + 2]! * a3) / sumA);
      out[o + 3] = Math.round(sumA / 4);
    }
  }
  return { width: w, height: h, data: out };
}

/** 依目標解析度縮放正方形母片（僅支援原尺寸或 2 的冪次縮小）。 */
export function resampleToResolution(src: RgbaImage, resolution: number): RgbaImage {
  let img = src;
  while (img.width > resolution) {
    if (img.width / 2 < resolution) break;
    img = downsampleHalf(img);
  }
  if (img.width !== resolution || img.height !== resolution) {
    throw new RangeError(
      `cat-compositor：無法將 ${src.width}×${src.height} 母片縮放至 ${resolution}×${resolution}（僅支援 2 的冪次縮小）`,
    );
  }
  return img;
}
