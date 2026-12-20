---
name: issue-body-expand-and-sync
description: Issue 主文要展開所引用 md 的內文，來源 md 一改就要同步更新 Issue
metadata:
  type: feedback
---

規則：GitHub Issue 主文引用 md（po-decisions、派工包、ADR 段落等）時，要把引用的內容全文展開放進 Issue，不能只寫路徑。內容以「附件 A/B/C…」排列，每段註明來源路徑。來源 md 只要改過，就必須用 `gh issue edit --body-file` 同步更新該 Issue 主文。（PO 2026-12-08 先後對 #168、#169、#170 提出）

**Why:** PO 和外部 AI 看 Issue 時無法讀取 Dropbox 和本機檔案，只給路徑他們看不到內容。

**How to apply:** 開 Issue 或修改派工包、po-decisions 之後，重新產生 Issue 主文並 edit。#169／#170 可用 `D:\temp_claude\shinuan-139-verify\build-issue-bodies.mjs` 重新產生（它讀 master 版 ADR-004 與 D9）。#168 合併後 ADR-004 內文會變，要重跑這支腳本更新 #169、#170。相關：[[use-dropbox-templates-for-dispatch]]
