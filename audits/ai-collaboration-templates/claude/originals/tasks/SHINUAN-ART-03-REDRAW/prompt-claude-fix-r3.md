> **署名：** 派工單｜Claude Code（AI Manager）｜模型 claude-opus-5-5｜2026-12-20 21:12（台北時間）

請你以 **developer 子代理**身分承接 **`SHINUAN-ART-03-REDRAW`（GitHub Issue `#260`／PR `#296`）R3 目視退件修正（僅修 `belly_roll` 頭部位置／角度與整體平移，PO D10）**。目前 worktree `D:\Temp\shinuan-art-03-redraw` 位於分支 `art/issue-260-pose-redraw-pawpad`（Head `226d8e096cba4f2fffb8437779be81e00bb6e01a`）；請直接在此獨立 worktree 執行（**嚴禁**動到主工作區 `D:\Joy codes\shinuan\` 之 `exp/3d-filament-overlay-poc`）。

### 必讀基準檔案
1. **PO 裁定紀錄（務必先讀最新 D10、D11）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`
2. **派工包：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\task-package.md`
3. **前輪交付摘要：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\delivery-summary.md`（R2 一節為最近一輪的作法與驗證指令）

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `226d8e096cba4f2fffb8437779be81e00bb6e01a`） |
| --- | --- | --- |
| `assets/rive/shinuan-cat-rml/scene.rml` | `local_belly_roll` 關鍵幀（`LinearAnimation name="local_belly_roll" id="0:644"`；`pelvis` `objectId="0:11"`、`neck` `objectId="0:13"`） | L4889–L4906 |
| `assets/rive/shinuan-cat-rml/scene.rml` | 骨架定義（`RootBone name="pelvis" id="0:11"`、`name="neck" id="0:13"`） | L2553–L2557 |
| `assets/rive/shinuan-cat-rml/scene.rml` | 基礎動畫 `idle`／`walk`／`sit`／`sleep`／`eat`／`pet`（各自的 `KeyedObject objectId="0:11"`） | L2908、L3029、L3186、L3289、L3380、L3483 起 |

### 基準與分支
- **目前 PR `#296` Head SHA：** `226d8e096cba4f2fffb8437779be81e00bb6e01a`（Base `origin/master` 為 `fb137888956c002e099f4a75f31e758de40e451e`）
- **任務分支與獨立 worktree：** `art/issue-260-pose-redraw-pawpad` @ `D:\Temp\shinuan-art-03-redraw`
- **進度與完成訊號檔：** 每完成一個步驟寫入 `D:\Temp\shinuan-art-03-redraw-fix-r3\PROGRESS.md`（一行 `HH:mm 步驟名稱：結果`）；完成並 push 後寫 `D:\Temp\shinuan-art-03-redraw-fix-r3\FIX-DONE.txt`（`FIX-TASK: SHINUAN-ART-03-REDRAW R3`、`FIX-RESULT: DONE|BLOCKED`、`FIX-HEAD: <新 SHA>`、`FIX-PR-COMMENT: <留言網址>`、`FIX-NOTE: <一行>`、`FIX-END`）。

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
- **`PIT-024` 組合姿勢只用「有沒有蓋住脖子口」判定頭部位置，頭壓在胸口上也算通過**
  - 對策：本輪數值已由 PO 目視候選選定（B6），照數值落實即可，不得自行再調；目視時確認前爪完整露出、脖子切面無外露、6 色耳尖與尾巴都在畫布內。
- **`PIT-014` 修正時只盯著當輪退件項目，改壞先前已落實的裁定**
  - 對策：只改 `local_belly_roll` 的 `0:11` 與 `0:13`；`sleep_curl`、`jump_leap` 正向／鏡像、`rest_sit`、`paw_pad` 隱藏、尾巴 `0:68`、`snapshot-layout.ts`、`WidgetSnapshot.kt` 一律不動；交付摘要更新 D01～D11 對照表。
- **`PIT-015` 驗收只看讀回值，漏掉 Rive 換圖其實沒有顯示**
  - 對策：預覽必須用下方指定腳本與參數重產，並親自用 Read 工具目視。
- **`PIT-023` 重負載測試未設時限，全量並行時逾時**
  - 對策：`pnpm test` 逾時項目以單工重跑並如實記錄，不得寫成全過。

