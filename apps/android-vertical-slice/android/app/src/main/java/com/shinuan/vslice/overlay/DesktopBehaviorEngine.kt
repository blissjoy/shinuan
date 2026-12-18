package com.shinuan.vslice.overlay

import kotlin.math.abs
import kotlin.random.Random

/** 引擎輸出介面：CatMainVM 屬性寫入與位置回報（由 Service 實作；單元測試可用假實作）。 */
interface BehaviorOutput {
  fun setNumber(name: String, value: Float)
  fun setBoolean(name: String, value: Boolean)
  fun fireTrigger(name: String)

  /** 貓咪水平中心 X 與腳底 Y（螢幕 px，向下為正）。 */
  fun onPosition(centerX: Float, footY: Float)
}

enum class BehaviorState { IDLE, SIT, WALK, PLAY, JUMP_PREP, JUMP_AIR, LAND_SQUASH, SLEEP, DRAGGING, FALLING, PET, BELLY_ROLL }

/**
 * 桌面自主行為狀態機（#248 Step 2，D1 重力垂直落下、D3 活潑節奏）。純 JVM Kotlin：
 * 時間以 [tick] 的 dtSec 注入、隨機數以 [rng] 注入，不依賴 android.*、System.currentTimeMillis 或 Math.random。
 * 純視覺／本地物理，不寫遊戲存檔。
 */
