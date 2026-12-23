# 獨立 QA 報告（Fallback：Claude `qa` 子代理）— SHINUAN-BUG-SPIKE-LOGCAT-CLI-01

## 結論

**判定：PASS**（QA-A `PASS`＋QA-B `PASS`；整體 `VERIFIED`）

- **PR：** `#157`（`Closes #155`，Refs `#143` D-07、D-08）
- **Base SHA：** `0bbce3a0ec64381fe8a76b43110822c4eba7c798`
- **Head SHA：** `89792cd072a93c12bc5d847c788ff6b3fed9bd03`（與 ChatGPT R1 `APPROVED` 為同一 Head）
- **派工依據：** PO 2026-12-07 D2，Copilot 兩次受 OS 沙盒阻擋，改由 Claude `qa` 子代理執行 Fallback 獨立 QA。
- **執行者與模型：** QA-A、QA-B 各為一個 Claude `qa` 子代理，模型 Sonnet 5.5（`claude-sonnet-5-5`）。兩者依序執行、互不讀取對方紀錄，也沒有讀 `dev\` 或 Developer 自測結果。
- **彙整：** 本報告由 Manager 依兩份執行紀錄原文彙整，未改動任何判定。

## 底線回歸（QA-A）

| 檢核 | 退出碼 | 結果 |
| --- | --- | --- |
| 環境（`LOCALAPPDATA`、pnpm、node） | 0 | `C:\Users\Joy\AppData\Local`（非沙盒）、pnpm 9.15.9、node v24.22.3 |
| `corepack pnpm install --frozen-lockfile` | 0 | 無 EPERM；`pnpm-lock.yaml` 無變動 |
| `corepack pnpm typecheck` | 0 | 通過 |
| `corepack pnpm exec tsc -p apps/android-rive-spike/scripts --noEmit` | 0 | 通過 |
| `corepack pnpm test` 階段 1 | 0 | 83 檔／2089 項全過 |
| `corepack pnpm test` 階段 2（perf＋bomb，單 worker） | 0 | 2 檔／2 項全過 |
| `node scripts/check-shinuan-integrity.mjs` | 0 | ALL PASS |
| `git diff --check base..head` | 0 | 無輸出 |
| PR 清冊（`gh pr view`、`git diff --name-only`） | 0 | 僅 2 個白名單檔，紅線路徑 0 筆 |

逐行閱讀 diff 後，D-07（6 種非物件 JSON 一律存成 `{unparsed}`，其餘行為不變；`onLine` 仍先保留 raw）、D-08（缺值或 `--` 開頭即拋「`--<name> 缺少值`」；找不到旗標回 `undefined`）與呼叫端未改，全部符合派工包第 3、4 節。

## 自主探索與破壞性測試（QA-B）

QA-B 用暫存測試 21 個 `it` 加 3 次 `tsx` 實際啟動，21/21 全過，未發現新風險：

| 探針 | 結果 |
| --- | --- |
| P1 `argValue` 值為空字串 | 回傳 `''`，不拋錯 |
| P2 值為 `--`，或 `--s --s b` | 拋出含旗標名稱的錯誤；重複旗標只取第一個 |
| P3 值為 `-1`、`-x`、`a--b`、`out`，以及 `--serial=abc` | 前四種原樣回傳；`=` 形式回傳 `undefined`，與舊行為相同 |
| P4 前綴後無空白、Tab、雙空白、空 payload、前綴出現兩次 | 都不拋錯（見觀察） |
| P5 `__proto__` 鍵、5000 層陣列、10 萬層物件、5 MB 長行、中文／emoji／NUL、`-0` | 無原型污染、無崩潰；5 MB 長行完整保留（4 ms） |
| P6 `tsx` 啟動 `spike-c.ts`，無裝置，已清除 `ANDROID_SERIAL` | `--serial --out X`、`--serial`：退出碼 1，`Error: --serial 缺少值`，在 `execFileSync` 前就拋錯，未呼叫 adb、未建輸出目錄；`--serial abc --out`：模組載入時即拋錯 |

**觀察（舊有行為，非本 PR 引入，不在 D-07／D-08 範圍）：**
- 前綴後沒有空白時，event 名稱的第一個字元會被切掉（例如變成 `vt`）。
- Tab 分隔時，整段被當成 event。
- 這兩項的切片邏輯與 Base 逐字相同。
- CLI 缺值時以未捕捉例外結束（印堆疊、退出碼 1），訊息明確，符合派工包「拋 Error」的要求。

## 清理

- Copilot 遺留的 worktree 用 `git worktree remove --force` 移除失敗：Windows 路徑過長，回 `Filename too long`。改用 `git worktree prune`，再以 `cmd rmdir /s /q`（只對該路徑）刪除。
- QA-B 收尾時 `git worktree remove` 又失敗一次（`Directory not empty`），改用 `Remove-Item -Recurse -Force`（只對該路徑）並 `git worktree prune`。
- 最終 `git worktree list` 只剩主工作區，`D:\Temp\shinuan-qa-pr157` 已不存在；主工作區只有既存的未追蹤 `.qwen/`。Manager 已複核。

## 紀錄與證據（Dropbox `ai-bridge\shinuan\tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\qa\`）

- `claude-qa-task-package.md`：Fallback QA 派工包
- `claude-qa-A-execution-log.md`、`claude-qa-B-execution-log.md`：每一步的指令、目的、退出碼、輸出與判讀，包含失敗與重試
- `raw\qa_*.txt`：安裝與測試的原始輸出

`Dev=Claude Code（developer 子代理，Sonnet 5.5） / Reviewer=ChatGPT（R1 APPROVED） / QA=Claude qa 子代理（Fallback，Sonnet 5.5，PASS） / Merge 授權=PO`

---

<details>
<summary>QA-A 執行紀錄全文</summary>

# QA-A 執行紀錄｜SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（PR #157／Issue #155）

- 執行者：Claude `qa` 子代理（模型 Sonnet 5.5，`claude-sonnet-5-5`）
- 日期：2026-12-07；Base `0bbce3a0ec64381fe8a76b43110822c4eba7c798`；Head `89792cd072a93c12bc5d847c788ff6b3fed9bd03`
- 未讀取 `dev\`、未存取 `docs/PO-step-by-step/`、主工作區未修改。長輸出暫存於 `D:\temp_claude\qa_*.txt`。

### 步驟 1：確認執行環境不是 Copilot 失敗的沙盒
- 為什麼要做：Copilot 失敗原因是 LOCALAPPDATA 指向 `Packages\sandbox.{...}`、pnpm symlink EPERM；先確認環境正常。
- 指令：（bash）`echo $LOCALAPPDATA; whoami; corepack pnpm --version; node --version`（cwd `d:/Joy codes/shinuan`）
- 退出碼：0
- 輸出摘要：`LOCALAPPDATA=C:\Users\Joy\AppData\Local`、`Joy`、pnpm `9.15.9`、node `v24.22.3`
- 判讀：非沙盒路徑，環境正常。

### 步驟 2：清理 Copilot 殘留 worktree
- 為什麼要做：`D:\Temp\shinuan-qa-pr157` 為未完成安裝的殘留，須先移除再重建。
- 指令：`git -C "d:/Joy codes/shinuan" worktree list`，再 `git worktree remove --force D:/Temp/shinuan-qa-pr157`
- 退出碼：list=0；remove=255（失敗）
- 輸出摘要：list 顯示 `D:/Temp/shinuan-qa-pr157 89792cd (detached HEAD)`；remove 回 `error: failed to delete 'D:/Temp/shinuan-qa-pr157': Filename too long`
- 判讀：git 已取消登記但目錄刪不掉（殘留的深層 node_modules 路徑超過 Windows 長度限制），屬環境問題。

### 步驟 2b：重試——prune 並用 cmd 刪除殘留目錄
- 為什麼要做：確認登記與目錄皆消失。
- 指令：`git worktree list`；`git worktree prune`（exit 0）；`cmd //c "rmdir /s /q D:\Temp\shinuan-qa-pr157"`；`ls -d /d/Temp/shinuan-qa-pr157`
- 退出碼：prune=0；ls=2（目錄不存在）。（備註：rmdir 管線以 tail 結尾，其自身退出碼未直接擷取，以目錄不存在為準。）
- 輸出摘要：worktree list 僅剩 `D:/Joy codes/shinuan 89792cd [fix/issue-155-spike-logcat-cli]`；`ls: cannot access ... No such file or directory`
- 判讀：登記與目錄皆已消失。rmdir 只對 QA worktree 路徑執行，屬授權範圍。

