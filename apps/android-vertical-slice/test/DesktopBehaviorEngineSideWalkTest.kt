package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.bridge.BridgeAffordances
import com.shinuan.vslice.overlay.bridge.BridgeMotion
import com.shinuan.vslice.overlay.bridge.BridgeRequestReason
import com.shinuan.vslice.overlay.motion.MotionPhase
import com.shinuan.vslice.overlay.motion.MotionRandom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** #292 B4-B2：引擎把側走播放規則接到畫面寫入、取消、拖曳與簡易模式。開發自測不等於獨立 QA 驗收。 */
class DesktopBehaviorEngineSideWalkTest {
  private companion object {
    const val FAST = 0.01f
    val DOCK = PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f)
    val SHELF = PerchPlatform("shelf", PerchKind.WIDGET, 0.1f, 0.9f, 0.5f)
    val STAGES = listOf(6f, 8f, 9f)
  }

  /** @param direction L2 亂數固定值：小於 0.5 朝右。 */
  private class Rig(
    answer: Answer = FakeBridge.WALK,
    sideWalk: Boolean = true,
    online: Boolean = true,
    direction: Double = 0.0,
    footY: Float = 2400f,
    platforms: List<PerchPlatform> = listOf(DOCK),
  ) {
    val rec = RecordingOutput()
    var draws = 0
    val app = FakeBridge().also { it.answer = answer; it.online = online }
    val e = app.engine(rec, motionRng = MotionRandom { draws++; direction })
    private var nextStartedAt = 100L

    init {
      e.sideWalk = sideWalk
      e.setPlatforms(platforms)
      e.start(540f, footY)
    }

    val local: Float get() = rec.last.getValue("localMotionIndex")
    val core: Float get() = rec.last.getValue("coreAnimIndex")
    val turn: Float get() = rec.last.getValue("turnDir")
    val speed: Float get() = rec.last.getValue("sideWalkSpeed")

    fun until(what: String, dt: Float = FAST, maxSec: Float = 20f, done: () -> Boolean) = apply {
      var left = maxSec
      while (!done()) {
        assertTrue("$what：$maxSec 秒內未達成（state=${e.state} local=$local）", left > 0f)
        app.tick(e, dt)
        left -= dt
      }
    }

    fun untilLocal(value: Float) = until("local $value") { local == value }

    /** 轉向側面，已過 200 ms。 */
    fun turning() = untilLocal(6f).apply {
      repeat(20) { app.tick(e, FAST) }
      assertEquals(6f, local)
    }

    /** 新決策立即送達。 */
    fun say(a: Answer, reason: BridgeRequestReason = BridgeRequestReason.TICK) = apply {
      val fresh = a.copy(startedAt = nextStartedAt++)
      app.answer = fresh
      app.client.request(reason, emptyList(), BridgeMotion(MotionPhase.WALKING, "dock"), BridgeAffordances(true, false, true))
      app.deliver(e)
    }

    fun locals(from: Int) = rec.values("localMotionIndex", from)

    /** 姿勢與朝向的寫入順序。 */
    fun writes(from: Int) = rec.log.drop(from).filter { it.first in setOf("coreAnimIndex", "localMotionIndex", "turnDir") }

    fun assertFront(label: String, coreIndex: Float, localIndex: Float = 0f) {
      assertEquals("$label core", coreIndex, core)
      assertEquals("$label local", localIndex, local)
      assertEquals("$label turnDir", 0f, turn)
      assertEquals("$label sideWalkSpeed", 1f, speed)
    }
  }

  // ---- 寫入值與順序（B4-1） ----

  @Test fun entryWritesFacingBeforeSideMotion() {
    for ((direction, facing) in listOf(0.0 to 1f, 0.9 to -1f)) {
      val r = Rig(direction = direction).untilLocal(6f)
      assertEquals("起步同一格就進轉身動作", BehaviorState.WALK, r.e.state)
      r.untilLocal(9f)
      assertEquals(
        listOf("turnDir" to facing, "localMotionIndex" to 6f, "localMotionIndex" to 8f, "localMotionIndex" to 9f),
        r.writes(0).takeLast(4),
      )
      assertEquals(0f, r.core)
    }
  }

  @Test fun exitReturnsToFrontBeforeClearingFacingThenRestoresPose() {
    val r = Rig().untilLocal(9f)
    val mark = r.rec.log.size
    r.say(FakeBridge.SIT).until("坐下") { r.core == 2f }
    assertEquals(
      listOf("localMotionIndex" to 10f, "localMotionIndex" to 0f, "turnDir" to 0f, "coreAnimIndex" to 1f, "coreAnimIndex" to 2f),
      r.writes(mark),
    )
    repeat(5) { r.app.tick(r.e, FAST) }
    r.assertFront("離開後不得再出現轉身", coreIndex = 2f)
  }

  @Test fun strideSpeedMatchesTravelAndResetsOnExit() {
    val r = Rig().untilLocal(9f)
    var top = 0f
    r.until("到邊") {
      if (r.local == 9f) top = maxOf(top, r.speed)
      r.local == 10f
    }
    assertEquals(0.7f * 0.8f * 1024f / 456f, top, 1e-3f)
    assertEquals(1f, r.speed)
  }

  @Test fun disabledSideWalkNeverShowsSideMotion() {
    val r = Rig(sideWalk = false)
    r.until("走路") { r.e.state == BehaviorState.WALK }
    assertEquals(1f, r.core)
    val mark = r.rec.log.size
    repeat(600) { r.app.tick(r.e, FAST) }
    assertTrue(r.locals(mark).isEmpty())
    assertEquals(listOf(SIDE_WALK_SPEED_DEFAULT), r.rec.values("sideWalkSpeed"))
  }

  @Test fun touchReactionEndsWhenSideWalkStarts() {
    val r = Rig(FakeBridge.IDLE)
    r.until("站立") { r.e.state == BehaviorState.IDLE }
    r.e.onTap(0.83f, 0.68f)
    assertEquals(0.9f, r.rec.last["lookX"])
    val mark = r.rec.log.size
    r.say(FakeBridge.WALK)
    assertEquals(6f, r.local)
    assertEquals(0f, r.rec.last["petTilt"])
    repeat(200) { r.app.tick(r.e, FAST) }
    assertEquals("側走期間不再寫視線", listOf(0f), r.rec.values("lookX", mark))
  }

  // ---- 時序（B4-2） ----

  @Test fun stageDurationsDoNotDependOnFrameInterval() {
    for (steps in listOf(listOf(0.001f), listOf(0.016f), listOf(0.033f), listOf(0.016f, 0.033f, 0.001f, 0.05f))) {
      val r = Rig().untilLocal(6f)
      val footY = r.e.footY
      var frame = 0

      /** 到開始邁步為止的毫秒數；期間位置不變。 */
      fun assertStandingFor(expectedMs: Double) {
        val x = r.e.centerX
        var ms = 0.0
        var dt = 0f
        while (r.local != 9f) {
          assertEquals("$steps 走步前不移動", x, r.e.centerX, 0f)
          assertEquals("$steps 腳不離地", footY, r.e.footY, 0f)
          assertTrue("$steps 逾時", ms < expectedMs * 2)
          dt = steps[frame++ % steps.size]
          r.app.tick(r.e, dt)
          ms += dt * 1000.0
        }
        assertTrue("$steps 實際 $ms ms，應為 $expectedMs", ms >= expectedMs - 1 && ms <= expectedMs + dt * 1000.0 + 1)
      }
      assertStandingFor(600.0)
      val mark = r.rec.log.size
      while (r.local == 9f) r.app.tick(r.e, steps[frame++ % steps.size])
      assertStandingFor(900.0)
      assertEquals("$steps 折返不經站定", listOf(10f, 6f, 9f), r.locals(mark))
      assertEquals("$steps 折返只換一次朝向", listOf(-1f), r.rec.values("turnDir", mark))
    }
  }

  // ---- 取消（B4-3） ----

  @Test fun newActionAtTurnStartShowsFrontOnNextFrame() {
    val r = Rig().untilLocal(6f)
    val mark = r.rec.log.size
    r.say(FakeBridge.SIT)
    r.app.tick(r.e, FAST)
    assertEquals(BehaviorState.IDLE, r.e.state)
    r.assertFront("剛轉身就取消", coreIndex = 2f)
    assertEquals(listOf(0f), r.locals(mark))
  }

  @Test fun newActionWhileTurningShowsFrontInPlace() {
    val r = Rig().turning()
    val mark = r.rec.log.size
    val x = r.e.centerX
    val footY = r.e.footY
    r.say(FakeBridge.SIT)
    repeat(17) {
      r.app.tick(r.e, FAST)
      assertEquals("立即切回正面", 0f, r.local)
      assertEquals(0f, r.turn)
      assertEquals(x, r.e.centerX, 0f)
      assertEquals("腳不離地", footY, r.e.footY, 0f)
    }
    r.until("坐下") { r.core == 2f }
    assertEquals("不播轉回", listOf(0f), r.locals(mark))
    r.assertFront("轉身取消", coreIndex = 2f)
  }

  @Test fun newActionOnSideTurnsBackBeforeChangingPose() {
    for (stage in listOf(8f, 9f)) {
      val r = Rig().untilLocal(stage)
      val mark = r.rec.log.size
      r.say(FakeBridge.SIT).untilLocal(10f)
      val x = r.e.centerX
      var ms = 0f
      while (r.local == 10f) {
        r.app.tick(r.e, FAST)
        ms += FAST * 1000f
      }
      assertEquals("local $stage 轉回時間", 450f, ms, 11f)
      assertEquals(x, r.e.centerX, 0f)
      assertEquals(listOf(10f, 0f), r.locals(mark))
      r.assertFront("local $stage", coreIndex = 2f)
    }
  }

  @Test fun onlyLatestActionAppliesAfterTurningBack() {
    val r = Rig().untilLocal(9f).say(FakeBridge.SIT).untilLocal(10f)
    val mark = r.rec.log.size
    r.say(FakeBridge.PET)
    r.say(Answer("cat_loaf", 0, Pose(core = 6)))
    assertEquals("轉回途中不換姿勢", 10f, r.local)
    r.until("趴下") { r.core == 6f }
    assertEquals("較早的動作不得出現", listOf(1f, 6f), r.rec.values("coreAnimIndex", mark))
    assertEquals(listOf(0f), r.locals(mark))
  }

  @Test fun touchPressAndSleepStopAtOnce() {
    for (stage in STAGES + 10f) {
      val tapped = Rig().untilLocal(stage)
      tapped.e.onTap(0.5f, 0.66f)
      assertEquals(BehaviorState.IDLE, tapped.e.state)
      tapped.assertFront("local $stage 點擊", coreIndex = 0f)
      assertEquals(1, tapped.app.touches.size)

      val pressed = Rig().untilLocal(stage)
      pressed.e.setPressed(true)
      assertEquals(BehaviorState.IDLE, pressed.e.state)
      pressed.assertFront("local $stage 按住", coreIndex = 0f)
      pressed.e.setPressed(false)
      assertEquals("放手後重新起步", 6f, pressed.local)

      val asleep = Rig().untilLocal(stage).say(FakeBridge.SLEEP)
      assertEquals(BehaviorState.IDLE, asleep.e.state)
      asleep.assertFront("local $stage 睡覺", coreIndex = 3f)
      assertEquals(1f, asleep.rec.last["isSleeping"])
    }
  }

  @Test fun tapUsesMirroredRegionWhenFacingLeft() {
    // (0.29, 0.38) 朝左時是頭，朝右時落在尾巴與背之外
    val left = Rig(direction = 0.9).untilLocal(9f)
    left.e.onTap(0.29f, 0.38f)
    assertEquals(listOf("head"), left.app.touches)
    val right = Rig().untilLocal(9f)
    right.e.onTap(0.29f, 0.38f)
    assertTrue(right.app.touches.isEmpty())
    assertEquals("沒點到貓不中斷", BehaviorState.WALK, right.e.state)
  }

  @Test fun dragWhileTurningStartsInPlace() {
    val cancelled = Rig().turning().say(FakeBridge.SIT)
    cancelled.app.tick(cancelled.e, FAST)
    assertEquals(0f, cancelled.local)
    for (r in listOf(Rig().turning(), cancelled)) {
      val footY = r.e.footY
      r.e.onDragStart()
      assertEquals(BehaviorState.DRAGGING, r.e.state)
      assertEquals("由目前位置接手", footY, r.e.footY, 0.01f)
      r.assertFront("拖曳", coreIndex = 0f, localIndex = 3f)
      r.e.onDragMove(540f, 1500f)
      r.e.onDragEnd()
      assertEquals("放手後落下", BehaviorState.FALLING, r.e.state)
      r.until("落地") { r.e.state != BehaviorState.FALLING }
      assertEquals(0.92f * 2400f, r.e.footY, 0.1f)
    }
  }

  @Test fun losingPlatformLeavesSideWithoutJump() {
    val r = Rig(footY = 1000f, platforms = listOf(SHELF, DOCK)).turning()
    assertEquals("shelf", r.e.currentPlatformId)
    var footY = r.e.footY
    r.e.setPlatforms(listOf(DOCK))
    assertEquals(BehaviorState.FALLING, r.e.state)
    r.assertFront("平台消失", coreIndex = 0f, localIndex = 3f)
    assertEquals("消失當下畫面位置不變", footY, r.e.footY, 0.5f)
    repeat(17) {
      r.app.tick(r.e, FAST)
      assertTrue("只往下", r.e.footY >= footY - 0.01f)
      footY = r.e.footY
    }
  }

  @Test fun rotationKeepsStage() {
    val r = Rig().turning()
    r.e.setScreen(2400f, 500f, 340f)
    assertEquals(6f, r.local)
    assertEquals(BehaviorState.WALK, r.e.state)
    assertEquals(0.92f * 500f, r.e.footY, 0.1f)
    r.untilLocal(8f)
  }

  // ---- 走路回覆（B4-4） ----

  @Test fun anotherWalkDecisionContinuesWithoutRestart() {
    val following = mapOf(
      6f to listOf(8f, 9f), 8f to listOf(9f), 9f to emptyList<Float>(), 10f to listOf(6f, 9f),
    )
    for ((stage, rest) in following) {
      val r = Rig().untilLocal(stage)
      val mark = r.rec.log.size
      val draws = r.draws
      r.say(FakeBridge.WALK.copy(pose = Pose(core = 1, tail = 2)))
      assertEquals("local $stage", stage, r.local)
      r.untilLocal(9f)
      assertEquals("local $stage 不重抽方向", draws, r.draws)
      assertEquals("local $stage 照原階段走完", rest, r.locals(mark))
      assertTrue("側走期間不寫走路姿勢", r.rec.values("coreAnimIndex", mark).isEmpty())
      assertEquals("其他欄位照新回覆", 2f, r.rec.last["tailStateIndex"])
      r.say(FakeBridge.SIT).until("坐下") { r.core == 2f }
      r.assertFront("local $stage 離開", coreIndex = 2f)
    }
  }

  // ---- 減少動態、簡易模式 ----

  @Test fun reducedMotionStopsAtOnceAndStaysPut() {
    val r = Rig().turning()
    r.e.setReducedMotion(true)
    assertEquals(BehaviorState.IDLE, r.e.state)
    r.assertFront("開啟減少動態", coreIndex = 0f)

    val x = r.e.centerX
    for (a in listOf(FakeBridge.WALK, FakeBridge.WALK.copy(intent = "run"))) {
      r.say(a)
      repeat(100) { r.app.tick(r.e, FAST) }
      assertEquals(BehaviorState.IDLE, r.e.state)
      r.assertFront("不走也不原地踏步", coreIndex = 0f)
      assertEquals(x, r.e.centerX, 0f)
    }
    r.say(FakeBridge.SIT)
    assertEquals("靜止姿勢照換", 2f, r.core)

    r.say(FakeBridge.WALK)
    r.e.setReducedMotion(false)
    r.untilLocal(6f)
    assertEquals("關閉後恢復走路", BehaviorState.WALK, r.e.state)
  }

  @Test fun reducedMotionStaysPutInSimpleMode() {
    val r = Rig(online = false)
    r.e.setReducedMotion(true)
    r.until("站定") { r.e.state == BehaviorState.IDLE }
    val x = r.e.centerX
    repeat(1200) { r.app.tick(r.e, 0.05f) }
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(x, r.e.centerX, 0f)
  }

  @Test fun simpleModeWalksSideways() {
    val r = Rig(online = false).untilLocal(6f)
    val mark = r.rec.log.size
    r.until("走完") { r.e.state == BehaviorState.IDLE }
    // 3 秒內會走到邊並開始折返，時間到時停在正面
    assertEquals(listOf(8f, 9f, 10f, 6f, 0f), r.locals(mark))
    r.assertFront("簡易模式停下", coreIndex = 0f)
  }

  @Test fun walkReplyAfterSimpleModeStopsBeforeRestarting() {
    val r = Rig(online = false).untilLocal(9f)
    r.app.online = true
    val mark = r.rec.log.size
    val draws = r.draws
    r.say(FakeBridge.WALK, BridgeRequestReason.PROBE)
    assertFalse(r.app.client.simpleMode)
    r.untilLocal(6f)
    assertEquals(listOf(10f, 0f, 6f), r.locals(mark))
    assertEquals(draws + 1, r.draws)
  }
}
