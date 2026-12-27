package com.shinuan.pngcodec.compositor

/**
 * 側面零件交界的補修（#395）：素材在頸部與耳根有裁切邊，合成後補滿或收邊；不改素材。
 * 座標皆為 1024 座標。TS 對應檔為 `packages/cat-compositor/src/side-touchup.ts`，兩份須同步。
 */
internal object SideTouchup {
  private fun u8(b: Byte): Int = b.toInt() and 0xFF

  /** 把來源像素墊到目前像素底下（非預乘 RGBA）。 */
  private fun under(data: ByteArray, at: Int, src: ByteArray, from: Int) {
    val oa = u8(data[at + 3]) / 255.0
    val ua = (u8(src[from + 3]) / 255.0) * (1 - oa)
    if (ua == 0.0) return
    val a = oa + ua
    for (c in 0..2) data[at + c] = Math.floor((u8(data[at + c]) * oa + u8(src[from + c]) * ua) / a + 0.5).toInt().toByte()
    data[at + 3] = Math.floor(a * 255 + 0.5).toInt().toByte()
  }

  /** 轉身中間那一格的頸部切邊低於後腦，背線末段沿原斜度往頭的方向接一段；超出的部分由頭蓋住。 */
  fun fillNape(img: RgbaImage): RgbaImage {
    val width = img.width
    val unit = width / 1024.0
    val data = img.data.copyOf()
    val shift = Math.floor(10 * unit).toInt() * width - Math.floor(38 * unit).toInt()
    for (y in Math.floor(405 * unit).toInt() until Math.floor(480 * unit).toInt()) {
      for (x in Math.floor(398 * unit).toInt() until Math.floor(440 * unit).toInt()) {
        val p = y * width + x
        under(data, p * 4, img.data, (p + shift) * 4)
      }
    }
    return RgbaImage(width, img.height, data)
  }
}
