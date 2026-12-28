/**
 * L3 側走播放規則（#292 B4；契約 PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.2）。
 *
 * 把 L2 的側走階段換成 `.riv` 要播的局部動作、朝向與播放速度。
 * 純函式與純狀態，不讀時鐘、不引用 motion-physics；Kotlin 版 `SideWalkPlayback.kt` 以同一份
 * fixture（`tests/fixtures/behavior-layer/l3/side-walk.json`）比對。
 */
import { LOCAL_MOTION_INDEX_MAP, RIVE_ARTBOARD_SIZE, SIDE_WALK_SPEED_DEFAULT } from './constants';

/** 側走階段，名稱與 L2 `SideStage` 相同（由測試檢查）。 */
export const SIDE_WALK_STAGES = ['turn', 'settle', 'stride', 'return'] as const;
export type SideWalkStage = (typeof SIDE_WALK_STAGES)[number];

/** 側走期間要寫入舞台的值；此時 `coreAnimIndex` 一律寫 0（M-292-55）。 */
export interface SideWalkView {
  /** 0 只出現在轉身途中取消：L2 仍在轉回，畫面已是正面。 */
  readonly localMotionIndex: 0 | 6 | 8 | 9 | 10;
  /** 播 6 之前要先寫入。 */
  readonly turnDir: -1 | 0 | 1;
  readonly sideWalkSpeed: number;
}

export interface SideWalkInput {
  /** L2 `frame.side`；不在側走時為 `null`。 */
  readonly side: { readonly stage: SideWalkStage; readonly elapsedMs: number; readonly speedCatsPerSec: number } | null;
  /** L2 `frame.facing`。 */
  readonly facing: -1 | 1;
  /** 貓寬 ÷ 貓圖顯示邊長。 */
  readonly widthRatio: number;
}

/** 走路循環以原速播放時每秒前進的距離（1024 畫布）。 */
const STRIDE_PER_SEC = 456;

/** 腳不滑動的播放速度。負數為 0；不是有限數字時用原速（M-292-47）。 */
export function sideWalkSpeedOf(speedCatsPerSec: number, widthRatio: number): number {
  const speed = (speedCatsPerSec * widthRatio * RIVE_ARTBOARD_SIZE.width) / STRIDE_PER_SEC;
  return Number.isFinite(speed) ? Math.max(0, speed) : SIDE_WALK_SPEED_DEFAULT;
}

const STAGE_MOTION = {
  turn: LOCAL_MOTION_INDEX_MAP.turn_to_side,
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

  /** 忘記進度：減少動態、離開首頁、切到背景、換貓或拖曳時。 */
  reset(): void {
    this.stage = null;
    this.turnCancelled = false;
  }

  /** 回傳 `null` 代表離開側面，以目前姿勢補寫 `coreAnimIndex` 與 `localMotionIndex`。 */
  update({ side, facing, widthRatio }: SideWalkInput): SideWalkView | null {
    const stage = side?.stage ?? null;
    this.turnCancelled = stage === 'return' && (this.turnCancelled || this.stage === 'turn');
    this.stage = stage;
    if (side === null) return null;
    return {
      localMotionIndex: this.turnCancelled ? LOCAL_MOTION_INDEX_MAP.none : STAGE_MOTION[side.stage],
      turnDir: this.turnCancelled ? 0 : facing,
      sideWalkSpeed: side.stage === 'stride' ? sideWalkSpeedOf(side.speedCatsPerSec, widthRatio) : SIDE_WALK_SPEED_DEFAULT,
    };
  }
}
