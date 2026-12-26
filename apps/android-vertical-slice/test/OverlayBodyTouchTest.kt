package com.shinuan.vslice.overlay

import com.shinuan.vslice.testsupport.MiniJson
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** SHINUAN-FIX-349：短腿貓在放養時的骨架切換與點擊範圍；範圍與 TS 共用 fixture（`tests/unit/cat-body-shape.test.ts`）。 */
class OverlayBodyTouchTest {
  private val fixture = MiniJson.obj(MiniJson.parse(File("../../../../tests/fixtures/behavior-layer/touch-body/cases.json").readText()))
  private val short = MiniJson.obj(fixture["body"]).let {
    OverlayBody.of(it["shapeIndex"] as Double, it["otherDy"] as Double, it["torsoDy"] as Double)
  }

  @Test fun touchRegionsMatchSharedFixture() {
    val n = (fixture["grid"] as Double).toInt()
    val cases = MiniJson.arr(fixture["cases"]).map { MiniJson.obj(it) }
    assertEquals(51, cases.size)
    for (c in cases) {
      val core = (c["core"] as Double).toFloat()
      val local = (c["local"] as Double).toFloat()
      val rows = List(n) { j ->
        List(n) { i ->
          when (touchRegion((i + 0.5f) / n, (j + 0.5f) / n, short, core, local)) {
            TouchRegion.HEAD -> 'H'
            TouchRegion.BACK -> 'B'
            TouchRegion.TAIL -> 'T'
            null -> '.'
          }
        }.joinToString("")
      }
      assertEquals("core $core local $local", c["rows"], rows)
    }
  }

  @Test fun invalidBodyFallsBackToNormal() {
    assertEquals(1f, short.shapeIndex)
    val bad = listOf(
      OverlayBody.of(Double.NaN, 0.1, 0.1),
      OverlayBody.of(1.0, Double.NaN, 0.1),
      OverlayBody.of(1.0, 0.1, 2.0),
      OverlayBody.of(-1.0, 0.1, 0.1),
      OverlayBody.of(0.5, 0.1, 0.1),
      OverlayBody.of(2.0, 0.1, 0.1),
    )
    for (b in bad) assertEquals(OverlayBody.NORMAL, b)
  }

  @Test fun engineWritesBodyShapeOnEveryStartAndShiftsTaps() {
    val rec = RecordingOutput()
    val app = FakeBridge().also { it.answer = FakeBridge.SIT }
    val e = app.engine(rec)
    e.body = short
    repeat(2) {
      val mark = rec.log.size
      e.start(540f, 2400f)
      assertEquals("bodyShapeIndex", rec.log[mark].first)
      assertEquals(1f, rec.last["bodyShapeIndex"])
    }
    app.until(e) { e.state == BehaviorState.IDLE }
    // 一般體型的頭頂上緣，短腿時已在範圍外
    val lookBefore = rec.last["petTilt"]
    e.onTap(0.5f, 0.13f)
    app.run(e, 0.5f)
    assertEquals(lookBefore, rec.last["petTilt"])
    e.onTap(0.5f, 0.36f)
    app.run(e, 1.4f) // 歪頭是漸進的（#291）
    assertEquals(TouchRegion.HEAD.tilt, rec.last.getValue("petTilt"), 0.05f)
  }

  @Test fun defaultBodyKeepsOriginalRegions() {
    assertEquals(TouchRegion.HEAD, touchRegion(.5f, .13f))
    assertNull(touchRegion(.5f, .13f, short))
  }
}
