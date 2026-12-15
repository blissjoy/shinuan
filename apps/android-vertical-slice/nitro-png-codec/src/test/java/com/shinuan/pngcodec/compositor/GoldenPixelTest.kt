package com.shinuan.pngcodec.compositor

import java.io.File
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.BeforeClass
import org.junit.Test
import org.junit.runner.RunWith
import org.junit.runners.Parameterized

/**
 * SHINUAN-PERF-01 黃金像素比對（AC-3）：以真實母片驅動 [NativeCompositorEngine]，
 * 與 packages/cat-compositor（TypeScript）產生之基準逐像素比對，每個 RGBA 通道最大誤差 <= 1。
 *
 * 基準目錄：環境變數 `SHINUAN_GOLDEN_DIR` 或 system property `shinuan.golden.dir`
 * （先執行 `corepack pnpm exec tsx tests/golden/gen-native-compositor-golden.ts`）；不存在則以 Assume 跳過。
 * 母片目錄：`SHINUAN_ASSET_DIRS`／`shinuan.asset.dirs`（以 `;` 分隔），預設 repo 內 assets/cats 兩目錄。
 * 開發自測，不等於獨立 QA 驗收。
 */
@RunWith(Parameterized::class)
class GoldenPixelTest(private val case: GoldenCase) {

  class GoldenCase(val id: String, val appearance: CatAppearance) {
    override fun toString() = id
  }

  /** 以 javax.imageio 解碼 PNG 為非預乘 RGBA 之母片來源。 */
  class DecodingMasterSource(dirs: List<File>) : MasterSource {
    private val files = LinkedHashMap<String, File>()

    init {
      for (d in dirs) {
        d.listFiles { f -> f.extension.equals("png", true) }?.sortedBy { it.name }?.forEach { f ->
          val n = f.nameWithoutExtension
          if (CompositorConstants.isCompositorLayerName(n)) files.putIfAbsent(n, f)
        }
      }
    }

    override val layerNames: Collection<String> get() = files.keys

    override fun loadRgba(layerName: String): RgbaImage = decodePng(files.getValue(layerName))
  }

