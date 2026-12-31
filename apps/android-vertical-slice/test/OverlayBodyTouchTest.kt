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
    assertEquals(36, cases.size)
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

  @Test fun sideRegionsMatchSharedFixture() {
    val cases = MiniJson.arr(fixture["sideCases"]).map { MiniJson.obj(it) }
    assertEquals(180, cases.size)
    for (c in cases) {
      val body = if (c["short"] as Boolean) short else OverlayBody.NORMAL
      val hit = touchRegion(
        (c["x"] as Double).toFloat(),
        (c["y"] as Double).toFloat(),
        body,
        local = (c["local"] as Double).toFloat(),
        facing = (c["facing"] as Double).toInt(),
      )
      assertEquals("$c", c["region"], hit?.name?.lowercase())
    }
  }

  @Test fun levelRegionsMatchSharedFixture() {
    val cases = MiniJson.arr(fixture["levelCases"]).map { MiniJson.obj(it) }
    assertEquals(249, cases.size)
    for (c in cases) {
      val body = if (c["short"] as Boolean) short else OverlayBody.NORMAL
      val hit = touchRegion(
        (c["x"] as Double).toFloat(),
        (c["y"] as Double).toFloat(),
        body.copy(level = OverlayBody.levelOf(c["level"] as Double)),
        (c["core"] as Double).toFloat(),
        (c["local"] as Double).toFloat(),
        (c["facing"] as Double).toInt(),
      )
      assertEquals("$c", c["region"], hit?.name?.lowercase())
    }
  }

  @Test fun invalidLevelIsZero() {
    assertEquals(listOf(0, 1, 2), listOf(0.0, 1.0, 2.0).map(OverlayBody::levelOf))
    for (bad in listOf(Double.NaN, 1.5, 3.0, -1.0, Double.POSITIVE_INFINITY)) assertEquals(0, OverlayBody.levelOf(bad))
    assertNull("未傳等級時胖出的地方仍是空白", touchRegion(.155f, .66f))
    assertEquals(TouchRegion.BACK, touchRegion(.155f, .66f, OverlayBody.NORMAL.copy(level = 2)))
  }

  @Test fun sideRegionsDefaultToFacingRight() {
    assertEquals(TouchRegion.TAIL, touchRegion(.13f, .3f, local = 9f))
    assertNull(touchRegion(.13f, .1f, local = 9f, facing = -1))
    assertEquals(TouchRegion.TAIL, touchRegion(.87f, .3f, local = 9f, facing = -1))
    assertEquals("正面動作不受朝向影響", TouchRegion.TAIL, touchRegion(.84f, .7f, facing = -1))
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

  /** 打盹（21）的觸控範圍比照睡覺（3）。 */
  @Test fun napTouchesLikeSleep() {
    val n = 50
    for (body in listOf(OverlayBody.NORMAL, short, OverlayBody.NORMAL.copy(level = 2))) {
      for (i in 0 until n) for (j in 0 until n) {
        val x = (i + 0.5f) / n
        val y = (j + 0.5f) / n
        assertEquals("$x,$y", touchRegion(x, y, body, 3f), touchRegion(x, y, body, 21f))
      }
    }
  }

  @Test fun defaultBodyKeepsOriginalRegions() {
    assertEquals(TouchRegion.HEAD, touchRegion(.5f, .13f))
    assertNull(touchRegion(.5f, .13f, short))
  }
}
