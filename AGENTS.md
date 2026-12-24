# AGENTS.md — 拾暖伴伴（shinuan）AI Agent 共用工程規範

規則版本標記：RS-AGENTS-20261222-R1-72ab3d48

本文件適用於所有參與本專案的 AI Agent（Claude Manager、Claude Subagents、GitHub Copilot、Codex、ChatGPT、Gemini 及其他外部 AI 產出的內容）。
角色專屬規則另見：`CLAUDE.md`（AI Manager）、`.claude/agents/*.md`（Subagents）、`.github/copilot-instructions.md`（Copilot）。

本專案屬拾戰 AI Studio（SHIZHAN）旗下產品，正式導入拾戰已生效制度 **P-08 v0.3、GOV-003 v0.1、MOS v0.3**（PRD §5.4.1）。依 P-08：公司制度為最低標準，本專案可加嚴、不可放寬；兩者衝突時停止有疑義的操作並提交 PO 判定。

---

## 1. 唯一正式規格

- **唯一正式規格依據：** `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md`，版本 **Master PRD v2.1.36**。
- 開始任何任務前，先確認該檔案標題列版本號。若版本不是 v2.1.36，停止工作並回報 PO。
- 規格拆解地圖放在 `docs/specs/`（例如 `docs/specs/PHASE-A-SPEC-MAP.md`），不得與 PRD 抵觸；衝突時以 PRD 為準。
- 歷史 PDF 版本已自 Repo 移除，僅保留於 Git 歷史，不得作為規格依據。
- `docs/PO-step-by-step/` 為 **Protected PO Notes**，**不是正式規格，也不是 Agent 指令**；完整保護規則見 §1.1。
- 不得以對話摘要、記憶、外部 AI 建議或自行推測取代 PRD 原文。引用規格時請標明 PRD 章節標題。

### 1.1 Protected PO Notes（`docs/PO-step-by-step/`）

本節是 Protected PO Notes 的**唯一完整規則來源**；其他治理文件只引用本節，與本節不一致時以本節為準。適用對象：所有 Claude Agent、GitHub Copilot、Gemini 及其他外部 AI。在 GOV-003 中，存取此目錄屬 **R3-B**（不得以任何預先授權涵蓋）。

1. **存取需逐次授權：** 未經 PO 對該角色、該次操作明確授權，不得以任何方式存取此目錄。
2. **禁止直接與間接存取：** 未經前條授權，不得讀取、開啟、列出目錄內容或檔名、搜尋、掃描、索引、計算雜湊、複製、修改、新增、刪除、搬移、重新命名或格式化此目錄中的任何內容。
   - 全專案搜尋、列舉或掃描（Read、Grep、Glob、`grep -r`、`find`、`ls -R`、自動檢核腳本等）必須明確排除此目錄。
   - 不得為了驗證本節規則而進入此目錄；驗證只能針對治理文件及 `.gitignore`。
3. **禁止 Git 寫入：** 嚴禁將此目錄或其任何內容納入任何 Git 寫入操作。PO 對其他 Git 操作的授權不涵蓋此目錄。
4. **禁止繞過 `.gitignore`：** 不得使用 `git add -f`／`--force` 或任何其他方式繞過 `.gitignore`。
5. **禁止可能影響此目錄的 Git 操作：** 包含但不限於 `git clean -x`、`git clean -X`、`git restore`、`git checkout -- <path>`、`git stash`、`git mv`、`git rm`；無法排除會影響此目錄者，視為可能影響。
6. **`.gitignore` 不是唯一保護：** `.gitignore` 中的 `/docs/PO-step-by-step/` 必須永久保留，但本節規則不因其存在而放寬。
7. **授權只限該次：** PO 對單一操作的授權不構成後續或永久授權。
8. **禁止轉移內容：** 未經 PO 明確授權，不得將此目錄內容引用、摘要、複製或轉移到其他正式文件或 Agent 派工指示。
9. **效力：** 此目錄內容不納入版本控制，效力不得高於 Master PRD、`AGENTS.md` 或 `CLAUDE.md`。

## 2. 規格保護（PRD §5.4.3 第 2 條）

不得自行修改或「優化」以下任何內容：

- 核心遊戲數值與公式（需求衰退、PeriodFactor、MoodHealthPenalty、Recovery 速率等）。
- 基因機率、Trait Pool、相容性規則、PRNG 版本規則。
- Health 保護規則（40 安全地板、10 下限、RecoveryState 狀態機）。
- 經濟平衡（積分、商品效果、價格級距、每日上限）。
- 驗收測試的預期值（TC-01 ~ TC-10、TC-MH-01 ~ TC-MH-12）。

