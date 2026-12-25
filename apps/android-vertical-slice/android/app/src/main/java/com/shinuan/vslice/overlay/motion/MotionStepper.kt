package com.shinuan.vslice.overlay.motion

import com.shinuan.vslice.overlay.motion.MotionGeometry.canWalkOnPlatform
import com.shinuan.vslice.overlay.motion.MotionGeometry.clamp
import com.shinuan.vslice.overlay.motion.MotionGeometry.computeJumpArc
import com.shinuan.vslice.overlay.motion.MotionGeometry.findDock
import com.shinuan.vslice.overlay.motion.MotionGeometry.findOneWayLandingPlatform
import com.shinuan.vslice.overlay.motion.MotionGeometry.jumpTargets
import com.shinuan.vslice.overlay.motion.MotionGeometry.platformById
import com.shinuan.vslice.overlay.motion.MotionGeometry.walkRange

/**
 * L2 單步物理 stepMotion（#324 PR-2 批 2）：逐函式移植自 `packages/motion-physics/src/step.ts`，
 * 處理順序與亂數抽取次數／順序與 TS 相同（walk 1 次、run 2 次、折返 1 次、jump_to 未指定目標 1 次＋目標 X 1 次）。
 * 亂數只用 input.rng。不改輸入 state；由 DesktopBehaviorEngine 每幀呼叫。
 */
object MotionStepper {
  private const val JUMP_PREP_SEC: Double = MotionConstants.JUMP_PREP_MS / 1000.0
  private const val LAND_SQUASH_SEC: Double = MotionConstants.LAND_SQUASH_MS / 1000.0

  /** 單步工作用的可變副本（對應 TS 的 `{ ...state }`）。 */
  private class W(s: MotionState) {
    var phase = s.phase
    var centerXNorm = s.centerXNorm
    var footYNorm = s.footYNorm
    var velocityXNormPerSec = s.velocityXNormPerSec
    var velocityYNormPerSec = s.velocityYNormPerSec
    var facing = s.facing
    var moveDir = s.moveDir
    var locomotion = s.locomotion
    var platformId = s.platformId
    var screen = s.screen
    var phaseTimerSec = s.phaseTimerSec
    var reverseTimerSec = s.reverseTimerSec
    var turnPauseSec = s.turnPauseSec
    var jumpTargetId = s.jumpTargetId
    var jumpTargetXNorm = s.jumpTargetXNorm
    var jumpTargetFootYNorm = s.jumpTargetFootYNorm
    var airTimeSec = s.airTimeSec
    var arcTotalSec = s.arcTotalSec
    var airStartFootYNorm = s.airStartFootYNorm
    var airSource = s.airSource

    fun toState() = MotionState(
      phase, centerXNorm, footYNorm, velocityXNormPerSec, velocityYNormPerSec, facing, moveDir, locomotion,
      platformId, screen, phaseTimerSec, reverseTimerSec, turnPauseSec, jumpTargetId, jumpTargetXNorm, jumpTargetFootYNorm,
      airTimeSec, arcTotalSec, airStartFootYNorm, airSource,
    )
  }

  private fun isStanding(s: W): Boolean =
    s.phase == MotionPhase.GROUNDED || s.phase == MotionPhase.WALKING ||
      s.phase == MotionPhase.LANDING_SQUASH || s.phase == MotionPhase.JUMP_PREP

  private fun landOn(s: W, p: MotionPlatform, world: MotionWorld, events: MutableList<MotionEvent>) {
    s.footYNorm = p.yNorm
    val range = walkRange(p, world.screen)
    if (range != null) s.centerXNorm = clamp(s.centerXNorm, range.lo, range.hi)
    val start = s.airStartFootYNorm ?: s.footYNorm
    val source = s.airSource ?: LandedSource.FALL
    s.platformId = p.id
    s.velocityXNormPerSec = 0.0
    s.velocityYNormPerSec = 0.0
    s.phase = MotionPhase.LANDING_SQUASH
    s.phaseTimerSec = LAND_SQUASH_SEC
    s.locomotion = MotionLocomotion.NONE
    s.jumpTargetId = null
    s.airStartFootYNorm = null
    s.airSource = null
    events.add(MotionEvent.Landed(p.id, s.footYNorm - start, source))
  }