### 步驟 3：建立 detached worktree 並核對
- 為什麼要做：確保測的是待測 Head、乾淨、PRD 版本正確。
- 指令：`git worktree add --detach D:/Temp/shinuan-qa-pr157 89792cd072a93c12bc5d847c788ff6b3fed9bd03`；於 worktree `git rev-parse HEAD`、`git status --short`、`head -3` PRD
- 退出碼：0
- 輸出摘要：`HEAD is now at 89792cd ...`；rev-parse=`89792cd072a93c12bc5d847c788ff6b3fed9bd03`；status 為空；PRD 標題 `Master PRD v2.1.31`
- 判讀：符合。

### 步驟 4：frozen-lockfile 安裝
- 為什麼要做：不改依賴的情況下建立環境（也是 Copilot 卡住處）。
- 指令：`corepack pnpm install --frozen-lockfile`（cwd worktree）
- 退出碼：0
- 輸出摘要：`Scope: all 14 workspace projects`、`Lockfile is up to date, resolution step is skipped`、`Done in 6.6s using pnpm v9.15.9`；僅有 url.parse DeprecationWarning
- 判讀：成功，無 EPERM。安裝後 `git status --short` 為空，`git diff --quiet HEAD -- pnpm-lock.yaml` 退出碼 0，lockfile 無變動。

