---
name: task-212-adopt-live
description: #212 進度：PR-1 8bada23、文件 PR #223、PR-2 #222 皆已合併（2026-12-13 D15/D16，master cc9a7fc）；剩 PR-3，待 PO 指定 async-storage 版本
metadata:
  type: project
---

#212（SHINUAN-ADOPT-LIVE-01，執行期資料來源＋R1 每日 3 胎）分 3 個程式 PR＋1 個文件 PR（D5 R2 授權，每個 PR 建立即用盡）。

- PR-1 #216 已合併（2026-12-12，D9，合併提交 8bada23）；QA 依 D7 只做第一部分。
- PR-2 #222：Codex R1 APPROVED(NB2)→D12 修正→Head c0ffbed，Codex R2 APPROVED 0/0；QA R1 第一部分 PASS 0/0（12-13 12:08，worktree 已清、歸檔 qa\pr222-r1-archive）；待 PO R3-A 與文件 PR 先合併。原 QA 派工（qa\prompt-copilot-qa-pr222-r1*.md，輸出 D:\Temp\shinuan-qa-pr222-report）。交付摘要 dev\delivery-summary.md 與 dev\pr2\ 兩份須同步（Codex 腳本只認前者；PR-1 摘要另存 delivery-summary-pr1.md）。Codex 須 -Repo 指向 PR-2 worktree。待 PO：錯誤文字、文件 PR 先合併（Q9 A）。
- 文件 PR #223（2026-12-13，Head 0fec638，worktree D:\Temp\shinuan-issue-212-docs，D13 順序 A：先於 #222 合併）；交付摘要 dev\docs\；Gemini 內審派工單 review\docs\prompt-gemini-internal-review-r1.md 待 PO 交 Gemini → 再 Codex 外審（Codex 腳本只認 dev\delivery-summary.md，送審前要處理路徑）。
- 2026-12-13：#223（D15）、#222（D16）已合併，master cc9a7fc；DISPATCHER 已交回 Manager 接 PR-3。
- PR-3（2026-12-13）：D17 版本 2.2.0＋R2；D18/D19 裁定 Q1～Q8；派工包階段 2-3 已併入 task-package.md、派工單 prompt-claude-dev-pr3.md（reviewer 預審修正後 PASS）；worktree D:\Temp\shinuan-issue-212-pr3、分支 feat/issue-212-pr3-app-wiring；段 A developer 開發中，段 B Gradle 由 Manager 跑，段 C 需 S21。子代理寫 Dropbox 可能被權限擋，備援 D:\temp_claude\shinuan-212-pr3\。
- （舊）PR-3 需先請 PO 指定 async-storage 版本（Q22 B）：候選 3.1.1（latest，peer react-native *，Android 函式庫自帶 KSP＋Room，可能撞 Kotlin/KSP 版本）或 2.2.0（2.x 最新，peer >=0.65 <1.0）；文件 PR 走 Gemini → ChatGPT 雙段審查。
- 待修：QA 第二部分範本寫死「第 1 輪沒有此資料夾」，第 2 輪起會被一致性檢查判輪次不一致。

**Why:** 跨 session 接續多 PR 任務。
**How to apply:** 接續時先讀 Dropbox tasks\SHINUAN-ADOPT-LIVE-01\po-decisions.md 最新 D 項。相關：[[pitfalls-grep-into-dispatch]]

**結案（2026-12-13）：** PR-3 #225 合併 8381306，#212 關閉；worktree 已清。檢討見 [[deliver-right-first-time]]、[[session-efficiency-212-pr3]]。
