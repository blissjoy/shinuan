---
name: dispatch-fixed-blocks
description: 派工單共用規則只放 templates\FIXED-BLOCKS.md，派工前跑 check-dispatch-consistency.mjs；三份範本＋Code Review 統一範本
metadata:
  type: project
---
2026-12-08 PO 要求杜絕範本與派工單前後不一致（起因：範本寫 PRD 僅核對標題，派工單卻寫「必讀 PRD」）。機制：固定區塊唯一來源 `D:\Dropbox\ai-bridge\shinuan\templates\FIXED-BLOCKS.md`（目前 READ-RULES v1、ROLES v1、SIGN v3（2026-12-09 擴及 Issue 主文／PR 內文／留言，新增角色 Issue 立案、PR 建立、PR 留言、PO 裁定紀錄）：第一行署名，格式由 check-dispatch-consistency.mjs --signature 檢查，PO 2026-12-08），範本逐字包含；`scripts\check-dispatch-consistency.mjs` 檢查派工單（run-codex-review.ps1／run-two-part-qa.ps1 自動跑，claude.exe -p 派工需手動跑）。Code Review 改用 `TEMPLATE-prompt-code-review.md`（Codex 與 ChatGPT 網頁版共用），舊 TEMPLATE-pr-chatgpt-dispatch 停用。

**Why:** 人工抄寫範本必然走樣，整份讀 PRD＋規格約 26 萬字元，燒額度。
**How to apply:** 改共用規則只改 FIXED-BLOCKS.md（版本 +1），同步範本後跑 `--templates`。寫任何派工單（含我自己 PO 直接派工時）都從範本產生並跑檢查。規則見總指揮手冊 §0.2。

## 2026-12-09 追加（PO D7）
- 新增 `QA-PARTB-READ v1`：只用於兩部分 QA 第二部分（範本 `TEMPLATE-prompt-copilot-qa-partB.md`，檔名含 partB → 檢查程式要求 QA-PARTB-READ＋ROLES＋SIGN，不放 READ-RULES）。READ-RULES v1 刻意不動，因 Code Review 派工單也用它，不能限制 Reviewer 整份讀 diff。
- `check-dispatch-consistency.mjs --two-part <主> <A> <B>`：另查三份 Head SHA、輪次（第 N 輪／-rN-part／qa-report-rN／QA-TASK RN）一致。
- 2026-12-09 PO 核准（PR #180 9 輪審查檢討，退件都出在當輪新改的程式）：新增 `DECISION-TRACE v1`（開發＋Code Review 範本，接在 ENV-RERUN 後；交付摘要必附 D 對照表，修正不得改壞先前 D 項）與 `REVIEW-COMPLETE v1`（只放 Code Review 範本，在「輸出格式」前；一次列完、增量審查也查呼叫端、漏列的標「前輪漏列」）；踩雷 PIT-014；入口檔規則 14。
- 範本固定區塊填入用 `D:\temp_claude\fill-fixed.cjs`（@@FIXED:<ID>@@ 佔位）；Bash heredoc 內的 Python 字串反斜線會被吃掉，改檔請用 Edit 工具。

## 2026-12-10 追加（PO 核准，PR #185 檢討）
- 第一部分派工單只附自己那份，不得引用「主派工單」（QA 會去翻主單、白花額度）。要核對 PRD 版本就把 READ-RULES 區塊逐字貼進第一部分，寫「依本派工單 READ-RULES 第 1 點」；PRD 檔名不能直接寫在指令裡（checkPrdMentions 會擋）。
- `check-dispatch-consistency.mjs --two-part` v3 自動擋：第一部分去除固定區塊後出現「主派工單」，或提到 READ-RULES 卻沒帶區塊。手冊 GUIDE-two-part-copilot-qa.md §3 第 1 點已同步。
- 2026-12-10 手冊瘦身（PO 核准）：同一規則細節只寫一處，其他地方留一行指向；兩本手冊的歷史／實測搬到 `templates\HISTORY.md`（H-1～H-9）；入口檔改為「總覽必讀、連結章節用到才讀」。新增規則時照此原則，不要在入口檔與兩本手冊重複寫長段。GEMINI.md 第 1 點已同步（PO 2026-12-10）。
