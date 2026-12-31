package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C

/** 單一外觀之預備結果（色彩查表、變體解析、警告）；逐槽位合成共用，不持有任何大型像素。 */
class PreparedCat internal constructor(
  val appearance: CatAppearance,
  val resolved: ResolvedVisualOptions,
  val variants: ResolvedVariants,
  val limbVariant: String,
  val warnings: List<CompositorWarning>,
  internal val primaryLut: ColorLut,
  internal val secondLut: ColorLut?,
  internal val calico: CalicoLuts?,
  internal val noseLut: ColorLut,
  internal val noseSecondLut: ColorLut?,
  internal val pawLut: ColorLut,
  internal val pawSecondLut: ColorLut?,
  internal val irisLeftHex: String,
  internal val irisRightHex: String,
  /** 嘴線與閉眼線（含側面）的顯示色；null 表示不啟用。 */
  internal val mouthLine: Rgb255?,
  internal val eyeLine: Rgb255?,
)

internal class CalicoLuts(val white: ColorLut, val a: ColorLut, val b: ColorLut)

/**
 * 3 層預合成核心（移植自 packages/cat-compositor/src/compositor.ts 之 `compose`）。
 * 純 JVM；單一池對應單一解析度。逐槽位合成（[composeSlot]）以便呼叫端串流處理，不同時持有 17 張大圖。
 */
class CatCompositorCore(val pool: CatAssetPool) {

  /** 解析輸入、色彩與警告（不讀像素；缺資產以 [CompositorException] 回報）。 */
  fun prepare(a: CatAppearance, includePoseSlots: Boolean = false): PreparedCat {
    val resolved = resolveVisualOptions(a)
    val rv = resolveCompositorVariants(a, resolved, includePoseSlots) { part, variant, layer -> pool.has(part, variant, layer) }

    val primary = parseHex(a.primaryHex, "colorParams.primaryHex")
    val secondary = a.secondaryHex?.let { parseHex(it, "colorParams.secondaryHex") }
    val nose = DisplayColors.nose(resolved.coatPattern, primary, parseHex(resolved.noseColor.hex, "noseColor.hex"))
    val noseSecondary = resolved.noseColor.secondaryHex?.let { parseHex(it, "noseColor.secondaryHex") }
    val paw = parseHex(resolved.pawPadColor.hex, "pawPadColor.hex")
    val pawSecondary = resolved.pawPadColor.secondaryHex?.let { parseHex(it, "pawPadColor.secondaryHex") }
    val iris = C.IRIS_COLOR_TABLE.getValue(resolved.pupilColor)

    val primaryLut = shadedLut(primary)
    var secondLut: ColorLut? = null
    var calico: CalicoLuts? = null
    when (resolved.coatPattern) {
      "solid" -> Unit
      "colorpoint" -> secondLut = if (secondary != null) shadedLut(secondary) else primaryLut
      "tabby_mackerel" -> secondLut = if (secondary != null) shadedLut(secondary) else shadedLut(primary, C.TABBY_FALLBACK_FACTOR)
      "bicolor_tuxedo" -> secondLut = shadedLut(parseHex(C.PATTERN_WHITE_HEX, "PATTERN_WHITE_HEX"))
      "calico" -> calico = CalicoLuts(
        white = shadedLut(parseHex(C.PATTERN_WHITE_HEX, "PATTERN_WHITE_HEX")),
        a = primaryLut,
        b = shadedLut(secondary ?: parseHex(C.PATTERN_DARK_FALLBACK_HEX, "PATTERN_DARK_FALLBACK_HEX")),
      )
      "tortoiseshell" -> secondLut = shadedLut(secondary ?: parseHex(C.PATTERN_DARK_FALLBACK_HEX, "PATTERN_DARK_FALLBACK_HEX"))
      "starry_rare" -> secondLut = screenLut(primaryLut, parseHex(C.STARRY_SCREEN_HEX, "STARRY_SCREEN_HEX"))
    }
    return PreparedCat(
      a, resolved, rv.variants, rv.limbVariant, rv.warnings,
      primaryLut, secondLut, calico,
      shadedLut(nose), noseSecondary?.let { shadedLut(it) },
      shadedLut(paw), pawSecondary?.let { shadedLut(it) },
      iris.first, iris.second,
      DisplayColors.mouthLine(resolved.coatPattern, primary),
      DisplayColors.eyeLine(resolved.coatPattern, primary),
    )
  }

