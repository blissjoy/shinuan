/**
 * 動態毛色微調 colorParams（Master PRD v2.1.29 §8.A.1、§8.A.2、§8.A.4 步驟 4；S1-03 設計 §4.3 步驟 4）。
 *
 * 純數學 RGB <-> HSL（W3C 標準公式）、區間色 RGB 線性插值、±8% 確定性微調與無彩色保護。
 */
import type { BreedColorSwatch, ColorParams, HexColorSpec, RandomGenerator } from '@shinuan/contracts';
import { COLOR_DELTA_DECIMALS, COLOR_DELTA_LIMIT } from '../domain/genetics-constants';
import { GeneticsError } from '../domain/genetics-types';
import { nextRandom } from './prng';

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface Hsl {
  /** 色相，範圍 [0, 360)。 */
  readonly h: number;
  /** 飽和度，範圍 [0, 1]。 */
  readonly s: number;
  /** 明度，範圍 [0, 1]。 */
  readonly l: number;
}

const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 解析 `#RRGGBB`（大小寫皆可）；格式不符拋出 `INVALID_HEX_COLOR`。 */
export function parseHexRgb(hex: string): Rgb {
  if (typeof hex !== 'string' || !HEX_PATTERN.test(hex)) {
    throw new GeneticsError('INVALID_HEX_COLOR', `Invalid HEX color: ${String(hex)}.`);
  }
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

/** 將 0～255 整數 RGB 格式化為大寫 `#RRGGBB`。 */
export function formatRgbHex(rgb: Rgb): string {
  const channel = (value: number): string => {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new GeneticsError('INVALID_HEX_COLOR', `RGB channel out of range: ${String(value)}.`);
    }
    return value.toString(16).toUpperCase().padStart(2, '0');
  };
  return `#${channel(rgb.r)}${channel(rgb.g)}${channel(rgb.b)}`;
}

/** W3C RGB -> HSL（無彩色時 h = 0、s = 0）。 */
export function rgbToHsl(rgb: Rgb): Hsl {
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) {
    h = (g - b) / d + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / d + 2;
  } else {
    h = (r - g) / d + 4;
  }
  h *= 60;
  if (h >= 360) h -= 360;
  return { h, s, l };
}

function hueToRgb(p: number, q: number, tInput: number): number {
  let t = tInput;
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
  return p;
}

/** W3C HSL -> RGB，各通道 `Math.round(x * 255)` 並 Clamp 於 0～255。 */
export function hslToRgb(hsl: Hsl): Rgb {
  const s = clamp(hsl.s, 0, 1);
  const l = clamp(hsl.l, 0, 1);
  const toByte = (x: number): number => clamp(Math.round(x * 255), 0, 255);
  if (s === 0) {
    const v = toByte(l);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const h = hsl.h / 360;
  return {
    r: toByte(hueToRgb(p, q, h + 1 / 3)),
    g: toByte(hueToRgb(p, q, h)),
    b: toByte(hueToRgb(p, q, h - 1 / 3)),
  };
}

/** 區間色 RGB 線性插值：各通道 `Math.round(c1 + (c2 - c1) * t)`，回傳大寫 HEX。 */
export function interpolateHexRgb(fromHex: string, toHex: string, t: number): string {
  const from = parseHexRgb(fromHex);
  const to = parseHexRgb(toHex);
  const lerp = (c1: number, c2: number): number => Math.round(c1 + (c2 - c1) * t);
  return formatRgbHex({ r: lerp(from.r, to.r), g: lerp(from.g, to.g), b: lerp(from.b, to.b) });
}

/**
 * 將微調係數四捨五入至小數第 4 位（`Math.round(v * 10^4) / 10^4`），Clamp 於 [-0.08, +0.08]，
 * 並將 `-0` 正規化為 `0`。
 */
export function roundDelta(value: number): number {
  const factor = 10 ** COLOR_DELTA_DECIMALS;
  const rounded = clamp(Math.round(value * factor) / factor, -COLOR_DELTA_LIMIT, COLOR_DELTA_LIMIT);
  return rounded === 0 ? 0 : rounded;
}

/**
 * 於 HSL 空間套用明度／飽和度微調並輸出大寫 HEX。
 * 無彩色保護：基準色 `r === g === b`（s = 0）時維持 `s' = 0`，僅微調明度。
 */
export function adjustHexHsl(hex: string, lightnessDelta: number, saturationDelta: number): string {
  const rgb = parseHexRgb(hex);
  const hsl = rgbToHsl(rgb);
  const achromatic = rgb.r === rgb.g && rgb.g === rgb.b;
  const l = clamp(hsl.l + lightnessDelta, 0, 1);
  const s = achromatic ? 0 : clamp(hsl.s + saturationDelta, 0, 1);
  return formatRgbHex(hslToRgb({ h: hsl.h, s, l }));
}

/** 解析主色基準 HEX：single 零亂數；range 消耗 1 次亂數做 RGB 線性插值。 */
export function resolveBaseHex(spec: HexColorSpec, rng: RandomGenerator): string {
  if (spec.kind === 'single') {
    return formatRgbHex(parseHexRgb(spec.hex));
  }
  if (spec.kind === 'range') {
    const t = nextRandom(rng);
    return interpolateHexRgb(spec.fromHex, spec.toHex, t);
  }
  throw new GeneticsError('INVALID_HEX_COLOR', 'Unknown HexColorSpec kind.');
}

/**
 * 由已選定之色碼組產生 colorParams（步驟 4 第 3～5 點）。
 * 亂數消耗順序：［range 插值 t］➔ lightnessDelta ➔ saturationDelta。
 */
export function generateColorParams(swatch: BreedColorSwatch, rng: RandomGenerator): ColorParams {
  const baseHex = resolveBaseHex(swatch.primary, rng);
  const span = COLOR_DELTA_LIMIT * 2;
  const lightnessDelta = roundDelta(-COLOR_DELTA_LIMIT + nextRandom(rng) * span);
  const saturationDelta = roundDelta(-COLOR_DELTA_LIMIT + nextRandom(rng) * span);
  const primaryHex = adjustHexHsl(baseHex, lightnessDelta, saturationDelta);
  const secondaryHex =
    swatch.secondaryHex === null ? null : adjustHexHsl(swatch.secondaryHex, lightnessDelta, saturationDelta);
  return Object.freeze({ primaryHex, secondaryHex, lightnessDelta, saturationDelta });
}
