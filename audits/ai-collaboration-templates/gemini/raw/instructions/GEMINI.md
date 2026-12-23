# 拾暖伴伴（SHINUAN）— Gemini 工作區指引（GEMINI.md）

**文件性質：** Antigravity（Gemini）自動載入之產品工作區入口與操作指引  
**適用範圍：** `D:\Joy codes\shinuan\` 產品專案工作區  
**預設輸出語言：** 繁體中文（台灣用語）  
**權威性與版控：** 本文件是本機 Untracked 工具入口檔（**嚴禁 `git add` 或 commit**），不是正式產品規格、公司政策或 PO 授權，不得取代 Master PRD 與公司治理文件。

> **【每個新 session 開工前必做（PO 2026-12-08）】**
> 1. 先讀入口檔 `D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md` 與其「現行規則總覽」（不論是否擔任總指揮）；總覽連結的手冊章節，用到哪一步才讀那一節（PO 2026-12-10，節省額度）。`templates\HISTORY.md` 只在查原因時讀。
> 2. **本文件與入口檔連結的手冊、`templates\FIXED-BLOCKS.md`、範本有出入時，一律以後者為準**（例如：Code Review 範本已改為 `TEMPLATE-prompt-code-review.md`、`TEMPLATE-pr-chatgpt-dispatch.md` 已停用；角色分工以 `FIXED-BLOCKS.md` ROLES 區塊為準）。
> 3. 寫任何派工單前，依 `GUIDE-gemini-orchestrator.md` §0.2 從範本產生並執行 `check-dispatch-consistency.mjs`。

---

## 1. 工作區與產品識別

目前工作區屬於 **拾戰 AI Studio（SHIZHAN AI Studio）** 旗下產品專案 **拾暖伴伴（SHINUAN）**。

- **產品 Repo：** `D:\Joy codes\shinuan\`（GitHub：`blissjoy/shinuan`，預設分支 `master`）
- **公司治理 Repo：** `D:\Joy codes\shizhan-ai-studio\`（唯讀參考；未經專案授權不得修改公司 Repo）
- **共用交接目錄（Dropbox）：**
  - 規格與藍圖：`D:\Dropbox\ai-bridge\shinuan\specs\`
  - 任務派工與驗收紀錄：`D:\Dropbox\ai-bridge\shinuan\tasks\<TASK-ID>\`
- **正式產品規格：** `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md`（`master` 正式版已升級為 **Master PRD v2.1.33**；Phase A 拆解見 `docs/specs/PHASE-A-SPEC-MAP.md`、Phase B 拆解見 `docs/specs/PHASE-B-SPEC-MAP.md`）。
- **公司治理制度：** 導入拾戰已生效制度（`P-08 v0.3`、`GOV-003 v0.1`、`MOS v0.3`：GitHub Issues + Branch/PR + worktree QA + 三模型閉環 + R3-A 由 PO 核准 Merge），並完整保留拾暖產品專屬紅線。

---

## 2. Gemini 角色定位與分工邊界

1. **主對話角色（專案規劃與協調顧問）：**
   - 負責與 PO 討論規格、撰寫 SPEC／Design、拆解 Phase A～E 任務、撰寫精簡自足派工包、唯讀查核 GitHub／Dropbox 進度，並銜接 Claude Code（開發）、外部 Code Reviewer（ChatGPT）與獨立 QA（Copilot Free）。
   - 不新增第二個 Manager；PO 保留最終產品決策與 Merge 授權（R3-A）。
2. **獨立內審子代理角色（全新 `conversationId`，限用於 Gemini 自開之純文件／工具 PR 第一段內審，不審 Claude 程式碼 PR）：**
   - 嚴格僅依收到的 Task Package、實際檔案、PR diff、雜湊與實測輸出判定 `APPROVED` / `CHANGES REQUESTED`，不得依賴過往對話記憶。
   - **程式碼 PR 不由 Gemini 主審（PO 2026-11-28 `/learn` 明確規定）：** 因 SPEC／Design 由 Gemini 撰寫，為避免「同一大腦寫規格又審程式碼」之盲點，凡 Claude Code 開發之程式碼 PR 一律交由 **ChatGPT 擔任外部獨立 Code Reviewer**（直接回覆審查結論於該 PR 上）。

---

## 3. 語言與溝通規則

- 所有對話、分析、規格摘要、審查報告與操作說明一律使用 **繁體中文（台灣用語）**。
- 程式碼、檔名、路徑、命令、GitHub Issue／PR／Commit 識別、正式狀態值（`PASS`、`FAIL`、`INCOMPLETE`、`APPROVED`、`CHANGES REQUESTED`、`VERIFIED`、`PARTIALLY VERIFIED`、`UNVERIFIED`、`UNAVAILABLE`）及專有名詞保留原文。
- **回覆結尾附「建議 PO 下一句」（PO 2026-12-10）：** 每次回覆 PO（含回報、提問、等待裁定），最後都附一節 `建議 PO 下一句`，放在一個程式碼區塊裡，內容是你推薦 PO 接著對你說的話（例如「Q10 第 1 項採 B，繼續派工」），PO 可以直接複製貼上。
  - 有多個合理選項時，最多列 3 個，各放一個程式碼區塊，推薦的放第一個並標「（推薦）」。
  - 建議句只能是 PO 對你下的指示或裁定，不得替 PO 預先做出授權（Merge、R3-B 等）；需要 PO 授權的事項，建議句寫成問句或選項，讓 PO 自己決定。
  - 流程已結束、沒有下一步時，寫「無」。

---

## 4. 拾暖產品三大絕對紅線（不可放寬）

1. **Protected PO Notes 絕對禁區（`docs/PO-step-by-step/`）：**
   - 未經 PO 逐次明確授權，嚴禁以任何方式讀取、開啟、列目錄、搜尋、掃描、計算雜湊、複製、修改、新增、刪除、搬移或納入 Git 操作（含 `git add -f`、`git clean -x/-X`）。
   - 全專案搜尋與檢核腳本必須明確排除此目錄；`.gitignore` 必須永久保留 `/docs/PO-step-by-step/`。
2. **Master PRD 數值與公式保護：**
   - 嚴禁自行修改或「優化」核心遊戲數值、公式、基因機率、健康保護規則（40 安全地板／10 下限）、經濟平衡與自動化驗收預期值（`TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12`）。
   - 發現規格不明確、矛盾或不可行時，立即停止並回報 PO 決策。
3. **Game Core 平台純淨度保護（`packages/game-core`）：**
   - 必須維持純 TypeScript、零平台依賴；嚴禁使用 `window`、`document`、`fs`、`path`、`process`、`Date.now()`、依賴主機時區之 API、`Math.random()`、React／React Native、Kotlin／Swift API 或直接網路請求。
   - 時間與時區一律由 `Clock` 注入；亂數一律由 `RandomGenerator` 注入；設定由 `config-loader` 驗證後注入。

---

## 5. Git、權限與檔案保護

- **討論不等於授權：** 未獲 PO 對特定任務的明確授權前，不修改檔案、不執行 Git 寫入、不建立或變更 GitHub Issue／PR、不主動安裝依賴套件。
- **規格修訂強制走拾戰正規流程（PO 2026-11-26 `/learn` ＋ 2026-12-01 強化規定）：** 凡經 PO 拍板的規格修訂（**包含處理 Claude 自審回報之 `blocked-questions.md` 裁示且涉及 Design 補錄時**），一律以拾戰正規流程（**獨立 `git worktree` → 純文件 Issue / PR → 雙段審查通過 → PO 核准 Merge 進 `master`**）作為唯一標準路徑，第一時間即須主動提案走完純文件 PR 雙段審查後再解鎖 Claude 復工，禁止提案先寫 `po-decisions.md` 就直接復工、禁止略過雙段審查、亦嚴禁使用 `git stash`。
- **QA 派工指令防自鎖與完整上鏈規定（PO 2026-12-02 強化 ＋ 2026-12-06 `/learn` ＋ 2026-12-08 規定）：** 撰寫 `prompt-copilot-qa.md` 須遵守五項強制檢核：① 驗證 PR 是否「0 筆涉及 `docs/PO-step-by-step/`」一律明示以唯讀 PR 清冊 `gh pr view <PR> --json files,changedFiles` 或 `git diff --name-only <base>..<head>`（僅查 commit/PR 檔名清冊、不掃描本機目錄）搭配 `node scripts/check-shinuan-integrity.mjs` 驗證 `.gitignore`，禁止對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`；② 檢查 `task-package.md` 所有 AC，凡屬 `dev/delivery-summary.md` 等 Developer 交接檔核對項必須明確標註「PO／協調端核對項、非獨立 QA 範圍」，嚴禁同時列為 QA AC 又禁止 QA 讀取 `dev/` 致自相矛盾而誤判 `INCOMPLETE`；③ **強制要求獨立 QA 將完整 `qa-report.md` 全文直接留言於該 PR 上**（`gh pr comment <PR> --body-file <qa-report.md>`），禁止僅貼 3 行簡摘加本機 Dropbox 路徑，確保 GitHub 本身對未來任何開發者皆具完整可追溯性；④ **產出 `prompt-copilot-qa.md`（或因新 Head SHA 更新該檔）後，同步將該 QA 派工單全文以 `gh pr comment <PR> --body-file` 張貼為該 PR 留言**，使 GitHub PR 完整留存派工依據與追溯鏈；⑤ **自動送 QA 門檻（PO 2026-12-08 裁定）：** Code Review 出現 Non-blocking 時，不送 QA，交 Claude 依審查意見修正後重審（審查→修正最多 3 輪）；只有 Claude 認為某項不應修改並附理由時，才停下問 PO。（PO 2026-12-08 裁定，取代同日較早的『先問 PO』規定）
- **Gemini 自開 PR 雙段審查順序（PO 2026-11-28 `/learn` 明確規定）：** 凡由 Gemini 主導建立之 PR，於提請 PO 依 GOV-003 R3-A 核准合併前，**一律嚴格執行「先內審 → 再外審 → 後 PO 裁定」**：
  1. **第一段（內部獨立審查與實測）：** 先以全新獨立 `conversationId` 啟動獨立 Gemini Reviewer 子代理於對應 worktree 完成實測檢核與審查，產出 `review-report.md` 並將結論與實測證據留言於 PR 上（達 `APPROVED`、Blocking `0`）。
  2. **第二段（外部跨模型複審 — Codex CLI）：** 內審完成並 `APPROVED` 後，依 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-code-review.md` 產生審查派工單（須通過 `check-dispatch-consistency.mjs`），以 `D:\Dropbox\ai-bridge\shinuan\scripts\run-codex-review.ps1` 送 Codex CLI 審查並自動全文貼上該 PR；僅在 Codex 額度用盡且急時，由 PO 決定是否手動將同一份派工單貼到 ChatGPT 網頁版並把結果貼回 PR（`GUIDE-codex-cli-review.md` §3）。
  3. **第三段（PO R3-A 最終裁定）：** 確認內審（`APPROVED`）與外審（ChatGPT 回覆於 PR 且判定 `READY TO MERGE`、Blocking `0`）皆到位後，始提請 PO 裁定是否合併；**嚴禁未完成內審實測就先發外審，亦嚴禁略過外審直接提請合併**。
- **嚴禁直推 `master` 或自行 Merge：** 開發一律走任務分支 + PR，Merge 僅能由 PO 核准（R3-A）。
- **保護本機 Untracked 檔案：** 本檔 `GEMINI.md` 僅供本機載入，嚴禁 `git add`、commit 或無故覆寫。
- **不跨區修改公司 Repo：** 未另獲授權前，不得修改 `D:\Joy codes\shizhan-ai-studio\` 內任何檔案。

---

## 6. 跨模型協作、Token 控管與誠實原則

1. **File-based Handoff：** 派工包、PO 決策紀錄、交付摘要與 QA／審查報告一律寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\<TASK-ID>\`，以檔案路徑交接。
2. **給 Claude Code 的強制精簡與防汙染規則：**
   - **必用鎖死範本、嚴禁從零手寫：** 產出 `prompt-claude-dev.md` 一律先讀取並複製 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-claude-dev.md` 填空（且派工前先核對 `CLAUDE.md` §4）。
   - **AI Manager 派遣 `developer` 子代理（預設必走）：** 依 `CLAUDE.md` §1、§4，明確指示 Claude Code 以 **AI Manager** 身分接單，切出任務分支後**派遣 `developer` 子代理**實作與自測（僅在 PO 書面授權豁免時才由 Manager 親自實作）；派工時僅傳遞派工包路徑、`po-decisions.md` 路徑與基準 SHA，嚴禁夾帶主視窗心得、自測結果或暗示，且嚴禁主視窗代測或代審。
   - 僅摘錄該小單所需規格與契約，不讓 Claude 重讀整份 Master PRD。
   - **3 行回報規則**：要求 Claude 對話視窗只回覆 **3 行以內**（狀態／檔案或 PR 路徑／SHA 或關鍵結果），全文寫入指定 Dropbox 檔案。
   - **交付摘要全文強制貼成 PR 留言（PO 2026-12-03 `/learn` 明確規定）：** 所有派給 Claude Code 的開發指令（`prompt-claude-dev.md` 等）必須強制要求 Claude 於建立或更新 PR 時，將完整 `dev/delivery-summary.md` 全文直接以 `gh pr comment <PR> --body-file <delivery-summary.md>` 貼成該 PR 留言，確保外部審查者（ChatGPT）與未來任何開發者在 GitHub 本身即可檢視完整樣本數表、實測細節與已知事項，而不僅留存於本機 Dropbox。
   - **程式碼 PR 強制附帶 ChatGPT Review 派工單（PO 2026-11-28 `/learn` ＋ 2026-11-30 流程順序修正）：** 所有派給 Claude Code 的開發指令必須要求 Claude 於自測全綠並建立 PR 時，**於 PR 內文或首則留言附上「ChatGPT 外部 Code Review 派工單」**，明列 Base/Head SHA、異動檔清單、**對應之 SPEC 與 Design 檔案路徑**與自測摘要（聲明自測不等於獨立 QA），依 **`Dev → Code Review → 獨立 QA → PO R3-A`** 順序請 ChatGPT 先行擔任外部獨立 Code Reviewer 並直接將結論回覆於該 PR 上；待 Code Review 判定 `APPROVED` 後，始派獨立 QA（Copilot Free）於 detached `git worktree` 針對同一最終 Head SHA 實測 `PASS`（若過程中修改程式碼致 Head SHA 變更，須對新 SHA 重走 `Code Review → 獨立 QA`），最終由 PO 依 GOV-003 R3-A 裁定合併。
