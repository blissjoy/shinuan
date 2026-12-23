## 獨立 QA 派工單（第 1 輪・第二部分：沙盒內探索、判定與上鏈）— `SHINUAN-RIVE-DATABIND-MIGRATE-2A`（PR `#178`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境）
- **前提：** 第一部分已在沙盒外完成，紀錄在 `D:\Temp\shinuan-qa-pr178-report\partA-log.md`，worktree 位於 `D:\Temp\shinuan-qa-pr178`；派工端已把沙盒設定改回 `on`。
- **完整規則來源：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\prompt-copilot-qa.md`（主派工單）。其餘規定（必讀文件、防汙染、禁止讀 `dev\`、`docs/PO-step-by-step/` 絕對禁區、AC-1～AC-8、已知事項、自主探索、報告格式、強制全文上鏈）全部照舊適用。

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`，輸出**必須**含 `Packages\sandbox.`，代表 OS 沙盒已開。
3. 確認 `D:\Temp\shinuan-qa-pr178-report\PART-A-DONE.txt` 存在，且內容為 `QA-RESULT: DONE`。
4. 任一項不符合：建立 `D:\Temp\shinuan-qa-pr178-report\QA-DONE.txt`（格式見主派工單「完成訊號」），`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因，然後停止。

### 本部分的工作

1. **全程在沙盒內執行**，不得要求關閉沙盒，也不得改用其他方式繞過沙盒。
2. 讀 `D:\Temp\shinuan-qa-pr178-report\partA-log.md`，這是你（獨立 QA）在第一部分取得的實測紀錄，可以作為本輪證據。
3. 依主派工單步驟 3 審閱 `git -C D:\Temp\shinuan-qa-pr178 diff 72b08f81108d0f433ece41eb785907eeaf3eae8b..ba6036386df9b39ce934639e68188febc86fad15`，並於 `D:\Temp\shinuan-qa-pr178-report\` 自主撰寫並執行**至少 2 支獨立 `node` 探針（`.mjs`）**驗證 manifest／SHA-256 fail-closed 與 RML／17 槽契約結構。
4. 核對紅線與 D1 白名單（`gh pr view 178` 結果已在 `partA-log.md`，可直接引用）。
5. **清理：** 執行 `git -C "D:\Joy codes\shinuan" worktree remove --force D:\Temp\shinuan-qa-pr178`。沙盒內失敗時照實記錄即可，由總指揮在沙盒外清理，**不得**因此改判。
6. 依主派工單「報告產出與強制全文上鏈」撰寫 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\qa\qa-report-r1.md` 並以 `gh pr comment 178 --repo blissjoy/shinuan --body-file <路徑>` 全文上鏈。
   - 「執行位置」欄：第一部分的指令寫 `沙盒外（第一部分）`，本部分寫 `沙盒內`。
   - 「沙盒切換實測紀錄」一節分別記錄兩部分第 0 步結果。
   - 若沙盒內無法寫入 Dropbox 或 `gh pr comment` 失敗，改寫到 `D:\Temp\shinuan-qa-pr178-report\qa-report-r1.md`，`QA-PR-COMMENT` 寫 `NONE`，並在 `QA-NOTE` 註明。
7. 報告最後 4 行嚴格符合主派工單格式；最後一個動作是建立 `D:\Temp\shinuan-qa-pr178-report\QA-DONE.txt`。
