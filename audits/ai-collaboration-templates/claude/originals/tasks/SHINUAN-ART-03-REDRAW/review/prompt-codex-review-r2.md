> **署名：** PR 留言｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-20 21:27（台北時間）

請以繁體中文（台灣用語）撰寫審查結果。程式碼、路徑、指令、SHA 與狀態值保留原文。

## 外部 Code Review 派工單（第 2 輪：PR `#296`，同一 Head 補證據後複審）

- **專案：** `blissjoy/shinuan`（拾暖伴伴），本機 Repo 為任務 worktree `D:\Temp\shinuan-art-03-redraw`（Codex 執行時即位於待審 Head；主工作區在其他實驗分支，不得讀取）
- **PR／Issue：** PR `#296`（`Closes #260`），分支 `art/issue-260-pose-redraw-pawpad` → `master`
- **Base（master）：** `fb137888956c002e099f4a75f31e758de40e451e`
- **前一輪已審 Head：** `47c70a951984ec8a3ac16b77d5272384d34d7c79`（首輪 CHANGES REQUESTED，Blocking 0、Non-blocking 1；報告 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\review\codex-review-r1.md`）
- **本輪待審 Head：** `47c70a951984ec8a3ac16b77d5272384d34d7c79`
- **角色分工：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`
- **本輪起因：** 首輪 Non-blocking 1（belly_roll 缺 Rive 執行畫面證據）。本輪未修改程式、Head 不變，只補證據：交付摘要新增「## R3 補證據：belly_roll Rive 執行截圖」一節；截圖與報告在 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\rive-screenshots-r3\`（`README.md` 與 8 張 PNG）
- **授權與裁決：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`
- **派工包：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\task-package.md`
- **交付摘要（本機檔，必讀）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\delivery-summary.md`（依 DECISION-TRACE 區塊核對 D 對照表與「## 待 PO 裁定」。**開發自測不等於獨立 QA 驗收。**）

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `fb137888956c002e099f4a75f31e758de40e451e`） |
| --- | --- | --- |
| `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md` | 一、畫布、錨點與檔案命名規範 | L14–L29 |
| `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md` | 二、3 層分離標準 | L30–L45 |
| `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md` | 六、AI 產圖 → 正式 3 層透明 PNG 的 3 步無損後製 SOP | L288–L310 |
| `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` | 2.1.1 資產母片 `manifest.json` 錨點對照契約 | L75–L93 |
| `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` | 3.1 Artboard 與 `referenced` `ImageAsset` 資產槽位命名表 | L177–L199 |
| `packages/cat-rive-bridge/src/rive-pack.ts` | `DYNAMIC_SLOT_SPECS` | L63–L83 |
| `scripts/rive-build.mjs` | `EXPECTED_SLOTS` 與 `checkSidecars` | L309–L346 |
| `scripts/art-pipeline/verify-all.mjs` | `verifyFormalPngCollection` | L555–L603 |
| `scripts/check-pattern-coverage.ts` | 花色覆蓋與互斥像素驗證 | L1–L103 |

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

- `PIT-014`：修正只盯退件項目而漏做／改壞 PO 裁定。對策：交付摘要附 D 對照表，審查依 `po-decisions.md` 逐條核對。
- `PIT-015`：驗收只看讀回值而漏掉 Rive 換圖未顯示。對策：目視預覽合成圖與 Rive 截圖。
- `PIT-021`：QA 並行重負載致 `TC-B1-04` 超標。對策：全量或該項測試不並行其他重負載，只有此項超標時單獨重跑 2 次。
- `PIT-022`：worktree 中 `.claude/agents/` 被刪。對策：短路徑 worktree，結束前 `git status --short` 確認。
- `PIT-023`：重負載測試未設時限逾 20 秒。對策：`beforeAll` 與重負載 `it` 明定 `HEAVY_TIMEOUT = 120_000`。
- `PIT-024`：組合姿勢只用「有沒有蓋住脖子口」判定頭部位置。對策：頭部數值以 PO 選定的候選為準（D10），耳朵、尾巴不得超出畫布；整體平移用 `pelvis.x` 時，離開該姿勢必須能回到原值。

### 審查範圍

1. **程式差異：** 本輪無新 commit（`git diff 47c70a951984ec8a3ac16b77d5272384d34d7c79..47c70a951984ec8a3ac16b77d5272384d34d7c79` 為空）；請以 `git rev-parse HEAD` 確認仍為待審 Head。
2. **證據：** 交付摘要新增一節，以及 `dev\previews\rive-screenshots-r3\README.md`、8 張截圖（可讀取 PNG 時請直接檢視）。
3. **僅限 ChatGPT 網頁版：** 改看 PR 留言中的補證據交付摘要： https://github.com/blissjoy/shinuan/pull/296 。

### 審查重點

1. 首輪 Non-blocking 1 是否已解決：證據是否涵蓋翻肚畫面與切回 idle，指令是否可重現，限制（RML 專案即時建置、非 `.riv` 本體、非實機）是否如實揭露，分級是否恰當。
2. 證據是否支持 D11 的目的（離開翻肚後 `pelvis.x` 回到原值）；若認為仍不足，請具體說明缺什麼。
3. 交付摘要 D06 狀態的改寫是否如實。
4. 首輪已確認的項目若無新變更，不必重審；但依 REVIEW-COMPLETE 區塊，若發現首輪漏列的問題，請標「前輪漏列」一併列出。

### 執行限制

- 終端機是 Windows PowerShell 5.1：讀檔一律用 `Get-Content -Encoding UTF8 -LiteralPath <路徑>`，否則中文會亂碼。
- 只能執行唯讀指令（例如 `git diff`、`git show`、`git log`、`git ls-files --eol`、讀檔）。不得修改、建立或刪除任何檔案，不得執行安裝、建置、測試、`gh` 或任何網路指令。
- **嚴禁**存取、列舉、搜尋 `docs/PO-step-by-step/`；搜尋時必須排除該目錄。

<!-- FIXED:REVIEW-COMPLETE v1 BEGIN -->
### 一次列完所有問題（PO 2026-12-09，本區塊不得改寫）
1. 本輪看到的 Blocking 與 Non-blocking **一次全部列出**，不得保留到下一輪；同一根因出現在多處時，列出全部位置。
2. 增量審查（`<前一輪 Head>..<本輪 Head>`）時，除了 diff 本身，也要檢查被修改的函式、常數、共用函式的呼叫端，以及受影響的驗收項目；超出 diff 的檢查一樣遵守閱讀範圍規則，先搜尋定位、再分段讀取。
3. 下一輪原則上只針對新的變更提出新問題。若提出的問題在前一輪已審的程式碼中就存在、當時沒有列出，該項要標註「前輪漏列」。
4. 不確定是否構成問題時，列為 Non-blocking 並寫明疑點，不要省略。
<!-- FIXED:REVIEW-COMPLETE v1 END -->

### 輸出格式

完整審查報告（判定、各重點的結論與依據、Blocking 清單、Non-blocking 清單；每項附檔案路徑與行號）。報告**最後 4 行**逐字依以下格式：

```text
REVIEW-RESULT: <APPROVED|CHANGES REQUESTED>
REVIEW-HEAD: 47c70a951984ec8a3ac16b77d5272384d34d7c79
REVIEW-BLOCKING: <數字>
REVIEW-NONBLOCKING: <數字>
```
