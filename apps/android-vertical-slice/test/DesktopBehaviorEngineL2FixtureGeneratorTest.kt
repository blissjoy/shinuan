package com.shinuan.vslice.overlay

import java.io.File
import kotlin.random.Random
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * #324 批 2（D-263-43）：L2 fixture 產生器。實跑現行 [DesktopBehaviorEngine]（不修改正式程式碼），
 * 以腳本化亂數與反射呼叫其 L2 相關私有進入點（enterWalk／enterJumpPrep／enterRest），記錄每步位置、相位與事件，
 * 換算為正規化值後輸出 `tests/fixtures/behavior-layer/l2/<case>.json`，供 TS `@shinuan/motion-physics` 對照。
 *
 * - 設定環境變數 `SHINUAN_L2_FIXTURE_OUT=<目錄>` 時寫檔；未設定時與 repo 內既有 fixture 逐字比對；缺檔即失敗，比對檔數須等於案例數。
 * - 亂數映射（design.md §4.4）：nextBoolean ≡ v < 0.5、nextInt(n) ≡ floor(v·n)、nextFloat ≡ v。
 *   fixture 的 `rngSequence` 只含 L2 抽取點（方向、折返間隔、目標平台、目標 X）；Kotlin 端 L1 抽取（停留時間、尾巴等）以 0.5 填補。
 * - 事件由本產生器依 Kotlin 狀態轉移推導（Kotlin 現況無事件型別）：進入 LAND_SQUASH → Landed；setPlatforms／setScreen 使站立平台
 *   消失 → PlatformLost；拖曳進入點 → DragStarted／DragEnded；enterJumpPrep → JumpStarted；走到 walkRange 端點 → WalkReachedEdge。
 * - facing 取自引擎輸出的 turnDir 符號（僅 WALK／PLAY／JUMP_PREP／JUMP_AIR 有意義，其餘狀態沿用前值）。
 */
class DesktopBehaviorEngineL2FixtureGeneratorTest {
  private class ScriptedRandom : Random() {
    val queue = ArrayDeque<Double>()
    private fun take(): Double = queue.removeFirstOrNull() ?: 0.5
    override fun nextBits(bitCount: Int): Int = 0
    override fun nextDouble(): Double = take()
    override fun nextFloat(): Float = take().toFloat()
    override fun nextBoolean(): Boolean = take() < 0.5
    override fun nextInt(until: Int): Int = minOf((take() * until).toInt(), until - 1)
  }

  private class Sink : BehaviorOutput {
    var lastTurnDir = 0f
    override fun setNumber(name: String, value: Float) {
      if (name == "turnDir") lastTurnDir = value
    }
    override fun setBoolean(name: String, value: Boolean) {}
    override fun fireTrigger(name: String) {}
    override fun onPosition(centerX: Float, footY: Float) {}
  }

  private class St(
    val intent: String = "hold", // hold | walk | run | jump
    val target: String? = null,
    val pointer: String? = null, // drag_start | drag_move | drag_end
    val px: Double = 0.0,
    val py: Double = 0.0,
    val plats: List<PerchPlatform>? = null,
    val screen: FloatArray? = null,
    val rng: List<Double> = emptyList(),
    val dtMs: Int = 50,
  )

  private class Case(
    val name: String,
    val kotlinRef: String,
    val screen: FloatArray,
    val plats: List<PerchPlatform>,
    val cx: Double,
    val fy: Double,
    val steps: List<St>,
  )

  private val cls = DesktopBehaviorEngine::class.java
  private fun call(e: DesktopBehaviorEngine, name: String, types: Array<Class<*>>, vararg args: Any?): Any? {
    val m = cls.getDeclaredMethod(name, *types)
    m.isAccessible = true
    return m.invoke(e, *args)
  }
  private fun field(e: DesktopBehaviorEngine, name: String): Any? {
    val f = cls.getDeclaredField(name)
    f.isAccessible = true
    return f.get(e)
  }
  private fun platformById(e: DesktopBehaviorEngine, id: String?): PerchPlatform? =
    call(e, "platformById", arrayOf(String::class.java), id) as PerchPlatform?
  @Suppress("UNCHECKED_CAST")
  private fun walkRange(e: DesktopBehaviorEngine, p: PerchPlatform): Pair<Float, Float>? =
    call(e, "walkRange", arrayOf(PerchPlatform::class.java), p) as Pair<Float, Float>?
  @Suppress("UNCHECKED_CAST")
  private fun jumpTargets(e: DesktopBehaviorEngine, p: PerchPlatform?): List<PerchPlatform> =
    call(e, "jumpTargets", arrayOf(PerchPlatform::class.java), p) as List<PerchPlatform>

