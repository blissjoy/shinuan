請你以 **AI Manager** 身分（依 `CLAUDE.md` §1、§3～§5）承接 **`SHINUAN-TEST-289`（GitHub Issue `#289`）**：修復 `origin/master`（`2677a8bf1a094def72df1d9bafa6f90b5dba792b`）基準既有測試失敗（`source-guard`、`cat-rive-bridge`）、`art-registry-migrate` 並行暫存路徑競態，並補強 `art-lifecycle-release-gate` 與 `cat-compositor-shared-variants` 測試時限。由 Manager 切出任務分支後**派遣 `developer` 子代理**實作與自測，再由 Manager 核對實際異動檔案並完成交付與建 PR。

### 必讀基準檔案
1. **派工包（完整範圍與 AC）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\task-package.md`
2. **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\po-decisions.md`
3. **正式規格參照：** 依下方「閱讀範圍」區塊與規格定位表（這兩項也要原文轉給 developer 子代理）。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

（本任務不需引用規格文件）

### 基準與分支
- **基準 `master` SHA：** `2677a8bf1a094def72df1d9bafa6f90b5dba792b`（請先以 `git rev-parse HEAD` 核對工作區基準與此 SHA 一致）
- **任務分支：** `fix/issue-289-baseline-test-fixes`（於獨立 `git worktree` 自 `2677a8bf1a094def72df1d9bafa6f90b5dba792b` 切出，嚴禁在 `master` 或主工作區 `exp/3d-filament-overlay-poc` 上 commit 或直推 `master`）
- **角色分工：** 見下方「角色分工」區塊（須寫入 commit 與 PR 內文）。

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

<!-- FIXED:DECISION-TRACE v1 BEGIN -->
### PO 裁定逐條對照（PO 2026-12-09，本區塊不得改寫）
1. **開發：** 交付前逐條對照 `po-decisions.md` 中與本任務有關的 D 項（含先前輪次已落實的），在交付摘要列「D 對照表」：`| D 編號 | 要求摘要 | 落實位置（Repo 相對路徑:行號） | 狀態（已做／部分／不適用＋理由） |`。
2. 本輪修正**不得改掉或拿掉先前 D 項已落實的內容**；確有需要時先停工，寫入 `blocked-questions.md` 請 PO 裁定。部分完成或做不到的 D 項，要在對照表如實寫「部分」並說明，不得寫成已做。
3. **審查：** 以 `po-decisions.md` 逐條核對交付摘要的 D 對照表。本輪 diff 刪除或改寫了先前 D 項已落實的程式，或某 D 項只做了一部分卻標「已做」，都列為 Blocking。
<!-- FIXED:DECISION-TRACE v1 END -->

### 相關踩雷（PO 2026-12-09 D10，派工人必填）
派工人以本任務功能關鍵字 grep Dropbox `pitfalls\PITFALLS.md` 的「標籤：」行，把相關條目的編號、標題與「對策」貼在這裡；本派工單上鏈時一併帶到 PR。沒有相關條目時寫「已查 PITFALLS，無相關條目（關鍵字：…）」。

（查詢關鍵字：`vitest`、`testTimeout`、`逾時`、`120_000`、`beforeAll`、`cat-compositor`、`worktree`、`po-decisions`、`PIT-014`、`PIT-023`）

- **PIT-023 重負載測試案例沒有明定時限，全量執行時逾預設 20 秒**
  - **對策：** 載入完整資產池、逐一合成或掃描大量組合的測試，**`beforeAll` 與每個重負載 `it` 都要明定時限**（慣例常數 `HEAVY_TIMEOUT = 120_000`）。派工包寫測試要求時，要寫「載入步驟與重負載測試案例本身都要設時限」，不能只寫載入步驟。
  - **驗收時檢查：** 新增或修正測試檔中呼叫 `loadCatAssetPoolFromDirectories`、`composeCatParts` 迴圈或全量比對的 `beforeAll`／`it`（含 `it.each` 第 3 參數），是否都帶時限參數；全量測試逾時項目要附單獨執行的耗時。
