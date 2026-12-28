package com.shinuan.vslice.overlay

import org.junit.Assert.assertEquals
import org.junit.Test

/** 格線預覽的列線要等於引擎的落腳線（#395）。 */
class GridCalibrationTest {
  @Test
  fun `框線上緣與貓的落腳點同一高度（直向與橫向）`() {
    val size = 382
    for ((w, h) in listOf(1080 to 2400, 2400 to 1080)) {
      for (preset in PerchPreset.values()) {
        for (p in PerchGrid.createPlatforms(preset)) {
          val footY = p.yNorm * h
          val box = calibrationBox(p, w, h)
          assertEquals(footY, box.top, 0.01f)
          // 貓視窗上緣（取整數，容許 1 px）加上腳在視窗內的高度
          assertEquals(box.top, catWindowTop(footY, 0f, size) + size * DesktopBehaviorEngine.FOOT_FRACTION, 1f)
          assertEquals(p.x1Norm * w + 2f, box.left, 0.01f)
          assertEquals(p.x2Norm * w - 2f, box.right, 0.01f)
        }
      }
    }
  }
}
