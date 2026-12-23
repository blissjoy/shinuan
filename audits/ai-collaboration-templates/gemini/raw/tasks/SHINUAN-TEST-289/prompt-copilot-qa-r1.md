## 獨立 QA 派工單（第 1 輪）— `SHINUAN-TEST-289`（PR `#293`／Issue `#289`）

- **派工對象：** 獨立 QA（執行者見「角色分工」區塊；依 `po-decisions.md` `D06` 裁定本輪採 `-PartAOnly` 僅執行 `prompt-copilot-qa-r1-partA.md`，略過 `prompt-copilot-qa-r1-partB.md`）
- **派工來源：** 專案規劃協調端（Gemini，依 PO 裁定 `D04`、`D05`、`D06`、`D09`）
- **摘要：** 針對基準 Base `2677a8bf1a094def72df1d9bafa6f90b5dba792b` → Head SHA `9dff0b6492307fef711b8ffba99478f0b0481c86`（分支 `fix/issue-289-baseline-test-fixes` → `master`）於獨立 detached `git worktree`（`D:\Temp\shinuan-qa-pr293-wt`）執行底線回歸＋自主探索與破壞性測試（本輪依 `D06` 採 `-PartAOnly` 僅執行第一部分固定指令清單，不執行第二部分），並依流程完成實測紀錄與上鏈。

---

請擔任「拾暖伴伴（blissjoy/shinuan）」**`SHINUAN-TEST-289`（PR `#293`／Issue `#289`）** 的獨立 QA（於 Code Review `APPROVED` 後，針對同一最終 PR Head SHA 在獨立 detached `git worktree` 實測）。

### 必讀與隔離邊界
- **待測 PR / Head SHA：** PR `#293`（Base `2677a8bf1a094def72df1d9bafa6f90b5dba792b` → 已／待通過外部 Code Review `APPROVED`（審查者見「角色分工」區塊）之最終 Head SHA `9dff0b6492307fef711b8ffba99478f0b0481c86`；須於 `gh pr view 293` 核對 Head 與審查狀態）
- **派工包（僅驗證「4.1 程式碼與測試 AC」AC-1～AC-6）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\task-package.md`
- **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\po-decisions.md`（含 `D01`～`D09`，其中 `D06` 裁定僅執行 Part A、`D09` 修訂 `AC-6` 允許既有 `N-06` `1 skipped`）
- **正式規格參照：** 依下方「閱讀範圍」區塊與規格定位表。
- **防汙染與範圍切割（嚴禁自相矛盾）：**
  - **禁止讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\`（不得引用 Developer 自測作為通過證據）。
  - 凡派工包內標示為「**PO／協調端核對項、非獨立 QA 範圍**」之項目（**AC-7**，包含 `dev/delivery-summary.md`、PR 內文與 Code Review 派工單核對），**不列入本輪 QA 判定**，不得因未讀 `dev/` 而判 `INCOMPLETE`。
- **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄。驗證 PR 是否 0 筆涉及禁區時，**一律使用唯讀 PR 檔案清冊 `gh pr view 293 --repo blissjoy/shinuan --json files,changedFiles`（或 `git diff --name-only 2677a8bf1a094def72df1d9bafa6f90b5dba792b..9dff0b6492307fef711b8ffba99478f0b0481c86`）搭配 `node scripts/check-shinuan-integrity.mjs` 驗證 `.gitignore`，嚴禁對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`**。
- **主工作區保護：** `D:\Joy codes\shinuan` 目前位於 `exp/3d-filament-overlay-poc` 且含未提交實驗變更，嚴禁對主工作區執行任何寫入、切分支或 `git stash`。
- **模型與揭露（2026-12-08 修訂）：** 模型由派工端依 `templates\GUIDE-two-part-copilot-qa.md` §2.4 事先指定（禁止 Auto），QA 不得自行切換模型，也不得另外派遣子代理（避免額外消耗額度）。判定與邊界探索不得使用輕量模型（如 Haiku、Flash、lite）。QA 報告須揭露實際使用的模型；無法取得就寫 `UNAVAILABLE`。
- **額度：** 收到額度用完或速率限制的錯誤時，不要重試，直接建立 `QA-DONE.txt`（第一部分則建立 `PART-A-DONE.txt`），內容寫 `QA-RESULT: BLOCKED` 與錯誤原文，然後停止。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

（本任務不需引用規格文件）

