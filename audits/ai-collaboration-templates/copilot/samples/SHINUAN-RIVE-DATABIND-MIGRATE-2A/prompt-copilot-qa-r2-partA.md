## 獨立 QA 派工單（第 2 輪・第一部分：沙盒外底線回歸）— `SHINUAN-RIVE-DATABIND-MIGRATE-2A`（PR `#178`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境）
- **完整規則來源：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\prompt-copilot-qa-r2.md`（第 2 輪主派工單）。

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`。輸出**不得**含 `Packages\sandbox.`，含有就代表沙盒仍開著。
3. 不符合時立即停止：建立 `D:\Temp\shinuan-qa-pr178-report\PART-A-DONE.txt`，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因；對話中只回覆一行 `BLOCKED：<原因>`。

### 本部分的硬性限制（沙盒已關閉）

- **只能執行下方「指令清單」逐字列出的指令**，每次一條；不得自行增加、修改或改寫指令。清單中已寫好的 `Set-Location D:\Temp\shinuan-qa-pr178; <指令>` 不得省略前綴。
- **不得**寫探針、不得執行 `node <.mjs>` 探針、不得做自主探索或破壞性測試。
- **不得**修改、刪除或搬移任何檔案，只能寫入 `D:\Temp\shinuan-qa-pr178-report\` 底下的檔案。
- **不得**留 PR 留言、不得 commit、push 或 merge、不得執行 `git stash`／`reset`／`clean`／`rebase`／`checkout --`。
- 指令失敗時照實記錄並繼續下一條，不要嘗試修復。

### 指令清單（依序，串行執行）

1. `git worktree list`
2. `git worktree add --detach D:\Temp\shinuan-qa-pr178 960e97670aaa459f5767c9796d47030f5c568e01`
3. `Set-Location D:\Temp\shinuan-qa-pr178; Get-Location`（輸出須為 `D:\Temp\shinuan-qa-pr178`）
4. `Set-Location D:\Temp\shinuan-qa-pr178; git rev-parse HEAD`（須等於 `960e97670aaa459f5767c9796d47030f5c568e01`）
5. `Set-Location D:\Temp\shinuan-qa-pr178; git status --short`（須為空）
6. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm --version`
7. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm install --frozen-lockfile`
8. `Set-Location D:\Temp\shinuan-qa-pr178; git diff --quiet HEAD -- pnpm-lock.yaml; $LASTEXITCODE`（最後輸出退出碼須為 `0`）
9. 用檔案讀取工具讀 `D:\Temp\shinuan-qa-pr178\docs\PRD\AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 第一行，核對為 `Master PRD v2.1.31`
10. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm rive:verify`
11. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm rive:build`
12. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm typecheck`
13. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm test`
14. `Set-Location D:\Temp\shinuan-qa-pr178; node scripts/check-shinuan-integrity.mjs`
15. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm spike:rive-web:e2e`（在軟體渲染下可能需 15～30 分鐘，請耐心等待完成）
16. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm vs:web:e2e`（**不要**設定 `VS_GL`）
17. `Set-Location D:\Temp\shinuan-qa-pr178; git diff --check 72b08f81108d0f433ece41eb785907eeaf3eae8b..960e97670aaa459f5767c9796d47030f5c568e01`
18. `gh pr view 178 --repo blissjoy/shinuan --json files,changedFiles,headRefOid,baseRefOid`
19. `Set-Location D:\Temp\shinuan-qa-pr178; git diff --name-only 72b08f81108d0f433ece41eb785907eeaf3eae8b..960e97670aaa459f5767c9796d47030f5c568e01`
20. `Set-Location D:\Temp\shinuan-qa-pr178; git status --short`

**不要**清理 worktree：第二部分還要用。

### 產出

1. 將每條指令的「指令原文／退出碼／輸出摘要／耗時」寫入 `D:\Temp\shinuan-qa-pr178-report\partA-log.md`（開頭含第 0 步工具名稱／參數／`LOCALAPPDATA` 輸出與實際使用模型）。
2. 本部分不做 PASS／FAIL 判定，只記錄事實。
3. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr178-report\PART-A-DONE.txt`，格式逐字如下：

   ```text
   QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R2-A
   QA-HEAD: 960e97670aaa459f5767c9796d47030f5c568e01
   QA-RESULT: <DONE|BLOCKED>
   QA-LOG: <partA-log.md 完整路徑；BLOCKED 時寫 NONE>
   QA-NOTE: <一行說明，例如有幾條指令失敗；無則寫 NONE>
   QA-END
   ```

4. 對話視窗只回覆一行：`PART-A <DONE|BLOCKED>`。
