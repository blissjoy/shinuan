package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C

/** 鼻頭／肉球色。 */
data class FeatureColor(val id: String, val hex: String, val secondaryHex: String?)

/**
 * 輕量外觀輸入（對應 PetAppearance 與 §1.1 選配欄位）。
 * `coatLength`／`noseColor`／`pawPadColor` 為 null 代表「未提供」，依 §1.1 推導預設。
 */
data class CatAppearance(
  val head: String,
  val ears: String,
  val eyes: String,
  val body: String,
  val tail: String,
  val coatPattern: String,
  val pupilColor: String,
  val primaryHex: String,
  val secondaryHex: String?,
  /** 對齊 TS `colorParams`；依契約 §1.1 合成器直接採用 HEX，不再次疊加（與 TS `compositor.ts` 一致，僅保留欄位）。 */
  val lightnessDelta: Double = 0.0,
  val saturationDelta: Double = 0.0,
  val coatLength: String? = null,
  val noseColor: FeatureColor? = null,
  val pawPadColor: FeatureColor? = null,
  /** 體型等級 0～2；1、2 時身體圖層會變形，部分圖層的輸出尺寸變大（見 [BodyLevel]）。 */
  val bodyLevel: Int = 0,
)

/** 警告碼（對應 TS `CompositorWarningCode`）。 */
object WarningCodes {
  const val VARIANT_FALLBACK = "variant_fallback"
  const val UNKNOWN_COAT_PATTERN = "unknown_coat_pattern"
  const val UNKNOWN_PUPIL_COLOR = "unknown_pupil_color"
  const val INVALID_COAT_LENGTH = "invalid_coat_length"
  const val PATTERN_MASK_MISSING = "pattern_mask_missing"
}

/** 對應 TS `CompositorWarning`；`requested` 為字串化後之請求值。 */
data class CompositorWarning(
  val code: String,
  val field: String,
  val requested: String?,
  val fallback: String,
  val message: String,
)

data class ResolvedVisualOptions(
  val coatLength: String,
  val noseColor: FeatureColor,
  val pawPadColor: FeatureColor,
  val coatPattern: String,
  val pupilColor: String,
  val warnings: List<CompositorWarning>,
)

private fun q(v: String?): String = if (v == null) "null" else "\"$v\""

fun deriveDefaultCoatLength(a: CatAppearance): String {
  val longBody = a.body == "large_fluffy" || a.body == "giant_fluffy"
  return if (longBody || a.tail == "fluffy_plume") "long" else "short"
}

fun resolveVisualOptions(a: CatAppearance): ResolvedVisualOptions {
  val warnings = ArrayList<CompositorWarning>()
  val coatLength: String
  val reqLen = a.coatLength
  if (reqLen == null) {
    coatLength = deriveDefaultCoatLength(a)
  } else if (reqLen == "short" || reqLen == "long") {
    coatLength = reqLen
  } else {
    coatLength = deriveDefaultCoatLength(a)
    warnings.add(
      CompositorWarning(
        WarningCodes.INVALID_COAT_LENGTH, "options.coatLength", reqLen, coatLength,
        "未知 coatLength ${q(reqLen)}，依 §1.1 回退為 $coatLength",
      ),
    )
  }
  val nose = a.noseColor ?: if (a.coatPattern == "colorpoint") C.DEFAULT_NOSE_SEAL else C.DEFAULT_NOSE_PINK
  val paw = a.pawPadColor ?: FeatureColor(nose.id, nose.hex, nose.secondaryHex)

  val coatPattern: String
  if (C.PATTERN_MASK_LAYERS.containsKey(a.coatPattern)) {
    coatPattern = a.coatPattern
  } else {
    coatPattern = C.FALLBACK_COAT_PATTERN
    warnings.add(
      CompositorWarning(
        WarningCodes.UNKNOWN_COAT_PATTERN, "appearance.coatPattern", a.coatPattern, coatPattern,
        "未知 coatPattern ${q(a.coatPattern)}，確定性回退為 $coatPattern",
      ),
    )
  }
  val pupilColor: String
  if (C.IRIS_COLOR_TABLE.containsKey(a.pupilColor)) {
    pupilColor = a.pupilColor
  } else {
    pupilColor = C.FALLBACK_PUPIL_COLOR
    warnings.add(
      CompositorWarning(
        WarningCodes.UNKNOWN_PUPIL_COLOR, "appearance.pupilColor", a.pupilColor, pupilColor,
        "未知 pupilColor ${q(a.pupilColor)}，確定性回退為 $pupilColor",
      ),
    )
  }
  return ResolvedVisualOptions(coatLength, nose, paw, coatPattern, pupilColor, warnings)
}

