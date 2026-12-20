# Copilot 協作現況盤點與改進建議

## 1. 摘要

本報告依 Issue #297 指定留言、Repo 指令檔、Copilot QA 範本／操作手冊，以及 PR #178、#148、#157 的任務與公開交接紀錄，整理拾暖伴伴目前可核實的 Copilot 專案規則、QA 工作方式、Git hook、成功與未完成案例。原始資料快照、來源路徑、SHA-256、字元／行數及 Token 粗估見同目錄的 `MANIFEST.csv` 與 `MANIFEST-SUMMARY.md`。

結論摘要：

- 專案定位明確：Copilot Free 主視窗主要擔任獨立 QA，對指定 PR Head SHA 在 detached worktree 實測，不是 Claude Manager 的 Subagent。
- 已核實的 Repo 規則來源是根目錄 `AGENTS.md` 與 `.github/copilot-instructions.md`；QA 派工與流程補充來自 Dropbox 範本及手冊。Repo 指令要求先讀 `AGENTS.md`、核對 Master PRD 版本，再按已通過 Code Review 的同一 Head SHA 執行 QA。
- 專案有本機 Git `pre-push` hook，但它不是 Copilot session hook，也不會自動隨新 clone 安裝。追蹤版本的守門程式是 `scripts/pre-push-guard.mjs`；另有獨立的完整性檢查腳本 `scripts/check-shinuan-integrity.mjs`。
- 三個案例呈現不同結果：PR #178 經 QA 退回、修正與重新審查後 PASS；PR #148 先後遇到 QA FAIL 與環境性 INCOMPLETE；PR #157 的 Copilot QA 受 OS sandbox 阻擋，依 PO 決策改由 Claude `qa` 子代理完成 Fallback PASS。Fallback 結果不是 Copilot 親自完成的 QA。
- 歷史模型 ID、每輪實際讀取檔數、Copilot 每次請求的 Token 用量均無充分遙測可核實，故標示 `UNAVAILABLE`／`UNKNOWN`，不從派工要求或檔案長度推算實際使用量。

## 2. 範圍、來源與限制

### 2.1 盤點範圍

盤點材料分為三類：

1. **Repo 專案規則：** `originals/repo/AGENTS.md`、`originals/repo/.github/copilot-instructions.md`。
2. **QA 流程與範本：** `originals/dropbox/templates/` 內的 `FIXED-BLOCKS.md`、Copilot QA 範本、QA 操作手冊及兩部分 QA 手冊。
3. **實際任務證據：** `samples/SHINUAN-RIVE-DATABIND-MIGRATE-2A/`（PR #178）、`samples/SHINUAN-BUG-PETNAME-01/`（PR #148）、`samples/SHINUAN-BUG-SPIKE-LOGCAT-CLI-01/`（PR #157），包含任務決策、派工、交付摘要、QA／Review 報告及可取得的 PR 留言。

根目錄 `AGENTS.md` 與目前 Master PRD 標題已在盤點時核對為 **v2.1.33**。三個歷史任務的 QA 報告標示其當時依據為 **Master PRD v2.1.31**；歷史報告只證明當時流程與結果，不取代目前版本規則。

### 2.2 明確排除

- 未讀取、列出、搜尋、掃描或複製 `docs/PO-step-by-step/`。
- 不納入 Copilot、VS Code、Copilot SDK 的隱藏 system/developer 指令；這些不是可由 Repo 或本資料包核實的專案原始檔。
- 不把 Claude Fallback 的提示、模型或測試結果標示為 Copilot 自己的操作。
- 不把派工單列出的「必讀檔案」視為實際讀取紀錄，也不把檔案大小換算值說成實際 Token 用量。

### 2.3 證據可信度

| 內容 | 狀態 | 判讀 |
|---|---|---|
| Repo 指令檔與追蹤的 guard scripts | `VERIFIED` | 直接比對目前工作樹來源；盤點時相關檔案與 HEAD 相同。 |
| 任務輪次、Head SHA、QA／Review 判定 | `VERIFIED`（以存檔報告／PR 留言為限） | 報告或留言明確記載的證據；不延伸推定未記錄的操作。 |
| Copilot 每輪實際載入哪些規則 | `PARTIALLY VERIFIED` | 可確認規則要求及部分報告記載的閱讀項目；沒有完整 session file-access telemetry。 |
| Copilot 模型 ID、每輪 Token、實際讀檔次數 | `UNAVAILABLE` | 歷史紀錄未提供可驗證的 Copilot 遙測。 |
| 隱藏的 Copilot／VS Code system prompt | `UNAVAILABLE` | 非 Repo 檔案，也不在授權快照範圍。 |

