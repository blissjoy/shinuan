package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.bridge.BehaviorBridgeClient
import com.shinuan.vslice.overlay.motion.MotionRandom
import com.shinuan.vslice.overlay.motion.createSeededMotionRandom
import com.shinuan.vslice.testsupport.MiniJson
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** CatMainVM 六欄。 */
internal data class Pose(
  val core: Int = 0,
  val local: Int = 0,
  val sleeping: Boolean = false,
  val tail: Int = 0,
  val eyelid: Int = 0,
  val mouth: Int = 0,
) {
  fun json() = """{"coreAnimIndex":$core,"localMotionIndex":$local,"isSleeping":$sleeping,""" +
    """"tailStateIndex":$tail,"eyelidExprIndex":$eyelid,"mouthExprIndex":$mouth}"""
}

/** App 端目前的決策；同一個值重複回覆即為「同一識別」。 */
internal data class Answer(
  val animationId: String,
  val startedAt: Long,
  val pose: Pose = Pose(),
  val intent: String = "hold",
  val followUp: Pair<Long, Pose>? = null,
  val endsAt: Long? = null,
  val frozen: Boolean = false,
  val critical: Boolean = false,
  val returnHome: String? = null,
  val icons: List<String> = emptyList(),
  val returnReason: String? = null,
  /** 走去最愛位置：`left`／`right`。 */
  val deskSide: String? = null,
)

internal class Sent(json: String) {
  private val root = MiniJson.obj(MiniJson.parse(json))
  val seq = (root["seq"] as Double).toLong()
  val reason = root["reason"] as String
  val stimuli = MiniJson.arr(root["stimuli"]).map { MiniJson.obj(it) }
  val phase = MiniJson.obj(root["motion"])["phase"] as String
  val platformId = MiniJson.obj(root["motion"])["platformId"] as String?
  val canWalk = MiniJson.obj(root["affordances"])["canWalk"] as Boolean
  val canJump = MiniJson.obj(root["affordances"])["canJump"] as Boolean
  val destinations = MiniJson.obj(root["affordances"])["destinations"]
  val touching = root["touching"]
  val appForeground = root["appForeground"]
  /** 走去最愛位置的回報。 */
  val reached get() = stimuli.filter { it["kind"] == "destination" }.map { it["reached"] as Boolean }
  val touches get() = stimuli.filter { it["kind"] == "touch" }.map { it["region"] as String }
  val drops get() = stimuli.filter { it["kind"] == "landed" }.map { it["dropHeightRatio"] as Double }
  /** 每次落地的 `afterDrag`；沒有此欄為 null。 */
  val afterDrags get() = stimuli.filter { it["kind"] == "landed" }.map { it["afterDrag"] }
}

/** 假 App 端：以真的 [BehaviorBridgeClient] 收送，回覆排隊到下一次 [deliver] 才送達（同正式的非同步行為）。 */
internal class FakeBridge {
  private var clockMs = 0.0
  val now: Long get() = clockMs.toLong()
  val wall: Long get() = 1_767_225_600_000L + now
  val sent = ArrayList<Sent>()
  var online = true
  /** 目前決策；null＝App 不回覆。 */
  var answer: Answer? = null
  var responder: (Sent) -> Answer? = { answer }
  private val queue = ArrayDeque<String>()
  val client = BehaviorBridgeClient({ now }, { wall }, { 480 }, ::send, {})

  private fun send(json: String): Boolean {
    if (!online) return false
    val s = Sent(json)
    sent.add(s)
    responder(s)?.let { queue.add(reply(s.seq, it)) }
    return true
  }

  fun engine(
    output: BehaviorOutput,
    seed: Int = 1,
    motionRng: MotionRandom = createSeededMotionRandom("test:L2:$seed"),
  ): DesktopBehaviorEngine {
    val e = DesktopBehaviorEngine(output, client, { now }, motionRng, createSeededMotionRandom("test:L3:$seed"))
    e.setScreen(1080f, 2400f, 340f)
    return e
  }

  fun advance(sec: Float) { clockMs += sec * 1000.0 }

  fun deliver(e: DesktopBehaviorEngine) {
    while (true) e.onBridgeReply(queue.removeFirstOrNull() ?: return)
  }

  /** 送達前一幀的回覆、推進時鐘、跑一幀。 */
  fun tick(e: DesktopBehaviorEngine, dt: Float = 0.05f, raw: Float = dt) {
    deliver(e)
    advance(raw)
    e.tick(dt, raw)
  }

  fun run(e: DesktopBehaviorEngine, sec: Float) = repeat(Math.round(sec / 0.05f)) { tick(e) }

  fun until(e: DesktopBehaviorEngine, maxSec: Float = 20f, done: () -> Boolean) {
    var n = 0
    var reached = done() // 每幀只判斷一次：條件可能帶有逐幀記錄
    while (!reached && n++ < maxSec / 0.05f) {
      tick(e)
      reached = done()
    }
    assertTrue("$maxSec 秒內未達成（state=${e.state}）", reached)
  }

