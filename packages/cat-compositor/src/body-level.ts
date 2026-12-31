/**
 * 體型等級外觀（D-HL-24）：各圖層合成完成後，把身體加寬、肚子加大。
 *
 * 毛底、花紋與線稿已在同一張圖上，所以會一起變形。頭、臉、耳不處理。等級 0 直接交回原圖。
 * Android 原生合成（Kotlin）須與本檔逐位元一致：只用雙精度四則運算與 floor，運算順序不可更動。
 */

import type { BodyLevel } from '../../contracts/src/index';
import type { RivSlotName } from './constants';
import type { RgbaImage } from './raster';

type Points = readonly (readonly [number, number])[];

/** 等級 2 的變形量；座標以 1024 見方的畫布為準。 */
interface Fit {
  /** [原 y, 新 y]。 */
  readonly y: Points;
  /** [新 y, 左右放大倍率]。 */
  readonly s: Points;
  /** 左右放大時不動的 x。 */
  readonly ax: number;
  /** 整張圖左右平移。 */
  readonly dx?: number;
  /** 輸出畫布四邊各加寬多少。Rive 以圖片中心定位，四邊等量加寬不影響位置。 */
  readonly pad?: number;
}

const still: Points = [[0, 0], [1024, 1024]];

const torso: Fit = {
  ax: 512, pad: 128,
  y: [[0, 0], [500, 510], [939, 972], [1024, 1057]],
  s: [[95, 1], [230, 1.04], [430, 1.27], [660, 1.38], [860, 1.38], [972, 1.3]],
};
/** 腳掌（y 740 以下）幾乎不加寬：正面坐姿的腳掌會蓋到尾巴根部。 */
const leg = (ax: number): Fit => ({
  ax, pad: 128,
  y: [[60, -53], [188, 82], [500, 460], [836, 836], [1024, 1024]],
  s: [[80, 1.24], [540, 1.26], [650, 1.2], [760, 1.02]],
});
const arm = (ax: number, dx: number): Fit => ({ ax, dx, y: still, s: [[105, 1.1], [700, 1.1], [926, 1.05]] });
const sideTorso: Fit = {
  ax: 512,
  y: [[0, -22], [355, 333], [430, 411], [620, 632], [826, 880], [1024, 1060]],
  s: [[380, 1.05], [620, 1.08], [860, 1.06]],
};
const sideLimb = (ax: number): Fit => ({ ax, y: still, s: [[250, 1.15], [600, 1.14], [920, 1.04]] });
const sidePose: Fit = {
  ax: 512,
  y: [[0, -12], [400, 388], [600, 606], [770, 812], [930, 930], [1024, 1024]],
  s: [[380, 1.03], [600, 1.1], [800, 1.1], [930, 1.03]],
};

