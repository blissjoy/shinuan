## 獨立 QA 派工單（第 1 輪・第二部分：沙盒內探索、判定與上鏈）— `SHINUAN-TEST-289`（PR `#293`／Issue `#289`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境；模型由派工端指定）
- **待測：** Base `2677a8bf1a094def72df1d9bafa6f90b5dba792b` → 已通過 Code Review `APPROVED` 之最終 Head `9dff0b6492307fef711b8ffba99478f0b0481c86`
- **前提：** 第一部分已在沙盒外完成；派工腳本已把沙盒設定改回 `on`，並已產生下方「輸入檔」。（註：依 `po-decisions.md` `D06` 裁定本輪採 `-PartAOnly` 不執行本部分，僅於後續改為兩部分全跑時使用。）
- **本派工單已含第二部分所需規則**（精簡版，PO 2026-12-09）。主派工單 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\prompt-copilot-qa-r1.md` 只在需要查詢時依 QA-PARTB-READ 第 4 點讀取。

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`，輸出**必須**含 `Packages\sandbox.`，代表 OS 沙盒已開。
3. 確認 `D:\Temp\shinuan-qa-pr293-report\PART-A-DONE.txt` 存在且內容為 `QA-RESULT: DONE`，且 `D:\Temp\shinuan-qa-pr293-report\digest\diff-stat.txt` 存在。
4. 任一項不符合：建立 `D:\Temp\shinuan-qa-pr293-report\QA-DONE.txt`，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因，然後停止。

### 輸入檔（暫存資料夾 `D:\Temp\shinuan-qa-pr293-report\`）

