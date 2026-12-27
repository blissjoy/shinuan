package com.shinuan.vslice.overlay.motion

/**
 * L2 移動物理型別（#324 PR-2 批 2）。與 `packages/motion-physics/src/types.ts`、
 * 契約 `docs/architecture/BEHAVIOR-LAYER-CONTRACT.md` §4 一一對應。座標正規化 0..1，Y 向下為正。
 * 本目錄（overlay.motion）不得依賴 Android 框架、Kotlin 內建亂數、系統時鐘（守門見批 4）。
 */

enum class PlatformKind { WIDGET, APP_TILE, DOCK, SCENE }

data class MotionPlatform(
  val id: String,
  val kind: PlatformKind,
  val x1Norm: Double,
  val x2Norm: Double,
  val yNorm: Double,
  val enabled: Boolean,
)

data class ScreenBounds(val widthPx: Double, val heightPx: Double, val catWidthPx: Double)

data class MotionWorld(val screen: ScreenBounds, val platforms: List<MotionPlatform>)

sealed interface MotionIntent {
  /** 留在原地；走路中會立即停住。 */
  object Hold : MotionIntent
  /** 走路中先減速，停穩後才轉為 GROUNDED；其餘相位等同 Hold（#291）。 */
  object Stop : MotionIntent
  object Walk : MotionIntent
  object Run : MotionIntent
  data class JumpTo(val platformId: String? = null) : MotionIntent
}

sealed interface PointerInput {
  object DragStart : PointerInput
  data class DragMove(val xNorm: Double, val yNorm: Double) : PointerInput
  object DragEnd : PointerInput
}

/** [0,1) 亂數；等同 contracts RandomGenerator.next()。 */
fun interface MotionRandom {
  fun next(): Double
}

data class MotionStepInput(
  val world: MotionWorld,
  val dtMs: Int,
  val intent: MotionIntent,
  val pointer: PointerInput? = null,
  val rng: MotionRandom,
  /** 走路改用側走時序（#292，契約 §4 第 10 點）；false 時與原有走路逐值相同。 */
  val sideWalk: Boolean = false,
)

/** 側走階段：起身、轉側面、落地、站穩、移動、轉回正面。 */
enum class SideStage { RISE, TURN, CROUCH, SETTLE, STRIDE, RETURN }

/** elapsedMs 為本階段已過時間；speedCatsPerSec 為目前實際速度，恆 >= 0。 */
data class SideFrame(val stage: SideStage, val elapsedMs: Int, val speedCatsPerSec: Double)

enum class MotionPhase { GROUNDED, WALKING, JUMP_PREP, JUMP_AIR, LANDING_SQUASH, FALLING, DRAGGING }

enum class LandedSource { FALL, JUMP }

enum class MotionLocomotion { NONE, WALK, RUN }

data class MotionFrame(
  val phase: MotionPhase,
  val centerXNorm: Double,
  val footYNorm: Double,
  val facing: Int,
  val platformId: String?,
  val velocityYNormPerSec: Double,
  /** 只在側走中輸出，其餘為 null。 */
  val side: SideFrame? = null,
)

sealed interface MotionEvent {
  data class JumpStarted(val toPlatformId: String) : MotionEvent
  data class Landed(val platformId: String?, val dropHeightRatio: Double, val source: LandedSource) : MotionEvent
  object DragStarted : MotionEvent
  data class DragEnded(val fell: Boolean) : MotionEvent
  data class PlatformLost(val platformId: String) : MotionEvent
  object WalkReachedEdge : MotionEvent
}

data class MotionStepOutput(val frame: MotionFrame, val events: List<MotionEvent>)

data class MotionStepResult(val state: MotionState, val output: MotionStepOutput)

data class WalkRange(val lo: Double, val hi: Double)

/** 拋物線跳躍參數：vy 向下為正（起跳為負值），tUp／tDown 單位秒。 */
data class JumpArc(val vx: Double, val vy: Double, val tUp: Double, val tDown: Double, val apexY: Double)

data class MotionAffordances(val canWalk: Boolean, val canJump: Boolean, val onPlatform: Boolean)
