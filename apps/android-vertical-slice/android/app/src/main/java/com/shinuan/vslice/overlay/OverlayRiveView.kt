package com.shinuan.vslice.overlay

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.SurfaceTexture
import android.util.Log
import android.view.Choreographer
import android.view.TextureView
import android.view.View
import android.widget.FrameLayout
import app.rive.Artboard
import app.rive.Fit
import app.rive.ImageAsset
import app.rive.RenderBackend
import app.rive.RiveFile
import app.rive.RiveFileSource
import app.rive.RiveFramePacer
import app.rive.RiveFrameRate
import app.rive.RiveImplementationApi
import app.rive.ViewModelInstance
import app.rive.ViewModelSource
import app.rive.core.ArtboardHandle
import app.rive.core.CommandQueue
import app.rive.core.RiveSurface
import app.rive.core.StateMachineHandle
import app.rive.core.SurfaceTextureSurface
import kotlin.time.Duration
import kotlin.time.Duration.Companion.nanoseconds

/**
 * 懸浮窗內的透明 Rive 畫面（#248 Stage 1，AC-6）。
 *
 * 作法對照 `@rive-app/react-native` 0.5.18 新 Runtime 的 `RiveReactNativeView.kt`＋`AssetLoader.kt`：
 * 透明 TextureView（isOpaque=false）＋ CommandQueue ＋ RiveFile ＋ Artboard／StateMachine ＋
 * ViewModelInstance（CatMainVM）＋ 17 槽（含姿勢槽時 24 槽）以 uniqueName 註冊 ImageAsset。
 *
 * 與 RN 版的差異：
 * - 使用本檔專屬 CommandQueue（不共用 RN 的 sharedWorker），因此資產註冊名稱不會與 App 內舞台互相覆蓋。
 *   #340：CommandQueue 隨本 View（即懸浮窗 Service）生命週期建立與關閉——每次 [load] 建立一個，
 *   [release] 在關閉所有 Rive 物件後釋放其參照，整個 GL 環境與槽位貼圖一併銷毀，不再常駐跨輪累積。
 * - 沒有 ThemedReactContext／LifecycleOwner 依賴：全程只用 Service Context、Choreographer 與 TextureView。
 * - 所有 Rive 呼叫都在主執行緒進行（與 RN 版相同）；View 不轉送觸控給 Rive（觸控由 OverlayTouchController 處理）。
 */
@OptIn(RiveImplementationApi::class)
@SuppressLint("ViewConstructor")
class OverlayRiveView(context: Context) : FrameLayout(context) {
  companion object {
    private const val TAG = "OverlayRiveView"
    const val STATE_MACHINE_NAME = "CatMainSM"
    /** 基本槽數（assetId 1..17，必備）。 */
    const val SLOT_COUNT = 17
    /** 姿勢槽數（assetId 18..24，選配；有則 7 槽齊全）。 */
    const val POSE_SLOT_COUNT = 7

    /**
     * 專用姿勢槽 uniqueName（`<名稱>-<assetId>`）；須與 TS cat-compositor `slotUniqueName(POSE_SLOT_NAMES)` 完全一致（PIT-015）。
     */
    val POSE_UNIQUE_NAMES: List<String> = listOf(
      "slot_pose_sleep_curl-18",
      "slot_pose_jump_leap-19",
      "slot_pose_belly_roll-20",
      "slot_pose_loaf-21",
      "slot_pose_play-22",
      "slot_pose_side_sleep-23",
      "slot_pose_stretch-24",
    )

    /** 槽位數是否合法：17（僅基本槽）或 24（含全部姿勢槽）。 */
    fun isValidSlotCount(n: Int): Boolean = n == SLOT_COUNT || n == SLOT_COUNT + POSE_SLOT_COUNT

    /** 姿勢槽 uniqueName 在 [names] 中須全無或全有；部分缺漏回傳缺少的名稱（否則空清單）。 */
    fun missingPoseNames(names: Collection<String>): List<String> {
      val present = POSE_UNIQUE_NAMES.filter { names.contains(it) }
      return if (present.isEmpty() || present.size == POSE_UNIQUE_NAMES.size) emptyList() else POSE_UNIQUE_NAMES.filter { !names.contains(it) }
    }

    /** 本 View 對 CommandQueue 釋放參照時的來源標籤（僅供 Rive log 追蹤）。 */
    private const val WORKER_OWNER = "Shinuan/OverlayRiveView"
  }

