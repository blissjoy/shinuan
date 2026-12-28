package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** 側面槽合成之單元測試（合成母片；開發自測，不等於獨立 QA 驗收）。 */
class SideCompositorTest {

  /** 正面母片：沿用既有假來源，另加側面遠側眼需要的 standard_round 頭。 */
  private class MainSource(
    private val inner: MasterSource = NativeCompositorEngineTest.FakeSource(),
  ) : MasterSource {
    override val layerNames: Collection<String> = inner.layerNames +
      listOf("head__standard_round__fur_base", "head__standard_round__linework")

    override fun loadRgba(layerName: String): RgbaImage = inner.loadRgba(layerName)
  }

  /**
   * 側面假母片：線稿全透明；`fur_base`／`base` 為白（胸毛為中灰且只有下半不透明）；
   * `mask_iris_far` 只有右半有值；其餘遮罩全零。
   */
  private val sideLoads = AtomicInteger()

  private fun sideImage(name: String): RgbaImage {
    sideLoads.incrementAndGet()
    val n = MASTER_RESOLUTION
    val d = ByteArray(n * n * 4)
    val chest = name.startsWith("side_chest_ruff__")
    val lum = if (chest) 112 else 255
    val isBase = name.endsWith("__fur_base") || name.endsWith("__base")
    val isFarIris = name.endsWith("__mask_iris_far")
    for (y in 0 until n) {
      for (x in 0 until n) {
        val opaque = (isBase && (!chest || y >= n / 2)) || (isFarIris && x >= n / 2)
        if (!opaque) continue
        val i = (y * n + x) * 4
        d[i] = lum.toByte()
        d[i + 1] = lum.toByte()
        d[i + 2] = lum.toByte()
        d[i + 3] = 255.toByte()
      }
    }
    return RgbaImage(n, n, d)
  }

  private fun sidePool(names: List<String> = SideAssets.LAYER_NAMES) = SideAssetPool(names, load = ::sideImage)

  private fun engine(pool: SideAssetPool? = sidePool()) = NativeCompositorEngine(MainSource(), sideAssets = pool)

  private val appearance = CatAppearance(
    head = "standard_round", ears = C.BASELINE_EARS, eyes = C.BASELINE_EYES, body = C.BASELINE_BODY,
    tail = C.BASELINE_TAIL, coatPattern = "solid", pupilColor = "amber",
    primaryHex = "#C08040", secondaryHex = null, coatLength = "short",
  )

  private fun compose(e: NativeCompositorEngine, a: CatAppearance, side: Boolean): LinkedHashMap<String, RgbaImage> {
    val out = LinkedHashMap<String, RgbaImage>()
    e.composeStageSlots("k", a, includeSideSlots = side) { slot, img -> out[slot] = img }
    return out
  }

  private fun rgba(img: RgbaImage, x: Int, y: Int): List<Int> =
    (0..3).map { img.data[(y * img.width + x) * 4 + it].toInt() and 255 }

  @Test
  fun sideSlotOrderAndAssetIdsMatchTs() {
    assertEquals(
      listOf(
        "slot_side_head_right", "slot_side_head_left",
        "slot_side_ear_near_right", "slot_side_ear_near_left",
        "slot_side_ear_far_right", "slot_side_ear_far_left",
        "slot_side_eye_open_right", "slot_side_eye_open_left", "slot_side_eye_closed",
        "slot_side_torso", "slot_side_arm_near", "slot_side_arm_far", "slot_side_leg_near", "slot_side_leg_far",
        "slot_side_tail", "slot_side_pose_turn_15", "slot_side_pose_turn_34", "slot_side_pose_turn_profile",
        "slot_side_pose_side_crouch", "slot_side_chest_ruff",
      ),
      C.SIDE_SLOT_NAMES,
    )
    assertEquals((25..44).toList(), C.SIDE_SLOT_NAMES.map { C.SIDE_SLOT_ASSET_IDS.getValue(it) })
    assertEquals(24, C.ALL_STAGE_SLOT_NAMES.size)
  }

  @Test
  fun layerListAliasesAndEmptyMasksMatchManifest() {
    val text = File("../../../assets/cats/side_rig/manifest.json").readText()
    val files = Regex("\"file\"\\s*:\\s*\"([a-z0-9_]+)\\.png\"").findAll(text).map { it.groupValues[1] }.toList()
    assertEquals(325, files.size)
    assertEquals(files.sorted(), SideAssets.LAYER_NAMES)

    fun block(key: String, open: Char, close: Char): String {
      val from = text.indexOf(open, text.indexOf("\"$key\""))
      return text.substring(from + 1, text.indexOf(close, from))
    }
    val strings = Regex("\"([a-z0-9_]+)(?:\\.png)?\"")
    val aliases = strings.findAll(block("aliases", '{', '}')).map { it.groupValues[1] }.chunked(2).associate { it[0] to it[1] }
    assertEquals(aliases, SideAssets.LAYER_ALIASES)
    val empty = strings.findAll(block("emptyMasks", '[', ']')).map { it.groupValues[1] }.toList()
    assertEquals(empty.sorted(), SideAssets.EMPTY_MASKS.sorted())
  }

