## 獨立 QA 派工單（僅第一部分（依 PO 裁定））

- **派工方式：** `run-two-part-qa.ps1` v5 自動張貼後派工；第一部分暫時關閉 VS Code 沙盒設定，完成後立即改回 `on`。
- **指定模型：** 第一部分 `mai-code-2-flash`（不執行第二部分）（以 `agenthost.log` 核對）
- **Repo HEAD（派工時）：** `1c45036f2ab4f8664352fe4b191ddd590347b2fb`
- 以下為派工單原文，未修改。

---

<details><summary><code>prompt-copilot-qa.md</code></summary>

## 獨立 QA 派工單 — `SHINUAN-ART-03-REDRAW`（PR `#296`／Issue `#260`）

- **派工對象：** 獨立 QA（執行者見「角色分工」區塊）
- **派工來源：** Claude Code（AI Manager），依 PO 2026-12-20 直接派工（`po-decisions.md` D12）
- **輪次：** 第 1 輪（`R1`）；**本輪依 D12 只執行第一部分**（`prompt-copilot-qa-r1-partA.md`），第二部分（`prompt-copilot-qa-r1-partB.md`）不派，判定由 PO 依 D12 另行裁定
- **摘要：** 針對基準／Head SHA `47c70a951984ec8a3ac16b77d5272384d34d7c79` 於獨立 detached `git worktree` 執行底線回歸＋自主探索與破壞性測試，並將完整 QA 報告全文留言上鏈。

---

請擔任「拾暖伴伴（blissjoy/shinuan）」**`SHINUAN-ART-03-REDRAW`（PR `#296`／Issue `#260`）** 的獨立 QA（於 Code Review `APPROVED` 後，針對同一最終 PR Head SHA 在獨立 detached `git worktree` 實測）。

### 必讀與隔離邊界
- **待測 PR / Head SHA：** PR `#296`（Base `fb137888956c002e099f4a75f31e758de40e451e` → 已通過外部 Code Review `APPROVED`（審查者見「角色分工」區塊）之最終 Head SHA `47c70a951984ec8a3ac16b77d5272384d34d7c79`）
- **派工包（僅驗證「自動化與獨立 QA 驗收範圍」AC）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\task-package.md`
- **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`
- **正式規格參照：** 依下方「閱讀範圍」區塊與規格定位表。
- **防汙染與範圍切割（嚴禁自相矛盾）：**
  - **禁止讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\`（不得引用 Developer 自測作為通過證據）。
  - 凡派工包內標示為「**PO／協調端核對項（非獨立 QA 範圍）**」之項目（例如 `dev/delivery-summary.md`、`previews/` 目視圖），**不列入本輪 QA 判定**，不得因未讀 `dev/` 而判 `INCOMPLETE`。
- **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄。驗證 PR 是否 0 筆涉及禁區時，**一律使用唯讀 PR 檔案清冊 `gh pr view 296 --json files,changedFiles`（或 `git diff --name-only fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79`）搭配 `node scripts/check-shinuan-integrity.mjs` 驗證 `.gitignore`，嚴禁對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`**。
- **模型與揭露（2026-12-08 修訂）：** 模型由派工端依 `templates\GUIDE-two-part-copilot-qa.md` §2.4 事先指定（禁止 Auto），QA 不得自行切換模型，也不得另外派遣子代理（避免額外消耗額度）。判定與邊界探索不得使用輕量模型（如 Haiku、Flash、lite）。QA 報告須揭露實際使用的模型；無法取得就寫 `UNAVAILABLE`。
- **額度：** 收到額度用完或速率限制的錯誤時，不要重試，直接建立 `QA-DONE.txt`，內容寫 `QA-RESULT: BLOCKED` 與錯誤原文，然後停止。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

| 檔案 | 章節標題 | 行號（於 SHA `fb137888956c002e099f4a75f31e758de40e451e`） |
| --- | --- | --- |
| `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` | 3.1 Artboard 與 `referenced` `ImageAsset` 資產槽位命名表 | L177–L199 |
| `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md` | 一、畫布、錨點與檔案命名規範 | L14–L29 |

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
派工人以本任務功能關鍵字 grep Dropbox `pitfalls\PITFALLS.md` 的「標籤：」行，把相關條目的編號、標題與「對策」貼在這裡；本派工單上鏈時一併帶到 PR。沒有相關條目時寫「已查 PITFALLS，無相關條目（關鍵字：…）」。

