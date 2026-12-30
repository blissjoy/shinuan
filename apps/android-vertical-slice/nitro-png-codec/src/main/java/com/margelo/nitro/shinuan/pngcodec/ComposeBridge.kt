package com.margelo.nitro.shinuan.pngcodec

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.shinuan.pngcodec.compositor.BodyLevel
import com.shinuan.pngcodec.compositor.CatAppearance
import com.shinuan.pngcodec.compositor.CompositorConstants
import com.shinuan.pngcodec.compositor.CompositorErrorCodes
import com.shinuan.pngcodec.compositor.CompositorException
import com.shinuan.pngcodec.compositor.CompositorWarning
import com.shinuan.pngcodec.compositor.DecodingMasterSource
import com.shinuan.pngcodec.compositor.FeatureColor
import com.shinuan.pngcodec.compositor.NativeCompositorEngine
import com.shinuan.pngcodec.compositor.RgbaImage
import com.shinuan.pngcodec.compositor.SideAssetPool
import com.shinuan.pngcodec.compositor.SideAssets
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.security.MessageDigest

/**
 * SHINUAN-PERF-01：Nitro 型別 ↔ 純 JVM 合成核心之橋接。
 * - 母片由 [AndroidMasterDecoder] 以 BitmapFactory 解碼（APK 資源名／Metro http／file://）。
 * - 輸出以 `.part` 暫存檔寫入後 rename（原子）。檔名由 cacheKey 的 SHA-256 衍生，符合 `^[A-Za-z0-9_-]+\.png$`。
 */
internal object ComposeBridge {
  fun toCore(a: ComposeAppearance): CatAppearance = CatAppearance(
    head = a.head,
    ears = a.ears,
    eyes = a.eyes,
    body = a.body,
    tail = a.tail,
    coatPattern = a.coatPattern,
    pupilColor = a.pupilColor,
    primaryHex = a.primaryHex,
    secondaryHex = a.secondaryHex,
    lightnessDelta = a.lightnessDelta ?: 0.0,
    saturationDelta = a.saturationDelta ?: 0.0,
    coatLength = a.coatLength,
    noseColor = a.noseColor?.let { FeatureColor(it.id, it.hex, it.secondaryHex) },
    pawPadColor = a.pawPadColor?.let { FeatureColor(it.id, it.hex, it.secondaryHex) },
    bodyLevel = BodyLevel.normalize(a.bodyLevel),
  )

  fun warningStrings(w: List<CompositorWarning>): Array<String> =
    w.map { "${it.code}:${it.field}" }.toTypedArray()

  fun keyHash(cacheKey: String): String {
    val d = MessageDigest.getInstance("SHA-256").digest(cacheKey.toByteArray(Charsets.UTF_8))
    return d.take(16).joinToString("") { "%02x".format(it) }
  }

  fun cardFileName(cacheKey: String) = "card_${keyHash(cacheKey)}.png"

  fun slotFileName(cacheKey: String, slot: String) = "slot_${keyHash(cacheKey)}_$slot.png"

  /** 轉為 Nitro 拒絕用錯誤：訊息格式 `<CODE>: <reason>`（ADR-005 §3.2）。 */
  fun toError(t: Throwable): Throwable {
    val cause = if (t is java.util.concurrent.CompletionException && t.cause != null) t.cause!! else t
    return when (cause) {
      is CompositorException -> RuntimeException("${cause.code}: ${cause.message ?: ""}".take(MAX_ERR_LEN))
      is OutOfMemoryError -> RuntimeException("${CompositorErrorCodes.INTERNAL}: OutOfMemoryError")
      else -> RuntimeException(
        "${CompositorErrorCodes.INTERNAL}: ${cause.javaClass.simpleName}: ${cause.message ?: ""}".take(MAX_ERR_LEN),
      )
    }
  }

  fun dir(ctx: Context, name: String): File {
    val d = File(ctx.cacheDir, name)
    if (!d.isDirectory && !d.mkdirs() && !d.isDirectory) {
      throw CompositorException(CompositorErrorCodes.INTERNAL, "mkdir failed: $name")
    }
    return d
  }

  /** RGBA（不預乘）→ PNG；寫入 `.part` 後 rename，回傳 `file://` 絕對路徑。 */
  fun writePngAtomic(img: RgbaImage, dir: File, fileName: String): String =
    writeAtomic(dir, fileName) { out -> encodePng(img, out) }

