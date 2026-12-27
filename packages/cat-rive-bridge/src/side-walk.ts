/**
 * L3 側走播放規則（#292 B4；契約 PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.2）。
 *
 * 把 L2 的側走階段換成 `.riv` 要播的局部動作、朝向、播放速度，以及播放端另外移動整隻貓的高度。
 * 純函式與純狀態，不讀時鐘、不引用 motion-physics；Kotlin 版 `SideWalkPlayback.kt` 以同一份
 * fixture（`tests/fixtures/behavior-layer/l3/side-walk.json`）比對。
 */
import { LOCAL_MOTION_INDEX_MAP, RIVE_ARTBOARD_SIZE, SIDE_WALK_SPEED_DEFAULT } from './constants';

/** 側走階段，名稱與 L2 `SideStage` 相同（由測試檢查）。 */
export const SIDE_WALK_STAGES = ['rise', 'turn', 'crouch', 'settle', 'stride', 'return'] as const;
export type SideWalkStage = (typeof SIDE_WALK_STAGES)[number];

/** 側走期間要寫入舞台的值；此時 `coreAnimIndex` 一律寫 0（M-292-55）。 */
export interface SideWalkView {
  /** 0 只出現在轉身途中取消：L2 仍在轉回，畫面已是正面。 */
  readonly localMotionIndex: 0 | 2 | 6 | 7 | 8 | 9 | 10;
  /** 播 6 之前要先寫入。 */
  readonly turnDir: -1 | 0 | 1;
  readonly sideWalkSpeed: number;
  /** 外加高度，以貓圖邊長為 1，向上為正；不含 `.riv` 內的小跳與腳底補償。 */
  readonly lift: number;
}

export interface SideWalkInput {
  /** L2 `frame.side`；不在側走時為 `null`。 */
  readonly side: { readonly stage: SideWalkStage; readonly elapsedMs: number; readonly speedCatsPerSec: number } | null;
  /** L2 `frame.facing`。 */
  readonly facing: -1 | 1;
  /** 距上次更新的毫秒數，只用來放下高度。 */
  readonly dtMs: number;
  /** 貓寬 ÷ 貓圖顯示邊長。 */
  readonly widthRatio: number;
  /** 貓圖上方可用的空間（貓圖邊長為 1），以貓站在地面、尚未加高時計算；未提供代表不限。 */
  readonly maxLift?: number | undefined;
}

export interface SideWalkOutput {
  /** `null` 代表離開側面，以目前姿勢補寫 `coreAnimIndex` 與 `localMotionIndex`。 */
  readonly view: SideWalkView | null;
  /** 外加高度；離開側面後仍可能大於 0，要繼續更新到 0。 */
  readonly lift: number;
}

type Curve = readonly (readonly [ms: number, height: number])[];
/** `.riv` 內的小跳高度（1024 畫布，向上為正），與 `l3/side-hop.json` 相同；影格之間線性內插。 */
export const SIDE_HOP_CURVES: Readonly<Record<6 | 10, Curve>> = {
  6: [
    [0, 0], [16.67, 0], [33.33, 0], [50, 0], [66.67, 0], [83.33, 0], [100, 0],
    [116.67, 2.204], [133.33, 8.296], [150, 17.5], [166.67, 29.037], [183.33, 42.13], [200, 56], [216.67, 69.87],
    [233.33, 82.963], [250, 94.5], [266.67, 103.704], [283.33, 109.796], [300, 112], [316.67, 109.714], [333.33, 102.857],
    [350, 91.429], [366.67, 75.429], [383.33, 54.857], [400, 29.714], [416.67, 0], [433.33, 0], [450, 0],
  ],
  10: [
    [0, 0], [16.67, 0], [33.33, 0], [50, 0], [66.67, 29.714], [83.33, 54.857], [100, 75.429],
    [116.67, 91.429], [133.33, 102.857], [150, 109.714], [166.67, 112], [183.33, 109.391], [200, 102.239], [216.67, 91.552],
    [233.33, 78.341], [250, 63.615], [266.67, 48.385], [283.33, 33.659], [300, 20.448], [316.67, 9.761], [333.33, 2.609],
    [350, 0], [366.67, 0], [383.33, 0], [400, 0], [416.67, 0], [433.33, 0], [450, 0],
  ],
};

/** `.riv` 小跳最高值，與總跳高 330 的差由播放端補上（M-292-49）。 */
const RIV_HOP_MAX = 112;
const TOTAL_HOP_MAX = 330;
/** 外加高度最高值，以貓圖邊長為 1；一般與短腿體型相同（M-292-56）。 */
export const SIDE_LIFT_MAX = (TOTAL_HOP_MAX - RIV_HOP_MAX) / RIVE_ARTBOARD_SIZE.height;
/** 中途取消時放下的時間（M-292-54）。 */
export const SIDE_LIFT_RELEASE_MS = 150;
/** 只在離地時加高，其餘時段會出現灰塵。 */
const LIFT_WINDOW_MS = { 6: [100, 450], 10: [50, 333] } as const;
/** 走路循環以原速播放時每秒前進的距離（1024 畫布）。 */
const STRIDE_PER_SEC = 456;

