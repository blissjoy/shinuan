package com.shinuan.pngcodec.compositor

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class PosePointTest {
  @get:Rule val references = TemporaryFolder(File("build"))

  private fun readReference(slot: String): ByteArray {
    val file = File(references.root, "$slot.rgba")
    assertTrue("Missing TypeScript reference: $file", file.isFile)
    return file.readBytes()
  }

  @Test fun missingReferenceFailsClosed() {
    val error = assertThrows(AssertionError::class.java) { readReference("slot_pose_jump_leap") }
    assertTrue(error.message.orEmpty().endsWith("slot_pose_jump_leap.rgba"))
    println("Expected failure: ${error.message}")
  }

  @Test fun visibleSocksChangeWithoutChangingAlpha() {
    val path = references.root
    val runner = ProcessBuilder("node", "node_modules/vitest/vitest.mjs", "run",
      "tests/unit/cat-compositor-pose-slots.test.ts", "-t", "tints only visible socks")
      .directory(File("../../..").canonicalFile).redirectErrorStream(true)
    runner.environment()["SHINUAN_POINT_REFERENCE"] = path.absolutePath
    println("TS reference: cwd=${runner.directory()} SHINUAN_POINT_REFERENCE=${path.absolutePath} ${runner.command().joinToString(" ")}")
    val process = runner.start()
    val log = process.inputStream.bufferedReader().readText()
    assertEquals(log, 0, process.waitFor())
    val paws = mapOf(
      "slot_pose_sleep_curl" to listOf(75 to 209, 120 to 213, 190 to 215),
      "slot_pose_jump_leap" to listOf(32 to 225, 78 to 237, 231 to 171, 266 to 132),
      "slot_pose_belly_roll" to listOf(115 to 131, 185 to 131, 96 to 238, 204 to 238),
    )
    val dirs = listOf("exotic_flat_face", "shared_variants", "poses").map {
      File("../../../assets/cats/$it").absoluteFile.normalize()
    }
    val cat = CatAppearance("flat_face", "small_round", "big_round", "normal",
      "short_bobtail", "solid", "amber", "#E89246", "#A8572A")
    val source = GoldenPixelTest.DecodingMasterSource(dirs)
    NativeCompositorEngine(source).use { engine ->
      val plain = mutableMapOf<String, ByteArray>()
      engine.composeStageSlots("plain", cat, includePoseSlots = true) { slot, img ->
        if (slot.startsWith("slot_pose_")) plain[slot] = img.data
      }
      assertEquals(3, plain.size)
      engine.composeStageSlots("point", cat.copy(coatPattern = "colorpoint"), includePoseSlots = true) { slot, img ->
        val before = plain.remove(slot) ?: return@composeStageSlots
        val points = paws.getValue(slot)
        val hits = IntArray(points.size)
        val mask = source.loadRgba("body_torso__${slot.removePrefix("slot_")}__mask_bicolor_tuxedo")
        assertEquals(img.data.size, mask.data.size)
        val ref = readReference(slot)
        assertEquals("$slot reference length", img.data.size, ref.size)
        val maximum = IntArray(4)
        var changed = 0
        var outsideMask = 0
        var alphaChanges = 0
        for (i in before.indices step 4) {
          for (channel in 0..3) {
            val expected = ref[i + channel].toInt() and 255
            val actual = img.data[i + channel].toInt() and 255
            maximum[channel] = maxOf(maximum[channel], kotlin.math.abs(expected - actual))
          }
          if (before[i + 3] != img.data[i + 3]) alphaChanges++
          if ((0..2).all { before[i + it] == img.data[i + it] }) continue
          if (mask.data[i + 3].toInt() == 0) outsideMask++
          changed++
          val x = (i / 4 % img.width + 0.5) * 300 / img.width
          val y = (i / 4 / img.width + 0.5) * 300 / img.height
          points.forEachIndexed { j, (cx, cy) ->
            if (kotlin.math.hypot(x - cx, y - cy) < 12) hits[j]++
          }
        }
        assertTrue(slot, changed > 0 && changed < img.width * img.height / 5)
        hits.forEachIndexed { j, n -> assertTrue("$slot paw $j", n > 20) }
        val summary = "$slot ${img.width}x${img.height} maxAbsDiff RGBA=${maximum.contentToString()} " +
          "changed=$changed outsideMask=$outsideMask alphaChanges=$alphaChanges pawHits=${hits.contentToString()}"
        println(summary)
        assertEquals(summary, 0, outsideMask)
        assertEquals(summary, 0, alphaChanges)
        for (channel in 0..2) assertTrue(summary, maximum[channel] <= 1)
        assertEquals(summary, 0, maximum[3])
      }
      assertTrue(plain.isEmpty())
    }
  }
}
