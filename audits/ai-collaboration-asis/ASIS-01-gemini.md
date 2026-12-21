> **署名：** AS-IS 盤點報告（ASIS-01）｜Gemini（Antigravity IDE）｜模型 Gemini Neon (Medium)（搭配 Flash 唯讀稽核子代理）｜2026-12-20 21:35（台北時間）

# ASIS-01：拾暖伴伴（shinuan）Gemini 角色、能力與實際工作機制 AS-IS 盤點報告

| 項目 | 內容 |
| --- | --- |
| **對應 Issue** | `blissjoy/shinuan#297`（含 Comment 1：`ASIS-01：Gemini 專屬補充盤點`） |
| **產出日期** | `2026-12-20`（台北時間） |
| **AI 角色** | Gemini（專案規劃與協調顧問、總指揮 Orchestrator、純文件／工具 PR 第一段內審、美術規格與批次生圖把關；少數經 PO 專案裁定之例外 Dev／Reviewer） |
| **執行環境** | Antigravity IDE（Windows 桌面端 Agent 工作環境；另須與 PO 手動操作之「Gemini 網頁版」明確區分） |
| **基準 Repository SHA** | `origin/master` = `fb137888956c002e099f4a75f31e758de40e451e`（PR `#295` 合併基準）；本機主工作區當時位於實驗分支 `exp/3d-filament-overlay-poc`（`1c45036f2ab4f8664352fe4b191ddd590347b2fb`），本報告於獨立 worktree 之 `ai-collaboration` 分支撰寫，不影響主工作區 |
| **Master PRD 版本核對** | `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 標題列已核對為 **Master PRD v2.1.33** |
| **盤點性質** | 唯讀 AS-IS 現況盤點（不修改既有程式碼、規格、角色指令、治理流程或既有 Issue；不建立新改善任務） |
| **公開 Repo 安全遮蔽說明** | 依 `<Dropbox>/ai-bridge/shinuan/00-START-HERE.md` 公開 Repo 規範，本報告使用邏輯路徑（`<Dropbox>/...`、`<local-temp>/...`）呈現交接結構，略去本機絕對路徑、安全白名單與沙盒設定細節及任何帳號憑證 |

---

## 1. 任務背景與盤點範圍

本報告回應 `blissjoy/shinuan#297`，旨在如實盤點 **Gemini** 在拾暖伴伴（`blissjoy/shinuan`）專案中的實際工作能力、正式與非正式角色、權限邊界、交接契約、美術職能、執行證據與效率瓶頸。

本次盤點依據以下實際可存取來源交叉查證：
- 產品 Repo 治理與規格：`AGENTS.md`、`CLAUDE.md`、`.claude/agents/developer.md`、`docs/specs/`、`docs/architecture/`、`docs/decisions/`、`assets/registry/`、`scripts/`
- 本機未追蹤工作區指引：`GEMINI.md`（Untracked，嚴禁入版控）與 `<local-temp>/.gemini/GEMINI.md`
- Dropbox 交接區：`<Dropbox>/ai-bridge/shinuan/00-START-HERE.md`、`templates/`（16 檔 + `trial/` 4 檔）、`pitfalls/PITFALLS.md`（24 條）、`scripts/`（5 檔）、`tasks/`（含最近 15 個任務與 42 份 `blocked-questions*` 檔）
- GitHub 實際紀錄：`blissjoy/shinuan` 近期已合併 PR（含 `#180`、`#274`～`#295`）、進行中 PR（`#296`）與 Issues

---

## 2. 盤點原則聲明

1. **嚴格區分四類狀態：** 全篇以「**文件規定**」「**實際執行**」「**模型具備能力但目前未使用**」「**不具備能力**」區分，不將理想流程（TO-BE）描述為現狀（AS-IS）。
2. **以實證為準：** 重大結論附 Issue／PR／Commit／檔案路徑；無實際數據或無法讀取的資訊（例如精確 Token 消耗量、後端模型 build ID）一律標示 `UNKNOWN` 或 `U`，不捏造數據。
3. **客觀揭露缺陷：** 如實列出 Gemini 自身的執行缺陷（例如派工單自相矛盾、引用的 `task-package.md` 不存在、裁定後未同步更新派工包基準 SHA、美術重繪多輪目視退件），不為自身角色辯護，亦不將責任推給其他 AI。
4. **紅線遵守：** 本次盤點全程未讀取、列舉、搜尋或觸碰 `docs/PO-step-by-step/`（Protected PO Notes）。

---

## 3. AI 身分與執行環境

| 項目 | AS-IS 實際狀態 |
| --- | --- |
| **AI 服務名稱與可確認模型名稱** | 服務為 **Google Antigravity** 中的 **Gemini**。目前主對話工作階段由使用者設定為 **Gemini Neon (Medium)**；另可透過子代理調用 `flash` / `flash_lite` / `pro` 等級別。**無法確認：** 後端精確版本號、快照日期或 API model ID（工具層無查詢介面）。 |
| **執行環境（須區分兩種）** | 1. **Antigravity IDE（主力工作環境）：** Windows 桌面端 Agent 環境，具備檔案、終端機、子代理與生圖工具。<br>2. **Gemini 網頁版（獨立於本環境）：** PO 手動在瀏覽器中操作，歷史上為貓咪美術原圖主力來源之一（registry 明確登錄 122 筆 `gemini-web`）；Antigravity Agent **無法控制或讀取** Gemini 網頁版對話紀錄。 |
| **目前可使用的工具** | 檔案讀寫編輯（`read_file`、`write_file`、`edit_file`）、Windows PowerShell 5.1 終端機（`run_command`）、網頁搜尋（`search_web`）、子代理調度（`invoke_subagent`、`define_subagent`、`send_message`、`manage_subagents`）、工作流編排（`run_workflow`）、背景任務與排程（`manage_task`、`schedule`）、向 PO 提問（`ask_question`）；子代理另含 `browser`（透過 Chrome DevTools 操作瀏覽器）與 `image-generator`（Nano Banana 生圖／修圖）。 |
| **可存取資源與實際權限** | - **本機 Repo（`shinuan`）：** 技術上具備完整讀／寫／執行權限；治理上受 `AGENTS.md` §4（R0～R3-B）約束，未獲 PO 授權不得寫檔、建 PR、Merge 或觸碰 `docs/PO-step-by-step/`、`docs/PRD/`、`.gitignore`、`GEMINI.md`。<br>- **Dropbox `ai-bridge`：** 技術上具備完整讀／寫／執行權限（含 `tasks/`、`templates/`、`scripts/`、`art-assets/`）；治理上屬 R1 交接區。<br>- **GitHub（`blissjoy/shinuan`）：** 透過本機 `gh` CLI 存取（登入 PO 帳號 `blissjoy`），技術上可讀寫 Issue／PR／Comment／Merge；治理上 Merge（R3-A）須 PO 逐 PR 給完整授權句才可代為執行。<br>- **終端機與本機工具：** 可執行 `git`、`node`、`pnpm`、`python`、`gh`、`claude.exe`、`codex`、`code chat`、PowerShell 腳本等（依沙盒與指令授權狀態）。<br>- **公司治理 Repo（`shizhan-ai-studio`）：** 技術上位於本機磁碟，治理上為唯讀參考，未經授權不得修改。<br>- **瀏覽器：** 技術上可透過 `browser` 子代理操作，但目前專案流程中**極少使用於實際 App 視覺驗收**（多以 Playwright 腳本截圖或 PO 目視為主）。<br>- **Android 實體手機（Samsung S21）：** 本身無直接操作 UI 能力，僅能透過終端機間接執行 `adb` 或腳本（且實務上 S21 實機測試多由 Claude／Copilot／PO 執行）。 |
| **是否可自主執行多步驟任務** | **是。** 可在單一輪次內自主規劃、平行呼叫工具、等待背景指令或子代理通知後接續執行。但實際上受限於「治理暫停點（須等 PO 裁定）」「單一對話視窗上下文膨脹」及「帳號額度耗盡」。 |
| **是否可啟動 Subagent** | **是。** 實務上常用於：① `flash` / `flash_lite`（`self` 型）進行大量唯讀掃描、PR 查核與套範本產檔；② 全新獨立 `conversationId`（`inherit` 模型）擔任 Gemini 純文件 PR 第一段內審；③ `image-generator` 批次生圖與快檢。 |
| **跨 AI 溝通方式** | **無法原生直連其他 AI 對話視窗。** 實際上透過三種中介：<br>1. **Dropbox `ai-bridge` 檔案交接**（`task-package.md`、`po-decisions.md`、`prompt-*.md`、`delivery-summary.md`、`review/`、`qa/`）。<br>2. **GitHub Issue / PR 留言上鏈**。<br>3. **CLI 腳本背景觸發**（總指揮模式下透過 `claude.exe -p`、`run-codex-review.ps1`、`run-two-part-qa.ps1` 背景啟動 Claude／Codex／Copilot，不輪詢、等結束通知），或由 **PO 複製貼上**啟動指令。 |
| **Context、額度、對話延續與帳號切換限制** | - **無跨視窗記憶，但同視窗切帳號不遺失上下文（2026-12-21 實測勘誤）：** Antigravity 對話紀錄保存於本機磁碟；在**同一對話視窗**於空閒時切換 Gemini 帳號，**不會**遺失上下文，可直接接續對話（但首輪可能觸發雲端 Prompt Cache Miss，屬 `UNKNOWN`，且受新帳號方案可用模型限制）。僅在**開啟新對話視窗**（或跨電腦）時不繼承前次對話記憶，必須重讀入口檔、規則檔、任務檔與 PR 歷史重建上下文。<br>- **雙帳號為序列切換、非平行：** PO 的兩個 Gemini 帳號僅在額度不足時切換接手，無法作為兩個獨立平行 Agent 協作。<br>- **額度觸頂無預警 API：** 無法透過工具查詢剩餘額度；批次生圖曾頻繁觸及 `HTTP 429 RESOURCE_EXHAUSTED`（實證：`SHINUAN-ART-PILOT`）。 |
| **無法確認的能力與限制** | 1. 精確 Token 用量與剩餘額度數值（無工具可讀，`UNKNOWN`）。<br>2. 後端模型確切版本號與底層上下文視窗硬上限。<br>3. Claude Code、Codex CLI、Copilot、ChatGPT 網頁版各自的內部系統限制與真實耗點細節。 |

---

## 4. 現有角色與責任

目前 Gemini 實際承擔 **4 項常態／正式角色** 與 **1 項例外性補位角色**：

### 角色 1：專案規劃與規格協調顧問（正式）
- **設定來源：** `AGENTS.md` §7、`GEMINI.md` §2.1、`00-START-HERE.md`
- **工作目標：** 將 PO 的自然語言構想轉化為可執行的 SPEC、Design、ADR、拆單地圖與精簡自足派工包。
- **負責範圍：** 與 PO 釐清需求、撰寫／修訂 `docs/specs/` 與 `docs/decisions/`（經純文件 PR 流程）、拆解 Phase A～E 任務、撰寫 `task-package.md` 與 `prompt-*.md`、記錄並同步 `po-decisions.md`、跨 AI 進度盤點。
- **不負責範圍：** 不直接修改 Master PRD 數值與公式、不取代 PO 做產品與 R3-A/B 裁定、不擔任 Claude 程式碼 PR 之預設 Reviewer。
- **上游／下游：** 上游為 PO；下游為 AI Manager（Claude Code）、Codex CLI、Copilot QA 及 PO（審批）。
- **接收輸入：** PO 自然語言需求、Master PRD v2.1.33、既有規格與 Repo 現況、`blocked-questions.md`、審查／QA 報告。
- **必須交付輸出：** 規格文件（SPEC／Design／ADR）、GitHub Issue、`task-package.md`、通過一致性檢核的派工單（`prompt-*.md`）、`po-decisions.md` 更新、3 行精簡摘要與「建議 PO 下一句」。
- **決策權限：** 僅限規格草案建議、拆單建議與文件格式整理；**無**最終規格定案權與 R3-A 合併權。
- **必須取得 PO 授權事項：** 任何 Repo 檔案修改、建 Issue／PR、規格修訂定案、安裝依賴、R3-A Merge、R3-B 操作。
- **重疊責任：** 與 AI Manager 在「規格缺漏與技術可行性檢查」有重疊；與 ChatGPT 網頁版在早期「產品需求分析、SPEC 一致性審查」有重疊。

### 角色 2：總指揮 Orchestrator（正式手冊，部分路徑已實證）
- **設定來源：** `<Dropbox>/ai-bridge/shinuan/00-START-HERE.md`、`templates/GUIDE-gemini-orchestrator.md`、`GEMINI.md` §8E
- **工作目標：** 依固定規則自動串接「Dev 開發／修正 → Codex CLI 外部 Review → 兩部分 Copilot QA → 通知 PO 裁定合併」。
- **負責範圍：** 維護 `DISPATCHER.txt`、從鎖定範本產出派工單並跑 `check-dispatch-consistency.mjs`、查 `PITFALLS.md` 填入相關踩雷、背景呼叫 `claude.exe -p`／`run-codex-review.ps1`／`run-two-part-qa.ps1`、核對 `## 待 PO 裁定`／署名／Head SHA／審查結論、達標後通知 PO、取得完整授權句後代執行 `gh pr merge --merge --match-head-commit`。
- **不負責範圍：** 手冊 §0 明定「**Gemini 不寫程式、不審查、不做 QA**」；不得自行放寬門檻、不得在額度耗盡時自行改派備援 AI、不得在無授權下 Merge。
- **上游／下游：** 上游為 PO（任務級授權與裁決）；下游為 Claude Code、Codex CLI、Copilot QA。
- **接收輸入：** PO 授權之 `po-decisions.md`、各階段結果檔（`delivery-summary.md`、`codex-review-*.md`、`qa-report.md`、`QUOTA-ALERT.txt`）。
- **必須交付輸出：** 合格派工單、PR 上鏈留言、流程推進紀錄（`orchestrator.log`）、遇到手冊未定情況時寫入 `templates/gemini-questions.md`、結案呈報 PO。
- **決策權限：** 僅能依 `GUIDE-gemini-orchestrator.md` §4 決策表機械判定下一步（最多 3 輪修正循環）；超出即停。
- **必須取得 PO 授權事項：** 任務啟用總指揮前置裁定、超出 3 輪循環、額度耗盡備援選擇、Non-blocking 爭議（Claude 主張不改時）、`## 待 PO 裁定` 非「無」、逐 PR 合併授權。
- **重疊責任：** 與 PO 直接派工模式並存（以 `DISPATCHER.txt` 互斥）；與 AI Manager 在「派發子任務與核對交付摘要」層級有所交錯。

