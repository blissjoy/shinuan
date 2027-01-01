package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.bridge.BehaviorBridgeClient
import com.shinuan.vslice.overlay.bridge.BridgeAffordances
import com.shinuan.vslice.overlay.bridge.BridgeMotion
import com.shinuan.vslice.overlay.bridge.BridgeMotionIntent
import com.shinuan.vslice.overlay.bridge.BridgeReply
import com.shinuan.vslice.overlay.bridge.BridgeReplyOutcome
import com.shinuan.vslice.overlay.bridge.BridgeRequestReason
import com.shinuan.vslice.overlay.bridge.BridgeRiveValues
import com.shinuan.vslice.overlay.bridge.BridgeSide
import com.shinuan.vslice.overlay.bridge.BridgeStimulus
import com.shinuan.vslice.overlay.motion.LandedSource
import com.shinuan.vslice.overlay.motion.MotionConstants
import com.shinuan.vslice.overlay.motion.MotionEvent
import com.shinuan.vslice.overlay.motion.MotionFrame
import com.shinuan.vslice.overlay.motion.MotionGeometry
import com.shinuan.vslice.overlay.motion.MotionIntent
import com.shinuan.vslice.overlay.motion.MotionPhase
import com.shinuan.vslice.overlay.motion.MotionPlatform
import com.shinuan.vslice.overlay.motion.MotionRandom
import com.shinuan.vslice.overlay.motion.MotionState
import com.shinuan.vslice.overlay.motion.MotionStepInput
import com.shinuan.vslice.overlay.motion.MotionStepOutput
import com.shinuan.vslice.overlay.motion.MotionStepper
import com.shinuan.vslice.overlay.motion.MotionWorld
import com.shinuan.vslice.overlay.motion.PlatformKind
import com.shinuan.vslice.overlay.motion.PointerInput
import com.shinuan.vslice.overlay.motion.ScreenBounds
import com.shinuan.vslice.overlay.motion.createMotionState
import com.shinuan.vslice.overlay.motion.createSeededMotionRandom
import kotlin.math.abs
import kotlin.math.floor

/** 引擎輸出介面：CatMainVM 屬性寫入與位置回報（由 Service 實作；單元測試可用假實作）。 */
interface BehaviorOutput {
  fun setNumber(name: String, value: Float)
  fun setBoolean(name: String, value: Boolean)
  fun fireTrigger(name: String)

  /** 貓咪水平中心 X 與腳底 Y（螢幕 px，向下為正）。 */
  fun onPosition(centerX: Float, footY: Float)
}

/** 物理相位的對外名稱（由 L2 相位衍生）。貓在做什麼動作由 App 端 Game Core 決定，不在此列舉。 */
enum class BehaviorState { IDLE, WALK, JUMP_PREP, JUMP_AIR, LAND_SQUASH, DRAGGING, FALLING }

/**
 * 懸浮窗行為引擎（#325 PR-2c 批 5，D-263-61、D-263-84）：把 App 端 Game Core 的決策套用到 L2 物理與 L3 播放。
 * 本類別不做行為決策；待機、睡眠、哈氣等一律來自 [client] 的回覆。橋接不可用時只走簡易模式（待機與走路固定交替）。
 * 純 JVM Kotlin：物理時間以 [tick] 的 dtSec 注入，單調時鐘以 [uptimeMs] 注入（須與 [client] 同一來源），不依賴 android.*。
 *
 * [motionRng] 只供 L2（走路方向、奔跑折返、跳躍目標）；[lifeRng] 只供 L3 生命動畫（眨眼、張望），兩者皆不得用於決策。
 */
