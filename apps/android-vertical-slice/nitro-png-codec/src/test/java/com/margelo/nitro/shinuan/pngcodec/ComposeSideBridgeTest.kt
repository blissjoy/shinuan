package com.margelo.nitro.shinuan.pngcodec

import com.shinuan.pngcodec.compositor.CancelToken
import com.shinuan.pngcodec.compositor.CatAppearance
import com.shinuan.pngcodec.compositor.CompositorConstants
import com.shinuan.pngcodec.compositor.CompositorErrorCodes
import com.shinuan.pngcodec.compositor.CompositorException
import com.shinuan.pngcodec.compositor.MASTER_RESOLUTION
import com.shinuan.pngcodec.compositor.MasterSource
import com.shinuan.pngcodec.compositor.NativeCompositorEngine
import com.shinuan.pngcodec.compositor.NativeCompositorEngineTest
import com.shinuan.pngcodec.compositor.RgbaImage
import com.shinuan.pngcodec.compositor.SideAssetPool
import com.shinuan.pngcodec.compositor.SideAssets
import java.io.FileNotFoundException
import java.io.IOException
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** #292 B1-c2：側面圖橋接之單元測試（假素材；開發自測，不等於獨立 QA 驗收）。 */
class ComposeSideBridgeTest {

  private class MainSource : MasterSource {
    private val inner = NativeCompositorEngineTest.FakeSource()
    override val layerNames: Collection<String> = inner.layerNames +
      listOf("head__standard_round__fur_base", "head__standard_round__linework")

    override fun loadRgba(layerName: String): RgbaImage = inner.loadRgba(layerName)
  }

  private val appearance = CatAppearance(
    head = "standard_round", ears = CompositorConstants.BASELINE_EARS, eyes = CompositorConstants.BASELINE_EYES,
    body = CompositorConstants.BASELINE_BODY, tail = CompositorConstants.BASELINE_TAIL,
    coatPattern = "solid", pupilColor = "amber",
    primaryHex = "#C08040", secondaryHex = null, coatLength = "short",
  )

  private val blank = RgbaImage(MASTER_RESOLUTION, MASTER_RESOLUTION, ByteArray(MASTER_RESOLUTION * MASTER_RESOLUTION * 4))
  private val decoded: MutableSet<String> = Collections.synchronizedSet(LinkedHashSet())

  private fun decodeBlank(layer: String): RgbaImage {
    decoded.add(layer)
    return blank
  }

  private fun options(layers: List<String>, resolution: Double = 512.0, enabled: Boolean = true) =
    ComposeSideOptions(enabled, resolution, layers.map { "$it.png" }.toTypedArray(), layers.map { "res_$it" }.toTypedArray())

  private fun pool(layers: List<String>, resolution: Double = 512.0): SideAssetPool =
    ComposeBridge.sidePool(options(layers, resolution)) { ::decodeBlank }!!

  private fun codeOf(block: () -> Unit): String =
    assertThrows(CompositorException::class.java) { block() }.code

  /** 這隻測試貓實際會讀取的側面檔。 */
  private fun neededLayers(): List<String> {
    NativeCompositorEngine(MainSource()).use { e ->
      e.composeStageSlots("k", appearance, includeSideSlots = true, sideAssets = pool(SideAssets.LAYER_NAMES)) { _, _ -> }
    }
    return decoded.toList().also { decoded.clear() }
  }

  @Test
  fun disabledSkipsValidationAndDecoding() {
    val invalid = ComposeSideOptions(false, 300.0, arrayOf("nope"), arrayOf())
    for (side in listOf(null, invalid)) {
      assertNull(ComposeBridge.sidePool(side) { throw AssertionError("不應建立解碼器") })
    }
  }

  @Test
  fun disabledKeepsFileNamesAndEachSettingHasItsOwnFiles() {
    val key = "stage:cat-1"
    assertEquals(key, ComposeBridge.stageFileKey(key, null))
    // 即使呼叫端沒有把設定寫進 cacheKey，檔名仍不相同
    val names = listOf(null, 512, 1024).map {
      ComposeBridge.slotFileName(ComposeBridge.stageFileKey(key, it), "slot_head")
    }
    assertEquals(ComposeBridge.slotFileName(key, "slot_head"), names[0])
    assertEquals(3, names.toSet().size)
    for (name in names) assertTrue(name, Regex("^[A-Za-z0-9_-]+\\.png$").matches(name))
  }

  @Test
  fun invalidOptionsAreRejected() {
    val layer = SideAssets.LAYER_NAMES[0]
    val alias = SideAssets.LAYER_ALIASES.keys.first()
    val invalid = listOf(
      ComposeSideOptions(true, 512.0, arrayOf("$layer.png"), arrayOf()),
      options(listOf(layer), resolution = 256.0),
      options(listOf(layer), resolution = 512.5),
      options(listOf(layer), resolution = Double.NaN),
      options(listOf("side_unknown")),
      options(listOf(alias)),
      options(listOf(SideAssets.EMPTY_MASKS[0])),
      ComposeSideOptions(true, 512.0, arrayOf(layer), arrayOf("res")),
    )
    invalid.forEachIndexed { i, side ->
      assertEquals("第 $i 筆", CompositorErrorCodes.INVALID_INPUT, codeOf { ComposeBridge.sidePool(side) { ::decodeBlank } })
    }
    assertTrue(decoded.isEmpty())
  }