<!-- FIXED:ROLES v2 BEGIN -->
### 角色分工（MOS3-07，本區塊不得改寫）
- **標準字串（commit、PR 內文、交付摘要、審查與 QA 報告一律照抄）：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`
- **改派時：** 標準字串不改，另起一行 `角色變更：<角色>=<實際執行者>（依據：<po-decisions.md 條號或 PR 留言連結>）`。目前只有三種經 PO 核准的改派：Code Review 額度用盡且急時改為 `ChatGPT 網頁版`（PO 手動轉貼）；QA 額度用盡時由 PO 決定是否改為 `Claude qa 子代理`；有 Codex 額度時 Dev 改為 `Codex（VS Code）`，此時同任務 Code Review 不得由 Codex 執行，由 PO 每個任務依 Claude 額度擇一指定 `Claude reviewer 子代理` 或 `ChatGPT 網頁版`（PO 2026-12-18）。
- **Code Review 一定要在獨立 QA 之前；** 審查後 Head SHA 變更，就要重走 Code Review 與獨立 QA。Merge 只能由 PO 核准。
<!-- FIXED:ROLES v2 END -->

<!-- FIXED:SIGN v3 BEGIN -->
### 署名（PO 2026-12-08，v3 2026-12-09 擴及 GitHub 主文與留言，本區塊不得改寫）
- **適用範圍：** 你產出的報告（審查報告、QA 報告、交付摘要），以及你在 GitHub 上寫的 **Issue 主文、PR 內文、PR／Issue 留言**，**第一行**都必須是署名行。格式如下（四欄用全形「｜」分隔；除了「模型」兩字，不要再加「執行者：」「模型：」等標籤）：
  `> **署名：** <角色>｜<執行者>｜模型 <實際模型；無法取得寫 UNAVAILABLE>｜<YYYY-MM-DD HH:mm>（台北時間）`
  範例：`> **署名：** Code Review 外審｜Codex CLI｜模型 gpt-6-luna｜2026-12-08 22:06（台北時間）`
- **角色只能寫：** 報告用 `Code Review 第一段內審`、`Code Review 外審`、`獨立 QA`、`Dev 交付摘要`；GitHub 主文與留言用 `Issue 立案`、`PR 建立`、`PR 留言`、`PO 裁定紀錄`。執行者寫實際的工具與身分，例如 `Gemini（Antigravity 獨立子代理）`、`Codex CLI`、`ChatGPT 網頁版`、`GitHub Copilot`、`Claude Code（AI Manager）`。
- 不得冒用其他角色或執行者的名稱；腳本自動加上的表頭不能取代署名行。事後修改 Issue 或 PR 內文時，要保留原署名行，不得刪除。
- 貼到 PR 的留言必須是含署名行的報告全文。報告和 GitHub 內容引用檔案時，寫 Repo 相對路徑與行號（例如 `CLAUDE.md:35`），不要寫本機絕對路徑或 `file:`／`/D:/` 連結（Repo 是公開的）。
<!-- FIXED:SIGN v3 END -->

<!-- FIXED:ENV-RERUN v1 BEGIN -->
### 測試環境變更須全面重測（PO 2026-12-09 D8，本區塊不得改寫）
1. 實機驗收的測試環境（手機方向、裝置、解析度、`.riv` 資產、驅動腳本共用函式）與前一輪不同時，**所有依截圖判定畫面變化的驗收項目都要重跑**，不能只重跑出問題的那一項。
2. 畫面判定區不得寫死像素座標，須依實際截圖尺寸換算；判定區超出截圖範圍或面積為 0 時，直接判 `FAIL` 並寫明原因，不得算成「畫面沒變化」。
3. 開發：交付摘要列出本輪與前一輪的測試環境差異及重跑項目。審查：變更涉及判定區或測試環境時，核對上述兩點。QA：報告記錄實測截圖的尺寸與方向。
<!-- FIXED:ENV-RERUN v1 END -->

### 相關踩雷（PO 2026-12-09 D10，派工人必填）
- **PIT-023 重負載測試案例沒有明定時限，全量執行時逾預設 20 秒**
  - **對策：** 載入完整資產池、逐一合成或掃描大量組合的測試，`beforeAll` 與每個重負載 `it` 都要明定時限（慣例常數 `HEAVY_TIMEOUT = 120_000`）。派工包寫測試要求時，要寫「載入步驟與重負載測試案例本身都要設時限」，不能只寫載入步驟。
  - **驗收時檢查：** 新增或修改測試檔中呼叫 `loadCatAssetPoolFromDirectories`、`composeCatParts` 迴圈或夾具全量比對的 `beforeAll`／`it`（含 `it.each` 第 3 參數），是否都帶時限參數；全量測試逾時項目要附單獨執行的耗時。
- **PIT-021 Copilot QA 執行中跑效能測試，CPU 被佔用導致 TC-B1-04 超過門檻**
  - **對策：** PR 未改動合成器／效能相關程式時，派工單要註明 TC-B1-04 屬既有效能測試；QA 遇到只有此項超標時，先單獨重跑該檔 2 次（不並行其他工作），兩次結果都寫進報告，再判定。不得自行放寬門檻。
  - **驗收時檢查：** 報告要寫出效能測試是在全量測試中跑還是單獨重跑，以及當時有無其他重負載工作（見重負載不可並行規則）。
- **PIT-014 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定**
  - **對策：** 固定區塊 `DECISION-TRACE v1`：交付摘要附「D 對照表」（D 編號 → 落實位置 → 狀態），修正不得改壞先前 D 項的落實內容，需要改就先請 PO 裁定；審查依 `po-decisions.md` 逐條核對。
  - **驗收時檢查：** 檢視本任務 `po-decisions.md` `D01`～`D09` 是否於受測變更正確落實（交付摘要核對由協調端／審查端處理，QA 不讀 `dev/`）。
- **PIT-022 QA worktree 中 `.claude/agents/` 被刪**
  - **對策：** QA 結束後先 `git -C <worktree> status --short` 確認異動；只有 `.claude/agents/` 被刪、且無其他異動時，呈報 PO 核准 `git worktree remove --force`，再確認資料夾已清除。不得在主工作區執行還原指令。
  - **驗收時檢查：** QA 紀錄要記載結束時 worktree 的 `git status --short`；出現非 QA 產生的刪除時要揭露，不得當作 PR 內容。

### 執行隔離等級（必填，PO G-6）
- **等級：** `一般 worktree`
- **依據：** 依 `D:\Dropbox\ai-bridge\shinuan\templates\GUIDE-copilot-qa-runbook.md` §0.5 檢查表逐題作答：Q1 = 否（無執行外來或不受信任之執行檔、`.riv`、APK 或第三方腳本）；Q2 = 否（QA 本身無執行破壞性檔案系統測試；`art-registry-migrate.test.ts` 為 Repo 既有單元測試且隨 W4 執行）；Q3 = 否（無開網路埠、無連接 adb 實機、無結束程序）；Q4 = 否（受測變更為 `ui-tokens`、`app.css` 與 4 支單元測試檔，非守門或清理腳本）。（註：依 `po-decisions.md` `D05`、`D06` 裁定，本輪採兩部分機制之 `-PartAOnly`，僅於暫時關閉沙盒環境執行 Part A 固定指令清單。）
- **必須留在沙盒內的測項：** 無
- **依賴處理：** 安裝依 W3、底線回歸依 W4／W5 完成（本輪採 `-PartAOnly`，全部固定指令於 Part A 沙盒外依序執行；實體 `node_modules` 以 `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" install --frozen-lockfile --offline --ignore-scripts` 建立，嚴禁 `mklink /J` junction，因 `scripts/art-registry/fs-safe.mjs` 會拒絕上層 junction）。
- **QA worktree 路徑：** `D:\Temp\shinuan-qa-pr293-wt`
- **沙盒外執行白名單：** 依 runbook §0.6（W1～W8）。本輪額外明列之 W4 指令：`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" install --frozen-lockfile --offline --ignore-scripts`、`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run apps/web-vertical-slice/test/source-guard.test.ts apps/web-vertical-slice/test/view-model.test.ts tests/unit/ui-tokens-contrast.test.ts --no-cache`、`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/cat-rive-bridge.test.ts --no-cache`、`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/art-registry-migrate.test.ts --no-cache`、`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/art-lifecycle-release-gate.test.ts --no-cache --maxWorkers=1 --no-file-parallelism`、`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/cat-compositor-shared-variants.test.ts --no-cache --maxWorkers=1 --no-file-parallelism`、`corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" --filter @shinuan/web-vertical-slice exec vite build`。
- **PO 在場：** 沙盒外指令須 PO 核准（兩部分模式由 `po-decisions.md` `D05`、`D06` 預先授權腳本暫時切換 `settings.json` 執行 Part A 並於結束後還原與核對 SHA-256）。
- **實際環境：** 沙盒常開模式（runbook §0）。已讀取 `C:\Users\Joy\AppData\Roaming\Code\User\settings.json`，確認 `"chat.agent.sandbox.enabled": "on"`。
- **QA 開工前須複核：** 讀完 `git diff 2677a8bf1a094def72df1d9bafa6f90b5dba792b..9dff0b6492307fef711b8ffba99478f0b0481c86`（或 `digest\`）後，用 runbook §0.5 檢查表自行作答一次（Part A 僅依清單執行不做判定；若進入 Part B 遇缺漏、檢查表結果不一致或等級為 `OS 沙盒` 而沙盒未開則立即停止標 `INCOMPLETE`）。

### 獨立實測步驟
每條指令依 runbook §0／§0.6 與兩部分 QA 機制執行（本輪依 `po-decisions.md` `D06` 採 `-PartAOnly`，由 `prompt-copilot-qa-r1-partA.md` 逐字執行並將輸出導向 `D:\Temp\shinuan-qa-pr293-report\qa-evidence\`）：
1. 建立 detached `git worktree` 指向 `9dff0b6492307fef711b8ffba99478f0b0481c86`（W1，路徑為 `D:\Temp\shinuan-qa-pr293-wt`，不得改動主工作區或執行 `git stash`），接著執行 `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" install --frozen-lockfile --offline --ignore-scripts` 建立實體 `node_modules`（禁止 `mklink /J` junction），並核對 `rev-parse HEAD`、`diff --name-only`、`diff --check`。
2. **底線回歸檢核（依序執行，勿並行）：** 於該 worktree 親自執行全部必要檢核：`corepack pnpm typecheck`、`corepack pnpm test`（W4；依 `D09` 須為 0 failed，僅允許既有 Windows 無 symlink 權限之 1 項 `skipped`：`tests/unit/art-verify-security.test.ts:376` `N-06`，不得新增其他 skipped；若僅出現 `PIT-021` `TC-B1-04` 超標須單獨重跑該檔 2 次）、`node scripts/check-shinuan-integrity.mjs`（先沙盒內，失敗才 W5）、`corepack pnpm --filter @shinuan/web-vertical-slice exec vite build`（W4）、指定回歸單測（`apps/web-vertical-slice/test/source-guard.test.ts` `apps/web-vertical-slice/test/view-model.test.ts` `tests/unit/ui-tokens-contrast.test.ts`、`tests/unit/cat-rive-bridge.test.ts`、`tests/unit/art-registry-migrate.test.ts` 含 `node_modules\.cache` 與 Repo 頂層殘留檢查、`tests/unit/art-lifecycle-release-gate.test.ts` `--maxWorkers=1 --no-file-parallelism`、`tests/unit/cat-compositor-shared-variants.test.ts` `--maxWorkers=1 --no-file-parallelism`，均標 W4；Part A 實際逐字指令見 `prompt-copilot-qa-r1-partA.md`）。
3. **自主探索與破壞性測試（不可只照 AC 跑）：** 若執行 Part B，獨立閱讀單檔 diff（不讀 `dev/`），自主設計並於 worktree 內實測至少 2 項額外驗證；**本輪依 `D06` 採 `-PartAOnly` 不執行 Part B**。
4. **紅線與清冊核對：** 以 `gh pr view 293 --repo blissjoy/shinuan --json files,changedFiles,headRefOid,baseRefOid`（W7）與 `git diff --name-only 2677a8bf1a094def72df1d9bafa6f90b5dba792b..9dff0b6492307fef711b8ffba99478f0b0481c86` 核對 Head SHA 與變更檔清冊，確認 7 檔皆在 `D01` 白名單內、0 筆涉及禁區（`docs/PO-step-by-step/`）與非授權檔案；結束前記錄 `git -C "D:\Temp\shinuan-qa-pr293-wt" status --short`（`PIT-022`）。
5. 測試結束後移除暫存 detached worktree（Part A 不自清，留待派工端於沙盒外統一清理）。