  /** 缺 dock 時之保底落點 yNorm=1：platformId 為 null，仍產出 Landed。 */
  private fun landOnFloor(s: W, events: MutableList<MotionEvent>) {
    val start = s.airStartFootYNorm ?: MotionConstants.SCREEN_FLOOR_Y_NORM
    val source = s.airSource ?: LandedSource.FALL
    s.footYNorm = MotionConstants.SCREEN_FLOOR_Y_NORM
    s.platformId = null
    s.velocityXNormPerSec = 0.0
    s.velocityYNormPerSec = 0.0
    s.phase = MotionPhase.LANDING_SQUASH
    s.phaseTimerSec = LAND_SQUASH_SEC
    s.locomotion = MotionLocomotion.NONE
    s.jumpTargetId = null
    s.airStartFootYNorm = null
    s.airSource = null
    events.add(MotionEvent.Landed(null, s.footYNorm - start, source))
  }

  private fun startFalling(s: W, world: MotionWorld, events: MutableList<MotionEvent>) {
    val keepStart = s.phase == MotionPhase.FALLING && s.airStartFootYNorm != null
    s.phase = MotionPhase.FALLING
    s.velocityXNormPerSec = 0.0
    s.velocityYNormPerSec = 0.0
    s.airTimeSec = 0.0
    s.jumpTargetId = null
    s.platformId = null
    s.locomotion = MotionLocomotion.NONE
    s.airSource = LandedSource.FALL
    if (!keepStart) s.airStartFootYNorm = s.footYNorm
    val dock = findDock(world.platforms)
    if (dock != null) {
      if (s.footYNorm >= dock.yNorm) landOn(s, dock, world, events)
    } else if (s.footYNorm >= MotionConstants.SCREEN_FLOOR_Y_NORM) {
      landOnFloor(s, events)
    }
  }

  private fun loseFooting(s: W, world: MotionWorld, events: MutableList<MotionEvent>) {
    val id = s.platformId
    if (id != null) events.add(MotionEvent.PlatformLost(id))
    startFalling(s, world, events)
  }

  private fun onScreenResized(s: W, world: MotionWorld, events: MutableList<MotionEvent>) {
    s.centerXNorm = clamp(s.centerXNorm, 0.0, 1.0)
    s.footYNorm = clamp(s.footYNorm, 0.0, 1.0)
    when (s.phase) {
      MotionPhase.DRAGGING -> return
      MotionPhase.FALLING -> {
        s.velocityXNormPerSec = 0.0
        val dock = findDock(world.platforms)
        if (s.footYNorm >= (dock?.yNorm ?: MotionConstants.SCREEN_FLOOR_Y_NORM)) startFalling(s, world, events)
      }
      MotionPhase.JUMP_PREP, MotionPhase.JUMP_AIR -> startFalling(s, world, events)
      else -> {
        val cur = platformById(world.platforms, s.platformId)
        if (cur == null) {
          if (s.platformId != null) loseFooting(s, world, events)
          return
        }
        s.footYNorm = cur.yNorm
        val range = walkRange(cur, world.screen)
        s.centerXNorm = if (range != null) clamp(s.centerXNorm, range.lo, range.hi) else clamp(s.centerXNorm, cur.x1Norm, cur.x2Norm)
      }
    }
  }

  private fun applyPointer(s: W, input: MotionStepInput, events: MutableList<MotionEvent>) {
    val pointer = input.pointer ?: return
    if (pointer is PointerInput.DragStart) {
      if (s.phase == MotionPhase.DRAGGING) return
      s.phase = MotionPhase.DRAGGING
      s.velocityXNormPerSec = 0.0
      s.velocityYNormPerSec = 0.0
      s.platformId = null
      s.locomotion = MotionLocomotion.NONE
      s.jumpTargetId = null
      s.airStartFootYNorm = null
      s.airSource = null
      events.add(MotionEvent.DragStarted)
      return
    }
    if (s.phase != MotionPhase.DRAGGING) return
    if (pointer is PointerInput.DragMove) {
      s.centerXNorm = clamp(pointer.xNorm, 0.0, 1.0)
      s.footYNorm = clamp(pointer.yNorm, 0.0, 1.0)
      return
    }
    val after = mutableListOf<MotionEvent>()
    startFalling(s, input.world, after)
    events.add(MotionEvent.DragEnded(s.phase == MotionPhase.FALLING))
    events.addAll(after)
  }

