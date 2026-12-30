package com.shinuan.vslice.audio

import com.shinuan.vslice.audio.BgmPlayback.FocusChange
import org.junit.Assert.assertEquals
import org.junit.Test

/** 背景音樂的播放順序與音訊焦點（D-HL-23）。開發自測不等於獨立 QA 驗收。 */
class BgmPlaybackTest {
  private val log = mutableListOf<String>()
  private val decks = mutableListOf<FakeDeck>()
  private val results = mutableListOf<String?>()
  private var grant = true
  private var missingFile = false
  private var others = false
  private var sfx = false
  private val checks = ArrayDeque<() -> Unit>()

  private inner class FakeDeck(val file: String) : BgmPlayback.Deck {
    lateinit var ready: () -> Unit
    lateinit var error: (String) -> Unit
    var level = -1f

    override fun prepare(onReady: () -> Unit, onError: (String) -> Unit) {
      ready = onReady
      error = onError
      log += "prepare $file"
    }

    override fun start() { log += "start $file" }
    override fun pause() { log += "pause $file" }
    override fun setVolume(volume: Float) { level = volume }
    override fun release() { log += "release $file" }
  }

  private val bgm = BgmPlayback(
    newDeck = { file ->
      if (missingFile) throw java.io.FileNotFoundException(file)
      FakeDeck(file).also { decks += it }
    },
    focus = object : BgmPlayback.Focus {
      override fun request(): Boolean {
        log += "request"
        return grant
      }

      override fun abandon() { log += "abandon" }
      override fun othersPlaying() = others
      override fun ownSfxPlaying() = sfx
    },
    onInterrupted = { log += "interrupted $it" },
    onYield = { log += "yield $it" },
    later = { checks += it },
  )

  private fun play(file: String) = bgm.play(file) { results += it }

  /** 執行目前排定的檢查 `times` 輪。 */
  private fun check(times: Int = 1) = repeat(times) {
    val due = checks.toList()
    checks.clear()
    due.forEach { it() }
  }

  private fun playing(file: String = "day") {
    play(file)
    decks.last().ready()
    log.clear()
    results.clear()
  }

  @Test
  fun `準備好才要焦點並開始播，音量沿用先前設定`() {
    bgm.setVolume(0.2f)
    play("day")
    assertEquals(listOf("prepare day"), log)
    assertEquals(emptyList<String?>(), results)
    decks[0].ready()
    assertEquals(listOf("prepare day", "request", "start day"), log)
    assertEquals(listOf<String?>(null), results)
    assertEquals(0.2f, decks[0].level)
  }

  @Test
  fun `暫停釋放焦點，同一首接著播不重新載入`() {
    playing()
    bgm.pause()
    bgm.pause()
    play("day")
    assertEquals(listOf("pause day", "abandon", "request", "start day"), log)
    assertEquals(1, decks.size)
  }

  @Test
  fun `換曲先釋放舊曲，焦點不中斷，音量帶到新曲`() {
    playing()
    bgm.setVolume(0f)
    play("night")
    decks[1].ready()
    assertEquals(listOf("release day", "prepare night", "start night"), log)
    assertEquals(0f, decks[1].level)
  }

  @Test
  fun `準備途中暫停就不播，舊曲晚到的回呼也不理會`() {
    play("day")
    bgm.pause()
    decks[0].ready()
    assertEquals(listOf("prepare day"), log)
    assertEquals(listOf<String?>(null), results)
    play("night")
    decks[0].ready()
    decks[0].error("晚到")
    assertEquals(listOf("prepare day", "release day", "prepare night"), log)
    assertEquals(listOf<String?>(null), results)
  }

  @Test
  fun `找不到檔案、解碼失敗、拿不到焦點都回報失敗，之後可再試`() {
    missingFile = true
    play("day")
    missingFile = false
    play("day")
    decks[0].error("壞檔")
    grant = false
    play("day")
    decks[1].ready()
    assertEquals(listOf("無法載入 day：day", "壞檔", "拿不到音訊焦點"), results)
    grant = true
    play("day")
    assertEquals("start day", log.last())
    assertEquals(2, decks.size)
  }

  @Test
  fun `播放中出錯會釋放曲子與焦點，下次重新載入`() {
    playing()
    decks[0].error("媒體服務重啟")
    assertEquals(listOf("release day", "abandon"), log)
    play("day")
    assertEquals(2, decks.size)
  }

  @Test
  fun `短暫失去焦點：先暫停並通知，共用層再呼叫暫停也不放棄焦點，歸還時通知`() {
    playing()
    bgm.onFocusChange(FocusChange.LOST_TRANSIENT)
    bgm.pause()
    assertEquals(listOf("pause day", "interrupted true"), log)
    bgm.onFocusChange(FocusChange.GAINED)
    assertEquals(listOf("abandon", "interrupted false"), log.drop(2))
    play("day")
    assertEquals(listOf("request", "start day"), log.drop(4))
  }

