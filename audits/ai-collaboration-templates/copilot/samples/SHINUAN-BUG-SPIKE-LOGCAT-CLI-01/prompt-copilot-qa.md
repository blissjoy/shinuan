## 獨立 QA 派工單 — `SHINUAN-BUG-SPIKE-LOGCAT-CLI-01`（PR `#157`／Issue `#155`）

- **派工對象：** 獨立 QA（GitHub Copilot Free／指定 QA 執行者）
- **派工來源：** 專案規劃協調端（Gemini，依 PO 裁定）
- **任務分支：** `fix/issue-155-spike-logcat-cli` → `master`
- **前置審查狀態：** ChatGPT 外部獨立 Code Review R1（[issuecomment-7469387213](https://github.com/blissjoy/shinuan/pull/157#issuecomment-7469387213)）已針對最終 Head SHA `89792cd072a93c12bc5d847c788ff6b3fed9bd03` 判定 **`APPROVED`（Blocking `0`）**
- **角色分工（MOS3-07）：** `Dev=Claude Code / Reviewer=ChatGPT (R1 APPROVED) / QA=GitHub Copilot Free / Merge 授權=PO`
- **摘要：** 針對基準／Head SHA `89792cd072a93c12bc5d847c788ff6b3fed9bd03` 於獨立 detached `git worktree` 執行底線回歸＋自主探索與破壞性測試，並將完整 QA 報告全文留言上鏈。

---

請擔任「拾暖伴伴（blissjoy/shinuan）」**`SHINUAN-BUG-SPIKE-LOGCAT-CLI-01`（PR `#157`／Issue `#155`，Refs `#143` D-07、D-08）** 的獨立 QA（於 Code Review `APPROVED` 後，針對同一最終 PR Head SHA 在獨立 detached `git worktree` 實測）。

### 必讀與隔離邊界
- **待測 PR / Head SHA：** PR `#157`（分支 `fix/issue-155-spike-logcat-cli`，Base `0bbce3a0ec64381fe8a76b43110822c4eba7c798` → 已通過 ChatGPT Code Review `APPROVED` 之最終 Head SHA `89792cd072a93c12bc5d847c788ff6b3fed9bd03`）
- **派工包（僅驗證「自動化與獨立 QA 驗收範圍」AC）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\task-package.md`
- **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\po-decisions.md`
- **正式規格參照：** `Master PRD v2.1.31`（僅核對標題）、Issue `#155`（Refs `#143` D-07、D-08）、`apps/android-rive-spike/scripts/spike-c-lib.ts` 檔頭說明與 `po-decisions.md` D1 裁定（本單屬 Spike 電腦端腳本，原生層與 S21 實機不在本單範圍）
- **執行環境建議：** 請於一般本機終端機（如 PowerShell／VS Code 一般終端機，避免沙盒執行器無法存取 `%USERPROFILE%` 快取）串行執行 `corepack pnpm` 指令。
- **防汙染與範圍切割（嚴禁自相矛盾）：**
  - **禁止讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\dev\`（不得引用 Developer 自測作為通過證據）。
  - 凡派工包內涉及 Developer 交接與回報之項目（例如 `task-package.md` §7 `dev\delivery-summary.md`、§6 `dev\blocked-questions.md` 等），均屬「**PO／協調端核對項、非獨立 QA 範圍**」，**不列入本輪 QA 判定**，不得因未讀 `dev/` 而判 `INCOMPLETE`。
- **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄。驗證 PR 是否 0 筆涉及禁區時，**一律使用唯讀 PR 檔案清冊 `gh pr view 157 --json files,changedFiles`（或 `git diff --name-only 0bbce3a0ec64381fe8a76b43110822c4eba7c798..89792cd072a93c12bc5d847c788ff6b3fed9bd03`）搭配 `node scripts/check-shinuan-integrity.mjs` 驗證 `.gitignore`，嚴禁對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`**。
- **模型選配與揭露：** 本任務屬中低難度／2 檔純腳本與單元測試驗證，建議選用標準主力模型（如 `GPT-4.1`、`GPT-5 mini` 或 `Claude Sonnet`），嚴禁降級至極輕量／低階模型（如 `haiku`／`flash_lite`）執行破壞性與邊界探索，並於 QA 報告誠實揭露實際使用之模型（若執行介面未提供可核對之底層模型 ID，請標示 `UNAVAILABLE`）。

### 獨立實測步驟（請串行執行）
1. 建立 detached `git worktree` 指向 `89792cd072a93c12bc5d847c788ff6b3fed9bd03`（工作目錄放 `D:\temp\` 底下，不得改動主工作區或執行 `git stash`），並於該 worktree 內執行：
   - `corepack pnpm install --frozen-lockfile`（不新增或更新依賴，lockfile 維持不變）
2. **底線回歸檢核：** 於該 worktree 親自依序執行全部必要檢核：
   - `corepack pnpm typecheck`（退出碼須為 `0`）
   - `corepack pnpm exec tsc -p apps/android-rive-spike/scripts --noEmit`（退出碼須為 `0`；因腳本未納入根 `typecheck`，依 `task-package.md` §5 必須另行確認）
   - `corepack pnpm test`（兩階段，完整記錄各階段測試檔數／測試數／通過數／skipped，確認新增之 `tests/unit/android-rive-spike-cli-lib.test.ts` 與全量回歸皆全數通過）
   - `node scripts/check-shinuan-integrity.mjs`（退出碼須為 `0`）
   - `git diff --check 0bbce3a0ec64381fe8a76b43110822c4eba7c798..89792cd072a93c12bc5d847c788ff6b3fed9bd03`（確認無空白／換行／BOM 問題）
   - **誠實判定規則：** 若原始指令因環境無法執行，請如實標示 `UNAVAILABLE` 並附錯誤，不得以未執行或跳過的檢核冒充 `PASS`。
3. **紅線與清冊核對：**
   - 以 `gh pr view 157 --json files,changedFiles,headRefOid,baseRefOid`（及 `git diff --name-only 0bbce3a0ec64381fe8a76b43110822c4eba7c798..89792cd072a93c12bc5d847c788ff6b3fed9bd03`）核對 Head SHA 為 `89792cd072a93c12bc5d847c788ff6b3fed9bd03`，確認僅 2 個白名單檔案：
     1. `apps/android-rive-spike/scripts/spike-c-lib.ts`（只限 `argValue()`、`LogcatWatcher.onLine()` 與抽出的匯出純函式 `parseSpikeLogLine()`；其他函式與呼叫端 `serial()`、`spike-c.ts` 未改）
     2. `tests/unit/android-rive-spike-cli-lib.test.ts`（新增純函式單元測試，不呼叫 `adb` 或啟動子行程）
   - 確認以下紅線路徑 0 筆異動且無新增依賴：`packages/**`、`apps/android-rive-spike/src/**`、`apps/android-rive-spike/android/**`、其他腳本、`scripts/**`、`docs/PRD/**`、`docs/PO-step-by-step/**`、`pnpm-lock.yaml`、`GEMINI.md`、`.gitignore`、`.qwen/`。
4. **自主探索與破壞性測試（不可只照 AC 跑）：**
   - 獨立閱讀本次 PR 實際變更 `git diff 0bbce3a0ec64381fe8a76b43110822c4eba7c798..89792cd072a93c12bc5d847c788ff6b3fed9bd03`（不讀 `dev/`），以獨立 QA 工程師視角思考「SPEC 與派工包 AC 可能遺漏的邊界條件、負向輸入、CLI 參數邊界、原型污染或回歸風險」，**自主設計並於 worktree 內實測至少 2 項額外驗證**（例如：`argValue` 傳入空字串 `""`、單破折號負數值 `--soak-ms -1`、`--` 參數終止符、`--serial=abc` 等號寫法或重複旗標；`parseSpikeLogLine` 處理空格／Tab、極端非物件 JSON、特殊字元或原型鍵等；以及透過 `tsx` 實際以無裝置負向參數喚起 `spike-c-lib`／CLI 解析流程驗證不會將 `--out` 誤傳給 `adb -s`）。若涉及暫時性測試腳本，驗證完須立即刪除並確認 worktree `git status --short` 乾淨。
5. 測試結束後移除暫存 detached `git worktree`（確認 `git worktree list --porcelain` 僅剩主工作區）。

### 報告產出與強制上鏈
1. 撰寫完整獨立 QA 報告至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\qa\qa-report.md`（須含：判定 `PASS` / `FAIL` / `INCOMPLETE`、Base/Head SHA、每條指令實際執行結果與輸出摘要、逐項 QA AC 核對表（明確註記 `dev/delivery-summary.md` 等屬「PO／協調端核對項、非獨立 QA 範圍」）、**`## 自主探索與破壞性測試` 專節（記錄至少 2 項你自主設計的測試項目、動機、實測指令與結果，以及是否發現 AC 以外的新風險）**、`VERIFIED` 狀態標記、實際使用模型揭露，以及角色分工聲明 `Dev=Claude Code / Reviewer=ChatGPT (R1 APPROVED) / QA=GitHub Copilot Free / Merge 授權=PO`）。
2. **【強制全文上鏈】** 必須將完整 `qa-report.md` **全文**直接以 `gh pr comment 157 --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\qa\qa-report.md"` 留言於 PR `#157` 上，**禁止僅貼 3 行簡摘加本機 Dropbox 路徑**。
3. 對話視窗僅回報 3 行以內（判定結果／PR 留言連結／Head SHA）。
