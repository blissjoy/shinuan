package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C
import java.util.Random
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/**
 * #340 1A：逐張遮罩建構（[TintPlanBuilder]、[CatAssetPool] 新流程）與基準版 `buildTintPlan` 逐位元組相等。
 * 基準版為 master 1a0b77e 之 `buildTintPlan` 原文凍結副本（僅改名、改私有）。開發自測，不等於獨立 QA 驗收。
 */
class TintPlanIncrementalTest {

  private fun ru8(b: Byte): Int = b.toInt() and 0xFF

  /** master 1a0b77e `TintPlan.kt` 之 `buildTintPlan` 原文（凍結參照，不得修改）。 */
  private fun referenceBuildTintPlan(base: RgbaImage, overlay: RgbaImage?, masks: Map<String, RgbaImage>): TintPlan {
    val width = base.width
    val height = base.height
    val n = width * height
    val b = base.data
    val l = overlay?.data
    if (overlay != null && (overlay.width != width || overlay.height != height)) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "底層與上層尺寸不一致")
    }
    for ((name, m) in masks) {
      if (m.width != width || m.height != height) throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "遮罩 $name 尺寸不一致")
    }

    val template = ByteArray(n * 4)
    var active = 0
    var pureCount = 0
    for (p in 0 until n) {
      val o = p * 4
      val fa = ru8(b[o + 3])
      val la = if (l != null) ru8(l[o + 3]) else 0
      if (fa == 0 || la == 255) {
        if (l != null && la > 0) {
          template[o] = l[o]
          template[o + 1] = l[o + 1]
          template[o + 2] = l[o + 2]
          template[o + 3] = la.toByte()
        }
      } else {
        active++
        if (la == 0) pureCount++
      }
    }

    val offsets = IntArray(active)
    val lum = ByteArray(active)
    val weight = FloatArray(active)
    val overlayR = FloatArray(active)
    val overlayG = FloatArray(active)
    val overlayB = FloatArray(active)
    val maskArrays = LinkedHashMap<String, ByteArray>()
    val maskEntries = ArrayList<Pair<ByteArray, ByteArray>>()
    for ((name, m) in masks) {
      val arr = ByteArray(active)
      maskArrays[name] = arr
      maskEntries.add(Pair(arr, m.data))
    }

    var pureIndex = 0
    var mixedIndex = pureCount
    for (p in 0 until n) {
      val o = p * 4
      val faByte = ru8(b[o + 3])
      val laByte = if (l != null) ru8(l[o + 3]) else 0
      if (faByte == 0 || laByte == 255) continue
      val j = if (laByte == 0) pureIndex++ else mixedIndex++
      val fa = faByte / 255.0
      val la = laByte / 255.0
      val aFinal = la + fa * (1 - la)
      offsets[j] = o
      lum[j] = b[o]
      weight[j] = ((fa * (1 - la)) / aFinal).toFloat()
      if (l != null && laByte > 0) {
        val k = la / aFinal
        overlayR[j] = (ru8(l[o]) * k).toFloat()
        overlayG[j] = (ru8(l[o + 1]) * k).toFloat()
        overlayB[j] = (ru8(l[o + 2]) * k).toFloat()
      }
      template[o + 3] = jsRound(aFinal * 255).toByte()
      for ((arr, md) in maskEntries) arr[j] = md[o + 3]
    }
    return TintPlan(width, height, template, offsets, pureCount, lum, weight, overlayR, overlayG, overlayB, maskArrays)
  }

  private val maskNames = listOf("mask_colorpoint", "mask_tabby_mackerel", "mask_bicolor_tuxedo", "mask_calico_patch_a", "mask_calico_patch_b", "mask_starry_rare")

  /** 隨機 RGBA；Alpha 約 1/4 為 0、1/4 為 255、其餘隨機（覆蓋略過、純色、混合三種路徑）。 */
  private fun randomImage(rnd: Random, w: Int, h: Int): RgbaImage {
    val d = ByteArray(w * h * 4)
    rnd.nextBytes(d)
    for (p in 0 until w * h) {
      when (rnd.nextInt(4)) { 0 -> d[p * 4 + 3] = 0; 1 -> d[p * 4 + 3] = 255.toByte() }
    }
    return RgbaImage(w, h, d)
  }

  private fun assertSamePlan(expected: TintPlan, actual: TintPlan) {
    assertEquals(expected.width, actual.width)
    assertEquals(expected.height, actual.height)
    assertEquals(expected.pureCount, actual.pureCount)
    assertArrayEquals(expected.template, actual.template)
    assertArrayEquals(expected.offsets, actual.offsets)
    assertArrayEquals(expected.lum, actual.lum)
    assertArrayEquals(expected.weight, actual.weight, 0f)
    assertArrayEquals(expected.overlayR, actual.overlayR, 0f)
    assertArrayEquals(expected.overlayG, actual.overlayG, 0f)
    assertArrayEquals(expected.overlayB, actual.overlayB, 0f)
    assertEquals(expected.masks.keys.toList(), actual.masks.keys.toList())
    for ((k, v) in expected.masks) assertArrayEquals("遮罩 $k", v, actual.masks.getValue(k))
    // 位元級 Float 比對（排除 -0.0／NaN 差異）
    for (j in expected.weight.indices) {
      assertEquals(java.lang.Float.floatToRawIntBits(expected.weight[j]), java.lang.Float.floatToRawIntBits(actual.weight[j]))
    }
  }

  @Test
  fun builderMatchesReferenceForAllMaskCountsWithAndWithoutOverlay() {
    val rnd = Random(340L)
    for (withOverlay in listOf(true, false)) {
      for (maskCount in 0..maskNames.size) {
        val w = 37 + maskCount
        val h = 29
        val base = randomImage(rnd, w, h)
        val overlay = if (withOverlay) randomImage(rnd, w, h) else null
        val masks = LinkedHashMap<String, RgbaImage>()
        for (name in maskNames.take(maskCount)) masks[name] = randomImage(rnd, w, h)
        val expected = referenceBuildTintPlan(base, overlay, masks)

        val builder = TintPlanBuilder(base, overlay)
        for ((name, m) in masks) builder.addMask(name, m)
        assertSamePlan(expected, builder.build())
        assertSamePlan(expected, buildTintPlan(base, overlay, masks))
      }
    }
  }

  @Test
  fun builderMatchesReferenceAtStageResolution() {
    val rnd = Random(1024L)
    val n = MASTER_RESOLUTION
    val base = randomImage(rnd, n, n)
    val overlay = randomImage(rnd, n, n)
    val masks = LinkedHashMap<String, RgbaImage>()
    for (name in maskNames.take(3)) masks[name] = randomImage(rnd, n, n)
    val expected = referenceBuildTintPlan(base, overlay, masks)
    val builder = TintPlanBuilder(base, overlay)
    for ((name, m) in masks) builder.addMask(name, m)
    assertSamePlan(expected, builder.build())
  }

  /** 母片池新流程（先 fur_base＋linework、再逐張遮罩）之計畫與「全部遮罩先載入再一次建構」的基準版逐位元組相等。 */
  @Test
  fun poolFurAndPawPlansMatchReferenceBuild() {
    val rnd = Random(7L)
    val n = MASTER_RESOLUTION
    val store = HashMap<String, RgbaImage>()
    val part = "head"
    val variant = C.BASELINE_HEAD
    for (layer in listOf("fur_base", "linework") + maskNames) store[C.layerKey(part, variant, layer)] = randomImage(rnd, n, n)
    store[C.layerKey("paw_pad", C.FIXED_PAW_PAD, "base")] = randomImage(rnd, n, n)
    store[C.layerKey("paw_pad", C.FIXED_PAW_PAD, "mottle_mask")] = randomImage(rnd, n, n)
    val src = object : MasterSource {
      override val layerNames: Collection<String> = store.keys
      override fun loadRgba(layerName: String): RgbaImage = store.getValue(layerName)
    }
    val pool = CatAssetPool(MASTER_RESOLUTION, src)

    val refMasks = LinkedHashMap<String, RgbaImage>()
    for (layers in C.PATTERN_MASK_LAYERS.values) for (layer in layers) {
      if (!refMasks.containsKey(layer)) refMasks[layer] = store.getValue(C.layerKey(part, variant, layer))
    }
    val expectedFur = referenceBuildTintPlan(
      store.getValue(C.layerKey(part, variant, "fur_base")),
      store.getValue(C.layerKey(part, variant, "linework")),
      refMasks,
    )
    assertSamePlan(expectedFur, pool.furPlan(part, variant, CancelToken.NONE))

    val expectedPaw = referenceBuildTintPlan(
      store.getValue(C.layerKey("paw_pad", C.FIXED_PAW_PAD, "base")),
      null,
      linkedMapOf("mottle_mask" to store.getValue(C.layerKey("paw_pad", C.FIXED_PAW_PAD, "mottle_mask"))),
    )
    assertSamePlan(expectedPaw, pool.featurePlan("paw_pad", CancelToken.NONE))
    assertEquals(2, pool.planCount)
  }

  /**
   * 遮罩須「載入一張、寫入一張」（#340 1A）：來源在載入下一張時把前一張遮罩清零，
   * 若改回先收集全部遮罩再建構，計畫內容會與基準不符。
   */
  @Test
  fun poolConsumesEachMaskBeforeLoadingTheNext() {
    val rnd = Random(11L)
    val n = MASTER_RESOLUTION
    val part = "head"
    val variant = C.BASELINE_HEAD
    val store = LinkedHashMap<String, RgbaImage>()
    for (layer in listOf("fur_base", "linework") + maskNames) store[C.layerKey(part, variant, layer)] = randomImage(rnd, n, n)
    val loaded = ArrayList<String>()
    var previousMask: RgbaImage? = null
    val src = object : MasterSource {
      override val layerNames: Collection<String> = store.keys
      override fun loadRgba(layerName: String): RgbaImage {
        previousMask?.data?.fill(0)
        loaded.add(layerName)
        val copy = store.getValue(layerName).let { RgbaImage(it.width, it.height, it.data.copyOf()) }
        previousMask = if (loaded.size > 2) copy else null
        return copy
      }
    }
    val plan = CatAssetPool(MASTER_RESOLUTION, src).furPlan(part, variant, CancelToken.NONE)

    assertEquals(listOf("fur_base", "linework").map { C.layerKey(part, variant, it) }, loaded.take(2))
    assertTrue("至少須有 2 張遮罩才能驗證逐張載入", loaded.size >= 4)
    val refMasks = LinkedHashMap<String, RgbaImage>()
    for (layers in C.PATTERN_MASK_LAYERS.values) for (layer in layers) {
      if (!refMasks.containsKey(layer)) refMasks[layer] = store.getValue(C.layerKey(part, variant, layer))
    }
    val expected = referenceBuildTintPlan(
      store.getValue(C.layerKey(part, variant, "fur_base")),
      store.getValue(C.layerKey(part, variant, "linework")),
      refMasks,
    )
    assertSamePlan(expected, plan)
  }

  @Test
  fun builderRejectsMismatchedDuplicateAndLateMasks() {
    val rnd = Random(1L)
    val base = randomImage(rnd, 8, 8)
    val b = TintPlanBuilder(base, null)
    try {
      b.addMask("m", randomImage(rnd, 4, 8)); fail("尺寸不一致應拒絕")
    } catch (e: CompositorException) {
      assertEquals(CompositorErrorCodes.INVALID_INPUT, e.code)
    }
    b.addMask("m", randomImage(rnd, 8, 8))
    assertTrue(b.hasMask("m"))
    try {
      b.addMask("m", randomImage(rnd, 8, 8)); fail("重複遮罩應拒絕")
    } catch (e: CompositorException) {
      assertEquals(CompositorErrorCodes.INVALID_INPUT, e.code)
    }
    b.build()
    try {
      b.addMask("n", randomImage(rnd, 8, 8)); fail("建構後不可再加入")
    } catch (e: IllegalStateException) {
      // 預期
    }
    try {
      TintPlanBuilder(base, randomImage(rnd, 8, 4)); fail("上層尺寸不一致應拒絕")
    } catch (e: CompositorException) {
      assertEquals(CompositorErrorCodes.INVALID_INPUT, e.code)
    }
  }
}
