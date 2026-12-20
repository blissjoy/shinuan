請你以 **Dev** 身分（Codex，VS Code 擴充套件；依 `D:\Dropbox\ai-bridge\shinuan\templates\GUIDE-codex-dev.md`）承接 **`{{TASK_ID}}`（GitHub Issue `#{{ISSUE}}`）**：{{TASK_ONE_LINER}}。你沒有子代理：切分支、實作、自測、核對異動、commit、push、建 PR、交付摘要上鏈都由你自己完成。**同一任務你不得擔任 Code Reviewer。**

### 必讀基準檔案
1. **Repo 根目錄 `AGENTS.md`**（拾暖共用工程規範；Codex 開工時會自動載入，請確認已讀到 §1.1、§2～§6）。
2. **Codex Dev 手冊：** `D:\Dropbox\ai-bridge\shinuan\templates\GUIDE-codex-dev.md` 第 4、5 節。
3. **派工包（完整範圍與 AC）：** `D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\task-package.md`
4. **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\po-decisions.md`
5. **正式規格參照：** 依下方「閱讀範圍」區塊與規格定位表。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `{{SPEC_SHA}}`） |
| --- | --- | --- |
{{SPEC_SECTIONS}}

### 基準與分支
- **基準 `master` SHA：** `{{BASE_SHA}}`（先以 `git rev-parse master` 核對）
- **任務分支：** `{{BRANCH_NAME}}`（`git switch -c {{BRANCH_NAME}} master`；嚴禁在 `master` 上 commit 或直推 `master`）
- **角色分工：** 見下方「角色分工」區塊，**並加上這一行角色變更**（照抄進 commit、PR 內文與交付摘要）：
  `角色變更：Dev=Codex（VS Code）；Reviewer={{REVIEWER}}（依據：{{ROLE_CHANGE_BASIS}}）`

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

{{PITFALLS}}

### 絕對紅線（零容忍）
1. **嚴禁修改** `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`{{EXTRA_FORBIDDEN_PATHS}}。
2. **嚴禁存取、列舉或掃描** `docs/PO-step-by-step/`（亦嚴禁對 `git diff` 使用 `:(exclude)docs/PO-step-by-step/**`）；全專案搜尋（`rg`、`grep`、`Get-ChildItem -Recurse`）必須排除此目錄。未獲書面授權嚴禁安裝、移除或更新任何依賴套件。
3. **嚴禁** `git add .`／`git add -A`／`git add -f`（只能逐檔明列 `git add`）、`git push --force`、`git reset --hard`、`git rebase`、`git clean`、`git stash`、`git restore`、`git checkout -- <path>`，或自行 Merge PR；工作目錄若有不屬於本任務的未 commit 變更，**不得動它們**，先回報 PO。亦嚴禁 `taskkill /IM node.exe` 等大範圍結束程序指令（只能結束自己啟動且已確認 PID 的程序），且不得並行重負載工作（E2E、Gradle 建置、全量 vitest）。
4. **【Design 批判性審查與中斷回報（強制）】** 動手寫程式前，必須先對本單派工包與對應 Design／契約提出批判性質疑（規格盲點、架構風險、過度設計、隱含依賴或更乾淨的替代做法）。凡發現疑問、矛盾、前置缺失、門檻衝突或值得商榷的設計，**必須立即中斷實作**（不得自行猜測、放寬門檻或硬改），寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\dev\blocked-questions.md` 並回報 PO：**① 質疑點與依據、② 你的具體建議方案、③ 各選項（原 Design vs. 建議方案）之優缺點比較**，待 PO 裁決後再復工。
5. **不得修改核心數值、公式、基因機率、Health 保護、經濟平衡或驗收預期值**（`AGENTS.md` §2）。

### 額度紀律
1. **大檔先定位再讀：** 超過約 300 行的檔案，先用 `rg -n` 找行號，再只讀需要的段落；不得整份讀入大型測試檔、`node_modules` 型別檔或外部文件。派工包已摘要的規格不要再整份重讀原文。
2. **長輸出不要直接進前文：** 建置、測試輸出先導到檔案，只看最後 50 行或搜尋需要的數字；需要的數字寫進 `D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\dev\PROGRESS.md`。
3. **額度快用完時：** 立刻把已完成、未完成、目前分支與最後一個 commit 寫進 `PROGRESS.md` 再停下，不得留下沒說明的半成品。

### 交付與上鏈（全部必做）
1. 完成實作與全部指定驗證指令（`corepack pnpm typecheck`、`corepack pnpm test`、`node scripts/check-shinuan-integrity.mjs` 全綠，退出碼 `0`）{{EXTRA_VERIFY_STEPS}}。本機沒有全域 pnpm，一律經 `corepack` 呼叫。
2. 以 `git status`、`git diff --stat` 核對只有授權檔案有異動，逐檔 `git add`、commit（訊息含角色分工字串與角色變更行）、`git push -u origin {{BRANCH_NAME}}`。
3. 撰寫完整交付摘要至 `D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\dev\delivery-summary.md`（第一行署名；須含：Base/Head SHA、異動檔案清單、實際執行指令與輸出摘要、實測數據表、「PO 裁定逐條對照」區塊要求的 D 對照表、規格／紅線零異動聲明、實際採用模型，並明示「開發自測不等於獨立 QA 驗收」）。**交付摘要必須有固定一節 `## 待 PO 裁定`**：需要 PO 決定的事項一律列在這裡，每項寫明事實、選項與你的建議；沒有就寫「無」。
4. 建立 PR（`gh pr create --base master`，內文第一行署名，含 `Closes #{{ISSUE}}`、角色分工與角色變更行、**`## QA 注意事項（相關踩雷）`**（照抄本派工單「相關踩雷」的條目編號、標題與「驗收時檢查」；沒有就寫「已查 PITFALLS，無相關條目」）、**`## 待 PO 裁定`**（照抄交付摘要同名一節）），並於 PR 內文或首則留言附上**外部 Code Review 派工單**：依 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-code-review.md` 產生，審查者為 `{{REVIEWER}}`（**不得是 Codex**），送出前執行 `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs <派工單路徑>`。
5. **【強制上鏈】** `gh pr comment <PR> --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\dev\delivery-summary.md"`。
6. 寫 `D:\Dropbox\ai-bridge\shinuan\tasks\{{TASK_ID}}\dev\DEV-DONE.txt`（PR 網址與 Head SHA）。
7. **【3 行回報】** 對話視窗回報僅限 3 行以內：狀態／PR 連結與 Head SHA／`delivery-summary.md` 路徑。
