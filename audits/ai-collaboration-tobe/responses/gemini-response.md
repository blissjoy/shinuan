# 拾暖伴伴 AI 協作改善檢討回覆｜Gemini｜產品總指揮與美術

> **檢討基準：** `origin/ai-collaboration` `db032453207403a3a9990f88295a02f69f1ecfcb`
> **對應檢討單：** `audits/ai-collaboration-tobe/01-gemini.md`（ChatGPT 網頁版 TO-BE 提案，2026-12-20）
> **撰寫角色：** Gemini（Antigravity 主視窗）｜2026-12-21（台北時間）
> **文件性質：** 獨立批判性檢討與改善建議回覆；**本階段未修改任何正式治理規則、角色指令、派工範本、腳本或程式碼**，等待 PO 跨 AI 整合與最終裁定。
> **公開資料合規聲明：** 依檢討單共通約束，前次 `audits/ai-collaboration-templates/gemini/raw/` 的一次性公開授權不延伸為常態授權；本報告引用本機協作檔一律使用邏輯佔位路徑（`<ai-bridge>/shinuan/...`、`<local-temp>/.gemini/...`、`<user-home>/.gemini/...`）或 Repo 相對路徑，不含本機絕對路徑、憑證、API Key、公司機密或 Protected PO Notes（`docs/PO-step-by-step/`）。

---

## 0. 檢討總覽

| 編號 | 改善任務摘要 | 判定 | 核心理由（一句話） | 主要依賴角色 |
| --- | --- | --- | --- | --- |
| 1 | 保留產品總指揮／美術／規格轉譯；工程可行性與拆單交 Claude Manager 核對 | `MODIFY` | 方向正確，但須依任務規模分級（小單不應多加一道 Manager 預審以防反增 Token），並把既有「開工前質疑」升格寫入 `CLAUDE.md`，同時釐清 Gemini 偶爾兼任小工具腳本 Dev 的邊界 | PO、Claude Code、Gemini |
| 2 | 精簡各規則與範本、停用檔移出現役索引、同步 `AGENTS.md` Codex 預設外審 | `MODIFY` | 全域 `GEMINI.md` 本身僅 21 行非主瓶頸，真正肥大的是專案 `GEMINI.md`、`GUIDE-gemini-orchestrator.md` 與派工單內重複固定區塊；且 `FIXED-BLOCKS` 不可盲目改為外部路徑引用（Codex/Copilot 沙盒讀不到），應改為「壓縮條文＋按需條件注入」 | PO、Gemini、Claude Code、Codex、Copilot |
| 3 | 精簡需求派工欄位、先檢查引用路徑與規格一致性、Manager 質疑未解不得派 DEV | `MODIFY` | 現行 `check-dispatch-consistency.mjs` **並不檢查**檔案存在性與行號有效性，須先擴充腳本才能防範 PR #286 重演；精簡清單漏掉 `PITFALLS` 條號與完成訊號／`## 待 PO 裁定`；質疑應區分 Blocking 與非阻擋確認 | PO、Gemini、Claude Code |
| 4 | 不預先生成未觸發的 QA Part B；修正輪精簡；避免複製完整交付摘要到多處 | `MODIFY` | 現行 `run-two-part-qa.ps1` 與 `check-dispatch-consistency.mjs --two-part` 硬性要求三份派工單同時存在，須同步改腳本；修正輪仍須附報告連結以守防污染紅線；交付摘要應確立「PR 留言為單一完整來源、Dropbox 僅鏡像或指標」以避免 LLM 重寫兩次 | PO、Claude Code、Copilot、Gemini |
| 5 | 美術保留原圖／風格／視覺規格；遮罩／關節／合成由工程工具驗證並交付實際合成效果 | `MODIFY` | 核心原則正確，但「交付可觀看的實際合成效果」未切分 Gemini 與工程端責任邊界，且漏掉 `license` 授權狀態核對（目前 0 筆 AI 圖為 `license=verified`）；應改為二階段驗收 | PO、Gemini、Claude Code（工程管線） |
| 6 | 小型掃描優先腳本；有獨立價值才派 `self` 子代理；避免主視窗載大圖長文；換帳號用精簡狀態檔 | `MODIFY` | 前三句高度認同，並須下修舊規則「例行 PR 查核預設派 `flash` 子代理」（因 `self` 子代理每次重載 ~7,871 估算 tokens）；**但「換帳號使用精簡狀態檔」屬事實誤判**——同視窗待機換帳號不失上下文，精簡狀態檔應針對「開新視窗／跨天／主動切窗止血」 | PO、Gemini |

> **量測口徑聲明：** 本報告引用之字元數、行數、檔案數、PR 留言為**實測值**；標註「估算 tokens」者均依 `ceil(CJK/1.5 + other/4)` 公式推算，**非模型 API 實測用量**；Antigravity（Gemini）單對話實際 API token 消耗與雲端快取命中率為 `UNKNOWN`；本報告不預設任何節省百分比。

---

## 1. 逐項獨立批判檢討

### 改善任務 1：角色分工與工程可行性核對

- **判定：** `MODIFY`
- **原規則路徑與條文：**
  - `AGENTS.md` §7（三模型分工表：Gemini 負責規格拆解／規劃協調；Claude Code 負責核心 Developer）
  - `GEMINI.md` §2（專案規劃與協調顧問）、§8A 第 7 項（要求 Claude 動手前對派工包與 Design 提出批判性質疑，有疑義立即中斷寫 `blocked-questions.md`）
  - `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md` §0 第 1 點（「Gemini 不寫程式、不審查、不做 QA」）
  - `<ai-bridge>/shinuan/templates/TEMPLATE-prompt-claude-dev.md` 紅線 #4（開工前質疑；但 `CLAUDE.md` 尚未收錄此條）
- **實際案例：**
  1. **PR #286（`#273` `SHINUAN-ART-DEV4`，已合併）：** Gemini 直接兼任腳本開發並自行撰寫 R2 Code Review 派工單。Codex R1 因 `isReferencedForRelease` 漏檢非 `formal` 但有 `runtimeRef` 的資產判 `CHANGES REQUESTED`；Codex R2 又揭露派工單驗收條件（「驗證 `formal` 且無 `runtimeRef` 不觸發發布閘門」）與 `docs/architecture/ART-ASSET-LIFECYCLE.md:100` 及實作矛盾，且派工單引用的 `tasks/SHINUAN-ART-DEV4/task-package.md` 根本不存在，導致 3 輪審查才 `APPROVED`。
  2. **歷史 `blocked-questions*`（實測 42 份）：** 多數發生在開工後，主因包含規格未先核對實際程式碼現況、框架限制或既有檔案結構。
