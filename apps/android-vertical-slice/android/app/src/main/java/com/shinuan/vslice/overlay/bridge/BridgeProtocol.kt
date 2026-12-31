package com.shinuan.vslice.overlay.bridge

import com.shinuan.vslice.overlay.TouchRegion
import com.shinuan.vslice.overlay.motion.MotionPhase
import java.util.Locale

/*
 * #325 PR-2c：懸浮窗行為橋接的訊息格式（Kotlin 端；對應 src/overlay/behavior-bridge-protocol.ts）。
 * 純 JVM。Android 的 org.json 在 JVM 單元測試是空殼且不新增依賴，故自帶精簡 JSON 讀寫。
 * 解析規則：忽略未知欄位；缺欄或型別錯誤視為無效（回傳結果值，不拋錯）。
 */

internal const val BRIDGE_SCHEMA_VERSION = 1

internal enum class BridgeRequestReason {
  TICK, TOUCH, LANDED, ANIM_END, DRAG_END, PROBE;

  val wire: String get() = name.lowercase(Locale.ROOT)
}

internal sealed class BridgeStimulus {
  data class Touch(val region: TouchRegion) : BridgeStimulus()
  /** [afterDrag]：玩家拖曳放下的落地；為 false 時不輸出該欄位（#405）。 */
  data class Landed(val dropHeightRatio: Double, val afterDrag: Boolean = false) : BridgeStimulus()
  /** 走去 [BridgeDecision.destination] 的結果。 */
  data class Destination(val reached: Boolean) : BridgeStimulus()
}

internal data class BridgeMotion(val phase: MotionPhase, val platformId: String?)

/** [canGoFavorite]：可走去桌面上的最愛位置；為 false 時不輸出 `destinations`。 */
internal data class BridgeAffordances(
  val canWalk: Boolean,
  val canJump: Boolean,
  val onPlatform: Boolean,
  val canGoFavorite: Boolean = false,
)

internal data class BridgeRequest(
  val sessionId: String,
  val seq: Long,
  val nowMs: Long,
  val timezoneOffsetMinutes: Int,
  val reason: BridgeRequestReason,
  val stimuli: List<BridgeStimulus>,
  val motion: BridgeMotion,
  val affordances: BridgeAffordances,
  /** null＝不輸出；兩者都有，App 才判定自己回家玩球。 */
  val touching: Boolean? = null,
  val appForeground: Boolean? = null,
) {
  fun toJson(): String {
    val stimuliJson = stimuli.joinToString(",", "[", "]") {
      when (it) {
        is BridgeStimulus.Touch -> """{"kind":"touch","region":${quote(it.region.name.lowercase(Locale.ROOT))}}"""
        is BridgeStimulus.Landed -> {
          val ratio = if (it.dropHeightRatio.isNaN() || it.dropHeightRatio.isInfinite()) 0.0 else it.dropHeightRatio
          val afterDrag = if (it.afterDrag) ""","afterDrag":true""" else ""
          """{"kind":"landed","dropHeightRatio":$ratio$afterDrag}"""
        }
        is BridgeStimulus.Destination -> """{"kind":"destination","reached":${it.reached}}"""
      }
    }
    val destinations = if (affordances.canGoFavorite) ""","destinations":["favorite"]""" else ""
    val presence = (touching?.let { ""","touching":$it""" } ?: "") + (appForeground?.let { ""","appForeground":$it""" } ?: "")
    val platformId = motion.platformId?.let { quote(it) } ?: "null"
    return """{"schemaVersion":$BRIDGE_SCHEMA_VERSION,"sessionId":${quote(sessionId)},"seq":$seq,"nowMs":$nowMs,""" +
      """"timezoneOffsetMinutes":$timezoneOffsetMinutes,"reason":${quote(reason.wire)},"stimuli":$stimuliJson,""" +
      """"motion":{"phase":${quote(motion.phase.name.lowercase(Locale.ROOT))},"platformId":$platformId},""" +
      """"affordances":{"canWalk":${affordances.canWalk},"canJump":${affordances.canJump},"onPlatform":${affordances.onPlatform}$destinations}$presence}"""
  }

  private fun quote(s: String): String {
    val sb = StringBuilder("\"")
    for (c in s) {
      when {
        c == '"' || c == '\\' -> sb.append('\\').append(c)
        c < ' ' -> sb.append("\\u").append(c.code.toString(16).padStart(4, '0'))
        else -> sb.append(c)
      }
    }
    return sb.append('"').toString()
  }
}

internal enum class BridgeClockState { OK, ROLLBACK_FROZEN }

internal enum class BridgeMotionIntent { HOLD, WALK, RUN, JUMP_TO }