### 角色 3：純文件／工具 PR 第一段獨立內審（正式）
- **設定來源：** `AGENTS.md` §6、§7、`GEMINI.md` §2.2、§5、§8C
- **工作目標：** 以全新獨立 `conversationId` 檢核 Gemini 自開之純文件／規格勘誤 PR，於送 Codex CLI 外審前先抓出內文錯誤與連結／守門缺陷。
- **負責範圍：** 實測守門腳本、核對 PR diff 與規格一致性、產出帶 SIGN v3 署名之內審報告並全文留言 PR，判定 `APPROVED` 或 `CHANGES REQUESTED`。
- **不負責範圍：** **嚴禁主審 Claude 程式碼 PR**（PO 2026-11-28 規定，防範同一模型寫規格又審程式碼盲點）；不取代外部跨模型複審（Codex CLI）。
- **上游／下游：** 上游為 Gemini（Dev）；下游為 Codex CLI（外審）與 PO（R3-A）。
- **接收輸入：** 任務包、PR diff、目標 worktree 與 Head SHA。
- **必須交付輸出：** `review/internal-review-report.md` 並全文留言於 PR。
- **決策權限：** 判定內審 `APPROVED` / `CHANGES REQUESTED`；無 Merge 權。
- **必須取得 PO 授權事項：** 僅需內審本身屬 R0 唯讀（若需修改檔案仍回 Dev 並受任務授權限制）。
- **重疊責任：** 與第二段 Codex CLI 外審在「規格內部一致性檢查」有部分重疊（實務上雙段各抓出不同類型錯誤，如 PR `#295` 內審 R1 抓出 `P-05` 備註誤貼）。

### 角色 4：美術規格設計、Prompt 工程與批次生圖把關（實務核心）
- **設定來源：** `GEMINI.md` §6.5、§8D、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`、`docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`
- **工作目標：** 制定 2D 紙娃娃拆圖／3 層著色規範、撰寫逐張英文 Prompt、視情況透過 `image-generator` 批次生圖、以總覽圖集進行初篩後呈報 PO 目視定稿，再交 RD 入庫。
- **負責範圍：** 美術管線規格、Prompt 總目錄維護、UI 風格探索參考圖與 Token 歸納、子代理批次生圖與初檢、重繪候選圖集審查協調。
- **不負責範圍：** 不負責實際 App 執行期整合與 Rive `.riv` 編譯（由 RD 負責）、不具備最終美感拍板權（由 PO 目視核定）、不承擔外包商用授權認證。
- **上游／下游：** 上游為 PO（視覺方向與目視拍板）；下游為 RD（Claude Code 資產入庫與合成程式）及 `scripts/art-pipeline/` 自動守門。
- **接收輸入：** Master PRD 貓咪基因與外觀規格、PO 視覺偏好、既有錨點圖 `ANCHOR_01_master_grayscale_cat.png`、後製驗證報告與預覽圖集。
- **必須交付輸出：** 定稿 Prompt（`PHASE-B-ART-PROMPTS-CATALOG.md`）、原圖（部分批次，另有大量由 PO 以 Gemini 網頁版生成）、總覽初檢報告、入庫派工包。
- **決策權限：** 僅限初篩建議；所有風格與定稿由 PO 目視拍板。
- **必須取得 PO 授權事項：** 風格選定、重繪裁定、豁免量化門檻（如 `SHINUAN-B1-01c` D7/D8）、入庫 PR 合併。
- **重疊責任：** 與 PO（手動操作 Gemini 網頁版生圖與目視把關）高度交錯；與 RD 在「後製參數／錨點微調（如 `SHINUAN-ART-03-REDRAW` 脖子錨點）」存在邊界摩擦。

### 角色 5：例外性程式碼 Dev／程式碼 Reviewer／交付補位（非預設，PO 專案裁定）
- **設定來源：** 個別任務 `po-decisions.md`（非預設制度；實證見 `SHINUAN-ART-DEV4` D1、`SHINUAN-ART-DEV3` D13、`SHINUAN-TEST-289` D10）
- **工作目標：** 當 Claude 週額度耗盡，或 Codex 改擔任 Dev 需要跨模型獨立 Reviewer 時，依 PO 書面裁定臨時補位。
- **負責範圍：** 僅限該次 `po-decisions.md` 明文授權之單一 PR（例如 PR `#286` 實作資產生命週期與閘門、PR `#283` 審查 Codex 開發的登錄冊遷移、PR `#293` 補寫交付摘要附錄）。
- **不負責範圍：** 不得未經 PO 裁定自行跳過總指揮紅線（「不寫程式、不審查、不做 QA」）。
- **重疊責任：** 與預設規則 `GUIDE-gemini-orchestrator.md` §0 及 `GEMINI.md` §2.2 存在明確例外張力（靠 `po-decisions.md` 單次覆寫）。

---

## 5. 實際工作流程（AS-IS 端到端拆解）

以下為 Gemini 在典型「功能開發／修正任務」中實際執行的 7 個步驟：

### 步驟 1：新工作階段開工與上下文重建
- **觸發條件：** PO 開啟新對話視窗（或跨電腦接手）並貼入 Issue／任務指示。（註：同視窗內空閒切換帳號可直接接續，不觸發本冷啟動步驟。）
- **實際動作：** 讀取 `<local-temp>/.gemini/GEMINI.md`、`<Dropbox>/ai-bridge/shinuan/00-START-HERE.md`、核對 Master PRD 標題列版本（僅前 3～5 行）、查詢目標 Issue／PR 與相關 `po-decisions.md`／`DISPATCHER.txt`。
- **必讀文件：** `GEMINI.md`（系統自動載入）、`AGENTS.md`（自動載入）、`00-START-HERE.md`、目標任務 `po-decisions.md`（按需讀手冊對應章節）。
- **使用工具：** `read_file`、`run_command`（`gh issue/pr view`、`git rev-parse`）、`invoke_subagent`（`flash`）。
- **輸入／輸出：** 輸入為 PO 訊息；輸出為目前任務狀態判讀與下一步計畫。
- **驗證條件：** Master PRD 為 `v2.1.33`；確認 `DISPATCHER.txt` 無雙派工人衝突。
- **不符處理：** PRD 版本不符或手冊未定義情況立即停工回報 PO。
- **是否需其他 AI／PO 介入：** 若資訊缺漏需 PO 補充。
- **重複現象：** **存在明顯重複讀取。** 每次開啟新視窗皆須重新載入規則並重掃 PR 留言與任務目錄。

### 步驟 2：需求澄清與規格／派工包編製
- **觸發條件：** 新功能或規格缺口需要落地。
- **實際動作：** 與 PO 討論並將裁決寫入 `po-decisions.md`；若涉及規格修訂，開獨立 worktree 走純文件 PR（內審 → Codex 外審 → PO 合併）；撰寫 `task-package.md` 與 GitHub Issue。
- **必讀文件：** 相關 `docs/specs/*.md`、`docs/decisions/ADR-*.md`、受影響程式碼摘要。
- **使用工具：** `read_file`、`write_file`、`run_command`（`git worktree`、`gh issue create`）。
- **輸入／輸出：** 輸入為 PO 自然語言需求；輸出為規格 PR、GitHub Issue、`task-package.md`、`po-decisions.md`。
- **驗證條件：** 規格與 Master PRD 數值零衝突；純文件 PR 通過 `check-shinuan-integrity.mjs` 與雙段審查。
- **不符處理：** 發現規格矛盾時停止並呈請 PO 裁決。
- **是否需其他 AI／PO 介入：** 需 PO 拍板需求與核准 R3-A；純文件 PR 需 Codex CLI 外審。
- **重複現象：** **存在。** 規格定案後，撰寫 `task-package.md` 與 `prompt-claude-dev.md` 常重複摘錄同一批條文與 D 項。

### 步驟 3：套範本產出開發派工單並執行一致性檢查
- **觸發條件：** PO 核准 R2 範圍與派工。
- **實際動作：** 複製 `TEMPLATE-prompt-claude-dev.md`、填入 `{{...}}`（含基準 SHA、規格定位表行號、grep `PITFALLS.md` 填入相關踩雷）、保留所有 `<!-- FIXED:... -->` 區塊不動，執行 `node <Dropbox>/.../scripts/check-dispatch-consistency.mjs <派工單>`。
- **必讀文件：** `TEMPLATE-prompt-claude-dev.md`、`FIXED-BLOCKS.md`、`PITFALLS.md`、`GUIDE-gemini-orchestrator.md` §0.2。
- **使用工具：** `read_file`、`write_file`（常委派 `flash` 子代理）、`run_command`。
- **輸入／輸出：** 輸出 `prompt-claude-dev.md` 與 `DISPATCH-CHECK: PASS`。
- **驗證條件：** `check-dispatch-consistency.mjs` 回傳 `PASS`（0 未填欄位、固定區塊逐字吻合、規格定位表 SHA／行號正確、相關踩雷已填）。
- **不符處理：** 修正派工單重跑，未 PASS 不得派工。
- **是否需其他 AI／PO 介入：** 視總指揮或手動模式，由 Gemini 背景呼叫 `claude.exe -p` 或交 PO 貼啟動句給 Claude。
- **重複現象：** **存在。** 每輪修正（R2／R3）仍需重組規格定位表與核對 Head SHA。

### 步驟 4：監控 Claude 交付與處理阻塞／待 PO 裁定
- **觸發條件：** Claude 背景指令結束或 PO 貼回 Claude 3 行回報。
- **實際動作：** 讀取 `dev/blocked-questions.md`（若有）或 `dev/delivery-summary.md`；確認 `delivery-summary.md` 已全文留言上 PR、確認 `## 待 PO 裁定` 是否為「無」、核對 D 對照表與實測結果。
- **必讀文件：** `dev/blocked-questions.md`、`dev/delivery-summary.md`、`po-decisions.md`。
- **使用工具：** `read_file`、`run_command`（`gh pr view`）、`invoke_subagent`（`flash`）。
- **輸入／輸出：** 若遇阻塞或 `## 待 PO 裁定` 非「無」，寫入 `templates/gemini-questions.md` 呈 PO；若無阻擋則進入步驟 5。
- **驗證條件：** 無未解阻塞、交付摘要全文已上 PR、Head SHA 與 PR 一致、未觸碰禁區。
- **不符處理：** 缺 `## 待 PO 裁定` 節或漏上鏈則退回要求補齊；涉及規格異議則停工等 PO 裁定。
- **是否需其他 AI／PO 介入：** 需 PO 裁定所有阻塞與規格爭議；裁定後轉寫 `po-decisions.md` 並於 PR 留言。
- **重複現象：** **存在。** Gemini 核對一次交付摘要，後續 Codex 與 Copilot 仍會再次核對部分項目。

### 步驟 5：串接 Codex CLI 外部 Code Review（含最多 3 輪修正循環）
- **觸發條件：** 開發交付就緒、無未解阻塞與待 PO 裁定。
- **實際動作：** 依 `TEMPLATE-prompt-code-review.md` 產出審查派工單，背景執行 `run-codex-review.ps1`（自動先跑一致性檢核、呼叫唯讀 Codex 審查、驗證署名、全文貼上 PR）。讀取審查結論：
  - 若有 Blocking 或 Non-blocking（且未滿 3 輪）：依 2026-12-08 裁定，直接產修正派工單送 Claude 修正後重審（僅在 Claude 附理由主張某 Non-blocking 不應改時才停下問 PO）。
  - 若 `APPROVED` 且 `Blocking: 0`、`Non-blocking: 0`：進入步驟 6。
- **必讀文件：** `TEMPLATE-prompt-code-review.md`、`GUIDE-codex-cli-review.md`、`review/codex-review-*.md`。
- **使用工具：** `write_file`、`run_command`（背景執行 `run-codex-review.ps1`）。
- **輸入／輸出：** 輸出 `prompt-code-review*.md`、`codex-review-*.md` 與 PR 留言。
- **驗證條件：** 結尾 4 行 `REVIEW-RESULT` 為 `APPROVED`、`Blocking: 0`、`Non-blocking: 0`、Head SHA 吻合、SIGN v3 署名正確。
- **不符處理：** 缺署名通知 PO（不得代簽）；額度用盡停下問 PO 是否改手動 ChatGPT 網頁版；超過 3 輪停下問 PO。
- **是否需其他 AI／PO 介入：** Codex CLI 執行審查；修正循環需 Claude；異常／滿輪需 PO。
- **重複現象：** **明顯存在。** 每次 Head SHA 變更皆須重走完整審查派工與複審（曾於 PR `#180` 累積達 9 輪）。

### 步驟 6：串接兩部分獨立 Copilot QA
- **觸發條件：** Codex CLI 對最新 Head SHA 判定 `APPROVED`（0 Blocking / 0 Non-blocking）。
- **實際動作：** 依 `TEMPLATE-prompt-copilot-qa.md` 與 `TEMPLATE-prompt-copilot-qa-partB.md` 產出三份派工單（Main / PartA / PartB），確保禁區檢核使用 `gh pr view --json files,changedFiles`、排除 `dev/` 核對項以避免自相矛盾，背景執行 `run-two-part-qa.ps1`（自動張貼派工單上 PR、切換沙盒與指定模型、產生 `digest/` 摘要、核對模型與額度、還原設定）。
- **必讀文件：** `TEMPLATE-prompt-copilot-qa.md`、`TEMPLATE-prompt-copilot-qa-partB.md`、`GUIDE-two-part-copilot-qa.md`、`qa/qa-report.md`、`qa/copilot-quota.md`。
- **使用工具：** `write_file`、`run_command`（背景執行 `run-two-part-qa.ps1`）。
- **輸入／輸出：** 輸出三份 QA 派工單、PR 留言、`qa-report.md`、`copilot-quota.md`。
- **驗證條件：** 腳本退出碼 `0`、`QA-RESULT` 為 `PASS`、Head SHA 與已 `APPROVED` 審查為同一 commit、署名完整、全文已留言 PR。
- **不符處理：** 若 `FAIL`／`INCOMPLETE` 且須改碼，退回步驟 4/5 修正並重走 `Review → QA`；若腳本報退出碼 6（模型不符）／7（Head 漂移）／9（設定未還原）或 `QUOTA-ALERT.txt`，立即停止通知 PO（該輪不得作證據）。
- **是否需其他 AI／PO 介入：** Copilot 執行 QA；異常或豁免（例如免 Part B、免實機 QA）須 PO 裁定。
- **重複現象：** **存在。** Dev 自測、Codex 審查、Copilot QA Part A 常重複執行相同測試套件（`pnpm test`、`tsc`、守門腳本）。

