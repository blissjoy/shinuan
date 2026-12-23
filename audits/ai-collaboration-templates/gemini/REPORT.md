> **署名：** 補充盤點報告（派工範本、角色指令與 Token 消耗稽核）｜Gemini（Antigravity IDE）｜模型 Gemini Neon (Medium)｜2026-12-20 22:38（台北時間）

# Gemini 補充盤點報告：派工範本、角色指令與 Token 消耗稽核（Issue #297 Comment #7888500385）

| 項目 | 內容 |
| --- | --- |
| **對應任務** | `blissjoy/shinuan#297`（Comment `#7888500385`） |
| **盤點對象** | Gemini（Antigravity IDE 主對話與 Subagents） |
| **產出日期** | `2026-12-20`（台北時間） |
| **交付位置** | Branch `ai-collaboration` → `audits/ai-collaboration-templates/gemini/` |
| **基準 Commit** | `origin/ai-collaboration` `2b506c5701331b765c4c49ef9de3ef5281261f66`（Repo `origin/master` = `fb137888956c002e099f4a75f31e758de40e451e`） |
| **原文公開豁免聲明** | 依 PO 2026-12-20 明確裁定（選項 C），本次豁免 `00-START-HERE.md` L65 與 `GEMINI.md` 禁入版控之限制，將排除帳號憑證、API Key、公司機密與 `docs/PO-step-by-step/` 後之 **63 份真實原文原件** 完整收錄於本目錄 `raw/` 下；正式原檔未做任何修改或精簡。 |
| **Token 估算口徑聲明** | **字元數（`chars`）、行數（`lines`）、UTF-8 位元組（`bytes`）與固定區塊佔比（`FIXED %`）均為 Node 腳本實測值；Token 數（`estTokens`）皆為估算值**（透明公式：`ceil(CJK字元數 / 1.5 + 非CJK字元數 / 4)`），**非 API tokenizer 實測**。Antigravity IDE 不提供實際 Token／Cache 遙測，凡屬實測額度欄位均標示 `UNKNOWN`。 |
| **敏感資料掃描結果** | `VERIFIED`（對 63 份 `raw/` 檔案以正則掃描 GitHub PAT、OpenAI Key、Google API Key、Bearer Token、Private Key，**0 筆命中**；全程未存取 `docs/PO-step-by-step/`）。 |

---

## 1. 收錄原件總覽與目錄結構

本目錄共收錄 **63 份未改動原文原件**（另記錄 5 份超大 CLI 原始終端 `.log` 檔大小而未入版控，以免膨脹 Repo）：

| 分類 | 收錄路徑 | 檔數 | 總 Bytes | 總行數 | 總字元數 | 估算 Token 總計 | 固定區塊重複字元數 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| **專案與角色指令** | `raw/instructions/` | 6 | 73,544 | 634 | 43,659 | ~17,079 | 0 |
| **派工範本與固定區塊** | `raw/templates/` | 8 | 75,211 | 626 | 41,934 | ~17,405 | 18,814 |
| **任務 1（順利完成・純文件）** | `raw/tasks/SHINUAN-DOCS-294/` | 8 | 29,586 | 327 | 18,917 | ~6,944 | 3,258 |
| **任務 2（跨 AI 串接＋停工擴權）** | `raw/tasks/SHINUAN-TEST-288/` | 18 | 120,435 | 1,065 | 75,297 | ~28,214 | 12,383 |
| **任務 3（多輪返工＋額度接力）** | `raw/tasks/SHINUAN-TEST-289/` | 23 | 165,579 | 1,473 | 109,004 | ~39,022 | 18,312 |
| **合計** | `raw/` | **63** | **464,355** | **4,125** | **288,811** | **~108,664** | **52,767** |

> **未收錄之超大原始終端 `.log`（僅供體積參考）：**
> - `SHINUAN-DOCS-294/review/codex-review-r1.log`（376,945 bytes）
> - `SHINUAN-TEST-288/review/codex-review-r1.log`（122,464 bytes）
> - `SHINUAN-TEST-289/review/codex-review-r1.log`（372,893 bytes）、`r2.log`（260,927 bytes）、`r3.log`（239,954 bytes）
> （註：各輪實際審查結論與 PR 留言原文均已完整收錄於對應 `codex-review-r*.md` 與 `codex-review-r*.pr-comment.md`。）

---

## 2. Session 啟動自動載入規則、Hook 與專案記憶機制（AS-IS）

