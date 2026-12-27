package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.SideFrame
import com.shinuan.vslice.overlay.motion.SideStage
import kotlin.math.max
import kotlin.math.min

// L3 側走播放規則（#292 B4），與 `packages/cat-rive-bridge/src/side-walk.ts` 同規則，
// 以 `tests/fixtures/behavior-layer/l3/side-walk.json`、`side-hop.json` 對照。

/**
 * 側走期間要寫入舞台的值；此時 `coreAnimIndex` 一律寫 0（M-292-55）。
 *
 * @param localMotionIndex 0、2、6～10；0 只出現在轉身途中取消：L2 仍在轉回，畫面已是正面。
 * @param turnDir -1、0、1；播 6 之前要先寫入。
 * @param lift 外加高度，以貓圖邊長為 1，向上為正；不含 `.riv` 內的小跳與腳底補償。
 */
internal data class SideWalkView(val localMotionIndex: Int, val turnDir: Int, val sideWalkSpeed: Double, val lift: Double)

private const val ARTBOARD_SIZE = 1024.0

private const val LOCAL_NONE = 0
private const val LOCAL_JUMP_PREP = 2
private const val LOCAL_TURN_TO_SIDE = 6
private const val LOCAL_SIDE_CROUCH = 7
private const val LOCAL_SIDE_STAND = 8
private const val LOCAL_SIDE_WALK = 9
private const val LOCAL_TURN_TO_FRONT = 10

/** `.riv` 內的小跳高度（毫秒 to 1024 畫布高度，向上為正）；影格之間線性內插。 */
internal val SIDE_HOP_CURVES: Map<Int, List<Pair<Double, Double>>> = mapOf(
  6 to listOf(
    0.0 to 0.0, 16.67 to 0.0, 33.33 to 0.0, 50.0 to 0.0, 66.67 to 0.0, 83.33 to 0.0, 100.0 to 0.0,
    116.67 to 2.204, 133.33 to 8.296, 150.0 to 17.5, 166.67 to 29.037, 183.33 to 42.13, 200.0 to 56.0, 216.67 to 69.87,
    233.33 to 82.963, 250.0 to 94.5, 266.67 to 103.704, 283.33 to 109.796, 300.0 to 112.0, 316.67 to 109.714, 333.33 to 102.857,
    350.0 to 91.429, 366.67 to 75.429, 383.33 to 54.857, 400.0 to 29.714, 416.67 to 0.0, 433.33 to 0.0, 450.0 to 0.0,
  ),
  10 to listOf(
    0.0 to 0.0, 16.67 to 0.0, 33.33 to 0.0, 50.0 to 0.0, 66.67 to 29.714, 83.33 to 54.857, 100.0 to 75.429,
    116.67 to 91.429, 133.33 to 102.857, 150.0 to 109.714, 166.67 to 112.0, 183.33 to 109.391, 200.0 to 102.239, 216.67 to 91.552,
    233.33 to 78.341, 250.0 to 63.615, 266.67 to 48.385, 283.33 to 33.659, 300.0 to 20.448, 316.67 to 9.761, 333.33 to 2.609,
    350.0 to 0.0, 366.67 to 0.0, 383.33 to 0.0, 400.0 to 0.0, 416.67 to 0.0, 433.33 to 0.0, 450.0 to 0.0,
  ),
)

/** `.riv` 小跳最高值，與總跳高 330 的差由播放端補上（M-292-49）。 */
private const val RIV_HOP_MAX = 112.0
private const val TOTAL_HOP_MAX = 330.0

/** 外加高度最高值，以貓圖邊長為 1；一般與短腿體型相同（M-292-56）。 */
internal const val SIDE_LIFT_MAX = (TOTAL_HOP_MAX - RIV_HOP_MAX) / ARTBOARD_SIZE

/** 中途取消時放下的時間（M-292-54）。 */
internal const val SIDE_LIFT_RELEASE_MS = 150.0

/** 只在離地時加高，其餘時段會出現灰塵。 */
private val LIFT_WINDOW_MS = mapOf(LOCAL_TURN_TO_SIDE to 100.0..450.0, LOCAL_TURN_TO_FRONT to 50.0..333.0)

/** 走路循環以原速播放時每秒前進的距離（1024 畫布）。 */
private const val STRIDE_PER_SEC = 456.0
private const val ORIGINAL_SPEED = 1.0

/** 腳不滑動的播放速度。負數為 0；不是有限數字時用原速（M-292-47）。 */
internal fun sideWalkSpeedOf(speedCatsPerSec: Double, widthRatio: Double): Double {
  val speed = speedCatsPerSec * widthRatio * ARTBOARD_SIZE / STRIDE_PER_SEC
  return if (speed.isFinite()) max(0.0, speed) else ORIGINAL_SPEED
}

