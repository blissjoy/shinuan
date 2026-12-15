package com.shinuan.pngcodec.compositor

/** 單一圖層放置：目標座標 = 來源像素座標 × `scale` + (`dx`, `dy`)。 */
data class SnapshotLayer(val slot: String, val scale: Double, val dx: Double, val dy: Double)

data class SnapshotLayout(val width: Int, val height: Int, val layers: List<SnapshotLayer>)

/**
 * 卡片版面（移植自 apps/android-vertical-slice/src/view-model/snapshot-layout.ts；
 * 該檔為 scene.rml rest pose 推導值，非規格值，`.riv` 骨架改變時須人工同步）。
 */
object CardLayout {
  const val ARTBOARD_SIZE = 1024

  private class Placed(val slot: String, val cx: Double, val cy: Double, val scale: Double)

  private val REST_POSE_SLOTS = listOf(
    Placed("slot_tail", 805.32, 753.12, 0.36),
    Placed("slot_body_torso", 512.0, 668.0, 0.59),
    Placed("slot_leg_R", 552.0, 668.0, 0.59),
    Placed("slot_leg_L", 472.0, 668.0, 0.59),
    Placed("slot_chest_ruff", 512.0, 668.0, 0.59),
    Placed("slot_paw_pad_R", 593.0, 882.0, 0.073),
    Placed("slot_arm_R", 456.0, 688.0, 0.54),
    Placed("slot_paw_pad_L", 431.0, 882.0, 0.073),
    Placed("slot_arm_L", 568.0, 688.0, 0.54),
    Placed("slot_ear_R", 574.0, 230.0, 0.42),
    Placed("slot_ear_L", 450.0, 230.0, 0.42),
    Placed("slot_head", 512.0, 411.0, 0.62),
    Placed("slot_eye_socket_R", 512.0, 397.5, 0.359),
    Placed("slot_eye_iris_R", 606.0, 394.0, 0.106),
    Placed("slot_eye_socket_L", 512.0, 397.5, 0.359),
    Placed("slot_eye_iris_L", 418.0, 394.0, 0.106),
    Placed("slot_nose", 512.0, 435.0, 0.137),
  )

  /** `slotResolution` 為槽位圖片實際邊長（卡片為 256；舞台為 1024）。 */
  fun build(outputSize: Int, slotResolution: Int): SnapshotLayout {
    require(outputSize > 0) { "outputSize 必須為正整數" }
    require(slotResolution > 0) { "slotResolution 必須為正數" }
    val k = outputSize.toDouble() / ARTBOARD_SIZE
    // 槽位圖在 Artboard 中的寬度恆為 ARTBOARD_SIZE × p.scale（與 slotResolution 無關），
    // 故取樣縮放須再乘 ARTBOARD_SIZE / slotResolution（D10；slotResolution=1024 時為 1，與舊公式相同）。
    val resRatio = ARTBOARD_SIZE.toDouble() / slotResolution
    return SnapshotLayout(
      outputSize, outputSize,
      REST_POSE_SLOTS.map { p ->
        val half = (ARTBOARD_SIZE * p.scale) / 2
        SnapshotLayer(p.slot, k * p.scale * resRatio, k * (p.cx - half), k * (p.cy - half))
      },
    )
  }
}

/**
 * 串流式靜態快照累積器（移植自 widget-snapshot.ts `composeStaticWidgetSnapshot`）：
 * 呼叫端依版面順序（由下而上）逐層 [blend]，每層用完即可釋放，不需同時持有 17 張大圖。
 * 預乘累積（Float32）、預乘雙線性取樣、SrcOver 與 TS 逐運算對齊。
 */
class SnapshotAccumulator(val width: Int, val height: Int) {
  private val acc = FloatArray(width * height * 4)

  fun blend(src: RgbaImage, scale: Double, dx: Double, dy: Double) {
    if (!(scale > 0) || scale.isInfinite() || dx.isNaN() || dx.isInfinite() || dy.isNaN() || dy.isInfinite()) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "widget 圖層之縮放／位移不合法")
    }
    val sw = src.width
    val sh = src.height
    val s = src.data
    val x0 = Math.max(0, Math.floor(dx).toInt())
    val y0 = Math.max(0, Math.floor(dy).toInt())
    val x1 = Math.min(width, Math.ceil(dx + sw * scale).toInt())
    val y1 = Math.min(height, Math.ceil(dy + sh * scale).toInt())
    val exact = scale == 1.0 && dx == Math.floor(dx) && dy == Math.floor(dy)

    for (y in y0 until y1) {
      for (x in x0 until x1) {
        var pr = 0.0
        var pg = 0.0
        var pb = 0.0
        var pa = 0.0
        if (exact) {
          val sx = (x - dx).toInt()
          val sy = (y - dy).toInt()
          if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue
          val o = (sy * sw + sx) * 4
          pa = (s[o + 3].toInt() and 0xFF) / 255.0
          if (pa == 0.0) continue
          pr = ((s[o].toInt() and 0xFF) / 255.0) * pa
          pg = ((s[o + 1].toInt() and 0xFF) / 255.0) * pa
          pb = ((s[o + 2].toInt() and 0xFF) / 255.0) * pa
        } else {
          val u = (x + 0.5 - dx) / scale - 0.5
          val v = (y + 0.5 - dy) / scale - 0.5
          val ux = Math.floor(u).toInt()
          val vy = Math.floor(v).toInt()
          val fx = u - ux
          val fy = v - vy
          for (k in 0 until 4) {
            val sx = ux + (k and 1)
            val sy = vy + (k shr 1)
            if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue
            val wgt = (if ((k and 1) != 0) fx else 1 - fx) * (if ((k shr 1) != 0) fy else 1 - fy)
            if (wgt == 0.0) continue
            val o = (sy * sw + sx) * 4
            val a = ((s[o + 3].toInt() and 0xFF) / 255.0) * wgt
            pa += a
            pr += ((s[o].toInt() and 0xFF) / 255.0) * a
            pg += ((s[o + 1].toInt() and 0xFF) / 255.0) * a
            pb += ((s[o + 2].toInt() and 0xFF) / 255.0) * a
          }
          if (pa <= 0) continue
        }
        val d = (y * width + x) * 4
        val inv = 1 - pa
        acc[d] = (pr + acc[d].toDouble() * inv).toFloat()
        acc[d + 1] = (pg + acc[d + 1].toDouble() * inv).toFloat()
        acc[d + 2] = (pb + acc[d + 2].toDouble() * inv).toFloat()
        acc[d + 3] = (pa + acc[d + 3].toDouble() * inv).toFloat()
      }
    }
  }

  /** 轉為非預乘 RGBA。 */
  fun toRgba(): RgbaImage {
    val out = ByteArray(width * height * 4)
    var i = 0
    while (i < out.size) {
      val a = acc[i + 3].toDouble()
      if (a > 0) {
        out[i] = Math.min(255, jsRound((acc[i].toDouble() / a) * 255)).toByte()
        out[i + 1] = Math.min(255, jsRound((acc[i + 1].toDouble() / a) * 255)).toByte()
        out[i + 2] = Math.min(255, jsRound((acc[i + 2].toDouble() / a) * 255)).toByte()
        out[i + 3] = Math.min(255, jsRound(a * 255)).toByte()
      }
      i += 4
    }
    return RgbaImage(width, height, out)
  }
}