class DesktopBehaviorEngine(
  private val output: BehaviorOutput,
  private val rng: Random = Random.Default,
) {
  companion object {
    const val MAX_DT = 0.05f
    const val PET_DURATION_SEC = 1.5f
    const val JUMP_PREP_SEC = PerchGrid.JUMP_PREP_MS / 1000f
    const val LAND_SQUASH_SEC = PerchGrid.LAND_SQUASH_MS / 1000f

    // CatMainVM 動畫索引（對齊 .riv）
    const val CORE_IDLE = 0f
    const val CORE_WALK = 1f
    const val CORE_SIT = 2f
    const val CORE_SLEEP = 3f
    const val CORE_PET = 5f
    const val LOCAL_NONE = 0f
    const val LOCAL_RUN_CHASE = 1f
    const val LOCAL_JUMP_PREP = 2f
    const val LOCAL_JUMP_AIR = 3f
    const val LOCAL_LAND_SQUASH = 4f
    const val LOCAL_BELLY_ROLL = 5f
    const val DOUBLE_TAP_WINDOW_SEC = 0.8f

    private const val GRAVITY_SCREENS_PER_SEC2 = 3.0f // g = screenH * 3.0（px/s²）
    private const val PEAK_CLEARANCE_RATIO = 0.06f // apex 高於較高端 6% 螢幕高
    private const val MAX_JUMP_RISE_RATIO = 0.32f
    private const val MAX_JUMP_DX_RATIO = 0.55f
    private const val WALK_SPEED_CATS_PER_SEC = 0.7f
    private const val PLAY_SPEED_CATS_PER_SEC = 1.6f
  }

  var state: BehaviorState = BehaviorState.IDLE
    private set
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
  private var lookTimer = 0f
  private var blinkTimer = 0f
  private var dir = 1f
  private var reverseTimer = 0f

  // 空中（JUMP_AIR／FALLING）
  private var vx = 0f
  private var vy = 0f
  private var airTime = 0f
  private var arcTotal = 0f
  private var targetId: String? = null
  private var targetX = 0f
  private var targetFootY = 0f

  private var tapWindow = 0f // 連點視窗剩餘秒數（>0 時再點一次即為雙擊）
  private var resumeStateAfterPet: BehaviorState = BehaviorState.IDLE
  private val cache = HashMap<String, Float>()
  private val boolCache = HashMap<String, Boolean>()

  /** 螢幕尺寸與貓寬變更（旋轉、換尺寸）。 */
  fun setScreen(widthPx: Float, heightPx: Float, catWidthPx: Float) {
    val oldW = screenW
    val oldH = screenH
    if (widthPx.isFinite() && widthPx > 0f) screenW = widthPx
    if (heightPx.isFinite() && heightPx > 0f) screenH = heightPx
    if (catWidthPx.isFinite() && catWidthPx > 0f) catW = catWidthPx
    if (engineStarted && (screenW != oldW || screenH != oldH)) onScreenResized(oldW, oldH)
  }

  /**
   * 尺寸變更（旋轉）後安全重對齊：座標依新舊比例縮放並 clamp 至可視範圍；
   * 空中（跳躍）狀態改為安全回落；站立狀態貼齊目前跳台，跳台消失則回落。
   * 跳台以 [0,1] 正規化座標儲存，故跳台像素位置於下一次計算時即採用新尺寸。
   */
  private fun onScreenResized(oldW: Float, oldH: Float) {
    val rx = if (oldW > 0f) screenW / oldW else 1f
    val ry = if (oldH > 0f) screenH / oldH else 1f
    centerX = (centerX * rx).coerceIn(0f, screenW)
    footY = (footY * ry).coerceIn(0f, screenH)
    when (state) {
      BehaviorState.DRAGGING -> {} // 拖曳中以手指為準，僅 clamp
      BehaviorState.FALLING -> {
        vy *= ry // 重力以螢幕高為基準，等比縮放速度避免速度失真
        vx = 0f
        if (footY >= (platforms.firstOrNull { it.enabled && it.kind == PerchKind.DOCK }?.yNorm ?: 1f) * screenH) startFalling()
      }
      BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR -> startFalling() // 目標座標已失效：垂直安全回落
      else -> {
        val cur = platformById(currentPlatformId)
        if (cur == null) {
          startFalling()
        } else {
          footY = cur.yNorm * screenH
          val range = walkRange(cur)
          centerX = if (range != null) {
            centerX.coerceIn(range.first, range.second)
          } else {
            centerX.coerceIn(cur.x1Norm * screenW, cur.x2Norm * screenW)
          }
        }
      }
    }
    output.onPosition(centerX, footY)
  }

  /** 更新格線（預設 4x6 Fail-Closed）。若目前站立的平台消失，下一幀改為 FALLING。 */
  fun setPlatforms(list: List<PerchPlatform>) {
    platforms = if (list.any { it.enabled && it.kind == PerchKind.DOCK }) list else PerchGrid.createPlatforms(PerchPreset.DEFAULT)
    val grounded = state == BehaviorState.IDLE || state == BehaviorState.SIT || state == BehaviorState.WALK ||
      state == BehaviorState.PLAY || state == BehaviorState.SLEEP || state == BehaviorState.PET ||
      state == BehaviorState.BELLY_ROLL ||
      state == BehaviorState.LAND_SQUASH || state == BehaviorState.JUMP_PREP
    if (grounded && platformById(currentPlatformId) == null) startFalling()
  }

  /** Rive 載入完成後呼叫：清除快取、寫入初始屬性並開始自主行為。 */
  fun start(initialCenterX: Float, initialFootY: Float) {
    cache.clear()
    boolCache.clear()
    engineStarted = true
    centerX = initialCenterX
    footY = initialFootY
    currentPlatformId = null
    actionCount = 0
    sleepAfter = 3 + rng.nextInt(3)
    startFalling() // 初始位置不在跳台上時，重力垂直落下至下方跳台或 dock
    output.onPosition(centerX, footY)
  }

  // ---- 觸控（OverlayTouchController 轉送） ----

  fun onDragStart() {
    if (state == BehaviorState.DRAGGING) return
    tapWindow = 0f
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    state = BehaviorState.DRAGGING
    vx = 0f
    vy = 0f
    currentPlatformId = null
    drive(CORE_IDLE, LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    setNum("turnDir", 0f)
    setNum("petTilt", 0f)
  }

  /** x,y 為貓咪水平中心與腳底的螢幕 px 座標。 */
  fun onDragMove(x: Float, y: Float) {
    if (state != BehaviorState.DRAGGING) return
    centerX = x.coerceIn(0f, screenW)
    footY = y.coerceIn(0f, screenH)
    output.onPosition(centerX, footY)
  }

  fun onDragEnd() {
    if (state != BehaviorState.DRAGGING) return
    startFalling()
  }

  fun cancelTapSequence() {
    tapWindow = 0f
  }

  /** 輕點：若 SLEEP 先喚醒；進入 PET 1.5 秒後恢復自主行為。空中／拖曳／落地中忽略。 */
  fun onTap(x: Float = 0.5f, y: Float = 0.36f) {
    when (state) {
      BehaviorState.JUMP_PREP, BehaviorState.JUMP_AIR, BehaviorState.FALLING,
      BehaviorState.DRAGGING, BehaviorState.LAND_SQUASH,
      -> return
      else -> {}
    }
    // 摸頭短時間內連點 2 次：進入露肚翻滾
    if (state == BehaviorState.BELLY_ROLL) return
    val region = touchRegion(x, y) ?: return
    if (region == TouchRegion.HEAD && tapWindow > 0f) {
      enterBellyRoll()
      return
    }
    tapWindow = if (region == TouchRegion.HEAD) DOUBLE_TAP_WINDOW_SEC else 0f
    if (state != BehaviorState.PET) resumeStateAfterPet = BehaviorState.IDLE
    state = BehaviorState.PET
    stateTimer = PET_DURATION_SEC
    val tailTouch = region == TouchRegion.TAIL
    drive(if (tailTouch) CORE_IDLE else CORE_PET, LOCAL_NONE, sleeping = false,
      eyelid = if (tailTouch) 0f else 1f, mouth = 0f, tail = region.tail)
    setNum("lookX", region.lookX)
    setNum("lookY", region.lookY)
    setNum("petTilt", region.tilt)
    if (tailTouch) output.fireTrigger("blinkTrigger")
    setNum("turnDir", 0f)
  }

  // ---- 主迴圈 ----

  fun tick(dtSec: Float) {
    val dt = dtSec.coerceIn(0f, MAX_DT)
    if (dt <= 0f) return
    if (tapWindow > 0f) tapWindow = (tapWindow - dt).coerceAtLeast(0f)
    when (state) {
      BehaviorState.IDLE, BehaviorState.SIT -> tickRest(dt)
      BehaviorState.WALK, BehaviorState.PLAY -> tickMove(dt)
      BehaviorState.JUMP_PREP -> tickJumpPrep(dt)
      BehaviorState.JUMP_AIR -> tickJumpAir(dt)
      BehaviorState.FALLING -> tickFalling(dt)
      BehaviorState.LAND_SQUASH -> {
        stateTimer -= dt
        if (stateTimer <= 0f) enterRest()
      }
      BehaviorState.SLEEP -> {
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

  // ---- 狀態進入 ----

  private fun enterRest() {
    setNum("lookX", 0f)
    setNum("lookY", 0f)
    val sit = rng.nextBoolean()
    state = if (sit) BehaviorState.SIT else BehaviorState.IDLE
    stateTimer = 3f + rng.nextFloat() * 3f // 停留 3～6 秒
    lookTimer = 0f
    blinkTimer = 2.5f + rng.nextFloat() * 3f
    setNum("petTilt", 0f)
    setNum("turnDir", 0f)
    if (sit) {
      drive(CORE_SIT, LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f, tail = 3f)
    } else {
      drive(CORE_IDLE, LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    }
  }

  private fun enterSleep() {
    state = BehaviorState.SLEEP
    stateTimer = 10f + rng.nextFloat() * 8f // 10～18 秒
    drive(CORE_SLEEP, LOCAL_NONE, sleeping = true, eyelid = 2f, mouth = 0f, tail = 6f)
    setNum("lookX", 0f)
    setNum("lookY", 0f)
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

  private fun enterWalk(play: Boolean) {
    state = if (play) BehaviorState.PLAY else BehaviorState.WALK
    stateTimer = 3f + rng.nextFloat() * 3f
    dir = if (rng.nextBoolean()) 1f else -1f
    reverseTimer = 0.8f + rng.nextFloat() * 0.8f
    setNum("turnDir", dir * 0.8f)
    if (play) {
      drive(CORE_WALK, LOCAL_RUN_CHASE, sleeping = false, eyelid = 1f, mouth = 1f, tail = 1f)
    } else {
      drive(CORE_WALK, LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f, tail = if (rng.nextBoolean()) 1f else 3f)
    }
  }

  private fun chooseNextAction() {
    actionCount++
    if (actionCount >= sleepAfter) {
      actionCount = 0
      sleepAfter = 3 + rng.nextInt(3)
      enterSleep()
      return
    }
    val cur = platformById(currentPlatformId)
    val options = ArrayList<Int>() // 0 walk,1 play,2 jump,3 rest,4 belly roll
    if (cur != null && PerchGrid.canWalkOnPlatform(cur, screenW, catW) && walkRange(cur) != null) {
      options.add(0)
      options.add(1)
    }
    if (cur != null) options.add(4) // 玩耍／撒嬌循環：依機率露肚翻滾
    val targets = jumpTargets(cur)
    if (targets.isNotEmpty()) {
      options.add(2)
      options.add(2)
    }
    options.add(3)
    when (options[rng.nextInt(options.size)]) {
      0 -> enterWalk(false)
      1 -> enterWalk(true)
      2 -> enterJumpPrep(targets[rng.nextInt(targets.size)])
      4 -> enterBellyRoll()
      else -> enterRest()
    }
  }

  private fun enterJumpPrep(target: PerchPlatform) {
    val range = walkRange(target)
    val tx = if (range != null) range.first + rng.nextFloat() * (range.second - range.first)
    else ((target.x1Norm + target.x2Norm) / 2f) * screenW
    targetId = target.id
    targetX = tx
    targetFootY = target.yNorm * screenH
    state = BehaviorState.JUMP_PREP
    stateTimer = JUMP_PREP_SEC
    val d = if (targetX >= centerX) 1f else -1f
    setNum("turnDir", d * 0.8f)
    drive(CORE_IDLE, LOCAL_JUMP_PREP, sleeping = false, eyelid = 0f, mouth = 0f, tail = 1f)
  }

  private fun startFalling() {
    state = BehaviorState.FALLING
    vx = 0f
    vy = 0f
    airTime = 0f
    targetId = null
    currentPlatformId = null
    drive(CORE_IDLE, LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    setNum("turnDir", 0f)
    setNum("petTilt", 0f)
    // 已在 dock 線以下：直接落在 dock
    val dock = platforms.firstOrNull { it.enabled && it.kind == PerchKind.DOCK }
    if (dock != null && footY >= dock.yNorm * screenH) landOn(dock)
  }

  private fun landOn(p: PerchPlatform) {
    footY = p.yNorm * screenH
    val range = walkRange(p)
    if (range != null) centerX = centerX.coerceIn(range.first, range.second)
    currentPlatformId = p.id
    vx = 0f
    vy = 0f
    state = BehaviorState.LAND_SQUASH
    stateTimer = LAND_SQUASH_SEC
    drive(CORE_IDLE, LOCAL_LAND_SQUASH, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    output.onPosition(centerX, footY)
  }

  // ---- 各狀態 tick ----

  private fun tickRest(dt: Float) {
    stateTimer -= dt
    lookTimer -= dt
    if (lookTimer <= 0f) {
      lookTimer = 0.8f + rng.nextFloat() * 1.4f
      setNum("lookX", (rng.nextFloat() * 1.6f) - 0.8f)
      setNum("lookY", (rng.nextFloat() * 1.6f) - 0.8f)
    }
    blinkTimer -= dt
    if (blinkTimer <= 0f) {
      blinkTimer = 2.5f + rng.nextFloat() * 3f
      output.fireTrigger("blinkTrigger")
    }
    if (stateTimer <= 0f) chooseNextAction()
  }

  private fun tickMove(dt: Float) {
    stateTimer -= dt
    val cur = platformById(currentPlatformId)
    val range = if (cur != null) walkRange(cur) else null
    if (range == null) {
      enterRest()
      return
    }
    val speed = catW * (if (state == BehaviorState.PLAY) PLAY_SPEED_CATS_PER_SEC else WALK_SPEED_CATS_PER_SEC)
    if (state == BehaviorState.PLAY) {
      reverseTimer -= dt
      if (reverseTimer <= 0f) { // 寬平台折返小跑
        dir = -dir
        reverseTimer = 0.8f + rng.nextFloat() * 0.8f
        setNum("turnDir", dir * 0.8f)
      }
    }
    centerX += dir * speed * dt
    if (centerX <= range.first) {
      centerX = range.first
      dir = 1f
      setNum("turnDir", 0.8f)
    } else if (centerX >= range.second) {
      centerX = range.second
      dir = -1f
      setNum("turnDir", -0.8f)
    }
    output.onPosition(centerX, footY)
    if (stateTimer <= 0f) chooseNextAction()
  }

  private fun tickJumpPrep(dt: Float) {
    stateTimer -= dt
    if (stateTimer > 0f) return
    val g = screenH * GRAVITY_SCREENS_PER_SEC2
    val arc = PerchGrid.computeJumpArc(centerX, footY, targetX, targetFootY, g, screenH * PEAK_CLEARANCE_RATIO)
    vx = arc.vx
    vy = arc.vy
    arcTotal = arc.tUp + arc.tDown
    airTime = 0f
    state = BehaviorState.JUMP_AIR
    currentPlatformId = null
    drive(CORE_IDLE, LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 1f)
    // 起跳姿勢圖鏡像：往左跳（targetX < 起點）turnDir=-1，否則 +1（PoseAdjust 層依此水平翻面）
    setNum("turnDir", if (targetX < centerX) -1f else 1f)
  }

  private fun tickJumpAir(dt: Float) {
    val g = screenH * GRAVITY_SCREENS_PER_SEC2
    val prevY = footY
    val prevVy = vy
    vy += g * dt
    footY += vy * dt
    centerX = (centerX + vx * dt).coerceIn(0f, screenW)
    airTime += dt
    val landing = if (vy > 0f) {
      PerchGrid.findOneWayLandingPlatform(platforms, prevY, footY, vy, centerX, screenW, screenH, targetId)
    } else {
      null
    }
    if (landing != null) {
      landOn(landing)
      return
    }
    if (airTime > arcTotal + 0.3f || (prevVy > 0f && footY >= screenH)) { // 保險：未偵測到著陸時貼齊目標
      val t = platformById(targetId) ?: platforms.firstOrNull { it.enabled && it.kind == PerchKind.DOCK }
      if (t != null) {
        centerX = targetX.coerceIn(0f, screenW)
        landOn(t)
        return
      }
    }
    output.onPosition(centerX, footY)
  }

  private fun tickFalling(dt: Float) {
    val g = screenH * GRAVITY_SCREENS_PER_SEC2
    val prevY = footY
    vy += g * dt
    footY += vy * dt // D1：只改 Y，水平不動＝垂直往下掉
    val landing = PerchGrid.findOneWayLandingPlatform(platforms, prevY, footY, vy, centerX, screenW, screenH, null)
    if (landing != null) {
      landOn(landing)
      return
    }
    if (footY >= screenH) { // 保險：貼齊 dock
      val dock = platforms.firstOrNull { it.enabled && it.kind == PerchKind.DOCK }
      if (dock != null) {
        landOn(dock)
        return
      }
    }
    output.onPosition(centerX, footY)
  }

  // ---- 輔助 ----

  private fun platformById(id: String?): PerchPlatform? =
    if (id == null) null else platforms.firstOrNull { it.enabled && it.id == id }

  /** 貓中心可走範圍（px）；平台太窄時回 null 表示不可走，僅站立。 */
  private fun walkRange(p: PerchPlatform): Pair<Float, Float>? {
    if (!PerchGrid.canWalkOnPlatform(p, screenW, catW)) return null
    val lo = p.x1Norm * screenW + catW / 2f
    val hi = p.x2Norm * screenW - catW / 2f
    return if (hi > lo) lo to hi else null
  }

  private fun jumpTargets(cur: PerchPlatform?): List<PerchPlatform> {
    if (cur == null) return emptyList()
    val maxRise = screenH * MAX_JUMP_RISE_RATIO
    val maxDx = screenW * MAX_JUMP_DX_RATIO
    val curY = cur.yNorm * screenH
    return platforms.filter { p ->
      if (!p.enabled || p.id == cur.id) return@filter false
      val rise = curY - p.yNorm * screenH
      if (rise > maxRise) return@filter false
      if (abs(rise) < 1f) return@filter false // 同高度不跳（避免與 WALK 重複）
      val cx = ((p.x1Norm + p.x2Norm) / 2f) * screenW
      val nearestX = centerX.coerceIn(p.x1Norm * screenW, p.x2Norm * screenW)
      abs(cx - centerX) <= maxDx || abs(nearestX - centerX) <= maxDx
    }
  }

  private fun drive(core: Float, local: Float, sleeping: Boolean, eyelid: Float, mouth: Float, tail: Float) {
    setNum("coreAnimIndex", core)
    setNum("localMotionIndex", local)
    setBool("isSleeping", sleeping)
    setNum("eyelidExprIndex", eyelid)
    setNum("mouthExprIndex", mouth)
    setNum("tailStateIndex", tail)
  }

  /** 只在值改變時寫入，避免每幀重送。 */
  private fun setNum(name: String, value: Float) {
    if (cache[name] == value) return
    cache[name] = value
    output.setNumber(name, value)
  }

  private fun setBool(name: String, value: Boolean) {
    if (boolCache[name] == value) return
    boolCache[name] = value
    output.setBoolean(name, value)
  }
}
