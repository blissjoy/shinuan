package com.shinuan.vslice.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.SoundPool
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.SystemClock
import android.util.Log
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.facebook.react.modules.core.DeviceEventManagerModule

/**
 * 背景音樂、道具音效與貓叫的原生播放器（聲音單 D-HL-23）。JS 端見 `src/platform/audio-players.ts`。
 * 音檔由 Gradle 從 `assets/audio/` 收進 APK 的 `audio/`。播放與回呼都在專用執行緒，不佔用畫面執行緒。
 */
class AudioModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx), LifecycleEventListener {
  private val thread = HandlerThread("shinuan-audio").apply { start() }
  private val handler = Handler(thread.looper)

  private val bgm: BgmPlayback = BgmPlayback(
    { MediaDeck(ctx, it) },
    AndroidFocus(ctx, handler, { SystemClock.elapsedRealtime() < sfxUntil }, ::focusChanged),
    onInterrupted = { emit("lost", it) },
    onYield = { emit("otherMusic", it) },
    later = { handler.postDelayed(it, BgmPlayback.CHECK_MS) },
    log = ::warn,
  )
  /** 最近一次音效最晚響到何時（開機後毫秒）；SoundPool 不通知播完。 */
  private var sfxUntil = 0L
  /** 用到才建立；建立與載入都在專用執行緒。 */
  private var pool: SoundPool? = null
  private val sfx = SfxPlayback(object : SfxPlayback.Pool {
    override fun load(file: String): Int = ctx.assets.openFd(assetPath(file)).use { openPool().load(it, 1) }
    override fun play(sampleId: Int, volume: Float): Int {
      sfxUntil = SystemClock.elapsedRealtime() + SFX_MAX_MS
      return openPool().play(sampleId, volume, volume, 1, 0, 1f)
    }
    override fun stop(streamId: Int) = openPool().stop(streamId)
  }, ::warn)
  /** 桌面放養時沒有音訊焦點可以參考，改看通話狀態。 */
  private val calls = CallWatch(ctx) { post { sfx.stop() } }

  init {
    ctx.addLifecycleEventListener(this)
  }

  override fun getName(): String = NAME

  @ReactMethod
  fun playBgm(file: String, promise: Promise) = post { bgm.play(file, settle(promise)) }

  @ReactMethod
  fun setBgmVolume(volume: Double) = post { bgm.setVolume(volume.toFloat()) }

  @ReactMethod
  fun pauseBgm() = post { bgm.pause() }

  @ReactMethod
  fun preloadSfx(files: ReadableArray) {
    val names = (0 until files.size()).mapNotNull { files.getString(it) }
    post { names.forEach(sfx::preload) }
  }

  @ReactMethod
  fun playSfx(file: String, volume: Double, promise: Promise) = post {
    if (calls.isBusy()) promise.resolve(null) else sfx.play(file, volume.toFloat(), settle(promise))
  }

  @ReactMethod
  fun stopSfx() = post { sfx.stop() }

  override fun onHostResume() = post { bgm.setHostActive(true) }

  override fun onHostPause() = post { bgm.setHostActive(false) }

  override fun onHostDestroy() {}

  override fun invalidate() {
    ctx.removeLifecycleEventListener(this)
    calls.release()
    post {
      bgm.release()
      sfx.stop()
      pool?.release()
      pool = null
    }
    thread.quitSafely()
    super.invalidate()
  }

  private fun post(job: () -> Unit) {
    handler.post(job)
  }

  private fun focusChanged(change: BgmPlayback.FocusChange) {
    bgm.onFocusChange(change)
  }

  private fun openPool(): SoundPool = pool ?: SoundPool.Builder()
    .setMaxStreams(1)
    .setAudioAttributes(attributes(AudioAttributes.CONTENT_TYPE_SONIFICATION))
    .build()
    .also {
      it.setOnLoadCompleteListener { _, sampleId, status -> post { sfx.onLoaded(sampleId, status == 0) } }
      pool = it
    }

  private fun settle(promise: Promise): (String?) -> Unit = { error ->
    if (error == null) promise.resolve(null) else promise.reject("E_AUDIO", error)
  }

  private fun emit(key: String, value: Boolean) {
    try {
      if (!ctx.hasActiveReactInstance()) return
      val payload = Arguments.createMap().apply { putBoolean(key, value) }
      ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(EVENT_AUDIO_FOCUS, payload)
    } catch (e: Exception) {
      warn("音訊焦點通知失敗：${e.message}")
    }
  }

