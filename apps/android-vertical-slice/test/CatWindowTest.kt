package com.shinuan.vslice.overlay

import android.view.MotionEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** #264：放養視窗貼齊目前姿勢的貓身。量測資料與貓身輪廓的對照見 `overlay-cat-window.test.ts`。開發自測不等於獨立 QA 驗收。 */
class CatWindowTest {
  private val short = OverlayBody.of(1.0, 95 / 1024.0, 35 / 1024.0)
  private val bodies = listOf("normal", "chubby", "large_fluffy", "giant_fluffy", "short_legs")
  private val heads = listOf("standard_round", "chubby_round", "flat_face", "square_muzzle")
  private val tails = listOf("long_straight", "fluffy_plume", "short_bobtail", "kinked_kirin")
  private val poses = (0..20).map { it.toFloat() to 0f } + (1..10).map { 0f to it.toFloat() }
  private val size = 382
  private val margin = 22
  private val whole = CatArea(0, 0, size, size)

  private fun shapeOf(body: String) = if (body == "short_legs") short else OverlayBody.NORMAL
  private fun outline(body: String = "normal", head: String = "standard_round", tail: String = "long_straight") =
    CatOutline(CatLook(body, head, tail), shapeOf(body))
  private fun CatBounds.holds(o: CatBounds) = union(o) == this

  @Test fun everyLookAndPoseHasAWindowInsideTheSquare() {
    for (body in bodies) for (head in heads) for (tail in tails) {
      val o = outline(body, head, tail)
      for ((core, local) in poses) for (facing in listOf(1, -1)) for (tailState in 0..7) {
        val a = catArea(o.bounds(core, local, facing, tailState.toFloat())!!, size, margin)
        assertTrue("$body $head $tail $core $local $a", a.left >= 0 && a.top >= 0 && a.right <= size && a.bottom <= size && a.width > size / 2 && a.height > size / 3)
      }
    }
  }

  @Test fun unknownLookCoversEveryKnownLook() {
    for (shape in listOf(OverlayBody.NORMAL, short)) {
      val any = CatOutline(CatLook("?", "", "新尾型"), shape)
      for (body in bodies.filter { shapeOf(it) == shape }) for (head in heads) for (tail in tails) for ((core, local) in poses)
        assertTrue("$body $head $tail $core $local", any.bounds(core, local)!!.holds(outline(body, head, tail).bounds(core, local)!!))
    }
  }

  /** 體型等級 1、2 的身體較寬，視窗要放得下；頭與尾不變，款式不明時涵蓋全部。 */
  @Test fun fatBodyHasItsOwnBounds() {
    fun fat(body: String) = CatOutline(CatLook(body, "standard_round", "short_bobtail", fat = true), shapeOf(body))
    for (body in bodies) for ((core, local) in poses) {
      val b = fat(body).bounds(core, local)!!
      assertTrue("$body $core $local", CatOutline(CatLook("?", fat = true), shapeOf(body)).bounds(core, local)!!.holds(b))
    }
    val thin = outline(tail = "short_bobtail").bounds()!!
    val wide = fat("normal").bounds()!!
    assertTrue("坐姿加寬 $thin $wide", wide.left < thin.left && wide.holds(thin))
  }

  @Test fun unknownPoseUsesTheWholeSquare() {
    for (core in listOf(-1f, 21f, 0.5f)) assertNull(outline().bounds(core = core))
    for (local in listOf(-1f, 11f, 2.5f)) assertNull(outline().bounds(local = local))
  }

  @Test fun windowIsSmallerWhereTheCatIsSmaller() {
    val stand = outline().bounds()!!
    assertTrue("側躺", outline().bounds(core = 14f)!!.top > stand.top + 200)
    assertTrue("短腿", outline("short_legs").bounds()!!.top > stand.top)
    assertTrue("短尾", outline(tail = "short_bobtail").bounds()!!.right < stand.right)
    assertTrue("垂尾", outline().bounds(tailState = 5f)!!.bottom >= stand.bottom)
  }

