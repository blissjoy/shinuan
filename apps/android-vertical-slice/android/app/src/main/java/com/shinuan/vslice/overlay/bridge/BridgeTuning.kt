package com.shinuan.vslice.overlay.bridge

/** #325 PR-2c：橋接客戶端時間常數（契約 §7.3、§9；D-263-13、D-263-18、D-263-61 P-9 B）。 */
internal object BridgeTuning {
  /** 回覆逾時門檻（單調時鐘）。 */
  const val TIMEOUT_MS = 150L
  /** 連續逾時幾次即降級。 */
  const val TIMEOUTS_TO_DEGRADE = 3
  /** 最後一個含刺激的請求，遲到回覆仍可套用的上限（自送出起算）。 */
  const val LATE_APPLY_MS = 1500L
  /** 降級期間的探測間隔。 */
  const val PROBE_INTERVAL_MS = 2000L
  /** 正常時的詢問間隔。 */
  const val TICK_INTERVAL_MS = 1000L
}
