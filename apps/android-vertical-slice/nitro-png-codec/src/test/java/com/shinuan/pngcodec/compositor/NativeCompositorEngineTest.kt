package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.Assert.assertEquals as eq
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** 合成核心之單元測試（合成母片；開發自測，不等於獨立 QA 驗收）。 */
class NativeCompositorEngineTest {

  /** 以純色合成之 1024 母片來源，可選擇在載入時阻塞以測試取消。 */
  internal class FakeSource(
    private val gate: CountDownLatch? = null,
    private val entered: CountDownLatch? = null,
  ) : MasterSource {
    val loads = AtomicInteger()
    private val names: List<String>

    init {
      val l = ArrayList<String>()
      fun fur(part: String, variant: String) {
        l.add(C.layerKey(part, variant, "fur_base")); l.add(C.layerKey(part, variant, "linework"))
      }
      fur("head", C.BASELINE_HEAD)
      fur("ear_L", C.BASELINE_EARS); fur("ear_R", C.BASELINE_EARS)
      fur("body_torso", C.BASELINE_BODY)
      for (p in listOf("arm_L", "arm_R", "leg_L", "leg_R")) fur(p, C.FIXED_LIMB)
      fur("tail", C.BASELINE_TAIL)
      l.add(C.layerKey("eye_socket_L", C.BASELINE_EYES, "linework"))
      l.add(C.layerKey("eye_socket_R", C.BASELINE_EYES, "linework"))
      for (p in listOf("eye_iris")) { l.add(C.layerKey(p, C.FIXED_IRIS, "base")); l.add(C.layerKey(p, C.FIXED_IRIS, "pupil_highlight")) }
      l.add(C.layerKey("nose", C.FIXED_NOSE, "base")); l.add(C.layerKey("nose", C.FIXED_NOSE, "linework"))
      l.add(C.layerKey("paw_pad", C.FIXED_PAW_PAD, "base"))
      names = l
    }

    override val layerNames: Collection<String> get() = names

    override fun loadRgba(layerName: String): RgbaImage {
      loads.incrementAndGet()
      entered?.countDown()
      gate?.await(5, TimeUnit.SECONDS)
      val n = MASTER_RESOLUTION
      val d = ByteArray(n * n * 4)
      val isLine = layerName.endsWith("linework") || layerName.endsWith("pupil_highlight")
      var i = 0
      while (i < d.size) {
        d[i] = 128.toByte(); d[i + 1] = 128.toByte(); d[i + 2] = 128.toByte()
        d[i + 3] = if (isLine) 0 else 255.toByte()
        i += 4
      }
      return RgbaImage(n, n, d)
    }
  }

  private val appearance = CatAppearance(
    head = C.BASELINE_HEAD, ears = C.BASELINE_EARS, eyes = C.BASELINE_EYES, body = C.BASELINE_BODY,
    tail = C.BASELINE_TAIL, coatPattern = "solid", pupilColor = "amber",
    primaryHex = "#C08040", secondaryHex = null,
  )

  @Test
  fun cardCompositionReturnsOpaqueCacheKeyAndImage() {
    NativeCompositorEngine(FakeSource()).use { e ->
      val r = e.composeCard("opaque:key/1", appearance)
      assertEquals("opaque:key/1", r.cacheKey)
      assertEquals(256, r.image.width)
      assertEquals(256 * 256 * 4, r.image.data.size)
      assertTrue(r.image.data.any { it.toInt() != 0 })
    }
  }

  @Test
  fun tintPlanIsSingletonAcrossComposes() {
    NativeCompositorEngine(FakeSource()).use { e ->
      e.composeCard("a", appearance)
      val pool = e.pool(NativeCompositorEngine.CARD_RESOLUTION)
      val built = pool.planBuildCount
      e.composeCard("b", appearance.copy(primaryHex = "#204060"))
      assertEquals(built, pool.planBuildCount)
    }
  }

  @Test
  fun stageStreamsSeventeenSlotsInOrder() {
    NativeCompositorEngine(FakeSource()).use { e ->
      val seen = ArrayList<String>()
      e.composeStageSlots("k", appearance) { s, _ -> seen.add(s) }
      eq(C.SLOT_NAMES, seen)
      eq(17, seen.size)
    }
  }