| 檔案 | 內容 |
| --- | --- |
| `partA-log.md` | 第一部分逐條指令紀錄（含 `gh pr view` 清冊） |
| `digest\diff-stat.txt` | 全部異動檔案與行數（腳本產生） |
| `digest\diff\<檔名>.diff` | 每個異動檔案各一份 diff（腳本產生；`digest\diff\index.md` 列出原路徑、檔名與行數） |
| `digest\evidence-summary.md` | 第一部分 S21 證據各 `result.json` 的頂層欄位（腳本機械擷取） |
| `digest\pr-meta.txt` | PR Head／Base／狀態（腳本產生） |
| `qa-evidence\` | 第一部分親自產出的證據原檔（按需開啟） |
| `prev-probes\` | 本任務先前輪次獨立 QA 自寫的探針（第 1 輪沒有此資料夾） |

### 隔離與禁區

- **全程在沙盒內執行**，不得要求關閉沙盒，也不得改用其他方式繞過沙盒。
- **嚴禁讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\`（不得引用 Developer 自測作為通過證據）。派工包標示為「PO／協調端核對項、非獨立 QA 範圍」的項目（AC-7）不列入判定。
- **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄。
- **模型：** 不得自行切換模型、不得另外派遣子代理；報告須揭露實際模型，無法取得寫 `UNAVAILABLE`。
- **額度：** 收到額度用完或速率限制的錯誤時，不要重試，直接建立 `QA-DONE.txt`（`QA-RESULT: BLOCKED` 與錯誤原文），然後停止。

<!-- FIXED:QA-PARTB-READ v1 BEGIN -->
### 第二部分閱讀範圍與探針規則（額度紀律，PO 2026-12-09，本區塊不得改寫）
1. **先讀摘要，不要整份讀 diff：** 先讀「輸入檔」一節列出的 `digest\diff-stat.txt`（全部異動檔案與行數）與 `digest\evidence-summary.md`（第一部分 S21 證據 `result.json` 的頂層欄位）。兩者由派工腳本在第一部分結束後機械產生，只做切割與擷取，不含任何判斷，也不含 Developer 的測試結果。
2. **按需開啟單檔 diff：** 只開啟與驗收條件、探針或紅線有關的 `digest\diff\<檔名>.diff`。單檔超過約 300 行時，先搜尋定位、再分段讀取。**不得**執行整體 `git diff <Base>..<Head>`、也不得把全部變更寫成一個檔案後讀入。
3. **證據原檔按需開啟：** 完整 `result.json`、截圖與 logcat，只在摘要顯示失敗、欄位缺漏或與預期不符時開啟。
4. **規格與設計文件只讀下方「規格定位表」列出的段落；** Master PRD 版本已由第一部分核對，本部分不讀。不必整份讀主派工單：本派工單已含第二部分所需規則，需要查主派工單時先搜尋定位再分段讀取。
5. **不足時可以自行展開，** 但報告須有「實際開啟的檔案與理由」一節，列出開啟的單檔 diff、證據原檔與額外段落。
6. **探針：** 至少 2 支獨立 `node` 探針（`.mjs`），只能在沙盒內執行。「輸入檔」列有 `prev-probes\` 時，可沿用並更新本任務先前輪次**獨立 QA 自己寫的**探針；報告須逐支註明「沿用／修改／新增」與理由。
7. **除錯上限：** 單支探針修改後重跑以 3 次為限。超過就停止該探針，在報告記錄「探針未能完成」與錯誤摘要，並依影響判定 `INCOMPLETE` 或繼續其他測項，不得無限除錯。
<!-- FIXED:QA-PARTB-READ v1 END -->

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
  - **對策：** 載入完整資產池、逐一合成或掃描大量組合的測試，`beforeAll` 與每個重負載 `it` 都要明定時限（慣例常數 `HEAVY_TIMEOUT = 120_000`）。
- **PIT-021 Copilot QA 執行中跑效能測試，CPU 被佔用導致 TC-B1-04 超過門檻**
  - **對策：** 若全量測試僅出現 `tests/integration/cat-compositor-perf.test.ts`（`TC-B1-04`）超標，單獨重跑該檔 2 次並如實記錄，不得自行放寬門檻。
- **PIT-014 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定**
  - **對策：** 對照 `po-decisions.md` `D01`～`D09` 確認各裁定已於受測變更正確落實（不讀 `dev/`）。
- **PIT-022 QA worktree 中 `.claude/agents/` 被刪**
  - **對策：** QA 結束後以 `git -C "D:\Temp\shinuan-qa-pr293-wt" status --short` 確認並於報告記載；若因沙盒內清理失敗造成刪除，由派工端在沙盒外處理。

### 本部分的工作

1. 讀派工包 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\task-package.md` 的「4.1 程式碼與測試 AC」AC-1～AC-6，以及同資料夾的 `po-decisions.md`（兩者可整份讀）。
2. 依 QA-PARTB-READ 讀摘要與必要的單檔 diff／證據，逐項核對 AC：AC-1～AC-6（依 `po-decisions.md` `D09` 允許既有 Windows 無 symlink 權限之 1 項 `skipped`：`tests/unit/art-verify-security.test.ts:376` `N-06`，0 failed、不得新增其他 skipped；AC-7 屬 PO／協調端核對項、非獨立 QA 範圍）。
3. 在 `D:\Temp\shinuan-qa-pr293-report\` 撰寫並執行至少 2 支探針（QA-PARTB-READ 第 6、7 點）。方向提示（可自行調整）：（1）掃描 `apps/web-vertical-slice/src/styles/app.css` `.home-room` 區段無寫死長度／`rgb()`，並核對其 `var(--...)` 變數均可由 `ui-tokens.ts` 與 `content/ui/ui-tokens.v1.json` 對應產出；（2）檢查 `tests/unit/art-registry-migrate.test.ts` 暫存目錄目標位於 `node_modules/.cache/` 且無殘留目錄。
4. 核對紅線與裁定口徑：`D01` 授權白名單 7 檔、`D02` 5 項修法與選項 A、`D08` `literals` 欄位命名、`D09` AC-6 口徑與禁區 0 筆（`gh pr view` 與 `git diff --name-only` 結果已在 `partA-log.md` 與 `qa-evidence\`，可直接引用）。
5. **清理：** 執行 `git -C "D:\Joy codes\shinuan" worktree remove --force D:\Temp\shinuan-qa-pr293-wt`。沙盒內失敗時照實記錄即可，由派工端在沙盒外清理，**不得**因此改判。

### 報告產出與強制上鏈

1. 撰寫 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\qa\qa-report-r1.md`：**第一行是 SIGN 區塊的署名行**；引用檔案只寫 Repo 相對路徑與行號。須含：判定 `PASS`／`FAIL`／`INCOMPLETE`、Base/Head SHA、每條指令實際結果與輸出摘要（含「執行位置」欄：`沙盒外（第一部分）` 或 `沙盒內`）、逐項 AC 核對表、`## 自主探索與破壞性測試`（每支探針註明沿用／修改／新增）、`## 實際開啟的檔案與理由`、`## 沙盒切換實測紀錄`（兩部分第 0 步結果）、`VERIFIED` 狀態標記、角色分工標準字串。
2. 報告**最後 4 行**逐字符合：
   ```text
   QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
   QA-HEAD: 9dff0b6492307fef711b8ffba99478f0b0481c86
   QA-BLOCKING: <數字>
   QA-NONBLOCKING: <數字>
   ```
3. **【強制全文上鏈】** `gh pr comment 293 --repo blissjoy/shinuan --body-file <報告路徑>`，禁止只貼簡摘。沙盒擋下 Dropbox 寫入或留言失敗時，改寫到 `D:\Temp\shinuan-qa-pr293-report\qa-report-r1.md`，`QA-PR-COMMENT` 寫 `NONE` 並在 `QA-NOTE` 註明。
4. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr293-report\QA-DONE.txt`：
   ```text
   QA-TASK: SHINUAN-TEST-289 R1
   QA-HEAD: 9dff0b6492307fef711b8ffba99478f0b0481c86
   QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
   QA-REPORT: <報告完整路徑>
   QA-PR-COMMENT: <PR 留言網址；失敗寫 NONE>
   QA-NOTE: <一行說明>
   QA-END
   ```
5. 對話視窗只回報 3 行以內（判定／PR 留言連結／Head SHA）。
