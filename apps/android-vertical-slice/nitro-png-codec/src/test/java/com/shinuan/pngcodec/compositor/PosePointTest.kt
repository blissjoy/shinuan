package com.shinuan.pngcodec.compositor

import com.margelo.nitro.shinuan.pngcodec.FaceLineFiles
import java.io.File
import java.security.MessageDigest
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

  private fun writeReferences(testName: String, variable: String) {
    val path = references.root
    val runner = ProcessBuilder("node", "node_modules/vitest/vitest.mjs", "run",
      "tests/unit/cat-compositor-pose-slots.test.ts", "-t", testName)
      .directory(File("../../..").canonicalFile).redirectErrorStream(true)
    runner.environment()[variable] = path.absolutePath
    println("TS reference: cwd=${runner.directory()} $variable=${path.absolutePath} ${runner.command().joinToString(" ")}")
    val process = runner.start()
    val log = process.inputStream.bufferedReader().readText()
    assertEquals(log, 0, process.waitFor())
  }

  // #391
  @Test fun tailsMatchTypeScript() {
    writeReferences("writes tail references", "SHINUAN_TAIL_REFERENCE")
    val dirs = listOf("exotic_flat_face", "shared_variants").map {
      File("../../../assets/cats/$it").absoluteFile.normalize()
    }
    NativeCompositorEngine(GoldenPixelTest.DecodingMasterSource(dirs)).use { engine ->
      for (tail in listOf("short_bobtail", "long_straight", "fluffy_plume", "kinked_kirin")) {
        val cat = CatAppearance("flat_face", "small_round", "big_round", "normal",
          tail, "tabby_mackerel", "amber", "#E89246", "#A8572A")
        val ref = readReference(tail)
        var compared = 0
        engine.composeStageSlots(tail, cat, includePoseSlots = false) { slot, img ->
          if (slot != "slot_tail") return@composeStageSlots
          assertEquals("$tail reference length", img.data.size, ref.size)
          val maximum = IntArray(4)
          for (i in ref.indices) maximum[i % 4] = maxOf(maximum[i % 4],
            kotlin.math.abs((ref[i].toInt() and 255) - (img.data[i].toInt() and 255)))
          val summary = "$tail ${img.width}x${img.height} maxAbsDiff RGBA=${maximum.contentToString()}"
          println(summary)
          for (channel in 0..2) assertTrue(summary, maximum[channel] <= 1)
          assertEquals(summary, 0, maximum[3])
          compared++
        }
        assertEquals(tail, 1, compared)
      }
    }
  }

  // #391：案例與 cat-compositor-pose-slots.test.ts 一致；末欄為預期顯示色。
  private val noseCases = listOf(
    listOf("black", "solid", "#2B2B2B", "#2E2E2E", "#2E2B2B", "#5D5757"),
    listOf("chocolate", "solid", "#523A2C", "#3A2A20", "#5C4338", "#8A6454"),
    listOf("blue_gray", "solid", "#7C8690", "#5F6870", "#6E7782", "#6E7782"),
    listOf("orange", "solid", "#DF7D38", "#A8572A", "#E89993", "#E89993"),
    listOf("colorpoint", "colorpoint", "#F0E2CE", "#5C3D2E", "#4A3728", "#4A3728"),
    listOf("tuxedo", "bicolor_tuxedo", "#2B2B2B", "#FFFFFF", "#2E2B2B", "#2E2B2B"),
    listOf("calico", "calico", "#2B2B2B", "#DF7D38", "#2E2B2B", "#2E2B2B"),
  )

  private operator fun <T> List<T>.component6(): T = this[5]

  @Test fun noseDisplayColors() {
    for ((id, coat, primary, _, nose, expected) in noseCases) {
      assertEquals(id, parseHex(expected, id),
        DisplayColors.nose(coat, parseHex(primary, id), parseHex(nose, id)))
    }
    // 純黑鼻頭沒有色相可放大，直接混入白色。
    val black = Rgb255(0, 0, 0)
    assertEquals(Rgb255(45, 45, 45), DisplayColors.nose("solid", black, black))
  }

  @Test fun nosesMatchTypeScript() {
    writeReferences("writes nose references", "SHINUAN_NOSE_REFERENCE")
    val dirs = listOf("exotic_flat_face", "shared_variants").map {
      File("../../../assets/cats/$it").absoluteFile.normalize()
    }
    NativeCompositorEngine(GoldenPixelTest.DecodingMasterSource(dirs)).use { engine ->
      for ((id, coat, primary, secondary, nose) in noseCases) {
        val cat = CatAppearance("flat_face", "small_round", "big_round", "chubby", "short_bobtail", coat, "amber",
          primary, secondary, noseColor = FeatureColor("n", nose, null))
        val ref = readReference("nose_$id")
        var compared = 0
        engine.composeStageSlots(id, cat, includePoseSlots = false) { slot, img ->
          if (slot != "slot_nose") return@composeStageSlots
          assertEquals("$id reference length", img.data.size, ref.size)
          val maximum = IntArray(4)
          for (i in ref.indices) maximum[i % 4] = maxOf(maximum[i % 4],
            kotlin.math.abs((ref[i].toInt() and 255) - (img.data[i].toInt() and 255)))
          val summary = "nose $id ${img.width}x${img.height} maxAbsDiff RGBA=${maximum.contentToString()}"
          println(summary)
          for (channel in 0..2) assertTrue(summary, maximum[channel] <= 1)
          assertEquals(summary, 0, maximum[3])
          compared++
        }
        assertEquals(id, 1, compared)
      }
    }
  }

  // #391：案例與 cat-compositor-pose-slots.test.ts 一致；末兩欄為嘴線、閉眼線的預期顯示色，null 為不啟用。
  private val lineCases = listOf(
    listOf("black", "solid", "#2B2B2B", "#2E2E2E", "#585858", "#585858"),
    listOf("chocolate", "solid", "#523A2C", "#3A2A20", "#8D644C", "#8D644C"),
    listOf("tabby_dark", "tabby_mackerel", "#523A2C", "#2B2B2B", "#8D644C", "#8D644C"),
    listOf("tortie_dark", "tortoiseshell", "#2B2B2B", "#DF7D38", null, null),
    listOf("blue_gray", "solid", "#7C8690", "#5F6870", null, null),
    listOf("orange", "solid", "#DF7D38", "#A8572A", null, null),
    listOf("colorpoint", "colorpoint", "#2B2B2B", "#5C3D2E", null, null),
    listOf("tuxedo", "bicolor_tuxedo", "#2B2B2B", "#FFFFFF", null, "#585858"),
    listOf("calico", "calico", "#2B2B2B", "#DF7D38", null, null),
  )

  @Test fun faceLineColors() {
    val edges = listOf(
      listOf("luma89", "solid", "#595959", null, "#868686", "#868686"),
      listOf("luma90", "solid", "#5A5A5A", null, null, null),
    )
    for ((id, coat, primary, _, mouth, eyes) in lineCases + edges) {
      val fur = parseHex(primary!!, id!!)
      assertEquals("$id mouth", mouth?.let { parseHex(it, id) }, DisplayColors.mouthLine(coat!!, fur))
      assertEquals("$id eyes", eyes?.let { parseHex(it, id) }, DisplayColors.eyeLine(coat, fur))
    }
  }

  @Test fun recolorKeepsAlphaAndLightPixels() {
    fun image(vararg v: Int) = RgbaImage(v.size / 4, 1, ByteArray(v.size) { v[it].toByte() })
    val line = image(20, 10, 5, 255, 79, 79, 79, 40, 80, 80, 80, 255, 232, 120, 130, 200, 0, 0, 0, 0)
    val before = line.data.copyOf()
    val out = DisplayColors.recolorFaceLine(line, Rgb255(141, 100, 76))
    assertEquals(
      listOf(141, 100, 76, 255, 141, 100, 76, 40, 80, 80, 80, 255, 232, 120, 130, 200, 141, 100, 76, 0),
      out.data.map { it.toInt() and 255 },
    )
    // 舌頭與口腔的正紅色亮度也低，不換色；紅綠差 63 以內仍算線條。
    val tongue = image(209, 12, 0, 123, 64, 0, 0, 255, 63, 0, 0, 255)
    assertEquals(
      listOf(209, 12, 0, 123, 64, 0, 0, 255, 1, 2, 3, 255),
      DisplayColors.recolorFaceLine(tongue, Rgb255(1, 2, 3)).data.map { it.toInt() and 255 },
    )
    assertTrue("素材不可被改動", before.contentEquals(line.data))
    assertTrue("不啟用時原樣回傳", DisplayColors.recolorFaceLine(line, null) === line)
  }

  @Test fun faceLinesMatchTypeScript() {
    writeReferences("writes face line references", "SHINUAN_LINE_REFERENCE")
    // 要用正式的母片來源：GoldenPixelTest 的版本不含嘴與鬍鬚，卡片會少畫這兩層。
    val masters = listOf("shared_variants", "exotic_flat_face").flatMap {
      File("../../../assets/cats/$it").absoluteFile.normalize().listFiles().orEmpty().toList()
    }.associateBy { it.name }
    val sideFiles = File("../../../assets/cats/side_rig").absoluteFile.normalize()
      .listFiles { f -> f.extension == "png" }.orEmpty().associateBy { it.nameWithoutExtension }
    val side = SideAssetPool(sideFiles.keys, 512) { GoldenPixelTest.decodePng(sideFiles.getValue(it)) }
    NativeCompositorEngine(DecodingMasterSource(masters.keys) { GoldenPixelTest.decodePng(masters.getValue("$it.png")) }).use { engine ->
      for ((id, coat, primary, secondary) in lineCases) {
        val cat = CatAppearance("flat_face", "small_round", "big_round", "chubby", "short_bobtail", coat!!, "amber",
          primary!!, secondary)
        assertSame("line_card_$id", engine.composeCard(id!!, cat).image)
        var compared = 0
        engine.composeStageSlots(id, cat, includeSideSlots = true, sideAssets = side) { slot, img ->
          if (slot != "slot_side_eye_closed") return@composeStageSlots
          assertSame("line_closed_$id", img)
          compared++
        }
        assertEquals(id, 1, compared)
      }
    }
  }

  // #395：舞台與懸浮窗的 9 張線稿經實際寫檔流程產出，像素須與 TypeScript 完全相同。
  @Test fun stageLinesMatchTypeScript() {
    writeReferences("writes stage line hashes", "SHINUAN_STAGE_LINE_REFERENCE")
    fun hash(data: ByteArray) = MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }
    val slots = CompositorConstants.FACE_LINE_SLOT_NAMES
    val assets = slots.associateWith { slot ->
      listOf("exotic_flat_face", "shared_variants").map { File("../../../assets/cats/$it/$slot.png").absoluteFile.normalize() }.first { it.isFile }
    }
    val encoded = HashSet<RgbaImage>()
    val actual = ArrayList<String>()
    for ((id, coat, primary, secondary) in lineCases) {
      val cat = CatAppearance("flat_face", "small_round", "big_round", "chubby", "short_bobtail", coat!!, "amber",
        primary!!, secondary)
      encoded.clear()
      val files = FaceLineFiles(
        assets.mapValues { it.value.path },
        { source, _ -> File(source).inputStream() },
        { png, slot ->
          assertTrue(slot, assets.getValue(slot).readBytes().contentEquals(png.readBytes()))
          GoldenPixelTest.decodePng(assets.getValue(slot))
        },
        { image, out -> encoded.add(image); out.write(image.data) },
      )
      var recolored = 0
      files.writeAll(references.root, id!!, cat) { slot, file ->
        val bytes = file.readBytes()
        val original = bytes.contentEquals(assets.getValue(slot).readBytes())
        if (!original) recolored++
        actual.add("$id $slot ${hash(if (original) GoldenPixelTest.decodePng(file).data else bytes)}")
      }
      val expected = when (id) { "black", "chocolate", "tabby_dark" -> 9; "tuxedo" -> 3; else -> 0 }
      assertEquals("$id 換色張數", expected, recolored)
      assertEquals("$id 編碼次數", expected, encoded.size)
    }
    assertEquals(File(references.root, "stage_lines.txt").readText(), actual.joinToString("\n"))
    println("stage lines compared=${actual.size}")
  }

  // D-HL-24：體型等級。變形與完整合成的像素雜湊須與 TypeScript 完全相同。
  @Test fun bodyLevelsMatchTypeScript() {
    writeReferences("writes body level hashes", "SHINUAN_BODY_LEVEL_REFERENCE")
    fun digest(img: RgbaImage) = "${img.width}x${img.height} " +
      MessageDigest.getInstance("SHA-256").digest(img.data).joinToString("") { "%02x".format(it) }
    val levels = 0..2
    val bodies = listOf("normal", "chubby", "short_legs", "large_fluffy", "giant_fluffy", "mystery")
    val actual = ArrayList<String>()

    for (width in listOf(1024, 512, 256, 300)) {
      val image = RgbaImage(width, width, ByteArray(width * width * 4) { (it * 31L % 251).toByte() })
      for (body in bodies) for (slot in BodyLevel.SLOTS + "slot_head") for (level in levels) {
        val out = BodyLevel.fit(image, slot, level, body)
        if (level == 0 || slot == "slot_head") assertTrue("$slot 等級 $level 須原樣回傳", out === image)
        actual.add("fit $width $body $slot $level ${digest(out)}")
      }
    }

    val dirs = listOf("exotic_flat_face", "shared_variants", "poses").map {
      File("../../../assets/cats/$it").absoluteFile.normalize()
    }
    val sideFiles = File("../../../assets/cats/side_rig").absoluteFile.normalize()
      .listFiles { f -> f.extension == "png" }.orEmpty().associateBy { it.nameWithoutExtension }
    val side = SideAssetPool(sideFiles.keys, 512) { GoldenPixelTest.decodePng(sideFiles.getValue(it)) }
    NativeCompositorEngine(GoldenPixelTest.DecodingMasterSource(dirs)).use { engine ->
      for (body in bodies) for (coat in listOf("short", "long")) for (level in levels) {
        val cat = CatAppearance("flat_face", "small_round", "big_round", body, "short_bobtail", "tabby_mackerel", "amber",
          "#E89246", "#A8572A", coatLength = coat, bodyLevel = level)
        val id = "$body $coat $level"
        val stage = HashMap<String, String>()
        engine.composeStageSlots(id, cat, includePoseSlots = true, includeSideSlots = true, sideAssets = side) { slot, img ->
          if (slot in BodyLevel.SLOTS) stage[slot] = digest(img)
        }
        for (slot in BodyLevel.SLOTS) actual.add("stage $id $slot ${stage[slot]}")
        actual.add("card $id ${digest(engine.composeCard(id, cat).image)}")
      }
    }

    val expected = File(references.root, "body_level.txt").readText().split("\n")
    assertEquals(expected.size, actual.size)
    val different = expected.indices.filter { expected[it] != actual[it] }
    println("body level compared=${actual.size} different=${different.size}")
    assertTrue(different.take(20).joinToString("\n") { "TS ${expected[it]}\nKt ${actual[it]}" }, different.isEmpty())
  }

  @Test fun bodyLevelInputIsNormalized() {
    assertEquals(listOf(1, 2), listOf(1.0, 2.0).map { BodyLevel.normalize(it) })
    for (value in listOf(null, 0.0, 3.0, -1.0, 1.5, Double.NaN)) assertEquals("$value", 0, BodyLevel.normalize(value))
    val pixel = createTransparentPixel()
    assertTrue(BodyLevel.fit(pixel, "slot_chest_ruff", 2, "normal") === pixel)
  }

  // #391：案例與 cat-compositor-pose-slots.test.ts 一致。
  @Test fun maskEdgesMatchTypeScript() {
    writeReferences("writes mask edge references", "SHINUAN_EDGE_REFERENCE")
    val dirs = listOf("exotic_flat_face", "shared_variants", "poses").map {
      File("../../../assets/cats/$it").absoluteFile.normalize()
    }
    val sideFiles = File("../../../assets/cats/side_rig").absoluteFile.normalize()
      .listFiles { f -> f.extension == "png" }.orEmpty().associateBy { it.nameWithoutExtension }
    val side = SideAssetPool(sideFiles.keys, 512) { GoldenPixelTest.decodePng(sideFiles.getValue(it)) }
    val cat = CatAppearance("standard_round", "small_round", "big_round", "chubby", "short_bobtail",
      "bicolor_tuxedo", "amber", "#E89246", "#A8572A")
    NativeCompositorEngine(GoldenPixelTest.DecodingMasterSource(dirs)).use { engine ->
      var compared = 0
      engine.composeStageSlots("tuxedo", cat, includePoseSlots = false) { slot, img ->
        if (slot != "slot_head") return@composeStageSlots
        assertSame("edge_tuxedo_$slot", img)
        compared++
      }
      for (coat in listOf("solid", "calico")) {
        val light = cat.copy(head = "chubby_round", coatPattern = coat, primaryHex = if (coat == "solid") "#EBCFA8" else cat.primaryHex)
        engine.composeStageSlots("light_$coat", light, includePoseSlots = false) { slot, img ->
          if (slot != "slot_head") return@composeStageSlots
          assertSame("edge_light_${coat}_$slot", img)
          compared++
        }
      }
      for (coat in listOf("calico", "tortoiseshell")) {
        val posed = cat.copy(head = "flat_face", coatPattern = coat)
        engine.composeStageSlots(coat, posed, includePoseSlots = true) { slot, img ->
          if (slot != "slot_pose_loaf") return@composeStageSlots
          assertSame("edge_${coat}_$slot", img)
          compared++
        }
        engine.composeStageSlots(coat, posed, includeSideSlots = true, sideAssets = side) { slot, img ->
          if (slot !in listOf("slot_side_torso", "slot_side_tail", "slot_side_pose_turn_34")) return@composeStageSlots
          assertSame("edge_${coat}_$slot", img)
          compared++
        }
        // #395 NB-4：標準圓頭與短腿近側腳的色塊位置。
        val short = posed.copy(head = "standard_round", body = "short_legs")
        engine.composeStageSlots("short_$coat", short, includeSideSlots = true, sideAssets = side) { slot, img ->
          if (slot !in listOf("slot_side_head_right", "slot_side_head_left", "slot_side_leg_near", "slot_side_arm_near")) return@composeStageSlots
          assertSame("edge_short_${coat}_$slot", img)
          compared++
        }
        // #395 NB-3：大簇毛耳與折耳的耳根。
        for (ears in listOf("tufted_large", "folded_tip")) {
          engine.composeStageSlots("${ears}_$coat", posed.copy(ears = ears), includeSideSlots = true, sideAssets = side) { slot, img ->
            if (!slot.startsWith("slot_side_ear_")) return@composeStageSlots
            assertSame("edge_${ears}_${coat}_$slot", img)
            compared++
          }
        }
      }
      assertEquals(35, compared)
    }
  }

  private fun assertSame(name: String, img: RgbaImage) {
    val ref = readReference(name)
    assertEquals("$name reference length", img.data.size, ref.size)
    val maximum = IntArray(4)
    for (i in ref.indices) maximum[i % 4] = maxOf(maximum[i % 4],
      kotlin.math.abs((ref[i].toInt() and 255) - (img.data[i].toInt() and 255)))
    val summary = "$name ${img.width}x${img.height} maxAbsDiff RGBA=${maximum.contentToString()}"
    println(summary)
    for (channel in 0..2) assertTrue(summary, maximum[channel] <= 1)
    assertEquals(summary, 0, maximum[3])
  }

  @Test fun visibleSocksChangeWithoutChangingAlpha() {
    writeReferences("tints only visible socks", "SHINUAN_POINT_REFERENCE")
    val paws = mapOf(
      "slot_pose_sleep_curl" to listOf(60 to 214, 92 to 224, 192 to 217),
      "slot_pose_jump_leap" to listOf(33 to 228, 77 to 237, 228 to 176, 265 to 153),
      "slot_pose_belly_roll" to listOf(113 to 134, 157 to 112, 251 to 176, 183 to 212),
      "slot_pose_loaf" to listOf(100 to 217),
      "slot_pose_play" to listOf(32 to 215, 85 to 223, 235 to 215, 192 to 208),
      "slot_pose_side_sleep" to listOf(25 to 187, 65 to 200, 272 to 185, 245 to 195),
      "slot_pose_stretch" to listOf(40 to 252, 102 to 265, 242 to 215),
      "slot_pose_groom_face" to listOf(96 to 166, 89 to 231, 127 to 226, 195 to 231),
      "slot_pose_groom_chest" to listOf(92 to 258, 127 to 264, 186 to 259),
      "slot_pose_groom_leg" to listOf(56 to 235, 111 to 247, 189 to 250, 201 to 70),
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
        if (slot in paws) plain[slot] = img.data
      }
      assertEquals(10, plain.size)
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
