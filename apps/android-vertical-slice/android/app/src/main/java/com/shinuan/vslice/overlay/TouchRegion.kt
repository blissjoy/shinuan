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

private enum class SideGroup { TURN_TO_SIDE, SIDE_CROUCH, SIDE_STAND, TURN_TO_FRONT }

private val SIDE_GROUPS = mapOf(
  6f to SideGroup.TURN_TO_SIDE,
  7f to SideGroup.SIDE_CROUCH,
  8f to SideGroup.SIDE_STAND,
  9f to SideGroup.SIDE_STAND,
  10f to SideGroup.TURN_TO_FRONT,
)

/** 側面動作（6～10）的範圍，只存朝右（尾巴在左），依序取第一個命中者；數值與 `touch.ts` 相同（#292）。 */
private val SIDE_REGIONS = mapOf(
  SideGroup.TURN_TO_SIDE to listOf(
    RegionEllipse(TouchRegion.BACK, 0.385f, 0.455f, 0.13f, 0.13f),
    RegionEllipse(TouchRegion.HEAD, 0.548f, 0.34f, 0.25f, 0.205f),
    RegionEllipse(TouchRegion.HEAD, 0.72f, 0.36f, 0.195f, 0.23f),
    RegionEllipse(TouchRegion.HEAD, 0.37f, 0.17f, 0.05f, 0.09f),
    RegionEllipse(TouchRegion.TAIL, 0.13f, 0.29f, 0.125f, 0.17f),
    RegionEllipse(TouchRegion.TAIL, 0.105f, 0.735f, 0.105f, 0.1f),
    RegionEllipse(TouchRegion.BACK, 0.45f, 0.65f, 0.3f, 0.25f),
    RegionEllipse(TouchRegion.BACK, 0.68f, 0.71f, 0.13f, 0.18f),
    RegionEllipse(TouchRegion.TAIL, 0.19f, 0.44f, 0.06f, 0.1f),
  ),
  SideGroup.SIDE_CROUCH to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.71f, 0.4f, 0.2f, 0.19f),
    RegionEllipse(TouchRegion.TAIL, 0.13f, 0.735f, 0.13f, 0.11f),
    RegionEllipse(TouchRegion.BACK, 0.49f, 0.67f, 0.285f, 0.235f),
    RegionEllipse(TouchRegion.BACK, 0.7f, 0.69f, 0.13f, 0.2f),
  ),
  SideGroup.SIDE_STAND to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.71f, 0.38f, 0.2f, 0.215f),
    RegionEllipse(TouchRegion.TAIL, 0.14f, 0.3f, 0.12f, 0.2f),
    RegionEllipse(TouchRegion.BACK, 0.49f, 0.62f, 0.33f, 0.21f),
    RegionEllipse(TouchRegion.BACK, 0.48f, 0.82f, 0.31f, 0.09f),
  ),
  SideGroup.TURN_TO_FRONT to listOf(
    RegionEllipse(TouchRegion.BACK, 0.385f, 0.455f, 0.13f, 0.13f),
    RegionEllipse(TouchRegion.HEAD, 0.545f, 0.335f, 0.25f, 0.215f),
    RegionEllipse(TouchRegion.HEAD, 0.7f, 0.35f, 0.21f, 0.25f),
    RegionEllipse(TouchRegion.HEAD, 0.37f, 0.18f, 0.05f, 0.09f),
    RegionEllipse(TouchRegion.TAIL, 0.13f, 0.29f, 0.125f, 0.17f),
    RegionEllipse(TouchRegion.TAIL, 0.105f, 0.73f, 0.105f, 0.1f),
    RegionEllipse(TouchRegion.BACK, 0.45f, 0.65f, 0.3f, 0.25f),
    RegionEllipse(TouchRegion.BACK, 0.68f, 0.71f, 0.13f, 0.18f),
    RegionEllipse(TouchRegion.TAIL, 0.19f, 0.44f, 0.06f, 0.1f),
  ),
)