  @Test
  fun poseSlotsAreSevenInTsOrderWithAssetIds18To24() {
    eq(
      listOf(
        "slot_pose_sleep_curl", "slot_pose_jump_leap", "slot_pose_belly_roll",
        "slot_pose_loaf", "slot_pose_play", "slot_pose_side_sleep", "slot_pose_stretch",
      ),
      C.POSE_SLOT_NAMES,
    )
    eq(24, C.ALL_STAGE_SLOT_NAMES.size)
    eq("slot_pose_stretch", C.ALL_STAGE_SLOT_NAMES[23])
    eq("pose_loaf", C.POSE_SLOT_VARIANTS.getValue("slot_pose_loaf"))
    eq("pose_side_sleep", C.POSE_SLOT_VARIANTS.getValue("slot_pose_side_sleep"))
  }

  @Test
  fun groomSlotsFollowPosesWithAssetIds54To56() {
    val groom = listOf("slot_pose_groom_face", "slot_pose_groom_chest", "slot_pose_groom_leg")
    eq(groom, C.GROOM_SLOT_NAMES)
    eq(listOf(54, 55, 56), groom.map { C.GROOM_SLOT_ASSET_IDS.getValue(it) })
    eq(C.ALL_STAGE_SLOT_NAMES + groom, C.POSED_STAGE_SLOT_NAMES)
    eq(groom.map { it.removePrefix("slot_") }, C.POSED_BODY_SLOTS.values.drop(7))
  }

  @Test
  fun poseMastersAreAllOrNothingIncludingGroom() {
    fun check(variants: Collection<String>): Boolean {
      val names = variants.flatMap { listOf(C.layerKey("body_torso", it, "fur_base"), C.layerKey("body_torso", it, "linework")) }
      val source = object : MasterSource {
        override val layerNames: Collection<String> = names
        override fun loadRgba(layerName: String): RgbaImage = error("不應解碼 $layerName")
      }
      return NativeCompositorEngine(source).use { it.hasPoseMasters() }
    }
    eq(false, check(emptyList()))
    eq(true, check(C.POSED_BODY_SLOTS.values))
    for (partial in listOf(C.POSE_SLOT_VARIANTS.values, C.GROOM_SLOT_VARIANTS.values, C.POSED_BODY_SLOTS.values - "pose_groom_leg")) {
      try {
        check(partial); fail("應拋出缺素材")
      } catch (ex: CompositorException) {
        eq(CompositorErrorCodes.ASSET_MISSING, ex.code)
      }
    }
  }

  @Test
  fun queuedTasksAreRejectedWithCancelCodeAndRunningAborts() {
    val gate = CountDownLatch(1)
    val started = CountDownLatch(2)
    CompositorScheduler().use { e ->
      // 兩個執行中工作佔滿並發上限
      val blocker = { t: CancelToken -> started.countDown(); gate.await(5, TimeUnit.SECONDS); t.throwIfCancelled(); 1 }
      val r1 = e.submit("g-run", blocker)
      val r2 = e.submit("g-run", blocker)
      assertTrue(started.await(5, TimeUnit.SECONDS))
      val q = e.submit("g-queue") { 1 }
      val (queued, running) = e.cancelGroup("g-queue")
      eq(1, queued); eq(0, running)
      try {
        q.get(2, TimeUnit.SECONDS); fail("應被拒絕")
      } catch (ex: ExecutionException) {
        val c = ex.cause as CompositorCancelledException
        eq(CompositorErrorCodes.CANCELLED, c.code)
        assertTrue(!c.wasRunning)
      }
      val (q2, run2) = e.cancelGroup("g-run")
      eq(0, q2); eq(2, run2)
      gate.countDown()
      for (f in listOf(r1, r2)) {
        try {
          f.get(5, TimeUnit.SECONDS); fail("執行中任務應於層間中止")
        } catch (ex: ExecutionException) {
          eq(CompositorErrorCodes.CANCELLED, (ex.cause as CompositorException).code)
        }
      }
    }
  }