- **PIT-011 重用輸出目錄時，舊檔案混進本次判定造成錯誤 PASS**
  - 對策：每次截圖或產生證據都用本次新建的目錄，只讀本次產生的檔案。
- **PIT-014 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定**
  - 對策：對照 `po-decisions.md` D01～D12 逐條核對。
- **PIT-015 驗收只看讀回值，漏掉 Rive 換圖其實沒有顯示**
  - 對策：以 Rive CLI 實際截圖確認翻肚姿勢圖層與頭部確實顯示，不只看 RML 數值。
- **PIT-021 Copilot QA 執行中跑效能測試，CPU 被佔用導致 TC-B1-04 超過門檻**
  - 對策：全量測試期間不並行其他重負載；只有 `tests/integration/cat-compositor-perf.test.ts` 超標時照實記錄，不得放寬門檻。
- **PIT-022 QA worktree 中 `.claude/agents/` 被刪**
  - 對策：結束前記錄 `git -C <worktree> status --short`，非預期刪除照實記錄，不得在主工作區執行還原指令。
- **PIT-023 重負載測試案例沒有明定時限，全量執行時逾預設 20 秒**
  - 對策：全量測試逾時項目記錄檔名與耗時，照實記錄，不得改寫成通過。
- **PIT-024 組合姿勢只用「有沒有蓋住脖子口」判定頭部位置**
  - 對策：翻肚截圖確認前爪完整露出、脖子切面無外露、耳朵與尾巴都在畫布內；切回 idle 後整隻貓的水平位置與未進翻肚的對照組相同。

