package com.shinuan.vslice.overlay

import android.annotation.SuppressLint
import android.graphics.Rect
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import kotlin.math.abs
import kotlin.math.max

/**
 * 懸浮窗觸控（PO D3）：拖曳＋輕點摸頭。
 *
 * - ACTION_DOWN 記錄起始 rawX/rawY 與 LayoutParams.x/y。
 * - 移動超過 max(touchSlop, 8dp) 進入拖曳，updateViewLayout，座標夾持在 [boundsProvider] 回傳的可視範圍內。
 * - 未進入拖曳的 ACTION_UP 視為輕點，呼叫 [onTap]（摸頭回饋，純視覺不寫存檔）。
 * - 視窗不加 FLAG_NOT_TOUCHABLE，因此可直接收到觸控。
 */
class OverlayTouchController(
  private val view: View,
  private val windowManager: WindowManager,
  private val params: WindowManager.LayoutParams,
  /** 回傳目前螢幕可視範圍（px）；視窗左上角會被夾持在 [left, right - width] × [top, bottom - height]。 */
  private val boundsProvider: () -> Rect,
  private val onTap: (Float, Float) -> Unit,
  /** 進入拖曳（越過 slop）時呼叫一次。 */
  private val onDragStart: () -> Unit = {},
  /** 拖曳中每次移動，傳入夾持後的視窗左上角 (x, y) px。 */
  private val onDragMove: (x: Int, y: Int) -> Unit = { _, _ -> },
  /** 拖曳結束（UP／CANCEL）時呼叫一次。 */
  private val onDragEnd: () -> Unit = {},
) : View.OnTouchListener {
  private val slopPx: Float =
    max(ViewConfiguration.get(view.context).scaledTouchSlop.toFloat(), 8f * view.resources.displayMetrics.density)

  private var downRawX = 0f
  private var downRawY = 0f
  private var startX = 0
  private var startY = 0
  private var dragging = false

  fun install() {
    view.setOnTouchListener(this)
  }

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouch(v: View, event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        downRawX = event.rawX
        downRawY = event.rawY
        startX = params.x
        startY = params.y
        dragging = false
      }
      MotionEvent.ACTION_MOVE -> {
        val dx = event.rawX - downRawX
        val dy = event.rawY - downRawY
        if (!dragging && (abs(dx) > slopPx || abs(dy) > slopPx)) {
          dragging = true
          onDragStart()
        }
        if (dragging) {
          moveTo(startX + dx.toInt(), startY + dy.toInt())
          onDragMove(params.x, params.y)
        }
      }
      MotionEvent.ACTION_UP -> {
        if (dragging) onDragEnd()
        else if (v.width > 0 && v.height > 0) onTap(event.x / v.width, event.y / v.height)
        dragging = false
      }
      MotionEvent.ACTION_CANCEL -> {
        if (dragging) onDragEnd()
        dragging = false
      }
    }
    return true
  }

  /** 夾持後更新視窗位置；視窗已移除時忽略。 */
  fun moveTo(x: Int, y: Int) {
    val b = boundsProvider()
    val maxX = max(b.left, b.right - params.width)
    val maxY = max(b.top, b.bottom - params.height)
    params.x = x.coerceIn(b.left, maxX)
    params.y = y.coerceIn(b.top, maxY)
    if (view.isAttachedToWindow) {
      runCatching { windowManager.updateViewLayout(view, params) }
    }
  }
}
