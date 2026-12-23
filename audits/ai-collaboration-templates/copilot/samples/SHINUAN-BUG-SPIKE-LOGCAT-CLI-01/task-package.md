# 正式任務派工包｜SHINUAN-BUG-SPIKE-LOGCAT-CLI-01：android-rive-spike Logcat 非物件 JSON 與 CLI 缺值解析

> **狀態：APPROVED / READY FOR EXECUTION（PO 2026-12-07 D1）**
> **PO 決策依據：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\po-decisions.md`

## 0. 基本識別

| 項目 | 內容 |
| --- | --- |
| Task ID | `SHINUAN-BUG-SPIKE-LOGCAT-CLI-01` |
| GitHub Issue | `#155`（Refs `#143` D-07、D-08） |
| 基準 `master` SHA | `0bbce3a0ec64381fe8a76b43110822c4eba7c798` |
| 任務分支 | `fix/issue-155-spike-logcat-cli`（Manager 已切出，已執行 frozen install，lockfile 未變） |
| 授權等級 | GOV-003 **R2**（Git 寫入由 Manager 執行） |
| 交付摘要輸出 | `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\dev\delivery-summary.md` |
| 疑問回報 | `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\dev\blocked-questions.md` |

## 1. 允許修改白名單

- `apps/android-rive-spike/scripts/spike-c-lib.ts`：只限 `argValue()`、`LogcatWatcher.onLine()`，以及為了可測試而**新增匯出**的純函式（例如把 onLine 的解析邏輯抽成 `parseSpikeLogLine()`、讓 `argValue` 可注入 argv）。其他函式行為不得改變。
- `tests/unit/android-rive-spike-cli-lib.test.ts`：新增。

## 2. 缺陷（Issue #155）

- **D-07：** `onLine()` 把 `JSON.parse()` 結果直接斷言成 `Record<string, unknown>`；`null`、陣列、字串、數字會原樣存進 `data`，後續 `e.data.runId` 在執行期拋 `TypeError`。
- **D-08：** `argValue()` 直接回傳下一個 token；`--serial --out target` 會把 `"--out"` 當成序號。

## 3. 實作要求

1. **D-07：** `JSON.parse` 成功但結果不是「非 null、非陣列的一般物件」時，`data` 一律改為 `{ unparsed: <原始 JSON 字串> }`，與解析失敗時的既有格式一致。合法物件與無 payload（`{}`）的現行行為不變；`event` 與 `line` 欄位不變；`raw` 仍保留所有原始行。
2. **D-08：** `argValue(name)` 在找到 `--name` 時：
   - 下一個 token 不存在，或以 `--` 開頭 → 拋出 `Error`，訊息須指出缺值的旗標名稱（例如「`--serial` 缺少值」）；
   - 否則回傳該 token。
   - 找不到 `--name` 時維持回傳 `undefined`（呼叫端的預設值邏輯不變）。
   - 不得改變呼叫端（`serial()`、`spike-c.ts`）的程式碼。
3. 可為測試讓 `argValue` 接受選用的 argv 參數（預設 `process.argv`），但不得改變既有呼叫端的呼叫方式。
4. 不得在測試中實際呼叫 `adb` 或啟動子行程；只測純函式。
5. 若有無法判定的情形（例如值本身合法地以 `-` 開頭的負數），先寫入 `blocked-questions.md` 提案，不得自行擴大或縮小規則。

## 4. 測試要求（`tests/unit/android-rive-spike-cli-lib.test.ts`）

- D-07：payload 為 `null`、`[]`、`[1]`、`"str"`、`123`、`true` → `data` 為 `{ unparsed: ... }`；合法物件 `{"runId":"r1"}` → 原樣；無 payload → `{}`；非法 JSON → `{ unparsed: ... }`（既有行為）。並驗證對所有上述事件讀取 `data.runId` 都不會拋錯。
- D-08：`--serial abc` → `"abc"`；`--serial --out x` → 拋錯；`--serial` 位於最後 → 拋錯；未提供 `--serial` → `undefined`。

## 5. 驗證指令（串行執行）

1. `corepack pnpm typecheck`
2. `corepack pnpm exec tsc -p apps/android-rive-spike/scripts --noEmit`（腳本未納入根 typecheck，須另行確認）
3. `corepack pnpm test`（記錄總測試檔數／測試數／通過數，說明相較基準新增幾項）
4. `node scripts/check-shinuan-integrity.mjs`（退出碼 0）
5. `git diff --check`

## 6. 絕對紅線

- 嚴禁修改白名單外檔案（含 `packages/**`、`apps/android-rive-spike/src/**`、`apps/android-rive-spike/android/**`、其他腳本、`scripts/**`、`docs/PRD/**`、`docs/PO-step-by-step/**`、`pnpm-lock.yaml`、`GEMINI.md`、`.gitignore`、`.qwen/`）。
- 嚴禁存取、列舉或掃描 `docs/PO-step-by-step/`；搜尋一律用限定路徑，不得從 Repo 根目錄遞迴搜尋。
- 嚴禁新增、移除或更新依賴。
- 嚴禁 `git add`、commit、push；嚴禁 `git checkout -- <path>`、`git restore`、`git stash`、`git clean`、`git mv`、`git rm`、`git reset`、`git rebase`。撤銷自己的修改時改用編輯工具恢復原狀。不得批次轉換換行格式。
- 暫存檔只能寫在 `D:\temp_claude\`，用完刪除。

## 7. 交付

將交付摘要寫入 `dev\delivery-summary.md`：基準 SHA、異動檔案清單、設計說明、實際執行指令與輸出摘要（含測試數）、紅線零異動聲明，並聲明「開發自測不等於獨立 QA 驗收」。
