package com.shinuan.pngcodec.compositor

import java.util.concurrent.CompletableFuture

/** 卡片合成結果；[cacheKey] 為呼叫端提供之不透明字串，原樣回傳。 */
class CardResult(val cacheKey: String, val image: RgbaImage, val warnings: List<CompositorWarning>)

/** 舞台 17 槽位串流合成結果（槽位影像已透過回呼交出，不保留）。 */
class StageResult(val cacheKey: String, val warnings: List<CompositorWarning>)

/**
 * 原生合成引擎（純 JVM，不綁 Android）：
 * - 母片來源由外部注入 [MasterSource]（PNG 解碼函式／檔案清單）；
 * - 256 與 1024 兩個母片池各自延遲建立，TintPlan 於池內為單例；
 * - 舞台合成每完成一個槽位即釋放毛皮計畫，任一時刻每個執行中合成至多持有一個（#340）；
 * - 1024 母片池於舞台合成結束後（成功、失敗、取消皆然）整池釋放，下次舞台合成重建（#340 1A）；
 *   並發舞台合成以使用計數共用同一池，最後一個結束者才釋放，不會丟掉其他執行中合成正在使用的計畫；
 * - 卡片（256）與舞台（1024）皆逐槽位串流，不同時持有 17 張大圖；
 * - 每個槽位與每張母片載入前檢查取消旗標；
 * - 排程並發上限 2，依 groupId 取消。
 */
