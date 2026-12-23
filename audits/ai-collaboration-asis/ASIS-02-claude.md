> **署名：** AS-IS 盤點｜Claude Code（AI Manager，VS Code 擴充套件主視窗）｜模型 claude-opus-5-5｜2026-12-20 21:58（台北時間）

# ASIS-02　拾暖伴伴 Claude Code（AI Manager／DEV／Subagent）工作現況盤點

| 項目 | 內容 |
| --- | --- |
| 產出日期 | 2026-12-20 |
| AI 角色 | AI Manager（兼核心 Developer 調度、Fallback 深度 QA 調度） |
| 執行環境 | Claude Code，VS Code 原生擴充套件（Windows 11），主工作目錄為本機 `shinuan` Repo |
| Repository SHA | `origin/master` = `fb137888956c002e099f4a75f31e758de40e451e`；本報告提交基準 `origin/ai-collaboration` = `70c1152b753fd508dd1edfb902e062ee6da14287` |
| 本機主工作區狀態 | 分支 `exp/3d-filament-overlay-poc`（HEAD `1c45036`），含未提交實驗變更；本次**未動**主工作區，改在獨立 worktree（分離 HEAD）撰寫並推送 |
| 任務來源 | [#297](https://github.com/blissjoy/shinuan/issues/297) 主文＋[ASIS-02 補充單](https://github.com/blissjoy/shinuan/issues/297#issuecomment-7886921593 ) |
| 性質 | 唯讀 AS-IS 盤點；未修改程式碼、規格、角色指令、治理流程、既有 Issue，未建立改善任務 |

**證據限制（先讀）：**

1. 本 Repo 為**公開 Repo**。交接區入口檔規定「手冊、腳本、本機路徑與安全設定細節只放 Dropbox，不得貼到 GitHub」。因此本報告對 Dropbox 檔案只寫邏輯路徑（`ai-bridge/shinuan/...`）、摘要結構，**不轉貼範本全文與權限白名單內容**（與 #297 要求「提供完整模板」衝突，列入 §11 待 PO 裁定）。
2. 我看不到過去對話的完整內容；過往事實以 GitHub PR／Issue／commit、Dropbox 任務資料夾、本機記憶檔為準。記憶檔是我自己寫的摘要，屬**次級證據**，與 GitHub 原始紀錄衝突時以後者為準。
3. 我無法讀取 Token／額度計量；所有用量數字只引用過去紀錄裡已寫下的數字，其餘一律 `UNKNOWN`。
4. 依 `AGENTS.md` §1.1，本次所有搜尋均未進入 `docs/PO-step-by-step/`。
5. 審查用語：`VERIFIED`＝本次親自以工具查到原始紀錄；`PARTIALLY VERIFIED`＝部分查到；`UNVERIFIED`＝僅記憶或推論；`UNKNOWN`＝無法取得。

---

## 1. 任務背景

PO 認為多 AI 協作的產品成果、效率與額度消耗不如預期，要求各 AI 以 AS-IS 揭露自身能力、角色、權限與限制。本報告涵蓋 #297 共用章節 §3～§10，並在各章內嵌 ASIS-02 補充單 A～F 的要求（對照見 §11）。

## 2. 盤點原則與實際讀取範圍

本次實際讀取（`VERIFIED`）：

| 類別 | 來源 |
| --- | --- |
| Repo 治理 | [`CLAUDE.md`](../../CLAUDE.md)、[`AGENTS.md`](../../AGENTS.md)、`.claude/agents/{architect,developer,qa,reviewer}.md`、`.claude/settings.local.json`（Hook） |
| 使用者層設定 | 使用者全域 `CLAUDE.md`（記憶位置規則）、使用者 `settings.json`（只有權限允許清單，無 Hook／模型設定） |
| Dropbox 交接區 | `ai-bridge/shinuan/00-START-HERE.md`、`templates/TEMPLATE-prompt-claude-dev.md`、`templates/GUIDE-gemini-orchestrator.md` §0、§3.1、任務資料夾 `tasks/*/dev/`（blocked-questions、PROGRESS、delivery-summary）與 `DISPATCHER.txt` |
| 記憶 | 專案記憶 `temp_claude/shinuan-memory/` 共 40 餘檔（索引由 SessionStart Hook 自動載入） |
| GitHub | Issue #297 及留言；PR #293、#290、#286、#285、#281、#277、#268、#255、#225、#180 的內文、留言、commit 與協作者標記 |

未讀取：Gemini／Codex／Copilot 的對話紀錄（無權存取）、Claude 帳號用量頁面（無工具）、`templates/HISTORY.md` 全文（只引用他處已摘錄的內容）。

---

## 3. AI 身分與執行環境

| 項目 | 現況 | 狀態 |
| --- | --- | --- |
| 服務名稱 | Anthropic Claude Code | VERIFIED |
| 本次模型 | `claude-opus-5-5`（Opus 5.5） | VERIFIED（執行環境提供） |
| 過去實際使用模型 | 主視窗 Manager：`claude-opus-5-5`（如 PR #277、#268）與 `claude-sonnet-5-5`（如 PR #293、#290）；`developer` 子代理：`claude-sonnet-5-5`（commit 協作者標記 `Claude Sonnet 5.5`，如 PR #255 的 4 個 Stage commit） | VERIFIED（PR 署名與 commit trailer） |
| 執行環境（兩種） | ① **互動主視窗**：VS Code 擴充套件，PO 直接對話；② **無人互動**：Gemini 在 Antigravity 以 `claude.exe -p --model sonnet --max-budget-usd 5 --settings <最小權限設定>` 背景呼叫（`GUIDE-gemini-orchestrator.md` §3.1） | VERIFIED（規則）；②的實際執行次數 PARTIALLY VERIFIED（任務夾有 `claude-stage*.log`，如 `SHINUAN-UX-ADOPT-REVAMP`） |
| 可用工具 | 檔案讀寫（Read／Write／Edit／Grep／Glob）、Bash（Git Bash）、PowerShell、子代理（Agent）、使用者提問、排程／監看類工具、Web 搜尋／擷取、Artifacts／Docs 連接器；另有多個 SaaS 連接器（Slack、Notion、Google 等）**未授權**，不可用 | VERIFIED（本次工具清單） |
| 本機 Repo | 讀／寫／執行皆技術可行；治理上受 `AGENTS.md` §4 R0～R3-B 約束 | VERIFIED |
| GitHub | 透過 `gh` CLI，身分為 PO 的 GitHub 帳號（所有 AI 共用同一帳號留言），可讀寫 Issue／PR／留言、可 push 分支；技術上**也能** merge，治理上禁止（僅 PR #277 經 PO D9 書面例外由 Manager 執行 merge） | VERIFIED |
| Dropbox | 透過本機同步資料夾，可讀寫 `ai-bridge/shinuan/` | VERIFIED |
| 終端機 | 可執行；無人互動模式另受 `--settings` 白名單限制，`.claude/` 目錄在無人互動模式一律不可寫（GUIDE §3.1） | VERIFIED（規則） |
| 瀏覽器 | 本環境**無**可控瀏覽器工具（built-in browser／Chrome 擴充都未載入）；Web 擷取僅限抓網頁文字 | VERIFIED |
| Android 實機 | 可透過 `adb` 指令操作 PO 的實機（過去任務有 `verify-s21` 類腳本、截圖紀錄）；**不能直接「看」App 動態畫面**，只能讀截圖檔 | PARTIALLY VERIFIED |
| 自主多步執行 | 可以；同一回合可連續數十次工具呼叫 | VERIFIED |
| 啟動 Subagent | 可以（`architect`／`developer`／`qa`／`reviewer` 及內建 `Explore`／`Plan`／`general-purpose`）；子代理不能再派子代理 | VERIFIED |
| 與其他 AI 溝通 | **不能直連**。只能經由：GitHub PR／Issue 留言、Dropbox 檔案（`task-package.md`、`po-decisions.md`、`gemini-questions.md`、`DISPATCHER.txt`、`FIX-DONE.txt`）、PO 轉貼；反向則由 Gemini 以 `claude.exe -p` 叫我 | VERIFIED |
| Context | 主視窗前文會自動壓縮（壓縮後只剩摘要）；`developer` 子代理 frontmatter 設 `autoCompactWindow: 150000`；無人互動模式以環境變數設 15 萬 token 壓縮 | VERIFIED（設定） |
| 額度 | 主視窗與子代理**共用同一帳號額度**（`developer.md` 額度紀律段）；有每 5 小時與每週上限，實例：PR #293 期間「Claude Code 週額度已達上限（2026-12-21 12:00 重置）」 | VERIFIED（PR #293 留言） |
| 對話延續 | 新 session 不帶舊對話；靠 SessionStart Hook 載入記憶索引＋入口檔，任務狀態靠 Dropbox 檔案與 GitHub；`claude --resume` 可開啟舊 session（GUIDE §3.1） | VERIFIED |
| 帳號切換 | PO 有兩個 Claude 帳號（#297 補充單 F）；**我無法偵測目前是哪個帳號，也無工具可切換**；記憶與交接檔放在本機 D 槽與 Dropbox，與帳號無關 | 帳號細節 UNKNOWN |
| 公司／個人授權範圍 | 無法從工具判斷本次帳號屬公司或個人方案、兩者用量上限或資料使用條款差異 | UNKNOWN |
| 無法確認 | 精確剩餘額度、每次任務 token 數、兩帳號各自上限、模型實際後端版本細節 | UNKNOWN |

---

## 4. 現有角色與責任（補充 A、C、D）

### 4.1 指令來源總表

| 來源 | 路徑 | 作用 |
| --- | --- | --- |
| 專案治理 | `AGENTS.md`（所有 Agent 共用）、`CLAUDE.md`（Manager 專屬） | 角色、授權等級、雙門檻、禁區 |
| 子代理定義 | `.claude/agents/architect.md`、`developer.md`、`qa.md`、`reviewer.md` | 公司級角色＋拾暖附加規則；`developer` 固定 `model: sonnet` |
| Skills | 專案**沒有**自訂 Skill（無 `.claude/skills/`）；只有 Claude Code 內建 Skill（code-review、simplify 等），過去任務未發現使用證據 | VERIFIED（目錄不存在）／使用情況 UNVERIFIED |
| Hooks | 只有一個：`.claude/settings.local.json` 的 `SessionStart`，載入專案記憶索引與 Dropbox 入口檔 | VERIFIED |
| 使用者層 | 全域 `CLAUDE.md`：記憶與工作檔一律放 D 槽 | VERIFIED |
| Dropbox 交接 | `00-START-HERE.md`（16 條現行規則）、`templates/FIXED-BLOCKS.md`（固定區塊）、`TEMPLATE-prompt-claude-dev.md`、`GUIDE-gemini-orchestrator.md`、`pitfalls/PITFALLS.md` | VERIFIED |
| 任務級 | `tasks/<Task ID>/task-package.md`、`po-decisions.md`、`prompt-claude-*.md` | VERIFIED |
| 記憶 | 專案記憶 40 餘條（PO 回饋、任務狀態、踩雷） | VERIFIED（存在）；內容為次級證據 |

**發現：記憶有兩處。** 全域規則要求只寫 D 槽，但 Claude Code 內建的自動記憶目錄（使用者家目錄下 `.claude/projects/.../memory/`）仍有一份 3 條的 `MEMORY.md`。兩處內容部分重疊（例如「一律繁體中文」），目前無同步機制。

### 4.2 角色一：AI Manager（主視窗或 `claude.exe -p`）

| 欄位 | 內容 |
| --- | --- |
| 設定來源 | `CLAUDE.md` §1～§7、`AGENTS.md`、`TEMPLATE-prompt-claude-dev.md`「Manager 派工、交付與上鏈強制要求」 |
| 工作目標 | 把一張派工包變成「已通過自測、已建 PR、已附外審派工單與交付摘要」的狀態 |
| 負責範圍 | 核對 PRD 版本與基準 SHA、切任務分支／worktree、派 `developer`（必要時 `architect`）、核對子代理實際異動、跑守門腳本、明列 `git add`／commit／push、建 PR、產生 Code Review 派工單、寫 `delivery-summary.md` 並上鏈、寫 `blocked-questions.md` 停工提問、PO 直接派工時兼任派工人（寫派工包、QA 派工單） |
| 不負責範圍 | 產品需求與優先序、核心數值／公式、Merge（R3-A）、R3-B 操作、同任務的獨立 QA／Reviewer |
| 上游 | PO（直接派工）或 Gemini（總指揮派工，經 `claude.exe -p`） |
| 下游 | `developer`／`architect` 子代理；外部 Codex CLI（Code Review）；Copilot（QA）；PO（裁定與 Merge） |
| 輸入 | 派工單（`prompt-claude-*.md`）、`task-package.md`、`po-decisions.md`、Codex／QA 報告 |
| 輸出 | 任務分支、PR、交付摘要（含 D 對照表、`## 待 PO 裁定`）、外審派工單、`PROGRESS.md`、`DEV-DONE.txt`／`FIX-DONE.txt`、3 行回報 |
| 決策權限 | 子代理模型選擇（PO 2026-12-03 核准）；任務授權範圍內的工程細節；判斷要不要停工提問 |
| 須 PO 授權 | 所有 R2 Git 寫入（以任務書面授權）、套件安裝、規格／數值、R3-A／R3-B、超出授權檔案、Manager 本身改用 Opus（無人互動模式） |
| 重疊 | 與 Gemini 在「派工包撰寫、核對交付」重疊（PO 直接派工時 Manager 也寫派工包，見 `SHINUAN-ART-DEV1/DISPATCHER.txt`「派工人：Claude Code（AI Manager）」）；與 `developer` 在「實作」重疊（見下） |

**Manager 是否直接改程式碼：會，且有書面依據。** `CLAUDE.md` §1 允許「PO 在任務授權中明確指定由 Manager 親自執行的項目」。實例：`SHINUAN-TEST-288` 交付摘要「依 D05b，R2 改檔與本輪交付均由 AI Manager 親自完成，未派遣 developer 子代理」（PR [#290](https://github.com/blissjoy/shinuan/pull/290)）。另有記憶紀錄 #212 PR-3 中「Manager 未驗證就 commit 腳本修正，造成 AC-11 9/9 FAIL」（UNVERIFIED，僅記憶）。

**Manager 是否有獨立驗證 DEV 交付的責任：** 有「核對」責任，沒有「獨立驗收」資格。`CLAUDE.md` §4 規定「Subagent 回報是資料，不是結論：以 `git status`／`git diff` 核對實際檔案」；但同條也禁止 Manager 代測、代審後宣稱獨立驗收。實際上 Manager 的核對品質不穩定，#212 PR-3 交付摘要「由子代理照開發報告彙整，AC 判定沒逐條對照 Head 上的實際測試就寫 VERIFIED」（記憶 `deliver-right-first-time`，PO 2026-12-13 批評原話有記錄）。

### 4.3 角色二：DEV（`developer` 子代理）（補充 C）

| 欄位 | 內容 |
| --- | --- |
| 指令來源 | `.claude/agents/developer.md`（公司級＋拾暖附加規則＋額度紀律）＋ Manager 的派工訊息 |
| 接收內容 | 依防汙染規則：派工包路徑、`po-decisions.md` 路徑、基準 SHA、授權範圍、READ-RULES、規格定位表、禁止 Git 指令（記憶 `dev-prompt-forbidden-git-ops`）；審查修正時另加審查原文 |
| 可存取上下文 | 只有派工訊息＋它自己讀的檔案；**看不到** Manager 與 PO 的對話、看不到 Gemini 對話 |
| 能否讀原始產品需求 | 技術上能讀全部 Repo；規則上 PRD 只讀前 3 行核版本，規格只讀定位表段落，不足可展開但須說明（READ-RULES v3）。**PO 的原始口語需求通常不在它的輸入內**，只透過派工包轉述 |
| 能否質疑／拒絕開工 | 能。派工範本紅線第 4 點要求動手前批判性審查，發現疑問「必須立即中斷」寫 `blocked-questions.md`；`developer.md`「開始前」第 4 點也要求停止回報 |
| 實作方式 | 在 Manager 建好的任務分支／worktree 改檔，大檔先 Grep 定位再分段讀，長輸出導檔 |
| 自測要求 | `corepack pnpm typecheck`、`corepack pnpm test`、`node scripts/check-shinuan-integrity.mjs` 退出碼 0，加派工包額外驗證 |
| 交付要求 | 異動清單、實際指令與輸出、未完成事項；聲明「開發驗證不等於 QA PASS」 |
| 完成判定 | 派工包 AC 全部自測通過＋守門腳本 0；但**由誰判定 AC 全過**沒有獨立機制，靠 Manager 核對 |
| 是否只做明列項目 | 是，`developer.md`：「只做派工指定的那一項交付；做完就回報結束」 |
| 是否有責任主動發現未列出的必要功能 | **規則上沒有明確要求**。紅線第 4 點要求質疑「規格盲點、隱含依賴」，但同時被要求只做明列範圍、不得擴權。「發現必要但未列的功能」只能透過停工提問，不能自己補。這是責任上的灰區（見 §10） |
| Git 權限 | 規則上無（`developer.md`：未經 PO 對該次操作授權不得 Git 寫入）；實務上 commit／push 由 Manager 做。例外：PR #281 的 PR 內文署名為「Claude Code（developer 子代理）」，表示該次子代理參與了 PR 文字（PARTIALLY VERIFIED） |

### 4.4 角色三：其他子代理

| 子代理 | 模型（設定） | 實際使用模型 | 角色 | 工具 | 實際使用證據 |
| --- | --- | --- | --- | --- | --- |
| `developer` | `sonnet`（固定） | sonnet 5.5 | 實作＋自測 | Read／Grep／Glob／Write／Edit／Bash | 大量（PR #255 commit trailer、TEST-288／289 `PROGRESS.md` 模型選擇行） |
| `architect` | 未固定，繼承呼叫端 | 未逐案記錄（UNKNOWN） | 設計、ADR、資料契約 | Read／Grep／Glob／Write／Edit | `SHINUAN-ART-DEV1` blocked-questions「architect R4 已修 schema」 |
| `reviewer` | 未固定；規則禁用 haiku | 記憶紀錄 #212 PR-3 預審 3 輪中 2 輪用 opus | 送外審前預審（G-3） | Read／Grep／Glob（唯讀） | 記憶 `session-efficiency-212-pr3`（UNVERIFIED 細節） |
| `qa` | 未固定；規則禁用 haiku | UNKNOWN | Copilot 不可用時 Fallback QA | Read／Grep／Glob／Write／Edit／Bash | 近期 5 案未使用；PO 指示「不要一再建議改派 Claude qa」（記憶） |
| 內建 `Explore`／`general-purpose` | 繼承 | UNKNOWN | 搜尋、彙整 | 依內建 | 記憶紀錄 #212 PR-3 曾派子代理彙整待裁定（約 7 萬 token），被評為不必要 |

**獨立性：** 子代理是新的前文，不繼承主視窗對話，這是唯一的技術隔離；但它們由同一個 Manager 撰寫派工訊息、同一模型家族、同一帳號額度。`reviewer` 預審**不算**獨立外審（G-3 明文）。`qa.md` 自承「角色指示本身不是 OS 沙箱」。

---

## 5. 實際工作流程（補充 B）

以下是**實際存在**的步驟（不是理想流程）。來源：`CLAUDE.md` §3～§5、`TEMPLATE-prompt-claude-dev.md`、`GUIDE-gemini-orchestrator.md` §3.1。

| # | 觸發 | 實際動作 | 必讀 | 工具 | 輸出 | 驗證／失敗處理 | 他方介入 | 重複風險 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | PO 在主視窗貼連結／啟動句，或 Gemini 以 `claude.exe -p` 叫我讀派工單 | **第一個動作**：讀派工單 → 讀 `task-package.md`、`po-decisions.md` | 派工單、派工包、po-decisions | Read | — | 派工包缺 → 停止問 PO | — | 新 session 都要重讀；派工單本身已大量轉述派工包 |
| 2 | 同上 | 核 PRD 前 3 行版本 v2.1.33；`git rev-parse` 核基準 SHA | PRD 前 3 行 | Bash | — | 不符停工 | — | 低 |
| 3 | 基準一致 | 自 `master` 切任務分支（近期多用本機暫存目錄下的獨立 worktree） | — | git | 分支 | — | — | 低 |
| 4 | 開工前 | **批判性審查**（範本紅線第 4 點）：規格盲點、架構風險、前置缺失；有疑問寫 `blocked-questions.md`（①質疑②建議③優缺點）並停工 | 規格定位表段落 | Read／Grep | blocked-questions | 等 PO 裁定 → 轉 `po-decisions.md` D 項後復工 | PO（Gemini 轉寫） | 實務上審查有時由子代理開工後才發現（見 §6） |
| 5 | 可開工 | 在 `PROGRESS.md` 寫模型選擇行；派 `developer`（防汙染：只給路徑與範圍） | — | Agent | 子代理工作 | 子代理超 40 次工具呼叫或壓縮一次仍未完成 → 寫交接檔、改派新子代理 | — | **子代理會再讀一次派工包與規格**（Manager 已讀過） |
| 6 | 子代理回報 | 以 `git status`／`git diff` 核對實際檔案；跑 typecheck／test／守門腳本 | diff | Bash | 驗證紀錄 | 不符 → 再派修正 | — | 子代理已跑過一次全量測試，Manager 常再跑一次 |
| 7 | （G-3）送外審前 | 派 `reviewer` 預審 | diff、AC | Agent | 預審報告 | 有 Blocking → 回步驟 5 | — | 預審 vs 外審 vs QA 三次讀同一 diff |
| 8 | 驗證通過 | 明列 `git add`、commit（角色分工字串）、push、`gh pr create`；PR 內文含 `## QA 注意事項（相關踩雷）`、`## 待 PO 裁定` | — | git／gh | PR | — | — | — |
| 9 | PR 建立 | 依 `TEMPLATE-prompt-code-review.md` 產生外審派工單、跑 `check-dispatch-consistency.mjs`、貼 PR | 範本 | node／gh | 外審派工單留言 | 檢查失敗 → 修派工單 | — | 外審派工單大量複述交付摘要 |
| 10 | 同上 | 寫 `delivery-summary.md`（含 D 對照表）並全文貼 PR | po-decisions | Write／gh | 交付摘要留言 | — | — | 交付摘要＋PR 內文＋外審派工單三份內容高度重疊 |
| 11 | 結束 | 寫 `DEV-DONE.txt`／`FIX-DONE.txt`；3 行回報 | — | Write | 完成訊號 | — | Gemini 讀完成訊號接手跑 Codex | — |
| 12 | Codex 退回 | 依退回內容修正（小修派新 sonnet 子代理），重走步驟 6～10 | 審查報告 | 同上 | 新 Head | 同根因全檔掃 | Gemini 或 PO 再叫我 | **每輪都重寫交付摘要與派工單**（#212 PR-3 Head 變 4 次，每次 15～20 萬 token，記憶） |

**派工前檢查規則與 DEV 派工模板（補充 B 要求）：** 目前「Manager 派工前檢查規則」沒有獨立文件，分散在：
- `CLAUDE.md` §3（PRD 版本、Issue／派工包／po-decisions、基準 SHA、不清楚就問）與 §6（8 種暫停條件）；
- `TEMPLATE-prompt-claude-dev.md` 紅線第 4 點「Design 批判性審查與中斷回報（強制）」；
- PO 核准的 G-1（AC 完整度）、G-2（模型）、G-3（預審）；記憶「派工送出前對照實況自查」「設計後先列全部待裁定」「大型任務先問值不值得」。

`TEMPLATE-prompt-claude-dev.md` 的結構（Dropbox 檔，公開 Repo 不轉貼全文）：必讀基準檔案 → 固定區塊 READ-RULES v3 → 規格定位表 → 基準與分支 → 固定區塊 ROLES v2 → SIGN v3 → ENV-RERUN v1 → DECISION-TRACE v1 → 相關踩雷（派工人必填）→ 絕對紅線（4 點，含批判性審查）→ 額度紀律（4 點）→ 無人互動指令寫法（6 點）→ Manager 派工、交付與上鏈強制要求（6 點）。**Manager 派給 `developer` 子代理的訊息沒有固定範本**，由 Manager 每次依「防汙染」與「禁止 Git 還原指令」記憶自行撰寫（例：`SHINUAN-ART-DEV1/dev/dispatch-dev.md`）。

**補充 B 逐題回答：**

| # | 問題 | 答案 | 依據 |
| --- | --- | --- | --- |
| 1 | 第一個動作 | 讀派工單，再讀派工包與 po-decisions | `CLAUDE.md` §3 |
| 2 | 是否被要求先質疑再派 DEV | **是**（紅線第 4 點寫「動手寫程式前」）；但範本把它寫成 Manager 與子代理都適用，**實際多由子代理在開工後提出** | 範本；§6 證據 |
| 3 | 必須直接核對 PRD／SPEC／Design？ | PRD 只核版本（前 3 行）；SPEC／Design 只讀定位表段落，不足可展開 | READ-RULES v3 |
| 4 | 檢查最新 Repo 狀態？ | 是，核基準 SHA；但只核「HEAD 是否等於派工單寫的 SHA」，**不要求**核對派工包描述與現行程式碼是否一致 | `CLAUDE.md` §3 |
| 5 | 檢查需求缺漏、矛盾、依賴？ | 規定有（紅線第 4 點）；無檢查清單、無產出格式要求（除非有疑問） | 範本 |
| 6 | 檢查素材、技術環境、測試條件？ | 部分：記憶「派工送出前對照實況自查」要求核對換行、測試 fixture、VS Code 設定；ENV-RERUN 管實機環境。**素材是否齊備沒有明文檢查項** | 記憶、FIXED-BLOCKS |
| 7 | 有權拒絕或退回不完整派工？ | 有權「停工提問」（blocked-questions），**沒有**明文的「退回派工」或「拒絕」機制；裁決者是 PO | 範本 |
| 8 | 有權自行補足工程細節？ | 在授權範圍內的實作細節可以；涉及規格、數值、門檻、契約一律不行（紅線第 4 點「不得自行猜測、放寬門檻或硬改」） | 範本、`AGENTS.md` §2 |
| 9 | 哪些疑問需 Gemini 或 PO 回答 | 規則上**全部由 PO 裁定**；Gemini 只負責轉寫到 `gemini-questions.md` 與 `po-decisions.md` | 入口檔規則 15、GUIDE §6 |
| 10 | 何時可以派給 DEV 的明確條件 | **沒有單一明文 Gate**。實際條件是：派工包＋po-decisions 存在、基準 SHA 一致、沒有未裁定的擋工問題 | 綜合推論，`UNVERIFIED` 為正式 Gate |

---

## 6. 現有治理與防錯機制

| 機制 | 等級 | 說明與證據 |
| --- | --- | --- |
| 需求澄清 | **B** | `CLAUDE.md` §3-4、§6 規定不清楚就問 PO；有執行（40 個任務夾有 `blocked-questions*.md`）。但 PO 口語需求到派工包的轉換不在 Claude 職責內，Claude 只能對派工包澄清 |
| 派工前審查（Manager 對派工包） | **B** | 紅線第 4 點規定；實例：`SHINUAN-ART-03-REDRAW` Q1 指出「肉球特寫／舉掌顯示機制根本不存在」並附 A／B／C 方案、Q2 指出基準 SHA 不一致。但多數質疑是**開工後**才提出（`SHINUAN-ART-DEV1` Q1：schema 在 ajv strict 下無法編譯，是子代理實作時發現） |
| 主動質疑及反駁 | **B** | 有實例（上列；`SHINUAN-WEB-E2E-01` B1 指出 e2e 預期與 D8-rev 產品行為衝突）。未找到「Manager 拒絕整張派工」的案例 |
| 技術可行性檢查 | **B** | 同上；`SHINUAN-UX-ADOPT-REVAMP` Stage 1 質疑「Android 靜態卡片走原生 Kotlin，不是 TS」，屬開工後可行性發現 |
| 規格完整性檢查 | **B** | G-1（AC 完整度）由派工人寫入；PO 曾指出 Manager 撰寫的 QA 派工單與派工包「矛盾很多」（2026-12-07，4 個矛盾，記憶 `dispatch-self-check-against-reality`） |
| 開工 Gate | **C** | 沒有單一明文 Gate 文件；只有「有擋工問題就停」。未找到 Manager 簽出「可開工」紀錄 |
| 依賴關係檢查 | **C** | 紅線第 4 點提到「前置缺失、隱含依賴」；無檢查清單、無產出要求。Issue 間依賴由 Gemini／PO 決定 |
| RD 自測 | **A** | 每張 PR 交付摘要有 typecheck／test／守門腳本輸出（PR #290、#293 交付摘要留言） |
| 獨立 QA | **B** | 規定 Copilot 兩部分 QA；近期多以 PO 書面例外免做或只做 Part A：#277（D9 免做）、#281（PO 授權免 Copilot QA）、#268（PO 指示暫不做）、#290／#293 為 `PARTIALLY VERIFIED`（Part A only）。非 Claude 職責，但影響 Claude 交付的最終驗證 |
| 自主探索與破壞性測試 | **E**（對 Claude 而言） | Claude 的規則只要求依 AC 自測，沒有探索／破壞性測試要求；`qa` 子代理定義也以「依驗收條件」為主 |
| 內部 Review | **B** | G-3 規定送外審前派 `reviewer` 預審；#212 PR-3 有執行（3 輪），但在建 PR 之後才做；近期 PR（#290、#293）交付摘要未見預審紀錄（UNVERIFIED，未逐份全文搜尋） |
| 外部 Review | **A** | Codex CLI 每張 PR 都有，腳本自動上鏈（PR #277 R1～R3、#293 R1～R3、#255 R1～R5） |
| Blocking 管理 | **A** | `blocked-questions.md` → PO 裁定 → `po-decisions.md` D 項 → 標「已解決」（`SHINUAN-ART-DEV1`：「已解決（2026-12-17 15:26，Manager 記錄）：PO 裁定 D6 採方案 B…復工」） |
| PO 驗收 | **A** | Merge 一律 PO 書面授權（DISPATCHER.txt「PO D12 R3-A 授權合併 PR #293」） |
| 帳號切換與工作交接 | **D** | 沒有針對「Claude 帳號切換」的規定；實際靠 Dropbox 檔案與 GitHub 自然接續。額度用盡時由 Gemini 接手補文件（PR #293 D10）或 Gemini 直接修程式（PR #255 R2～R4） |
| 上下文恢復 | **A** | SessionStart Hook（`.claude/settings.local.json`）自動載入記憶索引與入口檔；大單分段＋`stage-<N>-status.md`（GUIDE §3.1） |
| 模型選擇及額度管理 | **B** | 規則齊全（`CLAUDE.md` §4、`developer.md` 額度紀律、範本額度紀律 4 點、`--max-budget-usd 5`）；有執行證據（TEST-288／289 `PROGRESS.md`「模型選擇：developer=sonnet」）；但 135 個任務夾中只有 8 個有模型選擇行，且 #212 PR-3 仍發生大量浪費 |

---

## 7. 實際工作能力矩陣

信心水準：高＝有多個 GitHub 原始證據；中＝有少量證據或僅記憶；低＝推論。

| 工作 | 模型能力 | 環境支援 | 工具權限 | 成功案例 | 失敗／返工 | 需他 AI | 適合主責 | 額度／協調成本 | 證據／信心 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 產品規劃與需求分析 | 具備 | 支援 | 有 | 未擔任主責 | — | PO 決定 | 否（協助） | 中 | 規則未指派；低 |
| Game Design | 具備文字設計能力 | 支援 | 有 | 無 | — | PO | 否 | — | 無證據；低 |
| UI/UX 設計 | 能寫 UI 程式，無法自己目視 | 部分（無瀏覽器工具、只能讀截圖） | 有 | PR #255 UX 改版 Stage 1～4 實作 | #255 經 5 輪 Codex 才 APPROVED | PO 目視 | 實作可，設計否 | 高 | PR #255；中 |
| 美術設計及素材生成 | 無圖像生成能力 | 不支援 | 無 | — | — | Gemini／外包 | 否 | — | 工具清單；高 |
| 動畫與視覺品質評估 | 能讀靜態截圖，無法看動態 | 部分 | 部分 | — | — | PO 目視 | 否 | — | 中 |
| 技術架構設計 | 具備 | 支援（`architect` 子代理） | 有 | ART-DEV1 schema 設計（architect） | ART-DEV1 Q1 schema 在 strict 下無法編譯，architect 修到 R4 | PO 裁定 | 可（需 PO 核准） | 中 | blocked-questions；中 |
| 工程派工及任務拆解 | 具備 | 支援 | 有 | ART-DEV1 由 Manager 派工 | QA 派工單 4 個矛盾（2026-12-07）；DEV-1～4 被 PO 認為無成效而暫緩 | — | 可（但要對照實況） | 中 | 記憶；中 |
| Repository 深度分析 | 具備 | 支援 | 有 | 多數任務 | — | — | 是 | 大檔讀取耗量高（#169） | 範本 #169 紀錄；高 |
| 程式開發及除錯 | 具備 | 支援 | 有 | PR #290、#281、#268 首輪 APPROVED | PR #255、#277、#225、#180 多輪退回 | 外審 | 是 | 中～高 | PR；高 |
| 跨模組影響分析 | 具備 | 支援 | 有 | — | #255 R2～R4 連續抓到 reset 錯誤處理問題，表示呼叫端影響未一次看完 | 外審補強 | 是（需加強） | 中 | PR #255；中 |
| 測試設計及執行 | 具備 | 支援 | 有 | 每張 PR 自測 | #212 PR-3 腳本修錯致 AC-11 9/9 FAIL（記憶） | — | 是（自測） | 全量測試耗時、不得並行 | 中 |
| 自主探索與破壞性測試 | 具備 | 支援 | 有 | 未發現 | — | — | 可協助 | — | 無證據；低 |
| Code Review | 具備 | 支援（`reviewer`） | 有 | 預審有執行 | #212 PR-3 預審 R2 仍有前輪漏列 | 外審必須 | 不得審自己 | 中 | 記憶；中 |
| PRD／SPEC／Design 一致性稽核 | 具備 | 支援 | 有 | blocked-questions 多次指出矛盾 | 範本只准讀定位段落，可能漏看 | — | 可協助 | 讀 PRD 成本高 | 中 |
| 實際 App 操作及視覺驗證 | 能下 adb 指令、讀截圖 | 部分 | 部分 | 過去 S21 驗證腳本（UNVERIFIED 細節） | 子代理 adb reboot 斷線（記憶 #212） | PO 目視 | 否 | 高、易卡住 | 中 |
| GitHub Issue／PR 管理 | 具備 | 支援 | 有 | 建 PR、上鏈、署名 | 署名時間估算錯 6 處（#200，記憶） | — | 是 | 低 | 高 |
| 專案進度管理 | 具備 | 部分 | 有 | — | — | Gemini 主責 | 否 | — | 規則；中 |
| 文件管理 | 具備 | 支援 | 有 | 交付摘要、派工單 | 交付摘要膨脹到 350 行、整份重寫 4 次（記憶 #212） | — | 是 | 高 | 中 |
| 自動化及例行工作 | 具備寫腳本能力 | 支援 | 有 | Dropbox 腳本（UNVERIFIED 作者） | — | — | 可 | — | 低 |
| 長時間自主執行 | 受前文壓縮與額度限制 | `-p` 模式背景子代理約 10 分鐘上限 | 有 | 大單分段 | #169 11 分鐘用掉 5 小時額度 38% | — | 有條件 | 高 | 範本 #169；高 |
| 跨 AI 協調 | 不能直連 | 經檔案／GitHub | 有 | Codex 外審派工單自動流程 | #293 額度用盡改由 Gemini 補 | Gemini | 否 | 中 | PR #293；高 |
| 帳號切換後任務接續 | — | 靠檔案 | — | — | — | PO | — | UNKNOWN | 低 |

---

## 8. 實際執行證據

### 8.1 最近 5 個由 Claude 實際擔任 Dev 的已完成任務

（依合併時間由新到舊；PR #285、#286 角色字串寫 `Dev=Claude Code`，但交付摘要署名為 Gemini、commit 無 Claude 協作者標記、任務夾無 Claude 執行紀錄，**無法確認 Claude 是否實際參與**，故排除，列入 §8.3。）

| 案例 | 原始需求 | Claude 的工作 | 結果 | 問題／返工 | 證據 |
| --- | --- | --- | --- | --- | --- |
| **#289 → PR #293**（跨 AI） | 修復 master 既有測試失敗並補強測試時限 | Manager（sonnet）派 developer（sonnet）7 檔小修、交付摘要 | Codex R1、R2 `CHANGES REQUESTED`，R3 `APPROVED`；Copilot 只做 Part A，`PARTIALLY VERIFIED`；PO D12 合併 `36facb7` | R1 退回 1 Blocking＋1 Non-blocking，PO 裁定 D08／D09 修訂 AC-6；**Claude 週額度用盡**，D10 改由 Gemini 在交付摘要加附錄回應 R2 | [PR #293](https://github.com/blissjoy/shinuan/pull/293)；`tasks/SHINUAN-TEST-289/` |
| **#288 → PR #290**（順利） | 補齊 compositing 資產目錄並補強測試時限 | developer 改 2 測試檔；遇基準既有失敗停工寫 blocked-questions；D05b 後 Manager 親自改檔交付 | Codex R1 直接 `APPROVED`；Part A `PARTIALLY VERIFIED`；PO D06 合併 `2677a8b` | 派工單有 r2、r3 兩次續派（開工前 blocked 兩輪），Code Review 零退回 | [PR #290](https://github.com/blissjoy/shinuan/pull/290)；`tasks/SHINUAN-TEST-288/dev/blocked-questions.md` |
| **#269 → PR #281** | 移除 D8-rev 後走不到的舊領養殘留 | developer 子代理實作（交付摘要三輪內部修正） | Codex R1 `APPROVED`；PO 授權免 Copilot QA 合併 `8eb6cb2` | 交付摘要遲貼，Gemini 依 PO 指示補貼並補錄裁定；交付摘要署名時間缺日期 | [PR #281](https://github.com/blissjoy/shinuan/pull/281)；`tasks/SHINUAN-ADOPT-CLEANUP-01/` |
| **#270 → PR #277**（返工＋例外） | ART-01 DEV-1 資產登錄冊 JSON Schema | Manager（opus）兼派工人；architect 設計 schema、developer（sonnet）實作；**Manager 經 PO D9 書面例外執行 Merge** | Codex R1 1 Blocking；R2 0 Blocking 但署名不在第一行仍判 `CHANGES REQUESTED`；R3 `APPROVED`；QA 未執行（D9）；合併 `c3c4115` | 開工中 Q1 schema 在 ajv strict 下無法編譯（D6 改方案 B）；事後 PO 認為 DEV 系列無成效，DEV-2～4 暫緩（DEV3 D11） | [PR #277](https://github.com/blissjoy/shinuan/pull/277)；`tasks/SHINUAN-ART-DEV1/` |
| **#267 → PR #268** | Web e2e 對齊 | Manager（opus）＋developer | Codex `APPROVED`；PO 指示不做 Copilot QA；合併 `89afca0` | 開工中 B1：e2e 預期與 D8-rev 產品行為衝突，停工請 PO 裁定 | [PR #268](https://github.com/blissjoy/shinuan/pull/268)；`tasks/SHINUAN-WEB-E2E-01/dev/blocked-questions.md` |

### 8.2 補充返工案例

| 案例 | 經過 | 返工原因歸屬（不預設上游） | 證據 |
| --- | --- | --- | --- |
| **#254 → PR #255** | Claude（sonnet，經 `claude.exe -p` 分 4 段）實作 Stage 1～4 與 R1 修正；Codex 共 5 輪（R1～R4 `CHANGES REQUESTED`）。R2～R4 修正由 **Gemini 執行**，但角色字串仍寫 `Dev=Claude Code`，且 po-decisions 未找到對應「角色變更」紀錄 | R1～R4 多為「清除資料重來」錯誤處理路徑（吞錯、未 await、狀態查詢失敗未區分）：**屬 DEV 實作缺陷**，且 G-1「出錯路徑須釋放資源並附測試」已是既有規則仍未一次做到；R2～R4 屬修正未一次掃完同類問題 | [PR #255](https://github.com/blissjoy/shinuan/pull/255)；commit `75b17af`（Claude）、`0f70b0c`／`a59cdbc`／`eac6e9f`（無 Claude 標記） |
| **#212 PR-3 → PR #225** | 預審 R1 退 4 Blocking、R2 又 1 項前輪漏列；Head 變 4 次，每次重寫交付文件；PO 原話「一退再退，連小問題都不能一次修好」「codex 只用 67 秒就審完你做了一下午的東西」 | **Manager 審查與交付流程缺陷**為主：交付摘要由子代理照開發報告彙整、未逐條對 Head 核 AC 就寫 VERIFIED；預審在建 PR 後才做；為小事派子代理；授權拆五次問 | [PR #225](https://github.com/blissjoy/shinuan/pull/225)；記憶 `deliver-right-first-time`、`session-efficiency-212-pr3`（PO 原話有記錄，細節 UNVERIFIED） |
| **PR #180**（9 輪審查） | 入口檔規則 14 引用「PR #180 9 輪審查檢討」，催生 DECISION-TRACE 與 REVIEW-COMPLETE 固定區塊 | 混合：審查者每輪未一次列完（REVIEW-COMPLETE 針對審查端）＋修正改壞先前 D 項（DECISION-TRACE 針對開發端） | [PR #180](https://github.com/blissjoy/shinuan/pull/180)（27 則留言）；`00-START-HERE.md` 規則 14 |
| **#163 QA 派工單**（2026-12-07） | Manager 撰寫的 QA 派工單有 4 個與實況矛盾（隔離等級、無出處預期值、CRLF 與 `diff --check` 互斥、AC-4 指定檔案自相矛盾） | **Manager 派工缺陷**：只根據範本與一般假設，沒有打開實際檔案 | 記憶 `dispatch-self-check-against-reality`（UNVERIFIED 原始連結） |

### 8.3 角色歸屬無法確認的案例

PR [#285](https://github.com/blissjoy/shinuan/pull/285)（#271）、[#286](https://github.com/blissjoy/shinuan/pull/286)（#273）：內文角色字串 `Dev=Claude Code`，但交付摘要首行署名為 `Gemini（Antigravity）`、commit 只有 PO 帳號作者無 Claude 協作者標記、任務夾 `dev/` 只有 Gemini 署名的交付摘要。**結論：UNKNOWN**；若實際是 Gemini 開發，則角色字串不實、且違反 GUIDE §0「Gemini 不寫程式」。需 Gemini 報告或 PO 確認。

### 8.4 補充 B：質疑機制實例

| 項目 | 實例 |
| --- | --- |
| 曾提出的質疑 | ART-03-REDRAW Q1（機制不存在）、Q2（基準 SHA 不一致）、Q3（測試預期值與規格連動）；ART-DEV1 Q1（schema 無法編譯）；WEB-E2E-01 B1（e2e 與產品裁定衝突）；TEST-288（超出授權的既有失敗）；UX-ADOPT-REVAMP Stage 1（Android 走原生 Kotlin） |
| 如何解決 | 一律 PO 裁定成 D 項，寫入 `po-decisions.md`，blocked-questions 標「已解決」後復工（ART-DEV1 D6、TEST-288 D04／D05b） |
| 未解決就開工 | 未找到證據（UNVERIFIED，未逐一稽核 40 個 blocked-questions 檔） |
| 未提出質疑直接開工 | 每張派工單都會進入實作，**沒有「質疑結果：無」的書面紀錄**，因此無法證明開工前有做審查；ART-DEV1、UX-ADOPT-REVAMP、WEB-E2E-01 的問題都是實作中才發現，表示開工前審查未抓到 |
| 完成質疑流程仍返工 | 有：ART-DEV1 經 Q1／D6 後，PR #277 仍被 Codex R1 退 1 Blocking；TEST-289 R1 被退後 PO 修訂 AC-6（D09）；#254 有 `blocked-questions.md`（Stage 1）仍經 5 輪審查 |

---

## 9. 額度及工作效率（補充 F）

| 問題 | 現況 | 依據 |
| --- | --- | --- |
| 最耗額度的工作 | ① 子代理整份讀大檔（#169：71 步內前文 1.8 萬→34 萬 token，11 分鐘用掉 5 小時額度 38%）；② 長期接續的子代理（#121 接續 4 輪，每次帶 33～39 萬 token）；③ 交接文件整份重寫（#212 每次 15～20 萬 token）；④ `developer` 子代理佔用量 47%（2026-12-05 `/usage`） | 範本額度紀律段、記憶 `subagent-cost-fresh-for-small-fixes`、`session-efficiency-212-pr3` |
| 重複讀取／分析 | 派工單→派工包→Manager 讀→子代理再讀；交付摘要、PR 內文、外審派工單三份重疊；子代理與 Manager 各跑一次全量測試；預審、外審、QA 讀同一 diff | §5 表格「重複風險」欄 |
| 因他方交付不完整而增加成本 | 派工包與現行程式碼不符（UX-ADOPT-REVAMP Stage 1：Android 實作語言；ART-03-REDRAW：機制不存在、基準 SHA 不一致）；Codex 署名格式不符導致無 Blocking 也要重跑一輪（PR #277 R2、#255 R1） | §8 |
| 因自身缺陷造成返工 | #255 錯誤處理路徑、#212 PR-3 交付流程、#163 QA 派工單矛盾、#200 署名時間錯誤並誤指 Codex | §8.2 |
| 可交給 Script／CI 的工作 | 守門腳本、一致性檢查、Codex 結果上鏈已腳本化；**仍由 LLM 做**的：交付摘要中的指令輸出彙整、D 對照表格式、署名時間、PR 內文與派工單的重複段落，可由腳本產生 | 推論（低） |
| 帳號切換是否造成上下文遺失 | 新 session 本來就不帶舊對話，靠 Hook＋檔案恢復；**未找到**因 Claude 帳號切換而重做的紀錄。實際觀察到的是「額度用盡→改由 Gemini 補位」（#293 D10、#255 R2～R4），造成角色字串與實際執行者不符 | UNKNOWN（無帳號切換紀錄） |
| 實際 Token／額度紀錄 | 只有零星：#169 38%、`/usage` 47%、`--max-budget-usd 5`、#293 週額度上限。**沒有系統化的每任務用量紀錄** | UNKNOWN（整體） |
| 公司 vs 個人授權 | 無法確認兩帳號的方案類型、上限與條款 | UNKNOWN |

---

## 10. 自我職能評估（初步，不變更現行角色）

**最適合主責：**
- 程式實作與除錯（有 #290、#281、#268 首輪 APPROVED 的案例）。
- Repo 分析、在 Git／GitHub 上完成分支、commit、PR、上鏈等機械但需精確的交付。
- 開工時對照現行程式碼發現派工包與實作不符（blocked-questions 有多例）。

**適合協助、不適合主責：**
- 技術架構設計（需 PO 核准；ART-DEV1 schema 修到 R4）。
- 派工包與 QA 派工單撰寫（有矛盾紀錄；須對照實況）。
- PRD／SPEC 一致性稽核（受 READ-RULES 限讀，可能漏看）。
- 實機操作（可下指令，不能看動態畫面）。

**不適合由自己執行：**
- 美術素材生成（無能力）、動畫與視覺品質最終判定（無法目視動態）。
- 同任務的獨立 Code Review 與獨立 QA（規則禁止，且同模型家族盲點）。
- 產品需求決策與數值平衡（PO 權限）。

**角色與實際能力不匹配：**
1. 「Manager 核對子代理交付」被規定為責任，但實際常把彙整也交給子代理，核對流於形式（#212 PR-3）。
2. 「開工前批判性審查」寫在範本，但沒有「審查無異議」的書面產出，實際問題多在實作中才浮現。
3. 角色字串 `Dev=Claude Code` 是固定字串，額度用盡時實際由 Gemini 修正（#255）或歸屬不明（#285、#286），可追溯性失真。

**責任重疊：**
- Manager 與 Gemini：PO 直接派工時 Manager 也寫派工包；兩者都核對交付摘要。
- Manager 與 `developer`：PO 可指定 Manager 親自改檔（D05b），兩者都可能改同一檔。
- `reviewer` 預審與 Codex 外審讀同一 diff。

**責任真空：**
- 「PO 原始口語需求是否完整進入派工包」——Claude 只看得到派工包，沒有人被指定做需求追溯對照（Gemini 職責範圍待其報告確認）。
- 「未列在派工單但產品必要的功能」——DEV 只做明列，Manager 沒有明文責任補洞，只能停工提問。
- 「派工包描述與現行程式碼一致性」在派工**前**由誰確認——目前靠 Dev 開工後撞到。
- 探索性／破壞性測試——Claude 側不存在，QA 側近期多被免做或只做 Part A。
- 每任務額度用量紀錄——無人負責。

**已存在但未有效執行的機制：**
- G-3 預審（近期 PR 未見紀錄）、模型選擇行（135 個任務夾僅 8 個有）、`DEV-DONE.txt`（僅 3 個任務夾有）、角色變更行（#255 缺）、獨立 QA（近期多為例外免做或 Part A）。
- 記憶只寫 D 槽的規則（自動記憶目錄仍有副本）。

**尚需其他 AI 或 PO 提供的資訊：**
- Gemini：PR #285、#286、#255 R2～R4 的實際開發者與依據；PO 口語需求轉派工包的追溯方式。
- PO：兩個 Claude 帳號的方案類型（公司／個人）與上限；是否同意本報告不轉貼 Dropbox 範本全文。
- Codex：PR #277 R2、#255 R1「署名格式」退件是否應計入 Code Review 退件率。

---

## 11. 交付說明

### 11.1 #297 章節與 ASIS-02 補充單對照

| 要求 | 位置 |
| --- | --- |
| 共用 §3～§10 | 本報告 §3～§10 |
| 補充 A（Manager 角色） | §4.1、§4.2 |
| 補充 B（接收 Gemini 派工流程、質疑實例） | §5、§8.4 |
| 補充 C（DEV 角色） | §4.3 |
| 補充 D（Subagent 與模型調度） | §3、§4.4 |
| 補充 E（交付契約與返工歸因） | §5、§8.2 |
| 補充 F（帳號及額度） | §3、§9 |

### 11.2 待 PO 裁定

1. **Dropbox 範本全文是否可放進公開 Repo：** #297 要求提供完整 DEV 派工模板與檢查規則，但入口檔規定手冊與安全設定不得貼到 GitHub。本報告只放結構摘要。選項：A 維持摘要（建議）；B PO 書面授權後補全文。
2. **分支命名：** 依 #297 指示使用 `ai-collaboration`，與 `AGENTS.md` §4.3 命名規則 `<類別>/issue-<編號>-<簡述>` 不同；本次以 PO 明確指示為準，請確認。

### 11.3 規格／Design 異動聲明

本次**未修改** `docs/specs/`、`docs/PRD/`、Design 文件、程式碼、角色指令與治理文件；只新增本報告一檔。

### 11.4 未確認事項彙總

Claude 兩帳號方案與上限（UNKNOWN）、每任務 token 用量（UNKNOWN）、PR #285／#286 實際開發者（UNKNOWN）、近期 PR 的 G-3 預審是否執行（UNVERIFIED）、40 個 blocked-questions 是否都在裁定後才復工（UNVERIFIED）、`architect`／`reviewer` 子代理各次實際模型（UNKNOWN）。

---

## 12. 調整與改進建議（Claude 自評，供 PO 參考，未實施）

> **署名：** AS-IS 盤點追加｜Claude Code（AI Manager，VS Code 擴充套件主視窗）｜模型 claude-opus-5-5｜2026-12-20 22:17（台北時間）

本節依 PO 2026-12-20 指示追加，只是建議，**未變更任何現行角色、範本或流程**。

### 12.1 優先處理（成本低、效果直接）

1. **開工前的質疑要留下書面紀錄，而且要在派給 DEV 之前做完。**
   - **現況：** 只有發現問題時才寫 `blocked-questions.md`；沒發現問題時什麼都不寫，無法證明開工前真的審查過。ART-DEV1、UX-ADOPT-REVAMP、WEB-E2E-01 的問題都是寫程式時才撞到（§8.4）。
   - **建議：** Manager 派給 DEV 之前，固定產出一份 `preflight.md`（10～20 行）：
     - 派工包提到的每個檔案、函式、機制，在現行程式碼是否存在（grep 確認，附行號）；
     - 基準 SHA 是否一致；
     - 需要的素材是否已在 Repo；
     - 測試環境是否可用；
     - 結論寫「可開工」或「擋工題清單」。
   - 這份由 Manager 自己做，不派子代理；沒有它就不能派 DEV。這就是目前缺少的「開工 Gate」（§6 等級 C）。

2. **PR 上的角色分工要寫實際執行者，不要用固定字串。**
   - **現況：** PR #255 第 2～4 輪修正實際由 Gemini 執行，PR #285、#286 看不出 Claude 參與，但都寫 `Dev=Claude Code`（§8.2、§8.3）。
   - **建議：** commit 一律帶協作者標記；交付摘要逐輪寫「本輪實際修改者」；換人時一定加「角色變更」行。
   - **檢核：** PR 寫 Dev 是 Claude、但 commit 都沒有 Claude 協作者標記時，由腳本自動擋下，不需要 LLM 判斷。

3. **交付文件改成「腳本產生為主，LLM 只寫判斷」。**
   - **現況：** 交付摘要、PR 內文、外審派工單三份高度重疊，每換一次 Head 就整份重寫（#212 每次 15～20 萬 token）。
   - **建議：** 由腳本產生基準與 Head SHA、異動檔案清單、指令輸出摘要、署名時間、D 對照表空白表格；LLM 只填「判斷與待 PO 裁定」。換 Head 時只追加一小節，不整份重寫。
   - 這是 #212 最大的浪費來源，預估省額度效果最明顯。

4. **Manager 不能把核對工作外包給子代理。**
   - 子代理交回後，Manager 親自逐條對照 AC，每個 `VERIFIED` 附 Head 上的「檔案:行號」或實測輸出，然後才建 PR。
   - 目前只存在於 Claude 記憶，尚未寫入範本；建議寫進範本成為固定步驟。

### 12.2 流程調整（需 PO 裁定）

5. **切清楚預審與外審的分工，避免三方重讀同一份 diff。**
   - **現況：** G-3 reviewer 預審近期無執行證據，卻仍留在規則中。
   - **選項 A：** 正式取消預審，直接送 Codex（Codex 審查通常數分鐘，比 Claude 以 opus 預審便宜）。
   - **選項 B：** 保留預審，但只查固定清單（錯誤處理路徑、呼叫端影響、同類問題是否掃完），用 sonnet、限一輪。
   - **建議 A**；退回時「同類問題全檔掃一遍」要確實執行。

6. **把「派工包與現行程式碼是否一致」移到派工前。**
   - 目前此項無人負責（§10 責任真空）。建議派工人撰寫派工包時，必須附上關鍵機制在現行程式碼的位置。
   - 派工人做不到時，改由 Claude 先做一次唯讀的「派工可行性核對」再定稿派工包，比開工後停工提問便宜。

7. **寫明 DEV 對「派工單未列、但產品必要的功能」的責任。**
   - **建議：** DEV 不自行補做，但交付摘要固定加一節「發現但未做的必要項」，由 Manager 轉入 `## 待 PO 裁定`，把責任真空變成可追蹤清單。

8. **讓獨立 QA 的例外次數可見。**
   - **現況：** §8.1 近期 5 案中，3 案免做 QA、2 案只做 Part A。
   - **建議：** 每次例外在 PR 標明原因與風險並定期統計；若長期免做，應正式調整門檻，而非逐案例外。

### 12.3 額度與接續

9. **每個任務記錄用量。** 每段結束把 `claude.exe -p` 輸出的花費與前文大小寫進 `PROGRESS.md`；主視窗由 PO 於任務結束時記一次用量頁面百分比。沒有數據就無法判斷哪個角色或流程最耗額度（§9 目前全為 UNKNOWN）。

10. **把額度用盡時的接手規則寫清楚。**
    - **現況：** Claude 額度用盡時由 Gemini 臨時補位，包括直接修程式（PR #255），與 `GUIDE-gemini-orchestrator.md` §0「Gemini 不寫程式」衝突。
    - **建議：** 明訂接手順序（例如等額度重置、改派 Codex 當 Dev、PO 裁定），由 PO 逐案核准並記錄，不靠臨時判斷。

11. **記憶統一放在一處。** 合併 D 槽與使用者家目錄下自動記憶兩處；任務狀態類條目於結案後清除，只留規則類條目，減少每次 session 載入量。

### 12.4 角色定位（初步看法）

12. **Claude 較適合的定位是「工程實作＋開工前技術核對＋精確交付」。** 不建議由 Claude 兼任派工人、撰寫 QA 派工單或做視覺判定。PO 直接派工時由 Manager 寫派工包，是目前責任重疊與派工矛盾（#163）的來源之一；建議派工包一律由同一角色負責，Claude 只做第 1、6 點的可行性核對與回饋。

**建議順序：** 先做第 1～4 點。這四項不需要改變組織分工，只要改範本與補腳本，就能直接降低返工與額度消耗；第 5～12 點需 PO 裁定。
