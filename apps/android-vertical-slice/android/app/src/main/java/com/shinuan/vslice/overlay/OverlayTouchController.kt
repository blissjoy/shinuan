package com.shinuan.vslice.overlay

import android.annotation.SuppressLint
import android.graphics.Rect
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import com.shinuan.vslice.overlay.OverlayGesture.Result
import kotlin.math.max

/**
 * 懸浮窗觸控（PO D3）：拖曳＋輕點摸頭。
 *
 * 位置一律為 [window] 的邏輯正方形，只有 [apply] 換算為實際視窗。
 * - ACTION_DOWN 記錄起始 rawX/rawY；成為拖曳時由當時的視窗位置接手（#292 按下後視窗仍可能移動）。
 * - 移動超過 max(touchSlop, 8dp) 進入拖曳，updateViewLayout，座標夾持在 [boundsProvider] 回傳的可視範圍內。
 * - 未進入拖曳的 ACTION_UP 視為輕點，呼叫 [onTap]（摸頭回饋，純視覺不寫存檔）。
 * - 放手呼叫 [onDragEnd]；手勢被取消（第二指、系統取消）呼叫 [onDragCancel]（#370 小房子只在放手時回家）。
 * - 視窗不加 FLAG_NOT_TOUCHABLE，因此可直接收到觸控。
 */
internal class OverlayTouchController(
  private val view: OverlayRiveView,
  private val windowManager: WindowManager,
  private val params: WindowManager.LayoutParams,
  private val window: CatWindow,
  /** 回傳目前螢幕可視範圍（px）；正方形會被夾持在此範圍內。 */
  private val boundsProvider: () -> Rect,
  private val onTap: (Float, Float) -> Unit,
  /** 進入拖曳（越過 slop）時呼叫一次。 */
  private val onDragStart: () -> Unit = {},
  /** 拖曳中每次移動，傳入夾持後的正方形左上角 (x, y) px。 */
  private val onDragMove: (x: Int, y: Int) -> Unit = { _, _ -> },
  /** 放手結束拖曳時呼叫一次。 */
  private val onDragEnd: () -> Unit = {},
  /** 拖曳被取消時呼叫一次（不呼叫 [onDragEnd]）。 */
  private val onDragCancel: () -> Unit = {},
  /** 拖曳中手指的螢幕座標 px。 */
  private val onDragFinger: (x: Float, y: Float) -> Unit = { _, _ -> },
) : View.OnTouchListener {
  private val slopPx: Float =
    max(ViewConfiguration.get(view.context).scaledTouchSlop.toFloat(), 8f * view.resources.displayMetrics.density)

  private var downRawX = 0f
  private var downRawY = 0f
  private val stream =
    OverlayTouchStream(slopPx, onDragStart, onDragEnd, onDragCancel, windowPosition = { window.x to window.y })

  /** 手指是否還按在貓身上（含尚未成為拖曳的長按）。 */
  val isPressed: Boolean get() = stream.pressed

  fun install() {
    view.setOnTouchListener(this)
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouch(v: View, event: MotionEvent): Boolean {
    val action = event.actionMasked
    val dx = event.rawX - downRawX
    val dy = event.rawY - downRawY
    val count = event.pointerCount
    if (action == MotionEvent.ACTION_DOWN && count == 1) {
      downRawX = event.rawX
      downRawY = event.rawY
    }
    stream.handle(action, count, if (count == 1) event.getPointerId(0) else -1, dx, dy,
      onMove = {
        moveTo(stream.dragX, stream.dragY)
        onDragMove(window.x, window.y)
        onDragFinger(event.rawX, event.rawY)
      },
      onTap = { if (v.width > 0 && v.height > 0) onTap(window.tapX(event.x), window.tapY(event.y)) },
    )
    return true
  }

  /** 關螢幕：視同系統取消手勢，避免之後收不到放手而殘留按住或拖曳。 */
  fun cancelGesture() = stream.handle(MotionEvent.ACTION_CANCEL, 1, -1, 0f, 0f, onMove = {}, onTap = {})

  /** 夾持後更新視窗位置（正方形左上角）。 */
  fun moveTo(x: Int, y: Int) {
    val b = boundsProvider()
    window.moveTo(x, y, b.left, b.top, b.right, b.bottom)
    apply()
  }

  /** 視窗外框與貓圖位移在同一幀一起更新，貓不會跳動；視窗已移除時忽略。 */
  fun apply() {
    params.x = window.left
    params.y = window.top
    params.width = window.area.width
    params.height = window.area.height
    view.showArea(window.area)
    if (view.isAttachedToWindow) {
      runCatching { windowManager.updateViewLayout(view, params) }
    }
  }
}

/** Dispatch masked Android actions without a View or MotionEvent in JVM tests. */
internal class OverlayTouchStream(
  slop: Float,
  private val onDragStart: () -> Unit,
  private val onDragEnd: () -> Unit,
  private val onDragCancel: () -> Unit = onDragEnd,
  /** 視窗目前的左上角 px；拖曳由此位置接手，貓不會跳動。 */
  private val windowPosition: () -> Pair<Int, Int> = { 0 to 0 },
) {
  private val gesture = OverlayGesture(slop)
  val pressed: Boolean get() = gesture.pressed
  private var startX = 0
  private var startY = 0

  /** 拖曳中視窗應在的左上角 px（未夾持），呼叫 onMove 前更新。 */
  var dragX = 0
    private set
  var dragY = 0
    private set

  fun handle(action: Int, count: Int, id: Int, dx: Float, dy: Float,
             onMove: () -> Unit, onTap: () -> Unit) {
    val result = when {
      count != 1 -> gesture.cancel()
      action == MotionEvent.ACTION_DOWN -> gesture.cancel().also { gesture.down(id) }
      action == MotionEvent.ACTION_MOVE || action == MotionEvent.ACTION_UP ->
        gesture.update(id, dx, dy, action == MotionEvent.ACTION_UP)
      else -> gesture.cancel()
    }
    when (result) {
      Result.START, Result.MOVE -> {
        if (result == Result.START) {
          val (x, y) = windowPosition()
          startX = x - dx.toInt()
          startY = y - dy.toInt()
          onDragStart()
        }
        dragX = startX + dx.toInt()
        dragY = startY + dy.toInt()
        onMove()
      }
      Result.END -> onDragEnd()
      Result.CANCEL_DRAG -> onDragCancel()
      Result.TAP -> onTap()
      Result.CANCEL, Result.NONE -> Unit
    }
  }
}