### 步驟 7：呈報 PO 依 R3-A 裁定並代執行 Merge
- **觸發條件：** 同一最終 Head SHA 同時完成獨立 Review `APPROVED` 與獨立 QA `PASS`（或 PO 具名書面豁免例外）。
- **實際動作：** 以 3 行摘要回報 PO 並附第 4 行授權句格式提示；待 PO 下達完整 R3-A 授權句（含「授權合併」＋PR 編號＋Head 前 7 碼以上）後，代為執行 `gh pr merge <PR> --merge --match-head-commit <SHA>`，並移除暫存 worktree、確認踩雷是否需新增至 `PITFALLS.md`。
- **使用工具：** `run_command`（`gh pr merge`、`git worktree remove`）。
- **驗證條件：** 遠端 PR 狀態為 `MERGED`，`master` 同步。
- **不符處理：** 授權句要素不全時不得執行 Merge，須請 PO 補全。
- **是否需其他 AI／PO 介入：** 必須由 PO 親自下達 R3-A 授權。
- **重複現象：** 低（僅結案同步）。

---

## 6. 現有治理與防錯機制盤點

等級定義：`A`＝已有正式規定且有實際執行證據｜`B`＝已有正式規定但執行不完整｜`C`＝已有正式規定但未找到執行證據｜`D`＝沒有正式規定但實際有執行｜`E`＝目前不存在｜`U`＝無法確認。

| # | 機制名稱 | 等級 | 規則來源與 AS-IS 實證說明 |
| --- | --- | --- | --- |
| 1 | **需求澄清** | **A** | `AGENTS.md` §2、`CLAUDE.md` §3、每任務 `po-decisions.md`、`templates/gemini-questions.md`（Q1～Q23 已結案歸檔）。大量任務均有完整 `D1～Dn` 裁定紀錄（如 `SHINUAN-ADOPT-HUB-01`、`SHINUAN-TEST-288/289`）。 |
| 2 | **派工前審查（派工單一致性與固定區塊檢核）** | **B** | 正式規定見 `GUIDE-gemini-orchestrator.md` §0.2、`check-dispatch-consistency.mjs`。腳本對範本固定區塊與行號有實際執行證據；**但執行不完整**：`SHINUAN-ART-DEV4`（PR `#286`）派工單引用不存在的 `task-package.md` 且驗收條件與規格自相矛盾，直到 Codex R2 才抓出；`SHINUAN-ART-03-REDRAW` 派工包與派工單基準 SHA 不一致。 |
| 3 | **主動質疑及反駁（開工前 Design 批判審查）** | **B** | 正式規定見 `TEMPLATE-prompt-claude-dev.md` 紅線第 4 點與 `GEMINI.md` §8A 第 7 項（**注意：`CLAUDE.md` 本體未寫入 `blocked-questions.md` 強制條款**）。實際產出過 42 份 `blocked-questions*` 檔（如 `SHINUAN-S1-02` 3 輪停工、`SHINUAN-ADOPT-HUB-01`）；**但執行不完整**：`SHINUAN-BUG-QA-P1-01` 自承派工前未落實而事後補提、`SHINUAN-TEST-288`/`#289` 未於開工前查出基準測試／AC 衝突、`SHINUAN-ART-03-REDRAW` R3 直到 `developer` 動工後才發現 Rive `pelvis.x` 無自動復原。 |
| 4 | **技術可行性檢查** | **B** | 規定納入派工前批判審查與 Spike 任務（`spike/issue-121`、`spike/issue-122`、`SHINUAN-SPIKE-RIVE-DATABINDING-01`）。對重大架構有做 Spike，但日常任務常在開發中途才撞上技術限制（如 `SHINUAN-UX-ADOPT-REVAMP` 發現 Android 卡片是 Kotlin 而非 TS、`SHINUAN-TEST-288` 發現基準 7 筆 `tsc` 錯、`SHINUAN-VS-ANDROID-HERMESC-01` 發現主工作區空白路徑導致建置失敗）。 |
| 5 | **規格完整性檢查** | **B** | 有 `PHASE-A/B-SPEC-MAP.md`、純文件 PR 雙段審查、`check-shinuan-integrity.mjs`。但跨文件同步與需求覆蓋仍有缺漏（如 `SHINUAN-ADOPT-CLEANUP-01` PR `#281` 漏列多處死碼與 6 畫面致 4 輪整理；`SHINUAN-ART-DEV3` 另補勘誤 PR `#284`）。 |
| 6 | **開工 Gate** | **B** | 規定須有 PO 核准的 `po-decisions.md`、核對 PRD v2.1.33、通過 `check-dispatch-consistency.mjs`、AI Manager 完成開工前審查無阻塞才動工。多數任務有遵守，但存在未先跑基準測試就開工（`#288`/`#289`）及 `SHINUAN-BUG-QA-P1-01` 跳過開工前質疑之紀錄。 |
| 7 | **依賴關係檢查** | **B** | `AGENTS.md` §4.2 嚴禁未授權安裝依賴（執行嚴格）；但**任務間與檔案間依賴檢查不完整**，例如 `#274` 合併後造成 `#288`/`#289` 基準測試失敗、`#283` 整併時與 `#274`/`#282` 發生 3 項 Blocking 遺漏。 |
| 8 | **RD 自測** | **A** | `AGENTS.md` §5、`TEMPLATE-prompt-claude-dev.md` 強制要求交付摘要附實際指令與輸出並聲明「自測不等於獨立 QA」，且全文貼上 PR。近期 PR（`#286`、`#290`、`#293`、`#295`、`#296`）均有實證。 |
| 9 | **獨立 QA** | **B** | 正式規定見 `AGENTS.md` §6（Code Review `APPROVED` 後於 detached worktree 實測 `PASS`）、`run-two-part-qa.ps1`。部分 PR 有完整執行（如 `#175`、`#180`），但近期多筆 PR 因額度、環境或性質獲 PO 書面豁免為「Part A only」（`#290`、`#293`）或「免獨立 QA」（`#279`、`#283`、`#286`），且實機 S21 獨立 QA（`#265`）尚未完成。 |
| 10 | **自主探索與破壞性測試** | **E** | 現行派工範本、總指揮手冊與 QA Runbook **均無**正式的自主探索性測試（Exploratory Testing）或破壞性測試（Destructive / Chaos / Fuzz Testing）流程與驗收門檻；QA 僅按派工單 AC 清單逐條驗證。 |
| 11 | **內部 Review（Gemini 純文件內審）** | **A** | `GEMINI.md` §5、§8C 規定 Gemini 自開純文件 PR 先以全新 `conversationId` 獨立內審並全文上鏈；PR `#295`（R1 抓出 B-01 → R2 `APPROVED`）、PR `#284` 均有實證。 |
| 12 | **外部 Review（Codex CLI / ChatGPT）** | **A** | `FIXED-BLOCKS.md` ROLES v2、`GUIDE-codex-cli-review.md`、`run-codex-review.ps1`。近期 PR（`#180`、`#284`、`#286`、`#290`、`#293`、`#295`）皆有自動上鏈之外部審查實證與實際攔截缺陷紀錄。 |
| 13 | **Blocking 管理** | **A** | `FIXED-BLOCKS.md` `REVIEW-COMPLETE v1`、`GUIDE-gemini-orchestrator.md` §4（任何 Blocking 或 Non-blocking 皆不送 QA，回 Claude 修正最多 3 輪，除非 Claude 附理由反駁呈 PO；修碼致 SHA 變更須重走 Review→QA）。在 `#180`、`#286`、`#293`、`#295` 均有嚴格執行紀錄。 |
| 14 | **PO 驗收（R3-A Merge 核准與目視把關）** | **A** | `AGENTS.md` §4.1、`GUIDE-gemini-orchestrator.md` §5.1（含「授權合併」＋PR 編號＋Head 前 7 碼）。所有合併 PR 均經 PO 核准；美術重繪（`#296` R1～R3）亦由 PO 目視把關。 |
| 15 | **帳號切換與工作交接** | **B** | 有 `DISPATCHER.txt`（雙派工互斥）與檔案交接制（`po-decisions.md`、`00-START-HERE.md`）。**2026-12-21 實測勘誤：** 本機同對話視窗內切換 Gemini 帳號可延續本機對話紀錄不失憶；但**跨對話視窗交接**仍無專責自動快照機制，開新視窗時須手動重讀入口檔與任務目錄，容易遺漏未入檔的討論脈絡。 |
| 16 | **上下文恢復** | **B** | 有 `00-START-HERE.md`「用到才讀」規則、`<Dropbox>/tasks/<TASK-ID>/` 檔案沉澱與 `GEMINI.md` §8 Pre-Flight Checklists；但實際恢復高度依賴人工／Agent 重讀大量長檔，且一旦某項裁定只留對話未同步進 `task-package.md`（如 `SHINUAN-ART-03-REDRAW` SHA 落差），新視窗即可能讀到舊基準。 |
| 17 | **模型選擇及額度管理** | **B** | 正式規定完整：Gemini 分流（`flash`/`flash_lite`/`inherit`）、Claude `--model sonnet`＋15 萬 token 自動壓縮（`settings-fix.json`）、Copilot `mai-code-2-flash`/`mai-code-2`＋`copilot-quota.md`＋`QUOTA-ALERT.txt`。**但執行與觀測不完整**：Gemini 本身無 Token／額度計量紀錄（`UNKNOWN`），且 Claude 仍發生週額度耗盡導致中途須由 Gemini 依 D10 補位（PR `#293`）或改派（PR `#286`）。 |

---

## 7. 實際工作能力矩陣（22 項工作 × 9 維度）

> 信心水準：`高`＝有多次正反面實證；`中`＝有部分實證但樣本有限；`低`＝缺乏直接實證或高度依賴環境條件。