  fun reply(seq: Long, a: Answer): String {
    val follow = a.followUp?.let { ""","riveFollowUp":{"atMs":${it.first},"rive":${it.second.json()}}""" } ?: ""
    val home = a.returnHome?.let { ""","returnHome":"$it"""" } ?: ""
    val why = a.returnReason?.let { ""","returnReason":"$it"""" } ?: ""
    val side = a.deskSide?.let { ""","deskSide":"$it"""" } ?: ""
    val go = if (a.deskSide != null) ""","destination":"favorite"""" else ""
    return """{"schemaVersion":1,"sessionId":"${client.sessionId}","seq":$seq,""" +
      """"clockState":"${if (a.frozen) "rollback_frozen" else "ok"}","decision":{"animationId":"${a.animationId}",""" +
      """"tailState":"neutral","iconIds":[${a.icons.joinToString(",") { "\"$it\"" }}],"soundId":null,"durationMs":800,"locomotion":"none"$go},""" +
      """"isHealthCritical":${a.critical},"startedAt":${a.startedAt},"endsAt":${a.endsAt},"changed":true,""" +
      """"motionIntent":"${a.intent}","rive":${a.pose.json()}$follow$home$why$side}"""
  }

  val touches get() = sent.flatMap { it.touches }
  val drops get() = sent.flatMap { it.drops }
  val afterDrags get() = sent.flatMap { it.afterDrags }

  companion object {
    val IDLE = Answer("idle", 1)
    val SIT = Answer("sit", 2, Pose(core = 2, tail = 3))
    val SLEEP = Answer("sleep", 3, Pose(core = 3, sleeping = true, tail = 6, eyelid = 2))
    val PET = Answer("pet", 4, Pose(local = 1, tail = 1))
    val WALK = Answer("walk", 5, Pose(core = 1, tail = 1), intent = "walk")
    val JUMP = Answer("walk", 6, intent = "jump_to")
  }
}

internal class RecordingOutput : BehaviorOutput {
  val log = ArrayList<Pair<String, Float>>() // 觸發以 value=-1f 記錄
  val last = HashMap<String, Float>()
  override fun setNumber(name: String, value: Float) { log.add(name to value); last[name] = value }
  override fun setBoolean(name: String, value: Boolean) = setNumber(name, if (value) 1f else 0f)
  override fun fireTrigger(name: String) { log.add(name to -1f) }
  override fun onPosition(centerX: Float, footY: Float) {}
  fun values(name: String, from: Int = 0) = log.drop(from).filter { it.first == name }.map { it.second }
  fun blinks(from: Int = 0) = values("blinkTrigger", from).size
}

/** #325 PR-2c 批 5：引擎套用 App 端回覆、回報物理結果、觸碰本地反應與簡易模式。開發自測不等於獨立 QA 驗收。 */
class DesktopBehaviorEngineBridgeTest {
  private val shelfAndDock = listOf(
    PerchPlatform("shelf", PerchKind.WIDGET, 0.1f, 0.9f, 0.5f),
    PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f),
  )
  private val dockOnly = shelfAndDock.takeLast(1)

  private inner class Rig(answer: Answer? = FakeBridge.IDLE, seed: Int = 1, online: Boolean = true, motionRng: MotionRandom? = null) {
    val rec = RecordingOutput()
    val app = FakeBridge().also { it.answer = answer; it.online = online }
    val e = if (motionRng == null) app.engine(rec, seed) else app.engine(rec, seed, motionRng)
    fun start(footY: Float = 2400f) = apply { e.start(540f, footY) }
    fun grounded(footY: Float = 2400f) = apply {
      start(footY)
      app.until(e) { e.state == BehaviorState.IDLE || e.state == BehaviorState.WALK }
    }
    /** 換決策並等下一次每秒詢問送達。 */
    fun show(a: Answer) = apply {
      app.answer = a
      app.run(e, 1.2f)
    }
    fun pose() = Pose(
      rec.last.getValue("coreAnimIndex").toInt(), rec.last.getValue("localMotionIndex").toInt(),
      rec.last.getValue("isSleeping") == 1f, rec.last.getValue("tailStateIndex").toInt(),
      rec.last.getValue("eyelidExprIndex").toInt(), rec.last.getValue("mouthExprIndex").toInt(),
    )
  }

  // ---- 自己吃喝即回家（#370） ----

  @Test fun returnHomeWaitsForFingerAndDragThenLeavesOnce() {
    val r = Rig().grounded().show(FakeBridge.SIT)
    assertFalse("回覆沒有此欄（舊版 App）不回家", r.e.shouldGoHome(pressed = false))
    r.show(FakeBridge.SIT.copy(returnHome = "now"))
    assertFalse(r.e.shouldGoHome(pressed = true))
    r.e.onDragStart()
    assertFalse(r.e.shouldGoHome(pressed = false))
    r.e.onDragEnd()
    assertTrue(r.e.shouldGoHome(pressed = false))
    r.app.run(r.e, 2f)
    assertFalse("重複收到不再執行", r.e.shouldGoHome(pressed = false))
  }

  @Test fun returnHomeAfterActionWaitsForEndsAt() {
    val r = Rig().grounded()
    r.show(FakeBridge.SIT.copy(returnHome = "after_action", endsAt = r.app.wall + 4_000L))
    assertFalse(r.e.shouldGoHome(pressed = false))
    r.app.run(r.e, 4f)
    assertTrue(r.e.shouldGoHome(pressed = false))
  }

  /** App 在前景、貓收起時每秒輪詢一次（#421）。 */
  @Test fun pollWhileHiddenKeepsPositionAndStillReturnsHome() {
    val r = Rig().grounded().show(FakeBridge.SIT)
    val x = r.e.centerX
    val sent = r.app.sent.size
    r.app.answer = FakeBridge.SIT.copy(returnHome = "now")
    repeat(5) {
      r.app.advance(1f)
      r.e.pollWhileHidden()
      r.app.deliver(r.e)
    }
    assertTrue(r.app.sent.size > sent)
    assertEquals(x, r.e.centerX, 0f)
    assertTrue(r.e.shouldGoHome(pressed = false))
  }

  // ---- 狀態圖示（#405） ----

  @Test fun cueIconFollowsLatestReply() {
    val r = Rig().grounded().show(FakeBridge.SIT)
    assertEquals(null, r.e.cueIcon)
    r.show(FakeBridge.SIT.copy(icons = listOf("water", "fish")))
    assertEquals("water", r.e.cueIcon)
    r.e.onDragStart()
    assertEquals("拖曳中仍顯示", "water", r.e.cueIcon)
    r.e.onDragEnd()
    r.show(FakeBridge.SLEEP)
    assertEquals("sleep_zzz", r.e.cueIcon)
    r.show(FakeBridge.IDLE)
    assertEquals(null, r.e.cueIcon)
  }

  @Test fun cueIconClearsOnScreenOffAndSimpleMode() {
    val r = Rig().grounded().show(FakeBridge.SIT.copy(icons = listOf("heart")))
    r.e.clearCue()
    assertEquals(null, r.e.cueIcon)
    r.app.run(r.e, 1.2f)
    assertEquals("下一筆回覆恢復", "heart", r.e.cueIcon)
    r.app.online = false
    r.app.until(r.e) { r.app.client.simpleMode }
    assertEquals(null, r.e.cueIcon)
  }

  // ---- 套用回覆（派工包 11.2） ----

  @Test fun newDecisionSwitchesIntentAndPose() {
    val r = Rig().grounded().show(FakeBridge.WALK.copy(pose = Pose(core = 1, tail = 5)))
    assertEquals(BehaviorState.WALK, r.e.state)
    assertEquals("走路尾巴用回覆的值", Pose(core = 1, tail = 5), r.pose())
    assertNotEquals(0f, r.rec.last["turnDir"])
    r.show(FakeBridge.SLEEP)
    r.app.run(r.e, 0.5f) // 先減速停穩再換姿勢
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(FakeBridge.SLEEP.pose, r.pose())
    assertEquals(0f, r.rec.last["turnDir"])
  }

  @Test fun sameDecisionDoesNotRedrawWalkDirection() {
    var draws = 0
    val seeded = createSeededMotionRandom("test:draws")
    val r = Rig(motionRng = MotionRandom { draws++; seeded.next() }).grounded().show(FakeBridge.WALK)
    val after = draws
    val asked = r.app.sent.size
    r.app.run(r.e, 5f)
    assertTrue(r.app.sent.size >= asked + 4)
    assertEquals(after, draws)
    r.show(FakeBridge.WALK.copy(startedAt = 99))
    r.app.run(r.e, 0.5f) // 先減速停穩再重新起步
    assertEquals("新識別重抽方向", after + 1, draws)
  }

  @Test fun sameDecisionWritesOnlyChangedFieldsAndKeepsGlance() {
    val r = Rig().grounded().show(FakeBridge.SIT)
    r.app.until(r.e) { (r.rec.last["lookX"] ?: 0f) != 0f } // 張望中
    fun resend(a: Answer): List<Pair<String, Float>> {
      r.app.answer = a
      r.app.deliver(r.e)
      r.app.advance(1f)
      val req = r.app.sent.size
      r.e.tick(0.001f) // 觸發每秒詢問；此幀只推進 1 ms
      assertEquals(req + 1, r.app.sent.size)
      val beforeReply = r.rec.log.size
      r.app.deliver(r.e)
      return r.rec.log.drop(beforeReply)
    }
    assertEquals(emptyList<Pair<String, Float>>(), resend(FakeBridge.SIT))
    val half = FakeBridge.SIT.copy(pose = FakeBridge.SIT.pose.copy(eyelid = 5))
    assertEquals(listOf("eyelidExprIndex" to 5f), resend(half))
  }

  /** 走到全速且離邊緣夠遠；回傳全速時每幀的位移。 */
  private fun walkAtFullSpeed(r: Rig): Float {
    val full = 0.7f * 340f * 0.05f
    var x = r.e.centerX
    var step = 0f
    r.app.until(r.e) {
      step = Math.abs(r.e.centerX - x)
      x = r.e.centerX
      step > full * 0.99f && x > 400f && x < 680f
    }
    return step
  }

  @Test fun walkSlowsDownThenChangesPose() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    walkAtFullSpeed(r)
    r.app.answer = FakeBridge.SIT
    val steps = ArrayList<Float>()
    val cores = ArrayList<Float>()
    var x = r.e.centerX
    r.app.until(r.e) {
      steps.add(Math.abs(r.e.centerX - x))
      cores.add(r.rec.last.getValue("coreAnimIndex"))
      x = r.e.centerX
      r.e.state == BehaviorState.IDLE
    }
    assertEquals(FakeBridge.SIT.pose, r.pose())
    assertTrue("停穩前維持走路姿勢", cores.dropLast(1).all { it == 1f })
    assertTrue("停下前最後一步已經很慢：$steps", steps.last() < steps.max() * 0.35f)
    val stopped = r.e.centerX
    r.app.run(r.e, 1f)
    assertEquals(stopped, r.e.centerX, 0f)
  }

  /** 目前位置在接下來 0.5 秒（不送達新回覆）都不變。 */
  private fun assertStaysPut(r: Rig) {
    assertEquals(BehaviorState.IDLE, r.e.state)
    val x = r.e.centerX
    repeat(10) { r.e.tick(0.05f) }
    assertEquals(x, r.e.centerX, 0f)
  }

  @Test fun tapStopsWalkingBeforeAnyReply() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    walkAtFullSpeed(r)
    r.e.onTap(0.5f, 0.66f)
    assertEquals(0f, r.rec.last["coreAnimIndex"])
    assertEquals(backReaction, reaction(r))
    assertStaysPut(r)
    r.app.run(r.e, 1f) // 決策沒變：回覆到達後繼續走
    assertEquals(BehaviorState.WALK, r.e.state)
  }

