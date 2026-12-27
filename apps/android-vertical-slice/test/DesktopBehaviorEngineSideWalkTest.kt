package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.bridge.BridgeAffordances
import com.shinuan.vslice.overlay.bridge.BridgeMotion
import com.shinuan.vslice.overlay.bridge.BridgeRequestReason
import com.shinuan.vslice.overlay.motion.MotionPhase
import com.shinuan.vslice.overlay.motion.MotionRandom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** #292 B4-B2：引擎把側走播放規則接到畫面寫入、外加高度、取消、拖曳與簡易模式。開發自測不等於獨立 QA 驗收。 */
class DesktopBehaviorEngineSideWalkTest {
  private companion object {
    /** 貓寬 340 px 時的貓圖邊長。 */
    const val SIZE = 425f
    const val MAX_LIFT = 218f / 1024f * SIZE
    const val FAST = 0.01f
    val DOCK = PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f)
    val SHELF = PerchPlatform("shelf", PerchKind.WIDGET, 0.1f, 0.9f, 0.5f)
    val STAGES = listOf(2f, 6f, 7f, 8f, 9f)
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

    /** 視窗實際呈現的腳底高度。 */
    val shownFootY: Float get() = e.footY - e.liftPx

    fun until(what: String, dt: Float = FAST, maxSec: Float = 20f, done: () -> Boolean) = apply {
      var left = maxSec
      while (!done()) {
        assertTrue("$what：$maxSec 秒內未達成（state=${e.state} local=$local）", left > 0f)
        app.tick(e, dt)
        left -= dt
      }
    }

    fun untilLocal(value: Float) = until("local $value") { local == value }

    /** 轉向側面、已跳起至少 [px]。 */
    fun airborne(px: Float = 40f) = until("離地") { local == 6f && e.liftPx > px }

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
      val r = Rig(direction = direction).untilLocal(2f)
      assertEquals("起步同一格就進起步動作", BehaviorState.WALK, r.e.state)
      assertEquals(0f, r.turn)
      val mark = r.rec.log.size
      r.untilLocal(9f)
      assertEquals(
        listOf(
          "turnDir" to facing, "localMotionIndex" to 6f, "localMotionIndex" to 7f, "localMotionIndex" to 8f, "localMotionIndex" to 9f,
        ),
        r.writes(mark),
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
    repeat(600) {
      r.app.tick(r.e, FAST)
      assertEquals(0f, r.e.liftPx, 0f)
    }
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
    assertEquals(2f, r.local)
    assertEquals(0f, r.rec.last["petTilt"])
    repeat(200) { r.app.tick(r.e, FAST) }
    assertEquals("側走期間不再寫視線", listOf(0f), r.rec.values("lookX", mark))
  }

  // ---- 時序（B4-2） ----

  @Test fun stageDurationsDoNotDependOnFrameInterval() {
    for (steps in listOf(listOf(0.001f), listOf(0.016f), listOf(0.033f), listOf(0.016f, 0.033f, 0.001f, 0.05f))) {
      val r = Rig().untilLocal(2f)
      var frame = 0

      /** 到開始邁步為止的毫秒數；期間位置不變。 */
      fun assertStandingFor(expectedMs: Double) {
        val x = r.e.centerX
        var ms = 0.0
        var dt = 0f
        while (r.local != 9f) {
          assertEquals("$steps 走步前不移動", x, r.e.centerX, 0f)
          assertTrue("$steps 逾時", ms < expectedMs * 2)
          dt = steps[frame++ % steps.size]
          r.app.tick(r.e, dt)
          ms += dt * 1000.0
        }
        assertTrue("$steps 實際 $ms ms，應為 $expectedMs", ms >= expectedMs - 1 && ms <= expectedMs + dt * 1000.0 + 1)
      }
      assertStandingFor(1500.0)
      val mark = r.rec.log.size
      while (r.local == 9f) r.app.tick(r.e, steps[frame++ % steps.size])
      assertStandingFor(1250.0)
      assertEquals("$steps 折返不經起步與站定", listOf(10f, 6f, 7f, 9f), r.locals(mark))
      assertEquals("$steps 折返只換一次朝向", listOf(-1f), r.rec.values("turnDir", mark))
    }
  }

