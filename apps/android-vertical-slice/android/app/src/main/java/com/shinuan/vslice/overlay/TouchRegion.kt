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

/** A cancelled stream stays inert until a fresh DOWN, even if one finger remains. */
internal class OverlayGesture(private val slop: Float) {
  enum class Result { NONE, START, MOVE, END, TAP, CANCEL, CANCEL_DRAG }
  private var active: Int? = null
  private var dragging = false

  fun down(id: Int) {
    active = id
    dragging = false
  }

  fun cancel(): Result {
    if (active == null) return Result.NONE
    active = null
    return if (dragging) Result.CANCEL_DRAG else Result.CANCEL
  }

  fun update(id: Int, dx: Float, dy: Float, up: Boolean): Result {
    if (id != active) return cancel()
    val moved = dx * dx + dy * dy > slop * slop
    if (up) {
      active = null
      return when {
        dragging -> Result.END
        moved -> Result.CANCEL
        else -> Result.TAP
      }
    }
    if (dragging) return Result.MOVE
    if (!moved) return Result.NONE
    dragging = true
    return Result.START
  }
}