- **原因（獨立批判分析）：**
  - **同意部分：** Gemini 不得憑記憶假定程式框架、檔案存在或素材可用，這是正確且必要的紅線。
  - **反證與需修正處：**
    1. **「全部任務先交 Claude Manager 核對工程可行性與拆單」會對小單造成反效果：** 若連 30 行內的單檔修 bug（如 `SHINUAN-TEST-288` `+27/-17` 行）或純文件任務都要多加一輪「Claude Manager 工程可行性預審」，會額外觸發一次 Claude Manager 冷啟動與檔案讀取，反而**增加 Token 消耗與 PO 等待時間**。
    2. **既有同等機制未整合：** 現行已有「Claude 動手前先批判質疑、有疑義立即停工寫 `blocked-questions.md`」，但只寫在 `TEMPLATE-prompt-claude-dev.md` 與 `GEMINI.md` §8A，並未成為 `CLAUDE.md` 的唯一來源；應直接強化與升格既有制度，而非另立一道所有人必走的平行審核關卡。
    3. **未處理「小工具腳本 Dev 例外」：** PR #286 顯示實務上曾由 Gemini 寫 `scripts/art-pipeline/` 工具腳本。若未明文禁止或規定例外條件，未來仍可能再度角色越界。
- **預計修改檔案與具體 before/after：**
  1. `GEMINI.md` §2 與 `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md` §0：
     - **Before：** 僅概括寫「負責撰寫 SPEC／Design、拆解任務」「Gemini 不寫程式、不審查、不做 QA」，未區分任務規模與「派工前實查檔案」責任。
     - **After：** 明定分級：
       - **小型明確單**（單一模組、異動預期 ≤ 5 檔、無架構變更）：Gemini 派工前以唯讀指令驗證所有引用檔案與符號存在後直接發派工單，由 Claude Manager 依 `CLAUDE.md` 開工前做 1 次快速質疑檢核，無疑義即直接派 `developer`。
       - **跨模組／架構性／美術與工程整合大單**：Design 定稿前必須安排一次 Claude Manager 唯讀工程可行性與拆單核對（不開分支、不寫程式），核對通過再定稿開工單。
       - **禁止越界寫程式：** 含 `scripts/` 工具腳本在內一律交 Claude Dev；除非 PO 逐案於 `po-decisions.md` 書面授權例外，且例外時派工單與自檢標準不得降級。
  2. `CLAUDE.md` §4（依賴 Claude 側同步修改）：
     - **Before：** 開工前批判質疑未收錄於 `CLAUDE.md`，僅靠開發派工範本注入。
     - **After：** 將「接單後、派 `developer` 前必做 3 點快速核對（引用路徑存在性、AC 與規格一致性、既有程式衝突）」寫入 `CLAUDE.md` 作為唯一來源，並從各範本移除重複長文。
- **風險：**
  - 若「小單 vs 大單」界線模糊，可能導致應預審的大單被當成小單直接開工；應以客觀門檻（涉及 ≥ 2 個 package／新依賴／變更公開介面或資產管線）判定。
- **驗證方法：**
  - 於三案試行中，記錄「跨模組功能案」在 Design 階段預審攔截的問題數，以及「小型工程修正案」是否做到 0 次因路徑／框架誤判觸發 `blocked-questions.md`。
- **依賴角色：** PO（核可分級與禁寫腳本邊界）、Claude Code（同步更新 `CLAUDE.md` 並執行預審）、Gemini（落實派工前唯讀驗證）。

---

### 改善任務 2：精簡規則檔與範本、移出停用檔、同步 `AGENTS.md`

- **判定：** `MODIFY`
- **原規則路徑與條文：**
  - `<user-home>/.gemini/GEMINI.md`（指標檔，6 行、252 字元、~108 估算 tokens）
  - `<local-temp>/.gemini/GEMINI.md`（全域主檔，21 行、1,126 字元、~447 估算 tokens）
  - `AGENTS.md`（124 行、6,383 字元、~2,604 估算 tokens；§7 仍列 ChatGPT 為預設 Code Reviewer）
  - `GEMINI.md`（147 行、13,137 字元、~5,159 估算 tokens；與 `AGENTS.md`、`00-START-HERE.md`、`GUIDE-gemini-orchestrator.md` 大量重複）
  - `<ai-bridge>/shinuan/00-START-HERE.md`（69 行、5,998 字元、~2,258 估算 tokens）
  - `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md`（264 行、16,763 字元、~6,503 估算 tokens）
  - `<ai-bridge>/shinuan/templates/FIXED-BLOCKS.md`（77 行、5,419 字元、~2,376 估算 tokens；內含 7 個區塊）
  - `<ai-bridge>/shinuan/templates/TEMPLATE-pr-chatgpt-dispatch.md`（已標註停用，仍留在 `templates/` 根目錄）
  - `<ai-bridge>/shinuan/templates/GUIDE-auto-dispatch-copilot-qa.md`（歷史檔，仍列在 `00-START-HERE.md` 現役手冊表）
- **實際案例：**
  - `audits/ai-collaboration-templates/gemini/REPORT.md` 實測與估算顯示：
    - 每次 Antigravity 開新視窗與每次派 `self` 子代理，自動載入 `AGENTS.md` + `GEMINI.md` + 指標檔合計 **19,772 字元（~7,871 估算 tokens）**；若再依開工必讀載入全域檔、`00-START-HERE.md`、`GUIDE-gemini-orchestrator.md`，合計 **43,659 字元（~17,079 估算 tokens）**。
    - 五份現役範本中，`FIXED-BLOCKS` 占總字元 **32.5%–59.3%**（其中 `TEMPLATE-prompt-code-review.md` 達 59.3%）。
    - `AGENTS.md` §7、`CLAUDE.md` §4–§5 與 `GEMINI.md` §2/§6 仍殘留「ChatGPT 預設外審」「附 ChatGPT 外部 Code Review 派工單」等過期字樣，與 `00-START-HERE.md` / `FIXED-BLOCKS.md` ROLES v2（Codex CLI）矛盾。
- **原因（獨立批判分析）：**
  1. **全域 `GEMINI.md`（21 行）並非主要膨脹源：** `<local-temp>/.gemini/GEMINI.md` 僅含 3 條規則（C 槽禁寫、模型分流、mock data 用語），且第 2 條「模型分流」反而是被專案 `GEMINI.md` §6.5 / §8D 重複抄寫。精簡應砍掉專案 `GEMINI.md` 的重複段，而非亂動原本就精簡的全域檔。
  2. **關鍵安全反證——`FIXED-BLOCKS` 不能盲目改成「僅寫連結、不內嵌」：**
     - `FIXED-BLOCKS.md` L5 明確記錄歷史事故（2026-12-08 人工改寫派工單導致 QA 讀入整份 132 KB Master PRD）。
     - 更關鍵的是：**Codex CLI 跑在唯讀沙盒、Copilot QA Part B 跑在沙盒內**，若把 `FIXED-BLOCKS` 從派工單內文拿掉、改成「請自讀 `FIXED-BLOCKS.md`」，沙盒內的審查者或 QA **可能無法存取或不會主動開啟該檔案**，會直接破壞 `READ-RULES`、`SIGN` 與 `ROLES` 防線。
     - **正確精簡法是「雙管齊下」：** ① 保留內嵌，但將每個固定區塊的歷史註解、重複舉例與長句改寫為精簡祈使條列（刪除「起因：PR #180」「PO 2026-12-08 裁定」等背景敘述，歷史移至 `HISTORY.md`）；② **條件注入**——`ENV-RERUN` 只在「涉及實機／畫面截圖驗收」時注入、`DECISION-TRACE` 只在「任務存在 `po-decisions.md` D 項」時注入，避免每張純後端小單無條件背負無關區塊。
  3. **不可把 `GEMINI.md` 內容搬進 `AGENTS.md` 假精簡：** Antigravity 會同時自動載入 `AGENTS.md` 與工作區 `GEMINI.md`，兩者互搬只會零淨減；必須把「按需流程與長檢核表」移出自動載入區，改由腳本檢查或按需手冊承接。
