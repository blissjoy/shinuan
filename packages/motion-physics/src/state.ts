/**
 * L2 狀態（#324）。對呼叫端不透明、不可變、可序列化（純資料，無函式）。
 * 時間以秒保存（Kotlin stateTimer／reverseTimer／airTime 皆為秒，DesktopBehaviorEngine.kt:102、:487、:632）。
 */
import type { LandedSource, MotionPhase, ScreenBounds, SideStage } from './types';

/** 目前移動模式：用以判斷意圖改變時是否重新抽方向（DesktopBehaviorEngine.kt:486）。 */
export type MotionLocomotion = 'none' | 'walk' | 'run';

/** 側走進度；`path` 決定接下來的階段：進場、到邊折返、停下站立。 */
export interface SideWalkState {
  readonly stage: SideStage;
  readonly elapsedMs: number;
  readonly path: 'enter' | 'reverse' | 'stop';
}

export interface MotionState {
  readonly phase: MotionPhase;
  readonly centerXNorm: number;
  readonly footYNorm: number;
  /** 水平速度：空中為拋物線，走路與奔跑為目前速度（往左為負）；契約 §4 第 5.3 點 */
  readonly velocityXNormPerSec: number;
  readonly velocityYNormPerSec: number;
  readonly facing: -1 | 1;
  /** 對應 Kotlin dir（:486、:588、:596、:600） */
  readonly moveDir: -1 | 1;
  readonly locomotion: MotionLocomotion;
  /** 站立平台；空中、落下、拖曳時為 null */
  readonly platformId: string | null;
  /** 前次螢幕（偵測尺寸變更，契約 §4 第 5.3 點）；尚未 step 過為 null */
  readonly screen: ScreenBounds | null;
  /** jump_prep／landing_squash 剩餘時間（秒） */
  readonly phaseTimerSec: number;
  /** 奔跑折返剩餘時間（秒） */
  readonly reverseTimerSec: number;
  /** 折返停頓剩餘時間（秒）；大於 0 時已轉身但尚未起步（#291） */
  readonly turnPauseSec: number;
  /** 側走進度（#292）；非側走為 null */
  readonly side: SideWalkState | null;
  readonly jumpTargetId: string | null;
  readonly jumpTargetXNorm: number;
  readonly jumpTargetFootYNorm: number;
  readonly airTimeSec: number;
  readonly arcTotalSec: number;
  /** 本次空中段起點 footYNorm（計算 Landed.dropHeightRatio）；非空中為 null */
  readonly airStartFootYNorm: number | null;
  /** 本次空中段來源（D-263-42）；非空中為 null */
  readonly airSource: LandedSource | null;
}

/**
 * 建立初始狀態：對應 Kotlin start(initialCenterX, initialFootY)（DesktopBehaviorEngine.kt:212-226）
 * 之初始落下；`startFalling` 的 dock 線判斷（:551-552）在第一次 stepMotion 依 world 處理。
 */
export function createMotionState(initialCenterXNorm: number, initialFootYNorm: number): MotionState {
  return {
    phase: 'falling',
    centerXNorm: initialCenterXNorm,
    footYNorm: initialFootYNorm,
    velocityXNormPerSec: 0,
    velocityYNormPerSec: 0,
    facing: 1,
    moveDir: 1,
    locomotion: 'none',
    platformId: null,
    screen: null,
    phaseTimerSec: 0,
    reverseTimerSec: 0,
    turnPauseSec: 0,
    side: null,
    jumpTargetId: null,
    jumpTargetXNorm: initialCenterXNorm,
    jumpTargetFootYNorm: initialFootYNorm,
    airTimeSec: 0,
    arcTotalSec: 0,
    airStartFootYNorm: initialFootYNorm,
    airSource: 'fall',
  };
}
