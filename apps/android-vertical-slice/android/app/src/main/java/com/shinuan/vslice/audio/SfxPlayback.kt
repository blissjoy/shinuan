package com.shinuan.vslice.audio

/** 道具音效：先載入記憶體，同時只播一個（聲音單 D-HL-23）；不碰 Android API。所有呼叫須在同一條執行緒。 */
class SfxPlayback(private val pool: Pool, private val log: (String) -> Unit = {}) {
  /** 識別碼 0 代表失敗；載入結果由 [onLoaded] 告知。 */
  interface Pool {
    fun load(file: String): Int
    fun play(sampleId: Int, volume: Float): Int
    fun stop(streamId: Int)
  }

  private class Pending(val sampleId: Int, val volume: Float, val done: (String?) -> Unit)

  private val samples = HashMap<String, Int>()
  private val loaded = HashSet<Int>()
  private var pending: Pending? = null
  private var stream = 0

  fun preload(file: String) {
    try {
      sampleOf(file)
    } catch (e: Exception) {
      log("無法載入 $file：${e.message}")
    }
  }

  /** 還在載入時，載入完成就播；開始播、被停止或被下一個取代時 `done(null)`，失敗時帶原因。 */
  fun play(file: String, volume: Float, done: (String?) -> Unit) {
    stop()
    val sampleId = try {
      sampleOf(file)
    } catch (e: Exception) {
      done("無法載入 $file：${e.message}")
      return
    }
    val request = Pending(sampleId, volume.coerceIn(0f, 1f), done)
    if (sampleId in loaded) start(request) else pending = request
  }

  fun stop() {
    pending?.done?.invoke(null)
    pending = null
    if (stream != 0) pool.stop(stream)
    stream = 0
  }

  fun onLoaded(sampleId: Int, ok: Boolean) {
    // 失敗的不留著，下次播放時重新載入。
    if (ok) loaded.add(sampleId) else samples.values.remove(sampleId)
    val request = pending?.takeIf { it.sampleId == sampleId }
    if (request == null) {
      if (!ok) log("音效解碼失敗")
      return
    }
    pending = null
    if (ok) start(request) else request.done("音效解碼失敗")
  }

  private fun sampleOf(file: String): Int = samples[file] ?: run {
    val id = pool.load(file)
    check(id != 0) { "SoundPool 拒絕載入" }
    samples[file] = id
    id
  }

  private fun start(request: Pending) {
    stream = pool.play(request.sampleId, request.volume)
    request.done(if (stream == 0) "SoundPool 無法播放" else null)
  }
}
