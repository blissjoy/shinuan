package com.shinuan.vslice.overlay

import android.content.Context

/**
 * 貓回家時先記在本機，保留到 JS 寫進日記（PRD §8.D.1）：App 程序不在時收不到回家事件，下次啟動用實際時間補進日記。
 * JS 有收到的也會留一筆，由日記的同類 10 分鐘合併去除重複。
 */
object PendingReturns {
  private const val PREFS = "shinuan_pending_returns"
  private const val KEY = "entries"
  private const val MAX = 200
  /** 與 overlay-bridge.ts 的 RETURN_REASONS 一致。 */
  private val REASONS = setOf("notification-stop", "drag-home", "self-feeding", "self-toy")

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
    return format((parse(stored) + Entry(kittenId, reason, at)).takeLast(MAX))
  }

  @Synchronized
  fun record(context: Context, kittenId: String?, reason: String, at: Long) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val stored = prefs.getString(KEY, null).orEmpty()
    val next = append(stored, kittenId, reason, at)
    if (next != stored) prefs.edit().putString(KEY, next).apply()
  }

  /** 去掉時間不晚於 [through] 的紀錄。 */
  fun dropThrough(stored: String, through: Long): String = format(parse(stored).filter { it.at > through })

  private fun format(entries: List<Entry>) = entries.joinToString("\n") { "${it.kittenId}\t${it.reason}\t${it.at}" }

  @Synchronized
  fun read(context: Context): List<Entry> =
    parse(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null).orEmpty())

  /** JS 寫進日記後才清；讀取之後才發生的回家留著。 */
  @Synchronized
  fun clear(context: Context, through: Long) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    prefs.edit().putString(KEY, dropThrough(prefs.getString(KEY, null).orEmpty(), through)).apply()
  }
}
