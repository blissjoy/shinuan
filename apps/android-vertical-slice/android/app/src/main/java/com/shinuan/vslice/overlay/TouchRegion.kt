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
 * @param level 體型等級（PRD §8.C.6）；變胖時身體的點擊範圍變大。
 */
internal data class OverlayBody(val shapeIndex: Float, val otherDy: Float, val torsoDy: Float, val level: Int = 0) {
  companion object {
    val NORMAL = OverlayBody(0f, 0f, 0f)

    /** 體型只有 0（一般）與 1（短腿）；任一值缺漏、非有限或不合法時整組回一般體型，避免骨架與點擊範圍不一致。 */
    fun of(shapeIndex: Double, otherDy: Double, torsoDy: Double): OverlayBody {
      val valid = (shapeIndex == 0.0 || shapeIndex == 1.0) && listOf(otherDy, torsoDy).all { it.isFinite() && it in -0.5..0.5 }
      return if (valid) OverlayBody(shapeIndex.toFloat(), otherDy.toFloat(), torsoDy.toFloat()) else NORMAL
    }

    /** 體型等級只有 0、1、2；缺漏或不合法時視為 0。 */
    fun levelOf(value: Double): Int = if (value == 1.0 || value == 2.0) value.toInt() else 0
  }
}

private const val CORE_SIT_INDEX = 2f

/** 以整隻姿勢圖顯示的動作：骨架不套用體型位移（sleep、cat_loaf、play、side_sleep；jump_air、belly_roll）。 */
private val POSE_CORE = setOf(3f, 6f, 7f, 14f, 21f, 22f, 23f, 24f, 25f)
private val POSE_LOCAL = setOf(3f, 5f)

private class RegionEllipse(val region: TouchRegion, val cx: Float, val cy: Float, val rx: Float, val ry: Float)

/** 頭不在站姿位置的整隻姿勢；躺姿（core 3、14、21）的頭在左下方；數值與 `touch.ts` 的對照表相同（#382）。 */
private val POSE_REGIONS = mapOf(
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
  // 伸懶腰（22）與三種理毛（23～25）的頭偏左偏低（#431）；背的範圍已含變胖的身體
  22f to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.449f, 0.672f, 0.158f, 0.135f),
    RegionEllipse(TouchRegion.HEAD, 0.345f, 0.53f, 0.045f, 0.07f),
    RegionEllipse(TouchRegion.HEAD, 0.555f, 0.53f, 0.05f, 0.07f),
    RegionEllipse(TouchRegion.TAIL, 0.76f, 0.488f, 0.105f, 0.12f),
    RegionEllipse(TouchRegion.BACK, 0.6f, 0.63f, 0.15f, 0.22f),
    RegionEllipse(TouchRegion.BACK, 0.4f, 0.86f, 0.17f, 0.07f),
  ),
  23f to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.426f, 0.55f, 0.205f, 0.178f),
    RegionEllipse(TouchRegion.HEAD, 0.29f, 0.35f, 0.05f, 0.08f),
    RegionEllipse(TouchRegion.HEAD, 0.565f, 0.34f, 0.05f, 0.08f),
    RegionEllipse(TouchRegion.TAIL, 0.87f, 0.84f, 0.115f, 0.085f),
    RegionEllipse(TouchRegion.BACK, 0.57f, 0.78f, 0.24f, 0.165f),
  ),
  24f to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.433f, 0.57f, 0.213f, 0.185f),
    RegionEllipse(TouchRegion.HEAD, 0.3f, 0.35f, 0.05f, 0.08f),
    RegionEllipse(TouchRegion.HEAD, 0.575f, 0.355f, 0.05f, 0.08f),
    RegionEllipse(TouchRegion.TAIL, 0.83f, 0.835f, 0.115f, 0.085f),
    RegionEllipse(TouchRegion.BACK, 0.555f, 0.765f, 0.215f, 0.175f),
  ),
  25f to listOf(
    RegionEllipse(TouchRegion.HEAD, 0.385f, 0.605f, 0.203f, 0.182f),
    RegionEllipse(TouchRegion.HEAD, 0.21f, 0.44f, 0.05f, 0.07f),
    RegionEllipse(TouchRegion.HEAD, 0.46f, 0.385f, 0.055f, 0.085f),
    RegionEllipse(TouchRegion.TAIL, 0.83f, 0.805f, 0.115f, 0.085f),
    RegionEllipse(TouchRegion.BACK, 0.6f, 0.7f, 0.185f, 0.25f),
    RegionEllipse(TouchRegion.BACK, 0.42f, 0.86f, 0.14f, 0.07f),
  ),
).let { it + (21f to it.getValue(3f)) } // 打盹與睡覺同一個姿勢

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

