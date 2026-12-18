> **署名：** 獨立 QA｜GitHub Copilot｜模型 mai-code-2｜2026-12-11 19:18（台北時間）

# SHINUAN-ART-INTAKE-01 獨立 QA 報告（R1）

## 結論

- **判定：FAIL**
- **Base SHA：** `1654583a2712f87e677ce141c2adf588ebba9a09`
- **Head SHA：** `6b08e11a7cccb5cdaf9a567c86a0165b21dd1051`
- **PR / Issue：** `blissjoy/shinuan#207` / `blissjoy/shinuan#179`
- **Blocking：1**
- **Non-blocking：1**
- **主要原因：** AC-7 要求 `corepack pnpm test` 退出碼 0，但 Part A 實測退出 1；既有未變更測試 `tests/integration/cat-compositor-perf.test.ts` 的 `TC-B1-04` 中位數為 `23.613 ms`，低於通過門檻 `20 ms`。Part B 單獨重跑仍為 `23.562 ms`，可穩定重現。

## 模型揭露

- 本報告依派工端指定與 D6 寫入模型欄：`mai-code-2`。
- 本次執行環境未揭露可自查的模型識別值；QA 直接觀察到的值為 `UNAVAILABLE`。依 PO 指示仍以派工端鎖定值 `mai-code-2` 簽署。

## 角色分工

`Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`

## 前置門檻與第 0 步

