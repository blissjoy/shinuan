package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** 回家通知的時機與夜間靜音（PRD §8.B.4 第 10 點）。開發自測不等於獨立 QA 驗收。 */
class HomeNoticeTest {
  @Test
  fun `只有自己回家吃喝且 App 不在前景才通知`() {
    assertTrue(HomeNotice.isNeeded("self-feeding", appInForeground = false))
    assertFalse(HomeNotice.isNeeded("self-feeding", appInForeground = true))
    for (reason in listOf("stopped", "called", "toy")) assertFalse(HomeNotice.isNeeded(reason, appInForeground = false))
  }

  @Test
  fun `23 點到 7 點前靜音`() {
    assertEquals(listOf(0, 1, 2, 3, 4, 5, 6, 23), (0..23).filter(HomeNotice::isQuiet))
  }
}
