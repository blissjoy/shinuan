package com.shinuan.vslice.overlay

// Keep square artboard coordinates in sync with cat-rive-bridge/src/touch.ts.
internal enum class TouchRegion(val lookX: Float, val lookY: Float, val tilt: Float) {
  HEAD(0f, 0f, 0.5f), BACK(-0.35f, 0.15f, -0.35f), TAIL(0.9f, 0.35f, 0f)
}

/**
 * 體型版面（SHINUAN-FIX-349）。數值由 App 端隨放養設定傳入（來源 `bodyShapeIndexOf`、`BODY_LAYOUT_OFFSETS`），Kotlin 不另存。
 *
 * @param shapeIndex `CatMainVM.bodyShapeIndex`。
 * @param otherDy 頭、尾的點擊範圍下移量（畫布比例）。
 * @param torsoDy 軀幹的點擊範圍下移量（畫布比例）。
 */
internal data class OverlayBody(val shapeIndex: Float, val otherDy: Float, val torsoDy: Float) {
  companion object {
    val NORMAL = OverlayBody(0f, 0f, 0f)

    /** 體型只有 0（一般）與 1（短腿）；任一值缺漏、非有限或不合法時整組回一般體型，避免骨架與點擊範圍不一致。 */
    fun of(shapeIndex: Double, otherDy: Double, torsoDy: Double): OverlayBody {
      val valid = (shapeIndex == 0.0 || shapeIndex == 1.0) && listOf(otherDy, torsoDy).all { it.isFinite() && it in -0.5..0.5 }
      return if (valid) OverlayBody(shapeIndex.toFloat(), otherDy.toFloat(), torsoDy.toFloat()) else NORMAL
    }
  }
}

private const val CORE_SIT_INDEX = 2f

/** 以整隻姿勢圖顯示的動作：骨架不套用體型位移（sleep、cat_loaf、play、side_sleep；jump_air、belly_roll）。 */
private val POSE_CORE = setOf(3f, 6f, 7f, 14f)
private val POSE_LOCAL = setOf(3f, 5f)

/** 側面動作（6～10）的點擊範圍先沿用坐姿（M-292-48）。 */
private val SIT_RANGE_LOCAL = setOf(6f, 7f, 8f, 9f, 10f)

private class RegionEllipse(val region: TouchRegion, val cx: Float, val cy: Float, val rx: Float, val ry: Float)

/** 兩種躺姿（core 3、14）的頭在左下方；數值與 `touch.ts` 的對照表相同（#382）。 */
private val LYING_REGIONS = mapOf(
  3f to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.338f, 0.578f, 0.268f, 0.232f),
    RegionEllipse(TouchRegion.HEAD, 0.1f, 0.44f, 0.055f, 0.075f),
    RegionEllipse(TouchRegion.HEAD, 0.455f, 0.34f, 0.065f, 0.075f),
    RegionEllipse(TouchRegion.BACK, 0.5f, 0.77f, 0.3f, 0.18f),
    RegionEllipse(TouchRegion.TAIL, 0.85f, 0.79f, 0.125f, 0.14f),
  ),
  14f to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.35f, 0.71f, 0.195f, 0.23f),
    RegionEllipse(TouchRegion.HEAD, 0.225f, 0.53f, 0.055f, 0.07f),
    RegionEllipse(TouchRegion.HEAD, 0.14f, 0.8f, 0.055f, 0.055f),
    RegionEllipse(TouchRegion.BACK, 0.66f, 0.755f, 0.25f, 0.17f),
    RegionEllipse(TouchRegion.TAIL, 0.9f, 0.775f, 0.11f, 0.135f),
  ),
)

/** 規則與 `cat-rive-bridge/src/touch.ts` 相同，以 `tests/fixtures/behavior-layer/touch-body/` 對照。 */
internal fun touchRegion(
  x: Float,
  y: Float,
  body: OverlayBody = OverlayBody.NORMAL,
  core: Float = 0f,
  local: Float = 0f,
): TouchRegion? {
  val asSit = local in SIT_RANGE_LOCAL
  val isLocal = !asSit && local != 0f
  val effectiveCore = if (asSit) CORE_SIT_INDEX else core
  val isPose = if (isLocal) local in POSE_LOCAL else effectiveCore in POSE_CORE
  val other = if (isPose) 0f else body.otherDy
  val torso = if (isPose) 0f else body.torsoDy
  val tail = if (!isLocal && effectiveCore == CORE_SIT_INDEX) torso else other
  fun inside(cx: Float, cy: Float, rx: Float, ry: Float): Boolean {
    val dx = (x - cx) / rx
    val dy = (y - cy) / ry
    return dx * dx + dy * dy <= 1f
  }
  val lying = if (isLocal) null else LYING_REGIONS[core]
  if (lying != null) return lying.firstOrNull { inside(it.cx, it.cy, it.rx, it.ry) }?.region
  return when {
    inside(0.5f, 0.36f + other, 0.29f, 0.24f) -> TouchRegion.HEAD
    inside(0.5f, 0.66f + torso, 0.29f, 0.23f) -> TouchRegion.BACK
    inside(0.83f, 0.68f + tail, 0.12f, 0.2f) -> TouchRegion.TAIL
    else -> null
  }
}

/** A cancelled stream stays inert until a fresh DOWN, even if one finger remains. */
internal class OverlayGesture(private val slop: Float) {
  enum class Result { NONE, START, MOVE, END, TAP, CANCEL, CANCEL_DRAG }
  private var active: Int? = null
  private var dragging = false

  /** 手勢進行中（含尚未成為拖曳的長按）；放手、取消或第二根手指後為 false，直到下一次按下。 */
  val pressed: Boolean get() = active != null

  fun down(id: Int) {
    active = id
    dragging = false
  }

  fun cancel(): Result {
    if (active == null) return Result.NONE
    active = null
    return if (dragging) Result.CANCEL_DRAG else Result.CANCEL
  }

  fun update(id: Int, dx: Float, dy: Float, up: Boolean): Result {
    if (id != active) return cancel()
    val moved = dx * dx + dy * dy > slop * slop
    if (up) {
      active = null
      return when {
        dragging -> Result.END
        moved -> Result.CANCEL
        else -> Result.TAP
      }
    }
    if (dragging) return Result.MOVE
    if (!moved) return Result.NONE
    dragging = true
    return Result.START
  }
}