  companion object {
    const val HEAVY_TIMEOUT = 120_000L
    const val MAX_ERR = 1

    private val goldenDir: File? = (System.getenv("SHINUAN_GOLDEN_DIR") ?: System.getProperty("shinuan.golden.dir"))
      ?.takeIf { it.isNotBlank() }?.let { File(it) }
      ?: File("D:\\Temp\\shinuan-perf-01-golden").takeIf { it.isDirectory } // 預設暫存位置（不入庫）
    private val assetDirs: List<File> =
      (System.getenv("SHINUAN_ASSET_DIRS") ?: System.getProperty("shinuan.asset.dirs"))
        ?.split(';')?.filter { it.isNotBlank() }?.map { File(it) }
        ?: listOf("exotic_flat_face", "shared_variants").map { File("../../../assets/cats/$it").absoluteFile.normalize() }

    private var engine: NativeCompositorEngine? = null
    private val eyeSocketOut = HashMap<String, HashMap<String, ByteArray>>()

    fun decodePng(f: File): RgbaImage {
      // android.jar 編譯類路徑不含 javax.imageio；測試於 JVM 執行，故以反射呼叫 javax.imageio.ImageIO
      val imageIo = Class.forName("javax.imageio.ImageIO")
      val img = imageIo.getMethod("read", File::class.java).invoke(null, f)
        ?: throw IllegalStateException("無法解碼 ${f.path}")
      val bi = img.javaClass
      val w = bi.getMethod("getWidth").invoke(img) as Int
      val h = bi.getMethod("getHeight").invoke(img) as Int
      val argb = IntArray(w * h)
      val intC = Int::class.javaPrimitiveType
      bi.getMethod("getRGB", intC, intC, intC, intC, IntArray::class.java, intC, intC)
        .invoke(img, 0, 0, w, h, argb, 0, w)
      val d = ByteArray(w * h * 4)
      for (i in argb.indices) {
        val p = argb[i]
        d[i * 4] = (p shr 16).toByte(); d[i * 4 + 1] = (p shr 8).toByte(); d[i * 4 + 2] = p.toByte(); d[i * 4 + 3] = (p ushr 24).toByte()
      }
      return RgbaImage(w, h, d)
    }

    private fun num(json: String, key: String): Double =
      Regex("\"$key\":\\s*(-?[0-9.eE+-]+)").find(json)?.groupValues?.get(1)?.toDouble() ?: 0.0

    private fun str(json: String, key: String): String? =
      Regex("\"$key\":\\s*(null|\"([^\"]*)\")").find(json)?.let { if (it.groupValues[1] == "null") null else it.groupValues[2] }

    @JvmStatic
    @Parameterized.Parameters(name = "{0}")
    fun cases(): List<Array<Any>> {
      val g = goldenDir
      if (g == null || !File(g, "cases.json").isFile) return listOf(arrayOf(GoldenCase("NO_GOLDEN", dummy())))
      return g.listFiles { f -> File(f, "params.json").isFile }!!.sortedBy { it.name }.map { d ->
        val j = File(d, "params.json").readText(Charsets.UTF_8)
        fun s(k: String) = str(j, k)!!
        arrayOf<Any>(
          GoldenCase(
            s("id"),
            CatAppearance(
              head = s("head"), ears = s("ears"), eyes = s("eyes"), body = s("body"), tail = s("tail"),
              coatPattern = s("coatPattern"), pupilColor = s("pupilColor"),
              primaryHex = s("primaryHex"), secondaryHex = str(j, "secondaryHex"),
              lightnessDelta = num(j, "lightnessDelta"), saturationDelta = num(j, "saturationDelta"), coatLength = str(j, "coatLength"),
            ),
          ),
        )
      }
    }

    private fun dummy() = CatAppearance("", "", "", "", "", "solid", "amber", "#FFFFFF", null)

    @JvmStatic
    @BeforeClass
    fun setUp() {
      val g = goldenDir
      assumeTrue("未提供黃金基準目錄（SHINUAN_GOLDEN_DIR），略過；請先執行 tests/golden/gen-native-compositor-golden.ts", g != null && File(g, "cases.json").isFile)
      assumeTrue("找不到母片目錄 $assetDirs", assetDirs.all { it.isDirectory })
      val e = NativeCompositorEngine(DecodingMasterSource(assetDirs))
      // beforeAll 重負載：預熱 256／1024 兩個池（含 TintPlan 單例），限時 120 秒
      val ex = Executors.newSingleThreadExecutor()
      try {
        ex.submit(Callable { e.prewarm(NativeCompositorEngine.CARD_RESOLUTION); e.prewarm(NativeCompositorEngine.STAGE_RESOLUTION) })
          .get(HEAVY_TIMEOUT, TimeUnit.MILLISECONDS)
      } finally {
        ex.shutdownNow()
      }
      engine = e
    }

    @JvmStatic
    @org.junit.AfterClass
    fun tearDown() {
      engine?.close()
    }
  }

  private fun caseDir(): File = File(goldenDir!!, case.id)

  /** 回傳 (每通道最大誤差, 全域最大誤差所在說明)。 */
  private fun maxErr(actual: ByteArray, expected: ByteArray): Int {
    assertEquals("資料長度", expected.size, actual.size)
    var m = 0
    for (i in actual.indices) {
      val d = Math.abs((actual[i].toInt() and 0xFF) - (expected[i].toInt() and 0xFF))
      if (d > m) m = d
    }
    return m
  }