- **PIT-021 Copilot QA 執行中跑效能測試，CPU 被佔用導致 TC-B1-04 超過門檻**
  - **對策：** PR 未改動合成器／效能相關程式；若 `corepack pnpm test` 僅 `tests/integration/cat-compositor-perf.test.ts` `TC-B1-04` 超標，先單獨重跑該檔 2 次（不並行其他工作），兩次結果都寫進報告，再判定。不得自行放寬門檻。
  - **驗收時檢查：** 報告要寫出效能測試是在全量測試中跑還是單獨重跑，以及當時有無其他重負載工作（見重負載不可並行規則）。
- **PIT-014 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定**
  - **對策：** 固定區塊 `DECISION-TRACE v1`：交付摘要附「D 對照表」（D 編號 → 落實位置 → 狀態），修正不得改壞先前 D 項的落實內容，需要改就先請 PO 裁定；審查依 `po-decisions.md` 逐條核對。
  - **驗收時檢查：** 交付摘要有沒有 D 對照表；抽查標「已做」的 D 項是否真的在指定位置。
- **PIT-022 QA worktree 中 `.claude/agents/` 被刪**
  - **對策：** 獨立 worktree 結束或清理前先以 `git -C <worktree> status --short` 確認異動；不得在主工作區執行還原指令。
  - **驗收時檢查：** QA 報告要記錄結束時 worktree 的 `git status --short`；出現非 QA 產生的刪除時要揭露，不得當作 PR 內容。