- **預計修改檔案與具體 before/after：**
  1. `GEMINI.md`（目標：從 147 行收斂至 ~55–65 行「純索引＋Gemini 專屬紅線」）：
     - **Before：** §4 重複 `AGENTS.md` §1.1/§2/§3 三大紅線全文；§5/§6 重複 `00-START-HERE.md` 與 `GUIDE-gemini-orchestrator.md` 的派工與審查長文；§8 再把 §5/§6 用 25 項 checklist 重抄一次（同一規則在單一檔內重複 2–3 次）。
     - **After：** 刪除 §4 全文（改為 1 行引用 `AGENTS.md` §1–§3）；刪除 §5/§6 內與 `00-START-HERE.md`／`GUIDE-*` 重複的步驟敘述（改為表格指標）；刪除 §8 整節（凡屬機器可檢項交給 `check-dispatch-consistency.mjs`，人工核對項收進對應手冊）；只保留「Gemini 專屬角色邊界、語言與『建議 PO 下一句』格式、生圖免讀原圖、暫存路徑紅線」。
  2. `<ai-bridge>/shinuan/templates/FIXED-BLOCKS.md`（升版並瘦身）：
     - **Before：** 7 個區塊共 4,164 字元，包含大量日期、歷史起因、範例重複與跨角色敘述（例如 `DECISION-TRACE` 與 `ENV-RERUN` 同時把開發／審查／QA 三角色的說明塞在同一區塊，導致三方都要讀別人的指示）。
     - **After：** ① 移除區塊內所有歷史日期與起因說明（改放 `HISTORY.md`）；② `ENV-RERUN`、`DECISION-TRACE` 改為條件注入（非必填，由組裝腳本依任務類型決定是否插入）；③ 拆分或精簡角色無關敘述（例如給 Codex 的 `REVIEW-COMPLETE` 只保留 4 條核心規則）。
  3. `<ai-bridge>/shinuan/00-START-HERE.md` 與 `templates/` 目錄：
     - **Before：** `TEMPLATE-pr-chatgpt-dispatch.md`、`GUIDE-auto-dispatch-copilot-qa.md` 混在 `templates/` 根目錄且列於現役表。
     - **After：** 建立 `templates/archive/`，將停用範本與歷史手冊移入；`00-START-HERE.md` 現役表格只列現行有效文件，文末留 1 行指向 `templates/archive/` 與 `templates/HISTORY.md`。
  4. `AGENTS.md` §7（待 PO 核可後經正式文件 PR 修改）：
     - **Before：** 「程式碼 PR 外部獨立 Code Reviewer｜ChatGPT（由開發端於 PR 內文或首則留言附派工單送審）」。
     - **After：** 「程式碼 PR 外部獨立 Code Reviewer｜Codex CLI（額度用盡且急時經 PO 裁定改為 ChatGPT 網頁版；詳見 `FIXED-BLOCKS.md` ROLES）」。
- **風險：**
  - 若未先驗證各 Agent 實際載入路徑就刪減紅線，可能出現規則真空（例如 Copilot 或 Codex 遺漏 `SIGN` 格式）。
  - 精簡 `FIXED-BLOCKS.md` 涉及升版與同步所有現役範本，須確保 `check-dispatch-consistency.mjs --templates` 全綠。
- **驗證方法：**
  1. 修改前先做一次「載入驗證矩陣實測」（分別確認 Antigravity 主視窗／`self` 子代理、Claude Manager／`developer`、Codex CLI、Copilot QA Part A/B 各自實際能讀到哪些規則檔）。
  2. 修改後執行 `node <ai-bridge>/shinuan/scripts/check-dispatch-consistency.mjs --templates` 須 `PASS`。
  3. 重新量測精簡前後字元數與行數（對照基準 `REPORT.md` 實測值）。
- **依賴角色：** PO（核可 `AGENTS.md` 修改與 `FIXED-BLOCKS` 升版）、Gemini（瘦身 `GEMINI.md` 與 `00-START-HERE.md`）、Claude Code（同步更新 `CLAUDE.md` 與 `check-dispatch-consistency.mjs`）、Codex／Copilot（驗證沙盒內對精簡後派工單的遵循度）。

---

### 改善任務 3：精簡需求派工、路徑／規格一致性檢查、Manager 質疑門檻

- **判定：** `MODIFY`
- **原規則路徑與條文：**
  - `<ai-bridge>/shinuan/templates/TEMPLATE-prompt-claude-dev.md`
  - `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md` §0.2（派工單從範本產生、規格定位表填寫與 `check-dispatch-consistency.mjs` 檢查）
  - `<ai-bridge>/shinuan/00-START-HERE.md` 規則 13（`PITFALLS.md` 相關踩雷）、規則 15（`## 待 PO 裁定` 固定節）
  - `<ai-bridge>/shinuan/scripts/check-dispatch-consistency.mjs`（L66–L87 `checkSpecTable`、L123–L126 `checkPlaceholders`）
- **實際案例：**
  1. **PR #286 R2（已查證）：** 派工單引用不存在的 `tasks/SHINUAN-ART-DEV4/task-package.md`，且 AC 與 `docs/architecture/ART-ASSET-LIFECYCLE.md:100` 矛盾。**即使跑了現行 `check-dispatch-consistency.mjs`，這兩個錯誤都會漏網！**
  2. **查核 `check-dispatch-consistency.mjs`（198 行）實測：** 目前 `checkSpecTable` 只用正則確認表頭有 SHA、資料列有 `L\d+`，**完全不驗證檔案是否存在、行號是否超出該 SHA 檔案行數、或章節標題是否吻合**；亦無任何函式驗證派工單內文提及的任務檔（`task-package.md`、`po-decisions.md` 等）存在於磁碟。
- **原因（獨立批判分析）：**
  1. **「沿用 `check-dispatch-consistency` 腳本」不足以達成「先檢查引用路徑與規格一致性」：** 必須擴充該腳本（不新增平行腳本），才能從源頭機械擋下不存在的路徑與過期行號。
  2. **需求派工精簡清單遺漏兩項既有防錯欄位：**
     - **相關踩雷索引（`PITFALLS` 條號）**：現行規則 13 的核心價值是避免重複踩同一坑（如 PIT-014）。若整個刪掉，會增加返工；但應精簡為「只列 `PIT-xxx` 條號＋單行禁令，無則寫『無』」，不複製長文。
     - **交付介面契約（分支／交付摘要位置／`## 待 PO 裁定` 固定節／完成訊號檔路徑）**：否則 `GUIDE-gemini-orchestrator.md` §3.1 與規則 15 的自動串接會斷鏈。
  3. **「Manager 提出質疑後，未解決不得派 DEV」須區分等級：**
     - 屬**規格矛盾、數值疑義、缺檔、跨模組衝突**（Blocking）者，確實硬性停工，未經回覆或 PO 裁定不得派 DEV。
     - 屬**低風險實作細節確認**（不涉及 Master PRD 保護紅線與 AC 變動）者，由 Gemini 於 `blocked-questions.md` 逐項書面回覆即可解鎖，避免非必要升級打擾 PO。
