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
   * 重點色的口鼻取次色；雙色燕尾與三花的口鼻是白毛，不啟用。
   */
  fun nose(coatPattern: String, primary: Rgb255, secondary: Rgb255?, nose: Rgb255): Rgb255 {
    val face = when (coatPattern) {
      "bicolor_tuxedo", "calico" -> return nose
      "colorpoint" -> secondary ?: primary
      else -> primary
    }
    val faceLuma = luma(face)
    if (faceLuma >= DARK_FACE_LUMA) return nose
    val target = faceLuma + DARK_FACE_CONTRAST
    return if (luma(nose) < target) lift(nose, target) else nose
  }
}