  /** 預建測試貓基準變體之全部 TintPlan（可選；於背景執行緒暖機）。 */
  fun prewarm(token: CancelToken = CancelToken.NONE) {
    val baseline = listOf(
      "head" to C.BASELINE_HEAD, "ear_L" to C.BASELINE_EARS, "ear_R" to C.BASELINE_EARS,
      "body_torso" to C.BASELINE_BODY, "arm_L" to C.FIXED_LIMB, "arm_R" to C.FIXED_LIMB,
      "leg_L" to C.FIXED_LIMB, "leg_R" to C.FIXED_LIMB, "tail" to C.BASELINE_TAIL,
    )
    for ((part, variant) in baseline) pool.furPlan(part, variant, token)
    if (pool.hasAll("chest_ruff", C.FIXED_CHEST_RUFF, listOf("fur_base", "linework"))) pool.furPlan("chest_ruff", C.FIXED_CHEST_RUFF, token)
    pool.eyeSocketLinework("eye_socket_L", C.BASELINE_EYES, token)
    pool.eyeSocketLinework("eye_socket_R", C.BASELINE_EYES, token)
    pool.featurePlan("eye_iris", token)
    pool.featurePlan("nose", token)
    pool.featurePlan("paw_pad", token)
  }

  /** 上色用的遮罩：需要時修整邊緣（#391）；沒有遮罩時回傳 null。 */
  private fun shownMask(plan: TintPlan, pattern: String, part: String, variant: String, layer: String): ByteArray? {
    val mask = plan.masks[layer] ?: return null
    if (part == "head" && MaskEdges.fadesChin(pattern, variant)) return MaskEdges.chinFadeMask(plan, mask)
    val until = if (part == "body_torso") MaskEdges.fraysPose(pattern, variant) else 0
    if (until != 0) return MaskEdges.furEdgeMask(plan, mask, until = until)
    return mask
  }

  /** 頭部毛底偏暗的頭型，淺色毛改用提亮的查表；其他部位與顏色照原樣（#391）。[ref] 第 255 格為判斷深淺用的毛色。 */
  private fun toned(part: String, variant: String, lut: ColorLut, ref: ColorLut = lut): ColorLut =
    if (part == "head" && DisplayColors.brightensHead(variant, ref.r[255].toDouble(), ref.g[255].toDouble(), ref.b[255].toDouble())) headLut(lut) else lut

  private fun composeFur(p: PreparedCat, part: String, variant: String, token: CancelToken): RgbaImage {
    val plan = pool.furPlan(part, variant, token)
    val out = plan.template.copyOf()
    val pattern = p.resolved.coatPattern
    val maskLayers = C.PATTERN_MASK_LAYERS.getValue(pattern)
    val paws = if (pattern == "colorpoint" && part == "body_torso") posePaws[variant] else null
    val base = toned(part, variant, p.primaryLut)
    val second = p.secondLut?.let { toned(part, variant, it, if (pattern == "starry_rare") p.primaryLut else it) }
    if (paws != null) {
      val socks = plan.masks.getValue("mask_bicolor_tuxedo")
      runLerp(plan, out, base, requireNotNull(second), pawMask(plan, socks, paws), C.PATTERN_STRENGTH.getValue(pattern))
    } else if (!C.PATTERN_APPLICABLE_PARTS.getValue(pattern).contains(part)) {
      runSolid(plan, out, base)
    } else if (p.calico != null) {
      val maskA = shownMask(plan, pattern, part, variant, maskLayers[0])
      val maskB = shownMask(plan, pattern, part, variant, maskLayers[1])
      if (maskA == null && maskB == null) runSolid(plan, out, base)
      else runCalico(plan, out, toned(part, variant, p.calico.white), base, toned(part, variant, p.calico.b), maskA, maskB, C.PATTERN_STRENGTH.getValue("calico"))
    } else {
      val mask = shownMask(plan, pattern, part, variant, maskLayers[0])
      if (mask == null || second == null || pattern == "solid") runSolid(plan, out, base)
      else runLerp(plan, out, base, second, mask, C.PATTERN_STRENGTH.getValue(pattern))
    }
    return RgbaImage(plan.width, plan.height, out)
  }

  private fun composeIris(p: PreparedCat, hex: String, token: CancelToken): RgbaImage {
    val plan = pool.featurePlan("eye_iris", token)
    val out = plan.template.copyOf()
    runSolid(plan, out, shadedLut(parseHex(hex, "iris")))
    return RgbaImage(plan.width, plan.height, out)
  }