  @Test
  fun decoderErrorsKeepTheirCodesAndMissingSourceIsAssetMissing() {
    val layer = SideAssets.LAYER_NAMES[0]
    fun codeWhenDecodeFails(cause: Exception): String {
      val side = ComposeBridge.sidePool(options(listOf(layer))) {
        { name -> throw CompositorException(CompositorErrorCodes.ASSET_DECODE, name, cause) }
      }!!
      return codeOf { side.loadLayer(layer, CancelToken.NONE) }
    }
    assertEquals(CompositorErrorCodes.ASSET_MISSING, codeWhenDecodeFails(FileNotFoundException("gone")))
    assertEquals(CompositorErrorCodes.ASSET_DECODE, codeWhenDecodeFails(IOException("broken")))
  }

  @Test
  fun decodesOnlyListedFilesAndFailsWhenOneIsNotListed() {
    val needed = neededLayers()
    assertTrue(needed.size in 1 until SideAssets.LAYER_NAMES.size)
    NativeCompositorEngine(MainSource()).use { e ->
      for (resolution in listOf(512, 1024)) {
        val sizes = LinkedHashMap<String, Int>()
        e.composeStageSlots(
          "k", appearance, includeSideSlots = true, sideAssets = pool(needed, resolution.toDouble()),
        ) { slot, img -> if (slot in CompositorConstants.SIDE_SLOT_ASSET_IDS) sizes[slot] = img.width }
        assertEquals(CompositorConstants.SIDE_SLOT_NAMES, sizes.keys.toList())
        assertEquals(resolution, sizes["slot_side_torso"])
      }
      assertEquals(needed.toSet(), decoded.toSet())

      val error = assertThrows(CompositorException::class.java) {
        e.composeStageSlots(
          "k", appearance, includeSideSlots = true, sideAssets = pool(needed.dropLast(1)),
        ) { _, _ -> }
      }
      assertEquals(CompositorErrorCodes.ASSET_MISSING, error.code)
      assertTrue(error.message.orEmpty().contains("${needed.last()}.png"))
    }
  }

  @Test
  fun sideAssetsApplyToOneCallOnly() {
    NativeCompositorEngine(MainSource()).use { e ->
      e.composeStageSlots("a", appearance, includeSideSlots = true, sideAssets = pool(SideAssets.LAYER_NAMES)) { _, _ -> }
      decoded.clear()
      val slots = ArrayList<String>()
      e.composeStageSlots("b", appearance) { slot, _ -> slots.add(slot) }
      assertEquals(CompositorConstants.SLOT_NAMES, slots)
      assertTrue(decoded.isEmpty())
      assertEquals(
        CompositorErrorCodes.ASSET_MISSING,
        codeOf { e.composeStageSlots("c", appearance, includeSideSlots = true) { _, _ -> } },
      )
    }
  }

  @Test
  fun cancellingWhileDecodingReportsCancelEvenIfDecodeFails() {
    val entered = CountDownLatch(1)
    val release = CountDownLatch(1)
    val side = ComposeBridge.sidePool(options(SideAssets.LAYER_NAMES)) {
      { layer ->
        entered.countDown()
        release.await(30, TimeUnit.SECONDS)
        throw CompositorException(CompositorErrorCodes.ASSET_DECODE, layer)
      }
    }
    NativeCompositorEngine(MainSource()).use { e ->
      val written = Collections.synchronizedList(ArrayList<String>())
      val future = e.submitStageSlots("cat-a", "a", appearance, includeSideSlots = true, sideAssets = side) { slot, _ ->
        written.add(slot)
      }
      assertTrue(entered.await(30, TimeUnit.SECONDS))
      e.cancelGroup("cat-a")
      release.countDown()
      val error = assertThrows(ExecutionException::class.java) { future.get(30, TimeUnit.SECONDS) }
      assertEquals(CompositorErrorCodes.CANCELLED, (error.cause as CompositorException).code)
      assertEquals(CompositorConstants.SLOT_NAMES, written)

      // 換貓後的合成不受前一次影響
      val next = ArrayList<String>()
      val result = e.submitStageSlots("cat-b", "b", appearance) { slot, _ -> next.add(slot) }.get(60, TimeUnit.SECONDS)
      assertEquals("b", result.cacheKey)
      assertEquals(CompositorConstants.SLOT_NAMES, next)
    }
  }