/** 貓該回家吃喝：立即，或等目前動作（Priority 90）到 `endsAt`。 */
internal enum class BridgeReturnHome { NOW, AFTER_ACTION }

/** 桌面上的最愛位置在畫面哪一側。 */
internal enum class BridgeSide { LEFT, RIGHT }

internal data class BridgeDecision(
  val animationId: String,
  val tailState: String,
  val iconIds: List<String>,
  val soundId: String?,
  val durationMs: Long,
  /** 貓正要走去的地方；null＝沒有。 */
  val destination: String? = null,
  val groomPose: String? = null,
)

internal data class BridgeRiveValues(
  val coreAnimIndex: Int,
  val localMotionIndex: Int,
  val isSleeping: Boolean,
  val tailStateIndex: Int,
  val eyelidExprIndex: Int,
  val mouthExprIndex: Int,
)

/** `atMs` 為牆鐘時間。 */
internal data class BridgeRiveFollowUp(val atMs: Long, val rive: BridgeRiveValues)

internal data class BridgeReply(
  val sessionId: String,
  val seq: Long,
  val clockState: BridgeClockState,
  val decision: BridgeDecision,
  val isHealthCritical: Boolean,
  val startedAt: Long,
  /** 牆鐘時間；null＝持續到條件改變。 */
  val endsAt: Long?,
  val changed: Boolean,
  val motionIntent: BridgeMotionIntent,
  val rive: BridgeRiveValues,
  val riveFollowUp: BridgeRiveFollowUp?,
  /** null＝不用回家（舊版 App 無此欄）。 */
  val returnHome: BridgeReturnHome?,
  /** 牆鐘時間：圖示下次可能改變；null＝不用另外詢問（舊版 App 無此欄）。 */
  val iconChangesAt: Long?,
  /** 回家是為了玩球；false＝回家吃喝。 */
  val returnsForToy: Boolean = false,
  /** `destination` 為 `favorite` 時才有。 */
  val deskSide: BridgeSide? = null,
)

internal sealed class BridgeParseResult {
  data class Ok(val reply: BridgeReply) : BridgeParseResult()
  object SchemaMismatch : BridgeParseResult()
  data class Invalid(val detail: String) : BridgeParseResult()
}

internal object BridgeProtocol {
  fun parseReply(json: String): BridgeParseResult =
    try {
      val root = obj(JsonReader(json).document(), "root")
      // 版本先判：新版本的欄位形狀可能不同。
      if (long(root, "schemaVersion") != BRIDGE_SCHEMA_VERSION.toLong()) BridgeParseResult.SchemaMismatch
      else BridgeParseResult.Ok(reply(root))
    } catch (e: IllegalArgumentException) {
      BridgeParseResult.Invalid(e.message ?: "JSON")
    } catch (e: IndexOutOfBoundsException) {
      BridgeParseResult.Invalid("JSON 提早結束")
    }

  private fun reply(o: Map<*, *>): BridgeReply {
    val d = obj(o["decision"], "decision")
    val followUp = o["riveFollowUp"]?.let {
      val f = obj(it, "riveFollowUp")
      BridgeRiveFollowUp(long(f, "atMs"), rive(f["rive"]))
    }
    return BridgeReply(
      sessionId = string(o, "sessionId"),
      seq = long(o, "seq"),
      clockState = enumOf(string(o, "clockState"), BridgeClockState.values()),
      decision = BridgeDecision(
        animationId = string(d, "animationId"),
        tailState = string(d, "tailState"),
        iconIds = (d["iconIds"] as? List<*>)?.map { it as? String ?: fail("decision.iconIds") } ?: fail("decision.iconIds"),
        soundId = nullable(d, "soundId") { string(d, "soundId") },
        durationMs = long(d, "durationMs"),
        destination = d["destination"]?.let { string(d, "destination") },
        groomPose = d["groomPose"]?.let { string(d, "groomPose") },
      ),
      isHealthCritical = bool(o, "isHealthCritical"),
      startedAt = long(o, "startedAt"),
      endsAt = nullable(o, "endsAt") { long(o, "endsAt") },
      changed = bool(o, "changed"),
      motionIntent = enumOf(string(o, "motionIntent"), BridgeMotionIntent.values()),
      rive = rive(o["rive"]),
      riveFollowUp = followUp,
      returnHome = o["returnHome"]?.let { enumOf(string(o, "returnHome"), BridgeReturnHome.values()) },
      iconChangesAt = o["iconChangesAt"]?.let { long(o, "iconChangesAt") },
      returnsForToy = o["returnReason"] == "self_toy",
      deskSide = o["deskSide"]?.let { enumOf(string(o, "deskSide"), BridgeSide.values()) },
    )
  }