| 機制類別 | 實際狀態（存在／載入／執行） | 實際內容與 Token 影響 |
| --- | --- | --- |
| **1. IDE 自動注入之 `user_rules`** | **存在且每次對話強制自動載入** | Antigravity IDE 在每個新 Session（含每個 `self` 型 Subagent）啟動時，自動將以下 3 檔全文注入系統上下文：<br>① `C:\Users\Joy\.gemini\GEMINI.md`（252 chars / ~108 estTokens）<br>② `D:\Joy codes\shinuan\AGENTS.md`（6,383 chars / ~2,604 estTokens）<br>③ `D:\Joy codes\shinuan\GEMINI.md`（13,137 chars / ~5,159 estTokens）<br>**合計每次啟動固定底噪：19,772 chars（~7,871 estTokens）。** |
| **2. 規則要求開工手動必讀檔** | **存在；多數新視窗有實際載入** | 依 `user_global` 與 `GEMINI.md` 頁首規定，每個新 Session 開工前須手動 `read_file`：<br>① `D:\temp\.gemini\GEMINI.md`（1,126 chars / ~447 estTokens）<br>② `D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md`（5,998 chars / ~2,258 estTokens）<br>**合計手動開工必讀：7,124 chars（~2,705 estTokens）。** 若接任總指揮另讀 `GUIDE-gemini-orchestrator.md`（16,763 chars / ~6,503 estTokens），開工規則總載入量達 **43,659 chars（~17,079 estTokens）**。 |
| **3. Hook 機制（Gemini 端）** | **不存在（僅 Git 本機 Hook 與外部腳本）** | Gemini / Antigravity 端**無**類似 Claude Code 的自動 pre-tool / post-tool Hook。防錯完全依賴：① 規則文字約束、② 人工呼叫 `check-dispatch-consistency.mjs`、③ PowerShell 腳本（`run-codex-review.ps1`、`run-two-part-qa.ps1`）內部守門。 |
| **4. 專案記憶機制（跨視窗 vs 同視窗切帳號）** | **無跨視窗原生記憶；同視窗切帳號保留本機上下文（2026-12-21 實測勘誤）** | Antigravity 對話紀錄保存於本機磁碟，**在同一對話視窗內於空閒時切換 Gemini 帳號不會遺失上下文**（可直接接續對話）。僅在**開啟新對話視窗**（或跨電腦）時不共享記憶，必須手動讀取 `00-START-HERE.md`、`po-decisions.md`、`DISPATCHER.txt`、`tasks/<TASK-ID>/` 與 `gh pr/issue view` 重建。 |

---

## 3. Gemini 派遣 Subagent 實際傳入 Prompt 與交付／報告格式

### 3.1 Gemini 派遣 Subagent 的實際 Prompt 模式（AS-IS）
Gemini 本身不使用固定檔案範本派遣 Antigravity Subagent，而是依工作性質臨時組裝 Prompt：
1. **唯讀稽核／大量掃描子代理（`TypeName: self`, `Model: flash` 或 `flash_lite`）：**
   - 實際傳入內容：角色定位（唯讀稽核）＋ 絕對禁區聲明（禁讀 `docs/PO-step-by-step/`）＋ 編號清單（具體指令與檔案路徑）＋ 誠實原則（找不到標「未找到」、不修改任何檔案）。
   - **重要 Token 發現：** 由於 `self` 型 Subagent 會**完整繼承父層系統指令與全部 `user_rules`（~7,871 estTokens）**，每次同時派 3 個 `flash` 子代理，光靜態 `user_rules` 就會被重複載入 3 次（合計 ~23,613 estTokens，雖走 `flash` 較省但仍為純重複底噪）。
2. **純文件 PR 第一段獨立內審子代理（`TypeName: self`, `Model: inherit`, 全新 `conversationId`）：**
   - 依防汙染原則僅傳入：`task-package.md` 路徑、`po-decisions.md` 路徑、目標 worktree 路徑、PR 編號與 Head SHA、以及 SIGN v3 署名格式要求；不得夾帶主視窗結論。
3. **批次生圖子代理（`TypeName: image-generator`）：**
   - 依 `GEMINI.md` §6.5（PO 2026-12-08 規定）傳入英文 Prompt、尺寸與背景要求，要求僅回傳「檔案路徑＋2 行品質檢查文字」，避免主視窗直接 `read_file` 原圖消耗上下文。

### 3.2 交付摘要、測試報告、Review 報告與 PR 內文格式（AS-IS 實況）
- **無獨立 `TEMPLATE-delivery-summary.md` 或 `TEMPLATE-pr-body.md` 檔案：** 交付摘要、PR 內文與報告的強制章節（`SIGN v3` 第一行署名、`DECISION-TRACE v1` D 對照表、`## 待 PO 裁定`、結尾 4 行機器可讀區塊 `REVIEW-RESULT` / `QA-RESULT`）目前皆**內嵌在派工單範本與 `FIXED-BLOCKS.md` 中**。
- 實際產出範例已完整收錄於 `raw/tasks/`：
  - 交付摘要：`raw/tasks/SHINUAN-TEST-288/dev/delivery-summary.md`、`raw/tasks/SHINUAN-TEST-289/dev/delivery-summary.md`
  - 內審報告：`raw/tasks/SHINUAN-DOCS-294/review/internal-review-report.md`、`internal-review-report-r2.md`
  - 外審報告與 PR 留言：`raw/tasks/SHINUAN-TEST-289/review/codex-review-r1~r3.md` 及 `.pr-comment.md`
  - QA 執行紀錄：`raw/tasks/SHINUAN-TEST-288/qa/partA-log.md`、`raw/tasks/SHINUAN-TEST-289/qa/partA-log.md`