## 3. 指令來源與載入方式

| 來源 | 維護者／用途 | 載入或使用方式 | 權威與限制 |
|---|---|---|---|
| `AGENTS.md` | Repo 共用工程規範；定義正式規格、Protected PO Notes、Game Core 純淨度、GOV-003、MOS 流程及回報要求。 | Repo 根目錄；`.github/copilot-instructions.md` 明確要求 Copilot 參照它，QA 開始前也須核對。 | 目前 Repo 的共用規範；與其他專案文件衝突時依其指定優先序處理。 |
| `.github/copilot-instructions.md` | Copilot 專用專案入口；明定 Copilot QA 角色、QA 隔離、開始前檢核與回報方式。 | Repo 專案指令檔；具體 session 是否每次完整載入，沒有歷史遙測可證明。 | 明確指向 `AGENTS.md`，不能取代共用規範。 |
| `TEMPLATE-prompt-copilot-qa.md`、`TEMPLATE-prompt-copilot-qa-partB.md` | QA 派工格式，定義 Head SHA、AC、隔離、防污染、步驟與報告輸出。 | 協調端按任務複製填寫後，作為該輪的明確任務提示；不是自動 session startup 檔。 | 實際派工指示；必須依該輪 PO 核准範圍使用。 |
| `GUIDE-two-part-copilot-qa.md` | 兩部分 QA 流程與沙盒內外分工。 | 派工設計／手動流程參考；實際任務依派工單和 PO 決策。 | 應與較早的自動派工指南區分適用版本，避免把舊流程當作當前流程。 |
| `GUIDE-auto-dispatch-copilot-qa.md` | 較早的單次自動派工流程與操作記錄。 | 歷史或適用於其明示流程的參考。 | 與兩部分流程有版本／作法差異，不應無標記並列為同一現行規則。 |
| `GUIDE-copilot-qa-runbook.md` | Windows QA 環境檢查及操作手冊。 | QA 執行前或受阻時查閱；不是每次 session 自動載入證據。 | 提供操作程序，不授予 Repo 寫入或 sandbox 權限。 |
| `FIXED-BLOCKS.md` | 派工文件固定文字與角色用語來源。 | 建立／更新派工文件時引用。 | 固定區塊與自由填寫內容應分開，避免手動改寫造成規則漂移。 |
| 任務 `task-package.md`、`po-decisions.md`、QA prompt | 任務範圍、核准決策、AC、基準 SHA 與執行步驟。 | 逐任務提供；不是全域長期設定。 | 任務授權只適用該任務；不得以歷史範例擴大目前授權。 |

### 3.1 自動載入的可證明邊界

能確認 Repo 指定的規則來源和其明文要求，但不能從歷史 QA 文件證明 Copilot 每次 session 的實際載入順序、完整上下文內容或所讀檔案數。建議將「Repo 提供了哪些指令」與「某次 session 確實載入哪些指令」分開記錄，不以存在指令檔推定每次均成功載入。

盤點快照中可辨識的 Copilot 專案入口為 `AGENTS.md` 與 `.github/copilot-instructions.md`；未發現額外 Repo 內 Copilot hook／memory 檔可作為本次任務的實際執行紀錄。這不是對使用者層、IDE 層或平台內部功能的全面否定。

## 4. Hook、完整性守門與記憶機制

### 4.1 Git hook

- 本機安裝的 `.git/hooks/pre-push` 是 Git 操作 hook，內容委派給 `node "$REPO_ROOT/scripts/pre-push-guard.mjs"`。它在 `git push` 時執行，不是 Copilot session 啟動指令或 QA 前置自動載入規則。
- `scripts/pre-push-guard.mjs` 是追蹤的實際守門程式：預設阻擋推送 `refs/heads/master`，其他分支放行。專案文件記載 `.git/hooks/` 不納入版本控制，新 clone 不會自動安裝；手動掛接須依專案核准流程。
- `scripts/check-shinuan-integrity.mjs` 是獨立完整性檢查，不是 Git hook。它檢查 `.gitignore` 的 Protected PO Notes 排除規則、Game Core 禁用 API／runtime dependencies，以及 Master PRD 版本；程式註明只讀 `.gitignore`，不進入或掃描 Protected PO Notes。
- 本次報告只整理 hook 的實際功能與範圍，未修改、安裝或執行任何 hook。

### 4.2 記憶機制

在已盤點的 Repo 與 QA 快照中，未找到可核實的 Copilot 專案級持久記憶儲存機制，亦無歷史 session 的 memory 讀寫日誌。這僅表示本次證據中沒有該機制；不代表平台、VS Code 或使用者層沒有其他未納入盤點的記憶功能。