  @Test
  fun cancellingAtTheLastSideSlotIsNotSuccess() {
    NativeCompositorEngine(MainSource()).use { e ->
      val last = CompositorConstants.SIDE_SLOT_NAMES.last()
      val future = e.submitStageSlots(
        "cat-a", "a", appearance, includeSideSlots = true, sideAssets = pool(SideAssets.LAYER_NAMES),
      ) { slot, _ -> if (slot == last) e.cancelGroup("cat-a") }
      val error = assertThrows(ExecutionException::class.java) { future.get(60, TimeUnit.SECONDS) }
      assertEquals(CompositorErrorCodes.CANCELLED, (error.cause as CompositorException).code)
    }
  }

  @Test
  fun outputSeparatesFrontAndSideSlots() {
    val front = CompositorConstants.SLOT_NAMES
    val side = CompositorConstants.SIDE_SLOT_NAMES
    val lines = CompositorConstants.FACE_LINE_SLOT_NAMES
    val warnings = arrayOf("w")

    val off = StageOutput(front.size, false)
    for (slot in front + lines) off.add(slot, "file://$slot")
    val offResult = off.toResult("k", warnings)
    assertArrayEquals((front + lines).map { "file://$it" }.toTypedArray(), offResult.slotUris)
    assertEquals(0, offResult.sideSlots.size)
    assertSame(warnings, offResult.warnings)

    val on = StageOutput(front.size, true)
    for (slot in front + side + lines) on.add(slot, "file://$slot")
    val onResult = on.toResult("k", warnings)
    assertEquals("k", onResult.cacheKey)
    assertArrayEquals(offResult.slotUris, onResult.slotUris)
    assertEquals(side.map { ComposeSideSlot(it, "file://$it") }, onResult.sideSlots.toList())

    val posed = CompositorConstants.POSED_STAGE_SLOT_NAMES
    val full = StageOutput(posed.size, true)
    for (slot in posed + side + lines) full.add(slot, "file://$slot")
    assertArrayEquals((posed + lines).map { "file://$it" }.toTypedArray(), full.toResult("k", warnings).slotUris)
    assertEquals(36, posed.size + lines.size)

    fun codeFor(includeSide: Boolean, slots: List<String>): String {
      val output = StageOutput(front.size, includeSide)
      for (slot in slots) output.add(slot, slot)
      return codeOf { output.toResult("k", warnings) }
    }
    assertEquals(CompositorErrorCodes.INTERNAL, codeFor(true, front + side.dropLast(1) + lines))
    assertEquals(CompositorErrorCodes.INTERNAL, codeFor(true, front + side.dropLast(1) + side.first() + lines))
    assertEquals(CompositorErrorCodes.INTERNAL, codeFor(false, front + side + lines))
    assertEquals(CompositorErrorCodes.INTERNAL, codeFor(false, front.dropLast(1) + lines))
    // 9 張嘴線與閉眼線：缺一張、順序不對都拒絕
    for (name in lines) assertEquals(CompositorErrorCodes.INTERNAL, codeFor(true, front + side + (lines - name)))
    assertEquals(CompositorErrorCodes.INTERNAL, codeFor(false, front))
    assertEquals(CompositorErrorCodes.INTERNAL, codeFor(false, front + lines.reversed()))
  }

  /** 供 [benchmarkIsLimitedToTestBuilds] 模擬 App 的 BuildConfig。 */
  class TestToolsOn { companion object { @JvmField val SHINUAN_TEST_TOOLS = true } }
  class TestToolsOff { companion object { @JvmField val SHINUAN_TEST_TOOLS = false } }

  @Test
  fun benchmarkIsLimitedToTestBuilds() {
    assertTrue(SideComposeBenchmark.isTestBuild(TestToolsOn::class.java.name))
    assertFalse(SideComposeBenchmark.isTestBuild(TestToolsOff::class.java.name))
    assertFalse(SideComposeBenchmark.isTestBuild(String::class.java.name))
    assertFalse(SideComposeBenchmark.isTestBuild("com.example.Missing"))
  }

  @Test
  fun benchmarkSeparatesFrontSideAndWriteTime() {
    var clock = 0L
    val side = ComposeBridge.sidePool(options(SideAssets.LAYER_NAMES, 1024.0)) {
      { _ ->
        clock += 1_000_000 // 每張解碼 1 ms
        blank
      }
    }!!
    val decodes = neededLayers().size
    val written = ArrayList<String>()
    val result = NativeCompositorEngine(MainSource()).use { e ->
      SideComposeBenchmark.measure(e, appearance, side, false, { clock }, { ComposeMemory(10, 20) }) { slot, _ ->
        clock += 2_000_000 // 每張寫檔 2 ms
        written.add(slot)
        3L
      }
    }
    assertEquals(CompositorConstants.SIDE_SLOT_NAMES, written)
    assertEquals(1024, result.resolution)
    assertEquals(0.0, result.frontMs, 0.0)
    assertTrue("側面耗時 ${result.sideMs}", result.sideMs >= decodes)
    assertEquals(40.0, result.sideWriteMs, 0.0)
    assertEquals(60L, result.sideFileBytes)
    assertEquals(ComposeMemory(10, 20), result.before)
    assertEquals(ComposeMemory(10, 20), result.sidePeak)
  }
}
