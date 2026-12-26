/**
 * 合成時的顯示色（#391，裁定 M-391-4 方案 B）：深色貓的鼻頭會融入毛色，因此只在上色時提亮。
 * 不改遺傳資料與存檔。Kotlin 對應檔為 `DisplayColors.kt`，兩份須同步。
 */

import type { PetAppearance } from '../../contracts/src/index';
import { parseHex, type Rgb255 } from './raster';

/** 口鼻處毛色亮度低於此值才啟用。 */
export const DARK_FACE_LUMA = 90;
/** 鼻頭與口鼻處毛色的最小亮度差。 */
export const DARK_FACE_CONTRAST = 45;

const HEX = /^#[0-9a-f]{6}$/i;

const luma = (r: number, g: number, b: number): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** 提亮到目標亮度：先等比放大以保留色相，到頂仍不足時再混入白色。 */
function lift(c: Rgb255, target: number): Rgb255 {
  const max = Math.max(c.r, c.g, c.b);
  const k = max === 0 ? 0 : Math.min(target / luma(c.r, c.g, c.b), 255 / max);
  const r = c.r * k;
  const g = c.g * k;
  const b = c.b * k;
  const y = luma(r, g, b);
  const w = y < target ? (target - y) / (255 - y) : 0;
  return {
    r: Math.round(r + (255 - r) * w),
    g: Math.round(g + (255 - g) * w),
    b: Math.round(b + (255 - b) * w),
  };
}

/**
 * 口鼻處的毛色；`null` 表示不啟用：雙色燕尾與三花的口鼻是白毛；
 * 重點色的臉比次色亮，原本較深的鼻頭已看得清楚，提亮反而融入（裁定 M-391-6）。
 */
function faceHex(coatPattern: string, colors: PetAppearance['colorParams']): string | null {
  if (coatPattern === 'bicolor_tuxedo' || coatPattern === 'calico' || coatPattern === 'colorpoint') return null;
  return colors.primaryHex;
}

/**
 * 鼻頭提亮後的顏色；不需要提亮時回傳 `null`，呼叫端照用原色。
 * `coatPattern` 須為解析後（未知值已回退）的花色。色碼格式不符時回傳 `null`，由合成階段拋錯。
 */
export function liftedNoseColor(
  coatPattern: string,
  colors: PetAppearance['colorParams'],
  noseHex: string,
): Rgb255 | null {
  const face = faceHex(coatPattern, colors);
  if (face === null || !HEX.test(face) || !HEX.test(noseHex)) return null;
  const f = parseHex(face, 'face');
  const faceLuma = luma(f.r, f.g, f.b);
  if (faceLuma >= DARK_FACE_LUMA) return null;
  const nose = parseHex(noseHex, 'noseColor.hex');
  const target = faceLuma + DARK_FACE_CONTRAST;
  return luma(nose.r, nose.g, nose.b) < target ? lift(nose, target) : null;
}

/** {@link liftedNoseColor} 的色碼形式（`#RRGGBB` 大寫），供快取識別使用。 */
export function liftedNoseHex(
  coatPattern: string,
  colors: PetAppearance['colorParams'],
  noseHex: string,
): string | null {
  const c = liftedNoseColor(coatPattern, colors, noseHex);
  return c && `#${[c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}
