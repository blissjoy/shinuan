package com.shinuan.vslice.overlay

import android.view.MotionEvent.*
import com.shinuan.vslice.overlay.OverlayGesture.Result
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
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
    assertEquals(Result.CANCEL_DRAG, up(8))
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
    assertEquals(Result.CANCEL_DRAG, gesture.cancel())
    assertEquals(Result.NONE, gesture.cancel())
    assertEquals(Result.NONE, up(3))
    gesture.down(4)
    assertEquals(Result.START, gesture.update(4, 12f, 0f, false))
    assertEquals(Result.END, up(4))
  }

  @Test fun pressedEndsOnReleaseCancelOrSecondFingerUntilFreshDown() {
    for ((action, count) in listOf(ACTION_UP to 1, ACTION_CANCEL to 1, ACTION_POINTER_DOWN to 2)) {
      for (dragged in listOf(false, true)) {
        val stream = OverlayTouchStream(10f, {}, {})
        fun send(a: Int, n: Int = 1, dx: Float = 0f) = stream.handle(a, n, 7, dx, 0f, {}, {})
        send(ACTION_DOWN)
        assertTrue(stream.pressed)
        if (dragged) send(ACTION_MOVE, dx = 12f)
        assertTrue(stream.pressed)
        send(action, count)
        assertFalse(stream.pressed)
        send(ACTION_MOVE)
        assertFalse("remaining finger must not press again", stream.pressed)
        send(ACTION_DOWN)
        assertTrue(stream.pressed)
      }
    }
  }

  private val output = object : BehaviorOutput {
    override fun setNumber(name: String, value: Float) {}
    override fun setBoolean(name: String, value: Boolean) {}
    override fun fireTrigger(name: String) {}
    override fun onPosition(centerX: Float, footY: Float) {}
  }

  @Test fun interruptedDragEndsOnceAndNextTapIsFresh() {
    for ((action, count, id) in listOf(
      Triple(ACTION_POINTER_DOWN, 2, 7), Triple(ACTION_POINTER_UP, 2, 7),
      Triple(ACTION_CANCEL, 1, 7), Triple(ACTION_MOVE, 2, 7),
      Triple(ACTION_MOVE, 1, 8), Triple(ACTION_UP, 1, 8), Triple(ACTION_DOWN, 1, 8),
    )) {
      val app = FakeBridge()
      val engine = app.engine(output)
      val calls = mutableListOf<String>()
      val stream = OverlayTouchStream(10f,
        { calls.add("start") }, { calls.add("end"); engine.onDragEnd() })
      fun send(a: Int, n: Int = 1, pointer: Int = 7) {
        stream.handle(a, n, pointer, if (a == ACTION_MOVE) 12f else 0f, 0f,
          { calls.add("move") }, { calls.add("tap"); engine.onTap() })
      }
      send(ACTION_DOWN)
      send(ACTION_UP)
      assertEquals(listOf("head"), app.touches)
      send(ACTION_DOWN)
      send(ACTION_MOVE)
      send(action, count, id)
      if (action != ACTION_DOWN) {
        send(ACTION_MOVE)
        send(ACTION_UP)
        send(ACTION_DOWN, 1, 8)
      }
      assertEquals(listOf("tap", "start", "move", "end"), calls)
      send(ACTION_UP, 1, 8)
      assertEquals(listOf("head", "head"), app.touches)
      assertEquals(2, calls.count { it == "tap" })
      send(ACTION_DOWN)
      send(ACTION_UP)
      assertEquals(listOf("head", "head", "head"), app.touches)
    }
  }

  @Test fun activeEngineEndsDragOnceAndAcceptsFreshTapAfterLanding() {
    for (action in listOf(ACTION_UP, ACTION_CANCEL, ACTION_POINTER_DOWN)) {
      val app = FakeBridge()
      val engine = app.engine(output)
      var ends = 0
      var taps = 0
      val stream = OverlayTouchStream(10f, engine::onDragStart,
        { ends++; engine.onDragEnd() })
      fun send(a: Int) = stream.handle(a, if (a == ACTION_POINTER_DOWN) 2 else 1, 7,
        if (a == ACTION_MOVE) 12f else 0f, 0f,
        { engine.onDragMove(540f, 2200f) }, { taps++; engine.onTap() })
      send(ACTION_DOWN)
      send(ACTION_UP)
      send(ACTION_DOWN)
      send(ACTION_MOVE)
      assertEquals(BehaviorState.DRAGGING, engine.state)
      send(action)
      send(ACTION_UP)
      assertEquals(BehaviorState.FALLING, engine.state)
      assertEquals(1, ends)
      assertEquals(1, taps)
      repeat(14) { engine.tick(.05f) } // 700 ms: landed, within the 800 ms double-tap window
      send(ACTION_DOWN)
      send(ACTION_UP)
      assertEquals(2, taps)
      assertEquals(listOf("head", "head"), app.touches)
    }
  }

  @Test fun dragStartsFromWindowPositionAtThatMoment() {
    var window = 300 to 500
    val shown = mutableListOf<Pair<Int, Int>>()
    val stream = OverlayTouchStream(10f, {}, {}, windowPosition = { window })
    fun send(a: Int, dx: Float = 0f, dy: Float = 0f) =
      stream.handle(a, 1, 7, dx, dy, { shown.add(stream.dragX to stream.dragY) }, {})
    for (start in listOf(320 to 440, 100 to 700)) {
      shown.clear()
      send(ACTION_DOWN)
      window = start // 按下後視窗仍在移動（小跳、落下）
      send(ACTION_MOVE, 12.6f, -9.4f)
      assertEquals("開始拖曳時不跳動", listOf(start), shown)
      window = 0 to 0 // 拖曳中只跟著手指
      send(ACTION_MOVE, 30f, -20f)
      send(ACTION_MOVE, -5f, 8f)
      assertEquals(start.first + 18 to start.second - 11, shown[1])
      assertEquals(start.first - 17 to start.second + 17, shown[2])
      send(ACTION_UP)
    }
  }

  @Test fun windowPositionIsReadBeforeDragStarts() {
    var window = 300 to 440
    val stream = OverlayTouchStream(10f, { window = 300 to 500 }, {}, windowPosition = { window })
    stream.handle(ACTION_DOWN, 1, 7, 0f, 0f, {}, {})
    stream.handle(ACTION_MOVE, 1, 7, 12f, 0f, {}, {})
    assertEquals(300 to 440, stream.dragX to stream.dragY)
  }

  @Test fun hopRaisesWindow() {
    assertEquals(908, catWindowTop(1000f, 0f, 100))
    assertEquals(888, catWindowTop(1000f, 20f, 100))
  }
}

