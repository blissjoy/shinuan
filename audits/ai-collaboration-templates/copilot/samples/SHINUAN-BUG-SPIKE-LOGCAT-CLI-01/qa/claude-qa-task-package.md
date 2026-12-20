# Fallback 獨立 QA 派工包｜SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（PR #157／Issue #155）

> 依據：`po-decisions.md` D2（Copilot 沙盒阻擋，改由 Claude `qa` 子代理代測）

## 0. 識別

| 項目 | 內容 |
| --- | --- |
| PR | `#157`（`Closes #155`，Refs `#143` D-07、D-08） |
| Base SHA | `0bbce3a0ec64381fe8a76b43110822c4eba7c798` |
| 待測 Head SHA | `89792cd072a93c12bc5d847c788ff6b3fed9bd03` |
| Code Review | ChatGPT R1 `APPROVED`（Blocking 0） |
| 驗收依據 | Issue `#155`、`task-package.md` 第 1～4 節、第 6 節紅線 |
| 主 Repo | `d:\Joy codes\shinuan`（**不得在主工作區做任何修改或切換分支**） |
| QA worktree | `D:\Temp\shinuan-qa-pr157`（detached，指向待測 Head） |

## 1. 共同規則

- **禁止讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\dev\`；不得引用 Developer 自測。
- **禁區：** 不得以任何方式存取、列舉或掃描 `docs/PO-step-by-step/`；搜尋一律限定路徑；不得從 Repo 根目錄遞迴搜尋（含 worktree 根目錄）。
- 嚴禁對主 Repo 做 Git 寫入（commit、push、merge、stash、reset、rebase、clean、checkout -- 等）。唯一允許的 Git 寫入是 `git worktree add`／`git worktree remove`／`git worktree prune`，對象只限 `D:\Temp\shinuan-qa-pr157`。
- 不得新增或更新依賴；只能 `corepack pnpm install --frozen-lockfile`。
- 重負載指令串行執行。暫時探針只能放在 worktree 內，測畢刪除。
- 判定只能是 `PASS` / `FAIL` / `INCOMPLETE`；原始指令無法執行就標 `UNAVAILABLE`，不得以替代指令冒充通過。
- 揭露實際使用模型。

## 2. 執行紀錄格式（給 Copilot 學習用，強制）

每一步寫成一個段落：
```
### 步驟 N：<目的一句話>
- 為什麼要做：<這步要確認什麼、失敗代表什麼>
- 指令：<完整指令，含工作目錄>
- 退出碼：<數字>
- 輸出摘要：<關鍵行原文，長輸出取頭尾與關鍵行，不改寫>
- 判讀：<這個結果代表什麼；若異常，如何判斷是環境還是產品問題>
```
失敗、重試、走錯路也要照實記錄（含如何發現與修正），這是給 Copilot 學習最有價值的部分。

## 3. QA-A：環境、底線回歸與紅線

紀錄寫入 `qa\claude-qa-A-execution-log.md`。

1. **環境檢查**（Copilot 失敗的關鍵）：`echo $LOCALAPPDATA`／`whoami`／`corepack pnpm --version`，確認不是 `...\Packages\sandbox.{...}` 路徑。
2. **清理殘留：** `git -C "d:/Joy codes/shinuan" worktree list`；若 `D:\Temp\shinuan-qa-pr157` 存在，以 `git worktree remove --force` 移除（失敗再 `git worktree prune` 並記錄），確認目錄與登記都消失。
3. **建立 worktree：** `git worktree add --detach D:/Temp/shinuan-qa-pr157 89792cd072a93c12bc5d847c788ff6b3fed9bd03`；確認 `rev-parse HEAD`、`status --short` 為空、Master PRD 標題為 v2.1.31。
4. **安裝：** `corepack pnpm install --frozen-lockfile`；確認 `pnpm-lock.yaml` 無變動。
5. **底線回歸（串行）：**
   - `corepack pnpm typecheck`
   - `corepack pnpm exec tsc -p apps/android-rive-spike/scripts --noEmit`
   - `corepack pnpm test`（記錄兩階段各自的檔數／測試數／通過／skipped／失敗）
   - `node scripts/check-shinuan-integrity.mjs`
   - `git diff --check 0bbce3a0ec64381fe8a76b43110822c4eba7c798..89792cd072a93c12bc5d847c788ff6b3fed9bd03`
6. **清冊與紅線：** `gh pr view 157 --json files,changedFiles,headRefOid,baseRefOid`、`git diff --name-only <base>..<head>`；確認只有 2 個白名單檔，紅線路徑 0 筆。
7. **逐行閱讀 diff：** 對照 `task-package.md` 第 3、4 節，逐項判定 AC（D-07 各型別、D-08 四情境、呼叫端未改、onLine 仍保留 raw）。
8. **保留 worktree 給 QA-B**，不要移除。最後回報 A 段結論（PASS／FAIL／INCOMPLETE 的候選判定與理由）。

## 4. QA-B：自主探索與破壞性測試、收尾

紀錄寫入 `qa\claude-qa-B-execution-log.md`。

1. 確認 worktree 仍為待測 Head 且乾淨。
2. 獨立閱讀 diff，自行設計**至少 4 項**超出既有測試的探針（例如：`argValue` 空字串、`--`、`-1` 負數、`--serial=abc`、重複旗標；`parseSpikeLogLine` 的前綴後無空白、Tab、`__proto__` 鍵、深層巢狀、超長行、特殊字元；以 `tsx` 實際啟動 `spike-c.ts` 帶 `--serial --out x` 且無裝置，確認在呼叫 adb 前就因缺值中止）。每項寫明動機、指令、結果、是否為新風險。
3. 探針檔放在 worktree 內（例如 `tests/unit/qa-tmp-*.test.ts` 或 `D:\Temp\shinuan-qa-pr157\qa-tmp\`），測畢刪除並確認 `git status --short` 為空。
4. **收尾：** `git worktree remove D:/Temp/shinuan-qa-pr157`；確認 `git worktree list` 只剩主工作區、目錄已不存在。
5. 回報 B 段結論。

## 5. 最終報告

QA-B 完成後，Manager 彙整 QA-A、QA-B 為 `qa\qa-report.md`，全文以 `gh pr comment 157 --body-file` 上鏈。
