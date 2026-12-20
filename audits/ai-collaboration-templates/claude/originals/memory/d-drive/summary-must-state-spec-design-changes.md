---
name: summary-must-state-spec-design-changes
description: 交付最終總結（delivery-summary／PR）須明確註明是否改動規格或 Design 檔
metadata:
  type: feedback
---

完成任務後的最終總結（delivery-summary.md、PR 內文、對話回報）必須明確註明：本次是否改動規格（docs/specs/、docs/PRD/）或 Design 檔；若未改動但有連帶待勘誤／另案（如規格 §5 勘誤 PR、B1-01b 資產規格），須一併列出。

**Why:** PO 於 2026-12-03 SHINUAN-B1-02 詢問「這有改到規格 or design 嗎？」後指示「完成後要在最後的總結註明」。

**How to apply:** 每次交付摘要加一節「規格／Design 異動聲明」：已改檔案（含路徑）或「無」，加上連帶待辦文件。
