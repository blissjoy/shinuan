import { CORE_ANIM_INDEX_MAP, GROOM_CORE_ANIM_INDEX, LOCAL_MOTION_INDEX_MAP, RIVE_ARTBOARD_SIZE } from './constants';

/** Local visual feedback only. Fit.Contain places the square artboard in the centre. */
export type TouchRegion = 'head' | 'back' | 'tail';

/** 骨架 Artboard 邊長（體型位移以此畫布為單位）。 */
const ARTBOARD_SIZE = RIVE_ARTBOARD_SIZE.height;

/** 點擊判定所需之體型版面與目前動作（選填參數；不傳時判定範圍與體型無關）。 */
export interface TouchBodyPose {
  /** 該體型之版面位移，直接傳入 App 的 `BODY_LAYOUT_OFFSETS[body]`，本套件不另存數值。 */
  readonly offsets: { readonly otherDy: number; readonly torsoDy: number };
  /** 目前 `coreAnimIndex`（未提供視為 idle）。 */
  readonly coreAnimIndex?: number | undefined;
  /** 目前 `localMotionIndex`（非 0 時蓋過 core 動作；未提供視為 0）。 */
  readonly localMotionIndex?: number | undefined;
  /** 側面動作（6～10）的朝向，1 朝右、-1 朝左；未提供視為朝右，其他動作不使用。 */
  readonly facing?: -1 | 1 | undefined;
  /** 尾型（`appearance.tail`）；目前只有蓬鬆長尾需要另外比對尾巴範圍。 */
  readonly tail?: string | undefined;
  /** 舞台目前寫入的 `tailStateIndex`；未提供時不比對尾巴範圍。 */
  readonly tailStateIndex?: number | undefined;
  /** 體型等級（PRD §8.C.6）；未提供視為 0。變胖時身體範圍變大，等級 0（及不合法的值）不變。 */
  readonly bodyLevel?: 0 | 1 | 2 | undefined;
}

/** 以整隻姿勢圖顯示之動作：骨架不套用體型位移，判定範圍維持原樣。 */
const POSE_CORE: ReadonlySet<number> = new Set([
  CORE_ANIM_INDEX_MAP.sleep,
  CORE_ANIM_INDEX_MAP.cat_loaf,
  CORE_ANIM_INDEX_MAP.play,
  CORE_ANIM_INDEX_MAP.side_sleep,
  CORE_ANIM_INDEX_MAP.nap,
  CORE_ANIM_INDEX_MAP.stretch,
  ...Object.values(GROOM_CORE_ANIM_INDEX),
]);
const POSE_LOCAL: ReadonlySet<number> = new Set([LOCAL_MOTION_INDEX_MAP.jump_air, LOCAL_MOTION_INDEX_MAP.belly_roll]);

