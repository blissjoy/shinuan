package com.margelo.nitro.shinuannitro

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** #190 spike（方法 N）：僅用來載入 libShinuanNitro.so（JNI_OnLoad 註冊 HybridObject）；不提供 NativeModule。 */
class ShinuanNitroPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? = null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
    ReactModuleInfoProvider { HashMap<String, ReactModuleInfo>() }

  companion object {
    init {
      ShinuanNitroOnLoad.initializeNative()
    }
  }
}
