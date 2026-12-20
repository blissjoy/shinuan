# 獨立 QA 報告（R2）｜SHINUAN-BUG-PETNAME-01（PR #148）

## 判定

**FAIL** — R2 修正項、型別檢查、完整性守門、名稱／存檔測試與自主邊界探測均通過；但指定的 `corepack pnpm test` 退出碼為 1，因 `TC-B1-04` 效能測試中位數高於 `<20 ms` 門檻。單獨重跑同一效能測試亦失敗（21.404 ms）。該測試涉及未由本 PR 修改的 cat-compositor，無證據顯示是本 PR 引入的回歸；但依派工全套指令必須退出碼 0，本輪不可判 `PASS`。

## 識別、審查門檻與隔離

- PR：[#148](https://github.com/blissjoy/shinuan/pull/148)，Issue #145（Refs #144）
- Base SHA：`b5577e6455dd9cc66c7d19bdb7977864f7e5d48e`
- 實測 Head SHA：`5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`
- 分支：`fix/issue-145-pet-name-sync`
- Code Review 門檻：核對 R2 留言 [APPROVED](https://github.com/blissjoy/shinuan/pull/148#issuecomment-7456286545)，明確對應同一 Head SHA，Blocking 0、Non-blocking 0。
- PR 最終複核：`gh pr view` 顯示 OPEN，Base／Head 與派工相符，變更檔 8 個。
- 測試 worktree：`D:\temp\qa-pr148`，detached HEAD 完整 SHA 相符。兩次工作樹檢查均 clean；測後已移除，該路徑不存在，`git worktree list` 僅剩主工作樹。
- 主工作樹原有未追蹤 `.qwen/`；沒有修改或納入任何 Git 操作。
- 模型／執行者：GitHub Copilot Free 主視窗直接執行；執行環境未提供模型選擇或可查詢的模型 ID，未派遣子代理。
- 未讀取 `dev/`，未存取或掃描 `docs/PO-step-by-step/`。

## R2 修正複檢

| 項目 | 結果 |
|---|---|
| README 行尾／實質內容 | **VERIFIED**。`git diff --ignore-cr-at-eol b5577e6455dd9cc66c7d19bdb7977864f7e5d48e -- packages/adoption-flow/README.md` 僅顯示 D1 命名說明那 1 行變更；`--numstat` 為 `1 1`。`git ls-files --eol` 回報 `i/lf w/lf`；Node bytes 檢查 `CR=0; LF=104`。 |
| BOM 測試 literal | **VERIFIED**。`packages/game-core/test/save-state.test.ts:371` 為 ``const text = `\uFEFF${...}```；`rg` 僅找到跳脫寫法。BOM 載入／v1 遷移在全套與針對性測試中通過。 |
| 8 檔不可見／控制字元掃描 | **VERIFIED**。Node 掃描 C0（排除 TAB、LF）、DEL、C1 與 `\p{Cf}`（含 U+FEFF），8 檔 `forbidden_literal_matches=0`，退出碼 0。 |
| 空白檢核 | **VERIFIED**。`git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` 及工作樹對 Base 的 `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` 均退出碼 0。 |

## 指令與結果

| 指令 | 結果與輸出摘要 |
|---|---|
| `gh pr view 148 --json number,baseRefOid,headRefOid,headRefName,files,changedFiles,url,state` | **通過**；Base／Head 符合指定值，PR OPEN，8 個變更檔。測試結束後再次複核 Head 未變。 |
| `gh api repos/blissjoy/shinuan/issues/comments/7456286545` | **通過**；R2 Code Review `APPROVED`、Blocking 0、Non-blocking 0，reviewed Head 為本輪指定 SHA。 |
| `git worktree add --detach D:\temp\qa-pr148 5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` | **通過**；detached HEAD 完整 SHA 相符，初始 worktree clean。 |
| `corepack pnpm install --frozen-lockfile` | **通過，退出碼 0**（首次全量與重建 worktree 後針對性測試前皆執行）；lockfile up-to-date、安裝 484 套件，無依賴 manifest 差異。Node 顯示 `DEP0169` deprecation warning。 |
| `corepack pnpm typecheck` | **通過，退出碼 0**；所有列出的 workspace TypeScript 專案完成。 |
| `corepack pnpm android-spike:typecheck` | **通過，退出碼 0**；Android spike 與 scripts TypeScript 檢核完成。 |
| `corepack pnpm test` | **失敗，退出碼 1**；第一階段 80 個 test files／2035 tests 全通過；第二階段 `tests/integration/cat-compositor-perf.test.ts` 的 `TC-B1-04` 測得中位數 **20.345 ms**，期望 `<20 ms`。 |
| `corepack pnpm exec vitest run tests/integration/cat-compositor-perf.test.ts --maxWorkers=1 --no-file-parallelism` | **重測失敗，退出碼 1**；中位數 **21.404 ms**（最小 17.453／最大 27.429 ms），同一效能門檻再次未達。 |
| `node scripts/check-shinuan-integrity.mjs` | **通過，退出碼 0**；`gitignore`、`game-core-purity`、`game-core-runtime-deps`、`master-prd` 均 `[PASS]`。 |
| `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` | **通過，退出碼 0**。 |
| `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` | **通過，退出碼 0**；工作樹對 Base 檢核。 |
| `corepack pnpm exec vitest run packages/game-core/test/save-state.test.ts packages/game-core/test/pet-name.test.ts packages/adoption-flow/test/pet-name-sync.test.ts` | **通過，退出碼 0**，於重建的 detached worktree 執行；3 個 test files／141 tests 通過。 |
| `git diff --ignore-cr-at-eol ... -- packages/adoption-flow/README.md`、`git ls-files --eol ...`、Node CR/LF 位元組檢查 | **通過**；內容差異 1 行，`i/lf w/lf`，CR 0、LF 104。 |
| Node 掃描 PR 八個異動檔 | **通過，退出碼 0**；掃描 C0（TAB／LF 除外）、DEL、C1、`\p{Cf}`，命中 0。 |
| 依賴 manifest Base…Head diff | **通過**；`package.json`、`pnpm-lock.yaml`、`packages/game-core/package.json`、`packages/adoption-flow/package.json` 均無差異。 |

### 執行偏差揭露

第一次 worktree 清理後，曾額外嘗試執行針對性 Vitest；當時 `Set-Location D:\temp\qa-pr148` 因該路徑已不存在而失敗，後續命令因此在主工作目錄執行。**該次結果未列為獨立 QA 證據。** 隨後重新建立本輪 SHA 的 detached worktree、安裝 frozen dependencies，並在該 worktree 重跑相同 3 個 test files，3/141 全數通過。主工作樹狀態核對仍只有原有 `.qwen/` 未追蹤項目，未修改程式碼。

## QA 驗收條件核對

| 項目 | 狀態 | 證據摘要 |
|---|---|---|
| 1. 範圍、紅線、依賴 | **VERIFIED** | PR 清冊正好 8 檔，皆位於 `packages/game-core/**` 與 `packages/adoption-flow/**`；無禁區／紅線路徑，依賴 manifest 無變更。 |
| 2. 葉節點、純淨度與 `assertPetName` | **VERIFIED** | `engine/pet-name.ts` 無 import；`game-engine.ts` 匯入並 re-export `isValidPetName`／`PET_NAME_*`；`assertPetName` 呼叫共用判定，錯誤碼仍為 `INVALID_ADOPTION`。Integrity guard 與 typecheck 通過。 |
| 3. 規則與 adoption-flow 一致性 | **VERIFIED** | 判定函式不 trim、不修改輸入；檢查非字串、控制字元、bidi、純空白／純 Cf、首尾空白與 1～12 碼點。`normalizePetName` 非字串回 `null`，先 `trim()` 再委派，未見重複規則。針對性測試與自主探測通過。 |
| 4. 存檔載入 Fail-Closed | **VERIFIED** | `validatePetState` 以共用判定拒絕不合規名稱，路徑 `<path>.name`，訊息採長度常數；不自動修復，未改 `migrate.ts`／schema version。冷載入探測確認錯誤 cause path 為 `pet.name`。 |
| 5. R2 README／BOM 修正 | **VERIFIED** | README 僅 D1 一行實質內容差異、LF 且無 CR；BOM 測試字元以 `\uFEFF` 表示；8 檔 raw character scan 為 0。 |
| 6. 底線全工具鏈 | **FAIL** | `typecheck`、Android spike typecheck、integrity 與 diff-check 通過；`pnpm test` 因 TC-B1-04 效能門檻兩次測得 20.345 ms、21.404 ms 而退出 1。 |

## 自主探索與破壞性測試

以下探針直接以 `node --import tsx --input-type=module -` 從 detached worktree 執行，無臨時檔案。

1. **Unicode 邊界與跨層正規化差異**  
   動機：檢查零寬格式字元是否被錯誤 trim、bidi／C1 是否能穿過 adoption-flow，以及 astral emoji 是否按碼點而非 UTF-16 code unit 計數。探測首尾 U+200B／U+2060、NBSP、含 bidi 的前後空白名稱、C1 U+0085、12 與 13 個 U+1F431。結果：非空白格式字元混合可見名稱保留；NBSP 僅由 adoption-flow trim；bidi／C1 拒絕；12 emoji 接受、13 emoji 拒絕。**PASS，未發現 AC 外功能風險。**

2. **冷啟動存檔載入 Fail-Closed**  
   動機：不經 UI、快取或直接只呼叫 validator，從 JSON 反序列化路徑測試不合規名稱。有效存檔載入成功；含 RLO 名稱被 `SaveMigrationError(MIGRATION_FAILED)` 拒絕，`cause` 為 `GameStateValidationError` 且 `path === "pet.name"`；原始輸入名稱未被修復。**PASS，未發現新風險。**

3. **跳脫 BOM 的執行期相容性**  
   動機：確認將原始 BOM 改為 `\uFEFF` 不改變 runtime 字串與舊存檔遷移行為。以 BOM 前綴的 v1 JSON 呼叫 `parseSaveText` 與 `deserializeAndMigrateGameState`；回報 `fromVersion=1` 並遷移為 schemaVersion 2。**PASS。**

**自主探索結論：** 名稱驗證及存檔路徑未發現 AC 外功能性風險。唯一未通過項為重複可觀察到的 TC-B1-04 效能閾值；該測試涵蓋未修改模組，根因歸屬 **UNVERIFIED**，但整體必跑測試仍為 FAIL。

## 結論與追蹤

- 總體：**FAIL**；R2 修正核對、主要 2035 項測試、141 項針對性測試及所有名稱專屬探測通過；完整 `pnpm test` 受 TC-B1-04 `<20 ms` 門檻阻擋。
- R2 行尾、raw invisible/control 字元與 BOM literal 三項前輪問題均已 **VERIFIED** 修正。
- 需由 PO／Developer 決定 TC-B1-04 效能門檻失敗的後續處理；QA 未修改任何正式程式碼或測試預期值。本報告不構成 QA `PASS` 或 Merge 授權。
- 隔離狀態：detached worktree **VERIFIED**，測後已清理；主工作樹保留原有 `.qwen/` 未追蹤狀態。
- 角色分工：`Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free / Merge 授權=PO`

