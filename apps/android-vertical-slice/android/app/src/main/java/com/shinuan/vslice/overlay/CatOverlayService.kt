package com.shinuan.vslice.overlay

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.database.ContentObserver
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.Choreographer
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.shinuan.vslice.overlay.DesktopBehaviorEngine.Companion.CAT_WIDTH_FRACTION
import com.shinuan.vslice.overlay.DesktopBehaviorEngine.Companion.FOOT_FRACTION
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File

/**
 * 桌面懸浮貓前景服務（#248 Stage 1，foregroundServiceType=specialUse）。
 *
 * 視窗：TYPE_APPLICATION_OVERLAY、PixelFormat.TRANSLUCENT、單一視窗，大小貼齊目前姿勢的貓身（[CatWindow]，絕不全螢幕）；
 * flags 含 FLAG_NOT_FOCUSABLE，絕不加 FLAG_NOT_TOUCHABLE（避免 Android 12+ 不可信觸控阻擋）。
 */
class CatOverlayService : Service() {
  companion object {
    private const val TAG = "CatOverlayService"
    private const val TAG_DIAG = "ShinuanOverlay"
    private const val TAG_BRIDGE = "ShinuanBridge"
    private const val WATCHDOG_INTERVAL_MS = 1000L
    private const val STALL_MS = 1500L
    const val ACTION_START = "com.shinuan.vslice.overlay.START"
    const val ACTION_STOP = "com.shinuan.vslice.overlay.STOP"
    const val EXTRA_CONFIG = "configJson"
    const val ASSET_DIR_NAME = "overlay-active"
    const val RIV_FILE_NAME = "cat.riv"
    private const val CHANNEL_ID = "shinuan_overlay"
    private const val NOTIFICATION_ID = 24801
    private const val DEFAULT_SIZE_DP = 136
    /** 貓身外的留白；愈大愈會擋住底下 App 的按鈕（#405）。 */
    private const val CAT_MARGIN_DP = 2
    private const val POWER_SAVE_FPS = 20f
    const val ACTION_UPDATE_GRID = "com.shinuan.vslice.overlay.UPDATE_GRID"
    const val ACTION_PREVIEW_GRID = "com.shinuan.vslice.overlay.PREVIEW_GRID"
    const val EXTRA_PRESET_ID = "presetId"
    private const val MAX_DT_SEC = 0.05f
    private const val FOREGROUND_SERVICE_TYPE_SPECIAL_USE = 0x40000000 // API 34 ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE

    private const val FOREGROUND_SERVICE_TYPE_MANIFEST = -1 // ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST（API 29）

    @Volatile var running: Boolean = false
      private set
    @Volatile var kittenId: String? = null
      private set

    /** 供 OverlayModule.stopOverlay／通知列停止時註記原因，onDestroy 讀取並回推 JS。 */
    @Volatile var pendingStopReason: String = "stopped"

    /** 目前格線預設（Fail-Closed 預設 "4x6"）；JS 於未放養時更新，下次啟動沿用。 */
    @Volatile var presetId: String = PerchPreset.DEFAULT.id

    fun assetDir(context: Context): File = File(context.filesDir, ASSET_DIR_NAME)

    /** 執行中的服務；只在主執行緒讀寫。 */
    private var activeService: CatOverlayService? = null

    /** 由 OverlayModule 在主執行緒呼叫；服務不在或已停止時忽略。 */
    fun deliverBridgeReply(replyJson: String) {
      activeService?.onBridgeReply(replyJson)
    }

    /** 由 OverlayModule 在主執行緒呼叫；服務不在時忽略。 */
    fun updateStatusText(text: String) {
      activeService?.onStatusText(text)
    }

    /** 由 MainActivity 在主執行緒呼叫；服務不在時忽略。 */
    fun restoreForeground() {
      activeService?.restoreForegroundIfLost()
    }

    /** App 畫面是否看得到；看得到時收起桌面的貓（#421）。只在主執行緒讀寫，服務啟動前也要記住。 */
    private var appInForeground = false

    /** 由 MainActivity 在主執行緒呼叫。 */
    fun setAppInForeground(value: Boolean) {
      if (appInForeground == value) return
      appInForeground = value
      activeService?.onAppForegroundChanged()
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
  private var windowManager: WindowManager? = null
  private var rootView: OverlayRiveView? = null
  private var layoutParams: WindowManager.LayoutParams? = null
  private var touchController: OverlayTouchController? = null
  private var homeHouse: HomeHouseOverlay? = null
  private var cueIcon: OverlayCueIcon? = null
  private var receiver: BroadcastReceiver? = null
  private var started = false
  private var kittenName = "貓咪"
  private var statusText = "點「叫牠回家」即可收回"

  // Step 2：桌面行為引擎（Choreographer 驅動）
  private var engine: DesktopBehaviorEngine? = null
  private var body = OverlayBody.NORMAL
  private var look = CatLook()
  private var engineActive = false
  private var tickScheduled = false
  private var lastTickNs = 0L
  private var sizePx = 0
  /** 視窗重建時沿用，貓留在原位。 */
  private var catWindow: CatWindow? = null
  private var calibration: GridCalibrationOverlay? = null
  private var lastScreenW = 0
  private var lastScreenH = 0

  private val reducedMotionWatch = ReducedMotionWatch(
    read = ::isReducedMotion,
    subscribe = { onChange ->
      val observer = object : ContentObserver(mainHandler) {
        override fun onChange(selfChange: Boolean) = onChange()
      }
      val uri = Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE)
      contentResolver.registerContentObserver(uri, false, observer)
      val unregister = { contentResolver.unregisterContentObserver(observer) }
      unregister
    },
    apply = ::applyReducedMotion,
    onError = { Log.w(TAG, "監聽移除動畫設定失敗：${it.message}") },
  )

  private val engineOutput = object : BehaviorOutput {
    override fun setNumber(name: String, value: Float) {
      rootView?.setNumber(name, value)
    }

    override fun setBoolean(name: String, value: Boolean) {
      rootView?.setBoolean(name, value)
    }

    override fun fireTrigger(name: String) {
      rootView?.fireTrigger(name)
    }

    override fun onPosition(centerX: Float, footY: Float) {
      // 位置於 tick 結束時統一套用到視窗（拖曳中以手指為準）
    }
  }

  private val tickCallback = object : Choreographer.FrameCallback {
    override fun doFrame(frameTimeNanos: Long) {
      tickScheduled = false
      if (!engineActive) return
      // 任何例外都不得讓 tick 迴圈中斷（否則懸浮窗凍結、且同一幀其他 FrameCallback 會被連帶丟棄）：一律在 finally 續排
      try {
        lastTickUptimeMs = SystemClock.uptimeMillis()
        // rawDt 未夾值（生命動畫 stall 偵測需要真實間隔）；dt 夾值後供引擎物理使用
        val rawDt = if (lastTickNs == 0L) 0f else ((frameTimeNanos - lastTickNs) / 1_000_000_000f).coerceAtLeast(0f)
        val dt = rawDt.coerceIn(0f, MAX_DT_SEC)
        lastTickNs = frameTimeNanos
        val e = engine
        if (e != null) {
          try {
            e.setPressed(touchController?.isPressed == true)
            e.tick(dt, rawDt)
          } catch (t: Throwable) {
            Log.e(TAG_DIAG, "tick 例外，引擎改回落復原", t)
            runCatching { e.recoverAfterError() }
          }
          applyEnginePosition(e)
          if (e.shouldGoHome(touchController?.isPressed == true)) goHome(e.goesHomeForToy)
        }
      } catch (t: Throwable) {
        Log.e(TAG_DIAG, "tick 迴圈例外（已續排）", t)
      } finally {
        scheduleTick()
      }
    }
  }

  private fun goHome(forToy: Boolean) {
    if (pendingStopReason != "stopped") return // 已有其他停止進行中，保留原本的原因
    if (forToy) pendingStopReason = "self-toy" else pendingStopReason = "self-feeding"
    stopSelf()
  }

  /** 拖進小房子放手（#370）：效果同通知的「叫牠回家」；先藏起貓、停 tick，不播落下動畫。 */
  private fun goHomeByDrag() {
    if (pendingStopReason != "stopped") return
    pendingStopReason = "drag-home"
    engineActive = false
    pauseTick()
    rootView?.visibility = View.GONE
    cueIcon?.hide()
    stopSelf()
  }

  private fun onBridgeReply(replyJson: String) {
    val e = engine ?: return
    if (!engineActive) return
    try {
      e.onBridgeReply(replyJson)
    } catch (t: Throwable) {
      Log.e(TAG_BRIDGE, "套用回覆例外，引擎改回落復原", t)
      runCatching { e.recoverAfterError() }
    }
  }

  private fun scheduleTick() {
    if (!engineActive || tickScheduled || appInForeground) return
    tickScheduled = true
    Choreographer.getInstance().postFrameCallback(tickCallback)
  }

  private fun pauseTick() {
    if (tickScheduled) Choreographer.getInstance().removeFrameCallback(tickCallback)
    tickScheduled = false
    lastTickNs = 0L
  }

  /** 螢幕關閉（SCREEN_OFF）到解鎖（USER_PRESENT）之間為 true；看門狗在此期間不介入。 */
  @Volatile private var screenPaused = false
  private var lastTickUptimeMs = 0L
  /** 本次失去前景期間是否已記過失敗警告（看門狗每秒重試）。 */
  private var restoreFailureLogged = false

  private val watchdog = object : Runnable {
    override fun run() {
      try {
        checkTickAlive()
      } catch (t: Throwable) {
        Log.w(TAG_DIAG, "看門狗例外：${t.message}")
      }
      if (started) mainHandler.postDelayed(this, WATCHDOG_INTERVAL_MS)
    }
  }

  /**
   * 看門狗（Handler 驅動，不依賴 Choreographer）：已解鎖且引擎啟用時，tick 或畫面回呼任一超過 [STALL_MS]
   * 未執行，就強制取消並重排對應迴圈。只記狀態轉換（停滯偵測／恢復），不逐幀輸出。
   */
  private fun checkTickAlive() {
    if (!engineActive) return
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    val interactive = pm.isInteractive
    if (screenPaused) {
      // 漏收 USER_PRESENT 的保險：螢幕已亮且沒有鎖屏，視同已解鎖
      val km = getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
      if (interactive && !km.isKeyguardLocked) {
        Log.i(TAG_DIAG, "螢幕已亮且未鎖屏但仍為暫停，恢復 tick／畫面")
        resumeAfterUnlock()
      }
      return
    }
    if (!interactive) return
    restoreForegroundIfLost() // 亮著時解除「受限制」就恢復（D-361-05）
    if (appInForeground) return pollWhileHidden()
    val stalled = SystemClock.uptimeMillis() - lastTickUptimeMs
    if (stalled > STALL_MS) {
      Log.w(TAG_DIAG, "tick 停滯 ${stalled}ms（tickScheduled=$tickScheduled），強制重排")
      pauseTick()
      lastTickUptimeMs = SystemClock.uptimeMillis()
      scheduleTick()
      rootView?.kickRendering()
    }
    // 畫面迴圈另行檢查：tick 正常但 Rive 畫面回呼遺失或旗標卡住時也要能復原
    val now = SystemClock.uptimeMillis()
    val renderStalled = rootView?.renderStalledMs(now) ?: 0L
    if (renderStalled > STALL_MS) {
      Log.w(TAG_DIAG, "畫面迴圈停滯 ${renderStalled}ms，強制重排")
      rootView?.kickRendering()
    }
  }

  private fun resumeAfterUnlock() {
    screenPaused = false
    reducedMotionWatch.refresh() // 補上關螢幕期間可能漏收的改變
    resumeMotion()
  }

  /** 收起只藏畫面並停在原地，放養、引擎與視窗位置都保留；離開 App 後從同一位置繼續（#421）。 */
  private fun onAppForegroundChanged() {
    if (!appInForeground) return resumeMotion()
    engine?.onAppForeground()
    touchController?.cancelGesture()
    homeHouse?.hide()
    cueIcon?.hide()
    pauseTick()
    rootView?.pauseRendering()
    rootView?.visibility = View.GONE
  }

  /** 收起期間 tick 已停，由看門狗每秒代為詢問，貓自己吃喝時仍會回家（PRD §8.B.4 第 6 點）。 */
  private fun pollWhileHidden() {
    val e = engine ?: return
    e.pollWhileHidden()
    if (e.shouldGoHome(pressed = false)) goHome(e.goesHomeForToy)
  }

  /** 螢幕已解鎖且 App 不在前景時才顯示並繼續。 */
  private fun resumeMotion() {
    if (screenPaused || appInForeground) return
    rootView?.visibility = View.VISIBLE
    lastTickUptimeMs = SystemClock.uptimeMillis()
    rootView?.resumeRendering()
    rootView?.kickRendering()
    pauseTick() // 清掉可能殘留的旗標再重排；lastTickNs 歸零，恢復後首幀 dt=0
    scheduleTick()
  }

  /** 視窗貼齊目前姿勢並移到引擎的位置；拖曳中位置以手指為準，只更新大小。 */
  private fun applyEnginePosition(e: DesktopBehaviorEngine) {
    val margin = (CAT_MARGIN_DP * resources.displayMetrics.density).toInt()
    touchController?.follow(
      e.catBounds()?.let { catArea(it, sizePx, margin) }, SystemClock.uptimeMillis(), e.state == BehaviorState.DRAGGING,
      (e.centerX - sizePx / 2f).toInt(), catWindowTop(e.footY, sizePx),
    )
    applyCueIcon(e)
  }

  /** 狀態圖示跟著貓；螢幕關閉或貓收起時不顯示。 */
  private fun applyCueIcon(e: DesktopBehaviorEngine) {
    val icon = cueIcon ?: return
    val window = catWindow ?: return
    val name = e.cueIcon
    if (name == null || screenPaused || appInForeground) return icon.hide()
    val b = screenBounds()
    icon.show(name, cueIconArea(window.x, window.y, sizePx, e.catBounds()?.top ?: 0, CatArea(b.left, b.top, b.right, b.bottom)))
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    handleScreenChange()
    // 部分機型 currentWindowMetrics 於回呼當下尚未更新：稍後再校正一次（尺寸未變時為 no-op）
    mainHandler.postDelayed({ handleScreenChange() }, 350L)
  }

  /** 旋轉／可用尺寸變更：更新引擎尺寸、clamp 視窗座標，並關閉舊方向的格線預覽。 */
  private fun handleScreenChange() {
    if (!started || layoutParams == null) return
    val b = screenBounds()
    val w = b.width()
    val h = b.height()
    if (w <= 0 || h <= 0) return
    if (w == lastScreenW && h == lastScreenH) return
    lastScreenW = w
    lastScreenH = h
    calibration?.dismiss() // 避免殘留舊方向格線（下次預覽以新尺寸重建）
    homeHouse?.hide() // 本次拖曳不再回家
    try {
      val e = engine
      if (e != null && engineActive) {
        e.setScreen(w.toFloat(), h.toFloat(), sizePx * CAT_WIDTH_FRACTION)
        applyEnginePosition(e)
      }
      // 無論引擎是否就緒（或拖曳中），都以新邊界 clamp 並更新視窗
      catWindow?.let { touchController?.moveTo(it.x, it.y) }
    } catch (ex: Exception) {
      Log.w(TAG, "旋轉後重校正失敗：${ex.message}")
    }
  }

  private fun startEngine(sideWalk: Boolean) {
    val b = screenBounds()
    lastScreenW = b.width()
    lastScreenH = b.height()
    val window = catWindow ?: return
    // L2 物理亂數種子（D-263-52 P-6）：overlay:L2:<啟動時 Unix ms>；L3 生命動畫用獨立種子
    val startedAt = System.currentTimeMillis()
    val client = com.shinuan.vslice.overlay.bridge.BehaviorBridgeClient(
      uptimeMs = { android.os.SystemClock.uptimeMillis() },
      wallMs = { System.currentTimeMillis() },
      tzMinutes = { ms -> java.util.TimeZone.getDefault().getOffset(ms) / 60_000 },
      // 鎖屏期間不送：回 true 只是略過，不視為 React 端不可用而降級
      send = { screenPaused || OverlayModule.emitBehaviorRequest(it) },
      log = { Log.i(TAG_BRIDGE, it) },
      trace = { if (Log.isLoggable(TAG_BRIDGE, Log.DEBUG)) Log.d(TAG_BRIDGE, it) },
    )
    val e = DesktopBehaviorEngine(
      engineOutput,
      client,
      uptimeMs = { android.os.SystemClock.uptimeMillis() },
      motionRng = com.shinuan.vslice.overlay.motion.createSeededMotionRandom("overlay:L2:$startedAt"),
      lifeRng = com.shinuan.vslice.overlay.motion.createSeededMotionRandom("overlay:L3:$startedAt"),
    )
    e.setScreen(b.width().toFloat(), b.height().toFloat(), sizePx * CAT_WIDTH_FRACTION)
    e.setPlatforms(PerchGrid.createPlatforms(PerchPreset.fromId(presetId)))
    e.setReducedMotion(isReducedMotion()) // 之後的改變由 reducedMotionWatch 套用
    e.body = body
    e.outline = CatOutline(look, body)
    e.sideWalk = sideWalk
    engine = e
    engineActive = true
    e.start(window.x + sizePx / 2f, window.y + sizePx * FOOT_FRACTION)
    lastTickNs = 0L
    lastTickUptimeMs = SystemClock.uptimeMillis()
    scheduleTick()
    mainHandler.removeCallbacks(watchdog)
    mainHandler.postDelayed(watchdog, WATCHDOG_INTERVAL_MS)
  }

  /** 視窗大小與位置一併更新，配合換回的正面圖。 */
  private fun applyReducedMotion(reduced: Boolean) {
    val e = engine ?: return
    if (!engineActive) return
    try {
      e.setReducedMotion(reduced)
    } catch (t: Throwable) {
      Log.e(TAG_DIAG, "切換減少動態例外，引擎改回落復原", t)
      runCatching { e.recoverAfterError() }
    }
    applyEnginePosition(e)
  }

  /** 系統「移除動畫」（動畫縮放 0）＝減少動態。 */
  private fun isReducedMotion(): Boolean = try {
    Settings.Global.getFloat(contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
  } catch (ex: Exception) {
    false
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_UPDATE_GRID, ACTION_PREVIEW_GRID -> {
        if (!started) {
          stopSelf()
          return START_NOT_STICKY
        }
        val id = intent?.getStringExtra(EXTRA_PRESET_ID)
        if (intent?.action == ACTION_UPDATE_GRID) {
          if (PerchPreset.isValidId(id)) {
            presetId = id!!
            engine?.setPlatforms(PerchGrid.createPlatforms(PerchPreset.fromId(presetId)))
          }
        } else if (Settings.canDrawOverlays(this)) {
          val c = calibration ?: GridCalibrationOverlay(this).also { calibration = it }
          c.show(PerchPreset.fromId(id ?: presetId).id)
        }
        return START_NOT_STICKY
      }
    }
    if (intent?.action == ACTION_STOP) {
      pendingStopReason = "notification-stop"
      // 即使尚未 startForeground 也要先滿足前景服務時限，再結束
      if (!started) startForegroundCompat(buildNotification("貓咪"))
      stopSelf()
      return START_NOT_STICKY
    }
    if (started) return START_NOT_STICKY // 重複啟動：以既有視窗為準

    var name = "貓咪"
    var id: String? = null
    var sizeDp = DEFAULT_SIZE_DP
    var initialAnim = 0
    try {
      val cfg = JSONObject(intent?.getStringExtra(EXTRA_CONFIG) ?: "{}")
      id = cfg.optString("kittenId").ifEmpty { null }
      name = cfg.optString("kittenName").ifEmpty { "貓咪" }
      cfg.optString("statusText").ifEmpty { null }?.let { statusText = it }
      sizeDp = cfg.optInt("sizeDp", DEFAULT_SIZE_DP).coerceIn(64, 240)
      initialAnim = cfg.optInt("initialCoreAnimIndex", 0)
      cfg.optString("presetId").takeIf { PerchPreset.isValidId(it) }?.let { presetId = it }
      cfg.optJSONObject("body")?.let {
        body = OverlayBody.of(it.optDouble("shapeIndex"), it.optDouble("otherDy"), it.optDouble("torsoDy"))
      }
      cfg.optJSONObject("look")?.let {
        val level = OverlayBody.levelOf(it.optDouble("bodyLevel"))
        look = CatLook(it.optString("body"), it.optString("head"), it.optString("tail"), level > 0)
        body = body.copy(level = level) // 點擊範圍跟著變胖
      }
    } catch (e: Exception) {
      Log.w(TAG, "config 解析失敗，使用預設值：${e.message}")
    }

    kittenName = name
    startForegroundCompat(buildNotification(name))
    started = true

    if (!Settings.canDrawOverlays(this)) {
      Log.w(TAG, "未授權 SYSTEM_ALERT_WINDOW，結束服務")
      pendingStopReason = "permission-revoked"
      stopSelf()
      return START_NOT_STICKY
    }

    running = true
    activeService = this
    kittenId = id
    pendingStopReason = "stopped"
    try {
      setUpWindow(sizeDp)
      registerStateReceiver()
      reducedMotionWatch.start()
    } catch (e: Exception) {
      Log.e(TAG, "建立懸浮窗失敗", e)
      pendingStopReason = "window-failed"
      stopSelf()
      return START_NOT_STICKY
    }
    OverlayModule.emitState(true, id, "started")

    scope.launch {
      try {
        val dir = assetDir(this@CatOverlayService)
        val (riv, slots) = withContext(Dispatchers.IO) {
          val rivBytes = File(dir, RIV_FILE_NAME).readBytes()
          val map = HashMap<String, ByteArray>()
          dir.listFiles { f -> f.isFile && f.name.endsWith(".png") }?.forEach {
            map[it.name.removeSuffix(".png")] = it.readBytes()
          }
          rivBytes to map
        }
        val sideReady = loadWithFrontFallback(
          slots,
          load = { rootView?.load(riv, it) },
          beforeRetry = { e ->
            if (pendingStopReason != "stopped") throw CancellationException("放養正在停止，不再重試")
            Log.w(TAG, "側面圖載入失敗，改用正面圖重試一次", e)
            replaceCatView()
          },
        )
        rootView?.setNumber("bodyShapeIndex", body.shapeIndex) // 引擎啟動前先寫入，避免短腿貓第一格為一般骨架
        if (initialAnim != 0) rootView?.setNumber("coreAnimIndex", initialAnim.toFloat())
        applyPowerSave()
        startEngine(sideReady)
      } catch (e: CancellationException) {
        throw e // 載入途中被叫回家屬正常停止，不可記為載入失敗（#340）
      } catch (e: Exception) {
        Log.e(TAG, "載入 Rive 失敗，中止放養", e)
        pendingStopReason = "load-failed"
        stopSelf()
      }
    }
    return START_NOT_STICKY
  }

  private fun setUpWindow(sizeDp: Int) {
    val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    windowManager = wm
    sizePx = (sizeDp * resources.displayMetrics.density).toInt()
    val params = WindowManager.LayoutParams(
      sizePx,
      sizePx,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      // 必含 FLAG_NOT_FOCUSABLE；NOT_TOUCH_MODAL 讓視窗外的觸控仍交給下層；絕不加 FLAG_NOT_TOUCHABLE
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
        WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or
        WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
        WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
      PixelFormat.TRANSLUCENT,
    ).apply {
      gravity = Gravity.TOP or Gravity.START
      val b = screenBounds()
      x = (b.right - sizePx - (16 * resources.displayMetrics.density).toInt()).coerceAtLeast(b.left)
      y = (b.top + (b.height() * 0.35f).toInt()).coerceAtMost(b.bottom - sizePx)
    }
    disableMoveAnimation(params)
    layoutParams = params
    catWindow = CatWindow(sizePx, params.x, params.y)
    homeHouse = HomeHouseOverlay(this, wm, ::isReducedMotion).also { it.attach() } // 須在貓的視窗之前加入，貓才會疊在上面
    addCatView(wm, params)
    cueIcon = OverlayCueIcon(this, wm) // 視窗在有圖示時才加入，因此疊在貓上面
  }

  /** 移除載入失敗的貓視窗，在同一位置重建（[OverlayRiveView.load] 每個 view 只能呼叫一次）。 */
  private fun replaceCatView() {
    val wm = windowManager ?: return
    val params = layoutParams ?: return
    touchController?.cancelGesture() // 按住或拖曳中的手勢隨舊視窗結束，一併收起小房子
    cueIcon?.hide() // 下一幀重新加入，維持疊在新的貓視窗上面
    rootView?.let { old ->
      old.release()
      runCatching { wm.removeViewImmediate(old) }
        .onFailure { Log.w(TAG, "removeViewImmediate 失敗：${it.message}") }
    }
    addCatView(wm, params)
    if (screenPaused) rootView?.pauseRendering()
  }

  private fun addCatView(wm: WindowManager, params: WindowManager.LayoutParams) {
    val window = catWindow ?: return
    val view = OverlayRiveView(this, sizePx)
    rootView = view
    touchController = OverlayTouchController(
      OverlayTouchController.slopPx(view), window,
      showArea = view::showArea,
      place = { left, top, width, height ->
        params.x = left
        params.y = top
        params.width = width
        params.height = height
        if (view.isAttachedToWindow) runCatching { wm.updateViewLayout(view, params) }
      },
      boundsProvider = { screenBounds().let { CatArea(it.left, it.top, it.right, it.bottom) } },
      onTap = { x, y -> if (engineActive && !screenPaused) engine?.onTap(x, y) },
      onDragStart = {
        if (engineActive) engine?.onDragStart()
        val b = screenBounds()
        homeHouse?.show(b.width(), b.height())
      },
      onDragMove = { x, y ->
        if (engineActive) engine?.onDragMove(x + sizePx / 2f, y + sizePx * FOOT_FRACTION)
      },
      onDragEnd = {
        if (homeHouse?.release() == true) goHomeByDrag() else if (engineActive) engine?.onDragEnd()
      },
      onDragCancel = {
        homeHouse?.hide()
        if (engineActive) engine?.onDragEnd()
      },
      onDragFinger = { x, y -> homeHouse?.move(x, y) },
    ).also {
      view.setOnTouchListener(it)
      it.apply() // 加入前先套用目前的視窗範圍
    }
    if (appInForeground) { // 從 App 內放養，或收起期間重建視窗
      view.pauseRendering()
      view.visibility = View.GONE
    }
    wm.addView(view, params)
  }

  private fun screenBounds(): Rect {
    val wm = windowManager ?: (getSystemService(Context.WINDOW_SERVICE) as WindowManager)
    return screenBoundsOf(this, wm)
  }

  private fun applyPowerSave() {
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    rootView?.setFrameRateCap(if (pm.isPowerSaveMode) POWER_SAVE_FPS else null)
  }

  private fun registerStateReceiver() {
    val r = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
          Intent.ACTION_SCREEN_OFF -> {
            restoreForegroundIfLost()
            touchController?.cancelGesture() // 須在暫停前，拖曳中斷的回報才送得出去
            screenPaused = true
            homeHouse?.hide()
            cueIcon?.hide()
            engine?.clearCue() // 解鎖後等新回覆，不沿用舊圖示
            pauseTick() // 鎖屏暫停物理 tick 與渲染
            rootView?.pauseRendering()
          }
          Intent.ACTION_USER_PRESENT -> {
            restoreForegroundIfLost()
            resumeAfterUnlock() // lastTickNs 歸零，恢復後首幀 dt=0，不會暴衝
          }
          PowerManager.ACTION_POWER_SAVE_MODE_CHANGED -> applyPowerSave()
        }
      }
    }
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_USER_PRESENT)
      addAction(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED)
    }
    ContextCompat.registerReceiver(this, r, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    receiver = r
  }

  private fun buildNotification(kittenName: String): Notification {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel(CHANNEL_ID) == null) {
      val ch = NotificationChannel(CHANNEL_ID, "桌面散步", NotificationManager.IMPORTANCE_LOW).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
      nm.createNotificationChannel(ch)
    }
    val stopIntent = Intent(this, CatOverlayService::class.java).setAction(ACTION_STOP)
    val stopPending = PendingIntent.getService(
      this, 0, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(com.shinuan.vslice.R.mipmap.ic_oba) // 與 App 圖示同一張去背圖；自適應圖示不能當通知小圖示
      .setContentTitle("$kittenName 正在桌面散步")
      .setContentText(statusText)
      .setStyle(NotificationCompat.BigTextStyle().bigText(statusText))
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setOngoing(true)
      .setSilent(true)
      .setOnlyAlertOnce(true)
      .addAction(0, "叫牠回家", stopPending)
      .build()
  }

  /** 四個數值有變才更新通知（#380）；玩家已滑掉通知時只記住，不讓它再出現。 */
  private fun onStatusText(text: String) {
    if (text == statusText) return
    statusText = text
    try {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (nm.activeNotifications.none { it.id == NOTIFICATION_ID }) return
      nm.notify(NOTIFICATION_ID, buildNotification(kittenName))
    } catch (e: Exception) {
      Log.w(TAG, "無法更新通知內文：${e.message}")
    }
  }

  /** 系統是否仍把本服務當前景服務。Android 9 以下沒有查詢方法，改看通知上由系統加的前景旗標。 */
  private fun isForeground(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return foregroundServiceType != 0
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return nm.activeNotifications.any {
      it.id == NOTIFICATION_ID && it.notification.flags and Notification.FLAG_FOREGROUND_SERVICE != 0
    }
  }

  private fun startForegroundCompat(n: Notification) {
    val type = if (Build.VERSION.SDK_INT >= 34) FOREGROUND_SERVICE_TYPE_SPECIAL_USE else FOREGROUND_SERVICE_TYPE_MANIFEST
    ServiceCompat.startForeground(this, NOTIFICATION_ID, n, type)
  }

  /**
   * 使用者把電池設為「受限制」時，系統會取消前景服務（通知仍留著，只拿掉前景旗標）；改回後不會自動恢復，
   * 關螢幕約 1 分鐘服務就被停止（#361）。已不是前景服務即重新申請；仍為「受限制」時尊重設定，不申請。
   */
  private fun restoreForegroundIfLost() {
    if (!running) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
      (getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).isBackgroundRestricted
    ) return
    try {
      if (isForeground()) {
        restoreFailureLogged = false
        return
      }
      startForegroundCompat(buildNotification(kittenName))
      restoreFailureLogged = false
      Log.i(TAG, "已重新申請前景服務")
    } catch (e: Exception) {
      if (!restoreFailureLogged) Log.w(TAG, "無法恢復前景服務，之後再試：${e.message}")
      restoreFailureLogged = true
    }
  }

  override fun onDestroy() {
    // 依序：註銷 receiver 與設定監聽 → 停止協程與回饋計時 → 釋放 Rive → removeViewImmediate → 清理 overlay-active
    receiver?.let { runCatching { unregisterReceiver(it) } }
    receiver = null
    reducedMotionWatch.stop()
    engineActive = false
    if (activeService === this) activeService = null
    mainHandler.removeCallbacksAndMessages(null)
    pauseTick()
    engine = null
    calibration?.dismiss()
    calibration = null
    homeHouse?.detach()
    homeHouse = null
    cueIcon?.hide()
    cueIcon = null
    scope.cancel()
    rootView?.release()
    rootView?.let { v ->
      runCatching { windowManager?.removeViewImmediate(v) }
        .onFailure { Log.w(TAG, "removeViewImmediate 失敗：${it.message}") }
    }
    rootView = null
    touchController = null
    layoutParams = null
    catWindow = null
    runCatching { assetDir(this).deleteRecursively() }
    val id = kittenId
    val reason = pendingStopReason
    running = false
    kittenId = null
    pendingStopReason = "stopped"
    runCatching { ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE) }
    runCatching { PendingReturns.record(this, id, reason, System.currentTimeMillis()) }
      .onFailure { Log.w(TAG, "回家紀錄暫存失敗：${it.message}") }
    if (HomeNotice.isNeeded(reason, appInForeground)) {
      runCatching { HomeNotice.show(this, kittenName) }.onFailure { Log.w(TAG, "回家通知失敗：${it.message}") }
    }
    OverlayModule.emitState(false, id, reason)
    super.onDestroy()
  }
}

