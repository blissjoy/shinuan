package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Test

/** App 沒收到的回家紀錄（PRD §8.D.1）。開發自測不等於獨立 QA 驗收。 */
class PendingReturnsTest {
  @Test
  fun `回家原因依序留下貓、原因與時間`() {
    var stored = PendingReturns.append("", "k-1", "self-feeding", 1_000L)
    stored = PendingReturns.append(stored, "k-1", "drag-home", 2_000L)
    stored = PendingReturns.append(stored, "k-2", "notification-stop", 3_000L)
    assertEquals(
      listOf(
        PendingReturns.Entry("k-1", "self-feeding", 1_000L),
        PendingReturns.Entry("k-1", "drag-home", 2_000L),
        PendingReturns.Entry("k-2", "notification-stop", 3_000L),
      ),
      PendingReturns.parse(stored),
    )
  }

  @Test
  fun `自己回家玩球也留下`() {
    val stored = PendingReturns.append("", "k-1", "self-toy", 5L)
    assertEquals(listOf(PendingReturns.Entry("k-1", "self-toy", 5L)), PendingReturns.parse(stored))
  }

  @Test
  fun `不算回家的停止與沒有貓時不記`() {
    for (reason in listOf("js-stop", "stopped", "permission-revoked", "window-failed")) {
      assertEquals("", PendingReturns.append("", "k-1", reason, 1L))
    }
    assertEquals("", PendingReturns.append("", null, "self-feeding", 1L))
  }

  @Test
  fun `壞掉的行略過，超過上限只留最新`() {
    assertEquals(emptyList<PendingReturns.Entry>(), PendingReturns.parse("亂碼\nk\tself-feeding\tx"))
    var stored = ""
    for (i in 1..201) stored = PendingReturns.append(stored, "k", "self-feeding", i.toLong())
    assertEquals((2L..201L).toList(), PendingReturns.parse(stored).map { it.at })
  }

  @Test
  fun `寫進日記後只清到讀取的那筆，之後才回家的留著`() {
    var stored = ""
    for (i in 1..3) stored = PendingReturns.append(stored, "k", "self-feeding", i.toLong())
    assertEquals(listOf(3L), PendingReturns.parse(PendingReturns.dropThrough(stored, 2L)).map { it.at })
    assertEquals("", PendingReturns.dropThrough(stored, 3L))
  }
}