---

## 4. 完整文件清冊與逐檔八維度稽核表（§4 要求）

> **三態標示定義：** `存在`＝檔案在磁碟存在｜`實際載入`＝會被 IDE 自動注入或 Agent 實際 `read_file`｜`實際執行`＝內容規則在實務中確有落地（若部分落空標「部分執行」）。

### 4.1 專案級與角色級指令（6 檔，`raw/instructions/`）

| 文件名稱與原始路徑（快照路徑） | 版本／用途 | 維護者／使用角色 | 載入時機與強制性（三態） | 每任務預計／實際讀取次數 | 實測行數／字元數／Bytes（估算 Token） | 與其他規則重複情況 | 過時、矛盾或已被取代之處 | 可由 Script / CI / Hook / 結構化資料取代？ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`AGENTS.md`**<br>`D:\Joy codes\shinuan\AGENTS.md`<br>(`raw/instructions/AGENTS.md`) | 依 P-08 v0.3 / GOV-003 v0.1 / MOS v0.3；全 AI 共用工程與治理規範 | PO 核定，Gemini/Claude 維護；全 AI 共用 | **IDE 自動強制載入**（存在／每次載入／大致執行，部分如獨立 QA 常獲豁免） | 預計 1 次/Session；實際每開新視窗與每派 `self` 子代理皆自動載入（每任務 3～10+ 次） | 124 行 / 6,383 chars / 13,200 B（**~2,604**） | 與 `GEMINI.md`、`CLAUDE.md`、`FIXED-BLOCKS.md` 高度重複（三大紅線、R0～R3-B、角色分工、雙門檻順序皆多處重述） | §7 角色表仍寫「程式碼 PR 外部 Reviewer = ChatGPT」，但 `00-START-HERE.md` 與 `FIXED-BLOCKS.md` 已改為預設 **Codex CLI** | 紅線檢查已部分由 `check-shinuan-integrity.mjs` 與 `pre-push-guard.mjs` 執行；角色表可改由單一 JSON／SSOT 生成 |
| **`GEMINI.md`**<br>`D:\Joy codes\shinuan\GEMINI.md`<br>(`raw/instructions/GEMINI.md`) | 本機 Untracked；Gemini 工作區總入口、紅線、溝通規則與 5 組 Pre-Flight Checklists | PO 核定，Gemini 維護；Gemini 主對話與子代理 | **IDE 自動強制載入**（存在／每次載入／部分執行） | 同上（每次開視窗與每派 `self` 子代理皆強制載入，每任務 3～10+ 次） | 147 行 / 13,137 chars / 28,284 B（**~5,159**） | **極高重複：** 與 `AGENTS.md`（紅線）、`00-START-HERE.md`（規則總覽）、`GUIDE-gemini-orchestrator.md`（流程）、`FIXED-BLOCKS.md`（ROLES/SIGN）、`D:\temp\.gemini\GEMINI.md`（模型分流）大幅重疊 | 內文多處仍寫「附帶 ChatGPT 外部 Code Review 派工單」「回覆於該 PR」等歷史表述，與頁首「以 `00-START-HERE.md` 與 `FIXED-BLOCKS.md` 為準」並存造成閱讀干擾；且長達 13.1 KB 每次全載 | §8 檢核表大部分可由 `check-dispatch-consistency.mjs` 與派工產生腳本自動強制執行，無須每次進 system prompt |
| **`global-GEMINI.md`**<br>`D:\temp\.gemini\GEMINI.md`<br>(`raw/instructions/global-GEMINI.md`) | 2026-12-13 更新；全域路徑保護、模型分流、PO 詞彙偏好（mock data） | PO `/learn` 維護；Gemini | 規則要求新 Session 手動載入（存在／實際載入／實際執行） | 預計 1 次/Session；實際 1 次/Session | 22 行 / 1,126 chars / 2,429 B（**~447**） | §2 模型分流與工作區 `GEMINI.md` §6.5 重複 | 無明顯過時 | 路徑保護若 IDE 支援規則檔可直接掛載，無須靠指標轉跳兩次 |
| **`user-home-pointer-GEMINI.md`**<br>`C:\Users\Joy\.gemini\GEMINI.md`<br>(`raw/instructions/user-home-pointer-GEMINI.md`) | 極簡指標檔，轉址至 `D:\temp\.gemini\GEMINI.md` | PO；Gemini | **IDE 自動強制載入**（存在／每次載入／實際執行） | 每 Session／子代理 1 次 | 6 行 / 252 chars / 489 B（**~108**） | 無 | 無（設計本意即極簡轉址） | 不可省略（IDE 固定讀取點） |
| **`00-START-HERE.md`**<br>`D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md`<br>(`raw/instructions/00-START-HERE.md`) | 2026-12-10 更新；跨 AI 協作入口與 16 條現行規則總覽 | AI Manager / Gemini 維護；Gemini、Claude | 規則要求新 Session 必讀（存在／實際載入／實際執行） | 預計 1 次/Session；實際開新視窗即重讀（每任務 1～4 次；同視窗切帳號不需重讀） | 70 行 / 5,998 chars / 11,488 B（**~2,258**） | 與 `GEMINI.md`、`FIXED-BLOCKS.md`、`GUIDE-gemini-orchestrator.md` 重述多條規則（#1～#16） | 第 6 條模型名稱與腳本實際參數須人工同步；第 32 行寫 `GUIDE-gemini-orchestrator.md` 修正循環待實測 | 表格本身適合作為精簡 SSOT 索引，但應刪除 `GEMINI.md` 中重複敘述 |
| **`GUIDE-gemini-orchestrator.md`**<br>`D:\Dropbox\ai-bridge\shinuan\templates\GUIDE-gemini-orchestrator.md`<br>(`raw/instructions/GUIDE-gemini-orchestrator.md`) | 2026-12-10 精簡版；Gemini 總指揮串接操作手冊 | AI Manager 依 PO 裁定維護；Gemini（總指揮） | 按需載入（`00-START-HERE.md` 規定「用到哪節才讀哪節」）（存在／按需載入／正常路徑有執行，修正循環部分執行） | 預計 0～1 次；實際新視窗常整份或分段讀取 1～2 次 | 265 行 / 16,763 chars / 28,074 B（**~6,503**） | 與 `00-START-HERE.md`、`GEMINI.md` §8E、`FIXED-BLOCKS.md` 重疊 | 頁首仍標「QA FAIL → 修正 → 重審」僅 `PARTIALLY VERIFIED` | §0.2、§3、§4 決策表與狀態串接高度適合下沉為單一總控腳本（State Machine CLI） |

