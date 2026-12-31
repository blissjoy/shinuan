package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.bridge.BridgeReturnHome.AFTER_ACTION
import com.shinuan.vslice.overlay.bridge.BridgeReturnHome.NOW
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** #370：回家吃喝的離開時機。開發自測不等於獨立 QA 驗收。 */
class HomeReturnGateTest {
  private val gate = HomeReturnGate()

  @Test
  fun `離開的原因分得出吃喝與玩球`() {
    gate.onReply(NOW, null)
    assertFalse(gate.forToy)
    val toy = HomeReturnGate()
    toy.onReply(NOW, null, toy = true)
    assertTrue(toy.forToy)
    assertTrue(toy.shouldLeave(1_000L, touching = false))
  }

  @Test
  fun `沒有要求：不離開`() {
    gate.onReply(null, 100L)
    assertFalse(gate.shouldLeave(1_000L, touching = false))
  }

  @Test
  fun `立即：不等目前動作結束，重複收到只離開一次`() {
    gate.onReply(NOW, 5_000L)
    assertTrue(gate.shouldLeave(1_000L, touching = false))
    gate.onReply(NOW, null)
    assertFalse(gate.shouldLeave(1_001L, touching = false))
  }

  @Test
  fun `玩家按著：等放開，期間沒帶要求的回覆不取消`() {
    gate.onReply(NOW, null)
    assertFalse(gate.shouldLeave(1_000L, touching = true))
    gate.onReply(null, null)
    assertTrue(gate.shouldLeave(2_000L, touching = false))
  }

  @Test
  fun `Priority 90：等到動作結束，且仍要等玩家放開`() {
    gate.onReply(AFTER_ACTION, 5_000L)
    assertFalse(gate.shouldLeave(4_999L, touching = false))
    assertFalse(gate.shouldLeave(5_000L, touching = true))
    assertTrue(gate.shouldLeave(5_001L, touching = false))
  }

  @Test
  fun `Priority 90 期間轉為 Priority 100：立即離開`() {
    gate.onReply(AFTER_ACTION, 5_000L)
    gate.onReply(NOW, null)
    assertTrue(gate.shouldLeave(1_000L, touching = false))
  }

  @Test
  fun `Priority 90 已結束而沒有結束時間：立即離開`() {
    gate.onReply(AFTER_ACTION, null)
    assertTrue(gate.shouldLeave(1_000L, touching = false))
  }
}
