package com.shinuan.vslice.overlay

import kotlin.math.sqrt

/**
 * 桌面跳台 Virtual Perch Grid（#248 Step 2）。純 JVM Kotlin（不依賴 android.*），
 * 對齊 `packages/mobile-overlay-core` 的 perch-grid.ts／perch-physics.ts 常數與判定。
 * 僅記錄 [0,1] 正規化座標，不含任何 App 名稱或 package name。
 */
enum class PerchPreset(val id: String, val cols: Int, val rows: Int) {
  GRID_4X5("4x5", 4, 5),
  GRID_4X6("4x6", 4, 6),
  GRID_5X6("5x6", 5, 6),
  ;

  companion object {
    val DEFAULT: PerchPreset = GRID_4X6

    /** Fail-Closed：未知或空值一律回退 4x6。 */
    fun fromId(id: String?): PerchPreset = values().firstOrNull { it.id == id } ?: DEFAULT

    fun isValidId(id: String?): Boolean = values().any { it.id == id }
  }
}

enum class PerchKind { WIDGET, APP_TILE, DOCK }

data class PerchPlatform(
  val id: String,
  val kind: PerchKind,
  val x1Norm: Float,
  val x2Norm: Float,
  /** 著陸上緣 Y 比率：0 < yNorm <= 1 */
  val yNorm: Float,
  val enabled: Boolean = true,
)

/** 拋物線跳躍參數：vy 向下為正（起跳為負值），tUp／tDown 單位秒。 */
data class JumpArc(val vx: Float, val vy: Float, val tUp: Float, val tDown: Float, val apexY: Float)

object PerchGrid {
  const val WIDGET_ID = "widget_top"
  const val DOCK_ID = "dock"
  const val NARROW_TILE_MIN_WIDTH_RATIO = 1.35f
  const val JUMP_PREP_MS = 130L
  const val LAND_SQUASH_MS = 350L
  private const val MARGIN_X = 0.05f

  private fun round4(n: Float): Float = Math.round(n * 10000f) / 10000f

  /** 內建預設格線：頂部 widget、rows×cols 個 app_tile、底部 dock（與 createDefaultPerchGridConfig 一致）。 */
  fun createPlatforms(preset: PerchPreset): List<PerchPlatform> {
    val list = ArrayList<PerchPlatform>()
    list.add(PerchPlatform(WIDGET_ID, PerchKind.WIDGET, 0.05f, 0.95f, 0.20f, true))
    val tileW = (1f - MARGIN_X * 2f) / preset.cols
    val rowStep = 0.62f / preset.rows
    for (r in 1..preset.rows) {
      val y = round4(0.25f + r * rowStep)
      for (c in 1..preset.cols) {
        val x1 = round4(MARGIN_X + (c - 1) * tileW)
        val x2 = round4(MARGIN_X + c * tileW)
        list.add(PerchPlatform("grid_r${r}_c$c", PerchKind.APP_TILE, x1, x2, y, true))
      }
    }
    list.add(PerchPlatform(DOCK_ID, PerchKind.DOCK, 0f, 1f, 0.95f, true))
    return list
  }

  private fun isSane(p: PerchPlatform): Boolean =
    p.x1Norm.isFinite() && p.x2Norm.isFinite() && p.x1Norm >= 0f && p.x2Norm <= 1f && p.x1Norm < p.x2Norm

  /** 窄 app_tile（寬 < 貓寬 * 1.35）禁止水平走步；非法平台或參數安全回傳 false。 */
  fun canWalkOnPlatform(p: PerchPlatform, screenW: Float, catW: Float): Boolean {
    if (!isSane(p)) return false
    if (!screenW.isFinite() || !catW.isFinite() || screenW <= 0f || catW <= 0f) return false
    val widthPx = (p.x2Norm - p.x1Norm) * screenW
    if (!widthPx.isFinite() || widthPx <= 0f) return false
    if (p.kind == PerchKind.APP_TILE && widthPx < catW * NARROW_TILE_MIN_WIDTH_RATIO) return false
    return true
  }

  /** 單向穿過：僅 vy > 0 生效；回傳最先跨越之上緣平台，否則 null。指定 targetId 時略過非目標且非 dock 之方塊。 */
  fun findOneWayLandingPlatform(
    platforms: List<PerchPlatform>,
    prevFootY: Float,
    nextFootY: Float,
    vy: Float,
    centerX: Float,
    screenW: Float,
    screenH: Float,
    targetId: String? = null,
  ): PerchPlatform? {
    if (!(prevFootY.isFinite() && nextFootY.isFinite() && vy.isFinite() && centerX.isFinite() &&
        screenW.isFinite() && screenH.isFinite())
    ) {
      return null
    }
    if (!(screenW > 0f) || !(screenH > 0f)) return null
    if (!(vy > 0f)) return null
    var best: PerchPlatform? = null
    var bestTop = Float.POSITIVE_INFINITY
    for (p in platforms) {
      if (!p.enabled) continue
      if (targetId != null && p.id != targetId && p.kind != PerchKind.DOCK) continue
      val top = p.yNorm * screenH
      if (!(prevFootY <= top && nextFootY >= top)) continue
      if (!(centerX >= p.x1Norm * screenW && centerX <= p.x2Norm * screenW)) continue
      if (top < bestTop) {
        best = p
        bestTop = top
      }
    }
    return best
  }

  /**
   * 拋物線：apexY = min(startY, targetY) - peakClearance；vy = -sqrt(2 g riseH)；
   * vx = (targetX - startX) / (tUp + tDown)。座標 px，向下為正，g 為 px/s²。
   */
  fun computeJumpArc(
    startX: Float,
    startY: Float,
    targetX: Float,
    targetY: Float,
    gravity: Float,
    peakClearance: Float,
  ): JumpArc {
    val apexY = minOf(startY, targetY) - peakClearance
    val riseH = (startY - apexY).coerceAtLeast(0f)
    val vy = -sqrt(2f * gravity * riseH)
    val tUp = -vy / gravity
    val fallH = (targetY - apexY).coerceAtLeast(0f)
    val tDown = sqrt(2f * fallH / gravity)
    val total = (tUp + tDown).coerceAtLeast(1e-3f)
    val vx = (targetX - startX) / total
    return JumpArc(vx, vy, tUp, tDown, apexY)
  }
}
