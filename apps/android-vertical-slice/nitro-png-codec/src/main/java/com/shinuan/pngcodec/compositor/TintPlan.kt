package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C

/**
 * 著色計畫（移植自 compositor.ts `buildTintPlan` 與熱迴圈；算術順序與 Float32／Double 混用方式與 TS 對齊，
 * 以使 TS vs Kotlin 逐通道誤差 <= 1）。與色彩無關，於母片池內單例快取。
 */
class TintPlan(
  val width: Int,
  val height: Int,
  /** 不受色彩影響像素之最終 RGBA；活動像素僅預填最終 Alpha。 */
  val template: ByteArray,
  val offsets: IntArray,
  val pureCount: Int,
  val lum: ByteArray,
  val weight: FloatArray,
  val overlayR: FloatArray,
  val overlayG: FloatArray,
  val overlayB: FloatArray,
  val masks: Map<String, ByteArray>,
)

private fun u8(b: Byte): Int = b.toInt() and 0xFF

/**
 * 逐張遮罩之 [TintPlan] 建構器（#340 1A）：建構子僅以底層＋上層建立骨架（template、活動像素表），
 * 之後以 [addMask] 逐張寫入花色遮罩 Alpha；呼叫端可在每張遮罩寫入後立即丟棄該母片，
 * 不必同時持有該零件全部遮罩母片。算術、像素排列（純色像素在前、混合像素在後）與一次建構版完全相同。
 * 建構子不保留 [base]／[overlay] 參照。非執行緒安全（僅供單一建構流程使用）。
 *
 * @param overlay 永不染色上層（線稿／瞳孔高光），可為 null。遮罩僅讀 Alpha。
 */
class TintPlanBuilder(base: RgbaImage, overlay: RgbaImage?) {
  private val width = base.width
  private val height = base.height
  private val template: ByteArray
  private val offsets: IntArray
  private val pureCount: Int
  private val lum: ByteArray
  private val weight: FloatArray
  private val overlayR: FloatArray
  private val overlayG: FloatArray
  private val overlayB: FloatArray
  private val maskArrays = LinkedHashMap<String, ByteArray>()
  private var built = false

  init {
    val n = width * height
    val b = base.data
    val l = overlay?.data
    if (overlay != null && (overlay.width != width || overlay.height != height)) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "底層與上層尺寸不一致")
    }

    val template = ByteArray(n * 4)
    var active = 0
    var pureCount = 0
    for (p in 0 until n) {
      val o = p * 4
      val fa = u8(b[o + 3])
      val la = if (l != null) u8(l[o + 3]) else 0
      if (fa == 0 || la == 255) {
        if (l != null && la > 0) {
          template[o] = l[o]
          template[o + 1] = l[o + 1]
          template[o + 2] = l[o + 2]
          template[o + 3] = la.toByte()
        }
      } else {
        active++
        if (la == 0) pureCount++
      }
    }

    val offsets = IntArray(active)
    val lum = ByteArray(active)
    val weight = FloatArray(active)
    val overlayR = FloatArray(active)
    val overlayG = FloatArray(active)
    val overlayB = FloatArray(active)

    var pureIndex = 0
    var mixedIndex = pureCount
    for (p in 0 until n) {
      val o = p * 4
      val faByte = u8(b[o + 3])
      val laByte = if (l != null) u8(l[o + 3]) else 0
      if (faByte == 0 || laByte == 255) continue
      val j = if (laByte == 0) pureIndex++ else mixedIndex++
      val fa = faByte / 255.0
      val la = laByte / 255.0
      val aFinal = la + fa * (1 - la)
      offsets[j] = o
      lum[j] = b[o]
      weight[j] = ((fa * (1 - la)) / aFinal).toFloat()
      if (l != null && laByte > 0) {
        val k = la / aFinal
        overlayR[j] = (u8(l[o]) * k).toFloat()
        overlayG[j] = (u8(l[o + 1]) * k).toFloat()
        overlayB[j] = (u8(l[o + 2]) * k).toFloat()
      }
      template[o + 3] = jsRound(aFinal * 255).toByte()
    }
    this.template = template
    this.offsets = offsets
    this.pureCount = pureCount
    this.lum = lum
    this.weight = weight
    this.overlayR = overlayR
    this.overlayG = overlayG
    this.overlayB = overlayB
  }

  /** 是否已寫入名為 [name] 之遮罩。 */
  fun hasMask(name: String): Boolean = maskArrays.containsKey(name)

  /** 寫入一張遮罩（僅讀 Alpha）；本方法返回後不再參照 [mask]，呼叫端可立即丟棄。 */
  fun addMask(name: String, mask: RgbaImage) {
    check(!built) { "TintPlan 已建構完成，不可再加入遮罩" }
    if (mask.width != width || mask.height != height) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "遮罩 $name 尺寸不一致")
    }
    if (maskArrays.containsKey(name)) throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "遮罩 $name 重複")
    val md = mask.data
    val arr = ByteArray(offsets.size)
    for (j in offsets.indices) arr[j] = md[offsets[j] + 3]
    maskArrays[name] = arr
  }

  /** 完成建構（僅可呼叫一次）。 */
  fun build(): TintPlan {
    check(!built) { "TintPlan 已建構完成" }
    built = true
    return TintPlan(width, height, template, offsets, pureCount, lum, weight, overlayR, overlayG, overlayB, maskArrays)
  }
}

