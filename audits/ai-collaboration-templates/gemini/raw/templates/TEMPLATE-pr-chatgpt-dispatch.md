> **2026-12-08 起停用：** Code Review 派工單一律改用 `TEMPLATE-prompt-code-review.md`（Codex CLI 與 ChatGPT 網頁版共用）。本檔只保留作歷史紀錄，不得再用來寫新派工單。

## ChatGPT 外部工程審查派工單（{{REVIEW_STAGE}} — PR `#{{PR_NUMBER}}`）

- **專案：** `blissjoy/shinuan`（拾暖伴伴）
- **PR / Issue：** PR `#{{PR_NUMBER}}`（`Closes #{{ISSUE}}`）
- **分支：** `{{BRANCH_NAME}}` → `master`
- **Base SHA：** `{{BASE_SHA}}`
- **待審 Head SHA：** `{{HEAD_SHA}}`
- **角色分工（MOS3-07）：** `{{ROLE_SPLIT}}`
- **對應規格／設計路徑：** 依下方「閱讀範圍」區塊與規格定位表。
- **前置審查／實測留言連結：** {{PRIOR_EVIDENCE_LINK}}

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `{{SPEC_SHA}}`） |
| --- | --- | --- |
{{SPEC_SECTIONS}}

### 變更範圍與完整 GitHub 連結（強制附完整 URL 供 ChatGPT 直接檢視）
- **PR Diff 總覽：** https://github.com/blissjoy/shinuan/pull/{{PR_NUMBER}}/files
- **異動檔案清單（每檔皆附 `https://github.com/blissjoy/shinuan/blob/{{HEAD_SHA}}/<path>` 完整連結）：**
{{CHANGED_FILES_SUMMARY}}

### 審查重點與紅線邊界
1. 確認實際 diff 與規格／PO 裁決一致、具可測性與無歧義性。
2. 確認紅線零觸及（`docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md` 等未授權檔案均 0 筆異動）。
3. {{EXTRA_REVIEW_FOCUS}}

### 請 ChatGPT 審查輸出格式
- **審查報告與 PR 留言一律使用繁體中文（台灣用語）**（程式碼、路徑、命令、SHA 與狀態值 `APPROVED` / `READY TO MERGE` / `CHANGES REQUESTED` 保留原文）。
- 請針對 Head SHA `{{HEAD_SHA}}` 進行獨立審查，並**直接將完整審查結論回覆於本 PR `#{{PR_NUMBER}}` 留言區**。
- 請明確標示判定結果（`APPROVED` / `READY TO MERGE` 或 `CHANGES REQUESTED`）與 `Blocking` 數量（須為 `0` 始得進入下一關）。