- **預計修改檔案與具體 before/after：**
  1. `<ai-bridge>/shinuan/scripts/check-dispatch-consistency.mjs`（擴充既有腳本，不另立新工具）：
     - **Before：** `checkSpecTable` 只檢查文字格式（SHA 正則 + `L\d+` 正則）；不檢查引用檔案存在性。
     - **After：** 新增兩項確定性檢查（需傳入 `--repo <Repo 路徑>`，預設指向工作區）：
       - `checkReferencedFilesExist`：掃描派工單內明確宣告的任務路徑（`task-package.md`、`po-decisions.md`、`prev-probes` 等）是否存在；不存在即 `FAIL`。
       - `checkSpecTableAgainstSha`：對規格定位表每一列以 `git show <SHA>:<path>` 驗證檔案存在、行號區間未超出總行數，且區間內確實包含所列章節標題（不符即 `FAIL`）。
  2. `<ai-bridge>/shinuan/templates/TEMPLATE-prompt-claude-dev.md`：
     - **Before：** 冗長段落重複解釋 `CLAUDE.md` 與 `AGENTS.md` 已有規範。
     - **After：** 精簡為 11 個結構化欄位：Task ID、目標、規格版本／定位表、AC、範圍與禁區、PO 裁定索引、依賴、產品展示要求、本任務特有風險、相關踩雷（條號＋1 行警語）、交付介面契約（分支／`## 待 PO 裁定`／完成訊號）；固定區塊採精簡版。
- **風險：**
  - `checkSpecTableAgainstSha` 需要本機 Repo 已 `fetch` 該 SHA；若在未 `fetch` 或離線環境執行會報錯，需於錯誤訊息明示「請先 `git fetch`」。
  - 語意層面的「AC 與規格矛盾」（如 PR #286 R2 的 `formal` 無 `runtimeRef` 邏輯衝突）無法完全靠腳本偵測，仍須依賴派工前人工複核＋Claude Manager 開工前質疑雙保險。
- **驗證方法：**
  - 用歷史問題派工單（模擬 PR #286 R2 引用不存在的 `task-package.md` 與錯誤行號）餵給擴充後的 `check-dispatch-consistency.mjs`，驗證必須回傳結束碼 `1`（`FAIL`）；再用正確派工單驗證回傳 `0`（`PASS`）。
- **依賴角色：** PO（核可精簡欄位清單）、Claude Code（擴充 `check-dispatch-consistency.mjs` 並配合開工前質疑分級）、Gemini（撰寫精簡派工單並逐項回覆質疑）。

---

### 改善任務 4：延後生成 QA Part B、精簡修正輪、避免多處複製完整交付摘要

- **判定：** `MODIFY`
- **原規則路徑與條文：**
  - `<ai-bridge>/shinuan/scripts/run-two-part-qa.ps1`（L24、L34、L37、L52：啟動前強制檢查 `$Main`、`$PartA`、`$PartB` 皆存在且通過 `--two-part`）
  - `<ai-bridge>/shinuan/scripts/check-dispatch-consistency.mjs`（L161–L175：`--two-part` 強制三檔同時傳入）
  - `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md` §3.1（修正派工單規定）、§0 第 5 點（交付摘要全文上鏈）
  - `GEMINI.md` §6.2（要求 Claude 寫 `dev/delivery-summary.md` 並同時全文 `gh pr comment` 貼到 PR）
- **實際案例：**
  - `audits/ai-collaboration-templates/gemini/REPORT.md` 實測：`SHINUAN-TEST-288`（僅改 5 檔、`+27/-17` 行）交接文字合計 **75,297 字元（~28,214 估算 tokens）**；`SHINUAN-TEST-289`（改 7 檔、`+35/-12` 行）交接文字合計 **109,004 字元（~39,022 估算 tokens）**。其中包含多輪重複的完整派工單、預先產生的 QA 檔案，以及交付摘要同時存在於 Dropbox 檔案、PR 內文與 PR 留言的重複寫入。
  - `run-two-part-qa.ps1` L34 雖已有 `-PartAOnly` 參數（PO 2026-12-13 授權），但 L37 與 L52 仍硬性檢查 `$PartB` 存在，導致就算只跑 Part A，Gemini 仍被迫先寫好 Part B。
- **原因（獨立批判分析，拆成三子項）：**
  1. **不預先生成未觸發的 QA Part B：** 方向正確，但**若不先改腳本，規則根本無法執行**。此外，若某任務原本預期「Part A → Part B 無人值守一條龍連續跑完」，改成每輪都要等 Part A 結束再喚醒 Gemini 手寫 Part B，會多一次 Gemini 回合成本。**最佳解法：** 修改 `run-two-part-qa.ps1` 與 `check-dispatch-consistency.mjs`——① `-PartAOnly` 時不要求 `-PartB`；② 一般一條龍模式由腳本在 Part A `PART-A-DONE` 通過並產生 `digest\` 後，**由確定性腳本自動套範本組裝 Part B（0 LLM Token）並自檢**，Part A 失敗則完全不生成 Part B！
  2. **修正輪只列變更、Blocking ID、SHA、必要測試：** 方向正確，但須保留兩條底線——① 必須附「審查／QA 報告的檔案路徑與 PR 留言連結」（守住防污染，不得由 Gemini 自行摘要轉述）；② 必須保留精簡版 `READ-RULES`（僅列本輪變更檔對應規格定位）與 `FIX-DONE.txt` 訊號格式。
  3. **避免複製完整交付摘要到多處：** 現行雙寫（Dropbox `dev/delivery-summary.md` ＋ PR 留言全文）確實造成重複，但**不能為了省重複而取消 GitHub PR 全文留存**（違反 PO 2026-12-03「GitHub 本身對未來開發者與外部審查者具完整可追溯性」裁定，且 Codex/ChatGPT 無法依賴 Dropbox）。**正確解法：** 由 Claude 只寫 1 份完整交付摘要（直接寫暫存檔並以 `gh pr comment --body-file` 貼成 PR 留言，PR 內文僅放 5 行導覽＋留言連結），再由腳本或單行 `Copy-Item` 機械同步一份到 Dropbox `tasks/<Task ID>/dev/` 備查——**LLM 只生成 1 次，0 重複生成成本，同時保留 GitHub 獨立可追溯性與本機留存**。
- **預計修改檔案與具體 before/after：**
  1. `<ai-bridge>/shinuan/scripts/run-two-part-qa.ps1` 與 `check-dispatch-consistency.mjs`：
     - **Before：** 啟動前強制檢查 `$Main` + `$PartA` + `$PartB` 三檔並跑 `--two-part`。
     - **After：** 拆分為 `--part-a`（只檢 Main + PartA）與 `--part-b`（Part A 通過後才由腳本機械組裝 Part B 並檢查三者 Head／輪次一致）；`-PartAOnly` 模式完全不要求 `-PartB`。
  2. `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md` §3.1：
     - **Before：** 修正派工單未明示精簡欄位，實務上常整份複製前輪派工單再改幾行。
     - **After：** 新增輕量修正格式（固定僅含：Task ID／PR／輪次／Head SHA、變更目標與 Blocking/Non-blocking ID 清單、審查或 QA 報告路徑與 PR 留言連結、必要測試指令、本輪受影響規格定位、`FIX-DONE.txt` 輸出契約）。
  3. `<ai-bridge>/shinuan/templates/TEMPLATE-prompt-claude-dev.md` 與 `GEMINI.md` §6.2：
     - **Before：** 要求寫 `delivery-summary.md`、貼 PR 內文、再貼 PR 留言，多輪修正時常整份重貼。
     - **After：** 明確單一寫入流：首次開發產 1 份完整交付摘要貼 PR 留言（PR 內文只留精簡導覽），並由指令直接複製同檔至 `dev/delivery-summary.md`；**修正輪只追加增量節**（變更摘要、修掉的 Blocking ID、新 SHA、實測結果、更新後的 D 對照表與 `## 待 PO 裁定`），不再整份重寫前輪內容。
