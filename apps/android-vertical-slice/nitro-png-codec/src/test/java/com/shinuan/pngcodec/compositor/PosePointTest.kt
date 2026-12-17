package com.shinuan.pngcodec.compositor

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PosePointTest {
  @Test fun visibleSocksChangeWithoutChangingAlpha() {
    val dirs = listOf("exotic_flat_face", "shared_variants", "poses").map {
      File("../../../assets/cats/$it").absoluteFile.normalize()
    }
    val cat = CatAppearance("flat_face", "small_round", "big_round", "normal",
      "short_bobtail", "solid", "amber", "#E89246", "#A8572A")
    NativeCompositorEngine(GoldenPixelTest.DecodingMasterSource(dirs)).use { engine ->
      val plain = mutableMapOf<String, ByteArray>()
      engine.composeStageSlots("plain", cat, includePoseSlots = true) { slot, img ->
        if (slot.startsWith("slot_pose_")) plain[slot] = img.data
      }
      assertEquals(3, plain.size)
      engine.composeStageSlots("point", cat.copy(coatPattern = "colorpoint"), includePoseSlots = true) { slot, img ->
        val before = plain.remove(slot) ?: return@composeStageSlots
        var changed = 0
        for (i in before.indices step 4) {
          assertEquals(before[i + 3], img.data[i + 3])
          if (before[i] != img.data[i]) changed++
        }
        assertTrue(slot, changed > 0 && changed < img.width * img.height / 5)
        System.getenv("SHINUAN_POINT_REFERENCE")?.let { path ->
          val ref = File(path, "$slot.rgba").readBytes()
          assertEquals(img.data.size, ref.size)
          val max = ref.indices.maxOf { kotlin.math.abs((ref[it].toInt() and 255) - (img.data[it].toInt() and 255)) }
          assertTrue("$slot max channel difference $max", max <= 1)
        }
      }
      assertTrue(plain.isEmpty())
    }
  }
}
