package com.shinuan.vslice.overlay

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/** 生命動畫輸出幀（對應 packages/cat-rive-bridge/src/life-motion.ts 的 MotionFrame）。 */
data class MotionFrame(
  val lookX: Double,
  val lookY: Double,
  val turnDir: Double,
  val tailStateIndex: Double,
)

/**
 * 懸浮窗版生命動畫（ART-05）。逐行移植 life-motion.ts：常數、時序、夾值與 stall 判定與 TS 版一致。
 * 純 JVM：隨機數由建構子注入，時間由 [tick] 的毫秒注入，不使用 Math.random／System 時間。
 * Rive 的 idle／sit 時間軸自行負責呼吸；此處不寫 core、表情或本地物理。
 */
class LifeMotion(
  private val write: (MotionFrame) -> Unit,
  private val blink: () -> Unit,
  private val random: () -> Double,
) {
  private companion object {
    val REST = MotionFrame(0.0, 0.0, 0.0, 0.0)
    fun ease(t: Double) = t * t * (3 - 2 * t)
  }

  private var elapsed = 0.0
  private var untilBlink = 0.0
  private var glanceAt = 0.0
  private var x = 0.0
  private var y = 0.0
  private var active = false
  private var reduced = false
  private var stalls = 0

  // Reserve one full scheduler step for crossing a non-aligned deadline.
  private fun blinkDelay(): Double = min(5750.0, 3000.0 + floor(sample() * 3000))

  private fun sample(): Double {
    val n = random()
    return if (n.isFinite()) max(0.0, min(1.0, n)) else 0.5
  }

  /** 呼叫端須在暫停後立即自行寫入互動／睡眠姿勢。 */
  fun reset(active: Boolean, reduced: Boolean) {
    this.active = active
    this.reduced = reduced
    stalls = 0
    elapsed = 0.0
    x = 0.0
    y = 0.0
    if (!active) return
    write(REST)
    untilBlink = blinkDelay()
    glanceAt = 1500 + sample() * 2000
  }

  /** [ms] 為未夾值的實際經過毫秒（stall 偵測需要 ≥150ms 的值）。 */
  fun tick(ms: Double) {
    if (!active || !ms.isFinite() || ms <= 0) return
    // Three consecutive missed frame budgets: keep only blinking until reset.
    if (!reduced) {
      stalls = if (ms >= 150) stalls + 1 else 0
      if (stalls >= 3) {
        reduced = true
        write(REST)
      }
    }
    // Drop stale frames after a stall. Never replay missed blinks.
    elapsed += min(ms, 250.0)
    // A blocked thread can only deliver one overdue blink on resumption.
    untilBlink -= ms
    if (untilBlink <= 0) {
      blink()
      untilBlink = blinkDelay()
    }
    val age = elapsed - glanceAt
    if (reduced || age < 0) return
    if (age >= 2500) {
      write(REST)
      x = 0.0
      glanceAt = elapsed + 3500 + sample() * 4500
      return
    }
    if (x == 0.0) {
      val direction = sample()
      x = (if (direction < 0.5) -1 else 1) * (0.35 + abs(direction - 0.5) * 0.6)
      y = (sample() - 0.5) * 0.6
    }
    val weight = ease(min(1.0, min(age / 450, (2500 - age) / 650)))
    write(MotionFrame(x * weight, y * weight, x * weight * 0.45, 3.0))
  }
}
