package com.shinuan.vslice

import android.os.SystemClock
import android.provider.Settings
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/**
 * R1 時鐘樣本（#212 PR-3、設計 §5.5）：在原生端「同一時刻」讀取牆上時鐘、含深度睡眠的單調時鐘與開機識別。
 *
 * - `wallMs`：`System.currentTimeMillis()`。
 * - `elapsedMs`：`SystemClock.elapsedRealtime()`（含深度睡眠；不得改用 `uptimeMillis`，它在睡眠時暫停會造成誤判）。
 * - `bootId`：`Settings.Global.BOOT_COUNT` 轉字串；讀取失敗回 `null`（API 24 起可用，不需權限）。
 * 常數 `testToolsEnabled` 來自 `BuildConfig.SHINUAN_TEST_TOOLS`（debug、measure 為 true；release 為 false）。
 * 不使用任何第三方套件。
 */
class ShinuanClockModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = NAME

  override fun getConstants(): MutableMap<String, Any> = mutableMapOf("testToolsEnabled" to BuildConfig.SHINUAN_TEST_TOOLS)

  @ReactMethod
  fun sample(promise: Promise) {
    try {
      val wallMs = System.currentTimeMillis()
      val elapsedMs = SystemClock.elapsedRealtime()
      val bootId: String? =
        try {
          Settings.Global.getInt(reactApplicationContext.contentResolver, Settings.Global.BOOT_COUNT).toString()
        } catch (e: Exception) {
          null
        }
      val map = Arguments.createMap()
      map.putDouble("wallMs", wallMs.toDouble())
      map.putDouble("elapsedMs", elapsedMs.toDouble())
      if (bootId == null) map.putNull("bootId") else map.putString("bootId", bootId)
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("E_CLOCK", "取得時鐘樣本失敗：${e.message}", e)
    }
  }

  companion object {
    const val NAME = "ShinuanClock"
  }
}

class ShinuanClockPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == ShinuanClockModule.NAME) ShinuanClockModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      ShinuanClockModule.NAME to
        ReactModuleInfo(ShinuanClockModule.NAME, ShinuanClockModule::class.java.name, false, false, false, false),
    )
  }
}
