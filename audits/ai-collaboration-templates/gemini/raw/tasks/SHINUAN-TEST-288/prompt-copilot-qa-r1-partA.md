## 獨立 QA 派工單（第 1 輪・第一部分：沙盒外底線回歸與獨立實測）— `SHINUAN-TEST-288`（PR `#290` / Issue `#288`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境）
- **待測：** PR `#290`（`test/issue-288-compositing-asset-dirs-timeout`），Base `b570e0bbde91ca4b62c7520673d1900350a2ca98` → Head `c43f577bc1540d02e1d6f453d2735ff826f01966`
- **隔離與禁區：**
  - **嚴禁讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\` 下任何檔案（含 `delivery-summary.md`、`blocked-questions.md`、`PROGRESS.md`）。
  - **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄；驗證禁區 0 觸及僅透過下方 `gh pr view`、`git diff --name-only` 與 `check-shinuan-integrity.mjs`（嚴禁對 `git diff` 使用 `:(exclude)docs/PO-step-by-step/**`）。
  - **主工作區保護：** `D:\Joy codes\shinuan` 目前位於其他分支且有未提交變更，嚴禁對主工作區執行任何寫入、切分支或 `git stash`。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

（本任務不需引用規格文件）

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`。輸出**不得**含 `Packages\sandbox.`，含有就代表沙盒仍開著。
3. 確認 `D:\Temp\shinuan-qa-pr290` 不存在（若有殘留請停止回報）。
4. 不符合時立即停止：建立 `D:\Temp\shinuan-qa-pr290-report\PART-A-DONE.txt`，內容依下方格式，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因；在對話中只回覆一行 `BLOCKED：<原因>`。

### 本部分的硬性限制（因為沙盒已關閉，嚴格遵守）

- **只能執行下方「指令清單」逐字列出的指令**，每次一條；不得自行以 `;`、`&&`、管線組合（僅清單中已明寫之 `Set-Location ...; ...` 屬於允許之逐字組合），也不得自行增加、修改或改寫指令。唯一例外是第 0 步的 `echo $env:LOCALAPPDATA` 與建立 `D:\Temp\shinuan-qa-pr290-report\` 目錄。
- **不得**寫探針、不得執行 `node <.mjs>` 探針、不得做任何自主探索或破壞性測試。
- **不得**修改、刪除或搬移任何檔案，只能寫入 `D:\Temp\shinuan-qa-pr290-report\` 底下的檔案。
- **不得**留 Issue／PR 留言、不得 commit、push 或 merge、不得執行 `git stash`／`reset`／`clean`／`rebase`／`checkout --`。
- 清單中的指令失敗時，照實記錄並繼續下一條，**不要**嘗試修復或改用其他指令。
- **已知基準既有失敗說明（PIT-021／PIT-023／PO D05a）：** PO 已於 `D05a` 豁免 `source-guard.test.ts`（U-9）與 `cat-rive-bridge.test.ts`（AC-1）兩項基準既有失敗（另案 `#289` 追蹤）；若第 14 條全量測試出現這兩項失敗或 `tests/integration/cat-compositor-perf.test.ts`（TC-B1-04）超標，照實記錄即可，**不要**自行重跑或增加指令。
- **非獨立 QA 範圍聲明：** `dev/delivery-summary.md` 等 Developer 交接檔核對項（AC-6）屬 PO／協調端核對項，非本部分範圍。

### 指令清單（依序，串行執行；每條皆已明寫工作目錄）

1. `git -C "D:\Joy codes\shinuan" worktree list`
2. `git -C "D:\Joy codes\shinuan" worktree add --detach D:\Temp\shinuan-qa-pr290 c43f577bc1540d02e1d6f453d2735ff826f01966`
3. `git -C D:\Temp\shinuan-qa-pr290 rev-parse HEAD`（須等於 `c43f577bc1540d02e1d6f453d2735ff826f01966`）
4. `git -C D:\Temp\shinuan-qa-pr290 status --short`（須為空）
5. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 --version`（記錄輸出與是否發生下載）
6. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 install --frozen-lockfile --offline --ignore-scripts`
7. `git -C D:\Temp\shinuan-qa-pr290 diff --quiet HEAD -- pnpm-lock.yaml`（退出碼須為 `0`）
8. 依 READ-RULES 第 1 點，用檔案讀取工具讀取 `D:\Temp\shinuan-qa-pr290` 內該 PRD 檔案前 3 行，核對標題為 `Master PRD v2.1.33`
9. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 exec vitest run apps/web-vertical-slice/test/compositing.test.ts --no-cache`（記錄通過／失敗數與耗時，預期 `15 passed (15)`）
10. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 exec vitest run tests/unit/cat-compositor-pattern-coverage.test.ts --no-cache --maxWorkers=1 --no-file-parallelism`（記錄通過／失敗數與耗時，預期 `8 passed (8)`）
11. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 exec vitest run tests/unit/asset-registry-data.test.ts apps/android-vertical-slice/test/home-actions.test.ts apps/android-vertical-slice/test/stage-controller.test.ts --no-cache`（記錄檔數、通過／失敗數與耗時）
12. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 typecheck`（退出碼須為 `0`）
13. `Set-Location D:\Temp\shinuan-qa-pr290; node scripts/check-shinuan-integrity.mjs`（退出碼須為 `0`）
14. `corepack pnpm --dir D:\Temp\shinuan-qa-pr290 test`（記錄兩階段各自檔數、測試數、skipped、失敗數、失敗測試名稱與總耗時）
15. `git -C D:\Temp\shinuan-qa-pr290 diff --check b570e0bbde91ca4b62c7520673d1900350a2ca98..c43f577bc1540d02e1d6f453d2735ff826f01966`（退出碼須為 `0`）
16. `gh pr view 290 --repo blissjoy/shinuan --json number,state,files,changedFiles,headRefOid,baseRefOid`（核對 `changedFiles = 5`、Head SHA 與禁區 0 筆）
17. `git -C D:\Temp\shinuan-qa-pr290 diff --name-only b570e0bbde91ca4b62c7520673d1900350a2ca98..c43f577bc1540d02e1d6f453d2735ff826f01966`（完整清冊，驗證禁區 0 筆）
18. `git -C D:\Temp\shinuan-qa-pr290 status --short`（記錄結束時 worktree 狀態，須為空）

**不要**清理 worktree（留待派工端沙盒外統一清理）。

### 產出

1. 把每條指令的「指令原文／退出碼／輸出摘要／耗時」寫入 `D:\Temp\shinuan-qa-pr290-report\partA-log.md`。開頭另寫：
   - 第 0 步取得的工具名稱與參數清單原文、`LOCALAPPDATA` 輸出；
   - 實際使用的模型（無法得知時寫 `UNAVAILABLE`）。
2. 本部分**不做** PASS／FAIL 判定，只記錄事實。
3. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr290-report\PART-A-DONE.txt`，內容逐字為以下格式，之後不得再執行任何指令：

   ```text
   QA-TASK: SHINUAN-TEST-288 R1
   QA-HEAD: c43f577bc1540d02e1d6f453d2735ff826f01966
   QA-RESULT: <DONE|BLOCKED>
   QA-LOG: <partA-log.md 完整路徑；BLOCKED 時寫 NONE>
   QA-NOTE: <一行說明，例如有幾條指令失敗；無則寫 NONE>
   QA-END
   ```

4. 對話視窗只回覆一行：`PART-A <DONE|BLOCKED>`。