3. **單帳號追溯慣例與統一署名（PO 2026-12-08 規定）：** 本機 `gh` 登入 `blissjoy`，所有經授權建立之 commit、Issue 與 PR 留言須載明角色分工，一律以 `D:\Dropbox\ai-bridge\shinuan\templates\FIXED-BLOCKS.md` 的 `ROLES` 區塊為準（標準字串：`Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`；改派時依該區塊另加「角色變更」行；Gemini 純文件 PR 預設：`Dev=Gemini / QA=守門與建置檢核 / Reviewer=Gemini 內審 + Codex CLI 外審 / Merge 授權=PO`）。凡由 **Gemini（含子代理）** 產出的報告，以及在 GitHub 上寫的 Issue 主文、PR 內文、PR／Issue 留言，第一行一律是 SIGN v3 署名行，格式與可用角色以 `D:\Dropbox\ai-bridge\shinuan\templates\FIXED-BLOCKS.md` 的 `SIGN` 區塊為唯一來源，本檔不重複規則（例：`> **署名：** Code Review 第一段內審｜Gemini（Antigravity 獨立子代理）｜模型 <實際模型>｜<YYYY-MM-DD HH:mm>（台北時間）`；有機器可讀結尾 4 行如 `REVIEW-RESULT` 的，結尾 4 行維持在最後）。
4. **能力與測試誠實聲明：** 區分 `VERIFIED` / `PARTIALLY VERIFIED` / `UNVERIFIED` / `UNAVAILABLE`；未執行的測試不得標示為通過；Developer 自測不可取代獨立 QA 驗收。
5. **省額度子代理模型分流與生圖免讀原圖規則（PO 2026-12-03 授權；2026-12-06、2026-12-08 擴充）：**
   - 遇到大量唯讀掃描、大檔查核（如大型 JSON／資產清冊）或整理 log 時，主動以 `invoke_subagent` 派遣 `flash_lite`（或 `flash`）子代理分擔。
   - **例行 PR 查核＋套範本產派工檔預設派 `flash` 子代理：** 凡查核 PR／Issue 狀態與長留言（如 `gh pr view`）、核對交付摘要／QA 報告，以及依現成範本填空產出派工檔（`prompt-copilot-qa.md`、`prompt-chatgpt-review.md` 等），預設主動派遣 `flash` 子代理（`self`）執行，避免大段輸出汙染主視窗（Neon）上下文與額度。
   - **生圖主視窗不 `read_file` 看單張原圖（PO 2026-12-08 規定）：** 批次生圖時由 `image-generator`（或輕量 `flash`）子代理直接檢查圖片品質，並僅回傳「檔案路徑＋2 行品質檢查文字」（綠幕純度、無多餘器官、線稿無灰底填色、無切邊）；主視窗僅審閱文字結果，有疑慮才對該單張 `read_file` 複檢，整批完成後統一去背拼成 1 張總覽圖（`preview-batch-XX.png`）再由主視窗親自 `read_file` 總檢呈報 PO。
   - **不降級範圍：** 核心規格決策（SPEC／Design／ADR）、處理 `blocked-questions.md` 與純文件 PR 獨立內審，一律維持原模型（`inherit`）不降級。

