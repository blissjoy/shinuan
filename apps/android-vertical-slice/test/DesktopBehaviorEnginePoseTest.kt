package com.shinuan.vslice.overlay

import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DesktopBehaviorEnginePoseTest {
  /** 可控 rng：nextFloat 先吃佇列、之後回預設；nextBoolean／nextInt／nextDouble 固定。 */
  private class ScriptRandom : Random() {
    val floats = ArrayDeque<Float>()
    var default = 0.99f
    override fun nextBits(bitCount: Int) = 0
    override fun nextFloat(): Float = floats.removeFirstOrNull() ?: default
    override fun nextBoolean() = true
    var intVal = 0
    override fun nextInt(until: Int) = minOf(intVal, until - 1)
    override fun nextDouble() = 0.5
  }

  private class Rec : BehaviorOutput {
    val log = ArrayList<Pair<String, Float>>()
    val last = HashMap<String, Float>()
    override fun setNumber(name: String, value: Float) { log.add(name to value); last[name] = value }
    override fun setBoolean(name: String, value: Boolean) { log.add(name to if (value) 1f else 0f); last[name] = if (value) 1f else 0f }
    override fun fireTrigger(name: String) { log.add(name to -1f) }
    override fun onPosition(centerX: Float, footY: Float) {}
  }

  private fun engine(rng: ScriptRandom, rec: Rec): DesktopBehaviorEngine {
    val e = DesktopBehaviorEngine(rec, rng)
    e.setScreen(1080f, 2400f, 340f)
    e.start(540f, 2400f)
    return e
  }

  private fun tickFor(e: DesktopBehaviorEngine, sec: Float) {
    var t = 0f
    while (t < sec) { e.tick(0.05f); t += 0.05f }
  }

  private fun tickUntil(e: DesktopBehaviorEngine, s: BehaviorState, limit: Float = 60f) {
    var t = 0f
    while (e.state != s && t < limit) { e.tick(0.05f); t += 0.05f }
    assertEquals(s, e.state)
  }

  /** 落地後進入臥息（第一個 nextFloat < 0.25 → LOAF，第二個為停留長度）。 */
  private fun loafEngine(rec: Rec, rng: ScriptRandom = ScriptRandom(), timerFloat: Float = 0.5f): DesktopBehaviorEngine {
    rng.floats.addAll(listOf(0.1f, timerFloat))
    val e = engine(rng, rec)
    tickUntil(e, BehaviorState.LOAF)
    return e
  }

  /** 落地後進入 IDLE（loaf 擲骰 0.9、nextBoolean=true 為 SIT，故用 SIT 作一般休息）。 */
  private fun sitEngine(rec: Rec, rng: ScriptRandom = ScriptRandom()): DesktopBehaviorEngine {
    rng.floats.addAll(listOf(0.9f, 0.99f)) // 非臥息、停留 ~6 秒
    val e = engine(rng, rec)
    tickUntil(e, BehaviorState.SIT)
    return e
  }

  /** 以 sleepAfter=3 的種子：直接用 tick 走到 DROWSY。 */
  private fun drowsyEngine(rec: Rec, rng: ScriptRandom): DesktopBehaviorEngine {
    val e = engine(rng, rec)
    tickUntil(e, BehaviorState.DROWSY, 600f)
    return e
  }

  @Test fun loafWritesCore6Eyelid5() {
    val rec = Rec()
    val e = loafEngine(rec)
    assertEquals(6f, rec.last["coreAnimIndex"])
    assertEquals(5f, rec.last["eyelidExprIndex"])
    assertEquals(0f, rec.last["mouthExprIndex"])
    assertEquals(0f, rec.last["tailStateIndex"])
    assertFalse(rec.log.any { it.first == "blinkTrigger" }) // 臥息不跑 LifeMotion
    assertEquals(BehaviorState.LOAF, e.state)
  }

  @Test fun loafYawnsThenReturnsToHalfEyelid() {
    val rec = Rec()
    val rng = ScriptRandom()
    // 一次臥息最長 6 秒；yawnClock 跨次累計，連續多次臥息後必達 8 秒，擲骰 0.1 < 0.2 打哈欠
    val e = loafEngine(rec, rng, 0.99f)
    rng.default = 0.1f
    var guard = 0
    while (rec.last["mouthExprIndex"] != 5f && guard++ < 4000) {
      e.tick(0.05f)
      if (e.state != BehaviorState.LOAF) { rng.floats.addAll(listOf(0.1f, 0.99f)); tickUntil(e, BehaviorState.LOAF, 600f) }
    }
    assertEquals(5f, rec.last["mouthExprIndex"])
    assertEquals(1f, rec.last["eyelidExprIndex"])
    assertEquals(BehaviorState.LOAF, e.state)
    tickFor(e, 1.6f)
    if (e.state == BehaviorState.LOAF) {
      assertEquals(0f, rec.last["mouthExprIndex"])
      assertEquals(5f, rec.last["eyelidExprIndex"])
    }
  }

  @Test fun drowsyThenSleepWithEitherPose() {
    for (side in listOf(false, true)) {
      val rec = Rec()
      val rng = ScriptRandom()
      rng.default = 0.9f // 非臥息
      val e = drowsyEngine(rec, rng)
      assertEquals(5f, rec.last["eyelidExprIndex"])
      assertEquals(0f, rec.last["mouthExprIndex"])
      tickFor(e, 1.0f)
      assertEquals(BehaviorState.DROWSY, e.state)
      rng.floats.add(0.5f) // 睡眠長度
      rng.floats.add(if (side) 0.1f else 0.9f) // 睡姿：< 0.5 側睡
      tickFor(e, 0.3f)
      assertEquals(BehaviorState.SLEEP, e.state)
      assertEquals(if (side) 14f else 3f, rec.last["coreAnimIndex"])
      assertEquals(1f, rec.last["isSleeping"])
      assertEquals(2f, rec.last["eyelidExprIndex"])
      assertEquals(6f, rec.last["tailStateIndex"])
    }
  }

  private fun sleepingEngine(rec: Rec, rng: ScriptRandom): DesktopBehaviorEngine {
    rng.default = 0.9f
    val e = drowsyEngine(rec, rng)
    rng.floats.addAll(listOf(0.0f, 0.9f)) // 睡 10 秒、蜷睡
    tickUntil(e, BehaviorState.SLEEP)
    return e
  }

  @Test fun wakingSequenceEyelid5ThenYawnThenRest() {
    val rec = Rec()
    val rng = ScriptRandom()
    val e = sleepingEngine(rec, rng)
    tickFor(e, 10.2f)
    assertEquals(BehaviorState.WAKING, e.state)
    assertEquals(0f, rec.last["isSleeping"])
    assertEquals(0f, rec.last["coreAnimIndex"])
    assertEquals(5f, rec.last["eyelidExprIndex"])
    assertEquals(0f, rec.last["mouthExprIndex"])
    tickFor(e, 0.8f)
    assertEquals(5f, rec.last["mouthExprIndex"])
    assertEquals(1f, rec.last["eyelidExprIndex"])
    rng.default = 0.9f
    tickFor(e, 1.6f)
    assertTrue(e.state == BehaviorState.IDLE || e.state == BehaviorState.SIT || e.state == BehaviorState.LOAF)
  }

  @Test fun tapWhileSleepingWakesWithoutPet() {
    val rec = Rec()
    val rng = ScriptRandom()
    val e = sleepingEngine(rec, rng)
    e.onTap(0.5f, 0.36f)
    assertEquals(BehaviorState.WAKING, e.state)
    assertEquals(5f, rec.last["eyelidExprIndex"])
    assertEquals(0f, rec.last["isSleeping"])
  }

  @Test fun tapTailWhileSleepingIsNotCountedAsPoke() {
    val rec = Rec()
    val rng = ScriptRandom()
    val e = sleepingEngine(rec, rng)
    e.onTap(0.83f, 0.68f) // 睡覺中：只叫醒，不計數
    assertEquals(BehaviorState.WAKING, e.state)
    repeat(3) { e.onTap(0.83f, 0.68f); tickFor(e, 0.2f) } // 醒後 3 次計入
    assertTrue(e.state != BehaviorState.HISS) // 若睡覺中那次被計入，這裡就會是第 4 次而哈氣
    e.onTap(0.83f, 0.68f) // 醒後第 4 次
    assertEquals(BehaviorState.HISS, e.state)
  }

  @Test fun playEndsInPlayPoseThenRest() {
    val rec = Rec()
    val rng = ScriptRandom()
    rng.default = 0.9f
    val e = engine(rng, rec)
    tickUntil(e, BehaviorState.SIT)
    rng.intVal = 1 // 休息結束時 options[1] = PLAY
    tickUntil(e, BehaviorState.PLAY)
    rng.intVal = 0
    rng.default = 0.5f
    tickUntil(e, BehaviorState.PLAY_POSE)
    assertEquals(7f, rec.last["coreAnimIndex"])
    assertEquals(0f, rec.last["localMotionIndex"])
    assertEquals(1f, rec.last["eyelidExprIndex"])
    assertEquals(1f, rec.last["mouthExprIndex"])
    assertEquals(1f, rec.last["tailStateIndex"])
    tickFor(e, 1.9f)
    assertEquals(BehaviorState.PLAY_POSE, e.state)
    tickFor(e, 0.2f)
    assertTrue(e.state != BehaviorState.PLAY_POSE)
  }

  @Test fun dragInterruptsTransitions() {
    val rec = Rec()
    val e = loafEngine(rec)
    e.onDragStart()
    assertEquals(BehaviorState.DRAGGING, e.state)
    val rng = ScriptRandom()
    val e2 = drowsyEngine(Rec(), rng)
    e2.onDragStart()
    assertEquals(BehaviorState.DRAGGING, e2.state)
    tickFor(e2, 2f)
    assertEquals(BehaviorState.DRAGGING, e2.state)
    val e3 = sleepingEngine(Rec(), ScriptRandom())
    e3.onTap(0.5f, 0.36f)
    e3.onDragStart()
    assertEquals(BehaviorState.DRAGGING, e3.state)
  }

  // ---- 連戳尾巴哈氣 ----
  private val TAIL_X = 0.83f
  private val TAIL_Y = 0.68f

  private fun pokeTail(e: DesktopBehaviorEngine, gapSec: Float = 0.2f) {
    e.onTap(TAIL_X, TAIL_Y)
    tickFor(e, gapSec)
  }

  @Test fun fourthTailPokeHissesThirdDoesNot() {
    val rec = Rec()
    val e = sitEngine(rec)
    repeat(3) { pokeTail(e, 1.6f) } // PET 1.5 秒後回休息
    assertTrue(e.state != BehaviorState.HISS)
    // 第 4 次需處於可被點的狀態
    e.onTap(TAIL_X, TAIL_Y)
    assertEquals(BehaviorState.HISS, e.state)
    assertEquals(0f, rec.last["coreAnimIndex"])
    assertEquals(0f, rec.last["localMotionIndex"])
    assertEquals(0f, rec.last["isSleeping"])
    assertEquals(0f, rec.last["eyelidExprIndex"])
    assertEquals(4f, rec.last["mouthExprIndex"])
    assertEquals(4f, rec.last["tailStateIndex"])
    assertEquals(0f, rec.last["petTilt"])
  }

  @Test fun fourBackPokesHiss() {
    val rec = Rec()
    val e = sitEngine(rec)
    repeat(3) { e.onTap(0.5f, 0.66f); tickFor(e, 1.6f) }
    assertTrue(e.state != BehaviorState.HISS)
    e.onTap(0.5f, 0.66f)
    assertEquals(BehaviorState.HISS, e.state)
  }

  @Test fun mixedBackAndTailPokesHiss() {
    val rec = Rec()
    val e = sitEngine(rec)
    e.onTap(0.5f, 0.66f); tickFor(e, 1.6f)
    e.onTap(TAIL_X, TAIL_Y); tickFor(e, 1.6f)
    e.onTap(0.5f, 0.66f); tickFor(e, 1.6f)
    assertTrue(e.state != BehaviorState.HISS)
    e.onTap(TAIL_X, TAIL_Y)
    assertEquals(BehaviorState.HISS, e.state)
  }

  @Test fun headTapsDoNotCountAsPokes() {
    val rec = Rec()
    val e = sitEngine(rec)
    repeat(5) { e.onTap(0.5f, 0.36f); tickFor(e, 1.6f) }
    assertTrue(e.state != BehaviorState.HISS)
    // 頭的點擊不計入：之後 3 次戳背仍不哈氣
    repeat(3) { e.onTap(0.5f, 0.66f); tickFor(e, 1.6f) }
    assertTrue(e.state != BehaviorState.HISS)
  }

  @Test fun oldPokesOutsideWindowDoNotCount() {
    val rec = Rec()
    val rng = ScriptRandom()
    val e = sitEngine(rec, rng)
    repeat(3) { pokeTail(e, 1.6f) }
    rng.default = 0.9f
    tickFor(e, 8f) // 3 次點擊已超過 10 秒
    e.onTap(TAIL_X, TAIL_Y)
    assertTrue(e.state != BehaviorState.HISS)
  }

  @Test fun hissLastsFourSecondsThenCooldownBlocks() {
    val rec = Rec()
    val rng = ScriptRandom()
    val e = sitEngine(rec, rng)
    repeat(3) { pokeTail(e, 1.6f) }
    e.onTap(TAIL_X, TAIL_Y)
    assertEquals(BehaviorState.HISS, e.state)
    e.onTap(0.5f, 0.36f) // 哈氣中再點不打斷
    assertEquals(BehaviorState.HISS, e.state)
    tickFor(e, 3.8f)
    assertEquals(BehaviorState.HISS, e.state)
    tickFor(e, 0.3f)
    assertTrue(e.state != BehaviorState.HISS)
    // 冷卻 15 秒內連點 4 次尾巴不觸發
    rng.default = 0.9f
    repeat(5) {
      tickFor(e, 1.6f)
      e.onTap(TAIL_X, TAIL_Y)
      assertTrue(e.state != BehaviorState.HISS)
    }
  }

  @Test fun tailTouchNoLongerBlinks() {
    val rec = Rec()
    val e = sitEngine(rec)
    val mark = rec.log.size
    e.onTap(TAIL_X, TAIL_Y)
    assertEquals(BehaviorState.PET, e.state)
    assertFalse(rec.log.drop(mark).any { it.first == "blinkTrigger" })
    assertEquals(2f, rec.last["tailStateIndex"])
  }

  @Test fun dragInterruptsHiss() {
    val rec = Rec()
    val e = sitEngine(rec)
    repeat(3) { pokeTail(e, 1.6f) }
    e.onTap(TAIL_X, TAIL_Y)
    assertEquals(BehaviorState.HISS, e.state)
    e.onDragStart()
    assertEquals(BehaviorState.DRAGGING, e.state)
  }

  @Test fun dragInterruptedHissKeepsCooldownFromTrigger() {
    // 冷卻截止＝觸發時刻＋4＋15 秒（同 Game Core negativeCooldownEndsAt），拖曳中斷不縮短也不延長。
    val rec = Rec()
    val rng = ScriptRandom()
    val e = sitEngine(rec, rng)
    repeat(3) { pokeTail(e, 1.6f) }
    e.onTap(TAIL_X, TAIL_Y)
    assertEquals(BehaviorState.HISS, e.state)
    tickFor(e, 1f)
    e.onDragStart()
    e.onDragEnd()
    rng.default = 0.9f
    tickFor(e, 17f) // 觸發後約 18 秒：仍在冷卻
    tickUntilTappable(e)
    repeat(4) { e.onTap(TAIL_X, TAIL_Y); assertTrue(e.state != BehaviorState.HISS); tickFor(e, 0.05f) }
    tickFor(e, 2f) // 觸發後約 20 秒：冷卻已過，冷卻中的點擊不記錄
    tickUntilTappable(e)
    e.onTap(TAIL_X, TAIL_Y)
    assertTrue(e.state != BehaviorState.HISS)
  }

  private fun tickUntilTappable(e: DesktopBehaviorEngine) {
    var t = 0f
    while (t < 30f && e.state in setOf(BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR, BehaviorState.FALLING,
        BehaviorState.DRAGGING, BehaviorState.LAND_SQUASH)) { tickFor(e, 0.05f); t += 0.05f }
  }
}
