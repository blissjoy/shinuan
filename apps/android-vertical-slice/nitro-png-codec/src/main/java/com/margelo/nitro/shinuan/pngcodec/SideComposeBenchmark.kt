package com.margelo.nitro.shinuan.pngcodec

import android.content.Context
import android.os.Debug
import com.shinuan.pngcodec.compositor.CatAppearance
import com.shinuan.pngcodec.compositor.CompositorConstants
import com.shinuan.pngcodec.compositor.CompositorErrorCodes
import com.shinuan.pngcodec.compositor.CompositorException
import com.shinuan.pngcodec.compositor.NativeCompositorEngine
import com.shinuan.pngcodec.compositor.RgbaImage
import com.shinuan.pngcodec.compositor.SideAssetPool
import java.io.File

/** 某一時間點的記憶體用量（位元組）。Java heap 含尚未回收的垃圾。 */
data class ComposeMemory(val javaHeapBytes: Long, val nativeHeapBytes: Long)

/**
 * 單一尺寸的量測結果。
 *
 * @property frontMs 正面槽合成（含解碼，不含寫檔）耗時。
 * @property sideMs 20 張側面槽合成（含解碼，不含寫檔）耗時。
 * @property sideWriteMs 20 張側面槽壓成 PNG 並寫檔的耗時。
 * @property sideFileBytes 20 張側面 PNG 的總大小。
 * @property before 合成開始前的用量。
 * @property sidePeak 側面階段的最高用量（Java 與 native 各自取最大值，不一定同時發生）。
 */
data class SideComposeMeasurement(
  val resolution: Int,
  val frontMs: Double,
  val sideMs: Double,
  val sideWriteMs: Double,
  val sideFileBytes: Long,
  val before: ComposeMemory,
  val sidePeak: ComposeMemory,
)

/**
 * #292 B1-c2：側面槽 512 與 1024 的耗時與記憶體量測。只限測試版，未接任何入口。
 *
 * 放在 main 而非 src/debug：measure 版使用函式庫的 release 版本，放在 src/debug 就量不到。
 */
object SideComposeBenchmark {
  private const val APP_BUILD_CONFIG = "com.shinuan.vslice.BuildConfig"
  private const val SAMPLE_INTERVAL_MS = 5L

  /**
   * 依序量測 512 與 1024。會阻塞數秒以上，須在背景執行緒呼叫；使用自己的引擎，不影響使用中的合成。
   *
   * @param side 這隻貓所需的側面檔案；其中的 enabled 與 resolution 會被忽略。
   * @throws CompositorException 不是測試版，或素材、參數有誤。
   */
  fun run(
    ctx: Context,
    layerFiles: Array<String>,
    sources: Array<String>,
    appearance: ComposeAppearance,
    side: ComposeSideOptions,
  ): List<SideComposeMeasurement> {
    if (!isTestBuild(APP_BUILD_CONFIG)) {
      throw CompositorException(CompositorErrorCodes.INTERNAL, "側面合成量測只限測試版使用")
    }
    val dir = ComposeBridge.dir(ctx, "side-compose-benchmark")
    try {
      return listOf(512, 1024).map { resolution ->
        val options = side.copy(enabled = true, resolution = resolution.toDouble())
        val pool = ComposeBridge.sidePool(options) { byLayer -> AndroidMasterDecoder(ctx, byLayer)::decode }!!
        ComposeBridge.buildEngine(ctx, layerFiles, sources).use { engine ->
          Runtime.getRuntime().gc()
          measure(engine, ComposeBridge.toCore(appearance), pool, engine.hasPoseMasters(), System::nanoTime, ::readMemory) { slot, image ->
            val name = "${resolution}_$slot.png"
            ComposeBridge.writePngAtomic(image, dir, name)
            File(dir, name).length()
          }
        }
      }
    } finally {
      dir.deleteRecursively()
    }
  }

  /** App 的 SHINUAN_TEST_TOOLS 為 true 才算測試版；讀不到時視為正式版。 */
  internal fun isTestBuild(buildConfigClass: String): Boolean =
    try {
      Class.forName(buildConfigClass).getField("SHINUAN_TEST_TOOLS").getBoolean(null)
    } catch (e: ReflectiveOperationException) {
      false
    }

  /** @param write 寫出一張側面槽並回傳檔案大小。 */
  internal fun measure(
    engine: NativeCompositorEngine,
    appearance: CatAppearance,
    pool: SideAssetPool,
    includePose: Boolean,
    nowNs: () -> Long,
    readMemory: () -> ComposeMemory,
    write: (slot: String, image: RgbaImage) -> Long,
  ): SideComposeMeasurement {
    val frontCount = if (includePose) CompositorConstants.POSED_STAGE_SLOT_NAMES.size else CompositorConstants.SLOT_NAMES.size
    val before = readMemory()
    val sampler = PeakSampler(readMemory)
    var frontDone = 0
    var writeNs = 0L
    var bytes = 0L
    val start = nowNs()
    var sideStart = start
    val end = try {
      engine.composeStageSlots(
        "side-benchmark",
        appearance,
        includePoseSlots = includePose,
        includeSideSlots = true,
        sideAssets = pool,
      ) { slot, image ->
        if (slot in CompositorConstants.SIDE_SLOT_ASSET_IDS) {
          val writeStart = nowNs()
          bytes += write(slot, image)
          writeNs += nowNs() - writeStart
          sampler.sample()
        } else if (++frontDone == frontCount) {
          sideStart = nowNs()
          sampler.start()
        }
      }
      nowNs()
    } finally {
      sampler.stop()
    }
    return SideComposeMeasurement(
      resolution = pool.resolution,
      frontMs = (sideStart - start) / 1e6,
      sideMs = (end - sideStart - writeNs) / 1e6,
      sideWriteMs = writeNs / 1e6,
      sideFileBytes = bytes,
      before = before,
      sidePeak = sampler.peak(),
    )
  }

  private fun readMemory(): ComposeMemory {
    val rt = Runtime.getRuntime()
    return ComposeMemory(rt.totalMemory() - rt.freeMemory(), Debug.getNativeHeapAllocatedSize())
  }

  /** 以背景執行緒定時取樣，記錄最高用量。 */
  private class PeakSampler(private val readMemory: () -> ComposeMemory) {
    private var peak = ComposeMemory(0, 0)
    private var thread: Thread? = null

    @Synchronized
    fun sample() {
      val m = readMemory()
      peak = ComposeMemory(maxOf(peak.javaHeapBytes, m.javaHeapBytes), maxOf(peak.nativeHeapBytes, m.nativeHeapBytes))
    }

    @Synchronized
    fun peak(): ComposeMemory = peak

    fun start() {
      sample()
      thread = Thread {
        try {
          while (true) {
            Thread.sleep(SAMPLE_INTERVAL_MS)
            sample()
          }
        } catch (e: InterruptedException) {
          // stop() 要求結束
        }
      }.apply {
        isDaemon = true
        start()
      }
    }

    fun stop() {
      thread?.let {
        it.interrupt()
        it.join()
      }
    }
  }
}
