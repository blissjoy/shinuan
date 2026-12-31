package com.shinuan.vslice.audio

import org.junit.Assert.assertEquals
import org.junit.Test

/** 道具音效的載入與播放（D-HL-23）。開發自測不等於獨立 QA 驗收。 */
class SfxPlaybackTest {
  private val log = mutableListOf<String>()
  private val results = mutableListOf<String?>()
  private var nextSample = 1
  private var nextStream = 100
  private var streamsAvailable = true

  private val sfx = SfxPlayback(object : SfxPlayback.Pool {
    override fun load(file: String): Int {
      if (file == "missing") throw java.io.FileNotFoundException(file)
      log += "load $file"
      return nextSample++
    }

    override fun play(sampleId: Int, volume: Float): Int {
      log += "play $sampleId $volume"
      return if (streamsAvailable) nextStream++ else 0
    }

    override fun stop(streamId: Int) { log += "stop $streamId" }
  })

  private fun play(file: String) = sfx.play(file, 0.4f) { results += it }

  @Test
  fun `先載入過的直接播，下一個音效先停掉上一個`() {
    sfx.preload("water")
    sfx.preload("ball")
    sfx.onLoaded(1, true)
    sfx.onLoaded(2, true)
    log.clear()
    play("water")
    play("ball")
    sfx.stop()
    sfx.stop()
    assertEquals(listOf("play 1 0.4", "stop 100", "play 2 0.4", "stop 101"), log)
    assertEquals(listOf<String?>(null, null), results)
  }

  @Test
  fun `載入中先等，載好才播；等待時被停止或取代就不播`() {
    play("water")
    assertEquals(emptyList<String?>(), results)
    sfx.onLoaded(1, true)
    assertEquals(listOf("load water", "play 1 0.4"), log)
    play("ball")
    sfx.stop()
    sfx.onLoaded(2, true)
    play("wand")
    play("water")
    sfx.onLoaded(3, true)
    assertEquals(listOf("stop 100", "load ball", "load wand", "play 1 0.4"), log.drop(2))
    assertEquals(4, results.size)
  }

  @Test
  fun `找不到檔案、解碼失敗、無法播放都回報失敗，解碼失敗下次重新載入`() {
    sfx.preload("missing")
    play("missing")
    play("water")
    sfx.onLoaded(1, false)
    play("water")
    streamsAvailable = false
    sfx.onLoaded(2, true)
    assertEquals(listOf("無法載入 missing：missing", "音效解碼失敗", "SoundPool 無法播放"), results)
    assertEquals(listOf("load water", "load water", "play 2 0.4"), log)
  }
}