  @Test
  fun defaultOutputIsUnchangedAndDoesNotTouchSideAssets() {
    val without = engine(null).use { compose(it, appearance, false) }
    val with = engine().use { compose(it, appearance, false) }
    assertEquals(C.SLOT_NAMES, with.keys.toList())
    for (slot in C.SLOT_NAMES) assertArrayEquals(slot, without.getValue(slot).data, with.getValue(slot).data)
    assertEquals(0, sideLoads.get())
  }

  @Test
  fun missingFilesFailBeforeAnySlotAndAreListed() {
    val gone = listOf(SideAssets.LAYER_NAMES[0], SideAssets.LAYER_NAMES[324])
    engine(sidePool(SideAssets.LAYER_NAMES - gone.toSet())).use { e ->
      val seen = ArrayList<String>()
      val error = assertThrows(CompositorException::class.java) {
        e.composeStageSlots("k", appearance, includeSideSlots = true) { slot, _ -> seen.add(slot) }
      }
      assertEquals(CompositorErrorCodes.ASSET_MISSING, error.code)
      assertEquals(
        "cat-compositor：includeSideSlots 需要整組側面素材，缺 2／325 張：${gone[0]}.png、${gone[1]}.png",
        error.message,
      )
      assertTrue(seen.isEmpty())
    }
    engine(null).use { e ->
      val error = assertThrows(CompositorException::class.java) { compose(e, appearance, true) }
      assertTrue(error.message.orEmpty().contains("缺 325／325 張"))
    }
    assertEquals(0, sideLoads.get())
  }

  @Test
  fun heterochromiaEyesSwapWithFacingDirection() {
    val out = engine().use { compose(it, appearance.copy(pupilColor = "heterochromia_blue_gold"), true) }
    assertEquals(C.SLOT_NAMES + C.SIDE_SLOT_NAMES, out.keys.toList())
    val blue = listOf(0x5C, 0x95, 0xC9, 255)
    val gold = listOf(0xD8, 0x94, 0x38, 255)
    val right = out.getValue("slot_side_eye_open_right")
    assertEquals(512, right.width)
    assertEquals(blue, rgba(right, 10, 10))
    assertEquals(gold, rgba(right, 500, 10))
    val left = out.getValue("slot_side_eye_open_left")
    assertEquals(gold, rgba(left, 10, 10))
    assertEquals(blue, rgba(left, 500, 10))
  }

  @Test
  fun longCoatAddsChestRuffToSlotAndPoses() {
    val short = engine().use { compose(it, appearance, true) }
    val long = engine().use { compose(it, appearance.copy(coatLength = "long"), true) }
    assertEquals(1, short.getValue("slot_side_chest_ruff").width)
    assertEquals(listOf(0, 0, 0, 0), rgba(short.getValue("slot_side_chest_ruff"), 0, 0))

    val ruff = long.getValue("slot_side_chest_ruff")
    assertEquals(512, ruff.width)
    assertEquals(0, rgba(ruff, 10, 10)[3])
    assertEquals(255, rgba(ruff, 10, 500)[3])

    for (pose in SideAssets.POSE_VARIANTS) {
      val slot = "slot_side_$pose"
      val plain = short.getValue(slot)
      val furry = long.getValue(slot)
      assertEquals(slot, rgba(plain, 10, 10), rgba(plain, 10, 500))
      assertEquals(slot, rgba(plain, 10, 10), rgba(furry, 10, 10))
      assertEquals(slot, rgba(ruff, 10, 500), rgba(furry, 10, 500))
    }
  }

  /** 直接合成側面槽（略過正面槽）；母片見 [patternedImage]。 */
  private fun sideComposer(a: CatAppearance, resolution: Int = 512, load: (String) -> RgbaImage = ::patternedImage) =
    SideCompositor(
      SideAssetPool(SideAssets.LAYER_NAMES, resolution, load),
      CatCompositorCore(CatAssetPool(512, MainSource())).prepare(a),
      CancelToken(),
    )

