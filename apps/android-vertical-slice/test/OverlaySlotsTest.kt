package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class OverlaySlotsTest {
  private val lines = OverlaySlots.FACE_LINE_UNIQUE_NAMES
  private val base = OverlaySlots.BASE_UNIQUE_NAMES + lines
  private val pose = OverlaySlots.POSE_UNIQUE_NAMES
  private val side = OverlaySlots.SIDE_UNIQUE_NAMES
  private val groom = OverlaySlots.GROOM_UNIQUE_NAMES

  @Test fun accepts26AndRejectsPoseWithoutGroom() {
    assertNull(OverlaySlots.validate(base))
    for (names in listOf(base + pose, base + pose + side)) {
      assertEquals("理毛槽不齊全，缺少：${groom.joinToString()}", OverlaySlots.validate(names))
    }
  }

  @Test fun accepts36And56WithGroom() {
    assertEquals((54..56).toList(), groom.map { it.substringAfterLast('-').toInt() })
    assertEquals(36, (base + pose + groom).size)
    assertEquals(56, (base + pose + groom + side).size)
    assertNull(OverlaySlots.validate(base + pose + groom))
    assertNull(OverlaySlots.validate(base + pose + groom + side))
  }

  @Test fun rejectsPartialGroomAndGroomWithoutPose() {
    for (name in groom) {
      assertEquals("理毛槽不齊全，缺少：$name", OverlaySlots.validate(base + pose + side + groom - name))
    }
    assertEquals("姿勢槽不齊全，缺少：${pose.joinToString()}", OverlaySlots.validate(base + groom))
  }

  @Test fun rejectsOldSetsWithoutFaceLines() {
    val old = OverlaySlots.BASE_UNIQUE_NAMES
    for (names in listOf(old, old + pose, old + pose + side)) assertNotNull(OverlaySlots.validate(names))
  }

  @Test fun rejectsAnyMissingFaceLine() {
    assertEquals((45..53).toList(), lines.map { it.substringAfterLast('-').toInt() })
    for (name in lines) {
      assertEquals("嘴線與閉眼線不齊全，缺少：$name", OverlaySlots.validate(base + pose + side - name))
    }
  }

  @Test fun rejects52WrongNameAndSideWithoutPose() {
    assertNotNull(OverlaySlots.validate((base + pose + groom + side).dropLast(1)))
    assertNotNull(OverlaySlots.validate((base + pose + groom + side).dropLast(1) + "slot_side_chest_ruff-99"))
    assertNotNull(OverlaySlots.validate(base + side))
    assertNotNull(OverlaySlots.validate(base + groom + pose.dropLast(1)))
    assertNotNull(OverlaySlots.validate(base.drop(1)))
  }
}
