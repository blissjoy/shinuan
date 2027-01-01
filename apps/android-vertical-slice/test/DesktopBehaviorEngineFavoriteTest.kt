package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #431：臥息前走去桌面最愛位置、打盹的反應、觸碰與前景的回報。開發自測不等於獨立 QA 驗收。 */
class DesktopBehaviorEngineFavoriteTest {
  private companion object {
    val DOCK = PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f)
    val LEFT_SHELF = PerchPlatform("shelf", PerchKind.WIDGET, 0f, 0.45f, 0.5f)
    val NAP = Answer("nap", 20, Pose(core = 21, tail = 6, eyelid = 2))
    fun go(side: String, startedAt: Long = 10) =
      Answer("walk", startedAt, Pose(core = 1, tail = 1), intent = "walk", deskSide = side)
  }

  private class Rig(platforms: List<PerchPlatform> = listOf(DOCK), x: Float = 540f, footY: Float = 2400f, side: Boolean = true) {
    val rec = RecordingOutput()
    val app = FakeBridge().also { it.answer = FakeBridge.IDLE }
    val e = app.engine(rec)
    val reached get() = app.sent.flatMap { it.reached }

    init {
      e.sideWalk = side
      e.setPlatforms(platforms)
      e.start(x, footY)
      app.until(e) { e.state == BehaviorState.IDLE }
      app.run(e, 1.2f)
    }

    fun show(a: Answer) = apply {
      app.answer = a
      app.run(e, 1.2f)
    }
  }

  @Test fun walksToTheAskedSideAndReportsOnce() {
    for (sideWalk in listOf(true, false)) for (side in listOf("left", "right")) {
      val r = Rig(side = sideWalk).show(go(side))
      assertEquals(BehaviorState.WALK, r.e.state)
      r.app.until(r.e, 40f) { r.reached.isNotEmpty() }
      assertTrue("$side：${r.e.centerX}", if (side == "left") r.e.centerX < 300f else r.e.centerX > 780f)
      val x = r.e.centerX
      r.app.run(r.e, 3f) // App 尚未換決策也不重走、不重報
      assertEquals(listOf(true), r.reached)
      assertEquals(x, r.e.centerX, 0f)
    }
  }

  /** 側走到盡頭先播完轉回正面，才換成新回覆的姿勢；等待期間不回到走路姿勢。 */
  @Test fun turnsToTheFrontBeforeTheNextPose() {
    val r = Rig().show(go("left"))
    r.app.until(r.e, 40f) { r.reached.isNotEmpty() }
    assertEquals("還在轉身", BehaviorState.WALK, r.e.state)
    r.app.answer = NAP
    r.app.run(r.e, 0.2f)
    assertEquals(BehaviorState.WALK, r.e.state)
    r.show(NAP)
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(21f, r.rec.last["coreAnimIndex"])
  }

  @Test fun doesNotStepInPlaceAfterArriving() {
    val r = Rig().show(go("left"))
    r.app.until(r.e, 40f) { r.reached.isNotEmpty() }
    r.app.run(r.e, 3f) // App 仍回同一個走路決策
    assertEquals(0f, r.rec.last["coreAnimIndex"])
  }

  @Test fun reducedMotionNeverJumps() {
    val r = Rig(PerchGrid.createPlatforms(PerchPreset.DEFAULT))
    assertEquals(true, r.app.sent.last().canJump)
    r.e.setReducedMotion(true)
    r.app.run(r.e, 1.2f)
    assertEquals(false, r.app.sent.last().canJump)
    val foot = r.e.footY
    r.show(FakeBridge.JUMP) // 設定剛改、回覆已在路上
    assertEquals(BehaviorState.IDLE, r.e.state)
    assertEquals(foot, r.e.footY, 0f)
  }

  @Test fun releaseCausedByOpeningTheAppReportsForeground() {
    val r = Rig()
    r.e.onDragStart()
    r.e.onAppForeground()
    r.e.onDragEnd()
    assertEquals(true, r.app.sent.last().appForeground)
  }

  @Test fun alreadyThereReportsWithoutWalking() {
    val r = Rig().show(go("left"))
    r.app.until(r.e, 40f) { r.reached.isNotEmpty() }
    r.show(FakeBridge.SIT)
    val x = r.e.centerX
    r.show(go("left", startedAt = 11))
    assertEquals(listOf(true, true), r.reached)
    assertEquals(x, r.e.centerX, 0f)
  }

  @Test fun platformOnTheOtherSideIsUnreachable() {
    val r = Rig(listOf(LEFT_SHELF, DOCK), x = 240f, footY = 1200f).show(go("right"))
    assertEquals(listOf(false), r.reached)
    assertEquals(BehaviorState.IDLE, r.e.state)
  }

  @Test fun dragOnTheWayStopsWithoutReportingArrival() {
    val r = Rig().show(go("left"))
    r.e.onDragStart()
    r.app.run(r.e, 1f)
    assertEquals(emptyList<Boolean>(), r.reached)
  }

  @Test fun reducedMotionOffersNoDestination() {
    val r = Rig()
    assertEquals(listOf("favorite"), r.app.sent.last().destinations)
    r.e.setReducedMotion(true)
    r.app.run(r.e, 1.2f)
    assertNull(r.app.sent.last().destinations)
    assertEquals(false, r.app.sent.last().canWalk)
    r.show(go("left"))
    assertEquals("設定剛改、App 還沒知道時也不走", listOf(false), r.reached)
    assertEquals(BehaviorState.IDLE, r.e.state)
  }

  @Test fun hiddenPollReportsForegroundAndOffersNoDestination() {
    val r = Rig()
    assertEquals(false, r.app.sent.last().appForeground)
    r.app.advance(1.1f)
    r.e.pollWhileHidden()
    val sent = r.app.sent.last()
    assertEquals(true, sent.appForeground)
    assertNull(sent.destinations)
  }

  @Test fun touchIsReported() {
    val r = Rig()
    assertEquals(false, r.app.sent.last().touching)
    r.e.onDragStart()
    r.app.run(r.e, 1.2f)
    assertEquals(true, r.app.sent.last().touching)
  }

  @Test fun toyReturnIsToldApartFromFeeding() {
    val r = Rig().show(FakeBridge.SIT.copy(returnHome = "now"))
    assertFalse(r.e.goesHomeForToy)
    val toy = Rig().show(FakeBridge.SIT.copy(returnHome = "now", returnReason = "self_toy"))
    assertTrue(toy.e.shouldGoHome(pressed = false))
    assertTrue(toy.e.goesHomeForToy)
  }

  /** 伸展、理毛的姿勢照 App 給的索引播放。 */
  @Test fun newPosesArePlayed() {
    val r = Rig()
    for (core in 21..25) {
      r.show(Answer("pose", 30L + core, Pose(core = core)))
      assertEquals(core.toFloat(), r.rec.last["coreAnimIndex"])
    }
  }

  @Test fun napHasNoZzzAndReactsToTouchAndDrag() {
    val r = Rig().show(NAP)
    assertEquals(21f, r.rec.last["coreAnimIndex"])
    assertNull("打盹沒有 Zzz", r.e.cueIcon)
    r.e.onTap(0.5f, 0.6f)
    r.app.run(r.e, 0.2f)
    assertEquals("直接送出觸碰", 1, r.app.touches.size)
    r.e.onDragStart()
    assertEquals(BehaviorState.DRAGGING, r.e.state)
  }
}
