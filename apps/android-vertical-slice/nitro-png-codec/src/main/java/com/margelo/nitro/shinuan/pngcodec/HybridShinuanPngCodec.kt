package com.margelo.nitro.shinuan.pngcodec

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.facebook.proguard.annotations.DoNotStrip
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.ArrayBuffer
import com.margelo.nitro.core.Promise
import com.shinuan.pngcodec.compositor.CompositorConstants
import com.shinuan.pngcodec.compositor.CompositorErrorCodes
import com.shinuan.pngcodec.compositor.CompositorException
import com.shinuan.pngcodec.compositor.NativeCompositorEngine
import java.io.File
import java.io.FileOutputStream
import java.nio.ByteBuffer
import java.util.concurrent.Executors

/**
 * #190 / ADR-005：原生 PNG 解碼與編碼。
 * - 解碼：結果寫入原生持有的環形緩衝（R=2 × 4 MiB direct ByteBuffer），以 ArrayBuffer.wrap 零複製交給 JS；
 *   JS 端須在下一次 decode 之前同步消費（見 ADR §4）。
 * - 編碼：一次一張，寫入 `.part` 暫存檔、驗證尺寸後 rename，不留半成品。
 * - 所有工作在單一執行緒 `shinuan-png-codec`。錯誤一律 `Error("<CODE>: <reason>")`，不靜默回退。
 */
@DoNotStrip
class HybridShinuanPngCodec : HybridShinuanPngCodecSpec() {
  private val executor = Executors.newSingleThreadExecutor { r -> Thread(r, "shinuan-png-codec") }

  private val ring: Array<ByteBuffer> = arrayOf(
    ByteBuffer.allocateDirect(RING_BYTES),
    ByteBuffer.allocateDirect(RING_BYTES),
  )
  private var seqCounter = 0L

  private class CodecError(code: String, reason: String) :
    RuntimeException(("$code: $reason").take(MAX_ERR_LEN))

  private fun <T> submit(block: () -> T): Promise<T> {
    val p = Promise<T>()
    executor.execute {
      try {
        p.resolve(block())
      } catch (e: CodecError) {
        p.reject(e)
      } catch (e: OutOfMemoryError) {
        p.reject(CodecError("E_INTERNAL", "OutOfMemoryError"))
      } catch (e: Throwable) {
        p.reject(CodecError("E_INTERNAL", e.javaClass.simpleName + ": " + (e.message ?: "")))
      }
    }
    return p
  }

  private fun cacheDir(): File =
    (NitroModules.applicationContext ?: throw CodecError("E_INTERNAL", "no application context")).cacheDir

  private fun targetDir(target: CodecFileTarget): File {
    val name = if (target == CodecFileTarget.SLOT) "rive-slots" else "card-snapshots"
    val dir = File(cacheDir(), name)
    if (!dir.isDirectory && !dir.mkdirs() && !dir.isDirectory) {
      throw CodecError("E_FILE_WRITE", "mkdir failed")
    }
    return dir
  }

  private fun checkFileName(fileName: String) {
    if (!FILE_NAME_RE.matches(fileName)) throw CodecError("E_FILE_NAME", "bad file name")
  }