## 5. 實際任務流程與案例

### 5.1 標準 QA 閉環

依現行 Repo 指引與 QA 範本，Copilot 的預期流程為：

1. 讀取共用規範並確認 Master PRD 標題版本。
2. 核對任務派工、PO 決策、授權檔案範圍、Base／Head SHA 及驗收條件。
3. 先確認同一最終 Head SHA 已通過獨立 Code Review，再於 detached `git worktree` 測試；程式碼任務不得以 Developer 自測替代 QA。
4. 依 AC 執行環境、型別、測試、完整性、範圍及必要邊界檢查；保持程式碼唯讀。
5. 把完整 QA 報告寫至任務交接位置並依派工要求在 PR 留言；結論以 `PASS`、`FAIL`、`INCOMPLETE` 或 `BLOCKED` 如實回報。
6. 若 Head SHA 改變，先重做對應 Code Review，再對新 Head 重新 QA；遇到環境阻擋時依 PO 核准程序決定是否由另一 QA 執行者 Fallback。

實際工作是否每一步均由 Copilot 完成，以下以各任務存檔證據為準，不把標準流程描述當成每次已執行的證明。

### 5.2 PR #178：修正後 QA PASS（成功／返工收斂）

- **R1：** Copilot 於 Head `ba6036386df9b39ce934639e68188febc86fad15` 進行兩部分 detached-worktree QA。`corepack pnpm typecheck` 因 `tests/unit/cat-rive-core.test.ts` 未使用的 `INPUT_TYPE` 退出碼 1；`git diff --check` 亦有空白／行尾警告。判定 `FAIL`，Blocking 1。
- **返工及重新審查：** Developer 修正後 Head 為 `960e97670aaa459f5767c9796d47030f5c568e01`。Codex CLI R3 Code Review 對該 SHA 判定 `APPROVED`，Blocking 0、Non-blocking 0；審查報告僅做唯讀差異核對，測試為 `UNVERIFIED`。
- **R2：** Copilot 對相同新 Head 重新執行 QA，`typecheck`、測試、完整性及兩組 E2E 均通過，報告判定 `PASS`，Blocking 0。
- **判讀：** 此案例證明 QA 能以具體失敗項目退回，再對修正後的新 SHA 重新審查及實測；不得只引用 R1 或 Developer 自測宣稱最終通過。
- **模型／讀檔／Token：** 報告中的 Copilot 模型為 `UNAVAILABLE`；實際檔案讀取次數與 Token 用量 `UNKNOWN`。

### 5.3 PR #148：修正後仍有測試失敗，後續環境性 INCOMPLETE

- **R1：** Copilot 發現 `git diff --check` 行尾空白，以及異動檔中的不可見字元檢查問題，判定 `FAIL`；後續修正並重新審查。
- **R2：** Code Review 對指定 Head `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` 判定 `APPROVED`。Copilot 的型別、完整性、名稱／存檔測試與邊界探測通過，但完整 `corepack pnpm test` 因 `TC-B1-04` 效能中位數分別為 20.345 ms、重跑 21.404 ms（門檻 `<20 ms`）而退出碼 1；總判定 `FAIL`。報告亦註明該效能測試涉及未由 PR 修改的模組，根因歸屬未能確認。
- **R3：** 一輪完整測試有效通過；另一輪雖退出碼為 0，但第一段耗時 48.89 秒，超過 PO D6 的 45 秒環境有效性上限。當時 CPU 負載持續偏高，Copilot 沒有終止非本次啟動的程序；因此不足以完成規定輪數，判 `INCOMPLETE（環境）`，不是把環境問題誤判為程式 FAIL 或 QA PASS。
- **後續：** PR 留言另記錄 PO 的例外裁決／合併核准；此流程性裁決不改寫 QA 的 `INCOMPLETE` 結果，也不構成一般情況下可略過 QA 門檻的先例。
- **模型／讀檔／Token：** Copilot 模型 ID、讀檔次數及每輪 Token 均未提供，標 `UNAVAILABLE`／`UNKNOWN`。

### 5.4 PR #157：OS sandbox 阻擋後由 Claude QA Fallback

