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

  /** 每個像素到輪廓外最近像素的 3-4 倒角距離（像素 × 3）；圖框外不算輪廓外。只讀 [TintPlan.template] 的 Alpha。 */
  private fun silhouetteDistance(plan: TintPlan): IntArray {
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
    return d
  }

  /** 遮罩越靠近輪廓越淡，讓外圈露出主色。 */
  fun chinFadeMask(plan: TintPlan, mask: ByteArray): ByteArray {
    val d = silhouetteDistance(plan)
    val range = CHIN_FADE * 3.0 * plan.width / 1024
    return ByteArray(mask.size) { j ->
      val t = minOf(1.0, d[plan.offsets[j] / 4] / range)
      Math.floor((mask[j].toInt() and 0xFF) * (CHIN_EDGE + (1 - CHIN_EDGE) * t * t * (3 - 2 * t)) + 0.5).toInt().toByte()
    }
  }

  /** 三花與玳瑁趴成吐司時，色塊是邊界俐落的橢圓，像浮在身上。 */
  fun fraysPose(coatPattern: String, variant: String): Boolean =
    (coatPattern == "calico" || coatPattern == "tortoiseshell") && variant == "pose_loaf"

  /** 側面身體（含轉身與蹲伏）與尾巴的色塊是直線多邊形；腳的色塊要與身體相接、頭與耳本來就是毛邊，都不處理。 */
  fun fraysSide(coatPattern: String, part: String): Boolean =
    (coatPattern == "calico" || coatPattern == "tortoiseshell") && (part == "side_torso" || part == "side_tail")

  /** 雜訊表（256 格，0..1）：固定種子的線性同餘數列，兩端結果相同。 */
  private val noiseTable = DoubleArray(256).also { table ->
    var s = 391
    for (i in table.indices) {
      s = (s * 1103 + 12345) % 65536
      table[i] = s / 65535.0
    }
  }

  private fun noiseAt(i: Int, j: Int, seed: Int): Double = noiseTable[(i * 37 + j * 101 + seed) and 255]

  /** 平滑插值的二維雜訊，範圍 -1..1。座標須為非負值。 */
  private fun noise(x: Double, y: Double, seed: Int): Double {
    val xi = Math.floor(x).toInt()
    val yi = Math.floor(y).toInt()
    val fx = x - xi
    val fy = y - yi
    val u = fx * fx * (3 - 2 * fx)
    val v = fy * fy * (3 - 2 * fy)
    val top = noiseAt(xi, yi, seed) * (1 - u) + noiseAt(xi + 1, yi, seed) * u
    val low = noiseAt(xi, yi + 1, seed) * (1 - u) + noiseAt(xi + 1, yi + 1, seed) * u
    return (top * (1 - v) + low * v) * 2 - 1
  }

  /**
   * 色塊邊緣改成順毛的毛邊：取樣位置沿毛流方向以細長雜訊錯開，再加上低頻起伏打散直邊與正圓。
   * 越靠近輪廓錯開越少，輪廓邊不會缺角。
   */
  fun furEdgeMask(plan: TintPlan, mask: ByteArray): ByteArray {
    val d = silhouetteDistance(plan)
    val width = plan.width
    val height = plan.height
    val grid = ShortArray(width * height) { -1 }
    for (j in mask.indices) grid[plan.offsets[j] / 4] = (mask[j].toInt() and 0xFF).toShort()
    val unit = width / 1024.0
    val range = 90 * 3 * unit
    return ByteArray(mask.size) { j ->
      val p = plan.offsets[j] / 4
      val x = (p % width + 0.5) / unit
      val y = (p / width + 0.5) / unit
      // 毛流方向 (0.6, 0.8)：across 為跨毛束、along 為沿毛束的座標。
      val across = 0.8 * x - 0.6 * y + 1024
      val along = 0.6 * x + 0.8 * y
      val k = minOf(1.0, d[p] / range)
      val strand = noise(across / 10, along / 90, 0) * 14 + noise(across / 5, along / 60, 71) * 9
      val dx = (noise(x / 65, y / 65, 57) * 24 + 0.6 * strand) * k
      val dy = (noise(x / 65, y / 65, 190) * 24 + 0.8 * strand) * k
      val sx = Math.floor((x + dx) * unit).toInt()
      val sy = Math.floor((y + dy) * unit).toInt()
      val v = if (sx < 0 || sy < 0 || sx >= width || sy >= height) -1 else grid[sy * width + sx].toInt()
      if (v < 0) mask[j] else v.toByte()
    }
  }
}
