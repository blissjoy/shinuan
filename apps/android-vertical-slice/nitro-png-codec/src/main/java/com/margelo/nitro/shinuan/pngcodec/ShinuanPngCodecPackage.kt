package com.margelo.nitro.shinuan.pngcodec

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/**
 * 用來載入 libShinuanPngCodec.so（JNI_OnLoad 註冊 HybridObject）。
 * 唯一的 NativeModule 是 [SideComposeBenchmarkModule]，只有測試版註冊。
 */
class ShinuanPngCodecPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == SideComposeBenchmarkModule.NAME && SideComposeBenchmarkModule.isAvailable()) {
      SideComposeBenchmarkModule(reactContext)
    } else {
      null
    }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    if (SideComposeBenchmarkModule.isAvailable()) {
      mapOf(
        SideComposeBenchmarkModule.NAME to
          ReactModuleInfo(SideComposeBenchmarkModule.NAME, SideComposeBenchmarkModule::class.java.name, false, false, false, false),
      )
    } else {
      emptyMap()
    }
  }

  companion object {
    init {
      ShinuanPngCodecOnLoad.initializeNative()
    }
  }
}
