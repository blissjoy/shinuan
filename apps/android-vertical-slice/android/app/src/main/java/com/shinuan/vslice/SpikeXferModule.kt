package com.shinuan.vslice

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ArrayBuffer
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/**
 * #190 第一段 spike 方案 T：TurboModule（codegen）ArrayBuffer 同步傳遞（程式碼不合併）。
 * 繼承 codegen 由 src/spike/NativeShinuanSpikeXfer.ts 產生的 NativeShinuanSpikeXferSpec（package com.shinuan.vslice，
 * 見 package.json codegenConfig）。
 *
 * 拷貝次數依據（node_modules/react-native 0.88.1，詳見 NativeShinuanSpikeXfer.ts 檔頭註解）：
 * - 原生→JS：本檔用 ArrayBuffer(size)（ArrayBuffer.kt 第 43、165–168 行，allocateDirect，owning=true）；
 *   JavaTurboModule.cpp 第 1046–1070 行 → JArrayBuffer.cpp 第 103–120 行 toJSBuffer：owning 直接回傳同一 MutableBuffer
 *   （JByteBufferMutableBuffer.h 第 16–55 行，zero-copy）。傳遞 0 次拷貝；本檔填資料是原生端運算。
 * - JS→原生：JavaTurboModule.cpp 第 484–508 行；同步呼叫對 JS 堆位元組走 createUnowned（第 501–504 行；
 *   JArrayBuffer.cpp 第 81–88 行）借用，不複製；方法返回後即撤銷借用（JavaTurboModule.cpp 第 87–93 行）。
 *   因此本檔 jsToNative 只在方法內讀取，不保存 ByteBuffer。傳遞 0 次拷貝。
 *
 * 資料公式與檢查碼公式須與 src/spike/spike-xfer.ts 的 expectedByte／checksum 完全一致。
 * 不含任何合成邏輯。
 */
class SpikeXferModule(context: ReactApplicationContext) : NativeShinuanSpikeXferSpec(context) {

  override fun nativeToJs(seed: Double): ArrayBuffer {
    val s = seed.toInt()
    val result = ArrayBuffer(XFER_BYTES)
    val bb = result.bytes.duplicate()
    bb.position(0)
    val block = ByteArray(BLOCK)
    val blocks = XFER_BYTES / BLOCK
    for (j in 0 until blocks) {
      for (k in 0 until BLOCK) {
        block[k] = (expectedByte(s, k, j)).toByte()
      }
      bb.put(block)
    }
    return result
  }

  override fun jsToNative(buffer: ArrayBuffer): Double {
    // 借用的位元組只在本方法內有效：不保存 buffer.bytes。
    val bb = buffer.bytes
    val n = buffer.size
    var sum = 0L
    var i = 0
    while (i < n) {
      sum += (bb.get(i).toInt() and 0xff)
      i += STRIDE
    }
    return (sum + n).toDouble()
  }

  private fun expectedByte(seed: Int, inBlock: Int, blockIndex: Int): Int =
    (seed * 131 + inBlock * 13 + blockIndex) and 0xff

  companion object {
    const val XFER_BYTES = 1024 * 1024 * 4
    const val BLOCK = 4096
    const val STRIDE = 61
  }
}

class SpikeXferPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
    android.util.Log.i("SpikeXfer", "getModule($name)")
    return if (name == NativeShinuanSpikeXferSpec.NAME) SpikeXferModule(reactContext) else null
  }

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    android.util.Log.i("SpikeXfer", "getReactModuleInfos")
    mapOf(
      NativeShinuanSpikeXferSpec.NAME to
        ReactModuleInfo(
          NativeShinuanSpikeXferSpec.NAME,
          SpikeXferModule::class.java.name,
          false,
          false,
          false,
          true,
        ),
    )
  }
}