### 4.2 派工範本與固定區塊（8 檔，`raw/templates/`）

| 文件名稱與原始路徑（快照路徑） | 版本／用途 | 維護者／使用角色 | 載入時機與強制性（三態） | 每任務預計／實際讀取次數 | 實測行數／字元數／Bytes（估算 Token）｜`FIXED` 佔比 | 與其他範本重複情況 | 過時、矛盾或已被取代之處 | 可由 Script / CI / Hook / 結構化資料取代？ |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **`FIXED-BLOCKS.md`**<br>`...\templates\FIXED-BLOCKS.md`<br>(`raw/templates/FIXED-BLOCKS.md`) | 含 7 個固定區塊唯一來源（`READ-RULES v3`、`ROLES v2`、`SIGN v3`、`QA-PARTB-READ v1`、`ENV-RERUN v1`、`DECISION-TRACE v1`、`REVIEW-COMPLETE v1`） | AI Manager / Gemini；全派工人與 `check-dispatch-consistency.mjs` | 修改範本或核對固定區塊時載入（存在／按需載入／**腳本強制執行**） | 每任務 0～1 次（由腳本自動讀取比對） | 78 行 / 5,419 chars / 10,319 B（**~2,376**）｜76.8% | 其 7 個區塊被**逐字複製貼進**全部 5 份現役派工範本與每輪實際派工單 | 本身即為現行正本；但每次派工單都全文展開導致嚴重 Token 重複 | **高度可取代：** 改由派工產生腳本在執行期自動組裝，或改為精簡結構化 YAML＋短條文 |
| **`TEMPLATE-prompt-claude-dev.md`**<br>`...\templates\TEMPLATE-prompt-claude-dev.md`<br>(`raw/templates/TEMPLATE-prompt-claude-dev.md`) | Claude 開發／修正派工鎖定範本（含 5 個固定區塊） | Gemini / Claude；Gemini 產檔、Claude 讀取 | 每次派 Claude 開發／修正強制複製填空（存在／實際載入／實際執行） | 每開發輪次 1 次（多輪修正如 `#288` 產出 3 份，每次重讀重寫） | 93 行 / 8,062 chars / 14,968 B（**~3,452**）｜**35.4%**（5 區塊） | 與 `TEMPLATE-prompt-codex-dev.md` 高度重複（逾 75% 雷同）；5 個固定區塊與 Review/QA 範本重複 | 紅線第 4 點（`blocked-questions.md`）僅存在於本範本而未同步進 `CLAUDE.md` | **高度可取代：** 改為 CLI 腳本填變數產生；PowerShell 指令寫法與紅線可移至 Claude 本體設定或 CI |
| **`TEMPLATE-prompt-codex-dev.md`**<br>`...\templates\TEMPLATE-prompt-codex-dev.md`<br>(`raw/templates/TEMPLATE-prompt-codex-dev.md`) | Codex 擔任 Dev 時之派工範本（含 5 個固定區塊） | AI Manager / Gemini；Gemini 產檔、Codex 讀取 | 僅 PO 改派 Codex 擔任 Dev 時使用（存在／極少載入／**未完整實測**，`00-START-HERE.md` 標註未實測） | 每任務 0 次（例外改派才 1 次） | 84 行 / 6,691 chars / 11,805 B（**~2,736**）｜**42.7%**（5 區塊） | 與 `TEMPLATE-prompt-claude-dev.md` 高度重複 | 尚未完整驗證 | 可與 Claude Dev 範本合併為單一參數化 Dev 範本＋角色差異檔 |
| **`TEMPLATE-prompt-code-review.md`**<br>`...\templates\TEMPLATE-prompt-code-review.md`<br>(`raw/templates/TEMPLATE-prompt-code-review.md`) | Codex CLI 與 ChatGPT 網頁版共用外部 Code Review 範本（含 6 個固定區塊） | Gemini / Claude；Gemini 產檔、Codex 讀取 | 每次送外審強制複製填空（存在／實際載入／實際執行） | 每審查輪次 1 次（如 `#289` 3 輪產 3 份、`#180` 9 輪） | 100 行 / 5,491 chars / 9,723 B（**~2,254**）｜**59.3%**（6 區塊） | **將近 6 成全是固定區塊**；且多輪複審時幾乎全文重貼 | 無過時，但多輪複審無增量精簡版，每輪重複餵 6 個固定區塊 | **極高可取代：** 可直接由 `run-codex-review.ps1` 依 PR 編號／SHA／輪次動態生成，免 LLM 手寫 |
| **`TEMPLATE-prompt-copilot-qa.md`**<br>`...\templates\TEMPLATE-prompt-copilot-qa.md`<br>(`raw/templates/TEMPLATE-prompt-copilot-qa.md`) | Copilot 兩部分獨立 QA 主派工範本（含 4 個固定區塊） | Gemini / Claude；Gemini 產檔、Copilot 讀取 | 每次送獨立 QA 強制使用（存在／實際載入／實際執行） | 每 QA 輪次 1 次 | 90 行 / 7,348 chars / 12,841 B（**~2,977**）｜**32.5%**（4 區塊） | 與 `partB` 範本重複 `ROLES`/`SIGN`/`ENV-RERUN` 與驗收清單 | 實務上近期多筆 PR 僅跑 Part A（免 Part B），主派工單仍須配合產出 | **高度可取代：** 確定性檢查（`tsc`、單測、守門）移給 CI；派工單由 `run-two-part-qa.ps1` 動態生成 |
| **`TEMPLATE-prompt-copilot-qa-partB.md`**<br>`...\templates\TEMPLATE-prompt-copilot-qa-partB.md`<br>(`raw/templates/TEMPLATE-prompt-copilot-qa-partB.md`) | Copilot QA 第二部分（沙盒內讀 `digest/`）派工範本（含 4 個固定區塊） | Gemini / Claude；Gemini 產檔、Copilot 讀取 | 每次完整兩部分 QA 使用（存在／實際載入／**近期常因 PO 豁免未跑 Part B**，如 `#288`/`#289`） | 預計每 QA 輪 1 次；近期實際常為 0 次（已產檔但豁免未執行，如 `#289`） | 111 行 / 6,325 chars / 11,137 B（**~2,583**）｜**43.2%**（4 區塊） | 與主 QA 範本共用 `ROLES`/`SIGN`/`ENV-RERUN`；`SHINUAN-TEST-289` 甚至同時產了 Main＋PartA＋PartB 三份共 29.4 KB | 無過時，但產出後常因額度豁免未使用造成純浪費 | 同上，應改腳本生成並於確定要跑 Part B 時才產出 |
| **`TEMPLATE-pr-chatgpt-dispatch.md`**<br>`...\templates\TEMPLATE-pr-chatgpt-dispatch.md`<br>(`raw/templates/TEMPLATE-pr-chatgpt-dispatch.md`) | 舊版 ChatGPT PR 派工範本 | 歷史遺留 | **已停用**（存在／不應載入／未執行） | 0 次 | 40 行 / 1,874 chars / 3,002 B（**~703**）｜30.0%（1 區塊） | 已被 `TEMPLATE-prompt-code-review.md` 取代 | **明確過時（已停用）**，但仍留在 `templates/` 內，且 `GEMINI.md` 多處舊文仍提及其概念 | 可移入 `archive/` 避免新視窗誤讀 |
| **`gemini-questions.md`**<br>`...\templates\gemini-questions.md`<br>(`raw/templates/gemini-questions.md`) | Gemini 執行遇手冊未定事項時之提問暫存檔（已結案 Q1～Q23 已移出） | Gemini / PO / AI Manager | 遇阻塞或規則缺口時讀寫（存在／按需載入／實際執行） | 每任務 0～2 次 | 30 行 / 724 chars / 1,416 B（**~324**） | 與單一任務 `po-decisions.md` 在紀錄裁定時有短暫重疊（裁定後轉寫即移除） | 無（已定期歸檔清理，體積健康） | 輕量適中，不需取代 |