  /** 本 View 專屬 CommandQueue（#340：不再是程序級單例）；建立時參照數 1，由 [releaseWorker] 釋放。 */
  private var riveWorker: CommandQueue? = null
  /** [load] 執行中（含 ImageAsset.fromBytes、RiveFile.fromSource 的 suspend 期間）；此時 [release] 延後釋放 worker，由 load 收尾。 */
  private var loading = false
  private var workerReleased = false
  private var riveFile: RiveFile? = null
  private var artboard: Artboard? = null
  private var artboardHandle: ArtboardHandle? = null
  private var stateMachineHandle: StateMachineHandle? = null
  private var riveSurface: RiveSurface? = null
  private var boundInstance: ViewModelInstance? = null
  private val registeredAssets = mutableListOf<Pair<String, ImageAsset>>()

  private var surfaceTexture: SurfaceTexture? = null
  /**
   * 已交給 Rive（包成 SurfaceTextureSurface）的 SurfaceTexture。Rive 關閉 RiveSurface 時會連同
   * Surface 與 SurfaceTexture 一起 release；未交出的則由本 View 在 onSurfaceTextureDestroyed 自行 release。
   */
  private var surfaceTextureHandedToRive: SurfaceTexture? = null
  private var surfaceWidth = 0
  private var surfaceHeight = 0

  private var framePacer = RiveFramePacer(RiveFrameRate.Unbounded)
  private var frameScheduled = false
  private var lastFrameTimeNs = 0L
  private var needsRedraw = true
  private var renderPaused = false
  private var disposed = false
  /** 最近一次畫面回呼執行的 uptime（毫秒），供看門狗判斷畫面迴圈是否停滯。 */
  // 初值取建立時刻：首幀尚未回呼時不會被看門狗誤判為已停滯很久（QA R1 Non-blocking 2）
  @Volatile private var lastRenderUptimeMs = android.os.SystemClock.uptimeMillis()

  private val textureView = TextureView(context).apply {
    isOpaque = false // 透明背景，貓咪以外的區域透出桌面
    surfaceTextureListener = object : TextureView.SurfaceTextureListener {
      override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
        this@OverlayRiveView.surfaceTexture = st
        surfaceWidth = w
        surfaceHeight = h
        ensureSurface()
        needsRedraw = true
        postFrame()
      }

      override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
        runCatching { riveSurface?.close() }
        riveSurface = null
        this@OverlayRiveView.surfaceTexture = null
        // 回傳 false 表示由我們負責釋放 SurfaceTexture（Android 規定）。#340：
        // 已交給 Rive 者由 RiveSurface 關閉流程在 GL 執行緒用完後 release（避免與繪製競態）；
        // 從未交給 Rive 者（例如 load 失敗前畫面就已建立）在此自行 release，不再遺留。
        if (surfaceTextureHandedToRive === st) {
          surfaceTextureHandedToRive = null
        } else {
          runCatching { st.release() }.onFailure { Log.w(TAG, "SurfaceTexture.release 失敗：${it.message}") }
        }
        return false
      }