  private fun drawReverseTimer(rng: MotionRandom): Double =
    MotionConstants.RUN_REVERSE_MIN_S + rng.next() * MotionConstants.RUN_REVERSE_SPAN_S

  private fun startMove(s: W, run: Boolean, rng: MotionRandom) {
    s.moveDir = if (rng.next() < 0.5) 1 else -1
    if (run) s.reverseTimerSec = drawReverseTimer(rng)
    s.facing = s.moveDir
    s.velocityXNormPerSec = 0.0
    s.turnPauseSec = 0.0
    s.locomotion = if (run) MotionLocomotion.RUN else MotionLocomotion.WALK
    s.phase = MotionPhase.WALKING
  }

  /** 停在原地。 */
  private fun toGrounded(s: W) {
    s.phase = MotionPhase.GROUNDED
    s.locomotion = MotionLocomotion.NONE
    s.velocityXNormPerSec = 0.0
    s.turnPauseSec = 0.0
  }

  private fun applyIntent(s: W, input: MotionStepInput, events: MutableList<MotionEvent>) {
    if (s.phase != MotionPhase.GROUNDED && s.phase != MotionPhase.WALKING) return
    val world = input.world
    val rng = input.rng
    val cur = platformById(world.platforms, s.platformId)
    when (val intent = input.intent) {
      is MotionIntent.Hold -> toGrounded(s)
      is MotionIntent.Stop -> if (s.velocityXNormPerSec == 0.0) toGrounded(s) // 還在動時由 tickMove 減速
      is MotionIntent.Walk, is MotionIntent.Run -> {
        val run = intent is MotionIntent.Run
        if (cur == null || !canWalkOnPlatform(cur, world.screen) || walkRange(cur, world.screen) == null) {
          toGrounded(s)
          return
        }
        val want = if (run) MotionLocomotion.RUN else MotionLocomotion.WALK
        if (s.phase == MotionPhase.WALKING && s.locomotion == want) return
        startMove(s, run, rng)
      }
      is MotionIntent.JumpTo -> {
        val targets = jumpTargets(cur, s.centerXNorm, world.platforms, world.screen)
        if (targets.isEmpty()) return
        val target: MotionPlatform? = if (intent.platformId != null) {
          targets.firstOrNull { it.id == intent.platformId }
        } else {
          targets[Math.min(Math.floor(rng.next() * targets.size).toInt(), targets.size - 1)]
        }
        if (target == null) return
        val range = walkRange(target, world.screen)
        val tx = if (range != null) range.lo + rng.next() * (range.hi - range.lo) else (target.x1Norm + target.x2Norm) / 2
        s.jumpTargetId = target.id
        s.jumpTargetXNorm = tx
        s.jumpTargetFootYNorm = target.yNorm
        s.phase = MotionPhase.JUMP_PREP
        s.phaseTimerSec = JUMP_PREP_SEC
        s.locomotion = MotionLocomotion.NONE
        s.velocityXNormPerSec = 0.0
        s.facing = if (tx >= s.centerXNorm) 1 else -1
        events.add(MotionEvent.JumpStarted(target.id))
      }
    }
  }

  /** 已停住：轉身，停頓後才往回走。 */
  private fun turnAround(s: W, dir: Int, pauseSec: Double, rng: MotionRandom) {
    s.velocityXNormPerSec = 0.0
    s.moveDir = dir
    s.facing = dir
    s.turnPauseSec = pauseSec
    if (s.locomotion == MotionLocomotion.RUN && s.reverseTimerSec <= 0) s.reverseTimerSec = drawReverseTimer(rng)
  }

