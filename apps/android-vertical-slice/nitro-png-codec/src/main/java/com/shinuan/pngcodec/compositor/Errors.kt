package com.shinuan.pngcodec.compositor

/** 明確錯誤碼（不靜默回退）。後續 Nitro 層可直接以 [CompositorException.code] 對映。 */
object CompositorErrorCodes {
  /** 任務被 cancelGroup 取消（佇列中立即拒絕，或執行中於母片層之間協作中止）。JS 端應靜默吞掉。 */
  const val CANCELLED = "ERR_COMPOSE_CANCELLED"
  const val INVALID_INPUT = "ERR_COMPOSE_INVALID_INPUT"
  const val ASSET_MISSING = "ERR_COMPOSE_ASSET_MISSING"
  const val ASSET_DECODE = "ERR_COMPOSE_ASSET_DECODE"
  const val INTERNAL = "ERR_COMPOSE_INTERNAL"
}

open class CompositorException(val code: String, message: String, cause: Throwable? = null) : RuntimeException(message, cause)

/** [wasRunning]：true 表示執行中於母片層之間中止；false 表示佇列中尚未開始即被拒絕。 */
class CompositorCancelledException(val groupId: String?, val wasRunning: Boolean) :
  CompositorException(
    CompositorErrorCodes.CANCELLED,
    "合成任務已取消（group=${groupId ?: "-"}，${if (wasRunning) "執行中中止" else "佇列中拒絕"}）",
  )

/** 協作式取消旗標；於母片層之間（載入每張母片前、每個槽位前）檢查。 */
class CancelToken {
  @Volatile
  var isCancelled: Boolean = false
    private set

  @Volatile
  var groupId: String? = null

  fun cancel() {
    isCancelled = true
  }

  fun throwIfCancelled() {
    if (isCancelled) throw CompositorCancelledException(groupId, true)
  }

  companion object {
    /** 永不取消（同步呼叫／測試用）。 */
    val NONE: CancelToken = CancelToken()
  }
}
