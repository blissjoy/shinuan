package com.shinuan.vslice.overlay

import com.shinuan.vslice.overlay.bridge.BridgeReturnHome

/** 自己回家（吃喝或玩球）的離開時機（PRD §8.B.4 第 6 點、§8.B.5 第 7 點，#370）：等玩家放開與 Priority 90 結束，一次放養只成立一次。 */
internal class HomeReturnGate {
  private var leaveAtMs: Long? = null
  private var left = false

  var forToy = false
    private set

  /** 回覆未帶 [returnHome] 時保留先前收到的要求；[endsAtMs] 為目前動作結束的 uptime。 */
  fun onReply(returnHome: BridgeReturnHome?, endsAtMs: Long?, toy: Boolean = false) {
    leaveAtMs = when (returnHome) {
      null -> return
      BridgeReturnHome.NOW -> 0L
      BridgeReturnHome.AFTER_ACTION -> endsAtMs ?: 0L
    }
    forToy = toy
  }

  /** 每幀詢問；只在該離開的那一次回 true。 */
  fun shouldLeave(nowMs: Long, touching: Boolean): Boolean {
    val at = leaveAtMs ?: return false
    if (left || touching || nowMs < at) return false
    left = true
    return true
  }
}
