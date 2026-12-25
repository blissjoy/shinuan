package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Test

/** #370：背景計時的時段計算。開發自測不等於獨立 QA 驗收。 */
class OutingSlotTest {
  private val start = 1_000_000L * OutingSlot.SLOT_MS

  @Test
  fun `時段中途：排到下一個時段開始`() {
    assertEquals(OutingSlot.SLOT_MS - 1, OutingSlot.msUntilNext(start + 1))
    assertEquals(OutingSlot.SLOT_MS / 2, OutingSlot.msUntilNext(start + OutingSlot.SLOT_MS / 2))
  }

  @Test
  fun `時段最後一毫秒：1 毫秒後`() {
    assertEquals(1L, OutingSlot.msUntilNext(start - 1))
  }

  @Test
  fun `剛好在時段開始：排整個時段，不會是 0`() {
    assertEquals(OutingSlot.SLOT_MS, OutingSlot.msUntilNext(start))
  }

  @Test
  fun `時鐘早於 1970：仍為正數`() {
    assertEquals(1L, OutingSlot.msUntilNext(-1))
  }
}
