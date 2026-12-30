package com.shinuan.vslice.overlay

/*
 * 貓視窗的大小與位置（#264）。Android 12 起，點擊只要落在不透明的懸浮窗外框內就到不了底下的 App，所以視窗只包住目前姿勢的貓身。
 *
 * 引擎、拖曳邊界與點擊部位一律使用「邏輯正方形」（邊長 sizePx，等於整張 1024 畫布）；換算成實際視窗只在 [CatWindow]。
 * 泡泡等日後畫在貓視窗內的內容也必須納入量測，否則會被裁掉；`overlay-cat-window.test.ts` 會檢查。
 */

/** 貓身範圍，單位為 1024×1024 畫布；[right]、[bottom] 不含在內。 */
internal data class CatBounds(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  fun union(o: CatBounds) = CatBounds(minOf(left, o.left), minOf(top, o.top), maxOf(right, o.right), maxOf(bottom, o.bottom))
}

/** 矩形（px）；視窗範圍以邏輯正方形的左上角為原點。 */
internal data class CatArea(val left: Int, val top: Int, val right: Int, val bottom: Int) {
  val width: Int get() = right - left
  val height: Int get() = bottom - top
  /** 視窗只露出此範圍時，完整貓圖在視窗內的位移 px：與視窗左上角的移動相反，貓才會留在原位。 */
  val imageX: Float get() = -left.toFloat()
  val imageY: Float get() = -top.toFloat()
  fun union(o: CatArea) = CatArea(minOf(left, o.left), minOf(top, o.top), maxOf(right, o.right), maxOf(bottom, o.bottom))
}

private const val CANVAS = 1024
private const val TAIL_DROOPED = 5f

/** 沒有專屬畫面的動作編號，畫面與站立相同。 */
private val STAND_CORES = setOf(8f, 9f, 10f, 11f, 12f, 13f, 15f, 16f, 17f, 18f, 19f, 20f)
private val MEASURED_CORES = setOf(0f, 1f, 2f, 3f, 4f, 5f, 6f, 7f, 14f)
private val JUMP_LOCALS = listOf(2, 3, 4)
private val SIDE_LOCALS = listOf(6, 7, 8, 9, 10)

private val TABLE: Map<String, Map<String, CatBounds>> by lazy {
  CAT_BOUNDS_DATA.mapValues { (_, poses) ->
    poses.split(';').associate { p ->
      val f = p.split(' ')
      f[0] to CatBounds(f[1].toInt(), f[2].toInt(), f[3].toInt(), f[4].toInt())
    }
  }
}

/** 決定貓身範圍的外觀（`appearance` 的體型、頭型、尾型）；[fat] 為體型等級 1、2，身體圖加寬。 */
internal data class CatLook(val body: String = "", val head: String = "", val tail: String = "", val fat: Boolean = false)

/** 一隻貓在各姿勢的範圍。外觀缺漏或沒有量測資料時，取同骨架全部款式的聯集，寧可大也不裁到貓。 */
internal class CatOutline(look: CatLook = CatLook(), body: OverlayBody = OverlayBody.NORMAL) {
  private data class Pose(val core: Float, val local: Float, val facing: Int, val drooped: Boolean)

  private val parts: List<Map<String, CatBounds>> = listOf("body" to look.body, "head" to look.head, "tail" to look.tail).flatMap { (kind, name) ->
    val shape = "${body.shapeIndex.toInt()}${if (look.fat && kind == "body") "/fat" else ""}"
    TABLE["$kind/$name/$shape"]?.let { listOf(it) }
      ?: TABLE.filterKeys { it.startsWith("$kind/") && it.endsWith("/$shape") }.values.toList()
  }
  private val cache = HashMap<Pose, CatBounds?>()

  /**
   * 目前姿勢的貓身範圍；沒有量測資料的編號回 null（使用整個正方形）。連續動作（起跳到落地、側走）取整段的聯集，途中不改大小。
   *
   * @param facing 側面動作的朝向，1 朝右、-1 朝左；其他動作不使用。
   * @param tailState 目前 `tailStateIndex`；垂尾會伸到畫布底部。
   */
  fun bounds(core: Float = 0f, local: Float = 0f, facing: Int = 1, tailState: Float = 0f): CatBounds? {
    val pose = Pose(core, local, facing, tailState == TAIL_DROOPED)
    return cache[pose] ?: measure(pose).also { cache[pose] = it }
  }

  private fun measure(pose: Pose): CatBounds? {
    val local = pose.local.toInt()
    val keys = when {
      pose.local != local.toFloat() -> return null
      local in JUMP_LOCALS -> JUMP_LOCALS.map { "l$it" }
      local in SIDE_LOCALS -> SIDE_LOCALS.map { "l$it${if (pose.facing == -1) "L" else "R"}" }
      local != 0 -> listOf("l$local")
      pose.core in STAND_CORES -> listOf("c0")
      pose.core in MEASURED_CORES -> listOf("c${pose.core.toInt()}")
      else -> return null
    }
    return parts.flatMap { part -> keys.mapNotNull { (if (pose.drooped) part["${it}d"] else null) ?: part[it] } }
      .reduceOrNull(CatBounds::union)
  }
}

/** 換算為邊長 [sizePx] 的正方形座標：向外取整，四周外留 [marginPx]，且不超出正方形。 */
internal fun catArea(b: CatBounds, sizePx: Int, marginPx: Int): CatArea {
  fun low(v: Int) = (Math.floorDiv(v * sizePx, CANVAS) - marginPx).coerceIn(0, sizePx)
  fun high(v: Int) = (marginPx - Math.floorDiv(-v * sizePx, CANVAS)).coerceIn(0, sizePx)
  return CatArea(low(b.left), low(b.top), high(b.right), high(b.bottom))
}

/**
 * 邏輯正方形與實際視窗的換算。[x]、[y] 為正方形左上角的螢幕位置；[area] 改變時只有視窗的外框移動，貓在螢幕上的位置不變。
 */
internal class CatWindow(val sizePx: Int, x: Int, y: Int) {
  private val whole = CatArea(0, 0, sizePx, sizePx)

  var x = x
    private set
  var y = y
    private set
  var area = whole
    private set
  private var target = whole
  private var shrinkAt = 0L

  /** 實際視窗的左上角 px。 */
  val left: Int get() = x + area.left
  val top: Int get() = y + area.top

  /** 移動正方形，夾持在螢幕範圍內。 */
  fun moveTo(toX: Int, toY: Int, minX: Int, minY: Int, maxRight: Int, maxBottom: Int) {
    x = toX.coerceIn(minX, maxOf(minX, maxRight - sizePx))
    y = toY.coerceIn(minY, maxOf(minY, maxBottom - sizePx))
  }

  /** 視窗改為包住 [wanted]（null 為整個正方形）；放大立即生效，縮小等前一姿勢淡出後才生效。回傳 [area] 是否改變。 */
  fun fit(wanted: CatArea?, nowMs: Long): Boolean {
    val next = wanted ?: whole
    if (next != target) {
      target = next
      shrinkAt = nowMs + SHRINK_DELAY_MS
    }
    val fitted = if (nowMs >= shrinkAt) next else area.union(next)
    if (fitted == area) return false
    area = fitted
    return true
  }

  /** 視窗內的點擊座標 px → 畫布比例。 */
  fun tapX(viewX: Float): Float = (viewX + area.left) / sizePx
  fun tapY(viewY: Float): Float = (viewY + area.top) / sizePx

  companion object {
    /** 大於 `.riv` 最長的狀態轉換時間（250 ms）。 */
    const val SHRINK_DELAY_MS = 400L
  }
}