  private fun d(v: Double): String = v.toString()
  private fun q(s: String?): String = if (s == null) "null" else "\"" + s + "\""

  private fun platJson(p: PerchPlatform) =
    "{\"id\":${q(p.id)},\"kind\":${q(p.kind.name)},\"x1Norm\":${d(p.x1Norm.toDouble())},\"x2Norm\":${d(p.x2Norm.toDouble())}," +
      "\"yNorm\":${d(p.yNorm.toDouble())},\"enabled\":${p.enabled}}"
  private fun worldJson(s: FloatArray, plats: List<PerchPlatform>) =
    "{\"screen\":{\"widthPx\":${d(s[0].toDouble())},\"heightPx\":${d(s[1].toDouble())},\"catWidthPx\":${d(s[2].toDouble())}}," +
      "\"platforms\":[${plats.joinToString(",") { platJson(it) }}]}"

  private fun phaseOf(s: BehaviorState): String = when (s) {
    BehaviorState.IDLE, BehaviorState.SIT -> "grounded"
    BehaviorState.WALK, BehaviorState.PLAY -> "walking"
    BehaviorState.JUMP_PREP -> "jump_prep"
    BehaviorState.JUMP_AIR -> "jump_air"
    BehaviorState.LAND_SQUASH -> "landing_squash"
    BehaviorState.FALLING -> "falling"
    BehaviorState.DRAGGING -> "dragging"
    else -> throw AssertionError("產生器不應進入 L1 狀態 $s")
  }

  private val air = setOf(BehaviorState.FALLING, BehaviorState.JUMP_AIR)
  private val facingStates = setOf(BehaviorState.WALK, BehaviorState.PLAY, BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR)

