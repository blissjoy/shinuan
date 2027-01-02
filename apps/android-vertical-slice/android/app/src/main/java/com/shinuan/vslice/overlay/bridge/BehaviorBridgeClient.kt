package com.shinuan.vslice.overlay.bridge

/*
 * #325 PR-2c：懸浮窗行為橋接客戶端（設計稿 §2.3、§4；契約 §7.2、§7.3、§9）。
 * 純 JVM、依賴全部注入；不含任何 L1 規則。非執行緒安全：只能在主執行緒呼叫。
 */

internal enum class BridgeMode { NORMAL, DEGRADED }

/** 依判定順序排列；`INVALID` 為缺欄或型別錯誤。 */
internal enum class BridgeDropReason { INVALID, SCHEMA_VERSION, SESSION_MISMATCH, NOT_NEWER, TIMED_OUT, SUPERSEDED }

internal sealed class BridgeReplyOutcome {
  /** 截止時間皆為單調時鐘（`uptimeMs`）；null＝不排程。 */
  data class Applied(
    val reply: BridgeReply,
    val endsAtUptimeMs: Long?,
    val riveFollowUpAtUptimeMs: Long?,
  ) : BridgeReplyOutcome()

  data class Dropped(val reason: BridgeDropReason) : BridgeReplyOutcome()
}

