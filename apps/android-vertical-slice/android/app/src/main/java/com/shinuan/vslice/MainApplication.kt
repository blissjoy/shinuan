package com.shinuan.vslice

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // 槽位 PNG 暫存檔（Rive 新 Runtime 只認 file:// sourceUrl，見 SlotFilesModule.kt）
          add(SlotFilesPackage())
          // #190 ADR-005：載入 Nitro ShinuanPngCodec 原生函式庫
          add(com.margelo.nitro.shinuan.pngcodec.ShinuanPngCodecPackage())
          // #212 R1 時鐘樣本（wallMs／elapsedMs／bootId）與測試工具旗標，見 ClockModule.kt
          add(ShinuanClockPackage())
          // #248 桌面懸浮貓（Android 原生 Service＋WindowManager），見 overlay/OverlayModule.kt
          add(com.shinuan.vslice.overlay.OverlayPackage())
          // 背景音樂與道具音效（D-HL-23），見 audio/AudioModule.kt
          add(com.shinuan.vslice.audio.AudioPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
