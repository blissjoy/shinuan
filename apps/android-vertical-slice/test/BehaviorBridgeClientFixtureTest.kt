package com.shinuan.vslice.overlay.bridge

import com.shinuan.vslice.overlay.TouchRegion
import com.shinuan.vslice.overlay.motion.MotionPhase
import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * #325 PR-2c 批 4：Kotlin BehaviorBridgeClient 通過 tests/fixtures/behavior-layer/bridge/ 內 `side == "client"` 之案例。
 * 步驟格式與判定順序以 test/behavior-bridge-fixtures.test.ts 檔頭註解為準。開發自測不等於獨立 QA 驗收。
 */
class BehaviorBridgeClientFixtureTest {
  private class Harness(val sessionId: String, private val wallStart: Long, tz: Int) {
    var uptime = 0L
    var wallSkew = 0L
    var sendResult = true
    val sent = ArrayList<String>()
    val logs = ArrayList<String>()
    val traces = ArrayList<String>()
    val client = BehaviorBridgeClient(
      uptimeMs = { uptime },
      wallMs = { wall() },
      tzMinutes = { tz },
      send = { sent.add(it); sendResult },
      log = { logs.add(it) },
      sessionId = sessionId,
      trace = { traces.add(it) },
    )

    fun wall() = wallStart + uptime + wallSkew
  }

  private fun long(v: Any?): Long = (v as Double).toLong()

  private fun stimulus(v: Any?): BridgeStimulus {
    val o = MiniJson.obj(v)
    return when (val kind = o["kind"] as String) {
      "touch" -> BridgeStimulus.Touch(TouchRegion.valueOf((o["region"] as String).uppercase()))
      "landed" -> BridgeStimulus.Landed(o["dropHeightRatio"] as Double, o["afterDrag"] == true)
      else -> throw IllegalArgumentException("未知刺激：$kind")
    }
  }

  private fun write(v: Any?): String = when (v) {
    null -> "null"
    is String -> "\"" + v.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
    is Double -> if (v == Math.floor(v)) v.toLong().toString() else v.toString()
    is Boolean -> v.toString()
    is List<*> -> v.joinToString(",", "[", "]") { write(it) }
    is Map<*, *> -> v.entries.joinToString(",", "{", "}") { write(it.key) + ":" + write(it.value) }
    else -> throw IllegalArgumentException("無法序列化：$v")
  }

  private fun runFixture(fx: Map<String, Any?>) {
    val name = fx["name"] as String
    val initial = MiniJson.obj(fx["initial"])
    val clock = MiniJson.obj(initial["clock"])
    val h = Harness(initial["sessionId"] as String, long(clock["wallMs"]), long(clock["timezoneOffsetMinutes"]).toInt())
    MiniJson.arr(fx["steps"]).forEachIndexed { index, raw ->
      val step = MiniJson.obj(raw)
      val at = "$name 第 $index 步"
      val want = step["expect"]?.let { MiniJson.obj(it) } ?: emptyMap()
      h.uptime = long(step["atUptimeMs"])
      when {
        "request" in step -> {
          val r = MiniJson.obj(step["request"])
          val motion = MiniJson.obj(r["motion"])
          val aff = MiniJson.obj(r["affordances"])
          h.sendResult = step["sendResult"] != false
          val before = h.sent.size
          h.client.request(
            BridgeRequestReason.values().first { it.wire == r["reason"] },
            MiniJson.arr(r["stimuli"]).map { stimulus(it) },
            BridgeMotion(MotionPhase.valueOf((motion["phase"] as String).uppercase()), motion["platformId"] as String?),
            BridgeAffordances(aff["canWalk"] as Boolean, aff["canJump"] as Boolean, aff["onPlatform"] as Boolean),
          )
          assertEquals("$at 應送出一次", before + 1, h.sent.size)
          assertEquals(at, want["request"], MiniJson.parse(h.sent.last()))
        }
        "reply" in step -> {
          val outcome = h.client.onReply(write(step["reply"]))
          if ("applied" in want) assertEquals(at, want["applied"], outcome is BridgeReplyOutcome.Applied)
          if ("dropped" in want) {
            assertEquals(at, want["dropped"], (outcome as? BridgeReplyOutcome.Dropped)?.reason?.name)
          }
        }
        step["timeoutCheck"] == true -> {
          assertEquals(at, MiniJson.arr(want["timedOut"]).map { long(it) }, h.client.checkTimeouts())
        }
        step["schedulerCheck"] == true -> assertEquals(at, want["due"], h.client.dueReason()?.wire)
        else -> throw IllegalArgumentException("$at：未知步驟")
      }
      if ("mode" in want) assertEquals(at, want["mode"], h.client.mode.name)
      if ("simpleMode" in want) assertEquals(at, want["simpleMode"], h.client.simpleMode)
    }
  }