- **VERIFIED**：`AGENTS.md` 已讀取；Master PRD 首行為 v2.1.32。
- **VERIFIED**：終端工具為 `functions.powershell`。必要參數為 `command`、`description`；可選參數為 `initial_wait`、`shellId`、`mode`、`detach`。
- **VERIFIED**：第一部分 `echo $env:LOCALAPPDATA` 輸出 `C:\Users\Joy\AppData\Local`，確認非沙盒。
- **VERIFIED**：第二部分 `LOCALAPPDATA` 輸出 `C:\Users\Joy\AppData\Local\Packages\sandbox.{...}\AC`，包含 `Packages\sandbox.`，確認 OS 沙盒。
- **VERIFIED**：`PART-A-DONE.txt` 為 `QA-RESULT: DONE`。
- **VERIFIED**：`digest\diff-stat.txt`、`digest\diff\index.md`、`digest\evidence-summary.md` 均存在。
- **VERIFIED**：`prev-probes\` 不存在，兩支探針均為新增。
- PowerShell 5.1 不接受未加引號的 `Get-Date -Format yyyy-MM-dd HH:mm`，錯誤為 format 值解析失敗；改執行等價命令 `Get-Date -Format 'yyyy-MM-dd HH:mm'`，輸出 `2026-12-11 19:18`。

## 驗收條件核對

| AC | 判定 | 狀態 | 證據摘要 |
| --- | --- | --- | --- |
| AC-1 | PASS | VERIFIED | `assets/scene/` 根目錄只有 `manifest.json`、`backgrounds/`、`props/`、`status-icons/`；分類數量精確為 2／4／8，無額外檔案或子目錄。 |
| AC-2 | PASS | VERIFIED | 14 張 PNG 均以 Repo 內 manifest `source.sha256` 為基準重算一致；QA 依派工不做 Dropbox 來源端重比對。 |
| AC-3 | PASS | VERIFIED | manifest 為 schema 1、14 筆、依 `path` 字典序、2 空白縮排、LF、單一結尾換行、無 CR／drive path／反斜線；每筆欄位與型別完整。 |
| AC-4 | PASS | VERIFIED | 8 個圖示 ID 與 `packages/contracts/src/behavior.ts` 的 `ICON_IDS` 完全一致：`angry, ball, fish, heart, hospital, sleep_zzz, sweat, water`。 |
| AC-5 | PASS | VERIFIED | 14 張簽章、IHDR、chunk 邊界可解析；12 張 status icon／prop 皆為 color type 6 且 `hasAlpha=true`；2 張背景正確記錄為 color type 2、無 alpha。 |
| AC-6 | PASS | VERIFIED | `corepack pnpm vitest run tests/unit/scene-assets.test.ts`：24/24 通過；自有探針另重算 SHA-256、bytes、IHDR、tRNS、hasAlpha。 |
| AC-7 | FAIL | VERIFIED | 變更清冊正確為 16 個授權新增檔；typecheck 與 integrity 為 0；全量 test 為 1，`TC-B1-04` 中位數 `23.613 ms`，未達 `<20 ms`。Part B 複測 `23.562 ms`。 |
| AC-8 | PASS | VERIFIED | PR 清冊為 16 個新增檔；`packages/`、`apps/`、`scripts/`、`docs/`、`content/`、`assets/cats/`、`pnpm-lock.yaml` 零異動，未接線。 |

## 自主探索與破壞性測試

### 1. `probe-asset-audit.mjs`（新增）

- 理由：不重用 Repo 的 `sha256`、`readPngHeader` 或測試常數，獨立驗證 AC-1～AC-5。
- 執行位置：沙盒內。
- 指令：`node D:\Temp\shinuan-qa-pr207-report\probe-asset-audit.mjs D:\Temp\shinuan-qa-pr207`
- 結果：退出 0，`14` 張 PNG 全部解析；ICON IDs 全符；`errors=[]`。
- Q2：否。僅讀取 worktree，無破壞性寫入。

### 2. `probe-mutations.mjs`（新增）

- 理由：在 report 資料夾內複製 `assets/scene/` 後做變異，確認清冊、雜湊、排序、CR、絕對來源路徑會被擋下。
- 執行位置：沙盒內。
- 指令：`node D:\Temp\shinuan-qa-pr207-report\probe-mutations.mjs D:\Temp\shinuan-qa-pr207\assets\scene D:\Temp\shinuan-qa-pr207-report\mutation-sandbox`
- 第一次退出 1：探針未把刪檔導致的 `ENOENT` 映射為 inventory 拒絕；其他 5 項均正確。
- 第一次後只修改探針例外分類，第二次退出 0；所有 6 項均 `rejected=true`。
- 變異項目：雜湊竄改、刪除 PNG、多放檔案、manifest 反排序、CRLF、Drive 絕對 `source.path`。
- Q2：否。變異與刪除只發生於 report 資料夾暫存副本；worktree 狀態保持 clean。

## 指令與實際結果

| 執行位置 | 指令摘要 | 實際結果 |
| --- | --- | --- |
| 沙盒外（第一部分） | `echo $env:LOCALAPPDATA` | exit 0；無 `Packages\sandbox.` |
| 沙盒外（第一部分） | `git worktree add --detach ... 6b08e11...` | exit 0；detached Head 正確 |
| 沙盒外（第一部分） | `corepack pnpm install --frozen-lockfile` | exit 0；Lockfile up to date；508 packages；lockfile diff 0 |
| 沙盒外（第一部分） | `corepack pnpm typecheck` | exit 0 |
| 沙盒外（第一部分） | `corepack pnpm test` | **exit 1**；第一階段 109 files／2563 tests 通過，第二階段 `TC-B1-04` 失敗；中位數 `23.613 ms` |
| 沙盒外（第一部分） | `node scripts/check-shinuan-integrity.mjs` | exit 0；`shinuan integrity: ALL PASS` |
| 沙盒外（第一部分） | `gh pr view 207 --json files,changedFiles,headRefOid,baseRefOid` | exit 0；Base/Head 正確；16 files；0 筆涉及 `docs/PO-step-by-step/` |
| 沙盒外（第一部分） | `git diff --name-only ... -- pnpm-lock.yaml packages apps scripts docs content assets/cats` | exit 0；輸出空白 |
| 沙盒外（第一部分） | `git diff --check ...` | exit 0；無 whitespace error |
| 沙盒內 | `node probe-asset-audit.mjs ...` | exit 0；14/14；PASS；無錯誤 |
| 沙盒內 | `node probe-mutations.mjs ...`（第 2 次） | exit 0；baseline clean；6/6 變異遭拒絕 |
| 沙盒內 | `corepack pnpm vitest run tests/unit/scene-assets.test.ts` | exit 0；1 file／24 tests 全通過 |
| 沙盒內 | `corepack pnpm vitest run tests/integration/cat-compositor-perf.test.ts` | **exit 1**；`TC-B1-04` 中位數 `23.562 ms`，未達 `<20 ms` |
| 沙盒內 | `git status --short`、`git rev-parse HEAD` | worktree clean；Head `6b08e11a7cccb5cdaf9a567c86a0165b21dd1051` |
| 沙盒內 | `git -C D:\Joy codes\shinuan worktree remove --force D:\Temp\shinuan-qa-pr207` | **exit 255**；沙盒拒絕刪除 worktree 與 `.git/worktrees/...`，訊息為 `Invalid argument`；依派工不改判、不繞過 |

## 隔離等級複核

- **Q1=否：** 受測內容為 PR 內 PNG、manifest 與測試；未下載或執行外來內容。
- **Q2=否：** 自主破壞測試只刪改 report 資料夾內暫存副本，不會影響 worktree、Repo 或環境。
- **Q3=否：** 未停止程序、未開網路埠、未連接實機。
- **Q4=否：** 受測物不是治理、守門或清理腳本；唯一守門結果是第一部分唯讀執行結果。
- **複核結論：** Q1～Q4 皆否，與主派工單 `一般 worktree` 一致；不因第二部分實際執行於 OS 沙盒而重分類。

## 沙盒切換實測紀錄

| 部分 | `LOCALAPPDATA` | 判定 |
| --- | --- | --- |
| 第一部分（非沙盒） | `C:\Users\Joy\AppData\Local` | 不含 `Packages\sandbox.`；符合第一部分要求 |
| 第二部分（OS 沙盒） | `C:\Users\Joy\AppData\Local\Packages\sandbox.{a8db16b9-6afe-4934-b61c-ce220bd04dbe}\AC` | 含 `Packages\sandbox.`；符合第二部分要求 |

## 實際開啟的檔案與理由

- `prompt-copilot-qa-r1-partB.md`：第 0 步、閱讀範圍、AC、上鏈與輸出格式。
- `task-package.md` 第 8 節：AC-1～AC-8 原文。
- `po-decisions.md`：D3～D7 範圍、Non-blocking 與 Head 依據。
- `digest\diff-stat.txt`、`digest\diff\index.md`：確認 16 檔變更與按需 diff 範圍。
- `digest\diff\assets__scene__manifest.json.diff`：核對 manifest 全部 14 筆欄位。
- `digest\diff\tests__unit__scene-assets.test.ts.diff`：核對 AC-1～AC-6 測試覆蓋與已知缺口。
- `packages/contracts/src/behavior.ts` L65–L74：核對 `ICON_IDS`。
- `digest\evidence-summary.md`：確認本任務無 S21 `result.json`。
- `prompt-copilot-qa-r1.md` 搜尋定位 Q1～Q4：複核隔離等級。
- `tests/integration/cat-compositor-perf.test.ts` 搜尋定位 `TC-B1-04`：核對失敗測試與閾值來源；該檔未被本 PR 修改。
- 未開啟 `dev/`，未存取或搜尋 `docs/PO-step-by-step/`。

## 已知事項與缺失

- **Blocking 1：** AC-7 全量 test 非綠；`TC-B1-04` 512×512 中位數持續超過 20 ms。
- **Non-blocking 1：** D5 已裁定不修之 `source.path` 未拒絕 `/` 開頭或 `..`；依 PO 裁定不列為本輪缺失。
- 本 PR 只新增素材與素材測試；失敗效能測試及其實作未出現在異動清冊，因此可歸因為當前環境下既有回歸基準超標，但仍不符合 AC-7 的退出碼 0 門檻。
- 沙盒內 worktree 清理失敗為環境限制；未重試或繞過，交派工端於沙盒外清理。

## 最終狀態

- **FAIL / VERIFIED**
- Head 與 PR 清冊已核對；素材與其測試全部通過；底線全量測試有 1 個阻擋失敗。

QA-RESULT: FAIL
QA-HEAD: 6b08e11a7cccb5cdaf9a567c86a0165b21dd1051
QA-BLOCKING: 1
QA-NONBLOCKING: 1
