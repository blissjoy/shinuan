package com.shinuan.vslice.overlay.motion

/**
 * L2 移動物理常數（#324、#291、#292）。26 個，數值與 `packages/motion-physics/src/constants.ts` 完全相同；
 * JUnit `MotionConstantsTest` 以 `tests/fixtures/behavior-layer/constants/motion-constants.json` 比對（執行期不讀檔，D-263-52 P-4）。
 */
object MotionConstants {
  const val MAX_DT_MS: Int = 50
  const val JUMP_PREP_MS: Int = 220
  const val LAND_SQUASH_MS: Int = 420
  const val GRAVITY_SCREENS_PER_SEC2: Double = 3.0
  const val PEAK_CLEARANCE_RATIO: Double = 0.06
  const val MAX_JUMP_RISE_RATIO: Double = 0.32
  const val MAX_JUMP_DX_RATIO: Double = 0.55
  const val WALK_SPEED_CATS_PER_SEC: Double = 0.7
  const val RUN_SPEED_CATS_PER_SEC: Double = 1.6
  const val WALK_ACCEL_CATS_PER_SEC2: Double = 2.0
  const val RUN_ACCEL_CATS_PER_SEC2: Double = 4.6
  const val EDGE_TURN_PAUSE_S: Double = 0.38
  const val RUN_REVERSE_PAUSE_S: Double = 0.18
  const val RUN_REVERSE_MIN_S: Double = 0.8
  const val RUN_REVERSE_SPAN_S: Double = 0.8
  const val NARROW_TILE_MIN_WIDTH_RATIO: Double = 1.35
  const val JUMP_ARC_MIN_TOTAL_S: Double = 0.001
  const val JUMP_AIR_SAFETY_S: Double = 0.3
  const val SAME_HEIGHT_EPSILON_PX: Double = 1.0
  const val SCREEN_FLOOR_Y_NORM: Double = 1.0
  const val SIDE_RISE_MS: Int = 350
  const val SIDE_TURN_MS: Int = 450
  const val SIDE_CROUCH_MS: Int = 350
  const val SIDE_SETTLE_MS: Int = 350
  const val SIDE_RETURN_MS: Int = 450
  const val SIDE_NO_ROOM_NORM: Double = 1e-9
}