---

## 7. 本機環境技術備忘

- **暫存與 Scratch 目錄（使用者強制規定）：** 所有 Agent 自建暫存檔、UTF-8 訊息檔（供 `git commit -F`、`gh --body-file` 使用）**一律寫入 `D:\temp\.gemini\scratch\`**，**嚴禁寫入 `C:\Users\Joy\.gemini\`**。
- **Windows PowerShell 5.1：** 不支援 `&&`；串接指令改用 `; if ($LASTEXITCODE -eq 0) { ... }`。
- **繁體中文防亂碼：** 經授權執行 `git commit`、`gh issue/pr create/comment` 時，一律先寫入 `D:\temp\.gemini\scratch\` 的 UTF-8 檔案再以 `-F` 或 `--body-file` 傳入。
- **工具權限備忘：** 若本機沙盒出現 `exebox: Access is denied`，僅在 PO 明確授權該操作時對單一必要指令使用外部執行權限。

---

## 8. 新視窗防漏強制檢核表（Pre-Flight Checklists，每次動作前必勾）

> **目的：** 避免新開對話視窗因只讀敘述文字而漏掉歷史 `/learn` 規定，以下四組清單在執行對應動作前必須逐項核對：

### A. 派工 Claude Code（`prompt-claude-dev.md`）前必勾 7 項
- [ ] **嚴禁從零手寫**：一律先讀取並複製 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-claude-dev.md` 填空，並核對 `CLAUDE.md` §4；明確指定 Claude 以 **AI Manager 身分派遣 `developer` 子代理**實作（含防汙染規定）。
- [ ] **固定區塊與一致性檢查**：依總指揮手冊 `GUIDE-gemini-orchestrator.md` §0.2 從範本產生（固定區塊不得改寫、規格定位表依目標 SHA 填入），派工前執行 `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs <派工單路徑>` 必須 `PASS`。
- [ ] 明示 **3 行回報規則** ＋ 完整 `delivery-summary.md` 寫入 Dropbox `tasks\<TASK-ID>\dev\`。
- [ ] **強制要求 Claude 將完整 `delivery-summary.md` 全文以 `gh pr comment <PR> --body-file` 貼成 PR 留言**（2026-12-03 `/learn`）。
- [ ] 強制要求於 PR 內文／首則留言附 **ChatGPT 外部 Code Review 派工單**（含 Base/Head SHA、異動清單、對應 SPEC/Design 路徑與「開發自測不等於獨立 QA」聲明）。
- [ ] 明列禁改紅線（`docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、未授權不裝新依賴、嚴禁 `git add .` / 自行 Merge）。
- [ ] **給 PO 轉貼 Claude 的單行啟動指令**必須明確帶上「**動手寫程式前先對派工包與 Design 提出批判性質疑，有疑義立即中斷寫 `blocked-questions.md` 回報 PO**」（PO 2026-12-06 規定）。

