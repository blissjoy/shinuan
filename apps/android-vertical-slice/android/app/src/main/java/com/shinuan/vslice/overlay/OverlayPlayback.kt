package com.shinuan.vslice.overlay

/** `sideWalkSpeed` 預設值；須等於 TS cat-rive-bridge `SIDE_WALK_SPEED_DEFAULT`（由 overlay-assets.test.ts 比對）。 */
const val SIDE_WALK_SPEED_DEFAULT = 1f

/**
 * 懸浮窗 L3 播放（#324 PR-2 批 3）：CatMainVM 屬性寫入（只在值改變時寫入）、生命動畫 [LifeMotion]、位置輸出，
 * 以及 L2 相位轉換時的屬性寫入。寫入內容與順序逐行搬自拆層前的 `DesktopBehaviorEngine`；不含決策與物理。
 *
 * @param random 生命動畫專用亂數（L3，不得用於決策）。
 * @param restTail 生命動畫 rest 幀的尾巴（App 端回覆的 `tailStateIndex`）。
 */
internal class OverlayPlayback(
  private val output: BehaviorOutput,
  random: () -> Double,
  private val restTail: () -> Float,
) {
  private val cache = HashMap<String, Float>()
  private val boolCache = HashMap<String, Boolean>()

  // 轉身與歪頭以彈簧平滑輸出；生命動畫張望時的轉身疊加在上面（#291）。
  private val stance = SmoothStance()
  private var lifeTurn = 0.0

  // 側走（#292）期間舞台由 [setSide] 決定；目前姿勢仍照常記錄，離開側面時補寫。
  private var side: SideWalkView? = null
  private var baseCore = 0f
  private var baseLocal = 0f

  // 生命動畫（眨眼／張望／轉身／尾巴）：寫入 CatMainVM；眨眼走 blinkTrigger。
  // rest 幀尾巴用回覆的值；張望中照 LifeMotion 的 3。
  val life = LifeMotion(
    write = { f ->
      setNum("lookX", f.lookX.toFloat())
      setNum("lookY", f.lookY.toFloat())
      lifeTurn = f.turnDir
      writeStance()
      val restFrame = f.lookX == 0.0 && f.lookY == 0.0 && f.turnDir == 0.0 && f.tailStateIndex == 0.0
      setNum("tailStateIndex", if (restFrame) restTail() else f.tailStateIndex.toFloat())
    },
    blink = { output.fireTrigger("blinkTrigger") },
    random = random,
  )

  /** 朝向（-1～1）；依目前姿勢平滑轉過去，或直接切換。 */
  fun setTurn(turn: Float) {
    stance.setPose(baseCore, baseLocal, turn)
    writeStance()
  }

  fun setTilt(tilt: Float) {
    stance.setTilt(tilt)
    writeStance()
  }

  /** 張望中斷：收回生命動畫附加的轉身。 */
  fun clearLifeTurn() {
    lifeTurn = 0.0
    writeStance()
  }

  /** 減少動態時轉身與歪頭立即到位；於下一次寫入時生效。 */
  fun setReducedMotion(reduced: Boolean) {
    stance.animated = !reduced
  }

  /** 逐幀推進轉身與歪頭。 */
  fun tick(ms: Double) {
    stance.update(ms)
    writeStance()
  }

  private fun writeStance() {
    if (side != null) return
    setNum("turnDir", stance.turn(lifeTurn))
    setNum("petTilt", stance.tilt)
  }

  /** 拖曳與落下：立即回正。 */
  private fun straighten() {
    lifeTurn = 0.0
    stance.setTilt(0f)
    setTurn(0f)
    stance.settle()
    writeStance()
  }

  fun clearCache() {
    cache.clear()
    boolCache.clear()
    side = null
    baseCore = 0f
    baseLocal = 0f
  }

  /** 目前姿勢；側走期間只記錄，不蓋掉側面動作。 */
  fun setCore(value: Float) {
    baseCore = value
    if (side == null) setNum("coreAnimIndex", value)
  }

  fun setLocal(value: Float) {
    baseLocal = value
    if (side == null) setNum("localMotionIndex", value)
  }

  /** 每次推進 L2 後套用側走畫面；null 代表不在側走。 */
  fun setSide(view: SideWalkView?) {
    val entering = side == null
    if (view == null) {
      if (!entering) leaveSide()
      return
    }
    side = view
    if (entering) {
      lifeTurn = 0.0
      stance.setTilt(0f)
      stance.settle()
      setNum("lookX", 0f)
      setNum("lookY", 0f)
      setNum("petTilt", 0f)
      setNum("coreAnimIndex", DesktopBehaviorEngine.CORE_IDLE)
    }
    showSideMotion(view.localMotionIndex.toFloat(), view.turnDir.toFloat())
    setNum("sideWalkSpeed", view.sideWalkSpeed.toFloat())
  }

  /** 側面圖以朝向左右翻面：先寫朝向再播側面動作，換回正面圖後才把朝向歸零，避免閃出反向的圖。 */
  private fun showSideMotion(local: Float, turn: Float) {
    if (turn != 0f) setNum("turnDir", turn)
    setNum("localMotionIndex", local)
    if (turn == 0f) setNum("turnDir", 0f)
  }

  private fun leaveSide() {
    showSideMotion(DesktopBehaviorEngine.LOCAL_NONE, 0f)
    side = null
    stance.setPose(baseCore, baseLocal, 0f)
    stance.settle() // 側走期間累積的轉身值不可帶回正面
    setNum("coreAnimIndex", baseCore)
    setNum("localMotionIndex", baseLocal)
    setNum("sideWalkSpeed", SIDE_WALK_SPEED_DEFAULT)
  }

  fun drive(core: Float, local: Float, sleeping: Boolean, eyelid: Float, mouth: Float, tail: Float) {
    setCore(core)
    setLocal(local)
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

  /** 最後寫入的值；尚未寫入時為 0。 */
  fun num(name: String): Float = cache[name] ?: 0f

  fun setBool(name: String, value: Boolean) {
    if (boolCache[name] == value) return
    boolCache[name] = value
    output.setBoolean(name, value)
  }

  // ---- L2 相位轉換時的屬性寫入（逐行搬自拆層前引擎） ----

  /** 開始落下（原 startFalling）。 */
  fun onEnterFalling() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    straighten()
  }

  /** 著陸擠壓（原 landOn）。 */
  fun onLanded() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_LAND_SQUASH, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
  }

  /** 起跳蓄力（原 enterJumpPrep）：facing 為朝向目標的方向。 */
  fun onEnterJumpPrep(facing: Int) {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_PREP, sleeping = false, eyelid = 0f, mouth = 0f, tail = 1f)
    setTurn(facing * 0.8f)
  }

  /** 離地（原 tickJumpPrep 末段）：起跳姿勢圖鏡像，往左跳 turnDir=-1，否則 +1（PoseAdjust 層依此水平翻面）。 */
  fun onTakeoff(facing: Int) {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 1f)
    setTurn(if (facing < 0) -1f else 1f)
  }

  /** 中性待機姿勢（朝向與視線由引擎另寫）。 */
  fun onNeutral() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
  }

  /** 簡易模式走路。 */
  fun onSimpleWalk(facing: Int) {
    drive(DesktopBehaviorEngine.CORE_WALK, DesktopBehaviorEngine.LOCAL_NONE, sleeping = false, eyelid = 0f, mouth = 0f,
      tail = DesktopBehaviorEngine.TAIL_WALK)
    onFacingChanged(facing)
  }

  /** 走路中朝向改變（原 tickMove 的奔跑折返與撞邊）。 */
  fun onFacingChanged(facing: Int) {
    setTurn(facing * 0.8f)
  }

  /** 開始拖曳（原 onDragStart 的寫入段）。 */
  fun onDragStart() {
    drive(DesktopBehaviorEngine.CORE_IDLE, DesktopBehaviorEngine.LOCAL_JUMP_AIR, sleeping = false, eyelid = 0f, mouth = 0f, tail = 0f)
    straighten()
  }
}