- **風險：**
  - 若修正輪精簡過度而省略了「審查報告連結」，Claude 可能只看 Gemini 轉述而誤解 Blocking 根因。
  - 若改由腳本機械組裝 Part B，需確保「規格定位表」能從 Main 派工單自動繼承，不遺漏任何 AC。
- **驗證方法：**
  - 模擬 Part A `FAIL` 情境執行新版 `run-two-part-qa.ps1`，驗證 0 份 Part B 被生成、且腳本安全還原設定；再跑完整修正輪，量測修正派工單與增量交付摘要字元數是否顯著下降且無資訊漏失。
- **依賴角色：** PO（裁定交付摘要單一來源與修正輪增量規則）、Claude Code（修改 `run-two-part-qa.ps1`、`check-dispatch-consistency.mjs` 與交付摘要寫法）、Copilot（驗證新版 Part B 檢核流程）、Gemini（採用精簡修正派工單）。

---

### 改善任務 5：美術視覺規格與工程驗證分離、實際合成效果驗收

- **判定：** `MODIFY`
- **原規則路徑與條文：**
  - `GEMINI.md` §6.5、§8D（生圖免讀原圖、整批以 `preview-batch-XX.png` 總檢）
  - `docs/architecture/ART-ASSET-LIFECYCLE.md`（資產生命週期、正式發布閘門、`productionEligible`）
  - `assets/registry/` 與 `scripts/art-pipeline/`（資產登錄冊與驗證管線）
- **實際案例：**
  - `audits/ai-collaboration-asis/ASIS-01-gemini.md` 實測盤點（`origin/master`）：登錄冊共 **286 筆資產**（272 張正式 PNG），但 **0 筆 AI 美術資產**達到 `production` 或 `license=verified`（僅字型 `jf-openhuninn` 為 `verified`）；多數 PNG 實際由 PO 透過 `gemini-web` 手動生成（190 張）而非 Antigravity `image-generator`（82 張）。
  - 過去多次出現「原圖目測漂亮，但進合成後發生遮罩毛邊、關節錨點偏移、尺寸不符或綠幕殘留」的返工。
- **原因（獨立批判分析）：**
  1. **高度認同核心原則：** 「原圖漂亮 ≠ 動畫驗收」「精準遮罩、關節對齊、合成可用性由工程工具驗證」「維持 Rive/Compositor 與 Windows 優先」完全命中過去美術返工的痛點。
  2. **兩個必須修正的盲點：**
     - **責任邊界未切分：** 條文寫「交付素材清冊、尺寸、版本、參考原型及可觀看的實際合成效果」——Gemini 依規則不寫程式碼也不建置 App／Compositor，「可觀看的實際合成效果（Rive／Compositor 渲染預覽）」必須由工程管線／Claude 產出，再由 Gemini＋PO 共同檢視驗收，不可把工程建置與渲染產出混成 Gemini 單獨交付物。
     - **遺漏 `license` 授權稽核欄位：** 既然 `ART-ASSET-LIFECYCLE.md` 與 PR #286 已實作正式發布閘門，若素材清冊只列「尺寸、版本、參考原型」卻不列「生成工具／來源與 `license` 狀態」，仍會在進入發布閘門時整批被擋。
- **預計修改檔案與具體 before/after：**
  1. `GEMINI.md`（或對應美術管線規格檔，待 PO 確認唯一權威位置，如 `docs/architecture/ART-ASSET-LIFECYCLE.md` 或 `docs/specs/` 對應美術規格）：
     - **Before：** 僅規定生圖快檢與 `preview-batch-XX.png` 總覽圖，未明文化「視覺初審 vs 工程合成驗收」二階段閘門，也未強制清冊帶 `license` 欄位。
     - **After：** 明定**二階段美術驗收**：
       - **階段 1（Gemini 交付與初審）：** 視覺風格規格、原圖批次總覽圖（`preview-batch-XX.png`）、基礎素材清冊（資產 ID、尺寸、版本、參考原型、生成來源、`license` 狀態）。
       - **階段 2（工程工具驗證與實機／Windows 合成預覽，由工程腳本／Claude 產出，Gemini＋PO 驗收）：** 自動驗證遮罩純度／透明邊緣／尺寸規格／關節錨點對齊，並產出可觀看的 Windows Rive／Compositor 實際合成預覽（MP4／GIF 或互動畫面截圖序列）。未通過階段 2 一律標記為「視覺草稿」，不得標示動畫驗收通過或 `productionEligible=true`。
- **風險：**
  - 若工程端尚未備齊「遮罩／關節自動檢查腳本」或「Windows 合成預覽一鍵輸出工具」，階段 2 會退回人工操作而卡關；三案試行中的「美術動畫案」應優先確認該工具是否已就緒。
- **驗證方法：**
  - 於三案試行的「美術動畫案」實際跑一次二階段驗收：確認清冊含所有必備欄位（含 `license`）、工程腳本自動抓出至少 1 類刻意注入的尺寸／遮罩瑕疵，且最終驗收依據為 Windows 實際合成預覽而非單張靜態原圖。
- **依賴角色：** PO（確認美術規格唯一權威檔與 `license` 稽核流程）、Gemini（階段 1 視覺規格與清冊、階段 2 視覺驗收）、Claude Code（維護 `scripts/art-pipeline/` 驗證腳本與 Windows Rive／Compositor 預覽輸出）。

---

### 改善任務 6：低成本查詢、精準派遣 `self` 子代理、避讀大檔、換帳號狀態檔勘誤

- **判定：** `MODIFY`
- **原規則路徑與條文：**
  - `<local-temp>/.gemini/GEMINI.md` §2（省額度子代理模型分流規則：寫「例行 PR／Issue 查核＋套範本產派工檔預設派 `flash` 子代理」）
  - `GEMINI.md` §6.5、§8D（重複上述分流規則，並含「生圖免讀原圖」）
  - `audits/ai-collaboration-asis/ASIS-01-gemini.md` 與 `audits/ai-collaboration-templates/gemini/REPORT.md`（commit `0d12684` 帳號切換勘誤）
