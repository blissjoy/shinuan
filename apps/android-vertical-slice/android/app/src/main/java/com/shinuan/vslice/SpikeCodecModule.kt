package com.shinuan.vslice

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.zip.CRC32
import java.util.zip.Deflater

/**
 * #190 第一段 spike：原生 PNG 解碼與「編碼＋直接寫槽位檔」量測（程式碼不合併）。
 * 只回傳雜湊與計時，不回傳像素。不含任何合成邏輯。
 */
class SpikeCodecModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = NAME

  /**
   * 解碼 APK 打包 PNG（與 readDrawableBase64 同一資源來源）。
   * - inPremultiplied=false：不預乘 alpha；inScaled=false：不做密度縮放；inPreferredConfig=ARGB_8888。
   * - 色彩空間：不設定 inPreferredColorSpace（設了會要求轉換到指定空間）；無內嵌 ICC 的 PNG 視為 sRGB，
   *   像素值不被轉換。（有內嵌 wide-gamut profile 時，Android 只把 ColorSpace 附在 Bitmap 上，不改像素值；
   *   實際是否一致由 JS 端逐張雜湊比對證明。）
   * - 回傳兩種取像素路徑的雜湊：getPixels（ARGB int）→RGBA 位元組（題目要求的轉換），
   *   以及 copyPixelsToBuffer（ARGB_8888 記憶體順序本身即 R,G,B,A，免轉換）。
   */
  @ReactMethod
  fun decodeAsset(resName: String, promise: Promise) {
    try {
      if (!RES_NAME.matches(resName)) return promise.reject("E_SPIKE", "不合法的資源名：$resName")
      val ctx = reactApplicationContext
      var id = ctx.resources.getIdentifier(resName, "drawable", ctx.packageName)
      if (id == 0) id = ctx.resources.getIdentifier(resName, "raw", ctx.packageName)
      if (id == 0) return promise.reject("E_SPIKE", "找不到 drawable／raw 資源：$resName")

      val tRead0 = System.nanoTime()
      val png = ctx.resources.openRawResource(id).use { it.readBytes() }
      val readNs = System.nanoTime() - tRead0

      val opts = BitmapFactory.Options().apply {
        inPremultiplied = false
        inScaled = false
        inPreferredConfig = Bitmap.Config.ARGB_8888
        inMutable = false
      }
      val tDec0 = System.nanoTime()
      val bmp = BitmapFactory.decodeByteArray(png, 0, png.size, opts)
        ?: return promise.reject("E_SPIKE", "BitmapFactory 解碼失敗：$resName")
      val decodeNs = System.nanoTime() - tDec0

      val w = bmp.width
      val h = bmp.height
      val n = w * h

      // 路徑 A：getPixels（ARGB int）→ RGBA 位元組
      val tConv0 = System.nanoTime()
      val ints = IntArray(n)
      bmp.getPixels(ints, 0, w, 0, 0, w, h)
      val rgba = ByteArray(n * 4)
      var o = 0
      for (i in 0 until n) {
        val p = ints[i]
        rgba[o] = (p shr 16).toByte()
        rgba[o + 1] = (p shr 8).toByte()
        rgba[o + 2] = p.toByte()
        rgba[o + 3] = (p ushr 24).toByte()
        o += 4
      }
      val convertNs = System.nanoTime() - tConv0

      // 路徑 B：copyPixelsToBuffer（記憶體順序即 RGBA）
      val tCopy0 = System.nanoTime()
      val buf = ByteBuffer.allocate(bmp.byteCount)
      bmp.copyPixelsToBuffer(buf)
      val copyNs = System.nanoTime() - tCopy0

      val shaA = sha256Hex(rgba, 0, rgba.size)
      val shaB = sha256Hex(buf.array(), 0, n * 4)
      val premul = bmp.isPremultiplied
      bmp.recycle()

      val m = Arguments.createMap()
      m.putString("name", resName)
      m.putInt("width", w)
      m.putInt("height", h)
      m.putDouble("readNs", readNs.toDouble())
      m.putDouble("decodeNs", decodeNs.toDouble())
      m.putDouble("convertNs", convertNs.toDouble())
      m.putDouble("copyNs", copyNs.toDouble())
      m.putString("sha256", shaA)
      m.putString("sha256Copy", shaB)
      m.putBoolean("premultiplied", premul)
      m.putInt("pngBytes", png.size)
      promise.resolve(m)
    } catch (e: Throwable) {
      promise.reject("E_SPIKE", "decodeAsset 失敗：${e.message}", e)
    }
  }

  /**
   * 產生可重現測試 RGBA 並以 method（"bitmap"｜"manual"）編碼後寫入 cacheDir/rive-slots/spike-<method>-<i>.png。
   * 連續做 count 槽；每槽回報編碼／寫檔耗時、檔案大小、輸入 RGBA 的 SHA-256（雜湊與產生測資不計入耗時）。
   */
  @ReactMethod
  fun encodeSlots(method: String, count: Int, level: Int, promise: Promise) {
    try {
      if (method != "bitmap" && method != "manual") return promise.reject("E_SPIKE", "未知 method：$method")
      if (count < 1 || count > 64) return promise.reject("E_SPIKE", "count 超出範圍：$count")
      val dir = File(reactApplicationContext.cacheDir, "rive-slots")
      dir.mkdirs()
      val slots = Arguments.createArray()
      var totalNs = 0L
      for (i in 0 until count) {
        val rgba = makeTestRgba(SIZE, SIZE, SEED_BASE + i)
        val sha = sha256Hex(rgba, 0, rgba.size)
        val fileName = "spike-$method-$i.png"
        val f = File(dir, fileName)
        val t0 = System.nanoTime()
        val encodeNs: Long
        val writeNs: Long
        if (method == "bitmap") {
          val bmp = Bitmap.createBitmap(SIZE, SIZE, Bitmap.Config.ARGB_8888)
          bmp.setPremultiplied(false)
          bmp.copyPixelsFromBuffer(ByteBuffer.wrap(rgba))
          val bos = ByteArrayOutputStream(1 shl 22)
          bmp.compress(Bitmap.CompressFormat.PNG, 100, bos)
          bmp.recycle()
          val bytes = bos.toByteArray()
          encodeNs = System.nanoTime() - t0
          val tw = System.nanoTime()
          f.writeBytes(bytes)
          writeNs = System.nanoTime() - tw
        } else {
          val bytes = manualPng(rgba, SIZE, SIZE, level)
          encodeNs = System.nanoTime() - t0
          val tw = System.nanoTime()
          BufferedOutputStream(FileOutputStream(f)).use { it.write(bytes) }
          writeNs = System.nanoTime() - tw
        }
        totalNs += encodeNs + writeNs
        val s = Arguments.createMap()
        s.putInt("index", i)
        s.putString("file", fileName)
        s.putDouble("encodeNs", encodeNs.toDouble())
        s.putDouble("writeNs", writeNs.toDouble())
        s.putDouble("fileBytes", f.length().toDouble())
        s.putString("inputSha256", sha)
        slots.pushMap(s)
      }
      val r = Arguments.createMap()
      r.putString("method", method)
      r.putDouble("totalNs", totalNs.toDouble())
      r.putArray("slots", slots)
      promise.resolve(r)
    } catch (e: Throwable) {
      promise.reject("E_SPIKE", "encodeSlots 失敗：${e.message}", e)
    }
  }

  /** 僅在雜湊不一致時由 JS 呼叫：把 JS 解出的 RGBA（base64）與原生解碼結果逐像素比對，回傳不一致數與前 10 座標。 */
  @ReactMethod
  fun diffDecoded(resName: String, jsRgbaBase64: String, promise: Promise) {
    try {
      if (!RES_NAME.matches(resName)) return promise.reject("E_SPIKE", "不合法的資源名：$resName")
      val ctx = reactApplicationContext
      var id = ctx.resources.getIdentifier(resName, "drawable", ctx.packageName)
      if (id == 0) id = ctx.resources.getIdentifier(resName, "raw", ctx.packageName)
      if (id == 0) return promise.reject("E_SPIKE", "找不到資源：$resName")
      val png = ctx.resources.openRawResource(id).use { it.readBytes() }
      val opts = BitmapFactory.Options().apply {
        inPremultiplied = false
        inScaled = false
        inPreferredConfig = Bitmap.Config.ARGB_8888
      }
      val bmp = BitmapFactory.decodeByteArray(png, 0, png.size, opts)
        ?: return promise.reject("E_SPIKE", "解碼失敗：$resName")
      val buf = ByteBuffer.allocate(bmp.byteCount)
      bmp.copyPixelsToBuffer(buf)
      promise.resolve(diffResult(buf.array(), android.util.Base64.decode(jsRgbaBase64, android.util.Base64.DEFAULT), bmp.width))
      bmp.recycle()
    } catch (e: Throwable) {
      promise.reject("E_SPIKE", "diffDecoded 失敗：${e.message}", e)
    }
  }

  /** 僅在雜湊不一致時由 JS 呼叫：與第 index 槽的原生測資逐像素比對。 */
  @ReactMethod
  fun diffEncodeInput(index: Int, jsRgbaBase64: String, promise: Promise) {
    try {
      val a = makeTestRgba(SIZE, SIZE, SEED_BASE + index)
      promise.resolve(diffResult(a, android.util.Base64.decode(jsRgbaBase64, android.util.Base64.DEFAULT), SIZE))
    } catch (e: Throwable) {
      promise.reject("E_SPIKE", "diffEncodeInput 失敗：${e.message}", e)
    }
  }

  private fun diffResult(a: ByteArray, b: ByteArray, width: Int): com.facebook.react.bridge.WritableMap {
    val m = Arguments.createMap()
    if (a.size != b.size) {
      m.putString("error", "長度不同 native=${a.size} js=${b.size}")
      return m
    }
    var count = 0
    val first = Arguments.createArray()
    for (p in 0 until a.size / 4) {
      val o = p * 4
      if (a[o] != b[o] || a[o + 1] != b[o + 1] || a[o + 2] != b[o + 2] || a[o + 3] != b[o + 3]) {
        if (count < 10) first.pushString("${p % width},${p / width}")
        count++
      }
    }
    m.putInt("mismatchCount", count)
    m.putArray("first10", first)
    return m
  }

  /** 讀回 spike- 前綴檔（base64，供 JS 以 decodePng 讀回比對；release 裝置無法 adb pull 快取檔）。 */
  @ReactMethod
  fun readSpikeFileBase64(fileName: String, promise: Promise) {
    try {
      if (!SPIKE_NAME.matches(fileName)) return promise.reject("E_SPIKE", "不合法的檔名：$fileName")
      val f = File(File(reactApplicationContext.cacheDir, "rive-slots"), fileName)
      promise.resolve(android.util.Base64.encodeToString(f.readBytes(), android.util.Base64.NO_WRAP))
    } catch (e: Throwable) {
      promise.reject("E_SPIKE", "readSpikeFileBase64 失敗：${e.message}", e)
    }
  }

  /** 清除 spike- 前綴檔（不碰正式槽位檔）。 */
  @ReactMethod
  fun clearSpikeFiles(promise: Promise) {
    try {
      val d = File(reactApplicationContext.cacheDir, "rive-slots")
      val n = d.listFiles { _, name -> name.startsWith("spike-") }?.count { it.delete() } ?: 0
      promise.resolve(n)
    } catch (e: Throwable) {
      promise.reject("E_SPIKE", "clearSpikeFiles 失敗：${e.message}", e)
    }
  }

  companion object {
    const val NAME = "ShinuanSpikeCodec"
    private val RES_NAME = Regex("^[a-z0-9_]+$")
    private val SPIKE_NAME = Regex("^spike-[A-Za-z0-9_-]+\\.png$")
    private const val SIZE = 1024
    private const val SEED_BASE = 20260101

    fun sha256Hex(b: ByteArray, off: Int, len: Int): String {
      val md = MessageDigest.getInstance("SHA-256")
      md.update(b, off, len)
      val d = md.digest()
      val sb = StringBuilder(64)
      for (x in d) sb.append(String.format("%02x", x))
      return sb.toString()
    }

    /** xorshift32 固定種子；含大量 alpha=0（RGB 各不同）、低 alpha、半透明與不透明像素（以 16 像素為一段）。 */
    fun makeTestRgba(w: Int, h: Int, seed: Int): ByteArray {
      var s = if (seed == 0) 1 else seed
      fun next(): Int {
        s = s xor (s shl 13)
        s = s xor (s ushr 17)
        s = s xor (s shl 5)
        return s
      }
      val out = ByteArray(w * h * 4)
      var o = 0
      var cat = 0
      for (i in 0 until w * h) {
        if (i % 16 == 0) cat = (next() ushr 8) % 10
        val r = next()
        val a = when {
          cat < 4 -> 0 // 40% alpha=0，RGB 隨機
          cat < 7 -> 1 + ((r ushr 24) and 0x0F) // 30% alpha 1..16
          cat < 9 -> 17 + ((r ushr 24) % 200) // 20% 中間
          else -> 255
        }
        out[o] = r.toByte()
        out[o + 1] = (r ushr 8).toByte()
        out[o + 2] = (r ushr 16).toByte()
        out[o + 3] = a.toByte()
        o += 4
      }
      return out
    }

    private val CRC_CHUNK = CRC32()

    private fun writeChunk(out: ByteArrayOutputStream, type: String, data: ByteArray, len: Int) {
      val head = ByteBuffer.allocate(4).putInt(len).array()
      out.write(head)
      val t = type.toByteArray(Charsets.US_ASCII)
      out.write(t)
      out.write(data, 0, len)
      CRC_CHUNK.reset()
      CRC_CHUNK.update(t)
      CRC_CHUNK.update(data, 0, len)
      out.write(ByteBuffer.allocate(4).putInt(CRC_CHUNK.value.toInt()).array())
    }

    /** 自寫 PNG：color type 6、8-bit、filter 0、非預乘 RGBA；IDAT 為單一 zlib 串流。 */
    fun manualPng(rgba: ByteArray, w: Int, h: Int, level: Int): ByteArray {
      val stride = w * 4
      val raw = ByteArray((stride + 1) * h)
      for (y in 0 until h) {
        raw[y * (stride + 1)] = 0
        System.arraycopy(rgba, y * stride, raw, y * (stride + 1) + 1, stride)
      }
      val def = Deflater(level)
      def.setInput(raw)
      def.finish()
      val comp = ByteArrayOutputStream(1 shl 22)
      val tmp = ByteArray(1 shl 16)
      while (!def.finished()) {
        val n = def.deflate(tmp)
        comp.write(tmp, 0, n)
      }
      def.end()
      val out = ByteArrayOutputStream(comp.size() + 128)
      out.write(byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A))
      val ihdr = ByteBuffer.allocate(13).putInt(w).putInt(h).put(8).put(6).put(0).put(0).put(0).array()
      writeChunk(out, "IHDR", ihdr, 13)
      val idat = comp.toByteArray()
      writeChunk(out, "IDAT", idat, idat.size)
      writeChunk(out, "IEND", ByteArray(0), 0)
      return out.toByteArray()
    }
  }
}

class SpikeCodecPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == SpikeCodecModule.NAME) SpikeCodecModule(reactContext) else null

  override fun getReactModuleInfoProvider(): ReactModuleInfoProvider = ReactModuleInfoProvider {
    mapOf(
      SpikeCodecModule.NAME to
        ReactModuleInfo(SpikeCodecModule.NAME, SpikeCodecModule::class.java.name, false, false, false, false),
    )
  }
}