- **前置審查：** ChatGPT Code Review 對 PR #157 指定 Head `89792cd072a93c12bc5d847c788ff6b3fed9bd03` 判定 `APPROVED`。
- **Copilot 嘗試：** QA 派工原指定 GitHub Copilot Free。PR 留言記錄 Copilot 於依賴安裝階段遭 OS sandbox 阻擋；按原環境重跑仍遭阻擋，沒有完成有效的 Copilot 獨立 QA。
- **Fallback：** 依 PO 2026-12-07 D2，Claude `qa` 子代理接手，在獨立 worktree 執行 QA-A／QA-B，最終 `PASS`。報告所載模型為 Sonnet 5.5（`claude-sonnet-5-5`）；這是 Claude Fallback 的模型資料，不是 Copilot 模型資料。
- **判讀：** 可以報告此 PR 的最終 Fallback QA 為 PASS，但必須同時揭露 Copilot 原始執行被阻擋；不能寫成 Copilot 通過。

## 6. 載入量、Token 與讀檔統計

依 `MANIFEST-SUMMARY.md`，目前已複製快照包含 **63 份檔案、384,160 bytes、255,235 個 Unicode 字元（含換行）、4,113 行**。這是資料包的整體靜態規模，不是任何單一 Copilot session 的上下文載入量。

| 指標 | 結果 | 說明 |
|---|---|---|
| 歷史 Copilot Token telemetry | `UNKNOWN` | 沒有每輪模型 Token 使用量或可核對的 tokenizer 記錄。 |
| 每次 Copilot session 實際讀取檔數 | `UNKNOWN` | 派工要求的必讀清單不等於成功讀取紀錄；也沒有完整 file-access event log。 |
| Copilot 精確模型 ID | 多數 `UNAVAILABLE` | #178、#148 QA 報告均未提供可查詢的 Copilot model ID。 |
| Fallback Claude 模型 | `VERIFIED`（#157 報告所載） | Sonnet 5.5；不可計入 Copilot 模型使用資料。 |
| 全快照字元數除以 4 至除以 2 | 約 **63,786–127,631** | 只是一種粗略文字 Token 範圍估算，不是實測 Token，且不代表 Copilot 實際載入全部文件。 |

因此目前只能報告快照大小與明確標示的粗估範圍，不能作為 Copilot 額度或單次任務成本結論。

## 7. 主要風險與改進建議

以下是盤點後的建議，僅供 PO 評估；本報告未修改任何規則、hook、範本或工作程式。

1. **為每種指令加來源與載入狀態欄位。** 在維護清單標示檔案 owner、適用角色、權威層級、載入方式（自動／任務明確提供／僅參考）、版本與最後核對日期。對「存在於 Repo」和「某次 session 確實載入」分開記錄。
2. **明確標記過時流程。** 較早的單次自動派工指南與兩部分 QA 流程並存，容易讓協調者選錯流程。建議由文件維護者決定唯一現行入口，其他文件加上歷史／停用狀態及遷移說明。
3. **建立最小化、可核驗的執行紀錄。** 每輪記錄 Copilot 可揭露的模型 ID（若平台可提供）、實際輸入檔清單、Token 數（若可用）、Head SHA、環境前置檢查、命令／退出碼與報告連結；平台未提供時固定填 `UNAVAILABLE`，不留空也不猜測。
4. **把 SHA 門檻與 QA 狀態串成單一時間線。** 記錄 Review SHA、QA SHA、修正後 SHA、重跑結果與每輪結果；工具或派工模板可檢查 Review／QA SHA 相同，避免舊報告被誤用於新 Head。
5. **在長測試前做明確環境有效性預檢。** 將 sandbox／依賴 symlink 權限、CPU 閒置條件、計時門檻及停止／Fallback 條件集中於單一 runbook；環境阻擋應回報為 `BLOCKED`／`INCOMPLETE`，不可透過重複同一失敗操作來假裝完成。
6. **統一 hook 的安裝狀態說明。** 在不降低授權要求前提下，清楚區分追蹤的 guard script 與各 clone 的本機 `.git/hooks`；QA 報告如有 pre-push 阻擋，附實際 hook 位置與退出結果，不把它誤認為 Copilot 的 session hook。
7. **維持原始材料與分析結論分離。** 原始派工、決策、報告、PR 留言維持可追溯快照；分析文件明示歷史版本、取樣範圍與不可得資料。公開快照前繼續檢查授權範圍及敏感／本機環境資訊，且絕不觸碰 Protected PO Notes。

## 8. 總結

拾暖伴伴的 Copilot 使用方式以「有明確派工的獨立 QA」為核心，而不是一般自主 Developer。已觀察到流程能涵蓋 PASS、程式／效能 FAIL、環境 INCOMPLETE，以及由其他 QA 執行者接手的 Fallback；主要改善空間是讓指令載入狀態、流程版本、環境效度和模型／Token 遙測可查證。現有證據足以描述專案制度與案例，不足以還原隱藏系統提示或計算 Copilot 實際讀檔／Token 消耗。
