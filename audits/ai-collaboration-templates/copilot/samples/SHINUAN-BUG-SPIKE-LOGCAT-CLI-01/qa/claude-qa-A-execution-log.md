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