| # | 工作項目 | 1. 模型本身能力 | 2. 環境支援 | 3. 工具與權限 | 4. 成功案例 | 5. 失敗／返工案例 | 6. 需其他 AI 協助？ | 7. 適合主責？ | 8. 額度與協調成本 | 9. 證據來源與信心水準 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **產品規劃與需求分析** | 強（自然語言結構化、邏輯拆解） | 支援 | 具備（讀寫規格、問 PO） | `PHASE-A/B-SPEC-MAP.md`、`SPEC-ADOPT-01`、`ADR-001`～`008` | `SHINUAN-ADOPT-HUB-01` 初版漏定 Android 7 層渲染器與文案衝突；`SHINUAN-S1-02` 3 輪 `blocked-questions` | 需 PO 拍板；常需 Claude 開工前批判審查補工程盲點 | **適合**（與 PO 共創） | 中（反覆澄清對話消耗主模型額度） | `docs/specs/`、`blocked-questions.md`（**高**） |
| 2 | **Game Design** | 中～強（規則推演、系統設計） | 支援 | 具備（受 PRD 數值保護紅線限制） | Phase A/B 系統規格拆解、領養與育兒房流程設計（`SPEC-ADOPT-01`） | 數值公式不得自行微調；細部互動邊界常需 PO 補裁（`D1～D21`） | 需 PO 核定核心體驗與平衡 | **適合協助／起草，PO 主責決策** | 中 | `AGENTS.md` §2、`SPEC-ADOPT-01`（**高**） |
| 3 | **UI/UX 設計** | 中（能整理 Token、流程線框、配色對比規格） | 部分支援（無專業 Figma/設計軟體操作） | 具備（文字規格、生圖參考、讀圖） | `#127` `SHINUAN-UI-STYLE-01` 產出 `ui-tokens.v1.json`、選字型 `jf open 粉圓 2.1`、PO 選定 `4A.png` | 早期白字配珊瑚按鈕對比僅 `2.08:1`～`2.41:1` 未達 WCAG，後改 `#3A281E`；`4B` 風格遭淘汰 | 需 PO 審美拍板；需 RD 實作與截圖驗證 | **適合規格與 Token 整理，不適合精細視覺完稿** | 中～高（生圖＋多輪修正） | `#127`、`content/ui/ui-tokens.v1.json`（**高**） |
| 4 | **美術設計及素材生成** | 中（擅寫英文 Prompt 與構圖規範；生圖一致性受底層生圖模型限制） | 部分支援（`image-generator` 易遇 429；跨圖一致性難控） | 具備 `image-generator`（Nano Banana），但無向量／骨骼／PS 精修工具 | `shared_variants` 72 筆、`exotic_flat_face` 8 筆（`antigravity-generate-image`）；全批次 Prompt 目錄（PR `#295`） | `SHINUAN-ART-PILOT` 頻繁 429 與 4 腳問題；`#107` 6 隻腳；`#259` 遮罩重疊 44,035px；`#260` PR `#296` 3 輪重繪退件 | **高度需要**：PO 手動用 Gemini 網頁版補生圖（122 筆）＋Node 後製腳本＋RD 合成驗證 | **適合 Prompt 與管線規格；不適合單獨主責高一致性量產美術** | **極高**（多輪重繪、去背、審圖） | `assets/registry/`、`SHINUAN-ART-01/02/03-REDRAW`（**高**） |
| 5 | **動畫與視覺品質評估** | 中（看靜態總覽圖可抓明顯構圖／對位錯誤；**無法感知連續幀流暢度與手感**） | 弱（無即時 App／Rive 播放視窗） | 僅能 `read_file` 看靜態截圖／聯絡表 | PR `#296` 透過總覽預覽圖追蹤 R1～R3 姿勢問題 | 無法在入庫前察覺實機動態雜訊（PR `#180` 橫直向與呼吸雜訊）或動態關節穿幫 | 必須依賴 `rive:screenshot`、Playwright、S21 錄影與 **PO 目視** | **不適合主責**（僅能初篩靜態聯絡表） | 高（讀圖吃上下文） | PR `#180`、`#296`、`GEMINI.md` §6.5（**高**） |
| 6 | **技術架構設計** | 中～強（能擬定 ADR、介面契約、分層設計） | 支援 | 具備（可讀程式碼與檔案） | `ADR-001`～`008`、`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`ART-ASSET-REGISTRY.md` | 部分設計脫離實作細節（如 `SHINUAN-UX-ADOPT-REVAMP` 未察覺 Android 卡片為 Kotlin；`SHINUAN-ART-DEV1` schema 無法在 `ajv strict` 編譯） | 必須由 Claude（AI Manager）與 Codex 做實作可行性檢核 | **適合起草 ADR 與契約，需 RD 共同定案** | 中 | `docs/decisions/`、`blocked-questions.md`（**高**） |
| 7 | **工程派工及任務拆解** | 強（結構化拆單、寫 AC、對照規格） | 支援 | 具備（範本、`check-dispatch-consistency.mjs`、`PITFALLS.md`） | Phase A/B 拆單、多數常規任務（`#175`、`#290`、`#295`） | `SHINUAN-ART-DEV4` 派工單自相矛盾且引用不存在 `task-package.md`；`#269` 漏列多處死碼；`#260` 派工包 SHA 未同步 | 需 AI Manager 開工前批判審查補齊工程視角 | **適合主責（需強化基準碼核對）** | 中～高（大量範本與規格定位表維護） | `tasks/`、PR `#281`/`#286`/`#290`（**高**） |
| 8 | **Repository 深度分析** | 強（可平行派 `flash` 子代理大量檢索） | 支援 | 具備（`read_file`、`run_command`、`git`） | 本次 AS-IS 盤點、PR `#283` 審查抓出 3 項跨腳本 Blocking | 派工階段常為省額度只讀規格未深查全倉呼叫端，導致遺漏（如 `#269` 死碼、`#288` 基準 `tsc` 錯） | 可獨立完成，但大範圍深查需派 `flash` 分流 | **適合**（搭配子代理） | 中（善用 `flash` 可降成本） | PR `#283`、`#288`、`#297`（**高**） |
| 9 | **程式開發及除錯** | 中～強（具備完整寫碼與跑測試能力，屬「能力具備但治理限制不使用」） | 支援 | 技術具備；**治理上總指揮手冊 §0 明禁寫程式**（僅 PO 例外授權可行） | `SHINUAN-ART-DEV4`（PR `#286`）工具與狀態機實作最終通過 Codex R3 | PR `#286` 初版漏掉非 `formal` 但有 `runtimeRef` 資產進 `production` 閘門（Codex R1 B1） | 需 Codex CLI 獨立審查；常態由 Claude 擔任 Dev | **不適合主責**（與總指揮／規格角色衝突） | 高（寫碼＋除錯拉長主視窗上下文） | `GUIDE-gemini-orchestrator.md` §0、PR `#286`（**高**） |
| 10 | **跨模組影響分析** | 中～強（讀碼追蹤能力足夠，但仰賴是否主動展開查核） | 支援 | 具備（終端機搜尋與子代理） | PR `#283` 審查發現 `s4b.mjs`、`build-plan.mjs`、Schema 跨檔問題 | 寫派工單時多次漏查跨模組測試連動（如 `#274` 影響 `#288`/`#289`、`#269` 影響 `view-model-drift.test.ts`） | 需 Claude（實作端）與 Codex（審查端）複查 | **適合協助，不宜單點保證** | 中 | PR `#281`/`#283`/`#288`（**高**） |
| 11 | **測試設計及執行** | 中～強（能設計 AC、驗收矩陣，也能在終端機跑測試） | 支援（本機 Node／Vitest；無 S21 實機自動操控） | 技術具備；**治理上總指揮不得做 QA** | 設計 Phase A/B 驗收矩陣、`TC-B1-*` 規格；純文件 PR 內審跑守門腳本 | 曾將「需讀 `dev/` 的 AC」誤寫進禁止讀 `dev/` 的 QA 派工單，造成規則自鎖（促成 2026-12-02 強化規定） | 獨立執行必須由 Copilot QA 或 Claude `qa` 承擔 | **適合設計驗收規格；不適合執行獨立 QA** | 中 | `GEMINI.md` §5、§8B（**高**） |
| 12 | **自主探索與破壞性測試** | 中（模型具發想異常案例能力，**屬具備能力但專案未使用**） | 部分支援（僅限 CLI／腳本，無實機探索 UI 操作） | 具備終端機與 `browser` 子代理（未納入流程） | **無實際案例** | 無（尚未導入） | 需專門 QA 機制、Playwright／Fuzz 腳本或人類實機探索 | **不適合主責** | 高 | 現行範本與手冊均無此節（**高**） |
| 13 | **Code Review** | 中～強（邏輯與規格對照細緻） | 支援 | 具備（`git diff`、`gh pr`）；**治理上明禁主審 Claude 程式碼 PR** | PR `#295` 內審抓出 `P-05` 誤貼；PR `#283` 例外審查 Codex 程式碼 3 輪抓出 3 項實質 Blocking | 若審自己寫規格的 Claude 程式碼會產生「同一大腦盲點」（PO 2026-11-28 禁令）；PR `#286` 自寫派工單自相矛盾 | 程式碼 PR 必須由外部模型（Codex CLI／ChatGPT）審查 | **僅適合純文件內審或跨模型例外審查；不適合常態審程式碼** | 中～高 | `GEMINI.md` §2.2、PR `#283`/`#295`（**高**） |
| 14 | **PRD／SPEC／Design 一致性稽核** | 強（長文件交叉對照與條文比對） | 支援 | 具備（可同時讀 PRD、SPEC、ADR、程式碼） | PR `#295` 整編全批次 Prompt 目錄；多次規格勘誤 PR（`#37`、`#45`、`#67`、`#79`、`#204`、`#238`） | 偶有修訂後漏同步衍生文件（`SHINUAN-ART-03-REDRAW` `task-package.md` 未更新 SHA） | 需 Codex 外審作第二道獨立交叉核對 | **適合主責** | 中 | `docs/specs/`、PR `#295`（**高**） |
| 15 | **實際 App 操作及視覺驗證** | 弱～中（只能判讀靜態截圖，無法親自滑動感受延遲、動畫節奏或裝置相容性） | 弱（Web 可透過 `browser` 子代理但未常態用；**Android S21 實機無法直接視覺操作**） | 無 Android 互動 UI 操控工具 | 僅檢視 Playwright／`art:preview` 靜態預覽圖集 | PR `#180` 實機直橫向與呼吸雜訊、PR `#296` 3 輪姿勢視覺瑕疵皆無法靠 Gemini 單獨事前排雷 | **必須依賴** Playwright、S21 實機測試腳本、Copilot QA 與 **PO 目視** | **不適合主責** | 高 | PR `#180`、`#296`、`PITFALLS.md`（**高**） |
| 16 | **GitHub Issue／PR 管理** | 強 | 支援 | 具備 `gh` CLI（單帳號 `blissjoy`，受 R2/R3-A 授權規範） | 大量建立 Issue、張貼派工單上鏈、於 PO 授權後執行 `--match-head-commit` Merge | 曾有本機 UTF-8 編碼陷阱（已用 `<local-temp>/.gemini/scratch/` `--body-file` 規避） | Merge 必須由 PO 授權 | **適合主責**（配合腳本自動化） | 低～中（派 `flash` 查核更省） | `GEMINI.md` §6、§7（**高**） |
| 17 | **專案進度管理** | 中（單次盤點準確，但**跨工作階段無持久記憶**） | 部分支援（靠 GitHub 與 Dropbox 檔案重建） | 具備（查 `gh`、讀 `tasks/`） | Phase A/B 任務拆解與多輪推進紀錄 | 跨日／開新視窗需重讀大量紀錄，易遺忘未寫入檔案的口頭共識 | 需 PO 掌握最終優先序與方向 | **適合協助彙整，不宜單獨充當持久 PM** | 中（重建上下文耗額度） | `00-START-HERE.md`、`tasks/`（**高**） |
| 18 | **文件管理** | 強 | 支援 | 具備（讀寫、守門腳本、雙段審查流程） | `PHASE-B-ART-PROMPTS-CATALOG.md`（PR `#295`）、`PHASE-A/B-SPEC-MAP.md`、多份勘誤 PR | 曾發生文件與現況飄移（如 `CLAUDE.md` 仍寫 ChatGPT 預設 Reviewer 而 Dropbox 已改 Codex；`task-package.md` 未隨 D07 更新） | 純文件 PR 需 Codex 外審 | **適合主責** | 低～中 | PR `#284`/`#295`、`CLAUDE.md` 對照（**高**） |
| 19 | **自動化及例行工作** | 中（能設計與呼叫自動化腳本，但**由 LLM 親自跑例行瑣事極不划算**） | 支援（PowerShell／Node 腳本） | 具備（`run_command` 呼叫 `scripts/*.ps1` / `*.mjs`） | `run-codex-review.ps1`、`run-two-part-qa.ps1`、`check-dispatch-consistency.mjs` 串接（PR `#175` `VERIFIED`） | 人工反覆套範本、貼留言、對 SHA 仍耗掉大量主模型回合；PR `#286` 人工填派工單出錯 | 應儘量下沉給確定性 Script / CI | **適合設計腳本，不適合用主模型人工重複執行** | 高（若未腳本化） | `00-START-HERE.md`、`GUIDE-gemini-orchestrator.md`（**高**） |
| 20 | **長時間自主執行** | 中（受限於上下文膨脹、額度與治理人工中斷點） | 部分支援（背景指令通知機制可行，不輪詢） | 具備（`run_command` 背景執行＋系統喚醒通知） | PR `#175` 正常路徑串接 `VERIFIED` | `GUIDE-gemini-orchestrator.md` 頁首仍標記「QA FAIL → 修正 → 重審」循環僅 `PARTIALLY VERIFIED`；遇額度上限、PO 裁定或異常退出碼即中斷 | 需 PO 在每個異常／裁定節點介入 | **僅適合有限度自動串接（上限 3 輪），不適合無人看守長跑** | 高 | `GUIDE-gemini-orchestrator.md` §0（**高**） |
| 21 | **跨 AI 協調** | 中～強（熟悉各 AI 契約與邊界） | 部分支援（全靠檔案／GitHub／CLI 腳本中介，無原生訊息匯流排） | 具備（Dropbox + `gh` + CLI 腳本） | 跨 Gemini / Claude / Codex / Copilot 完成多數 Phase B PR | 協作鏈過長（4 個 AI + PO），任一環節缺漏（如缺署名、SHA 漂移、額度耗盡）皆造成多輪等待與返工（PR `#180` 27 留言、9 輪 Review、4 輪 QA） | 高度依賴 PO 作為最終仲裁與備援拍板者 | **適合在簡化流程後協助協調，現行 4-AI 鏈協調成本過高** | **極高** | PR `#180`、`#283`、`#293`（**高**） |
| 22 | **帳號切換後的任務接續** | 中（有檔案就能接，但失去隱性語境） | 弱（無原生存檔／工作階段遷移） | 依賴讀取 Dropbox 與 GitHub 檔案重建 | 可在切換後依 `00-START-HERE.md` 與 `po-decisions.md` 繼續推進 | 新視窗須重讀規則與長歷史，若前次未將中間脈絡寫入檔案則語境斷裂，且耗費額度重掃 | 需 PO 告知目前進度與未入檔脈絡 | **被動支援，非優勢項目** | 中～高（每次切換皆付冷啟動成本） | `00-START-HERE.md`、`GEMINI.md`（**高**） |

---

## 8. 實際執行證據（代表性任務實證）

### 8.1 最近 5 個已完成代表性任務（覆蓋順利完成、返工、跨 AI 協作與例外補位）

