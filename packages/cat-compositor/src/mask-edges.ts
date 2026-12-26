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

/** 遮罩有修整的項目，供快取識別使用；沒有修整的貓回傳空陣列，識別不變。`poseSlots`、`sideSlots` 為輸出是否可能含該類槽。 */
export function maskEdgeTags(coatPattern: string, head: string, poseSlots: boolean, sideSlots: boolean): string[] {
  return [
    ...(fadesChin(coatPattern, head) ? ['chin'] : []),
    ...(poseSlots && fraysPose(coatPattern, 'pose_loaf') ? ['loaf'] : []),
    ...(sideSlots && fraysSide(coatPattern, 'side_torso') ? ['side'] : []),
  ];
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

/** 三花與玳瑁趴成吐司時，色塊是邊界俐落的橢圓，像浮在身上。 */
export function fraysPose(coatPattern: string, variant: string): boolean {
  return (coatPattern === 'calico' || coatPattern === 'tortoiseshell') && variant === 'pose_loaf';
}

/** 側面身體（含轉身與蹲伏）與尾巴的色塊是直線多邊形；腳的色塊要與身體相接、頭與耳本來就是毛邊，都不處理。 */
export function fraysSide(coatPattern: string, part: string): boolean {
  return (coatPattern === 'calico' || coatPattern === 'tortoiseshell') && (part === 'side_torso' || part === 'side_tail');
}

/** 雜訊表（256 格，0..1）：固定種子的線性同餘數列，兩端結果相同。 */
const NOISE = (() => {
  const table = new Float64Array(256);
  let s = 391;
  for (let i = 0; i < 256; i++) {
    s = (s * 1103 + 12345) % 65536;
    table[i] = s / 65535;
  }
  return table;
})();

/** 平滑插值的二維雜訊，範圍 -1..1。座標須為非負值。 */
function noise(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const at = (i: number, j: number): number => NOISE[(i * 37 + j * 101 + seed) & 255]!;
  const top = at(xi, yi) * (1 - u) + at(xi + 1, yi) * u;
  const low = at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u;
  return (top * (1 - v) + low * v) * 2 - 1;
}

/**
 * 色塊邊緣改成順毛的毛邊：取樣位置沿毛流方向以細長雜訊錯開，再加上低頻起伏打散直邊與正圓。
 * 越靠近輪廓錯開越少，輪廓邊不會缺角。
 */
export function furEdgeMask(
  width: number,
  height: number,
  template: Uint8Array,
  offsets: Uint32Array,
  mask: Uint8Array,
): Uint8Array {
  const d = silhouetteDistance(width, height, template);
  const grid = new Int16Array(width * height).fill(-1);
  for (let j = 0; j < mask.length; j++) grid[offsets[j]! / 4] = mask[j]!;
  const unit = width / 1024;
  const range = 90 * 3 * unit;
  const out = new Uint8Array(mask.length);
  for (let j = 0; j < mask.length; j++) {
    const p = offsets[j]! / 4;
    const px = p % width;
    const py = Math.floor(p / width);
    const x = (px + 0.5) / unit;
    const y = (py + 0.5) / unit;
    // 毛流方向 (0.6, 0.8)：across 為跨毛束、along 為沿毛束的座標。
    const across = 0.8 * x - 0.6 * y + 1024;
    const along = 0.6 * x + 0.8 * y;
    const k = Math.min(1, d[p]! / range);
    const strand = noise(across / 10, along / 90, 0) * 14 + noise(across / 5, along / 60, 71) * 9;
    const dx = (noise(x / 65, y / 65, 57) * 24 + 0.6 * strand) * k;
    const dy = (noise(x / 65, y / 65, 190) * 24 + 0.8 * strand) * k;
    const sx = Math.floor((x + dx) * unit);
    const sy = Math.floor((y + dy) * unit);
    const v = sx < 0 || sy < 0 || sx >= width || sy >= height ? -1 : grid[sy * width + sx]!;
    out[j] = v < 0 ? mask[j]! : v;
  }
  return out;
}
