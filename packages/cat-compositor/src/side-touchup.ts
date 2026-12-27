/**
 * 側面零件交界的補修（#395）：素材在頸部與耳根有裁切邊，合成後補滿或收邊；不改素材。
 * 座標皆為 1024 座標。Kotlin 對應檔為 `SideTouchup.kt`，兩份須同步。
 */

import { SHORT_LEGS_BODY } from './constants';
import { noise, silhouetteDistance } from './mask-edges';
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

/** 近側耳根的收邊範圍：直線 `y + slope × (x - x0)` 以下。 */
const EAR_ROOT: Readonly<Record<string, { readonly x0: number; readonly y: number; readonly slope: number }>> = {
  side_ear_near__tufted_large: { x0: 0, y: 285, slope: 0 },
  side_ear_near__folded_tip: { x0: 300, y: 262, slope: 0.61 },
};

/**
 * 大簇毛耳與折耳的近側耳根，毛底往外淡出成一圈灰暈；把毛底往內收成順毛邊緣，露出頭部毛色，線稿不動。
 * 不需處理的零件原樣回傳。`key` 為 `零件__變體`。
 */
export function trimEarRoot(key: string, base: RgbaImage): RgbaImage {
  const root = EAR_ROOT[key];
  if (!root) return base;
  const { width, height } = base;
  const unit = width / 1024;
  const d = silhouetteDistance(width, height, base.data);
  const data = base.data.slice();
  for (let p = 0; p < width * height; p++) {
    const a = data[p * 4 + 3]!;
    if (a === 0) continue;
    const x = ((p % width) + 0.5) / unit;
    const y = (Math.floor(p / width) + 0.5) / unit;
    const zone = Math.min(1, Math.max(0, (y - root.y - root.slope * (x - root.x0)) / 25));
    if (zone === 0) continue;
    const fray = 10 * noise((0.8 * x - 0.6 * y + 1024) / 10, (0.6 * x + 0.8 * y) / 90, 0) + 10 * noise(x / 45, y / 45, 57);
    const keep = Math.min(1, Math.max(0, (d[p]! / 3 / unit - 24 - fray) / 20));
    data[p * 4 + 3] = Math.floor(a * (1 - zone * (1 - keep)) + 0.5);
  }
  return { width, height, data };
}

/** 遠側耳的鏡射軸（切邊右側、輪廓乾淨處）與往頭後方延伸時的下降斜度（約為該處輪廓斜度的兩倍）。 */
const EAR_BACK: Readonly<Record<string, { readonly axis: number; readonly fall: number }>> = {
  tufted_large: { axis: 540, fall: 0.84 },
  folded_tip: { axis: 548, fall: 0.8 },
};

/** 大簇毛耳與折耳的遠側耳左緣是直線切邊；切邊那一段改為軸右側的鏡射並順勢下降，讓耳背沒入頭後方。 */
export function extendFarEar(variant: string, img: RgbaImage): RgbaImage {
  const back = EAR_BACK[variant];
  if (!back) return img;
  const { width, height, data: src } = img;
  const unit = width / 1024;
  const axis = Math.floor(back.axis * unit);
  const data = src.slice();
  for (let px = axis - Math.floor(90 * unit); px < axis; px++) {
    const t = axis - px;
    const drop = back.fall * t;
    const whole = Math.floor(drop);
    const part = drop - whole;
    for (let y = 0; y < height; y++) {
      const at = (y * width + px) * 4;
      // 上下兩列依小數位置混合（預乘 Alpha），斜線才不會成階梯；圖框外視為透明。
      const near = y >= whole ? ((y - whole) * width + axis + t - 1) * 4 : -1;
      const far = y > whole ? near - width * 4 : -1;
      const na = near < 0 ? 0 : src[near + 3]! * (1 - part);
      const fa = far < 0 ? 0 : src[far + 3]! * part;
      const a = na + fa;
      for (let c = 0; c < 3; c++) {
        data[at + c] = a === 0 ? 0 : Math.floor(((near < 0 ? 0 : src[near + c]!) * na + (far < 0 ? 0 : src[far + c]!) * fa) / a + 0.5);
      }
      data[at + 3] = Math.floor(a + 0.5);
    }
  }
  return { width, height, data };
}

/** 短腿蓬鬆長尾蹲伏時尾巴低於腳底線：整張尾圖往右、往上移（1024 座標，其他尺寸按比例四捨五入）。 */
const SHORT_PLUME_SHIFT = { right: 30.8, up: 47.4 };

/** 只有短腿＋蓬鬆長尾需要位移；其他組合原樣回傳。移出圖框的部分捨棄，空出處全透明。 */
export function liftShortPlume(body: string, tail: string, img: RgbaImage): RgbaImage {
  if (body !== SHORT_LEGS_BODY || tail !== 'fluffy_plume') return img;
  const { width, height } = img;
  const unit = width / 1024;
  const right = Math.round(SHORT_PLUME_SHIFT.right * unit);
  const up = Math.round(SHORT_PLUME_SHIFT.up * unit);
  const data = new Uint8Array(img.data.length);
  for (let y = 0; y < height - up; y++) {
    const from = (y + up) * width * 4;
    data.set(img.data.subarray(from, from + (width - right) * 4), (y * width + right) * 4);
  }
  return { width, height, data };
}
