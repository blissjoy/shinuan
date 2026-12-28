package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.SideFrame
import com.shinuan.vslice.overlay.motion.SideStage
import kotlin.math.max

// L3 側走播放規則（#292 B4），與 `packages/cat-rive-bridge/src/side-walk.ts` 同規則，
// 以 `tests/fixtures/behavior-layer/l3/side-walk.json` 對照。

/**
 * 側走期間要寫入舞台的值；此時 `coreAnimIndex` 一律寫 0（M-292-55）。
 *
 * @param localMotionIndex 0、6、8～10；0 只出現在轉身途中取消：L2 仍在轉回，畫面已是正面。
 * @param turnDir -1、0、1；播 6 之前要先寫入。
 */
internal data class SideWalkView(val localMotionIndex: Int, val turnDir: Int, val sideWalkSpeed: Double)

private const val ARTBOARD_SIZE = 1024.0

private const val LOCAL_NONE = 0
private const val LOCAL_TURN_TO_SIDE = 6
private const val LOCAL_SIDE_STAND = 8
private const val LOCAL_SIDE_WALK = 9
private const val LOCAL_TURN_TO_FRONT = 10

/** 走路循環以原速播放時每秒前進的距離（1024 畫布）。 */
private const val STRIDE_PER_SEC = 456.0
private const val ORIGINAL_SPEED = 1.0

/** 腳不滑動的播放速度。負數為 0；不是有限數字時用原速（M-292-47）。 */
internal fun sideWalkSpeedOf(speedCatsPerSec: Double, widthRatio: Double): Double {
  val speed = speedCatsPerSec * widthRatio * ARTBOARD_SIZE / STRIDE_PER_SEC
  return if (speed.isFinite()) max(0.0, speed) else ORIGINAL_SPEED
}

private fun motionOf(stage: SideStage): Int = when (stage) {
  SideStage.TURN -> LOCAL_TURN_TO_SIDE
  SideStage.SETTLE -> LOCAL_SIDE_STAND
  SideStage.STRIDE -> LOCAL_SIDE_WALK
  SideStage.RETURN -> LOCAL_TURN_TO_FRONT
}

/**
 * 每次推進 L2 後呼叫一次 [update]。
 *
 * 會記住上一階段：`TURN` 直接接 `RETURN` 代表轉身途中取消，這段 `RETURN` 維持正面（M-292-46）。
 */
internal class SideWalkPlayback {
  private var stage: SideStage? = null
  private var turnCancelled = false

  /** 忘記進度：減少動態、換貓、重新開始或拖曳時。 */
  fun reset() {
    stage = null
    turnCancelled = false
  }

  /**
   * @param side L2 `frame.side`；不在側走時為 null。
   * @param widthRatio 貓寬 ÷ 貓圖顯示邊長。
   * @return null 代表離開側面，以目前姿勢補寫 `coreAnimIndex` 與 `localMotionIndex`。
   */
  fun update(side: SideFrame?, facing: Int, widthRatio: Double): SideWalkView? {
    val next = side?.stage
    turnCancelled = next == SideStage.RETURN && (turnCancelled || stage == SideStage.TURN)
    stage = next
    if (side == null) return null
    return SideWalkView(
      localMotionIndex = if (turnCancelled) LOCAL_NONE else motionOf(side.stage),
      turnDir = if (turnCancelled) 0 else facing,
      sideWalkSpeed = if (side.stage == SideStage.STRIDE) sideWalkSpeedOf(side.speedCatsPerSec, widthRatio) else ORIGINAL_SPEED,
    )
  }
}