  // ---- 外加高度（B4-5） ----

  /** 逐毫秒播完目前動作；只有 [hopMs] 期間離地，其餘時段會出現灰塵，高度須為 0。回傳最高值。 */
  private fun topLift(r: Rig, hopMs: IntRange): Float {
    val motion = r.local
    var top = 0f
    var ms = 0
    while (r.local == motion) {
      if (ms !in hopMs) assertEquals("local $motion 第 $ms ms", 0f, r.e.liftPx, 0f)
      top = maxOf(top, r.e.liftPx)
      assertTrue("貓圖不超出畫面上緣", r.shownFootY - 0.92f * SIZE >= -0.5f)
      r.app.tick(r.e, 0.001f)
      ms++
    }
    return top
  }

  private fun Rig.untilExactly(value: Float) = until("local $value", dt = 0.001f) {
    if (local != 6f && local != 10f) assertEquals("local $local 不加高", 0f, e.liftPx, 0f)
    local == value
  }

  @Test fun hopPeaksAtFullHeightAndStaysDownDuringDust() {
    val r = Rig().untilExactly(6f)
    assertEquals(MAX_LIFT, topLift(r, 98..425), SIZE / 1024f)
    r.untilExactly(10f)
    assertEquals(MAX_LIFT, topLift(r, 48..340), SIZE / 1024f)
  }

  @Test fun hopShrinksNearTopOfScreen() {
    val high = SHELF.copy(yNorm = 0.18f)
    val r = Rig(footY = 400f, platforms = listOf(high, DOCK)).untilExactly(6f)
    assertEquals("shelf", r.e.currentPlatformId)
    assertEquals(0.18f * 2400f - 0.92f * SIZE, topLift(r, 98..425), 0.5f)
  }

  // ---- 取消（B4-3） ----

  @Test fun newActionWhileRisingShowsFrontOnNextFrame() {
    val r = Rig().untilLocal(2f)
    val mark = r.rec.log.size
    r.say(FakeBridge.SIT)
    r.app.tick(r.e, FAST)
    assertEquals(BehaviorState.IDLE, r.e.state)
    r.assertFront("起步取消", coreIndex = 2f)
    assertEquals(listOf(0f), r.locals(mark))
  }

  @Test fun newActionWhileTurningShowsFrontAndLowersHop() {
    val r = Rig().airborne()
    val mark = r.rec.log.size
    r.say(FakeBridge.SIT)
    var last = r.e.liftPx
    repeat(17) {
      r.app.tick(r.e, FAST)
      assertEquals("立即切回正面", 0f, r.local)
      assertEquals(0f, r.turn)
      assertTrue("高度只降不升", r.e.liftPx <= last)
      last = r.e.liftPx
    }
    assertEquals("150 ms 內放下", 0f, last, 0f)
    r.until("坐下") { r.core == 2f }
    assertEquals("不播轉回", listOf(0f), r.locals(mark))
    r.assertFront("轉身取消", coreIndex = 2f)
  }

