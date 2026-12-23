# Codex CLI 外部獨立 Code Review 派工單 — PR #178（R1 首輪）

- **任務 ID：** `SHINUAN-RIVE-DATABIND-MIGRATE-2A`（GitHub Issue `#169` / PR `#178`）
- **任務性質：** ADR-004 第 2a 單 — `CatMainSM` Data Binding 全量遷移（RML／`.riv` manifest／`cat-compositor`／`cat-rive-bridge`／`cat-rive-web`／Web 應用層／契約修訂）
- **Base SHA：** `72b08f81108d0f433ece41eb785907eeaf3eae8b`
- **本輪待審 Head SHA：** `2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4`
- **角色分工：** `Dev=Claude Code (sonnet) / Reviewer=Codex CLI (R1 外部唯讀審查) / QA=GitHub Copilot Free（於 Code Review APPROVED 且 0 Blocking / 0 Non-blocking 後執行） / Merge 授權=PO`
- **本輪起因：** Developer 完成 S1（擴充版 Probe）→ S2（RML／套件／Web／契約實作）→ S3（全量驗證、commit、push、建 PR `#178` 與全文貼交付摘要），進入首輪外部獨立 Code Review（R1）。

---

## 1. 必讀基準檔案（請以唯讀指令讀取）

> **Windows PowerShell 5.1 編碼規定：** 凡讀取含中文之檔案，一律使用 `Get-Content -Encoding UTF8 -LiteralPath <路徑>`。

1. Master PRD 版本確認：`docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md`（僅核對標題列版本號為 `Master PRD v2.1.31`）。
2. 任務派工包：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\task-package.md`（核對 AC-1～AC-8、D1 白名單與禁止範圍）。
3. PO 裁定紀錄：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\po-decisions.md`（核對 D1 選項 A 與範圍邊界）。
4. 規格與 ADR 基準：
   - `docs/decisions/ADR-004-rive-data-binding-migration.md`
   - `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`
   - `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`
   - `docs/specs/PHASE-B-SPEC-MAP.md`

---

## 2. 審查範圍與重點

- **變更範圍：** `git diff --stat 72b08f81108d0f433ece41eb785907eeaf3eae8b..2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4` 與 `git diff 72b08f81108d0f433ece41eb785907eeaf3eae8b..2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4`（共 45 檔）。
- **重點查核清單：**
  1. **白名單與紅線合規：**
     - 所有異動檔是否 100% 落於 `po-decisions.md` D1 白名單內。
     - 絕對禁止異動清單 0 觸及：`docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/**`、`packages/contracts/**`、`apps/android-rive-spike/**`、`.claude/**`、`.gitignore`、`pnpm-lock.yaml`、本機 Untracked 檔（如 `GEMINI.md`）。
  2. **RML 與 `.riv` / manifest 一致性（AC-2、AC-3、AC-4）：**
     - `CatMainVM` 12 屬性、216 條 `TransitionViewModelCondition`、4 處 `BlendState1DViewModel`，無殘留舊 `StateMachineInput`／`BlendState1DInput`／舊條件型別。
     - 17 槽 `assetId`（`1..17`）與 `uniqueName` 命名／對應一致；`shinuan_cat_core.manifest.json` 之 SHA-256、檔名與 fail-closed 驗證邏輯正確無繞過。
  3. **套件與 Web 應用層實作（AC-5、AC-6）：**
     - `packages/cat-compositor`、`packages/cat-rive-bridge`、`packages/cat-rive-web`、`apps/rive-web-spike`、`apps/web-vertical-slice` 對 ViewModel / Data Binding 寫入、reset、trigger、錯誤處理、型別邊界與既有相容性無回歸缺陷。
     - 是否殘留未清理的過時 State Machine Input 呼叫或註解誤導。
  4. **測試覆蓋與契約文件一致性（AC-7、AC-8）：**
     - 單元測試與 E2E 測試是否確實覆蓋新 Data Binding 契約（無為求通過而弱化斷言或跳過關鍵案例）。
     - `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`、`docs/specs/PHASE-B-SPEC-MAP.md`、`docs/decisions/ADR-004-rive-data-binding-migration.md` 與實際實作（屬性名、17 槽、manifest、fallback）是否一致。

---

## 3. 嚴格執行限制

1. **僅限唯讀檢視與分析：** 不得修改任何檔案，不得執行安裝、建置、測試、`git` 寫入、`gh` 或任何網路指令。
2. **讀檔編碼：** 讀檔一律使用 `Get-Content -Encoding UTF8 -LiteralPath <路徑>`。
3. **絕對禁區保護：** 嚴禁以任何方式存取、列出、搜尋或掃描 `docs/PO-step-by-step/`。
4. **語言與格式：** 審查報告以**繁體中文（台灣用語）**撰寫，逐項區分 Blocking 與 Non-blocking（若有問題請附確切檔案路徑、行號與修法建議）；嚴格誠實回報，未讀檔或未確認之處明示限制。
5. **報告最後 4 行必須嚴格採用以下格式（不可多空行或包在程式碼區塊內）：**

REVIEW-RESULT: <APPROVED|CHANGES REQUESTED>
REVIEW-HEAD: 2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4
REVIEW-BLOCKING: <數字>
REVIEW-NONBLOCKING: <數字>