  /** 走路與奔跑一步：起步加速、停步與折返先減速，到平台邊剛好停住（#291）。 */
  private fun tickMove(s: W, dt: Double, input: MotionStepInput, events: MutableList<MotionEvent>) {
    val world = input.world
    val cur = platformById(world.platforms, s.platformId)
    val range = if (cur != null) walkRange(cur, world.screen) else null
    if (range == null) {
      toGrounded(s)
      return
    }
    s.centerXNorm = clamp(s.centerXNorm, range.lo, range.hi) // 途中平台換位置或變窄時立即回到範圍內
    val catW = world.screen.catWidthPx / world.screen.widthPx
    val run = s.locomotion == MotionLocomotion.RUN
    val accel = catW * (if (run) MotionConstants.RUN_ACCEL_CATS_PER_SEC2 else MotionConstants.WALK_ACCEL_CATS_PER_SEC2)
    val stopping = input.intent is MotionIntent.Stop

    if (s.turnPauseSec > 0) {
      s.turnPauseSec -= dt
      return
    }
    if (run && !stopping) s.reverseTimerSec -= dt
    val braking = stopping || (run && s.reverseTimerSec <= 0)

    // 速度大小：依加速度趨近目標，並不得超過在平台邊停得住的速度。
    val before = Math.abs(s.velocityXNormPerSec)
    val toEdge = Math.max(0.0, if (s.moveDir == 1) range.hi - s.centerXNorm else s.centerXNorm - range.lo)
    val wanted = if (braking) {
      Math.max(0.0, before - accel * dt)
    } else {
      Math.min(before + accel * dt, catW * (if (run) MotionConstants.RUN_SPEED_CATS_PER_SEC else MotionConstants.WALK_SPEED_CATS_PER_SEC))
    }
    val speed = Math.min(wanted, Math.sqrt(2 * accel * toEdge))
    s.velocityXNormPerSec = s.moveDir * speed
    val reachedEdge = speed * dt >= toEdge
    s.centerXNorm = if (reachedEdge) (if (s.moveDir == 1) range.hi else range.lo) else s.centerXNorm + s.moveDir * speed * dt

    if (stopping) {
      if (speed == 0.0 || reachedEdge) toGrounded(s)
    } else if (reachedEdge) {
      turnAround(s, -s.moveDir, MotionConstants.EDGE_TURN_PAUSE_S, input.rng)
      events.add(MotionEvent.WalkReachedEdge)
    } else if (braking && speed == 0.0) {
      turnAround(s, -s.moveDir, MotionConstants.RUN_REVERSE_PAUSE_S, input.rng)
    }
  }

  private fun tickJumpPrep(s: W, dt: Double) {
    s.phaseTimerSec -= dt
    if (s.phaseTimerSec > 0) return
    val arc = computeJumpArc(
      s.centerXNorm, s.footYNorm, s.jumpTargetXNorm, s.jumpTargetFootYNorm,
      MotionConstants.GRAVITY_SCREENS_PER_SEC2, MotionConstants.PEAK_CLEARANCE_RATIO,
    )
    s.velocityXNormPerSec = arc.vx
    s.velocityYNormPerSec = arc.vy
    s.arcTotalSec = arc.tUp + arc.tDown
    s.airTimeSec = 0.0
    s.phase = MotionPhase.JUMP_AIR
    s.platformId = null
    s.airStartFootYNorm = s.footYNorm
    s.airSource = LandedSource.JUMP
    s.facing = if (s.jumpTargetXNorm < s.centerXNorm) -1 else 1
  }

  private fun tickJumpAir(s: W, dt: Double, world: MotionWorld, events: MutableList<MotionEvent>) {
    val prevY = s.footYNorm
    val prevVy = s.velocityYNormPerSec
    s.velocityYNormPerSec += MotionConstants.GRAVITY_SCREENS_PER_SEC2 * dt
    s.footYNorm += s.velocityYNormPerSec * dt
    s.centerXNorm = clamp(s.centerXNorm + s.velocityXNormPerSec * dt, 0.0, 1.0)
    s.airTimeSec += dt
    val landing = if (s.velocityYNormPerSec > 0) {
      findOneWayLandingPlatform(world.platforms, prevY, s.footYNorm, s.velocityYNormPerSec, s.centerXNorm, s.jumpTargetId)
    } else {
      null
    }
    if (landing != null) {
      landOn(s, landing, world, events)
      return
    }
    if (s.airTimeSec > s.arcTotalSec + MotionConstants.JUMP_AIR_SAFETY_S ||
      (prevVy > 0 && s.footYNorm >= MotionConstants.SCREEN_FLOOR_Y_NORM)
    ) {
      val t = platformById(world.platforms, s.jumpTargetId) ?: findDock(world.platforms)
      if (t != null) {
        s.centerXNorm = clamp(s.jumpTargetXNorm, 0.0, 1.0)
        landOn(s, t, world, events)
      } else if (s.footYNorm >= MotionConstants.SCREEN_FLOOR_Y_NORM) {
        landOnFloor(s, events)
      }
    }
  }

