package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** 對照 packages/cat-rive-bridge/test/life-motion.test.ts：同輸入同輸出。 */
class LifeMotionTest {
  @Test fun threeMinutesBlinkEvery3to6SecondsAndGlanceIsSmooth() {
    var time = 0
    val blinks = ArrayList<Int>()
    val frames = ArrayList<MotionFrame>()
    val life = LifeMotion({ frames.add(it) }, { blinks.add(time) }, { 0.25 })
    life.reset(true, false)
    time = 50
    while (time <= 180000) {
      life.tick(50.0)
      time += 50
    }
    assertEquals(48, blinks.size)
    assertTrue(blinks.withIndex().all { (i, t) -> t - (if (i > 0) blinks[i - 1] else 0) == 3750 })
    assertTrue(frames.any { it.lookX < -0.4 && it.turnDir < 0 && it.tailStateIndex == 3.0 })
    assertTrue(frames.count { it.tailStateIndex == 0.0 } > 20)
    assertTrue(frames.withIndex().all { (i, f) -> Math.abs(f.lookX - (if (i > 0) frames[i - 1].lookX else 0.0)) < 0.1 })
  }

  @Test fun reducedMotionKeepsOnlyBlinkingInvalidTimeDoesNotAccumulate() {
    var writes = 0
    var blinks = 0
    val life = LifeMotion({ writes++ }, { blinks++ }, { Double.NaN })
    life.reset(true, true)
    repeat(36) { life.tick(250.0) }
    assertEquals(listOf(1, 2), listOf(writes, blinks))
    life.reset(false, false)
    repeat(60) { life.tick(250.0) }
    life.reset(true, false)
    for (ms in doubleArrayOf(Double.NaN, Double.POSITIVE_INFINITY, -1.0, 3600000.0)) life.tick(ms)
    assertEquals(listOf(2, 3), listOf(writes, blinks)) // one overdue blink, no burst
  }

  @Test fun sustainedStallRecentersAndGlanceResumesAfterReset() {
    val frames = ArrayList<MotionFrame>()
    val life = LifeMotion({ frames.add(it) }, {}, { 0.0 })
    life.reset(true, false)
    repeat(40) { life.tick(50.0) }
    assertTrue(frames.last().turnDir < 0)
    repeat(3) { life.tick(160.0) }
    assertEquals(0.0, frames.last().turnDir, 0.0)
    life.reset(true, false)
    repeat(40) { life.tick(50.0) }
    assertTrue(frames.last().turnDir < 0)
  }

  @Test fun blinkBoundsMatrix() {
    val stepSets = listOf(
      doubleArrayOf(50.0), doubleArrayOf(250.0),
      doubleArrayOf(117.0, 249.0, 83.0, 211.0), doubleArrayOf(251.0, 390.0, 173.0),
    )
    for (steps in stepSets) {
      for (rng in doubleArrayOf(0.0, 0.999999, 1.0, Double.NaN)) {
        var time = 0.0
        var last = 0.0
        val gaps = ArrayList<Double>()
        val life = LifeMotion({}, { gaps.add(time - last); last = time }, { rng })
        life.reset(true, steps[0] == 250.0)
        var i = 0
        while (time < 180000) {
          val dt = steps[i % steps.size]
          time += dt
          life.tick(dt)
          i++
        }
        val tag = "dt=${steps.toList()} rng=$rng"
        val maxStep = steps.max()
        assertTrue(tag, gaps.size >= 29)
        assertTrue(tag, gaps.min() >= 3000)
        assertTrue(tag, gaps.max() <= 5750 + maxStep)
        if (maxStep <= 250) assertTrue(tag, gaps.max() <= 6000)
      }
    }
  }
}