### 執行隔離等級（必填，PO G-6）
- **等級：** `一般 worktree`（只能填 `一般 worktree` 或 `OS 沙盒`，不得留空）
- **依據：** 依 `D:\Dropbox\ai-bridge\shinuan\templates\GUIDE-copilot-qa-runbook.md` §0.5 檢查表逐題作答：Q1（外來／不受信任內容）：否（Repo 內已審查之資產與腳本）；Q2（破壞性檔案系統測試）：否；Q3（結束程序／開網路埠／連實機 adb）：否（本輪不連實機）；Q4（受測對象為守門或清理腳本）：否（本 PR 未改 `scripts/`）。四題皆否 → `一般 worktree`。
- **必須留在沙盒內的測項：** 無（等級為 `OS 沙盒` 時寫「全部自主探索測項」，並逐項列出 Q1～Q4 為「是」所對應的測項；這些測項只能在沙盒內以 `node <.mjs／.js 探針檔>` 執行，不得申請 W6。等級為 `一般 worktree` 時寫「無」）
- **依賴處理：** 安裝依 W3、底線回歸依 W4／W5 在沙盒外完成（runbook §0.5）。
- **QA worktree 路徑：** `D:\Temp\shinuan-qa-pr296`（一律為 `D:\Temp\shinuan-qa-pr296`，即 runbook §0.6 的 `<WT>`）
- **沙盒外執行白名單：** 依 runbook §0.6（W1～W8；`OS 沙盒` 等級不含 W6）。本次 W4 額外指令：`corepack pnpm art:verify`、`corepack pnpm art:registry:check`、`corepack pnpm rive:verify`、`corepack pnpm exec tsx scripts/check-pattern-coverage.ts`；另以 Rive CLI（`%USERPROFILE%\.rive\bin\rive.exe`）對 worktree 內 `assets/rive/shinuan-cat-rml` 截圖，輸出只寫 `D:\Temp\shinuan-qa-pr296-report\rive-shots\`（只能寫「依 §0.6 全部」、縮減哪些項目，或逐條列出本次 W4 需要的 `corepack pnpm <script>`／`corepack pnpm exec tsc -p <tsconfig>`；不得擴充其他類別）
- **PO 在場：** 沙盒外指令須 PO 逐次在確認視窗核准，QA 期間 PO 須在場。PO 拒絕或視窗沒出現時，該指令標 `UNAVAILABLE`，依 runbook §4 決定整體判定。
- **實際環境：** 沙盒常開模式（runbook §0）。派工人須在派發前讀 PO 的 VS Code 使用者設定，確認 `chat.agent.sandbox.enabled` 的實際值，並寫在這裡：2026-12-20 已讀：`chat.agent.sandbox.enabled: "on"`、`chat.defaultModel: "auto"`，SHA-256 `9EABC021B637D298811CD5F7C6DB9608416E054D639637E29CE21675DC49E0A0`（腳本預期值已依 D12 更新）。**本輪依 D12 僅以 `run-two-part-qa.ps1 -PartAOnly` 執行第一部分**，第二部分不派。
- **QA 開工前須複核：** 讀完 `git diff fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79` 後，用 runbook §0.5 檢查表自行作答一次。遇到下列任一情形，**立即停止測試**，在 PR 留一則簡短留言請 PO 裁決，本輪判定標 `INCOMPLETE`：
  - 本欄缺漏；
  - 你的檢查表結果與本欄不一致；
  - 等級為 `OS 沙盒`，但你偵測到沙盒沒有開（runbook §0）。等級為 `一般 worktree` 而沙盒沒開時，不停止，在報告記錄即可。

### 獨立實測步驟
每條指令依 runbook §0／§0.6 決定執行位置：預設在沙盒內，白名單指令才申請在沙盒外執行，並在申請理由寫明白名單編號。
1. 建立 detached `git worktree` 指向 `47c70a951984ec8a3ac16b77d5272384d34d7c79`（W1，路徑為 `D:\Temp\shinuan-qa-pr296`，不得改動主工作區或執行 `git stash`），接著執行 `corepack pnpm install --frozen-lockfile`（W3）。
2. **底線回歸檢核：** 於該 worktree 親自執行全部必要檢核：`corepack pnpm typecheck`、`corepack pnpm test`（W4）、`node scripts/check-shinuan-integrity.mjs`（先沙盒內，失敗才 W5）、`corepack pnpm art:verify`、`corepack pnpm art:registry:check`、`corepack pnpm rive:verify`、`corepack pnpm exec tsx scripts/check-pattern-coverage.ts`（W4）（額外指令只能是 `corepack pnpm <script>` 或 `corepack pnpm exec tsc -p <tsconfig>`，逐條標 W4）。
3. **自主探索與破壞性測試（不可只照 AC 跑）：** 獨立閱讀本次 PR 實際變更 `git diff fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79`（不讀 `dev/`），以獨立 QA 工程師視角思考「SPEC 與派工包 AC 可能遺漏的邊界條件、負向輸入、冷啟動／無快取、執行環境相容性或回歸風險」，**自主設計並於 worktree 內實測至少 2 項額外驗證**（若涉及暫時性破壞測試，驗證完須立即還原並確認 worktree 乾淨）。等級為 `OS 沙盒` 時，所有探索測項只能在沙盒內以 `.mjs`／`.js` 探針執行；等級為 `一般 worktree` 時依 W6。**兩部分 QA 模式（PO 2026-12-09）：** 第二部分不整份讀 diff，改依第二部分派工單（範本 `TEMPLATE-prompt-copilot-qa-partB.md`）的 `QA-PARTB-READ` 區塊讀腳本產生的 `digest\` 摘要與按需單檔 diff，以該區塊為準。
4. **紅線與清冊核對：** 以 `gh pr view 296 --json files,changedFiles,headRefOid`（W7）核對 Head SHA 與變更檔清冊，確認 0 筆涉及禁區與紅線路徑。
5. 測試結束後移除暫存 detached worktree（W1／W8，依 runbook §2）。

### 報告產出與強制上鏈
1. 撰寫完整獨立 QA 報告至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\qa\qa-report-r1.md`（須含：判定 `PASS` / `FAIL` / `INCOMPLETE`、Base/Head SHA、每條指令實際執行結果與輸出摘要（含「執行位置」欄：`沙盒內` 或 `沙盒外（W<編號>，PO 核准）`）、逐項 QA AC 核對表、**`## 自主探索與破壞性測試` 專節（記錄至少 2 項你自主設計的測試項目、動機、實測指令與結果，以及是否發現 AC 以外的新風險）**、`VERIFIED` 狀態標記、若為首次以沙盒常開模式執行則加「沙盒常開模式實測紀錄」一節（runbook §0.6），以及角色分工聲明（照抄「角色分工」區塊的標準字串；有改派時加「角色變更」行））。
2. **【強制全文上鏈】** 必須將完整 `qa-report.md` **全文**直接以 `gh pr comment 296 --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\qa\qa-report-r1.md"` 留言於 PR `#296` 上，**禁止僅貼 3 行簡摘加本機 Dropbox 路徑**。報告用 VS Code 檔案編輯工具寫入；若沙盒擋下 Dropbox 寫入，依 runbook §0 改寫到 `D:\Temp\shinuan-qa-pr296-report\` 再上鏈。
3. 對話視窗僅回報 3 行以內（判定結果／PR 留言連結／Head SHA）。


### 完成訊號格式
報告**最後 4 行**逐字符合：

```text
QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
QA-HEAD: 47c70a951984ec8a3ac16b77d5272384d34d7c79
QA-BLOCKING: <數字>
QA-NONBLOCKING: <數字>
```

（完成訊號任務識別：`QA-TASK: SHINUAN-ART-03-REDRAW R1`）


</details>

<details><summary><code>prompt-copilot-qa-r1-partA.md</code></summary>

## 獨立 QA 派工單（第 1 輪・第一部分：沙盒外底線回歸、資產與 Rive 驗證）— `SHINUAN-ART-03-REDRAW`（PR `#296`／Issue `#260`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境；模型由派工端指定）
- **待測：** Base `fb137888956c002e099f4a75f31e758de40e451e` → 已通過 Code Review `APPROVED` 之最終 Head `47c70a951984ec8a3ac16b77d5272384d34d7c79`
- **隔離與禁區：**
  - **嚴禁讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\`（含預覽圖與交付摘要）。
  - **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄；驗證禁區 0 觸及僅透過下方 `gh pr view`、`git diff --name-only` 與 `check-shinuan-integrity.mjs`。
  - **主工作區保護：** `D:\Joy codes\shinuan` 位於其他分支且有未提交變更，嚴禁對主工作區執行任何寫入、切分支或 `git stash`（下方第 2 條 `worktree add` 除外）。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

（本任務第一部分不需引用規格文件）

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`。輸出**不得**含 `Packages\sandbox.`，含有就代表沙盒仍開著。
3. 確認 `D:\Temp\shinuan-qa-pr296` 不存在、`D:\Temp\shinuan-qa-pr296-report\rive-shots` 不存在（若有殘留請停止回報）。
4. 不符合時立即停止：建立 `D:\Temp\shinuan-qa-pr296-report\PART-A-DONE.txt`，內容依下方格式，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因；在對話中只回覆一行 `BLOCKED：<原因>`。

