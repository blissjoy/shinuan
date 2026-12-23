package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.MotionConstants
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * #324 PR-2 批 4 補充（D-263-52 P-2）：鎖定 tick 量化規則。
 * 整數 ms 之和加上殘餘餘數，必須等於各幀夾值後秒數 x 1000 的總和（不捨棄小數）；餘數在 start() 歸零。
 */
class DesktopBehaviorEngineTickQuantizationTest {
  private class Sink : BehaviorOutput {
    override fun setNumber(name: String, value: Float) {}
    override fun setBoolean(name: String, value: Boolean) {}
    override fun fireTrigger(name: String) {}
    override fun onPosition(centerX: Float, footY: Float) {}
  }

  private class Run(val emittedMs: Long, val remainderMs: Double, val expectedTotalMs: Double)

  /** 以純函式 quantizeTick 模擬 tick 的量化段（與 tick 同樣先夾到 MAX_DT、<=0 略過）。 */
  private fun run(dts: List<Float>): Run {
    var rem = 0.0
    var emitted = 0L
    var expected = 0.0
    for (dt in dts) {
      val clamped = dt.coerceIn(0f, DesktopBehaviorEngine.MAX_DT)
      if (clamped <= 0f) continue
      expected += minOf(clamped.toDouble() * 1000.0, MotionConstants.MAX_DT_MS.toDouble())
      val q = quantizeTick(clamped, rem)
      rem = q.remainderMs
      emitted += q.dtMs
    }
    return Run(emitted, rem, expected)
  }

  private fun assertConserved(label: String, r: Run) {
    assertEquals("$label：整數 ms 之和 + 餘數 = 夾值後總 ms", r.expectedTotalMs, r.emittedMs + r.remainderMs, 1e-6)
    assertEquals("$label：整數 ms 之和 = floor(總 ms)", Math.floor(r.expectedTotalMs + 1e-6).toLong(), r.emittedMs)
    assertTrue("$label：餘數介於 [0,1)", r.remainderMs >= 0.0 && r.remainderMs < 1.0)
  }

  @Test
  fun sixtyHertzFramesCarryRemainder() {
    val r = run(List(600) { 1f / 60f })
    assertConserved("600 幀 1/60 秒", r)
    // 600 幀約 10 秒：整數 ms 之和須落在 9999 或 10000，絕不是每幀截斷 16 ms 的 9600
    assertTrue("不得每幀截斷小數（實際 ${r.emittedMs}）", r.emittedMs in 9999L..10000L)
  }

  @Test
  fun firstSixtyHertzFramesAre16Then17() {
    var rem = 0.0
    val got = ArrayList<Int>()
    repeat(6) {
      val q = quantizeTick(1f / 60f, rem)
      rem = q.remainderMs
      got += q.dtMs
    }
    assertEquals(listOf(16, 17, 17, 16, 17, 17), got)
  }

  @Test
  fun irregularDtKeepsFractions() {
    val rnd = Random(20261223)
    val dts = List(2000) { 0.001f + rnd.nextFloat() * 0.0485f } // 1～49.5 ms，皆低於 MAX_DT
    assertConserved("不規則 dt", run(dts))
  }

  @Test
  fun dtAboveMaxIsClampedBeforeQuantizing() {
    val r = run(List(100) { 0.5f })
    assertEquals("夾值後每幀以 MAX_DT 計", 100.0 * MotionConstants.MAX_DT_MS.toDouble(), r.expectedTotalMs, 1e-6)
    assertConserved("連續超長 dt", r)
    assertEquals("每幀恰 50 ms", 5000L, r.emittedMs)
  }

  @Test
  fun remainderBeforeClampedFrameIsNotLost() {
    // 前一幀留有接近 1 ms 的餘數，下一幀被夾到 MAX_DT：不得因上限截斷遺失 1 ms
    val q = quantizeTick(DesktopBehaviorEngine.MAX_DT, 0.9999999)
    assertEquals(50, q.dtMs)
    assertEquals(0.9999999, q.remainderMs, 1e-9)
    val rnd = Random(20261224)
    val dts = List(3000) { if (rnd.nextInt(5) == 0) 0.05f + rnd.nextFloat() else 0.001f + rnd.nextFloat() * 0.0485f }
    assertConserved("不規則 dt 夾雜夾值幀", run(dts))
  }

  @Test
  fun nonPositiveDtEmitsNothing() {
    val r = run(listOf(0f, -1f, 0f))
    assertEquals(0L, r.emittedMs)
    assertEquals(0.0, r.remainderMs, 0.0)
  }

  @Test
  fun remainderResetsOnStart() {
    val e = DesktopBehaviorEngine(Sink(), Random(1))
    e.setScreen(1080f, 2400f, 340f)
    e.start(540f, 2400f)
    assertEquals(0.0, e.tickRemainderMs, 0.0)
    e.tick(1f / 60f)
    assertEquals(1f / 60f * 1000.0 - 16.0, e.tickRemainderMs, 1e-6)
    e.start(540f, 2400f)
    assertEquals("start() 重置餘數", 0.0, e.tickRemainderMs, 0.0)
  }
}
