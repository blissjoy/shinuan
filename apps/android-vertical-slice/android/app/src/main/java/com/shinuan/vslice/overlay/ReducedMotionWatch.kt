package com.shinuan.vslice.overlay

/**
 * 放養期間監聽系統「移除動畫」（#292）；開啟或關閉都立即套用，不必重新放養。只在主執行緒使用。
 *
 * @param read 目前是否移除動畫；讀不到時由呼叫端決定預設值。
 * @param subscribe 註冊監聽，設定改變時呼叫傳入的函式；回傳取消註冊的函式。
 * @param apply 套用目前的值；值沒變也可能呼叫。
 */
internal class ReducedMotionWatch(
  private val read: () -> Boolean,
  private val subscribe: (onChange: () -> Unit) -> () -> Unit,
  private val apply: (Boolean) -> Unit,
  private val onError: (Throwable) -> Unit = {},
) {
  private var cancel: (() -> Unit)? = null

  /** 可重複呼叫，只註冊一次。註冊失敗時仍可用 [refresh] 補讀。 */
  fun start() {
    if (cancel != null) return
    cancel = runCatching { subscribe(::refresh) }.onFailure(onError).getOrDefault {}
    refresh() // 先註冊再讀，兩者之間的改變不會漏掉
  }

  /** 重讀並套用；未啟動或已停止時不動作（停止後才送達的通知也不生效）。 */
  fun refresh() {
    if (cancel != null) apply(read())
  }

  /** 可重複呼叫。 */
  fun stop() {
    val c = cancel ?: return
    cancel = null
    runCatching(c).onFailure(onError)
  }
}