/**
 * 一次建構版（遮罩已全部載入時使用）；內部改走 [TintPlanBuilder]，結果與逐張版逐位元組相同。
 * @param overlay 永不染色上層（線稿／瞳孔高光），可為 null。masks 僅讀 Alpha。
 */
fun buildTintPlan(base: RgbaImage, overlay: RgbaImage?, masks: Map<String, RgbaImage>): TintPlan {
  if (overlay != null && (overlay.width != base.width || overlay.height != base.height)) {
    throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "底層與上層尺寸不一致")
  }
  for ((name, m) in masks) {
    if (m.width != base.width || m.height != base.height) throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "遮罩 $name 尺寸不一致")
  }
  val builder = TintPlanBuilder(base, overlay)
  for ((name, m) in masks) builder.addMask(name, m)
  return builder.build()
}

/** 256 格 × 3 通道查表（255 尺度，Float32 儲存）。 */
class ColorLut(val r: FloatArray, val g: FloatArray, val b: FloatArray)

private val SHADE_LUT: DoubleArray = DoubleArray(256) { i -> Math.min(Math.max(i / 255.0 / C.L_REF, 0.0), 1.0) }

/** `color × shade`。 */
fun shadedLut(color: Rgb255, factor: Double = 1.0): ColorLut {
  val r = FloatArray(256)
  val g = FloatArray(256)
  val b = FloatArray(256)
  for (i in 0 until 256) {
    val s = SHADE_LUT[i]
    r[i] = (color.r * factor * s).toFloat()
    g[i] = (color.g * factor * s).toFloat()
    b[i] = (color.b * factor * s).toFloat()
  }
  return ColorLut(r, g, b)
}

/** 頭部用的查表：明度先經 [DisplayColors.headTone] 換算（#391）。 */
internal fun headLut(lut: ColorLut): ColorLut {
  fun pick(src: FloatArray) = FloatArray(256) { src[DisplayColors.headTone(it)] }
  return ColorLut(pick(lut.r), pick(lut.g), pick(lut.b))
}

/** `Screen(C, star) = 1 − (1 − C)(1 − star)`。 */
fun screenLut(base: ColorLut, star: Rgb255): ColorLut {
  val r = FloatArray(256)
  val g = FloatArray(256)
  val b = FloatArray(256)
  for (i in 0 until 256) {
    r[i] = (255 - ((255 - base.r[i].toDouble()) * (255 - star.r)) / 255).toFloat()
    g[i] = (255 - ((255 - base.g[i].toDouble()) * (255 - star.g)) / 255).toFloat()
    b[i] = (255 - ((255 - base.b[i].toDouble()) * (255 - star.b)) / 255).toFloat()
  }
  return ColorLut(r, g, b)
}

private fun roundLut(src: FloatArray): IntArray = IntArray(256) { i -> Math.min(255, (src[i].toDouble() + 0.5).toInt()) }

private fun r8(v: Double): Byte = (v + 0.5).toInt().toByte()

fun runSolid(plan: TintPlan, out: ByteArray, base: ColorLut) {
  val offsets = plan.offsets
  val lum = plan.lum
  val weight = plan.weight
  val pr = base.r
  val pg = base.g
  val pb = base.b
  val qr = roundLut(pr)
  val qg = roundLut(pg)
  val qb = roundLut(pb)
  for (j in 0 until plan.pureCount) {
    val o = offsets[j]
    val L = u8(lum[j])
    out[o] = qr[L].toByte()
    out[o + 1] = qg[L].toByte()
    out[o + 2] = qb[L].toByte()
  }
  for (j in plan.pureCount until offsets.size) {
    val o = offsets[j]
    val L = u8(lum[j])
    val w = weight[j].toDouble()
    out[o] = r8(plan.overlayR[j].toDouble() + pr[L].toDouble() * w)
    out[o + 1] = r8(plan.overlayG[j].toDouble() + pg[L].toDouble() * w)
    out[o + 2] = r8(plan.overlayB[j].toDouble() + pb[L].toDouble() * w)
  }
}