| # | 任務 ID / Issue / PR | 協作模式與類型 | 原始需求與 Gemini 工作內容 | 交付結果（Commit / Merge SHA） | 發現問題與返工原因 | 可驗證證據 |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | **`SHINUAN-DOCS-294`**<br>Issue `#294` / PR `#295` | **純文件・順利收斂**<br>Dev=Gemini<br>內審=Gemini 獨立子代理<br>外審=Codex CLI | 將 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md` 整編為涵蓋 `#260`/`#275`/`#250`/`#230`/`#211` 之單一最終版並去除本機路徑。Gemini 建任務包、開獨立 worktree 編寫文件、派全新 `conversationId` 獨立內審並送 Codex 外審。 | Merged（`fb13788895`）；Head `87c723bd3c`（2 commits：`b778e5d`、`87c723b`） | 內審 R1 抓出 B-01：`P-05` 備註誤貼於 `P-04` 下方。單筆 commit 修正後，內審 R2 `APPROVED`、Codex R1 `APPROVED`（0/0），順利合併。 | `blissjoy/shinuan#294`、PR `#295`；`<Dropbox>/tasks/SHINUAN-DOCS-294/{task-package.md,dev/delivery-summary.md,review/internal-review-report.md,review/codex-review-r1.md}` |
| **2** | **`SHINUAN-TEST-289`**<br>Issue `#289` / PR `#293` | **測試修復・跨 AI 協作＋額度耗盡接力＋返工**<br>Dev=Claude（`sonnet`）＋Gemini 依 D10 補附錄<br>Rev=Codex CLI<br>QA=Copilot（Part A only） | 修復 `#288` 揭露之 master 基準測試失敗（`source-guard` U-9、`cat-rive-bridge` AC-1、`art-registry-migrate` 暫存檔與 `HEAVY_TIMEOUT`）。Gemini 寫派工單、協調 PO `D08`～`D11`、在 Claude 週額度耗盡後依 D10 補寫交付摘要附錄，並觸發 Copilot Part A。 | Merged（`36facb77cb`）；Head `9dff0b6492`（1 commit；7 檔 `+35/-12`） | ① 開工前 Claude 未產出 `blocked-questions.md`，交付後因既有 symlink 測試出現 `1 skipped` 違反 AC-6（`0 skipped`）及自訂欄位未定案遭 Codex R1 退件（PO 補 `D08`/`D09`）；② 補裁定後交付摘要未同步更新 D 對照表，且 Claude 週額度已耗盡，遭 Codex R2 退件，改由 Gemini 依 `D10` 補附錄始過 Codex R3；QA 獲 PO 豁免免跑 Part B。 | `blissjoy/shinuan#289`、PR `#293`；`<Dropbox>/tasks/SHINUAN-TEST-289/{dev/delivery-summary.md,review/codex-review-r1.md,review/codex-review-r2.md,qa/orchestrator.log}` |
| **3** | **`SHINUAN-TEST-288`**<br>Issue `#288` / PR `#290` | **測試補強・跨 AI 總指揮串接＋中途停工擴權**<br>Dev=Claude（R2 由 Manager 親改）<br>Rev=Codex CLI<br>QA=Copilot（Part A only） | 補齊 `compositing.test.ts` `ASSET_DIRS`（2→5）與 `cat-compositor-pattern-coverage.test.ts` `120_000ms` 時限。Gemini 擔任總指揮背景派工 R1/R2/R3、協調 PO `D04`/`D05`、切出 `#289` 並啟動 Copilot Part A。 | Merged（`2677a8bf1a`）；Head `c43f577bc1`（1 commit；5 檔 `+27/-17`） | ① R1 開工前未預先查出基準已有 7 筆 `tsc -p tests` 錯誤，中途需 PO `D04` 擴權至 5 檔；② 修完 TS 後全量測試遇 3 項既有基準失敗，Manager 寫 `blocked-questions.md` 停工，由 PO `D05a` 豁免另開 `#289`；③ R2 由 AI Manager 繞過 `developer` 親改檔案，PO `D05b` 事後追認。Codex R1 `APPROVED`（0/0）；Copilot Part A `PARTIALLY VERIFIED`（17/18 exit 0，耗 2.2 點）。 | `blissjoy/shinuan#288`、PR `#290`；`<Dropbox>/tasks/SHINUAN-TEST-288/{po-decisions.md,dev/PROGRESS.md,dev/blocked-questions.md,dev/delivery-summary.md,qa/copilot-quota.md}` |
| **4** | **`SHINUAN-ART-DEV4`**<br>Issue `#273` / PR `#286` | **架構工具・Gemini 例外擔任 Dev＋自寫派工單矛盾返工**<br>Dev=Gemini（D1 改派）<br>Rev=Codex CLI<br>QA=免獨立 QA（D1 例外） | 實作資產生命週期狀態機、`evaluateReleaseGate`（`dev`/`internal`/`production`）與 `ART-ASSET-LIFECYCLE.md`。PO `D1` 改派 Gemini 擔任 Dev。 | Merged（`b570e0bbde`）；Head `236ddccb6b`（2 commits：`f2407ac`、`236ddcc`；5 檔） | **Gemini 自身雙重缺陷造成 3 輪 Codex 審查：** ① R1 程式碼漏掉「非 `formal` 但有 `runtimeRef`」資產納入 `production` 閘門（Codex R1 B1）；② R2 修正後 Codex 抓出 Gemini 撰寫的審查派工單自述驗收條件與 `ART-ASSET-LIFECYCLE.md` §4.1 自相矛盾（R2 B1），且派工單引用的 `task-package.md` 根本不存在（R2 NB1）。修正後 R3 `APPROVED`。 | `blissjoy/shinuan#273`、PR `#286`；`<Dropbox>/tasks/SHINUAN-ART-DEV4/{po-decisions.md,dev/delivery-summary.md,review/codex-review-R1.md,review/codex-review-R2.md,review/codex-review-R3.md}` |
| **5** | **`SHINUAN-ART-DEV3`**<br>Issue `#272` / PR `#279` → `#283` → `#284` | **大型資料遷移・多 AI 角色互換＋多輪返工＋勘誤補單**<br>`#279`：Claude Dev / Codex Rev<br>`#283`：Codex Dev / Gemini Rev<br>`#284`：Gemini Dev / 內審+Codex | 既有清冊遷移至統一資產登錄冊與證據回填（`218→286` 筆）。PR `#279` 由 Claude 開發；與 `#274`/`#282` 整合之 PR `#283` 改由 Codex 開發、Gemini 擔任獨立 Reviewer（3 輪）；Gemini 另開 PR `#284` 補齊 DEV1 D10/D11 封存路徑勘誤。 | `#283` Merged（`2071179a9d`，Head `38551011fa`，21 commits，166 檔）；`#284` Merged（`21e6b55188`，Head `4c143dee8a`） | ① `#279` 期間發生 2 次 `blocked-questions.md`（transcript 未記生圖模型、掃描器命中 D7 字串），且揭露未經 PO 核准的同日覆寫與 D7 二次改寫；② `#283` Gemini 獨立審查抓出 3 項實質 Blocking：`s4b.mjs` 漏納 `pattern_masks`（B1）、`build-plan.mjs` 洗掉 36 筆換版歷史（B2）、未授權新增 CI workflow 與改 Schema 規則（B3），經 3 輪修正後 R3 `APPROVED`（0/0）；③ 另開純文件 PR `#284` 補勘誤。 | `blissjoy/shinuan#272`、PR `#279`/`#283`/`#284`；`<Dropbox>/tasks/SHINUAN-ART-DEV3/{po-decisions.md,dev/blocked-questions.md,dev/delivery-summary.md,review/gemini-review-pr283-R1.md,review/gemini-review-pr283-R2.md}` |

### 8.2 補充代表性返工案例（跨 AI 連鎖返工與美術視覺返工）

- **案例 6（跨 AI 極端多輪返工經典案）：`SHINUAN-RIVE-DATABIND-S21-2B`（Issue `#170` / PR `#180`，Merged `84eb8a9842`）**
  - **實況：** 共 **8 commits、27 則 PR 留言、PO 裁定 `D1`～`D11`、3 份 `blocked-questions`、Codex Review 9 輪（R1～R9）、獨立 QA 4 輪（R1～R2 Copilot `FAIL` → R3～R4 改派 Claude `qa` 子代理，R4 `PASS`）**。
  - **返工根因：** 實機螢幕方向（直向 vs 橫向）切換導致寫死的像素 ROI 座標落在畫面外（`PIT-001`～`PIT-004`）、短動畫被 `adb screencap` 漏拍（`PIT-005`）、直向 idle 呼吸雜訊淹沒動作差（`PIT-006`）、修正當輪退件時漏顧舊裁定或舊影格污染（`PIT-011`、`PIT-014`）。此案直接催生了 `FIXED-BLOCKS.md` 中的 `ENV-RERUN`、`DECISION-TRACE`、`REVIEW-COMPLETE` 與 `PITFALLS.md` 制度。
- **案例 7（美術重繪＋多輪視覺退件案，進行中）：`SHINUAN-ART-03-REDRAW`（Issue `#260` / PR `#296 [OPEN]`）**
  - **實況：** 因 `#250` 舊版 3 姿勢畫風不統一、空心領口與多餘球尾，PO `D01` 裁定全面重繪 21 張；入庫後仍歷經 **PO 目視 R1 → R2 → R3 三輪退件**（鏡像尾巴在頭側、坐姿垂肚、頭部未左傾致脖子切面外露、R2 頭壓胸口觸發 `PIT-024`），且期間發生 Gemini 派工包與派工單基準 SHA 不一致（`36facb77` vs `fb137888`）及 R3 動工後才發現 Rive `pelvis.x` 無自動復原。

---

## 9. 額度及工作效率分析

| 維度 | AS-IS 實際情況與證據 |
| --- | --- |
| **1. 哪些工作最消耗額度** | ① **長對話與多輪跨 AI 協調**（每輪審查／QA 退件皆須重組派工單、讀長報告、整理摘要回報 PO，如 PR `#180` 27 則留言）；② **開新視窗冷啟動**（每次開新視窗須重載規則與任務上下文；同視窗切帳號不失憶但長歷史會續帶給新帳號計費）；③ **大量美術檢圖與重繪迭代**（讀原圖極吃上下文；2026-12-08 後已改為子代理快檢＋主視窗只看 1 張總覽聯絡表）；④ **人工撰寫規格定位表與維護多份重疊交接檔**（`task-package.md`、`prompt-claude-dev.md`、`prompt-code-review.md`、`prompt-copilot-qa*.md`）。 |
| **2. 哪些工作存在重複分析或重複讀取** | ① **跨 AI 重複跑同一批檢查：** Dev 自測、Codex Review、Copilot QA Part A 常重複執行相同測試與守門指令；② **規格與 D 項重複抄錄：** `po-decisions.md`、`task-package.md`、`prompt-*.md`、PR 內文與 `delivery-summary.md` 的 D 對照表多次重述同一套需求；③ **跨視窗重讀：** 開啟新對話視窗時須重讀規則、PR 留言與任務紀錄；④ **修碼後全鏈重跑：** 任何 1 行修正致 Head SHA 變更即重走完整 Review→QA 派工流程。 |
| **3. 哪些工作因其他角色交付不完整而增加成本** | ① AI Manager 開工前未確實檢查基準測試或規格衝突（`#288`、`#289`、`SHINUAN-BUG-QA-P1-01`），導致開發後段停工或 Codex 退件重來；② 開發修正時未更新 `delivery-summary.md` 的 D 對照表或漏上鏈（`#293` Codex R2 B1）；③ Claude 週額度中途耗盡，迫使 Gemini 接手補附錄（`#293`）或接手寫碼（`#286`）；④ Codex 改任 Dev 時超範圍改 Schema／新增未授權 CI（`#283` B3）導致 3 輪審查。 |
| **4. 哪些工作因自身執行缺陷而造成返工** | ① 派工單引用不存在檔案且自述驗收條件與規格自相矛盾（PR `#286` Codex R2 B1/NB1）；② 派工包基準 SHA 與派工單不一致，且 PO 裁定後未回頭同步更新 `task-package.md`（`SHINUAN-ART-03-REDRAW`）；③ 拆單時漏查既有程式碼死碼與跨模組測試（`#269` PR `#281` 4 輪整理；`#288` 未先查基準 7 筆 `tsc` 錯）；④ 早期將禁讀 `dev/` 與需核對 `dev/` 的 AC 同時寫入 QA 派工單致自鎖；⑤ 純文件編修漏看段落貼錯位置（PR `#295` 內審 R1 B-01）。 |
| **5. 哪些工作可直接由 Script、CI 或非 LLM 工具完成** | ① 派工單變數替換、固定區塊注入、規格定位表行號擷取、Head SHA 同步與一致性檢核（目前僅檢核已腳本化，產生端仍多靠 LLM 手填）；② `PITFALLS.md` 關鍵字自動匹配貼入；③ GitHub PR 上鏈留言、D 對照表存在性檢查、署名格式與本機路徑檢查（部分已由 `check-dispatch-consistency.mjs` 與 `run-codex-review.ps1` 實作）；④ 美術像素去背、亮度／墨色／BBox／覆蓋率／三花零交集檢查與總覽聯絡表拼圖（已大部分由 `scripts/art-pipeline/` 與 `check-pattern-coverage.ts` 完成）；⑤ 基準測試、`tsc`、守門腳本與回歸檢查（可放入 GitHub Actions CI，減少人工／AI 派工前才踩雷）。 |
| **6. 帳號切換是否造成上下文遺失** | **視是否沿用同一對話視窗而定（2026-12-21 實測勘誤）：** ① **同對話視窗切換帳號：不會遺失上下文。** 因對話紀錄保存於本機磁碟，空閒時切換帳號可直接延續完整上下文（但長對話歷史會帶給新帳號計費，且首輪可能觸發雲端 Cache Miss）；② **開啟新對話視窗（或跨電腦）：會遺失上下文。** 僅能靠讀取 Dropbox 檔案與 GitHub 紀錄重建，凡未即時寫入 `po-decisions.md` 或 `task-package.md` 的討論細節與美感微調脈絡皆會遺失。 |
| **7. 是否具備實際 Token 或額度使用紀錄** | **`UNKNOWN`。** Antigravity IDE 與工具層不提供 Gemini 自身的 Token 消耗統計或剩餘額度紀錄檔（僅 Copilot QA 端有 `qa/copilot-quota.md` 透過 `gh api copilot_internal/user` 記錄扣點，如 `#290` 耗 2.2 點）。 |

---

## 10. 自我職能初步評估

> 本節僅為基於 AS-IS 證據之初步評估，不自行變更任何現行角色。

- **最適合由自己主責的工作：**
  1. 需求澄清與規格／ADR 文件編製（`docs/specs/`、`docs/decisions/`、`PHASE-*-SPEC-MAP.md`）。
  2. PRD／SPEC／Design 跨文件一致性稽核與純文件 PR 維護。
  3. 圖像生成 Prompt 工程與美術規格／後製檢核規格制定（非量產手繪）。
  4. 大量唯讀 Repo／文件盤點（善用 `flash` / `flash_lite` 子代理平行掃描）。
- **適合協助但不適合主責的工作：**
  1. 工程任務拆解與派工（須與實作端 AI Manager 共同做基準碼與技術可行性核對，不宜單方紙上拆單）。
  2. 技術架構設計（適合起草 ADR 與契約，但底層實作限制如 Kotlin／Rive CLI／ajv strict 須由 RD 實測把關）。
  3. 美術品質初篩（僅能看靜態總覽圖集挑出明顯錯誤，無法取代 PO 審美與實機動態驗證）。
  4. 專案進度彙整與跨 AI 流程串接（應將重複的套表、核對 SHA、貼留言下沉為確定性腳本，而非由主模型當人工黏合劑）。
- **不適合由自己執行的工作：**
  1. 高一致性、像素／關節級精細 2D 角色與動畫素材量產（底層生圖模型跨圖一致性與 429 限制為硬瓶頸）。
  2. 實際 App 操作、動畫手感與 Android 實機視覺品質驗收（無即時視覺互動環境）。
  3. 獨立程式碼 QA 與自主破壞性測試（與規格制定角色衝突，且無實機互動工具）。
  4. 常態性審查自己寫規格的 Claude 程式碼 PR（存在同一視角盲點）。
- **目前角色與實際能力不匹配的地方：**
  1. **總指揮職責過重且高度機械化：** 現行總指揮把「規格顧問＋流程調度機＋抄表員＋例外救火隊（寫碼／審碼／補摘要）」全壓在同一組序列切換的 Gemini 帳號上，消耗大量主模型額度在低價值的套範本與狀態對帳上。
  2. **美術「生成」與「規格」混為一談：** 角色設定看似 Gemini 負責美術素材生成，實證上 272 張正式 PNG 中 `gemini-web`（PO 手動）佔 122 張、`antigravity-generate-image` 僅佔 82 張、另有 68 張 `pattern_masks` 由 PO 手動生圖（registry 尚未回填），且無一張達到 `production` 商用授權等級。
- **目前存在的責任重疊與責任真空：**
  - **責任重疊：** ① Gemini（派工前檢查）與 AI Manager（開工前審查）皆在檢查規格與範圍，但兩端都曾漏查基準碼（`#288`、`#289`、`#269`）；② Dev 自測、Codex Review、Copilot QA 重複跑同一組靜態／單元測試；③ Gemini 與 ChatGPT 網頁版在規格／架構討論上偶有重疊。
  - **責任真空：** ① **自主探索與破壞性測試（等級 `E`）** 目前沒有任何 AI 承擔；② **開工前基準健康度檢查**（`master` 當下是否全綠、`tsc` 是否過）常無人先跑；③ **跨任務裁定回寫同步**（PO 於 `po-decisions.md` 裁定後，無人強制同步修正過時的 `task-package.md` 或 `CLAUDE.md` 過期規則）；④ **實機端到端視覺與動畫驗收**（S21 實機長期延後至 Gate C `#265`，導致前期問題累積至後段大返工）。
