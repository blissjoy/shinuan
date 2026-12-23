package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.motion.LandedSource
import com.shinuan.vslice.overlay.motion.MotionAffordances
import com.shinuan.vslice.overlay.motion.MotionConstants
import com.shinuan.vslice.overlay.motion.MotionEvent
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
import kotlin.math.floor
import kotlin.random.Random

/** 引擎輸出介面：CatMainVM 屬性寫入與位置回報（由 Service 實作；單元測試可用假實作）。 */
interface BehaviorOutput {
  fun setNumber(name: String, value: Float)
  fun setBoolean(name: String, value: Boolean)
  fun fireTrigger(name: String)

  /** 貓咪水平中心 X 與腳底 Y（螢幕 px，向下為正）。 */
  fun onPosition(centerX: Float, footY: Float)
}

enum class BehaviorState { IDLE, SIT, WALK, PLAY, JUMP_PREP, JUMP_AIR, LAND_SQUASH, SLEEP, DRAGGING, FALLING, PET, BELLY_ROLL,
  LOAF, DROWSY, WAKING, PLAY_POSE, HISS }

/**
 * 桌面自主行為：L1 決策層＋對外介面（#248 Step 2，D1 重力垂直落下、D3 活潑節奏；#324 PR-2 拆層）。
 * 純 JVM Kotlin：時間以 [tick] 的 dtSec 注入、隨機數以注入的亂數源取得，不依賴 android.*、系統時鐘或 Math.random。
 * 重力、跳躍弧線、單向著陸與走路位移由 L2 物理 [MotionStepper]（套件 overlay.motion）計算；
 * CatMainVM 屬性寫入由 L3 [OverlayPlayback] 執行。純視覺／本地物理，不寫遊戲存檔。
 *
 * [rng] 只供 L1 抽籤（待機抽樣、停留秒數、尾巴、生命動畫）；[motionRng] 只供 L2（走路方向、奔跑折返、跳躍目標）。
 */
