package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #264 缺陷 B-1：貓身以外的透明處不擋點擊。外框與實際輪廓的對照見 `overlay-touch-bounds.test.ts`。開發自測不等於獨立 QA 驗收。 */
class TouchBoundsTest {
  private val short = OverlayBody.of(1.0, 95 / 1024.0, 35 / 1024.0)
  private val whole = CatBounds(0, 0, 1024, 1024)
  private val sides = listOf(6f, 7f, 8f, 9f, 10f)

  @Test fun everyKnownPoseIsInsideTheWindow() {
    for (body in listOf(OverlayBody.NORMAL, short)) for (facing in listOf(1, -1)) for (tail in 0..7) {
      val poses = (0..20).map { it.toFloat() to 0f } + (1..10).map { 0f to it.toFloat() }
      for ((core, local) in poses) {
        val b = catBounds(body, core, local, facing, tail.toFloat())!!
        assertTrue("core $core local $local $b", b.left in 0 until b.right && b.top in 0 until b.bottom && b.right <= 1024 && b.bottom <= 1024)
        assertNotEquals("core $core local $local", whole, b)
      }
    }
  }

  @Test fun unknownPoseKeepsTheWholeWindow() {
    for (core in listOf(-1f, 21f, 0.5f)) assertNull(catBounds(OverlayBody.NORMAL, core = core))
    for (local in listOf(-1f, 11f, 2.5f)) assertNull(catBounds(OverlayBody.NORMAL, local = local))
  }

  @Test fun lyingPoseLeavesTheUpperPartFree() {
    val stand = catBounds(OverlayBody.NORMAL)!!
    val lying = catBounds(OverlayBody.NORMAL, core = 14f)!!
    assertTrue("$stand $lying", lying.top > stand.top + 200)
    assertTrue("短腿站姿較矮", catBounds(short)!!.top > stand.top)
  }

  @Test fun localMotionOverridesCorePose() =
    assertEquals(catBounds(OverlayBody.NORMAL, core = 0f, local = 5f), catBounds(OverlayBody.NORMAL, core = 14f, local = 5f))

  @Test fun sidePosesMirrorWithFacing() {
    for (body in listOf(OverlayBody.NORMAL, short)) for (local in sides) {
      val r = catBounds(body, local = local)!!
      assertEquals(r.copy(left = 1024 - r.right, right = 1024 - r.left), catBounds(body, local = local, facing = -1))
    }
    assertEquals("正面動作不受朝向影響", catBounds(OverlayBody.NORMAL), catBounds(OverlayBody.NORMAL, facing = -1))
  }

  @Test fun droopedTailReachesTheBottomOnlyInFrontPoses() {
    assertEquals(1024, catBounds(OverlayBody.NORMAL, tailState = 5f)!!.bottom)
    assertTrue(catBounds(OverlayBody.NORMAL, tailState = 0f)!!.bottom < 1024)
    for (local in sides) assertEquals(catBounds(OverlayBody.NORMAL, local = local), catBounds(OverlayBody.NORMAL, local = local, tailState = 5f))
  }

  @Test fun areaRoundsOutwardsAndStaysInTheWindow() {
    assertEquals(TouchArea(37, 74, 345, 382), touchArea(CatBounds(100, 200, 923, 1024), 382))
    assertEquals(TouchArea(0, 0, 382, 382), touchArea(whole, 382))
    assertEquals(TouchArea(0, 0, 382, 382), touchArea(CatBounds(-5, -5, 1030, 1030), 382))
  }

  private class Rig(answer: Answer) {
    val app = FakeBridge().also { it.answer = answer }
    val e = app.engine(RecordingOutput()).also { it.start(540f, 2400f) }
    fun grounded() = apply { app.until(e) { e.state == BehaviorState.IDLE || e.state == BehaviorState.WALK } }
  }

  @Test fun engineBoundsFollowTheShownPose() {
    val r = Rig(FakeBridge.IDLE).grounded()
    assertEquals(catBounds(OverlayBody.NORMAL), r.e.catBounds())
    r.app.answer = FakeBridge.SLEEP
    r.app.run(r.e, 1.5f)
    assertEquals(catBounds(OverlayBody.NORMAL, core = 3f), r.e.catBounds())
    r.e.body = short
    assertEquals(catBounds(short, core = 3f), r.e.catBounds())
  }

  @Test fun engineBoundsFollowTheWalkingSide() {
    val seen = HashSet<CatBounds?>()
    for (direction in listOf(0.0, 0.99)) {
      val app = FakeBridge().also { it.answer = FakeBridge.WALK }
      val e = app.engine(RecordingOutput(), motionRng = { direction })
      e.sideWalk = true
      e.setPlatforms(listOf(PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f)))
      e.start(540f, 2400f)
      val expected = catBounds(OverlayBody.NORMAL, local = 9f, facing = if (direction < 0.5) 1 else -1)
      app.until(e) { e.catBounds() == expected }
      seen.add(expected)
    }
    assertEquals(2, seen.size)
  }

  /** 按下後才換姿勢、換範圍：拖曳照常進行到放手。 */
  @Test fun dragContinuesWhileTheBoundsChange() {
    val r = Rig(FakeBridge.SIT).grounded()
    r.app.run(r.e, 1.5f)
    val gesture = OverlayGesture(8f)
    gesture.down(0)
    val before = r.e.catBounds()
    assertEquals(OverlayGesture.Result.START, gesture.update(0, 20f, 0f, false))
    r.e.onDragStart()
    repeat(20) {
      r.app.tick(r.e)
      assertEquals(OverlayGesture.Result.MOVE, gesture.update(0, 20f + it, 0f, false))
      r.e.onDragMove(540f + it, 1200f)
      assertEquals(BehaviorState.DRAGGING, r.e.state)
    }
    assertNotEquals(before, r.e.catBounds())
    assertEquals(OverlayGesture.Result.END, gesture.update(0, 40f, 0f, true))
  }
}
