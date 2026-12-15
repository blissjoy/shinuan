package com.shinuan.vslice.overlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.PixelFormat
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File

/**
 * 桌面懸浮貓前景服務（#248 Stage 1，foregroundServiceType=specialUse）。
 *
 * 視窗：TYPE_APPLICATION_OVERLAY、PixelFormat.TRANSLUCENT、136dp 單一最小外框（絕不全螢幕）；
 * flags 含 FLAG_NOT_FOCUSABLE，絕不加 FLAG_NOT_TOUCHABLE（避免 Android 12+ 不可信觸控阻擋）。
 */
class CatOverlayService : Service() {
  companion object {
    private const val TAG = "CatOverlayService"
    const val ACTION_START = "com.shinuan.vslice.overlay.START"
    const val ACTION_STOP = "com.shinuan.vslice.overlay.STOP"
    const val EXTRA_CONFIG = "configJson"
    const val ASSET_DIR_NAME = "overlay-active"
    const val RIV_FILE_NAME = "cat.riv"
    private const val CHANNEL_ID = "shinuan_overlay"
    private const val NOTIFICATION_ID = 24801
    private const val DEFAULT_SIZE_DP = 136
    private const val POWER_SAVE_FPS = 20f
    private const val PET_DURATION_MS = 1500L
    private const val ANIM_IDLE = 0f
    private const val ANIM_PET = 5f
    private const val FOREGROUND_SERVICE_TYPE_SPECIAL_USE = 0x40000000 // API 34 ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE

    private const val FOREGROUND_SERVICE_TYPE_MANIFEST = -1 // ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST（API 29）

    @Volatile var running: Boolean = false
      private set
    @Volatile var kittenId: String? = null
      private set

    /** 供 OverlayModule.stopOverlay／通知列停止時註記原因，onDestroy 讀取並回推 JS。 */
    @Volatile var pendingStopReason: String = "stopped"

    fun assetDir(context: Context): File = File(context.filesDir, ASSET_DIR_NAME)
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
  private var windowManager: WindowManager? = null
  private var rootView: OverlayRiveView? = null
  private var layoutParams: WindowManager.LayoutParams? = null
  private var touchController: OverlayTouchController? = null
  private var receiver: BroadcastReceiver? = null
  private var petRestore: Runnable? = null
  private var started = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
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
      sizeDp = cfg.optInt("sizeDp", DEFAULT_SIZE_DP).coerceIn(64, 240)
      initialAnim = cfg.optInt("initialCoreAnimIndex", 0)
    } catch (e: Exception) {
      Log.w(TAG, "config 解析失敗，使用預設值：${e.message}")
    }

    startForegroundCompat(buildNotification(name))
    started = true

    if (!Settings.canDrawOverlays(this)) {
      Log.w(TAG, "未授權 SYSTEM_ALERT_WINDOW，結束服務")
      pendingStopReason = "permission-revoked"
      stopSelf()
      return START_NOT_STICKY
    }

    running = true
    kittenId = id
    pendingStopReason = "stopped"
    try {
      setUpWindow(sizeDp)
      registerStateReceiver()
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
        rootView?.load(riv, slots)
        if (initialAnim != 0) rootView?.setNumber("coreAnimIndex", initialAnim.toFloat())
        applyPowerSave()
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
    val sizePx = (sizeDp * resources.displayMetrics.density).toInt()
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
    layoutParams = params
    val view = OverlayRiveView(this)
    rootView = view
    touchController = OverlayTouchController(view, wm, params, { screenBounds() }, { playPetFeedback() }).also {
      it.install()
    }
    wm.addView(view, params)
  }

  private fun screenBounds(): Rect {
    val wm = windowManager ?: (getSystemService(Context.WINDOW_SERVICE) as WindowManager)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      Rect(wm.currentWindowMetrics.bounds)
    } else {
      val dm = resources.displayMetrics
      Rect(0, 0, dm.widthPixels, dm.heightPixels)
    }
  }

  /** 輕點摸頭：coreAnimIndex=5(pet)＋petTilt（對齊 home-actions.ts），1.5 秒後回 idle；純視覺，不寫存檔。 */
  private fun playPetFeedback() {
    val v = rootView ?: return
    petRestore?.let { mainHandler.removeCallbacks(it) }
    v.setNumber("coreAnimIndex", ANIM_PET)
    v.setNumber("petTilt", 0.5f)
    val restore = Runnable {
      rootView?.setNumber("coreAnimIndex", ANIM_IDLE)
      rootView?.setNumber("petTilt", 0f)
    }
    petRestore = restore
    mainHandler.postDelayed(restore, PET_DURATION_MS)
  }

  private fun applyPowerSave() {
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    rootView?.setFrameRateCap(if (pm.isPowerSaveMode) POWER_SAVE_FPS else null)
  }

  private fun registerStateReceiver() {
    val r = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
          Intent.ACTION_SCREEN_OFF -> rootView?.pauseRendering()
          Intent.ACTION_USER_PRESENT -> rootView?.resumeRendering()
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
      .setSmallIcon(com.shinuan.vslice.R.mipmap.ic_launcher) // D7：沿用既有圖示，不新增 res/
      .setContentTitle("$kittenName 正在桌面散步")
      .setContentText("點「叫牠回家」即可收回")
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setOngoing(true)
      .setSilent(true)
      .addAction(0, "叫牠回家", stopPending)
      .build()
  }

  private fun startForegroundCompat(n: Notification) {
    val type = if (Build.VERSION.SDK_INT >= 34) FOREGROUND_SERVICE_TYPE_SPECIAL_USE else FOREGROUND_SERVICE_TYPE_MANIFEST
    ServiceCompat.startForeground(this, NOTIFICATION_ID, n, type)
  }

  override fun onDestroy() {
    // 依序：註銷 receiver → 停止協程與回饋計時 → 釋放 Rive → removeViewImmediate → 清理 overlay-active
    receiver?.let { runCatching { unregisterReceiver(it) } }
    receiver = null
    petRestore?.let { mainHandler.removeCallbacks(it) }
    petRestore = null
    scope.cancel()
    rootView?.release()
    rootView?.let { v ->
      runCatching { windowManager?.removeViewImmediate(v) }
        .onFailure { Log.w(TAG, "removeViewImmediate 失敗：${it.message}") }
    }
    rootView = null
    touchController = null
    layoutParams = null
    runCatching { assetDir(this).deleteRecursively() }
    val id = kittenId
    val reason = pendingStopReason
    running = false
    kittenId = null
    pendingStopReason = "stopped"
    runCatching { ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE) }
    OverlayModule.emitState(false, id, reason)
    super.onDestroy()
  }
}