  // ---- 按住時停在原地（#382 P-1～P-4） ----

  /** 按住 [sec] 秒，期間持續收到回覆，每幀都不得走路或起跳，位置不變。 */
  private fun assertHeldStill(r: Rig, sec: Float = 3f) {
    val x = r.e.centerX
    repeat(Math.round(sec / 0.05f)) {
      r.app.tick(r.e)
      assertEquals(BehaviorState.IDLE, r.e.state)
      assertEquals(x, r.e.centerX, 0f)
    }
  }

  @Test fun pressStopsMovingAndReleaseResumesAtOnce() {
    for (a in listOf(FakeBridge.WALK, FakeBridge.WALK.copy(animationId = "run_chase", intent = "run"))) {
      val r = Rig().grounded().show(a)
      r.e.setPressed(true)
      assertEquals("停下時不留走路姿勢", 0f, r.rec.last["coreAnimIndex"])
      assertHeldStill(r)
      r.e.setPressed(false)
      assertEquals(BehaviorState.WALK, r.e.state)
      assertEquals(a.pose, r.pose())
    }
    val brief = Rig().grounded().show(FakeBridge.WALK)
    brief.e.setPressed(true) // 還沒收到新回覆就放手
    brief.e.setPressed(false)
    assertEquals(BehaviorState.WALK, brief.e.state)
  }