### 4.3 最近三個代表性任務實際交接檔案清冊（49 檔，`raw/tasks/`）

#### 任務 1：`SHINUAN-DOCS-294`（Issue `#294` / PR `#295` — 順利完成・純文件雙段審查，共 8 檔）

| 檔案（`raw/tasks/SHINUAN-DOCS-294/`） | 角色與用途 | 實測行數／字元數／Bytes（估算 Token） | 固定區塊佔比 | 載入與重複觀察 |
| --- | --- | --- | ---: | --- |
| `po-decisions.md` | PO 裁定紀錄（Gemini 寫、全角色讀） | 13 行 / 914 chars / 1,290 B（~307） | 0% | 體積精簡、實際讀取 2～3 次 |
| `task-package.md` | 任務包（Gemini 寫、內審與外審讀） | 19 行 / 1,003 chars / 1,466 B（~346） | 0% | 體積精簡 |
| `dev/delivery-summary.md` | Gemini Dev 交付摘要 | 26 行 / 1,506 chars / 2,110 B（~502） | 0% | 與 PR 留言全文重複 |
| `review/internal-review-report.md` | Gemini 獨立內審 R1（抓出 B-01） | 51 行 / 3,281 chars / 4,839 B（~1,140） | 0% | 實際發揮攔截價值 |
| `review/internal-review-report-r2.md` | Gemini 獨立內審 R2（`APPROVED`） | 41 行 / 2,273 chars / 3,138 B（~747） | 0% | 複審精簡 |
| `review/prompt-code-review-r1.md` | Codex 外審派工單 | 106 行 / 6,743 chars / 11,510 B（~2,678） | **48.3%**（6 區塊） | **單檔體積是 `task-package.md` 的 6.7 倍**，近半為固定區塊 |
| `review/codex-review-r1.md` | Codex 外審 R1 結論（`APPROVED`） | 30 行 / 1,352 chars / 2,237 B（~523） | 0% | 精簡 |
| `review/codex-review-r1.pr-comment.md` | 腳本加表頭後貼上 PR 的留言檔 | 41 行 / 1,845 chars / 2,996 B（~701） | 0% | 與 `codex-review-r1.md` 幾乎 100% 重複（腳本自動生成） |

