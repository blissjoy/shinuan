package com.shinuan.vslice.overlay

import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Base64
import android.util.Log
import android.view.View
import android.view.WindowManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONObject
import java.io.File
import java.lang.ref.WeakReference

/**
 * 桌面懸浮窗 JS 橋（#248 Stage 1）。模組名稱 `ShinuanOverlay`；事件 `ShinuanOverlayStateChanged`、
 * `ShinuanBehaviorRequest`（#325 PR-2c，由 `submitBehaviorDecision` 回覆）、`ShinuanOutingSlot`（#370，背景中進入新時段）、
 * `ShinuanOutAgain`（#405，在家停留時間到；由 `scheduleOutAgain` 排定）。
 *
 * 錯誤碼：E_OVERLAY_PERMISSION（未授權 SYSTEM_ALERT_WINDOW）、E_OVERLAY_ASSETS（資產準備失敗）、
 * E_OVERLAY_RUNNING（放養中不可重新準備資產）、E_OVERLAY（其他）。
 */
class OverlayModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx), LifecycleEventListener {
  override fun getName(): String = NAME

  override fun initialize() {
    super.initialize()
    reactContextRef = WeakReference(ctx)
    ctx.addLifecycleEventListener(this)
  }

  private val mainHandler = Handler(Looper.getMainLooper())

  // #370：只在 App 於背景且行程仍在時以行程內計時通知 JS；不喚醒裝置，休眠期間順延。
  private val slotTick = object : Runnable {
    override fun run() {
      emitToJs(EVENT_OUTING_SLOT, null)
      mainHandler.postDelayed(this, OutingSlot.msUntilNext(System.currentTimeMillis()))
    }
  }

  override fun onHostPause() {
    mainHandler.removeCallbacks(slotTick)
    mainHandler.postDelayed(slotTick, OutingSlot.msUntilNext(System.currentTimeMillis()))
  }

  override fun onHostResume() = mainHandler.removeCallbacks(slotTick)

  override fun onHostDestroy() {
    mainHandler.removeCallbacks(slotTick)
    outAgainHandler.removeCallbacks(outAgain)
  }

  private var standaloneCalibration: GridCalibrationOverlay? = null

  override fun invalidate() {
    ctx.removeLifecycleEventListener(this)
    mainHandler.removeCallbacks(slotTick)
    standaloneCalibration?.dismiss()
    standaloneCalibration = null
    if (reactContextRef?.get() === ctx) {
      reactContextRef = null
      outAgainHandler.removeCallbacks(outAgain)
    }
    super.invalidate()
  }

