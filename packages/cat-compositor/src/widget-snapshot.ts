/**
 * iOS Widget 靜態組合快照（PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §2.3 第 2 點）。
 *
 * 以已預合成之槽位依呼叫端提供之版面（繪製順序、縮放、位移）組合成 1 張非預乘 RGBA，
 * 供後續 `B3-02` 寫入 `App Groups`，零重複著色邏輯。
 *
 * 版面須由呼叫端注入：各零件母片保留獨立高解析原生座標（§2.1.1 `in_place`／`closeup`），
 * 舞台「標準縮放」之具體數值依 `manifest.json` `contentBBox`／`targetAnchor` 由 `B2-01` 骨骼決定，
 * 規格未鎖定固定係數，本模組不內建任何官方版面常數。
 */

import type { SlotName } from './constants';
import type { RgbaImage } from './raster';

/** 單一圖層之放置：目標座標 = 來源像素座標 × `scale` + (`dx`, `dy`)（單位：輸出像素）。 */
export interface WidgetSnapshotLayer {
  readonly slot: SlotName;
  readonly scale: number;
  readonly dx: number;
  readonly dy: number;
}

/** 快照版面：`layers` 依陣列順序由下而上繪製。 */
export interface WidgetSnapshotLayout {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly WidgetSnapshotLayer[];
}

function validateLayout(layout: WidgetSnapshotLayout): void {
  if (!Number.isInteger(layout.width) || !Number.isInteger(layout.height) || layout.width <= 0 || layout.height <= 0) {
    throw new RangeError('cat-compositor：widget 快照尺寸必須為正整數');
  }
  for (const layer of layout.layers) {
    if (!(layer.scale > 0) || !Number.isFinite(layer.scale) || !Number.isFinite(layer.dx) || !Number.isFinite(layer.dy)) {
      throw new RangeError(`cat-compositor：widget 圖層 ${layer.slot} 之縮放／位移不合法`);
    }
  }
}

/**
 * 同步組合靜態快照。取樣採預乘空間雙線性內插；`scale === 1` 且整數位移時等同逐像素複製。
 * 疊圖採非預乘輸入之 Porter-Duff `SrcOver`。
 */
export function composeStaticWidgetSnapshot(
  slots: Readonly<Record<SlotName, RgbaImage>>,
  layout: WidgetSnapshotLayout,
): RgbaImage {
  validateLayout(layout);
  const { width, height } = layout;
  // 預乘累積（0..1）。
  const acc = new Float32Array(width * height * 4);

  for (const layer of layout.layers) {
    const src = slots[layer.slot];
    if (!src) throw new Error(`cat-compositor：widget 版面引用未知槽位 ${layer.slot}`);
    const { scale, dx, dy } = layer;
    const sw = src.width;
    const sh = src.height;
    const s = src.data;
    const x0 = Math.max(0, Math.floor(dx));
    const y0 = Math.max(0, Math.floor(dy));
    const x1 = Math.min(width, Math.ceil(dx + sw * scale));
    const y1 = Math.min(height, Math.ceil(dy + sh * scale));
    const exact = scale === 1 && Number.isInteger(dx) && Number.isInteger(dy);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        let pr = 0;
        let pg = 0;
        let pb = 0;
        let pa = 0;
        if (exact) {
          const sx = x - dx;
          const sy = y - dy;
          if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
          const o = (sy * sw + sx) * 4;
          pa = s[o + 3]! / 255;
          if (pa === 0) continue;
          pr = (s[o]! / 255) * pa;
          pg = (s[o + 1]! / 255) * pa;
          pb = (s[o + 2]! / 255) * pa;
        } else {
          const u = (x + 0.5 - dx) / scale - 0.5;
          const v = (y + 0.5 - dy) / scale - 0.5;
          const ux = Math.floor(u);
          const vy = Math.floor(v);
          const fx = u - ux;
          const fy = v - vy;
          for (let k = 0; k < 4; k++) {
            const sx = ux + (k & 1);
            const sy = vy + (k >> 1);
            if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
            const wgt = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy);
            if (wgt === 0) continue;
            const o = (sy * sw + sx) * 4;
            const a = (s[o + 3]! / 255) * wgt;
            pa += a;
            pr += (s[o]! / 255) * a;
            pg += (s[o + 1]! / 255) * a;
            pb += (s[o + 2]! / 255) * a;
          }
          if (pa <= 0) continue;
        }
        const d = (y * width + x) * 4;
        const inv = 1 - pa;
        acc[d] = pr + acc[d]! * inv;
        acc[d + 1] = pg + acc[d + 1]! * inv;
        acc[d + 2] = pb + acc[d + 2]! * inv;
        acc[d + 3] = pa + acc[d + 3]! * inv;
      }
    }
  }

  const out = new Uint8Array(width * height * 4);
  for (let i = 0; i < out.length; i += 4) {
    const a = acc[i + 3]!;
    if (a <= 0) continue;
    out[i] = Math.min(255, Math.round((acc[i]! / a) * 255));
    out[i + 1] = Math.min(255, Math.round((acc[i + 1]! / a) * 255));
    out[i + 2] = Math.min(255, Math.round((acc[i + 2]! / a) * 255));
    out[i + 3] = Math.min(255, Math.round(a * 255));
  }
  return { width, height, data: out };
}