  /**
   * 底圖全白不透明；`mask_tortoiseshell` 只有左半、`mask_calico_patch_b` 只有右半；
   * 線稿最上兩列為不透明 (100, 60, 30)，閉眼線稿其餘各列為涵蓋 0～255 的漸層與半透明。
   * 每 2×2 像素同值，縮半不改變數值。
   */
  private fun patternedImage(name: String): RgbaImage {
    val n = MASTER_RESOLUTION
    val d = ByteArray(n * n * 4)
    val isBase = name.endsWith("__fur_base") || name.endsWith("__base")
    val isLine = name.endsWith("__linework")
    val isClosedEye = name.startsWith("side_eye_closed__")
    for (y in 0 until n) {
      for (x in 0 until n) {
        val v = (x / 2) % 256
        val px = when {
          isBase -> intArrayOf(255, 255, 255, 255)
          isLine && y < 2 -> intArrayOf(100, 60, 30, 255)
          isClosedEye -> intArrayOf(v, 255 - v, v / 2, if (y < n / 2) 255 else 100)
          name.endsWith("__mask_tortoiseshell") && x < n / 2 -> intArrayOf(255, 255, 255, 255)
          name.endsWith("__mask_calico_patch_b") && x >= n / 2 -> intArrayOf(255, 255, 255, 255)
          else -> continue
        }
        val i = (y * n + x) * 4
        for (c in 0..3) d[i + c] = px[c].toByte()
      }
    }
    return RgbaImage(n, n, d)
  }

  @Test
  fun tortoiseshellLimbMasksFollowTs() {
    val composer = sideComposer(appearance.copy(coatPattern = "tortoiseshell", secondaryHex = "#204060"))
    val primary = listOf(0xC0, 0x80, 0x40, 255)
    val patch = listOf(51, 72, 92, 255) // 主色朝次色內插 0.88
    fun leftRight(slot: String) = composer.composeSlot(slot).let { rgba(it, 10, 100) to rgba(it, 500, 100) }

    assertEquals("遠側後腳用 patch_b", primary to patch, leftRight("slot_side_leg_far"))
    assertEquals("近側後腳用 mask_tortoiseshell", patch to primary, leftRight("slot_side_leg_near"))
    assertEquals("近側前腳純主色", primary to primary, leftRight("slot_side_arm_near"))
    assertEquals("遠側前腳純主色", primary to primary, leftRight("slot_side_arm_far"))
    assertEquals("身體用 patch_b", primary to patch, leftRight("slot_side_torso"))
  }

  @Test
  fun closedEyeIsBrightenedOnlyBelowLumaThreshold() {
    // 1024 不縮圖，合成器直接拿到同一份母片，可檢查有沒有改到素材。
    val source = patternedImage("side_eye_closed__standard_round__linework")
    val original = source.data.copyOf()
    fun closed(primary: String, secondary: String?, pattern: String): ByteArray =
      sideComposer(appearance.copy(primaryHex = primary, secondaryHex = secondary, coatPattern = pattern), 1024) { source }
        .composeSlot("slot_side_eye_closed").data

    val bright = ByteArray(original.size) { i ->
      val v = original[i].toInt() and 255
      if (i % 4 == 3) original[i] else minOf(255, (v * 3 + 1) / 2).toByte()
    }
    // 玳瑁、重點色不套用閉眼線顯示色，沿用乘 1.5。
    for ((primary, pattern) in listOf("#2E2E2E" to "tortoiseshell", "#313131" to "colorpoint")) {
      assertArrayEquals("$primary $pattern", bright, closed(primary, null, pattern))
    }
    for ((primary, line) in listOf("#2B2B2B" to Rgb255(88, 88, 88), "#523A2C" to Rgb255(141, 100, 76))) {
      for (pattern in listOf("solid", "bicolor_tuxedo")) {
        assertArrayEquals("$primary $pattern", DisplayColors.recolorFaceLine(source, line).data, closed(primary, null, pattern))
      }
    }
    // #323232 的亮度恰為門檻 50，不提亮；#5A5A5A 恰為閉眼線門檻 90，不換色。
    for ((primary, secondary, pattern) in listOf(
      Triple("#323232", null, "tortoiseshell"),
      Triple("#333333", null, "colorpoint"),
      Triple("#5A5A5A", null, "solid"),
      Triple("#C08040", "#204060", "tortoiseshell"),
      Triple("#2E2E2E", "#C08040", "calico"),
    )) {
      assertArrayEquals("$primary $pattern", original, closed(primary, secondary, pattern))
    }
    assertArrayEquals("素材不可被改動", original, source.data)
  }

  @Test
  fun brighteningAffectsOnlyClosedEyeSlot() {
    val composer = sideComposer(appearance.copy(primaryHex = "#2B2B2B", coatLength = "long"))
    for (slot in C.SIDE_SLOT_NAMES) {
      val expected = if (slot == "slot_side_eye_closed") listOf(88, 88, 88, 255) else listOf(100, 60, 30, 255)
      assertEquals(slot, expected, rgba(composer.composeSlot(slot), 0, 0))
    }
  }
}