const FITS: Readonly<Partial<Record<RivSlotName, Fit>>> = Object.freeze({
  slot_body_torso: torso,
  slot_chest_ruff: torso,
  slot_leg_L: leg(416),
  slot_leg_R: leg(608),
  slot_arm_L: arm(231, -44),
  slot_arm_R: arm(793, 44),
  slot_side_torso: sideTorso,
  slot_side_chest_ruff: sideTorso,
  slot_side_leg_near: sideLimb(500),
  slot_side_leg_far: sideLimb(490),
  slot_side_arm_near: sideLimb(507),
  slot_side_arm_far: sideLimb(507),
  slot_side_pose_turn_15: sidePose,
  slot_side_pose_turn_34: sidePose,
  slot_side_pose_turn_profile: sidePose,
  slot_side_pose_side_crouch: sidePose,
  slot_pose_loaf: { ax: 380, y: [[0, -92], [300, 208], [560, 515], [810, 810], [1024, 1024]], s: [[210, 1.08], [560, 1.12], [810, 1.12]] },
  slot_pose_sleep_curl: { ax: 380, y: [[0, -95], [290, 195], [550, 505], [805, 805], [1024, 1024]], s: [[195, 1.07], [550, 1.1], [810, 1.08]] },
  slot_pose_side_sleep: { ax: 512, y: [[0, -48], [370, 322], [520, 505], [650, 668], [725, 725], [1024, 1024]], s: [[0, 1], [1024, 1]] },
  slot_pose_belly_roll: { ax: 512, y: [[0, -90], [200, 120], [560, 520], [890, 890], [1024, 1024]], s: [[120, 1.04], [560, 1.08], [890, 1.06]] },
  slot_pose_play: { ax: 440, y: [[0, -58], [240, 182], [520, 495], [810, 810], [1024, 1024]], s: [[180, 1.06], [560, 1.06], [810, 1.03]] },
  slot_pose_jump_leap: { ax: 512, y: [[0, -14], [260, 246], [450, 425], [680, 725], [870, 870], [1024, 1024]], s: [[0, 1], [1024, 1]] },
  slot_pose_stretch: { ax: 480, y: [[0, -60], [120, 60], [520, 490], [945, 945], [1024, 1024]], s: [[60, 1.06], [560, 1.08], [945, 1.03]] },
  // 理毛：頸部（y 320 以上）與舉起的腳掌不動，頭與舔的位置才對得上；尾根附近收窄，避免蓋住尾巴。
  slot_pose_groom_face: { ax: 400, y: still, s: [[320, 1], [420, 1.07], [600, 1.14], [700, 1.11], [825, 1.03]] },
  slot_pose_groom_chest: { ax: 400, y: still, s: [[320, 1], [440, 1.07], [640, 1.15], [760, 1.12], [935, 1.03]] },
  slot_pose_groom_leg: { ax: 400, y: still, s: [[320, 1], [440, 1.06], [640, 1.14], [740, 1.11], [910, 1.03]] },
});

/** 會隨體型等級改變的圖層。 */
export const BODY_LEVEL_SLOTS: readonly RivSlotName[] = Object.freeze(Object.keys(FITS) as RivSlotName[]);

/** 等級 1、2 的變形強度。 */
const STRENGTH: Readonly<Record<BodyLevel, number>> = Object.freeze({ 0: 0, 1: 0.55, 2: 1 });

interface BodyLimit {
  /** 左右加寬的比例：正面身體與胸毛、姿勢圖。原圖越寬，離畫布邊越近，可加寬的比例越小。 */
  readonly torsoWiden: number;
  readonly poseWiden: number;
  /**
   * 往下移動的比例：正面、側面的身體與胸毛；負值是往上收。
   * 同一張圖也用於走路與奔跑，肚子不可低於抬起的前腳，也不可碰到地面。
   */
  readonly frontDrop: number;
  readonly sideDrop: number;
  /** 兩條後腿各往外移多少：短腿的腿細，須外移才蓋得住加寬後的身體。 */
  readonly legOut: number;
}
const NORMAL_LIMIT: BodyLimit = { torsoWiden: 1, poseWiden: 1, frontDrop: -0.15, sideDrop: 0.45, legOut: 0 };
const LIMITS: ReadonlyMap<string, BodyLimit> = new Map([
  ['normal', NORMAL_LIMIT],
  ['short_legs', { torsoWiden: 0.55, poseWiden: 1, frontDrop: -0.2, sideDrop: 0, legOut: 45 }],
  ['chubby', { torsoWiden: 0.6, poseWiden: 0.6, frontDrop: -0.15, sideDrop: 0.35, legOut: 0 }],
  ['large_fluffy', { torsoWiden: 0.64, poseWiden: 0.7, frontDrop: -0.15, sideDrop: 0.35, legOut: 0 }],
  ['giant_fluffy', { torsoWiden: 0.9, poseWiden: 0.5, frontDrop: -0.15, sideDrop: 0.35, legOut: 0 }],
]);

/** 變形規則的版本；改動上面任何數值時必須更新，讓舊快取失效。 */
export const BODY_FIT_TAG = 'fat-1';

/** 只有 1、2 有效果；其餘一律視為 0。 */
export function normalizeBodyLevel(level: unknown): BodyLevel {
  return level === 1 || level === 2 ? level : 0;
}

