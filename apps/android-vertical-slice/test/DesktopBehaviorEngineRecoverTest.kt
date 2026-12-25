package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * #324 PR-2 預審 NB-2／NB-3 修正的鎖定測試：
 * - NB-2：recoverAfterError（forceFall）在 L2 狀態已存在時，不得經像素來回換算而穿過目前站立的平台。
 * - NB-3：L2 於 react 內由非走路轉為走路時，畫面朝向（turnDir）須與移動方向一致。
 */
class DesktopBehaviorEngineRecoverTest {
  private class Sink : BehaviorOutput {
    var lastTurnDir = 0f
    override fun setNumber(name: String, value: Float) {
      if (name == "turnDir") lastTurnDir = value
    }
    override fun setBoolean(name: String, value: Boolean) {}
    override fun fireTrigger(name: String) {}
    override fun onPosition(centerX: Float, footY: Float) {}
  }

  private fun settle(e: DesktopBehaviorEngine, maxTicks: Int = 1200) {
    var n = 0
    while ((e.state == BehaviorState.FALLING || e.state == BehaviorState.LAND_SQUASH) && n < maxTicks) {
      e.tick(1f / 60f)
      n++
    }
    assertTrue("未在 $maxTicks 幀內落定（state=${e.state}）", e.state != BehaviorState.FALLING && e.state != BehaviorState.LAND_SQUASH)
  }

  @Test
  fun recoverAfterErrorKeepsCatOnCurrentPlatform() {
    // 含會產生 Float 捨入的解析度與 yNorm（含 1440x3120／0.374、1080x2340／0.4567），再以格點掃描擴大涵蓋
    val cases = ArrayList<Triple<Float, Float, Float>>()
    cases += Triple(1440f, 3120f, 0.374f)
    cases += Triple(1080f, 2340f, 0.4567f)
    for (w in listOf(720f, 1080f, 1170f, 1284f, 1440f)) {
      for (h in listOf(1920f, 2340f, 2400f, 2532f, 3120f, 3200f)) {
        for (i in 0 until 30) cases += Triple(w, h, 0.2f + i * 0.0173f)
      }
    }
    for ((w, h, y) in cases) {
      val e = FakeBridge().engine(Sink())
      e.setScreen(w, h, 340f)
      e.setPlatforms(
        listOf(
          PerchPlatform("shelf", PerchKind.WIDGET, 0.1f, 0.9f, y),
          PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f),
        ),
      )
      e.start(w * 0.5f, (y - 0.1f) * h) // 從平台上方落下
      settle(e)
      assertEquals("[$w x $h, y=$y] 先落在 shelf", "shelf", e.currentPlatformId)
      e.recoverAfterError()
      settle(e)
      assertEquals("[$w x $h, y=$y] recoverAfterError 後仍在同一平台", "shelf", e.currentPlatformId)
    }
  }

  @Test
  fun restartedWalkWritesFacingMatchingMovement() {
    var scenarios = 0
    for (seed in 1..60) {
      val sink = Sink()
      val app = FakeBridge().also { it.answer = FakeBridge.WALK }
      val e = app.engine(sink, seed)
      e.start(540f, 2400f)
      var n = 0
      while (e.state != BehaviorState.WALK && n < 6000) {
        app.tick(e, 1f / 60f)
        n++
      }
      if (e.state != BehaviorState.WALK) continue
      e.setScreen(1081f, 2400f, 1100f) // 貓寬大於螢幕：可走範圍消失，L2 暫時離開 WALKING
      e.setScreen(1080f, 2400f, 340f) // 範圍恢復：L2 重新開始走路（重抽方向）
      repeat(60) { e.tick(1f / 60f) } // 起步與轉身都是漸進的（#291）
      val x0 = e.centerX
      e.tick(1f / 60f)
      val dx = e.centerX - x0
      if (dx == 0f) continue
      scenarios++
      assertEquals("seed=$seed：turnDir 方向須與移動方向一致（turnDir=${sink.lastTurnDir}, dx=$dx）", Math.signum(dx), Math.signum(sink.lastTurnDir), 0f)
    }
    assertTrue("至少要有一個種子走到「走路中被迫離開再重新開始」的情境（實際 $scenarios）", scenarios > 0)
  }
}
