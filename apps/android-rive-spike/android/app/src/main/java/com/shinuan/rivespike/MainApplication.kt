package com.shinuan.rivespike

import android.app.Application
import android.content.pm.ApplicationInfo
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
          // Packages that cannot be autolinked yet can be added manually here, for example:
          // add(MyReactNativePackage())
          // 階段 C：換圖失敗偵測用的檔案檢查模組（只讀檔）。只在 debug 建置註冊（N-7）；
          // release 不會註冊，也沒有深層連結入口（見 src/debug/AndroidManifest.xml）。
          if ((applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0) add(SpikeFileCheckPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // 階段 C：讓系統以本 App 的 uid 建立專屬外部儲存目錄（Android/data/<套件>/files），
    // 電腦端 `adb push` 的 .riv 與槽位 PNG 放在其下 spike-c/，App 不需任何儲存權限即可讀取。
    // 若此目錄先由 adb（shell）建立，擁有者會是 shell，App 將無法讀取。
    getExternalFilesDir(null)
    loadReactNative(this)
  }
}
