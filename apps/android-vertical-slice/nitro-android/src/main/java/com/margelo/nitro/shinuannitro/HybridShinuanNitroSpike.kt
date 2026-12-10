package com.margelo.nitro.shinuannitro

import com.margelo.nitro.core.ArrayBuffer
import com.margelo.nitro.core.Promise

private const val BUF_BYTES = 1024 * 1024 * 4
private const val CHECK_STRIDE = 4096

/**
 * #190 spike（方法 N）：Nitro HybridObject 實作。資料公式與 TS 端 spike-nitro 量測共用：
 * getBuffer：bytes[i] = (i*31 + index*7 + (i ushr 8)) and 0xFF
 * sendBuffer：每 4096 位元組取 1 個位元組加總 + 最後一個位元組 + slot
 */
class HybridShinuanNitroSpike : HybridShinuanNitroSpikeSpec() {
  private fun make(index: Int): ArrayBuffer {
    val ab = ArrayBuffer.allocate(BUF_BYTES) // direct ByteBuffer
    val bb = ab.getBuffer(false)
    val base = index * 7
    for (i in 0 until BUF_BYTES) {
      bb.put(i, (i * 31 + base + (i ushr 8)).toByte())
    }
    return ab
  }

  private fun sum(buf: ArrayBuffer, slot: Int): Double {
    val bb = buf.getBuffer(false)
    val size = buf.size
    var s = 0L
    var i = 0
    while (i < size) {
      s += (bb.get(i).toInt() and 0xFF)
      i += CHECK_STRIDE
    }
    if (size > 0) s += (bb.get(size - 1).toInt() and 0xFF)
    return (s + slot).toDouble()
  }

  override fun getBuffer(index: Double): ArrayBuffer = make(index.toInt())

  override fun getBufferAsync(index: Double): Promise<ArrayBuffer> {
    val idx = index.toInt()
    return Promise.async { make(idx) }
  }

  override fun sendBuffer(slot: Double, buf: ArrayBuffer): Double = sum(buf, slot.toInt())

  override fun sendBufferAsync(slot: Double, buf: ArrayBuffer): Promise<Double> {
    // JS 傳入的 buffer 為 non-owning（只能在 JS 執行緒存取）；換執行緒前必須 asOwning()（複製 1 次 4 MiB）。
    val owned = buf.asOwning()
    val s = slot.toInt()
    return Promise.async { sum(owned, s) }
  }

  override fun describe(): String = "ShinuanNitroSpike|bytes=$BUF_BYTES|stride=$CHECK_STRIDE"
}
