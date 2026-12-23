## 獨立 QA 派工單（R3）— `SHINUAN-BUG-PETNAME-01`（PR `#148`／Issue `#145`）

- **派工輪次：** **R3 獨立 QA 派工**（R2 因 `corepack pnpm test` 第二段 TC-B1-04 效能中位數 20.345 ms／21.404 ms 未達 `< 20 ms` 判 `FAIL`；本單範圍其餘全部 `VERIFIED`。PO D6 裁定：程式碼與 Head 不變，在受控環境重跑）
- **派工對象：** 獨立 QA（GitHub Copilot Free／指定 QA 執行者）
- **派工來源：** AI Manager（Claude Code），依 PO D6
- **摘要：** 針對 Base `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` → Head `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`，在受控環境下於獨立 detached `git worktree` 完整重跑底線回歸（`corepack pnpm test` 連續 3 輪），並將完整 QA 報告全文留言上鏈。

---

請擔任「拾暖伴伴（blissjoy/shinuan）」**`SHINUAN-BUG-PETNAME-01`（PR `#148`／Issue `#145`，Refs `#144`）** 的 **R3 獨立 QA**（針對已通過 ChatGPT Code Review R2 `APPROVED` 的同一最終 Head SHA，在獨立 detached `git worktree` 實測）。