  @Test fun pressHoldsBackNewMoveButShowsNewRestingPose() {
    for (a in listOf(FakeBridge.WALK, FakeBridge.JUMP)) {
      val r = Rig().grounded().show(FakeBridge.SIT)
      r.e.setPressed(true)
      r.app.answer = a
      assertHeldStill(r)
      assertEquals("維持原本姿勢", FakeBridge.SIT.pose, r.pose())
      r.app.answer = FakeBridge.SLEEP
      assertHeldStill(r)
      assertEquals(FakeBridge.SLEEP.pose, r.pose())
      r.e.setPressed(false)
      assertEquals("較新的決策取代保留的移動", BehaviorState.IDLE, r.e.state)
      assertEquals(FakeBridge.SLEEP.pose, r.pose())
    }
  }

  @Test fun pressWhileSlowingDownShowsNextPoseAtOnce() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    walkAtFullSpeed(r)
    r.app.answer = FakeBridge.SIT
    r.app.advance(1f)
    r.e.tick(0.001f)
    r.app.deliver(r.e)
    assertEquals(BehaviorState.WALK, r.e.state)
    r.e.setPressed(true)
    assertEquals(FakeBridge.SIT.pose, r.pose())
    assertHeldStill(r)
  }

  @Test fun pressBeforeTakeoffCancelsJumpAndReleaseJumpsOnce() {
    val r = Rig().grounded()
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_PREP }
    r.e.setPressed(true)
    assertEquals("不留蓄力姿勢", Pose(), r.pose())
    assertHeldStill(r)
    r.e.setPressed(false)
    assertEquals(BehaviorState.JUMP_PREP, r.e.state)
    var takeoffs = 0
    var last = r.e.state
    repeat(120) {
      r.app.tick(r.e)
      if (r.e.state == BehaviorState.JUMP_AIR && last != BehaviorState.JUMP_AIR) takeoffs++
      last = r.e.state
    }
    assertEquals(1, takeoffs)
  }

  @Test fun pressInAirLandsFirstThenStays() {
    val jumping = Rig().grounded()
    jumping.app.answer = FakeBridge.JUMP
    jumping.app.until(jumping.e) { jumping.e.state == BehaviorState.JUMP_AIR }
    val falling = Rig().also { it.e.setPlatforms(dockOnly); it.start(1000f) }
    falling.app.tick(falling.e)
    assertEquals(BehaviorState.FALLING, falling.e.state)
    for (r in listOf(jumping, falling)) {
      r.app.answer = FakeBridge.WALK
      val drops = r.app.drops.size
      r.e.setPressed(true)
      r.app.until(r.e) { r.e.state == BehaviorState.IDLE }
      assertEquals("照常回報落地", drops + 1, r.app.drops.size)
      assertHeldStill(r)
      r.e.setPressed(false)
      assertEquals("放手接續目前決策（格子太窄時原地表現）", FakeBridge.WALK.pose, r.pose())
    }
    assertEquals(BehaviorState.WALK, falling.e.state)
  }

  @Test fun tapAfterPressWaitsForTouchReplyInsteadOfResuming() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    r.e.setPressed(true)
    r.app.answer = FakeBridge.PET
    r.e.onTap(0.5f, 0.36f)
    r.e.setPressed(false)
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(listOf("head"), r.app.touches)
    r.app.deliver(r.e)
    assertEquals(FakeBridge.PET.pose, r.pose())
  }

  @Test fun pressThenDragDropsAndResumesNormally() {
    val r = Rig().also { it.e.setPlatforms(dockOnly) }.grounded().show(FakeBridge.WALK)
    r.e.setPressed(true)
    r.e.onDragStart()
    r.e.onDragMove(540f, 1200f)
    r.app.run(r.e, 1f)
    assertEquals(BehaviorState.DRAGGING, r.e.state)
    r.e.onDragEnd()
    r.e.setPressed(false)
    assertEquals(BehaviorState.FALLING, r.e.state)
    r.app.until(r.e) { r.e.state == BehaviorState.WALK }
  }

  @Test fun pressHoldsSimpleModeStillThenWalksAgain() {
    val r = Rig(online = false).grounded()
    r.app.until(r.e) { r.e.state == BehaviorState.WALK }
    r.e.setPressed(true)
    assertHeldStill(r, 10f)
    r.e.setPressed(false)
    r.app.until(r.e) { r.e.state == BehaviorState.WALK }
  }

  @Test fun tapStopsSimpleWalkAtOnce() {
    val r = Rig(online = false).grounded()
    r.app.until(r.e) { r.e.state == BehaviorState.WALK }
    r.app.run(r.e, 0.5f)
    r.e.onTap(0.5f, 0.66f)
    assertStaysPut(r)
  }

  @Test fun sleepReplyStopsWalkingAtOnceEvenWhileSlowingDown() {
    for (slowing in listOf(false, true)) {
      val r = Rig().grounded().show(FakeBridge.WALK)
      walkAtFullSpeed(r)
      if (slowing) {
        r.app.answer = FakeBridge.SIT
        r.app.advance(1f)
        r.e.tick(0.001f)
        r.app.deliver(r.e)
        assertEquals(BehaviorState.WALK, r.e.state)
      }
      r.app.answer = FakeBridge.SLEEP
      r.app.advance(1f)
      r.e.tick(0.001f)
      r.app.deliver(r.e)
      assertEquals(FakeBridge.SLEEP.pose, r.pose())
      assertStaysPut(r)
    }
  }

  @Test fun turningOnReducedMotionStopsWalkingAtOnce() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    walkAtFullSpeed(r)
    r.e.setReducedMotion(true)
    assertStaysPut(r)
  }

  @Test fun touchReplyStopsWalkingAtOnce() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    walkAtFullSpeed(r)
    r.app.answer = FakeBridge.PET
    r.e.onTap(0.5f, 0.36f)
    r.app.deliver(r.e)
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(FakeBridge.PET.pose, r.pose())
    val x = r.e.centerX
    r.app.run(r.e, 0.5f)
    assertEquals(x, r.e.centerX, 0f)
  }

  @Test fun turnAndTiltAreWrittenGradually() {
    val r = Rig().grounded().show(FakeBridge.WALK)
    r.app.run(r.e, 2f)
    r.app.answer = FakeBridge.IDLE.copy(startedAt = 70)
    r.app.until(r.e) { r.e.state == BehaviorState.IDLE }
    val turns = r.rec.values("turnDir")
    assertTrue("相鄰兩次寫入的轉身差：$turns", turns.zipWithNext().all { (a, b) -> Math.abs(a - b) < 0.3f })
    assertTrue(turns.any { Math.abs(it) > 0.7f })
  }

  @Test fun latestReplyDuringPhysicsIsAppliedOnlyWhenGrounded() {
    val r = Rig().grounded()
    val eatA = Answer("eat", 50, Pose(core = 4))
    r.e.onDragStart()
    r.e.onDragMove(540f, 1200f)
    val mark = r.rec.log.size
    r.show(eatA)
    r.show(FakeBridge.SLEEP)
    assertEquals("拖曳中不寫回覆的姿勢", mark, r.rec.log.size)
    r.app.responder = { null } // 落地回覆遺失：仍套用先前保留的最新回覆
    r.e.onDragEnd()
    r.app.until(r.e) { r.e.state == BehaviorState.LAND_SQUASH }
    r.app.tick(r.e)
    assertNotEquals(3f, r.rec.last["coreAnimIndex"])
    r.app.until(r.e) { r.e.state == BehaviorState.IDLE }
    assertEquals(FakeBridge.SLEEP.pose, r.pose())
    assertFalse("被較新回覆取代者不出現", 4f in r.rec.values("coreAnimIndex", mark))
  }

  @Test fun withoutReplyShowsNeutralIdle() {
    val r = Rig(answer = null).grounded()
    assertFalse(r.app.client.simpleMode)
    assertEquals(Pose(), r.pose())
    assertEquals(0f, r.rec.last["turnDir"])
  }

  @Test fun walkThatCannotStartShowsReplyPoseInPlace() {
    val r = Rig().grounded()
    r.e.setScreen(1080f, 2400f, 1200f) // 貓比平台寬，沒有可走範圍
    val x = r.e.centerX
    r.show(FakeBridge.WALK)
    r.app.run(r.e, 2f)
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(x, r.e.centerX, 0f)
    assertEquals(FakeBridge.WALK.pose, r.pose())
    assertEquals(0f, r.rec.last["turnDir"])
  }

  @Test fun lifeMotionOnlyForRestingIdleAndSit() {
    val quiet = listOf(
      FakeBridge.SLEEP, FakeBridge.PET,
      Answer("cat_loaf", 60, Pose(core = 6, eyelid = 5)), Answer("yawn", 61, Pose(mouth = 5, eyelid = 1)),
    )
    for (a in quiet) {
      val r = Rig().grounded().show(a)
      val mark = r.rec.log.size
      r.app.run(r.e, 20f)
      assertEquals(a.animationId, emptyList<Pair<String, Float>>(), r.rec.log.drop(mark))
    }
    for (a in listOf(FakeBridge.IDLE, FakeBridge.SIT.copy(pose = Pose(core = 2, tail = 6)))) {
      val r = Rig().grounded().show(a)
      val mark = r.rec.log.size
      r.app.run(r.e, 20f)
      assertTrue(a.animationId, r.rec.blinks(mark) >= 2)
      val tails = r.rec.values("tailStateIndex", mark).toSet()
      assertEquals("rest 尾巴用回覆、張望為 3", setOf(a.pose.tail.toFloat(), 3f), tails)
    }
  }

  @Test fun followUpWritesAtDueTime() {
    val r = Rig().grounded()
    val late = Pose(eyelid = 1, mouth = 5)
    r.show(Answer("waking", 70, Pose(eyelid = 5), followUp = (r.app.wall + 3000) to late))
    assertEquals(Pose(eyelid = 5), r.pose())
    r.app.run(r.e, 1.6f)
    assertEquals("未到時間", Pose(eyelid = 5), r.pose())
    r.app.run(r.e, 0.4f)
    assertEquals(late, r.pose())
  }

  @Test fun followUpIsDroppedWhenDecisionChanges() {
    val r = Rig().grounded()
    r.show(Answer("waking", 70, Pose(eyelid = 5), followUp = (r.app.wall + 3000) to Pose(eyelid = 1, mouth = 5)))
    val mark = r.rec.log.size
    r.show(FakeBridge.SIT)
    r.app.run(r.e, 4f)
    assertFalse(5f in r.rec.values("mouthExprIndex", mark))
  }

  @Test fun expiredFollowUpSkipsFirstPose() {
    val r = Rig().grounded()
    val mark = r.rec.log.size
    val late = Pose(eyelid = 1, mouth = 5)
    r.show(Answer("waking", 70, Pose(eyelid = 5), followUp = (r.app.wall - 1) to late))
    assertEquals(late, r.pose())
    assertFalse("不得閃回前段", 5f in r.rec.values("eyelidExprIndex", mark))
  }

  // ---- 跳台（11.3） ----

  @Test fun jumpDecisionJumpsOnceAndRecoversLostLanding() {
    val r = Rig().grounded()
    val before = r.app.drops.size
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_PREP }
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_AIR }
    r.app.until(r.e) { r.app.drops.size == before + 1 }
    var jumps = 0
    repeat(120) { // App 沒收到落地而持續要求同一次跳躍
      r.app.tick(r.e)
      if (r.e.state == BehaviorState.JUMP_PREP) jumps++
    }
    assertEquals("同一決策不重跳", 0, jumps)
    assertTrue("補送落地", r.app.drops.size > before + 1)
    assertTrue("自主跳躍高度一律 0", r.app.drops.all { it == 0.0 })
    r.app.answer = FakeBridge.JUMP.copy(startedAt = 999)
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_PREP }
  }

  @Test fun impossibleJumpReportsLandedWithoutCanJump() {
    val r = Rig()
    r.e.setPlatforms(dockOnly)
    r.grounded()
    val mark = r.app.sent.size
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { r.app.sent.drop(mark).any { it.reason == "landed" } }
    val landed = r.app.sent.drop(mark).first { it.reason == "landed" }
    assertEquals(listOf(0.0), landed.drops)
    assertFalse(landed.canJump)
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(Pose(), r.pose())
  }

  /** 跳不成之後平台變得可跳，但 App 沒收到落地：補送的落地仍標示不能跳，之後的詢問才恢復。 */
  @Test fun resentLandingAfterFailedJumpKeepsCanJumpFalse() {
    val r = Rig()
    r.e.setPlatforms(dockOnly)
    r.grounded()
    val mark = r.app.sent.size
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { r.app.sent.drop(mark).any { it.reason == "landed" } }
    r.e.setPlatforms(PerchGrid.createPlatforms(PerchPreset.DEFAULT))
    val later = r.app.sent.size
    r.app.until(r.e) { r.app.sent.drop(later).any { it.reason == "landed" } }
    val sent = r.app.sent.drop(later)
    assertFalse(sent.first { it.reason == "landed" }.canJump)
    assertTrue("環境本身已可跳", sent.first { it.reason == "tick" }.canJump)
  }

  @Test fun healthCriticalFlagFollowsReply() {
    val r = Rig().grounded().show(FakeBridge.SIT)
    assertEquals(0f, r.rec.last["isHealthCritical"])
    r.show(FakeBridge.SIT.copy(critical = true))
    assertEquals(1f, r.rec.last["isHealthCritical"])
    r.show(FakeBridge.SIT)
    assertEquals(0f, r.rec.last["isHealthCritical"])
  }

  // ---- 落地與拖曳回報（11.4） ----

  @Test fun dragReleaseReportsDragEndThenRealDropRatio() {
    val r = Rig()
    r.e.setPlatforms(dockOnly)
    r.grounded()
    assertEquals("啟動落地為 0", listOf(0.0), r.app.drops)
    r.e.onDragStart()
    r.e.onDragMove(540f, 1200f)
    val mark = r.app.sent.size
    r.e.onDragEnd()
    val end = r.app.sent.drop(mark).single()
    assertEquals("drag_end", end.reason)
    assertTrue(end.stimuli.isEmpty())
    r.app.until(r.e) { r.app.drops.size == 2 }
    assertEquals(0.92 - 0.5, r.app.drops.last(), 1e-3)
    assertEquals("dock", r.app.sent.last { it.reason == "landed" }.platformId)
  }

  @Test fun releaseThatLandsImmediatelyOnlyReportsLanded() {
    val r = Rig().grounded()
    r.e.onDragStart()
    r.e.onDragMove(540f, 2400f)
    val mark = r.app.sent.size
    r.e.onDragEnd()
    assertEquals(listOf("landed"), r.app.sent.drop(mark).map { it.reason })
  }

  @Test fun lostPlatformReportsRealRatioButErrorRecoveryAndRotationReportZero() {
    fun onShelf() = Rig().also { it.e.setPlatforms(shelfAndDock); it.grounded(1000f); assertEquals("shelf", it.e.currentPlatformId) }
    val lost = onShelf()
    assertEquals("啟動後落下仍為 0", listOf(0.0), lost.app.drops)
    lost.e.setPlatforms(dockOnly)
    lost.app.until(lost.e) { lost.app.drops.size == 2 }
    assertEquals(0.92 - 0.5, lost.app.drops.last(), 1e-3)

    val recovered = onShelf()
    recovered.e.recoverAfterError()
    recovered.app.until(recovered.e) { recovered.app.drops.size == 2 }
    assertEquals(0.0, recovered.app.drops.last(), 0.0)

    val rotated = onShelf()
    rotated.app.answer = FakeBridge.JUMP
    rotated.e.setPlatforms(shelfAndDock + PerchPlatform("tile", PerchKind.APP_TILE, 0.1f, 0.9f, 0.4f))
    rotated.app.until(rotated.e) { rotated.e.state == BehaviorState.JUMP_AIR }
    rotated.e.setScreen(2400f, 1080f, 340f)
    assertNotEquals(BehaviorState.JUMP_AIR, rotated.e.state)
    rotated.app.until(rotated.e) { rotated.app.drops.size == 2 }
    assertEquals(0.0, rotated.app.drops.last(), 0.0)
  }

  // ---- 拖曳放下（#405） ----

  @Test fun onlyDragReleaseLandingCarriesAfterDrag() {
    val r = Rig().also { it.e.setPlatforms(shelfAndDock) }.grounded(1000f)
    fun nextLanding(act: () -> Unit): Any? {
      val before = r.app.drops.size
      act()
      r.app.until(r.e) { r.app.drops.size > before }
      val flag = r.app.afterDrags[before]
      r.app.until(r.e) { r.e.state == BehaviorState.IDLE }
      return flag
    }
    fun dropAt(footY: Float) {
      r.e.onDragStart()
      r.e.onDragMove(540f, footY)
      r.e.onDragEnd()
    }
    assertEquals("啟動落下", listOf<Any?>(null), r.app.afterDrags)
    assertEquals("落下後著地", true, nextLanding { dropAt(1000f) })
    assertEquals("平台消失", null, nextLanding { r.e.setPlatforms(dockOnly) })
    assertEquals("放開即著地", true, nextLanding { dropAt(2400f) })
    assertEquals("錯誤復原", null, nextLanding { r.e.recoverAfterError() })
    assertEquals("再次放下", true, nextLanding { dropAt(1200f) })
    r.e.setPlatforms(PerchGrid.createPlatforms(PerchPreset.DEFAULT))
    r.app.run(r.e, 2f) // 換平台若造成落下，先落定
    assertEquals(
      "跳躍落地", null,
      nextLanding {
        r.app.answer = FakeBridge.JUMP
        r.app.until(r.e) { r.e.state == BehaviorState.JUMP_AIR }
        r.app.answer = FakeBridge.IDLE
      },
    )
  }

  @Test fun rotationLandingDoesNotCarryAfterDrag() {
    val r = Rig().also { it.e.setPlatforms(shelfAndDock) }.grounded(1000f)
    r.app.answer = FakeBridge.JUMP
    r.e.setPlatforms(shelfAndDock + PerchPlatform("tile", PerchKind.APP_TILE, 0.1f, 0.9f, 0.4f))
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_AIR }
    r.e.setScreen(2400f, 1080f, 340f)
    r.app.until(r.e) { r.app.drops.size == 2 }
    assertEquals(listOf<Any?>(null, null), r.app.afterDrags)
  }

  /** App 回覆站 1.5 秒再走 4 秒：站立期間不移動，時間到才走。 */
  @Test fun standsThenWalksAfterPutDown() {
    val r = Rig().also { it.e.setPlatforms(dockOnly) }.grounded() // 放在有空間走的地面
    var landedAt = 0L
    r.app.responder = { s ->
      if (s.afterDrags == listOf<Any?>(true)) landedAt = r.app.wall
      when {
        landedAt == 0L -> FakeBridge.SLEEP
        r.app.wall < landedAt + 1_500L -> Answer("idle", landedAt, endsAt = landedAt + 1_500L)
        else -> FakeBridge.WALK.copy(startedAt = landedAt + 1_500L, endsAt = landedAt + 5_500L)
      }
    }
    r.e.onDragStart()
    r.e.onDragMove(540f, 2000f)
    r.e.onDragEnd()
    r.app.until(r.e) { landedAt != 0L }
    val x = r.e.centerX
    while (r.app.wall < landedAt + 1_450L) {
      r.app.tick(r.e)
      assertNotEquals(BehaviorState.WALK, r.e.state)
      assertEquals(x, r.e.centerX, 0f)
    }
    r.app.until(r.e, maxSec = 0.5f) { r.e.state == BehaviorState.WALK }
    r.app.run(r.e, 2f)
    assertNotEquals(x, r.e.centerX)
  }

  // ---- 觸碰（11.5） ----

  @Test fun touchIsIgnoredWhilePhysicsOwnsPose() {
    val r = Rig().start()
    val seen = HashSet<BehaviorState>()
    fun tapQuietly() {
      val writes = r.rec.log.size
      r.e.onTap()
      assertEquals("${r.e.state}", writes, r.rec.log.size)
      seen.add(r.e.state)
    }
    tapQuietly() // 落地擠壓
    r.app.until(r.e) { r.e.state == BehaviorState.IDLE }
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_PREP }
    tapQuietly()
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_AIR }
    tapQuietly()
    r.e.onDragStart()
    r.e.onDragMove(540f, 100f)
    tapQuietly()
    r.e.onDragEnd()
    tapQuietly()
    assertEquals(
      setOf(BehaviorState.LAND_SQUASH, BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR, BehaviorState.DRAGGING, BehaviorState.FALLING),
      seen,
    )
    assertTrue(r.app.touches.isEmpty())
  }

  @Test fun everyHitIsSentAndMissIsNot() {
    val r = Rig().grounded()
    val mark = r.app.sent.size
    r.e.onTap(0.5f, 0.36f)
    r.e.onTap(0.5f, 0.66f)
    r.e.onTap(0.83f, 0.68f)
    r.e.onTap(0.83f, 0.68f)
    r.e.onTap(0.01f, 0.01f)
    assertEquals(listOf("head", "back", "tail", "tail"), r.app.touches)
    assertTrue(r.app.sent.drop(mark).all { it.reason == "touch" && it.stimuli.size == 1 })
  }

  /** 視線立即寫入；歪頭另以平滑輸出（SmoothStanceTest）。 */
  private fun reaction(r: Rig) = listOf("lookX", "lookY").map { r.rec.last[it] ?: 0f }
  private val backReaction = listOf(-0.35f, 0.15f)
  private val noReaction = listOf(0f, 0f)

  @Test fun localReactionShowsImmediatelyAndClearsAfter1500ms() {
    val r = Rig().grounded()
    r.e.onTap(0.5f, 0.66f)
    assertEquals(backReaction, reaction(r))
    r.app.run(r.e, 1.4f)
    assertEquals(backReaction, reaction(r))
    assertEquals("歪頭已平滑到位", -0.35f, r.rec.last.getValue("petTilt"), 0.05f)
    r.app.run(r.e, 0.15f)
    assertEquals(noReaction, reaction(r))
    r.app.run(r.e, 3f)
    assertEquals("歪頭回到原位", 0f, r.rec.last["petTilt"])
  }

  @Test fun sleepingOrLocalMotionSendsTouchWithoutLocalReaction() {
    for (a in listOf(FakeBridge.SLEEP, FakeBridge.PET)) {
      val r = Rig().grounded().show(a)
      val mark = r.rec.log.size
      r.e.onTap(0.6f, 0.8f) // 躺姿與一般姿勢都是背部
      assertEquals(a.animationId, mark, r.rec.log.size)
      assertEquals(listOf("back"), r.app.touches)
    }
  }

  @Test fun touchDecisionKeepsReactionButOtherNewDecisionClearsIt() {
    val r = Rig().grounded()
    r.app.answer = Answer("turn_back_angry", 80, Pose(mouth = 4))
    r.e.onTap(0.5f, 0.66f)
    r.app.deliver(r.e)
    assertEquals(4f, r.rec.last["mouthExprIndex"])
    assertEquals("觸碰所致的決策保留本地反應", backReaction, reaction(r))
    // 觸碰之後另由每秒詢問得到新決策
    r.app.answer = FakeBridge.SIT
    r.app.advance(1f)
    r.e.tick(0.001f)
    r.app.deliver(r.e)
    assertEquals(2f, r.rec.last["coreAnimIndex"])
    assertEquals(noReaction, reaction(r))
  }

  @Test fun touchWhileOfflineReactsLocallyAndIsNeverResent() {
    val r = Rig(online = false).grounded()
    assertTrue(r.app.client.simpleMode)
    r.e.onTap(0.5f, 0.66f)
    assertEquals(backReaction, reaction(r))
    r.app.online = true
    r.app.run(r.e, 5f)
    assertFalse(r.app.client.simpleMode)
    assertTrue(r.app.touches.isEmpty())
  }

  // ---- 簡易模式（11.6） ----

  @Test fun simpleModeAlternatesHoldAndWalk() {
    val r = Rig(online = false).grounded()
    val mark = r.rec.log.size
    val spans = ArrayList<Pair<BehaviorState, Int>>()
    var last = r.e.state
    var frames = 0
    repeat(500) {
      r.app.tick(r.e)
      frames++
      if (r.e.state != last) { spans.add(last to frames); last = r.e.state; frames = 0 }
    }
    assertTrue(spans.size >= 5)
    for ((s, n) in spans) { // 5 秒／3 秒，每幀 50 ms；進入走路的那一幀可能多算一幀，走路另加最多 0.35 秒減速
      val want = if (s == BehaviorState.WALK) 60..68 else 100..100
      assertTrue("$s 持續 $n 幀", n in want.first - 1..want.last + 1)
    }
    assertEquals(setOf(0f, 1f), r.rec.values("coreAnimIndex", mark).toSet())
    for (name in listOf("localMotionIndex", "isSleeping", "eyelidExprIndex", "mouthExprIndex")) {
      assertTrue(name, r.rec.values(name, mark).all { it == 0f })
    }
    r.e.onDragStart()
    r.e.onDragMove(540f, 1200f)
    assertEquals(BehaviorState.DRAGGING, r.e.state)
    r.e.onDragEnd()
    assertEquals(BehaviorState.FALLING, r.e.state)
    r.app.until(r.e) { r.e.state == BehaviorState.IDLE }
  }

  @Test fun simpleModeBlinksOnlyWhileStanding() {
    val r = Rig(online = false).grounded()
    var standing = 0
    var walking = 0
    repeat(1200) {
      val mark = r.rec.log.size
      r.app.tick(r.e)
      val moving = r.e.state == BehaviorState.WALK
      if (moving) walking += r.rec.blinks(mark) else standing += r.rec.blinks(mark)
      if (moving) assertEquals("走路時視線歸零", 0f, r.rec.last["lookX"])
    }
    assertTrue("待機會眨眼", standing > 0)
    assertEquals("走路不播生命動畫", 0, walking)
  }

  @Test fun timeoutsDegradeThenReplyReappliesSameDecisionInFull() {
    val r = Rig().grounded().show(FakeBridge.SLEEP)
    r.app.answer = null
    r.app.until(r.e) { r.app.client.simpleMode }
    assertEquals("降級改為中性待機", Pose(), r.pose())
    r.app.answer = FakeBridge.SLEEP
    r.app.until(r.e) { !r.app.client.simpleMode }
    assertEquals("probe", r.app.sent.last().reason)
    assertTrue(r.app.sent.last().stimuli.isEmpty())
    assertEquals("恢復後同一識別也完整套用", FakeBridge.SLEEP.pose, r.pose())
  }

  @Test fun recoveryDoesNotRepeatJumpAlreadyDone() {
    val r = Rig().grounded()
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { r.e.state == BehaviorState.JUMP_AIR }
    r.app.answer = null
    r.app.until(r.e) { r.app.client.simpleMode && r.e.state == BehaviorState.IDLE }
    r.app.answer = FakeBridge.JUMP
    r.app.until(r.e) { !r.app.client.simpleMode }
    repeat(60) {
      r.app.tick(r.e)
      assertNotEquals(BehaviorState.JUMP_PREP, r.e.state)
    }
  }

  @Test fun clockRollbackUsesSimpleModeUntilClockIsOk() {
    val r = Rig().grounded().show(FakeBridge.SLEEP)
    r.show(FakeBridge.SLEEP.copy(frozen = true))
    assertTrue(r.app.client.simpleMode)
    assertEquals(Pose(), r.pose())
    r.app.until(r.e) { r.e.state == BehaviorState.WALK }
    val touchesBefore = r.app.touches.size
    r.e.onTap(0.5f, 0.66f)
    assertEquals("凍結中不送觸碰", touchesBefore, r.app.touches.size)
    r.show(FakeBridge.SLEEP)
    assertFalse(r.app.client.simpleMode)
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(FakeBridge.SLEEP.pose, r.pose())
  }
}
