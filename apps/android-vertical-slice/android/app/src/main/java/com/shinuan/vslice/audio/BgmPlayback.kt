package com.shinuan.vslice.audio

/**
 * 背景音樂的播放順序與音訊焦點（聲音單 D-HL-23、Issue #418 §3）；不碰 Android API，可在 JVM 測試。
 * 播哪首、何時暫停與淡入淡出由共用層（`packages/pet-session/src/audio.ts`）決定。所有呼叫須在同一條執行緒。
 */
class BgmPlayback(
  private val newDeck: (file: String) -> Deck,
  private val focus: Focus,
  /** 失去（true）或取回（false）音訊焦點。 */
  private val onInterrupted: (Boolean) -> Unit,
  /** 別的 App 正在播音樂，配樂讓位（true）；對方停了可以播（false）。音效不受影響（D-HL-25）。 */
  private val onYield: (Boolean) -> Unit,
  /** `CHECK_MS` 後在同一條執行緒執行。 */
  private val later: (() -> Unit) -> Unit,
  private val log: (String) -> Unit = {},
) {
  /** 一首循環播放的曲子。 */
  interface Deck {
    fun prepare(onReady: () -> Unit, onError: (String) -> Unit)
    fun start()
    fun pause()
    fun setVolume(volume: Float)
    fun release()
  }

  interface Focus {
    fun request(): Boolean
    fun abandon()
    /** 有聲音在播。系統不分是哪個 App，[ownSfxPlaying] 為真時不可據此判斷是別人。 */
    fun othersPlaying(): Boolean
    /** 自己的音效可能還在響。 */
    fun ownSfxPlaying(): Boolean
  }

  enum class FocusChange { LOST, LOST_TRANSIENT, GAINED }

  private var deck: Deck? = null
  private var file: String? = null
  private var ready = false
  private var started = false
  private var wanted = false
  private var volume = 1f
  private var hostActive = true
  private var done: ((String?) -> Unit)? = null

  private var focusHeld = false
  /** 短暫失去焦點、等系統歸還；這時不可放棄焦點，否則收不到歸還通知。 */
  private var focusWaiting = false

  /** 正在讓位的那一輪；null 為沒有讓位。換一輪後，先前排定的檢查就作廢。 */
  private var watch: Watch? = null

  /** 已排定等自己的音效結束後再開始。 */
  private var startLater = false

  private class Watch(var heard: Boolean) {
    var quiet = 0
  }

  /** 同一首從暫停處接著播，否則換成這首從頭播。開始播、被暫停或被下一次呼叫取代時 `done(null)`，失敗時帶原因。 */
  fun play(nextFile: String, onDone: (String?) -> Unit) {
    finish(null)
    done = onDone
    wanted = true
    if (nextFile != file) {
      dropDeck()
      load(nextFile)
    }
    startIfReady()
  }

  fun setVolume(value: Float) {
    volume = value.coerceIn(0f, 1f)
    deck?.setVolume(volume)
  }

  fun pause() {
    halt()
    releaseFocus()
    finish(null)
  }

  /** App 離開前景時由原生直接暫停，不等 JS；離開後才送達的播放要求留到回前景再播。 */
  fun setHostActive(active: Boolean) {
    hostActive = active
    if (active) {
      startIfReady()
    } else {
      // 離開後不再檢查；回前景時共用層會重新要求播放。
      watch = null
      pause()
    }
  }

  fun onFocusChange(change: FocusChange) {
    when (change) {
      FocusChange.LOST_TRANSIENT -> {
        if (!focusHeld) return
        focusHeld = false
        focusWaiting = true
        interrupt()
      }
      FocusChange.LOST -> {
        if (!focusHeld && !focusWaiting) return
        val wasWaiting = focusWaiting
        focusHeld = false
        focusWaiting = false
        focus.abandon()
        // 對方可能還沒出聲，也可能是不出聲的 App（例如錄音）：聽到過它播放，才在它停止後接回來。
        yieldToOthers(heard = false)
        if (wasWaiting) onInterrupted(false)
      }
      FocusChange.GAINED -> {
        if (!focusWaiting) return
        focusWaiting = false
        // 先放掉，要不要接著播由共用層決定；真的播放時會再要一次。
        focus.abandon()
        onInterrupted(false)
      }
    }
  }

  fun release() {
    wanted = false
    watch = null
    dropDeck()
    if (focusHeld || focusWaiting) focus.abandon()
    focusHeld = false
    focusWaiting = false
    finish(null)
  }

  private fun load(nextFile: String) {
    try {
      val next = newDeck(nextFile)
      deck = next
      file = nextFile
      next.setVolume(volume)
      next.prepare(
        onReady = {
          if (deck === next) {
            ready = true
            startIfReady()
          }
        },
        onError = { if (deck === next) fail(it) },
      )
    } catch (e: Exception) {
      fail("無法載入 $nextFile：${e.message}")
    }
  }

  private fun startIfReady() {
    if (!wanted || !ready || !hostActive) return
    if (!started) {
      if (!focusHeld) {
        if (focus.othersPlaying()) {
          if (focus.ownSfxPlaying()) {
            startAfterSfx()
            return
          }
          yieldToOthers(heard = true)
          return
        }
        watch = null
        if (!focus.request()) {
          wanted = false
          finish("拿不到音訊焦點")
          return
        }
        focusHeld = true
        focusWaiting = false
      }
      try {
        deck?.start()
        started = true
      } catch (e: Exception) {
        fail("無法開始播放：${e.message}")
        return
      }
    }
    finish(null)
  }

  /** 分不出是自己的音效還是別的 App：晚一點再看，不當成讓位。 */
  private fun startAfterSfx() {
    finish(null)
    if (startLater) return
    startLater = true
    later {
      startLater = false
      startIfReady()
    }
  }

  private fun yieldToOthers(heard: Boolean) {
    halt()
    finish(null)
    val current = watch
    if (current == null) {
      watch = Watch(heard).also(::checkLater)
    } else if (heard) {
      current.heard = true
      current.quiet = 0
    }
    onYield(true)
  }

  private fun checkLater(mine: Watch): Unit = later {
    if (watch === mine) {
      if (focus.othersPlaying()) {
        if (!focus.ownSfxPlaying()) {
          mine.heard = true
          mine.quiet = 0
        }
      } else if (mine.heard) {
        mine.quiet++
      }
      // 連續安靜幾次才算停了，換歌的空檔不會被配樂搶走。
      if (mine.quiet >= QUIET_CHECKS) {
        watch = null
        onYield(false)
      } else {
        checkLater(mine)
      }
    }
  }

  private fun interrupt() {
    halt()
    finish(null)
    onInterrupted(true)
  }

  private fun halt() {
    wanted = false
    if (!started) return
    started = false
    try {
      deck?.pause()
    } catch (e: Exception) {
      log("暫停失敗，改為釋放：${e.message}")
      dropDeck()
    }
  }

  private fun fail(message: String) {
    wanted = false
    dropDeck()
    releaseFocus()
    if (done == null) log("配樂中斷：$message")
    finish(message)
  }

  private fun dropDeck() {
    deck?.release()
    deck = null
    file = null
    ready = false
    started = false
  }

  private fun releaseFocus() {
    if (!focusHeld) return
    focusHeld = false
    focus.abandon()
  }

  private fun finish(error: String?) {
    val callback = done ?: return
    done = null
    callback(error)
  }

  companion object {
    const val CHECK_MS = 2_000L
    const val QUIET_CHECKS = 3
  }
}