### 必讀與隔離邊界
- **待測 PR / Head SHA：** PR `#148`（ https://github.com/blissjoy/shinuan/pull/148 ，分支 `fix/issue-145-pet-name-sync` → `master`；Base `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` → 已通過 ChatGPT Code Review R2 `APPROVED`〔更正後 Blocking `0`、Non-blocking `0`，留言 `issuecomment-7456286545`〕之最終 Head SHA **`5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`**）
- **派工包（僅驗證「自動化與獨立 QA 驗收範圍」AC）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\task-package.md`
- **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\po-decisions.md`（D1～D6；D6 為本輪判讀規則）
- **正式規格參照：** `Master PRD v2.1.31`（僅核對標題）
- **防汙染與範圍切割：**
  - **禁止讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\dev\`（不得引用 Developer 自測作為通過證據）。
  - 派工包或決策紀錄中涉及 `dev/delivery-summary.md`、ChatGPT 外部審查派工單、MOS3-07 角色分工格式、PR 內文自測數字等項目，屬「**PO／協調端核對項、非獨立 QA 範圍**」，**不列入本輪 QA 判定**，不得因未讀 `dev/` 而判 `INCOMPLETE`。
- **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄。驗證 PR 是否 0 筆涉及禁區時，一律使用唯讀 PR 檔案清冊 `gh pr view 148 --json files,changedFiles`（或 `git diff --name-only b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`）搭配 `node scripts/check-shinuan-integrity.mjs` 驗證 `.gitignore`，嚴禁對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`。
- **暫存路徑限制：** 嚴禁寫入 `C:\Users\Joy\.gemini\`；任何暫存腳本或緩衝檔一律放 `D:\temp\.gemini\scratch\`，測後清理。
- **模型選配與揭露：** 若執行環境支援模型選擇，嚴禁降級至輕量模型執行破壞性與邊界探索，並於 QA 報告揭露實際使用之模型。

### R3 受控環境前置條件（PO D6，必做，並記錄在報告中）
1. 關閉其他重負載程式，包括其他建置、E2E、Gradle 建置、瀏覽器自動化、大型下載或索引。用 `Get-Process` 確認沒有 `playwright`、`chrome-headless-shell` 程序在執行；若有 `java` 程序，記錄它是否閒置。不得結束不是自己啟動的程序；有疑問時暫停並回報。
2. 電源配置設為「高效能」：`powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c`，並以 `powercfg /getactivescheme` 記錄。測試結束後還原為「平衡」：`powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e`。筆電須接上電源。
3. 開始前以 `(Get-CimInstance Win32_Processor).LoadPercentage` 取樣 3 次，間隔數秒，記錄 CPU 是否閒置（建議 < 20%）。
4. 每輪完整測試之間至少間隔 30 秒。

### 獨立實測步驟（R3 全量重跑）
1. 建立 detached `git worktree` 指向 `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`（路徑：`D:\temp\qa-pr148`；不得改動主工作區或執行 `git stash`）。
2. **底線回歸檢核（串行，每項須退出碼 `0`；無須跑 Web E2E）：**
   - `corepack pnpm install --frozen-lockfile`（確認 lockfile 無異動）
   - `corepack pnpm typecheck`
   - `corepack pnpm android-spike:typecheck`
   - `node scripts/check-shinuan-integrity.mjs`
   - `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`
   - **`corepack pnpm test -- --disableConsoleIntercept` 連續 3 輪**（追加參數只作用於第二段，用來顯示 TC-B1-04 中位數）。每輪記錄退出碼、第一段與第二段的檔案數、測試數、耗時，以及 TC-B1-04 中位數。
3. **判讀規則（PO D6）：**
   - 某輪**第一段總耗時 > 45 s**：表示機器受外部負載影響，該輪判 `INCOMPLETE（環境）`，不算 `FAIL`；記錄當時觀察到的負載，等環境恢復後補跑該輪。
   - 第一段 ≤ 45 s，而 TC-B1-04 中位數 ≥ 20 ms：該輪判 `FAIL`。
   - 3 輪都必須是有效輪且全部通過，才能判 `PASS`。
   - TC-B1-04 門檻 `< 20 ms` 不得放寬、略過或刪減。
4. **R1 複檢與本單專屬要點（同 R2 派工單，須重新實測，不得引用 R2 結果）：**
   1. Node 掃描本 PR 異動之全部 8 個檔案（C0〔tab、LF 除外〕、DEL、C1、`\p{Cf}` 含 U+FEFF）須為 **0 筆**；`save-state.test.ts:371` 為 `\uFEFF` 跳脫序列且 BOM 存檔測試通過。
   2. 紅線與範圍：8 個檔案皆落於 `packages/game-core/**` 與 `packages/adoption-flow/**`；0 筆觸及 `docs/PO-step-by-step/`、`docs/PRD/`、`GEMINI.md`、`pnpm-lock.yaml`、`.gitignore`、`apps/rive-web-spike/**`、`packages/cat-compositor/**`；零新增依賴。
   3. 葉節點與純淨度（D1、D3）、規則與去重一致性（D1）、存檔載入 Fail-Closed（D2、D4）：依派工包與決策紀錄核對。
5. **自主探索與破壞性測試：** 獨立閱讀 `git diff b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`（不讀 `dev/`），自主設計並實測至少 2 項額外破壞性邊界探測（建議至少 1 項與 R2 不同），測後清理探針並確認 worktree 乾淨。
6. 以 `gh pr view 148 --json files,changedFiles,headRefOid` 核對 Head SHA 與變更檔清冊。
7. 測試結束後清理暫存檔、移除 detached worktree（`git worktree remove D:\temp\qa-pr148`），並還原電源配置。

### 報告產出與強制上鏈
1. 撰寫完整獨立 QA 報告（R3）至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\qa\qa-report-r3.md`（**不得覆寫先前報告**）。須含：判定 `PASS` / `FAIL` / `INCOMPLETE`、Base/Head SHA、環境前置條件紀錄、每條指令實際結果與輸出摘要、3 輪測試數據表（退出碼、兩段檔案數／測試數／耗時、TC-B1-04 中位數、該輪判讀）、逐項 QA AC 核對表、**`## 自主探索與破壞性測試` 專節**、`VERIFIED` 狀態標記，以及角色分工聲明 `Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free / Merge 授權=PO`。
2. **【強制全文上鏈】** 以 `gh pr comment 148 --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\qa\qa-report-r3.md"` 將報告全文留言於 PR `#148`，禁止僅貼簡摘加本機路徑。
3. 報告與 PR 留言一律使用繁體中文（台灣用語）；對話視窗僅回報 3 行以內（判定結果／PR 留言連結／Head SHA）。
