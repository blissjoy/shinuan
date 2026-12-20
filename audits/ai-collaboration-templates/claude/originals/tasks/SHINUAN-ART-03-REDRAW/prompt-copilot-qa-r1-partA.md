## 獨立 QA 派工單（第 1 輪・第一部分：沙盒外底線回歸、資產與 Rive 驗證）— `SHINUAN-ART-03-REDRAW`（PR `#296`／Issue `#260`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境；模型由派工端指定）
- **待測：** Base `fb137888956c002e099f4a75f31e758de40e451e` → 已通過 Code Review `APPROVED` 之最終 Head `47c70a951984ec8a3ac16b77d5272384d34d7c79`
- **隔離與禁區：**
  - **嚴禁讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\`（含預覽圖與交付摘要）。
  - **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄；驗證禁區 0 觸及僅透過下方 `gh pr view`、`git diff --name-only` 與 `check-shinuan-integrity.mjs`。
  - **主工作區保護：** `D:\Joy codes\shinuan` 位於其他分支且有未提交變更，嚴禁對主工作區執行任何寫入、切分支或 `git stash`（下方第 2 條 `worktree add` 除外）。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

（本任務第一部分不需引用規格文件）

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`。輸出**不得**含 `Packages\sandbox.`，含有就代表沙盒仍開著。
3. 確認 `D:\Temp\shinuan-qa-pr296` 不存在、`D:\Temp\shinuan-qa-pr296-report\rive-shots` 不存在（若有殘留請停止回報）。
4. 不符合時立即停止：建立 `D:\Temp\shinuan-qa-pr296-report\PART-A-DONE.txt`，內容依下方格式，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因；在對話中只回覆一行 `BLOCKED：<原因>`。

### 本部分的硬性限制（因為沙盒已關閉，嚴格遵守）

