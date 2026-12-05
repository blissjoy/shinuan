package com.shinuan.rivespike

import android.graphics.BitmapFactory
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.zip.CRC32
import java.util.zip.Inflater

/**
 * 階段 C「換圖失敗偵測」用的檔案檢查（只讀檔，不寫檔）。
 *
 * `@rive-app/react-native` 新 Runtime 對單一 referenced asset 的失敗（檔案不存在、解碼失敗、鍵值不符）
 * 只寫 Logcat，不會通知 JS。因此 App 在交給 Runtime 之前，先在背景執行緒做：
 *  - `checkPng`：PNG 簽章、逐 chunk 長度與 CRC-32、IHDR、（調色盤 PNG）PLTE、IDAT zlib 完整解壓長度
 *    （含交錯式 Adam7 逐 pass 推算，並要求 zlib 串流結束後沒有剩餘資料），最後以 BitmapFactory 實際解碼；
 *  - `sha256`：計算 `.riv` 的 SHA-256，確認與 uniqueName 對照表所依據的檔案一致。
 *
 * 所有 Promise 一律 resolve 或 reject：背景執行緒內以 `catch (Throwable)`（含 OutOfMemoryError）兜底，
 * 避免 JS 端永遠等待。
 */
class SpikeFileCheckModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val io = Executors.newSingleThreadExecutor()

  override fun getName() = "SpikeFileCheck"

  @ReactMethod
  fun sha256(path: String, promise: Promise) {
    io.execute {
      try {
        val md = MessageDigest.getInstance("SHA-256")
        File(path).inputStream().use { input ->
          val buf = ByteArray(64 * 1024)
          while (true) {
            val n = input.read(buf)
            if (n < 0) break
            md.update(buf, 0, n)
          }
        }
        promise.resolve(md.digest().joinToString("") { "%02x".format(it) })
      } catch (e: Throwable) {
        promise.reject("E_SHA256", e.message ?: e.toString(), e)
      }
    }
  }

  @ReactMethod
  fun checkPng(path: String, promise: Promise) {
    io.execute {
      try {
        val result = Arguments.createMap()
        val t0 = System.nanoTime()
        val file = File(path)
        if (!file.exists()) {
          result.putString("status", "missing")
          result.putString("reason", "檔案不存在：$path")
        } else {
          val reason = try {
            checkPngBytes(file.readBytes(), result) ?: decodeCheck(path, result)
          } catch (e: Throwable) {
            // 含 OutOfMemoryError：判為 error 並附原因，Promise 仍會 resolve
            "讀取或檢查失敗：${e.message ?: e}"
          }
          result.putString("status", if (reason == null) "ok" else "error")
          if (reason != null) result.putString("reason", reason)
        }
        result.putDouble("checkMs", (System.nanoTime() - t0) / 1e6)
        promise.resolve(result)
      } catch (e: Throwable) {
        // 連組結果／resolve 本身都失敗時，仍保證 Promise 完成
        promise.reject("E_CHECK_PNG", e.message ?: e.toString(), e)
      }
    }
  }

  /** 結構檢查；通過回傳 null，否則回傳原因。 */
  private fun checkPngBytes(b: ByteArray, out: com.facebook.react.bridge.WritableMap): String? {
    val sig = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
    if (b.size < 8 + 25 + 12) return "資料過短（${b.size} 位元組）"
    for (i in 0 until 8) if (b[i] != sig[i]) return "PNG 簽章不符"
    val bb = ByteBuffer.wrap(b)
    var pos = 8
    var index = 0
    var width = 0L
    var height = 0L
    var bitDepth = 0
    var colorType = 0
    var interlace = 0
    var sawIend = false
    var sawPlte = false
    var sawIdat = false
    val idat = java.io.ByteArrayOutputStream()
    while (pos < b.size) {
      if (sawIend) return "IEND 之後仍有多餘資料"
      if (pos + 12 > b.size) return "chunk #$index 被截斷"
      val len = bb.getInt(pos).toLong() and 0xffffffffL
      if (pos + 12 + len > b.size) return "chunk #$index 長度 $len 超出檔案"
      val type = String(b, pos + 4, 4, Charsets.US_ASCII)
      val crc = CRC32()
      crc.update(b, pos + 4, 4 + len.toInt())
      val expected = bb.getInt(pos + 8 + len.toInt()).toLong() and 0xffffffffL
      if (crc.value != expected) return "chunk $type（#$index）CRC 不符"
      val data = pos + 8
      if (index == 0) {
        if (type != "IHDR" || len != 13L) return "第一個 chunk 不是長度 13 的 IHDR"
        width = bb.getInt(data).toLong() and 0xffffffffL
        height = bb.getInt(data + 4).toLong() and 0xffffffffL
        bitDepth = b[data + 8].toInt() and 0xff
        colorType = b[data + 9].toInt() and 0xff
        interlace = b[data + 12].toInt() and 0xff
        if (width == 0L || height == 0L || width > 4096 || height > 4096) return "IHDR 寬高 ${width}x$height 不合法"
      } else if (type == "PLTE") {
        if (sawIdat) return "PLTE 出現在 IDAT 之後"
        if (len == 0L || len % 3L != 0L || len > 768L) return "PLTE 長度 $len 不合法"
        sawPlte = true
      } else if (type == "IDAT") {
        sawIdat = true
        idat.write(b, data, len.toInt())
      } else if (type == "IEND") {
        sawIend = true
      }
      pos += 12 + len.toInt()
      index++
    }
    if (!sawIend) return "缺少 IEND（檔案被截斷）"
    if (!sawIdat) return "缺少 IDAT"
    if (colorType == 3 && !sawPlte) return "調色盤 PNG（colorType 3）缺少 PLTE"
    out.putDouble("width", width.toDouble())
    out.putDouble("height", height.toDouble())
    if (interlace != 0 && interlace != 1) return "未知的交錯方式 $interlace"
    run {
      val channels = when (colorType) { 0 -> 1; 2 -> 3; 3 -> 1; 4 -> 2; 6 -> 4; else -> return "未知的色彩型別 $colorType" }
      val expectedLen = if (interlace == 0) {
        height * ((width * channels * bitDepth + 7) / 8 + 1)
      } else {
        // Adam7：逐 pass（xStart, yStart, xStep, yStep）累計每列「濾波位元組＋像素位元組」
        val passes = arrayOf(
          longArrayOf(0, 0, 8, 8), longArrayOf(4, 0, 8, 8), longArrayOf(0, 4, 4, 8), longArrayOf(2, 0, 4, 4),
          longArrayOf(0, 2, 2, 4), longArrayOf(1, 0, 2, 2), longArrayOf(0, 1, 1, 2),
        )
        var sum = 0L
        for (ps in passes) {
          val pw = if (width > ps[0]) (width - ps[0] + ps[2] - 1) / ps[2] else 0L
          val ph = if (height > ps[1]) (height - ps[1] + ps[3] - 1) / ps[3] else 0L
          if (pw > 0 && ph > 0) sum += ph * ((pw * channels * bitDepth + 7) / 8 + 1)
        }
        sum
      }
      val inflater = Inflater()
      try {
        inflater.setInput(idat.toByteArray())
        val buf = ByteArray(64 * 1024)
        var total = 0L
        while (!inflater.finished()) {
          val n = inflater.inflate(buf)
          if (n == 0 && (inflater.needsInput() || inflater.needsDictionary())) return "IDAT 解壓資料不完整"
          total += n
          if (total > expectedLen) return "IDAT 解壓長度超過 IHDR 推算值 $expectedLen"
        }
        if (total != expectedLen) return "IDAT 解壓長度 $total 與 IHDR 推算值 $expectedLen 不符"
        if (inflater.remaining > 0) return "zlib 串流結束後仍有 ${inflater.remaining} 位元組多餘資料"
      } catch (e: java.util.zip.DataFormatException) {
        return "IDAT zlib 解壓失敗：${e.message}"
      } finally {
        inflater.end()
      }
    }
    return null
  }

  /** 以系統解碼器實際解碼一次（與 Rive Android 使用的系統解碼路徑相同層級），立即釋放。 */
  private fun decodeCheck(path: String, out: com.facebook.react.bridge.WritableMap): String? {
    val bmp = BitmapFactory.decodeFile(path) ?: return "BitmapFactory 解碼失敗"
    out.putDouble("decodedWidth", bmp.width.toDouble())
    out.putDouble("decodedHeight", bmp.height.toDouble())
    bmp.recycle()
    return null
  }

  override fun invalidate() {
    io.shutdown()
    super.invalidate()
  }
}

class SpikeFileCheckPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(SpikeFileCheckModule(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
