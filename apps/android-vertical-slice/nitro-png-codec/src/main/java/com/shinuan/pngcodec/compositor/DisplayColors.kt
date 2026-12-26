package com.shinuan.pngcodec.compositor

/**
 * 合成時的顯示色（#391，裁定 M-391-4 方案 B）：深色貓的鼻頭會融入毛色，因此只在上色時提亮。
 * 移植自 packages/cat-compositor/src/display-colors.ts，兩份須同步。
 */
internal object DisplayColors {
  /** 口鼻處毛色亮度低於此值才啟用。 */
  const val DARK_FACE_LUMA = 90.0

  /** 鼻頭與口鼻處毛色的最小亮度差。 */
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
   * 鼻頭上色用的顏色；不需要提亮時原樣回傳 [nose]。[coatPattern] 須為解析後的花色。
   * 雙色燕尾與三花的口鼻是白毛，不啟用；重點色的臉比次色亮，較深的鼻頭已看得清楚，也不啟用（M-391-6）。
   */
  fun nose(coatPattern: String, primary: Rgb255, nose: Rgb255): Rgb255 {
    if (coatPattern == "bicolor_tuxedo" || coatPattern == "calico" || coatPattern == "colorpoint") return nose
    val faceLuma = luma(primary)
    if (faceLuma >= DARK_FACE_LUMA) return nose
    val target = faceLuma + DARK_FACE_CONTRAST
    return if (luma(nose) < target) lift(nose, target) else nose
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