type Ellipse = readonly [region: TouchRegion, cx: number, cy: number, rx: number, ry: number];
/** 兩種睡姿的頭在左下方，範圍由舞台畫面量得（畫布比例，依序為臉、兩耳、背、尾），與體型無關（#382）。 */
const SLEEP_REGIONS: ReadonlyMap<number, readonly Ellipse[]> = new Map([
  [CORE_ANIM_INDEX_MAP.sleep, [
    ['head', 0.338, 0.578, 0.268, 0.232], ['head', 0.1, 0.44, 0.055, 0.075], ['head', 0.455, 0.34, 0.065, 0.075],
    ['back', 0.5, 0.77, 0.3, 0.18], ['tail', 0.85, 0.79, 0.125, 0.14],
  ]],
  [CORE_ANIM_INDEX_MAP.side_sleep, [
    ['head', 0.35, 0.71, 0.195, 0.23], ['head', 0.225, 0.53, 0.055, 0.07], ['head', 0.14, 0.8, 0.055, 0.055],
    ['back', 0.66, 0.755, 0.25, 0.17], ['tail', 0.9, 0.775, 0.11, 0.135],
  ]],
]);
/** 伸懶腰與三種理毛的頭偏左偏低（#431）；背的範圍已含變胖的身體，不另列等級。 */
const SELF_CARE_REGIONS: ReadonlyMap<number, readonly Ellipse[]> = new Map<number, readonly Ellipse[]>([
  [CORE_ANIM_INDEX_MAP.stretch, [
    ['head', 0.449, 0.672, 0.158, 0.135],
    ['head', 0.345, 0.53, 0.045, 0.07],
    ['head', 0.555, 0.53, 0.05, 0.07],
    ['tail', 0.76, 0.488, 0.105, 0.12],
    ['back', 0.6, 0.63, 0.15, 0.22],
    ['back', 0.4, 0.86, 0.17, 0.07],
  ]],
  [GROOM_CORE_ANIM_INDEX.face, [
    ['head', 0.426, 0.55, 0.205, 0.178],
    ['head', 0.29, 0.35, 0.05, 0.08],
    ['head', 0.565, 0.34, 0.05, 0.08],
    ['tail', 0.87, 0.84, 0.115, 0.085],
    ['back', 0.57, 0.78, 0.24, 0.165],
  ]],
  [GROOM_CORE_ANIM_INDEX.chest, [
    ['head', 0.433, 0.57, 0.213, 0.185],
    ['head', 0.3, 0.35, 0.05, 0.08],
    ['head', 0.575, 0.355, 0.05, 0.08],
    ['tail', 0.83, 0.835, 0.115, 0.085],
    ['back', 0.555, 0.765, 0.215, 0.175],
  ]],
  [GROOM_CORE_ANIM_INDEX.leg, [
    ['head', 0.385, 0.605, 0.203, 0.182],
    ['head', 0.21, 0.44, 0.05, 0.07],
    ['head', 0.46, 0.385, 0.055, 0.085],
    ['tail', 0.83, 0.805, 0.115, 0.085],
    ['back', 0.6, 0.7, 0.185, 0.25],
    ['back', 0.42, 0.86, 0.14, 0.07],
  ]],
]);
/** 頭不在站姿位置的整隻姿勢；打盹沿用睡覺動畫，範圍相同。 */
const POSE_REGIONS: ReadonlyMap<number, readonly Ellipse[]> = new Map([
  ...SLEEP_REGIONS,
  [CORE_ANIM_INDEX_MAP.nap, SLEEP_REGIONS.get(CORE_ANIM_INDEX_MAP.sleep)!],
  ...SELF_CARE_REGIONS,
]);

type SideGroup = 'turn_to_side' | 'side_crouch' | 'side_stand' | 'turn_to_front';
/**
 * 側面動作的範圍（#292 B4），由舞台畫面量得，只存朝右（尾巴在左）；依序取第一個命中者。
 * 轉身兩組為整段動作的聯集，含 `.riv` 內的小跳與坐姿。
 * 上背與正面的臉左側在同一位置：側面約佔轉身 450 ms 的八成，所以上背排在頭之前（#395 NB-8）。
 */
