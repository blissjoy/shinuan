package com.shinuan.pngcodec.compositor

import org.junit.Assert.assertEquals
import org.junit.Test

/** SHINUAN-FIX-287：short_legs 前後腳下移，其餘體型與未傳入時逐值相同（與 TS snapshot-layout 一致）。 */
class CardLayoutBodyTest {
  private fun layer(layout: SnapshotLayout, slot: String) = layout.layers.first { it.slot == slot }

  @Test fun shortLegsMovesPawsOnly() {
    val base = CardLayout.build(256, 256)
    val sl = CardLayout.build(256, 256, null, "short_legs")
    // 256/1024 → k = 0.25；dy 差 = k * offset
    val k = 256.0 / 1024.0
    for (s in listOf("slot_arm_L", "slot_arm_R")) {
      assertEquals(k * 95.5, layer(sl, s).dy - layer(base, s).dy, 1e-9)
    }
    for (s in listOf("slot_leg_L", "slot_leg_R")) {
      assertEquals(k * 10.6, layer(sl, s).dy - layer(base, s).dy, 1e-9)
    }
    assertEquals(layer(base, "slot_body_torso"), layer(sl, "slot_body_torso"))
    assertEquals(layer(base, "slot_head"), layer(sl, "slot_head"))
  }

  @Test fun otherBodiesAndDefaultsIdentical() {
    val base = CardLayout.build(256, 256)
    for (b in listOf("chubby", "normal", "large_fluffy", "giant_fluffy", "unknown", null)) {
      assertEquals(base, CardLayout.build(256, 256, null, b))
    }
  }

  @Test fun resolveBodyVariantFallsBack() {
    assertEquals("short_legs", CardLayout.resolveBodyVariant("short_legs"))
    assertEquals("normal", CardLayout.resolveBodyVariant("bogus"))
    assertEquals("normal", CardLayout.resolveBodyVariant(null))
  }
}
