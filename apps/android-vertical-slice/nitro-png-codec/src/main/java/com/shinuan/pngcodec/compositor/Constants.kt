package com.shinuan.pngcodec.compositor

/**
 * 固定常量（移植自 packages/cat-compositor/src/constants.ts；規格原文鎖定值，不得調整）。
 */
object CompositorConstants {
  const val COMPOSITOR_VERSION = "v1"
  const val L_REF = 0.88
  const val PATTERN_WHITE_HEX = "#FAF6F0"
  const val PATTERN_DARK_FALLBACK_HEX = "#2E2E2E"
  const val STARRY_SCREEN_HEX = "#FFF7DC"
  const val TABBY_FALLBACK_FACTOR = 0.72
  const val FALLBACK_PUPIL_COLOR = "amber"
  const val FALLBACK_COAT_PATTERN = "solid"
  const val SHORT_LEGS_BODY = "short_legs"
  const val SHORT_LEGS_LIMB_VARIANT = "short_legs"

  val PATTERN_STRENGTH: Map<String, Double> = mapOf(
    "colorpoint" to 0.85,
    "tabby_mackerel" to 0.78,
    "bicolor_tuxedo" to 0.95,
    "calico" to 0.92,
    "tortoiseshell" to 0.88,
    "starry_rare" to 0.85,
  )

  /** 虹膜查表：[左眼, 右眼]；鍵集合即合法 pupilColor。 */
  val IRIS_COLOR_TABLE: Map<String, Pair<String, String>> = mapOf(
    "amber" to Pair("#D89438", "#D89438"),
    "emerald" to Pair("#6EA86B", "#6EA86B"),
    "sapphire" to Pair("#5C95C9", "#5C95C9"),
    "copper" to Pair("#B86B32", "#B86B32"),
    "heterochromia_blue_gold" to Pair("#5C95C9", "#D89438"),
  )

  val DEFAULT_NOSE_PINK = FeatureColor("default_pink", "#D98E88", null)
  val DEFAULT_NOSE_SEAL = FeatureColor("default_seal", "#4A3728", null)

  val SLOT_NAMES: List<String> = listOf(
    "slot_head", "slot_ear_L", "slot_ear_R", "slot_eye_socket_L", "slot_eye_socket_R",
    "slot_eye_iris_L", "slot_eye_iris_R", "slot_nose", "slot_body_torso", "slot_chest_ruff",
    "slot_arm_L", "slot_arm_R", "slot_paw_pad_L", "slot_paw_pad_R", "slot_leg_L", "slot_leg_R", "slot_tail",
  )

  /**
   * 專用姿勢槽（SHINUAN-C-POSE-01；assetId 18..24，皆為 body_torso 姿勢變體）。
   * 與 TS `POSE_SLOT_NAMES`／`POSE_SLOT_VARIANTS` 一致；僅姿勢母片齊備時由舞台合成額外寫出。
   */
  val POSE_SLOT_VARIANTS: Map<String, String> = linkedMapOf(
    "slot_pose_sleep_curl" to "pose_sleep_curl",
    "slot_pose_jump_leap" to "pose_jump_leap",
    "slot_pose_belly_roll" to "pose_belly_roll",
    "slot_pose_loaf" to "pose_loaf",
    "slot_pose_play" to "pose_play",
    "slot_pose_side_sleep" to "pose_side_sleep",
    "slot_pose_stretch" to "pose_stretch",
  )

  val POSE_SLOT_NAMES: List<String> = POSE_SLOT_VARIANTS.keys.toList()

  /** 全舞台 24 槽（17 基本槽 + 7 姿勢槽），順序即 assetId 1..24。 */
  val ALL_STAGE_SLOT_NAMES: List<String> = SLOT_NAMES + POSE_SLOT_NAMES

  /**
   * 理毛姿勢槽：洗臉、舔胸、舔腿（assetId 54..56，皆為 body_torso 姿勢變體）。與 TS `GROOM_SLOT_VARIANTS` 一致；
   * 獨立清單，不併入 [ALL_STAGE_SLOT_NAMES]（側面槽編號依其長度計算）。
   */
  val GROOM_SLOT_VARIANTS: Map<String, String> = linkedMapOf(
    "slot_pose_groom_face" to "pose_groom_face",
    "slot_pose_groom_chest" to "pose_groom_chest",
    "slot_pose_groom_leg" to "pose_groom_leg",
  )

  val GROOM_SLOT_NAMES: List<String> = GROOM_SLOT_VARIANTS.keys.toList()

  /** `includePoseSlots = true` 時合成的全部姿勢圖：7 張姿勢在前、3 張理毛在後。與 TS 同名常數一致。 */
  val POSED_BODY_SLOTS: Map<String, String> = POSE_SLOT_VARIANTS + GROOM_SLOT_VARIANTS

  /** `includePoseSlots = true` 時正面輸出的 27 槽，順序即輸出順序。 */
  val POSED_STAGE_SLOT_NAMES: List<String> = SLOT_NAMES + POSED_BODY_SLOTS.keys

