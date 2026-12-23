package com.shinuan.vslice.overlay

/**
 * 懸浮窗 L3 播放（#324 PR-2 批 3）：CatMainVM 屬性寫入（只在值改變時寫入）、生命動畫 [LifeMotion]、位置輸出，
 * 以及 L2 相位轉換時的屬性寫入。寫入內容與順序逐行搬自拆層前的 `DesktopBehaviorEngine`；不含決策與物理。
 *
 * @param random 生命動畫用亂數（由引擎注入 L1 的 Kotlin `Random`，與拆層前同一序列）。
 * @param isSit 目前是否為 SIT（SIT 的 rest 幀尾巴維持 3）。
 */
internal class OverlayPlayback(
  private val output: BehaviorOutput,
  random: () -> Double,
  private val isSit: () -> Boolean,
) {
  private val cache = HashMap<String, Float>()
  private val boolCache = HashMap<String, Boolean>()

  // 生命動畫（眨眼／張望／轉身／尾巴）：寫入 CatMainVM；眨眼走 blinkTrigger。
  // SIT 的 rest 幀尾巴維持原本的 3（IDLE 為 LifeMotion rest 的 0）；張望中照 LifeMotion 的 3。
  val life = LifeMotion(
    write = { f ->
      setNum("lookX", f.lookX.toFloat())
      setNum("lookY", f.lookY.toFloat())
      setNum("turnDir", f.turnDir.toFloat())
      val restFrame = f.lookX == 0.0 && f.lookY == 0.0 && f.turnDir == 0.0 && f.tailStateIndex == 0.0
      setNum("tailStateIndex", if (restFrame && isSit()) 3f else f.tailStateIndex.toFloat())
    },
    blink = { output.fireTrigger("blinkTrigger") },
    random = random,
  )

  fun clearCache() {
    cache.clear()
    boolCache.clear()
  }

  fun emitPosition(centerXPx: Float, footYPx: Float) {
    output.onPosition(centerXPx, footYPx)
  }

  fun drive(core: Float, local: Float, sleeping: Boolean, eyelid: Float, mouth: Float, tail: Float) {
    setNum("coreAnimIndex", core)
    setNum("localMotionIndex", local)
    setBool("isSleeping", sleeping)
    setNum("eyelidExprIndex", eyelid)
    setNum("mouthExprIndex", mouth)
    setNum("tailStateIndex", tail)
  }

  /** 只在值改變時寫入，避免每幀重送。 */
  fun setNum(name: String, value: Float) {
    if (cache[name] == value) return
    cache[name] = value
    output.setNumber(name, value)
  }

  fun setBool(name: String, value: Boolean) {
    if (boolCache[name] == value) return
    boolCache[name] = value
    output.setBoolean(name, value)
  }

  // ---- L2 相位轉換時的屬性寫入（逐行搬自拆層前引擎） ----

  /** 開始落下（原 startFalling）。 */
  fun onEnterFalling() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    setNum("turnDir", 0f)
    setNum("petTilt", 0f)
  }

  /** 著陸擠壓（原 landOn）。 */
  fun onLanded() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_LAND_SQUASH, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
  }

  /** 起跳蓄力（原 enterJumpPrep）：facing 為朝向目標的方向。 */
  fun onEnterJumpPrep(facing: Int) {
    setNum("turnDir", facing * 0.8f)
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_PREP, sleeping = false, eyelid = 0f, mouth = 0f, tail = 1f)
  }

  /** 離地（原 tickJumpPrep 末段）：起跳姿勢圖鏡像，往左跳 turnDir=-1，否則 +1（PoseAdjust 層依此水平翻面）。 */
  fun onTakeoff(facing: Int) {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 1f)
    setNum("turnDir", if (facing < 0) -1f else 1f)
  }

  /** 開始走路／奔跑（原 enterWalk 的寫入段）；[tailRandom] 只在走路時呼叫（L1 亂數，順序同拆層前）。 */
  fun onWalkStart(run: Boolean, facing: Int, tailRandom: () -> Boolean) {
    setNum("turnDir", facing * 0.8f)
    if (run) {
      drive(DesktopBehaviorEngine.CORE_WALK, DesktopBehaviorEngine.LOCAL_RUN_CHASE, sleeping = false, eyelid = 1f, mouth = 1f, tail = 1f)
    } else {
      drive(DesktopBehaviorEngine.CORE_WALK, DesktopBehaviorEngine.LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f,
        tail = if (tailRandom()) 1f else 3f)
    }
  }

  /** 走路中朝向改變（原 tickMove 的奔跑折返與撞邊）。 */
  fun onFacingChanged(facing: Int) {
    setNum("turnDir", facing * 0.8f)
  }

  /** 開始拖曳（原 onDragStart 的寫入段）。 */
  fun onDragStart() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    setNum("turnDir", 0f)
    setNum("petTilt", 0f)
  }
}