- **已存在但未有效執行的機制：**
  1. 開工前批判審查（`blocked-questions.md`）：已有 42 份實證，但遇看似簡單的小單（`#288`、`#289`、`SHINUAN-BUG-QA-P1-01`）容易流於形式而跳過，且 `CLAUDE.md` 本體未同步寫入該強制條款。
  2. 兩部分獨立 QA：制度完備，但因額度、環境與成本考量，近期多數 PR 改採 PO 特批豁免（Part A only 或免 QA）。
  3. 總指揮全自動修正循環：`GUIDE-gemini-orchestrator.md` 至今仍標示僅 `PARTIALLY VERIFIED`。
- **尚需其他 AI 或 PO 提供的資訊：**
  1. Claude（ASIS-02）：AI Manager 與 `developer` 子代理實際如何消化派工單、為何在小單跳過開工前查核、以及 `CLAUDE.md` 與 Dropbox 範本落差之實務影響。
  2. Copilot（ASIS-03）：Pro 到期轉 Free 後可承擔的實際檢核量能與扣點實況。
  3. Codex（ASIS-04）與 ChatGPT 網頁版（ASIS-05）：在外部審查、跨模組查核與免費方案下的真實能力邊界。
  4. PO：對「4-AI 嚴格治理成本 vs 產品交付速度」的優先取捨，以及未來美術是否轉外包／3D 路線（如目前實驗分支 `exp/3d-filament-overlay-poc`）之方向。

---

## 11. 證據限制與未確認事項

1. **無自身 Token／額度遙測：** Gemini 在 Antigravity IDE 中無法讀取精確 Token 用量與剩餘配額，相關效率評估僅能以 PR 留言數、審查輪數、重繪輪數與實證事件推斷，精確數據標示 `UNKNOWN`。
2. **歷史美術追溯缺口：** 依 `SHINUAN-ART-01` 與 `assets/registry/` 實證，`batch-02～10` 去背腳本參數、12 張場景 props/status-icons 的 Prompt 全文、204 筆資產之生成模型精確版本與 seed、`pattern_masks` 68 筆之 `generator`/`license` 欄位均為 `UNKNOWN`。
3. **本機主工作區分支差異：** 盤點當下本機主工作區位於實驗分支 `exp/3d-filament-overlay-poc`（`1c45036`），落後 `origin/master`（`fb13788`）；本報告所有正式資產與程式碼統計均明確以 `origin/master`（`fb13788`）為準。
4. **公開 Repo 安全遮蔽：** 依 `00-START-HERE.md` 規定，本報告未收錄本機絕對使用者路徑、自動化腳本安全白名單／沙盒切換細節及帳號憑證；實際完整檔案位於本機 Dropbox 交接區。
5. **禁區零存取：** 全程未存取 `docs/PO-step-by-step/`，其內容不在本次盤點範圍內。

---

# ASIS-01：Gemini 專屬補充盤點

---

## A. 總指揮職能

### A.1 所有正式及非正式的角色設定
- **正式設定（載於 `AGENTS.md` §7、`GEMINI.md` §2、`00-START-HERE.md`、`GUIDE-gemini-orchestrator.md`）：**
  1. 專案規劃與協調顧問（規格拆解、SPEC／Design／ADR、任務拆單、派工包與進度查核）。
  2. 總指揮 Orchestrator（依手冊串接 Claude → Codex → Copilot QA → 通知 PO → 經授權代為 Merge；明禁寫碼、審查程式碼、做 QA）。
  3. 純文件／工具 PR 第一段獨立內審子代理（全新 `conversationId`）。
- **實務／非正式角色設定：**
  4. 美術管線規格撰寫者、英文 Prompt 編輯、子代理批次生圖調度者與總覽預覽圖把關者。
  5. 臨時救火補位者（當 Claude 額度耗盡或 Codex 轉任 Dev 時，經 PO 於 `po-decisions.md` 單次授權擔任 Dev、程式碼 Reviewer 或補寫交付摘要附錄，實證見 PR `#286`、`#283`、`#293`）。

### A.2 如何將 PO 的自然語言需求轉換成產品規格及派工單
1. 接收 PO 自然語言需求後，先對照 Master PRD v2.1.33（只讀必要章節，防改核心數值）與既有 `docs/specs/`、`docs/decisions/`。
2. 列出模糊點、衝突點與選項（含建議方案），透過對話或 `templates/gemini-questions.md` 請 PO 拍板，將裁決編號（`D1～Dn`）寫入該任務 `po-decisions.md`。
3. 若涉及規格增修，依 PO 2026-11-26／2026-12-01 規定，先於獨立 `git worktree` 走純文件 PR（內審 → Codex 外審 → PO 合併）更新 `docs/specs/` 或 `docs/decisions/`。
4. 建立 GitHub Issue 與 `<Dropbox>/tasks/<TASK-ID>/task-package.md`（涵蓋範圍、授權修改檔、驗收標準 AC、排除項）。
5. 從 `templates/TEMPLATE-prompt-claude-dev.md` 複製填空產出 `prompt-claude-dev.md`，grep `pitfalls/PITFALLS.md` 填入相關踩雷、填入目標 SHA 對應的規格定位表行號，跑 `check-dispatch-consistency.mjs` 通過後派工。

### A.3 是否負責 Master PRD、SPEC、Design 的制定、修改及一致性管理
- **Master PRD：** **不具自行修改權。** 依 `AGENTS.md` §4.2 第 7 點，不得修改 `docs/PRD/`，除非 PO 對該次 PRD 定版明確授權並指定來源檔與 SHA-256。Gemini 僅負責核對版本號、引用章節、並在發現規格矛盾時回報 PO。
- **SPEC／Design／ADR：** **是主要起草與維護者**（`docs/specs/`、`docs/decisions/`），但任何實質修改皆須經 PO 裁決並走純文件 PR 雙段審查流程合併，不得私自更改。
- **一致性管理：** **名義上負責，實務上為部分覆蓋。** 透過 `PHASE-A/B-SPEC-MAP.md`、純文件 PR 雙段審查與勘誤 PR 維護，但實證上仍出現跨文件飄移（例如 `CLAUDE.md` §4 仍寫預設 Reviewer 為 ChatGPT，而 Dropbox `FIXED-BLOCKS.md` 已改 Codex CLI；`SHINUAN-ART-03-REDRAW` 裁定後 `task-package.md` 基準 SHA 未同步更新）。

### A.4 如何確認派工內容符合最新程式實作
- **文件規定：** 派工單必須填寫最新基準 SHA、規格定位表須以該 SHA 驗證行號，且透過 `check-dispatch-consistency.mjs` 檢查行號存在性。
- **實際執行：** 查 `git rev-parse origin/master` 與主要規格檔行號，必要時派 `flash` 子代理掃描目標檔案。**但實際上並未在每次派工前都全面檢視所有呼叫端與先跑一次基準測試**，因此發生過：
  - `SHINUAN-TEST-288` 未發現基準已有 7 筆 `tsc` 錯誤與 3 項測試失敗；
  - `SHINUAN-ADOPT-CLEANUP-01`（PR `#281`）漏列多處死碼與 6 個舊畫面；
  - `SHINUAN-UX-ADOPT-REVAMP` 未發現 Android 卡片其實是 Kotlin 而非 TypeScript。

### A.5 如何決定 Issue 拆分粒度及依賴關係
- **依據：** 依 `PHASE-A/B-SPEC-MAP.md` 模組邊界（Core／Compositor／Rive／Web／Android／Art Pipeline）、單一 PR 可審查規模、以及 Claude 單次派工額度考量（`GUIDE-gemini-orchestrator.md` §3.1 大單須拆段執行）進行切分。
- **實際限制：** 依賴關係多以文件邏輯推演為主，缺乏自動化的跨任務影響分析工具；當多個並行或接續 PR 同時動到資產目錄或登錄冊時（如 `#272`、`#274`、`#282`、`#288`、`#289`），容易在合併後才暴露依賴衝突並被迫開補丁單。

### A.6 如何確認所有必要需求均已納入派工
- **現有手段：** 對照 `po-decisions.md` 全部 D 項、撰寫 `task-package.md` AC 清單、要求交付摘要附 `DECISION-TRACE v1` D 對照表，以及仰賴 AI Manager 開工前批判審查與 Codex Review 複查。
- **實際缺口：** 缺乏「從原始需求 → 規格 → 派工單 → 測試案例」的自動化追蹤矩陣；人工檢查仍有漏網案例（見 §8 `SHINUAN-ART-DEV4`、`SHINUAN-ADOPT-CLEANUP-01`、`SHINUAN-ART-DEV3`）。

### A.7 如何確認產品成果符合 PO 原始期待
- **現有手段：**
  - 邏輯／規格層：核對 `delivery-summary.md` 的 D 對照表、Codex 審查結論、Copilot QA 報告與測試輸出。
  - 視覺／UX 層：檢視 `art:preview`／Playwright 產出的靜態總覽圖集，再呈報 PO 目視定稿。
- **核心盲點：** Gemini **無法親自操作最終 Android／Web App**，無法直接感受動畫流暢度、觸控回饋與視覺手感；因此「是否真正符合 PO 原始體驗期待」目前高度依賴 PO 親自目視截圖或操作實機把關（例如 PR `#296` 的 3 輪目視退件與 PR `#180` 的 4 輪實機 QA）。

---

## B. Gemini 與 AI Manager 的交接契約

### B.1 目前實際使用的派工模板、交接規則與指令來源

- **主要指令來源：**
  1. `<Dropbox>/ai-bridge/shinuan/templates/TEMPLATE-prompt-claude-dev.md`（92 行，首次開發鎖定範本，嚴禁從零手寫）
  2. `<Dropbox>/ai-bridge/shinuan/templates/FIXED-BLOCKS.md`（共用固定區塊唯一來源：`READ-RULES v3`、`ROLES v2`、`SIGN v3`、`QA-PARTB-READ v1`、`ENV-RERUN v1`、`DECISION-TRACE v1`、`REVIEW-COMPLETE v1`）
  3. `<Dropbox>/ai-bridge/shinuan/templates/GUIDE-gemini-orchestrator.md`（總指揮交接、背景呼叫 `claude.exe -p --model sonnet`、決策表與 3 輪上限）
  4. `GEMINI.md` §6、§8A（派工前 7 項必勾清單）
  5. `CLAUDE.md` §1、§3、§4、§6 與 `.claude/agents/developer.md`（Claude 端規範）
  6. `<Dropbox>/ai-bridge/shinuan/scripts/check-dispatch-consistency.mjs`（派工前自動阻擋不合格派工單）

- **`TEMPLATE-prompt-claude-dev.md` 完整章節結構與核心契約摘錄（遮蔽本機絕對路徑與安全設定細節）：**
  1. **開頭角色指派：** 明確指定 Claude 以 **AI Manager** 身分接單，切任務分支後**派遣 `developer` 子代理**實作與自測，Manager 核對檔案與自測輸出後交付建 PR。
  2. **`### 必讀基準檔案`：** `task-package.md`、`po-decisions.md`、規格定位表。
  3. **`<!-- FIXED:READ-RULES v3 -->`＋規格定位表：** Master PRD 只讀前 3 行核對版本；規格只讀定位表列出段落，不足時自行展開並於報告列出展開段落與理由。
  4. **`### 基準與分支`：** 鎖定 `{{BASE_SHA}}`、`{{BRANCH_NAME}}`。
  5. **`<!-- FIXED:ROLES v2 -->`：** 標準角色字串 `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`（改派須另列角色變更行）。
  6. **`<!-- FIXED:SIGN v3 -->`：** 所有報告與 GitHub 留言第一行須帶統一署名行。
  7. **`<!-- FIXED:ENV-RERUN v1 -->`：** 實機畫面驗收環境改變時，所有依賴畫面的項目一律重跑。
  8. **`<!-- FIXED:DECISION-TRACE v1 -->`：** 交付摘要必附 `D 對照表`，修正不得改壞先前已落實之 D 項。
  9. **`### 相關踩雷`：** 派工前 grep `PITFALLS.md` 必填，未填無法通過一致性檢查。
  10. **`### 絕對紅線（零容忍）`：**
      - 禁區保護（`docs/PO-step-by-step/`、`docs/PRD/`、`.gitignore`、`GEMINI.md`、核心數值與 `packages/game-core` 純淨度）。
      - 禁止未授權依賴、`git add .`/`-A`、直推 `master` 或自行 Merge。
      - **第 4 點【Design 批判性審查與中斷回報（強制）】**：動手寫程式前須對派工包與 Design 提出批判性質疑，凡發現疑問、矛盾、前置缺失、門檻衝突或值得商榷設計，**立即中斷實作**，寫入 `tasks/<TASK-ID>/dev/blocked-questions.md`（列明：①質疑點與依據、②具體建議方案、③原 Design vs 建議方案優缺點比較），待 PO 裁決後復工。
  11. **`### 額度紀律`：** 控制閱讀範圍、Manager 本身 `--model sonnet`、大單分段。
  12. **`### 指令寫法`：** 無人互動執行時之 PowerShell 5.1 規範。
  13. **`### Manager 派工、交付與上鏈強制要求`：**
      - 派遣 `developer` 防汙染（僅傳任務包、`po-decisions.md`、基準 SHA 與授權範圍；子代理模型由 Manager 自主依難度決定）。
      - `delivery-summary.md` 必須含固定章節 `## 待 PO 裁定`（無則寫「無」），且**全文以 `gh pr comment --body-file` 貼成 PR 留言**。
      - 對話視窗僅回報 **3 行以內**。
      - 建立 PR 時聲明「開發自測不等於獨立 QA」。

- **雙端文件落差實證：**
  - `CLAUDE.md` 本體並未寫入 `blocked-questions.md` 檔案路徑規範與「派工前對 Design 進行批判性審查」條款，該強制要求目前完全靠每次派工單範本帶入；
  - `CLAUDE.md` §4、§5 仍寫「預設外部 Code Reviewer 為 ChatGPT」，與現行 `FIXED-BLOCKS.md`（預設 Codex CLI）不同步。

### B.2 交接契約 10 項具體確認