### 本部分的硬性限制（因為沙盒已關閉，嚴格遵守）

- **只能執行下方「指令清單」逐字列出的指令**，每次一條；不得自行以 `;`、`&&`、管線組合（清單中已明寫之 `Set-Location ...; ...` 屬於允許之逐字組合），也不得自行增加、修改或改寫指令。唯一例外是第 0 步的 `echo $env:LOCALAPPDATA` 與建立 `D:\Temp\shinuan-qa-pr296-report\` 目錄。
- **不得**寫探針、不得執行 `node <.mjs>` 探針、不得做任何自主探索或破壞性測試。
- **不得**修改、刪除或搬移任何檔案，只能寫入 `D:\Temp\shinuan-qa-pr296-report\` 底下的檔案（Rive CLI 截圖指令本身產生的輸出也只寫在該目錄底下）。
- **不得**留 Issue／PR 留言、不得 commit、push 或 merge、不得執行 `git stash`／`reset`／`clean`／`rebase`／`checkout --`。
- 清單中的指令失敗時，照實記錄並繼續下一條，**不要**嘗試修復或改用其他指令。
- **效能測試例外（PIT-021）：** 若第 10 條全量測試中**僅有** `tests/integration/cat-compositor-perf.test.ts`（TC-B1-04）超標，照實記錄於日誌，本部分不自行增加指令。

### 指令清單（依序，串行執行；每條皆已明寫工作目錄）

1. `git -C "D:\Joy codes\shinuan" worktree list`
2. `git -C "D:\Joy codes\shinuan" worktree add --detach D:\Temp\shinuan-qa-pr296 47c70a951984ec8a3ac16b77d5272384d34d7c79`
3. `git -C D:\Temp\shinuan-qa-pr296 rev-parse HEAD`（須等於 `47c70a951984ec8a3ac16b77d5272384d34d7c79`）
4. `git -C D:\Temp\shinuan-qa-pr296 status --short`（須為空）
5. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 --version`（記錄輸出與是否發生下載）
6. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 install --frozen-lockfile`
7. `git -C D:\Temp\shinuan-qa-pr296 diff --quiet HEAD -- pnpm-lock.yaml`（退出碼須為 `0`）
8. 依本派工單 READ-RULES 第 1 點，用檔案讀取工具讀取 `D:\Temp\shinuan-qa-pr296` 內該 PRD 檔案前 3 行，核對標題為 `Master PRD v2.1.33`
9. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 typecheck`
10. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 test`（記錄兩階段各自檔數、測試數、skipped、失敗數與總耗時）
11. `Set-Location D:\Temp\shinuan-qa-pr296; node scripts/check-shinuan-integrity.mjs`
12. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 exec tsx scripts/check-pattern-coverage.ts`
13. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 art:verify`
14. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 art:registry:check`
15. `corepack pnpm --dir D:\Temp\shinuan-qa-pr296 rive:verify`
16. `New-Item -ItemType Directory D:\Temp\shinuan-qa-pr296-report\rive-shots`
17. `& "$env:USERPROFILE\.rive\bin\rive.exe" D:\Temp\shinuan-qa-pr296\assets\rive\shinuan-cat-rml --screenshot=D:\Temp\shinuan-qa-pr296-report\rive-shots\belly_f060.png --data=localMotionIndex=5 --advance=60`
18. `& "$env:USERPROFILE\.rive\bin\rive.exe" D:\Temp\shinuan-qa-pr296\assets\rive\shinuan-cat-rml --screenshot=D:\Temp\shinuan-qa-pr296-report\rive-shots\idle_after_belly_f090.png --data=localMotionIndex=5 --advance=60 --data=localMotionIndex=0 --advance=90`
19. `& "$env:USERPROFILE\.rive\bin\rive.exe" D:\Temp\shinuan-qa-pr296\assets\rive\shinuan-cat-rml --screenshot=D:\Temp\shinuan-qa-pr296-report\rive-shots\idle_control_f090.png --advance=90`
20. `Get-ChildItem D:\Temp\shinuan-qa-pr296-report\rive-shots -File | Select-Object Name,Length`（須有 3 個 PNG）
21. `git -C D:\Temp\shinuan-qa-pr296 status --short`（記錄第 9～19 條後 worktree 是否仍乾淨）
22. `git -C D:\Temp\shinuan-qa-pr296 diff --check fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79`
23. `gh pr view 296 --repo blissjoy/shinuan --json number,state,headRefOid,baseRefOid,changedFiles,files`（核對 `headRefOid` 等於待測 Head）
24. `git -C D:\Temp\shinuan-qa-pr296 diff --name-only fb137888956c002e099f4a75f31e758de40e451e..47c70a951984ec8a3ac16b77d5272384d34d7c79`（完整清冊，驗證禁區與 `docs/PRD/`、`packages/game-core/`、`pnpm-lock.yaml`、`package.json` 0 筆）
25. 用檔案讀取工具（圖片檢視）依序開啟第 17～19 條的 3 張 PNG，只記錄看到的事實：翻肚畫面中頭與身體的相對位置、兩隻前爪是否露出、耳朵與尾巴是否完整在畫布內；切回 idle 與對照組的整體位置是否一致。

**不要**清理 worktree（留待派工端在沙盒外統一清理）。

### 產出

1. 把每條指令的「指令原文／退出碼／輸出摘要／耗時」寫入 `D:\Temp\shinuan-qa-pr296-report\partA-log.md`。開頭另寫：
   - 第 0 步取得的工具名稱與參數清單原文、`LOCALAPPDATA` 輸出；
   - 實際使用的模型（無法得知時寫 `UNAVAILABLE`）。
2. 本部分**不做** PASS／FAIL 判定，只記錄事實。
3. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr296-report\PART-A-DONE.txt`，內容逐字為以下格式，之後不得再執行任何指令：

   ```text
   QA-TASK: SHINUAN-ART-03-REDRAW R1
   QA-HEAD: 47c70a951984ec8a3ac16b77d5272384d34d7c79
   QA-RESULT: <DONE|BLOCKED>
   QA-LOG: <partA-log.md 完整路徑；BLOCKED 時寫 NONE>
   QA-NOTE: <一行說明，例如有幾條指令失敗；無則寫 NONE>
   QA-END
   ```

4. 對話視窗只回覆一行：`PART-A <DONE|BLOCKED>`。


</details>

