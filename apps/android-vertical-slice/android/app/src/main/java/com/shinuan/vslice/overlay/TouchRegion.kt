package com.shinuan.vslice.overlay

// Keep square artboard coordinates in sync with cat-rive-bridge/src/touch.ts.
internal enum class TouchRegion(val lookX: Float, val lookY: Float, val tilt: Float, val tail: Float) {
  HEAD(0f, 0f, 0.5f, 1f), BACK(-0.35f, 0.15f, -0.35f, 3f), TAIL(0.9f, 0.35f, 0f, 2f)
}

internal fun touchRegion(x: Float, y: Float): TouchRegion? {
  fun inside(cx: Float, cy: Float, rx: Float, ry: Float): Boolean {
    val dx = (x - cx) / rx
    val dy = (y - cy) / ry
    return dx * dx + dy * dy <= 1f
  }
  return when {
    inside(0.5f, 0.36f, 0.29f, 0.24f) -> TouchRegion.HEAD
    inside(0.5f, 0.66f, 0.29f, 0.23f) -> TouchRegion.BACK
    inside(0.83f, 0.68f, 0.12f, 0.2f) -> TouchRegion.TAIL
    else -> null
  }
}
