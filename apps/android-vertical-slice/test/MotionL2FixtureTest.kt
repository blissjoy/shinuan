package com.shinuan.vslice.overlay.motion

import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/**
 * #324 PR-2 批 2（D-263-50）：Kotlin L2（MotionStepper）通過同一份 L2 fixture，容差 1e-6、不得放寬。
 * 比對規則同 tests/unit/motion-physics-l2-fixtures.test.ts：phase、facing、platformId、side.stage、events、rngDraws、affordances 精確相等；
 * centerXNorm、footYNorm、velocityYNormPerSec、dropHeightRatio、side.elapsedMs、side.speedCatsPerSec 以 tolerance.normalizedPosition 比對。
 * #292：input.sideWalk 省略即 false；fixture 沒有 frame.side 時 Kotlin 必須為 null。
 * 批 4：支援 seed 案例（以 createSeededMotionRandom(seed) 驅動，rngDraws 以計數器比對最後一步）；rngSequence 與 seed 二擇一。
 */
class MotionL2FixtureTest {
  private fun num(v: Any?): Double = v as Double

  private fun parseWorld(v: Any?): MotionWorld {
    val o = MiniJson.obj(v)
    val sc = MiniJson.obj(o["screen"])
    val platforms = MiniJson.arr(o["platforms"]).map {
      val p = MiniJson.obj(it)
      MotionPlatform(
        p["id"] as String, PlatformKind.valueOf(p["kind"] as String),
        num(p["x1Norm"]), num(p["x2Norm"]), num(p["yNorm"]), p["enabled"] as Boolean,
      )
    }
    return MotionWorld(ScreenBounds(num(sc["widthPx"]), num(sc["heightPx"]), num(sc["catWidthPx"])), platforms)
  }

  private fun parseIntent(v: Any?): MotionIntent {
    val o = MiniJson.obj(v)
    return when (val k = o["kind"] as String) {
      "hold" -> MotionIntent.Hold
      "stop" -> MotionIntent.Stop
      "walk" -> MotionIntent.Walk
      "run" -> MotionIntent.Run
      "jump_to" -> MotionIntent.JumpTo(o["platformId"] as String?)
      else -> throw IllegalArgumentException("未知 intent：$k")
    }
  }

  private fun parsePointer(v: Any?): PointerInput? {
    if (v == null) return null
    val o = MiniJson.obj(v)
    return when (val k = o["kind"] as String) {
      "drag_start" -> PointerInput.DragStart
      "drag_move" -> PointerInput.DragMove(num(o["xNorm"]), num(o["yNorm"]))
      "drag_end" -> PointerInput.DragEnd
      else -> throw IllegalArgumentException("未知 pointer：$k")
    }
  }

  /** 事件轉為與 fixture 同形的 map（不含 dropHeightRatio，另以容差比對）。 */
  private fun eventMap(e: MotionEvent): Map<String, Any?> = when (e) {
    is MotionEvent.JumpStarted -> mapOf("type" to "JumpStarted", "toPlatformId" to e.toPlatformId)
    is MotionEvent.Landed -> mapOf("type" to "Landed", "platformId" to e.platformId, "source" to e.source.name.lowercase())
    is MotionEvent.DragStarted -> mapOf("type" to "DragStarted")
    is MotionEvent.DragEnded -> mapOf("type" to "DragEnded", "fell" to e.fell)
    is MotionEvent.PlatformLost -> mapOf("type" to "PlatformLost", "platformId" to e.platformId)
    is MotionEvent.WalkReachedEdge -> mapOf("type" to "WalkReachedEdge")
  }

