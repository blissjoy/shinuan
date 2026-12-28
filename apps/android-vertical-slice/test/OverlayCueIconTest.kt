package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** #405 狀態圖示的選擇與位置。開發自測不等於獨立 QA 驗收。 */
class OverlayCueIconTest {
  private val screen = CatArea(0, 0, 1080, 2400)

  @Test fun showsFirstIconAndSleepOverrides() {
    assertEquals(null, cueIconName(emptyList(), sleeping = false))
    assertEquals("hospital", cueIconName(listOf("hospital", "water", "fish"), sleeping = false))
    assertEquals("sleep_zzz", cueIconName(emptyList(), sleeping = true))
  }

  @Test fun sitsAtUpperRightAndFollowsCat() {
    assertEquals(CatArea(911, 887, 1247, 1223), cueIconArea(100, 1000, 1024, 44, CatArea(0, 0, 4000, 4000)))
    val a = cueIconArea(100, 1000, 512, 144, screen)
    val b = cueIconArea(130, 1040, 512, 144, screen)
    assertEquals(a.left + 30, b.left)
    assertEquals(a.top + 40, b.top)
  }

  @Test fun staysOnScreenAndAvoidsEarsAtRightEdge() {
    val a = cueIconArea(1080 - 384, 1000, 384, 144, screen)
    assertEquals(1080, a.right)
    assertTrue("底邊在貓身上緣以上", a.bottom <= 1000 + 144 * 384 / 1024)
    for (x in listOf(0, 696)) for (y in listOf(0, 2400 - 384)) {
      val r = cueIconArea(x, y, 384, 144, screen)
      assertTrue("$r", r.left >= 0 && r.top >= 0 && r.right <= 1080 && r.bottom <= 2400)
    }
  }
}
