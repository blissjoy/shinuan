# QA-B 執行紀錄｜SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（PR #157）

- 執行者：Claude `qa` 子代理（QA-B），模型：Sonnet 5.5（claude-sonnet-5-5）
- 待測 Head：89792cd072a93c12bc5d847c788ff6b3fed9bd03；Base：0bbce3a0ec64381fe8a76b43110822c4eba7c798
- 未讀取 dev\ 與 QA-A 紀錄；未存取 docs/PO-step-by-step/

### 步驟 1：確認 worktree 仍為待測 Head 且乾淨
- 為什麼要做：確認測的是對的 commit，且無殘留修改；否則後續結果不可信。
- 指令：`cd D:/Temp/shinuan-qa-pr157 && git rev-parse HEAD && git status --short && git worktree list`
- 退出碼：0
- 輸出摘要：`89792cd072a93c12bc5d847c788ff6b3fed9bd03`；status 為空；worktree list 含 `D:/Temp/shinuan-qa-pr157 89792cd (detached HEAD)`。
- 判讀：符合前置條件。

### 步驟 2：獨立閱讀 diff
- 為什麼要做：自行判斷風險點以設計探針。
- 指令：`git diff 0bbce3a..89792cd -- apps/android-rive-spike/scripts/spike-c-lib.ts`；並看既有測試檔頭、`serial()`、spike-c.ts 中 argValue 呼叫點（`--out` 於模組載入時即被讀取；`serial()` 於 adb() 內、execFileSync 之前呼叫）。
- 退出碼：0
- 輸出摘要：`argValue(name, argv = process.argv)`：找不到回 undefined；下一 token 不存在或 startsWith('--') 拋 `--${name} 缺少值`。`parseSpikeLogLine` 由 onLine 抽出，非「非 null 非陣列物件」→ `{unparsed: payload}`；onLine 仍先 `raw.push(line)`。切片邏輯（`LOG_PREFIX.length + 1`、以第一個空白分隔 event）與舊碼逐字相同。
- 判讀：變更範圍與派工包相符。風險點：邊界輸入（空字串、`--`、`-x`、`=` 形式、重複旗標）、原型污染、深層巢狀、超長行、特殊字元、未改動的前綴切片行為、CLI 端到端。

### 步驟 3：撰寫探針（暫存於 worktree 內 tests/unit/qa-tmp-probe.test.ts）並第一次執行
- 為什麼要做：執行超出既有測試的探針（共 21 個 it，涵蓋下列 P1~P6）。
- 指令：`cd D:/Temp/shinuan-qa-pr157 && corepack pnpm exec vitest run tests/unit/qa-tmp-probe.test.ts`
- 退出碼：0
- 輸出摘要：`Test Files 1 passed (1) / Tests 21 passed (21)`；但 console.log 被預設靜音，未顯示觀察值。
- 判讀：斷言型探針通過；觀察型探針（只印結果）需看輸出，故重跑。（過程發現：此專案 vitest 設定靜音 stdout，須加 `--silent=false`。）

### 步驟 4：加 `--silent=false --reporter=verbose` 重跑以取得觀察值
- 指令：`corepack pnpm exec vitest run tests/unit/qa-tmp-probe.test.ts --silent=false --reporter=verbose`
- 退出碼：0（21/21 通過）
- 輸出摘要（關鍵行原文）：
  - `nospace {"event":"vt","data":{},"line":"x [ShinuanSpikeC]evt"}`
  - `prefixonly {"event":"","data":{},...}`
  - `tab {"event":"evt\t{\"a\":1}","data":{},...}`
  - `proto {"__proto__":{"x":1},"runId":"r"} [ '__proto__', 'runId' ] undefined`
  - `deep arr [ 'unparsed' ]`、`deep obj [ 'a' ]`
  - `dblspace {"a":1} {"a":1}`、`emptypayload {"unparsed":""}`
  - `twice {"unparsed":"{\"a\":1} [ShinuanSpikeC] e2"}`
- 判讀：見下方探針彙整。