  @Test
  fun allL2FixturesMatchWithinTolerance() {
    val dir = File("../../../../tests/fixtures/behavior-layer/l2")
    val files = (dir.listFiles { f -> f.name.endsWith(".json") } ?: emptyArray()).sortedBy { it.name }
    assertEquals("L2 fixture 須恰好 25 檔（實際 ${files.size}）", 25, files.size)
    for (seedName in listOf("seed-jump-choose.json", "seed-mixed.json", "seed-run-reverse.json", "seed-walk.json")) {
      assertTrue("缺少種子 fixture $seedName", files.any { it.name == seedName })
    }
    var verified = 0
    var maxDevAll = 0.0
    for (file in files) {
      val fx = MiniJson.obj(MiniJson.parse(file.readText(Charsets.UTF_8)))
      val name = fx["name"] as String
      assertEquals(1.0, num(fx["schemaVersion"]), 0.0)
      assertEquals("L2", fx["layer"])
      val seed = fx["seed"] as String?
      val tol = num(MiniJson.obj(fx["tolerance"])["normalizedPosition"])
      assertEquals("$name tolerance 不得放寬", 1e-6, tol, 0.0)

      if (seed == null) assertTrue("$name 缺 rngSequence", fx["rngSequence"] != null)
      else assertTrue("$name 不得同時含 seed 與 rngSequence", fx["rngSequence"] == null)
      val seq = if (seed == null) MiniJson.arr(fx["rngSequence"]).map { num(it) } else emptyList()
      val seeded = if (seed != null) createSeededMotionRandom(seed) else null
      var draws = 0
      val rng = MotionRandom {
        if (seeded != null) {
          draws++
          seeded.next()
        } else {
          if (draws >= seq.size) throw AssertionError("$name：rngSequence 已用盡（第 ${draws + 1} 次抽取）")
          seq[draws++]
        }
      }

      val initial = MiniJson.obj(fx["initial"])
      var world = parseWorld(initial["world"])
      var state = createMotionState(num(initial["centerXNorm"]), num(initial["footYNorm"]))
      var maxDev = 0.0
      fun dev(actual: Double, expected: Double, where: String) {
        val d = Math.abs(actual - expected)
        if (d > maxDev) maxDev = d
        if (!(d <= tol)) fail("$name $where: actual=$actual expected=$expected |Δ|=$d > $tol")
      }

      for (stepAny in MiniJson.arr(fx["steps"])) {
        val step = MiniJson.obj(stepAny)
        val input = MiniJson.obj(step["input"])
        if (input["world"] != null) world = parseWorld(input["world"])
        val where = "atMs=${num(step["atMs"]).toLong()}"
        val r = MotionStepper.stepMotion(
          state,
          MotionStepInput(
            world, num(step["dtMs"]).toInt(), parseIntent(input["intent"]), parsePointer(input["pointer"]), rng,
            sideWalk = input["sideWalk"] as Boolean? ?: false,
          ),
        )
        state = r.state
        val f = r.output.frame
        val exp = MiniJson.obj(step["expect"])
        val ef = MiniJson.obj(exp["frame"])
        assertEquals("$name $where phase", ef["phase"], f.phase.name.lowercase())
        assertEquals("$name $where facing", num(ef["facing"]).toInt(), f.facing)
        assertEquals("$name $where platformId", ef["platformId"], f.platformId)
        dev(f.centerXNorm, num(ef["centerXNorm"]), "$where centerXNorm")
        dev(f.footYNorm, num(ef["footYNorm"]), "$where footYNorm")
        dev(f.velocityYNormPerSec, num(ef["velocityYNormPerSec"]), "$where velocityYNormPerSec")
        val es = if (ef.containsKey("side")) MiniJson.obj(ef["side"]) else null
        assertEquals("$name $where side.stage", es?.get("stage"), f.side?.stage?.name?.lowercase())
        val side = f.side
        if (es != null && side != null) {
          dev(side.elapsedMs.toDouble(), num(es["elapsedMs"]), "$where side.elapsedMs")
          dev(side.speedCatsPerSec, num(es["speedCatsPerSec"]), "$where side.speedCatsPerSec")
        }

        val expEvents = MiniJson.arr(exp["events"]).map { MiniJson.obj(it) }
        assertEquals("$name $where events 數量", expEvents.size, r.output.events.size)
        r.output.events.forEachIndexed { i, ev ->
          val e = expEvents[i]
          assertEquals("$name $where events[$i]", e.filterKeys { it != "dropHeightRatio" }, eventMap(ev))
          if (ev is MotionEvent.Landed) dev(ev.dropHeightRatio, num(e["dropHeightRatio"]), "$where Landed.dropHeightRatio")
        }

        assertEquals("$name $where rngDraws", num(exp["rngDraws"]).toInt(), draws)
        val ea = MiniJson.obj(exp["affordances"])
        val aff = MotionStepper.queryAffordances(state, world)
        assertEquals("$name $where affordances", MotionAffordances(ea["canWalk"] as Boolean, ea["canJump"] as Boolean, ea["onPlatform"] as Boolean), aff)
      }
      if (seeded == null) assertEquals("$name 亂數抽取總數", seq.size, draws)
      else assertEquals("$name 亂數抽取總數", num(MiniJson.obj(MiniJson.obj(MiniJson.arr(fx["steps"]).last())["expect"])["rngDraws"]).toInt(), draws)
      println("[L2-Kotlin] $name: maxDeviation=$maxDev")
      if (maxDev > maxDevAll) maxDevAll = maxDev
      verified++
    }
    assertEquals("實際比對檔數須等於目錄內 JSON 檔數", files.size, verified)
    println("[L2-Kotlin] verified=$verified maxDeviationAll=$maxDevAll")
  }
}