- **實際案例：**
  1. **`self` 子代理重載成本實測／估算：** 依 `REPORT.md`，每次啟動 `self` 子代理會自動重載 `user_rules`（`AGENTS.md` + `GEMINI.md` + 指標檔 = **19,772 字元、~7,871 估算 tokens**）。若只為查詢 1 個 PR 狀態或套 1 份範本就派 `self` 子代理，光是啟動開銷就遠高於主視窗執行一行 `gh pr view ... --jq`（輸出往往 < 500 字元）。
  2. **2026-12-21 同視窗換帳號實測（已勘誤於 commit `0d12684`）：** 在同一 Antigravity 對話視窗、待機狀態下切換 Gemini 帳號，**本地對話上下文完整保留，不會冷啟動重讀規則**（但長歷史仍會計入新帳號的上下文計費，且首回合可能未命中雲端快取）；只有**開新視窗**、**跨電腦**或**主動切窗止血**才會遺失上下文。
- **原因（獨立批判分析）：**
  1. **前三句高度認同，且需同步修訂現行舊規則：** 目前全域 `GEMINI.md` §2 與專案 `GEMINI.md` §6.5 的「例行 PR 查核預設派 `flash` 子代理」在輕量單次查詢場景其實**更耗額度**，應改為量化門檻（見下方 before/after）。
  2. **最後一句「換帳號使用精簡狀態檔」有事實前提偏差（重大修正）：**
     - ChatGPT 誤把「換帳號」當成「必定失去上下文」，但實測同視窗換帳號不會失去上下文。
     - 真正需要「精簡狀態檔」的場景不是「每次同視窗換帳號」，而是：**① 單一任務結束／跨天重開新視窗接續；② 對話已累積極長歷史、為了避免換帳號後繼續每回合重送龐大歷史而「主動開新視窗止血」；③ 跨電腦切換**。
     - 若每次同視窗換帳號都強制讀寫狀態檔，反而多做無用 I/O；應改寫為「**開新視窗／跨日／長對話切窗時使用精簡狀態檔（`HANDOFF-STATE.md`，≤ 30 行）**」。
  3. **既有「生圖免讀原圖」已存在，直接沿用：** `GEMINI.md` §6.5 已有單張原圖免讀、改看 `preview-batch-XX.png` 規定，直接沿用，另補上「不整份讀取 `.log` / `claude-stream.jsonl`，只讀訊號檔（`DEV-DONE.txt` / `FIX-DONE.txt` / `QA-DONE.txt`）與最後 20 行」。
- **預計修改檔案與具體 before/after：**
  1. `<local-temp>/.gemini/GEMINI.md` §2（唯一權威來源；專案 `GEMINI.md` 刪除重複段）：
     - **Before：** 「例行 PR／Issue 查核＋套範本產派工／交接檔預設主動派遣 `flash` 子代理（`self`）執行」。
     - **After：** 改為明確門檻：
       - **直接主視窗＋單次腳本查詢（不派子代理）：** 單一 PR/Issue 狀態、結尾 4 行訊號、讀取 < 3 個小檔、或以腳本組裝派工單。
       - **派遣 `flash` / `flash_lite` 子代理：** 需掃描 ≥ 5 個檔案、解析 > 300 行長留言／大日誌、或需要上下文隔離避免汙染主視窗。
       - **維持 `inherit` 子代理：** 核心規格決策或純文件 PR 第一段獨立內審（需全新 `conversationId` 隔離）。
       - **大檔與圖檔紀律：** 沿用生圖免讀單張原圖（改看批次總覽圖）；日誌與長留言一律先以腳本擷取結尾／關鍵欄位，不整份載入主視窗。
  2. `<ai-bridge>/shinuan/templates/GUIDE-gemini-orchestrator.md`（新增「開新視窗／切窗交接狀態檔」小節，約 10 行）：
     - **Before：** 無精簡狀態檔規範，新視窗常需重讀多份檔案還原進度。
     - **After：** 定義 `tasks/<Task ID>/HANDOFF-STATE.md`（硬上限 30 行：Task ID、目前階段、最新 PR／Head SHA、已決議 D 編號索引、唯一待辦下一步、最後更新時間）。**適用時機：** 開新視窗、跨日、跨電腦，或對話過長主動切窗止血時寫入與讀取；同視窗待機換帳號不強制讀寫。
- **風險：**
  - 若 `HANDOFF-STATE.md` 未在關鍵檢查點更新，新視窗可能讀到過期進度；解法是規定「所有進度以最新訊號檔與 `gh pr view` 的 Head SHA 為最終真相，狀態檔僅作定位索引」。
- **驗證方法：**
  - 於三案試行中，記錄每次 `self` 子代理啟動次數與理由（確認 0 次為單一 PR 查詢啟動子代理），並實測一次「主動開新視窗＋只讀 `HANDOFF-STATE.md` 接續」是否能無誤銜接。
- **依賴角色：** PO（核可狀態檔規範與切窗紀律）、Gemini（執行查詢門檻與狀態檔維護）。

---

## 2. 條文處置清單（可刪／可合併／可自動化／必須保留）

### 2.1 可刪條文清單

| 來源檔案 | 條文／區塊 | 刪除理由 |
| --- | --- | --- |
| `GEMINI.md` | §4「拾暖產品三大絕對紅線」全文 | 與同為自動載入的 `AGENTS.md` §1.1、§2、§3 完全重複，改 1 行引用即可 |
| `GEMINI.md` | §8「新視窗防漏強制檢核表」A/B/C/D/E 全文 | 將 §5、§6 內容在同檔內重抄第三次；其中可檢項交由腳本把關，其餘收斂至對應手冊 |
| `GEMINI.md` | §6.2 內「附 ChatGPT 外部 Code Review 派工單」舊描述 | 已過期（預設外審已改 Codex CLI），與 `FIXED-BLOCKS.md` ROLES v2 衝突 |
| `GEMINI.md` | §6.5「省額度子代理模型分流」全文 | 與 `<local-temp>/.gemini/GEMINI.md` §2 重複，保留全域檔為唯一來源即可 |
| `<ai-bridge>/shinuan/00-START-HERE.md` | 現役手冊表中 `GUIDE-auto-dispatch-copilot-qa.md`、`copilot-agents` 歷史段 | 屬歷史紀錄，移入 `templates/archive/` 與 `HISTORY.md` |
| `<ai-bridge>/shinuan/templates/` 根目錄 | `TEMPLATE-pr-chatgpt-dispatch.md`（移至 `archive/`） | 2026-12-08 已停用，留在根目錄易造成誤選與掃描雜訊 |
| `<ai-bridge>/shinuan/templates/FIXED-BLOCKS.md` | 各區塊內的歷史日期、PR 起因背景（如「PO 2026-12-08」「v3 2026-12-13」「PR #180 9 輪審查檢討」） | 歷史原因應留在 `HISTORY.md`，不應每次隨派工單注入所有 AI 的上下文 |

### 2.2 可合併條文清單

