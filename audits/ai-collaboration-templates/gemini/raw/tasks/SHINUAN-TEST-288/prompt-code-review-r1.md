> **署名：** PR 留言｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-18 21:50（台北時間）

請以繁體中文（台灣用語）撰寫審查結果。程式碼、路徑、指令、SHA 與狀態值保留原文。

## 外部 Code Review 派工單（R1：PR `#290`）

<!-- 範本用途：Codex CLI（run-codex-review.ps1）與 ChatGPT 網頁版共用同一份派工單（PO 2026-12-08 D3：Codex 額度用盡且急時，PO 把同一份貼到網頁版）。只填 {{...}}，固定區塊不得改寫；派工前執行 scripts\check-dispatch-consistency.mjs。 -->

- **專案：** `blissjoy/shinuan`（拾暖伴伴），本機 Repo `D:\Joy codes\shinuan`（Codex 執行時即位於待審 Head）
- **PR／Issue：** PR `#290`（`Closes #288`），分支 `test/issue-288-compositing-asset-dirs-timeout` → `master`
- **Base（master）：** `b570e0bbde91ca4b62c7520673d1900350a2ca98`
- **前一輪已審 Head：** 無（首輪寫「無」）
- **本輪待審 Head：** `c43f577bc1540d02e1d6f453d2735ff826f01966`
- **角色分工：** 見下方「角色分工」區塊。
- **本輪起因：** 首輪審查；PR 建立，交付摘要留言：https://github.com/blissjoy/shinuan/pull/290#issuecomment-7841836344
- **授權與裁決：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\po-decisions.md`
- **派工包：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\task-package.md`
- **交付摘要（本機檔，必讀）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\delivery-summary.md`（依下方 DECISION-TRACE 區塊核對其中的 D 對照表與「## 待 PO 裁定」一節。Codex CLI 不連網、不能讀 PR 留言，一律讀這個本機檔；ChatGPT 網頁版改看 PR 留言中的交付摘要全文。2026-12-11 補：先前範本缺此欄，Codex 無法核對交付摘要）

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `b570e0bbde91ca4b62c7520673d1900350a2ca98`） |
| --- | --- | --- |
| （本任務不需引用規格文件） | 不適用 | L1–L1（占位，免讀） |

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

- **PIT-023 重負載測試案例沒有明定時限，全量執行時逾預設 20 秒**
  - **對策：** 載入完整資產池、逐一合成或掃描大量組合的測試，`beforeAll` 與每個重負載 `it` 都要明定時限（慣例常數 `HEAVY_TIMEOUT = 120_000`）。
  - **驗收時檢查：** 呼叫 `loadCatAssetPoolFromDirectories`、`composeCatParts` 迴圈或全量比對的 `beforeAll`／`it`，是否都帶第二個時限參數（`it.each` 為第三個參數）；全量測試逾時項目要附單獨執行的耗時。
- **PIT-021 Copilot QA 執行中跑效能測試，CPU 被佔用導致 TC-B1-04 超過門檻**
  - **對策：** PR 未改動合成器／效能相關程式；若 `corepack pnpm test` 僅 `tests/integration/cat-compositor-perf.test.ts` `TC-B1-04` 超標，先單獨重跑該檔 2 次，兩次結果都寫進報告，不得自行放寬門檻。
- **PIT-014 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定**
  - **對策：** 交付摘要必附「D 對照表」，逐條核對 `po-decisions.md`（含 D01～D05）。
- **PIT-022 QA worktree 中 `.claude/agents/` 被刪**
  - **對策：** 獨立 worktree 結束或清理前先以 `git status --short` 確認異動；不得在主工作區執行還原指令。

### 審查範圍

1. **差異：** `git diff b570e0bbde91ca4b62c7520673d1900350a2ca98..c43f577bc1540d02e1d6f453d2735ff826f01966`（首輪為 `<Base>..<Head>`，之後為 `<前一輪 Head>..<本輪 Head>`）。
2. 可使用 `git diff --ignore-cr-at-eol`、`git diff -w` 與 `git ls-files --eol` 檢視內容差異與換行格式。
3. **僅限 ChatGPT 網頁版（Codex CLI 不連網，略過本項，不列為 UNVERIFIED 缺失）：** 改看 GitHub： https://github.com/blissjoy/shinuan/pull/290/files ；單檔以 `https://github.com/blissjoy/shinuan/blob/c43f577bc1540d02e1d6f453d2735ff826f01966/<路徑>` 檢視，規格定位表的行號可加 `#L<起>-L<迄>`。

### 審查重點

1. **異動範圍：** 僅 5 檔（`apps/web-vertical-slice/test/compositing.test.ts`、`tests/unit/cat-compositor-pattern-coverage.test.ts`、`tests/tsconfig.json`、`apps/android-vertical-slice/test/stage-controller.test.ts`、`tests/unit/asset-registry-data.test.ts`），皆在 D01／D04 授權內；未動 `src/`、`packages/`、`assets/`、`vitest.config.ts`、`pnpm-lock.yaml`。
2. **不得放寬斷言：** 逐檔確認未刪減或弱化任何斷言、未排除任何測試檔、`tests/tsconfig.json` 的 `include` 未被改動。
3. **PIT-023：** `cat-compositor-pattern-coverage.test.ts` 的 `beforeAll` 與所有重負載 `it` 是否皆明定 `HEAVY_TIMEOUT = 120_000`；`compositing.test.ts` 的 5 個 `ASSET_DIRS` 是否與 `apps/web-vertical-slice/src/compositing/asset-urls.ts` 一致。
4. **D04 型別修復：** `deferred()` helper 語意是否等同 `Promise.withResolvers`；`collection!.assets` 非空斷言前是否已有 `toBeDefined()`。
5. **D 對照表：** 以 `po-decisions.md` 逐條核對 D01～D05；D05a 揭露之 2 項基準既有失敗（#289 追蹤）與 `art-lifecycle-release-gate` 單跑通過是否如實；交付摘要已標註 `compositing`／`pattern-coverage` 單跑數字為 UNVERIFIED，請確認其誠實性。

<!-- 以上為派工人填寫之審查重點 -->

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
REVIEW-HEAD: c43f577bc1540d02e1d6f453d2735ff826f01966
REVIEW-BLOCKING: <數字>
REVIEW-NONBLOCKING: <數字>
```
