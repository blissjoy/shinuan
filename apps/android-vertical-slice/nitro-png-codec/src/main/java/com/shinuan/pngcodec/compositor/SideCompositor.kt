package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C

/**
 * 單一外觀的側面槽合成（#292 A-2；移植自 TS `composeSideSlots`，契約 §3.1.2）。
 * 影像幾何已在素材內完成，此處只上色與疊合；唯一的位移是短腿蓬鬆長尾上移（#395），短腿下移仍由 Rive 處理（M-292-11）。
 * 側面圖無花色遮罩的零件呈主色，不發警告。
 *
 * 逐槽位合成；已載入母片只保留到同一零件變體用完（左右朝向相鄰，可共用），上色計畫用完即放。
 * 非執行緒安全。
 */
internal class SideCompositor(
  private val pool: SideAssetPool,
  private val p: PreparedCat,
  private val token: CancelToken,
) {
  private val pattern = p.resolved.coatPattern
  private val long = p.resolved.coatLength == "long"
  private val shortLegs = p.variants.body == C.SHORT_LEGS_BODY
  private val torso = if (shortLegs) "normal" else p.variants.body
  private val limb = if (shortLegs || p.variants.body == "chubby") p.variants.body else "normal"

  private var loadedKey: String? = null
  private val loaded = HashMap<String, RgbaImage>()

  private class Step(val mask: String, val lut: ColorLut, val strength: Double)

  private fun layer(name: String): RgbaImage? {
    val actual = SideAssets.resolveLayerName(name) ?: return null
    return loaded.getOrPut(actual) { pool.loadLayer(actual, token) }
  }

  private fun need(name: String): RgbaImage =
    layer(name) ?: throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "cat-compositor：側面零件清單沒有 $name")

  /** [steps] 依序套用；沒有該遮罩時略過。[frays] 不為 0 時色塊先對齊位置（#395），直線邊緣再改成毛邊（#391）。 */
  private fun tint(key: String, baseLayer: String, base: ColorLut, steps: List<Step>, frays: Double = 0.0): RgbaImage {
    if (key != loadedKey) {
      loaded.clear()
      loadedKey = key
    }
    val masks = LinkedHashMap<String, RgbaImage>()
    for (step in steps) layer("${key}__${step.mask}")?.let { masks[step.mask] = it }
    val plan = buildTintPlan(SideTouchup.trimEarRoot(key, need("${key}__$baseLayer")), need("${key}__linework"), masks)
    val out = plan.template.copyOf()
    val until = if (key.startsWith("side_head")) MaskEdges.HEAD_FRAY_UNTIL else 9999
    val distance by lazy(LazyThreadSafetyMode.NONE) { MaskEdges.silhouetteDistance(plan) }
    runSteps(
      plan, out, base,
      steps.mapNotNull { step ->
        plan.masks[step.mask]?.let {
          val shown = if (frays > 0 && step.mask != "mask_nose") {
            val placed = MaskEdges.placeSidePatch(key, step.mask, plan, it)
            MaskEdges.cheekGapMask(key, step.mask, plan, MaskEdges.furEdgeMask(plan, placed, frays, until, distance))
          } else {
            it
          }
          TintStep(step.lut, shown, step.strength)
        }
      },
    )
    return RgbaImage(plan.width, plan.height, out)
  }

  private fun fur(part: String, variant: String, facingLeft: Boolean = false): RgbaImage {
    // 只有頭與耳有朝左專用的三花／玳瑁遮罩（D-SW03-21）。
    val suffix = if (facingLeft) "_left" else ""
    val steps = ArrayList<Step>()
    var base = p.primaryLut
    val calico = p.calico
    val second = p.secondLut
    if (calico != null) {
      base = calico.white // 胸毛沒有色塊遮罩，側面固定白底（M-292-10）
      val strength = C.PATTERN_STRENGTH.getValue("calico")
      steps.add(Step("mask_calico_patch_a$suffix", calico.a, strength))
      steps.add(Step("mask_calico_patch_b$suffix", calico.b, strength))
    } else if (second != null && pattern != "solid" && pattern != "calico") {
      // 玳瑁（M-292-22）：前腳比照正面維持純色（近側為空遮罩、遠側無此遮罩）；近側後腳有專用遮罩，遠側後腳與身體同用 patch_b。
      val usesTortieMask = part.startsWith("side_arm") || part == "side_leg_near"
      val mask = when {
        pattern != "tortoiseshell" -> C.PATTERN_MASK_LAYERS.getValue(pattern)[0]
        usesTortieMask -> "mask_tortoiseshell"
        else -> "mask_calico_patch_b$suffix"
      }
      steps.add(Step(mask, second, C.PATTERN_STRENGTH.getValue(pattern)))
    }
    if (part == "side_head") steps.add(Step("mask_nose", p.noseLut, 1.0))
    return tint("${part}__$variant", "fur_base", base, steps, MaskEdges.fraysSide(pattern, part))
  }

  /** 近側眼：朝右為貓的左眼，朝左為右眼（D-SW03-11）；遠側眼只有標準圓頭看得到。 */
  private fun eye(nearHex: String, farHex: String): RgbaImage = tint(
    "side_eye_open__${p.variants.head}_${p.variants.eyes}",
    "base",
    shadedLut(parseHex(nearHex, "iris")),
    listOf(Step("mask_iris_far", shadedLut(parseHex(farHex, "iris")), 1.0)),
  )

  /**
   * 側面閉眼線稿：深色毛改用閉眼線的顯示色（M-395-3、M-395-6）。
   * 未啟用時（重點色、三花、玳瑁與較淺的主色）沿用 M-292-21：深色毛提亮 RGB，其餘原樣複製。透明度都不變。
   */
  private fun closedEye(line: RgbaImage): RgbaImage {
    if (p.eyeLine != null) return DisplayColors.recolorFaceLine(line, p.eyeLine)
    val data = line.data.copyOf()
    val fur = if (p.calico != null) {
      parseHex(C.PATTERN_WHITE_HEX, "PATTERN_WHITE_HEX")
    } else {
      parseHex(p.appearance.primaryHex, "colorParams.primaryHex")
    }
    if (0.2126 * fur.r + 0.7152 * fur.g + 0.0722 * fur.b < C.SIDE_CLOSED_EYE_DARK_LUMA) {
      for (i in data.indices) {
        if (i % 4 != 3) {
          val v = data[i].toInt() and 0xFF
          data[i] = Math.min(255, Math.floor(v * C.SIDE_CLOSED_EYE_DARK_GAIN + 0.5).toInt()).toByte()
        }
      }
    }
    return RgbaImage(line.width, line.height, data)
  }

  /** 轉身與蹲伏是含腳的整身圖；長毛直接疊上該姿勢的胸毛。 */
  private fun pose(variant: String): RgbaImage {
    val whole = fur("side_torso", variant)
    val body = if (variant == "pose_turn_34") SideTouchup.fillNape(whole) else whole
    return if (long) alphaOver(body, fur("side_chest_ruff", variant)) else body
  }

  fun composeSlot(slot: String): RgbaImage {
    token.throwIfCancelled()
    val v = p.variants
    return when (slot) {
      "slot_side_head_right" -> fur("side_head", v.head)
      "slot_side_head_left" -> fur("side_head", v.head, true)
      "slot_side_ear_near_right" -> fur("side_ear_near", v.ears)
      "slot_side_ear_near_left" -> fur("side_ear_near", v.ears, true)
      "slot_side_ear_far_right" -> SideTouchup.extendFarEar(v.ears, fur("side_ear_far", v.ears))
      "slot_side_ear_far_left" -> SideTouchup.extendFarEar(v.ears, fur("side_ear_far", v.ears, true))
      "slot_side_eye_open_right" -> eye(p.irisLeftHex, p.irisRightHex)
      "slot_side_eye_open_left" -> eye(p.irisRightHex, p.irisLeftHex)
      "slot_side_eye_closed" -> closedEye(pool.loadLayer("side_eye_closed__${v.head}__linework", token))
      "slot_side_torso" -> fur("side_torso", torso)
      "slot_side_arm_near" -> fur("side_arm_near", limb)
      "slot_side_arm_far" -> fur("side_arm_far", limb)
      "slot_side_leg_near" -> fur("side_leg_near", limb)
      "slot_side_leg_far" -> fur("side_leg_far", limb)
      "slot_side_tail" -> SideTouchup.liftShortPlume(v.body, v.tail, fur("side_tail", v.tail))
      "slot_side_pose_turn_15" -> pose("pose_turn_15")
      "slot_side_pose_turn_34" -> pose("pose_turn_34")
      "slot_side_pose_turn_profile" -> pose("pose_turn_profile")
      "slot_side_pose_side_crouch" -> pose("pose_side_crouch")
      "slot_side_chest_ruff" -> if (long) fur("side_chest_ruff", "side") else createTransparentPixel()
      else -> throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "未知槽位 $slot")
    }
  }
}
