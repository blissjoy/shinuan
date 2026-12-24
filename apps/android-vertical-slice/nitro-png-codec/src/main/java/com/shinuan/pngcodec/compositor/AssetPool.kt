package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C
import java.util.concurrent.ConcurrentHashMap

/**
 * 母片來源（注入；不綁 Android）。`loadRgba` 須回傳 1024x1024 非預乘 RGBA 母片。
 * Android 實作由後續接線層提供（例如以 BitmapFactory 解碼 APK 資源）；JVM 測試可直接餵入合成資料。
 */
interface MasterSource {
  /** 可用母片圖層名稱（不含副檔名，`<part>__<variant>__<layer>`）。 */
  val layerNames: Collection<String>

  fun loadRgba(layerName: String): RgbaImage
}

/** 以「檔案清單 + PNG 解碼函式」組成的 [MasterSource]；非合成器圖層與非 `.png` 一律略過。 */
class DecodingMasterSource(files: Collection<String>, private val decoder: (layerName: String) -> RgbaImage) : MasterSource {
  override val layerNames: List<String> = files
    .filter { it.lowercase().endsWith(".png") }
    .map { it.substring(0, it.length - 4) }
    .filter { C.isCompositorLayerName(it) || it in C.FACE_OVERLAY_LAYER_NAMES }
    .sorted()

  override fun loadRgba(layerName: String): RgbaImage = decoder(layerName)
}

const val MASTER_RESOLUTION = 1024

private const val FUR_KEY_PREFIX = "fur:"

/**
 * 單一解析度（256 或 1024）之母片池：負責降採樣載入與單例 [TintPlan] 快取。
 * 母片原始像素於建立 TintPlan 後即釋放（僅保留計畫與眼框線稿）；建立計畫時遮罩母片逐張載入、逐張丟棄（#340 1A）；
 * 每次載入母片前檢查取消旗標。1024 池由 [NativeCompositorEngine] 於舞台合成期間逐槽位釋放毛皮計畫（[releaseFurPlans]），結束後整池釋放。
 */
class CatAssetPool(val resolution: Int, private val source: MasterSource) {
  init {
    require(resolution in 1..MASTER_RESOLUTION && MASTER_RESOLUTION % resolution == 0) { "不支援之解析度 $resolution" }
  }

  private val names: Set<String> = source.layerNames.toHashSet()
  private val plans = ConcurrentHashMap<String, TintPlan>()
  private val images = ConcurrentHashMap<String, RgbaImage>()
  private val buildLock = Any()

  /** 目前常駐之 TintPlan 數量（供單例與釋放驗證）。 */
  val planCount: Int get() = plans.size

  /** 實際執行過之 TintPlan 建構次數（單例化驗證用）。 */
  @Volatile
  var planBuildCount: Int = 0
    private set

  fun has(part: String, variant: String, layer: String): Boolean = names.contains(C.layerKey(part, variant, layer))

  fun hasAll(part: String, variant: String, layers: List<String>): Boolean = layers.all { has(part, variant, it) }

  /** 載入並降採樣單張母片（載入前檢查取消旗標）。回傳影像為唯讀資料。 */
  fun loadLayer(key: String, token: CancelToken): RgbaImage {
    token.throwIfCancelled()
    if (!names.contains(key)) throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "母片池缺少 $key")
    val raw = try {
      source.loadRgba(key)
    } catch (e: CompositorException) {
      throw e
    } catch (e: Exception) {
      throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "母片解碼失敗：$key（${e.message}）", e)
    }
    if (raw.width != MASTER_RESOLUTION || raw.height != MASTER_RESOLUTION) {
      throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "$key 必須為 ${MASTER_RESOLUTION}x$MASTER_RESOLUTION，收到 ${raw.width}x${raw.height}")
    }
    return resampleToResolution(raw, resolution)
  }

  /** 帶毛零件計畫（含該零件所有可用花色遮罩）；單例快取。 */
  fun furPlan(part: String, variant: String, token: CancelToken): TintPlan {
    val key = "$FUR_KEY_PREFIX${part}__$variant"
    plans[key]?.let { return it }
    synchronized(buildLock) {
      plans[key]?.let { return it }
      // #340 1A：先以 fur_base＋linework 建骨架（兩張母片於建構子返回後即可回收），
      // 再逐張載入遮罩、寫入後立即丟棄；遮罩寫入順序與一次建構版相同，算術與像素不變。
      val builder = TintPlanBuilder(
        loadLayer(C.layerKey(part, variant, "fur_base"), token),
        loadLayer(C.layerKey(part, variant, "linework"), token),
      )
      for (layers in C.PATTERN_MASK_LAYERS.values) {
        for (layer in layers) {
          val k = C.layerKey(part, variant, layer)
          if (names.contains(k) && !builder.hasMask(layer)) builder.addMask(layer, loadLayer(k, token))
        }
      }
      val plan = builder.build()
      planBuildCount++
      plans[key] = plan
      return plan
    }
  }

  /**
   * 解除所有毛皮計畫之快取（#340）：單一 1024 毛皮計畫約 5～18 MiB，舞台合成每個毛皮零件只用一次，
   * 用完即放，避免整隻貓的計畫同時常駐而耗盡 Java heap。只解除快取參照、不清空內容：
   * 並發合成中已取得計畫者不受影響，尚未取得者會自行重建。`feature:` 計畫與眼框線稿保留。
   */
  fun releaseFurPlans() {
    plans.keys.removeAll { it.startsWith(FUR_KEY_PREFIX) }
  }

  /** `eye_iris`／`nose`／`paw_pad` 計畫；單例快取。 */
  fun featurePlan(part: String, token: CancelToken): TintPlan {
    val key = "feature:$part"
    plans[key]?.let { return it }
    synchronized(buildLock) {
      plans[key]?.let { return it }
      val plan = when (part) {
        "eye_iris" -> buildTintPlan(
          loadLayer(C.layerKey(part, C.FIXED_IRIS, "base"), token),
          loadLayer(C.layerKey(part, C.FIXED_IRIS, "pupil_highlight"), token),
          emptyMap(),
        )
        "nose" -> buildTintPlan(
          loadLayer(C.layerKey(part, C.FIXED_NOSE, "base"), token),
          loadLayer(C.layerKey(part, C.FIXED_NOSE, "linework"), token),
          emptyMap(),
        )
        "paw_pad" -> {
          val builder = TintPlanBuilder(loadLayer(C.layerKey(part, C.FIXED_PAW_PAD, "base"), token), null)
          val mk = C.layerKey(part, C.FIXED_PAW_PAD, "mottle_mask")
          if (names.contains(mk)) builder.addMask("mottle_mask", loadLayer(mk, token))
          builder.build()
        }
        else -> throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "未知特徵零件 $part")
      }
      planBuildCount++
      plans[key] = plan
      return plan
    }
  }

  /** 五官疊加線稿（嘴／鬍鬚；直接輸出，不染色）；依母片名稱快取且唯讀。 */
  fun overlayLinework(layerName: String, token: CancelToken): RgbaImage {
    images[layerName]?.let { return it }
    val img = loadLayer(layerName, token)
    return images.putIfAbsent(layerName, img) ?: img
  }

  /** 眼框線稿（直接輸出，不染色）；快取且唯讀。 */
  fun eyeSocketLinework(part: String, variant: String, token: CancelToken): RgbaImage {
    val key = C.layerKey(part, variant, "linework")
    images[key]?.let { return it }
    val img = loadLayer(key, token)
    return images.putIfAbsent(key, img) ?: img
  }
}
