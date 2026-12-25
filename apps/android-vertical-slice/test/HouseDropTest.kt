package com.shinuan.vslice.overlay

import android.view.MotionEvent.ACTION_CANCEL
import android.view.MotionEvent.ACTION_DOWN
import android.view.MotionEvent.ACTION_MOVE
import android.view.MotionEvent.ACTION_POINTER_DOWN
import android.view.MotionEvent.ACTION_UP
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class HouseDropTest {
  // 1080 x 2400、density 3、底部系統列 144 px：圓心 (540, 2034)
  private val frame = HouseDrop.frame(1080, 2400, 144, 3f, 270f, 90f)

  private fun target() = HouseDropTarget().apply { show(frame, 3f) }

  @Test fun frameKeepsCircleCentredAboveNavigationBar() {
    assertEquals(HouseDrop.Frame(342, 1836, 396, 396, 540f, 2034f, 405, 1746, 270, 90), frame)
    val landscape = HouseDrop.frame(2400, 1080, 0, 3f, 270f, 90f)
    assertEquals(1200f, landscape.centerX)
    assertTrue(landscape.labelTop >= 0 && landscape.top + landscape.height <= 1080)
  }

  @Test fun labelWindowSitsAboveHouseWindowWithoutOverlap() {
    for (density in listOf(1f, 2.625f, 3f, 3.5f)) {
      val f = HouseDrop.frame(1080, 2400, 144, density, 90.3f * density, 27.6f * density)
      assertEquals(f.top, f.labelTop + f.labelHeight)
    }
    val wide = HouseDrop.frame(1080, 2400, 0, 3f, 600f, 90f) // 大字級：只有標籤視窗加寬
    assertEquals(396, wide.width)
    assertEquals(600, wide.labelWidth)
    assertEquals(240, wide.labelLeft)
  }

  @Test fun nearHasHysteresisBetweenEnterAndExit() {
    val t = target()
    assertFalse(t.move(540f, 2034f - 301f))
    assertFalse(t.near)
    assertTrue(t.move(540f, 2034f - 300f))
    assertTrue(t.near)
    assertFalse(t.move(540f, 2034f - 336f))
    assertTrue(t.near)
    assertTrue(t.move(540f, 2034f - 337f))
    assertFalse(t.near)
    assertFalse(t.move(540f, 2034f - 320f))
    assertFalse(t.near)
  }

  @Test fun releaseGoesHomeOnlyWhileNearAndOnlyOnce() {
    val t = target()
    assertFalse(t.release())
    t.show(frame, 3f)
    t.move(540f, 2034f)
    assertTrue(t.release())
    assertFalse(t.release())
  }

  @Test fun hiddenHouseNeverSendsCatHome() {
    val t = target()
    t.move(540f, 2034f)
    t.hide() // 關螢幕、旋轉：同一手勢後續移動與放手都不算
    assertFalse(t.move(540f, 2034f))
    assertFalse(t.release())
    assertFalse(HouseDropTarget().apply { move(540f, 2034f) }.release())
  }

  @Test fun releaseAndCancelTakeDifferentPaths() {
    for ((action, expected) in listOf(ACTION_UP to "end", ACTION_CANCEL to "cancel", ACTION_POINTER_DOWN to "cancel")) {
      val calls = mutableListOf<String>()
      val stream = OverlayTouchStream(10f, { calls.add("start") }, { calls.add("end") }, { calls.add("cancel") })
      fun send(a: Int) = stream.handle(a, if (a == ACTION_POINTER_DOWN) 2 else 1, 7,
        if (a == ACTION_DOWN) 0f else 12f, 0f, {}, { calls.add("tap") })
      send(ACTION_DOWN)
      send(ACTION_MOVE)
      send(action)
      assertEquals(listOf("start", expected), calls)
    }
  }
}
