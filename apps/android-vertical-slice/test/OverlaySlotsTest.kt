package com.shinuan.vslice.overlay

import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class OverlaySlotsTest {
  private val base = OverlaySlots.BASE_UNIQUE_NAMES
  private val pose = OverlaySlots.POSE_UNIQUE_NAMES
  private val side = OverlaySlots.SIDE_UNIQUE_NAMES

  @Test fun accepts17And24And44() {
    assertNull(OverlaySlots.validate(base))
    assertNull(OverlaySlots.validate(base + pose))
    assertNull(OverlaySlots.validate(base + pose + side))
  }

  @Test fun rejects43WrongNameAndSideWithoutPose() {
    assertNotNull(OverlaySlots.validate((base + pose + side).dropLast(1)))
    assertNotNull(OverlaySlots.validate((base + pose + side).dropLast(1) + "slot_side_chest_ruff-99"))
    assertNotNull(OverlaySlots.validate(base + side))
    assertNotNull(OverlaySlots.validate(base + pose.dropLast(1)))
    assertNotNull(OverlaySlots.validate(base.dropLast(1)))
  }
}
