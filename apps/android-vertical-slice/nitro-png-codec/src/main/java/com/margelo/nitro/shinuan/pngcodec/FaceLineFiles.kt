package com.margelo.nitro.shinuan.pngcodec

import com.shinuan.pngcodec.compositor.CatAppearance
import com.shinuan.pngcodec.compositor.CompositorConstants
import com.shinuan.pngcodec.compositor.CompositorErrorCodes
import com.shinuan.pngcodec.compositor.CompositorException
import java.io.File
import java.io.IOException
import java.io.InputStream

/**
 * 9 張嘴線與閉眼線（#391）的舞台圖檔：讀出素材原 PNG、寫成槽位檔。
 * 任何一張缺少、讀不到或不是完整 PNG 都拋錯，不以透明圖或舊檔代替。
 *
 * @param sourceByLayer 圖層名稱（不含 `.png`）→ 來源；可含其他圖層。
 * @param open 以「來源、圖層名稱」開啟素材位元組。
 */
internal class FaceLineFiles(
  private val sourceByLayer: Map<String, String>,
  private val open: (source: String, layer: String) -> InputStream,
) {
  /** 缺任何一張來源即拋 ASSET_MISSING；合成前先呼叫，避免做完才失敗。 */
  fun requireSources() {
    val missing = CompositorConstants.FACE_LINE_SLOT_NAMES.filter { it !in sourceByLayer }
    if (missing.isNotEmpty()) {
      throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "嘴線與閉眼線素材不齊全：${missing.joinToString()}")
    }
  }

  /** 依 assetId 順序寫出 9 張；每寫完一張呼叫 [onWritten]，供失敗時刪檔。 */
  fun writeAll(dir: File, fileKey: String, appearance: CatAppearance, onWritten: (slot: String, file: File) -> Unit) {
    requireSources()
    for (slot in CompositorConstants.FACE_LINE_SLOT_NAMES) {
      val original = try {
        open(sourceByLayer.getValue(slot), slot).use { it.readBytes() }
      } catch (e: IOException) {
        throw CompositorException(CompositorErrorCodes.ASSET_MISSING, "讀取素材失敗：$slot (${e.message ?: "io"})", e)
      }
      requireCompletePng(original, slot)
      val file = File(dir, ComposeBridge.slotFileName(fileKey, slot))
      ComposeBridge.writeAtomic(dir, file.name) { it.write(faceLinePng(slot, original, appearance)) }
      onWritten(slot, file)
    }
  }

  companion object {
    private val PNG_HEAD = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
    private val PNG_TAIL = byteArrayOf(0, 0, 0, 0, 0x49, 0x45, 0x4E, 0x44, 0xAE.toByte(), 0x42, 0x60, 0x82.toByte())

    /** 之後依毛色換色的唯一接入點；目前直接回傳素材原 PNG。 */
    @Suppress("UNUSED_PARAMETER")
    fun faceLinePng(slot: String, original: ByteArray, appearance: CatAppearance): ByteArray = original

    // Rive 套件遇到無法解碼的圖片只記 log、不回報失敗，因此在寫檔前先擋下空檔與截斷的檔案。
    private fun requireCompletePng(bytes: ByteArray, slot: String) {
      val complete = bytes.size > PNG_HEAD.size + PNG_TAIL.size &&
        bytes.copyOf(PNG_HEAD.size).contentEquals(PNG_HEAD) &&
        bytes.copyOfRange(bytes.size - PNG_TAIL.size, bytes.size).contentEquals(PNG_TAIL)
      if (!complete) throw CompositorException(CompositorErrorCodes.ASSET_DECODE, "不是完整的 PNG：$slot")
    }
  }
}