### 探針彙整
| # | 探針 | 動機 | 結果 | 新風險？ |
| --- | --- | --- | --- | --- |
| P1 | argValue：值為空字串 `['--serial','']` | 空值是否被誤判缺值 | 回 `''`（不拋錯） | 否（符合規則；`serial()` 對 `''` 仍會以 `!s` 拋既有錯誤） |
| P2 | argValue：`['--serial','--']`、`['--s','--s','b']` | `--` 與重複旗標 | 皆拋含旗標名稱之錯誤；重複旗標只看第一個出現處 | 否 |
| P3 | argValue：`-1`、`-x`、`a--b`、`out`；`--serial=abc` | 負數／單破折號／內含 `--`／`=` 形式 | `-1`、`-x`、`a--b`、`out` 原樣回傳；`--serial=abc` 回 undefined（不支援 `=` 形式，與舊行為一致） | 否；註：`-` 開頭值合法放行，與派工包「以 `--` 開頭才拒」一致；`=` 形式不支援為既有行為 |
| P4 | parseSpikeLogLine 前綴後無空白／僅前綴／Tab／雙空白／尾隨空白／空 payload／前綴出現兩次 | 切片邏輯邊界 | 無空白：event 被吃掉首字元 `vt`（`+1` 盲跳一字元）；Tab 分隔：整段成 event、data `{}`；其餘合理（雙空白與尾隨空白仍解析成物件；空 payload → `{unparsed:''}`；前綴兩次 → unparsed 含第二個前綴）。均不拋錯 | 否：切片邏輯與基準 `0bbce3a` 逐字相同（屬既有行為，非本 PR 引入，亦不在 D-07/D-08 範圍），僅列為觀察 |
| P5 | `__proto__` 鍵、深層巢狀（5000 層陣列、100000 層物件）、5MB 超長字串、中文／emoji／NUL／引號、`-0` | 原型污染、堆疊／效能、編碼 | `({}).x` 仍 undefined（JSON.parse 產生自有屬性，無污染）；`runId` 可讀；深層陣列 → `{unparsed}`；深層物件不拋錯；5MB 行 4ms 完整保留；特殊字元原樣；`-0` → `{unparsed:'-0'}` | 否 |
| P6 | 以 tsx 實際啟動 spike-c.ts（無裝置、已 unset ANDROID_SERIAL） | 缺值時是否在呼叫 adb 前中止 | 見步驟 5 | 否 |

### 步驟 5：CLI 端到端（tsx 啟動 spike-c.ts）
- 為什麼要做：確認缺值在真正 spawn adb 前即中止，且錯誤訊息指名旗標。
- 指令（cwd=D:/Temp/shinuan-qa-pr157，已 `unset ANDROID_SERIAL`，皆加 `timeout 60`）：
  1. `corepack pnpm exec tsx apps/android-rive-spike/scripts/spike-c.ts c0 --serial --out D:/Temp/qa-b-out`
  2. `corepack pnpm exec tsx apps/android-rive-spike/scripts/spike-c.ts c0 --serial`
  3. `corepack pnpm exec tsx apps/android-rive-spike/scripts/spike-c.ts c0 --serial abc --out`
- 退出碼：1、1、1
- 輸出摘要：
  1. `Error: --serial 缺少值` ；堆疊 `argValue → serial (spike-c-lib.ts:40) → adb (spike-c-lib.ts:47) → LogcatWatcher.start → c0`；`D:/Temp/qa-b-out` 未被建立。
  2. 同上。
  3. 於模組載入階段（`const OUT = argValue('out')`）拋出 `throw new Error(\`--${name} 缺少值\`)`，連 adb 都未接近。
- 判讀：`serial()` 在 `execFileSync` 之前即拋錯（堆疊停在 adb() 第 47 行參數建構），符合「呼叫 adb 前中止」；無裝置也不需任何 adb。注意：CLI 以未捕捉例外結束（印堆疊、退出碼 1），訊息明確但非友善格式，屬派工包要求「拋 Error」之範圍內，不算缺陷。

### 步驟 6：刪除探針並確認乾淨
- 指令：`rm -f tests/unit/qa-tmp-probe.test.ts; git status --short; git rev-parse HEAD`
- 退出碼：0
- 輸出摘要：status 為空；HEAD 仍為 `89792cd0...`。
- 判讀：探針已清除，worktree 與待測 Head 一致。

### 步驟 7：收尾，移除 worktree（含失敗與重試）
- 指令 1：`git -C "d:/Joy codes/shinuan" worktree remove D:/Temp/shinuan-qa-pr157`
- 退出碼：255
- 輸出摘要：`error: failed to delete 'D:/Temp/shinuan-qa-pr157': Directory not empty`；之後 `worktree list` 已只剩主工作區，但目錄殘留（`node_modules`、`ROADMAP.md`）。
- 判讀：git 已解除登記，但 Windows 上 pnpm 的 node_modules（junction／深層路徑）導致 git 無法刪除目錄；環境問題，非產品問題。
- 指令 2：`powershell -NoProfile -Command "Remove-Item -LiteralPath 'D:\Temp\shinuan-qa-pr157' -Recurse -Force; Test-Path 'D:\Temp\shinuan-qa-pr157'"`；再 `git worktree prune`；`git worktree list`
- 退出碼：0
- 輸出摘要：`False`（目錄已不存在）；`worktree list` 只有 `D:/Joy codes/shinuan 89792cd [fix/issue-155-spike-logcat-cli]`。
- 判讀：目錄只限 QA worktree，已移除。安全檢查：主工作區 `node_modules/.pnpm` 仍有 489 個項目、`apps/android-rive-spike/scripts` 檔案完整，`git status --short` 僅有既有的 `?? .qwen/`，分支仍為 `fix/issue-155-spike-logcat-cli`（junction 刪除未波及主工作區）。另：探針 1 的輸出目錄 `D:/Temp/qa-b-out` 未建立，無額外殘留。

## QA-B 結論：PASS
- 自設探針 6 組（共 21 個斷言／觀察點）＋CLI 端到端 3 次，皆符合 task-package §3 規則；無新風險。
- 觀察（非缺陷、非本 PR 引入）：前綴後無空白時 event 會被吞首字元、Tab 分隔不被識別，皆與基準相同。
- 未執行項目：無（QA-A 範圍之底線回歸不屬本段）。