  private fun rive(v: Any?): BridgeRiveValues {
    val o = obj(v, "rive")
    return BridgeRiveValues(
      coreAnimIndex = int(o, "coreAnimIndex"),
      localMotionIndex = int(o, "localMotionIndex"),
      isSleeping = bool(o, "isSleeping"),
      tailStateIndex = int(o, "tailStateIndex"),
      eyelidExprIndex = int(o, "eyelidExprIndex"),
      mouthExprIndex = int(o, "mouthExprIndex"),
    )
  }

  private fun fail(what: String): Nothing = throw IllegalArgumentException(what)

  private fun obj(v: Any?, what: String): Map<*, *> = v as? Map<*, *> ?: fail(what)

  private fun string(o: Map<*, *>, key: String): String = o[key] as? String ?: fail(key)

  private fun bool(o: Map<*, *>, key: String): Boolean = o[key] as? Boolean ?: fail(key)

  private fun long(o: Map<*, *>, key: String): Long {
    val d = o[key] as? Double ?: fail(key)
    if (d != Math.floor(d) || Math.abs(d) > 9007199254740991.0) fail(key)
    return d.toLong()
  }

  private fun int(o: Map<*, *>, key: String): Int {
    val v = long(o, key)
    if (v < Int.MIN_VALUE || v > Int.MAX_VALUE) fail(key)
    return v.toInt()
  }

  /** 欄位必須存在，值可為 null。 */
  private fun <T> nullable(o: Map<*, *>, key: String, read: () -> T): T? = when {
    !o.containsKey(key) -> fail(key)
    o[key] == null -> null
    else -> read()
  }

  private fun <E : Enum<E>> enumOf(wire: String, values: Array<E>): E =
    values.firstOrNull { it.name.lowercase(Locale.ROOT) == wire } ?: fail(wire)

  /** 數字一律解成 Double；巢狀深度設限，避免堆疊溢位。 */
  private class JsonReader(private val s: String) {
    private var pos = 0

    fun document(): Any? {
      val v = value(0)
      skipWs()
      if (pos != s.length) fail("JSON 結尾多餘字元")
      return v
    }

    private fun skipWs() {
      while (pos < s.length && s[pos] in " \n\r\t") pos++
    }

    private fun take(c: Char): Boolean {
      skipWs()
      if (pos < s.length && s[pos] == c) {
        pos++
        return true
      }
      return false
    }

    private fun value(depth: Int): Any? {
      if (depth > MAX_DEPTH) fail("JSON 巢狀過深")
      skipWs()
      return when (s[pos]) {
        '{' -> {
          pos++
          val out = LinkedHashMap<String, Any?>()
          if (!take('}')) {
            do {
              skipWs()
              val key = text()
              if (!take(':')) fail("JSON 缺少 ':'")
              out[key] = value(depth + 1)
            } while (take(','))
            if (!take('}')) fail("JSON 缺少 '}'")
          }
          out
        }
        '[' -> {
          pos++
          val out = ArrayList<Any?>()
          if (!take(']')) {
            do {
              out.add(value(depth + 1))
            } while (take(','))
            if (!take(']')) fail("JSON 缺少 ']'")
          }
          out
        }
        '"' -> text()
        't' -> literal("true", true)
        'f' -> literal("false", false)
        'n' -> literal("null", null)
        else -> number()
      }
    }

    private fun literal(word: String, v: Any?): Any? {
      if (!s.startsWith(word, pos)) fail("JSON 字面值")
      pos += word.length
      return v
    }

    private fun number(): Double {
      val start = pos
      while (pos < s.length && s[pos] in "-+.eE0123456789") pos++
      return s.substring(start, pos).toDoubleOrNull() ?: fail("JSON 數字")
    }

    private fun text(): String {
      if (s[pos++] != '"') fail("JSON 字串")
      val sb = StringBuilder()
      while (true) {
        val c = s[pos++]
        if (c == '"') return sb.toString()
        if (c != '\\') {
          sb.append(c)
          continue
        }
        when (val e = s[pos++]) {
          '"', '\\', '/' -> sb.append(e)
          'b' -> sb.append('\b')
          'f' -> sb.append('\u000C')
          'n' -> sb.append('\n')
          'r' -> sb.append('\r')
          't' -> sb.append('\t')
          'u' -> {
            sb.append(s.substring(pos, pos + 4).toInt(16).toChar())
            pos += 4
          }
          else -> fail("JSON 跳脫字元")
        }
      }
    }

    private companion object {
      const val MAX_DEPTH = 32
    }
  }
}