  @Test fun newActionOnSideTurnsBackBeforeChangingPose() {
    for (stage in listOf(7f, 8f, 9f)) {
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
      assertEquals("放手後重新起步", 2f, pressed.local)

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

  @Test fun dragStartsFromShownPosition() {
    val rising = Rig().airborne()
    val lowering = Rig().airborne().say(FakeBridge.SIT)
    lowering.app.tick(lowering.e, FAST)
    assertEquals(0f, lowering.local)
    for (r in listOf(rising, lowering)) {
      val shown = r.shownFootY
      assertTrue(r.e.liftPx > 0f)
      r.e.onDragStart()
      assertEquals(BehaviorState.DRAGGING, r.e.state)
      assertEquals("由畫面位置接手", shown, r.e.footY, 0.01f)
      assertEquals(0f, r.e.liftPx, 0f)
      r.assertFront("拖曳", coreIndex = 0f, localIndex = 3f)
      r.e.onDragEnd()
      assertEquals("放手由該位置落下", BehaviorState.FALLING, r.e.state)
      assertEquals(shown, r.e.footY, 0.01f)
      r.until("落地") { r.e.state != BehaviorState.FALLING }
      assertEquals(0.92f * 2400f, r.e.footY, 0.1f)
    }
  }

  @Test fun losingPlatformLeavesSideWithoutJump() {
    val r = Rig(footY = 1000f, platforms = listOf(SHELF, DOCK)).airborne()
    assertEquals("shelf", r.e.currentPlatformId)
    var shown = r.shownFootY
    r.e.setPlatforms(listOf(DOCK))
    assertEquals(BehaviorState.FALLING, r.e.state)
    r.assertFront("平台消失", coreIndex = 0f, localIndex = 3f)
    assertEquals("消失當下畫面位置不變", shown, r.shownFootY, 0.5f)
    repeat(17) {
      r.app.tick(r.e, FAST)
      assertTrue("只往下", r.shownFootY >= shown - 0.01f)
      shown = r.shownFootY
    }
    assertEquals(0f, r.e.liftPx, 0f)
  }

  @Test fun rotationKeepsStageAndRecalculatesRoom() {
    val r = Rig().untilExactly(6f)
    r.e.setScreen(2400f, 500f, 340f)
    assertEquals(6f, r.local)
    assertEquals(BehaviorState.WALK, r.e.state)
    assertEquals(0.92f * 500f - 0.92f * SIZE, topLift(r, 98..425), 0.5f)
    assertEquals(7f, r.local)
  }

  // ---- 走路回覆（B4-4） ----

  @Test fun anotherWalkDecisionContinuesWithoutRestart() {
    val following = mapOf(
      2f to listOf(6f, 7f, 8f, 9f), 6f to listOf(7f, 8f, 9f), 7f to listOf(8f, 9f), 8f to listOf(9f), 9f to emptyList<Float>(), 10f to listOf(6f, 7f, 9f),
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

  @Test fun reducedMotionShowsFrontAndDropsHopAtOnce() {
    val r = Rig().airborne()
    r.e.setReducedMotion(true)
    assertEquals(BehaviorState.IDLE, r.e.state)
    r.assertFront("開啟減少動態", coreIndex = 0f)
    assertEquals(0f, r.e.liftPx, 0f)

    val mark = r.rec.log.size
    r.say(FakeBridge.WALK)
    assertEquals(BehaviorState.WALK, r.e.state)
    assertEquals(1f, r.core)
    r.e.setReducedMotion(false)
    repeat(100) { r.app.tick(r.e, FAST) }
    assertEquals(BehaviorState.WALK, r.e.state)
    assertTrue("該趟維持正面", r.locals(mark).isEmpty())
    assertNotEquals(0f, r.turn)

    r.say(FakeBridge.SIT).until("坐下") { r.core == 2f }
    r.say(FakeBridge.WALK)
    assertEquals("下次起步才側走", 2f, r.local)
  }

  @Test fun simpleModeWalksSideways() {
    val r = Rig(online = false).untilLocal(2f)
    val mark = r.rec.log.size
    r.until("走完") { r.e.state == BehaviorState.IDLE }
    assertEquals(listOf(6f, 7f, 8f, 9f, 10f, 0f), r.locals(mark))
    r.assertFront("簡易模式停下", coreIndex = 0f)
  }

  @Test fun walkReplyAfterSimpleModeStopsBeforeRestarting() {
    val r = Rig(online = false).untilLocal(9f)
    r.app.online = true
    val mark = r.rec.log.size
    val draws = r.draws
    r.say(FakeBridge.WALK, BridgeRequestReason.PROBE)
    assertFalse(r.app.client.simpleMode)
    r.untilLocal(2f)
    assertEquals(listOf(10f, 0f, 2f), r.locals(mark))
    assertEquals(draws + 1, r.draws)
  }
}