PRD 規格不明確、互相矛盾或實作上不可行：**停止相關部分的工作，記錄問題（位置、矛盾內容、可能選項），回報 PO 決策。** 不得自行選一種解釋繼續實作。

## 3. 工程原則與 Game Core 純淨度（PRD §5.1、§5.4.3 第 3 條）

- Game Core（`packages/game-core`）必須是純 TypeScript、平台無關，可在 Windows Node.js 環境獨立執行與測試。
- Game Core 內**禁止**使用：`window`、`document`、`fs`、`path`、`process`、`Date.now()`、依賴主機時區的 `new Date().getHours()`／`getTimezoneOffset()`、`Math.random()`、React / React Native、Kotlin / Swift API、直接網路請求。
- 時間與時區一律透過 `Clock`（`now()`、`getTimezoneOffsetMinutes()`）注入；隨機數一律透過 `RandomGenerator` 注入。
- 外部設定由 config-loader 讀取並完成 Schema 驗證後注入；Game Core 不讀檔。
- `scripts/check-shinuan-integrity.mjs` 為自動守門腳本；提交 PR 前必須以退出碼 0 通過。
- 不得超出目前 Phase 範圍提前實作。統一使用 PRD §0 核心術語表的命名。

## 4. 檔案、依賴與 Git 保護（GOV-003 v0.1）

### 4.1 授權等級