  @Test(timeout = HEAVY_TIMEOUT)
  fun stage17SlotsMatchGolden() {
    assumeTrue(engine != null)
    var worst = 0
    val report = StringBuilder()
    val eyes = HashMap<String, ByteArray>()
    engine!!.composeStageSlots("golden", case.appearance) { slot, img ->
      val exp = decodePng(File(caseDir(), "stage__$slot.png"))
      assertEquals("$slot 寬", exp.width, img.width)
      val e = maxErr(img.data, exp.data)
      report.append(" $slot=$e")
      if (e > worst) worst = e
      if (slot.startsWith("slot_eye_socket")) eyes[slot] = img.data
    }
    synchronized(eyeSocketOut) { eyeSocketOut[case.id] = eyes }
    println("GOLDEN stage ${case.id} maxErr=$worst :$report")
    assertTrue("${case.id} 17 槽最大誤差 $worst > $MAX_ERR :$report", worst <= MAX_ERR)
  }

  @Test(timeout = HEAVY_TIMEOUT)
  fun card256MatchesGolden() {
    assumeTrue(engine != null)
    val r = engine!!.composeCard("golden", case.appearance)
    val exp = decodePng(File(caseDir(), "card256.png"))
    assertEquals(exp.width, r.image.width)
    val e = maxErr(r.image.data, exp.data)
    println("GOLDEN card256 ${case.id} maxErr=$e")
    assertTrue("${case.id} 卡片最大誤差 $e > $MAX_ERR", e <= MAX_ERR)
  }

  /**
   * D10 防呆：卡片不透明像素外框須涵蓋頭、身體、耳朵之合理比例（避免兩邊同錯時「縮成 1/4 散開」的解體圖過關）。
   * rest pose：耳朵頂端約 y≈0.1、腳掌約 y≈0.9、尾巴最右約 x≈0.85，整體外框寬高約為畫布的 0.5～0.9。
   */
  @Test(timeout = HEAVY_TIMEOUT)
  fun card256BoundingBoxIsSane() {
    assumeTrue(engine != null)
    val r = engine!!.composeCard("golden-bbox", case.appearance).image
    val w = r.width
    val h = r.height
    var minX = w; var minY = h; var maxX = -1; var maxY = -1
    for (y in 0 until h) for (x in 0 until w) {
      if ((r.data[(y * w + x) * 4 + 3].toInt() and 0xFF) > 8) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
    assertTrue("${case.id} 卡片無不透明像素", maxX >= 0)
    val bw = (maxX - minX + 1).toDouble() / w
    val bh = (maxY - minY + 1).toDouble() / h
    assertTrue("${case.id} 外框寬 $bw 不在 [0.5,0.95]", bw in 0.5..0.95)
    assertTrue("${case.id} 外框高 $bh 不在 [0.6,0.95]", bh in 0.6..0.95)
    assertTrue("${case.id} 耳朵頂端 minY=$minY 過低（零件縮小散開？）", minY < h * 0.2)
    assertTrue("${case.id} 腳掌底端 maxY=$maxY 過高（零件縮小散開？）", maxY > h * 0.8)
  }

  /** linework 不被毛色汙染：眼框槽位（僅線稿）之輸出不得隨毛色／花色而變。 */
  @Test(timeout = HEAVY_TIMEOUT)
  fun lineworkIsNotTintedByFurColor() {
    assumeTrue(engine != null)
    val mine = HashMap<String, ByteArray>()
    engine!!.composeStageSlots("golden-lw", case.appearance) { slot, img ->
      if (slot.startsWith("slot_eye_socket")) mine[slot] = img.data
    }
    assertTrue(mine.isNotEmpty())
    val ref = engine!!.let { e ->
      val plain = case.appearance.copy(coatPattern = "solid", primaryHex = "#102030", secondaryHex = null)
      val m = HashMap<String, ByteArray>()
      e.composeStageSlots("golden-lw-ref", plain) { slot, img -> if (slot.startsWith("slot_eye_socket")) m[slot] = img.data }
      m
    }
    for ((slot, data) in mine) {
      assertEquals("$slot 線稿受毛色影響", 0, maxErr(data, ref.getValue(slot)))
    }
  }
}