/** 短腿：上身較低，腳的位置不變。 */
private val SIDE_REGIONS_SHORT = mapOf(
  SideGroup.TURN_TO_SIDE to listOf(
    RegionEllipse(TouchRegion.BACK, 0.385f, 0.53f, 0.13f, 0.13f),
    RegionEllipse(TouchRegion.HEAD, 0.548f, 0.415f, 0.25f, 0.205f),
    RegionEllipse(TouchRegion.HEAD, 0.72f, 0.415f, 0.195f, 0.22f),
    RegionEllipse(TouchRegion.HEAD, 0.37f, 0.25f, 0.05f, 0.085f),
    RegionEllipse(TouchRegion.TAIL, 0.13f, 0.355f, 0.125f, 0.175f),
    RegionEllipse(TouchRegion.TAIL, 0.105f, 0.754f, 0.105f, 0.088f),
    RegionEllipse(TouchRegion.BACK, 0.45f, 0.68f, 0.3f, 0.219f),
    RegionEllipse(TouchRegion.BACK, 0.68f, 0.732f, 0.13f, 0.158f),
    RegionEllipse(TouchRegion.TAIL, 0.19f, 0.496f, 0.06f, 0.088f),
  ),
  SideGroup.SIDE_CROUCH to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.71f, 0.461f, 0.2f, 0.166f),
    RegionEllipse(TouchRegion.TAIL, 0.13f, 0.754f, 0.13f, 0.096f),
    RegionEllipse(TouchRegion.BACK, 0.49f, 0.698f, 0.285f, 0.206f),
    RegionEllipse(TouchRegion.BACK, 0.7f, 0.715f, 0.13f, 0.175f),
  ),
  SideGroup.SIDE_STAND to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.71f, 0.453f, 0.2f, 0.215f),
    RegionEllipse(TouchRegion.TAIL, 0.14f, 0.373f, 0.12f, 0.2f),
    RegionEllipse(TouchRegion.BACK, 0.49f, 0.693f, 0.33f, 0.21f),
    RegionEllipse(TouchRegion.BACK, 0.48f, 0.82f, 0.31f, 0.09f),
  ),
  SideGroup.TURN_TO_FRONT to listOf(
    RegionEllipse(TouchRegion.BACK, 0.385f, 0.53f, 0.13f, 0.13f),
    RegionEllipse(TouchRegion.HEAD, 0.545f, 0.41f, 0.25f, 0.205f),
    RegionEllipse(TouchRegion.HEAD, 0.7f, 0.41f, 0.21f, 0.22f),
    RegionEllipse(TouchRegion.HEAD, 0.37f, 0.25f, 0.05f, 0.085f),
    RegionEllipse(TouchRegion.TAIL, 0.13f, 0.355f, 0.125f, 0.175f),
    RegionEllipse(TouchRegion.TAIL, 0.105f, 0.75f, 0.105f, 0.088f),
    RegionEllipse(TouchRegion.BACK, 0.45f, 0.68f, 0.3f, 0.219f),
    RegionEllipse(TouchRegion.BACK, 0.68f, 0.732f, 0.13f, 0.158f),
    RegionEllipse(TouchRegion.TAIL, 0.19f, 0.496f, 0.06f, 0.088f),
  ),
)

/**
 * 規則與 `cat-rive-bridge/src/touch.ts` 相同，以 `tests/fixtures/behavior-layer/touch-body/` 對照。
 *
 * @param facing 側面動作（6～10）的朝向，1 朝右、-1 朝左；其他動作不使用。
 */
internal fun touchRegion(
  x: Float,
  y: Float,
  body: OverlayBody = OverlayBody.NORMAL,
  core: Float = 0f,
  local: Float = 0f,
  facing: Int = 1,
): TouchRegion? {
  val isLocal = local != 0f
  val isPose = if (isLocal) local in POSE_LOCAL else core in POSE_CORE
  val other = if (isPose) 0f else body.otherDy
  val torso = if (isPose) 0f else body.torsoDy
  val tail = if (!isLocal && core == CORE_SIT_INDEX) torso else other
  fun inside(cx: Float, cy: Float, rx: Float, ry: Float, px: Float = x): Boolean {
    val dx = (px - cx) / rx
    val dy = (y - cy) / ry
    return dx * dx + dy * dy <= 1f
  }
  val side = SIDE_GROUPS[local]
  if (side != null) {
    val table = if (body.otherDy == 0f) SIDE_REGIONS else SIDE_REGIONS_SHORT
    val px = if (facing == -1) 1f - x else x
    return table.getValue(side).firstOrNull { inside(it.cx, it.cy, it.rx, it.ry, px) }?.region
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
