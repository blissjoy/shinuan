package com.shinuan.vslice.overlay.motion

import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test

/**
 * #324 PR-2 批 2（D-263-52 P-1、P-4）：mulberry32 向量完全相等（不用容差），向量由 TS game-core PRNG 產生。
 */
class MotionRandomVectorTest {
  private fun vectors(): List<Map<String, Any?>> {
    val file = File("../../../../tests/fixtures/behavior-layer/prng/mulberry32-vectors.json")
    val root = MiniJson.obj(MiniJson.parse(file.readText(Charsets.UTF_8)))
    assertEquals("mulberry32-v1", root["algorithm"])
    return MiniJson.arr(root["cases"]).map { MiniJson.obj(it) }
  }

  @Test
  fun vectorsMatchExactly() {
    val cases = vectors()
    assertEquals(4, cases.size)
    for (c in cases) {
      val seed = c["seed"] as String
      val hash = (c["fnv1a32"] as Double).toLong()
      assertEquals("fnv1a32($seed)", hash, fnv1a32(seed))
      val uint32 = MiniJson.arr(c["uint32"]).map { it as Double }
      val doubles = MiniJson.arr(c["doubles"]).map { it as Double }
      assertEquals(16, doubles.size)
      assertEquals(16, uint32.size)
      val raw = Mulberry32(hash.toInt())
      val seeded = if (seed.isNotEmpty()) createSeededMotionRandom(seed) else null
      for (i in 0 until 16) {
        val v = raw.next()
        assertEquals("seed=$seed doubles[$i]", doubles[i], v, 0.0)
        assertEquals("seed=$seed uint32[$i]", uint32[i], v * 4294967296.0, 0.0)
        if (seeded != null) assertEquals("seed=$seed seeded[$i]", doubles[i], seeded.next(), 0.0)
      }
    }
  }

  @Test
  fun seedMustBeNonEmptyAscii() {
    for (bad in listOf("", "種子")) {
      try {
        createSeededMotionRandom(bad)
        fail("應拒絕種子：$bad")
      } catch (_: IllegalArgumentException) {
        // 預期
      }
    }
  }
}