  private fun generate(c: Case): String {
    val rng = ScriptedRandom()
    val sink = Sink()
    val e = DesktopBehaviorEngine(sink, rng)
    var scr = c.screen
    var plats = c.plats
    e.setScreen(scr[0], scr[1], scr[2])
    e.setPlatforms(plats)
    val rngSeq = ArrayList<Double>()
    var draws = 0
    var facing = 1
    var airStart: Double? = c.fy
    var airSource = "fall"
    val out = StringBuilder()
    out.append("{\n  \"schemaVersion\": 1,\n  \"layer\": \"L2\",\n  \"name\": ${q(c.name)},\n  \"seed\": null,\n")
    out.append("  \"provenance\": {\"source\": \"kotlin-junit\", \"commit\": \"3e2d6fb\", ")
    out.append("\"generator\": \"apps/android-vertical-slice/test/DesktopBehaviorEngineL2FixtureGeneratorTest.kt\", ")
    out.append("\"kotlinRef\": ${q(c.kotlinRef)}},\n")
    out.append("  \"initial\": {\"centerXNorm\": ${d(c.fy.let { c.cx })}, \"footYNorm\": ${d(c.fy)}, \"world\": ${worldJson(scr, plats)}},\n")
    val stepLines = ArrayList<String>()
    var atMs = 0

    fun fyN() = e.footY.toDouble() / scr[1].toDouble()
    data class Snap(val state: BehaviorState, val fy: Double, val pid: String?)
    fun snap() = Snap(e.state, fyN(), e.currentPlatformId)

    // 依子呼叫前後狀態推導事件（kind：start／platforms／screen／drag_start／drag_end／intent／tick）
    fun observe(kind: String, b: Snap, ev: MutableList<String>) {
      val a = e.state
      val startedFalling = kind != "tick" && kind != "intent" && a != b.state &&
        (a == BehaviorState.FALLING || a == BehaviorState.LAND_SQUASH) || (kind == "start")
      if (kind == "platforms" || kind == "screen") {
        val lost = b.pid != null && b.state != BehaviorState.DRAGGING && b.state !in air && startedFalling &&
          plats.none { it.enabled && it.id == b.pid }
        if (lost) ev.add("{\"type\":\"PlatformLost\",\"platformId\":${q(b.pid)}}")
      }
      if (kind == "drag_start" && b.state != BehaviorState.DRAGGING && a == BehaviorState.DRAGGING) {
        ev.add("{\"type\":\"DragStarted\"}")
        airStart = null
      }
      if (kind == "drag_end" && b.state == BehaviorState.DRAGGING) {
        ev.add("{\"type\":\"DragEnded\",\"fell\":${a == BehaviorState.FALLING}}")
      }
      if (startedFalling) {
        if (!(b.state == BehaviorState.FALLING && airStart != null)) airStart = b.fy.coerceIn(0.0, 1.0)
        airSource = "fall"
      }
      if (kind == "tick" && b.state == BehaviorState.JUMP_PREP && a == BehaviorState.JUMP_AIR) {
        airStart = b.fy
        airSource = "jump"
      }
      if (a == BehaviorState.LAND_SQUASH && b.state != BehaviorState.LAND_SQUASH) {
        val drop = fyN() - (airStart ?: fyN())
        ev.add("{\"type\":\"Landed\",\"platformId\":${q(e.currentPlatformId)},\"dropHeightRatio\":${d(drop)},\"source\":${q(airSource)}}")
        airStart = null
      }
      if (kind == "tick" && (a == BehaviorState.WALK || a == BehaviorState.PLAY)) {
        val cur = platformById(e, e.currentPlatformId)
        val r = if (cur != null) walkRange(e, cur) else null
        if (r != null && (e.centerX == r.first || e.centerX == r.second)) ev.add("{\"type\":\"WalkReachedEdge\"}")
      }
      if (a in facingStates && sink.lastTurnDir != 0f) facing = if (sink.lastTurnDir > 0f) 1 else -1
    }

    val startEvents = ArrayList<String>()
    run {
      val b = Snap(BehaviorState.FALLING, c.fy, null)
      e.start((c.cx * scr[0]).toFloat(), (c.fy * scr[1]).toFloat())
      observe("start", b, startEvents)
    }

    for ((i, st) in c.steps.withIndex()) {
      val ev = ArrayList<String>()
      if (i == 0) ev.addAll(startEvents)
      var worldChanged = false
      st.plats?.let {
        plats = it
        val b = snap()
        e.setPlatforms(it)
        observe("platforms", b, ev)
        worldChanged = true
      }
      st.screen?.let {
        val b = snap()
        scr = it
        e.setScreen(it[0], it[1], it[2])
        observe("screen", b, ev)
        worldChanged = true
      }
      when (st.pointer) {
        "drag_start" -> { val b = snap(); e.onDragStart(); observe("drag_start", b, ev) }
        "drag_move" -> { val b = snap(); e.onDragMove((st.px * scr[0]).toFloat(), (st.py * scr[1]).toFloat()); observe("drag_move", b, ev) }
        "drag_end" -> { val b = snap(); e.onDragEnd(); observe("drag_end", b, ev) }
        null -> {}
        else -> throw AssertionError(st.pointer)
      }
      // intent：只在 IDLE／SIT（grounded）與 WALK／PLAY（walking）受理
      var used = 0
      val s0 = e.state
      val grounded = s0 == BehaviorState.IDLE || s0 == BehaviorState.SIT
      val walking = s0 == BehaviorState.WALK || s0 == BehaviorState.PLAY
      if (grounded || walking) {
        val b = snap()
        val cur = platformById(e, e.currentPlatformId)
        when (st.intent) {
          "hold" -> if (walking) call(e, "enterRest", arrayOf())
          "walk", "run" -> {
            val run = st.intent == "run"
            val walkable = cur != null && PerchGrid.canWalkOnPlatform(cur, scr[0], scr[2]) && walkRange(e, cur) != null
            if (!walkable) {
              if (walking) call(e, "enterRest", arrayOf())
            } else if (!(walking && (s0 == BehaviorState.PLAY) == run)) {
              rng.queue.add(0.5) // stateTimer（L1）
              rng.queue.add(st.rng[used++]) // dir（:486）
              if (run) rng.queue.add(st.rng[used++]) else rng.queue.add(0.5) // reverseTimer（:487；walk 不用）
              if (!run) rng.queue.add(0.5) // tail（L3）
              call(e, "enterWalk", arrayOf(java.lang.Boolean.TYPE), run)
            }
          }
          "jump" -> {
            val targets = jumpTargets(e, cur)
            if (targets.isNotEmpty()) {
              val t = if (st.target != null) {
                targets.firstOrNull { it.id == st.target }
              } else {
                rng.queue.add(st.rng[used++])
                targets[rng.nextInt(targets.size)] // :520
              }
              if (t != null) {
                if (walkRange(e, t) != null) rng.queue.add(st.rng[used++]) // :528
                call(e, "enterJumpPrep", arrayOf(PerchPlatform::class.java), t)
                ev.add("{\"type\":\"JumpStarted\",\"toPlatformId\":${q(t.id)}}")
              }
            }
          }
          else -> throw AssertionError(st.intent)
        }
        assertTrue("${c.name} step ${i + 1}: intent 抽取未用盡", rng.queue.isEmpty())
        observe("intent", b, ev)
      }
      // tick：剩餘 L2 抽取（奔跑折返）
      while (used < st.rng.size) rng.queue.add(st.rng[used++])
      run {
        val b = snap()
        e.tick(st.dtMs / 1000f)
        observe("tick", b, ev)
      }
      assertTrue("${c.name} step ${i + 1}: tick 抽取未用盡", rng.queue.isEmpty())
      rngSeq.addAll(st.rng)
      draws += st.rng.size
      atMs += st.dtMs

      // affordances（DesktopBehaviorEngine.kt:504-515）
      val cur = platformById(e, e.currentPlatformId)
      val canWalk = cur != null && PerchGrid.canWalkOnPlatform(cur, scr[0], scr[2]) && walkRange(e, cur) != null
      val canJump = jumpTargets(e, cur).isNotEmpty()
      val vy = (field(e, "vy") as Float).toDouble() / scr[1].toDouble()

      val input = StringBuilder()
      input.append("\"intent\":")
      input.append(
        when (st.intent) {
          "jump" -> if (st.target != null) "{\"kind\":\"jump_to\",\"platformId\":${q(st.target)}}" else "{\"kind\":\"jump_to\"}"
          else -> "{\"kind\":${q(st.intent)}}"
        },
      )
      when (st.pointer) {
        "drag_move" -> input.append(",\"pointer\":{\"kind\":\"drag_move\",\"xNorm\":${d(st.px)},\"yNorm\":${d(st.py)}}")
        null -> {}
        else -> input.append(",\"pointer\":{\"kind\":${q(st.pointer)}}")
      }
      if (worldChanged) input.append(",\"world\":${worldJson(scr, plats)}")
      val frame = "{\"phase\":${q(phaseOf(e.state))},\"centerXNorm\":${d(e.centerX.toDouble() / scr[0].toDouble())}," +
        "\"footYNorm\":${d(fyN())},\"facing\":$facing,\"platformId\":${q(e.currentPlatformId)},\"velocityYNormPerSec\":${d(vy)}}"
      stepLines.add(
        "    {\"atMs\":$atMs,\"dtMs\":${st.dtMs},\"input\":{$input},\"expect\":{\"frame\":$frame,\"events\":[${ev.joinToString(",")}]," +
          "\"rngDraws\":$draws,\"affordances\":{\"canWalk\":$canWalk,\"canJump\":$canJump,\"onPlatform\":${cur != null}}}}",
      )
    }
    out.append("  \"rngSequence\": [${rngSeq.joinToString(",") { d(it) }}],\n")
    out.append("  \"steps\": [\n${stepLines.joinToString(",\n")}\n  ],\n")
    out.append("  \"tolerance\": {\"normalizedPosition\": 1.0E-6}\n}\n")
    return out.toString()
  }