#### 任務 2：`SHINUAN-TEST-288`（Issue `#288` / PR `#290` — 跨 AI 總指揮串接＋停工擴權，實際改碼僅 5 檔 `+27/-17` 行，交接卻達 18 檔 / ~28,214 estTokens）

| 檔案（`raw/tasks/SHINUAN-TEST-288/`） | 角色與用途 | 實測行數／字元數／Bytes（估算 Token） | 固定區塊佔比 | 載入與重複觀察 |
| --- | --- | --- | ---: | --- |
| `DISPATCHER.txt` | 雙派工互斥旗標 | 2 行 / 128 chars / 160 B（~39） | 0% | 極簡有效 |
| `po-decisions.md` | PO `D01～D05b` 裁定 | 78 行 / 7,335 chars / 10,749 B（~2,544） | 0% | 隨停工擴權持續累積 |
| `task-package.md` | 任務包 | 110 行 / 7,558 chars / 10,258 B（~2,448） | 0% | 與三份開發派工單高度重述範圍與 AC |
| `prompt-claude-dev.md` | R1 開發派工單 | 102 行 / 9,706 chars / 17,580 B（~4,065） | **29.4%**（5 區塊） | 含完整 5 固定區塊＋踩雷＋紅線 |
| `prompt-claude-dev-r2.md` | R2 擴權續作派工單 | 102 行 / 10,580 chars / 18,889 B（~4,374） | **27.0%**（5 區塊） | **與 R1 高度重複**，重貼全部 5 個固定區塊 |
| `prompt-claude-dev-r3.md` | R3 豁免後續作派工單 | 120 行 / 11,457 chars / 20,219 B（~4,688） | **24.9%**（5 區塊） | **與 R1/R2 高度重複**；僅改 5 檔小修卻累積 31.7 KB 開發派工單 |
| `dev/PROGRESS.md`、`DEV-DONE.txt` | 進度與完成訊號檔 | 8+8 行 / 457+262 chars（~168+~66） | 0% | 輕量有效 |
| `dev/blocked-questions.md` | 基準測試 3 項失敗停工報告 | 39 行 / 2,221 chars / 3,464 B（~813） | 0% | 實際觸發 PO `D05a` 另開 `#289` |
| `dev/delivery-summary.md` | Claude 交付摘要 | 73 行 / 3,570 chars / 5,036 B（~1,198） | 0% | 全文同步貼上 PR |
| `prompt-code-review-r1.md` | Codex R1 外審派工單 | 116 行 / 7,486 chars / 12,712 B（~2,959） | **43.5%**（6 區塊） | 43.5% 為固定區塊 |
| `review/codex-review-r1.md` & `.pr-comment.md` | Codex R1 結論（`APPROVED`）與 PR 留言版 | 37+48 行 / 1,385+1,863 chars（~520+~691） | 0% | 兩檔高度重複（腳本加頭） |
| `prompt-copilot-qa-r1-partA.md` | Copilot QA Part A 派工單 | 79 行 / 5,186 chars / 7,700 B（~1,819） | 10.9%（1 區塊） | 僅跑 Part A（PO 豁免 Part B） |
| `qa/partA-log.md`、`partA-runner.log`、`PART-A-DONE.txt`、`copilot-quota.md` | Part A 執行紀錄、完成訊號與實際額度紀錄（2.2 點） | 114+6+8+15 行 / 6,103 chars 合計（~1,822） | 0% | `copilot-quota.md` 為目前唯一有實測扣點的紀錄 |