/** 側面圖載入失敗時退回正面圖（#292）。 */
class OverlayLoadFallbackTest {
  private val front =
    (OverlaySlots.BASE_UNIQUE_NAMES + OverlaySlots.POSE_UNIQUE_NAMES + OverlaySlots.FACE_LINE_UNIQUE_NAMES).associateWith { ByteArray(0) }
  private val all = front + OverlaySlots.SIDE_UNIQUE_NAMES.associateWith { ByteArray(0) }
  private val loads = mutableListOf<Set<String>>()
  private val retries = mutableListOf<Exception>()

  /** 前 [failures] 次載入丟出 [error]。 */
  private suspend fun run(slots: Map<String, ByteArray>, failures: Int, error: Exception = IllegalStateException("壞圖")) =
    loadWithFrontFallback(
      slots,
      load = {
        loads.add(it.keys.toSet())
        if (loads.size <= failures) throw error
      },
      beforeRetry = { retries.add(it) },
    )

  private fun failure(block: suspend () -> Unit): Throwable? = runCatching { runBlocking { block() } }.exceptionOrNull()

  @Test fun sideWalksOnlyWithAllSideImages() = runBlocking {
    assertTrue(run(all, 0))
    assertFalse(run(front, 0))
    assertEquals(listOf(all.keys, front.keys), loads)
    assertTrue(retries.isEmpty())
  }

  @Test fun sideFailureRetriesOnceWithFrontImages() = runBlocking {
    val error = IllegalStateException("壞圖")
    assertFalse(run(all, 1, error))
    assertEquals(listOf(all.keys, front.keys), loads)
    assertEquals(listOf<Exception>(error), retries)
  }

  @Test fun missingSideImageFallsBackToFront() = runBlocking {
    val partial = all - OverlaySlots.SIDE_UNIQUE_NAMES.first()
    val ready = loadWithFrontFallback(
      partial,
      load = { slots ->
        loads.add(slots.keys.toSet())
        OverlaySlots.validate(slots.keys)?.let { throw IllegalStateException(it) }
      },
      beforeRetry = { retries.add(it) },
    )
    assertFalse(ready)
    assertEquals(listOf(partial.keys, front.keys), loads)
    assertEquals(1, retries.size)
  }

  @Test fun frontFailureIsReportedWithoutFurtherRetry() {
    val error = IllegalStateException("壞圖")
    assertEquals(error.message, failure { run(all, 2, error) }?.message)
    assertEquals(listOf(all.keys, front.keys), loads)
    loads.clear()
    retries.clear()
    assertEquals(error.message, failure { run(front, 1, error) }?.message)
    assertEquals(listOf(front.keys), loads)
    assertTrue(retries.isEmpty())
  }

  @Test fun cancellationNeverRetries() {
    assertTrue(failure { run(all, 1, CancellationException("叫回家")) } is CancellationException)
    assertEquals(1, loads.size)
    assertTrue(retries.isEmpty())
  }

  @Test fun failureAfterCancellationNeverRetries() = runBlocking {
    var thrown: Throwable? = null
    launch {
      try {
        loadWithFrontFallback(
          all,
          load = {
            loads.add(it.keys.toSet())
            currentCoroutineContext().cancel()
            throw IllegalStateException("已釋放")
          },
          beforeRetry = { retries.add(it) },
        )
      } catch (e: Exception) {
        thrown = e
      }
    }.join()
    assertTrue(thrown is CancellationException)
    assertEquals(1, loads.size)
    assertTrue(retries.isEmpty())
  }

  @Test fun stoppingBeforeRetryKeepsStopReason() {
    val stop = CancellationException("停止中")
    val thrown = failure {
      loadWithFrontFallback(all, load = { loads.add(it.keys.toSet()); error("壞圖") }, beforeRetry = { throw stop })
    }
    assertTrue(thrown is CancellationException)
    assertEquals(1, loads.size)
  }
}
