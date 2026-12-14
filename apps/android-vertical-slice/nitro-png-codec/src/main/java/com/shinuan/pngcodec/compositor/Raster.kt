package com.shinuan.pngcodec.compositor

/**
 * 純 JVM 點陣基礎型別（移植自 packages/cat-compositor/src/raster.ts；不依賴 Android API）。
 * 非預乘 Alpha、sRGB、8-bit RGBA；`data.size == width * height * 4`。
 */
class RgbaImage(val width: Int, val height: Int, val data: ByteArray) {
  init {
    require(width > 0 && height > 0 && data.size == width * height * 4) { "不是合法的 RGBA 點陣：${width}x$height len=${data.size}" }
  }
}

data class Rgb255(val r: Int, val g: Int, val b: Int)

private val HEX_PATTERN = Regex("^#([0-9a-fA-F]{6})$")

/** 解析 `#RRGGBB`；格式不符丟出 [CompositorException]（INVALID_INPUT）。 */
fun parseHex(hex: String?, field: String): Rgb255 {
  val m = if (hex == null) null else HEX_PATTERN.find(hex)
  if (m == null) throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "$field 必須為 #RRGGBB 格式，收到 \"$hex\"")
  val v = m.groupValues[1].toInt(16)
  return Rgb255((v shr 16) and 0xff, (v shr 8) and 0xff, v and 0xff)
}

fun createTransparentPixel(): RgbaImage = RgbaImage(1, 1, ByteArray(4))

/** JS `Math.round`（輸入恆為非負）。 */
internal fun jsRound(x: Double): Int = Math.floor(x + 0.5).toInt()

/** Alpha 加權 2x2 盒狀濾波縮半（與 TS `downsampleHalf` 同公式）。 */
fun downsampleHalf(src: RgbaImage): RgbaImage {
  if (src.width % 2 != 0 || src.height % 2 != 0) {
    throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "downsampleHalf 需偶數尺寸，收到 ${src.width}x${src.height}")
  }
  val w = src.width / 2
  val h = src.height / 2
  val out = ByteArray(w * h * 4)
  val s = src.data
  val rowStride = src.width * 4
  for (y in 0 until h) {
    for (x in 0 until w) {
      val p0 = (y * 2) * rowStride + x * 8
      val p1 = p0 + 4
      val p2 = p0 + rowStride
      val p3 = p2 + 4
      val a0 = s[p0 + 3].toInt() and 0xFF
      val a1 = s[p1 + 3].toInt() and 0xFF
      val a2 = s[p2 + 3].toInt() and 0xFF
      val a3 = s[p3 + 3].toInt() and 0xFF
      val sumA = a0 + a1 + a2 + a3
      if (sumA == 0) continue
      val o = (y * w + x) * 4
      for (c in 0..2) {
        val v = ((s[p0 + c].toInt() and 0xFF) * a0 + (s[p1 + c].toInt() and 0xFF) * a1 +
          (s[p2 + c].toInt() and 0xFF) * a2 + (s[p3 + c].toInt() and 0xFF) * a3).toDouble() / sumA
        out[o + c] = jsRound(v).toByte()
      }
      out[o + 3] = jsRound(sumA / 4.0).toByte()
    }
  }
  return RgbaImage(w, h, out)
}

/** 縮至目標解析度（僅支援原尺寸或 2 的冪次縮小）。 */
fun resampleToResolution(src: RgbaImage, resolution: Int): RgbaImage {
  var img = src
  while (img.width > resolution) {
    if (img.width / 2 < resolution) break
    img = downsampleHalf(img)
  }
  if (img.width != resolution || img.height != resolution) {
    throw CompositorException(
      CompositorErrorCodes.INVALID_INPUT,
      "無法將 ${src.width}x${src.height} 母片縮放至 ${resolution}x$resolution（僅支援 2 的冪次縮小）",
    )
  }
  return img
}
