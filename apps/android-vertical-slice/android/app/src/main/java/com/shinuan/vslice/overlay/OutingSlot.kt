package com.shinuan.vslice.overlay

/** 出門判定時段（#370；PRD §8.B.4）。長度與 Game Core `HOME_DOOR_SLOT_MS` 相同，由 overlay-manifest.test.ts 比對。 */
object OutingSlot {
  const val SLOT_MS = 1_800_000L

  /** 自己回家吃喝後，從貓離開畫面到可以再出門的時間（#405）。 */
  const val OUT_AGAIN_DELAY_MS = 60_000L

  /** 距離下一個時段開始的毫秒數（1..SLOT_MS）。 */
  fun msUntilNext(nowMs: Long): Long = SLOT_MS - nowMs.mod(SLOT_MS)
}
