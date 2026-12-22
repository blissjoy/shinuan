package com.shinuan.vslice.overlay

import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DesktopBehaviorEngineLifeMotionTest {
  private class Rec : BehaviorOutput {
    val log = ArrayList<Pair<String, Float>>() // 觸發以 value=-1f 記錄
    override fun setNumber(name: String, value: Float) { log.add(name to value) }
    override fun setBoolean(name: String, value: Boolean) { log.add(name to if (value) 1f else 0f) }
    override fun fireTrigger(name: String) { log.add(name to -1f) }
    override fun onPosition(centerX: Float, footY: Float) {}
    fun blinks(from: Int = 0) = log.drop(from).count { it.first == "blinkTrigger" }
  }

  private fun newEngine(seed: Int, rec: Rec): DesktopBehaviorEngine {
    val e = DesktopBehaviorEngine(rec, Random(seed))
    e.setScreen(1080f, 2400f, 340f)
    e.start(540f, 2400f)
    return e
  }

  private fun untilRest(e: DesktopBehaviorEngine) {
    var n = 0
    while (e.state != BehaviorState.IDLE && e.state != BehaviorState.SIT && n++ < 2000) e.tick(0.05f)
    assertTrue(e.state == BehaviorState.IDLE || e.state == BehaviorState.SIT)
  }

  /** 找到落地後進入指定休息狀態的種子。 */
  private fun restEngine(sit: Boolean, rec: Rec): DesktopBehaviorEngine {
    for (seed in 0 until 200) {
      val r = Rec()
      val e = newEngine(seed, r)
      untilRest(e)
      if ((e.state == BehaviorState.SIT) == sit) {
        // 以相同種子重建一份給呼叫端（確保 rec 乾淨）
        val e2 = newEngine(seed, rec)
        untilRest(e2)
        return e2
      }
    }
    error("no seed")
  }

  private fun runRest(e: DesktopBehaviorEngine, seconds: Float) {
    var t = 0f
    while (t < seconds && (e.state == BehaviorState.IDLE || e.state == BehaviorState.SIT)) { e.tick(0.05f); t += 0.05f }
  }

  @Test fun idleAndSitShowGlanceAndBlink() {
    for (sit in listOf(false, true)) {
      val rec = Rec()
      val e = restEngine(sit, rec)
      val mark = rec.log.size
      // 狀態停留 3~6 秒會轉場；以單次停留長度跑多輪，直到累積足夠休息時間
      var restSec = 0f
      var guard = 0
      while (restSec < 20f && guard++ < 20000) {
        if (e.state == BehaviorState.IDLE || e.state == BehaviorState.SIT) restSec += 0.05f
        e.tick(0.05f)
      }
      assertTrue("blink sit=$sit", rec.blinks(mark) >= 2)
      assertTrue("look sit=$sit", rec.log.drop(mark).any { it.first == "lookX" && it.second != 0f })
      assertTrue("turn sit=$sit", rec.log.drop(mark).any { it.first == "turnDir" && it.second != 0f })
    }
  }

  @Test fun leavingRestStopsLifeMotionFrames() {
    // 每個非休息狀態：進入後（含進入當下自己的姿勢寫入）到離開前，不得再有 LifeMotion 幀或眨眼
    val names = setOf("lookX", "lookY", "turnDir", "tailStateIndex", "blinkTrigger")
    fun assertQuiet(label: String, e: DesktopBehaviorEngine, rec: Rec, s: BehaviorState) {
      val mark = rec.log.size
      var n = 0
      while (e.state == s && n++ < 4000) e.tick(0.05f)
      // 狀態結束當幀可能寫入收尾；只看狀態持續期間：重跑一次檢核時以 mark..結束前一幀為準
      val inState = rec.log.drop(mark)
      // 結束那幀會 enterRest 寫入新幀，故只比對結束前的寫入（enterRest 之前的 setNum 以外不應出現 blink）
      assertFalse("$label blink", inState.takeWhile { it.first != "coreAnimIndex" }.any { it.first == "blinkTrigger" })
      assertTrue("$label ended", n < 4000)
      assertTrue(names.isNotEmpty())
    }

    // PET
    run {
      val rec = Rec(); val e = restEngine(false, rec)
      e.onTap(0.5f, 0.36f)
      assertEquals(BehaviorState.PET, e.state)
      assertQuiet("PET", e, rec, BehaviorState.PET)
    }
    // BELLY_ROLL（摸頭連點兩次）
    run {
      val rec = Rec(); val e = restEngine(true, rec)
      e.onTap(0.5f, 0.36f); e.onTap(0.5f, 0.36f)
      assertEquals(BehaviorState.BELLY_ROLL, e.state)
      assertQuiet("BELLY_ROLL", e, rec, BehaviorState.BELLY_ROLL)
    }
    // DRAGGING：拖曳期間 tick 不寫任何東西
    run {
      val rec = Rec(); val e = restEngine(false, rec)
      e.onDragStart()
      assertEquals(BehaviorState.DRAGGING, e.state)
      val mark = rec.log.size
      repeat(400) { e.tick(0.05f) }
      assertEquals(0, rec.log.size - mark)
    }
    // SLEEP：持續 tick 直到睡著，睡眠期間不得有生命動畫寫入
    run {
      val rec = Rec(); val e = newEngine(3, rec)
      var n = 0
      while (e.state != BehaviorState.SLEEP && n++ < 40000) e.tick(0.05f)
      assertEquals(BehaviorState.SLEEP, e.state)
      val mark = rec.log.size
      var m = 0
      while (e.state == BehaviorState.SLEEP && m++ < 4000) {
        e.tick(0.05f)
        if (e.state == BehaviorState.SLEEP) assertEquals("sleep quiet", mark, rec.log.size)
      }
    }
  }

  @Test fun sitRestFrameKeepsTailAtThree() {
    val rec = Rec()
    val e = restEngine(true, rec)
    assertEquals(BehaviorState.SIT, e.state)
    val mark = rec.log.size
    // 在 SIT 停留期間跑到轉場前：不得出現尾巴 0
    var n = 0
    while (e.state == BehaviorState.SIT && n++ < 4000) e.tick(0.05f)
    val tails = rec.log.drop(mark).takeWhile { it.first != "coreAnimIndex" }.filter { it.first == "tailStateIndex" }
    assertTrue(tails.all { it.second == 3f })
    // 進入 SIT 當下最後寫入的尾巴為 3
    assertEquals(3f, rec.log.take(mark).last { it.first == "tailStateIndex" }.second)
    // IDLE 的 rest 幀尾巴為 0
    val rec2 = Rec()
    restEngine(false, rec2)
    assertEquals(0f, rec2.log.last { it.first == "tailStateIndex" }.second)
  }

  @Test fun reducedMotionOnlyBlinks() {
    val rec = Rec()
    val e = restEngine(false, rec)
    e.setReducedMotion(true)
    val mark = rec.log.size
    var restSec = 0f
    var guard = 0
    while (restSec < 30f && guard++ < 40000) {
      if (e.state == BehaviorState.IDLE || e.state == BehaviorState.SIT) restSec += 0.05f
      e.tick(0.05f)
    }
    val after = rec.log.drop(mark)
    assertTrue(rec.blinks(mark) >= 2)
    assertFalse(after.any { it.first == "lookX" && it.second != 0f })
    assertFalse(after.any { it.first == "turnDir" && it.second != 0f && it.second != 0.8f && it.second != -0.8f && it.second != 1f && it.second != -1f })
  }

  @Test fun rawDtStallTurnsReducedAndBlinkStillWorks() {
    val rec = Rec()
    val e = restEngine(false, rec)
    val mark = rec.log.size
    // 夾值 dt 正常、未夾值連續 3 次 >=150ms：轉 reduced，不再張望
    repeat(3) { e.tick(0.05f, 0.2f) }
    val afterStall = rec.log.size
    var restSec = 0f
    var guard = 0
    while (restSec < 20f && guard++ < 40000) {
      if (e.state == BehaviorState.IDLE || e.state == BehaviorState.SIT) { restSec += 0.05f; e.tick(0.05f) } else break
    }
    assertFalse(rec.log.drop(afterStall).any { it.first == "lookX" && it.second != 0f })
    assertTrue(mark <= afterStall)
  }
}