  @Test
  fun `等待歸還時回前景再播被拒，歸還時仍會通知`() {
    playing()
    bgm.onFocusChange(FocusChange.LOST_TRANSIENT)
    grant = false
    play("day")
    assertEquals(listOf<String?>("拿不到音訊焦點"), results)
    bgm.onFocusChange(FocusChange.GAINED)
    assertEquals("interrupted false", log.last())
  }

  @Test
  fun `別的 App 開始播：暫停、放棄焦點並讓位，不當作中斷`() {
    playing()
    bgm.onFocusChange(FocusChange.LOST)
    bgm.onFocusChange(FocusChange.LOST)
    bgm.onFocusChange(FocusChange.GAINED)
    assertEquals(listOf("abandon", "pause day", "yield true"), log)
  }

  @Test
  fun `別人正在播就不要焦點；連續安靜三次才接回，換歌的空檔不算`() {
    others = true
    play("day")
    decks[0].ready()
    bgm.pause()
    assertEquals(listOf("prepare day", "yield true"), log)
    assertEquals(listOf<String?>(null), results)
    others = false
    check(2)
    others = true
    check()
    others = false
    check(2)
    assertEquals(2, log.size)
    check()
    assertEquals("yield false", log.last())
    assertEquals(0, checks.size)
    play("day")
    assertEquals(listOf("request", "start day"), log.takeLast(2))
  }

  @Test
  fun `被不出聲的 App 取走焦點就不搶回；聽到它播過、停止後才接回`() {
    playing()
    bgm.onFocusChange(FocusChange.LOST)
    check(10)
    assertEquals("yield true", log.last())
    others = true
    check()
    others = false
    check(3)
    assertEquals("yield false", log.last())
  }

  @Test
  fun `自己的音效還在響時不當成別人在播：晚點再看，沒有別人就開始`() {
    others = true
    sfx = true
    play("day")
    decks[0].ready()
    play("day")
    assertEquals(listOf("prepare day"), log)
    assertEquals(1, checks.size)
    others = false
    sfx = false
    check()
    assertEquals(listOf("prepare day", "request", "start day"), log)
  }

  @Test
  fun `音效結束後仍有聲音才是別的 App，這時才讓位`() {
    others = true
    sfx = true
    play("day")
    decks[0].ready()
    sfx = false
    check()
    assertEquals(listOf("prepare day", "yield true"), log)
  }

  @Test
  fun `等音效結束時被暫停或離開前景，之後不播`() {
    others = true
    sfx = true
    play("day")
    decks[0].ready()
    bgm.pause()
    others = false
    sfx = false
    check()
    assertEquals(listOf("prepare day"), log)
  }

  @Test
  fun `讓位中響起自己的音效，不打斷對方已停的判斷`() {
    others = true
    play("day")
    decks[0].ready()
    others = false
    check(2)
    others = true
    sfx = true
    check()
    others = false
    sfx = false
    log.clear()
    check()
    assertEquals(listOf("yield false"), log)
  }

  @Test
  fun `讓位時離開前景就停止檢查，回前景重新確認`() {
    others = true
    play("day")
    decks[0].ready()
    bgm.setHostActive(false)
    check()
    assertEquals(0, checks.size)
    bgm.setHostActive(true)
    play("day")
    assertEquals(listOf("prepare day", "yield true", "yield true"), log)
    assertEquals(1, checks.size)
  }

  @Test
  fun `短暫失去後變成永久失去：先讓位再解除中斷，配樂不會搶播`() {
    playing()
    bgm.onFocusChange(FocusChange.LOST_TRANSIENT)
    bgm.onFocusChange(FocusChange.LOST)
    assertEquals(listOf("yield true", "interrupted false"), log.takeLast(2))
  }

  @Test
  fun `沒在播時的焦點變化不理會`() {
    playing()
    bgm.pause()
    log.clear()
    FocusChange.entries.forEach(bgm::onFocusChange)
    assertEquals(emptyList<String>(), log)
  }

  @Test
  fun `離開前景立即暫停；離開後才送達的播放留到回前景，期間被暫停就取消`() {
    playing()
    bgm.setHostActive(false)
    play("day")
    assertEquals(listOf("pause day", "abandon"), log)
    bgm.setHostActive(true)
    assertEquals(listOf("request", "start day"), log.drop(2))
    bgm.setHostActive(false)
    play("day")
    bgm.pause()
    log.clear()
    bgm.setHostActive(true)
    assertEquals(emptyList<String>(), log)
  }

  @Test
  fun `結束時釋放曲子與等待中的焦點`() {
    playing()
    bgm.onFocusChange(FocusChange.LOST_TRANSIENT)
    log.clear()
    bgm.release()
    assertEquals(listOf("release day", "abandon"), log)
  }
}