| # | 確認事項 | AS-IS 實際狀態與規則／執行證據 |
| --- | --- | --- |
| 1 | **是否已要求 AI Manager 在派工給 DEV 前主動提出質疑？** | **是（文件規定在派工範本與 `GEMINI.md`）。** 規定於 `TEMPLATE-prompt-claude-dev.md` 紅線第 4 點與 `GEMINI.md` §8A 第 7 項；`CLAUDE.md` 僅在 §3 簡稱「需求不清先問 PO」，未載明強制批判審查與 `blocked-questions.md`。 |
| 2 | **是否要求檢查規格矛盾、需求缺漏及技術可行性？** | **是。** 範本紅線第 4 點明列須主動檢查「規格盲點、架構風險、過度設計、隱含依賴或更乾淨的替代做法、矛盾、前置缺失、門檻衝突」。 |
| 3 | **AI Manager 是否有權拒絕派工、退回派工或提出替代方案？** | **有權「中斷實作並提出替代方案」，但無正式「退回派工單給 Gemini」流程。** 依範本紅線第 4 點，AI Manager 遇問題時須中斷並寫 `blocked-questions.md` 附「具體建議方案與優缺點比較」，直接呈報 **PO** 裁決（而非退回給 Gemini 駁回）。 |
| 4 | **AI Manager 提出質疑後，由誰回答及裁決？** | **由 PO 裁決。** Gemini 協助整理事實、評估影響與轉寫 `po-decisions.md`；凡影響規格、範圍、門檻或設計之裁決一律屬 PO（若涉 Design 修訂，須由 Gemini 走純文件 PR 雙段審查合併進 `master`）。 |
| 5 | **是否必須等待質疑全部解決才可開工？** | **區分阻塞型與非阻塞型：** 屬紅線第 4 點之疑問／矛盾／前置缺失，規定**必須立即中斷、待 PO 裁決後才可復工**；若屬「不擋本輪交付」之另案或取捨事項，規定記於交付摘要 `## 待 PO 裁定` 即可，不必停工（但送 Codex 前 Gemini 會攔下呈 PO）。 |
| 6 | **AI Manager 是否有權自行補足工程細節？** | **有限度允許，無正式明文清單。** 規定允許：① 自行決定 `developer` 子代理模型（`haiku`/`sonnet`/`opus`）；② 規格閱讀不足時自行展開其他段落並於報告說明（`READ-RULES v3`）；③ 在授權檔案與契約內完成工程實作。**明文禁止：** 自行猜測矛盾規格、放寬門檻、改核心數值、改動未授權檔案或安裝未授權依賴、改壞先前已落實之 D 項。 |
| 7 | **哪些事項必須由 Gemini 決定，哪些必須由 PO 決定？** | **Gemini 決定（限既定規則內）：** 依總指揮 §4 決策表推進下一階段（最多 3 輪）、填寫規格定位表與抽查踩雷、核對派工單／署名／SHA／`## 待 PO 裁定`、事後覆核 Claude 使用 `opus` 理由是否合理（不合理記進 `gemini-questions.md`）。<br>**PO 決定（不可讓渡）：** 所有需求／規格／核心數值定案、`blocked-questions.md` 與 `## 待 PO 裁定` 裁決、Non-blocking 爭議（Claude 主張不改時）、超過 3 輪循環、AI 額度耗盡之備援改派、任何例外豁免（免 QA／擴權／事後追認）、以及逐 PR R3-A 合併授權與 R3-B 操作。 |
| 8 | **是否存在 AI Manager 未提出質疑就直接派工的實際案例？** | **存在（多起實證）：**<br>① `SHINUAN-BUG-QA-P1-01`（`dev/blocked-questions.md` L6–13）：AI Manager **自承**派工前只做口頭初檢未產出該檔，`developer` 直接實作後才偏離並事後補提 Q1～Q5。<br>② `SHINUAN-TEST-288`（PR `#290`，`dev/PROGRESS.md`）：記錄「無矛盾，無需 `blocked-questions.md`」即開工，實作後才撞上基準 7 筆 `tsc` 錯與 3 項測試失敗。<br>③ `SHINUAN-TEST-289`（PR `#293`，`dev/delivery-summary.md`）：動工前標示無阻擋疑義，交付後卻因 `1 skipped` 違反 AC-6 與自訂欄位遭 Codex R1 退件。<br>④ `SHINUAN-ART-03-REDRAW`（PR `#296`）R3：直接派 `developer` 後，才由子代理發現 Rive `pelvis.x` 無自動復原而被迫追加 R3 阻擋。 |
| 9 | **是否存在 AI Manager 已提出質疑，但 Gemini 未完整處理的案例？** | **存在（主要表現為「未同步回寫派工包／初期遺漏補救」，未見蓄意隱匿不報 PO 之案例）：**<br>① `SHINUAN-ADOPT-HUB-01`（Issue `#232` / PR `#236`）：AI Manager 提出 Q1～Q3 並指出 Gemini `task-package.md` 文案與 `SPEC-ADOPT-01` 衝突、Q3 降級細節未逐項核對，且初期未明定 Android 7 層渲染方案，直到後續提報 `gemini-questions.md` Q15 由 PO `D21` 補裁定。<br>② `SHINUAN-ART-03-REDRAW`（Issue `#260`）：AI Manager 於 `blocked-questions.md` Q2 指出 `task-package.md:7`（`36facb77`）與 `prompt-claude-dev.md:34`（`fb137888`）基準 SHA 衝突；雖已轉呈 PO 拍板 `D07`，但 `task-package.md` 本體未回頭同步更新。<br>③ 另有如 `SHINUAN-S1-02` 連續 3 輪 `blocked-questions`（Q1～Q19），顯示首輪收斂不足。 |
| 10 | **是否存在派工單通過上述機制後，仍發生需求遺漏的案例？** | **存在（多起實證）：**<br>① `SHINUAN-ART-DEV4`（PR `#286`）：派工後被 Codex 抓出引用不存在 `task-package.md`、驗收條件與 `ART-ASSET-LIFECYCLE.md` §4.1 自相矛盾，且初版漏納「非 `formal` 但有 `runtimeRef`」資產進閘門。<br>② `SHINUAN-ADOPT-CLEANUP-01`（PR `#281`）：通過派工後仍遺漏多處死碼、6 個舊畫面與 `view-model-drift.test.ts` 限制，歷經 4 輪整理（`D1`～`D15`）。<br>③ `SHINUAN-ART-DEV3`（PR `#283`）：整併時漏 `s4b.mjs` 納管 `pattern_masks`、`build-plan.mjs` 洗掉 36 筆換版歷史，且另補純文件勘誤 PR `#284`。<br>④ `SHINUAN-ART-02`（PR `#274` → `#282` → `#288`）：漏查 4,366 px 遮罩溢出毛底與 `compositing.test.ts` 資產目錄清單。 |

---

## C. 美術素材職能

### C.1 10 類美術工作實際盤點（AS-IS）

> 基準統計依據 `origin/master`（`fb13788`）`assets/registry/`（共 286 筆登錄：正式 PNG 272 筆＋參考圖 6 筆＋`.riv` 6 筆＋字型 2 筆）。**目前所有 AI 生成美術資產中，`production` 狀態為 `0` 筆、`license=verified` 為 `0` 筆**（僅字型為 `verified`）。

| # | 美術項目 | 目前實際狀態與執行證據 | 實際生成工具 | 輸入來源 | 輸出格式 | 品質限制與實際失敗案例 | 驗收方式 | 與 RD 交接機制 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **角色原型** | **已做：** 總基準 `ANCHOR_01_master_grayscale_cat.png`＋`exotic_flat_face` 50 張（`#86`/`#87`/`#107`） | `gemini-web`（42 筆，PO 手動）＋`antigravity-generate-image`（8 筆） | Master PRD 貓咪外觀規格、PO 畫風偏好 | `1024×1024` 8-bit RGBA PNG | 內建生圖遇 `429`；初版雙腿誤畫出「6 隻腳」（`#107` 返工）；白貓校準初期發灰（`#94`） | `art:verify`、`art:preview`＋PO 目視核定 | Dropbox 存原圖／cutout，RD 以 `pipeline.mjs` 入庫 `assets/cats/exotic_flat_face/` |
| 2 | **貓咪品種及外觀** | **已做：** `shared_variants` 85 張（`#179`/`#213`）、`limb_masks` 16 張（`#250`）、`pattern_masks` 68 張（`#259`），達成 33 部件 × 7 花色＝231 組覆蓋 | `antigravity-generate-image`（72 筆）＋`gemini-web`（29 筆＋`batch-11～14` 68 筆由 PO 手動） | `ANCHOR_01`、各頭型／耳型／體型規格與 Prompt | `1024×1024` 8-bit RGBA PNG | 舊版頭型連畫耳朵、耳型線過粗作廢；三花 A/B 重疊達 44,035 px、遮罩溢出毛底 4,366 px（`#259` PR `#274`/`#282` 程式修復）；35 張原圖假 `.png` 實為 JPEG | `art:verify`、`check-pattern-coverage.ts`（231 組）、`preview-pattern-coverage.ts`＋PO 目視 | 任務包附檔名映射，RD 跑 `intake.mjs`／`import-pattern-masks.mjs`／`repair-calico.mjs` 更新 `manifest.json` 與 registry |
| 3 | **表情及動作素材** | **部分已做：** 6 眼皮＋6 嘴巴（`#86`/`#179`）；3 姿勢 21 張（`#250` 初版 → `#260` PR `#296 [OPEN]` 全面重繪）。**未做／未接：** 側面走路與轉身幀（`#292`）、3 款表情未入 Rive 索引、`stretch`/`play`/`cat_loaf` 無專用資產 | `gemini-web`（`poses` 21 筆為主）＋`antigravity-generate-image`（部分表情） | 姿勢草圖規格、`ANCHOR_01`、重繪 Prompt | `1024×1024` 8-bit RGBA PNG | `#250` 舊版畫風不統一／空心領口／多餘球尾遭退；PR `#296` 經歷 R1～R3 三輪 PO 目視退件（尾在頭側、垂肚、頭壓胸口 `PIT-024`） | 候選預覽聯絡表（`sheet_*.png`）、Playwright 72 表情截圖＋PO 目視 | Dropbox 交付重繪圖＋候選表，RD 調整 Rive 槽位與 `POSE_PAWS`／錨點並雙端對齊 |
| 4 | **場景與背景** | **已做：** 6 張背景入庫 `assets/scene/backgrounds/`（`#179`、`#215`/`#231`）；其中 `cozy_night` 尚屬 `reserved` | `gemini-web`（主力）＋`antigravity-generate-image` | `SPEC-ADOPT-01` 房間情境規格 | `768×1376` 8-bit RGB PNG（無 alpha） | 須維持空房構圖不搶主角貓視覺；部分背景比例／色溫須人工挑選 | `art:verify`＋PO 目視 | Dropbox 原圖交 RD 透過 `intake.mjs` 入庫並更新 `manifest.json` |
| 5 | **UI 視覺設計** | **已做：** `#127` 風格探索（PO 選 `4A.png`）＋`ui-tokens.v1.json`＋字型選定；`#231` 14 張領養 Icon；`#179` 4 props＋8 status-icons（後兩者仍 `reserved`） | `gemini-web`（30 筆）＋`antigravity-generate-image`（2 筆）＋手動 Token 整理 | `PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md`、`SPEC-ADOPT-01` | `512×512` RGBA PNG＋JSON Token＋`.ttf` | 無 Figma／向量編輯；初版白字珊瑚按鈕對比度僅 `2.08:1`～`2.41:1`（後改 `#3A281E` 達 `6.73:1`）；12 張 props/status-icons 原始 Prompt 未存檔 | WCAG 對比計算、`art:verify`、雙端截圖＋PO 目視 | 規格＋`ui-tokens.v1.json`＋PNG 入庫交 RD 串接雙端 UI |
| 6 | **圖層、遮罩及透明素材** | **已做：** 3 層分離標準（`fur_base` 灰階毛底、`mask_<pattern>` 柔邊遮罩、`linework` 不染色線稿） | AI 生純白／純綠幕／純黑底原圖 → **Node 腳本後製轉透明**（非 AI 直接生透明圖） | 雙鐵律 A/B 與背景色三分法（禁寫 `transparent background`） | `1024×1024` 8-bit RGBA PNG | AI 直出透明易畫假棋盤格；須靠 `algorithms.mjs` Flood-Fill／綠幕 Despill／黑底轉 Alpha 與 `calico-alpha.mjs` 像素差集修補；`batch-02～10` 早期去背參數無紀錄 | `art:verify`（四角 Alpha=0、無殘綠、亮度曲線 `L∈[0.58,0.94]`、BBox 誤差 `<1%`） | Gemini 定規格，**由 RD 撰寫與執行 `scripts/art-pipeline/` 產出最終透明層** |
| 7 | **動畫相關素材** | **Gemini 不直接製作 `.riv`：** 共用骨骼 `shinuan_cat_core.riv`（`#104`、`#169`、`#262`）由 RD 以 Rive CLI `.rml` 編譯 | **非 Gemini 生成**（RD 使用 `rive 1.12.0` CLI 與 `.rml`） | `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、靜態零件 PNG | `.riv`＋`.rml`＋`.manifest.json` | 靜態圖組裝至骨骼常出現關節露餡／頭壓胸口／Rive 狀態機 `pelvis.x` 無自動復原；`@rive-app/react-native` 0.5.18 曾靜默略過換圖（`PIT-015`） | `pnpm rive:verify`、`rive:screenshot`、Playwright、S21 實機錄影 | Gemini 寫契約與動作需求，RD 實作 `.rml`/`.riv` 與雙端橋接 |
| 8 | **圖像生成 Prompt** | **已做：** 全批次逐張英文 Prompt 並整編為 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`（PR `#295`） | Gemini 撰寫（純文字 Markdown） | Master PRD、畫風錨點、PO 修正回饋 | Markdown 規格檔 | 早期 12 張 props/status-icons Prompt 遺失；同 Prompt 多次生成仍存在隨機飄移 | 純文件 PR 雙段審查（PR `#295`） | 直接入 Repo `docs/specs/` 與 `assets/registry/evidence/prompts/` |
| 9 | **素材命名、版本及交付管理** | **已做：** `<part_id>__<variant_id>__<layer>.png`、`assets/registry/`（286 筆）、`lifecycle.mjs` 發布閘門（`#258`、`#270`～`#273`） | Gemini 設計架構＋部分腳本（PR `#286`）；Claude／Codex 實作主體遷移 | 盤點報告 `SHINUAN-ART-01`、各批次 `manifest.json` | JSON Registry + Schema + SHA-256 證據鏈 | 68 筆 `pattern_masks` 尚未回填 `generator`/`license`；歷史 204 筆無精確模型版本與 seed；0 筆達 `production` | `art:verify`、`verify-all.mjs`、`evaluateReleaseGate` | Dropbox 暫存原圖，RD 透過 `art-registry/` 工具納管入 Repo |
| 10 | **美術品質驗收** | **已做（分層）：** 機器量化守門＋總覽聯絡表初檢＋PO 最終目視 | `scripts/art-pipeline/`＋`preview-pattern-coverage.ts`＋Gemini `read_file` 總覽圖＋PO 目視 | 產出 PNG 與合成預覽圖集 | 驗證報告＋`preview-batch-*.png`／`sheet_*.png` | 靜態量化全過仍可能視覺怪異（如 `PIT-024` 頭壓胸口通過覆蓋檢查但目視退件）；`chest_ruff` 墨色核心仍有長期非阻擋告警 | 三層驗收（自動守門 → 聯絡表初篩 → PO 目視） | 異常退回重繪或由 RD 調後製參數／錨點 |