/** `C_out = lerp(base, second, a_mask × strength)`。 */
fun runLerp(plan: TintPlan, out: ByteArray, base: ColorLut, second: ColorLut, mask: ByteArray, strength: Double) {
  val offsets = plan.offsets
  val lum = plan.lum
  val weight = plan.weight
  val k = strength / 255
  val pr = base.r
  val pg = base.g
  val pb = base.b
  for (j in 0 until plan.pureCount) {
    val o = offsets[j]
    val L = u8(lum[j])
    val t = u8(mask[j]) * k
    val r0 = pr[L].toDouble()
    val g0 = pg[L].toDouble()
    val b0 = pb[L].toDouble()
    out[o] = r8(r0 + (second.r[L].toDouble() - r0) * t)
    out[o + 1] = r8(g0 + (second.g[L].toDouble() - g0) * t)
    out[o + 2] = r8(b0 + (second.b[L].toDouble() - b0) * t)
  }
  for (j in plan.pureCount until offsets.size) {
    val o = offsets[j]
    val L = u8(lum[j])
    val w = weight[j].toDouble()
    val t = u8(mask[j]) * k
    val r0 = pr[L].toDouble()
    val g0 = pg[L].toDouble()
    val b0 = pb[L].toDouble()
    out[o] = r8(plan.overlayR[j].toDouble() + (r0 + (second.r[L].toDouble() - r0) * t) * w)
    out[o + 1] = r8(plan.overlayG[j].toDouble() + (g0 + (second.g[L].toDouble() - g0) * t) * w)
    out[o + 2] = r8(plan.overlayB[j].toDouble() + (b0 + (second.b[L].toDouble() - b0) * t) * w)
  }
}

/** 三花：`lerp(lerp(C_base_w, C_a, a_mask_a × k), C_b, a_mask_b × k)`。 */
fun runCalico(
  plan: TintPlan,
  out: ByteArray,
  white: ColorLut,
  patchA: ColorLut,
  patchB: ColorLut,
  maskAIn: ByteArray?,
  maskBIn: ByteArray?,
  strength: Double,
) {
  val offsets = plan.offsets
  val lum = plan.lum
  val k = strength / 255
  val maskA = maskAIn
  val maskB = maskBIn
  for (j in offsets.indices) {
    val o = offsets[j]
    val L = u8(lum[j])
    val w = plan.weight[j].toDouble()
    val ta = (if (maskA != null) u8(maskA[j]) else 0) * k
    val tb = (if (maskB != null) u8(maskB[j]) else 0) * k
    val wr = white.r[L].toDouble()
    val wg = white.g[L].toDouble()
    val wb = white.b[L].toDouble()
    val r1 = wr + (patchA.r[L].toDouble() - wr) * ta
    val g1 = wg + (patchA.g[L].toDouble() - wg) * ta
    val b1 = wb + (patchA.b[L].toDouble() - wb) * ta
    out[o] = r8(plan.overlayR[j].toDouble() + (r1 + (patchB.r[L].toDouble() - r1) * tb) * w)
    out[o + 1] = r8(plan.overlayG[j].toDouble() + (g1 + (patchB.g[L].toDouble() - g1) * tb) * w)
    out[o + 2] = r8(plan.overlayB[j].toDouble() + (b1 + (patchB.b[L].toDouble() - b1) * tb) * w)
  }
}

/** [runSteps] 的一步：依 `mask × strength` 朝 [lut] 內插。 */
class TintStep(val lut: ColorLut, val mask: ByteArray, val strength: Double)

/**
 * 依序套用多個遮罩（移植自 TS `runSteps`，側面槽使用）。
 * `t = (mask × strength) / 255` 先乘後除，次序須與 TS 相同。
 */
fun runSteps(plan: TintPlan, out: ByteArray, base: ColorLut, steps: List<TintStep>) {
  val offsets = plan.offsets
  val lum = plan.lum
  for (j in offsets.indices) {
    val o = offsets[j]
    val L = u8(lum[j])
    val w = plan.weight[j].toDouble()
    var r = base.r[L].toDouble()
    var g = base.g[L].toDouble()
    var b = base.b[L].toDouble()
    for (step in steps) {
      val t = (u8(step.mask[j]) * step.strength) / 255
      r += (step.lut.r[L].toDouble() - r) * t
      g += (step.lut.g[L].toDouble() - g) * t
      b += (step.lut.b[L].toDouble() - b) * t
    }
    out[o] = r8(plan.overlayR[j].toDouble() + r * w)
    out[o + 1] = r8(plan.overlayG[j].toDouble() + g * w)
    out[o + 2] = r8(plan.overlayB[j].toDouble() + b * w)
  }
}

/** 非預乘 RGBA 的 SrcOver 疊合，回傳新圖（移植自 TS `alphaOver`）。 */
fun alphaOver(under: RgbaImage, over: RgbaImage): RgbaImage {
  if (under.width != over.width || under.height != over.height) {
    throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "疊合的兩張圖尺寸不一致")
  }
  val data = under.data.copyOf()
  val o = over.data
  var i = 0
  while (i < data.size) {
    val oa = u8(o[i + 3]) / 255.0
    if (oa != 0.0) {
      val ua = (u8(data[i + 3]) / 255.0) * (1 - oa)
      val a = oa + ua
      for (c in 0..2) data[i + c] = r8((u8(o[i + c]) * oa + u8(data[i + c]) * ua) / a)
      data[i + 3] = jsRound(a * 255).toByte()
    }
    i += 4
  }
  return RgbaImage(under.width, under.height, data)
}
