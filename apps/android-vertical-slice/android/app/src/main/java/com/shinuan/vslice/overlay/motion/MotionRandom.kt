package com.shinuan.vslice.overlay.motion

/**
 * L2 專用亂數（D-263-52 P-1）：mulberry32-v1 ＋ FNV-1a 32，逐位元移植自
 * `packages/game-core/src/engine/prng.ts`。Int 乘法自然溢位等同 JS `Math.imul`，`ushr` 等同 `>>>`。
 * 不使用 Kotlin 內建亂數與系統時鐘；向量比對見 `MotionRandomVectorTest`。
 */
class Mulberry32(seedUint32: Int) : MotionRandom {
  private var state: Int = seedUint32

  override fun next(): Double {
    state += 0x6d2b79f5
    var t = (state xor (state ushr 15)) * (1 or state)
    t = (t + (t xor (t ushr 7)) * (61 or t)) xor t
    return ((t xor (t ushr 14)).toLong() and 0xFFFFFFFFL).toDouble() / 4294967296.0
  }
}

/** FNV-1a 32-bit（UTF-8 位元組）；回傳無號值（Long）。種子限 ASCII，故不處理代理字元。 */
fun fnv1a32(seed: String): Long {
  var hash = 0x811c9dc5.toInt()
  for (b in seed.toByteArray(Charsets.UTF_8)) {
    hash = hash xor (b.toInt() and 0xff)
    hash *= 0x01000193
  }
  return hash.toLong() and 0xFFFFFFFFL
}

/** 以 FNV-1a 32 雜湊種子字串後建立 mulberry32；種子須非空且僅限 ASCII（JS 與 Kotlin 對代理字元編碼不同）。 */
fun createSeededMotionRandom(seed: String): MotionRandom {
  require(seed.isNotEmpty()) { "seed must be a non-empty string." }
  require(seed.all { it.code < 0x80 }) { "seed must be ASCII only." }
  return Mulberry32(fnv1a32(seed).toInt())
}
