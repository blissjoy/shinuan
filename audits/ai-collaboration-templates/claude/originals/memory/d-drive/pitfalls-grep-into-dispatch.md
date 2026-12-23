---
name: pitfalls-grep-into-dispatch
description: 派工前 grep Dropbox pitfalls\PITFALLS.md 相關條目貼進派工單「相關踩雷」並上鏈 PR；任務踩雷要新增條目
metadata:
  type: feedback
---

PO 2026-12-09（PR #180 來回 8 輪後）要求：把踩過的雷記下來，之後類似功能開發時 grep 出來放進 PR，提醒 QA 注意，以降低成本。

**Why:** #180 為「截圖像素自動驗收短暫動畫」付出多輪退件（判定區寫死、環境變更未全測、方向未鎖、鎖定未讀回、screencap 漏拍），每輪都花外部審查與 QA 額度。

**How to apply:**
- 踩雷檔：`D:\Dropbox\ai-bridge\shinuan\pitfalls\PITFALLS.md`（PIT-001 起；每條有「標籤：」行，內容不得含本機路徑，可貼公開 PR）。
- 開發、Code Review、QA（主／第二部分）範本都有「相關踩雷」一節與 `{{PITFALLS}}`，未填不能過一致性檢查；入口檔規則 13。
- **PR 內文**另寫 `## QA 注意事項（相關踩雷）`：條目編號、標題、「驗收時檢查」（PO 明確要的是「我送的 PR 上註明，讓 QA 看到」）；修正輪新增條目時 `gh pr edit` 同步。開發範本第 4 點已寫入。
- 任務中同一原因退件 ≥ 2 次或花一整輪查根因 → 結束前新增條目。

相關：[[env-change-rerun-all-visual]]、[[dispatch-fixed-blocks]]
