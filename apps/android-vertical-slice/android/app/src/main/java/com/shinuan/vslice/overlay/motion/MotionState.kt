package com.shinuan.vslice.overlay.motion

/** 接下來的階段：進場、到邊折返、停下站立。 */
enum class SidePath { ENTER, REVERSE, STOP }

/** 側走進度（#292）。 */
data class SideWalkState(val stage: SideStage, val path: SidePath, val elapsedMs: Int = 0)

/**
 * L2 狀態（#324）：不可變資料，欄位同 `packages/motion-physics/src/state.ts`（21 個）。時間以秒保存。
 */
data class MotionState(
  val phase: MotionPhase,
  val centerXNorm: Double,
  val footYNorm: Double,
  val velocityXNormPerSec: Double,
  val velocityYNormPerSec: Double,
  val facing: Int,
  val moveDir: Int,
  val locomotion: MotionLocomotion,
  val platformId: String?,
  val screen: ScreenBounds?,
  val phaseTimerSec: Double,
  val reverseTimerSec: Double,
  val turnPauseSec: Double,
  /** 側走進度；非側走為 null。 */
  val side: SideWalkState?,
  val jumpTargetId: String?,
  val jumpTargetXNorm: Double,
  val jumpTargetFootYNorm: Double,
  val airTimeSec: Double,
  val arcTotalSec: Double,
  val airStartFootYNorm: Double?,
  val airSource: LandedSource?,
)

/** 初始狀態：初始落下；dock 線判斷在第一次 stepMotion 依 world 處理。 */
fun createMotionState(initialCenterXNorm: Double, initialFootYNorm: Double): MotionState = MotionState(
  phase = MotionPhase.FALLING,
  centerXNorm = initialCenterXNorm,
  footYNorm = initialFootYNorm,
  velocityXNormPerSec = 0.0,
  velocityYNormPerSec = 0.0,
  facing = 1,
  moveDir = 1,
  locomotion = MotionLocomotion.NONE,
  platformId = null,
  screen = null,
  phaseTimerSec = 0.0,
  reverseTimerSec = 0.0,
  turnPauseSec = 0.0,
  side = null,
  jumpTargetId = null,
  jumpTargetXNorm = initialCenterXNorm,
  jumpTargetFootYNorm = initialFootYNorm,
  airTimeSec = 0.0,
  arcTotalSec = 0.0,
  airStartFootYNorm = initialFootYNorm,
  airSource = LandedSource.FALL,
)
