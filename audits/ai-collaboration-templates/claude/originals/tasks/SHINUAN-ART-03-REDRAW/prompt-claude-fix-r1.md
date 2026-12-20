請你以 **AI Manager** 身分（依 `CLAUDE.md` §1、§3～§5）承接 **`SHINUAN-ART-03-REDRAW`（GitHub Issue `#260`／PR `#296`）R1 目視退件修正**。目前 worktree `D:\Temp\shinuan-art-03-redraw` 位於分支 `art/issue-260-pose-redraw-pawpad`（Head `547ab60d0470670785fb812ee0827908bab8c407`）；請直接在此獨立 worktree 派遣 `developer` 子代理完成修正與自測（**嚴禁**動到主工作區 `D:\Joy codes\shinuan\` 之 `exp/3d-filament-overlay-poc`），並核對實際異動與目視檢驗預覽圖後 commit、push 更新 PR `#296`。

### 必讀基準檔案
1. **PO 裁定紀錄（務必先讀最新 D08）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`
2. **派工包：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\task-package.md`
3. **前輪交付摘要：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\delivery-summary.md`
4. **正式規格與目標檔定位：** 依下方「閱讀範圍」區塊與規格定位表（這兩項也要原文轉給 developer 子代理）。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `547ab60d0470670785fb812ee0827908bab8c407`） |
| --- | --- | --- |
| `assets/rive/shinuan-cat-rml/scene.rml` | `torso`／`slot_body_torso`／`tail_1` 基礎骨骼與坐姿圖層定義 | L2555–L2660 |
| `assets/rive/shinuan-cat-rml/scene.rml` | `local_jump_air` 飛躍動畫關鍵幀 | L4705–L4800 |
| `assets/rive/shinuan-cat-rml/scene.rml` | `local_belly_roll` 與 `pose_adjust_jump_flip` 關鍵幀 | L4889–L4944 |
| `apps/web-vertical-slice/src/view-model/snapshot-layout.ts` | Web `REST_POSE_SLOTS` 標準坐姿佈局 | L1–L156 |
| `apps/android-vertical-slice/src/view-model/snapshot-layout.ts` | Android `REST_POSE_SLOTS` 標準坐姿佈局（須與 Web 同步） | L1–L159 |
| `apps/android-vertical-slice/nitro-png-codec/src/main/java/com/shinuan/pngcodec/compositor/WidgetSnapshot.kt` | Android 原生靜態快照 `body_torso` 座標與尺寸 | L1–L80 |

### 基準與分支
- **目前 PR `#296` Head SHA：** `547ab60d0470670785fb812ee0827908bab8c407`（Base `origin/master` 為 `fb137888956c002e099f4a75f31e758de40e451e`）
- **任務分支與獨立 worktree：** `art/issue-260-pose-redraw-pawpad` @ `D:\Temp\shinuan-art-03-redraw`（**嚴禁**動到主工作區 `D:\Joy codes\shinuan\` 之 `exp/3d-filament-overlay-poc`）
- **進度與完成訊號檔：** 執行中每完成一個步驟請寫入 `D:\Temp\shinuan-art-03-redraw-fix\PROGRESS.md`（一行 `HH:mm 步驟名稱：結果`），完成修正並 push 後寫入 `D:\Temp\shinuan-art-03-redraw-fix\FIX-DONE.txt`（載明 `FIX-TASK: SHINUAN-ART-03-REDRAW R1`、`FIX-RESULT: DONE|BLOCKED`、`FIX-HEAD: <新 SHA>`、`FIX-PR-COMMENT: <留言網址>`、`FIX-NOTE: <一行說明>`、`FIX-END`）。
- **角色分工：** 見下方「角色分工」區塊。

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
- **`PIT-014` 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定**
  - 對策：交付摘要附完整 D01～D08 對照表，不得改壞前輪已完成的 21 張原稿入庫與 `paw_pad` 隱藏。
- **`PIT-015` 驗收只看讀回值，漏掉 Rive 換圖其實沒有顯示**
  - 對策：必須親自用 Read 工具目視檢查更新後的預覽聯絡表與 Rive 截圖，不得只看 JSON 或文字斷言。
- **`PIT-021` 效能測試受並行干擾超標**
  - 對策：執行測試時不得並行其他重負載工作。
- **`PIT-022` QA worktree 中 `.claude/agents/` 被刪**
  - 對策：交接前以 `git status --short` 確認無非預期檔案刪除。
- **`PIT-023` 重負載測試案例未明定時限**
  - 對策：若修改或新增重負載測試，須明定時限。

### 本輪必修正項目（PO D08 明確裁定，全部必做）
1. **修正 ① — `jump_leap` 水平鏡像尾巴（`scene.rml` `pose_adjust_jump_flip`）：**
   - 修改 `assets/rive/shinuan-cat-rml/scene.rml` 的 `pose_adjust_jump_flip`，調整 `tail_1` 位置、旋轉與水平翻轉（`scaleX`），使身體朝左時尾巴**正確接在右側屁股並自然往右後方延伸**，嚴禁留在左側前爪下方。
2. **修正 ② — `belly_roll` 頭身分離與尾巴角度（`scene.rml` `local_belly_roll`）：**
   - 修改 `assets/rive/shinuan-cat-rml/scene.rml` 的 `local_belly_roll`（及對應骨骼／圖層關鍵幀）：
     - 將頭部往下移動（並微調水平位置），使其**緊密貼合新重繪 `belly_roll` 身體的肩頸**，完全消除頭與身體之間的分離縫隙；
     - 調整 `tail_1` 的位置與旋轉角度，使其從翻肚臀部自然側向／微上翹彎出，消除向下僵硬垂插的外觀。
3. **修正 ③ — 標準坐姿收掉垂肚（PO 裁定 S1，不動鎖死原稿）：**
   - 在不修改鎖死目錄 `assets/cats/exotic_flat_face/` 原稿的前提下，微調標準坐姿 `body_torso` 的 `y`（上提）或 `scaleY`（略收高度），使坐姿肚子收進四肢之間、不再明顯垂出於腳底之下；
   - **同步套用於 4 處：**
     1. `assets/rive/shinuan-cat-rml/scene.rml`（`slot_body_torso` 基礎變換與相關坐姿動畫，重編 `.riv` 後檢查 Rive 基準截圖確認收肚自然）
     2. `apps/web-vertical-slice/src/view-model/snapshot-layout.ts`
     3. `apps/android-vertical-slice/src/view-model/snapshot-layout.ts`（須維持與 Web `view-model-drift.test.ts` 一致）
     4. `apps/android-vertical-slice/nitro-png-codec/src/main/java/com/shinuan/pngcodec/compositor/WidgetSnapshot.kt`（及受影響單元測試如 `snapshot-layout.test.ts`、`view-model.test.ts`）
4. **Q23 追認與狀態（PO D08）：**
   - `assets/registry/rive.registry.json` 最小同步已追認納入 R2（本輪重編 `.riv` 後須同步更新）；
   - `assets/registry/poses.registry.json` 15 筆維持 `processed`，不改為 `approved`。

### 硬性目視自我驗收門檻（嚴禁把破圖交差）
1. 修正 `scene.rml` 後必須執行 `corepack pnpm rive:build` 與 `corepack pnpm rive:verify`，並重新產出整套預覽圖集至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\`（覆蓋更新 `sheet_jump_leap_mirror.png`、`sheet_belly_roll.png`、`sheet_rest_sit.png`、`sheet_sleep_curl.png`、`sheet_jump_leap.png` 與 Rive 截圖 `rive-screenshots\`；刪除舊的 `sheet_jump_leap_mirror_tailfix_SUGGEST.png` 免混淆）。
2. 預覽腳本必須忠實反映 `scene.rml` 與 `snapshot-layout.ts` 的**實際最終座標與變換**（不得把腳本近似值與 `scene.rml` 脫鉤）。
3. **交付前你必須親自以 `Read` 工具目視檢查全部 5 張更新後的聯絡表與 Rive 截圖：**
   - `sheet_jump_leap_mirror.png`：尾巴確實接在右側屁股且朝向自然；
   - `sheet_belly_roll.png`：頭與身體緊密貼合、無分離，尾巴角度自然；
   - `sheet_rest_sit.png` 與 Rive 基準截圖：標準坐姿肚子已收進四肢間、不再下垂、且無多餘 `paw_pad`；
   - `sheet_sleep_curl.png` 與正向 `sheet_jump_leap.png`：無回歸走位。
   - **若目視仍有任何分離、錯邊、歪斜或垂肚，必須當場迭代調整座標、重編 `.riv`、重出圖再目視，直到全部自然為止**，嚴禁直接把明顯視覺瑕疵丟進「待 PO 裁定」交差。

### 絕對紅線（零容忍）
1. 嚴禁修改 `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`、`package.json`、`assets/cats/exotic_flat_face/`、`assets/cats/shared_variants/`、`assets/cats/limb_masks/`、`assets/cats/pattern_masks/`，亦嚴禁動到主工作區 `D:\Joy codes\shinuan\` 之 `exp/3d-filament-overlay-poc` 或將預覽圖集／臨時腳本 commit 進主 Repo。
2. 嚴禁 `git add .`／`git add -A`、`git push --force`、`git reset --hard`、`git stash` 或自行 Merge PR。

### 額度紀律（PO 2026-12-08，強制）
1. **大檔先定位再讀：** 超過約 300 行的檔案先用 `Grep` 定位再用 `Read` 的 `offset`/`limit` 分段讀。
2. **長輸出不要直接進前文：** 建置與測試長輸出導到 `D:\temp_claude\` 再篩選關鍵行。
3. **子代理要小而專：** 一個子代理只做一個明確交付項，逾 40 次工具呼叫即交棒。
4. **模型適配檢查：** 開工時在 `PROGRESS.md` 寫 `HH:mm 模型選擇：<子代理/交付項>=<模型>，理由：<一句話>`。

### 指令寫法（無人互動 `claude.exe -p` 時必守）
1. 寫 `PROGRESS.md` 等檔案用 Write／Edit 工具，不用 `>>`、`Add-Content`、`echo` 重導；時間用 `date +%H:%M`。
2. PowerShell 不用 `$(...)` 子運算式。
3. 讀檔與搜尋用 Read／Grep／Glob 工具，不用 `cat`、`head`、`ls`。
4. Bash 逐條單獨執行（勿用 `;` 或 `&&` 串接多指令、勿用 `git -C`），只用 `git`、`gh`、`node`、`corepack pnpm`、`cd`、`date` 開頭的指令。
5. 這 4 點原文轉給 developer 子代理。
6. 子代理工作須在 10 分鐘內做完；長時間測試與驗證由 Manager 前景逐次執行；有子代理在背景時 Manager 不得提早結束回應。

### 驗證與交付強制要求
1. 最後一筆程式／資產修改完成後，必須執行完整驗證且全部退出碼 `0`：`corepack pnpm rive:build`、`corepack pnpm rive:verify`、`corepack pnpm art:verify`、`corepack pnpm exec tsx scripts/check-pattern-coverage.ts`、`corepack pnpm typecheck`、`node scripts/check-shinuan-integrity.mjs`，以及**完整 `corepack pnpm test`**（確認最後 Head 下全量測試通過）。
2. 在 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\delivery-summary.md` **追加 `## R1 目視退件修正交付` 一節**（含署名行、新 Head SHA、異動清單、調整前後座標對照、完整測試實測輸出、更新後 D01～D08 對照表、以及 `## 待 PO 裁定`（沒有就寫「無」））。
3. 逐檔 `git add`、commit、push 至 `art/issue-260-pose-redraw-pawpad` 更新 PR `#296`，並將追加的 R1 交付摘要全文以 `gh pr comment 296 --body-file` 貼成 PR `#296` 留言。
4. 寫入 `D:\Temp\shinuan-art-03-redraw-fix\FIX-DONE.txt`，對話視窗回報僅限 3 行以內。