### 絕對紅線（零容忍）
1. **嚴禁修改** `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`、`packages/cat-rive-bridge/`、`packages/cat-compositor/`、`scripts/`、`tests/unit/ui-tokens-contrast.test.ts`、`apps/web-vertical-slice/test/source-guard.test.ts`、`apps/android-vertical-slice/`、`vitest.config.ts`、`package.json`、`.gitignore`、`assets/`、`docs/` 以及除 `task-package.md` §2.1 授權白名單外之任何檔案（`content/ui/ui-tokens.v1.json` 已於 `po-decisions.md` `D02` 核准選項 A，正式納入本任務 7 檔授權白名單）。
2. **嚴禁存取、列舉或掃描** `docs/PO-step-by-step/`（亦嚴禁對 `git diff` 使用 `:(exclude)docs/PO-step-by-step/**`）；未獲書面授權嚴禁安裝、移除或更新任何依賴套件。
3. **嚴禁** `git add .`／`git add -A`（只能逐檔明列 `git add`）、`git push --force`、`git reset --hard`、`git stash` 或自行 Merge PR；亦嚴禁使用 `taskkill /IM node.exe` 等大範圍結束程序指令（僅能結束自己啟動且已確認 PID 的程序），且不得並行重負載工作（E2E、Gradle 建置、全量 vitest）。
4. **【Design 批判性審查與中斷回報（強制）】** 動手寫程式前，必須先對本單派工包與對應 Design／契約提出批判性質疑（主動檢查規格盲點、架構風險、過度設計、隱含依賴或更乾淨的替代做法）。凡發現疑問、矛盾、前置缺失、門檻衝突或值得商榷的設計，**必須立即中斷實作**（不得自行猜測、放寬門檻或硬改），將問題寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\blocked-questions.md` 並回報 PO，內容須明確列出：**① 質疑點與依據、② 你的具體建議方案、③ 各選項（原 Design vs. 建議方案）之優缺點比較**，待 PO 裁決後再復工。

### 額度紀律（PO 2026-12-08，強制；依 #169 實測制定）
> #169 實測：developer 子代理（Opus）在 71 步內把前文從 1.8 萬撐到 34 萬 token，主因是整份讀入大檔（測試檔 5 萬字元、Rive 官方文件 4 萬、整份 ADR 3 萬）。之後每一步都要把這些重送一次，11 分鐘用掉 5 小時額度的 38%。
1. **大檔先定位再讀：** 超過約 300 行的檔案，先用 `Grep` 找到行號，再用 `Read` 的 `offset`／`limit` 只讀需要的段落。不得整份讀入大型測試檔、`node_modules` 型別檔、外部文件（例如 `C:\Users\Joy\.rive\versions\*\docs\`）。派工包已摘要的規格，不要再整份重讀原文。
2. **長輸出不要直接進前文：** 建置、測試、`rive inspect` 等輸出，先導到檔案，再用 `Select-String`／`grep` 或只看最後 50 行；需要的數字寫進 `PROGRESS.md`。
3. **子代理要小而專：** 一個子代理只負責一個可驗收的交付項（例如「寫轉換器」「補測試」「跑驗證」），做完就結束並回報；下一項另派新的子代理，從乾淨的前文開始。同一個子代理超過約 40 次工具呼叫還沒做完，就先寫進度檔、結束，改派新的子代理接續。
4. **模型適配檢查：** 開工時在 `PROGRESS.md` 寫一行 `HH:mm 模型選擇：<子代理/交付項>=<模型>，理由：<一句話>`。`opus` 只給真正高複雜度的那一項（例如狀態機轉換器），而且範圍要切到最小；其餘一律 `sonnet` 或 `haiku`。

### 指令寫法（無人互動 `claude.exe -p` 時必守；#169 Q4）
1. 寫 `PROGRESS.md` 等檔案用 Write／Edit 工具，不要用 `>>`、`Add-Content`、`echo` 重導；時間用 `date +%H:%M` 取得。
2. PowerShell 不要用 `$(...)` 子運算式（一律需要人工核准，會被拒）。
3. 讀檔與搜尋用 Read／Grep／Glob 工具，不要用 `cat`、`head`、`ls`。
4. Bash 只用 `git`、`gh`、`node`、`corepack pnpm`、`cd`、`date` 開頭的指令。一條指令被拒，就改用上述寫法再試一次，不要直接回報 BLOCKED。
5. 這 4 點也要原文轉給 developer 子代理。
6. **子代理工作須在 10 分鐘內做完（#186 Q9，2026-12-10）：** `claude.exe -p` 模式下子代理一律在背景執行，Manager 結束回應後，程式最多再等背景工作約 10 分鐘就整個結束，子代理與其啟動的程序（Metro、驗證腳本）會一起被中止。因此：
   - 派給子代理的工作要切到 10 分鐘內做得完（例如「改程式＋單元測試」）；不得把實機驗證、連跑多輪 `verify-s21`、長時間建置整包交給一個子代理。
   - 實機驗證與長時間建置由 **Manager 自己**用 Bash 前景逐次執行（每次一輪，`timeout` 設 600000 以內），跑完一輪、記錄結果後再跑下一輪；不得用背景執行（`run_in_background`）。
   - 有子代理還在背景執行時，Manager 不得以「等它回報」結束回應；必須等到它回報後，完成交付摘要、commit、push、建 PR、寫 `DEV-DONE.txt`，才可以結束。
   - 本點是給 Manager 的，不必轉給子代理。

### Manager 派工、交付與上鏈強制要求（全部必做）
1. **【AI Manager 派遣 `developer` 子代理＋防汙染】** 依 `CLAUDE.md` §4，由 Manager 切出任務分支後派遣 `developer` 子代理執行實作與自測；派工時**僅傳遞派工包路徑、`po-decisions.md` 路徑、基準 SHA 與授權範圍**，嚴禁夾帶主視窗心得、推測或暗示。由 Manager 依任務難度**自主指定** `developer` 子代理 `model`（純查核／機械腳本用 `haiku`、標準實作／跑既有管線／修 bug 預設用 `sonnet`、高複雜度架構／核心演算法／複雜狀態機才用 `opus`），並於 `delivery-summary.md` 註記實際採用模型。子代理回報後由 Manager 以 `git status`／`git diff` 核對實際檔案再明列 `git add`、commit、push 並建 PR（`qa` 與 `reviewer` 不在本階段派遣，先由外部 Code Review `APPROVED` 後，再進行獨立 worktree QA，執行者見「角色分工」區塊）。
2. 完成實作與全部指定驗證指令（含 `corepack pnpm typecheck`、`corepack pnpm test`、`node scripts/check-shinuan-integrity.mjs` 全綠退出碼 `0`），以及依序執行 `task-package.md` §5 所有單檔測試與 `corepack pnpm --filter @shinuan/web-vertical-slice exec vite build`（含單跑 `tests/unit/art-registry-migrate.test.ts` 後確認 `node_modules/.cache/art-registry-migrate-*` 與 Repo 根目錄 `.art-registry-migrate-*` 皆無殘留）並於交付摘要記錄各測試耗時；工作目錄 `D:\Temp\shinuan-289`（獨立 `git worktree`，分支 `fix/issue-289-baseline-test-fixes`，基準 `2677a8bf1a094def72df1d9bafa6f90b5dba792b`）與實體 `node_modules` 已由總指揮預先建立完成，請直接於 `D:\Temp\shinuan-289` 內作業，嚴禁切分支、嚴禁動到主工作區 `exp/3d-filament-overlay-poc` 或使用 `git stash`。每完成一個步驟請用 Write／Edit 在 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\PROGRESS.md` 追加一行 `HH:mm 步驟名稱：結果`；全數完成（或 BLOCKED）後寫入訊號檔 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\DEV-DONE.txt`（含 `DEV-RESULT: DONE|BLOCKED`、`DEV-HEAD`、`DEV-PR`、`DEV-PR-COMMENT`、`DEV-END`）。
3. 撰寫完整交付摘要至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\delivery-summary.md`（須含：Base/Head SHA、異動檔案清單、實際執行指令與輸出摘要、實測數據表、「PO 裁定逐條對照」區塊要求的 D 對照表、規格／紅線零異動聲明，並明示「開發自測不等於獨立 QA 驗收」）。**交付摘要必須有固定一節 `## 待 PO 裁定`**（PO 2026-12-09 D4／Q6）：凡是需要 PO 決定的事項（另案處理與否、效能或範圍取捨、規格疑義等），一律列在這一節，每項寫明事實、選項與你的建議；沒有就寫「無」。不得只寫在「揭露」「風險」或其他段落裡。不擋本輪交付的事項列在這裡，不必停工；會擋本輪的，仍依紅線第 4 點寫入 `blocked-questions.md` 並停工。
4. 建立 PR（`--base master`，內文含 `Closes #289`、角色分工，以及 **`## QA 注意事項（相關踩雷）`** 一節：照抄本派工單「相關踩雷」的條目編號、標題與「驗收時檢查」，讓獨立 QA 一打開 PR 就知道要特別驗哪裡、哪些測法會誤判；無相關條目時寫「已查 PITFALLS，無相關條目」），以及 **`## 待 PO 裁定`** 一節（照抄交付摘要同名一節，沒有就寫「無」），並**於 PR 內文或首則留言附上「外部 Code Review 派工單」**：一律依 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-code-review.md` 產生（Codex CLI 與 ChatGPT 網頁版共用；固定區塊不得改寫，送出前執行 `check-dispatch-consistency.mjs`），明列 Base/Head SHA、異動檔案清單、規格定位表、自測摘要與「開發自測不等於獨立 QA 驗收」聲明。審查者見「角色分工」區塊；審查報告與 PR 留言一律使用繁體中文（台灣用語）。
5. **【強制上鏈】** 建立 PR 後，**必須將完整 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\delivery-summary.md` 全文直接以 `gh pr comment <PR> --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\delivery-summary.md"` 貼成該 PR 留言**，確保外部審查者與未來開發者在 GitHub 本身即可檢視完整實測數據與細節。
6. **【3 行回報規則】** 完成後，你的對話視窗回報**僅限 3 行以內**（狀態／PR 連結與 Head SHA／`delivery-summary.md` 路徑）。