| 合併項目 | 涉及來源 | 合併後唯一權威來源 |
| --- | --- | --- |
| 角色分工與改派規則 | `AGENTS.md` §7、`GEMINI.md` §2/§6.3、`00-START-HERE.md` 規則 4、`FIXED-BLOCKS.md` ROLES | `AGENTS.md` §7（簡表）＋ `FIXED-BLOCKS.md` ROLES（派工用精簡字串）；其餘文件只引用 |
| 派工單一致性與範本使用規則 | `GEMINI.md` §5/§6.2/§8A/§8B、`00-START-HERE.md` 規則 2、`GUIDE-gemini-orchestrator.md` §0.2、`FIXED-BLOCKS.md` 規則 1–6 | `GUIDE-gemini-orchestrator.md` §0.2（程序）＋ `FIXED-BLOCKS.md`（區塊定義） |
| 署名格式（SIGN v3） | `GEMINI.md` §6.3、`00-START-HERE.md` 規則 11、`GUIDE-gemini-orchestrator.md` §3.3、`FIXED-BLOCKS.md` SIGN | `FIXED-BLOCKS.md` SIGN（唯一定義）；其餘處只留 1 行索引 |
| 開工前批判質疑（`blocked-questions.md`） | `GEMINI.md` §8A 第 7 項、`TEMPLATE-prompt-claude-dev.md` 紅線 #4 | 升格寫入 `CLAUDE.md` §4 為唯一來源，範本改 1 行引用 |
| 子代理模型分流與查詢門檻 | `<local-temp>/.gemini/GEMINI.md` §2、`GEMINI.md` §6.5/§8D | `<local-temp>/.gemini/GEMINI.md` §2（唯一來源） |

### 2.3 可自動化條文清單（由腳本把關、不再靠長篇自然語言叮嚀）

| 現行人工規則 | 自動化落實方式（擴充既有腳本） |
| --- | --- |
| 派工前核對引用檔案存在與規格定位行號正確 | 擴充 `check-dispatch-consistency.mjs` 新增 `checkReferencedFilesExist` 與 `checkSpecTableAgainstSha` |
| 派工前以功能關鍵字 grep `PITFALLS.md` 並填入相關踩雷 | 新增輕量組裝腳本 `build-dispatch.mjs`（依任務參數 JSON 自動 grep `PITFALLS.md` 標籤、填入精簡 `FIXED-BLOCKS`、查 SHA 行號並呼叫 `check-dispatch-consistency.mjs`） |
| 條件注入 `ENV-RERUN`、`DECISION-TRACE`（非所有小單必帶） | 由 `build-dispatch.mjs` 依參數 `hasUiVerification` / `hasPoDecisions` 自動決定是否插入 |
| Part A 未通過不生成 Part B；Part A 通過後自動準備 Part B | 修改 `run-two-part-qa.ps1` 與 `check-dispatch-consistency.mjs`（拆為 `--part-a` / `--part-b`，Part A PASS 後機械組裝 Part B） |
| 交付摘要同步存 Dropbox 且貼 PR 留言（避免 LLM 寫兩次） | Claude 產出 1 份暫存檔後，以單一指令同時 `gh pr comment --body-file` 與 `Copy-Item` 至 `dev/` |
| 報告署名與公開 Repo 本機路徑防洩漏 | 既有 `check-dispatch-consistency.mjs --signature` 已實作，直接擴大套用於所有 PR 留言前檢核 |

### 2.4 必須保留條文清單（不可妥協紅線）

| 條文項目 | 唯一權威來源 | 適用角色 | 現行版本 | 載入方式 |
| --- | --- | --- | --- | --- |
| Protected PO Notes（`docs/PO-step-by-step/`）絕對禁區（R3-B） | `AGENTS.md` §1.1 | 全部 AI | Master PRD v2.1.33 同步版 | 自動載入（`AGENTS.md`） |
| Master PRD 數值／公式保護與規格衝突停工回報 | `AGENTS.md` §2 | 全部 AI | Master PRD v2.1.33 | 自動載入（`AGENTS.md`） |
| Game Core（`packages/game-core`）零平台依賴純淨度 | `AGENTS.md` §3 | 全部 AI | 現行 | 自動載入（`AGENTS.md`）＋ 守門腳本 |
| Git 權限分級（R0/R1/R2/R3-A/R3-B）與禁直推 `master`／禁 `git add .`／禁自行 Merge | `AGENTS.md` §4 | 全部 AI | GOV-003 v0.1 | 自動載入（`AGENTS.md`）＋ `settings-fix.json` |
| 雙門檻順序（`Dev → 獨立 Code Review APPROVED → 獨立 worktree QA PASS → PO R3-A`） | `AGENTS.md` §6 | 全部 AI | MOS v0.3 加嚴 | 自動載入（`AGENTS.md`） |
| 誠實回報狀態值（`VERIFIED`／`PARTIALLY VERIFIED`／`UNVERIFIED`／`UNAVAILABLE`）與防汙染隔離 | `AGENTS.md` §5、§6 | 全部 AI | 現行 | 自動載入（`AGENTS.md`） |
| 禁止寫入 `<user-home>/.gemini/`、所有暫存寫 `<local-temp>/.gemini/scratch/` | `<user-home>/.gemini/GEMINI.md`（指標）＋ `<local-temp>/.gemini/GEMINI.md` §1 | Gemini | 2026-12-06 強化 | 自動載入指標＋按需讀主檔 |
| 閱讀範圍紀律（PRD 只讀前 3 行、按定位表讀取） | `FIXED-BLOCKS.md` `READ-RULES` / `QA-PARTB-READ` | Claude、Codex、Copilot | v3 / v1（建議瘦身升版） | 內嵌於派工單（確保沙盒內可見） |
| 署名格式（SIGN）與角色分工字串（ROLES） | `FIXED-BLOCKS.md` `SIGN` / `ROLES` | 全部 AI | v3 / v2（建議瘦身升版） | 內嵌於派工單＋腳本 `--signature` 驗證 |
| `## 待 PO 裁定` 固定節（防裁定淹沒） | `GUIDE-gemini-orchestrator.md` §6 ＋ `TEMPLATE-prompt-claude-dev.md` | Claude、Gemini | 2026-12-09 Q6 | 派工單交付契約欄位 |
| 回覆結尾附「建議 PO 下一句」＋ 測試固定資料一律稱呼 mock data | `GEMINI.md` §3 ＋ `<local-temp>/.gemini/GEMINI.md` §3 | Gemini | 2026-12-10 / 12-13 | 自動載入（`GEMINI.md`） |

---

## 3. ChatGPT 未考慮到的問題（主動補充）

1. **「同視窗換帳號不失上下文」帶來的反向陷阱——長歷史滾雪球計費：**
   - 既然同視窗待機換帳號不會清空對話歷史，真正的額度黑洞其實是「單一視窗連續跑多個任務或數十輪討論，切換到備援帳號後依然每回合重送十幾萬字前文，且首回合可能吃不到雲端快取」。
   - **建議：** 建立明確的「任務邊界切窗紀律」——每完成 1 個 PR 合併、或同一任務進入全新大階段時，主動寫入 `HANDOFF-STATE.md`（≤ 30 行）並開新視窗（或執行 `/compact`），避免備援帳號被歷史包袱瞬間燒乾。
