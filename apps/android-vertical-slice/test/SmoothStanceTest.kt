package com.shinuan.vslice.overlay

import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** #291：懸浮窗的轉身與歪頭平滑，與 TS 版共用同一份 fixture。開發自測不等於獨立 QA 驗收。 */
class SmoothStanceTest {
  @Test fun springMatchesSharedFixtureStepByStep() {
    val root = MiniJson.obj(MiniJson.parse(File("../../../../tests/fixtures/behavior-layer/l3/smooth-stance.json").readText(Charsets.UTF_8)))
    val tolerance = root["tolerance"] as Double
    val springs = mapOf("turn" to SmoothStance.TURN_SPRING, "tilt" to SmoothStance.TILT_SPRING)
    for ((name, spec) in springs) {
      val json = MiniJson.obj(MiniJson.obj(root["springs"])[name])
      assertEquals(name, json["stiffness"] as Double, spec.stiffness, 0.0)
      assertEquals(name, json["damping"] as Double, spec.damping, 0.0)
    }
    var steps = 0
    for (case in MiniJson.arr(root["cases"]).map { MiniJson.obj(it) }) {
      val spring = SpringValue(springs.getValue(case["spring"] as String))
      MiniJson.arr(case["steps"]).map { MiniJson.obj(it) }.forEachIndexed { i, step ->
        (step["target"] as Double?)?.let { spring.setTarget(it) }
        spring.update(step["ms"] as Double)
        assertEquals("${case["name"]} 第 $i 步", step["value"] as Double, spring.value, tolerance)
        steps++
      }
    }
    assertTrue("fixture 步數：$steps", steps > 100)
  }

  @Test fun walkTurnIsGradualAndJumpSwitchesAtOnce() {
    val s = SmoothStance()
    s.setPose(1f, 0f, 0.8f)
    s.update(50.0)
    assertTrue(s.turn() > 0f && s.turn() < 0.2f)
    repeat(60) { s.update(50.0) }
    assertEquals(0.8f, s.turn(), 0f)
    assertEquals("張望疊加後不超過 1", 1f, s.turn(0.5), 0f)
    for ((local, turn) in listOf(2f to -0.8f, 3f to -1f)) {
      s.setPose(0f, local, turn)
      assertEquals(turn, s.turn(), 0f)
    }
    s.setPose(0f, 0f, 0f)
    assertEquals("跳完回正也直接切換", 0f, s.turn(), 0f)
  }

  @Test fun reducedMotionSettlesImmediately() {
    val s = SmoothStance()
    s.setTilt(0.5f)
    s.setPose(1f, 0f, 0.8f)
    s.animated = false
    assertEquals(0.5f, s.tilt, 0f)
    assertEquals(0.8f, s.turn(), 0f)
    s.setTilt(0f)
    assertEquals(0f, s.tilt, 0f)
  }

  @Test fun onlyFrontStandingPosesTurnSmoothly() {
    assertEquals(listOf(0, 1, 2, 5, 7), (0..20).filter { SmoothStance.turnsSmoothly(it.toFloat(), 0f) })
    assertEquals(listOf(0, 1), (0..5).filter { SmoothStance.turnsSmoothly(0f, it.toFloat()) })
  }
}
