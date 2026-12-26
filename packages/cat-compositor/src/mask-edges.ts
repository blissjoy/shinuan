/**
 * 花色遮罩的邊緣修整（#391 美術修正）：只調整上色用的遮罩，不改素材、遺傳資料與存檔。
 * Kotlin 對應檔為 `MaskEdges.kt`，兩份須同步。
 */

/** 淡出寬度（1024 座標）與最外圈保留的白毛比例。 */
const CHIN_FADE = 14;
const CHIN_EDGE = 0.15;

/** 標準圓頭的燕尾遮罩到輪廓最外圈仍是全白，下巴下緣因此出現亮白鋸齒；其他頭型的遮罩本來就會淡出。 */
export function fadesChin(coatPattern: string, head: string): boolean {
  return coatPattern === 'bicolor_tuxedo' && head === 'standard_round';
}

/** 遮罩有修整的項目，供快取識別使用；沒有修整的貓回傳空陣列，識別不變。 */
export function maskEdgeTags(coatPattern: string, head: string): string[] {
  return fadesChin(coatPattern, head) ? ['chin'] : [];
}

/** 每個像素到輪廓外最近像素的 3-4 倒角距離（像素 × 3）；圖框外不算輪廓外。`template` 為 RGBA，只讀 Alpha。 */
function silhouetteDistance(width: number, height: number, template: Uint8Array): Int32Array {
  const n = width * height;
  const d = new Int32Array(n);
  for (let i = 0; i < n; i++) d[i] = template[i * 4 + 3]! < 128 ? 0 : 1 << 20;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let v = d[i]!;
      if (x > 0) v = Math.min(v, d[i - 1]! + 3);
      if (y > 0) {
        v = Math.min(v, d[i - width]! + 3);
        if (x > 0) v = Math.min(v, d[i - width - 1]! + 4);
        if (x < width - 1) v = Math.min(v, d[i - width + 1]! + 4);
      }
      d[i] = v;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let v = d[i]!;
      if (x < width - 1) v = Math.min(v, d[i + 1]! + 3);
      if (y < height - 1) {
        v = Math.min(v, d[i + width]! + 3);
        if (x < width - 1) v = Math.min(v, d[i + width + 1]! + 4);
        if (x > 0) v = Math.min(v, d[i + width - 1]! + 4);
      }
      d[i] = v;
    }
  }
  return d;
}

/** 遮罩越靠近輪廓越淡，讓外圈露出主色。 */
export function chinFadeMask(
  width: number,
  height: number,
  template: Uint8Array,
  offsets: Uint32Array,
  mask: Uint8Array,
): Uint8Array {
  const d = silhouetteDistance(width, height, template);
  const range = (CHIN_FADE * 3 * width) / 1024;
  const out = new Uint8Array(mask.length);
  for (let j = 0; j < mask.length; j++) {
    const t = Math.min(1, d[offsets[j]! / 4]! / range);
    out[j] = Math.floor(mask[j]! * (CHIN_EDGE + (1 - CHIN_EDGE) * t * t * (3 - 2 * t)) + 0.5);
  }
  return out;
}