const SIDE_REGIONS: Readonly<Record<SideGroup, readonly Ellipse[]>> = {
  turn_to_side: [
    ['back', 0.385, 0.455, 0.13, 0.13],
    ['head', 0.548, 0.34, 0.25, 0.205], ['head', 0.72, 0.36, 0.195, 0.23], ['head', 0.37, 0.17, 0.05, 0.09],
    ['tail', 0.13, 0.29, 0.125, 0.17], ['tail', 0.105, 0.735, 0.105, 0.1], ['back', 0.45, 0.65, 0.3, 0.25],
    ['back', 0.68, 0.71, 0.13, 0.18], ['tail', 0.19, 0.44, 0.06, 0.1],
  ],
  side_crouch: [
    ['head', 0.71, 0.4, 0.2, 0.19], ['tail', 0.13, 0.735, 0.13, 0.11], ['back', 0.49, 0.67, 0.285, 0.235],
    ['back', 0.7, 0.69, 0.13, 0.2],
  ],
  side_stand: [
    ['head', 0.71, 0.38, 0.2, 0.215], ['tail', 0.14, 0.3, 0.12, 0.2], ['back', 0.49, 0.62, 0.33, 0.21],
    ['back', 0.48, 0.82, 0.31, 0.09],
  ],
  turn_to_front: [
    ['back', 0.385, 0.455, 0.13, 0.13],
    ['head', 0.545, 0.335, 0.25, 0.215], ['head', 0.7, 0.35, 0.21, 0.25], ['head', 0.37, 0.18, 0.05, 0.09],
    ['tail', 0.13, 0.29, 0.125, 0.17], ['tail', 0.105, 0.73, 0.105, 0.1], ['back', 0.45, 0.65, 0.3, 0.25],
    ['back', 0.68, 0.71, 0.13, 0.18], ['tail', 0.19, 0.44, 0.06, 0.1],
  ],
};
/** 短腿：上身較低，腳的位置不變。 */
const SIDE_REGIONS_SHORT: Readonly<Record<SideGroup, readonly Ellipse[]>> = {
  turn_to_side: [
    ['back', 0.385, 0.53, 0.13, 0.13],
    ['head', 0.548, 0.415, 0.25, 0.205], ['head', 0.72, 0.415, 0.195, 0.22], ['head', 0.37, 0.25, 0.05, 0.085],
    ['tail', 0.13, 0.355, 0.125, 0.175], ['tail', 0.105, 0.754, 0.105, 0.088], ['back', 0.45, 0.68, 0.3, 0.219],
    ['back', 0.68, 0.732, 0.13, 0.158], ['tail', 0.19, 0.496, 0.06, 0.088],
  ],
  side_crouch: [
    ['head', 0.71, 0.461, 0.2, 0.166], ['tail', 0.13, 0.754, 0.13, 0.096], ['back', 0.49, 0.698, 0.285, 0.206],
    ['back', 0.7, 0.715, 0.13, 0.175],
  ],
  side_stand: [
    ['head', 0.71, 0.453, 0.2, 0.215], ['tail', 0.14, 0.373, 0.12, 0.2], ['back', 0.49, 0.693, 0.33, 0.21],
    ['back', 0.48, 0.82, 0.31, 0.09],
  ],
  turn_to_front: [
    ['back', 0.385, 0.53, 0.13, 0.13],
    ['head', 0.545, 0.41, 0.25, 0.205], ['head', 0.7, 0.41, 0.21, 0.22], ['head', 0.37, 0.25, 0.05, 0.085],
    ['tail', 0.13, 0.355, 0.125, 0.175], ['tail', 0.105, 0.75, 0.105, 0.088], ['back', 0.45, 0.68, 0.3, 0.219],
    ['back', 0.68, 0.732, 0.13, 0.158], ['tail', 0.19, 0.496, 0.06, 0.088],
  ],
};
const SIDE_GROUPS: ReadonlyMap<number, SideGroup> = new Map([
  [LOCAL_MOTION_INDEX_MAP.turn_to_side, 'turn_to_side'],
  [LOCAL_MOTION_INDEX_MAP.side_crouch, 'side_crouch'],
  [LOCAL_MOTION_INDEX_MAP.side_stand, 'side_stand'],
  [LOCAL_MOTION_INDEX_MAP.side_walk, 'side_stand'],
  [LOCAL_MOTION_INDEX_MAP.turn_to_front, 'turn_to_front'],
]);

type FatEllipse = readonly [cx: number, cy: number, rx: number, ry: number];
/**
 * 變胖後多出來的身體，依序為 [等級 1, 等級 2]，由舞台畫面量得；短腿側面另存。只在原範圍全部落空時才比對，命中算背。
 * 頭、耳與尾巴在畫面上不隨等級改變。跳起與翻肚的原範圍已涵蓋變胖的身體，不另列。
 */