2. **「腳本機械組裝派工單（`build-dispatch.mjs`）」勝過「LLM 抄寫範本」：**
   - ChatGPT 提案聚焦於「精簡範本＋沿用檢查腳本」，但忽略了目前仍由 Gemini（LLM）讀入 3,000–6,000 字元範本再整份吐出派工單，這本身就是高昂的輸入＋輸出 Token 浪費與抄錯來源。
   - **建議：** 由 Gemini 只輸出 15–25 行的結構化任務參數（JSON/YAML），交由確定性 Node 腳本（`build-dispatch.mjs`）以 **0 Token** 自動填入精簡 `FIXED-BLOCKS`、依任務旗標條件插入 `ENV-RERUN`／`DECISION-TRACE`、grep `PITFALLS.md`、驗證引用路徑與 SHA 行號並產出派工單。
3. **Antigravity 自動載入機制的物理邊界（防「搬家式假精簡」）：**
   - Antigravity 會自動把 `<user-home>/.gemini/GEMINI.md`、`AGENTS.md`、工作區 `GEMINI.md` 全數注入每個主對話與每個 `self` 子代理。若精簡只是把條文從 `GEMINI.md` 搬去 `AGENTS.md`，總 Token 數完全不會下降。唯一有效的減重方式是「移除重複＋將按需流程移至非自動載入的 `GUIDE-*` 或腳本」。
4. **Gemini 越界兼任小工具 Dev 的治理漏洞（PR #286 實證）：**
   - PR #286 由 Gemini 直接實作 `scripts/art-pipeline/lifecycle.mjs` 並自寫 R2 Code Review 派工單，結果出現非標準署名（`開發交付` 而非 `Dev 交付摘要`）、引用不存在的 `task-package.md` 與 AC 矛盾。必須由 PO 明文裁定「是否連 `scripts/` 工具腳本也全面禁止 Gemini 實作」，否則角色邊界會持續鬆動。
5. **三案試行中各模型「用量可觀測性不對稱」：**
   - 目前各服務可取得的用量口徑並不一致：
     - **Claude Code（`-p --output-format stream-json`）：** 可取得實測 `usage` / `total_cost_usd`（API 計價估算，非訂閱扣額）。
     - **GitHub Copilot：** 可由 `copilot-quota.log` 取得實測 `premium_interactions` 點數。
     - **Codex CLI：** 可記錄實測執行秒數與 CLI 輸出摘要（實際訂閱額度占比若未公開則記 `UNKNOWN`）。
     - **Gemini（Antigravity）：** 無法取得單對話精確 token 數與快取命中數，實測值為 `UNKNOWN`（僅可記錄檔案字元數、回合數、`self` 子代理啟動次數與 PO 體感額度變化）。
   - **建議：** 試行前先統一記錄表格式，硬性區分「實測指標」「估算指標」「`UNKNOWN`」，避免跨案誤把字元估算或 cache read 當成實際扣款。

---

## 4. 三案試行建議量測口徑（回應共通約束第 5 點）

建議於「小型工程修正」「跨模組功能」「美術動畫」三案試行中，以同一張基準表對照歷史基準（例如 `SHINUAN-TEST-288` / `289`、`PR #180`、`PR #286`）：

| 指標類別 | 指標項目 | 口徑 |
| --- | --- | --- |
| 品質與返工 | 開工後需求／規格問題數（`blocked-questions` 筆數） | 實測 |
| 品質與返工 | Code Review 輪次、QA 輪次、QA 完成度（`PASS` / `FAIL` / `INCOMPLETE`） | 實測 |
| 效率與體驗 | 首次可用成果耗時（從立案到首次可驗證交付）、PO 人工介入次數與主觀負擔評分 | 實測 |
| 規則與交接體積 | 自動載入總字元數、單任務交接檔總字元數、Gemini `self` 子代理啟動次數 | 實測（估算 tokens 另欄標註） |
| 服務用量 | Copilot `premium_interactions` 點數、Claude `stream-json` 費用／token 欄位 | 實測（註明非訂閱實際扣額） |
| 服務用量 | Antigravity（Gemini）實際 API token／雲端快取命中、Codex 實際訂閱額度占比 | `UNKNOWN`（僅輔以 PO 額度條觀察） |

---

## 5. 需要 PO 裁定事項清單

以下事項涉及治理文件、角色邊界或正式流程，請 PO 統一整合各 AI 回覆後裁定：

1. **D-TOBE-01（`AGENTS.md` §7 同步）：** 是否核准於正式文件 PR 將 `AGENTS.md` §7 預設外部 Code Reviewer 由 `ChatGPT` 同步為 `Codex CLI`（保留 ChatGPT 網頁版為額度用盡備援）？
2. **D-TOBE-02（Gemini 兼任工具腳本 Dev 的邊界）：** 是否明文規定含 `scripts/` 工具腳本在內一律交由 Claude Dev 實作，Gemini 除非獲 PO 逐案書面授權否則完全不寫任何程式碼（防 PR #286 類型越界）？
3. **D-TOBE-03（大小單分級預審門檻）：** 是否核准「小型明確單（單一模組、≤ 5 檔、無架構變更）沿用 Claude 開工前快速質疑；跨模組／架構性／美術整合大單才在 Design 定稿前安排 Claude Manager 工程可行性預審」？
4. **D-TOBE-04（`FIXED-BLOCKS` 瘦身與條件注入）：** 是否核准保留派工單內嵌（保障 Codex/Copilot 沙盒可讀），但移除區塊內歷史背景敘述、精簡條文，並將 `ENV-RERUN`、`DECISION-TRACE` 改為依任務性質條件注入？
5. **D-TOBE-05（交付摘要單一來源）：** 是否核准「GitHub PR 留言為唯一完整交付摘要（首次完整、修正輪僅追加增量節），PR 內文只放導覽連結，Dropbox `dev/delivery-summary.md` 由指令直接鏡像同檔、不讓 LLM 重寫兩次」？
6. **D-TOBE-06（腳本擴充授權）：** 是否核准於試行前優先擴充 `check-dispatch-consistency.mjs`（路徑存在性＋SHA 行號檢查＋`--part-a`/`--part-b` 拆分）、修改 `run-two-part-qa.ps1`（延後生成 Part B），以及是否授權新增確定性組裝腳本 `build-dispatch.mjs`（減少 LLM 抄寫範本）？
7. **D-TOBE-07（美術二階段驗收與 `license` 必備欄位）：** 是否核准將美術驗收正式切分為「階段 1：Gemini 視覺規格／總覽圖／含 `license` 清冊」＋「階段 2：工程自動驗證遮罩與關節＋Windows Rive／Compositor 實際合成預覽」？
8. **D-TOBE-08（停用檔歸檔位置）：** 是否核准於 `<ai-bridge>/shinuan/templates/archive/` 集中歸檔 `TEMPLATE-pr-chatgpt-dispatch.md` 與 `GUIDE-auto-dispatch-copilot-qa.md`，並自 `00-START-HERE.md` 現役表移除？

---

*本檢討報告完成，等待 PO 跨 AI 整合與最終裁定。*
