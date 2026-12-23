# 派工單固定區塊（唯一來源）

- **建立：** AI Manager（Claude Code），2026-12-08
- **用途：** 所有派工單共用、**不得改寫**的規則文字只放在這裡。範本和每一份派工單都要**逐字**包含這些區塊（含開頭、結尾標記）。
- **為什麼：** 2026-12-08 發現範本寫「Master PRD 僅核對標題」，但實際派工單被改寫成「必讀：Master PRD」，QA 可能整份讀入 132 KB 的 PRD。人工抄寫一定會走樣，所以改成「一處定義、腳本比對」。

## 規則

1. **要改規則，只改這個檔案**，並把區塊版本號加 1（例如 `v1` → `v2`）。接著把所有用到該區塊的範本同步更新，再執行：
   `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs --templates`
   結果必須是 `PASS`。
2. **寫派工單時，從範本複製**，只填 `{{...}}` 欄位，固定區塊一個字都不改。
3. **派工前必須通過檢查：** `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs <派工單路徑>`。`run-codex-review.ps1` 和 `run-two-part-qa.ps1` 會自動執行，不通過就不派工；叫 Claude 開發／修正時（`claude.exe -p`），派工人要自己先執行。Gemini 串接和 PO 直接派工都一樣。

4. **各區塊適用範圍：** `READ-RULES`、`ROLES`、`SIGN` 每份完整派工單都要有（含 Code Review 派工單）。`QA-PARTB-READ` 只用於兩部分 QA 的**第二部分**派工單（範本 `TEMPLATE-prompt-copilot-qa-partB.md`），與 `ROLES`、`SIGN` 一起，不放 `READ-RULES`（PO 2026-12-09：不得因此限制 Reviewer 整份讀 diff）。
5. **`ENV-RERUN`**（PO 2026-12-09 D8）：放在開發、Code Review、QA 主派工單與第二部分派工單範本，緊接在 `SIGN` 區塊之後；檢查腳本不列為必備，但出現時必須逐字一致。
6. **`DECISION-TRACE`**（PO 2026-12-09，PR #180 9 輪審查檢討）：放在開發與 Code Review 範本，緊接在 `ENV-RERUN` 區塊之後。**`REVIEW-COMPLETE`**：只放在 Code Review 範本，位於「輸出格式」一節之前。兩者檢查腳本都不列為必備，但出現時必須逐字一致。

## 區塊

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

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

<!-- FIXED:REVIEW-COMPLETE v1 BEGIN -->
### 一次列完所有問題（PO 2026-12-09，本區塊不得改寫）
1. 本輪看到的 Blocking 與 Non-blocking **一次全部列出**，不得保留到下一輪；同一根因出現在多處時，列出全部位置。
2. 增量審查（`<前一輪 Head>..<本輪 Head>`）時，除了 diff 本身，也要檢查被修改的函式、常數、共用函式的呼叫端，以及受影響的驗收項目；超出 diff 的檢查一樣遵守閱讀範圍規則，先搜尋定位、再分段讀取。
3. 下一輪原則上只針對新的變更提出新問題。若提出的問題在前一輪已審的程式碼中就存在、當時沒有列出，該項要標註「前輪漏列」。
4. 不確定是否構成問題時，列為 Non-blocking 並寫明疑點，不要省略。
<!-- FIXED:REVIEW-COMPLETE v1 END -->
