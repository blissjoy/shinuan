# Codex CLI 外部獨立 Code Review 派工單 — PR #178（R2 複審）

- **任務 ID：** `SHINUAN-RIVE-DATABIND-MIGRATE-2A`（GitHub Issue `#169` / PR `#178`）
- **Base SHA：** `72b08f81108d0f433ece41eb785907eeaf3eae8b`
- **前一輪（R1）已審 Head SHA：** `2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4`（R1 判定 Blocking `0` / Non-blocking `1`）
- **本輪（R2）待審 Head SHA：** `ba6036386df9b39ce934639e68188febc86fad15`
- **角色分工：** `Dev=Claude Code (sonnet) / Reviewer=Codex CLI (R2 外部唯讀複審) / QA=GitHub Copilot Free（於 Code Review APPROVED 且 0 Blocking / 0 Non-blocking 後執行） / Merge 授權=PO`
- **本輪起因：** Developer 依 R1 審查意見修正 `packages/cat-rive-web/README.md` 過時之舊 Input API 名稱（`checkInputContract`、`writeCatMainSMInputs`、`writeInputs` → `checkViewModelContract`、`writeCatMainVMProperties`、`writeProperties`），並已將 R1 修正交付摘要全文貼上 PR `#178`。

---

## 1. 審查範圍與重點

> **Windows PowerShell 5.1 編碼規定：** 凡讀取含中文之檔案，一律使用 `Get-Content -Encoding UTF8 -LiteralPath <路徑>`。

1. 先核對 Master PRD 標題列版本號為 `Master PRD v2.1.31` 與目前 `git rev-parse HEAD` 等於 `ba6036386df9b39ce934639e68188febc86fad15`。
2. 檢視增量變更：`git diff 2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4..ba6036386df9b39ce934639e68188febc86fad15`。
3. 核對 R1 所提唯一 Non-blocking 項目（`packages/cat-rive-web/README.md`）是否已完整對齊遷移後之 `packages/cat-rive-web/src/index.ts` 與 `inputs.ts` 匯出 API 名稱，且無引入新的錯誤或越界異動。
4. 確認 `git diff --name-only 72b08f81108d0f433ece41eb785907eeaf3eae8b..ba6036386df9b39ce934639e68188febc86fad15` 仍 100% 落於 `po-decisions.md` D1 白名單內且 0 觸及禁區。

---

## 2. 嚴格執行限制

1. **僅限唯讀檢視與分析：** 不得修改任何檔案，不得執行安裝、建置、測試、`git` 寫入、`gh` 或任何網路指令。
2. **讀檔編碼：** 讀檔一律使用 `Get-Content -Encoding UTF8 -LiteralPath <路徑>`。
3. **絕對禁區保護：** 嚴禁以任何方式存取、列出、搜尋或掃描 `docs/PO-step-by-step/`。
4. **語言與格式：** 審查報告以**繁體中文（台灣用語）**撰寫，嚴格誠實回報；最後 4 行必須嚴格採用以下格式（不可多空行或包在程式碼區塊內）：

REVIEW-RESULT: <APPROVED|CHANGES REQUESTED>
REVIEW-HEAD: ba6036386df9b39ce934639e68188febc86fad15
REVIEW-BLOCKING: <數字>
REVIEW-NONBLOCKING: <數字>
