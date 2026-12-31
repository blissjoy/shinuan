package com.shinuan.pngcodec.compositor

/**
 * 體型等級外觀（D-HL-24；移植自 packages/cat-compositor/src/body-level.ts）：各圖層合成完成後，把身體加寬、肚子加大。
 * 須與 TS 逐位元一致：只用 Double 四則運算與 floor，運算順序不可更動，不可改用 pow、fma、round。
 * 數值以 TS 為準，兩邊要一起改；比對見 PosePointTest。
 */
internal object BodyLevel {
  /** 等級 2 的變形量；座標以 1024 見方的畫布為準。 */
  private class Fit(
    /** 左右放大時不動的 x。 */
    val ax: Double,
    /** 原 y、新 y。 */
    val y: List<Point>,
    /** 新 y、左右放大倍率。 */
    val s: List<Point>,
    /** 整張圖左右平移。 */
    val dx: Double = 0.0,
    /** 輸出畫布四邊各加寬多少。 */
    val pad: Double = 0.0,
  )

  private class Point(val x: Double, val y: Double)

  private infix fun Number.at(y: Number) = Point(toDouble(), y.toDouble())

  private val STILL = listOf(0 at 0, 1024 at 1024)

  private val TORSO = Fit(
    ax = 512.0, pad = 128.0,
    y = listOf(0 at 0, 500 at 510, 939 at 972, 1024 at 1057),
    s = listOf(95 at 1, 230 at 1.04, 430 at 1.27, 660 at 1.38, 860 at 1.38, 972 at 1.3),
  )

  private fun leg(ax: Double) = Fit(
    ax, pad = 128.0,
    y = listOf(60 at -53, 188 at 82, 500 at 460, 836 at 836, 1024 at 1024),
    s = listOf(80 at 1.24, 540 at 1.26, 650 at 1.2, 760 at 1.02),
  )

  private fun arm(ax: Double, dx: Double) = Fit(ax, STILL, listOf(105 at 1.1, 700 at 1.1, 926 at 1.05), dx = dx)

  private val SIDE_TORSO = Fit(
    ax = 512.0,
    y = listOf(0 at -22, 355 at 333, 430 at 411, 620 at 632, 826 at 880, 1024 at 1060),
    s = listOf(380 at 1.05, 620 at 1.08, 860 at 1.06),
  )

  private fun sideLimb(ax: Double) = Fit(ax, STILL, listOf(250 at 1.15, 600 at 1.14, 920 at 1.04))

  private val SIDE_POSE = Fit(
    ax = 512.0,
    y = listOf(0 at -12, 400 at 388, 600 at 606, 770 at 812, 930 at 930, 1024 at 1024),
    s = listOf(380 at 1.03, 600 at 1.1, 800 at 1.1, 930 at 1.03),
  )