/** 視窗大小與位置同時改變時，系統預設會播放移動動畫，貓會跟著滑動，因此關閉。 */
@SuppressLint("DiscouragedPrivateApi", "SoonBlockedPrivateApi")
internal fun disableMoveAnimation(params: WindowManager.LayoutParams) {
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
    params.setCanPlayMoveAnimation(false)
    return
  }
  // Android 13 以下沒有公開方法；設定 PRIVATE_FLAG_NO_MOVE_ANIMATION，失敗時僅保留系統動畫
  runCatching {
    val flags = WindowManager.LayoutParams::class.java.getField("privateFlags")
    flags.setInt(params, flags.getInt(params) or 0x40)
  }.onFailure { Log.w("CatOverlayService", "無法關閉視窗移動動畫：${it.message}") }
}

/** 引擎與格線預覽（#395）共用的螢幕範圍。 */
internal fun screenBoundsOf(context: Context, wm: WindowManager): Rect =
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
    Rect(wm.currentWindowMetrics.bounds)
  } else {
    val dm = context.resources.displayMetrics
    Rect(0, 0, dm.widthPixels, dm.heightPixels)
  }

/** 貓視窗上緣 y（px）。 */
internal fun catWindowTop(footY: Float, sizePx: Int): Int =
  (footY - sizePx * FOOT_FRACTION).toInt()

/**
 * 載入槽位圖片（#292）；含側面圖而失敗時，只用正面圖重試一次。取消時不重試；沒有側面圖或重試仍失敗則丟出例外。
 * [beforeRetry] 於重試前呼叫，丟出例外即不重試。回傳側面圖是否齊全可用。
 */
internal suspend fun loadWithFrontFallback(
  slots: Map<String, ByteArray>,
  load: suspend (Map<String, ByteArray>) -> Unit,
  beforeRetry: (Exception) -> Unit,
): Boolean {
  val front = slots - OverlaySlots.SIDE_UNIQUE_NAMES.toSet()
  try {
    load(slots)
    return slots.keys.containsAll(OverlaySlots.SIDE_UNIQUE_NAMES)
  } catch (e: CancellationException) {
    throw e
  } catch (e: Exception) {
    currentCoroutineContext().ensureActive()
    if (front.size == slots.size) throw e
    beforeRetry(e)
  }
  load(front)
  return false
}