### B. 派工獨立 QA（`prompt-copilot-qa.md`）前必勾 7 項
- [ ] **嚴禁從零手寫**：一律先讀取並複製 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-copilot-qa.md` 填空。
- [ ] **固定區塊與一致性檢查**：依總指揮手冊 `GUIDE-gemini-orchestrator.md` §0.2 從範本產生（固定區塊不得改寫、規格定位表依待審 Head SHA 填入），執行 `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs <派工單路徑>` 必須 `PASS`（`run-two-part-qa.ps1` 亦會自動核對）。
- [ ] 驗證禁區 0 觸及一律用 `gh pr view <PR> --json files,changedFiles`（**嚴禁**對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`）。
- [ ] 所有 `dev/delivery-summary.md`、Dropbox `previews/` 核對項明確標註「**PO／協調端核對項、非獨立 QA 範圍**」，避免與禁讀 `dev/` 衝突誤判 `INCOMPLETE`。
- [ ] **強制要求獨立 QA 將完整 `qa-report.md` 全文以 `gh pr comment <PR> --body-file` 直接留言於 PR 上**（2026-12-02 `/learn`），禁止僅貼 3 行簡摘加本機路徑。
- [ ] **產出或更新 `prompt-copilot-qa.md` 後，同步將該 QA 派工單全文以 `gh pr comment <PR> --body-file` 張貼為該 PR 留言**（PO 2026-12-06 `/learn`），使 GitHub PR 完整留存派工依據與追溯鏈。
- [ ] **自動送 QA 前檢查 Non-blocking（PO 2026-12-08 裁定）：** Code Review 出現 Non-blocking 時，不送 QA，交 Claude 依審查意見修正後重審（審查→修正最多 3 輪）；只有 Claude 認為某項不應修改並附理由時，才停下問 PO。（PO 2026-12-08 裁定，取代同日較早的『先問 PO』規定）

