package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.SideFrame
import com.shinuan.vslice.overlay.motion.SideStage
import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #292 B4-B1：側走播放規則，與 TS 版（`side-walk.test.ts`）共用同一份 fixture。開發自測不等於獨立 QA 驗收。 */
class SideWalkPlaybackTest {
  private fun load(name: String) =
    MiniJson.obj(MiniJson.parse(File("../../../../tests/fixtures/behavior-layer/l3/$name.json").readText(Charsets.UTF_8)))

  private val fixture = load("side-walk")
  private val tolerance = fixture["tolerance"] as Double

  /** NaN、Infinity 在 JSON 內以字串表示。 */
  private fun num(v: Any?): Double = if (v is String) v.toDouble() else v as Double

  private fun SideWalkPlayback.at(stage: SideStage?, elapsedMs: Int = 0, dtMs: Double = 10.0) =
    update(stage?.let { SideFrame(it, elapsedMs, 0.0) }, facing = 1, dtMs = dtMs, widthRatio = 0.8)

  @Test fun curvesAndConstantsMatchFixture() {
    val hop = load("side-hop")
    assertEquals(112.0, hop["maxHeight"] as Double, 0.0)
    val curves = MiniJson.obj(hop["curves"])
    assertEquals(setOf("6", "10"), curves.keys)
    for ((motion, points) in curves) {
      val expected = MiniJson.arr(points).map { p -> MiniJson.arr(p).let { (it[0] as Double) to (it[1] as Double) } }
      assertEquals("曲線 $motion", expected, SIDE_HOP_CURVES[motion.toInt()])
    }
    assertEquals(fixture["liftMax"] as Double, SIDE_LIFT_MAX, 0.0)
    assertEquals(218.0, SIDE_LIFT_MAX * 1024, 0.0)
    assertEquals(fixture["releaseMs"] as Double, SIDE_LIFT_RELEASE_MS, 0.0)
  }

  @Test fun speedsMatchFixture() {
    val speeds = MiniJson.arr(fixture["speeds"]).map { MiniJson.obj(it) }
    assertEquals(10, speeds.size)
    for (s in speeds) {
      assertEquals("$s", s["value"] as Double, sideWalkSpeedOf(num(s["speedCatsPerSec"]), num(s["widthRatio"])), tolerance)
    }
  }

  @Test fun everyStepMatchesFixture() {
    val cases = MiniJson.arr(fixture["cases"]).map { MiniJson.obj(it) }
    assertEquals(18, cases.size)
    var steps = 0
    for (case in cases) {
      val playback = SideWalkPlayback()
      MiniJson.arr(case["steps"]).map { MiniJson.obj(it) }.forEachIndexed { i, step ->
        val where = "${case["name"]} 第 $i 步"
        val side = step["side"]?.let { MiniJson.obj(it) }
        val view = playback.update(
          next = side?.let { SideStage.valueOf((it["stage"] as String).uppercase()) },
          elapsedMs = side?.let { num(it["elapsedMs"]) } ?: 0.0, // 含影格的小數毫秒，不可取整
          speedCatsPerSec = side?.let { num(it["speedCatsPerSec"]) } ?: 0.0,
          facing = (step["facing"] as Double).toInt(),
          dtMs = num(step["dtMs"]),
          widthRatio = num(step["widthRatio"]),
          maxLift = step["maxLift"]?.let { num(it) } ?: SIDE_LIFT_MAX,
        )
        steps++
        assertEquals(where, step["lift"] as Double, playback.lift, tolerance)
        val expected = step["view"]?.let { MiniJson.obj(it) }
        if (expected == null) {
          assertNull(where, view)
        } else {
          requireNotNull(view) { where }
          assertEquals(where, (expected["localMotionIndex"] as Double).toInt(), view.localMotionIndex)
          assertEquals(where, (expected["turnDir"] as Double).toInt(), view.turnDir)
          assertEquals(where, expected["sideWalkSpeed"] as Double, view.sideWalkSpeed, tolerance)
          assertEquals(where, expected["lift"] as Double, view.lift, tolerance)
        }
      }
    }
    assertEquals(138, steps)
  }

  @Test fun l2FrameGivesSameResult() {
    val p = SideWalkPlayback()
    val stride = p.update(SideFrame(SideStage.STRIDE, 100, 0.7), facing = -1, dtMs = 16.0, widthRatio = 0.8)
    assertEquals(SideWalkView(9, -1, sideWalkSpeedOf(0.7, 0.8), 0.0), stride)
    val turn = p.update(SideFrame(SideStage.TURN, 300, 0.0), facing = 1, dtMs = 16.0, widthRatio = 0.8, maxLift = 0.1)
    assertEquals(SideWalkView(6, 1, 1.0, 0.1), turn)
    assertEquals(0.1, p.lift, 0.0)
  }

  @Test fun liftPeaksAt218AndIsZeroWhileDustShows() {
    for ((motion, window) in mapOf(6 to 100.0..450.0, 10 to 50.0..333.0)) {
      val all = (0..4500).map { it / 10.0 }.associateWith { sideHopLift(motion, it) }
      assertEquals("$motion", 218.0, all.values.max() * 1024, 1.0)
      for ((t, h) in all) if (t !in window) assertEquals("$motion $t", 0.0, h, 0.0)
      for (t in listOf(Double.NaN, -1.0, 451.0, Double.POSITIVE_INFINITY)) assertEquals("$motion $t", 0.0, sideHopLift(motion, t), 0.0)
    }
    assertEquals(0.0, sideHopLift(7, 200.0), 0.0)
    for (max in listOf(Double.NaN, 0.0, -1.0)) assertEquals("$max", 0.0, sideHopLift(6, 300.0, max), 0.0)
  }

  @Test fun shortOfRoomScalesWholeCurve() {
    for (t in 110 until 410 step 10) {
      assertEquals("$t", 0.05 / SIDE_LIFT_MAX, sideHopLift(6, t.toDouble(), 0.05) / sideHopLift(6, t.toDouble()), 1e-10)
    }
  }

  @Test fun resetDropsLiftAndForgetsStage() {
    val p = SideWalkPlayback()
    p.at(SideStage.TURN, 300)
    assertTrue(p.lift > 0.2)
    p.reset()
    assertEquals(0.0, p.lift, 0.0)
    assertEquals("不沿用上次的 turn", 10, p.at(SideStage.RETURN)?.localMotionIndex)
    p.reset()
    assertNull(p.at(null))
    assertEquals(0.0, p.lift, 0.0)
  }
}
