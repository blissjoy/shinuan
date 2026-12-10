package com.margelo.nitro.shinuan.pngcodec

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** 僅用來載入 libShinuanPngCodec.so（JNI_OnLoad 註冊 HybridObject）；不提供 NativeModule。 */
class ShinuanPngCodecPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? = null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
    ReactModuleInfoProvider { HashMap<String, ReactModuleInfo>() }

  companion object {
    init {
      ShinuanPngCodecOnLoad.initializeNative()
    }
  }
}