  @Test
  fun allClientFixturesPass() {
    val dir = File("../../../../tests/fixtures/behavior-layer/bridge")
    val fixtures = (dir.listFiles { f -> f.name.endsWith(".json") } ?: emptyArray())
      .sortedBy { it.name }
      .map { MiniJson.obj(MiniJson.parse(it.readText(Charsets.UTF_8))) }
      .filter { it["side"] == "client" }
    assertEquals("client fixture 須恰好 13 檔", 13, fixtures.size)
    fixtures.forEach {
      assertEquals(1.0, it["schemaVersion"])
      assertEquals("BRIDGE", it["layer"])
      runFixture(it)
    }
  }

  // --- fixture 未涵蓋之客戶端行為 ---

  private val motion = BridgeMotion(MotionPhase.GROUNDED, null)
  private val affordances = BridgeAffordances(canWalk = true, canJump = false, onPlatform = true)

  private fun harness() = Harness("overlay:1", 1_000_000L, 480)

  private fun Harness.ask(
    reason: BridgeRequestReason,
    stimuli: List<BridgeStimulus> = emptyList(),
  ) = client.request(reason, stimuli, motion, affordances)

  private fun reply(seq: Long, endsAt: Long?, extra: String = "", session: String = "overlay:1"): String {
    val rive = """{"coreAnimIndex":6,"localMotionIndex":0,"isSleeping":false,"tailStateIndex":1,"eyelidExprIndex":2,"mouthExprIndex":3}"""
    return """{"schemaVersion":1,"sessionId":"$session","seq":$seq,"clockState":"ok",""" +
      """"decision":{"animationId":"waking","tailState":"neutral","iconIds":["a"],"soundId":null,"durationMs":800,"locomotion":"none"},""" +
      """"isHealthCritical":false,"startedAt":1000000,"endsAt":${endsAt ?: "null"},"changed":true,"motionIntent":"jump_to","rive":$rive$extra}"""
  }

  private fun Harness.applied(json: String) = client.onReply(json) as BridgeReplyOutcome.Applied

  @Test
  fun tickEverySecond() {
    val h = harness()
    assertEquals(BridgeRequestReason.TICK, h.client.dueReason())
    h.ask(BridgeRequestReason.TICK)
    h.uptime = 999
    assertNull(h.client.dueReason())
    h.uptime = 1000
    assertEquals(BridgeRequestReason.TICK, h.client.dueReason())
  }