      override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) {
        surfaceWidth = w
        surfaceHeight = h
        riveSurface?.let { s -> runCatching { s.resize(w, h) } }
        needsRedraw = true
        postFrame()
      }

      override fun onSurfaceTextureUpdated(st: SurfaceTexture) {}
    }
  }

  init {
    addView(textureView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  private fun ensureSurface() {
    val w = riveWorker ?: return
    val st = surfaceTexture ?: return
    if (disposed) return
    if (riveSurface == null && surfaceWidth > 0 && surfaceHeight > 0) {
      riveSurface = w.createRiveSurface(SurfaceTextureSurface(st, surfaceWidth, surfaceHeight))
      surfaceTextureHandedToRive = st
    }
  }

  /**
   * 載入 .riv、註冊 17／24 槽圖片（key＝uniqueName，例 `slot_head-1`）並綁定 CatMainVM。
   * 必須在主執行緒呼叫（suspend 點為 ImageAsset.fromBytes 與 RiveFile.fromSource，期間可能被 [release]）。任何失敗皆丟出例外，由 Service 中止放養。
   */
  suspend fun load(rivBytes: ByteArray, slotImages: Map<String, ByteArray>) {
    if (!isValidSlotCount(slotImages.size)) {
      throw IllegalStateException("槽位數量必須為 $SLOT_COUNT 或 ${SLOT_COUNT + POSE_SLOT_COUNT}，實際 ${slotImages.size}")
    }
    val poseMissing = missingPoseNames(slotImages.keys)
    if (poseMissing.isNotEmpty()) throw IllegalStateException("姿勢槽不齊全，缺少：${poseMissing.joinToString()}")
    if (disposed) throw IllegalStateException("OverlayRiveView 已釋放，不可再 load")
    if (riveWorker != null) throw IllegalStateException("OverlayRiveView.load 只能呼叫一次")
    val w = CommandQueue(RenderBackend.OpenGL)
    riveWorker = w
    loading = true
    try {
      loadInto(w, rivBytes, slotImages)
    } finally {
      loading = false
      // load 期間若已 release（例如 Service 停止），由此補釋放 worker；正常完成則保留到 release()。
      if (disposed) releaseWorker()
    }
  }

  private suspend fun loadInto(w: CommandQueue, rivBytes: ByteArray, slotImages: Map<String, ByteArray>) {
    var registered = 0
    for ((uniqueName, bytes) in slotImages) {
      w.unregisterImage(uniqueName)
      when (val r = ImageAsset.fromBytes(w, bytes)) {
        is app.rive.Result.Success -> {
          // 解碼期間若已 release，registeredAssets 已清空，這張圖須在此關閉，否則其參照會讓 worker 無法銷毀。
          if (disposed) {
            runCatching { r.value.close() }
            return
          }
          r.value.register(uniqueName)
          registeredAssets.add(uniqueName to r.value)
          registered++
        }
        else -> Log.e(TAG, "槽位圖片解碼失敗：$uniqueName")
      }
    }
    Log.i(TAG, "已註冊槽位 $registered / ${slotImages.size}（預期 $SLOT_COUNT 或 ${SLOT_COUNT + POSE_SLOT_COUNT}）")
    if (registered != slotImages.size) throw IllegalStateException("槽位註冊數不符：$registered / ${slotImages.size}")

    val file = when (val r = RiveFile.fromSource(RiveFileSource.Bytes(rivBytes), w)) {
      is app.rive.Result.Success -> r.value
      is app.rive.Result.Error -> throw IllegalStateException("載入 .riv 失敗：${r.throwable.message}", r.throwable)
      else -> throw IllegalStateException("載入 .riv 失敗：未知結果")
    }
    if (disposed) {
      runCatching { file.close() }
      return
    }
    riveFile = file

    val art = Artboard.fromFile(file)
    artboard = art
    artboardHandle = art.artboardHandle
    stateMachineHandle =
      runCatching { w.createStateMachineByName(art.artboardHandle, STATE_MACHINE_NAME) }
        .getOrElse { w.createDefaultStateMachine(art.artboardHandle) }

    // CatMainVM：artboard 預設 ViewModel 的預設 instance（與 RN BindData.Auto 相同路徑）
    val vmi = ViewModelInstance.fromFile(file, ViewModelSource.DefaultForArtboard(art).defaultInstance())
    boundInstance = vmi
    w.bindViewModelInstance(stateMachineHandle!!, vmi.instanceHandle)

    ensureSurface()
    needsRedraw = true
    postFrame()
  }

  /** 對 CatMainVM 寫入 Number 屬性（僅畫面，不寫存檔）。 */
  fun setNumber(name: String, value: Float) {
    val vmi = boundInstance ?: return
    runCatching { vmi.setNumber(name, value) }.onFailure { Log.w(TAG, "setNumber($name) 失敗：${it.message}") }
    needsRedraw = true
    postFrame()
  }

  /** 對 CatMainVM 寫入 Boolean 屬性（例 isSleeping；僅畫面，不寫存檔）。PIT-015：須 needsRedraw＋postFrame。 */
  fun setBoolean(name: String, value: Boolean) {
    val vmi = boundInstance ?: return
    runCatching { vmi.setBoolean(name, value) }.onFailure { Log.w(TAG, "setBoolean($name) 失敗：${it.message}") }
    needsRedraw = true
    postFrame()
  }

  /** 觸發 CatMainVM Trigger 屬性（例 blinkTrigger）。 */
  fun fireTrigger(name: String) {
    val vmi = boundInstance ?: return
    runCatching { vmi.fireTrigger(name) }.onFailure { Log.w(TAG, "fireTrigger($name) 失敗：${it.message}") }
    needsRedraw = true
    postFrame()
  }

  fun setFrameRateCap(fps: Float?) {
    framePacer = RiveFramePacer(if (fps != null && fps > 0f) RiveFrameRate.Capped(fps) else RiveFrameRate.Unbounded)
    if (frameScheduled) {
      Choreographer.getInstance().removeFrameCallback(renderCallback)
      frameScheduled = false
    }
    resetTimebase()
    postFrame()
  }

  fun pauseRendering() {
    renderPaused = true
    cancelFrame()
  }

  fun resumeRendering() {
    renderPaused = false
    lastRenderUptimeMs = android.os.SystemClock.uptimeMillis()
    needsRedraw = true
    postFrame()
  }

  private val renderCallback = object : Choreographer.FrameCallback {
    override fun doFrame(frameTimeNanos: Long) {
      frameScheduled = false
      lastRenderUptimeMs = android.os.SystemClock.uptimeMillis()
      if (disposed || renderPaused || !isAttachedToWindow) {
        resetTimebase()
        return
      }
      // 任何例外都不得讓畫面迴圈中斷（同一幀其他 FrameCallback 也會被連帶丟棄）：一律在 finally 續排下一幀
      try {
        renderOnce(frameTimeNanos)
      } catch (t: Throwable) {
        Log.e(TAG, "Render loop error", t)
      } finally {
        postFrame() // 貓咪持續播放待機動畫，故每幀持續排程
      }
    }
  }

  private fun renderOnce(frameTimeNanos: Long) {
    if (!framePacer.tryScheduleFrame(frameTimeNanos)) return
    val w = riveWorker
    val art = artboardHandle
    val sm = stateMachineHandle
    val rs = riveSurface
    if (w != null && art != null && sm != null && rs != null) {
      val delta: Duration =
        if (lastFrameTimeNs == 0L) Duration.ZERO else (frameTimeNanos - lastFrameTimeNs).nanoseconds
      lastFrameTimeNs = frameTimeNanos
      w.advanceStateMachine(sm, delta)
      w.draw(art, sm, rs, Fit.Contain())
      needsRedraw = false
    }
  }

  /** 看門狗用：強制取消並重排畫面迴圈（不改變暫停狀態以外的任何東西）。 */
  fun kickRendering() {
    if (disposed) return
    cancelFrame()
    lastRenderUptimeMs = android.os.SystemClock.uptimeMillis()
    needsRedraw = true
    postFrame()
  }

  /**
   * 看門狗用：畫面迴圈應在運作（未銷毀、未暫停、已附加視窗）時，距上次畫面回呼的毫秒數；
   * 不應運作時回傳 0（不視為停滯）。
   */
  fun renderStalledMs(nowUptimeMs: Long): Long =
    if (disposed || renderPaused || !isAttachedToWindow) 0L else nowUptimeMs - lastRenderUptimeMs

  private fun postFrame() {
    if (disposed || renderPaused || frameScheduled || !isAttachedToWindow) return
    frameScheduled = true
    val delayMs = framePacer.delayBeforeNextFrame(System.nanoTime()).inWholeMilliseconds
    Choreographer.getInstance().postFrameCallbackDelayed(renderCallback, delayMs)
  }

  private fun resetTimebase() {
    lastFrameTimeNs = 0L
    framePacer.reset()
  }

  private fun cancelFrame() {
    if (frameScheduled) {
      Choreographer.getInstance().removeFrameCallback(renderCallback)
      frameScheduled = false
    }
    resetTimebase()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    needsRedraw = true
    postFrame()
  }

  override fun onDetachedFromWindow() {
    cancelFrame()
    super.onDetachedFromWindow()
  }

  override fun onVisibilityAggregated(isVisible: Boolean) {
    super.onVisibilityAggregated(isVisible)
    if (isVisible) {
      needsRedraw = true
      postFrame()
    } else {
      cancelFrame()
    }
  }

  /**
   * 釋放順序：停幀 → VMI → StateMachine → Artboard → Surface → RiveFile → 註冊圖片 → CommandQueue（#340）。
   * 可重複呼叫。須在主執行緒呼叫（CommandQueue.release 不可在其命令執行緒呼叫）。
   */
  fun release() {
    if (disposed) return
    disposed = true
    cancelFrame()
    val w = riveWorker
    runCatching { boundInstance?.close() }
    boundInstance = null
    stateMachineHandle?.let { sm -> if (w != null) runCatching { w.deleteStateMachine(sm) } }
    stateMachineHandle = null
    runCatching { artboard?.close() }
    artboard = null
    artboardHandle = null
    runCatching { riveSurface?.close() }
    riveSurface = null
    runCatching { riveFile?.close() }
    riveFile = null
    for ((name, asset) in registeredAssets) {
      runCatching { asset.unregister(name) }
      runCatching { asset.close() }
    }
    registeredAssets.clear()
    // load 仍在 suspend 中時不可先放掉 worker（ImageAsset.fromBytes／RiveFile.fromSource 仍在使用），改由 load 的 finally 釋放。
    if (!loading) releaseWorker()
    Log.i(TAG, "release 完成")
  }

  /**
   * 釋放本 View 對 CommandQueue 的建立參照（只做一次）。RiveFile／ImageAsset 各自持有的參照在其 close 時
   * 釋放；全部歸零後 Rive 關閉命令執行緒與 GL 環境，槽位貼圖隨之銷毀。
   */
  private fun releaseWorker() {
    if (workerReleased) return
    val w = riveWorker ?: return
    workerReleased = true
    riveWorker = null
    runCatching { w.release(WORKER_OWNER, "OverlayRiveView.release") }
      .onFailure { Log.w(TAG, "CommandQueue.release 失敗：${it.message}") }
  }
}
