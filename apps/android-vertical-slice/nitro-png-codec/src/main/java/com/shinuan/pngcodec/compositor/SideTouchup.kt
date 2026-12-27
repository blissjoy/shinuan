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

  /**
   * 大簇毛耳與折耳的近側耳根，毛底往外淡出成一圈灰暈；把毛底往內收成順毛邊緣，露出頭部毛色，線稿不動。
   * 只處理斜線以下；不需處理的零件原樣回傳。[key] 為 `零件__變體`。
   */
  fun trimEarRoot(key: String, base: RgbaImage): RgbaImage {
    val folded = key == "side_ear_near__folded_tip"
    if (!folded && key != "side_ear_near__tufted_large") return base
    val x0 = if (folded) 300 else 0
    val top = if (folded) 262 else 285
    val slope = if (folded) 0.61 else 0.0
    val width = base.width
    val unit = width / 1024.0
    val d = MaskEdges.silhouetteDistance(width, base.height, base.data)
    val data = base.data.copyOf()
    for (p in 0 until width * base.height) {
      val a = u8(data[p * 4 + 3])
      if (a == 0) continue
      val x = (p % width + 0.5) / unit
      val y = (p / width + 0.5) / unit
      val zone = minOf(1.0, maxOf(0.0, (y - top - slope * (x - x0)) / 25))
      if (zone == 0.0) continue
      val fray = 10 * MaskEdges.noise((0.8 * x - 0.6 * y + 1024) / 10, (0.6 * x + 0.8 * y) / 90, 0) +
        10 * MaskEdges.noise(x / 45, y / 45, 57)
      val keep = minOf(1.0, maxOf(0.0, (d[p] / 3.0 / unit - 24 - fray) / 20))
      data[p * 4 + 3] = Math.floor(a * (1 - zone * (1 - keep)) + 0.5).toInt().toByte()
    }
    return RgbaImage(width, base.height, data)
  }

  /** 大簇毛耳與折耳的遠側耳左緣是直線切邊；切邊那一段改為軸右側的鏡射並順勢下降，讓耳背沒入頭後方。 */
  fun extendFarEar(variant: String, img: RgbaImage): RgbaImage {
    // 軸取切邊右側、輪廓乾淨處；下降斜度約為該處輪廓斜度的兩倍。
    val folded = variant == "folded_tip"
    if (!folded && variant != "tufted_large") return img
    val fall = if (folded) 0.8 else 0.84
    val width = img.width
    val unit = width / 1024.0
    val axis = Math.floor((if (folded) 548 else 540) * unit).toInt()
    val src = img.data
    val data = src.copyOf()
    for (px in axis - Math.floor(90 * unit).toInt() until axis) {
      val t = axis - px
      val drop = fall * t
      val whole = Math.floor(drop).toInt()
      val part = drop - whole
      for (y in 0 until img.height) {
        val at = (y * width + px) * 4
        // 上下兩列依小數位置混合（預乘 Alpha），斜線才不會成階梯；圖框外視為透明。
        val near = if (y >= whole) ((y - whole) * width + axis + t - 1) * 4 else -1
        val far = if (y > whole) near - width * 4 else -1
        val na = if (near < 0) 0.0 else u8(src[near + 3]) * (1 - part)
        val fa = if (far < 0) 0.0 else u8(src[far + 3]) * part
        val a = na + fa
        for (c in 0..2) {
          val n = if (near < 0) 0 else u8(src[near + c])
          val f = if (far < 0) 0 else u8(src[far + c])
          data[at + c] = if (a == 0.0) 0 else Math.floor((n * na + f * fa) / a + 0.5).toInt().toByte()
        }
        data[at + 3] = Math.floor(a + 0.5).toInt().toByte()
      }
    }
    return RgbaImage(width, img.height, data)
  }

  /**
   * 短腿蓬鬆長尾蹲伏時尾巴低於腳底線：整張尾圖往右 30.8、往上 47.4（1024 座標，其他尺寸按比例四捨五入）。
   * 只有短腿＋蓬鬆長尾需要位移，其他組合原樣回傳；移出圖框的部分捨棄，空出處全透明。
   */
  fun liftShortPlume(body: String, tail: String, img: RgbaImage): RgbaImage {
    if (body != CompositorConstants.SHORT_LEGS_BODY || tail != "fluffy_plume") return img
    val width = img.width
    val unit = width / 1024.0
    val right = Math.round(30.8 * unit).toInt()
    val up = Math.round(47.4 * unit).toInt()
    val data = ByteArray(img.data.size)
    for (y in 0 until img.height - up) {
      val from = (y + up) * width * 4
      img.data.copyInto(data, (y * width + right) * 4, from, from + (width - right) * 4)
    }
    return RgbaImage(width, img.height, data)
  }
}
