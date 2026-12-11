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
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
