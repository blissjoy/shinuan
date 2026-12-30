package com.margelo.nitro.shinuan.pngcodec

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import java.util.concurrent.atomic.AtomicBoolean

/**
 * #292 D5：[SideComposeBenchmark] 的 JS 入口。只在測試版（debug、measure）註冊；
 * `run` 本身也會再檢查一次。呼叫端為 `src/debug/side-benchmark.ts`。
 */
class SideComposeBenchmarkModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val running = AtomicBoolean(false)

  override fun getName(): String = NAME

  /** 回傳 512、1024 各一筆量測；同時只跑一個。 */
  @ReactMethod
  fun run(layerFiles: ReadableArray, sources: ReadableArray, appearance: ReadableMap, side: ReadableMap, promise: Promise) {
    if (!running.compareAndSet(false, true)) {
      promise.reject(ERROR_CODE, "側面量測進行中")
      return
    }
    try {
      // 參數須在本執行緒讀完，背景執行緒只用複本
      val files = strings(layerFiles)
      val uris = strings(sources)
      val look = toAppearance(appearance)
      val options = ComposeSideOptions(
        enabled = true,
        resolution = 512.0,
        layerFiles = strings(side.getArray("layerFiles")!!),
        sources = strings(side.getArray("sources")!!),
      )
      Thread {
        try {
          val result = Arguments.createArray()
          SideComposeBenchmark.run(reactApplicationContext, files, uris, look, options)
            .forEach { result.pushMap(toMap(it)) }
          promise.resolve(result)
        } catch (t: Throwable) {
          promise.reject(ERROR_CODE, ComposeBridge.toError(t).message, t)
        } finally {
          running.set(false)
        }
      }.start()
    } catch (t: Throwable) {
      running.set(false)
      promise.reject(ERROR_CODE, "側面量測參數錯誤：${t.message}", t)
    }
  }

  private fun strings(a: ReadableArray): Array<String> = Array(a.size()) { a.getString(it)!! }

  private fun ReadableMap.optString(key: String): String? = if (hasKey(key) && !isNull(key)) getString(key) else null

  private fun ReadableMap.optDouble(key: String): Double? = if (hasKey(key) && !isNull(key)) getDouble(key) else null

  private fun ReadableMap.optFeature(key: String): ComposeFeatureColor? =
    if (hasKey(key) && !isNull(key)) {
      getMap(key)!!.let { ComposeFeatureColor(it.getString("id")!!, it.getString("hex")!!, it.optString("secondaryHex")) }
    } else {
      null
    }

  private fun toAppearance(m: ReadableMap) = ComposeAppearance(
    head = m.getString("head")!!,
    ears = m.getString("ears")!!,
    eyes = m.getString("eyes")!!,
    body = m.getString("body")!!,
    tail = m.getString("tail")!!,
    coatPattern = m.getString("coatPattern")!!,
    pupilColor = m.getString("pupilColor")!!,
    primaryHex = m.getString("primaryHex")!!,
    secondaryHex = m.optString("secondaryHex"),
    lightnessDelta = m.optDouble("lightnessDelta"),
    saturationDelta = m.optDouble("saturationDelta"),
    coatLength = m.optString("coatLength"),
    noseColor = m.optFeature("noseColor"),
    pawPadColor = m.optFeature("pawPadColor"),
    bodyLevel = m.optDouble("bodyLevel"),
  )

  private fun toMap(m: SideComposeMeasurement) = Arguments.createMap().apply {
    putInt("resolution", m.resolution)
    putDouble("frontMs", m.frontMs)
    putDouble("sideMs", m.sideMs)
    putDouble("sideWriteMs", m.sideWriteMs)
    putDouble("sideFileBytes", m.sideFileBytes.toDouble())
    putDouble("beforeJavaHeapBytes", m.before.javaHeapBytes.toDouble())
    putDouble("beforeNativeHeapBytes", m.before.nativeHeapBytes.toDouble())
    putDouble("peakJavaHeapBytes", m.sidePeak.javaHeapBytes.toDouble())
    putDouble("peakNativeHeapBytes", m.sidePeak.nativeHeapBytes.toDouble())
  }

  companion object {
    const val NAME = "ShinuanSideBench"
    private const val ERROR_CODE = "E_SIDE_BENCH"
    private const val APP_BUILD_CONFIG = "com.shinuan.vslice.BuildConfig"

    internal fun isAvailable(): Boolean = SideComposeBenchmark.isTestBuild(APP_BUILD_CONFIG)
  }
}
