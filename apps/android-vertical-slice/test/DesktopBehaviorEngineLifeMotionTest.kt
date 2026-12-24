package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DesktopBehaviorEngineLifeMotionTest {
  private class Rig(sit: Boolean, val rec: RecordingOutput = RecordingOutput()) {
    val app = FakeBridge().also { it.answer = if (sit) FakeBridge.SIT else FakeBridge.IDLE }
    val e = app.engine(rec)

    init {
      e.start(540f, 2400f)
      app.until(e) { e.state == BehaviorState.IDLE }
    }

    fun run(seconds: Float) = app.run(e, seconds)
  }

  @Test fun idleAndSitShowGlanceAndBlink() {
    for (sit in listOf(false, true)) {
      val r = Rig(sit)
      val mark = r.rec.log.size
      r.run(20f)
      assertTrue("blink sit=$sit", r.rec.blinks(mark) >= 2)
      assertTrue("look sit=$sit", r.rec.values("lookX", mark).any { it != 0f })
      assertTrue("turn sit=$sit", r.rec.values("turnDir", mark).any { it != 0f })
    }
  }

  @Test fun leavingRestStopsLifeMotionFrames() {
    // 每個非休息動作：進入當下的姿勢寫入之後，不得再有 LifeMotion 幀或眨眼
    val belly = Answer("belly_roll", 20, Pose(core = 5))
    for (answer in listOf(FakeBridge.PET, belly, FakeBridge.SLEEP)) {
      val r = Rig(sit = false)
      r.app.until(r.e) { (r.rec.last["lookX"] ?: 0f) != 0f } // 張望中離開休息
      r.app.answer = answer
      r.run(1.2f)
      assertEquals(answer.animationId, answer.pose.core.toFloat(), r.rec.last["coreAnimIndex"])
      for (name in listOf("lookX", "lookY", "turnDir")) assertEquals("${answer.animationId} $name", 0f, r.rec.last[name])
      assertEquals(answer.animationId, answer.pose.tail.toFloat(), r.rec.last["tailStateIndex"])
      val mark = r.rec.log.size
      r.run(20f)
      assertEquals("${answer.animationId} quiet", mark, r.rec.log.size)
    }
    // DRAGGING：拖曳期間 tick 不寫任何東西
    val r = Rig(sit = false)
    r.e.onDragStart()
    assertEquals(BehaviorState.DRAGGING, r.e.state)
    val mark = r.rec.log.size
    r.run(20f)
    assertEquals(0, r.rec.log.size - mark)
  }

  @Test fun sitRestFrameKeepsTailAtThree() {
    val r = Rig(sit = true)
    assertEquals(3f, r.rec.values("tailStateIndex").last())
    val mark = r.rec.log.size
    r.run(20f)
    val tails = r.rec.values("tailStateIndex", mark)
    assertTrue(tails.all { it == 3f }) // 重複值不寫，通常沒有新寫入
    assertEquals(3f, r.rec.last["tailStateIndex"])
    // IDLE 的 rest 幀尾巴為 0
    assertEquals(0f, Rig(sit = false).rec.values("tailStateIndex").last())
  }

  @Test fun reducedMotionOnlyBlinks() {
    val r = Rig(sit = false)
    r.e.setReducedMotion(true)
    val mark = r.rec.log.size
    r.run(30f)
    assertTrue(r.rec.blinks(mark) >= 2)
    assertFalse(r.rec.values("lookX", mark).any { it != 0f })
    assertFalse(r.rec.values("turnDir", mark).any { it != 0f })
  }

  @Test fun rawDtStallTurnsReducedAndBlinkStillWorks() {
    val r = Rig(sit = false)
    // 夾值 dt 正常、未夾值連續 3 次 >=150ms：轉 reduced，不再張望
    repeat(3) { r.app.tick(r.e, 0.05f, 0.2f) }
    val afterStall = r.rec.log.size
    r.run(20f)
    assertFalse(r.rec.values("lookX", afterStall).any { it != 0f })
    assertTrue(r.rec.blinks(afterStall) >= 1)
  }
}