  private fun tickFalling(s: W, dt: Double, world: MotionWorld, events: MutableList<MotionEvent>) {
    val prevY = s.footYNorm
    s.velocityYNormPerSec += MotionConstants.GRAVITY_SCREENS_PER_SEC2 * dt
    s.footYNorm += s.velocityYNormPerSec * dt
    val landing = findOneWayLandingPlatform(world.platforms, prevY, s.footYNorm, s.velocityYNormPerSec, s.centerXNorm, null)
    if (landing != null) {
      landOn(s, landing, world, events)
      return
    }
    if (s.footYNorm >= MotionConstants.SCREEN_FLOOR_Y_NORM) {
      val dock = findDock(world.platforms)
      if (dock != null) landOn(s, dock, world, events) else landOnFloor(s, events)
    }
  }

  private fun toFrame(s: W) = MotionFrame(s.phase, s.centerXNorm, s.footYNorm, s.facing, s.platformId, s.velocityYNormPerSec)

  private fun validDim(v: Double): Boolean = v.isFinite() && v > 0

  fun stepMotion(state: MotionState, rawInput: MotionStepInput): MotionStepResult {
    val s = W(state)
    val events = mutableListOf<MotionEvent>()
    val prev = state.screen
    val raw = rawInput.world.screen
    val screen = ScreenBounds(
      if (validDim(raw.widthPx) || prev == null) raw.widthPx else prev.widthPx,
      if (validDim(raw.heightPx) || prev == null) raw.heightPx else prev.heightPx,
      if (validDim(raw.catWidthPx) || prev == null) raw.catWidthPx else prev.catWidthPx,
    )
    val world = rawInput.world.copy(screen = screen)
    val input = rawInput.copy(world = world)

    val prevScreen = s.screen
    if (prevScreen == null) {
      if (s.phase == MotionPhase.FALLING) startFalling(s, world, events)
    } else if (prevScreen.widthPx != screen.widthPx || prevScreen.heightPx != screen.heightPx) {
      onScreenResized(s, world, events)
    }
    s.screen = ScreenBounds(screen.widthPx, screen.heightPx, screen.catWidthPx)

    if (isStanding(s) && s.platformId != null && platformById(world.platforms, s.platformId) == null) {
      loseFooting(s, world, events)
    }

    applyPointer(s, input, events)
    applyIntent(s, input, events)

    val dtMs = Math.min(Math.max(input.dtMs, 0), MotionConstants.MAX_DT_MS)
    val dt = dtMs / 1000.0
    if (dt > 0) {
      when (s.phase) {
        MotionPhase.WALKING -> tickMove(s, dt, input, events)
        MotionPhase.JUMP_PREP -> tickJumpPrep(s, dt)
        MotionPhase.JUMP_AIR -> tickJumpAir(s, dt, world, events)
        MotionPhase.FALLING -> tickFalling(s, dt, world, events)
        MotionPhase.LANDING_SQUASH -> {
          s.phaseTimerSec -= dt
          if (s.phaseTimerSec <= 0) s.phase = MotionPhase.GROUNDED
        }
        MotionPhase.GROUNDED, MotionPhase.DRAGGING -> Unit
      }
    }
    return MotionStepResult(s.toState(), MotionStepOutput(toFrame(s), events))
  }

  /** L1 待機抽樣用之純查詢：不抽亂數、不改 state。 */
  fun queryAffordances(state: MotionState, world: MotionWorld): MotionAffordances {
    val cur = platformById(world.platforms, state.platformId)
      ?: return MotionAffordances(canWalk = false, canJump = false, onPlatform = false)
    val canWalk = canWalkOnPlatform(cur, world.screen) && walkRange(cur, world.screen) != null
    val canJump = jumpTargets(cur, state.centerXNorm, world.platforms, world.screen).isNotEmpty()
    return MotionAffordances(canWalk, canJump, onPlatform = true)
  }
}
