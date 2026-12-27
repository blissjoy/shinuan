package com.margelo.nitro.shinuan.pngcodec

import com.shinuan.pngcodec.compositor.CatAppearance
import com.shinuan.pngcodec.compositor.CompositorConstants
import com.shinuan.pngcodec.compositor.CompositorErrorCodes
import com.shinuan.pngcodec.compositor.CompositorException
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileNotFoundException
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** 9 張嘴線與閉眼線寫檔之單元測試（#391；開發自測，不等於獨立 QA 驗收）。 */
class FaceLineFilesTest {
  @get:Rule val folder = TemporaryFolder()

  private val slots = CompositorConstants.FACE_LINE_SLOT_NAMES
  private val sources = slots.associateWith { "res_$it" }
  private val appearance = CatAppearance(
    head = CompositorConstants.BASELINE_HEAD, ears = CompositorConstants.BASELINE_EARS, eyes = CompositorConstants.BASELINE_EYES,
    body = CompositorConstants.BASELINE_BODY, tail = CompositorConstants.BASELINE_TAIL,
    coatPattern = "solid", pupilColor = "amber",
    primaryHex = "#C08040", secondaryHex = null, coatLength = "short",
  )

  /** 每張內容不同；只有檔頭與檔尾是真的 PNG 格式。 */
  private fun png(slot: String): ByteArray =
    byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A) + slot.toByteArray() +
      byteArrayOf(0, 0, 0, 0, 0x49, 0x45, 0x4E, 0x44, 0xAE.toByte(), 0x42, 0x60, 0x82.toByte())

  private val written = ArrayList<Pair<String, File>>()

  private fun write(files: FaceLineFiles) = files.writeAll(folder.root, "cat", appearance) { slot, file -> written.add(slot to file) }

  private fun codeOf(block: () -> Unit): String = assertThrows(CompositorException::class.java) { block() }.code

  @Test
  fun writesOriginalBytesInOrder() {
    write(FaceLineFiles(sources + ("head__other" to "x")) { source, layer ->
      assertEquals("res_$layer", source)
      ByteArrayInputStream(png(layer))
    })
    assertEquals(9, slots.size)
    assertEquals(slots, written.map { it.first })
    for ((slot, file) in written) {
      assertEquals(ComposeBridge.slotFileName("cat", slot), file.name)
      assertArrayEquals(png(slot), file.readBytes())
    }
    assertEquals(9, folder.root.list()!!.size)
  }

  @Test
  fun overwritesOldFile() {
    val old = File(folder.root, ComposeBridge.slotFileName("cat", slots.first())).apply { writeText("old") }
    write(FaceLineFiles(sources) { _, layer -> ByteArrayInputStream(png(layer)) })
    assertArrayEquals(png(slots.first()), old.readBytes())
  }

  @Test
  fun missingAnySourceFailsBeforeOpening() {
    for (name in slots) {
      val files = FaceLineFiles(sources - name) { _, _ -> throw AssertionError("不應開啟素材") }
      val error = assertThrows(CompositorException::class.java) { files.requireSources() }
      assertEquals(CompositorErrorCodes.ASSET_MISSING, error.code)
      assertTrue(error.message!!.contains(name))
      assertEquals(CompositorErrorCodes.ASSET_MISSING, codeOf { write(files) })
    }
    assertEquals(0, folder.root.list()!!.size)
  }

  @Test
  fun unreadableOrIncompletePngIsRejected() {
    val last = slots.last()
    assertEquals(
      CompositorErrorCodes.ASSET_MISSING,
      codeOf { write(FaceLineFiles(sources) { _, layer -> if (layer == last) throw FileNotFoundException(layer) else ByteArrayInputStream(png(layer)) }) },
    )
    assertEquals(slots.dropLast(1), written.map { it.first }) // 已寫的檔交由呼叫端刪除
    for (bad in listOf(ByteArray(0), png(last).dropLast(1).toByteArray(), png(last).drop(1).toByteArray())) {
      assertEquals(
        CompositorErrorCodes.ASSET_DECODE,
        codeOf { write(FaceLineFiles(sources) { _, layer -> ByteArrayInputStream(if (layer == last) bad else png(layer)) }) },
      )
    }
    assertEquals(8, folder.root.list()!!.size)
  }

  @Test
  fun failedWriteLeavesNoTemporaryFile() {
    val blocked = File(folder.root, ComposeBridge.slotFileName("cat", slots.first())).apply { mkdir() }
    File(blocked, "keep").writeText("x")
    assertEquals(
      CompositorErrorCodes.INTERNAL,
      codeOf { write(FaceLineFiles(sources) { _, layer -> ByteArrayInputStream(png(layer)) }) },
    )
    assertEquals(listOf(blocked.name), folder.root.list()!!.toList())
  }
}