  private fun warn(message: String) {
    Log.w(TAG, message)
  }

  companion object {
    const val NAME = "ShinuanAudio"
    const val EVENT_AUDIO_FOCUS = "ShinuanAudioFocus"
    private const val TAG = "ShinuanAudio"
    /** 比最長的音效（倒水 1.7 秒）多留一點播出延遲。 */
    private const val SFX_MAX_MS = 2_500L
  }
}

private val SAFE_FILE = Regex("^[a-z0-9_]+\\.(ogg|wav)$")

private fun assetPath(file: String): String {
  require(SAFE_FILE.matches(file)) { "不合法的檔名" }
  return "audio/$file"
}

/** 走媒體音量，跟著系統的音量設定。 */
private fun attributes(contentType: Int): AudioAttributes =
  AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(contentType).build()

private class MediaDeck(context: Context, file: String) : BgmPlayback.Deck {
  private val player = MediaPlayer()

  init {
    try {
      player.setAudioAttributes(attributes(AudioAttributes.CONTENT_TYPE_MUSIC))
      context.assets.openFd(assetPath(file)).use { player.setDataSource(it) }
      player.isLooping = true
    } catch (e: Exception) {
      player.release()
      throw e
    }
  }

  override fun prepare(onReady: () -> Unit, onError: (String) -> Unit) {
    player.setOnPreparedListener { onReady() }
    player.setOnErrorListener { _, what, extra ->
      onError("MediaPlayer 錯誤 $what／$extra")
      true
    }
    player.prepareAsync()
  }

  override fun start() = player.start()

  override fun pause() = player.pause()

  override fun setVolume(volume: Float) = player.setVolume(volume, volume)

  override fun release() = player.release()
}

private class AndroidFocus(
  context: Context,
  private val handler: Handler,
  private val sfxPlaying: () -> Boolean,
  private val onChange: (BgmPlayback.FocusChange) -> Unit,
) : BgmPlayback.Focus {
  private val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val listener = AudioManager.OnAudioFocusChangeListener { change ->
    val mapped = when (change) {
      AudioManager.AUDIOFOCUS_GAIN -> BgmPlayback.FocusChange.GAINED
      AudioManager.AUDIOFOCUS_LOSS -> BgmPlayback.FocusChange.LOST
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT, AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> BgmPlayback.FocusChange.LOST_TRANSIENT
      else -> null
    }
    // 舊版系統在主執行緒回呼，統一轉回專用執行緒。
    if (mapped != null) handler.post { onChange(mapped) }
  }
  private val request: AudioFocusRequest? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
        .setAudioAttributes(attributes(AudioAttributes.CONTENT_TYPE_MUSIC))
        // 規則是失去焦點就暫停，不用系統的自動降音量。
        .setWillPauseWhenDucked(true)
        .setOnAudioFocusChangeListener(listener, handler)
        .build()
    } else {
      null
    }

  @Suppress("DEPRECATION")
  override fun request(): Boolean {
    val result = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && request != null) {
      manager.requestAudioFocus(request)
    } else {
      manager.requestAudioFocus(listener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
    }
    return result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
  }

  override fun othersPlaying(): Boolean = manager.isMusicActive

  override fun ownSfxPlaying(): Boolean = sfxPlaying()

  @Suppress("DEPRECATION")
  override fun abandon() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && request != null) {
      manager.abandonAudioFocusRequest(request)
    } else {
      manager.abandonAudioFocus(listener)
    }
  }
}

/** 來電響鈴或通話中不出音效；Android 12 起，開始響鈴時也停掉正在播的。 */
private class CallWatch(context: Context, onBusy: () -> Unit) {
  private val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val listener: Any? =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      AudioManager.OnModeChangedListener { mode -> if (mode != AudioManager.MODE_NORMAL) onBusy() }
        .also { manager.addOnModeChangedListener(context.mainExecutor, it) }
    } else {
      null
    }

  fun isBusy(): Boolean = manager.mode != AudioManager.MODE_NORMAL

  fun release() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && listener is AudioManager.OnModeChangedListener) {
      manager.removeOnModeChangedListener(listener)
    }
  }
}

class AudioPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == AudioModule.NAME) AudioModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      AudioModule.NAME to
        ReactModuleInfo(AudioModule.NAME, AudioModule::class.java.name, false, false, false, false),
    )
  }
}
