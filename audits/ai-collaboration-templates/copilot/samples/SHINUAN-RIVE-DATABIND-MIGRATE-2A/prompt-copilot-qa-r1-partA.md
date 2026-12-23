## 獨立 QA 派工單（第 1 輪・第一部分：沙盒外底線回歸）— `SHINUAN-RIVE-DATABIND-MIGRATE-2A`（PR `#178`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境）
- **為何分兩部分：** 依 `templates\GUIDE-two-part-copilot-qa.md` 與 PO D1 裁定：
  - **第一部分（本單）：** 派工端先暫時關閉 VS Code 的 `chat.agent.sandbox.enabled`，在沙盒外逐字跑固定指令清單；
  - **第二部分：** 派工端把沙盒設定改回 `on` 後再派，在沙盒內做自主探索、判定與上鏈。
- **完整規則來源：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\prompt-copilot-qa.md`（主派工單）。本單將工作範圍限定在建立 worktree 與執行底線回歸清單；主派工單之必讀文件、防汙染、禁止讀 `dev\`、`docs/PO-step-by-step/` 絕對禁區規定全部照舊適用。

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`。輸出**不得**含 `Packages\sandbox.`，含有就代表沙盒仍開著。
3. 不符合時立即停止：建立 `D:\Temp\shinuan-qa-pr178-report\PART-A-DONE.txt`，內容依下方格式，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因；在對話中只回覆一行 `BLOCKED：<原因>`。

### 本部分的硬性限制（因為沙盒已關閉，以下比主派工單更嚴格）

- **只能執行下方「指令清單」逐字列出的指令**，每次一條；不得自行增加、修改或改寫指令，也不得自行用 `;`、`&&`、管線組合。清單中已寫好的 `Set-Location ...; <指令>` 屬於清單原文，要整條照抄送出。唯一例外是第 0 步的 `echo $env:LOCALAPPDATA`。
- **終端機每次呼叫都是新的程序，上一條的 `Set-Location` 不會保留**，所以清單中需要在 worktree 執行的指令都已寫成 `Set-Location D:\Temp\shinuan-qa-pr178; <指令>`。不得省略前綴。
- **不得**寫探針、不得執行 `node <.mjs>` 探針、不得做任何自主探索或破壞性測試（全部留到第二部分在沙盒內做）。
- **不得**修改、刪除或搬移任何檔案，只能寫入 `D:\Temp\shinuan-qa-pr178-report\` 底下的檔案。
- **不得**留 PR 留言、不得 commit、push 或 merge、不得執行 `git stash`／`reset`／`clean`／`rebase`／`checkout --`。
- 清單中的指令失敗時，照實記錄並繼續下一條，**不要**嘗試修復或改用其他指令。

### 指令清單（依序，串行執行）

1. `git worktree list`
2. `git worktree add --detach D:\Temp\shinuan-qa-pr178 ba6036386df9b39ce934639e68188febc86fad15`
3. `Set-Location D:\Temp\shinuan-qa-pr178; Get-Location`（輸出須為 `D:\Temp\shinuan-qa-pr178`）
4. `Set-Location D:\Temp\shinuan-qa-pr178; git rev-parse HEAD`（須等於 `ba6036386df9b39ce934639e68188febc86fad15`）
5. `Set-Location D:\Temp\shinuan-qa-pr178; git status --short`（須為空）
6. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm --version`（記錄輸出與是否發生下載）
7. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm install --frozen-lockfile`
8. `Set-Location D:\Temp\shinuan-qa-pr178; git diff --quiet HEAD -- pnpm-lock.yaml; $LASTEXITCODE`（最後輸出的退出碼須為 `0`）
9. 用檔案讀取工具讀 `D:\Temp\shinuan-qa-pr178\docs\PRD\AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 第一行，核對為 `Master PRD v2.1.31`
10. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm rive:verify`
11. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm rive:build`
12. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm typecheck`
13. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm test`（記錄測試檔數、測試數、skipped、失敗數與總耗時）
14. `Set-Location D:\Temp\shinuan-qa-pr178; node scripts/check-shinuan-integrity.mjs`
15. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm spike:rive-web:e2e`（記錄通過數、失敗數與總耗時；在軟體渲染下可能需 15～30 分鐘，請耐心等待完成）
16. `Set-Location D:\Temp\shinuan-qa-pr178; corepack pnpm vs:web:e2e`（記錄通過數、失敗數、實際繪圖後端與總耗時；**不要**設定 `VS_GL`）
17. `Set-Location D:\Temp\shinuan-qa-pr178; git diff --check 72b08f81108d0f433ece41eb785907eeaf3eae8b..ba6036386df9b39ce934639e68188febc86fad15`
18. `gh pr view 178 --repo blissjoy/shinuan --json files,changedFiles,headRefOid,baseRefOid`
19. `Set-Location D:\Temp\shinuan-qa-pr178; git diff --name-only 72b08f81108d0f433ece41eb785907eeaf3eae8b..ba6036386df9b39ce934639e68188febc86fad15`
20. `Set-Location D:\Temp\shinuan-qa-pr178; git status --short`（全部執行後，worktree 仍須為空）

- 每條指令的輸出中若出現 `D:\Joy codes\shinuan`（主工作區）作為執行根目錄，照實記錄在 `partA-log.md` 的 `QA-NOTE`。

**不要**清理 worktree：第二部分還要用。

### 產出

1. 把每條指令的「指令原文／退出碼／輸出摘要／耗時」寫入 `D:\Temp\shinuan-qa-pr178-report\partA-log.md`。開頭另寫：
   - 第 0 步取得的工具名稱與參數清單原文、`LOCALAPPDATA` 輸出；
   - 實際使用的模型（無法得知時寫 `UNAVAILABLE`）。
2. 本部分**不做** PASS／FAIL 判定，只記錄事實。
3. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr178-report\PART-A-DONE.txt`，內容逐字為以下格式，之後不得再執行任何指令：

   ```text
   QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R1-A
   QA-HEAD: ba6036386df9b39ce934639e68188febc86fad15
   QA-RESULT: <DONE|BLOCKED>
   QA-LOG: <partA-log.md 完整路徑；BLOCKED 時寫 NONE>
   QA-NOTE: <一行說明，例如有幾條指令失敗；無則寫 NONE>
   QA-END
   ```

4. 對話視窗只回覆一行：`PART-A <DONE|BLOCKED>`。