internal class BehaviorBridgeClient(
  private val uptimeMs: () -> Long,
  private val wallMs: () -> Long,
  private val tzMinutes: (Long) -> Int,
  /** 回傳 false＝沒有 React 實例。 */
  private val send: (String) -> Boolean,
  private val log: (String) -> Unit,
  val sessionId: String = "overlay:${wallMs()}",
  /** 逐筆診斷（回覆與逾時，不含內容）；是否輸出由呼叫端決定。降級進出走 [log]。 */
  private val trace: (String) -> Unit = {},
) {
  var mode = BridgeMode.NORMAL
    private set
  private var clockFrozen = false

  /** 懸浮窗是否應走簡易模式（降級，或 App 端時鐘回退凍結中）。 */
  val simpleMode: Boolean get() = mode == BridgeMode.DEGRADED || clockFrozen

  private var latestSeq = 0L
  private var lastAppliedSeq = 0L
  private var lastStimulusSeq = 0L
  private var lastStimulusSentAt = 0L
  private var lastSentAt: Long? = null
  private var consecutiveTimeouts = 0

  /** 尚未回覆、尚未逾時：seq -> 送出時間。 */
  private val pending = LinkedHashMap<Long, Long>()

  /** 最近送出的請求：seq -> 單調時鐘送出時間，只供診斷計算 rtt（含已逾時者）。 */
  private val sentTimes = LinkedHashMap<Long, Long>()

  private var animEnd: Deadline? = null
  private var firedEndsAt: Long? = null
  private var followUp: Deadline? = null
  private var iconChange: Deadline? = null

  private data class Deadline(val wall: Long, val uptime: Long)

  /**
   * 送出一個請求，回傳 seq。降級期間只送探測（不帶刺激），其他請求丟棄、不累積補送，回傳 null。
   * `send` 回傳 false 時進入降級。
   */
  fun request(
    reason: BridgeRequestReason,
    stimuli: List<BridgeStimulus>,
    motion: BridgeMotion,
    affordances: BridgeAffordances,
    touching: Boolean? = null,
    appForeground: Boolean? = null,
  ): Long? {
    if (mode == BridgeMode.DEGRADED && reason != BridgeRequestReason.PROBE) return null
    val carried = if (reason == BridgeRequestReason.PROBE) emptyList() else stimuli.toList()
    val now = uptimeMs()
    val wall = wallMs()
    val seq = ++latestSeq
    val request = BridgeRequest(sessionId, seq, wall, tzMinutes(wall), reason, carried, motion, affordances, touching, appForeground)
    lastSentAt = now
    sentTimes[seq] = now
    if (sentTimes.size > TRACE_HISTORY) sentTimes.remove(sentTimes.keys.first())
    if (reason == BridgeRequestReason.ANIM_END) {
      firedEndsAt = animEnd?.wall
      animEnd = null
    }
    if (iconChangeDue(now)) iconChange = null
    if (!send(request.toJson())) {
      degrade("NO_REACT_INSTANCE")
      return seq
    }
    pending[seq] = now
    if (carried.isNotEmpty()) {
      lastStimulusSeq = seq
      lastStimulusSentAt = now
    }
    return seq
  }

  fun onReply(json: String): BridgeReplyOutcome {
    val reply = when (val parsed = BridgeProtocol.parseReply(json)) {
      is BridgeParseResult.Ok -> parsed.reply
      is BridgeParseResult.Invalid -> return drop(BridgeDropReason.INVALID)
      BridgeParseResult.SchemaMismatch -> {
        degrade("SCHEMA_VERSION")
        return drop(BridgeDropReason.SCHEMA_VERSION)
      }
    }
    val seq = reply.seq
    if (reply.sessionId != sessionId) return drop(BridgeDropReason.SESSION_MISMATCH) // 別次放養的 seq 不得對到本次的送出時間
    if (seq <= lastAppliedSeq) return drop(BridgeDropReason.NOT_NEWER, seq)
    val now = uptimeMs()
    val onTime = pending.remove(seq) != null
    if (!onTime && seq <= latestSeq) {
      val lateOk = seq == lastStimulusSeq && now - lastStimulusSentAt <= BridgeTuning.LATE_APPLY_MS
      if (!lateOk) return drop(BridgeDropReason.TIMED_OUT, seq)
    } else if (seq != latestSeq) {
      return drop(BridgeDropReason.SUPERSEDED, seq)
    }
    return apply(reply, now)
  }

  /** 每幀呼叫；回傳本次新逾時的 seq（呼叫端據此做本地頂替）。 */
  fun checkTimeouts(): List<Long> {
    val now = uptimeMs()
    val expired = pending.filterValues { now - it >= BridgeTuning.TIMEOUT_MS }.keys.toList()
    for (seq in expired) {
      pending.remove(seq)
      consecutiveTimeouts++
      trace("BRIDGE_TIMEOUT seq=$seq mode=$mode")
    }
    if (consecutiveTimeouts >= BridgeTuning.TIMEOUTS_TO_DEGRADE) degrade("TIMEOUTS")
    return expired
  }

  /** 此刻應由排程送出的請求；null＝不必送。觸碰、落地、拖曳結束由呼叫端立即呼叫 [request]。 */
  fun dueReason(): BridgeRequestReason? {
    val now = uptimeMs()
    val sentAt = lastSentAt
    if (mode == BridgeMode.DEGRADED) {
      return if (sentAt == null || now - sentAt >= BridgeTuning.PROBE_INTERVAL_MS) BridgeRequestReason.PROBE else null
    }
    val end = animEnd
    if (end != null && now >= end.uptime) return BridgeRequestReason.ANIM_END
    if (iconChangeDue(now)) return BridgeRequestReason.TICK
    return if (sentAt == null || now - sentAt >= BridgeTuning.TICK_INTERVAL_MS) BridgeRequestReason.TICK else null
  }

  private fun iconChangeDue(now: Long): Boolean = iconChange?.let { now >= it.uptime } == true

  private fun apply(reply: BridgeReply, now: Long): BridgeReplyOutcome {
    lastAppliedSeq = reply.seq
    consecutiveTimeouts = 0
    if (mode == BridgeMode.DEGRADED) {
      mode = BridgeMode.NORMAL
      log("BRIDGE_DEGRADED exit reason=REPLY")
    }
    clockFrozen = reply.clockState == BridgeClockState.ROLLBACK_FROZEN
    // 同一個 endsAt 只排一次：已排定者沿用，已送過 anim_end 者不再排。
    animEnd = reply.endsAt?.takeIf { it != firedEndsAt }?.let { deadline(animEnd, it, now) }
    followUp = reply.riveFollowUp?.let { deadline(followUp, it.atMs, now) }
    iconChange = reply.iconChangesAt?.let { deadline(iconChange, it, now) }
    traceReply(reply.seq, "true")
    return BridgeReplyOutcome.Applied(reply, animEnd?.uptime, followUp?.uptime)
  }

  /** 牆鐘時間換算成單調時鐘截止時間；同一牆鐘值沿用先前結果，牆鐘跳動不影響已排定者。 */
  private fun deadline(current: Deadline?, wall: Long, now: Long): Deadline =
    if (current != null && current.wall == wall) current
    else Deadline(wall, now + (wall - wallMs()).coerceAtLeast(0L))

  private fun degrade(reason: String) {
    if (mode == BridgeMode.DEGRADED) return
    mode = BridgeMode.DEGRADED
    log("BRIDGE_DEGRADED enter reason=$reason")
  }

  private fun drop(reason: BridgeDropReason, seq: Long? = null): BridgeReplyOutcome {
    traceReply(seq, "false reason=$reason")
    return BridgeReplyOutcome.Dropped(reason)
  }

  /** rtt 查不到（無 seq 或不屬於本次 session）時為 -1。 */
  private fun traceReply(seq: Long?, applied: String) {
    val sentAt = seq?.let { sentTimes[it] }
    val rtt = if (sentAt == null) -1L else uptimeMs() - sentAt
    trace("BRIDGE seq=${seq ?: -1L} rtt=$rtt applied=$applied mode=$mode")
  }

  private companion object {
    const val TRACE_HISTORY = 16
  }
}
