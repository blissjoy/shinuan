import { CORE_ANIM_INDEX_MAP, LOCAL_MOTION_INDEX_MAP, RIVE_ARTBOARD_SIZE } from './constants';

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
  /** 體型等級（PRD §8.C.6）；未提供視為 0。變胖時身體範圍加寬，等級 0 不變。 */
  readonly bodyLevel?: 0 | 1 | 2 | undefined;
}

/** 等級 0～2 的身體橢圓寬度倍率，由舞台畫面量得的輪廓寬度換算。 */
const BODY_WIDEN = {
  front: [1, 1.12, 1.22],
  side: [1, 1.05, 1.08],
  sleep: [1, 1.06, 1.1],
} as const;

/** 以整隻姿勢圖顯示之動作：骨架不套用體型位移，判定範圍維持原樣。 */
const POSE_CORE: ReadonlySet<number> = new Set([
  CORE_ANIM_INDEX_MAP.sleep,
  CORE_ANIM_INDEX_MAP.cat_loaf,
  CORE_ANIM_INDEX_MAP.play,
  CORE_ANIM_INDEX_MAP.side_sleep,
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
  const level = pose?.bodyLevel ?? 0;
  // 先照原範圍判定，全部落空才用加寬的身體再比一次：頭與尾巴的範圍不會被身體蓋掉。
  const firstHit = (px: number, regions: readonly Ellipse[], widen: number) =>
    regions.find(([, cx, cy, rx, ry]) => hit(px, cx, cy, rx, ry))?.[0] ??
    (widen > 1 && regions.some(([region, cx, cy, rx, ry]) => region === 'back' && hit(px, cx, cy, rx * widen, ry)) ? 'back' : null);
  const local = pose?.localMotionIndex ?? LOCAL_MOTION_INDEX_MAP.none;
  const side = SIDE_GROUPS.get(local);
  if (pose && side) {
    const table = pose.offsets.otherDy === 0 ? SIDE_REGIONS : SIDE_REGIONS_SHORT;
    return firstHit(pose.facing === -1 ? 1 - u : u, table[side], BODY_WIDEN.side[level]);
  }
  const sleeping = local === LOCAL_MOTION_INDEX_MAP.none ? SLEEP_REGIONS.get(pose?.coreAnimIndex ?? CORE_ANIM_INDEX_MAP.idle) : undefined;
  if (sleeping) return firstHit(u, sleeping, BODY_WIDEN.sleep[level]);
  const dy = regionOffsets(pose);
  return firstHit(u, [
    ['head', 0.5, 0.36 + dy.head, 0.29, 0.24],
    ['back', 0.5, 0.66 + dy.back, 0.29, 0.23],
    ['tail', 0.83, 0.68 + dy.tail, 0.12, 0.2],
  ], BODY_WIDEN.front[level]);
}

export const TOUCH_REACTIONS = {
  head: { lookX: 0, lookY: 0, petTilt: 0.5, tailStateIndex: 1 },
  back: { lookX: -0.35, lookY: 0.15, petTilt: -0.35, tailStateIndex: 3 },
  tail: { lookX: 0.9, lookY: 0.35, petTilt: 0, tailStateIndex: 2 },
} as const;