### 本輪唯一修正項目（PO D10＋D11，數值已定案，不得自行微調）
1. `scene.rml` `local_belly_roll`（`id="0:644"`）中：
   - `neck`（`objectId="0:13"`）：`x` hold 值 `-40` → `-173`；`y` hold 值 `-252` → `-215`；`rotation` 三個關鍵幀 `-0.45／-0.4／-0.45` → `-0.632／-0.582／-0.632`（frame 0／60／120，插值與 CubicEase 參數不變）。
   - `pelvis`（`objectId="0:11"`）：在既有 `KeyedObject` 內**新增** `KeyedProperty property="x"`，`KeyFrameDouble value="75" frame="0" interpolationType="hold"`（寫法比照同物件既有的 `y` hold）。其餘 `pelvis` 屬性不變。
   - **PO D11（解除前次 R3 阻擋）：** 另在 6 個基礎動畫 `idle`（`id="0:600"`）、`walk`（`0:601`）、`sit`（`0:602`）、`sleep`（`0:603`）、`eat`（`0:604`）、`pet`（`0:605`）既有的 `KeyedObject objectId="0:11"` 內各新增 `KeyedProperty property="x"` → `KeyFrameDouble value="0" frame="0" interpolationType="hold"`（比照同物件既有 `y` 寫法），讓離開翻肚後 `pelvis.x` 回到 0。這 6 個動畫的其他屬性一律不動，其他動畫不得新增 `pelvis.x`。
2. 重編 `.riv` 並同步因 hash 變更而必須更新的 manifest／registry／`rivManifest.generated.ts`／`rive-assets.ts`（比照 R1、R2 的同步範圍，交付摘要列出）。
3. **預覽：** 在 worktree 目錄執行 `node_modules/.bin/tsx D:/temp_claude/preview-art03.ts "D:/Dropbox/ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/previews" -173 -215 -0.632 75`（參數：輸出資料夾、neck x、y、rotation、pelvis x），重產整套預覽（會覆寫 `dev\previews\` 下的 `sheet_*.png`、`pose_*.png`、`rest_sit__*.png`，此覆寫屬本輪授權）。**不得修改此腳本**。重產後以 Read 親自看 `sheet_belly_roll.png`，並確認其他 4 張 sheet 與前一輪一致（未退化）。若有 `rive-screenshots\` 的產生流程，比照 R2 作法重產 belly_roll 相關截圖。

### 絕對紅線與指令寫法
1. 嚴禁修改 `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`、`package.json`、`assets/cats/` 原稿，亦嚴禁動到主工作區或把預覽圖／臨時腳本 commit 進 Repo。所有搜尋排除 `docs/PO-step-by-step/`。
2. 嚴禁 `git add .`／`-A`、`git push --force`、`git reset --hard`、`git stash`、`git checkout -- <path>`、`git restore`、`git clean`、`git rebase` 或自行 Merge PR。
3. Bash 逐條單獨執行（勿用 `;`／`&&`、勿用 `git -C`）；寫 `PROGRESS.md` 用 Write／Edit 工具。

### 驗證與交付強制要求
1. 通過：`corepack pnpm rive:build`、`corepack pnpm rive:verify`、`corepack pnpm art:verify`、`corepack pnpm typecheck`、`node scripts/check-shinuan-integrity.mjs`、`corepack pnpm test`（逾時項目單工重跑並如實記錄）。
2. 在 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\delivery-summary.md` **追加 `## R3 目視退件修正交付` 一節**（含署名行，模型寫實際模型；新 Head SHA；`0:13`、`0:11` 調整前後數值；異動檔案；實際指令與結果；本輪與前輪測試環境差異；D01～D11 對照表；`### 待 PO 裁定`，沒有寫「無」；聲明「開發自測不等於獨立 QA 驗收」）。
3. 逐檔 `git add`、commit（訊息含 `Refs #260`、角色分工標準字串與 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`）、`git push origin art/issue-260-pose-redraw-pawpad` 更新 PR `#296`，並將 R3 交付摘要一節全文以 `gh pr comment 296 --body-file <檔>` 貼成 PR 留言（不得含本機絕對路徑）。
4. 寫入 `FIX-DONE.txt`，回報僅限 3 行以內。