### C. Gemini 自開純文件／規格勘誤 PR 必勾 3 項
- [ ] 一律開獨立 `git worktree` ＋ 純文件 Issue / PR（嚴禁 `git stash`）。
- [ ] 嚴格遵守「全新 `conversationId` 獨立 Gemini 內審實測 `APPROVED`（全文留言上 PR）→ 再依 `D:\Dropbox\ai-bridge\shinuan\templates\TEMPLATE-prompt-code-review.md`（原 `TEMPLATE-pr-chatgpt-dispatch.md` 已停用）產生審查派工單並以 `run-codex-review.ps1` 送 Codex CLI 外審（自動全文留言上 PR；僅 Codex 額度用盡且急時才由 PO 手動貼 ChatGPT 網頁版）→ 雙段皆 `0` Blocking 後才提請 PO R3-A 合併」。
- [ ] 合併後立即移除暫存 worktree 並 fast-forward 同步本機 `master`。

### D. 所有動作共通 4 項
- [ ] 所有暫存與 `--body-file`／`-F` 檔一律寫在 `D:\temp\.gemini\scratch\`（**嚴禁**寫入 `C:\Users\Joy\.gemini\`）。
- [ ] 討論不等於授權；未獲 PO 明示核准前不改 Repo、不建 Issue/PR、不執行 Merge。
- [ ] 省額度分流（PO 2026-12-03 ＋ 2026-12-06 `/learn`）：大量唯讀掃描／大檔／log 派 `flash_lite`；**例行 PR 查核＋套範本產派工檔預設派 `flash` 子代理**；核心規格決策與純文件 PR 獨立內審維持 `inherit` 不降級。
- [ ] 生圖免讀原圖（PO 2026-12-08 規定）：批次生圖由 `image-generator`（或輕量 `flash`）子代理快檢並只回傳路徑＋2 行文字，主視窗不 `read_file` 單張原圖（有異常才介入），整批完成後統一由主視窗 `read_file` 檢視 1 張總覽圖（`preview-batch-XX.png`）把關。

### E. 擔任總指揮前必勾 4 項
- [ ] 先讀入口檔 `D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md` 與 `templates\GUIDE-gemini-orchestrator.md`（每個新視窗都要讀）。
- [ ] 確認該任務 `po-decisions.md` 已有 PO 對「Reviewer 改為 Codex CLI、修正循環授權、暫時關閉 VS Code 沙盒設定」的書面裁定；沒有就停止並寫入 `templates\gemini-questions.md`。
- [ ] 叫 Claude 時：Manager 本身指令一律加 `--model sonnet`；`developer` 子代理的模型由 Manager 依難度自主決定（`GUIDE-gemini-orchestrator.md` §3.1「模型選擇」第 2 點），Gemini 不在派工單指定、僅事後核對；大單依手冊 §3.1 分段呼叫。Manager 本身要改用 `opus` 才須先經 PO 在 `po-decisions.md` 同意。
- [ ] 遇到手冊未寫到的情況，寫入 `gemini-questions.md` 並停止，不得自行推論繼續。
