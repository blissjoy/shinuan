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
          // #190 spike：原生 PNG 解碼／編碼量測（僅 spike 分支，不合併）
          add(SpikeCodecPackage())
          // #190 spike 方案 T：TurboModule ArrayBuffer 傳遞量測
          add(SpikeXferPackage())
          add(com.margelo.nitro.shinuannitro.ShinuanNitroPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
  }
}
