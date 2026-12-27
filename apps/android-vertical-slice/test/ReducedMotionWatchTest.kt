package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.MotionRandom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** #292：放養中切換系統「移除動畫」即時生效。開發自測不等於獨立 QA 驗收。 */
class ReducedMotionWatchTest {
  private companion object {
    const val FAST = 0.01f
    val HISS = Answer("turn_back_angry", 9, Pose(local = 5, eyelid = 3, mouth = 2))
    val SIDE_LOCALS = setOf(2f, 6f, 7f, 8f, 9f, 10f)
    val DOCK = PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.92f)
    val SHELF = PerchPlatform("shelf", PerchKind.WIDGET, 0.1f, 0.9f, 0.6f)
  }

  /** 系統設定；改變時通知所有監聽者。 */
  private class Setting(var on: Boolean = false) {
    val observers = ArrayList<() -> Unit>()
    var registered = 0

    fun subscribe(onChange: () -> Unit): () -> Unit {
      registered++
      observers.add(onChange)
      return { observers.remove(onChange) }
    }

    fun set(value: Boolean) {
      on = value
      observers.toList().forEach { it() }
    }
  }

  private class Rig(answer: Answer = FakeBridge.WALK, platforms: List<PerchPlatform> = listOf(DOCK)) {
    val setting = Setting()
    val rec = RecordingOutput()
    val app = FakeBridge().also { it.answer = answer }
    val e = app.engine(rec, motionRng = MotionRandom { 0.0 })
    val watch = ReducedMotionWatch({ setting.on }, setting::subscribe, e::setReducedMotion)

    init {
      e.sideWalk = true
      e.setPlatforms(platforms)
      e.start(540f, 2400f)
      watch.start()
    }

    val local: Float get() = rec.last.getValue("localMotionIndex")
    val core: Float get() = rec.last.getValue("coreAnimIndex")

    fun run(sec: Float) = repeat(Math.round(sec / FAST)) { app.tick(e, FAST) }

    fun until(what: String, done: () -> Boolean) = apply {
      var left = 2000
      while (!done()) {
        assertTrue("$what：未達成（state=${e.state} local=$local）", left-- > 0)
        app.tick(e, FAST)
      }
    }

    fun untilLocal(what: String, value: Float) = until(what) { local == value }

    fun say(answer: Answer) { app.answer = answer }
  }

  private fun log(read: () -> Boolean, setting: Setting, got: MutableList<Boolean>) =
    ReducedMotionWatch(read, setting::subscribe, { got.add(it) })

  // ---- 監聽 ----

  @Test fun registersOnceAndAppliesEveryChange() {
    val s = Setting()
    val got = ArrayList<Boolean>()
    val w = log({ s.on }, s, got)
    w.start()
    w.start()
    assertEquals(1, s.registered)
    s.set(true)
    s.set(false)
    assertEquals(listOf(false, true, false), got)
  }

  @Test fun changeWhileRegisteringIsNotLost() {
    val s = Setting()
    val got = ArrayList<Boolean>()
    ReducedMotionWatch({ s.on }, { cb -> s.on = true; s.subscribe(cb) }, { got.add(it) }).start()
    assertEquals(true, got.last())
  }

  @Test fun refreshPicksUpChangeWithoutNotification() {
    val s = Setting()
    val got = ArrayList<Boolean>()
    val w = log({ s.on }, s, got)
    w.start()
    s.on = true // 關螢幕期間改變，但沒收到通知
    w.refresh()
    assertEquals(true, got.last())
  }

  @Test fun stopUnregistersAndIgnoresLateNotification() {
    val s = Setting()
    val got = ArrayList<Boolean>()
    val w = log({ s.on }, s, got)
    w.refresh()
    assertTrue("啟動前不套用", got.isEmpty())
    w.start()
    val late = s.observers.single()
    w.stop()
    w.stop()
    assertTrue("監聽不可殘留", s.observers.isEmpty())
    s.on = true
    late()
    w.refresh()
    assertEquals(listOf(false), got)
    w.start()
    assertEquals("重新啟動只有一個監聽，且讀到停止期間的改變", 1, s.observers.size)
    assertEquals(listOf(false, true), got)
  }

  @Test fun failedRegistrationStillReadsOnRefresh() {
    var on = false
    val got = ArrayList<Boolean>()
    val errors = ArrayList<Throwable>()
    val w = ReducedMotionWatch({ on }, { throw SecurityException("x") }, { got.add(it) }, { errors.add(it) })
    w.start()
    on = true
    w.refresh()
    w.stop()
    assertEquals(listOf(false, true), got)
    assertEquals(1, errors.size)
  }

  // ---- 接上引擎 ----

  @Test fun turningOnShowsFrontAtOnceInEverySideStageThenWalksFront() {
    for (stage in SIDE_LOCALS) {
      val r = Rig().untilLocal("local $stage", stage)
      val x = r.e.centerX
      val y = r.e.footY
      r.setting.set(true)
      val label = "local $stage"
      assertEquals(label, BehaviorState.IDLE, r.e.state)
      assertEquals(label, listOf(0f, 0f, 0f, 1f), listOf(r.core, r.local, r.rec.last["turnDir"], r.rec.last["sideWalkSpeed"]))
      assertEquals(label, x, r.e.centerX, 0f)
      assertEquals(label, y, r.e.footY, 0f)
      assertEquals(label, 0f, r.e.liftPx, 0f)

      val mark = r.rec.log.size
      r.until("$label 之後以正面走路") { r.e.state == BehaviorState.WALK && r.core == 1f }
      r.run(3f)
      assertTrue("$label 不得再出現側面", r.rec.values("localMotionIndex", mark).none { it in SIDE_LOCALS })
      assertNotEquals("$label 有在走", x, r.e.centerX)
      assertEquals(label, y, r.e.footY, 0f)
    }
  }

  @Test fun turningOffAllowsSideWalkAgain() {
    val r = Rig().untilLocal("側走", 9f)
    r.setting.set(true)
    r.until("正面走") { r.core == 1f }
    r.setting.set(false)
    r.say(FakeBridge.SIT)
    r.until("坐下") { r.core == 2f }
    r.say(FakeBridge.WALK.copy(startedAt = 20))
    r.untilLocal("恢復側走", 9f)
  }

  @Test fun togglingKeepsPressDragSleepHissAndJump() {
    val scenes = mapOf<String, () -> Rig>(
      "按住" to { Rig().untilLocal("側走", 9f).also { it.e.setPressed(true) } },
      "拖曳" to { Rig().untilLocal("側走", 9f).also { it.e.onDragStart(); it.e.onDragMove(300f, 900f) } },
      "睡覺" to { Rig(FakeBridge.SLEEP).also { r -> r.until("睡") { r.core == 3f } } },
      "哈氣" to { Rig(HISS).untilLocal("哈氣", 5f) },
      "蓄力" to { jump(BehaviorState.JUMP_PREP) },
      "空中" to { jump(BehaviorState.JUMP_AIR) },
    )
    for ((name, scene) in scenes) {
      val r = scene()
      val state = r.e.state
      val at = r.e.centerX to r.e.footY
      val mark = r.rec.log.size
      for (on in listOf(true, false)) {
        r.setting.set(on)
        assertEquals(name, state, r.e.state)
        assertEquals(name, at, r.e.centerX to r.e.footY)
        val pose = setOf("coreAnimIndex", "localMotionIndex", "isSleeping", "turnDir", "eyelidExprIndex", "mouthExprIndex")
        assertEquals("$name 姿勢不變", emptyList<Pair<String, Float>>(), r.rec.log.drop(mark).filter { it.first in pose })
      }
    }
  }

  @Test fun jumpAndDragFinishNormallyAfterTurningOn() {
    val air = jump(BehaviorState.JUMP_AIR)
    air.say(FakeBridge.SIT)
    air.setting.set(true)
    air.until("落在跳台後坐下") { air.core == 2f }
    assertEquals("shelf", air.e.currentPlatformId)

    val drag = Rig().untilLocal("側走", 9f)
    drag.e.onDragStart()
    drag.setting.set(true)
    drag.e.onDragMove(300f, 900f)
    drag.e.onDragEnd()
    drag.until("落地後以正面走路") { drag.e.state == BehaviorState.WALK }
    assertEquals(1f, drag.core)
    assertEquals(0f, drag.local)
  }

  private fun jump(state: BehaviorState): Rig {
    val r = Rig(FakeBridge.JUMP, listOf(SHELF, DOCK))
    return r.until("$state") { r.e.state == state }
  }
}
