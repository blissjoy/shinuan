# 獨立 QA 報告（R3）｜SHINUAN-BUG-PETNAME-01（PR #148）

## 判定

**INCOMPLETE（環境）** — 一輪有效測試通過；第二輪的 `pnpm test` 命令雖退出碼 0，但其第一段耗時 48.89 秒，超過 PO D6 的 45 秒環境有效性上限，故判該輪 `INCOMPLETE`、不計入有效輪。依 D6 等待後 CPU 仍持續高於建議閒置值，且觀察到非本次啟動的 `Code` 程序持續消耗 CPU；未終止任何其他程序。未能在本輪完成三次有效全套測試，不能判 `PASS`；亦未把環境無效輪誤判為測試 `FAIL`。

## 識別與審查門檻

- PR：[#148](https://github.com/blissjoy/shinuan/pull/148)，Issue #145（Refs #144）
- Base SHA：`b5577e6455dd9cc66c7d19bdb7977864f7e5d48e`
- 實測 Head SHA：`5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`
- 分支：`fix/issue-145-pet-name-sync`
- Code Review：已核對 R2 留言 [APPROVED](https://github.com/blissjoy/shinuan/pull/148#issuecomment-7456286545)，Blocking 0、Non-blocking 0，reviewed Head 與實測 SHA 相同。
- PR 檔案清冊：8 個檔案，均位於 `packages/game-core/**` 或 `packages/adoption-flow/**`；最終複核仍為同一 Head。
- QA 角色：GitHub Copilot Free 主視窗；此環境未提供模型選擇或模型 ID，未派遣子代理。
- 未讀取 `dev/`；未存取、列舉或掃描 `docs/PO-step-by-step/`。

## R3 受控環境前置條件

| 檢查 | 結果 |
|---|---|
| 電池／外接電源 | `Win32_Battery` 回報 `BatteryStatus=2`、`EstimatedChargeRemaining=100`、`Status=OK`，表示測試時接有外部電源。 |
| Playwright／chrome-headless-shell／Java | 多次 `Get-Process -Name playwright,chrome-headless-shell,java` 均無輸出；未發現這些程序。 |
| 起始電源方案 | Balanced（`381b4222-f694-41f0-9685-ff5bb260df2e`）。 |
| 高效能方案 | `powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c` 成功，`/getactivescheme` 確認 High performance。 |
| CPU 初始取樣（每次間隔 3 秒） | Balanced 時 `13, 27, 17%`；切換 High performance 後 `20, 28, 16%`；完成安裝與基本檢核後 `42, 20, 26%`，等待 30 秒後 `27, 24, 22%`。未持續達建議的 `<20%` 閒置值。 |
| 測試期間恢復觀察 | 第 2 輪前 CPU 單次取樣 `45%`。第 2 輪後等待 60 秒，3 次取樣 `29, 20, 35%`；再等待 60 秒，取樣 `39, 30, 16%`；10 秒程序 CPU 差分見 `Code` 程序約 `4.67`、`3.80` CPU 秒及 `Taskmgr` `1.08` CPU 秒；最後再等 30 秒取樣 `23, 26, 19%`。CPU 未恢復至建議閒置狀態。 |
| 不干擾其他程序 | 未終止任何非本次啟動的程序。因環境負載持續，停止後續效能輪次。 |
| 測後電源方案 | 已執行 `powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e`；`/getactivescheme` 確認已還原 Balanced。 |

## 指令與結果

| 指令 | 結果與輸出摘要 |
|---|---|
| `gh pr view 148 --json number,baseRefOid,headRefOid,headRefName,files,changedFiles,url,state` | **通過**；OPEN，Base／Head 相符，8 個變更檔；結束前再次確認 Head 未變。 |
| `gh api repos/blissjoy/shinuan/issues/comments/7456286545` | **通過**；同一 Head 的 Code Review `APPROVED`，Blocking 0、Non-blocking 0。 |
| `powercfg /getactivescheme` | **通過**；測前為 Balanced，測試期間確認 High performance，結束後確認已恢復 Balanced。 |
| `Get-CimInstance Win32_Battery` | **通過**；BatteryStatus 2、電量 100%、Status OK。 |
| `Get-Process -Name playwright,chrome-headless-shell,java` | **通過**；無符合程序。 |
| CPU 取樣與程序 CPU 差分 | **已執行，環境未穩定**；數值詳列於前置條件表。未對其他程序採取終止操作。 |
| `git worktree add --detach D:\temp\qa-pr148 5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` | **通過**；detached HEAD 完整 SHA 相符，初始 worktree clean。 |
| `corepack pnpm install --frozen-lockfile` | **通過，退出碼 0**；lockfile up-to-date，安裝 484 個套件；有 Node `DEP0169` deprecation warning。 |
| `corepack pnpm typecheck` | **通過，退出碼 0**。 |
| `corepack pnpm android-spike:typecheck` | **通過，退出碼 0**。 |
| `node scripts/check-shinuan-integrity.mjs` | **通過，退出碼 0**；`gitignore`、`game-core-purity`、`game-core-runtime-deps`、`master-prd` 均 `[PASS]`。 |
| `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` | **通過，退出碼 0**。 |
| `corepack pnpm test -- --disableConsoleIntercept`（第 1 輪） | **退出碼 0，有效且通過**；第一段 80 files／2035 tests，Vitest duration **44.18 s**（≤45 s）；第二段 1 file／1 test，duration **2.16 s**；TC-B1-04 中位數 **13.856 ms**（快取命中 0.050 ms、像素重算 0 次）。 |
| `Start-Sleep -Seconds 30` 後 `corepack pnpm test -- --disableConsoleIntercept`（第 2 輪） | **命令退出碼 0，但該輪 INCOMPLETE（環境）**；第一段 80 files／2035 tests，duration **48.89 s**（>45 s）；第二段 1 file／1 test，duration **2.73 s**；TC-B1-04 中位數 **16.933 ms**。依 D6 不列為有效輪，不以該輪結果判 PASS。 |
| 第 2 輪後 60 秒、再 60 秒及 30 秒 CPU 恢復等待與取樣 | **已執行，環境仍未恢復**；三組取樣分別為 `29,20,35%`、`39,30,16%`、`23,26,19%`；未看到 Playwright、chrome-headless-shell 或 Java；觀察到 `Code`／`Taskmgr` 有持續 CPU 使用。未啟動第 2 輪重試或第 3 輪。 |
| Node 掃描 PR 全部 8 個異動檔 | **通過，退出碼 0**；掃描 C0（TAB／LF 除外）、DEL、C1 與 `\p{Cf}`（含 U+FEFF），`matches=0`。 |
| `git diff --name-only ...` 與依賴 manifest 比對 | **通過**；8 檔符合範圍，`package.json`、`pnpm-lock.yaml` 及兩個 package manifest 無差異。 |
| `git ls-files --eol packages/adoption-flow/README.md`、README CR/LF 位元組檢查及 `git diff --ignore-cr-at-eol` | **通過**；`i/lf w/lf`、CR 0；忽略行尾後僅 D1 說明 1 行內容差異。 |
| 測後 `git status --porcelain`／worktree 清理／`powercfg` 還原 | **通過**；worktree clean。`git worktree remove` 因目錄非空回傳 255，隨後只清理本輪建立的 `D:\temp\qa-pr148`；最後路徑不存在、worktree list 僅主工作樹。Balanced 方案已恢復。 |

## 3 輪測試數據與 D6 判讀

| 輪次 | 指令退出碼 | 第一段：files／tests／duration | 第二段：files／tests／duration | TC-B1-04 中位數 | D6 判讀 |
|---|---:|---|---|---:|---|
| 1 | 0 | 80／2035／44.18 s | 1／1／2.16 s | 13.856 ms | **有效輪，PASS** |
| 2 | 0 | 80／2035／48.89 s | 1／1／2.73 s | 16.933 ms | **INCOMPLETE（環境）**；第一段 >45 s，不計入有效輪 |
| 2 重試 | 未執行 | — | — | — | CPU 等待後仍 20–39%，環境未恢復；不安全地強行重跑 |
| 3 | 未執行 | — | — | — | 尚未達成三輪有效測試，總體不能判 PASS |

第一輪 TC-B1-04 達 `<20 ms`。第二輪中位數亦低於 20 ms，但依 PO D6，第一段耗時超過 45 秒使整輪無效；不得忽略該環境判讀，也不得把無效輪算作 PASS。只有 1 輪有效，少於要求的 3 輪。

## R1 複檢與 QA 驗收條件

| 項目 | 狀態 | 證據摘要 |
|---|---|---|
| PR 範圍／紅線／依賴 | **VERIFIED** | 8 個異動檔均在 game-core／adoption-flow；未見禁區或紅線路徑；無新增依賴。 |
| `pet-name.ts` 葉節點與 Game Core 純淨度 | **VERIFIED** | Diff 中 `pet-name.ts` 無 import；`game-engine.ts` 匯入並 re-export `isValidPetName`／常數；`assertPetName` 使用共用判定，`INVALID_ADOPTION` 不變。Integrity guard 通過。 |
| 名稱規則、adoption-flow 去重 | **VERIFIED** | `isValidPetName` 不 trim、不改輸入，涵蓋控制字元、bidi、純空白／Cf、邊界空白及碼點長度；`normalizePetName` 非字串回 `null`，trim 後委派。Typecheck、主測試及自主探測支持。 |
| 存檔載入 Fail-Closed | **VERIFIED** | `validatePetState` 呼叫共用判定，錯誤路徑 `<path>.name`，訊息採 `PET_NAME_*` 常數；未見 `migrate.ts`／schema version 變更。 |
| R2 行尾／BOM 修正複檢 | **VERIFIED** | README LF 且無 CR；忽略行尾後僅 D1 一行內容差異；測試 BOM 為 `\uFEFF`；8 檔 Node 掃描 0 筆。 |
| R3 連續 3 輪全套回歸 | **INCOMPLETE** | 1 輪有效通過；第 2 輪因環境耗時超過 D6 門檻而無效；等待後環境未恢復，未執行第 2 輪重試與第 3 輪。 |

## 自主探索與破壞性測試

以下探針直接以 `node --import tsx --input-type=module -` 從 detached worktree 執行，未建立暫存檔。

1. **惡意非字串物件／Proxy coercion**（R2 未涵蓋）  
   動機：確認公開驗證器只接受原生字串，不會因呼叫者提供 Proxy getter 或會拋錯的 `toString()` 而執行不可信程式碼。將該物件傳入 `isValidPetName` 與 `normalizePetName`，並計數 trap/coercion 呼叫。結果：分別回傳 `false`／`null`，呼叫計數維持 0，未外拋。**PASS，未發現新風險。**

2. **組合附加符號的碼點／字素差異**（R2 未涵蓋）  
   動機：確認不把可視字素數誤當碼點數，也不隱式做 NFC 正規化。分解字元 `e\u0301` 保持原樣且計為 2 碼點；`a` 加 11 個 combining marks（12 碼點）接受，`a` 加 12 個 marks（13 碼點）拒絕。**PASS，符合明示碼點規則；未發現 AC 外功能風險。**

**探索結論：** 新增探針未發現 AC 外功能缺陷。尚未完成三輪全套回歸是受持續環境負載限制，不是功能測試失敗；根因與後續可否在閒置環境完成重跑仍 **UNVERIFIED**。

## 結論與追蹤

- 總體：**INCOMPLETE（環境）**；一輪有效 `PASS`、一輪依 D6 為環境 `INCOMPLETE`，未取得三輪有效測試證據。
- 必跑 typecheck、Android typecheck、integrity、diff-check、8 檔字元掃描及兩項 R3 自主探測均 **VERIFIED**。
- 電源已還原 Balanced；detached worktree 已清理；未修改正式程式碼、未終止其他程序。
- 須待 CPU 負載回到受控／閒置狀態後，從第二輪重試開始完成剩餘全套輪次；本報告不構成 QA `PASS` 或 Merge 授權。
- 角色分工：`Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free / Merge 授權=PO`
