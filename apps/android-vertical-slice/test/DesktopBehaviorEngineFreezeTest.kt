package com.shinuan.vslice.overlay

import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** #262 段 E 修正：懸浮窗凍結（tick 例外使迴圈中斷）的防線測試。 */
class DesktopBehaviorEngineFreezeTest {
  private class Sink : BehaviorOutput {
    override fun setNumber(name: String, value: Float) {}
    override fun setBoolean(name: String, value: Boolean) {}
    override fun fireTrigger(name: String) {}
    override fun onPosition(centerX: Float, footY: Float) {}
  }

  private companion object {
    val SOAK_ANSWERS = listOf(
      FakeBridge.IDLE, FakeBridge.SIT, FakeBridge.SLEEP, FakeBridge.PET, FakeBridge.WALK, FakeBridge.JUMP,
      FakeBridge.WALK.copy(animationId = "run_chase", intent = "run"), FakeBridge.IDLE.copy(frozen = true),
    )
  }

  /** 長時間隨機操作（點擊、按住、拖曳、旋轉）與隨機回覆（含遺失、降級、時鐘凍結）不得丟出例外；以多個種子模擬數小時。 */
  @Test
  fun soakWithRandomInputNeverThrows() {
    for (seed in 1..40) {
      val app = FakeBridge()
      val replies = Random(seed * 104_729)
      var decisions = 0L
      app.responder = {
        app.sent.clear() // 長時間測試不累積
        when (replies.nextInt(10)) {
          0 -> null // 遺失：偶爾連續遺失即降級
          in 1..6 -> app.answer
          else -> SOAK_ANSWERS[replies.nextInt(SOAK_ANSWERS.size)].copy(startedAt = ++decisions).also { app.answer = it }
        }
      }
      val e = app.engine(Sink(), seed)
      e.start(540f, 2400f)
      val input = Random(seed * 7919)
      var dragging = false
      repeat(120_000) { // 約 33 分鐘（60Hz）
        if (input.nextInt(400) == 0) {
          when (input.nextInt(6)) {
            0, 1 -> e.onTap(input.nextFloat(), input.nextFloat())
            2 -> if (!dragging) { e.onDragStart(); dragging = true }
            3 -> if (dragging) { e.onDragEnd(); dragging = false }
            4 -> e.setPressed(input.nextBoolean())
            else -> if (input.nextInt(10) == 0) {
              if (input.nextBoolean()) e.setScreen(2400f, 1080f, 340f) else e.setScreen(1080f, 2400f, 340f)
            }
          }
        }
        if (dragging) e.onDragMove(input.nextFloat() * 1080f, input.nextFloat() * 2400f)
        val dt = if (input.nextInt(300) == 0) 0.5f else 1f / 60f // 偶發長間隔（鎖屏回來）
        app.tick(e, dt.coerceAtMost(0.05f), dt)
      }
    }
  }

  /** 任何非拖曳狀態呼叫復原後，都進入回落並在數秒內回到正常循環（不卡死）。 */
  @Test
  fun recoverAfterErrorLeavesBadStateAndResumes() {
    val app = FakeBridge().also { it.answer = FakeBridge.IDLE }
    val e = app.engine(Sink(), 3)
    e.start(540f, 2400f)
    repeat(600) { app.tick(e, 1f / 60f) }
    e.onTap(0.5f, 0.3f)
    e.recoverAfterError()
    assertTrue(e.state == BehaviorState.FALLING || e.state == BehaviorState.LAND_SQUASH)
    repeat(600) { app.tick(e, 1f / 60f) }
    assertNotEquals(BehaviorState.FALLING, e.state)
    assertNotEquals(BehaviorState.DRAGGING, e.state)
  }

  /** 拖曳中不復原（以手指為準），放開後正常回落。 */
  @Test
  fun recoverAfterErrorKeepsDragging() {
    val app = FakeBridge().also { it.answer = FakeBridge.IDLE }
    val e = app.engine(Sink(), 4)
    e.start(540f, 2400f)
    e.onDragStart()
    e.recoverAfterError()
    assertEquals(BehaviorState.DRAGGING, e.state)
    e.onDragEnd()
    assertTrue(e.state == BehaviorState.FALLING || e.state == BehaviorState.LAND_SQUASH)
  }
}
