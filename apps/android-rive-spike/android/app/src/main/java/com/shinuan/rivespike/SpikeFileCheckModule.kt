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
 *  - `checkPng`：PNG 簽章、逐 chunk 長度與 CRC-32、IHDR、IDAT zlib 完整解壓長度，最後以 BitmapFactory 實際解碼；
 *  - `sha256`：計算 `.riv` 的 SHA-256，確認與 uniqueName 對照表所依據的檔案一致。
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
      } catch (e: Exception) {
        promise.reject("E_SHA256", e.message ?: e.toString(), e)
      }
    }
  }

  @ReactMethod
  fun checkPng(path: String, promise: Promise) {
    io.execute {
      val result = Arguments.createMap()
      val t0 = System.nanoTime()
      val file = File(path)
      if (!file.exists()) {
        result.putString("status", "missing")
        result.putString("reason", "檔案不存在：$path")
      } else {
        val reason = try {
          checkPngBytes(file.readBytes(), result) ?: decodeCheck(path, result)
        } catch (e: Exception) {
          "讀取或檢查失敗：${e.message ?: e}"
        }
        result.putString("status", if (reason == null) "ok" else "error")
        if (reason != null) result.putString("reason", reason)
      }
      result.putDouble("checkMs", (System.nanoTime() - t0) / 1e6)
      promise.resolve(result)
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
      } else if (type == "IDAT") {
        idat.write(b, data, len.toInt())
      } else if (type == "IEND") {
        sawIend = true
      }
      pos += 12 + len.toInt()
      index++
    }
    if (!sawIend) return "缺少 IEND（檔案被截斷）"
    out.putDouble("width", width.toDouble())
    out.putDouble("height", height.toDouble())
    if (interlace == 0) {
      val channels = when (colorType) { 0 -> 1; 2 -> 3; 3 -> 1; 4 -> 2; 6 -> 4; else -> return "未知的色彩型別 $colorType" }
      val rowBytes = (width * channels * bitDepth + 7) / 8
      val expectedLen = height * (rowBytes + 1)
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
