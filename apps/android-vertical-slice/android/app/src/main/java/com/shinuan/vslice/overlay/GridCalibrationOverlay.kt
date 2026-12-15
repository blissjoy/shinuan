package com.shinuan.vslice.overlay

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.WindowManager

/**
 * 格線預覽（D2）：5 秒半透明方塊框線（Widget、App 格線、Dock），結束自動移除。
 *
 * 視窗旗標固定為 FLAG_NOT_TOUCHABLE | FLAG_NOT_FOCUSABLE | FLAG_LAYOUT_IN_SCREEN，絕不阻擋觸控。
 * 這是唯一允許 FLAG_NOT_TOUCHABLE 的視窗；互動貓咪視窗絕不可加此旗標。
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
    val v = GridView(context, PerchGrid.createPlatforms(PerchPreset.fromId(presetId)))
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
      PixelFormat.TRANSLUCENT,
    )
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

  private class GridView(context: Context, private val platforms: List<PerchPlatform>) : View(context) {
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE
      strokeWidth = 2f * resources.displayMetrics.density
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    override fun onDraw(canvas: Canvas) {
      val w = width.toFloat()
      val h = height.toFloat()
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
        val l = p.x1Norm * w + 2f
        val r = p.x2Norm * w - 2f
        val top = p.yNorm * h
        canvas.drawRect(l, top, r, top + dh, fill)
        canvas.drawRect(l, top, r, top + dh, stroke)
      }
    }
  }
}