/** App 端快取識別：等級 0 沿用原識別；等級 1、2 加上等級與變形規則版本。 */
export function bodyLevelCacheId(baseId: string, level: BodyLevel | undefined): string {
  const n = normalizeBodyLevel(level);
  return n === 0 ? baseId : `${baseId}|body-${n}-${BODY_FIT_TAG}`;
}

/** 單調的三次內插；兩端以外依 `outside` 的斜率延伸。 */
function curve(p: Points, v: number, outside: number): number {
  const first = p[0]!;
  const last = p[p.length - 1]!;
  if (v <= first[0]) return first[1] + outside * (v - first[0]);
  if (v >= last[0]) return last[1] + outside * (v - last[0]);
  let i = 0;
  while (v > p[i + 1]![0]) i++;
  const [x0, y0] = p[i]!;
  const [x1, y1] = p[i + 1]!;
  const h = x1 - x0;
  const t = (v - x0) / h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * tangent(p, i) + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * tangent(p, i + 1)
  );
}

/** 控制點的切線：兩側斜率的調和平均；方向相反時為 0，端點用單側斜率。 */
function tangent(p: Points, j: number): number {
  const slope = (a: number): number => (p[a + 1]![1] - p[a]![1]) / (p[a + 1]![0] - p[a]![0]);
  if (j === 0) return slope(0);
  if (j === p.length - 1) return slope(j - 1);
  const l = slope(j - 1);
  const r = slope(j);
  return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
}

/**
 * 依體型等級變形一張合成完成的圖。等級 0、不處理的圖層與 1×1 透明圖交回同一個物件。
 * `body` 為回退後的體型變體。輸出尺寸可能大於輸入（見 `Fit.pad`）。
 */
export function fitBodyLevel(src: RgbaImage, slot: RivSlotName, level: BodyLevel, body: string): RgbaImage {
  const fit = FITS[slot];
  const k = STRENGTH[level];
  if (!fit || k === 0 || src.width <= 1) return src;

  const limit = LIMITS.get(body) ?? NORMAL_LIMIT;
  const widen = k * (fit === torso ? limit.torsoWiden : slot.startsWith('slot_pose_') ? limit.poseWiden : 1);
  const drop = k * (fit === torso ? limit.frontDrop : fit === sideTorso ? limit.sideDrop : 1);
  // 由新 y 反查原 y。只有往下的移動量受 drop 限制，往上的照等級強度。
  const back: Points = fit.y.map(([from, to]) => [from + (to - from) * (to > from ? drop : k), from] as const);

  const { width, height } = src;
  const unit = width / 1024;
  const pad = Math.floor((fit.pad ?? 0) * unit + 0.5);
  const outWidth = width + 2 * pad;
  const outHeight = height + 2 * pad;
  const data = new Uint8Array(outWidth * outHeight * 4);
  // 一次複製整個像素；只有未對齊的檢視才需要先複製一份。
  const bytes = src.data.byteOffset % 4 === 0 ? src.data : new Uint8Array(src.data);
  const from = new Uint32Array(bytes.buffer, bytes.byteOffset, width * height);
  const to = new Uint32Array(data.buffer);
  const dx = slot === 'slot_leg_L' ? -limit.legOut : slot === 'slot_leg_R' ? limit.legOut : (fit.dx ?? 0);
  const center = (fit.ax + dx * k) * unit;

  for (let y = 0; y < outHeight; y++) {
    const v = (y - pad + 0.5) / unit;
    const sy = Math.floor(curve(back, v, 1) * unit);
    if (sy < 0 || sy >= height) continue;
    const step = 1 / (1 + (curve(fit.s, v, 0) - 1) * widen);
    const start = fit.ax * unit + (0.5 - pad - center) * step;
    for (let x = 0; x < outWidth; x++) {
      const sx = Math.floor(start + x * step);
      if (sx >= 0 && sx < width) to[y * outWidth + x] = from[sy * width + sx]!;
    }
  }
  return { width: outWidth, height: outHeight, data };
}
