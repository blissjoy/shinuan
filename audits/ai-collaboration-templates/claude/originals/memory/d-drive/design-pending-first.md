---
name: design-pending-first
description: architect 設計完成後，先把全部待 PO 裁定事項逐題列給 PO 看，不得只挑重點或直接請求核准開工
metadata:
  type: feedback
---
architect（或任何設計）完成後，第一則回報先完整列出「待 PO 裁定」每一題（題號、白話問題、選項、建議），等 PO 逐題裁定；不要只挑幾題、也不要在同一則就請 PO 一次核准並派 developer。

**Why:** 2026-12-17 #270 DEV-1 設計回報時我只列 7 題重點並問「全部照建議＋派 developer？」，PO 回「設計出來後先給我看待裁定事項」。

**How to apply:** 回報設計時以完整表格呈現全部待裁定題；派 developer 前必須先有 PO 逐題（或明示全部）裁定，記入 po-decisions。
