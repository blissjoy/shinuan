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
}

/** 以整隻姿勢圖顯示之動作：骨架不套用體型位移，判定範圍維持原樣。 */
const POSE_CORE: ReadonlySet<number> = new Set([
  CORE_ANIM_INDEX_MAP.sleep,
  CORE_ANIM_INDEX_MAP.cat_loaf,
  CORE_ANIM_INDEX_MAP.play,
  CORE_ANIM_INDEX_MAP.side_sleep,
]);
const POSE_LOCAL: ReadonlySet<number> = new Set([LOCAL_MOTION_INDEX_MAP.jump_air, LOCAL_MOTION_INDEX_MAP.belly_roll]);

/** 側面動作（6～10）的點擊範圍先沿用坐姿（M-292-48）。 */
const SIT_RANGE_LOCAL: ReadonlySet<number> = new Set([
  LOCAL_MOTION_INDEX_MAP.turn_to_side,
  LOCAL_MOTION_INDEX_MAP.side_crouch,
  LOCAL_MOTION_INDEX_MAP.side_stand,
  LOCAL_MOTION_INDEX_MAP.side_walk,
  LOCAL_MOTION_INDEX_MAP.turn_to_front,
]);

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

/** 頭、背、尾判定範圍之 cy 位移（畫布比例）。坐姿尾巴在骨架另有修正，淨位移與軀幹相同。 */
function regionOffsets(pose: TouchBodyPose | undefined): { head: number; back: number; tail: number } {
  const rawLocal = pose?.localMotionIndex ?? LOCAL_MOTION_INDEX_MAP.none;
  const asSit = SIT_RANGE_LOCAL.has(rawLocal);
  const local = asSit ? LOCAL_MOTION_INDEX_MAP.none : rawLocal;
  const core = asSit ? CORE_ANIM_INDEX_MAP.sit : (pose?.coreAnimIndex ?? CORE_ANIM_INDEX_MAP.idle);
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
  const inside = (cx: number, cy: number, rx: number, ry: number) =>
    ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;
  const sleeping = (pose?.localMotionIndex ?? LOCAL_MOTION_INDEX_MAP.none) === LOCAL_MOTION_INDEX_MAP.none
    ? SLEEP_REGIONS.get(pose?.coreAnimIndex ?? CORE_ANIM_INDEX_MAP.idle)
    : undefined;
  if (sleeping) return sleeping.find(([, cx, cy, rx, ry]) => inside(cx, cy, rx, ry))?.[0] ?? null;
  const dy = regionOffsets(pose);
  if (inside(0.5, 0.36 + dy.head, 0.29, 0.24)) return 'head';
  if (inside(0.5, 0.66 + dy.back, 0.29, 0.23)) return 'back';
  if (inside(0.83, 0.68 + dy.tail, 0.12, 0.2)) return 'tail';
  return null;
}

export const TOUCH_REACTIONS = {
  head: { lookX: 0, lookY: 0, petTilt: 0.5, tailStateIndex: 1 },
  back: { lookX: -0.35, lookY: 0.15, petTilt: -0.35, tailStateIndex: 3 },
  tail: { lookX: 0.9, lookY: 0.35, petTilt: 0, tailStateIndex: 2 },
} as const;