  private fun composeNose(p: PreparedCat, token: CancelToken): RgbaImage {
    val plan = pool.featurePlan("nose", token)
    val out = plan.template.copyOf()
    val mask = plan.masks["mottle_mask"]
    val sec = p.noseSecondLut
    if (sec != null && mask != null) runLerp(plan, out, p.noseLut, sec, mask, 1.0) else runSolid(plan, out, p.noseLut)
    return RgbaImage(plan.width, plan.height, out)
  }

  private fun composePaw(p: PreparedCat, token: CancelToken): RgbaImage {
    val plan = pool.featurePlan("paw_pad", token)
    val out = plan.template.copyOf()
    val mask = plan.masks["mottle_mask"]
    val sec = p.pawSecondLut
    if (sec != null && mask != null) runLerp(plan, out, p.pawLut, sec, mask, 1.0) else runSolid(plan, out, p.pawLut)
    return RgbaImage(plan.width, plan.height, out)
  }

  /**
   * 合成單一槽位（回傳之影像由呼叫端擁有；眼框線稿為共用唯讀資料）。
   * 每個槽位開始前檢查取消旗標（母片載入亦會檢查）。
   */
  fun composeSlot(p: PreparedCat, slot: String, token: CancelToken = CancelToken.NONE): RgbaImage {
    token.throwIfCancelled()
    val v = p.variants
    return when (slot) {
      "slot_head" -> composeFur(p, "head", v.head, token)
      "slot_ear_L" -> composeFur(p, "ear_L", v.ears, token)
      "slot_ear_R" -> composeFur(p, "ear_R", v.ears, token)
      "slot_eye_socket_L" -> pool.eyeSocketLinework("eye_socket_L", v.eyes, token)
      "slot_eye_socket_R" -> pool.eyeSocketLinework("eye_socket_R", v.eyes, token)
      "slot_eye_iris_L" -> composeIris(p, p.irisLeftHex, token)
      "slot_eye_iris_R" -> composeIris(p, p.irisRightHex, token)
      "slot_nose" -> composeNose(p, token)
      "slot_body_torso" -> composeFur(p, "body_torso", v.body, token)
      "slot_chest_ruff" ->
        if (p.resolved.coatLength == "long" && pool.hasAll("chest_ruff", C.FIXED_CHEST_RUFF, listOf("fur_base", "linework"))) {
          composeFur(p, "chest_ruff", C.FIXED_CHEST_RUFF, token)
        } else {
          createTransparentPixel()
        }
      "slot_arm_L" -> composeFur(p, "arm_L", p.limbVariant, token)
      "slot_arm_R" -> composeFur(p, "arm_R", p.limbVariant, token)
      "slot_paw_pad_L", "slot_paw_pad_R" -> composePaw(p, token)
      "slot_leg_L" -> composeFur(p, "leg_L", p.limbVariant, token)
      "slot_leg_R" -> composeFur(p, "leg_R", p.limbVariant, token)
      "slot_tail" -> fitSlot(composeFur(p, "tail", v.tail, token), v.tail, true, token)
      // 專用姿勢槽（assetId 18..24）與理毛槽（54..56）：沿用 composeFur 與該貓毛色／花色（不可略過，缺母片由 furPlan 以 ASSET_MISSING 拋出）
      in C.POSED_BODY_SLOTS ->
        fitSlot(composeFur(p, "body_torso", C.POSED_BODY_SLOTS.getValue(slot), token), v.body, false, token)
      else -> throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "未知槽位 $slot")
    }
  }
}

