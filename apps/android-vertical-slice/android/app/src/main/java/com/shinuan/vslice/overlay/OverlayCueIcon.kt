package com.shinuan.vslice.overlay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PixelFormat
import android.hardware.input.InputManager
import android.os.Build
import android.util.Log
import android.view.Gravity
import android.view.WindowManager
import android.widget.ImageView
import kotlin.math.roundToInt

/*
 * 桌面放養的狀態圖示（#405；PRD §8.B.1、§8.B.4 第 6 點）。取哪一個、大小與位置比照貓家首頁
 * （pet-session 的 `homeCueIcon`、`cueRoomRect(true)`、`catRoomRect()`；由 overlay-manifest.test.ts 比對）。
 */

/** 只顯示一個：睡著為 💤，否則取決策的第一個（Game Core 已依同級仲裁排序）。 */
internal fun cueIconName(iconIds: List<String>, sleeping: Boolean): String? = if (sleeping) "sleep_zzz" else iconIds.firstOrNull()

// 以下為貓圖 1024 畫布座標
private const val CUE_CANVAS = 1024f
private const val CUE_LEFT = 811f
private const val CUE_TOP = -113.5f
private const val CUE_SIDE = 336f
/** 各耳型右耳外緣的最大值。 */
private const val EAR_RIGHT = 768f

/**
 * 圖示的螢幕矩形。[squareX]、[squareY] 為貓圖邏輯正方形的左上角；[catTop] 為目前姿勢貓身上緣（畫布座標）。
 * 不超出 [screen]；貼右緣而往左推、會碰到耳朵時，改放到貓的上方。
 */
internal fun cueIconArea(squareX: Int, squareY: Int, sizePx: Int, catTop: Int, screen: CatArea): CatArea {
  val k = sizePx / CUE_CANVAS
  val side = (CUE_SIDE * k).roundToInt()
  val wanted = squareX + (CUE_LEFT * k).roundToInt()
  val left = wanted.coerceIn(screen.left, maxOf(screen.left, screen.right - side))
  var top = squareY + (CUE_TOP * k).roundToInt()
  if (left < wanted && left < squareX + EAR_RIGHT * k) top = minOf(top, squareY + (catTop * k).roundToInt() - side)
  top = top.coerceIn(screen.top, maxOf(screen.top, screen.bottom - side))
  return CatArea(left, top, left + side, top + side)
}

/**
 * 圖示用獨立視窗，不接收觸控，才不會擋住底下的 App 與點貓、拖曳；沒有圖示時移除視窗。
 * 圖片每個代號只解碼一次；名稱與位置沒變時不更新視窗。
 */
internal class OverlayCueIcon(private val context: Context, private val windowManager: WindowManager) {
  private companion object {
    const val TAG = "OverlayCueIcon"
  }

  private val images = HashMap<String, Bitmap?>()
  private var view: ImageView? = null
  private var name: String? = null
  private var area: CatArea? = null

  private val params = WindowManager.LayoutParams(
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
    // Android 12 起，不可觸控視窗的不透明度超過上限時，系統會擋掉穿透的點擊
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      alpha = context.getSystemService(InputManager::class.java).maximumObscuringOpacityForTouch
    }
    disableMoveAnimation(this)
  }

  fun show(iconId: String, at: CatArea) {
    val image = images.getOrPut(iconId) { decode(iconId) } ?: return hide()
    val current = view
    if (current != null && iconId == name && at == area) return
    val v = current ?: ImageView(context)
    if (current == null || iconId != name) v.setImageBitmap(image)
    params.x = at.left
    params.y = at.top
    params.width = at.width
    params.height = at.height
    runCatching { if (current == null) windowManager.addView(v, params) else windowManager.updateViewLayout(v, params) }
      .onSuccess {
        view = v
        name = iconId
        area = at
      }
      .onFailure { Log.w(TAG, "顯示狀態圖示失敗：${it.message}") }
  }

  /** 可重複呼叫。 */
  fun hide() {
    view?.let { v ->
      runCatching { windowManager.removeViewImmediate(v) }.onFailure { Log.w(TAG, "移除狀態圖示失敗：${it.message}") }
    }
    view = null
    name = null
    area = null
  }

  /** Gradle 由 assets/scene/status-icons/ 複製。 */
  private fun decode(iconId: String): Bitmap? = runCatching {
    context.assets.open("icon_$iconId.png").use {
      BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 2 })
    }
  }.onFailure { Log.w(TAG, "狀態圖示 $iconId 載入失敗：${it.message}") }.getOrNull()
}