class DesktopBehaviorEngine internal constructor(
  private val output: BehaviorOutput,
  private val client: BehaviorBridgeClient,
  private val uptimeMs: () -> Long,
  private val motionRng: MotionRandom = createSeededMotionRandom(DEFAULT_MOTION_SEED),
  private val lifeRng: MotionRandom = createSeededMotionRandom(DEFAULT_LIFE_SEED),
) {
  companion object {
    const val MAX_DT = MotionConstants.MAX_DT_MS / 1000f

    /** 未注入亂數源時的固定種子（單元測試用；正式由 Service 注入含啟動時間的種子）。 */
    const val DEFAULT_MOTION_SEED = "overlay:L2:0"
    const val DEFAULT_LIFE_SEED = "overlay:L3:0"

    /** 觸碰本地反應（視線、歪頭）最長維持時間。 */
    const val LOCAL_REACTION_MS = 1500L

    /** 簡易模式固定節奏。 */
    const val SIMPLE_HOLD_MS = 5000
    const val SIMPLE_WALK_MS = 3000

    /** 離盡頭這麼近就算已經到了（占畫面寬）。 */
    const val ARRIVED_NORM = 0.001

    // CatMainVM 動畫索引（對齊 .riv）
    const val CORE_IDLE = 0f
    const val CORE_WALK = 1f
    const val CORE_SIT = 2f
    const val LOCAL_NONE = 0f
    const val LOCAL_JUMP_PREP = 2f
    const val LOCAL_JUMP_AIR = 3f
    const val LOCAL_LAND_SQUASH = 4f

    /** 走路尾巴（TailState question_mark，同 App 端 walk 的定義）；只供簡易模式。 */
    const val TAIL_WALK = 1f

    /** 貓圖（正方形視窗）中腳底的高度比例，以及貓寬占邊長的比例。 */
    const val FOOT_FRACTION = 0.92f
    const val CAT_WIDTH_FRACTION = 0.8f

    /** 可播放生命動畫的靜止待機決策。 */
    private val RESTING_ANIMATIONS = setOf("idle", "sit")

    // L2 起步時抽到 0.5 以下往右，否則往左
    private val TO_RIGHT = MotionRandom { 0.0 }
    private val TO_LEFT = MotionRandom { 0.75 }
  }

  /** 決策識別：同一識別重複到達視為同一個動作。 */
  private data class DecisionKey(val animationId: String, val startedAt: Long)

  /** 待套用的回覆；[touchCaused] 表示此回覆涵蓋了觸碰請求。 */
  private class HeldReply(val outcome: BridgeReplyOutcome.Applied, val touchCaused: Boolean) {
    /** 觸碰與睡覺不等減速，立即停住（D-291-03）。 */
    val stopsAtOnce: Boolean get() = touchCaused || outcome.reply.rive.isSleeping
  }

  /** 目前物理狀態（由 L2 相位衍生）。 */
  val state: BehaviorState
    get() = when (motion?.phase) {
      null -> if (draggingBeforeStart) BehaviorState.DRAGGING else BehaviorState.IDLE
      MotionPhase.GROUNDED -> BehaviorState.IDLE
      MotionPhase.WALKING -> BehaviorState.WALK
      MotionPhase.JUMP_PREP -> BehaviorState.JUMP_PREP
      MotionPhase.JUMP_AIR -> BehaviorState.JUMP_AIR
      MotionPhase.LANDING_SQUASH -> BehaviorState.LAND_SQUASH
      MotionPhase.FALLING -> BehaviorState.FALLING
      MotionPhase.DRAGGING -> BehaviorState.DRAGGING
    }
  var centerX = 0f
    private set
  var footY = 0f
    private set
  var currentPlatformId: String? = null
    private set

  private var screenW = 1080f
  private var screenH = 2400f
  private var catW = 340f
  private var engineStarted = false // start() 之後 setScreen 變更才觸發重對齊
  private var platforms: List<PerchPlatform> = PerchGrid.createPlatforms(PerchPreset.DEFAULT)
  private var reducedMotion = false
  private var rawDt = 0f

  // ---- L2 物理 ----

  // 首次 start／拖曳放開／平台重建落下前為 null
  private var motion: MotionState? = null
  private var intent: MotionIntent = MotionIntent.Hold
  private var draggingBeforeStart = false
  private var dtRemainderMs = 0.0 // tick 量化為整數 ms 後的小數餘數，帶到下一幀

  /** 測試觀察點：目前累計的 tick 量化小數餘數（ms）。 */
  internal val tickRemainderMs: Double get() = dtRemainderMs
  private var world: MotionWorld = buildWorld()

  /** 拖曳、落下、蓄力、空中、落地擠壓期間為 true：畫面由 L2 相位寫入負責，回覆先保留。 */
  private var physicsOwnsPose = false

  /** 走路正在減速，停穩後才換成下一個動作；期間到達的回覆先保留（#291）。 */
  private var stopping = false

  /** 手指按在貓身上：留在原地，要走、跑、跳的回覆先保留到放手（#382）。 */
  private var pressed = false

  /** 本次落下是否以實際高度比回報（拖曳放手、平台消失）；啟動、尺寸變更、錯誤復原為 false，回報 0。 */
  private var reportDropHeight = false

  /** 拖曳放開後尚未著地：下一次落地回報帶 `afterDrag`，用過即清（#405）。 */
  private var releasedFromDrag = false

  // ---- 已套用的決策（L1 結果，來自 App 端） ----

  private var applied: DecisionKey? = null
  private var shownRive: BridgeRiveValues? = null // 目前依回覆寫入的姿勢；null＝畫面不是回覆的姿勢
  private var followUpRive: BridgeRiveValues? = null
  private var followUpAtMs = 0L
  private var held: HeldReply? = null
  private var lastReply: HeldReply? = null // 最近一次套用的回覆，供按住放手後接續
  private val homeReturn = HomeReturnGate()
  private var jumpKey: DecisionKey? = null // 已處理過的跳台決策（簡易模式與落地後仍保留，避免重跳）
  private var jumpStarted = false
  private var lastLandedSeq = 0L
  private var goingTo: BridgeSide? = null // 正走去哪一側的最愛位置
  private var hidden = false // App 在前景、貓收起中
  private var reportedGo: DecisionKey? = null // 已回報走去結果的決策
  private val touchSeqs = ArrayList<Long>()

  // ---- 觸碰本地反應、簡易模式 ----

  private var reactionUntilMs: Long? = null
  private var simple = false
  private var simpleWalking = false
  private var simpleLeftMs = 0

  // ---- 狀態圖示（#405） ----

  private var cueReply: BridgeReplyOutcome.Applied? = null

  /** 貓上方要顯示的圖示代號；沒有為 null（含簡易模式）。動作暫緩套用時（拖曳、落下、按住）圖示仍照最新回覆。 */
  val cueIcon: String?
    get() {
      val r = cueReply ?: return null
      val followAt = r.riveFollowUpAtUptimeMs
      val follow = r.reply.riveFollowUp?.takeIf { followAt != null && uptimeMs() >= followAt }
      return cueIconName(r.reply.decision.iconIds, (follow?.rive ?: r.reply.rive).isSleeping)
    }

  fun clearCue() {
    cueReply = null
  }

  // ---- L3 播放 ----

  private val playback = OverlayPlayback(output, { lifeRng.next() }, { shownRive?.tailStateIndex?.toFloat() ?: 0f })
  private val life: LifeMotion get() = playback.life
  private var lifeOn = false

  /** 體型版面（骨架切換與點擊範圍）；須在 [start] 前設定，每次放養不變。 */
  internal var body: OverlayBody = OverlayBody.NORMAL

  /** 各姿勢的貓身範圍（#264）；須在 [start] 前設定，每次放養不變。 */
  internal var outline = CatOutline()

  /** 是否側走（#292）；須在 [start] 前設定，每次放養不變。減少動態時一律正面走。 */
  internal var sideWalk = false

  private val sidePlayback = SideWalkPlayback()

  /** 減少動態（系統動畫縮放 0）：不走不跑、只眨眼、不張望；轉身與歪頭立即到位。 */
  fun setReducedMotion(reduced: Boolean) {
    if (reducedMotion == reduced) return
    reducedMotion = reduced
    playback.setReducedMotion(reduced)
    if (lifeOn) life.reset(true, reduced)
    if (reduced) {
      haltNow()
      sidePlayback.reset()
    } else if (lastReply?.outcome?.reply?.motionIntent.moves()) {
      applied = null // 剛才沒走的決策，下一筆回覆時重新起步
    }
  }

  private fun BridgeMotionIntent?.moves(): Boolean = this == BridgeMotionIntent.WALK || this == BridgeMotionIntent.RUN

  /** 螢幕尺寸與貓寬變更（旋轉、換尺寸）。 */
  fun setScreen(widthPx: Float, heightPx: Float, catWidthPx: Float) {
    val oldW = screenW
    val oldH = screenH
    if (widthPx.isFinite() && widthPx > 0f) screenW = widthPx
    if (heightPx.isFinite() && heightPx > 0f) screenH = heightPx
    if (catWidthPx.isFinite() && catWidthPx > 0f) catW = catWidthPx
    world = buildWorld()
    if (engineStarted && (screenW != oldW || screenH != oldH)) onScreenResized(oldW, oldH)
  }

  /**
   * 尺寸變更（旋轉）後安全重對齊：L2 以正規化座標保存位置，dt=0 步進時依新尺寸 clamp；
   * 空中（跳躍）狀態改為安全回落；站立狀態貼齊目前跳台，跳台消失則回落。
   */
  private fun onScreenResized(oldW: Float, oldH: Float) {
    val prev = motion
    if (prev != null) {
      reportDropHeight = false
      react(prev, step(0, intent), emitMotion = false, dropHeightOnFall = false)
    } else {
      val rx = if (oldW > 0f) screenW / oldW else 1f
      val ry = if (oldH > 0f) screenH / oldH else 1f
      centerX = (centerX * rx).coerceIn(0f, screenW)
      footY = (footY * ry).coerceIn(0f, screenH)
    }
    if (standsWithoutPlatform()) forceFall(dropHeight = false)
    output.onPosition(centerX, footY)
  }

  /** 更新格線（預設 4x6 Fail-Closed）。若目前站立的平台消失，改為 FALLING。 */
  fun setPlatforms(list: List<PerchPlatform>) {
    platforms = if (list.any { it.enabled && it.kind == PerchKind.DOCK }) list else PerchGrid.createPlatforms(PerchPreset.DEFAULT)
    world = buildWorld()
    val prev = motion ?: return
    react(prev, step(0, intent), emitMotion = false, dropHeightOnFall = true)
    if (standsWithoutPlatform()) forceFall(dropHeight = true)
  }

  /** Rive 載入完成後呼叫：清除快取、寫入初始屬性並開始自主行為。 */
  fun start(initialCenterX: Float, initialFootY: Float) {
    playback.clearCache()
    setNum("bodyShapeIndex", body.shapeIndex)
    setNum("sideWalkSpeed", SIDE_WALK_SPEED_DEFAULT) // 不側走時固定原速（#292）
    sidePlayback.reset()
    engineStarted = true
    draggingBeforeStart = false
    releasedFromDrag = false
    centerX = initialCenterX
    footY = initialFootY
    currentPlatformId = null
    dtRemainderMs = 0.0
    held = null
    motion = null // 以傳入的初始像素座標重建（forceFall 在 motion 存在時改用正規化座標）
    forceFall(dropHeight = false) // 初始位置不在跳台上時，重力垂直落下至下方跳台或 dock
    output.onPosition(centerX, footY)
  }

  // ---- 觸控（OverlayTouchController 轉送） ----

  fun onDragStart() {
    if (state == BehaviorState.DRAGGING) return
    releasedFromDrag = false
    enterPhysicsPose()
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    currentPlatformId = null
    playback.onDragStart()
    if (motion == null) {
      draggingBeforeStart = true
      return
    }
    step(0, MotionIntent.Hold, PointerInput.DragStart)
    sidePlayback.reset()
  }

  /** x,y 為貓咪水平中心與腳底的螢幕 px 座標。 */
  fun onDragMove(x: Float, y: Float) {
    if (state != BehaviorState.DRAGGING) return
    if (motion != null) step(0, MotionIntent.Hold, PointerInput.DragMove((x / screenW).toDouble(), (y / screenH).toDouble()))
    centerX = x.coerceIn(0f, screenW)
    footY = y.coerceIn(0f, screenH)
    output.onPosition(centerX, footY)
  }

  /** 拖曳放開：送 `drag_end`；同一步即著陸時只送 `landed`。 */
  fun onDragEnd() {
    if (state != BehaviorState.DRAGGING) return
    draggingBeforeStart = false
    releasedFromDrag = true
    val prev = motion
    val landed = if (prev == null) {
      forceFall(dropHeight = true)
    } else {
      reportDropHeight = true
      react(prev, step(0, MotionIntent.Hold, PointerInput.DragEnd), emitMotion = false, dropHeightOnFall = true)
    }
    if (!landed) request(BridgeRequestReason.DRAG_END)
  }

  /** 每幀傳入手指是否按在貓身上。按住時停在原地（空中先落地），放手後接續目前的決策；拖曳另由 onDrag* 處理。 */
  fun setPressed(next: Boolean) {
    if (pressed == next) return
    pressed = next
    if (next) {
      holdStill()
      return
    }
    if (motion == null || physicsOwnsPose) return // 落地後由 [onGrounded] 接續
    val r = held ?: return
    held = null
    applyReply(r)
  }

  /** 走路中立即停住，蓄力中取消起跳；被中斷的決策保留到放手。 */
  private fun holdStill() {
    val m = motion ?: return
    when (m.phase) {
      MotionPhase.WALKING -> stopWalking()
      MotionPhase.JUMP_PREP -> {
        motion = m.copy(phase = MotionPhase.GROUNDED, jumpTargetId = null)
        jumpKey = null // 還沒離地，放手後可以再跳
      }
      else -> return
    }
    applied = null
    followUpRive = null
    if (!simple && held == null) held = lastReply
    onGrounded()
  }

  private fun waitsForRelease(r: HeldReply): Boolean =
    pressed && r.outcome.reply.motionIntent != BridgeMotionIntent.HOLD

  /** tick 丟出例外後的安全復原：非拖曳中一律改回落（落地後回到正常循環），避免卡在壞狀態反覆丟例外。 */
  fun recoverAfterError() {
    if (state == BehaviorState.DRAGGING) return
    forceFall(dropHeight = false)
  }

  /** 輕點：立即做本地反應並把部位送給 App 判斷。拖曳、落下、蓄力、空中、落地擠壓中忽略。 */
  fun onTap(x: Float = 0.5f, y: Float = 0.36f) {
    if (state != BehaviorState.IDLE && state != BehaviorState.WALK) return
    val core = playback.num("coreAnimIndex")
    val local = playback.num("localMotionIndex")
    val region = touchRegion(x, y, body, core, local, motion?.facing ?: 1) ?: return
    haltNow()
    held = null // 按住時保留的決策不接續，等這次觸碰的回覆
    showReaction(region)
    if (client.simpleMode) return
    request(BridgeRequestReason.TOUCH, listOf(BridgeStimulus.Touch(region)))?.let { touchSeqs.add(it) }
  }

  /** 目前姿勢的貓身範圍，取值與 [onTap] 相同；沒有量測資料的姿勢為 null。 */
  internal fun catBounds(): CatBounds? =
    outline.bounds(
      playback.num("coreAnimIndex"), playback.num("localMotionIndex"), motion?.facing ?: 1,
      tailState = playback.num("tailStateIndex"),
    )

  /** App 端回覆（JSON）。過時、逾時或無效的回覆由 [client] 丟棄。 */
  fun onBridgeReply(json: String) {
    val outcome = client.onReply(json)
    syncSimpleMode()
    if (outcome !is BridgeReplyOutcome.Applied) return
    homeReturn.onReply(outcome.reply.returnHome, outcome.endsAtUptimeMs, outcome.reply.returnsForToy)
    val seq = outcome.reply.seq
    // 涵蓋較早觸碰請求的回覆也算觸碰所致（觸碰的回覆可能被較新的請求取代）
    val touchCaused = touchSeqs.any { it <= seq }
    touchSeqs.removeAll { it <= seq }
    if (simple) return
    cueReply = outcome
    val reply = HeldReply(outcome, touchCaused)
    if (motion == null || physicsOwnsPose || waitsForRelease(reply) || (stopping && !reply.stopsAtOnce)) {
      held = reply
      return
    }
    held = null // 這筆較新，取代等待中的回覆並立刻反應
    stopping = false
    applyReply(reply)
  }

  /** 貓此刻該離開桌面回家吃喝；[pressed] 為玩家手指是否還按著。一次放養只回一次 true。 */
  fun shouldGoHome(pressed: Boolean): Boolean =
    homeReturn.shouldLeave(uptimeMs(), pressed || state == BehaviorState.DRAGGING)

  val goesHomeForToy: Boolean get() = homeReturn.forToy

  // ---- 主迴圈 ----

  /**
   * [dtSec] 為物理用時間（內部再夾到 MAX_DT，並量化為整數 ms，小數餘數帶到下一幀）；
   * [rawDtSec] 為未夾值實際經過秒數，供生命動畫 stall 偵測。
   * 順序：量化 → L2 步進與 react → 逾時檢查 → 到期請求 → 到期的 riveFollowUp → 簡易模式節奏或生命動畫。
   */
  fun tick(dtSec: Float, rawDtSec: Float = dtSec) {
    val dtClamped = dtSec.coerceIn(0f, MAX_DT)
    if (dtClamped <= 0f) return
    val quantum = quantizeTick(dtClamped, dtRemainderMs)
    dtRemainderMs = quantum.remainderMs
    val dtMs = quantum.dtMs
    rawDt = rawDtSec // 不足 1 ms 的幀不推進（餘數帶到下一幀），但仍更新 rawDt
    if (dtMs <= 0) return
    val prev = motion ?: return
    hidden = false
    val out = step(dtMs, intent)
    react(prev, out, emitMotion = true, dropHeightOnFall = true)
    if (goingTo != null && out != null && out.events.any { it is MotionEvent.WalkReachedEdge }) {
      stopGently() // 側走先轉回正面再換姿勢
      reportGo(reached = true)
    }
    // 擠壓結束（LANDING_SQUASH→GROUNDED），或走路已停穩
    if ((physicsOwnsPose || stopping) && motion?.phase == MotionPhase.GROUNDED) onGrounded()
    playback.tick(dtMs.toDouble())

    client.checkTimeouts()
    syncSimpleMode()
    client.dueReason()?.let { request(it) }

    val now = uptimeMs()
    val next = followUpRive
    if (next != null && now >= followUpAtMs) {
      followUpRive = null
      writeRive(next)
      syncLife(restart = false)
    }
    val until = reactionUntilMs
    if (until != null && now >= until) {
      clearReaction()
      syncLife(restart = false)
    }
    if (simple) tickSimple(dtMs)
    if (lifeOn) life.tick(rawDt * 1000.0)
  }

  /** App 進入前景；須在取消手勢之前呼叫，放手那筆請求才不會誤報 App 不在前景。 */
  fun onAppForeground() {
    hidden = true
  }

  /** 貓收起時取代 [tick]：只維持與 App 的詢問，不推進物理與動畫，位置不變（#421）。 */
  fun pollWhileHidden() {
    hidden = true
    client.checkTimeouts()
    syncSimpleMode()
    client.dueReason()?.let { request(it) }
  }

  // ---- 橋接請求 ----

  private fun request(
    reason: BridgeRequestReason,
    stimuli: List<BridgeStimulus> = emptyList(),
    canJumpAllowed: Boolean = true,
  ): Long? {
    val m = motion
    val can = if (m != null) MotionStepper.queryAffordances(m, world) else null
    val seq = client.request(
      reason,
      stimuli,
      BridgeMotion(m?.phase ?: MotionPhase.GROUNDED, currentPlatformId),
      BridgeAffordances(
        can?.canWalk == true && !reducedMotion,
        canJumpAllowed && can?.canJump == true && !reducedMotion,
        can?.onPlatform ?: false,
        canGoFavorite = can?.canWalk == true && !reducedMotion && !hidden,
      ),
      touching = pressed || state == BehaviorState.DRAGGING,
      appForeground = hidden,
    )
    syncSimpleMode() // send 失敗會立即降級
    return seq
  }

  private fun sendLanded(dropHeightRatio: Double, canJumpAllowed: Boolean = true) {
    val landed = BridgeStimulus.Landed(dropHeightRatio, releasedFromDrag)
    releasedFromDrag = false
    request(BridgeRequestReason.LANDED, listOf(landed), canJumpAllowed)?.let { lastLandedSeq = it }
  }

  // ---- 套用回覆 ----

  /** 前提：L2 站立或走路中。 */
  private fun applyReply(r: HeldReply) {
    val reply = r.outcome.reply
    val key = DecisionKey(reply.decision.animationId, reply.startedAt)
    val isNew = key != applied
    val continues = isNew && continuesSideWalk(reply)
    if (isNew && !continues && !r.stopsAtOnce && motion?.phase == MotionPhase.WALKING) {
      held = r
      stopGently()
      return
    }
    if (isNew && !r.touchCaused) clearReaction()
    applied = key
    lastReply = r
    followUpRive = null
    playback.setBool("isHealthCritical", reply.isHealthCritical)
    if (reply.motionIntent == BridgeMotionIntent.JUMP_TO) {
      applyJump(key, reply.seq)
      return
    }
    var arrived: Boolean? = null
    if (isNew) {
      if (reply.decision.destination != null) arrived = setOff(reply)
      else if (continues) goingTo = null
      else applyIntent(reply.motionIntent)
    }
    val follow = reply.riveFollowUp
    val followAt = r.outcome.riveFollowUpAtUptimeMs
    val arrivedOrBlocked = reply.decision.destination != null && goingTo == null
    if (arrivedOrBlocked || reducedMotion && reply.motionIntent.moves()) {
      if (isNew || shownRive != null) showNeutral() // 不走也不在原地踏步
    } else if (follow != null && followAt != null && uptimeMs() >= followAt) {
      writeRive(follow.rive) // 到達時已過期：直接用後段姿勢，不閃回前段
    } else {
      writeRive(reply.rive)
      if (follow != null && followAt != null) {
        followUpRive = follow.rive
        followUpAtMs = followAt
      }
    }
    if (isNew) writeStance()
    syncLife(restart = isNew)
    if (arrived != null) reportGo(arrived)
  }

  /** 走去最愛位置：到所在平台靠那一側的盡頭。已在路上回 null；不用走或到不了則直接回結果。 */
  private fun setOff(reply: BridgeReply): Boolean? {
    stopWalking()
    val m = motion ?: return false
    val side = reply.deskSide ?: return false
    if (reducedMotion) return false
    val platform = world.platforms.firstOrNull { it.id == currentPlatformId } ?: return false
    val range = MotionGeometry.walkRange(platform, world.screen) ?: return false
    val target = if (side == BridgeSide.LEFT) range.lo else range.hi
    // 小跳台整個在另一側：走到盡頭也不是最愛位置。
    val onSide = if (side == BridgeSide.LEFT) target < 0.5 else target > 0.5
    if (!onSide) return false
    // 已在盡頭還起步，L2 會改往另一側走。
    if (abs(m.centerXNorm - target) <= ARRIVED_NORM) return true
    goingTo = side
    intent = MotionIntent.Walk
    step(0, MotionIntent.Walk)
    return null
  }

  /** 每個決策只回報一次。 */
  private fun reportGo(reached: Boolean) {
    val key = applied ?: return
    if (key == reportedGo) return
    if (request(BridgeRequestReason.TICK, listOf(BridgeStimulus.Destination(reached))) != null) reportedGo = key
  }

  /** 側走途中又決定走路：照原方向走下去，不重新起步（M-292-53）。剛離開簡易模式時仍先停再走（M-292-59）。 */
  private fun continuesSideWalk(next: BridgeReply): Boolean =
    next.motionIntent == BridgeMotionIntent.WALK && next.decision.destination == null && motion?.side != null && intent == MotionIntent.Walk && applied != null

  /** 新決策的移動意圖。先 Hold 再 Walk/Run，確保 L2 重新抽方向；不能走時留在原地，由回覆的姿勢表現。 */
  private fun applyIntent(next: BridgeMotionIntent) {
    stopWalking()
    if (reducedMotion) return
    val want = when (next) {
      BridgeMotionIntent.WALK -> MotionIntent.Walk
      BridgeMotionIntent.RUN -> MotionIntent.Run
      else -> return
    }
    intent = want
    step(0, want)
  }

  /**
   * 跳台：每個決策只起跳一次（目標由 L2 抽）。跳不成時立即回報落地並標示不能跳，避免連續重抽到跳台。
   * 同一決策在落地回報之後又要求跳，代表回報遺失，補送一次落地，不重跳。
   */
  private fun applyJump(key: DecisionKey, seq: Long) {
    stopWalking()
    if (key == jumpKey) {
      showNeutral()
      if (seq > lastLandedSeq) sendLanded(0.0, canJumpAllowed = jumpStarted)
      return
    }
    jumpKey = key
    val out = if (reducedMotion) null else step(0, MotionIntent.JumpTo(null))
    jumpStarted = out != null && out.events.any { it is MotionEvent.JumpStarted }
    if (jumpStarted) {
      enterPhysicsPose()
      playback.onEnterJumpPrep(motion?.facing ?: 1)
    } else {
      showNeutral()
      sendLanded(0.0, canJumpAllowed = false)
    }
  }

  private fun stopWalking() {
    goingTo = null
    intent = MotionIntent.Hold
    if (motion?.phase == MotionPhase.WALKING) step(0, MotionIntent.Hold)
  }

  /** 點擊、開啟減少動態：走路中立即停住並改為中性待機；下一筆回覆完整套用。 */
  private fun haltNow() {
    if (motion?.phase != MotionPhase.WALKING) return
    stopWalking()
    stopping = false
    if (simple) {
      startSimple(wantsWalk = false)
      return
    }
    applied = null
    held = null
    followUpRive = null
    showNeutral()
  }

  /** 先減速再停；停穩後由 [onGrounded] 接下一個動作。 */
  private fun stopGently() {
    goingTo = null
    intent = MotionIntent.Stop
    stopping = true
  }

  /** 只寫與上一筆不同的欄位，避免每次詢問都打斷張望中的尾巴與視線。 */
  private fun writeRive(next: BridgeRiveValues) {
    val old = shownRive
    shownRive = next
    if (old?.coreAnimIndex != next.coreAnimIndex) playback.setCore(next.coreAnimIndex.toFloat())
    if (old?.localMotionIndex != next.localMotionIndex) playback.setLocal(next.localMotionIndex.toFloat())
    if (old?.isSleeping != next.isSleeping) playback.setBool("isSleeping", next.isSleeping)
    if (old?.eyelidExprIndex != next.eyelidExprIndex) setNum("eyelidExprIndex", next.eyelidExprIndex.toFloat())
    if (old?.mouthExprIndex != next.mouthExprIndex) setNum("mouthExprIndex", next.mouthExprIndex.toFloat())
    if (old?.tailStateIndex != next.tailStateIndex) setNum("tailStateIndex", next.tailStateIndex.toFloat())
    if (!allowsReaction(next)) clearReaction()
  }

  /** 朝向、視線、歪頭（回覆不含這些欄位）：走路朝移動方向，其餘歸零；本地反應進行中保留視線與歪頭。 */
  private fun writeStance() {
    val m = motion
    if (m != null && m.phase == MotionPhase.WALKING) playback.onFacingChanged(m.facing) else playback.setTurn(0f)
    if (reactionUntilMs == null) writeReaction(0f, 0f, 0f)
  }

  /** 中性待機：尚無可套用的回覆、跳台決策無法執行，或簡易模式。 */
  private fun showNeutral() {
    stopLife()
    shownRive = null
    playback.onNeutral()
    writeStance()
  }

  /** 進入由 L2 相位負責畫面的期間；已套用的決策作廢，落地後的回覆須完整套用。 */
  private fun enterPhysicsPose() {
    stopLife()
    clearReaction()
    physicsOwnsPose = true
    stopping = false
    goingTo = null
    intent = MotionIntent.Hold
    applied = null
    shownRive = null
    followUpRive = null
  }

  private fun onGrounded() {
    physicsOwnsPose = false
    stopping = false
    if (simple) {
      startSimple(wantsWalk = false)
      return
    }
    val r = held
    if (r == null || waitsForRelease(r)) {
      showNeutral()
      return
    }
    held = null
    applyReply(r)
  }

  // ---- 觸碰本地反應 ----

  private fun allowsReaction(r: BridgeRiveValues?): Boolean = r == null || (!r.isSleeping && r.localMotionIndex == 0)

  private fun showReaction(region: TouchRegion) {
    if (!allowsReaction(shownRive)) return
    stopLife()
    reactionUntilMs = uptimeMs() + LOCAL_REACTION_MS
    writeReaction(region.lookX, region.lookY, region.tilt)
  }

  private fun clearReaction() {
    if (reactionUntilMs == null) return
    reactionUntilMs = null
    writeReaction(0f, 0f, 0f)
  }

  private fun writeReaction(lookX: Float, lookY: Float, tilt: Float) {
    setNum("lookX", lookX)
    setNum("lookY", lookY)
    playback.setTilt(tilt)
  }

  // ---- 簡易模式 ----

  private fun syncSimpleMode() {
    if (client.simpleMode == simple) return
    simple = client.simpleMode
    if (!simple) return // 恢復：下一筆回覆會完整套用
    clearCue()
    applied = null
    held = null
    followUpRive = null
    if (motion != null && !physicsOwnsPose) startSimple(wantsWalk = false)
  }

  private fun startSimple(wantsWalk: Boolean) {
    val walking = wantsWalk && !reducedMotion
    simpleWalking = walking
    simpleLeftMs = if (walking) SIMPLE_WALK_MS else SIMPLE_HOLD_MS
    stopLife()
    if (!walking && motion?.phase == MotionPhase.WALKING) {
      stopGently()
      return
    }
    stopWalking()
    if (walking) {
      intent = MotionIntent.Walk
      step(0, MotionIntent.Walk)
    }
    showSimplePose()
  }

  private fun showSimplePose() {
    val m = motion
    if (simpleWalking && m != null && m.phase == MotionPhase.WALKING) {
      playback.onSimpleWalk(m.facing)
    } else {
      intent = MotionIntent.Hold
      showNeutral()
      syncLife(restart = true)
    }
  }

  private fun tickSimple(dtMs: Int) {
    if (physicsOwnsPose || stopping || pressed) return
    simpleLeftMs -= dtMs
    if (simpleLeftMs <= 0) {
      startSimple(wantsWalk = !simpleWalking)
    } else if (simpleWalking && motion?.phase != MotionPhase.WALKING && intent != MotionIntent.Hold) {
      showSimplePose() // 走路範圍消失：剩餘時間原地待機
    }
  }

  // ---- 生命動畫 ----

  /** 條件對照 App 端 stage-controller.ts：靜止待機或坐姿、非睡眠、無本地動作、無觸碰反應。 */
  private fun canPlayLife(): Boolean {
    if (physicsOwnsPose || reactionUntilMs != null || motion?.phase != MotionPhase.GROUNDED) return false
    if (simple) return true // 站立時一律為中性待機：仍會眨眼、張望，避免斷線時看似當掉
    val r = shownRive ?: return false
    val core = r.coreAnimIndex.toFloat()
    return applied?.animationId in RESTING_ANIMATIONS && (core == CORE_IDLE || core == CORE_SIT) &&
      !r.isSleeping && r.localMotionIndex == 0
  }

  private fun syncLife(restart: Boolean) {
    if (!canPlayLife()) {
      stopLife()
    } else if (restart || !lifeOn) {
      lifeOn = true
      life.reset(true, reducedMotion)
    }
  }

  /** 停下生命動畫並收回張望中的視線、轉頭與尾巴。 */
  private fun stopLife() {
    if (!lifeOn) return
    lifeOn = false
    life.reset(false, reducedMotion)
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    playback.clearLifeTurn()
    shownRive?.let { setNum("tailStateIndex", it.tailStateIndex.toFloat()) }
  }

  // ---- L2 介接 ----

  /** 以目前 [world] 呼叫 L2 一步並同步 px 座標與所在平台；motion 為 null 時不動作。 */
  private fun step(dtMs: Int, stepIntent: MotionIntent, pointer: PointerInput? = null): MotionStepOutput? {
    val m = motion ?: return null
    val rng = when (goingTo) {
      null -> motionRng
      BridgeSide.LEFT -> TO_LEFT
      BridgeSide.RIGHT -> TO_RIGHT
    }
    val r = MotionStepper.stepMotion(m, MotionStepInput(world, dtMs, stepIntent, pointer, rng, sideWalk && !reducedMotion))
    motion = r.state
    val f = r.output.frame
    centerX = (f.centerXNorm * screenW).toFloat()
    footY = (f.footYNorm * screenH).toFloat()
    currentPlatformId = f.platformId
    showSide(f, wasSide = m.side != null)
    return r.output
  }

  /** 側走播放。 */
  private fun showSide(f: MotionFrame, wasSide: Boolean) {
    val view = sidePlayback.update(f.side, f.facing, CAT_WIDTH_FRACTION.toDouble())
    playback.setSide(view)
    if (view != null) reactionUntilMs = null // 進入側走時視線與歪頭已歸零
    if (view == null && wasSide && f.phase == MotionPhase.WALKING) playback.onFacingChanged(f.facing)
  }

  /**
   * 依 L2 相位轉換與事件觸發 L3 寫入並回報落地；回傳本步是否著陸。
   * [emitMotion] 為 tick 中移動／空中幀的位置回報；[dropHeightOnFall] 為本步開始落下時是否以實際高度比回報。
   */
  private fun react(prev: MotionState, out: MotionStepOutput?, emitMotion: Boolean, dropHeightOnFall: Boolean): Boolean {
    if (out == null) return false
    val now = motion ?: return false
    val landed = out.events.firstOrNull { it is MotionEvent.Landed } as MotionEvent.Landed?
    val fellNow = prev.phase != MotionPhase.FALLING &&
      (now.phase == MotionPhase.FALLING || landed?.source == LandedSource.FALL)
    if (fellNow) {
      reportDropHeight = dropHeightOnFall
      enterPhysicsPose()
      playback.onEnterFalling()
    }
    if (prev.phase == MotionPhase.JUMP_PREP && now.phase == MotionPhase.JUMP_AIR) playback.onTakeoff(now.facing)
    if (landed != null) {
      playback.onLanded()
      output.onPosition(centerX, footY)
      val fromFall = landed.source == LandedSource.FALL && reportDropHeight
      sendLanded(if (fromFall) landed.dropHeightRatio.coerceAtLeast(0.0) else 0.0)
      return true
    }
    if (prev.phase != MotionPhase.WALKING && now.phase == MotionPhase.WALKING) {
      playback.onFacingChanged(now.facing) // L2 重新開始走路（重抽方向）：畫面朝向與移動方向一致
    }
    if (prev.phase == MotionPhase.WALKING && now.phase == MotionPhase.WALKING && now.facing != prev.facing) {
      playback.onFacingChanged(now.facing) // 奔跑折返或到平台邊
    }
    if (emitMotion && prev.phase == MotionPhase.WALKING && now.phase == MotionPhase.GROUNDED) {
      output.onPosition(centerX, footY) // 減速停下的最後一步
    }
    if (emitMotion && prev.phase == now.phase &&
      (now.phase == MotionPhase.WALKING || now.phase == MotionPhase.JUMP_AIR || now.phase == MotionPhase.FALLING)
    ) {
      output.onPosition(centerX, footY)
    }
    return false
  }

  /** 以目前座標重建 L2 狀態並 dt=0 步進一次（已在 dock 線以下時直接著陸）；回傳是否著陸。 */
  private fun forceFall(dropHeight: Boolean): Boolean {
    // motion 已存在時直接用正規化座標重建，避免像素來回換算的 Float 捨入使腳底高於平台上緣而穿過平台。
    val cur = motion
    val m = if (cur != null) {
      createMotionState(cur.centerXNorm, cur.footYNorm)
    } else {
      createMotionState((centerX / screenW).toDouble(), (footY / screenH).toDouble())
    }
    motion = m
    reportDropHeight = dropHeight
    enterPhysicsPose()
    currentPlatformId = null
    playback.onEnterFalling()
    return react(m, step(0, MotionIntent.Hold), emitMotion = false, dropHeightOnFall = dropHeight)
  }

  private fun buildWorld(): MotionWorld = MotionWorld(
    ScreenBounds(screenW.toDouble(), screenH.toDouble(), catW.toDouble()),
    platforms.map { p ->
      MotionPlatform(p.id, kindOf(p.kind), p.x1Norm.toDouble(), p.x2Norm.toDouble(), p.yNorm.toDouble(), p.enabled)
    },
  )

  private fun kindOf(k: PerchKind): PlatformKind = when (k) {
    PerchKind.WIDGET -> PlatformKind.WIDGET
    PerchKind.APP_TILE -> PlatformKind.APP_TILE
    PerchKind.DOCK -> PlatformKind.DOCK
  }

  /** 應站在平台上（站立、走路、蓄力、落地擠壓）但平台已不存在。 */
  private fun standsWithoutPlatform(): Boolean {
    if (motion == null) return false
    return when (state) {
      BehaviorState.IDLE, BehaviorState.WALK, BehaviorState.LAND_SQUASH, BehaviorState.JUMP_PREP ->
        platforms.none { it.enabled && it.id == currentPlatformId }
      else -> false
    }
  }

  private fun setNum(name: String, value: Float) = playback.setNum(name, value)
}

/** [quantizeTick] 結果：本幀送入 L2 的整數 ms 與帶到下一幀的小數餘數。 */
internal class TickQuantum(val dtMs: Int, val remainderMs: Double)

/**
 * tick 量化（D-263-52 P-2）：夾值後的秒數換成 ms 加上前一幀餘數，取整數 ms，其餘小數帶到下一幀。
 * 夾值在 Double 的 ms 單位再做一次（Float 0.05f 換算為 50.00000075 ms），使總和恆小於 MAX_DT_MS + 1，
 * 取整後不會超過 MAX_DT_MS，餘數不因上限截斷而遺失。
 */
internal fun quantizeTick(dtClampedSec: Float, remainderMs: Double): TickQuantum {
  val clampedMs = minOf(dtClampedSec.toDouble() * 1000.0, MotionConstants.MAX_DT_MS.toDouble())
  val totalMs = clampedMs + remainderMs
  val wholeMs = floor(totalMs)
  return TickQuantum(wholeMs.toInt(), totalMs - wholeMs)
}