- **只能執行下方「指令清單」逐字列出的指令**，每次一條；不得自行以 `;`、`&&`、管線組合（清單中已明寫之 `Set-Location ...; ...` 屬於允許之逐字組合），也不得自行增加、修改或改寫指令。唯一例外是第 0 步的 `echo $env:LOCALAPPDATA` 與建立 `D:\Temp\shinuan-qa-pr296-report\` 目錄。
- **不得**寫探針、不得執行 `node <.mjs>` 探針、不得做任何自主探索或破壞性測試。
- **不得**修改、刪除或搬移任何檔案，只能寫入 `D:\Temp\shinuan-qa-pr296-report\` 底下的檔案（Rive CLI 截圖指令本身產生的輸出也只寫在該目錄底下）。
- **不得**留 Issue／PR 留言、不得 commit、push 或 merge、不得執行 `git stash`／`reset`／`clean`／`rebase`／`checkout --`。
- 清單中的指令失敗時，照實記錄並繼續下一條，**不要**嘗試修復或改用其他指令。
- **效能測試例外（PIT-021）：** 若第 10 條全量測試中**僅有** `tests/integration/cat-compositor-perf.test.ts`（TC-B1-04）超標，照實記錄於日誌，本部分不自行增加指令。

### 指令清單（依序，串行執行；每條皆已明寫工作目錄）

1. `git -C "D:\Joy codes\shinuan" worktree list`
2. `git -C "D:\Joy codes\shinuan" worktree add --detach D:\Temp\shinuan-qa-pr296 47c70a951984ec8a3ac16b77d5272384d34d7c79`
3. `git -C D:\Temp\shinuan-qa-pr296 rev-parse HEAD`（須等於 `47c70a951984ec8a3ac16b77d5272384d34d7c79`）
4. `git -C D:\Temp\shinuan-qa-pr296 status --short`（須為空）
5. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 --version`（記錄輸出與是否發生下載）
6. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 install --frozen-lockfile`
7. `git -C D:\Temp\shinuan-qa-pr296 diff --quiet HEAD -- pnpm-lock.yaml`（退出碼須為 `0`）
8. 依本派工單 READ-RULES 第 1 點，用檔案讀取工具讀取 `D:\Temp\shinuan-qa-pr296` 內該 PRD 檔案前 3 行，核對標題為 `Master PRD v2.1.33`
9. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 typecheck`
10. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 test`（記錄兩階段各自檔數、測試數、skipped、失敗數與總耗時）
11. `Set-Location D:\Temp\shinuan-qa-pr296; node scripts/check-shinuan-integrity.mjs`
12. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 exec tsx scripts/check-pattern-coverage.ts`
13. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 art:verify`
14. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 art:registry:check`
15. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 rive:verify`
16. `New-Item -ItemType Directory D:\Temp\shinuan-qa-pr296-report\rive-shots`
17. `& "$env:USERPROFILE\.rive\bin\rive.exe" D:\Temp\shinuan-qa-pr296\assets\rive\shinuan-cat-rml --screenshot=D:\Temp\shinuan-qa-pr296-report\rive-shots\belly_f060.png --data=localMotionIndex=5 --advance=60`
18. `& "$env:USERPROFILE\.rive\bin\rive.exe" D:\Temp\shinuan-qa-pr296\assets\rive\shinuan-cat-rml --screenshot=D:\Temp\shinuan-qa-pr296-report\rive-shots\idle_after_belly_f090.png --data=localMotionIndex=5 --advance=60 --data=localMotionIndex=0 --advance=90`
19. `& "$env:USERPROFILE\.rive\bin\rive.exe" D:\Temp\shinuan-qa-pr296\assets\rive\shinuan-cat-rml --screenshot=D:\Temp\shinuan-qa-pr296-report\rive-shots\idle_control_f090.png --advance=90`
20. `Get-ChildItem D:\Temp\shinuan-qa-pr296-report\rive-shots -File | Select-Object Name,Length`（須有 3 個 PNG）
21. `git -C D:\Temp\shinuan-qa-pr296 status --short`（記錄第 9～19 條後 worktree 是否仍乾淨）
22. `git -C D:\Temp\shinuan-qa-pr296 diff --check fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79`
23. `gh pr view 296 --repo blissjoy/shinuan --json number,state,headRefOid,baseRefOid,changedFiles,files`（核對 `headRefOid` 等於待測 Head）
24. `git -C D:\Temp\shinuan-qa-pr296 diff --name-only fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79`（完整清冊，驗證禁區與 `docs/PRD/`、`packages/game-core/`、`pnpm-lock.yaml`、`package.json` 0 筆）
25. 用檔案讀取工具（圖片檢視）依序開啟第 17～19 條的 3 張 PNG，只記錄看到的事實：翻肚畫面中頭與身體的相對位置、兩隻前爪是否露出、耳朵與尾巴是否完整在畫布內；切回 idle 與對照組的整體位置是否一致。

**不要**清理 worktree（留待派工端在沙盒外統一清理）。

### 產出

1. 把每條指令的「指令原文／退出碼／輸出摘要／耗時」寫入 `D:\Temp\shinuan-qa-pr296-report\partA-log.md`。開頭另寫：
   - 第 0 步取得的工具名稱與參數清單原文、`LOCALAPPDATA` 輸出；
   - 實際使用的模型（無法得知時寫 `UNAVAILABLE`）。
2. 本部分**不做** PASS／FAIL 判定，只記錄事實。
3. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr296-report\PART-A-DONE.txt`，內容逐字為以下格式，之後不得再執行任何指令：

   ```text
   QA-TASK: SHINUAN-ART-03-REDRAW R1
   QA-HEAD: 47c70a951984ec8a3ac16b77d5272384d34d7c79
   QA-RESULT: <DONE|BLOCKED>
   QA-LOG: <partA-log.md 完整路徑；BLOCKED 時寫 NONE>
   QA-NOTE: <一行說明，例如有幾條指令失敗；無則寫 NONE>
   QA-END
   ```

4. 對話視窗只回覆一行：`PART-A <DONE|BLOCKED>`。