  private fun encodePng(img: RgbaImage, out: OutputStream) {
    val bmp = try {
      Bitmap.createBitmap(img.width, img.height, Bitmap.Config.ARGB_8888)
    } catch (e: OutOfMemoryError) {
      throw CompositorException(CompositorErrorCodes.INTERNAL, "OOM createBitmap")
    }
    try {
      bmp.setPremultiplied(false)
      bmp.copyPixelsFromBuffer(ByteBuffer.wrap(img.data))
      if (!bmp.compress(Bitmap.CompressFormat.PNG, 100, out)) {
        throw CompositorException(CompositorErrorCodes.INTERNAL, "png compress false")
      }
    } finally {
      bmp.recycle()
    }
  }

  /** 以 [write] 寫入 `.part` 後 rename，回傳 `file://` 絕對路徑；失敗不留暫存檔。 */
  fun writeAtomic(dir: File, fileName: String, write: (OutputStream) -> Unit): String {
    val part = File(dir, ".$fileName.part")
    val dest = File(dir, fileName)
    try {
      FileOutputStream(part).use { out ->
        write(out)
        out.flush()
      }
    } catch (e: java.io.IOException) {
      part.delete()
      throw CompositorException(CompositorErrorCodes.INTERNAL, "file write: ${e.message ?: "io"}")
    } catch (e: CompositorException) {
      part.delete()
      throw e
    }
    if (dest.exists() && !dest.delete()) {
      part.delete()
      throw CompositorException(CompositorErrorCodes.INTERNAL, "replace failed")
    }
    if (!part.renameTo(dest)) {
      part.delete()
      throw CompositorException(CompositorErrorCodes.INTERNAL, "rename failed")
    }
    return "file://" + dest.absolutePath
  }

  fun buildEngine(ctx: Context, layerFiles: Array<String>, sources: Array<String>): NativeCompositorEngine {
    if (layerFiles.size != sources.size) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "layerFiles/sources 長度不一致")
    }
    val decoder = AndroidMasterDecoder(ctx, sourceByLayer(layerFiles, sources))
    val source = DecodingMasterSource(layerFiles.toList()) { layer -> decoder.decode(layer) }
    return NativeCompositorEngine(source)
  }

  /** 舞台用的 9 張嘴線與閉眼線；來源與母片同一份清單，是否齊全於舞台合成時檢查。 */
  fun faceLines(ctx: Context, layerFiles: Array<String>, sources: Array<String>): FaceLineFiles {
    val byLayer = sourceByLayer(layerFiles, sources)
    val decoder = AndroidMasterDecoder(ctx, byLayer)
    return FaceLineFiles(byLayer, decoder::open, decoder::decodeStream, ::encodePng)
  }

  private fun sourceByLayer(layerFiles: Array<String>, sources: Array<String>): Map<String, String> {
    val byLayer = HashMap<String, String>()
    for (i in layerFiles.indices) {
      val f = layerFiles[i]
      if (f.lowercase().endsWith(".png")) byLayer[f.substring(0, f.length - 4)] = sources[i]
    }
    return byLayer
  }

  /**
   * 建立這次合成專用的側面資產池；[side] 為 null 或未啟用時回傳 null，不檢查參數也不解碼。
   *
   * 325 張是否齊全已由 JS 檢查，這裡只收到這隻貓所需的檔案，因此資產池以完整清單建立，
   * 合成時若需要清單外的檔案則拋 ASSET_MISSING。
   *
   * @param decoderFor 以「圖層名稱 → 來源」取得解碼函式。
   */
  fun sidePool(
    side: ComposeSideOptions?,
    decoderFor: (sourceByLayer: Map<String, String>) -> (String) -> RgbaImage,
  ): SideAssetPool? {
    if (side == null || !side.enabled) return null
    if (side.layerFiles.size != side.sources.size) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "側面 layerFiles/sources 長度不一致")
    }
    val resolution = side.resolution.toInt()
    if (resolution.toDouble() != side.resolution) {
      throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "不支援之側面槽解析度 ${side.resolution}（僅 512／1024）")
    }
    val sourceByLayer = HashMap<String, String>()
    for (i in side.layerFiles.indices) {
      val file = side.layerFiles[i]
      val layer = file.removeSuffix(".png")
      if (layer == file || SideAssets.resolveLayerName(layer) != layer) {
        throw CompositorException(CompositorErrorCodes.INVALID_INPUT, "不在側面清單內的檔名：$file")
      }
      sourceByLayer[layer] = side.sources[i]
    }
    val decode = decoderFor(sourceByLayer)
    return SideAssetPool(SideAssets.LAYER_NAMES, resolution) { layer ->
      if (layer !in sourceByLayer) {
        throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "側面檔不在這次的清單內：$layer.png")
      }
      try {
        decode(layer)
      } catch (e: CompositorException) {
        if (e.cause !is FileNotFoundException) throw e
        throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "側面檔來源不存在：$layer.png", e)
      }
    }
  }

  /** 舞台輸出檔名用的識別：未啟用側面時就是 [cacheKey]；啟用時加上尺寸，不同設定不會寫到同一個檔。 */
  fun stageFileKey(cacheKey: String, sideResolution: Int?): String =
    if (sideResolution == null) cacheKey else "$cacheKey|side-$sideResolution"

  private const val MAX_ERR_LEN = 160
}

