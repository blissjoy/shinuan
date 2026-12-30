package com.shinuan.vslice.overlay

import android.content.Context

/**
 * 貓回家時先記在本機，保留到 JS 取走（PRD §8.D.1）：App 程序不在時收不到回家事件，下次啟動用實際時間補進日記。
 * JS 有收到的也會留一筆，由日記的同類 10 分鐘合併去除重複。
 */
object PendingReturns {
  private const val PREFS = "shinuan_pending_returns"
  private const val KEY = "entries"
  private const val MAX = 200
  /** 與 overlay-bridge.ts 的 RETURN_REASONS 一致。 */
  private val REASONS = setOf("notification-stop", "drag-home", "self-feeding")

  data class Entry(val kittenId: String, val reason: String, val at: Long)

  /** 一筆一行、欄位以 tab 分隔；讀不懂的行略過。 */
  fun parse(stored: String): List<Entry> = stored.lineSequence().mapNotNull { line ->
    val parts = line.split('\t')
    val at = parts.getOrNull(2)?.toLongOrNull()
    if (parts.size == 3 && at != null) Entry(parts[0], parts[1], at) else null
  }.toList()

  /** 不算貓回家的停止原因、或不知道是哪隻貓時原樣返回；只留最新的 [MAX] 筆。 */
  fun append(stored: String, kittenId: String?, reason: String, at: Long): String {
    if (kittenId == null || reason !in REASONS) return stored
    return (parse(stored) + Entry(kittenId, reason, at)).takeLast(MAX).joinToString("\n") { "${it.kittenId}\t${it.reason}\t${it.at}" }
  }

  @Synchronized
  fun record(context: Context, kittenId: String?, reason: String, at: Long) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val stored = prefs.getString(KEY, null).orEmpty()
    val next = append(stored, kittenId, reason, at)
    if (next != stored) prefs.edit().putString(KEY, next).apply()
  }

  /** 取出全部並清掉。 */
  @Synchronized
  fun take(context: Context): List<Entry> {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val stored = prefs.getString(KEY, null) ?: return emptyList()
    prefs.edit().remove(KEY).apply()
    return parse(stored)
  }
}