const FAT_BODY = {
  front: [
    [[0.5, 0.614, 0.32, 0.267], [0.5, 0.674, 0.343, 0.192]],
    [[0.5, 0.608, 0.358, 0.272], [0.5, 0.666, 0.368, 0.178]],
  ],
  sit: [
    [[0.5, 0.65, 0.32, 0.148], [0.5, 0.794, 0.229, 0.095]],
    [[0.5, 0.671, 0.341, 0.22], [0.5, 0.85, 0.204, 0.04]],
  ],
  sleep: [
    [[0.57, 0.747, 0.183, 0.164], [0.774, 0.789, 0.179, 0.088]],
    [[0.42, 0.633, 0.069, 0.145], [0.548, 0.7, 0.197, 0.147]],
  ],
  side_sleep: [
    [[0.534, 0.689, 0.337, 0.112], [0.213, 0.832, 0.146, 0.045]],
    [[0.554, 0.707, 0.247, 0.146], [0.3, 0.853, 0.228, 0.043]],
  ],
  loaf: [
    [[0.69, 0.833, 0.061, 0.062], [0.324, 0.702, 0.072, 0.185]],
    [[0.694, 0.751, 0.146, 0.144], [0.347, 0.673, 0.112, 0.226]],
  ],
  play: [
    [[0.686, 0.749, 0.06, 0.141], [0.288, 0.62, 0.086, 0.251]],
    [[0.693, 0.769, 0.057, 0.115], [0.282, 0.598, 0.091, 0.286]],
  ],
  turn: [
    [[0.287, 0.665, 0.132, 0.229], [0.782, 0.611, 0.055, 0.257]],
    [[0.272, 0.74, 0.118, 0.16], [0.784, 0.67, 0.068, 0.206]],
  ],
  side_crouch: [
    [[0.547, 0.589, 0.306, 0.186], [0.707, 0.598, 0.087, 0.104]],
    [[0.309, 0.689, 0.117, 0.188], [0.554, 0.594, 0.315, 0.2]],
  ],
  side_stand: [
    [[0.393, 0.616, 0.274, 0.232], [0.489, 0.609, 0.366, 0.216]],
    [[0.297, 0.625, 0.157, 0.24], [0.481, 0.613, 0.378, 0.244]],
  ],
  turn_short: [
    [[0.28, 0.731, 0.104, 0.166], [0.777, 0.706, 0.06, 0.162]],
    [[0.78, 0.712, 0.072, 0.164], [0.273, 0.701, 0.135, 0.199]],
  ],
  side_crouch_short: [
    [[0.498, 0.667, 0.262, 0.198], [0.764, 0.587, 0.095, 0.147]],
    [[0.554, 0.631, 0.313, 0.174], [0.522, 0.679, 0.322, 0.189]],
  ],
  side_stand_short: [
    [[0.332, 0.662, 0.164, 0.149], [0.406, 0.623, 0.228, 0.155]],
    [[0.491, 0.673, 0.351, 0.174], [0.411, 0.569, 0.198, 0.109]],
  ],
} as const satisfies Record<string, readonly [readonly FatEllipse[], readonly FatEllipse[]]>;
const FAT_BY_CORE: ReadonlyMap<number, keyof typeof FAT_BODY> = new Map<number, keyof typeof FAT_BODY>([
  [CORE_ANIM_INDEX_MAP.sit, 'sit'],
  [CORE_ANIM_INDEX_MAP.sleep, 'sleep'],
  [CORE_ANIM_INDEX_MAP.side_sleep, 'side_sleep'],
  [CORE_ANIM_INDEX_MAP.nap, 'sleep'],
  [CORE_ANIM_INDEX_MAP.cat_loaf, 'loaf'],
  [CORE_ANIM_INDEX_MAP.play, 'play'],
]);

