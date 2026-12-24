package com.shinuan.vslice.testsupport

/**
 * 測試專用精簡 JSON 解析器（D-263-52 P-4：不新增依賴，JVM 單元測試環境沒有可用的 org.json）。
 * 對應型別：物件 -> Map<String, Any?>、陣列 -> List<Any?>、字串 -> String、數字 -> Double、布林 -> Boolean、null -> null。
 * 數字一律解成 Double（與 TS 一致）；僅供讀取 tests/fixtures 內的 JSON，不處理超出需要的邊界情況，格式錯誤即丟例外。
 */
object MiniJson {
  fun parse(text: String): Any? {
    val p = Parser(text)
    p.skipWs()
    val v = p.value()
    p.skipWs()
    require(p.atEnd()) { "JSON 結尾多餘字元，位置 ${p.pos}" }
    return v
  }

  @Suppress("UNCHECKED_CAST")
  fun obj(v: Any?): Map<String, Any?> = v as Map<String, Any?>

  @Suppress("UNCHECKED_CAST")
  fun arr(v: Any?): List<Any?> = v as List<Any?>

  private class Parser(val s: String) {
    var pos = 0

    fun atEnd() = pos >= s.length

    fun skipWs() {
      while (pos < s.length && (s[pos] == ' ' || s[pos] == '\n' || s[pos] == '\r' || s[pos] == '\t')) pos++
    }

    fun value(): Any? {
      skipWs()
      require(pos < s.length) { "JSON 提早結束" }
      return when (val c = s[pos]) {
        '{' -> objectValue()
        '[' -> arrayValue()
        '"' -> stringValue()
        't' -> literal("true", true)
        'f' -> literal("false", false)
        'n' -> literal("null", null)
        else -> {
          require(c == '-' || c in '0'..'9') { "非預期字元 '$c'，位置 $pos" }
          numberValue()
        }
      }
    }

    private fun literal(word: String, v: Any?): Any? {
      require(s.startsWith(word, pos)) { "非預期字面值，位置 $pos" }
      pos += word.length
      return v
    }

    private fun numberValue(): Double {
      val start = pos
      while (pos < s.length && (s[pos] == '-' || s[pos] == '+' || s[pos] == '.' || s[pos] == 'e' || s[pos] == 'E' || s[pos] in '0'..'9')) pos++
      return s.substring(start, pos).toDouble()
    }

    private fun stringValue(): String {
      pos++ // opening quote
      val sb = StringBuilder()
      while (true) {
        require(pos < s.length) { "字串未結束" }
        val c = s[pos++]
        when (c) {
          '"' -> return sb.toString()
          '\\' -> {
            val e = s[pos++]
            when (e) {
              '"' -> sb.append('"')
              '\\' -> sb.append('\\')
              '/' -> sb.append('/')
              'b' -> sb.append('\b')
              'f' -> sb.append('\u000C')
              'n' -> sb.append('\n')
              'r' -> sb.append('\r')
              't' -> sb.append('\t')
              'u' -> {
                sb.append(s.substring(pos, pos + 4).toInt(16).toChar())
                pos += 4
              }
              else -> throw IllegalArgumentException("不支援的跳脫 \\$e，位置 $pos")
            }
          }
          else -> sb.append(c)
        }
      }
    }

    private fun arrayValue(): List<Any?> {
      pos++
      val out = ArrayList<Any?>()
      skipWs()
      if (s[pos] == ']') {
        pos++
        return out
      }
      while (true) {
        out.add(value())
        skipWs()
        val c = s[pos++]
        if (c == ']') return out
        require(c == ',') { "陣列內非預期字元 '$c'，位置 ${pos - 1}" }
      }
    }

    private fun objectValue(): Map<String, Any?> {
      pos++
      val out = LinkedHashMap<String, Any?>()
      skipWs()
      if (s[pos] == '}') {
        pos++
        return out
      }
      while (true) {
        skipWs()
        require(s[pos] == '"') { "物件鍵必須為字串，位置 $pos" }
        val k = stringValue()
        skipWs()
        require(s[pos++] == ':') { "缺少 ':'，位置 ${pos - 1}" }
        out[k] = value()
        skipWs()
        val c = s[pos++]
        if (c == '}') return out
        require(c == ',') { "物件內非預期字元 '$c'，位置 ${pos - 1}" }
      }
    }
  }
}