### 步驟 5a：`corepack pnpm typecheck`
- 為什麼要做：型別底線回歸。
- 指令：同左（cwd worktree）
- 退出碼：0
- 輸出摘要：串接 14 個 `tsc -p ...`（含 `apps/android-rive-spike`）無錯誤輸出
- 判讀：PASS。

### 步驟 5b：`corepack pnpm exec tsc -p apps/android-rive-spike/scripts --noEmit`
- 為什麼要做：scripts 未納入根 typecheck，須另行確認。
- 指令：同左
- 退出碼：0；無輸出
- 判讀：PASS。

### 步驟 5c：`corepack pnpm test`
- 為什麼要做：全量回歸（含新增測試）。
- 指令：同左；輸出存 `D:\temp_claude\qa_test.txt`
- 退出碼：0
- 輸出摘要：階段 1 `Test Files 83 passed (83)`、`Tests 2089 passed (2089)`；階段 2（perf＋bomb，單 worker）`Test Files 2 passed (2)`、`Tests 2 passed (2)`。合計 85 檔／2091 測試全過；skipped 0（輸出無 skipped 字樣）；失敗 0。
- 判讀：PASS。新增測試檔推算貢獻 14 項（6 個 it.each＋4 個 parse＋4 個 argValue）；未另跑 Base 計算差值，故「相較基準新增數」為由測試檔內容推算，非實測。

### 步驟 5d：`node scripts/check-shinuan-integrity.mjs`
- 指令：同左
- 退出碼：0
- 輸出摘要：`[PASS] gitignore`、`[PASS] game-core-purity`、`[PASS] game-core-runtime-deps`、`[PASS] master-prd`、`shinuan integrity: ALL PASS`
- 判讀：PASS。

### 步驟 5e：`git diff --check <base>..<head>`
- 退出碼：0；無輸出（無空白錯誤）。判讀：PASS。

### 步驟 6：清冊與紅線
- 指令：`gh pr view 157 --json files,changedFiles,headRefOid,baseRefOid`；`git diff --name-only <base>..<head>`；以 grep 過濾紅線路徑（packages、apps/android-rive-spike/src|android、scripts、docs、pnpm-lock、GEMINI、.gitignore、.qwen）
- 退出碼：0
- 輸出摘要：changedFiles=2；headRefOid=`89792cd...`、baseRefOid=`0bbce3a...`；檔案為 `apps/android-rive-spike/scripts/spike-c-lib.ts`、`tests/unit/android-rive-spike-cli-lib.test.ts`；紅線命中 0 筆；`git diff --stat`：2 files，+89／-15。
- 判讀：與白名單完全一致。（gh 輸出夾帶 event listen 提示，與結果無關。）

### 步驟 7：逐行閱讀 diff 對照 AC
- 指令：`git diff <base>..<head> -- apps/android-rive-spike/scripts/spike-c-lib.ts`；`cat tests/unit/android-rive-spike-cli-lib.test.ts`；`grep -rn argValue apps/android-rive-spike/scripts`
- 退出碼：0
- 判讀（逐項）：
  - D-07 非物件（null/[]/[1]/"str"/123/true）→ `{ unparsed: payload }`：實作以 `typeof==='object' && !==null && !Array.isArray` 判斷，符合；測試 it.each 涵蓋六型並驗證讀 `data.runId` 不拋錯。PASS
  - 合法物件原樣、無 payload（無空白）→ `{}`、非法 JSON → `{unparsed}`、前綴缺失 → null：實作與測試均符合，且與原行為一致（空 payload 字串仍進 JSON.parse 拋錯→unparsed，與舊行為相同）。PASS
  - `event`、`line` 不變；`onLine` 先 `raw.push(line)` 再解析，raw 仍保留所有原始行（含不含前綴者）。PASS（此點僅由閱讀程式碼確認，既有測試未直接驗證 onLine，屬私有方法）
  - D-08：找到旗標且下一 token 缺或以 `--` 開頭 → 拋 `--<name> 缺少值`；否則回傳；找不到回 undefined。PASS；四情境測試皆有。
  - 呼叫端未改：`serial()`（`argValue('serial')`）、`spike-c.ts` 的 `out/soak-ms/fps-ms/only/web-evidence` 呼叫方式不變，diff 僅 2 檔。PASS
  - 已知行為（符合派工包第 3 節第 5 點之範圍，非缺陷）：以單一 `-` 開頭的值（如負數 `-1`）仍視為合法值被回傳；`--name=value` 形式不被識別（與舊行為相同）。

## A 段結論：候選判定 PASS
- 所有 A 段步驟均實際執行；唯一失敗為步驟 2 的環境問題（Filename too long），已處理。
- worktree 保留於 `D:\Temp\shinuan-qa-pr157`（detached 於 89792cd，status 乾淨，lockfile 未變）供 QA-B 使用。
- 疑點：無產品缺陷。注意事項：步驟 2 殘留目錄需用 cmd rmdir 才能清除；Base 測試數未實測。

</details>

<details>
<summary>QA-B 執行紀錄全文</summary>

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

</details>