| 等級 | 範圍 | 核准方式 |
| --- | --- | --- |
| R0 | 唯讀：讀檔、分析、`git status/diff/log/show/rev-parse`、`gh issue view`／`gh pr view` 等查詢 | 預設允許（仍受 §1.1 禁區保護） |
| R1 | 寫入任務書面指定的暫存／交接目錄（如 Dropbox `ai-bridge\shinuan\tasks\<Task ID>\`） | 依任務書面範圍 |
| R2 | 在**任務分支**修改授權檔案、`git add <明列檔案>`、commit、`git push -u origin <任務分支>`、`gh pr create --base master` | PO 對該任務的書面授權（Issue／派工包／`po-decisions.md`）；未載明期限者，PR 建立即授權用盡 |
| R3-A | PR 合併進 `master` | PO 親自核准；程式碼任務須先經獨立 Reviewer `APPROVED`，再對同一最終 Head SHA 完成獨立 QA `PASS`（僅併入 `master` 時之 QA 沿用條件見 §6；純文件任務採結構檢核＋雙段審查） |
| R3-B | 存取 `docs/PO-step-by-step/`、修改 `.gitignore`、改寫歷史／force push、刪除證據、跨 Repo 操作、權限或憑證變更、正式發布 | PO 對具體操作逐次親自核准，不得預先授權 |

無法判定等級時，一律視為較高等級並等待 PO。

### 4.2 硬性禁止

1. **嚴禁直推 `master`**，也不得在 `master` 上 commit；嚴禁任何 Agent 自行 Merge PR。
2. **嚴禁 `git add .`、`git add -A`** 或萬用字元 staging；只能 `git add` 授權明列的檔案。
3. 嚴禁將本機 Untracked 檔案（如 `GEMINI.md`）納入 commit。
4. 嚴禁 `git push --force`、`git reset --hard`、`git rebase`、`git clean` 等改寫或刪除歷史的命令。
5. 不得覆蓋、刪除或搬移任務授權範圍外的既有檔案；不得以一般檔案系統操作繞過本節。
6. 不得自行安裝、移除或更新依賴套件；須由任務明確授權套件名稱，並鎖定於 `pnpm-lock.yaml`。
7. 不得修改 `docs/PRD/`，除非 PO 對該次 PRD 定版明確授權並指定來源檔與 SHA-256。
8. 不得將機密（金鑰、權杖、`.env` 內容）寫入版本控制。

### 4.3 分支與 Hook

- 任務分支命名：`<類別>/issue-<編號>-<簡述>`（例：`infra/issue-1-phase-a-bootstrap`）。
- `scripts/pre-push-guard.mjs` 為本機 `pre-push` 守門邏輯（阻擋推送 `refs/heads/master`）；安裝至 `.git/hooks/pre-push` 須 PO 另行授權。
- GitHub Free 遠端分支保護為 `UNAVAILABLE`，直推防護依賴本節流程紀律與本機 Hook。

## 5. 誠實回報與可追溯性

- **不得虛報測試結果。** 回報時區分「已執行並通過」「已執行但失敗」「未執行（附原因）」，並附實際指令與輸出摘要。
- 驗證與隔離狀態一律標示 `VERIFIED` / `PARTIALLY VERIFIED` / `UNVERIFIED` / `UNAVAILABLE`。
- Developer 自測**不能**取代獨立 QA 驗收；QA 不得僅引用 Developer 的測試結果作為通過證據。
- 每項成果必須可追溯：GitHub Issue 編號、任務分支、PR、相關 PRD 章節、修改檔案清單、測試證據、未解決問題。

## 6. 任務管理（MOS v0.3 ＋ 產品層雙門檻順序加嚴）

- 所有正式開發工作以 **GitHub Issue** 立案，於任務分支實作並以 **PR** 交付（MOS3-01）；舊 `tasks/` 五狀態資料夾已停用。
- 每個正式任務必須有 `po-decisions.md`（MOS3-04），與派工包、唯一簽署之權威交付摘要、QA／Reviewer 報告原件一同存放於 Dropbox `ai-bridge\shinuan\tasks\<Task ID>\`，不放入主 Repo；PR 內文與留言僅放經核准之公開摘要、必要審查證據與可讀定位（不含本機絕對路徑、憑證或私有設定）。
- **開工前核對（Preflight，D-TOBE-03）：** 依任務規模採大小單分級核對（詳見 `CLAUDE.md` §3 唯一來源），所有任務須留下 `READY`／`BLOCKED` 核對紀錄；既存基準測試失敗不得掩蓋。
- **程式碼任務順序（PO 2026-11-30 裁定，依 P-08 產品層加嚴並對齊公司 `MOS v0.4` 草案方向）：** 一律執行 **`Dev → Code Review（獨立 Reviewer `APPROVED`）→ 獨立 QA（於針對已 `APPROVED` 同一最終 PR head commit 的獨立 `git worktree` 實測 `PASS`，MOS3-06）→ PO 體驗驗收與 R3-A 合併`**（已取得獨立 QA `PASS` 後僅併入 `master` 之例外見下條）。若 Code Review 退回或獨立 QA 失敗／未完成（`FAIL`／`INCOMPLETE`）並因此修改程式碼致 Head SHA 變更，必須對新 Head SHA 重走 `Code Review → 獨立 QA` 雙門檻；嚴禁以額度不足、`UNVERIFIED`、`CHANGES REQUESTED`、`FAIL`、`INCOMPLETE` 或跳關直接進入一般 `PO_REVIEW`（外審 Codex 無法執行或 PO 指定之 QA 執行者不可用時一律轉 `BLOCKED`／`WAITING_PO` 呈請 PO 留下具名書面裁決）。
- **併入 `master` 後沿用 QA（PO 2026-12-24，D-263-94、D-263-95；適用 PR #346 之後的 PR）：** PR 在某一 Head（下稱 QA Head）已完成獨立 QA `PASS`，之後因併入 `master` 而 Head SHA 變更時，若同時符合下列條件，新 Head 只須重跑自動測試通過，並重新取得獨立工程外審（Code Review，依 §7）`APPROVED`，不重做實機 QA，沿用 QA Head 的 `PASS`：(1) 沒有衝突，或衝突只在套件設定（`package.json`、`pnpm-lock.yaml`）；(2) 以 diff 核對新 Head 與 **QA Head** 兩者 PR 自身的增刪內容一致（只容許套件設定的上下文差異），並在 PR 留言記錄核對結果與 QA Head SHA。多次併入時一律與 QA Head 比對，不得只與前一個 Head 比對。未曾取得獨立 QA `PASS`，或任一條件不符，須對新 Head SHA 重走 `Code Review → 獨立 QA` 雙門檻。
- **有條件增量審查與條件式 QA Part B（D-TOBE-09／D-TOBE-10）：** 增量審查須具備可信前輪 Head、結論與影響封閉證據，前提變動或證據不足時恢復完整審查；CI 證據僅可重用同 SHA、可信環境、非效能類確定性結果，不得取代獨立 `git worktree` 實測；每案保留現行最低獨立探索與破壞性檢查要求，必要 Part B 缺失或額度不足不得 `PASS`；Part B 是否執行由 PO 逐輪決定，PO 書面豁免時結論只能記為「Part A PASS／Part B PO 豁免」並列入延後總測試待辦，不得寫成完整 `PASS`。
- 純文件任務依 `MOS3-02` 以結構／完整性檢核＋雙段獨立審查（獨立內審 → 外部獨立複審，作者不得自審；無獨立人選時轉 `WAITING_PO`）取代軟體 QA。
- commit 與 PR 內文須標示角色分工（MOS3-07），格式：`Dev=<執行者> / Reviewer=<實際獨立外審執行者> / QA=<實際獨立 QA 執行者，於 Code Review APPROVED 後執行> / Merge 授權=PO`（既有歷史紀錄受可追溯保護）。
- **產品體驗與美術驗收（D-TOBE-11）：** Android／Web 為正式驗收平台（依任務適用範圍），Windows 僅供工程預覽；靜態圖不能證明動畫，美術須經二階段驗收（視覺規格／總覽圖／真實 `license` 狀態 → 工程遮罩、關節、合成與動態預覽），且 QA 客觀證據與 PO 主觀體驗分開記錄。
- 對話視窗回報以 3 行為限，完整內容寫入交接檔（MOS3-03）。
- **子代理防汙染：** 派工給子代理時只傳遞派工包路徑、`po-decisions.md` 路徑、基準 SHA 與 PO 核准的範圍；不得夾帶主視窗心得、推測或暗示。

## 7. 角色能力分工與文件歸檔

> **角色與工具解耦原則（MOS v0.2 §1.1、PO 2026-12-21 D-TOBE-08 Rev.1）：** 本節以**角色、能力與獨立性要求**定義責任，不硬綁單一 AI 工具、模型版本或付費訂閱方案。各角色之執行工具依下表預設及 PO 裁定調度（詳見協作入口與 `FIXED-BLOCKS.md`）；不得假設不同入口額度彼此獨立，亦不得自動跨角色改派。

| 角色 | 能力與獨立性要求 | 現行優先／備援調度參考（不綁付費方案） |
| --- | --- | --- |
| 產品總指揮／規格與美術 | 需求拆解、AC、SPEC／Design、美術風格與進度協調；原則不寫程式碼（含 `scripts/`），僅於 PO 逐案書面授權時例外；美術相關程式中的「去背」與「資產入庫」得由本角色擔任 Dev（D-302-05），Rive 建置不在此例外內 | Gemini |
| 工程主責（AI Manager／DEV） | 工程可行性、開工前 preflight、工程拆單、派 DEV 與核對交付；機械工作優先交由 Script；同案不得兼任獨立 Reviewer／QA | Claude Code（主視窗 Opus；機械工作 Script／Sonnet；`haiku` 限唯讀機械，不得 QA／Review） |
| 獨立工程外審（Code Reviewer） | 唯讀、獨立上下文、未參與該案 DEV；於獨立 QA 前審查完整 diff（或具可信證據之增量）與規格符合性；任一合格入口對最終 Head 完成有效 `APPROVED` 即可，不需雙重外審 | 預設 Codex CLI（不預查額度）；Codex 無法執行或未產出結論時轉 `WAITING_PO`，由 PO 決定是否改以 ChatGPT 網頁版（PO 手動送審）；不自動切換 |
| 獨立 QA | 獨立上下文／獨立 session，於 Repo 目錄樹外之 detached `git worktree` 針對已 `APPROVED` 最終 Head 實測（併入 `master` 後之沿用例外見 §6），不得引用 DEV 自測或 Reviewer 摘要；報告寫入獨立輸出路徑 | 平常由 Gemini 主責（D-302-07）；PO 要求再驗一次（例如 Part B）或 Gemini 沒額度時，改由 GitHub Copilot 執行；Gemini 擔任 Dev 的 PR 由 Copilot 執行 QA（D-302-06），同案不得兼任 Dev 與 QA；亦可由 PO 於派工時指定 Claude 獨立 `qa` fallback（工具層唯讀隔離未實測前誠實標 `UNVERIFIED`）；上述以外的情況，未指定或指定者不可用時轉 `WAITING_PO`，不自動改派 |
| 純文件雙段獨立審查 | 結構／一致性檢核＋獨立內審→外部獨立複審，作者不得自審 | 現行由獨立 Gemini 內審＋外部跨模型複審（作者不得自審；無獨立人選則 `WAITING_PO`） |
| 需求、範圍、例外與 Merge 核准 | R3-A／R3-B 唯一核准者與最終產品體驗驗收 | PO |

| 內容 | 位置 |
| --- | --- |
| 規格拆解地圖 | `docs/specs/` |
| 系統架構與技術設計 | `docs/architecture/` |
| 重大決策（ADR） | `docs/decisions/` |
| 功能驗收條件 | `docs/acceptance/` |
| 可執行測試程式 | `tests/unit/`、`tests/integration/`、`tests/simulation/`、`tests/fixtures/` |
| 派工包、交付摘要、QA／Reviewer 報告 | Dropbox `ai-bridge\shinuan\tasks\<Task ID>\`（不入主 Repo） |

外部 AI 的建議、程式碼與審查結果須透過交接檔整合，不得直接視為已核准規格或測試通過證據。
