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

/** 側面圖有修整時往上加，讓舊快取失效；頸部與耳根補修、短腿蓬鬆長尾上移（#395）。 */
export const SIDE_LOOK_TAG = 'side-4';

/** 遮罩與側面圖有修整的項目，供快取識別使用；沒有修整的輸出回傳空陣列，識別不變。`poseSlots`、`sideSlots` 為輸出是否可能含該類槽。 */
export function maskEdgeTags(coatPattern: string, head: string, poseSlots: boolean, sideSlots: boolean): string[] {
  return [
    ...(fadesChin(coatPattern, head) ? ['chin'] : []),
    ...(poseSlots && fraysPose(coatPattern, 'pose_loaf') ? ['loaf'] : []),
    ...(sideSlots ? [SIDE_LOOK_TAG] : []),
  ];
}

/** 每個像素到輪廓外最近像素的 3-4 倒角距離（像素 × 3）；圖框外不算輪廓外。`template` 為 RGBA，只讀 Alpha。 */
export function silhouetteDistance(width: number, height: number, template: Uint8Array): Int32Array {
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

/**
 * 三花與玳瑁趴成吐司、理毛時，色塊是邊界平滑的橢圓，像浮在身上。值為毛邊處理到的高度（1024 座標）：
 * 舔胸口、抬後腿的下方色塊緊貼腿的輪廓，錯開會漏到隔壁。理毛是新增的圖，沒有舊快取，不另加識別。
 */
const POSE_FRAY_UNTIL: Readonly<Record<string, number>> = {
  pose_loaf: 9999,
  pose_groom_face: 9999,
  pose_groom_chest: 740,
  pose_groom_leg: 790,
};

/** 姿勢圖色塊的毛邊處理到哪個高度；0 為不處理。 */
export function fraysPose(coatPattern: string, variant: string): number {
  return coatPattern === 'calico' || coatPattern === 'tortoiseshell' ? (POSE_FRAY_UNTIL[variant] ?? 0) : 0;
}

/**
 * 側面零件的毛束大小（1024 座標的倍率）：骨架縮小顯示的零件放大毛束，畫面上才與身體一致（#395）。
 * 耳朵的色塊本來就是毛邊，不處理。
 */
const SIDE_FRAY: Readonly<Record<string, number>> = {
  side_torso: 1,
  side_tail: 1,
  side_head: 1.3,
  side_arm_near: 2,
  side_arm_far: 2,
  side_leg_near: 2,
  side_leg_far: 2,
};

/** 側面三花與玳瑁的色塊是直線多邊形或正圓；回傳毛束大小，0 為不處理。 */
export function fraysSide(coatPattern: string, part: string): number {
  return coatPattern === 'calico' || coatPattern === 'tortoiseshell' ? (SIDE_FRAY[part] ?? 0) : 0;
}

/** 側面臉頰的色塊本來就是毛邊，再錯開會糊掉：頭部只處理到這個高度（1024 座標）。 */
export const HEAD_FRAY_UNTIL = 570;

/**
 * 短腿近側腳的遮罩上半是身體色塊的延伸，但腳比原圖低，會在身體下緣多出一條色帶（1024 座標）。
 * 橘塊在 `drop` 以上不上色；後腳深色塊上移 `LEG_LIFT` 與身體相接，`legCut` 以下是小腿自己的色塊，不移動。
 */
const SHORT_LIMB_DROP: Readonly<Record<string, number>> = { side_leg_near__short_legs: 660, side_arm_near__short_legs: 590 };
const LEG_LIFT = 118;
/** 界線兩側的淡出寬度。 */
const LIMB_FADE = 30;

/** 界線由左側（緊接小腿色塊）的 640 斜降到 690。 */
function legCut(x: number): number {
  return 640 + 50 * Math.min(1, Math.max(0, (x - 430) / 60));
}

/** 側面色塊的位置修正（#395）；不需修正時原樣回傳。`key` 為 `零件__變體`。 */
export function placeSidePatch(
  key: string,
  maskName: string,
  width: number,
  height: number,
  offsets: Uint32Array,
  mask: Uint8Array,
): Uint8Array {
  const unit = width / 1024;
  const drop = SHORT_LIMB_DROP[key];
  if (drop === undefined) return mask;
  const ramp = (v: number): number => Math.min(1, Math.max(0, v / LIMB_FADE));
  if (maskName === 'mask_calico_patch_a') {
    return mask.map((v, j) => Math.floor(v * ramp((Math.floor(offsets[j]! / 4 / width) + 0.5) / unit - drop) + 0.5));
  }
  if (key !== 'side_leg_near__short_legs') return mask;
  const lift = Math.floor(LEG_LIFT * unit);
  const grid = new Int16Array(width * height).fill(-1);
  for (let j = 0; j < mask.length; j++) grid[offsets[j]! / 4] = mask[j]!;
  return mask.map((v, j) => {
    const p = offsets[j]! / 4;
    const y = (Math.floor(p / width) + 0.5) / unit;
    // 玳瑁的遮罩沒有小腿色塊，整塊上移。
    const cut = maskName === 'mask_tortoiseshell' ? 1024 : legCut(((p % width) + 0.5) / unit);
    const from = p + lift * width < grid.length ? grid[p + lift * width]! : 0;
    // 來源落在線稿或輪廓外：色塊內部沿用原值，下緣留白。
    const moved = from >= 0 ? from : y < 500 ? v : 0;
    return Math.floor(Math.max(moved * ramp(cut - y - LEG_LIFT), v * ramp(y - cut)) + 0.5);
  });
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
export function noise(x: number, y: number, seed: number): number {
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
 * 越靠近輪廓錯開越少，輪廓邊不會缺角。`size` 為毛束大小倍率；`until`（1024 座標）以下逐漸不錯開；同一張圖有多個遮罩時傳入 `d` 共用距離。
 */
export function furEdgeMask(
  width: number,
  height: number,
  template: Uint8Array,
  offsets: Uint32Array,
  mask: Uint8Array,
  size = 1,
  until = 9999,
  d: Int32Array = silhouetteDistance(width, height, template),
): Uint8Array {
  const grid = new Int16Array(width * height).fill(-1);
  for (let j = 0; j < mask.length; j++) grid[offsets[j]! / 4] = mask[j]!;
  const unit = (width / 1024) * size;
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
    const k = Math.min(1, d[p]! / range) * Math.min(1, Math.max(0, (until - py / (width / 1024)) / 60));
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

/**
 * 標準圓頭朝右時，頭頂與臉頰的橘塊黏成一塊；正面兩塊之間有白毛（#395）。
 * 在毛邊處理之後開一道左寬右尖的白毛間隔，止於眼角前；上下緣各自起伏，不會一起偏移成鋸齒。
 */
export function cheekGapMask(key: string, maskName: string, width: number, offsets: Uint32Array, mask: Uint8Array): Uint8Array {
  if (key !== 'side_head__standard_round' || maskName !== 'mask_calico_patch_a') return mask;
  const unit = width / 1024;
  return mask.map((v, j) => {
    const p = offsets[j]! / 4;
    const x = ((p % width) + 0.5) / unit;
    const y = (Math.floor(p / width) + 0.5) / unit;
    if (v === 0 || x >= 460 || y < 420 || y > 560) return v;
    const u = Math.min(1, (460 - x) / 110);
    const half = 26 * u * (2 - u);
    const off = y - 494 - 6 * noise(x / 60, 0.5, 23);
    const across = 0.8 * x - 0.6 * y + 1024;
    const along = 0.6 * x + 0.8 * y;
    const seed = off < 0 ? 0 : 71;
    const strand = 0.7 * noise(across / 10, along / 90, seed) + 0.3 * noise(across / 5, along / 60, seed + 40);
    const e = Math.abs(off) - half - strand * 0.6 * Math.min(half, 14);
    const t = Math.min(1, Math.max(0, e / 10 + 0.5));
    return Math.floor(v * (1 - (1 - t) * Math.min(1, half / 6)) + 0.5);
  });
}
