package com.shinuan.pngcodec.compositor

/**
 * 花色遮罩的邊緣修整（#391 美術修正）：只調整上色用的遮罩，不改素材、遺傳資料與存檔。
 * TS 對應檔為 `packages/cat-compositor/src/mask-edges.ts`，兩份須同步。
 */
internal object MaskEdges {
  /** 淡出寬度（1024 座標）與最外圈保留的白毛比例。 */
  private const val CHIN_FADE = 14
  private const val CHIN_EDGE = 0.15

  /** 標準圓頭的燕尾遮罩到輪廓最外圈仍是全白，下巴下緣因此出現亮白鋸齒；其他頭型的遮罩本來就會淡出。 */
  fun fadesChin(coatPattern: String, head: String): Boolean =
    coatPattern == "bicolor_tuxedo" && head == "standard_round"

  /** 遮罩越靠近輪廓越淡，讓外圈露出主色。只讀 [TintPlan.template] 的 Alpha。 */
  fun chinFadeMask(plan: TintPlan, mask: ByteArray): ByteArray {
    // 3-4 倒角距離：到輪廓外最近像素的距離 × 3；圖框外不算輪廓外。
    val width = plan.width
    val height = plan.height
    val d = IntArray(width * height) { if ((plan.template[it * 4 + 3].toInt() and 0xFF) < 128) 0 else 1 shl 20 }
    for (y in 0 until height) {
      for (x in 0 until width) {
        val i = y * width + x
        var v = d[i]
        if (x > 0) v = minOf(v, d[i - 1] + 3)
        if (y > 0) {
          v = minOf(v, d[i - width] + 3)
          if (x > 0) v = minOf(v, d[i - width - 1] + 4)
          if (x < width - 1) v = minOf(v, d[i - width + 1] + 4)
        }
        d[i] = v
      }
    }
    for (y in height - 1 downTo 0) {
      for (x in width - 1 downTo 0) {
        val i = y * width + x
        var v = d[i]
        if (x < width - 1) v = minOf(v, d[i + 1] + 3)
        if (y < height - 1) {
          v = minOf(v, d[i + width] + 3)
          if (x < width - 1) v = minOf(v, d[i + width + 1] + 4)
          if (x > 0) v = minOf(v, d[i + width - 1] + 4)
        }
        d[i] = v
      }
    }
    val range = CHIN_FADE * 3.0 * width / 1024
    return ByteArray(mask.size) { j ->
      val t = minOf(1.0, d[plan.offsets[j] / 4] / range)
      Math.floor((mask[j].toInt() and 0xFF) * (CHIN_EDGE + (1 - CHIN_EDGE) * t * t * (3 - 2 * t)) + 0.5).toInt().toByte()
    }
  }
}