  @Test fun continuousMotionsKeepOneSize() {
    for (facing in listOf(1, -1)) assertEquals(1, (6..10).map { outline().bounds(local = it.toFloat(), facing = facing) }.distinct().size)
    assertEquals(1, (2..4).map { outline().bounds(local = it.toFloat()) }.distinct().size)
    assertNotEquals("左右不同", outline().bounds(local = 9f, facing = 1), outline().bounds(local = 9f, facing = -1))
    assertEquals("側走不受走路編號影響", outline().bounds(core = 0f, local = 9f), outline().bounds(core = 1f, local = 9f))
  }

  @Test fun areaRoundsOutwardsWithMarginAndStaysInTheSquare() {
    assertEquals(CatArea(37, 74, 345, 382), catArea(CatBounds(100, 200, 923, 1024), size, 0))
    assertEquals(CatArea(15, 52, 367, 382), catArea(CatBounds(100, 200, 923, 1024), size, margin))
    assertEquals(whole, catArea(CatBounds(-5, -5, 1030, 1030), size, margin))
  }

  /** 視窗外框怎麼變，畫布上同一點都留在同一個螢幕位置，點擊也換算回同一點。 */
  @Test fun conversionRoundTripsForEveryPose() {
    val w = CatWindow(size, 100, 200)
    var now = 0L
    for ((core, local) in poses) {
      now += 1000
      w.fit(catArea(outline().bounds(core, local)!!, size, margin), now)
      w.fit(catArea(outline().bounds(core, local)!!, size, margin), now + 500)
      assertEquals(100 to 200, w.x to w.y)
      assertEquals(100 to 200, (w.left - w.area.left) to (w.top - w.area.top))
      for (p in listOf(0.3f, 0.5f, 0.77f)) {
        assertEquals(p, w.tapX(100 + p * size - w.left), 1e-4f)
        assertEquals(p, w.tapY(200 + p * size - w.top), 1e-4f)
      }
    }
  }

  @Test fun screenEdgesClampTheSquareNotTheVisibleWindow() {
    val w = CatWindow(size, 0, 0)
    for (area in listOf(whole, CatArea(60, 90, 330, 350))) {
      w.fit(area, 0)
      w.fit(area, 1000)
      w.moveTo(-500, -500, 0, 0, 1080, 2400)
      assertEquals(listOf(0, 0, area.left, area.top), listOf(w.x, w.y, w.left, w.top))
      w.moveTo(5000, 5000, 0, 0, 1080, 2400)
      assertEquals(listOf(1080 - size, 2400 - size), listOf(w.x, w.y))
      assertTrue(w.left + w.area.width <= 1080 && w.top + w.area.height <= 2400)
      w.moveTo(700, 700, 0, 0, 300, 300)
      assertEquals("螢幕比貓小時靠左上", 0 to 0, w.x to w.y)
    }
  }

  @Test fun growsAtOnceAndShrinksAfterTheFade() {
    val small = CatArea(50, 150, 300, 350)
    val other = CatArea(20, 200, 200, 380)
    val w = CatWindow(size, 0, 0)
    assertFalse("縮小要等", w.fit(small, 0))
    assertEquals(whole, w.area)
    assertTrue(w.fit(small, CatWindow.SHRINK_DELAY_MS))
    assertEquals(small, w.area)
    assertTrue("換姿勢時兩者都要看得到", w.fit(other, 1000))
    assertEquals(small.union(other), w.area)
    assertFalse(w.fit(other, 1000 + CatWindow.SHRINK_DELAY_MS - 1))
    assertTrue(w.fit(other, 1000 + CatWindow.SHRINK_DELAY_MS))
    assertEquals(other, w.area)
    assertFalse("沒變就不更新", w.fit(other, 9000))
    assertTrue("未知姿勢立即用整個正方形", w.fit(null, 9001))
    assertEquals(whole, w.area)
  }

