package com.shinuan.vslice.overlay.motion

/**
 * L2 幾何（#324）：逐函式移植自 `packages/motion-physics/src/geometry.ts`。純函式、不抽亂數。
 * 浮點一律 Double；min／max 用 java.lang.Math 以與 JS 同義（NaN、-0.0）。
 */
object MotionGeometry {
  private fun isSane(p: MotionPlatform): Boolean =
    p.x1Norm.isFinite() && p.x2Norm.isFinite() && p.x1Norm >= 0 && p.x2Norm <= 1 && p.x1Norm < p.x2Norm

  private fun isPositiveFinite(n: Double): Boolean = n.isFinite() && n > 0

  fun clamp(n: Double, lo: Double, hi: Double): Double = Math.min(Math.max(n, lo), hi)

  /** 只認 enabled 之平台。 */
  fun platformById(platforms: List<MotionPlatform>, id: String?): MotionPlatform? {
    if (id == null) return null
    return platforms.firstOrNull { it.enabled && it.id == id }
  }

  /** 第一個 enabled 之 DOCK。 */
  fun findDock(platforms: List<MotionPlatform>): MotionPlatform? =
    platforms.firstOrNull { it.enabled && it.kind == PlatformKind.DOCK }

  /** 窄 APP_TILE（寬 < 貓寬 × 1.35）禁止水平走步；非法平台或參數安全回傳 false。 */
  fun canWalkOnPlatform(p: MotionPlatform, screen: ScreenBounds): Boolean {
    if (!isSane(p)) return false
    if (!isPositiveFinite(screen.widthPx) || !isPositiveFinite(screen.catWidthPx)) return false
    val widthPx = (p.x2Norm - p.x1Norm) * screen.widthPx
    if (!isPositiveFinite(widthPx)) return false
    if (p.kind == PlatformKind.APP_TILE && widthPx < screen.catWidthPx * MotionConstants.NARROW_TILE_MIN_WIDTH_RATIO) return false
    return true
  }

  /** 貓中心可走範圍（X norm）；平台太窄或不可走回 null。 */
  fun walkRange(p: MotionPlatform, screen: ScreenBounds): WalkRange? {
    if (!canWalkOnPlatform(p, screen)) return null
    val loPx = p.x1Norm * screen.widthPx + screen.catWidthPx / 2
    val hiPx = p.x2Norm * screen.widthPx - screen.catWidthPx / 2
    return if (hiPx > loPx) WalkRange(loPx / screen.widthPx, hiPx / screen.widthPx) else null
  }

  /** 單向穿過：僅 vy > 0 生效；回傳最先跨越（上緣最高）之平台，否則 null。 */
  fun findOneWayLandingPlatform(
    platforms: List<MotionPlatform>,
    prevFootYNorm: Double,
    nextFootYNorm: Double,
    vyNormPerSec: Double,
    centerXNorm: Double,
    targetId: String? = null,
  ): MotionPlatform? {
    if (!(prevFootYNorm.isFinite() && nextFootYNorm.isFinite() && vyNormPerSec.isFinite() && centerXNorm.isFinite())) return null
    if (!(vyNormPerSec > 0)) return null
    var best: MotionPlatform? = null
    var bestTop = Double.POSITIVE_INFINITY
    for (p in platforms) {
      if (!p.enabled) continue
      if (targetId != null && p.id != targetId && p.kind != PlatformKind.DOCK) continue
      val top = p.yNorm
      if (!(prevFootYNorm <= top && nextFootYNorm >= top)) continue
      if (!(centerXNorm >= p.x1Norm && centerXNorm <= p.x2Norm)) continue
      if (top < bestTop) {
        best = p
        bestTop = top
      }
    }
    return best
  }

  /** 拋物線：apexY = min(startY, targetY) − peakClearance；vy = −sqrt(2 g riseH)；vx = Δx / max(tUp + tDown, 1e-3)。 */
  fun computeJumpArc(
    startX: Double,
    startY: Double,
    targetX: Double,
    targetY: Double,
    gravity: Double,
    peakClearance: Double,
  ): JumpArc {
    val apexY = Math.min(startY, targetY) - peakClearance
    val riseH = Math.max(startY - apexY, 0.0)
    val vy = -Math.sqrt(2 * gravity * riseH)
    val tUp = -vy / gravity
    val fallH = Math.max(targetY - apexY, 0.0)
    val tDown = Math.sqrt((2 * fallH) / gravity)
    val total = Math.max(tUp + tDown, MotionConstants.JUMP_ARC_MIN_TOTAL_S)
    val vx = (targetX - startX) / total
    return JumpArc(vx, vy, tUp, tDown, apexY)
  }

  /** 可跳目標：排除自身與停用平台；上升 ≤ 0.32H；|rise| < 1 px 不跳；中心或最近點水平距離 ≤ 0.55W。保持平台原順序。 */
  fun jumpTargets(
    cur: MotionPlatform?,
    centerXNorm: Double,
    platforms: List<MotionPlatform>,
    screen: ScreenBounds,
  ): List<MotionPlatform> {
    if (cur == null) return emptyList()
    val screenW = screen.widthPx
    val screenH = screen.heightPx
    val maxRise = screenH * MotionConstants.MAX_JUMP_RISE_RATIO
    val maxDx = screenW * MotionConstants.MAX_JUMP_DX_RATIO
    val curY = cur.yNorm * screenH
    val centerX = centerXNorm * screenW
    return platforms.filter { p ->
      if (!p.enabled || p.id == cur.id) return@filter false
      val rise = curY - p.yNorm * screenH
      if (rise > maxRise) return@filter false
      if (Math.abs(rise) < MotionConstants.SAME_HEIGHT_EPSILON_PX) return@filter false
      val cx = ((p.x1Norm + p.x2Norm) / 2) * screenW
      val nearestX = clamp(centerX, p.x1Norm * screenW, p.x2Norm * screenW)
      Math.abs(cx - centerX) <= maxDx || Math.abs(nearestX - centerX) <= maxDx
    }
  }
}