data class ResolvedVariants(val head: String, val ears: String, val eyes: String, val body: String, val tail: String)

data class ResolvedCompositorVariants(
  val variants: ResolvedVariants,
  val limbVariant: String,
  val warnings: List<CompositorWarning>,
)

private val FUR_REQUIRED = listOf("fur_base", "linework")

/** 變體、四肢與缺花色遮罩判定（移植自 TS `resolveCompositorVariants`，只依圖層是否存在）。 */
fun resolveCompositorVariants(
  a: CatAppearance,
  resolved: ResolvedVisualOptions,
  includePoseSlots: Boolean = false,
  has: (part: String, variant: String, layer: String) -> Boolean,
): ResolvedCompositorVariants {
  fun hasAll(part: String, variant: String, layers: List<String>) = layers.all { has(part, variant, it) }
  val warnings = ArrayList<CompositorWarning>(resolved.warnings)

  fun resolveVariant(field: String, requested: String, baseline: String, probeParts: List<String>, required: List<String>): String {
    if (probeParts.all { hasAll(it, requested, required) }) return requested
    warnings.add(
      CompositorWarning(
        WarningCodes.VARIANT_FALLBACK, "appearance.$field", requested, baseline,
        "appearance.$field=${q(requested)} 尚無母片，確定性回退至測試貓基準變體 $baseline",
      ),
    )
    return baseline
  }

  val variants = ResolvedVariants(
    head = resolveVariant("head", a.head, C.BASELINE_HEAD, listOf("head"), FUR_REQUIRED),
    ears = resolveVariant("ears", a.ears, C.BASELINE_EARS, listOf("ear_L", "ear_R"), FUR_REQUIRED),
    eyes = resolveVariant("eyes", a.eyes, C.BASELINE_EYES, listOf("eye_socket_L", "eye_socket_R"), listOf("linework")),
    body = resolveVariant("body", a.body, C.BASELINE_BODY, listOf("body_torso"), FUR_REQUIRED),
    tail = resolveVariant("tail", a.tail, C.BASELINE_TAIL, listOf("tail"), FUR_REQUIRED),
  )

  val limbParts = listOf("arm_L", "arm_R", "leg_L", "leg_R")
  var limbVariant = C.FIXED_LIMB
  if (variants.body == C.SHORT_LEGS_BODY) {
    if (limbParts.all { hasAll(it, C.SHORT_LEGS_LIMB_VARIANT, FUR_REQUIRED) }) {
      limbVariant = C.SHORT_LEGS_LIMB_VARIANT
    } else {
      warnings.add(
        CompositorWarning(
          WarningCodes.VARIANT_FALLBACK, "appearance.body", a.body, C.FIXED_LIMB,
          "appearance.body=${q(a.body)} 尚無短腿四肢母片，四肢確定性回退至 ${C.FIXED_LIMB}",
        ),
      )
    }
  }

  val maskPattern = resolved.coatPattern
  val maskNames = C.PATTERN_MASK_LAYERS.getValue(maskPattern)
  if (maskNames.isNotEmpty()) {
    val partVariants: Map<String, String> = mapOf(
      "head" to variants.head,
      "ear_L" to variants.ears,
      "ear_R" to variants.ears,
      "body_torso" to variants.body,
      "arm_L" to limbVariant,
      "arm_R" to limbVariant,
      "leg_L" to limbVariant,
      "leg_R" to limbVariant,
      "tail" to variants.tail,
    )
    val missing = C.PATTERN_APPLICABLE_PARTS.getValue(maskPattern).any { part ->
      val variant = partVariants.getValue(part)
      maskNames.any { layer -> !has(part, variant, layer) } ||
        (part == "body_torso" && includePoseSlots && C.POSE_SLOT_VARIANTS.values.any { pose ->
          maskNames.any { layer -> !has(part, pose, layer) }
        })
    }
    if (missing) {
      warnings.add(
        CompositorWarning(
          WarningCodes.PATTERN_MASK_MISSING, "appearance.coatPattern", maskPattern, C.FALLBACK_COAT_PATTERN,
          "appearance.coatPattern=${q(maskPattern)} 部分零件缺少花色遮罩，缺少的花紋區塊呈純色",
        ),
      )
    }
  }
  return ResolvedCompositorVariants(variants, limbVariant, warnings)
}
