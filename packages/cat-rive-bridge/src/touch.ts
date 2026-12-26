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