#### 任務 3：`SHINUAN-TEST-289`（Issue `#289` / PR `#293` — 多輪返工＋額度耗盡接力，實際改碼僅 7 檔 `+35/-12` 行，交接高達 23 檔 / ~39,022 estTokens）

| 檔案（`raw/tasks/SHINUAN-TEST-289/`） | 角色與用途 | 實測行數／字元數／Bytes（估算 Token） | 固定區塊佔比 | 載入與重複觀察 |
| --- | --- | --- | ---: | --- |
| `DISPATCHER.txt` | 雙派工互斥旗標 | 2 行 / 120 chars / 152 B（~37） | 0% | 極簡 |
| `po-decisions.md` | PO `D01～D11` 裁定 | 54 行 / 6,884 chars / 9,870 B（~2,340） | 0% | 跨多輪持續追加 |
| `task-package.md` | 任務包 | 167 行 / 12,701 chars / 16,720 B（~4,008） | 0% | 本任務最長非派工檔 |
| `prompt-claude-dev.md` | Claude 開發派工單 | 104 行 / 10,647 chars / 19,077 B（~4,415） | **26.8%**（5 區塊） | 單檔即破 10.6K 字元 |
| `dev/PROGRESS.md`、`dev/delivery-summary.md` | 開發進度與交付摘要（含 Gemini 依 D10 補附錄） | 3+86 行 / 190+6,153 chars（~83+~1,988） | 0% | Claude 週額度耗盡後由 Gemini 補寫附錄 |
| `dev/prompt-code-review-r1.md`、`review/prompt-code-review-r2.md`、`r3.md` | **3 輪 Codex 外審派工單** | 114+112+111 行 / **21,727 chars 合計**（~8,879） | **45.4% / 43.9% / 45.7%**（各 6 區塊） | **典型重複浪費：** R2 與 R3 僅補裁定與附錄，卻每輪整份重貼 ~7.2K 字元與 6 個固定區塊 |
| `review/codex-review-r1~r3.md` & `.pr-comment.md`（6 檔） | 3 輪審查結論與 PR 留言檔 | 233 行合計 / 12,887 chars（~4,694） | 0% | 每輪存兩份幾乎相同檔案 |
| `prompt-copilot-qa-r1.md`、`partA.md`、`partB.md`（3 檔） | **3 份 QA 派工單** | 104+95+114 行 / **29,437 chars 合計**（~10,474） | **21.0% / 5.2% / 37.5%** | **典型過度產出：** 產出近 30K 字元三份 QA 派工單並上鏈 PR，最終 Part B 獲 PO 豁免未跑 |
| `qa/partA-log.md`、`PART-A-DONE.txt`、`copilot-quota.md`、`copilot-quota.log`、`orchestrator.log`（5 檔） | QA Part A 紀錄、額度與總指揮日誌 | 174 行合計 / 8,258 chars（~2,104） | 0% | 實測驗證證據 |

---

## 5. 額度消耗分析（§5 要求，嚴格區分 `UNKNOWN` 與估算）