/** 變胖後多出來的身體，依序為等級 1、等級 2；數值與用途同 `touch.ts` 的 `FAT_BODY`。 */
private val FAT_BODY = mapOf(
  "front" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.5f, 0.614f, 0.32f, 0.267f), RegionEllipse(TouchRegion.BACK, 0.5f, 0.674f, 0.343f, 0.192f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.5f, 0.608f, 0.358f, 0.272f), RegionEllipse(TouchRegion.BACK, 0.5f, 0.666f, 0.368f, 0.178f)),
  ),
  "sit" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.5f, 0.65f, 0.32f, 0.148f), RegionEllipse(TouchRegion.BACK, 0.5f, 0.794f, 0.229f, 0.095f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.5f, 0.671f, 0.341f, 0.22f), RegionEllipse(TouchRegion.BACK, 0.5f, 0.85f, 0.204f, 0.04f)),
  ),
  "sleep" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.57f, 0.747f, 0.183f, 0.164f), RegionEllipse(TouchRegion.BACK, 0.774f, 0.789f, 0.179f, 0.088f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.42f, 0.633f, 0.069f, 0.145f), RegionEllipse(TouchRegion.BACK, 0.548f, 0.7f, 0.197f, 0.147f)),
  ),
  "side_sleep" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.534f, 0.689f, 0.337f, 0.112f), RegionEllipse(TouchRegion.BACK, 0.213f, 0.832f, 0.146f, 0.045f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.554f, 0.707f, 0.247f, 0.146f), RegionEllipse(TouchRegion.BACK, 0.3f, 0.853f, 0.228f, 0.043f)),
  ),
  "loaf" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.69f, 0.833f, 0.061f, 0.062f), RegionEllipse(TouchRegion.BACK, 0.324f, 0.702f, 0.072f, 0.185f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.694f, 0.751f, 0.146f, 0.144f), RegionEllipse(TouchRegion.BACK, 0.347f, 0.673f, 0.112f, 0.226f)),
  ),
  "play" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.686f, 0.749f, 0.06f, 0.141f), RegionEllipse(TouchRegion.BACK, 0.288f, 0.62f, 0.086f, 0.251f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.693f, 0.769f, 0.057f, 0.115f), RegionEllipse(TouchRegion.BACK, 0.282f, 0.598f, 0.091f, 0.286f)),
  ),
  "turn" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.287f, 0.665f, 0.132f, 0.229f), RegionEllipse(TouchRegion.BACK, 0.782f, 0.611f, 0.055f, 0.257f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.272f, 0.74f, 0.118f, 0.16f), RegionEllipse(TouchRegion.BACK, 0.784f, 0.67f, 0.068f, 0.206f)),
  ),
  "side_crouch" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.547f, 0.589f, 0.306f, 0.186f), RegionEllipse(TouchRegion.BACK, 0.707f, 0.598f, 0.087f, 0.104f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.309f, 0.689f, 0.117f, 0.188f), RegionEllipse(TouchRegion.BACK, 0.554f, 0.594f, 0.315f, 0.2f)),
  ),
  "side_stand" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.393f, 0.616f, 0.274f, 0.232f), RegionEllipse(TouchRegion.BACK, 0.489f, 0.609f, 0.366f, 0.216f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.297f, 0.625f, 0.157f, 0.24f), RegionEllipse(TouchRegion.BACK, 0.481f, 0.613f, 0.378f, 0.244f)),
  ),
  "turn_short" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.28f, 0.731f, 0.104f, 0.166f), RegionEllipse(TouchRegion.BACK, 0.777f, 0.706f, 0.06f, 0.162f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.78f, 0.712f, 0.072f, 0.164f), RegionEllipse(TouchRegion.BACK, 0.273f, 0.701f, 0.135f, 0.199f)),
  ),
  "side_crouch_short" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.498f, 0.667f, 0.262f, 0.198f), RegionEllipse(TouchRegion.BACK, 0.764f, 0.587f, 0.095f, 0.147f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.554f, 0.631f, 0.313f, 0.174f), RegionEllipse(TouchRegion.BACK, 0.522f, 0.679f, 0.322f, 0.189f)),
  ),
  "side_stand_short" to listOf(
    listOf(RegionEllipse(TouchRegion.BACK, 0.332f, 0.662f, 0.164f, 0.149f), RegionEllipse(TouchRegion.BACK, 0.406f, 0.623f, 0.228f, 0.155f)),
    listOf(RegionEllipse(TouchRegion.BACK, 0.491f, 0.673f, 0.351f, 0.174f), RegionEllipse(TouchRegion.BACK, 0.411f, 0.569f, 0.198f, 0.109f)),
  ),
)
private val FAT_BY_CORE = mapOf(2f to "sit", 3f to "sleep", 14f to "side_sleep", 21f to "sleep", 6f to "loaf", 7f to "play")
private val FAT_BY_SIDE = mapOf(
  SideGroup.TURN_TO_SIDE to "turn",
  SideGroup.SIDE_CROUCH to "side_crouch",
  SideGroup.SIDE_STAND to "side_stand",
  SideGroup.TURN_TO_FRONT to "turn",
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
  // 原範圍全部落空才比變胖的身體：頭與尾巴的範圍不會被身體蓋掉
  fun fatBack(group: String?, px: Float = x, bodyDy: Float = 0f): TouchRegion? {
    if (body.level == 0 || group == null) return null
    val hit = FAT_BODY.getValue(group)[body.level - 1].any { inside(it.cx, it.cy + bodyDy, it.rx, it.ry, px) }
    return if (hit) TouchRegion.BACK else null
  }
  val side = SIDE_GROUPS[local]
  if (side != null) {
    val short = body.otherDy != 0f
    val px = if (facing == -1) 1f - x else x
    val group = FAT_BY_SIDE.getValue(side) + if (short) "_short" else ""
    return (if (short) SIDE_REGIONS_SHORT else SIDE_REGIONS).getValue(side).firstOrNull { inside(it.cx, it.cy, it.rx, it.ry, px) }?.region
      ?: fatBack(group, px)
  }
  val fatGroup = if (isLocal) (if (isPose) null else "front") else FAT_BY_CORE[core] ?: "front"
  val whole = if (isLocal) null else POSE_REGIONS[core]
  if (whole != null) return whole.firstOrNull { inside(it.cx, it.cy, it.rx, it.ry) }?.region ?: fatBack(FAT_BY_CORE[core])
  return when {
    inside(0.5f, 0.36f + other, 0.29f, 0.24f) -> TouchRegion.HEAD
    inside(0.5f, 0.66f + torso, 0.29f, 0.23f) -> TouchRegion.BACK
    inside(0.83f, 0.68f + tail, 0.12f, 0.2f) -> TouchRegion.TAIL
    else -> fatBack(fatGroup, bodyDy = torso)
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
