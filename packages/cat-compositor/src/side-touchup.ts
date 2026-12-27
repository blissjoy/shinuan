/**
 * 側面零件交界的補修（#395）：素材在頸部與耳根有裁切邊，合成後補滿或收邊；不改素材。
 * 座標皆為 1024 座標。Kotlin 對應檔為 `SideTouchup.kt`，兩份須同步。
 */

import type { RgbaImage } from './raster';

/** 把來源像素墊到目前像素底下（非預乘 RGBA）。 */
function under(data: Uint8Array, at: number, src: Uint8Array, from: number): void {
  const oa = data[at + 3]! / 255;
  const ua = (src[from + 3]! / 255) * (1 - oa);
  if (ua === 0) return;
  const a = oa + ua;
  for (let c = 0; c < 3; c++) data[at + c] = Math.floor((data[at + c]! * oa + src[from + c]! * ua) / a + 0.5);
  data[at + 3] = Math.floor(a * 255 + 0.5);
}

/** 轉身中間那一格的頸部切邊低於後腦，背線末段沿原斜度往頭的方向接一段；超出的部分由頭蓋住。 */
const NAPE = { left: 398, right: 440, top: 405, bottom: 480, dx: 38, dy: 10 };

export function fillNape(img: RgbaImage): RgbaImage {
  const { width } = img;
  const unit = width / 1024;
  const data = img.data.slice();
  const shift = Math.floor(NAPE.dy * unit) * width - Math.floor(NAPE.dx * unit);
  for (let y = Math.floor(NAPE.top * unit); y < Math.floor(NAPE.bottom * unit); y++) {
    for (let x = Math.floor(NAPE.left * unit); x < Math.floor(NAPE.right * unit); x++) {
      const p = y * width + x;
      under(data, p * 4, img.data, (p + shift) * 4);
    }
  }
  return { width, height: img.height, data };
}
