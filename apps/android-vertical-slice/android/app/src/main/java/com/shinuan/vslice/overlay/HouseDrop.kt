package com.shinuan.vslice.overlay

import kotlin.math.ceil
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.roundToInt

/** 拖進小房子回家（#370，D-370-12）的位置換算與靠近判定；不依賴 Android 畫面。 */
internal object HouseDrop {
  const val IDLE_DIAMETER_DP = 98f
  const val NEAR_DIAMETER_DP = 132f
  private const val CENTER_FROM_BOTTOM_DP = 74f
  private const val ENTER_DP = 100f
  /** 離開距離大於進入距離，手指停在邊界時不閃爍。 */
  private const val EXIT_DP = 112f

  /** 小房子視窗（螢幕 px）；圓心在視窗水平中央、距視窗底部半個大圓。 */
  data class Frame(val left: Int, val top: Int, val width: Int, val height: Int, val centerX: Float, val centerY: Float)

  /** [bottomInset] 為底部系統列高度；[labelWidth]、[labelHeight] 為「放手就回家」標籤的 px 尺寸。 */
  fun frame(screenWidth: Int, screenHeight: Int, bottomInset: Int, density: Float, labelWidth: Float, labelHeight: Float): Frame {
    val big = NEAR_DIAMETER_DP * density
    val width = ceil(max(big, labelWidth)).toInt()
    val height = ceil(big + labelHeight).toInt()
    val centerX = screenWidth / 2f
    val centerY = screenHeight - bottomInset - CENTER_FROM_BOTTOM_DP * density
    return Frame((centerX - width / 2f).roundToInt(), (centerY + big / 2f - height).roundToInt(), width, height, centerX, centerY)
  }

  fun isNear(wasNear: Boolean, dx: Float, dy: Float, density: Float): Boolean =
    hypot(dx, dy) <= (if (wasNear) EXIT_DP else ENTER_DP) * density
}

/** 一次拖曳中的靠近狀態；放手的結果以畫面上顯示的狀態為準，不以放手座標重算。 */
internal class HouseDropTarget {
  private var frame: HouseDrop.Frame? = null
  private var density = 1f

  /** 畫面是否正顯示「放手就回家」。 */
  var near = false
    private set

  fun show(frame: HouseDrop.Frame, density: Float) {
    hide()
    this.frame = frame
    this.density = density
  }

  /** 手指螢幕座標；靠近狀態改變時回 true。小房子不在時忽略。 */
  fun move(x: Float, y: Float): Boolean {
    val f = frame ?: return false
    val now = HouseDrop.isNear(near, x - f.centerX, y - f.centerY, density)
    if (now == near) return false
    near = now
    return true
  }

  /** 放手：回傳是否回家。 */
  fun release(): Boolean = near.also { hide() }

  fun hide() {
    frame = null
    near = false
  }
}