| 消耗構面 | 實測 API Token／額度數據 | 基於實際檔案與流程之結構性估算與歸因（非實測） |
| --- | --- | --- |
| **1. 初始 Prompt 與固定指令** | `UNKNOWN`（Antigravity IDE 無 Token 統計介面） | **極高固定底噪。** 每個新對話自動注入 `AGENTS.md`＋`GEMINI.md`＋指標檔 = **19,772 chars（~7,871 estTokens）**；開工必讀 `global-GEMINI.md`＋`00-START-HERE.md` 再加 **7,124 chars（~2,705 estTokens）**；若加讀 `GUIDE-gemini-orchestrator.md` 合計達 **~17,079 estTokens**。每次**開啟新視窗**都須重付一次冷啟動重讀成本（**2026-12-21 實測勘誤：** 同視窗切帳號不需重讀規則，但既有對話與自動注入規則仍會隨歷史帶給新帳號計費）。 |
| **2. 派工單與規格文件** | `UNKNOWN` | **嚴重通膨，且固定區塊佔比極高。** 在 5 份現役範本中，固定區塊（`FIXED-BLOCKS`）佔單檔字元 **32.5%～59.3%**。實務案例如 `SHINUAN-TEST-288`（改 5 檔 `+27/-17` 行）交接文字達 **75,297 chars（~28,214 estTokens）**、`SHINUAN-TEST-289`（改 7 檔 `+35/-12` 行）達 **109,004 chars（~39,022 estTokens）**，其中光純固定區塊在單一任務內就被重複貼寫 **12,383～18,312 chars**。 |
| **3. 程式碼及工具輸出** | `UNKNOWN` | 終端機查詢（如 `gh pr view --comments` 動輒 >10 KB、大型 `git status`/分支清單、測試輸出）若直接由主模型執行，會迅速灌爆上下文。已透過 `GEMINI.md` §6.5 改派 `flash`/`flash_lite` 子代理分流緩解，但主視窗仍需消化子代理回報摘要。 |
| **4. 歷史 Context** | `UNKNOWN` | 單一長任務經歷多輪審查與 PO 裁定時（如 PR `#180` 27 則留言、9 輪 Review、4 輪 QA），每回合都會把先前所有派工單、審查報告與工具輸出留在對話歷史裡重複計費；同視窗切換帳號雖不清空歷史，但會把既有的長歷史帶給新帳號繼續計費（建議必要時用 `/compact`），而另開新視窗清空歷史則須付出冷啟動重讀成本。 |
| **5. Subagent 呼叫及重複載入** | `UNKNOWN` | 雖然分流 `flash`/`flash_lite` 降低了單價，但每次呼叫 `self` 型 Subagent 都會**完整重載 ~7,871 estTokens 的 `user_rules`（`AGENTS.md` + `GEMINI.md`）**；一次平行派 3 個子代理即重複注入 ~23.6K estTokens 規則底噪。 |
| **6. 首輪執行及後續修正、複審** | `UNKNOWN`（僅 Copilot 端於 `copilot-quota.md` 有點數紀錄，如 `#288` Part A 耗 2.2 點） | **倍數放大效應最劇烈。** 因為沒有增量派工單範本，每多 1 輪開發修正（如 `#288` R1→R2→R3）就多產出 ~10K～11.5K chars 完整派工單；每多 1 輪外審（如 `#289` R1→R2→R3）就多產出 ~7.2K chars 完整審查派工單（近半為固定區塊），小修改的溝通／派工成本遠高於程式碼異動本身。 |
| **7. Cache 使用情況** | `UNKNOWN` | Antigravity IDE 與工具層不揭露 Prompt Cache 命中率、TTL 或快取計費資訊；依一般推論，跨帳號切換與開新視窗必然重置對話層快取，但無法實證。 |

---

## 6. 跨檔案重複規則與過時／矛盾清單（供 ChatGPT 跨 AI 整合比對）

1. **四大高重複核心規則（同一條文散落 4～6 個檔案）：**
   - **Protected PO Notes 禁區規則：** 同時出現在 `AGENTS.md` §1.1、`GEMINI.md` §4.1、所有 `TEMPLATE-prompt-*.md` 紅線、以及每輪實際派工單。
   - **角色分工與雙門檻順序：** 同時出現在 `AGENTS.md` §6/§7、`GEMINI.md` §2/§6、`00-START-HERE.md` #4、`FIXED-BLOCKS.md` ROLES v2、以及所有派工範本。
   - **署名格式（SIGN v3）與 3 行回報：** 同時出現在 `GEMINI.md` §6、`00-START-HERE.md` #11、`FIXED-BLOCKS.md` SIGN v3、以及全部 5 份現役範本。
   - **省額度模型分流：** 同時出現在 `D:\temp\.gemini\GEMINI.md` §2 與 `D:\Joy codes\shinuan\GEMINI.md` §6.5、§8D。
2. **已確認之過時或跨檔矛盾：**
   - **預設外部 Reviewer 矛盾：** `AGENTS.md` §7、`CLAUDE.md` §4/§5 與 `GEMINI.md` 內文多處仍寫「ChatGPT 外部 Code Reviewer／附 ChatGPT 派工單」；而 `00-START-HERE.md` #4、`FIXED-BLOCKS.md` ROLES v2 與 `GUIDE-gemini-orchestrator.md` 已改為「預設 `Codex CLI`，額度用盡且急時才改 `ChatGPT 網頁版`」。
   - **開工前批判審查缺口：** `TEMPLATE-prompt-claude-dev.md` 紅線第 4 點強制要求寫 `blocked-questions.md`，但 `CLAUDE.md` 本體未收錄此條款。
   - **停用範本殘留：** `TEMPLATE-pr-chatgpt-dispatch.md` 雖標示停用，仍留在 `templates/` 目錄中。
3. **最顯著之「高重複、低價值」Token 黑洞：**
   - `GEMINI.md`（13.1 KB）於每個 Session 與每個 `self` 子代理強制全載，內含大量歷史日期註記與與 `00-START-HERE.md` 重複的規則。
   - 多輪修正／複審（`R2`、`R3`）每次整份重貼 5～6 個 `FIXED-BLOCKS`（佔單檔 25%～59%）。
   - 未確定要跑 Part B 卻預先產出 3 份合計 ~29.4 KB 的 QA 派工單（如 `SHINUAN-TEST-289`）。