### 報告產出與強制上鏈
1. 依 `D06` `-PartAOnly` 僅執行 Part A 時，Part A 產出 `D:\Temp\shinuan-qa-pr293-report\partA-log.md`、`D:\Temp\shinuan-qa-pr293-report\qa-evidence\` 與 `D:\Temp\shinuan-qa-pr293-report\PART-A-DONE.txt`，由協調端（Gemini）歸檔並依 `SHINUAN-TEST-288` 慣例全文轉貼上鏈（標示 `PARTIALLY VERIFIED` 待 PO 裁定）；若執行完整兩部分 Part B，則由 QA 撰寫完整獨立 QA 報告至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\qa\qa-report-r1.md`（須含：第一行 SIGN v3 署名、判定 `PASS` / `FAIL` / `INCOMPLETE`、Base/Head SHA、每條指令實際執行結果與輸出摘要、逐項 AC-1～AC-6 核對表並標明 AC-7 屬 PO／協調端核對項非獨立 QA 範圍、`## 自主探索與破壞性測試`、`VERIFIED` 狀態標記、沙盒切換實測紀錄與角色分工標準字串）。
2. **【強制全文上鏈】** 若產出 `qa-report-r1.md`，必須將完整 `qa-report-r1.md` **全文**直接以 `gh pr comment 293 --repo blissjoy/shinuan --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\qa\qa-report-r1.md"` 留言於 PR `#293` 上，**禁止僅貼 3 行簡摘加本機 Dropbox 路徑**。若沙盒擋下 Dropbox 寫入，改寫到 `D:\Temp\shinuan-qa-pr293-report\qa-report-r1.md` 再上鏈。
3. 對話視窗僅回報 3 行以內（判定結果／PR 留言連結／Head SHA）。

### 完成訊號（強制；自動判讀格式，須逐字一致）

```text
QA-TASK: SHINUAN-TEST-289 R1
QA-HEAD: 9dff0b6492307fef711b8ffba99478f0b0481c86
QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
QA-END
```