  private val FITS: Map<String, Fit> = mapOf(
    "slot_body_torso" to TORSO,
    "slot_chest_ruff" to TORSO,
    "slot_leg_L" to leg(416.0),
    "slot_leg_R" to leg(608.0),
    "slot_arm_L" to arm(231.0, -44.0),
    "slot_arm_R" to arm(793.0, 44.0),
    "slot_side_torso" to SIDE_TORSO,
    "slot_side_chest_ruff" to SIDE_TORSO,
    "slot_side_leg_near" to sideLimb(500.0),
    "slot_side_leg_far" to sideLimb(490.0),
    "slot_side_arm_near" to sideLimb(507.0),
    "slot_side_arm_far" to sideLimb(507.0),
    "slot_side_pose_turn_15" to SIDE_POSE,
    "slot_side_pose_turn_34" to SIDE_POSE,
    "slot_side_pose_turn_profile" to SIDE_POSE,
    "slot_side_pose_side_crouch" to SIDE_POSE,
    "slot_pose_loaf" to Fit(
      380.0,
      listOf(0 at -92, 300 at 208, 560 at 515, 810 at 810, 1024 at 1024),
      listOf(210 at 1.08, 560 at 1.12, 810 at 1.12),
    ),
    "slot_pose_sleep_curl" to Fit(
      380.0,
      listOf(0 at -95, 290 at 195, 550 at 505, 805 at 805, 1024 at 1024),
      listOf(195 at 1.07, 550 at 1.1, 810 at 1.08),
    ),
    "slot_pose_side_sleep" to Fit(
      512.0,
      listOf(0 at -48, 370 at 322, 520 at 505, 650 at 668, 725 at 725, 1024 at 1024),
      listOf(0 at 1, 1024 at 1),
    ),
    "slot_pose_belly_roll" to Fit(
      512.0,
      listOf(0 at -90, 200 at 120, 560 at 520, 890 at 890, 1024 at 1024),
      listOf(120 at 1.04, 560 at 1.08, 890 at 1.06),
    ),
    "slot_pose_play" to Fit(
      440.0,
      listOf(0 at -58, 240 at 182, 520 at 495, 810 at 810, 1024 at 1024),
      listOf(180 at 1.06, 560 at 1.06, 810 at 1.03),
    ),
    "slot_pose_jump_leap" to Fit(
      512.0,
      listOf(0 at -14, 260 at 246, 450 at 425, 680 at 725, 870 at 870, 1024 at 1024),
      listOf(0 at 1, 1024 at 1),
    ),
    "slot_pose_stretch" to Fit(
      480.0,
      listOf(0 at -60, 120 at 60, 520 at 490, 945 at 945, 1024 at 1024),
      listOf(60 at 1.06, 560 at 1.08, 945 at 1.03),
    ),
    // 理毛：頸部（y 320 以上）與舉起的腳掌不動，頭與舔的位置才對得上；尾根附近收窄，避免蓋住尾巴。
    "slot_pose_groom_face" to Fit(
      400.0,
      listOf(0 at 0, 1024 at 1024),
      listOf(320 at 1, 420 at 1.07, 600 at 1.14, 700 at 1.11, 825 at 1.03),
    ),
    "slot_pose_groom_chest" to Fit(
      400.0,
      listOf(0 at 0, 1024 at 1024),
      listOf(320 at 1, 440 at 1.07, 640 at 1.15, 760 at 1.12, 935 at 1.03),
    ),
    "slot_pose_groom_leg" to Fit(
      400.0,
      listOf(0 at 0, 1024 at 1024),
      listOf(320 at 1, 440 at 1.06, 640 at 1.14, 740 at 1.11, 910 at 1.03),
    ),
  )

  /** 會隨體型等級改變的圖層。 */
  val SLOTS: Set<String> = FITS.keys

  private class Limit(
    /** 左右加寬的比例：正面身體與胸毛、姿勢圖。 */
    val torsoWiden: Double,
    val poseWiden: Double,
    /** 往下移動的比例：正面、側面的身體與胸毛；負值是往上收。 */
    val frontDrop: Double,
    val sideDrop: Double,
    /** 兩條後腿各往外移多少。 */
    val legOut: Double,
  )

  private val NORMAL_LIMIT = Limit(1.0, 1.0, -0.15, 0.45, 0.0)
  private val LIMITS = mapOf(
    "normal" to NORMAL_LIMIT,
    "short_legs" to Limit(0.55, 1.0, -0.2, 0.0, 45.0),
    "chubby" to Limit(0.6, 0.6, -0.15, 0.35, 0.0),
    "large_fluffy" to Limit(0.64, 0.7, -0.15, 0.35, 0.0),
    "giant_fluffy" to Limit(0.9, 0.5, -0.15, 0.35, 0.0),
  )

  /** 只有 1、2 有效果；省略與其餘數值一律視為 0。 */
  fun normalize(level: Double?): Int = when (level) {
    1.0 -> 1
    2.0 -> 2
    else -> 0
  }