  @Test
  fun concurrencyNeverExceedsTwo() {
    val cur = AtomicInteger()
    val max = AtomicInteger()
    CompositorScheduler().use { sch ->
      val fs = (1..6).map {
        sch.submit("g$it") {
          val n = cur.incrementAndGet()
          max.updateAndGet { m -> Math.max(m, n) }
          Thread.sleep(100)
          cur.decrementAndGet()
        }
      }
      fs.forEach { it.get(10, TimeUnit.SECONDS) }
    }
    eq(2, max.get())
    eq(2, CompositorScheduler.MAX_CONCURRENCY)
  }

  @Test
  fun runningCardAbortsBetweenLayers() {
    val gate = CountDownLatch(1)
    val entered = CountDownLatch(1)
    val src = FakeSource(gate, entered)
    NativeCompositorEngine(src).use { e ->
      val f = e.submitCard("g", "k", appearance)
      assertTrue(entered.await(5, TimeUnit.SECONDS))
      eq(1, e.cancelGroup("g").second)
      gate.countDown()
      try {
        f.get(10, TimeUnit.SECONDS); fail("應於母片層之間中止")
      } catch (ex: ExecutionException) {
        eq(CompositorErrorCodes.CANCELLED, (ex.cause as CompositorException).code)
      }
      assertTrue(src.loads.get() < 10)
    }
  }

  // ---- #340 1A：舞台合成結束後釋放 1024 母片池 ----

  /** 像素多樣（Alpha 含 0／255／中間值）且含花色遮罩之 1024 母片來源；內容由圖層名稱與位置決定，可重現。 */
  private class PatternSource(private val poses: Boolean = false, private val poseMasks: Boolean = true) : MasterSource {
    private val names: List<String>

    init {
      val l = ArrayList<String>()
      val masks = listOf("mask_colorpoint", "mask_tabby_mackerel", "mask_bicolor_tuxedo", "mask_calico_patch_a", "mask_calico_patch_b", "mask_starry_rare")
      fun fur(part: String, variant: String) {
        l.add(C.layerKey(part, variant, "fur_base")); l.add(C.layerKey(part, variant, "linework"))
        if (poseMasks || !variant.startsWith("pose_")) for (m in masks) l.add(C.layerKey(part, variant, m))
      }
      fur("head", C.BASELINE_HEAD)
      fur("ear_L", C.BASELINE_EARS); fur("ear_R", C.BASELINE_EARS)
      fur("body_torso", C.BASELINE_BODY)
      if (poses) for (v in C.POSED_BODY_SLOTS.values) fur("body_torso", v)
      for (p in listOf("arm_L", "arm_R", "leg_L", "leg_R")) fur(p, C.FIXED_LIMB)
      fur("tail", C.BASELINE_TAIL)
      l.add(C.layerKey("eye_socket_L", C.BASELINE_EYES, "linework"))
      l.add(C.layerKey("eye_socket_R", C.BASELINE_EYES, "linework"))
      l.add(C.layerKey("eye_iris", C.FIXED_IRIS, "base")); l.add(C.layerKey("eye_iris", C.FIXED_IRIS, "pupil_highlight"))
      l.add(C.layerKey("nose", C.FIXED_NOSE, "base")); l.add(C.layerKey("nose", C.FIXED_NOSE, "linework"))
      l.add(C.layerKey("paw_pad", C.FIXED_PAW_PAD, "base")); l.add(C.layerKey("paw_pad", C.FIXED_PAW_PAD, "mottle_mask"))
      names = l
    }

    override val layerNames: Collection<String> get() = names

    override fun loadRgba(layerName: String): RgbaImage {
      val n = MASTER_RESOLUTION
      val d = ByteArray(n * n * 4)
      val seed = layerName.hashCode()
      for (p in 0 until n * n) {
        var h = p * -0x61c88647 + seed
        h = h xor (h ushr 15); h *= 0x2c1b3c6d; h = h xor (h ushr 12)
        val o = p * 4
        d[o] = h.toByte(); d[o + 1] = (h shr 8).toByte(); d[o + 2] = (h shr 16).toByte()
        // Alpha：約 1/4 為 0、1/4 為 255、其餘中間值（覆蓋純色／混合／略過三種路徑）
        d[o + 3] = when ((h ushr 24) and 3) { 0 -> 0.toByte(); 1 -> 255.toByte(); else -> (h ushr 25).toByte() }
      }
      return RgbaImage(n, n, d)
    }
  }

