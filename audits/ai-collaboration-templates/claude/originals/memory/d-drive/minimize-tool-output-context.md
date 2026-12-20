---
name: minimize-tool-output-context
description: PO 在意 context／token 消耗：工具輸出只取需要的幾行，長流程交背景腳本或子代理
metadata:
  type: feedback
---

PO（2026-12-11）問「輸出許多 PowerShell 執行過程，會不會佔 context、耗 token」，並要我記下省用做法。

**Why:** 每次工具呼叫的指令與回傳結果都進 context，之後每輪都重讀；長輸出讓整個 session 成本上升，也更快觸發壓縮。

**How to apply:**
1. 讀檔、查狀態只取需要的行（`Select -Last N`、`Select-String`、`-First`），不整份 dump；表格用窄欄位。
2. 量大的工作（QA、Codex、長建置、大範圍搜尋）交背景腳本或子代理，只讀最後報告／判定。
3. 已確認過的檔案不重讀；長派工單用腳本產生（例如 gen-*.mjs），不逐字寫進 context。
4. 等背景工作時不要輪詢讀 log，等完成通知。
5. **（PO 2026-12-13 #212 PR-3）工作要交給子代理做，而且子代理不得把內容回貼到主對話：** 派工時要求子代理把完整結果寫入 Dropbox 任務資料夾的檔案，最終回覆限 3 行（檔案路徑、結論、阻塞與否）。主視窗不要自己大量讀設計稿與程式碼，要讀的部分交給子代理。

相關：[[subagent-cost-fresh-for-small-fixes]]、[[copilot-quota-and-model]]