  /**
   * 依體型等級變形一張合成完成的圖；[body] 為回退後的體型變體。
   * 等級 0、不處理的圖層與 1×1 透明圖交回同一個物件。輸出尺寸可能大於輸入（見 [Fit.pad]）。
   */
  fun fit(src: RgbaImage, slot: String, level: Int, body: String): RgbaImage {
    val fit = FITS[slot]
    val k = when (level) {
      1 -> 0.55
      2 -> 1.0
      else -> 0.0
    }
    if (fit == null || k == 0.0 || src.width <= 1) return src

    val limit = LIMITS[body] ?: NORMAL_LIMIT
    val widen = k * (if (fit === TORSO) limit.torsoWiden else if (slot.startsWith("slot_pose_")) limit.poseWiden else 1.0)
    val drop = k * (if (fit === TORSO) limit.frontDrop else if (fit === SIDE_TORSO) limit.sideDrop else 1.0)
    // 由新 y 反查原 y。只有往下的移動量受 drop 限制，往上的照等級強度。
    val back = fit.y.map { Point(it.x + (it.y - it.x) * (if (it.y > it.x) drop else k), it.x) }

    val width = src.width
    val height = src.height
    val unit = width / 1024.0
    val pad = Math.floor(fit.pad * unit + 0.5).toInt()
    val outWidth = width + 2 * pad
    val outHeight = height + 2 * pad
    val from = src.data
    val to = ByteArray(outWidth * outHeight * 4)
    val dx = when (slot) {
      "slot_leg_L" -> -limit.legOut
      "slot_leg_R" -> limit.legOut
      else -> fit.dx
    }
    val center = (fit.ax + dx * k) * unit

    for (y in 0 until outHeight) {
      val v = (y - pad + 0.5) / unit
      val sy = Math.floor(curve(back, v, 1.0) * unit).toInt()
      if (sy < 0 || sy >= height) continue
      val step = 1 / (1 + (curve(fit.s, v, 0.0) - 1) * widen)
      val start = fit.ax * unit + (0.5 - pad - center) * step
      for (x in 0 until outWidth) {
        val sx = Math.floor(start + x * step).toInt()
        if (sx < 0 || sx >= width) continue
        val s = (sy * width + sx) * 4
        val d = (y * outWidth + x) * 4
        to[d] = from[s]
        to[d + 1] = from[s + 1]
        to[d + 2] = from[s + 2]
        to[d + 3] = from[s + 3]
      }
    }
    return RgbaImage(outWidth, outHeight, to)
  }

  /** 單調的三次內插；兩端以外依 [outside] 的斜率延伸。 */
  private fun curve(p: List<Point>, v: Double, outside: Double): Double {
    val first = p.first()
    val last = p.last()
    if (v <= first.x) return first.y + outside * (v - first.x)
    if (v >= last.x) return last.y + outside * (v - last.x)
    var i = 0
    while (v > p[i + 1].x) i++
    val a = p[i]
    val b = p[i + 1]
    val h = b.x - a.x
    val t = (v - a.x) / h
    val t2 = t * t
    val t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * a.y + (t3 - 2 * t2 + t) * h * tangent(p, i) +
      (3 * t2 - 2 * t3) * b.y + (t3 - t2) * h * tangent(p, i + 1)
  }

  /** 控制點的切線：兩側斜率的調和平均；方向相反時為 0，端點用單側斜率。 */
  private fun tangent(p: List<Point>, j: Int): Double {
    if (j == 0) return slope(p, 0)
    if (j == p.size - 1) return slope(p, j - 1)
    val l = slope(p, j - 1)
    val r = slope(p, j)
    return if (l * r <= 0) 0.0 else (2 * l * r) / (l + r)
  }

  private fun slope(p: List<Point>, a: Int): Double = (p[a + 1].y - p[a].y) / (p[a + 1].x - p[a].x)
}
