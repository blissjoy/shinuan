package com.shinuan.vslice

import android.os.Build
import android.os.Bundle
import android.view.View
import androidx.core.content.ContextCompat
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.shinuan.vslice.overlay.CatOverlayService

class MainActivity : ReactActivity() {

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "shinuan-vslice"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    keepContentOutOfSystemBars()
  }

  /**
   * App 全畫面繪製（edge-to-edge）。系統列與瀏海的留白只在這裡做：內容容器依 insets 加內距，
   * 旋轉或導覽列切換時系統會重新派送；JS 端不得另外留白。
   * 系統列底下露出的是內容容器底色（同頁面底色）；App 只有淺色底，系統列圖示固定用深色。
   */
  private fun keepContentOutOfSystemBars() {
    val content = findViewById<View>(android.R.id.content)
    content.setBackgroundColor(ContextCompat.getColor(this, R.color.paper))
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val types = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      val bars = insets.getInsets(types)
      // 全畫面繪製時系統不會為輸入法縮小視窗，底部改留輸入法的高度
      val bottom = maxOf(bars.bottom, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom)
      view.setPadding(bars.left, bars.top, bars.right, bottom)
      // 已用掉的部分歸零，避免子 View 再留白一次；輸入法等其他 insets 照舊往下傳
      WindowInsetsCompat.Builder(insets).setInsets(types, Insets.NONE).build()
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      window.isNavigationBarContrastEnforced = false // 否則三鍵導覽列會蓋一層半透明遮罩
    }
    @Suppress("DEPRECATION")
    // Android 7 的導覽列圖示無法改深色，保留 React Native 預設的深色底
    if (Build.VERSION.SDK_INT in Build.VERSION_CODES.O until Build.VERSION_CODES.VANILLA_ICE_CREAM) {
      window.navigationBarColor = android.graphics.Color.TRANSPARENT
    }
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = true
      isAppearanceLightNavigationBars = true
    }
  }

  override fun onStart() {
    super.onStart()
    CatOverlayService.setAppInForeground(true)
  }

  /** 用 onStop 而非 onPause：權限對話框等蓋在上面時 App 仍看得到，貓維持收起。 */
  override fun onStop() {
    CatOverlayService.setAppInForeground(false)
    super.onStop()
  }

  override fun onResume() {
    super.onResume()
    CatOverlayService.restoreForeground()
  }
}
