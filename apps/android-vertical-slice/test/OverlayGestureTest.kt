package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.OverlayGesture.Result
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class OverlayGestureTest {
  private val gesture = OverlayGesture(10f)
  private fun up(id: Int) = gesture.update(id, 0f, 0f, true)

  @Test fun hitTestsArtboardRegions() {
    assertEquals(TouchRegion.HEAD, touchRegion(.5f, .36f))
    assertEquals(TouchRegion.BACK, touchRegion(.5f, .66f))
    assertEquals(TouchRegion.TAIL, touchRegion(.84f, .7f))
    assertNull(touchRegion(.01f, .01f))
  }

  @Test fun secondPointerCancelsUntilFreshDown() {
    gesture.down(7)
    assertEquals(Result.CANCEL, gesture.cancel())
    assertEquals(Result.NONE, gesture.update(7, 12f, 0f, false))
    assertEquals(Result.NONE, up(7))
    gesture.down(7)
    assertEquals(Result.TAP, up(7))
  }

  @Test fun pointerMismatchCannotTransferTapOrDrag() {
    gesture.down(7)
    assertEquals(Result.CANCEL, gesture.update(8, 99f, 0f, false))
    assertEquals(Result.NONE, up(8))
    assertEquals(Result.NONE, up(7))
    gesture.down(7)
    assertEquals(Result.START, gesture.update(7, 12f, 0f, false))
    assertEquals(Result.END, up(8))
    assertEquals(Result.NONE, up(7))
  }

  @Test fun slopUsesEuclideanDistanceAndIncludesBoundary() {
    gesture.down(2)
    assertEquals(Result.CANCEL, gesture.update(2, 8f, 8f, true))
    gesture.down(5)
    assertEquals(Result.NONE, gesture.update(5, 6f, 8f, false))
    assertEquals(Result.TAP, gesture.update(5, 6f, 8f, true))
    assertEquals(Result.NONE, up(5))
  }

  @Test fun dragEndsExactlyOnceOnCancelOrUp() {
    gesture.down(3)
    assertEquals(Result.START, gesture.update(3, 11f, 0f, false))
    assertEquals(Result.MOVE, gesture.update(3, 0f, 0f, false))
    assertEquals(Result.END, gesture.cancel())
    assertEquals(Result.NONE, gesture.cancel())
    assertEquals(Result.NONE, up(3))
    gesture.down(4)
    assertEquals(Result.START, gesture.update(4, 12f, 0f, false))
    assertEquals(Result.END, up(4))
  }
}
