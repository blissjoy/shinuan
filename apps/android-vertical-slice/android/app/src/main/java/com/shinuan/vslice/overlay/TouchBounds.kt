package com.shinuan.vslice.overlay

/** 貓身邊界框，單位為 1024×1024 畫布的格；[right]、[bottom] 不含在內。 */
internal data class CatBounds(val left: Int, val top: Int, val right: Int, val bottom: Int)

/** 視窗內可觸控的矩形（px）。 */
internal data class TouchArea(val left: Int, val top: Int, val right: Int, val bottom: Int)

private class PoseBounds(val normal: CatBounds, val short: CatBounds)

private const val CANVAS = 1024
private const val TAIL_DROOPED = 5f

/** 沒有專屬畫面的動作編號，畫面與站立相同。 */
private val STAND_CORES = setOf(8f, 9f, 10f, 11f, 12f, 13f, 15f, 16f, 17f, 18f, 19f, 20f)
private val MIRRORED_LOCALS = setOf(6f, 7f, 8f, 9f, 10f)

/*
 * 外框由實際畫面量得：以 `shinuan_cat_core.riv` 與合成的貓圖播放各姿勢，把轉頭、視線、歪頭與動作全程疊起來，取不透明度 64 以上的範圍，
 * 再對四種頭型、四種耳型、各體型與尾型取聯集。前者為一般體型，後者為短腿；下緣不含垂尾。更換素材或 `.riv` 後須重新量測。
 */

/** `coreAnimIndex` 對應的外框。 */
private val CORE_BOUNDS = mapOf(
  0f to PoseBounds(CatBounds(190, 0, 1024, 952), CatBounds(210, 84, 1024, 960)), // 站立
  1f to PoseBounds(CatBounds(190, 0, 1024, 902), CatBounds(178, 68, 1024, 956)), // 走路
  2f to PoseBounds(CatBounds(182, 118, 1024, 930), CatBounds(210, 214, 1024, 944)), // 坐下
  3f to PoseBounds(CatBounds(0, 178, 1024, 950), CatBounds(0, 178, 1024, 926)), // 睡覺
  4f to PoseBounds(CatBounds(190, 6, 1024, 912), CatBounds(212, 100, 1024, 956)), // 吃飯
  5f to PoseBounds(CatBounds(190, 22, 1024, 916), CatBounds(200, 116, 1024, 958)), // 被摸
  6f to PoseBounds(CatBounds(44, 176, 1024, 950), CatBounds(44, 176, 1024, 956)), // 貓吐司
  7f to PoseBounds(CatBounds(72, 208, 950, 950), CatBounds(72, 208, 950, 926)), // 玩耍
  14f to PoseBounds(CatBounds(6, 390, 1024, 976), CatBounds(6, 390, 1024, 976)), // 側躺
)

/** `localMotionIndex` 對應的外框（非 0 時蓋過上表）；側面動作 6～10 只存朝右。 */
private val LOCAL_BOUNDS = mapOf(
  1f to PoseBounds(CatBounds(160, 0, 1024, 920), CatBounds(146, 48, 1024, 960)), // 追逐
  2f to PoseBounds(CatBounds(150, 142, 1024, 910), CatBounds(206, 236, 1024, 956)), // 起跳前壓低
  3f to PoseBounds(CatBounds(46, 36, 992, 986), CatBounds(46, 36, 992, 986)), // 空中（左右跳聯集）
  4f to PoseBounds(CatBounds(0, 12, 1024, 914), CatBounds(0, 108, 1024, 1006)), // 落地壓低（含接續前一格空中姿勢的淡出）
  5f to PoseBounds(CatBounds(0, 58, 986, 930), CatBounds(0, 58, 986, 968)), // 翻肚
  6f to PoseBounds(CatBounds(16, 8, 962, 920), CatBounds(12, 82, 964, 920)), // 轉向側面
  7f to PoseBounds(CatBounds(30, 110, 962, 924), CatBounds(24, 178, 966, 920)), // 側面蹲
  8f to PoseBounds(CatBounds(40, 100, 958, 914), CatBounds(50, 176, 958, 914)), // 側面站
  9f to PoseBounds(CatBounds(34, 106, 958, 914), CatBounds(42, 182, 958, 914)), // 側面走
  10f to PoseBounds(CatBounds(16, 10, 962, 920), CatBounds(12, 84, 960, 920)), // 轉回正面
)

/**
 * 目前姿勢的貓身邊界框；沒有量測資料的編號回 null，由呼叫端維持整個視窗可觸控。參數意義與 [touchRegion] 相同。
 *
 * @param tailState 目前 `tailStateIndex`；垂尾會伸到畫布底部。
 */
internal fun catBounds(
  body: OverlayBody,
  core: Float = 0f,
  local: Float = 0f,
  facing: Int = 1,
  tailState: Float = 0f,
): CatBounds? {
  val pose = (if (local != 0f) LOCAL_BOUNDS[local] else CORE_BOUNDS[if (core in STAND_CORES) 0f else core]) ?: return null
  val b = if (body.shapeIndex == 0f) pose.normal else pose.short
  if (local in MIRRORED_LOCALS) return if (facing == -1) b.copy(left = CANVAS - b.right, right = CANVAS - b.left) else b
  return if (tailState == TAIL_DROOPED) b.copy(bottom = CANVAS) else b
}

/** 換算為邊長 [sizePx] 的視窗座標：向外取整，且不超出視窗。 */
internal fun touchArea(b: CatBounds, sizePx: Int): TouchArea {
  fun low(v: Int) = Math.floorDiv(v * sizePx, CANVAS).coerceIn(0, sizePx)
  fun high(v: Int) = -Math.floorDiv(-v * sizePx, CANVAS)
  return TouchArea(low(b.left), low(b.top), high(b.right).coerceIn(0, sizePx), high(b.bottom).coerceIn(0, sizePx))
}
