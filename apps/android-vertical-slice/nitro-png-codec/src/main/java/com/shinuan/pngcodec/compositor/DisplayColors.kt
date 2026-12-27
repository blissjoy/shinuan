package com.shinuan.pngcodec.compositor

/**
 * 合成時的顯示色（#391，裁定 M-391-4 方案 B）：深色貓的鼻頭會融入毛色，因此只在上色時提亮；
 * 嘴線與閉眼線同理（裁定 M-395-3、M-395-6）。
 * 移植自 packages/cat-compositor/src/display-colors.ts，兩份須同步。
 */
internal object DisplayColors {
  /** 口鼻處毛色亮度低於此值才啟用。 */
  const val DARK_FACE_LUMA = 90.0

  /** 鼻頭、臉部線條與口鼻處毛色的最小亮度差。 */
  const val DARK_FACE_CONTRAST = 45.0

  private fun luma(r: Double, g: Double, b: Double): Double = 0.2126 * r + 0.7152 * g + 0.0722 * b

  private fun luma(c: Rgb255): Double = luma(c.r.toDouble(), c.g.toDouble(), c.b.toDouble())

  /** 提亮到目標亮度：先等比放大以保留色相，到頂仍不足時再混入白色。 */
  private fun lift(c: Rgb255, target: Double): Rgb255 {
    val max = maxOf(c.r, c.g, c.b)
    val k = if (max == 0) 0.0 else Math.min(target / luma(c), 255.0 / max)
    val r = c.r * k
    val g = c.g * k
    val b = c.b * k
    val y = luma(r, g, b)
    val w = if (y < target) (target - y) / (255 - y) else 0.0
    return Rgb255(jsRound(r + (255 - r) * w), jsRound(g + (255 - g) * w), jsRound(b + (255 - b) * w))
  }

  /**
   * 口鼻處是否以主色為準。[coatPattern] 須為解析後的花色。
   * 雙色燕尾與三花的口鼻是白毛，不啟用；重點色的臉比次色亮，較深的鼻頭已看得清楚，也不啟用（M-391-6）。
   */
  private fun hasFurFace(coatPattern: String): Boolean =
    coatPattern != "bicolor_tuxedo" && coatPattern != "calico" && coatPattern != "colorpoint"

  /** 鼻頭上色用的顏色；不需要提亮時原樣回傳 [nose]。 */
  fun nose(coatPattern: String, primary: Rgb255, nose: Rgb255): Rgb255 {
    if (!hasFurFace(coatPattern)) return nose
    val faceLuma = luma(primary)
    if (faceLuma >= DARK_FACE_LUMA) return nose
    val target = faceLuma + DARK_FACE_CONTRAST
    return if (luma(nose) < target) lift(nose, target) else nose
  }

  /** 線稿中亮度低於此值、且紅色沒有明顯高於綠色的像素才是線條；舌頭與口腔是半透明正紅，亮度也低，不得換色（裁定 M-395-6）。 */
  private const val FACE_LINE_DARK_LUMA = 80
  private const val FACE_LINE_RED_EXCESS = 64

  private const val MOUTH = "mouth"
  private const val EYES = "eyes"

  /**
   * 不套用線條換色的花色（裁定 M-395-6）；要調整哪個花色啟用，只改這裡與 TypeScript 的同名表。
   * 燕尾的嘴落在白口鼻上，本來就清楚；重點色、三花、玳瑁提亮後反而變淡。沒有列出的花色兩種線都依主色判斷。
   */
  private val FACE_LINE_EXCLUDED = mapOf(
    "bicolor_tuxedo" to setOf(MOUTH),
    "colorpoint" to setOf(MOUTH, EYES),
    "calico" to setOf(MOUTH, EYES),
    "tortoiseshell" to setOf(MOUTH, EYES),
  )

  /** 嘴線的顯示色；null 表示不啟用，照用原線稿。[coatPattern] 須為解析後的花色。 */
  fun mouthLine(coatPattern: String, primary: Rgb255): Rgb255? = faceLine(MOUTH, coatPattern, primary)

  /** 閉眼線（含側面）的顯示色；null 表示不啟用。 */
  fun eyeLine(coatPattern: String, primary: Rgb255): Rgb255? = faceLine(EYES, coatPattern, primary)

  /** 9 張舞台線稿槽各自的顯示色；`mouth_expr__*` 為嘴線，其餘為閉眼線。null 表示照用原線稿。 */
  fun slotLine(slot: String, coatPattern: String, primary: Rgb255): Rgb255? =
    faceLine(if (slot.startsWith("mouth_expr__")) MOUTH else EYES, coatPattern, primary)

  private fun faceLine(kind: String, coatPattern: String, primary: Rgb255): Rgb255? {
    if (FACE_LINE_EXCLUDED[coatPattern]?.contains(kind) == true) return null
    val furLuma = luma(primary)
    return if (furLuma < DARK_FACE_LUMA) lift(primary, furLuma + DARK_FACE_CONTRAST) else null
  }

  /** 線稿換色：只換線條像素的 RGB，透明度不變。[color] 為 null 時原樣回傳；換色時另建新圖，不改動素材。 */
  fun recolorFaceLine(line: RgbaImage, color: Rgb255?): RgbaImage {
    if (color == null) return line
    val data = line.data.copyOf()
    fun channel(i: Int): Int = data[i].toInt() and 0xFF
    for (i in data.indices step 4) {
      val r = channel(i)
      val g = channel(i + 1)
      // 亮度用整數比較：浮點加總會讓灰 80 變成 79.99…，誤判為線條。
      if (2126 * r + 7152 * g + 722 * channel(i + 2) >= FACE_LINE_DARK_LUMA * 10000 || r - g >= FACE_LINE_RED_EXCESS) continue
      data[i] = color.r.toByte()
      data[i + 1] = color.g.toByte()
      data[i + 2] = color.b.toByte()
    }
    return RgbaImage(line.width, line.height, data)
  }

  /** 毛色亮度達此值才算淺色；橘、灰、深色不受影響。 */
  private const val LIGHT_FUR_LUMA = 195.0

  /** 頭部素材的目標明度、陰影保留比例與筆觸起點（素材明度 0..255）。 */
  private const val HEAD_TONE = 236
  private const val HEAD_SHADE = 0.4
  private const val HEAD_STROKE = 140

  /** 標準圓頭與圓胖頭的毛底畫得比身體暗，淺色毛看起來像灰頭；其他頭型的明度與身體相近。 */
  fun brightensHead(head: String, r: Double, g: Double, b: Double): Boolean =
    (head == "standard_round" || head == "chubby_round") && luma(r, g, b) >= LIGHT_FUR_LUMA

  /** 頭部素材明度換算：壓淡大片陰影，保留深色筆觸，全程遞增、不產生色階反轉。 */
  fun headTone(l: Int): Int {
    if (l >= HEAD_TONE) return l
    fun shade(v: Int): Double = HEAD_TONE - (HEAD_TONE - v) * HEAD_SHADE
    return Math.floor((if (l >= HEAD_STROKE) shade(l) else l * shade(HEAD_STROKE) / HEAD_STROKE) + 0.5).toInt()
  }
}