  private fun stageBytes(e: NativeCompositorEngine, a: CatAppearance): LinkedHashMap<String, ByteArray> {
    val m = LinkedHashMap<String, ByteArray>()
    e.composeStageSlots("k", a) { s, img -> m[s] = img.data }
    return m
  }

  private fun assertSameSlots(expected: Map<String, ByteArray>, actual: Map<String, ByteArray>) {
    eq(expected.keys.toList(), actual.keys.toList())
    for ((s, bytes) in expected) assertArrayEquals("槽位 $s 像素不一致", bytes, actual.getValue(s))
  }

  @Test
  fun stagePoolIsReleasedAfterSuccessfulCompose() {
    NativeCompositorEngine(FakeSource()).use { e ->
      e.composeCard("c", appearance)
      val cardPlans = e.residentPlanCount(NativeCompositorEngine.CARD_RESOLUTION)
      assertTrue(cardPlans > 0)
      var duringCompose = 0
      e.composeStageSlots("k", appearance) { s, _ ->
        if (s == C.SLOT_NAMES.last()) duringCompose = e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION)
      }
      assertTrue("合成期間 1024 池應有計畫", duringCompose > 0)
      eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
      // 256 卡片池不受影響
      eq(cardPlans, e.residentPlanCount(NativeCompositorEngine.CARD_RESOLUTION))
    }
  }

  @Test
  fun stagePoolIsReleasedAfterFailedCompose() {
    NativeCompositorEngine(FakeSource()).use { e ->
      var duringCompose = 0
      try {
        e.composeStageSlots("k", appearance) { s, _ ->
          if (s == "slot_nose") {
            duringCompose = e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION)
            throw IllegalStateException("模擬寫檔失敗")
          }
        }
        fail("應拋出失敗")
      } catch (ex: IllegalStateException) {
        eq("模擬寫檔失敗", ex.message)
      }
      assertTrue(duringCompose > 0)
      eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
    }
  }

  @Test
  fun stagePoolIsReleasedAfterCancelledCompose() {
    NativeCompositorEngine(FakeSource()).use { e ->
      var duringCompose = 0
      val f = e.submitStageSlots("g-stage", "k", appearance) { s, _ ->
        if (s == "slot_nose") {
          duringCompose = e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION)
          eq(1, e.cancelGroup("g-stage").second)
        }
      }
      try {
        f.get(30, TimeUnit.SECONDS); fail("應於層間中止")
      } catch (ex: ExecutionException) {
        eq(CompositorErrorCodes.CANCELLED, (ex.cause as CompositorException).code)
      }
      assertTrue(duringCompose > 0)
      eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
    }
  }

  /** #340：27 槽合成途中不得累積毛皮計畫（只留虹膜／鼻／肉墊 3 個特徵計畫），且每個計畫仍只建一次。 */
  @Test
  fun stageComposeDoesNotAccumulateFurPlans() {
    NativeCompositorEngine(PatternSource(poses = true)).use { e ->
      val resident = LinkedHashMap<String, Int>()
      var built = 0
      val a = appearance.copy(coatPattern = "tabby_mackerel", secondaryHex = "#402010")
      e.composeStageSlots("k", a, includePoseSlots = true) { s, _ ->
        resident[s] = e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION)
        built = e.pool(NativeCompositorEngine.STAGE_RESOLUTION).planBuildCount
      }
      eq(C.POSED_STAGE_SLOT_NAMES, resident.keys.toList())
      eq(0, resident.getValue("slot_head"))
      eq(2, resident.getValue("slot_body_torso")) // 虹膜＋鼻
      eq(3, resident.getValue("slot_pose_stretch"))
      assertTrue("常駐計畫數：$resident", resident.values.all { it <= 3 })
      // 毛皮 9（頭、雙耳、身體、四肢、尾）＋姿勢 7＋理毛 3＋特徵 3
      eq(22, built)
      eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
    }
  }

  /** #340：槽位於計畫建好後才失敗，且另一合成仍佔用池（不會整池移除）時，毛皮計畫也不得殘留。 */
  @Test
  fun failedComposeDoesNotLeaveFurPlansWhilePoolIsShared() {
    NativeCompositorEngine(PatternSource(poses = true, poseMasks = false)).use { e ->
      val paused = CountDownLatch(1)
      val resume = CountDownLatch(1)
      val fa = e.submitStageSlots("ga", "a", appearance) { s, _ ->
        if (s == "slot_nose") { paused.countDown(); resume.await(60, TimeUnit.SECONDS) }
      }
      try {
        assertTrue(paused.await(30, TimeUnit.SECONDS))
        val done = ArrayList<String>()
        try {
          // 姿勢母片缺花色遮罩：colorpoint 於取得第一個姿勢計畫之後才拋錯
          e.composeStageSlots("b", appearance.copy(coatPattern = "colorpoint", secondaryHex = "#302820"), includePoseSlots = true) { s, _ -> done.add(s) }
          fail("應拋出失敗")
        } catch (ex: NoSuchElementException) {
          eq(C.SLOT_NAMES, done)
        }
        // 只剩虹膜／鼻／肉墊；A 仍在合成，池未整池移除
        eq(3, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
      } finally {
        resume.countDown()
      }
      fa.get(60, TimeUnit.SECONDS)
      eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
    }
  }

  @Test
  fun stagePixelsAfterReleaseAndRebuildAreByteIdentical() {
    NativeCompositorEngine(PatternSource()).use { e ->
      for (a in listOf(
        appearance.copy(coatPattern = "tabby_mackerel", secondaryHex = "#402010"),
        appearance.copy(coatPattern = "calico", secondaryHex = "#201008"),
        appearance.copy(coatPattern = "colorpoint", secondaryHex = "#302820"),
      )) {
        val first = stageBytes(e, a)
        eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
        val rebuilt = stageBytes(e, a)
        eq(17, rebuilt.size)
        assertSameSlots(first, rebuilt)
      }
    }
  }

  @Test
  fun concurrentStageComposesShareThePoolAndOnlyLastFinisherReleases() {
    NativeCompositorEngine(PatternSource()).use { ref ->
      val a = appearance.copy(coatPattern = "tabby_mackerel", secondaryHex = "#402010")
      val b = appearance.copy(coatPattern = "calico", secondaryHex = "#201008")
      val refA = stageBytes(ref, a)
      val refB = stageBytes(ref, b)
      NativeCompositorEngine(PatternSource()).use { e ->
        val gotA = LinkedHashMap<String, ByteArray>()
        val gotB = LinkedHashMap<String, ByteArray>()
        val aPaused = CountDownLatch(1)
        val bDone = CountDownLatch(1)
        val residentAfterB = AtomicInteger(-1)
        val waited = AtomicBoolean(false)
        val fa = e.submitStageSlots("ga", "a", a) { s, img ->
          gotA[s] = img.data
          if (s == C.SLOT_NAMES[4]) {
            aPaused.countDown()
            // A 停在合成中途，待 B 完整跑完（B 結束時不得釋放 A 正在使用的池）
            waited.set(bDone.await(30, TimeUnit.SECONDS))
            residentAfterB.set(e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
          }
        }
        assertTrue(aPaused.await(30, TimeUnit.SECONDS))
        val fb = e.submitStageSlots("gb", "b", b) { s, img -> gotB[s] = img.data }
        fb.get(60, TimeUnit.SECONDS)
        bDone.countDown()
        fa.get(60, TimeUnit.SECONDS)
        assertTrue(waited.get())
        assertTrue("B 結束時 A 仍在合成，1024 池不得被釋放", residentAfterB.get() > 0)
        eq(0, e.residentPlanCount(NativeCompositorEngine.STAGE_RESOLUTION))
        assertSameSlots(refA, gotA)
        assertSameSlots(refB, gotB)
      }
    }
  }
}
