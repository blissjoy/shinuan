package com.shinuan.pngcodec.compositor

/**
 * 側面零件清單與資產池（#292 A-2；移植自 packages/cat-compositor/src/side-assets.ts，契約 §3.1.2）。
 *
 * 與 [CompositorConstants.COMPOSITOR_PART_IDS] 分開，既有 [DecodingMasterSource] 不會讀到這批圖。
 * 清單、別名與空遮罩須與 `assets/cats/side_rig/manifest.json` 一致，由單元測試鎖定。
 */
object SideAssets {
  private val HEADS = listOf("chubby_round", "flat_face", "square_muzzle", "standard_round")
  private val EARS = listOf("folded_tip", "pointed_medium", "small_round", "tufted_large")
  private val EYES = listOf("almond", "big_round", "droopy_cute")
  private val TORSOS = listOf("chubby", "giant_fluffy", "large_fluffy", "normal")
  private val TAILS = listOf("fluffy_plume", "kinked_kirin", "long_straight", "short_bobtail")
  private val LIMBS = listOf("chubby", "normal", "short_legs")

  /** 轉身與蹲伏變體。 */
  val POSE_VARIANTS: List<String> = listOf("pose_turn_15", "pose_turn_34", "pose_turn_profile", "pose_side_crouch")

  private val FUR = listOf("fur_base", "linework")
  private val CALICO = listOf("mask_calico_patch_a", "mask_calico_patch_b")
  private val CALICO_LEFT = listOf("mask_calico_patch_a_left", "mask_calico_patch_b_left")
  private const val COLORPOINT = "mask_colorpoint"
  private const val TABBY = "mask_tabby_mackerel"
  private const val TUXEDO = "mask_bicolor_tuxedo"
  private const val STARRY = "mask_starry_rare"
  private const val TORTIE = "mask_tortoiseshell"

  /** 共用其他檔案的圖層：別名 → 實際圖層（`manifest.aliases`）。 */
  val LAYER_ALIASES: Map<String, String> = mapOf(
    "side_head__chubby_round__mask_calico_patch_b_left" to "side_head__chubby_round__mask_calico_patch_a",
    "side_head__flat_face__mask_calico_patch_b_left" to "side_head__flat_face__mask_calico_patch_a",
  )

  /** 刻意留空、沒有檔案的遮罩（`manifest.emptyMasks`）；視為全零遮罩，不是缺檔。 */
  val EMPTY_MASKS: List<String> = LIMBS.map { "side_arm_near__${it}__$TORTIE" }

  /** 每個零件、變體應有的圖層（含別名與空遮罩）。 */
  private fun logicalLayers(): Set<String> {
    val names = HashSet<String>()
    fun add(part: String, variants: List<String>, layers: List<String>) {
      for (v in variants) for (l in layers) names.add("${part}__${v}__$l")
    }
    add("side_head", HEADS, FUR + "mask_nose" + CALICO + CALICO_LEFT + listOf(COLORPOINT, TABBY, TUXEDO, STARRY))
    add("side_ear_near", EARS, FUR + CALICO + CALICO_LEFT + COLORPOINT)
    add("side_ear_far", EARS, FUR + CALICO + CALICO_LEFT + COLORPOINT)
    for (head in HEADS) add("side_eye_open", EYES.map { "${head}_$it" }, listOf("base", "linework"))
    add("side_eye_open", EYES.map { "standard_round_$it" }, listOf("mask_iris_far"))
    add("side_eye_closed", HEADS, listOf("linework"))
    add("side_torso", TORSOS, FUR + CALICO + listOf(TABBY, TUXEDO, STARRY))
    add("side_torso", POSE_VARIANTS, FUR + CALICO + listOf(COLORPOINT, TABBY, TUXEDO, STARRY))
    add("side_chest_ruff", listOf("side") + POSE_VARIANTS, FUR + TUXEDO)
    add("side_tail", TAILS, FUR + CALICO + listOf(COLORPOINT, TABBY, STARRY))
    for (part in listOf("side_arm_near", "side_leg_near", "side_arm_far", "side_leg_far")) {
      add(part, LIMBS, FUR + CALICO + listOf(COLORPOINT, TABBY, TUXEDO))
      if (part.endsWith("_near")) add(part, LIMBS, listOf(STARRY, TORTIE))
    }
    return names
  }

  /** 整組必備檔案（不含副檔名，已排除別名與空遮罩；共 325 張），依名稱排序。 */
  val LAYER_NAMES: List<String> =
    logicalLayers().filter { it !in LAYER_ALIASES && it !in EMPTY_MASKS }.sorted()

  private val LAYER_NAME_SET: Set<String> = LAYER_NAMES.toHashSet()

  /** 解析別名後的實際檔名；空遮罩與不存在的圖層回傳 null。 */
  fun resolveLayerName(name: String): String? {
    val actual = LAYER_ALIASES[name] ?: name
    return if (actual in LAYER_NAME_SET) actual else null
  }
}

/**
 * 側面資產池。整組解碼約 1.3 GB，故只在用到時載入，不快取、不常駐。
 *
 * @param names 可用圖層名稱（不含副檔名）；清單外的名稱會被忽略。
 * @param resolution 側面槽輸出解析度（512 或 1024），與主資產池無關。
 * @param load 取得已解碼的 1024x1024 非預乘 RGBA 母片。
 */
class SideAssetPool(
  names: Iterable<String>,
  val resolution: Int = DEFAULT_RESOLUTION,
  private val load: (layerName: String) -> RgbaImage,
) {
  companion object {
    const val DEFAULT_RESOLUTION = 512
  }

  /** 缺少的必備圖層；非空時要求側面槽會失敗。 */
  val missing: List<String>

  init {
    if (resolution != DEFAULT_RESOLUTION && resolution != MASTER_RESOLUTION) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "cat-compositor：不支援之側面槽解析度 $resolution（僅 512／1024）")
    }
    val available = names.toHashSet()
    missing = SideAssets.LAYER_NAMES.filter { it !in available }
  }

  /** 載入圖層並縮至 [resolution]（載入前檢查取消旗標）。回傳影像為唯讀資料。 */
  fun loadLayer(name: String, token: CancelToken): RgbaImage {
    token.throwIfCancelled()
    val raw = try {
      load(name)
    } catch (e: CompositorException) {
      throw e
    } catch (e: Exception) {
      throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "母片解碼失敗：$name（${e.message}）", e)
    }
    if (raw.width != MASTER_RESOLUTION || raw.height != MASTER_RESOLUTION) {
      throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "$name 必須為 1024×1024 母片，收到 ${raw.width}×${raw.height}")
    }
    return resampleToResolution(raw, resolution)
  }
}

/** 要求側面槽前的整組檢查：全缺或缺一張都拋錯並列出缺檔。 */
fun requireCompleteSideAssets(pool: SideAssetPool?): SideAssetPool {
  val missing = pool?.missing ?: SideAssets.LAYER_NAMES
  if (pool == null || missing.isNotEmpty()) {
    throw CompositorException(
      CompositorErrorCodes.ASSET_MISSING,
      "cat-compositor：includeSideSlots 需要整組側面素材，缺 ${missing.size}／${SideAssets.LAYER_NAMES.size} 張：" +
        missing.joinToString("、") { "$it.png" },
    )
  }
  return pool
}
