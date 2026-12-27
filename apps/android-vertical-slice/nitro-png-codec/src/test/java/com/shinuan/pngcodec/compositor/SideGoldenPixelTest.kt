package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C
import java.io.File
import java.security.MessageDigest
import org.junit.AfterClass
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

/**
 * #292 A-2 側面 20 槽黃金像素比對：以真實母片驅動 [NativeCompositorEngine]，與 TypeScript 合成器
 * 產生之基準逐槽比對，每個 RGBA 通道最大誤差 <= [GoldenPixelTest.MAX_ERR]。
 *
 * 基準為 [GoldenPixelTest] 同一根目錄（`SHINUAN_GOLDEN_DIR`／`shinuan.golden.dir`）之 `side/`，
 * 由 `corepack pnpm exec tsx tests/golden/gen-native-compositor-golden.ts [根目錄]` 產生。
 * 基準不存在或不完整一律失敗，不略過；案例 id 因此寫死於此，不由目錄內容決定。
 * 開發自測，不等於獨立 QA 驗收。
 */
@RunWith(Parameterized::class)
class SideGoldenPixelTest(private val id: String) {

  companion object {
    /** 須與 tests/golden/side-golden.ts 之 SIDE_GOLDEN_CASES 一致。 */
    private val CASE_IDS = listOf(
      "side_solid_short_legs",
      "side_colorpoint",
      "side_tabby_chubby",
      "side_tuxedo_long",
      "side_calico",
      "side_calico_long_hetero",
      "side_tortoiseshell",
      "side_tortoiseshell_short_legs",
      "side_starry_hetero",
      "side_short_legs_plume",
      "side_calico_hetero_1024",
    )

    private val goldenDir = File(
      (System.getenv("SHINUAN_GOLDEN_DIR") ?: System.getProperty("shinuan.golden.dir"))?.takeIf { it.isNotBlank() }
        ?: "D:\\Temp\\shinuan-perf-01-golden",
      "side",
    )
    private val catsDir = File("../../../assets/cats").absoluteFile.normalize()
    private val sideFiles: Map<String, File> by lazy {
      File(catsDir, "side_rig").listFiles { f -> f.extension == "png" }.orEmpty().associateBy { it.nameWithoutExtension }
    }

    private val engines = HashMap<Int, NativeCompositorEngine>()

    private fun engine(sideResolution: Int): NativeCompositorEngine = engines.getOrPut(sideResolution) {
      NativeCompositorEngine(
        GoldenPixelTest.DecodingMasterSource(listOf("exotic_flat_face", "shared_variants").map { File(catsDir, it) }),
        sideAssets = SideAssetPool(sideFiles.keys, sideResolution) { GoldenPixelTest.decodePng(sideFiles.getValue(it)) },
      )
    }

    private fun required(file: File): File {
      assertTrue("缺少側面基準 $file；請先執行 tests/golden/gen-native-compositor-golden.ts", file.isFile)
      return file
    }

    private fun raw(json: String, key: String): String =
      Regex("\"$key\":\\s*(null|\"[^\"]*\"|-?[0-9.eE+-]+)").find(json)?.groupValues?.get(1)
        ?: throw AssertionError("params.json 缺少 $key")

    private fun textOrNull(json: String, key: String): String? = raw(json, key).takeIf { it != "null" }?.trim('"')

    private fun text(json: String, key: String): String =
      textOrNull(json, key) ?: throw AssertionError("params.json 的 $key 不可為 null")

    private fun sha256(data: ByteArray): String =
      MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }

    @JvmStatic
    @Parameterized.Parameters(name = "{0}")
    fun cases(): List<Array<Any>> = CASE_IDS.map { arrayOf<Any>(it) }

    @JvmStatic
    @AfterClass
    fun tearDown() {
      engines.values.forEach { it.close() }
      engines.clear()
    }
  }

  @Test(timeout = GoldenPixelTest.HEAVY_TIMEOUT)
  fun side20SlotsMatchGolden() {
    val manifest = required(File(goldenDir, "cases.json")).readText(Charsets.UTF_8)
    assertEquals(
      "基準案例與測試清單不一致，請重新產生基準",
      CASE_IDS,
      Regex("\"id\":\\s*\"([^\"]+)\"").findAll(manifest).map { it.groupValues[1] }.toList(),
    )
    val dir = File(goldenDir, id)
    val json = required(File(dir, "params.json")).readText(Charsets.UTF_8)
    assertEquals(id, text(json, "id"))
    val appearance = CatAppearance(
      head = text(json, "head"), ears = text(json, "ears"), eyes = text(json, "eyes"),
      body = text(json, "body"), tail = text(json, "tail"),
      coatPattern = text(json, "coatPattern"), pupilColor = text(json, "pupilColor"),
      primaryHex = text(json, "primaryHex"), secondaryHex = textOrNull(json, "secondaryHex"),
      lightnessDelta = text(json, "lightnessDelta").toDouble(),
      saturationDelta = text(json, "saturationDelta").toDouble(),
      coatLength = text(json, "coatLength"),
    )

    val slots = ArrayList<String>()
    val report = StringBuilder()
    var worst = 0
    val result = engine(text(json, "sideResolution").toInt())
      .composeStageSlots("golden-side", appearance, includeSideSlots = true) { slot, img ->
        if (slot !in C.SIDE_SLOT_ASSET_IDS) return@composeStageSlots
        slots.add(slot)
        val expected = GoldenPixelTest.decodePng(required(File(dir, "stage__$slot.png")))
        assertEquals("$id $slot 基準 PNG 與摘要不符，請重新產生基準", text(json, slot), sha256(expected.data))
        assertEquals("$id $slot 寬", expected.width, img.width)
        assertEquals("$id $slot 高", expected.height, img.height)
        assertEquals("$id $slot 資料長度", expected.data.size, img.data.size)
        var err = 0
        for (i in img.data.indices) {
          val d = Math.abs((img.data[i].toInt() and 0xFF) - (expected.data[i].toInt() and 0xFF))
          if (d > err) err = d
        }
        report.append(" $slot=$err")
        if (err > worst) worst = err
      }
    println("GOLDEN side $id maxErr=$worst :$report")
    assertEquals("$id 側面槽不齊或順序不符", C.SIDE_SLOT_NAMES, slots)
    // pattern_mask_missing 只表示正面零件缺花色遮罩，不影響側面
    val fallback = result.warnings.filter { it.code != "pattern_mask_missing" }
    assertTrue("$id 造型被回退：$fallback", fallback.isEmpty())
    assertTrue("$id 側面 20 槽最大誤差 $worst > ${GoldenPixelTest.MAX_ERR} :$report", worst <= GoldenPixelTest.MAX_ERR)
  }
}
