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

  /** 每個像素到輪廓外最近像素的 3-4 倒角距離（像素 × 3）；圖框外不算輪廓外。[template] 為 RGBA，只讀 Alpha。 */
  fun silhouetteDistance(width: Int, height: Int, template: ByteArray): IntArray {
    val d = IntArray(width * height) { if ((template[it * 4 + 3].toInt() and 0xFF) < 128) 0 else 1 shl 20 }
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

  fun silhouetteDistance(plan: TintPlan): IntArray = silhouetteDistance(plan.width, plan.height, plan.template)

  /** 遮罩越靠近輪廓越淡，讓外圈露出主色。 */
  fun chinFadeMask(plan: TintPlan, mask: ByteArray): ByteArray {
    val d = silhouetteDistance(plan)
    val range = CHIN_FADE * 3.0 * plan.width / 1024
    return ByteArray(mask.size) { j ->
      val t = minOf(1.0, d[plan.offsets[j] / 4] / range)
      Math.floor((mask[j].toInt() and 0xFF) * (CHIN_EDGE + (1 - CHIN_EDGE) * t * t * (3 - 2 * t)) + 0.5).toInt().toByte()
    }
  }

  /**
   * 三花與玳瑁趴成吐司、理毛時，色塊是邊界平滑的橢圓，像浮在身上。值為毛邊處理到的高度（1024 座標）：
   * 舔胸口、抬後腿的下方色塊緊貼腿的輪廓，錯開會漏到隔壁。
   */
  private val POSE_FRAY_UNTIL =
    mapOf("pose_loaf" to 9999, "pose_groom_face" to 9999, "pose_groom_chest" to 740, "pose_groom_leg" to 790)

  /** 姿勢圖色塊的毛邊處理到哪個高度；0 為不處理。 */
  fun fraysPose(coatPattern: String, variant: String): Int =
    if (coatPattern == "calico" || coatPattern == "tortoiseshell") POSE_FRAY_UNTIL[variant] ?: 0 else 0

  /** 側面臉頰的色塊本來就是毛邊，再錯開會糊掉：頭部只處理到這個高度（1024 座標）。 */
  const val HEAD_FRAY_UNTIL = 570

  /** 側面三花與玳瑁的色塊是直線多邊形或正圓；回傳毛束大小（骨架縮小顯示的零件放大毛束，#395），0 為不處理。 */
  fun fraysSide(coatPattern: String, part: String): Double = when {
    coatPattern != "calico" && coatPattern != "tortoiseshell" -> 0.0
    part == "side_torso" || part == "side_tail" -> 1.0
    part == "side_head" -> 1.3
    part.startsWith("side_arm") || part.startsWith("side_leg") -> 2.0
    else -> 0.0
  }

  /**
   * 側面色塊的位置修正（#395）；不需修正時原樣回傳。[key] 為 `零件__變體`。
   * 短腿近側腳：遮罩上半是身體色塊的延伸，上移才會與身體相接。
   */
  fun placeSidePatch(key: String, maskName: String, plan: TintPlan, mask: ByteArray): ByteArray {
    val width = plan.width
    val unit = width / 1024.0
    // 短腿近側腳的遮罩上半是身體色塊的延伸，但腳比原圖低，會在身體下緣多出一條色帶（1024 座標）。
    val leg = key == "side_leg_near__short_legs"
    if (!leg && key != "side_arm_near__short_legs") return mask
    fun ramp(v: Double) = minOf(1.0, maxOf(0.0, v / 30))
    if (maskName == "mask_calico_patch_a") {
      // 橘塊在界線以上不上色。
      val drop = if (leg) 660 else 590
      return ByteArray(mask.size) { j ->
        val y = (plan.offsets[j] / 4 / width + 0.5) / unit
        Math.floor((mask[j].toInt() and 0xFF) * ramp(y - drop) + 0.5).toInt().toByte()
      }
    }
    if (!leg) return mask
    // 後腳深色塊上移與身體相接；界線以下是小腿自己的色塊，不移動。
    val lift = Math.floor(118 * unit).toInt()
    val grid = ShortArray(width * plan.height) { -1 }
    for (j in mask.indices) grid[plan.offsets[j] / 4] = (mask[j].toInt() and 0xFF).toShort()
    return ByteArray(mask.size) { j ->
      val p = plan.offsets[j] / 4
      val v = mask[j].toInt() and 0xFF
      val y = (p / width + 0.5) / unit
      // 界線由左側（緊接小腿色塊）的 640 斜降到 690；玳瑁的遮罩沒有小腿色塊，整塊上移。
      val x = (p % width + 0.5) / unit
      val cut = if (maskName == "mask_tortoiseshell") 1024.0 else 640 + 50 * minOf(1.0, maxOf(0.0, (x - 430) / 60))
      val from = if (p + lift * width < grid.size) grid[p + lift * width].toInt() else 0
      // 來源落在線稿或輪廓外：色塊內部沿用原值，下緣留白。
      val moved = if (from >= 0) from else if (y < 500) v else 0
      Math.floor(maxOf(moved * ramp(cut - y - 118), v * ramp(y - cut)) + 0.5).toInt().toByte()
    }
  }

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
  fun noise(x: Double, y: Double, seed: Int): Double {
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
   * 越靠近輪廓錯開越少，輪廓邊不會缺角。[size] 為毛束大小倍率；[until]（1024 座標）以下逐漸不錯開；同一張圖有多個遮罩時傳入 [d] 共用距離。
   */
  fun furEdgeMask(plan: TintPlan, mask: ByteArray, size: Double = 1.0, until: Int = 9999, d: IntArray = silhouetteDistance(plan)): ByteArray {
    val width = plan.width
    val height = plan.height
    val grid = ShortArray(width * height) { -1 }
    for (j in mask.indices) grid[plan.offsets[j] / 4] = (mask[j].toInt() and 0xFF).toShort()
    val unit = width / 1024.0 * size
    val range = 90 * 3 * unit
    return ByteArray(mask.size) { j ->
      val p = plan.offsets[j] / 4
      val x = (p % width + 0.5) / unit
      val y = (p / width + 0.5) / unit
      // 毛流方向 (0.6, 0.8)：across 為跨毛束、along 為沿毛束的座標。
      val across = 0.8 * x - 0.6 * y + 1024
      val along = 0.6 * x + 0.8 * y
      val k = minOf(1.0, d[p] / range) * minOf(1.0, maxOf(0.0, (until - p / width / (width / 1024.0)) / 60))
      val strand = noise(across / 10, along / 90, 0) * 14 + noise(across / 5, along / 60, 71) * 9
      val dx = (noise(x / 65, y / 65, 57) * 24 + 0.6 * strand) * k
      val dy = (noise(x / 65, y / 65, 190) * 24 + 0.8 * strand) * k
      val sx = Math.floor((x + dx) * unit).toInt()
      val sy = Math.floor((y + dy) * unit).toInt()
      val v = if (sx < 0 || sy < 0 || sx >= width || sy >= height) -1 else grid[sy * width + sx].toInt()
      if (v < 0) mask[j] else v.toByte()
    }
  }

  /**
   * 標準圓頭朝右時，頭頂與臉頰的橘塊黏成一塊；正面兩塊之間有白毛（#395）。
   * 在毛邊處理之後開一道左寬右尖的白毛間隔，止於眼角前；上下緣各自起伏，不會一起偏移成鋸齒。
   */
  fun cheekGapMask(key: String, maskName: String, plan: TintPlan, mask: ByteArray): ByteArray {
    if (key != "side_head__standard_round" || maskName != "mask_calico_patch_a") return mask
    val width = plan.width
    val unit = width / 1024.0
    return ByteArray(mask.size) { j ->
      val p = plan.offsets[j] / 4
      val v = mask[j].toInt() and 0xFF
      val x = (p % width + 0.5) / unit
      val y = (p / width + 0.5) / unit
      if (v == 0 || x >= 460 || y < 420 || y > 560) {
        mask[j]
      } else {
        val u = minOf(1.0, (460 - x) / 110)
        val half = 26 * u * (2 - u)
        val off = y - 494 - 6 * noise(x / 60, 0.5, 23)
        val across = 0.8 * x - 0.6 * y + 1024
        val along = 0.6 * x + 0.8 * y
        val seed = if (off < 0) 0 else 71
        val strand = 0.7 * noise(across / 10, along / 90, seed) + 0.3 * noise(across / 5, along / 60, seed + 40)
        val e = Math.abs(off) - half - strand * 0.6 * minOf(half, 14.0)
        val t = minOf(1.0, maxOf(0.0, e / 10 + 0.5))
        Math.floor(v * (1 - (1 - t) * minOf(1.0, half / 6)) + 0.5).toInt().toByte()
      }
    }
  }
}
