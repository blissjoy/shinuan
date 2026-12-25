package com.shinuan.vslice.overlay

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/** 彈簧常數（剛性、阻尼），與 `packages/cat-rive-bridge/src/smooth-stance.ts` 相同。 */
internal class SpringSpec(val stiffness: Double, val damping: Double)

/** 朝目標平滑移動的數值；算法與 TS 版相同，兩端以 `tests/fixtures/behavior-layer/l3/smooth-stance.json` 對照。 */
internal class SpringValue(private val spring: SpringSpec) {
  var value = 0.0
    private set
  var target = 0.0
    private set
  private var velocity = 0.0

  fun setTarget(next: Double) {
    if (next.isFinite()) target = next
  }

  /** 直接停在目標。 */
  fun settle() {
    value = target
    velocity = 0.0
  }

  fun update(ms: Double) {
    if (!ms.isFinite() || ms <= 0.0 || (value == target && velocity == 0.0)) return
    val seconds = min(ms / 1000.0, MAX_UPDATE_S)
    val steps = ceil(seconds / MAX_STEP_S).toInt()
    val h = seconds / steps
    repeat(steps) {
      velocity += ((target - value) * spring.stiffness - velocity * spring.damping) * h
      value += velocity * h
    }
    if (abs(target - value) < SETTLE_EPS && abs(velocity) < SETTLE_EPS) settle()
  }

  private companion object {
    const val MAX_STEP_S = 1.0 / 240.0
    const val SETTLE_EPS = 0.001
    const val MAX_UPDATE_S = 0.25
  }
}

/** 懸浮窗的轉身與歪頭平滑（L3 播放，#291）；行為同 TS 版 `SmoothStance`。 */
internal class SmoothStance {
  private val turnSpring = SpringValue(TURN_SPRING)
  private val tiltSpring = SpringValue(TILT_SPRING)
  private var smoothPose = true

  /** 減少動態時為 false：所有改變立即生效。 */
  var animated = true
    set(value) {
      field = value
      if (!value) settle()
    }

  val tilt: Float get() = clampUnit(tiltSpring.value)

  /** 轉身輸出；[extra] 為生命動畫張望時附加的轉身。 */
  fun turn(extra: Double = 0.0): Float = clampUnit(turnSpring.value + extra)

  /** 換姿勢；進出不能平滑轉身的姿勢時，接下來的轉身值直接切換。 */
  fun setPose(core: Float, local: Float, turn: Float) {
    val smooth = turnsSmoothly(core, local)
    val jump = !smooth || !smoothPose
    smoothPose = smooth
    turnSpring.setTarget(turn.toDouble())
    if (jump || !animated) turnSpring.settle()
  }

  fun setTilt(tilt: Float) {
    tiltSpring.setTarget(tilt.toDouble())
    if (!animated) tiltSpring.settle()
  }

  fun settle() {
    turnSpring.settle()
    tiltSpring.settle()
  }

  fun update(ms: Double) {
    if (!animated) return
    turnSpring.update(ms)
    tiltSpring.update(ms)
  }

  private fun clampUnit(n: Double): Float = max(-1.0, min(1.0, n)).toFloat()

  companion object {
    val TURN_SPRING = SpringSpec(22.0, 6.8)
    val TILT_SPRING = SpringSpec(26.0, 6.5)
    private val SMOOTH_CORES = setOf(0f, 1f, 2f, 5f, 7f) // idle、walk、sit、pet、play
    private val SMOOTH_LOCALS = setOf(0f, 1f) // none、run_chase

    /** 正面站、坐、走的姿勢才能平滑轉身；跳躍圖以轉身值左右翻面，趴、躺與睡姿另有姿勢圖，一律直接切換。 */
    fun turnsSmoothly(core: Float, local: Float): Boolean = core in SMOOTH_CORES && local in SMOOTH_LOCALS
  }
}
