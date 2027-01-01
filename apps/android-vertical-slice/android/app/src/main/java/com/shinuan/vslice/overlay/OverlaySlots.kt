package com.shinuan.vslice.overlay

/**
 * 懸浮窗可接受的槽位組合（#292 B2-9）。只接受 26（基本＋嘴線與閉眼線）、
 * 33（再加姿勢）、53（再加側面），以及含理毛的 36、56 槽；9 張嘴線與閉眼線永遠必備（#391），舊版 17／24／44 張的資產目錄會被拒絕。
 * uniqueName 須與 TS cat-compositor `slotUniqueName` 完全一致（PIT-015），由 overlay-assets.test.ts 比對。
 */
object OverlaySlots {
  val BASE_UNIQUE_NAMES: List<String> = listOf(
    "slot_head-1",
    "slot_ear_L-2",
    "slot_ear_R-3",
    "slot_eye_socket_L-4",
    "slot_eye_socket_R-5",
    "slot_eye_iris_L-6",
    "slot_eye_iris_R-7",
    "slot_nose-8",
    "slot_body_torso-9",
    "slot_chest_ruff-10",
    "slot_arm_L-11",
    "slot_arm_R-12",
    "slot_paw_pad_L-13",
    "slot_paw_pad_R-14",
    "slot_leg_L-15",
    "slot_leg_R-16",
    "slot_tail-17",
  )

  val POSE_UNIQUE_NAMES: List<String> = listOf(
    "slot_pose_sleep_curl-18",
    "slot_pose_jump_leap-19",
    "slot_pose_belly_roll-20",
    "slot_pose_loaf-21",
    "slot_pose_play-22",
    "slot_pose_side_sleep-23",
    "slot_pose_stretch-24",
  )

  val SIDE_UNIQUE_NAMES: List<String> = listOf(
    "slot_side_head_right-25",
    "slot_side_head_left-26",
    "slot_side_ear_near_right-27",
    "slot_side_ear_near_left-28",
    "slot_side_ear_far_right-29",
    "slot_side_ear_far_left-30",
    "slot_side_eye_open_right-31",
    "slot_side_eye_open_left-32",
    "slot_side_eye_closed-33",
    "slot_side_torso-34",
    "slot_side_arm_near-35",
    "slot_side_arm_far-36",
    "slot_side_leg_near-37",
    "slot_side_leg_far-38",
    "slot_side_tail-39",
    "slot_side_pose_turn_15-40",
    "slot_side_pose_turn_34-41",
    "slot_side_pose_turn_profile-42",
    "slot_side_pose_side_crouch-43",
    "slot_side_chest_ruff-44",
  )

  val FACE_LINE_UNIQUE_NAMES: List<String> = listOf(
    "mouth_expr__smile__linework-45",
    "mouth_expr__blep_tongue__linework-46",
    "mouth_expr__eat_open__linework-47",
    "mouth_expr__grumpy_frown__linework-48",
    "mouth_expr__hiss_angry__linework-49",
    "mouth_expr__yawn__linework-50",
    "eyelid_expr__happy_squint__linework-51",
    "eyelid_expr__sleep_closed__linework-52",
    "eyelid_expr__sleepy_half__linework-53",
  )

  val GROOM_UNIQUE_NAMES: List<String> = listOf(
    "slot_pose_groom_face-54",
    "slot_pose_groom_chest-55",
    "slot_pose_groom_leg-56",
  )

  /** 合法回傳 null；否則回傳原因（缺槽、多餘或錯名、姿勢與理毛槽沒有同時齊全、有側面卻缺姿勢槽）。 */
  fun validate(names: Collection<String>): String? {
    val present = names.toSet()
    val unknown = present - BASE_UNIQUE_NAMES.toSet() - POSE_UNIQUE_NAMES.toSet() - SIDE_UNIQUE_NAMES.toSet() -
      FACE_LINE_UNIQUE_NAMES.toSet() - GROOM_UNIQUE_NAMES.toSet()
    if (unknown.isNotEmpty()) return "不認得的槽位：${unknown.joinToString()}"
    val missingBase = BASE_UNIQUE_NAMES.filter { it !in present }
    if (missingBase.isNotEmpty()) return "基本槽不齊全，缺少：${missingBase.joinToString()}"
    val missingLines = FACE_LINE_UNIQUE_NAMES.filter { it !in present }
    if (missingLines.isNotEmpty()) return "嘴線與閉眼線不齊全，缺少：${missingLines.joinToString()}"
    val hasSide = SIDE_UNIQUE_NAMES.any { it in present }
    val missingGroom = GROOM_UNIQUE_NAMES.filter { it !in present }
    val hasGroom = missingGroom.size < GROOM_UNIQUE_NAMES.size
    val missingPose = POSE_UNIQUE_NAMES.filter { it !in present }
    val needsPose = hasSide || hasGroom || missingPose.size < POSE_UNIQUE_NAMES.size
    if (needsPose && missingPose.isNotEmpty()) {
      return "姿勢槽不齊全，缺少：${missingPose.joinToString()}"
    }
    if (needsPose && missingGroom.isNotEmpty()) return "理毛槽不齊全，缺少：${missingGroom.joinToString()}"
    val missingSide = SIDE_UNIQUE_NAMES.filter { it !in present }
    if (hasSide && missingSide.isNotEmpty()) return "側面槽不齊全，缺少：${missingSide.joinToString()}"
    return null
  }
}
