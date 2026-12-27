package com.shinuan.vslice.overlay

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.os.Build
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.widget.FrameLayout

/**
 * 拎起貓時的小房子（#370，D-370-12）。不接收觸控、不取得焦點。
 *
 * 「放手就回家」是另一個視窗，靠近時才加入：比貓的視窗晚加入，所以疊在貓上面，貓身不遮字。
 * 兩個視窗不重疊（重疊時不透明度會累加，超過系統上限會擋住底下 App 的觸控）。
 *
 * Android 同類懸浮窗依加入順序疊放，拖曳中移除重加貓的視窗會中斷手勢；因此 [attach] 須在加入貓的視窗前呼叫，
 * 先佔一個隱藏的 1 px 底層視窗。小房子畫面只在拖曳期間放進去，結束即移除。
 */
internal class HomeHouseOverlay(
  private val context: Context,
  private val windowManager: WindowManager,
  private val isReducedMotion: () -> Boolean, // 每次縮放前讀，拖曳中切換也生效
) {
  companion object {
    private const val TAG = "HomeHouseOverlay"
    private const val IMAGE_ASSET = "prop_home_house.png" // Gradle 由 assets/scene/props/ 複製
    private const val LABEL = "放手就回家"
    private const val GROW_MS = 120L
  }

  private val density = context.resources.displayMetrics.density
  private val target = HouseDropTarget()
  private var host: FrameLayout? = null
  private var house: HouseView? = null
  private var label: LabelView? = null
  private var labelFrame: HouseDrop.Frame? = null
  private val image by lazy {
    runCatching { context.assets.open(IMAGE_ASSET).use { BitmapFactory.decodeStream(it) } }
      .onFailure { Log.w(TAG, "小房子圖載入失敗：${it.message}") }
      .getOrNull()
  }
  private val params = overlayParams()

  private fun overlayParams() = WindowManager.LayoutParams(
    1,
    1,
    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
      WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
      WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
    PixelFormat.TRANSLUCENT,
  ).apply {
    gravity = Gravity.TOP or Gravity.START
    // 座標一律為整個螢幕，橫向的側邊系統列與瀏海不得讓圓心偏移
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      setFitInsetsTypes(0)
      layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
    }
  }

  fun attach() {
    val v = FrameLayout(context).apply { visibility = View.GONE }
    runCatching { windowManager.addView(v, params) }
      .onSuccess { host = v }
      .onFailure { Log.w(TAG, "建立小房子視窗失敗，仍可拖曳：${it.message}") }
  }

  fun show(screenWidth: Int, screenHeight: Int) {
    hide()
    val parent = host ?: return
    val view = HouseView(context)
    val tag = LabelView(context)
    val frame = HouseDrop.frame(screenWidth, screenHeight, bottomInset(), density, tag.labelWidth, tag.labelHeight)
    params.x = frame.left
    params.y = frame.top
    params.width = frame.width
    params.height = frame.height
    parent.addView(view)
    parent.visibility = View.VISIBLE
    runCatching { windowManager.updateViewLayout(parent, params) }
      .onSuccess {
        house = view
        labelFrame = frame
        target.show(frame, density)
      }
      .onFailure {
        Log.w(TAG, "顯示小房子失敗：${it.message}")
        hide()
      }
  }

  fun move(x: Float, y: Float) {
    if (!target.move(x, y)) return
    house?.setNear(target.near)
    if (target.near) showLabel() else hideLabel()
  }

  private fun showLabel() {
    if (label != null) return
    val f = labelFrame ?: return
    val view = LabelView(context)
    val p = overlayParams().apply {
      x = f.labelLeft
      y = f.labelTop
      width = f.labelWidth
      height = f.labelHeight
    }
    runCatching { windowManager.addView(view, p) }
      .onSuccess { label = view }
      .onFailure {
        Log.w(TAG, "顯示回家標籤失敗，本次拖曳不回家：${it.message}")
        hide() // 沒有顯示「放手就回家」，放手就不能回家
      }
  }

  private fun hideLabel() {
    label?.let { v ->
      runCatching { windowManager.removeViewImmediate(v) }.onFailure { Log.w(TAG, "移除回家標籤失敗：${it.message}") }
    }
    label = null
  }

  /** 放手：回傳是否回家。 */
  fun release(): Boolean = target.release().also { hide() }

  /** 可重複呼叫。 */
  fun hide() {
    target.hide()
    hideLabel()
    labelFrame = null
    house?.stop()
    house = null
    val parent = host ?: return
    if (parent.visibility == View.GONE) return
    parent.removeAllViews()
    parent.visibility = View.GONE
    params.width = 1
    params.height = 1
    runCatching { windowManager.updateViewLayout(parent, params) }
  }

  fun detach() {
    hide()
    host?.let { v ->
      runCatching { windowManager.removeViewImmediate(v) }.onFailure { Log.w(TAG, "移除小房子視窗失敗：${it.message}") }
    }
    host = null
  }

  private fun bottomInset(): Int =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      windowManager.currentWindowMetrics.windowInsets
        .getInsetsIgnoringVisibility(WindowInsets.Type.navigationBars() or WindowInsets.Type.displayCutout()).bottom
    } else {
      0 // 舊版的螢幕尺寸已不含導覽列
    }

  private inner class HouseView(context: Context) : View(context) {
    private var near = false
    private var progress = 0f
    private var animator: ValueAnimator? = null
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val rect = RectF()

    fun setNear(value: Boolean) {
      near = value
      val end = if (value) 1f else 0f
      stop()
      if (isReducedMotion()) {
        progress = end
      } else {
        animator = ValueAnimator.ofFloat(progress, end).apply {
          duration = GROW_MS
          addUpdateListener {
            progress = it.animatedValue as Float
            invalidate()
          }
          start()
        }
      }
      invalidate()
    }

    fun stop() {
      animator?.cancel()
      animator = null
    }

    override fun onDraw(canvas: Canvas) {
      val idle = HouseDrop.IDLE_DIAMETER_DP
      val diameter = (idle + (HouseDrop.NEAR_DIAMETER_DP - idle) * progress) * density
      val cx = width / 2f
      val cy = height - HouseDrop.NEAR_DIAMETER_DP * density / 2f
      val stroke = (if (near) 4f else 2f) * density
      paint.style = Paint.Style.FILL
      paint.color = if (near) Color.rgb(250, 237, 205) else Color.argb(235, 234, 230, 213)
      canvas.drawCircle(cx, cy, diameter / 2f, paint)
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = stroke
      paint.color = if (near) Color.rgb(215, 130, 96) else Color.argb(230, 255, 255, 255)
      canvas.drawCircle(cx, cy, (diameter - stroke) / 2f, paint)
      image?.let {
        val half = diameter * 0.4f
        rect.set(cx - half, cy - half, cx + half, cy + half)
        paint.style = Paint.Style.FILL
        paint.color = Color.BLACK // 只用 alpha：避免沿用上面的半透明
        canvas.drawBitmap(it, null, rect, paint)
      }
    }
  }

  private inner class LabelView(context: Context) : View(context) {
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 14f, resources.displayMetrics)
      textAlign = Paint.Align.CENTER
      color = Color.rgb(74, 46, 32)
    }
    private val rect = RectF()
    val labelWidth = text.measureText(LABEL) + 20f * density
    val labelHeight = text.fontMetrics.run { bottom - top } + 8f * density

    override fun onDraw(canvas: Canvas) {
      val half = density / 2f // 框線整條留在視窗內
      rect.set(half, half, width - half, height - half)
      val radius = 10f * density
      paint.style = Paint.Style.FILL
      paint.color = Color.rgb(253, 240, 204)
      canvas.drawRoundRect(rect, radius, radius, paint)
      paint.style = Paint.Style.STROKE
      paint.strokeWidth = density
      paint.color = Color.rgb(192, 144, 96)
      canvas.drawRoundRect(rect, radius, radius, paint)
      canvas.drawText(LABEL, width / 2f, height / 2f - (text.fontMetrics.ascent + text.fontMetrics.descent) / 2f, text)
    }
  }
}
