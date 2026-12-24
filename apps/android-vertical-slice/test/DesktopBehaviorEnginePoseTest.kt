package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/** 姿勢進行中的觸碰與拖曳。動作選擇、時長與連戳判斷由 App 端 Game Core 負責，測試在 TS 端。 */
class DesktopBehaviorEnginePoseTest {
  private val loaf = Answer("cat_loaf", 10, Pose(core = 6, eyelid = 5))
  private val drowsy = Answer("drowsy", 11, Pose(eyelid = 5))
  private val waking = Answer("waking", 12, Pose(eyelid = 5))
  private val hiss = Answer("turn_back_angry", 13, Pose(tail = 4, mouth = 4))

  private fun showing(answer: Answer, rec: RecordingOutput = RecordingOutput()): Pair<FakeBridge, DesktopBehaviorEngine> {
    val app = FakeBridge().also { it.answer = answer }
    val e = app.engine(rec)
    e.start(540f, 2400f)
    app.until(e) { e.state == BehaviorState.IDLE }
    assertEquals(answer.pose.core.toFloat(), rec.last["coreAnimIndex"])
    assertEquals(answer.pose.eyelid.toFloat(), rec.last["eyelidExprIndex"])
    assertEquals(answer.pose.mouth.toFloat(), rec.last["mouthExprIndex"])
    return app to e
  }

  @Test fun dragInterruptsTransitions() {
    for (answer in listOf(loaf, drowsy, waking, FakeBridge.SLEEP)) {
      val (app, e) = showing(answer)
      e.onDragStart()
      assertEquals(BehaviorState.DRAGGING, e.state)
      app.run(e, 2f)
      assertEquals(answer.animationId, BehaviorState.DRAGGING, e.state)
    }
  }

  @Test fun tailTouchNoLongerBlinks() {
    val rec = RecordingOutput()
    val (_, e) = showing(FakeBridge.SIT, rec)
    val mark = rec.log.size
    e.onTap(0.83f, 0.68f)
    assertFalse(rec.log.drop(mark).any { it.first == "blinkTrigger" })
    assertEquals(0.9f, rec.last["lookX"])
  }

  @Test fun dragInterruptsHiss() {
    val (_, e) = showing(hiss)
    e.onDragStart()
    assertEquals(BehaviorState.DRAGGING, e.state)
  }
}