/**
 * 收集一次舞台合成寫出的檔案：正面後接 9 張嘴線與閉眼線（必備）為 `slotUris`，側面另成一組；
 * 張數或名稱不符時拋錯。
 */
internal class StageOutput(private val frontCount: Int, private val includeSide: Boolean) {
  private val slotUris = ArrayList<String>()
  private val sideSlots = ArrayList<ComposeSideSlot>()
  private val faceLines = ArrayList<Pair<String, String>>()

  fun add(slot: String, uri: String) {
    if (slot in CompositorConstants.SIDE_SLOT_ASSET_IDS) {
      sideSlots.add(ComposeSideSlot(slot, uri))
    } else if (slot in CompositorConstants.FACE_LINE_SLOT_NAMES) {
      faceLines.add(slot to uri)
    } else {
      slotUris.add(uri)
    }
  }

  fun toResult(cacheKey: String, warnings: Array<String>): ComposeStageResult {
    if (slotUris.size != frontCount) {
      throw CompositorException(CompositorErrorCodes.INTERNAL, "slot count ${slotUris.size}")
    }
    val expectedSide = if (includeSide) CompositorConstants.SIDE_SLOT_NAMES else emptyList()
    if (sideSlots.map { it.slot } != expectedSide) {
      throw CompositorException(CompositorErrorCodes.INTERNAL, "side slot count ${sideSlots.size}")
    }
    if (faceLines.map { it.first } != CompositorConstants.FACE_LINE_SLOT_NAMES) {
      throw CompositorException(CompositorErrorCodes.INTERNAL, "face line slot count ${faceLines.size}")
    }
    return ComposeStageResult(cacheKey, (slotUris + faceLines.map { it.second }).toTypedArray(), sideSlots.toTypedArray(), warnings)
  }
}

/** 以 BitmapFactory 解碼母片（非預乘 ARGB_8888 → RGBA 位元組）。 */
internal class AndroidMasterDecoder(private val ctx: Context, private val byLayer: Map<String, String>) {
  fun decode(layer: String): RgbaImage {
    val src = byLayer[layer]
      ?: throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "母片不存在：$layer")
    return try {
      open(src, layer).use { decodeStream(it, layer) }
    } catch (e: java.io.IOException) {
      throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "讀取母片失敗：$layer (${e.message ?: "io"})", e)
    }
  }

  fun decodeStream(input: java.io.InputStream, layer: String): RgbaImage {
    val opts = BitmapFactory.Options().apply {
      inPremultiplied = false
      inScaled = false
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val bmp = BitmapFactory.decodeStream(input, null, opts)
      ?: throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "解碼母片失敗：$layer")
    try {
      if (bmp.config != Bitmap.Config.ARGB_8888) {
        throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "母片非 ARGB_8888：$layer")
      }
      val bytes = ByteArray(bmp.width * bmp.height * 4)
      bmp.copyPixelsToBuffer(ByteBuffer.wrap(bytes))
      return RgbaImage(bmp.width, bmp.height, bytes)
    } finally {
      bmp.recycle()
    }
  }

  fun open(src: String, layer: String): java.io.InputStream = when {
    src.startsWith("http://") || src.startsWith("https://") -> {
      val c = URL(src).openConnection() as HttpURLConnection
      c.connectTimeout = 10_000
      c.readTimeout = 30_000
      c.inputStream
    }
    src.startsWith("file://") -> java.io.FileInputStream(File(src.removePrefix("file://")))
    else -> {
      val res = ctx.resources
      var id = res.getIdentifier(src, "drawable", ctx.packageName)
      if (id == 0) id = res.getIdentifier(src, "raw", ctx.packageName)
      if (id == 0) throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "找不到資源 $src（$layer）")
      res.openRawResource(id)
    }
  }
}
