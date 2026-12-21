package com.shinuan.pngcodec.compositor

import org.junit.Assert.assertEquals
import org.junit.Test

/** SHINUAN-FIX-287（D-287-04 候選 C2）：short_legs 依槽位分組位移，其餘體型與未傳入時逐值相同（與 TS snapshot-layout 一致）。 */
class CardLayoutBodyTest {
  private fun layer(layout: SnapshotLayout, slot: String) = layout.layers.first { it.slot == slot }

  @Test fun shortLegsAppliesC2Offsets() {
    val base = CardLayout.build(256, 256)
    val sl = CardLayout.build(256, 256, null, "short_legs")
    // 256/1024 → k = 0.25；dy 差 = k * offset
    val k = 256.0 / 1024.0
    for (s in listOf("slot_arm_L", "slot_arm_R")) {
      assertEquals(k * 95.0, layer(sl, s).dy - layer(base, s).dy, 1e-9)
    }
    for (s in listOf("slot_leg_L", "slot_leg_R")) {
      assertEquals(k * 61.0, layer(sl, s).dy - layer(base, s).dy, 1e-9)
    }
    for (s in listOf("slot_body_torso", "slot_chest_ruff")) {
      assertEquals(k * 35.0, layer(sl, s).dy - layer(base, s).dy, 1e-9)
    }
    for (s in listOf("slot_tail", "slot_ear_L", "slot_ear_R", "slot_head", "slot_eye_socket_L", "slot_eye_iris_R", "slot_nose")) {
      assertEquals(k * 95.0, layer(sl, s).dy - layer(base, s).dy, 1e-9)
    }
  }

  @Test fun shortLegsMovesFaceOverlays() {
    val base = CardLayout.buildFaceOverlayLayers(256, 256)
    val sl = CardLayout.buildFaceOverlayLayers(256, 256, null, "short_legs")
    val k = 256.0 / 1024.0
    for (i in base.indices) {
      assertEquals(k * 95.0, sl[i].dy - base[i].dy, 1e-9)
    }
  }

  @Test fun otherBodiesAndDefaultsIdentical() {
    val base = CardLayout.build(256, 256)
    val baseOverlay = CardLayout.buildFaceOverlayLayers(256, 256)
    for (b in listOf("chubby", "normal", "large_fluffy", "giant_fluffy", "unknown", null)) {
      assertEquals(base, CardLayout.build(256, 256, null, b))
      assertEquals(baseOverlay, CardLayout.buildFaceOverlayLayers(256, 256, null, b))
    }
  }

  @Test fun resolveBodyVariantFallsBack() {
    assertEquals("short_legs", CardLayout.resolveBodyVariant("short_legs"))
    assertEquals("normal", CardLayout.resolveBodyVariant("bogus"))
    assertEquals("normal", CardLayout.resolveBodyVariant(null))
  }
}
