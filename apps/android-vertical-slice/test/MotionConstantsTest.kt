package com.shinuan.vslice.overlay.motion

import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * #324 PR-2 批 2（D-263-52 P-4）：MotionConstants 與常數 JSON 完全相等（不用容差）；執行期不讀檔，只有本測試讀。
 */
class MotionConstantsTest {
  @Test
  fun constantsEqualJson() {
    val file = File("../../../../tests/fixtures/behavior-layer/constants/motion-constants.json")
    val root = MiniJson.obj(MiniJson.parse(file.readText(Charsets.UTF_8)))
    assertEquals(1.0, root["schemaVersion"] as Double, 0.0)
    val json = MiniJson.obj(root["constants"]).mapValues { it.value as Double }

    val kotlin = mapOf(
      "MAX_DT_MS" to MotionConstants.MAX_DT_MS.toDouble(),
      "JUMP_PREP_MS" to MotionConstants.JUMP_PREP_MS.toDouble(),
      "LAND_SQUASH_MS" to MotionConstants.LAND_SQUASH_MS.toDouble(),
      "GRAVITY_SCREENS_PER_SEC2" to MotionConstants.GRAVITY_SCREENS_PER_SEC2,
      "PEAK_CLEARANCE_RATIO" to MotionConstants.PEAK_CLEARANCE_RATIO,
      "MAX_JUMP_RISE_RATIO" to MotionConstants.MAX_JUMP_RISE_RATIO,
      "MAX_JUMP_DX_RATIO" to MotionConstants.MAX_JUMP_DX_RATIO,
      "WALK_SPEED_CATS_PER_SEC" to MotionConstants.WALK_SPEED_CATS_PER_SEC,
      "RUN_SPEED_CATS_PER_SEC" to MotionConstants.RUN_SPEED_CATS_PER_SEC,
      "WALK_ACCEL_CATS_PER_SEC2" to MotionConstants.WALK_ACCEL_CATS_PER_SEC2,
      "RUN_ACCEL_CATS_PER_SEC2" to MotionConstants.RUN_ACCEL_CATS_PER_SEC2,
      "EDGE_TURN_PAUSE_S" to MotionConstants.EDGE_TURN_PAUSE_S,
      "RUN_REVERSE_PAUSE_S" to MotionConstants.RUN_REVERSE_PAUSE_S,
      "RUN_REVERSE_MIN_S" to MotionConstants.RUN_REVERSE_MIN_S,
      "RUN_REVERSE_SPAN_S" to MotionConstants.RUN_REVERSE_SPAN_S,
      "NARROW_TILE_MIN_WIDTH_RATIO" to MotionConstants.NARROW_TILE_MIN_WIDTH_RATIO,
      "JUMP_ARC_MIN_TOTAL_S" to MotionConstants.JUMP_ARC_MIN_TOTAL_S,
      "JUMP_AIR_SAFETY_S" to MotionConstants.JUMP_AIR_SAFETY_S,
      "SAME_HEIGHT_EPSILON_PX" to MotionConstants.SAME_HEIGHT_EPSILON_PX,
      "SCREEN_FLOOR_Y_NORM" to MotionConstants.SCREEN_FLOOR_Y_NORM,
      "SIDE_RISE_MS" to MotionConstants.SIDE_RISE_MS.toDouble(),
      "SIDE_TURN_MS" to MotionConstants.SIDE_TURN_MS.toDouble(),
      "SIDE_CROUCH_MS" to MotionConstants.SIDE_CROUCH_MS.toDouble(),
      "SIDE_SETTLE_MS" to MotionConstants.SIDE_SETTLE_MS.toDouble(),
      "SIDE_RETURN_MS" to MotionConstants.SIDE_RETURN_MS.toDouble(),
      "SIDE_NO_ROOM_NORM" to MotionConstants.SIDE_NO_ROOM_NORM,
    )
    assertEquals(26, json.size)
    assertEquals(json.keys, kotlin.keys)
    for ((name, expected) in json) {
      assertEquals(name, expected, kotlin.getValue(name), 0.0)
    }
  }
}