  @Test
  fun animEndFiresOnceAndIgnoresWallJumps() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    h.uptime = 10
    val endsAt = h.wall() + 500
    assertEquals(510L, h.applied(reply(1, endsAt)).endsAtUptimeMs)
    h.wallSkew = 3_600_000
    assertNull(h.client.dueReason())
    h.ask(BridgeRequestReason.TICK)
    assertEquals("同一 endsAt 不重新換算", 510L, h.applied(reply(2, endsAt)).endsAtUptimeMs)
    h.uptime = 509
    assertNull(h.client.dueReason())
    h.uptime = 510
    assertEquals(BridgeRequestReason.ANIM_END, h.client.dueReason())
    h.ask(BridgeRequestReason.ANIM_END)
    assertNull("已送過的 endsAt 不再排程", h.applied(reply(3, endsAt)).endsAtUptimeMs)
    assertNull(h.client.dueReason())
  }

  @Test
  fun nullEndsAtIsNotScheduled() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    assertNull(h.applied(reply(1, null)).endsAtUptimeMs)
    h.uptime = 999
    assertNull(h.client.dueReason())
  }

  @Test
  fun iconChangeAsksOnceWhenDue() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    h.applied(reply(1, null, ""","iconChangesAt":1000300"""))
    h.uptime = 299
    assertNull(h.client.dueReason())
    h.uptime = 300
    assertEquals(BridgeRequestReason.TICK, h.client.dueReason())
    h.ask(BridgeRequestReason.TICK)
    assertNull("送出後不重複詢問", h.client.dueReason())
    h.applied(reply(2, null))
    h.uptime = 1299
    assertNull(h.client.dueReason())
  }

  @Test
  fun riveFollowUpIsParsedAndConverted() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    val rive = """{"coreAnimIndex":0,"localMotionIndex":0,"isSleeping":false,"tailStateIndex":0,"eyelidExprIndex":4,"mouthExprIndex":5}"""
    val out = h.applied(reply(1, null, ""","riveFollowUp":{"atMs":1000800,"rive":$rive}"""))
    assertEquals(800L, out.riveFollowUpAtUptimeMs)
    assertEquals(4, out.reply.riveFollowUp?.rive?.eyelidExprIndex)
    assertEquals(BridgeMotionIntent.JUMP_TO, out.reply.motionIntent)
    assertEquals(6, out.reply.rive.coreAnimIndex)
  }

  @Test
  fun invalidRepliesAreDroppedWithoutThrowing() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    val valid = reply(1, null)
    val broken = listOf(
      "", "{", "[]", "null", "{}", valid.dropLast(1), "$valid x", "[".repeat(100_000),
      valid.replace(""""seq":1""", """"seq":"1""""),
      valid.replace(""""seq":1""", """"seq":1.5"""),
      valid.replace(""","endsAt":null""", ""),
      valid.replace(""""motionIntent":"jump_to"""", """"motionIntent":"fly""""),
      valid.replace(""""isSleeping":false,""", ""),
      valid.replace(""","changed":true""", ""","changed":true,"riveFollowUp":{}"""),
    )
    for (json in broken) {
      val out = h.client.onReply(json)
      assertEquals(json.take(80), BridgeDropReason.INVALID, (out as BridgeReplyOutcome.Dropped).reason)
    }
    assertEquals(BridgeMode.NORMAL, h.client.mode)
    assertTrue("無效回覆不影響後續有效回覆", h.client.onReply(valid) is BridgeReplyOutcome.Applied)
  }

  @Test
  fun degradedDropsTouchAndProbesWithoutStimuli() {
    val h = harness()
    h.sendResult = false
    h.ask(BridgeRequestReason.TICK)
    h.sendResult = true
    val count = h.sent.size
    assertNull(h.ask(BridgeRequestReason.TOUCH, listOf(BridgeStimulus.Touch(TouchRegion.HEAD))))
    assertNull(h.ask(BridgeRequestReason.TICK))
    assertEquals(count, h.sent.size)
    h.uptime = 2000
    val seq = h.ask(BridgeRequestReason.PROBE, listOf(BridgeStimulus.Landed(0.5)))
    assertEquals(2L, seq)
    assertEquals(emptyList<Any?>(), MiniJson.obj(MiniJson.parse(h.sent.last()))["stimuli"])
    h.applied(reply(2, null))
    assertEquals(
      listOf("BRIDGE_DEGRADED enter reason=NO_REACT_INSTANCE", "BRIDGE_DEGRADED exit reason=REPLY"),
      h.logs,
    )
  }

  @Test
  fun traceRecordsRttAndTimeoutsWithoutContent() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    h.uptime = 12
    h.applied(reply(1, null))
    h.client.onReply(reply(1, null))
    h.ask(BridgeRequestReason.TICK)
    h.uptime = 500
    h.client.checkTimeouts()
    h.client.onReply("{")
    assertEquals(
      listOf(
        "BRIDGE seq=1 rtt=12 applied=true mode=NORMAL",
        "BRIDGE seq=1 rtt=12 applied=false reason=NOT_NEWER mode=NORMAL",
        "BRIDGE_TIMEOUT seq=2 mode=NORMAL",
        "BRIDGE seq=-1 rtt=-1 applied=false reason=INVALID mode=NORMAL",
      ),
      h.traces,
    )
    assertEquals(emptyList<String>(), h.logs)
  }

  @Test
  fun traceIgnoresSeqFromAnotherSession() {
    val h = harness()
    h.ask(BridgeRequestReason.TICK)
    h.uptime = 12
    h.client.onReply(reply(1, null).replace(h.sessionId, "old-session"))
    assertEquals(listOf("BRIDGE seq=-1 rtt=-1 applied=false reason=SESSION_MISMATCH mode=NORMAL"), h.traces)
  }

  @Test
  fun landedStimulusAndPlatformIdSerialize() {
    val h = harness()
    h.client.request(
      BridgeRequestReason.LANDED,
      listOf(BridgeStimulus.Landed(0.25)),
      BridgeMotion(MotionPhase.LANDING_SQUASH, "p\"1\\\n"),
      affordances,
    )
    val o = MiniJson.obj(MiniJson.parse(h.sent.single()))
    assertEquals(mapOf("phase" to "landing_squash", "platformId" to "p\"1\\\n"), o["motion"])
    assertEquals(listOf(mapOf("kind" to "landed", "dropHeightRatio" to 0.25)), o["stimuli"])
  }

  @Test
  fun landedAfterDragSerializes() {
    val h = harness()
    h.ask(BridgeRequestReason.LANDED, listOf(BridgeStimulus.Landed(0.25, afterDrag = true)))
    val o = MiniJson.obj(MiniJson.parse(h.sent.single()))
    assertEquals(listOf(mapOf("kind" to "landed", "dropHeightRatio" to 0.25, "afterDrag" to true)), o["stimuli"])
  }
}
