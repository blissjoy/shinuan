package com.shinuan.pngcodec.compositor

import com.shinuan.pngcodec.compositor.CompositorConstants as C
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.Assert.assertEquals as eq
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

/** 合成核心之單元測試（合成母片；開發自測，不等於獨立 QA 驗收）。 */
class NativeCompositorEngineTest {

  /** 以純色合成之 1024 母片來源，可選擇在載入時阻塞以測試取消。 */
  private class FakeSource(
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
}