class DesktopBehaviorEngine(
  private val output: BehaviorOutput,
  private val rng: Random = Random.Default,
  private val motionRng: MotionRandom = createSeededMotionRandom(DEFAULT_MOTION_SEED),
) {
  companion object {
    const val MAX_DT = MotionConstants.MAX_DT_MS / 1000f
    const val PET_DURATION_SEC = 1.5f
    const val JUMP_PREP_SEC = MotionConstants.JUMP_PREP_MS / 1000f
    const val LAND_SQUASH_SEC = MotionConstants.LAND_SQUASH_MS / 1000f

    /** 未注入 L2 亂數源時的固定種子（單元測試用；正式由 Service 注入 `overlay:L2:<啟動時 Unix ms>`）。 */
    const val DEFAULT_MOTION_SEED = "overlay:L2:0"

    // CatMainVM 動畫索引（對齊 .riv）
    const val CORE_IDLE = 0f
    const val CORE_WALK = 1f
    const val CORE_SIT = 2f
    const val CORE_SLEEP = 3f
    const val CORE_PET = 5f
    const val CORE_LOAF = 6f
    const val CORE_PLAY = 7f
    const val CORE_SIDE_SLEEP = 14f
    const val LOAF_CHANCE = 0.25f
    const val LOAF_YAWN_INTERVAL_SEC = 8f
    const val LOAF_YAWN_CHANCE = 0.2f
    const val YAWN_SEC = 1.5f
    const val DROWSY_SEC = 1.2f
    const val WAKING_EYELID_SEC = 0.8f
    const val PLAY_POSE_SEC = 2f
    const val SIDE_SLEEP_CHANCE = 0.5f

    // 連戳尾巴哈氣：對應 Game Core packages/game-core/src/engine/behavior/constants.ts
    const val POKE_WINDOW_SEC = 10f // POKE_WINDOW_MS = 10_000
    const val POKE_TRIGGER_MIN_EXCLUSIVE = 3 // POKE_TRIGGER_MIN_EXCLUSIVE：數量 > 3（第 4 次）觸發
    const val HISS_DURATION_SEC = 4f // NEGATIVE_REACTION_DURATION_MS = 4_000
    const val HISS_COOLDOWN_SEC = 15f // NEGATIVE_COOLDOWN_MS = 15_000（截止＝觸發時刻＋4＋15 秒，同 Game Core negativeCooldownEndsAt；中斷不縮短）
    const val LOCAL_NONE = 0f
    const val LOCAL_RUN_CHASE = 1f
    const val LOCAL_JUMP_PREP = 2f
    const val LOCAL_JUMP_AIR = 3f
    const val LOCAL_LAND_SQUASH = 4f
    const val LOCAL_BELLY_ROLL = 5f
    const val DOUBLE_TAP_WINDOW_SEC = 0.8f

  }

  /**
   * 目前狀態。任何指派都會同步 [LifeMotion]：只在 IDLE／SIT 運作，進入（含 IDLE↔SIT 重入）時 reset(true)，
   * 離開時 reset(false) 並把視線歸零，之後由該狀態自己的 drive／setNum 寫姿勢。
   * 離開 WALK／PLAY 時把 L2 意圖改回 Hold 並以 dt=0 停下走路。
   */
  var state: BehaviorState = BehaviorState.IDLE
    private set(value) {
      val wasRest = isRest(field)
      field = value
      if (isRest(value)) {
        life.reset(true, reducedMotion)
      } else if (wasRest) {
        life.reset(false, reducedMotion)
        setNum("lookX", 0f)
        setNum("lookY", 0f)
      }
      if (!isMove(value) && intent != MotionIntent.Hold) {
        intent = MotionIntent.Hold
        if (motion?.phase == MotionPhase.WALKING) step(0, MotionIntent.Hold)
      }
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

  private var stateTimer = 0f
  private var actionCount = 0
  private var sleepAfter = 3 + rng.nextInt(3) // 3..5 次動作後打盹
  private var reducedMotion = false
  private var rawDt = 0f
  private var engineTime = 0f // tick 累積的引擎時間（秒），不用系統時鐘
  private val pokeTimes = ArrayList<Float>()
  private var hissCooldownEnd = 0f // 哈氣 4 秒＋冷卻 15 秒的結束引擎時間（拖曳打斷亦照算）
  private var yawnClock = 0f // LOAF 打哈欠計時（跨次臥息累計）
  private var yawnLeft = 0f
  private var wakeElapsed = 0f
  private var wakeYawned = false


  // L2 物理狀態（首次 start／拖曳放開／平台重建落下前為 null）與目前送給 L2 的意圖
  private var motion: MotionState? = null
  private var intent: MotionIntent = MotionIntent.Hold
  private var dtRemainderMs = 0.0 // tick 量化為整數 ms 後的小數餘數，帶到下一幀

  /** 測試觀察點：目前累計的 tick 量化小數餘數（ms）。 */
  internal val tickRemainderMs: Double get() = dtRemainderMs
  private var world: MotionWorld = buildWorld()

  // L3 播放：CatMainVM 寫入與位置回報。生命動畫（眨眼／張望／轉身／尾巴）亦在此；
  // SIT 的 rest 幀尾巴維持原本的 3（IDLE 為 LifeMotion rest 的 0）；張望中照 LifeMotion 的 3。
  private val playback = OverlayPlayback(output, { rng.nextDouble() }, { state == BehaviorState.SIT })
  private val life: LifeMotion get() = playback.life

  private fun isRest(s: BehaviorState) = s == BehaviorState.IDLE || s == BehaviorState.SIT
  private fun isMove(s: BehaviorState) = s == BehaviorState.WALK || s == BehaviorState.PLAY

  /** 減少動態（系統動畫縮放 0）：只眨眼、不張望。值改變且在 IDLE／SIT 時重新 reset。 */
  fun setReducedMotion(reduced: Boolean) {
    if (reducedMotion == reduced) return
    reducedMotion = reduced
    if (isRest(state)) life.reset(true, reduced)
  }

  private var tapWindow = 0f // 連點視窗剩餘秒數（>0 時再點一次即為雙擊）
  private var resumeStateAfterPet: BehaviorState = BehaviorState.IDLE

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
      react(prev, step(0, intent), emitMotion = false)
    } else {
      val rx = if (oldW > 0f) screenW / oldW else 1f
      val ry = if (oldH > 0f) screenH / oldH else 1f
      centerX = (centerX * rx).coerceIn(0f, screenW)
      footY = (footY * ry).coerceIn(0f, screenH)
    }
    if (isGroundedL1(state) && platformById(currentPlatformId) == null) forceFall()
    output.onPosition(centerX, footY)
  }

  /** 更新格線（預設 4x6 Fail-Closed）。若目前站立的平台消失，改為 FALLING。 */
  fun setPlatforms(list: List<PerchPlatform>) {
    platforms = if (list.any { it.enabled && it.kind == PerchKind.DOCK }) list else PerchGrid.createPlatforms(PerchPreset.DEFAULT)
    world = buildWorld()
    val prev = motion
    if (prev != null) react(prev, step(0, intent), emitMotion = false)
    if (isGroundedL1(state) && platformById(currentPlatformId) == null) forceFall()
  }

  /** Rive 載入完成後呼叫：清除快取、寫入初始屬性並開始自主行為。 */
  fun start(initialCenterX: Float, initialFootY: Float) {
    playback.clearCache()
    engineStarted = true
    centerX = initialCenterX
    footY = initialFootY
    currentPlatformId = null
    actionCount = 0
    sleepAfter = 3 + rng.nextInt(3)
    engineTime = 0f
    dtRemainderMs = 0.0
    pokeTimes.clear()
    hissCooldownEnd = 0f
    motion = null // 以傳入的初始像素座標重建（forceFall 在 motion 存在時改用正規化座標）
    forceFall() // 初始位置不在跳台上時，重力垂直落下至下方跳台或 dock
    output.onPosition(centerX, footY)
  }

  // ---- 觸控（OverlayTouchController 轉送） ----

  fun onDragStart() {
    if (state == BehaviorState.DRAGGING) return
    tapWindow = 0f
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    state = BehaviorState.DRAGGING
    currentPlatformId = null
    playback.onDragStart()
    if (motion != null) step(0, MotionIntent.Hold, PointerInput.DragStart)
  }

  /** x,y 為貓咪水平中心與腳底的螢幕 px 座標。 */
  fun onDragMove(x: Float, y: Float) {
    if (state != BehaviorState.DRAGGING) return
    if (motion != null) step(0, MotionIntent.Hold, PointerInput.DragMove((x / screenW).toDouble(), (y / screenH).toDouble()))
    centerX = x.coerceIn(0f, screenW)
    footY = y.coerceIn(0f, screenH)
    output.onPosition(centerX, footY)
  }

  fun onDragEnd() {
    if (state != BehaviorState.DRAGGING) return
    val prev = motion
    if (prev == null || prev.phase != MotionPhase.DRAGGING) {
      forceFall()
      return
    }
    react(prev, step(0, MotionIntent.Hold, PointerInput.DragEnd), emitMotion = false)
  }

  fun cancelTapSequence() {
    tapWindow = 0f
  }

  /** tick 丟出例外後的安全復原：非拖曳中一律改回落（落地後回到正常循環），避免卡在壞狀態反覆丟例外。 */
  fun recoverAfterError() {
    tapWindow = 0f
    if (state == BehaviorState.DRAGGING) return
    forceFall()
  }

  /** 輕點：若 SLEEP 先喚醒；進入 PET 1.5 秒後恢復自主行為。空中／拖曳／落地中忽略。 */
  fun onTap(x: Float = 0.5f, y: Float = 0.36f) {
    when (state) {
      BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR, BehaviorState.FALLING,
      BehaviorState.DRAGGING, BehaviorState.LAND_SQUASH,
      BehaviorState.HISS, // 哈氣中再點不打斷
      -> return
      else -> {}
    }
    // 睡覺中被點：直接醒來（半瞇眼＋打哈欠），不進 PET、不計入戳尾巴
    if (state == BehaviorState.SLEEP) {
      tapWindow = 0f
      enterWaking()
      return
    }
    // 摸頭短時間內連點 2 次：進入露肚翻滾
    if (state == BehaviorState.BELLY_ROLL) return
    val region = touchRegion(x, y) ?: return
    if (region == TouchRegion.HEAD && tapWindow > 0f) {
      enterBellyRoll()
      return
    }
    tapWindow = if (region == TouchRegion.HEAD) DOUBLE_TAP_WINDOW_SEC else 0f
    // 身體下半部（摸背區＋尾巴區）都算一次戳（D-262-18）；各自的畫面反應不變
    if ((region == TouchRegion.TAIL || region == TouchRegion.BACK) && registerTailPoke()) {
      enterHiss()
      return
    }
    if (state != BehaviorState.PET) resumeStateAfterPet = BehaviorState.IDLE
    state = BehaviorState.PET
    stateTimer = PET_DURATION_SEC
    val tailTouch = region == TouchRegion.TAIL
    drive(if (tailTouch) CORE_IDLE else CORE_PET, LOCAL_NONE, sleeping = false,
      eyelid = if (tailTouch) 0f else 1f, mouth = 0f, tail = region.tail)
    setNum("lookX", region.lookX)
    setNum("lookY", region.lookY)
    setNum("petTilt", region.tilt)
    setNum("turnDir", 0f)
  }

  // ---- 主迴圈 ----

  /**
   * [dtSec] 為物理用時間（內部再夾到 MAX_DT，並量化為整數 ms，小數餘數帶到下一幀）；
   * [rawDtSec] 為未夾值實際經過秒數，供生命動畫 stall 偵測。
   * 順序：量化 → 引擎時間／連點視窗 → L2 步進 → 依 L2 事件同步狀態與 L3 寫入 → L1 計時與分派。
   */
  fun tick(dtSec: Float, rawDtSec: Float = dtSec) {
    val dtClamped = dtSec.coerceIn(0f, MAX_DT)
    if (dtClamped <= 0f) return
    val quantum = quantizeTick(dtClamped, dtRemainderMs)
    dtRemainderMs = quantum.remainderMs
    val dtMs = quantum.dtMs
    rawDt = rawDtSec // 不足 1 ms 的幀不推進 L1／L2（餘數帶到下一幀），但仍更新 rawDt
    if (dtMs <= 0) return
    val dt = dtMs / 1000f
    engineTime += dt
    if (tapWindow > 0f) tapWindow = (tapWindow - dt).coerceAtLeast(0f)
    val prev = motion
    if (prev != null) react(prev, step(dtMs, intent), emitMotion = true)
    when (state) {
      BehaviorState.IDLE, BehaviorState.SIT -> tickRest(dt)
      BehaviorState.WALK, BehaviorState.PLAY -> tickMove(dt)
      BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR, BehaviorState.FALLING -> {} // L2 物理負責，轉換由 react 同步
      BehaviorState.LAND_SQUASH -> {
        stateTimer -= dt // 僅保留、不參與轉換（轉換由 L2 相位決定）
        if (motion?.phase == MotionPhase.GROUNDED) enterRest() // L2 擠壓結束（LANDING_SQUASH→GROUNDED）
      }
      BehaviorState.SLEEP -> {
        stateTimer -= dt
        if (stateTimer <= 0f) enterWaking()
      }
      BehaviorState.LOAF -> tickLoaf(dt)
      BehaviorState.DROWSY -> {
        stateTimer -= dt
        if (stateTimer <= 0f) enterSleep()
      }
      BehaviorState.WAKING -> tickWaking(dt)
      BehaviorState.PLAY_POSE -> {
        stateTimer -= dt
        if (stateTimer <= 0f) enterRest()
      }
      BehaviorState.HISS -> {
        stateTimer -= dt
        if (stateTimer <= 0f) enterRest()
      }
      BehaviorState.PET -> {
        stateTimer -= dt
        if (stateTimer <= 0f) {
          setNum("petTilt", 0f)
          enterRest()
        }
      }
      BehaviorState.BELLY_ROLL -> {
        stateTimer -= dt
        if (stateTimer <= 0f) enterRest()
      }
      BehaviorState.DRAGGING -> {}
    }
  }

  // ---- L2 介接 ----

  /** 以目前 [world] 呼叫 L2 一步並同步 px 座標與所在平台；motion 為 null 時不動作。 */
  private fun step(dtMs: Int, stepIntent: MotionIntent, pointer: PointerInput? = null): MotionStepOutput? {
    val m = motion ?: return null
    val r = MotionStepper.stepMotion(m, MotionStepInput(world, dtMs, stepIntent, pointer, motionRng))
    motion = r.state
    val f = r.output.frame
    centerX = (f.centerXNorm * screenW).toFloat()
    footY = (f.footYNorm * screenH).toFloat()
    currentPlatformId = f.platformId
    return r.output
  }

  /** 依 L2 相位轉換與事件同步 L1 狀態並觸發 L3 寫入；[emitMotion] 為 tick 中移動／空中幀的位置回報。 */
  private fun react(prev: MotionState, out: MotionStepOutput?, emitMotion: Boolean) {
    if (out == null) return
    val now = motion ?: return
    val landed = out.events.firstOrNull { it is MotionEvent.Landed } as MotionEvent.Landed?
    val fellNow = prev.phase != MotionPhase.FALLING &&
      (now.phase == MotionPhase.FALLING || landed?.source == LandedSource.FALL)
    if (fellNow) {
      state = BehaviorState.FALLING
      playback.onEnterFalling()
    }
    if (prev.phase == MotionPhase.JUMP_PREP && now.phase == MotionPhase.JUMP_AIR) {
      state = BehaviorState.JUMP_AIR
      playback.onTakeoff(now.facing)
    }
    if (landed != null) {
      state = BehaviorState.LAND_SQUASH
      stateTimer = LAND_SQUASH_SEC // 僅保留、不參與轉換（轉換由 L2 相位決定）
      playback.onLanded()
      output.onPosition(centerX, footY)
      return
    }
    if (prev.phase != MotionPhase.WALKING && now.phase == MotionPhase.WALKING) {
      playback.onFacingChanged(now.facing) // L2 重新開始走路（重抽方向）：畫面朝向與移動方向一致
    }
    if (prev.phase == MotionPhase.WALKING && now.phase == MotionPhase.WALKING) {
      if (now.reverseTimerSec > prev.reverseTimerSec) playback.onFacingChanged(-prev.moveDir) // 奔跑折返
      if (out.events.any { it is MotionEvent.WalkReachedEdge }) playback.onFacingChanged(now.facing)
    }
    if (emitMotion && prev.phase == now.phase &&
      (now.phase == MotionPhase.WALKING || now.phase == MotionPhase.JUMP_AIR || now.phase == MotionPhase.FALLING)
    ) {
      output.onPosition(centerX, footY)
    }
  }

  /** 以目前 px 座標重建 L2 狀態並 dt=0 步進一次（重現原 startFalling：已在 dock 線以下時直接著陸）。 */
  private fun forceFall() {
    // motion 已存在時直接用正規化座標重建，避免像素來回換算的 Float 捨入使腳底高於平台上緣而穿過平台。
    val cur = motion
    val m = if (cur != null) {
      createMotionState(cur.centerXNorm, cur.footYNorm)
    } else {
      createMotionState((centerX / screenW).toDouble(), (footY / screenH).toDouble())
    }
    motion = m
    intent = MotionIntent.Hold
    state = BehaviorState.FALLING
    currentPlatformId = null
    playback.onEnterFalling()
    react(m, step(0, MotionIntent.Hold), emitMotion = false)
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

  private fun isGroundedL1(s: BehaviorState): Boolean =
    s == BehaviorState.LOAF || s == BehaviorState.DROWSY || s == BehaviorState.WAKING ||
      s == BehaviorState.PLAY_POSE || s == BehaviorState.HISS || s == BehaviorState.IDLE || s == BehaviorState.SIT || s == BehaviorState.WALK ||
      s == BehaviorState.PLAY || s == BehaviorState.SLEEP || s == BehaviorState.PET ||
      s == BehaviorState.BELLY_ROLL ||
      s == BehaviorState.LAND_SQUASH || s == BehaviorState.JUMP_PREP

  // ---- 狀態進入（L1） ----

  private fun enterRest() {
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    val loaf = rng.nextFloat() < LOAF_CHANCE
    val sit = !loaf && rng.nextBoolean()
    state = if (loaf) BehaviorState.LOAF else if (sit) BehaviorState.SIT else BehaviorState.IDLE
    stateTimer = 3f + rng.nextFloat() * 3f // 停留 3～6 秒
    setNum("petTilt", 0f)
    setNum("turnDir", 0f)
    if (loaf) {
      yawnLeft = 0f // yawnClock 跨次臥息累計（單次停留 3～6 秒 < 8 秒，否則永遠不會打哈欠）
      drive(CORE_LOAF, LOCAL_NONE, sleeping = false, eyelid = 5f, mouth = 0f, tail = 0f)
    } else if (sit) {
      drive(CORE_SIT, LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f, tail = 3f)
    } else {
      drive(CORE_IDLE, LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    }
  }

  private fun enterDrowsy() {
    state = BehaviorState.DROWSY
    stateTimer = DROWSY_SEC
    setNum("eyelidExprIndex", 5f) // 維持目前 core，只半瞇眼
    setNum("mouthExprIndex", 0f)
  }

  private fun enterSleep() {
    state = BehaviorState.SLEEP
    stateTimer = 10f + rng.nextFloat() * 8f // 10～18 秒
    val side = rng.nextFloat() < SIDE_SLEEP_CHANCE
    drive(if (side) CORE_SIDE_SLEEP else CORE_SLEEP, LOCAL_NONE, sleeping = true, eyelid = 2f, mouth = 0f, tail = 6f)
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    setNum("turnDir", 0f)
  }

  private fun enterWaking() {
    state = BehaviorState.WAKING
    stateTimer = WAKING_EYELID_SEC + YAWN_SEC
    wakeElapsed = 0f
    wakeYawned = false
    drive(CORE_IDLE, LOCAL_NONE, sleeping = false, eyelid = 5f, mouth = 0f, tail = 0f)
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    setNum("turnDir", 0f)
    setNum("petTilt", 0f)
  }

  private fun tickWaking(dt: Float) {
    wakeElapsed += dt
    if (!wakeYawned && wakeElapsed >= WAKING_EYELID_SEC) {
      wakeYawned = true
      setNum("eyelidExprIndex", 1f)
      setNum("mouthExprIndex", 5f)
    }
    stateTimer -= dt
    if (stateTimer <= 0f) enterRest()
  }

  private fun tickLoaf(dt: Float) {
    stateTimer -= dt
    if (yawnLeft > 0f) {
      yawnLeft -= dt
      if (yawnLeft <= 0f) {
        yawnLeft = 0f
        setNum("eyelidExprIndex", 5f)
        setNum("mouthExprIndex", 0f)
      }
    }
    yawnClock += dt
    if (yawnClock >= LOAF_YAWN_INTERVAL_SEC) {
      yawnClock -= LOAF_YAWN_INTERVAL_SEC
      if (yawnLeft <= 0f && rng.nextFloat() < LOAF_YAWN_CHANCE) {
        yawnLeft = YAWN_SEC
        setNum("eyelidExprIndex", 1f)
        setNum("mouthExprIndex", 5f)
      }
    }
    if (stateTimer <= 0f) chooseNextAction()
  }

  /** 記錄戳（點摸背區或尾巴區）；回傳 true 表示第 4 次（> POKE_TRIGGER_MIN_EXCLUSIVE）觸發哈氣。哈氣中／冷卻中不記錄。 */
  private fun registerTailPoke(): Boolean {
    pokeTimes.removeAll { it < engineTime - POKE_WINDOW_SEC }
    if (engineTime < hissCooldownEnd) return false
    pokeTimes.add(engineTime)
    if (pokeTimes.size > POKE_TRIGGER_MIN_EXCLUSIVE) {
      pokeTimes.clear()
      hissCooldownEnd = engineTime + HISS_DURATION_SEC + HISS_COOLDOWN_SEC
      return true
    }
    return false
  }

  private fun enterHiss() {
    state = BehaviorState.HISS
    stateTimer = HISS_DURATION_SEC
    tapWindow = 0f
    drive(CORE_IDLE, LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 4f, tail = 4f)
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    setNum("turnDir", 0f)
    setNum("petTilt", 0f)
  }

  private fun enterPlayPose() {
    state = BehaviorState.PLAY_POSE
    stateTimer = PLAY_POSE_SEC
    drive(CORE_PLAY, LOCAL_NONE, sleeping = false, eyelid = 1f, mouth = 1f, tail = 1f)
    setNum("turnDir", 0f)
  }

  private fun enterBellyRoll() {
    state = BehaviorState.BELLY_ROLL
    stateTimer = 4f + rng.nextFloat() * 3f // 4～7 秒
    tapWindow = 0f
    drive(CORE_IDLE, LOCAL_BELLY_ROLL, sleeping = false, eyelid = 1f, mouth = 0f, tail = 1f)
    setNum("petTilt", 0f)
    setNum("turnDir", 0f)
  }

  /** 進入走路／奔跑：L1 決定停留秒數；方向與折返由 L2 抽（先 Hold 再 Walk/Run，確保重新抽取）。 */
  private fun enterWalk(play: Boolean) {
    state = if (play) BehaviorState.PLAY else BehaviorState.WALK
    stateTimer = 3f + rng.nextFloat() * 3f
    val want = if (play) MotionIntent.Run else MotionIntent.Walk
    intent = want
    step(0, MotionIntent.Hold)
    step(0, want)
    playback.onWalkStart(play, motion?.facing ?: 1) { rng.nextBoolean() }
  }

  private fun chooseNextAction() {
    actionCount++
    if (actionCount >= sleepAfter) {
      actionCount = 0
      sleepAfter = 3 + rng.nextInt(3)
      enterDrowsy()
      return
    }
    val m = motion
    val aff = if (m != null) MotionStepper.queryAffordances(m, world) else MotionAffordances(canWalk = false, canJump = false, onPlatform = false)
    val options = ArrayList<Int>() // 0 walk,1 play,2 jump,3 rest,4 belly roll
    if (aff.canWalk) {
      options.add(0)
      options.add(1)
    }
    if (aff.onPlatform) options.add(4) // 玩耍／撒嬌循環：依機率露肚翻滾
    if (aff.canJump) {
      options.add(2)
      options.add(2)
    }
    options.add(3)
    when (options[rng.nextInt(options.size)]) {
      0 -> enterWalk(false)
      1 -> enterWalk(true)
      2 -> enterJumpPrep()
      4 -> enterBellyRoll()
      else -> enterRest()
    }
  }

  /** 跳躍意圖一次性送給 L2（目標平台與目標 X 由 L2 抽），送出後改回 Hold。 */
  private fun enterJumpPrep() {
    val out = step(0, MotionIntent.JumpTo(null))
    intent = MotionIntent.Hold
    val m = motion
    if (out == null || m == null || out.events.none { it is MotionEvent.JumpStarted }) {
      enterRest()
      return
    }
    state = BehaviorState.JUMP_PREP
    stateTimer = JUMP_PREP_SEC // 僅保留、不參與轉換（轉換由 L2 相位決定）
    playback.onEnterJumpPrep(m.facing)
  }

  // ---- 各狀態 tick（L1 計時） ----

  private fun tickRest(dt: Float) {
    stateTimer -= dt
    life.tick(rawDt * 1000.0)
    if (stateTimer <= 0f) chooseNextAction()
  }

  /** 位移由 L2 計算；L2 失去可走範圍（回 GROUNDED）時改休息，否則到期換下一動作。 */
  private fun tickMove(dt: Float) {
    stateTimer -= dt
    if (motion?.phase != MotionPhase.WALKING) {
      enterRest()
      return
    }
    if (stateTimer <= 0f) {
      if (state == BehaviorState.PLAY) enterPlayPose() else chooseNextAction()
    }
  }

  // ---- 輔助 ----

  private fun platformById(id: String?): PerchPlatform? =
    if (id == null) null else platforms.firstOrNull { it.enabled && it.id == id }

  private fun drive(core: Float, local: Float, sleeping: Boolean, eyelid: Float, mouth: Float, tail: Float) =
    playback.drive(core, local, sleeping, eyelid, mouth, tail)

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
