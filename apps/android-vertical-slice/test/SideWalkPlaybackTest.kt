package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.SideFrame
import com.shinuan.vslice.overlay.motion.SideStage
import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** #292 B4-B1：側走播放規則，與 TS 版（`side-walk.test.ts`）共用同一份 fixture。開發自測不等於獨立 QA 驗收。 */
class SideWalkPlaybackTest {
  private val fixture =
    MiniJson.obj(MiniJson.parse(File("../../../../tests/fixtures/behavior-layer/l3/side-walk.json").readText(Charsets.UTF_8)))
  private val tolerance = fixture["tolerance"] as Double

  /** NaN、Infinity 在 JSON 內以字串表示。 */
  private fun num(v: Any?): Double = if (v is String) v.toDouble() else v as Double

  private fun SideWalkPlayback.at(stage: SideStage) = update(SideFrame(stage, 0, 0.0), facing = 1, widthRatio = 0.8)

  @Test fun speedsMatchFixture() {
    val speeds = MiniJson.arr(fixture["speeds"]).map { MiniJson.obj(it) }
    assertEquals(10, speeds.size)
    for (s in speeds) {
      assertEquals("$s", s["value"] as Double, sideWalkSpeedOf(num(s["speedCatsPerSec"]), num(s["widthRatio"])), tolerance)
    }
  }

  @Test fun everyStepMatchesFixture() {
    val cases = MiniJson.arr(fixture["cases"]).map { MiniJson.obj(it) }
    assertEquals(11, cases.size)
    var steps = 0
    for (case in cases) {
      val playback = SideWalkPlayback()
      MiniJson.arr(case["steps"]).map { MiniJson.obj(it) }.forEachIndexed { i, step ->
        val where = "${case["name"]} 第 $i 步"
        val view = playback.update(
          side = step["side"]?.let { MiniJson.obj(it) }?.let {
            SideFrame(SideStage.valueOf((it["stage"] as String).uppercase()), num(it["elapsedMs"]).toInt(), num(it["speedCatsPerSec"]))
          },
          facing = (step["facing"] as Double).toInt(),
          widthRatio = num(step["widthRatio"]),
        )
        steps++
        val expected = step["view"]?.let { MiniJson.obj(it) }
        if (expected == null) {
          assertNull(where, view)
        } else {
          requireNotNull(view) { where }
          assertEquals(where, (expected["localMotionIndex"] as Double).toInt(), view.localMotionIndex)
          assertEquals(where, (expected["turnDir"] as Double).toInt(), view.turnDir)
          assertEquals(where, expected["sideWalkSpeed"] as Double, view.sideWalkSpeed, tolerance)
        }
      }
    }
    assertEquals(95, steps)
  }

  @Test fun l2FrameGivesSameResult() {
    val p = SideWalkPlayback()
    assertEquals(SideWalkView(9, -1, sideWalkSpeedOf(0.7, 0.8)), p.update(SideFrame(SideStage.STRIDE, 100, 0.7), facing = -1, widthRatio = 0.8))
    assertEquals(SideWalkView(6, 1, 1.0), p.update(SideFrame(SideStage.TURN, 300, 0.0), facing = 1, widthRatio = 0.8))
    assertNull(p.update(null, facing = 1, widthRatio = 0.8))
  }

  @Test fun resetForgetsStage() {
    val p = SideWalkPlayback()
    p.at(SideStage.TURN)
    p.reset()
    assertEquals("不沿用上次的 turn", 10, p.at(SideStage.RETURN)?.localMotionIndex)
  }
}