// Keep the inverse transforms in sync with cat-compositor/src/compositor.ts.
// Tail roots use the rig's 1024px coordinates. Scale poses around their centre.
private fun fitSlot(src: RgbaImage, variant: String, tail: Boolean, token: CancelToken): RgbaImage {
  var xx = 1.0
  var xy = 0.0
  var yy = 1.0
  var rootX = 512.0
  var rootY = 512.0
  if (tail) {
    when (variant) {
      // #391. Keep in sync with compositor.ts: length 0.45, thickness 0.75, root cut behind the body.
      "short_bobtail" -> { xx = 1 / 0.45; yy = 1 / 0.75; rootX = -327.56; rootY = 474.33 }
      "long_straight" -> { xx = 0.94; yy = xx; xy = 0.85; rootX = 148.0; rootY = 830.0 }
      // #391. Turned upwards and enlarged, so more than the tip shows beside the body.
      "fluffy_plume" -> { xx = 1.05; yy = xx; xy = 0.30; rootX = 172.0; rootY = 790.0 }
      "kinked_kirin" -> { xx = 0.38; yy = xx; xy = 1.04; rootX = 325.0; rootY = 870.0 }
      else -> return src
    }
  } else {
    when (variant) {
      "chubby" -> xx = 0.94
      "large_fluffy" -> { xx = 0.96; yy = 0.96 }
      "giant_fluffy" -> { xx = 0.93; yy = 0.94 }
      "short_legs" -> yy = 1.08
      else -> return src
    }
  }
  val bobtail = tail && variant == "short_bobtail"
  val w = src.width
  val h = src.height
  val data = ByteArray(src.data.size)
  val unit = w / 1024.0
  for (y in 0 until h) {
    if (y % 32 == 0) token.throwIfCancelled()
    val dy = y + 0.5 - h / 2.0
    for (x in 0 until w) {
      val dx = x + 0.5 - (if (tail) 116 else 512) * unit
      var px = rootX * unit + xx * dx + xy * dy
      // #391. Lengthen only the hidden root and squeeze its flat cut, so no pose uncovers the cut.
      if (bobtail && px < 260 * unit) px = Math.min(232.6 * unit + 0.1054 * px, 8 * px + 2601 * unit)
      val sx = Math.floor(px).toInt()
      val sy = Math.floor(rootY * unit - xy * dx + yy * dy).toInt()
      if (sx !in 0 until w || sy !in 0 until h) continue
      val from = (sy * w + sx) * 4
      val to = (y * w + x) * 4
      for (c in 0..3) data[to + c] = src.data[from + c]
    }
  }
  return RgbaImage(w, h, data)
}

// #260. Keep these 300-unit paw regions and falloff in sync with compositor.ts.
private val posePaws = mapOf(
  "pose_belly_roll" to arrayOf(intArrayOf(113, 134, 24, 28), intArrayOf(157, 112, 22, 24), intArrayOf(251, 176, 26, 32), intArrayOf(183, 212, 22, 33)),
  "pose_jump_leap" to arrayOf(intArrayOf(33, 228, 22, 30), intArrayOf(77, 237, 24, 28), intArrayOf(228, 176, 27, 20), intArrayOf(265, 153, 22, 19)),
  "pose_sleep_curl" to arrayOf(intArrayOf(60, 214, 22, 18), intArrayOf(92, 224, 26, 16), intArrayOf(192, 217, 36, 18)),
  "pose_loaf" to arrayOf(intArrayOf(100, 217, 20, 14)),
  "pose_play" to arrayOf(intArrayOf(32, 215, 24, 18), intArrayOf(85, 223, 26, 19), intArrayOf(235, 215, 24, 22), intArrayOf(192, 208, 18, 12)),
  "pose_side_sleep" to arrayOf(intArrayOf(25, 187, 22, 16), intArrayOf(65, 200, 24, 16), intArrayOf(272, 185, 20, 16), intArrayOf(245, 195, 22, 16)),
  "pose_stretch" to arrayOf(intArrayOf(40, 252, 26, 19), intArrayOf(102, 265, 28, 19), intArrayOf(242, 215, 24, 22)),
  "pose_groom_face" to arrayOf(intArrayOf(96, 164, 20, 18), intArrayOf(89, 231, 26, 18), intArrayOf(129, 226, 17, 12), intArrayOf(199, 231, 28, 17)),
  "pose_groom_chest" to arrayOf(intArrayOf(92, 258, 22, 18), intArrayOf(127, 264, 26, 19), intArrayOf(188, 259, 27, 17)),
  "pose_groom_leg" to arrayOf(intArrayOf(56, 235, 24, 17), intArrayOf(111, 247, 26, 18), intArrayOf(189, 250, 28, 22), intArrayOf(201, 70, 24, 28)),
)

private fun pawMask(plan: TintPlan, socks: ByteArray, paws: Array<IntArray>): ByteArray =
  ByteArray(socks.size) { i ->
    val alpha = socks[i].toInt() and 255
    if (alpha == 0) return@ByteArray 0
    val pixel = plan.offsets[i] / 4
    val x = (pixel % plan.width + 0.5) * 300 / plan.width
    val y = (pixel / plan.width + 0.5) * 300 / plan.height
    var weight = 0.0
    for ((cx, cy, rx, ry) in paws) {
      val dx = (x - cx) / rx
      val dy = (y - cy) / ry
      weight = maxOf(weight, 1 - dx * dx - dy * dy)
    }
    (alpha * minOf(1.0, weight * 1.5) + 0.5).toInt().toByte()
  }