  /**
   * 側面槽（#292 A-2；契約 §3.1.2，assetId 25..44）。與 TS `SIDE_SLOT_NAMES` 一致；
   * 獨立清單，不併入 [ALL_STAGE_SLOT_NAMES]，僅 `includeSideSlots = true` 時由舞台合成寫出。
   */
  val SIDE_SLOT_NAMES: List<String> = listOf(
    "slot_side_head_right", "slot_side_head_left",
    "slot_side_ear_near_right", "slot_side_ear_near_left",
    "slot_side_ear_far_right", "slot_side_ear_far_left",
    "slot_side_eye_open_right", "slot_side_eye_open_left", "slot_side_eye_closed",
    "slot_side_torso",
    "slot_side_arm_near", "slot_side_arm_far", "slot_side_leg_near", "slot_side_leg_far",
    "slot_side_tail",
    "slot_side_pose_turn_15", "slot_side_pose_turn_34", "slot_side_pose_turn_profile", "slot_side_pose_side_crouch",
    "slot_side_chest_ruff",
  )

  /**
   * 深色毛的側面閉眼線稿提亮（M-292-21）：毛底色亮度（0～255）低於門檻時，線稿 RGB 乘上倍率。
   * 與 TS 同名常數一致；只影響 `slot_side_eye_closed`。
   */
  const val SIDE_CLOSED_EYE_DARK_LUMA = 50.0
  const val SIDE_CLOSED_EYE_DARK_GAIN = 1.5

  val SIDE_SLOT_ASSET_IDS: Map<String, Int> =
    SIDE_SLOT_NAMES.withIndex().associate { (i, name) -> name to ALL_STAGE_SLOT_NAMES.size + i + 1 }

  /**
   * 9 張嘴線與閉眼線槽（#391；assetId 45..53）。與 TS `FACE_LINE_SLOT_NAMES` 名稱及順序一致；
   * 獨立清單，不經合成，由舞台輸出直接寫出素材。
   */
  val FACE_LINE_SLOT_NAMES: List<String> = listOf(
    "mouth_expr__smile__linework",
    "mouth_expr__blep_tongue__linework",
    "mouth_expr__eat_open__linework",
    "mouth_expr__grumpy_frown__linework",
    "mouth_expr__hiss_angry__linework",
    "mouth_expr__yawn__linework",
    "eyelid_expr__happy_squint__linework",
    "eyelid_expr__sleep_closed__linework",
    "eyelid_expr__sleepy_half__linework",
  )

  val GROOM_SLOT_ASSET_IDS: Map<String, Int> = GROOM_SLOT_NAMES.withIndex().associate { (i, name) ->
    name to ALL_STAGE_SLOT_NAMES.size + SIDE_SLOT_NAMES.size + FACE_LINE_SLOT_NAMES.size + i + 1
  }

  val COMPOSITOR_PART_IDS: Set<String> = setOf(
    "head", "ear_L", "ear_R", "eye_socket_L", "eye_socket_R", "eye_iris", "nose", "body_torso",
    "chest_ruff", "arm_L", "arm_R", "paw_pad", "leg_L", "leg_R", "tail",
  )

  val PATTERN_APPLICABLE_PARTS: Map<String, Set<String>> = mapOf(
    "solid" to emptySet(),
    "colorpoint" to setOf("head", "ear_L", "ear_R", "arm_L", "arm_R", "leg_L", "leg_R", "tail"),
    "tabby_mackerel" to setOf("head", "body_torso", "arm_L", "arm_R", "leg_L", "leg_R", "tail"),
    "bicolor_tuxedo" to setOf("head", "body_torso", "arm_L", "arm_R", "leg_L", "leg_R"),
    "calico" to setOf("head", "body_torso", "ear_L", "ear_R", "tail", "arm_L", "arm_R", "leg_L", "leg_R"),
    "tortoiseshell" to setOf("head", "body_torso", "ear_L", "ear_R", "tail"),
    "starry_rare" to setOf("head", "body_torso", "tail"),
  )

  /** 各花色遮罩圖層（calico 依序為 patch_a、patch_b）；鍵集合即合法 coatPattern。 */
  val PATTERN_MASK_LAYERS: Map<String, List<String>> = mapOf(
    "solid" to emptyList(),
    "colorpoint" to listOf("mask_colorpoint"),
    "tabby_mackerel" to listOf("mask_tabby_mackerel"),
    "bicolor_tuxedo" to listOf("mask_bicolor_tuxedo"),
    "calico" to listOf("mask_calico_patch_a", "mask_calico_patch_b"),
    "tortoiseshell" to listOf("mask_calico_patch_b"),
    "starry_rare" to listOf("mask_starry_rare"),
  )

  val BASELINE_HEAD = "flat_face"
  val BASELINE_EARS = "small_round"
  val BASELINE_EYES = "big_round"
  val BASELINE_BODY = "chubby"
  val BASELINE_TAIL = "short_bobtail"

  const val FIXED_LIMB = "standard"
  const val FIXED_IRIS = "standard"
  const val FIXED_NOSE = "standard"
  const val FIXED_PAW_PAD = "standard"
  const val FIXED_CHEST_RUFF = "fluffy"

  /** 解析 `<part>__<variant>__<layer>`。 */
  private val LAYER_NAME_PATTERN = Regex("^([A-Za-z]+(?:_[A-Za-z]+)*?)__([a-z0-9_]+)__([a-z0-9_]+)$")

  fun layerKey(part: String, variant: String, layer: String): String = "${part}__${variant}__$layer"

  /** 靜態卡片另行疊加之線稿母片名（非合成器零件；由 [DecodingMasterSource] 額外放行）。 */
  val FACE_OVERLAY_LAYER_NAMES: Set<String> = setOf(
    "mouth_expr__smile__linework",
    "whiskers__standard__linework",
  )

  fun isCompositorLayerName(name: String): Boolean {
    val m = LAYER_NAME_PATTERN.find(name) ?: return false
    return m.groupValues[1] in COMPOSITOR_PART_IDS
  }
}
