package com.shinuan.vslice.overlay

/**
 * 桌面跳台 Virtual Perch Grid（#248 Step 2）。純 JVM Kotlin（不依賴 android.*），
 * 對齊 `packages/mobile-overlay-core` 的 perch-grid.ts 預設格線；重力、跳躍弧線、單向著陸與可走判定
 * 已移至 L2 物理套件 overlay.motion（#324 PR-2）。
 * 僅記錄 [0,1] 正規化座標，不含任何 App 名稱或 package name。
 */
enum class PerchPreset(val id: String, val cols: Int, val rows: Int) {
  GRID_4X5("4x5", 4, 5),
  GRID_4X6("4x6", 4, 6),
  GRID_5X6("5x6", 5, 6),
  ;

  companion object {
    val DEFAULT: PerchPreset = GRID_4X6

    /** Fail-Closed：未知或空值一律回退 4x6。 */
    fun fromId(id: String?): PerchPreset = values().firstOrNull { it.id == id } ?: DEFAULT

    fun isValidId(id: String?): Boolean = values().any { it.id == id }
  }
}

enum class PerchKind { WIDGET, APP_TILE, DOCK }

data class PerchPlatform(
  val id: String,
  val kind: PerchKind,
  val x1Norm: Float,
  val x2Norm: Float,
  /** 著陸上緣 Y 比率：0 < yNorm <= 1 */
  val yNorm: Float,
  val enabled: Boolean = true,
)

object PerchGrid {
  const val WIDGET_ID = "widget_top"
  const val DOCK_ID = "dock"
  private const val MARGIN_X = 0.05f

  private fun round4(n: Float): Float = Math.round(n * 10000f) / 10000f

  /** 內建預設格線：頂部 widget、rows×cols 個 app_tile、底部 dock（與 createDefaultPerchGridConfig 一致）。 */
  fun createPlatforms(preset: PerchPreset): List<PerchPlatform> {
    val list = ArrayList<PerchPlatform>()
    list.add(PerchPlatform(WIDGET_ID, PerchKind.WIDGET, 0.05f, 0.95f, 0.20f, true))
    val tileW = (1f - MARGIN_X * 2f) / preset.cols
    val rowStep = 0.62f / preset.rows
    for (r in 1..preset.rows) {
      val y = round4(0.25f + r * rowStep)
      for (c in 1..preset.cols) {
        val x1 = round4(MARGIN_X + (c - 1) * tileW)
        val x2 = round4(MARGIN_X + c * tileW)
        list.add(PerchPlatform("grid_r${r}_c$c", PerchKind.APP_TILE, x1, x2, y, true))
      }
    }
    list.add(PerchPlatform(DOCK_ID, PerchKind.DOCK, 0f, 1f, 0.95f, true))
    return list
  }
}