class NativeCompositorEngine(
  private val source: MasterSource,
  private val scheduler: CompositorScheduler = CompositorScheduler(),
  /** 預設的側面零件來源（#292 A-2），單次合成可另行指定；兩者皆 null 時要求側面槽會以缺整組素材失敗。 */
  private val sideAssets: SideAssetPool? = null,
) : AutoCloseable {
  companion object {
    const val CARD_RESOLUTION = 256
    const val STAGE_RESOLUTION = 1024
    const val CARD_OUTPUT_SIZE = 256
  }

  private val pools = HashMap<Int, CatCompositorCore>()

  /** 執行中舞台合成數（受 this 監視器保護）；歸零時釋放 1024 池。 */
  private var stageUsers = 0

  @Synchronized
  private fun core(resolution: Int): CatCompositorCore =
    pools.getOrPut(resolution) { CatCompositorCore(CatAssetPool(resolution, source)) }

  /** 取得 1024 核心並登記使用；必須與 [releaseStageCore] 成對呼叫。 */
  @Synchronized
  private fun acquireStageCore(): CatCompositorCore {
    val c = core(STAGE_RESOLUTION)
    stageUsers++
    return c
  }

  /** 解除登記；最後一個舞台合成結束時自池表移除 1024 核心，其計畫與眼框線稿交由 GC 回收。 */
  @Synchronized
  private fun releaseStageCore() {
    stageUsers--
    if (stageUsers == 0) pools.remove(STAGE_RESOLUTION)
  }

  /** 指定解析度目前常駐之 TintPlan 數量（池未建立回 0；不會建立池）。供釋放驗證與觀測。 */
  @Synchronized
  fun residentPlanCount(resolution: Int): Int = pools[resolution]?.pool?.planCount ?: 0

  fun pool(resolution: Int): CatAssetPool = core(resolution).pool

  /**
   * 預熱指定解析度之全部基準 TintPlan（可於背景呼叫）。
   * 注意（#340）：預熱不計入舞台使用登記；以 1024 預熱會讓整池計畫常駐（約 100 MB 以上），
   * 直到下一次舞台合成結束才釋放。沒有緊接舞台合成時，不要以 [STAGE_RESOLUTION] 呼叫。
   */
  fun prewarm(resolution: Int, token: CancelToken = CancelToken.NONE) = core(resolution).prewarm(token)

  /** 同步合成卡片（256 槽位組裝成 outputSize 方圖）。 */
  fun composeCard(
    cacheKey: String,
    appearance: CatAppearance,
    outputSize: Int = CARD_OUTPUT_SIZE,
    token: CancelToken = CancelToken.NONE,
  ): CardResult {
    val c = core(CARD_RESOLUTION)
    val prepared = c.prepare(appearance)
    // 頭型五官分流（與 snapshot-layout.ts 一致）；未知頭型回退 flat_face。
    val headVariant = CardLayout.resolveHeadVariant(appearance.head)
    val bodyVariant = CardLayout.resolveBodyVariant(appearance.body)
    val layout = CardLayout.build(outputSize, CARD_RESOLUTION, headVariant, bodyVariant)
    val acc = SnapshotAccumulator(layout.width, layout.height)
    for (layer in layout.layers) {
      token.throwIfCancelled()
      val img = BodyLevel.fit(c.composeSlot(prepared, layer.slot, token), layer.slot, appearance.bodyLevel, prepared.variants.body)
      // 體型等級會加大部分圖層的畫布，往左上移讓圖片中心不變。
      val pad = Math.max(0.0, (img.width - CARD_RESOLUTION) / 2.0)
      acc.blend(img, layer.scale, layer.dx - pad * layer.scale, layer.dy - pad * layer.scale)
    }
    // 最上層疊加嘴（下）與鬍鬚（上）；兩者皆缺（舊母片集）則略過，部分缺漏視為資產錯誤。
    val pool = c.pool
    val overlayNames = CompositorConstants.FACE_OVERLAY_LAYER_NAMES.toList()
    val overlayPresent = overlayNames.map { name ->
      val parts = name.split("__")
      pool.has(parts[0], parts[1], parts[2])
    }
    if (overlayPresent.any { it }) {
      if (!overlayPresent.all { it }) {
        throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "五官疊加母片不齊（需 mouth_expr smile 與 whiskers standard 線稿）")
      }
      val mouthKey = CardLayout.OVERLAY_MOUTH.let { (part, variant, name) -> CompositorConstants.layerKey(part, variant, name) }
      for (layer in CardLayout.buildFaceOverlayLayers(outputSize, CARD_RESOLUTION, headVariant, bodyVariant)) {
        token.throwIfCancelled()
        val line = pool.overlayLinework(layer.slot, token)
        // 深色貓只換嘴線的顏色，鬍鬚不變。
        val shown = if (layer.slot == mouthKey) DisplayColors.recolorFaceLine(line, prepared.mouthLine) else line
        acc.blend(shown, layer.scale, layer.dx, layer.dy)
      }
    }
    token.throwIfCancelled()
    return CardResult(cacheKey, acc.toRgba(), prepared.warnings)
  }

  /**
   * 姿勢母片是否齊備（7 個姿勢與 3 個理毛 body_torso 變體各含 fur_base＋linework）。
   * 全缺回 false（維持 17 槽）；部分缺漏視為資產錯誤，拋 ASSET_MISSING（不靜默略過，PIT-015）。
   */
  fun hasPoseMasters(): Boolean {
    val p = pool(STAGE_RESOLUTION)
    val layers = listOf("fur_base", "linework")
    val present = CompositorConstants.POSED_BODY_SLOTS.values.map { p.hasAll("body_torso", it, layers) }
    if (present.none { it }) return false
    if (!present.all { it }) {
      throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "姿勢母片不齊（需 7 個姿勢與 3 個理毛變體之 fur_base＋linework）")
    }
    return true
  }

  /**
   * 同步串流合成舞台槽位（1024）：預設 17 槽；[includePoseSlots] 為 true 時額外串流合成 7 張姿勢槽與 3 張理毛槽（共 27 槽）。
   * 每個槽位完成即回呼，回呼後引擎不再持有該影像；該槽位之毛皮計畫於回呼前即釋放，不與 PNG 編碼同時佔用記憶體。
   * [includeSideSlots] 為 true 時最後再串流 20 張側面槽（尺寸由側面資產池決定）；
   * 素材缺任一張即在輸出任何槽之前拋 ASSET_MISSING。[sideAssets] 只供這一次使用，不影響其他合成。
   * 側面合成途中（含最後一張之後）被取消時一律以取消結束，不回報解碼錯誤，也不當作成功。
   * 結束時（正常返回或拋出例外，含取消）解除 1024 池使用登記；無其他執行中舞台合成時整池釋放。
   */
  fun composeStageSlots(
    cacheKey: String,
    appearance: CatAppearance,
    token: CancelToken = CancelToken.NONE,
    includePoseSlots: Boolean = false,
    includeSideSlots: Boolean = false,
    sideAssets: SideAssetPool? = this.sideAssets,
    onSlot: (slotName: String, image: RgbaImage) -> Unit,
  ): StageResult {
    val side = if (includeSideSlots) requireCompleteSideAssets(sideAssets) else null
    val c = acquireStageCore()
    try {
      val prepared = c.prepare(appearance, includePoseSlots)
      val slots = if (includePoseSlots) CompositorConstants.POSED_STAGE_SLOT_NAMES else CompositorConstants.SLOT_NAMES
      for (slot in slots) {
        token.throwIfCancelled()
        val image = try {
          c.composeSlot(prepared, slot, token)
        } finally {
          // 失敗或取消時也要釋放：另有並發合成時池不會整池移除，計畫會殘留。
          c.pool.releaseFurPlans()
        }
        onSlot(slot, BodyLevel.fit(image, slot, appearance.bodyLevel, prepared.variants.body))
      }
      if (side != null) {
        val composer = SideCompositor(side, prepared, token)
        for (slot in CompositorConstants.SIDE_SLOT_NAMES) {
          token.throwIfCancelled()
          val image = try {
            composer.composeSlot(slot)
          } catch (e: Exception) {
            token.throwIfCancelled()
            throw e
          }
          onSlot(slot, BodyLevel.fit(image, slot, appearance.bodyLevel, prepared.variants.body))
        }
        token.throwIfCancelled()
      }
      return StageResult(cacheKey, prepared.warnings)
    } finally {
      releaseStageCore()
    }
  }

  fun submitCard(
    groupId: String,
    cacheKey: String,
    appearance: CatAppearance,
    outputSize: Int = CARD_OUTPUT_SIZE,
  ): CompletableFuture<CardResult> =
    scheduler.submit(groupId) { token -> composeCard(cacheKey, appearance, outputSize, token) }

  fun submitStageSlots(
    groupId: String,
    cacheKey: String,
    appearance: CatAppearance,
    includePoseSlots: Boolean = false,
    includeSideSlots: Boolean = false,
    sideAssets: SideAssetPool? = this.sideAssets,
    onSlot: (slotName: String, image: RgbaImage) -> Unit,
  ): CompletableFuture<StageResult> =
    scheduler.submit(groupId) { token ->
      composeStageSlots(cacheKey, appearance, token, includePoseSlots, includeSideSlots, sideAssets, onSlot)
    }

  /** 取消 groupId：佇列中者以 ERR_COMPOSE_CANCELLED 拒絕，執行中者於層間檢查點中止。 */
  fun cancelGroup(groupId: String): Pair<Int, Int> = scheduler.cancelGroup(groupId)

  override fun close() {
    scheduler.close()
  }
}