/** 腳不滑動的播放速度。負數為 0；不是有限數字時用原速（M-292-47）。 */
export function sideWalkSpeedOf(speedCatsPerSec: number, widthRatio: number): number {
  const speed = (speedCatsPerSec * widthRatio * RIVE_ARTBOARD_SIZE.width) / STRIDE_PER_SEC;
  return Number.isFinite(speed) ? Math.max(0, speed) : SIDE_WALK_SPEED_DEFAULT;
}

/** 動作 6、10 在該時間的外加高度；空間不足時整條曲線等比例縮小。其他動作為 0。 */
export function sideHopLift(localMotionIndex: number, elapsedMs: number, maxLift: number = SIDE_LIFT_MAX): number {
  if (localMotionIndex !== 6 && localMotionIndex !== 10) return 0;
  const [from, to] = LIFT_WINDOW_MS[localMotionIndex];
  if (!(elapsedMs >= from && elapsedMs <= to && maxLift > 0)) return 0;
  const curve = SIDE_HOP_CURVES[localMotionIndex];
  const i = curve.findIndex(([ms]) => ms >= elapsedMs);
  const [t1, h1] = curve[i]!;
  const [t0, h0] = curve[i - 1]!;
  const height = h0 + ((h1 - h0) * (elapsedMs - t0)) / (t1 - t0);
  return (height / RIV_HOP_MAX) * Math.min(maxLift, SIDE_LIFT_MAX);
}

const STAGE_MOTION = {
  rise: LOCAL_MOTION_INDEX_MAP.jump_prep,
  turn: LOCAL_MOTION_INDEX_MAP.turn_to_side,
  crouch: LOCAL_MOTION_INDEX_MAP.side_crouch,
  settle: LOCAL_MOTION_INDEX_MAP.side_stand,
  stride: LOCAL_MOTION_INDEX_MAP.side_walk,
  return: LOCAL_MOTION_INDEX_MAP.turn_to_front,
} as const satisfies Record<SideWalkStage, SideWalkView['localMotionIndex']>;

/**
 * 每次推進 L2 後呼叫一次 {@link update}。
 *
 * 會記住上一階段：`turn` 直接接 `return` 代表轉身途中取消，這段 `return` 維持正面。
 */
export class SideWalkPlayback {
  private stage: SideWalkStage | null = null;
  private turnCancelled = false;
  private current = 0;
  /** 放下的起始高度與已過時間；`null` 代表不在放下。 */
  private release: { from: number; ms: number } | null = null;

  /** 目前的外加高度。 */
  get lift(): number {
    return this.current;
  }

  /** 立即歸零並忘記進度：減少動態、離開首頁、切到背景、換貓，或拖曳已把高度併入貓的位置之後。 */
  reset(): void {
    this.stage = null;
    this.turnCancelled = false;
    this.current = 0;
    this.release = null;
  }

  update(input: SideWalkInput): SideWalkOutput {
    const { side, facing } = input;
    const stage = side?.stage ?? null;
    this.turnCancelled = stage === 'return' && (this.turnCancelled || this.stage === 'turn');
    const interrupted = (stage === null && this.stage !== null) || this.turnCancelled;
    this.stage = stage;

    const motion = stage === null || this.turnCancelled ? LOCAL_MOTION_INDEX_MAP.none : STAGE_MOTION[stage];
    if (interrupted && this.release === null) this.release = { from: this.current, ms: 0 };
    if (side && (motion === LOCAL_MOTION_INDEX_MAP.turn_to_side || motion === LOCAL_MOTION_INDEX_MAP.turn_to_front)) this.release = null;
    this.current = this.release ? this.lower(this.release, input.dtMs) : sideHopLift(motion, side?.elapsedMs ?? 0, input.maxLift);

    if (side === null) return { view: null, lift: this.current };
    const front = motion === LOCAL_MOTION_INDEX_MAP.none || motion === LOCAL_MOTION_INDEX_MAP.jump_prep;
    const view: SideWalkView = {
      localMotionIndex: motion,
      turnDir: front ? 0 : facing,
      sideWalkSpeed: stage === 'stride' ? sideWalkSpeedOf(side.speedCatsPerSec, input.widthRatio) : SIDE_WALK_SPEED_DEFAULT,
      lift: this.current,
    };
    return { view, lift: this.current };
  }

  /** 由放下前的高度線性降到 0。 */
  private lower(release: { from: number; ms: number }, dtMs: number): number {
    if (dtMs > 0) release.ms += dtMs;
    const left = 1 - release.ms / SIDE_LIFT_RELEASE_MS;
    if (release.from > 0 && left > 0) return release.from * left;
    // 取消後的 return 還沒播完時保留紀錄，避免重新計時
    if (!this.turnCancelled) this.release = null;
    return 0;
  }
}
