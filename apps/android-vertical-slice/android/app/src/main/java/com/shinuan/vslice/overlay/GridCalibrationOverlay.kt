package com.shinuan.vslice.overlay

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.WindowManager

/**
 * 格線預覽（D2）：5 秒半透明方塊框線（Widget、App 格線、Dock），結束自動移除。
 *
 * 視窗旗標固定為 FLAG_NOT_TOUCHABLE | FLAG_NOT_FOCUSABLE | FLAG_LAYOUT_IN_SCREEN | FLAG_LAYOUT_NO_LIMITS，絕不阻擋觸控。
 * 這是唯一允許 FLAG_NOT_TOUCHABLE 的視窗；互動貓咪視窗絕不可加此旗標。
 *
 * 框線上緣必須等於引擎的落腳線（#395）：以 [screenBoundsOf]（與引擎相同）的尺寸計算，不用 View 尺寸；
 * 版面旗標與貓視窗相同（FLAG_LAYOUT_IN_SCREEN、FLAG_LAYOUT_NO_LIMITS），兩者座標原點一致，含導覽列區域。
 */
class GridCalibrationOverlay(private val context: Context) {
  companion object {
    private const val TAG = "GridCalibrationOverlay"
    const val DURATION_MS = 5000L
  }

  private val handler = Handler(Looper.getMainLooper())
  private var view: GridView? = null
  private var windowManager: WindowManager? = null
  private val removeRunnable = Runnable { dismiss() }

  /** 顯示 [presetId] 的格線 5 秒；已在顯示時以新格線取代並重新計時。 */
  fun show(presetId: String) {
    dismiss()
    val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val screen = screenBoundsOf(context, wm)
    val v = GridView(context, PerchGrid.createPlatforms(PerchPreset.fromId(presetId)), screen.width(), screen.height())
    val params = WindowManager.LayoutParams(
      screen.width(),
      screen.height(),
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    ).apply { gravity = Gravity.TOP or Gravity.START }
    try {
      wm.addView(v, params)
    } catch (e: Exception) {
      Log.w(TAG, "顯示格線預覽失敗：${e.message}")
      return
    }
    windowManager = wm
    view = v
    handler.postDelayed(removeRunnable, DURATION_MS)
  }

  /** 立即移除（可重複呼叫）。 */
  fun dismiss() {
    handler.removeCallbacks(removeRunnable)
    val v = view ?: return
    view = null
    runCatching { windowManager?.removeViewImmediate(v) }.onFailure { Log.w(TAG, "移除格線預覽失敗：${it.message}") }
  }

  private class GridView(
    context: Context,
    private val platforms: List<PerchPlatform>,
    private val screenW: Int,
    private val screenH: Int,
  ) : View(context) {
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 2f * resources.displayMetrics.density
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    override fun onDraw(canvas: Canvas) {
      val dh = 12f * resources.displayMetrics.density // 上緣下方繪出示意厚度
      for (p in platforms) {
        if (!p.enabled) continue
        val color = when (p.kind) {
          PerchKind.WIDGET -> Color.argb(255, 255, 183, 77)
          PerchKind.APP_TILE -> Color.argb(255, 129, 212, 250)
          PerchKind.DOCK -> Color.argb(255, 165, 214, 167)
        }
        stroke.color = (color and 0x00FFFFFF) or (0x99 shl 24) // 半透明框線
        fill.color = (color and 0x00FFFFFF) or (0x33 shl 24)
        val box = calibrationBox(p, screenW, screenH)
        canvas.drawRect(box.left, box.top, box.right, box.top + dh, fill)
        canvas.drawRect(box.left, box.top, box.right, box.top + dh, stroke)
      }
    }
  }
}

/** 預覽框在螢幕座標上的左右緣與上緣（px）。 */
internal data class CalibrationBox(val left: Float, val top: Float, val right: Float)

/** [CalibrationBox.top] 即引擎的落腳線（yNorm × 螢幕高）；左右各內縮 2 px 讓相鄰框線分開。 */
internal fun calibrationBox(p: PerchPlatform, screenW: Int, screenH: Int): CalibrationBox =
  CalibrationBox(p.x1Norm * screenW + 2f, p.yNorm * screenH, p.x2Norm * screenW - 2f)