### C.2 六項關鍵美術能力逐項檢查

| # | 檢查項目 | 實際具備狀況 | 實證說明 |
| --- | --- | --- | --- |
| 1 | **維持角色跨圖一致性** | **不具備穩定控制能力（弱）** | 無論 `image-generator` 或 `gemini-web`，即使附 `ANCHOR_01` 與固定英文 Prompt，跨批次仍反覆出現畫風不一、線寬不一、多餘器官（6 隻腳、多餘球尾、多餘耳朵），須靠多輪人工挑圖重繪與程式鏡像補救（`#107`、`#179`、`#260` PR `#296`）。 |
| 2 | **依程式合成需求生成素材** | **僅能產出「待後製原圖」，無法直出可直接合成的成品層** | 無法直出精準灰階曲線、零交集三花遮罩與純透明 PNG；必須採「白底／綠幕／黑底」原圖搭配 RD 撰寫的 Node 後製腳本（`algorithms.mjs`、`calico-alpha.mjs`、`repair-calico.mjs`）轉換校準。 |
| 3 | **依動畫需求生成可用圖層** | **部分具備（僅靜態零件原圖），不具備骨骼級拆層精準度** | 能依規格產出單一零件原圖，但無法保證關節錨點、脖子切面斜度與動作中不穿幫；PR `#296` 姿勢組合需 RD 透過 `POSE_PAWS` 與多組座標候選圖（`candidates-r3/`）反覆對位才勉強收斂。 |
| 4 | **驗證透明度、遮罩、尺寸及關節對齊** | **模型目視不具備精確像素驗證能力；須靠執行腳本驗證** | Gemini 無法僅靠看圖確認「四角 Alpha=0、無 1% 殘綠、4,366 px 遮罩溢出、BBox 誤差 `<1%`」；必須透過終端機執行 `art:verify`、`check-pattern-coverage.ts` 等腳本才能客觀驗證，而關節視覺自然度仍須合成後由 PO 目視。 |
| 5 | **直接檢視最終 App 的視覺效果** | **不具備（Android 實機完全無法；Web 僅能看靜態截圖）** | 無法直接操作 Samsung S21 看真實畫面與動畫流暢度；僅能透過 `read_file` 讀取靜態預覽圖或 Playwright 截圖，無法替代實機目視與互動驗收（PR `#180`、`#265`）。 |
| 6 | **判定素材是否真正可被 Rive／Compositor 使用** | **不具備獨立最終判定能力** | 僅能確認靜態格式與契約命名；是否真能在 Rive Runtime 與 Android／Web 雙端正確顯示（例如 `@rive-app/react-native` 0.5.18 靜默略過 `{ image: RiveImage }` 換圖 `PIT-015`、Kotlin vs TS 像素一致性 `parity.mjs`），**必須由 RD 編譯實測與實機 QA 驗證**。 |

### C.3 明確三分表：能生成 vs 能檢查 vs 必須由其他工具或 RD 驗證

| 類別 | 明確項目清單 |
| --- | --- |
| **1. Gemini 能生成的素材** | - 英文圖像生成 Prompt 與畫風／構圖／三層規格文件<br>- UI 風格參考概念圖（如 `#127`）與 UI Token JSON 草案<br>- 單一貓咪零件／背景／Icon 的**原始底圖**（白底／綠幕／黑底；受 429 配額與跨圖一致性限制，實務上超過半數仍由 PO 在 Gemini 網頁版手動補生） |
| **2. Gemini 能檢查的素材** | - 透過 `read_file` 檢視**靜態總覽聯絡表**（`preview-batch-*.png`、`sheet_*.png`）挑出明顯構圖錯誤（多餘器官、方向鏡像錯、風格突兀、明顯裁切或殘留背景色）<br>- 透過終端機執行既定腳本（`art:verify`、`check-pattern-coverage.ts`、`verify-all.mjs`）判讀量化 pass/fail 結果<br>- 核對命名規範、`manifest.json`、Prompt 目錄與資產登錄冊欄位完整性 |
| **3. 必須由其他工具或 RD／PO 驗證的項目** | - **後製腳本工具（`scripts/art-pipeline/`）：** 去背、綠幕 Despill、灰階分段亮度曲線校準、三花 A/B 零交集差集、遮罩不超毛底 Alpha 裁切、像素級 BBox 誤差與 SHA-256 驗證<br>- **RD（Claude Code / Rive CLI / 雙端編譯）：** `.rml`→`.riv` 骨骼綁定、ViewModel Data Binding、TS 與 Kotlin 雙端像素一致性（`parity.mjs`／`PosePointTest.kt`）、Android 原生合成效能與記憶體<br>- **獨立 QA 與 PO 實機目視：** Rive Runtime 實際換圖顯示（防 `PIT-015`）、動畫流暢度與關節自然度（防 `PIT-024`）、Samsung S21 實機直橫向與點擊回饋、最終商業美術審美與外包商用授權認證 |

---

## D. 職責與效率評估

### 核心前提
PO 的兩個 Gemini 帳號是**額度不足時的序列切換備援，不是兩個可平行分工的 Agent**；每次切換還會帶來額外的冷啟動上下文重建成本。

### 評估結論：**不適合**由同一個 Gemini 同時承擔「總指揮＋產品設計＋美術生成＋工程派工」四重角色

1. **額度與上下文嚴重互相擠壓：**
   - 產品規格討論與 ADR 設計需要深度推理與長上下文；
   - 美術生圖與多輪重繪把關（即使改看總覽圖）高度耗費配額且極易觸發 429；
   - 總指揮串接（套範本、核對 SHA、收發 3 個 AI 的多輪報告）產生大量機械性長文字。
   - 四者綁在同一條序列帳號資源上，導致高價值的規格思考與低價值的機械對帳互相搶額度；同視窗切換帳號雖可保留上下文不失憶，但累積的長歷史仍會持續消耗新帳號額度，而另開新視窗又會付出冷啟動重讀成本。
2. **角色本質互相衝突，導致品質與效率雙輸：**
   - **「寫規格／派工」vs「總指揮調度」：** 當 Gemini 忙於維護大量派工單格式與串接多輪審查時，派工前的深層程式碼查核被壓縮，進而埋下基準錯誤（`#288`、`#289`）、死碼遺漏（`#269`）與派工單自相矛盾（`#286`）。
   - **「規格／派工」vs「例外救火 Dev」：** 當他方額度耗盡由 Gemini 臨時跳下來寫碼或補摘要（`#286`、`#293`），直接打破總指揮「不寫程式、不審查」的邊界，也讓單一帳號負擔更重。
   - **「總指揮」vs「美術量產」：** Gemini 實際上只能產 Prompt 與初篩靜態圖，無法解決跨圖一致性與動畫對位問題；將美術反覆重繪的協調與審圖也壓在總指揮流程中（如 PR `#296` 三輪退件），大幅拖慢整體節奏。
3. **跨 AI 鏈過長放大了單點瓶頸：**
   - 在「PO ↔ Gemini ↔ Claude（Manager→Developer）↔ Codex ↔ Copilot ↔ PO」的長鏈中，Gemini 位於所有資訊流的中心節點。只要任一端缺署名、漏上鏈、SHA 漂移或額度見底，Gemini 就必須介入重派與對帳，使大量額度消耗在「協調流程本身」而非「產出可交付產品功能」。
4. **AS-IS 下的務實觀察（供後續檢討參考，非變更決議）：**
   - 現行架構中，Gemini **最具不可替代性**的是「產品規格／ADR 編製、跨文件一致性稽核、Prompt 與美術管線規格設計」；
   - 最該從 Gemini 主模型身上剝離的是「確定性的派工單組裝／行號同步／上鏈對帳（應腳本化或 CI 化）」以及「仰賴跨圖一致性與即時視覺驗證的量產美術與實機動畫把關」。

---

## E. 調整與改進建議（Gemini 自評與 TO-BE 改進方向）

> 本節為 Gemini 基於上述 AS-IS 實證所做之自評與改進提案，僅供 PO 評估與跨 AI 討論，不構成任何現行規則變更。

本次盤點顯示，現行效率與額度消耗不如預期的核心病灶，不在單一模型能力不足，而在於：**① 大量確定性對帳與抄表工作由主模型人工承擔；② 同一組序列切換的 Gemini 帳號身兼四個互相衝突的角色；③ 缺乏風險分級導致大小 PR 一律走滿 4-AI 長鏈；④ AI 2D 生圖被拿來硬扛高一致性量產動畫素材**。建議從以下五個方向調整：

### 1. 角色瘦身與「需求／工程」雙端共簽拆單
- **Gemini 收斂回高價值強項：** 專責「產品規格／ADR 設計、跨文件一致性稽核、Prompt 與視覺規格起草、搭配 `flash` 進行唯讀盤點」，**不再兼任例外寫碼救火（如 PR `#286`）或常態審圖把關**。
- **派工改為「What / How 分工」：** Gemini 只定義需求目標、規格依據、驗收條件（What）與紅線；由 AI Manager（Claude）在開工前先跑基準檢查、盤點實際受影響檔案（含死碼與跨語言原生檔如 Kotlin）並回報工程範圍（How），確認後再開工。藉此消除紙上拆單漏查既有程式碼造成的反覆擴權（如 `#269`、`#288`、`SHINUAN-UX-ADOPT-REVAMP`）。
- **將 `blocked-questions.md` 強制開工檢查寫回 `CLAUDE.md` 本體：** 不再只靠每次派工單附帶，避免小單（`#288`、`#289`、`SHINUAN-BUG-QA-P1-01`）跳過開工前查核。

### 2. 把總指揮的「抄表與守門」全面腳本化＋導入 CI
- **補齊「派工單產生腳本」：** 目前只有檢查腳本（`check-dispatch-consistency.mjs`），應補齊產生端腳本，自動抓取最新 `origin/master` SHA、規格定位表行號、關鍵字匹配 `PITFALLS.md`、注入 `FIXED-BLOCKS.md` 並同步上鏈 PR，直接消除人工抄表耗點、派工單自相矛盾（PR `#286`）與 SHA 飄移（PR `#296`）。
- **導入基準健康度 CI（GitHub Actions）：** 將 `pnpm test`、`tsc`、`check-shinuan-integrity.mjs`、`art:verify`、`check-pattern-coverage.ts` 納入 PR 自動 Checks。開工前基準紅綠一目了然，且**確定性測試只由 CI 執行一次**，不再讓 Dev、Codex、Copilot QA 重複執行同一批單元測試。

### 3. 依風險分級精簡 4-AI 審查與 QA 鏈（因應 Copilot 轉 Free）
- **建立三級 PR 審查分流（取代全一律走滿 4-AI）：**
  - **Tier 1（純文件、測試微調、低風險工具修補）：** CI 全綠 ＋ 單段跨模型審查（Codex CLI）即可呈 PO 合併，免動用 Copilot QA 額度。
  - **Tier 2（一般功能邏輯、Compositor、Web UI）：** Dev → Codex CLI 審查 → CI＋Playwright 自動截圖／輕量獨立驗證。
  - **Tier 3（Game Core 數值、Rive 骨骼、Android 原生與實機畫面）：** 維持完整雙門檻＋必跑 S21 實機驗證。
- **收斂 Non-blocking 退件循環：** 嚴格區分「影響正確性／紅線（Blocking，必改）」與「風格／可選改善（Non-blocking，記錄另案或由 PO 決定是否處理）」，不再因輕微 Non-blocking 觸發改碼 → Head 變更 → 全鏈重審重測。
- **把獨立 QA 額度留給 CI 做不到的事：** 補齊目前等級 `E`（不存在）的**探索性測試、邊界破壞性測試與實機視覺驗收**，而非重複驗證 CI 已覆蓋的單元測試。

### 4. 修補跨視窗失憶與規則多頭飄移
- **規則單一事實來源（SSOT）：** 精簡 `CLAUDE.md` 與 `GEMINI.md` 中容易過期的流程細則（例如預設 Reviewer 名稱、派工細節），統一改為指向 `00-START-HERE.md` 與 `FIXED-BLOCKS.md`，避免兩端規則版本飄移。
- **每任務固定維護 30 行 `STATUS.md`：** 強制規定每次 PO 裁定、SHA 更新或階段切換後，只更新該任務資料夾內 1 份不超過 30 行的 `STATUS.md`（基準 SHA、目前階段、最新 D 號、未解阻塞、下一步）。Gemini 開啟新視窗時先讀此檔即可快速接手，大幅降低冷啟動耗點與語境遺失（同視窗切帳號則可搭配 `/compact` 壓縮長歷史）。

### 5. 美術管線務實止血（正視 2D AI 生圖硬極限）
- **停止用 AI 反覆重繪追求量產級關節一致性：** 實證已顯示 AI 2D 生圖無法穩定維持跨圖一致性與關節零穿幫（PR `#296` 三輪退件、遮罩重疊 44,035 px、目前 `production` 商用授權資產仍為 0）。
- **明確二選一收斂方向，避免雙頭消耗額度：**
  - **若走 2D Rive 正式版：** AI 美術只負責風格定調、Prompt 規格與白箱佔位圖，正式可商用 12 零件母片與姿勢轉由外包專業 2D 美術依既有規格繪製。
  - **若評估轉向 3D 路線（如實驗分支 `exp/3d-filament-overlay-poc`）：** 先做一次有時間盒限制的 Go / No-Go 評估（比較 Android 耗電／包體、花色貼圖程序化生成、動作動畫重用成本），定案後集中資源，不再同時維護 2D 重繪與 3D 實驗。