/** 動作 6、10 在該時間的外加高度；空間不足時整條曲線等比例縮小。其他動作為 0。 */
internal fun sideHopLift(localMotionIndex: Int, elapsedMs: Double, maxLift: Double = SIDE_LIFT_MAX): Double {
  val window = LIFT_WINDOW_MS[localMotionIndex] ?: return 0.0
  if (elapsedMs !in window || !(maxLift > 0.0)) return 0.0
  val curve = SIDE_HOP_CURVES.getValue(localMotionIndex)
  val i = curve.indexOfFirst { it.first >= elapsedMs }
  val (t1, h1) = curve[i]
  val (t0, h0) = curve[i - 1]
  val height = h0 + (h1 - h0) * (elapsedMs - t0) / (t1 - t0)
  return height / RIV_HOP_MAX * min(maxLift, SIDE_LIFT_MAX)
}

private fun motionOf(stage: SideStage): Int = when (stage) {
  SideStage.RISE -> LOCAL_JUMP_PREP
  SideStage.TURN -> LOCAL_TURN_TO_SIDE
  SideStage.CROUCH -> LOCAL_SIDE_CROUCH
  SideStage.SETTLE -> LOCAL_SIDE_STAND
  SideStage.STRIDE -> LOCAL_SIDE_WALK
  SideStage.RETURN -> LOCAL_TURN_TO_FRONT
}

/**
 * 每次推進 L2 後呼叫一次 [update]。
 *
 * 會記住上一階段：`TURN` 直接接 `RETURN` 代表轉身途中取消，這段 `RETURN` 維持正面（M-292-46）。
 */
internal class SideWalkPlayback {
  private class Release(val from: Double) {
    var ms = 0.0
  }

  private var stage: SideStage? = null
  private var turnCancelled = false

  /** 放下的起始高度與已過時間；null 代表不在放下。 */
  private var release: Release? = null

  /** 目前的外加高度；離開側面後仍可能大於 0，要繼續更新到 0。 */
  var lift = 0.0
    private set

  /** 立即歸零並忘記進度：減少動態、換貓、重新開始，或拖曳已把高度併入貓的位置之後。 */
  fun reset() {
    stage = null
    turnCancelled = false
    lift = 0.0
    release = null
  }

  /** @param side L2 `frame.side`；不在側走時為 null。其餘同下。 */
  fun update(side: SideFrame?, facing: Int, dtMs: Double, widthRatio: Double, maxLift: Double = SIDE_LIFT_MAX): SideWalkView? =
    update(side?.stage, side?.elapsedMs?.toDouble() ?: 0.0, side?.speedCatsPerSec ?: 0.0, facing, dtMs, widthRatio, maxLift)

  /**
   * @param next L2 目前階段；不在側走時為 null。
   * @param elapsedMs 該階段已過時間；曲線影格不是整數毫秒，所以收小數。
   * @param dtMs 距上次更新的毫秒數，只用來放下高度。
   * @param widthRatio 貓寬 ÷ 貓圖顯示邊長。
   * @param maxLift 貓圖上方可用的空間（貓圖邊長為 1），以貓站在地面、尚未加高時計算。
   * @return null 代表離開側面，以目前姿勢補寫 `coreAnimIndex` 與 `localMotionIndex`。
   */
  fun update(
    next: SideStage?,
    elapsedMs: Double,
    speedCatsPerSec: Double,
    facing: Int,
    dtMs: Double,
    widthRatio: Double,
    maxLift: Double,
  ): SideWalkView? {
    turnCancelled = next == SideStage.RETURN && (turnCancelled || stage == SideStage.TURN)
    val interrupted = (next == null && stage != null) || turnCancelled
    stage = next

    val motion = if (next == null || turnCancelled) LOCAL_NONE else motionOf(next)
    if (interrupted && release == null) release = Release(lift)
    if (motion == LOCAL_TURN_TO_SIDE || motion == LOCAL_TURN_TO_FRONT) release = null
    lift = release?.let { lower(it, dtMs) } ?: sideHopLift(motion, elapsedMs, maxLift)

    if (next == null) return null
    val front = motion == LOCAL_NONE || motion == LOCAL_JUMP_PREP
    return SideWalkView(
      localMotionIndex = motion,
      turnDir = if (front) 0 else facing,
      sideWalkSpeed = if (next == SideStage.STRIDE) sideWalkSpeedOf(speedCatsPerSec, widthRatio) else ORIGINAL_SPEED,
      lift = lift,
    )
  }

  /** 由放下前的高度線性降到 0。 */
  private fun lower(r: Release, dtMs: Double): Double {
    if (dtMs > 0.0) r.ms += dtMs
    val left = 1 - r.ms / SIDE_LIFT_RELEASE_MS
    if (r.from > 0.0 && left > 0.0) return r.from * left
    // 取消後的 RETURN 還沒播完時保留紀錄，避免重新計時
    if (!turnCancelled) release = null
    return 0.0
  }
}