  @ReactMethod
  fun canDrawOverlays(promise: Promise) {
    try {
      promise.resolve(Settings.canDrawOverlays(ctx))
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "canDrawOverlays 失敗：${e.message}", e)
    }
  }

  @ReactMethod
  fun openOverlayPermissionSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + ctx.packageName))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      ctx.startActivity(intent)
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "開啟權限設定失敗：${e.message}", e)
    }
  }

  /** D4：把 App 移到背景（回桌面），不結束 Activity。 */
  @ReactMethod
  fun moveAppToBackground(promise: Promise) {
    try {
      val activity = ctx.currentActivity
      if (activity == null) {
        promise.reject("E_OVERLAY", "目前沒有 Activity")
        return
      }
      activity.runOnUiThread { activity.moveTaskToBack(true) }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "moveAppToBackground 失敗：${e.message}", e)
    }
  }

  /**
   * 原子複製 .riv 與 26／33／36／53／56 槽 PNG 至 `filesDir/overlay-active/`（`cat.riv`＋`<uniqueName>.png`）。
   *
   * @param rivSource 三種形式擇一：`file://<絕對路徑>`／絕對路徑（須位於 App filesDir 或 cacheDir 內）、
   *   `res:<res/raw 或 drawable 資源名>`、其餘視為 base64 位元組。
   * @param slotFileUrisJson JSON 物件 `{ "<uniqueName>": "file://<絕對路徑>" ×26、×33、×36、×53 或 ×56 }`，
   *   uniqueName 例 `slot_head-1`（僅允許 `[A-Za-z0-9_-]`），路徑須位於 App filesDir 或 cacheDir 內。
   * @return overlay-active 目錄絕對路徑。
   */
  @ReactMethod
  fun prepareOverlayAssets(rivSource: String, slotFileUrisJson: String, promise: Promise) {
    Thread {
      try {
        if (CatOverlayService.running) {
          promise.reject("E_OVERLAY_RUNNING", "懸浮窗執行中，不可重新準備資產")
          return@Thread
        }
        val slots = JSONObject(slotFileUrisJson)
        // PIT-015／B2-9：槽位組合與 uniqueName 須與 TS 完全一致，不得靜默略過。
        val slotNames = mutableListOf<String>()
        val nameIt = slots.keys()
        while (nameIt.hasNext()) slotNames.add(nameIt.next())
        val slotError = OverlaySlots.validate(slotNames)
        if (slotError != null) {
          promise.reject("E_OVERLAY_ASSETS", slotError)
          return@Thread
        }
        val active = CatOverlayService.assetDir(ctx)
        val tmp = File(ctx.filesDir, "${CatOverlayService.ASSET_DIR_NAME}.tmp")
        tmp.deleteRecursively()
        if (!tmp.mkdirs()) {
          promise.reject("E_OVERLAY_ASSETS", "無法建立暫存目錄")
          return@Thread
        }
        try {
          File(tmp, CatOverlayService.RIV_FILE_NAME).writeBytes(readRiv(rivSource))
          val keys = slots.keys()
          while (keys.hasNext()) {
            val uniqueName = keys.next()
            if (!SAFE_UNIQUE_NAME.matches(uniqueName)) throw IllegalArgumentException("不合法的槽位名：$uniqueName")
            val src = resolveInAppDir(slots.getString(uniqueName))
            src.inputStream().use { i -> File(tmp, "$uniqueName.png").outputStream().use { o -> i.copyTo(o) } }
          }
          // 原子切換：先清舊目錄再 rename 暫存目錄
          active.deleteRecursively()
          if (!tmp.renameTo(active)) throw IllegalStateException("overlay-active 切換失敗")
        } catch (e: Exception) {
          tmp.deleteRecursively()
          throw e
        }
        Log.i(TAG, "overlay-active 已準備：槽位 ${slots.length()}")
        promise.resolve(active.absolutePath)
      } catch (e: Exception) {
        promise.reject("E_OVERLAY_ASSETS", "prepareOverlayAssets 失敗：${e.message}", e)
      }
    }.start()
  }

  /**
   * @param configJson `{ "kittenId": string, "kittenName": string, "sizeDp"?: number(預設136，64..240), "initialCoreAnimIndex"?: number(預設0), "presetId"?: "4x5"|"4x6"|"5x6"(預設沿用目前，初始 4x6), "statusText"?: string(通知內文), "body"?: { "shapeIndex": number, "otherDy": number, "torsoDy": number }(預設一般體型；位移為畫布比例), "look"?: { "body": string, "head": string, "tail": string, "bodyLevel"?: 1|2 }(外觀名稱與體型等級；名稱缺漏時視窗取全部款式的聯集；體型等級也決定點擊範圍，缺漏或不合法時視為 0) }`
   * 須先呼叫 prepareOverlayAssets。未授權 SYSTEM_ALERT_WINDOW 時 reject E_OVERLAY_PERMISSION。
   */
  @ReactMethod
  fun startOverlay(configJson: String, promise: Promise) {
    try {
      if (!Settings.canDrawOverlays(ctx)) {
        promise.reject("E_OVERLAY_PERMISSION", "尚未授權「顯示在其他應用程式上層」")
        return
      }
      val cfg = JSONObject(configJson)
      if (cfg.optString("kittenId").isEmpty()) {
        promise.reject("E_OVERLAY", "config 缺少 kittenId")
        return
      }
      if (!File(CatOverlayService.assetDir(ctx), CatOverlayService.RIV_FILE_NAME).isFile) {
        promise.reject("E_OVERLAY_ASSETS", "尚未準備 overlay-active 資產")
        return
      }
      if (CatOverlayService.running) {
        promise.resolve(null) // 冪等：已在放養
        return
      }
      val intent = Intent(ctx, CatOverlayService::class.java)
        .setAction(CatOverlayService.ACTION_START)
        .putExtra(CatOverlayService.EXTRA_CONFIG, configJson)
      try {
        ContextCompat.startForegroundService(ctx, intent)
        promise.resolve(null)
      } catch (e: IllegalStateException) {
        Log.i(TAG, "背景啟動被拒，改為先顯示懸浮窗再啟動：${e.message}")
        mainHandler.post { startWithVisibleWindow(intent, promise) }
      }
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "startOverlay 失敗：${e.message}", e)
    }
  }

  /**
   * Android 15 起，App 須已有看得見的懸浮窗才能自背景啟動前景服務（#370 背景中進入新時段）。
   * 先放一個 1 px、不接收觸控的懸浮窗再啟動，貓的懸浮窗出現後移除；仍被拒時貓留在家。
   */
  private fun startWithVisibleWindow(intent: Intent, promise: Promise) {
    val wm = ctx.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val anchor = View(ctx)
    val remove = Runnable { runCatching { wm.removeView(anchor) } }
    val start = Runnable {
      try {
        ContextCompat.startForegroundService(ctx, intent)
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("E_OVERLAY", "startOverlay 失敗：${e.message}", e)
      }
      mainHandler.postDelayed(remove, ANCHOR_KEEP_MS)
    }
    try {
      val flags = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
      wm.addView(anchor, WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY, flags, PixelFormat.TRANSLUCENT))
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "startOverlay 失敗：${e.message}", e)
      return
    }
    mainHandler.postDelayed(start, ANCHOR_SHOW_MS)
  }

  @ReactMethod
  fun stopOverlay(promise: Promise) {
    try {
      if (CatOverlayService.running) CatOverlayService.pendingStopReason = "js-stop"
      ctx.stopService(Intent(ctx, CatOverlayService::class.java))
      // 服務未在執行時也順便清理殘留資產
      if (!CatOverlayService.running) runCatching { CatOverlayService.assetDir(ctx).deleteRecursively() }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "stopOverlay 失敗：${e.message}", e)
    }
  }

  /**
   * 切換跳台格線預設（`4x5`／`4x6`／`5x6`）。放養中即時套用；未放養時記住供下次啟動使用。
   * 未授權 SYSTEM_ALERT_WINDOW 時 reject E_OVERLAY_PERMISSION；presetId 不合法 reject E_OVERLAY。
   */
  @ReactMethod
  fun updateGridPreset(presetId: String, promise: Promise) {
    try {
      if (!Settings.canDrawOverlays(ctx)) {
        promise.reject("E_OVERLAY_PERMISSION", "尚未授權「顯示在其他應用程式上層」")
        return
      }
      if (!PerchPreset.isValidId(presetId)) {
        promise.reject("E_OVERLAY", "不合法的格線預設：$presetId")
        return
      }
      CatOverlayService.presetId = presetId
      if (CatOverlayService.running) {
        ctx.startService(
          Intent(ctx, CatOverlayService::class.java)
            .setAction(CatOverlayService.ACTION_UPDATE_GRID)
            .putExtra(CatOverlayService.EXTRA_PRESET_ID, presetId),
        )
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "updateGridPreset 失敗：${e.message}", e)
    }
  }

  /**
   * 預覽格線 5 秒（半透明、非互動）。放養中交由 Service（ACTION_PREVIEW_GRID）；未放養時由本模組直接顯示。
   * 未授權 SYSTEM_ALERT_WINDOW 時 reject E_OVERLAY_PERMISSION。
   */
  @ReactMethod
  fun previewGrid(presetId: String, promise: Promise) {
    try {
      if (!Settings.canDrawOverlays(ctx)) {
        promise.reject("E_OVERLAY_PERMISSION", "尚未授權「顯示在其他應用程式上層」")
        return
      }
      if (!PerchPreset.isValidId(presetId)) {
        promise.reject("E_OVERLAY", "不合法的格線預設：$presetId")
        return
      }
      if (CatOverlayService.running) {
        ctx.startService(
          Intent(ctx, CatOverlayService::class.java)
            .setAction(CatOverlayService.ACTION_PREVIEW_GRID)
            .putExtra(CatOverlayService.EXTRA_PRESET_ID, presetId),
        )
        promise.resolve(null)
      } else {
        Handler(Looper.getMainLooper()).post {
          try {
            val c = standaloneCalibration ?: GridCalibrationOverlay(ctx.applicationContext).also { standaloneCalibration = it }
            c.show(presetId)
            promise.resolve(null)
          } catch (e: Exception) {
            promise.reject("E_OVERLAY", "previewGrid 失敗：${e.message}", e)
          }
        }
      }
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "previewGrid 失敗：${e.message}", e)
    }
  }

  /** 回傳 `{ running: boolean, kittenId: string | null }`。 */
  @ReactMethod
  fun getOverlayStatus(promise: Promise) {
    val m = Arguments.createMap()
    m.putBoolean("running", CatOverlayService.running)
    val id = CatOverlayService.kittenId
    if (id == null) m.putNull("kittenId") else m.putString("kittenId", id)
    promise.resolve(m)
  }

  /** 取走暫存的回家紀錄 `[{ kittenId, reason, at }]`；取出即刪除。 */
  @ReactMethod
  fun getPendingReturns(promise: Promise) {
    try {
      val list = Arguments.createArray()
      for (e in PendingReturns.read(ctx)) {
        val m = Arguments.createMap()
        m.putString("kittenId", e.kittenId)
        m.putString("reason", e.reason)
        m.putDouble("at", e.at.toDouble())
        list.pushMap(m)
      }
      promise.resolve(list)
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "getPendingReturns 失敗：${e.message}", e)
    }
  }

  @ReactMethod
  fun clearPendingReturns(through: Double, promise: Promise) {
    try {
      PendingReturns.clear(ctx, through.toLong())
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_OVERLAY", "clearPendingReturns 失敗：${e.message}", e)
    }
  }

  /** App 端 Game Core 的回覆（JSON）；轉主執行緒交給執行中的 Service，不在或已停止時忽略。 */
  @ReactMethod
  fun submitBehaviorDecision(replyJson: String) {
    Handler(Looper.getMainLooper()).post { CatOverlayService.deliverBridgeReply(replyJson) }
  }

  /** 放養通知內文；轉主執行緒交給執行中的 Service，不在時忽略。 */
  @ReactMethod
  fun updateStatusText(text: String) {
    Handler(Looper.getMainLooper()).post { CatOverlayService.updateStatusText(text) }
  }

  /** 貓回家後，[delayMs] 毫秒後以 `ShinuanOutAgain` 通知 JS；重新排定會取代前一次，開始放養即取消。不喚醒裝置，休眠期間順延。 */
  @ReactMethod
  fun scheduleOutAgain(delayMs: Double) {
    outAgainHandler.removeCallbacks(outAgain)
    outAgainHandler.postDelayed(outAgain, delayMs.toLong().coerceAtLeast(0L))
  }

  // NativeEventEmitter 需要
  @ReactMethod
  fun addListener(eventName: String) {}

  @ReactMethod
  fun removeListeners(count: Int) {}

  private fun readRiv(src: String): ByteArray {
    if (src.startsWith("res:")) {
      val name = src.removePrefix("res:")
      if (!RES_NAME.matches(name)) throw IllegalArgumentException("不合法的資源名：$name")
      var id = ctx.resources.getIdentifier(name, "raw", ctx.packageName)
      if (id == 0) id = ctx.resources.getIdentifier(name, "drawable", ctx.packageName)
      if (id == 0) throw IllegalArgumentException("找不到資源：$name")
      return ctx.resources.openRawResource(id).use { it.readBytes() }
    }
    if (src.startsWith("file://") || (src.startsWith("/") && src.length < 1024)) {
      return resolveInAppDir(src).readBytes()
    }
    return Base64.decode(src, Base64.DEFAULT)
  }

  /** 只允許 App 私有 filesDir／cacheDir 內的檔案。 */
  private fun resolveInAppDir(uriOrPath: String): File {
    val path = if (uriOrPath.startsWith("file://")) Uri.parse(uriOrPath).path ?: "" else uriOrPath
    val f = File(path).canonicalFile
    val roots = listOf(ctx.filesDir.canonicalPath, ctx.cacheDir.canonicalPath)
    if (roots.none { f.path.startsWith(it + File.separator) }) throw SecurityException("路徑不在 App 私有目錄：$path")
    if (!f.isFile) throw IllegalArgumentException("檔案不存在：$path")
    return f
  }

  companion object {
    const val NAME = "ShinuanOverlay"
    const val EVENT_STATE_CHANGED = "ShinuanOverlayStateChanged"
    const val EVENT_BEHAVIOR_REQUEST = "ShinuanBehaviorRequest"
    const val EVENT_OUTING_SLOT = "ShinuanOutingSlot"
    const val EVENT_OUT_AGAIN = "ShinuanOutAgain"
    private const val TAG = "OverlayModule"
    /** 懸浮窗加入後，等系統認定為看得見再啟動服務。 */
    private const val ANCHOR_SHOW_MS = 500L
    /** 服務啟動後保留到貓的懸浮窗出現。 */
    private const val ANCHOR_KEEP_MS = 2000L
    private val SAFE_UNIQUE_NAME = Regex("^[A-Za-z0-9_-]+$")
    private val RES_NAME = Regex("^[a-z0-9_]+$")

    @Volatile private var reactContextRef: WeakReference<ReactApplicationContext>? = null

    // #405：同 slotTick 為行程內計時；是否仍在等待、App 是否在背景由 JS 判斷。
    private val outAgainHandler = Handler(Looper.getMainLooper())
    private val outAgain = Runnable { emitToJs(EVENT_OUT_AGAIN, null) }

    /** 由 CatOverlayService 呼叫；JS 不在時靜默略過（JS 回前景以 getOverlayStatus 為準）。 */
    fun emitState(running: Boolean, kittenId: String?, reason: String) {
      val rc = reactContextRef?.get() ?: return
      if (!rc.hasActiveReactInstance()) return
      // 停止事件可能晚於 stopOverlay 完成，不得取消 JS 剛排好的計時。
      if (running) outAgainHandler.removeCallbacks(outAgain)
      try {
        val m = Arguments.createMap()
        m.putBoolean("running", running)
        if (kittenId == null) m.putNull("kittenId") else m.putString("kittenId", kittenId)
        m.putString("reason", reason)
        rc.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(EVENT_STATE_CHANGED, m)
      } catch (e: Exception) {
        Log.w(TAG, "emitState 失敗：${e.message}")
      }
    }

    /** 送出行為橋接請求；沒有有效 React 實例或拋錯時回 false（客戶端據此降級）。 */
    fun emitBehaviorRequest(payload: String): Boolean = emitToJs(EVENT_BEHAVIOR_REQUEST, payload)

    private fun emitToJs(event: String, payload: String?): Boolean {
      return try {
        val rc = reactContextRef?.get()
        if (rc == null || !rc.hasActiveReactInstance()) {
          false
        } else {
          rc.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(event, payload)
          true
        }
      } catch (e: Exception) {
        Log.w(TAG, "$event 送出失敗：${e.message}")
        false
      }
    }
  }
}