  private fun decodeStream(open: () -> java.io.InputStream?): DecodedRgba {
    val opts = BitmapFactory.Options().apply {
      inPremultiplied = false
      inScaled = false
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val bmp = open().use { s ->
      if (s == null) throw CodecError("E_PNG_DECODE", "no stream")
      BitmapFactory.decodeStream(s, null, opts)
    } ?: throw CodecError("E_PNG_DECODE", "decodeStream returned null")
    try {
      val w = bmp.width
      val h = bmp.height
      val bytes = w.toLong() * h.toLong() * 4L
      if (bmp.config != Bitmap.Config.ARGB_8888 || bytes > RING_BYTES) {
        throw CodecError("E_PNG_SIZE", "${w}x$h config=${bmp.config}")
      }
      val slot = (seqCounter % ring.size).toInt()
      val buf = ring[slot]
      buf.clear()
      bmp.copyPixelsToBuffer(buf) // ARGB_8888 非預乘：記憶體順序 R,G,B,A
      val view = buf.duplicate()
      view.position(0)
      view.limit(bytes.toInt())
      val ab = ArrayBuffer.wrap(view.slice())
      seqCounter += 1
      return DecodedRgba(w.toDouble(), h.toDouble(), ab, (seqCounter - 1).toDouble())
    } finally {
      bmp.recycle()
    }
  }

  override fun decodeResource(resName: String): Promise<DecodedRgba> = submit {
    if (!RES_NAME_RE.matches(resName)) throw CodecError("E_RES_NOT_FOUND", "bad name")
    val ctx = NitroModules.applicationContext ?: throw CodecError("E_INTERNAL", "no application context")
    val res = ctx.resources
    var id = res.getIdentifier(resName, "drawable", ctx.packageName)
    if (id == 0) id = res.getIdentifier(resName, "raw", ctx.packageName)
    if (id == 0) throw CodecError("E_RES_NOT_FOUND", resName)
    decodeStream { res.openRawResource(id) }
  }

  override fun decodeBytes(png: ArrayBuffer): Promise<DecodedRgba> {
    val owned = png.asOwning()
    return submit {
      val bytes = owned.toByteArray()
      decodeStream { java.io.ByteArrayInputStream(bytes) }
    }
  }

  override fun releaseDecodeBuffers(): Promise<Unit> = submit {
    for (b in ring) b.clear()
  }

  override fun encodePngToFile(
    rgba: ArrayBuffer,
    width: Double,
    height: Double,
    target: CodecFileTarget,
    fileName: String,
  ): Promise<String> {
    val owned = rgba.asOwning()
    return submit {
      checkFileName(fileName)
      val w = width.toInt()
      val h = height.toInt()
      if (w <= 0 || h <= 0 || w.toDouble() != width || h.toDouble() != height) {
        throw CodecError("E_PNG_SIZE", "bad dims")
      }
      val expected = w.toLong() * h.toLong() * 4L
      val src = owned.getBuffer(false).duplicate()
      src.position(0)
      if (src.remaining().toLong() != expected) {
        throw CodecError("E_PNG_SIZE", "len=${src.remaining()} expected=$expected")
      }
      val dir = targetDir(target)
      val part = File(dir, ".$fileName.part")
      val dest = File(dir, fileName)
      val bmp = try {
        Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      } catch (e: OutOfMemoryError) {
        throw CodecError("E_PNG_ENCODE", "OOM createBitmap")
      }
      try {
        bmp.setPremultiplied(false) // 必須先於填入像素
        bmp.copyPixelsFromBuffer(src)
        try {
          FileOutputStream(part).use { out ->
            if (!bmp.compress(Bitmap.CompressFormat.PNG, 100, out)) {
              throw CodecError("E_PNG_ENCODE", "compress false")
            }
            out.flush()
          }
        } catch (e: CodecError) {
          part.delete()
          throw e
        } catch (e: java.io.IOException) {
          part.delete()
          throw CodecError("E_FILE_WRITE", e.message ?: "io")
        }
      } finally {
        bmp.recycle()
      }
      // 驗證：尺寸讀回
      val chk = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      BitmapFactory.decodeFile(part.absolutePath, chk)
      if (chk.outWidth != w || chk.outHeight != h) {
        part.delete()
        throw CodecError("E_PNG_ENCODE", "verify ${chk.outWidth}x${chk.outHeight}")
      }
      if (dest.exists() && !dest.delete()) {
        part.delete()
        throw CodecError("E_FILE_WRITE", "replace failed")
      }
      if (!part.renameTo(dest)) {
        part.delete()
        throw CodecError("E_FILE_WRITE", "rename failed")
      }
      "file://" + dest.absolutePath
    }
  }

  override fun clearDir(target: CodecFileTarget): Promise<Unit> = submit {
    val dir = targetDir(target)
    dir.listFiles()?.forEach { f -> if (f.isFile) f.delete() }
    Unit
  }

  override fun removeFile(target: CodecFileTarget, fileName: String): Promise<Unit> = submit {
    checkFileName(fileName)
    val f = File(targetDir(target), fileName)
    if (f.exists() && !f.delete()) throw CodecError("E_FILE_WRITE", "delete failed")
    Unit
  }

  override fun readOwnFile(target: CodecFileTarget, fileName: String): Promise<ArrayBuffer> = submit {
    checkFileName(fileName)
    val f = File(targetDir(target), fileName)
    if (!f.isFile) throw CodecError("E_FILE_NOT_FOUND", fileName)
    if (f.length() > READ_MAX_BYTES) throw CodecError("E_READ_TOO_LARGE", "${f.length()}")
    ArrayBuffer.copy(f.readBytes())
  }

  // ---- SHINUAN-PERF-01：原生背景合成（核心見 com.shinuan.pngcodec.compositor） ----
  @Volatile
  private var engine: NativeCompositorEngine? = null
  private var faceLines: FaceLineFiles? = null // 與 engine 同時更換，讀寫皆須持有 engineLock
  private val engineLock = Any()

  private fun appContext(): android.content.Context =
    NitroModules.applicationContext ?: throw CompositorException(CompositorErrorCodes.INTERNAL, "no application context")

  private fun requireEngine(): NativeCompositorEngine =
    engine ?: throw CompositorException(CompositorErrorCodes.INTERNAL, "configureComposeMasters 尚未呼叫")

  /** 於呼叫執行緒以外的背景執行 [block]，成功 resolve、失敗以 `<CODE>: <reason>` reject。 */
  private fun <T> failFast(block: () -> Promise<T>): Promise<T> =
    try {
      block()
    } catch (e: Throwable) {
      Promise.rejected(ComposeBridge.toError(e))
    }

  override fun configureComposeMasters(layerFiles: Array<String>, sources: Array<String>): Promise<Unit> = failFast {
    val ctx = appContext()
    val p = Promise<Unit>()
    executor.execute {
      try {
        val next = ComposeBridge.buildEngine(ctx, layerFiles, sources)
        val nextLines = ComposeBridge.faceLines(ctx, layerFiles, sources)
        val old = synchronized(engineLock) {
          engine.also {
            engine = next
            faceLines = nextLines
          }
        }
        old?.close()
        p.resolve(Unit)
      } catch (e: Throwable) {
        p.reject(ComposeBridge.toError(e))
      }
    }
    p
  }

  override fun composeCard(groupId: String, cacheKey: String, appearance: ComposeAppearance): Promise<ComposeCardResult> =
    failFast {
      val eng = requireEngine()
      val ctx = appContext()
      val p = Promise<ComposeCardResult>()
      eng.submitCard(groupId, cacheKey, ComposeBridge.toCore(appearance)).whenComplete { r, t ->
        try {
          if (t != null) throw t
          val uri = ComposeBridge.writePngAtomic(
            r.image,
            ComposeBridge.dir(ctx, "card-snapshots"),
            ComposeBridge.cardFileName(cacheKey),
          )
          p.resolve(ComposeCardResult(r.cacheKey, uri, ComposeBridge.warningStrings(r.warnings)))
        } catch (e: Throwable) {
          p.reject(ComposeBridge.toError(e))
        }
      }
      p
    }

  override fun composeStageSlots(
    groupId: String,
    cacheKey: String,
    appearance: ComposeAppearance,
    side: ComposeSideOptions?,
  ): Promise<ComposeStageResult> =
    failFast {
      val (eng, lines) = synchronized(engineLock) { requireEngine() to faceLines!! }
      lines.requireSources()
      val ctx = appContext()
      val p = Promise<ComposeStageResult>()
      val dir = ComposeBridge.dir(ctx, "rive-slots")
      val written = ArrayList<File>()
      val core = ComposeBridge.toCore(appearance)
      // 側面未啟用時為 null：不檢查參數、不解碼，輸出與檔名都和只有正面時相同
      val sidePool = ComposeBridge.sidePool(side) { sources -> AndroidMasterDecoder(ctx, sources)::decode }
      val fileKey = ComposeBridge.stageFileKey(cacheKey, sidePool?.resolution)
      // 母片池含 7 組姿勢與 3 組理毛母片（傳入素材路徑）→ 27 槽；全缺 → 17 槽；部分缺漏由 hasPoseMasters 拋 ASSET_MISSING
      val includePose = eng.hasPoseMasters()
      val expected = if (includePose) CompositorConstants.POSED_STAGE_SLOT_NAMES.size else CompositorConstants.SLOT_NAMES.size
      val output = StageOutput(expected, sidePool != null)
      eng.submitStageSlots(
        groupId,
        cacheKey,
        core,
        includePoseSlots = includePose,
        includeSideSlots = sidePool != null,
        sideAssets = sidePool,
      ) { slot, img ->
        val name = ComposeBridge.slotFileName(fileKey, slot)
        output.add(slot, ComposeBridge.writePngAtomic(img, dir, name))
        written.add(File(dir, name))
      }.whenComplete { r, t ->
        try {
          if (t != null) throw t
          lines.writeAll(dir, fileKey, core) { slot, file ->
            written.add(file)
            output.add(slot, "file://" + file.absolutePath)
          }
          p.resolve(output.toResult(r.cacheKey, ComposeBridge.warningStrings(r.warnings)))
        } catch (e: Throwable) {
          for (f in written) f.delete() // 取消／失敗不留半套槽位
          p.reject(ComposeBridge.toError(e))
        }
      }
      p
    }

  override fun cancelGroup(groupId: String): Promise<Unit> = failFast {
    engine?.cancelGroup(groupId)
    Promise.resolved(Unit)
  }

  override fun prewarmCompose(resolution: Double): Promise<Unit> = failFast {
    val eng = requireEngine()
    val res = resolution.toInt()
    val p = Promise<Unit>()
    executor.execute {
      try {
        eng.prewarm(res)
        p.resolve(Unit)
      } catch (e: Throwable) {
        p.reject(ComposeBridge.toError(e))
      }
    }
    p
  }

  companion object {
    private const val RING_BYTES = 4 * 1024 * 1024
    private const val READ_MAX_BYTES = 8L * 1024 * 1024
    private const val MAX_ERR_LEN = 160
    private val RES_NAME_RE = Regex("^[a-z0-9_]+$")
    private val FILE_NAME_RE = Regex("^[A-Za-z0-9_-]+\\.png$")
  }
}