/** 頭、背、尾判定範圍之 cy 位移（畫布比例）。坐姿尾巴在骨架另有修正，淨位移與軀幹相同。 */
function regionOffsets(pose: TouchBodyPose | undefined): { head: number; back: number; tail: number } {
  const local = pose?.localMotionIndex ?? LOCAL_MOTION_INDEX_MAP.none;
  const core = pose?.coreAnimIndex ?? CORE_ANIM_INDEX_MAP.idle;
  const isLocal = local !== LOCAL_MOTION_INDEX_MAP.none;
  if (!pose || (isLocal ? POSE_LOCAL.has(local) : POSE_CORE.has(core))) return { head: 0, back: 0, tail: 0 };
  const other = pose.offsets.otherDy / ARTBOARD_SIZE;
  const torso = pose.offsets.torsoDy / ARTBOARD_SIZE;
  return { head: other, back: torso, tail: !isLocal && core === CORE_ANIM_INDEX_MAP.sit ? torso : other };
}

export function touchRegion(x: number, y: number, width: number, height: number, pose?: TouchBodyPose): TouchRegion | null {
  const size = Math.min(width, height);
  if (!(size > 0)) return null;
  const u = (x - width / 2) / size + 0.5;
  const v = (y - height / 2) / size + 0.5;
  const hit = (px: number, cx: number, cy: number, rx: number, ry: number) =>
    ((px - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;
  const level = pose?.bodyLevel;
  // 先照原範圍判定，全部落空才比變胖的身體：頭與尾巴的範圍不會被身體蓋掉。
  const firstHit = (px: number, regions: readonly Ellipse[], fat: keyof typeof FAT_BODY | null, dy = 0) =>
    regions.find(([, cx, cy, rx, ry]) => hit(px, cx, cy, rx, ry))?.[0] ??
    (fat !== null && (level === 1 || level === 2) && FAT_BODY[fat][level - 1]!.some(([cx, cy, rx, ry]) => hit(px, cx, cy + dy, rx, ry)) ? 'back' : null);
  const local = pose?.localMotionIndex ?? LOCAL_MOTION_INDEX_MAP.none;
  const core = pose?.coreAnimIndex ?? CORE_ANIM_INDEX_MAP.idle;
  const side = SIDE_GROUPS.get(local);
  if (pose && side) {
    const short = pose.offsets.otherDy !== 0;
    const fat = side === 'turn_to_side' || side === 'turn_to_front' ? 'turn' : side;
    return firstHit(pose.facing === -1 ? 1 - u : u, (short ? SIDE_REGIONS_SHORT : SIDE_REGIONS)[side], short ? `${fat}_short` : fat);
  }
  const isLocal = local !== LOCAL_MOTION_INDEX_MAP.none;
  const whole = isLocal ? undefined : POSE_REGIONS.get(core);
  const fat = isLocal ? (POSE_LOCAL.has(local) ? null : 'front') : (FAT_BY_CORE.get(core) ?? 'front');
  if (whole) return firstHit(u, whole, FAT_BY_CORE.get(core) ?? null);
  const dy = regionOffsets(pose);
  return firstHit(u, [
    ['head', 0.5, 0.36 + dy.head, 0.29, 0.24],
    ['back', 0.5, 0.66 + dy.back, 0.29, 0.23],
    ['tail', 0.83, 0.68 + dy.tail, 0.12, 0.2],
  ], fat, dy.back);
}

export const TOUCH_REACTIONS = {
  head: { lookX: 0, lookY: 0, petTilt: 0.5, tailStateIndex: 1 },
  back: { lookX: -0.35, lookY: 0.15, petTilt: -0.35, tailStateIndex: 3 },
  tail: { lookX: 0.9, lookY: 0.35, petTilt: 0, tailStateIndex: 2 },
} as const;
