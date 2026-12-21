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
    Placed("slot_body_torso", 512.0, 624.0, 0.59),
    Placed("slot_leg_R", 552.0, 668.0, 0.59),
    Placed("slot_leg_L", 472.0, 668.0, 0.59),
    Placed("slot_chest_ruff", 512.0, 624.0, 0.59),
    Placed("slot_arm_R", 456.0, 688.0, 0.54),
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

  /** 頭型五官座標（與 snapshot-layout.ts `HEAD_FACE_LAYOUTS` 逐值一致；SHINUAN-UX-ADOPT-REVAMP D3／D10）。 */
  class HeadFace(val eyeCy: Double, val socketCy: Double, val noseCy: Double, val noseScale: Double)

  const val DEFAULT_HEAD_VARIANT = "flat_face"

  private val HEAD_FACE_LAYOUTS: Map<String, HeadFace> = mapOf(
    "flat_face" to HeadFace(394.0, 397.5, 435.0, 0.137),
    "chubby_round" to HeadFace(384.0, 387.5, 462.0, 0.137),
    "standard_round" to HeadFace(380.0, 383.5, 472.0, 0.137),
    "square_muzzle" to HeadFace(374.0, 377.5, 486.0, 0.148),
  )

  /** 未知或缺值頭型一律回預設 `flat_face`（同 TS `isHeadVariant` 回退）。 */
  fun resolveHeadVariant(head: String?): String =
    if (head != null && HEAD_FACE_LAYOUTS.containsKey(head)) head else DEFAULT_HEAD_VARIANT

  private fun placeForHead(p: Placed, face: HeadFace): Placed = when (p.slot) {
    "slot_eye_iris_L", "slot_eye_iris_R" -> Placed(p.slot, p.cx, face.eyeCy, p.scale)
    "slot_eye_socket_L", "slot_eye_socket_R" -> Placed(p.slot, p.cx, face.socketCy, p.scale)
    "slot_nose" -> Placed(p.slot, p.cx, face.noseCy, face.noseScale)
    else -> p
  }

  /**
   * 體型 cy 位移（與 snapshot-layout.ts `BODY_LAYOUT_OFFSETS` 逐值一致；SHINUAN-FIX-287 D-287-04 候選 C2）：
   * 前腳、後腳、軀幹與胸毛、其餘槽位、臉部疊圖（嘴、鬍鬚）。
   */
  class BodyOffsets(val armDy: Double, val legDy: Double, val torsoDy: Double, val otherDy: Double, val overlayDy: Double)

  const val DEFAULT_BODY_VARIANT = "normal"

  private val NO_BODY_OFFSET = BodyOffsets(0.0, 0.0, 0.0, 0.0, 0.0)

  private val BODY_LAYOUT_OFFSETS: Map<String, BodyOffsets> = mapOf(
    "chubby" to NO_BODY_OFFSET,
    "short_legs" to BodyOffsets(95.0, 61.0, 35.0, 95.0, 95.0),
    "normal" to NO_BODY_OFFSET,
    "large_fluffy" to NO_BODY_OFFSET,
    "giant_fluffy" to NO_BODY_OFFSET,
  )

  /** 未知或缺值體型一律回預設 `normal`（同 TS `isBodyVariant` 回退）。 */
  fun resolveBodyVariant(body: String?): String =
    if (body != null && BODY_LAYOUT_OFFSETS.containsKey(body)) body else DEFAULT_BODY_VARIANT

  private fun placeForBody(p: Placed, o: BodyOffsets): Placed {
    val dy = when (p.slot) {
      "slot_arm_L", "slot_arm_R" -> o.armDy
      "slot_leg_L", "slot_leg_R" -> o.legDy
      "slot_body_torso", "slot_chest_ruff" -> o.torsoDy
      else -> o.otherDy
    }
    return if (dy == 0.0) p else Placed(p.slot, p.cx, p.cy + dy, p.scale)
  }

  /**
   * `slotResolution` 為槽位圖片實際邊長（卡片為 256；舞台為 1024）。`headVariant` 預設 `flat_face`（與舊座標逐值相同）。
   * `bodyVariant` 預設 `normal`；僅 `short_legs` 依 C2 位移（前腳 +95、後腳 +61、軀幹／胸毛 +35、其餘 +95），其餘體型與未傳入時逐值相同。
   */
  fun build(
    outputSize: Int,
    slotResolution: Int,
    headVariant: String? = DEFAULT_HEAD_VARIANT,
    bodyVariant: String? = DEFAULT_BODY_VARIANT,
  ): SnapshotLayout {
    require(outputSize > 0) { "outputSize 必須為正整數" }
    require(slotResolution > 0) { "slotResolution 必須為正數" }
    val face = HEAD_FACE_LAYOUTS.getValue(resolveHeadVariant(headVariant))
    val limb = BODY_LAYOUT_OFFSETS.getValue(resolveBodyVariant(bodyVariant))
    val k = outputSize.toDouble() / ARTBOARD_SIZE
    // 槽位圖在 Artboard 中的寬度恆為 ARTBOARD_SIZE × p.scale（與 slotResolution 無關），
    // 故取樣縮放須再乘 ARTBOARD_SIZE / slotResolution（D10；slotResolution=1024 時為 1，與舊公式相同）。
    val resRatio = ARTBOARD_SIZE.toDouble() / slotResolution
    return SnapshotLayout(
      outputSize, outputSize,
      REST_POSE_SLOTS.map { base ->
        val p = placeForBody(placeForHead(base, face), limb)
        val half = (ARTBOARD_SIZE * p.scale) / 2
        SnapshotLayer(p.slot, k * p.scale * resRatio, k * (p.cx - half), k * (p.cy - half))
      },
    )
  }

  /** 靜態卡片另行疊加之線稿母片（part, variant, layer）；繪製順序：嘴在下、鬍鬚在上。 */
  val OVERLAY_MOUTH = Triple("mouth_expr", "smile", "linework")
  val OVERLAY_WHISKERS = Triple("whiskers", "standard", "linework")

  /** 疊加線稿之版面；`layer.slot` 存母片名稱（`<part>__<variant>__<layer>`）。 */
  fun buildFaceOverlayLayers(
    outputSize: Int,
    overlayResolution: Int,
    headVariant: String? = DEFAULT_HEAD_VARIANT,
    bodyVariant: String? = DEFAULT_BODY_VARIANT,
  ): List<SnapshotLayer> {
    require(outputSize > 0) { "outputSize 必須為正整數" }
    require(overlayResolution > 0) { "overlayResolution 必須為正數" }
    val noseCy = HEAD_FACE_LAYOUTS.getValue(resolveHeadVariant(headVariant)).noseCy +
      BODY_LAYOUT_OFFSETS.getValue(resolveBodyVariant(bodyVariant)).overlayDy
    val k = outputSize.toDouble() / ARTBOARD_SIZE
    val resRatio = ARTBOARD_SIZE.toDouble() / overlayResolution
    fun place(key: String, cy: Double, scale: Double): SnapshotLayer {
      val half = (ARTBOARD_SIZE * scale) / 2
      return SnapshotLayer(key, k * scale * resRatio, k * (512.0 - half), k * (cy - half))
    }
    return listOf(
      place(CompositorConstants.layerKey(OVERLAY_MOUTH.first, OVERLAY_MOUTH.second, OVERLAY_MOUTH.third), noseCy + 43, 0.24),
      place(CompositorConstants.layerKey(OVERLAY_WHISKERS.first, OVERLAY_WHISKERS.second, OVERLAY_WHISKERS.third), noseCy, 0.55),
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