  // ---- 案例 ----
  private val portrait = floatArrayOf(1024f, 2048f, 128f)
  private val landscape = floatArrayOf(2048f, 1024f, 128f)
  private val narrowScreen = floatArrayOf(512f, 2048f, 128f)
  private val dock = PerchPlatform("dock", PerchKind.DOCK, 0f, 1f, 0.875f)
  private val shelf = PerchPlatform("shelf", PerchKind.WIDGET, 0.5f, 0.875f, 0.625f)
  private val widget = PerchPlatform("widget", PerchKind.WIDGET, 0.25f, 0.625f, 0.5f)
  private val mid = PerchPlatform("mid", PerchKind.WIDGET, 0.25f, 0.75f, 0.75f)
  private val top = PerchPlatform("top", PerchKind.WIDGET, 0.5f, 0.875f, 0.5625f)
  private val tile = PerchPlatform("tile", PerchKind.APP_TILE, 0.25f, 0.375f, 0.625f)

  private fun holds(n: Int) = List(n) { St() }

  private fun cases(): List<Case> = listOf(
    Case(
      "walk-edge-bounce", "DesktopBehaviorEngine.kt:483-494,576-607", portrait, listOf(dock), 0.125, 0.875,
      holds(9) + St("walk", rng = listOf(0.75)) + List(20) { St("walk") } + St(),
    ),
    Case(
      "run-reverse", "DesktopBehaviorEngine.kt:483-494,576-607", portrait, listOf(dock), 0.5, 0.875,
      holds(9) + St("run", rng = listOf(0.25, 0.28125)) + List(19) { St("run") } + St("run", rng = listOf(0.5)) +
        List(4) { St("run") },
    ),
    Case(
      "jump-up", "DesktopBehaviorEngine.kt:520-538,609-651", portrait, listOf(dock, shelf), 0.25, 0.875,
      holds(9) + St("jump", rng = listOf(0.5, 0.5)) + holds(24),
    ),
    Case(
      "jump-through-ignores-intents", "DesktopBehaviorEngine.kt:526-538,609-651; PerchGrid.kt:83-114",
      portrait, listOf(dock, mid, top), 0.375, 0.875,
      holds(9) + St("jump", target = "top", rng = listOf(0.5)) + List(20) { St("run") } + St(),
    ),
    Case(
      "initial-fall-offside", "DesktopBehaviorEngine.kt:212-226,653-671", portrait, listOf(dock, widget), 0.125, 0.25,
      holds(16),
    ),
    Case(
      "drag-drop", "DesktopBehaviorEngine.kt:230-255,540-566,653-671", portrait, listOf(dock, widget), 0.5, 0.875,
      holds(9) + St(pointer = "drag_start") + St(pointer = "drag_move", px = 0.375, py = 0.125) + St(pointer = "drag_end") +
        holds(12),
    ),
    Case(
      "platform-lost", "DesktopBehaviorEngine.kt:201-209,540-566", portrait, listOf(dock, widget), 0.375, 0.25,
      holds(11) + St(plats = listOf(dock)) + holds(14),
    ),
    Case(
      "resize-falling", "DesktopBehaviorEngine.kt:155-198", portrait, listOf(dock), 0.375, 0.125,
      holds(4) + St(screen = landscape) + holds(15),
    ),
    Case(
      "resize-jump-air", "DesktopBehaviorEngine.kt:155-198,609-651", portrait, listOf(dock, shelf), 0.25, 0.875,
      holds(9) + St("jump", rng = listOf(0.5, 0.5)) + holds(6) + St(screen = landscape) + holds(14),
    ),
    Case(
      "resize-standing-walk", "DesktopBehaviorEngine.kt:155-198,576-607", portrait, listOf(dock), 0.078125, 0.875,
      holds(9) + St("walk", rng = listOf(0.75)) + St("walk") + St("walk", screen = narrowScreen) + List(4) { St("walk") },
    ),
    Case(
      "resize-platform-gone", "DesktopBehaviorEngine.kt:155-209", portrait, listOf(dock, widget), 0.375, 0.25,
      holds(13) + St(plats = listOf(dock), screen = landscape) + holds(13),
    ),
    Case(
      "resize-jump-prep", "DesktopBehaviorEngine.kt:155-198,526-553", portrait, listOf(dock, shelf), 0.25, 0.875,
      holds(9) + St("jump", rng = listOf(0.5, 0.5)) + St() + St(screen = landscape) + holds(4),
    ),
    Case(
      "resize-dragging", "DesktopBehaviorEngine.kt:155-198,230-255", portrait, listOf(dock), 0.5, 0.875,
      holds(9) + St(pointer = "drag_start") + St(pointer = "drag_move", px = 0.5, py = 0.25) + St(screen = landscape) +
        St(pointer = "drag_move", px = 0.75, py = 0.5) + St(pointer = "drag_end") + holds(12),
    ),
    Case(
      "narrow-tile-affordances", "DesktopBehaviorEngine.kt:504-515,576-583; PerchGrid.kt:73-80", portrait,
      listOf(dock, tile), 0.3125, 0.25,
      holds(20) + St("walk") + St("run") + St(),
    ),
  )

  @Test
  fun generateOrVerifyL2Fixtures() {
    val outDir = System.getenv("SHINUAN_L2_FIXTURE_OUT")?.let { File(it) }
    val repoDir = File("../../../../tests/fixtures/behavior-layer/l2")
    var verified = 0
    val all = cases()
    for (c in all) {
      val json = generate(c)
      if (outDir != null) {
        outDir.mkdirs()
        File(outDir, "${c.name}.json").writeText(json, Charsets.UTF_8)
        println("L2 fixture written: ${c.name}.json (${c.steps.size} steps)")
      } else {
        val f = File(repoDir, "${c.name}.json")
        assertTrue("fixture 檔不存在：${f.path}", f.exists())
        verified++
        assertEquals("${c.name}.json 與 Kotlin 現行輸出不一致", json, f.readText(Charsets.UTF_8))
      }
    }
    if (outDir == null) assertEquals("比對檔數須等於產生案例數", all.size, verified)
    println("L2 fixture verified: $verified / ${all.size}")
  }
}