  private class Rig(answer: Answer) {
    val app = FakeBridge().also { it.answer = answer }
    val e = app.engine(RecordingOutput()).also { it.outline = OUTLINE; it.start(540f, 2400f) }
    fun grounded() = apply { app.until(e) { e.state == BehaviorState.IDLE || e.state == BehaviorState.WALK } }
  }

  @Test fun engineBoundsFollowTheShownPose() {
    val r = Rig(FakeBridge.IDLE).grounded()
    assertEquals(OUTLINE.bounds(), r.e.catBounds())
    r.app.answer = FakeBridge.SLEEP
    r.app.run(r.e, 1.5f)
    assertEquals(OUTLINE.bounds(core = 3f), r.e.catBounds())
  }

  @Test fun engineBoundsFollowTheWalkingSide() {
    for (direction in listOf(0.0, 0.99)) {
      val app = FakeBridge().also { it.answer = FakeBridge.WALK }
      val e = app.engine(RecordingOutput(), motionRng = { direction })
      e.outline = OUTLINE
      e.sideWalk = true
      e.setPlatforms(listOf(PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f)))
      e.start(540f, 2400f)
      app.until(e) { e.catBounds() == OUTLINE.bounds(local = 9f, facing = if (direction < 0.5) 1 else -1) }
    }
  }

  /** 拖曳途中換姿勢：手勢不中斷，貓只隨手指移動，不因視窗改大小而跳位。 */
  @Test fun dragSurvivesPoseChangesWithoutJumping() {
    val r = Rig(FakeBridge.SIT).grounded()
    r.app.run(r.e, 1.5f)
    var now = 0L
    val w = CatWindow(size, 300, 800)
    fun fit() = w.fit(catArea(r.e.catBounds()!!, size, margin), now)
    fit()
    now = 1000
    fit()
    val areas = hashSetOf(w.area)
    var ended = 0
    val stream = OverlayTouchStream(8f, onDragStart = { r.e.onDragStart() }, onDragEnd = { ended++ }, windowPosition = { w.x to w.y })
    fun send(action: Int, dx: Int) = stream.handle(action, 1, 0, dx.toFloat(), 0f, onMove = {
      w.moveTo(stream.dragX, stream.dragY, 0, 0, 1080, 2400)
      r.e.onDragMove(w.x + size / 2f, w.y + size * DesktopBehaviorEngine.FOOT_FRACTION)
    }, onTap = {})
    send(MotionEvent.ACTION_DOWN, 0)
    for (dx in 10..70) {
      now += 16
      send(MotionEvent.ACTION_MOVE, dx)
      r.app.tick(r.e)
      fit()
      areas.add(w.area)
      assertEquals(BehaviorState.DRAGGING, r.e.state)
      // 移動滿 10 px 才開始拖曳，並由當時位置接手
      assertEquals(290 + dx to 800, w.x to w.y)
      assertEquals(290 + dx to 800, (w.left - w.area.left) to (w.top - w.area.top))
    }
    assertTrue("途中確實改過大小", areas.size > 1)
    send(MotionEvent.ACTION_UP, 70)
    assertEquals(1, ended)
  }

  /** 以假畫面記錄控制器的輸出：[image] 為貓圖位移，[frame] 為視窗左上寬高。 */
  private inner class Screen(x: Int, y: Int) {
    val window = CatWindow(size, x, y)
    val calls = ArrayList<String>()
    val taps = ArrayList<Pair<Float, Float>>()
    var image = 0f to 0f
    var frame = listOf<Int>()
    val controller = OverlayTouchController(
      8f, window,
      showArea = { calls.add("showArea"); image = it.imageX to it.imageY },
      place = { left, top, width, height -> calls.add("place"); frame = listOf(left, top, width, height) },
      boundsProvider = { CatArea(0, 0, 1080, 2400) },
      onTap = { tx, ty -> taps.add(tx to ty) },
    )
    /** 貓圖左上角的螢幕位置。 */
    fun imageOnScreen() = frame[0] + image.first to frame[1] + image.second
    /** 手指在螢幕上的 (rawX, rawY)；視窗內座標依目前外框換算。 */
    fun send(action: Int, rawX: Float, rawY: Float) = controller.handle(action, 1, 0, rawX, rawY, rawX - window.left, rawY - window.top)
  }

  private val narrow = CatArea(60, 90, 330, 350)
  private val other = CatArea(20, 150, 300, 380)

  /** 位移正負相反或漏叫 showArea 時，貓圖會離開 (300, 800)。 */
  @Test fun imageStaysPutWhenTheWindowIsResized() {
    val s = Screen(300, 800)
    for ((i, area) in listOf(null, narrow, narrow, other, other).withIndex()) {
      s.calls.clear()
      s.controller.follow(area, i * 1000L, dragging = false, x = 300, y = 800)
      assertEquals(listOf("showArea", "place"), s.calls)
      assertEquals(300f to 800f, s.imageOnScreen())
      assertEquals(listOf(s.window.left, s.window.top, s.window.area.width, s.window.area.height), s.frame)
    }
    assertEquals("最後確實縮小並露出中段", -20f to -150f, s.image)
    assertEquals(listOf(320, 950, 280, 230), s.frame)
  }

  @Test fun resizingWhileDraggingAppliesWithoutLeavingTheFinger() {
    val s = Screen(300, 800)
    s.send(MotionEvent.ACTION_DOWN, 500f, 1000f)
    // 越過門檻的那一次由當時位置接手，貓不跳動；之後才跟著手指
    s.send(MotionEvent.ACTION_MOVE, 510f, 1000f)
    assertEquals(300f to 800f, s.imageOnScreen())
    s.send(MotionEvent.ACTION_MOVE, 560f, 1000f)
    assertEquals(350f to 800f, s.imageOnScreen())
    // 引擎的位置（0, 0）在拖曳中不採用
    s.controller.follow(narrow, 1000, dragging = true, x = 0, y = 0)
    s.calls.clear()
    s.controller.follow(narrow, 1100, dragging = true, x = 0, y = 0)
    assertEquals("大小沒變不更新", emptyList<String>(), s.calls)
    s.controller.follow(narrow, 1000 + CatWindow.SHRINK_DELAY_MS, dragging = true, x = 0, y = 0)
    assertEquals(listOf("showArea", "place"), s.calls)
    assertEquals(listOf(350 + 60, 800 + 90, 270, 260), s.frame)
    assertEquals(350f to 800f, s.imageOnScreen())
    s.send(MotionEvent.ACTION_MOVE, 570f, 1010f)
    assertEquals(360f to 810f, s.imageOnScreen())
  }

  /** 放手前視窗剛好縮放：部位仍以按下時為準。 */
  @Test fun tapUsesTheWindowAtPressTime() {
    val s = Screen(300, 800)
    val at = 0.4f to 0.3f
    val rawX = 300 + at.first * size
    val rawY = 800 + at.second * size
    s.send(MotionEvent.ACTION_DOWN, rawX, rawY)
    val staleX = rawX - s.window.left
    val staleY = rawY - s.window.top
    s.controller.follow(narrow, 0, dragging = false, x = 300, y = 800)
    s.controller.follow(narrow, 1000, dragging = false, x = 300, y = 800)
    assertEquals(narrow, s.window.area)
    s.controller.handle(MotionEvent.ACTION_UP, 1, 0, rawX, rawY, staleX, staleY) // 座標仍是縮放前的
    s.send(MotionEvent.ACTION_DOWN, rawX, rawY)
    s.send(MotionEvent.ACTION_UP, rawX, rawY)
    assertEquals(2, s.taps.size)
    for (t in s.taps) {
      assertEquals(at.first, t.first, 1e-4f)
      assertEquals(at.second, t.second, 1e-4f)
    }
  }

  private companion object {
    val OUTLINE = CatOutline(CatLook("normal", "standard_round", "long_straight"))
  }
}
