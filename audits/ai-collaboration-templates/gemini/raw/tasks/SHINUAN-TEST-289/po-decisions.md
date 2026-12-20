# SHINUAN-TEST-289｜#289 PO 決策紀錄

> **狀態：** APPROVED（PO 已於 2026-12-18 22:10 台北時間完成 `D01`～`D07` 全數裁定；依 `D04` 由 Gemini 擔任總指揮）  
> **對應 Issue：** https://github.com/blissjoy/shinuan/issues/289  
> **來源：** `#259`（`ART-02`）與 `#288`（`SHINUAN-TEST-288` / PR `#290`）`D05a`、`D06`  
> **基準 SHA（`origin/master`）：** `2677a8bf1a094def72df1d9bafa6f90b5dba792b`  
> **環境備註：** 主工作區 `D:\Joy codes\shinuan` 目前位於 `exp/3d-filament-overlay-poc` 並含未提交實驗變更；本任務須於**獨立 `git worktree`**（建議 `D:\Temp\shinuan-289`）自 `origin/master` `2677a8bf1a094def72df1d9bafa6f90b5dba792b` 切出任務分支，不動主工作區。

---

## PO 裁定項目（2026-12-18 22:10 台北時間裁定完成）

- [x] **D01（R2 授權範圍、獨立 Worktree 與基準 SHA）：** PO 核准自 `origin/master` `2677a8bf1a094def72df1d9bafa6f90b5dba792b` 於獨立 `git worktree`（`D:\Temp\shinuan-289`）建立任務分支 `fix/issue-289-baseline-test-fixes`，授權修改白名單 **7 檔**（因 `D02` 第 1 項選 A，含 `content/ui/ui-tokens.v1.json`），完成驗證後逐檔 `git add`、commit、push 並開立 `--base master` PR（PR 建立即 R2 授權用盡，**不含 Merge**）。（**狀態：APPROVED｜PO 2026-12-18 原文：`d01 ok`**）
  - 基礎白名單 6 檔：
    1. `apps/web-vertical-slice/src/view-model/ui-tokens.ts`
    2. `apps/web-vertical-slice/src/styles/app.css`
    3. `tests/unit/cat-rive-bridge.test.ts`
    4. `tests/unit/art-registry-migrate.test.ts`
    5. `tests/unit/art-lifecycle-release-gate.test.ts`
    6. `tests/unit/cat-compositor-shared-variants.test.ts`
  - 增列第 7 檔（依 `D02` 第 1 項選 A 已核准）：`content/ui/ui-tokens.v1.json`

- [x] **D02（5 項具體修法確認，含第 1 項 U-9 正本位置與第 3 項暫存目錄）：** PO 裁定 **第 1 項採選項 A**，其餘第 2～5 項全數核准：（**狀態：APPROVED｜PO 2026-12-18 原文：`d02 : 選a，其他ok`**）
  1. **`source-guard`（`app.css` `L1558` `540px`/`112px`、`L1598` `4.25em`、`L1621` `rgb(77 45 25 / 24%)`）：**
     - **選項 A（推薦，對齊 U-9「`ui-tokens.v1.json` 為唯一數值正本」）：** 授權一併修改 `content/ui/ui-tokens.v1.json`（`540`/`112` 入 `dimensions`；`4.25em` 與 `rgb(77 45 25 / 24%)` 入非 `colors`/`dimensions` 之專屬欄位，避開 `ui-tokens-contrast.test.ts` `#RRGGBB` 與 `px` 檢查），由 `ui-tokens.ts` 轉出 CSS 變數並於 `app.css` 以 `var(--...)` 引用。
     - **選項 B：** 不動 `content/ui/ui-tokens.v1.json`，僅在 `apps/web-vertical-slice/src/view-model/ui-tokens.ts`（`TOKEN_INJECTOR`）注入該 4 個 CSS 變數並於 `app.css` 以 `var(--...)` 引用。
  2. **`cat-rive-bridge` AC-1（`tests/unit/cat-rive-bridge.test.ts`）：** 將 `'./touch'` 加入 `exported`（`L397`）與 `allowedImports`（`L398–405`），並將 `'touch.ts'` 加入純核心掃描陣列（`L406`）。
  3. **`art-registry-migrate` 並行競態（`tests/unit/art-registry-migrate.test.ts:76`）：** 改在 `node_modules/.cache/` 下建立暫存目錄（先 `mkdirSync(cacheDir, { recursive: true })` 再 `mkdtempSync`，`afterAll` 照舊刪除）；不退回 `tmpdir()`、不修改 `.gitignore`（避開 R3-B）、不放寬 `repoTopSnapshot()`。（並規定 worktree 以 `corepack pnpm install --frozen-lockfile --offline --ignore-scripts` 建立實體 `node_modules`，不用 junction。）
  4. **`art-lifecycle-release-gate` 時限（`tests/unit/art-lifecycle-release-gate.test.ts:468`）：** 依 `PIT-023` 引入 `const HEAVY_TIMEOUT = 120_000` 套用於 `DEV-4` 第一個 `it`（原 `60_000`）。
  5. **`cat-compositor-shared-variants` 時限（`tests/unit/cat-compositor-shared-variants.test.ts`）：** 依 `PIT-023` 引入 `const HEAVY_TIMEOUT = 120_000`，套用於 `beforeAll`（`L28–31`）、`it.each(VARIANT_CASES)`（`L105–112`）、`L194–201` 與 `L213–219` 重負載 `composeCatParts` 迴圈測試。

- [x] **D03（Reviewer 與修正循環上限）：** PO 核准 Code Review 由 **Codex CLI** 執行，並授權 Code Review 出現 Blocking／Non-blocking（或 QA FAIL／INCOMPLETE）時，交由 Claude 依審查意見修正後重審，**最多 3 輪**（僅於 Claude 認為某項不應修改並附理由時停下問 PO）。（**狀態：APPROVED｜PO 2026-12-18 原文：`d03: 對`**）

- [x] **D04（派工方式與角色分工）：** PO 核准採標準分工 `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`，並裁定由 **Gemini 總指揮背景串接**（已於 `DISPATCHER.txt` 登記 `Gemini`）。（**狀態：APPROVED｜PO 2026-12-18 原文：`d04: Gemini`**）

- [x] **D05（暫時關閉 VS Code 沙盒設定授權）：** PO 預先授權兩部分 QA 腳本（`run-two-part-qa.ps1`）或協調腳本於執行 Copilot QA 期間透過 `try/finally` 暫時將 VS Code `settings.json` 之 `chat.agent.sandbox.enabled` 由 `"on"` 切為 `"off"`，結束後一律還原為 `"on"` 並核對 SHA-256（僅在執行 Copilot QA 時觸發）。（**狀態：APPROVED｜PO 2026-12-18 原文：`d05: 對`**）

- [x] **D06（Copilot 額度模式與獨立 QA 執行策略）：** PO 裁定採 **選項 B（預先同意豁免 20% 額度門檻，由 Copilot 執行）且僅做 Part A**（配合 `D05`；不執行 Part B，待 Code Review `APPROVED` 後仍先依手冊記錄實際 Copilot 方案與剩餘額度）。（**狀態：APPROVED｜PO 2026-12-18 原文：`d06:b、只做 part A`**）
  - **選項 A（推薦，先開工、過審再決定）：** 暫不預先裁定 QA 模式，待 `Dev → Code Review APPROVED` 後由 Gemini 重新查核 Copilot 方案（月費或 Free）與剩餘額度再提請 PO 裁定（Copilot 兩部分 / 僅 Part A / 改派 `Claude qa 子代理`）。
  - **選項 B：** 預先同意豁免 20% 額度門檻，由 Copilot 執行兩部分 QA（需配合 `D05`）。
  - **選項 C：** 改派 `Claude qa 子代理` 擔任獨立 QA（於 Code Review `APPROVED` 後執行）。

- [x] **D07（R3-A 合併權保留）：** PO 確認嚴禁任何 Agent 自動合併或開啟 auto-merge；R3-A Merge 權限一律保留予 **PO 本人**，須於 Codex `APPROVED（0/0）` 且獨立 QA `PASS` 後，由 PO 逐 PR 下達完整授權句始得合併。（**狀態：APPROVED｜PO 2026-12-18 原文：`D07:OK`**）

- [x] **D08（`ui-tokens.v1.json` 新區塊命名，對應 `gemini-questions.md` Q22）：** 採 **選項 A**，維持 Dev 自訂之欄位名稱 `literals`（搭配 `literalNotes`），不改名。（**狀態：APPROVED｜PO 2026-12-18 22:25 原文：`Q22 選 A 維持 literals`**）

- [x] **D09（AC-6 既有 `1 skipped` 勘誤與重跑 Codex R2）：** 核准修訂 `task-package.md` AC-6，允許既有 Windows 無 symlink 權限之 1 項 `skipped`（`tests/unit/art-verify-security.test.ts:376` `N-06` `it.skipIf(!SYMLINK_PROBE.supported)`；單檔唯讀查證 `23 passed | 1 skipped (24)`，與 PR #290 基準一致），**不得新增其他 skipped**。因零程式碼修改（Head 維持 `9dff0b6492307fef711b8ffba99478f0b0481c86`），對同一 Head 重跑 Codex CLI R2；若 `APPROVED（0/0）` 則直接銜接 Copilot 獨立 QA（僅 Part A）。（**狀態：APPROVED｜PO 2026-12-18 22:25 原文：`並核准修訂 AC-6 允許既有 art-verify-security.test.ts N-06 的 1 skipped（不得新增其他 skipped）；請更新 po-decisions.md 與 task-package.md 後，對同一 Head 9dff0b6 重跑 Codex CLI R2，若通過則直接銜接 Copilot 獨立 QA（僅 Part A）`**）

- [x] **D10（`delivery-summary.md` 總指揮具名附錄補記與 Codex R3）：** 因 Claude Code 週額度已達上限（`2026-12-21 12:00` 重置）且本輪零程式碼修改，授權 Gemini（總指揮）於 `dev/delivery-summary.md` **末尾另起一節具名附錄**（保留上方 Claude 原文與署名完全不變），補記 `D08`／`D09` 對照表並同步貼上 PR #293，隨即重跑 Codex CLI R3；若 `APPROVED（0/0）` 則直接銜接 Copilot 獨立 QA（僅 Part A）。（**狀態：APPROVED｜PO 2026-12-18 22:32 原文：`a`（對應選項 A）**）

- [x] **D11（採認 Codex R3 署名與 `settings.json` 基準雜湊）：** ① 採認 Codex CLI R3 報告（`APPROVED` 0/0，`LOCAL-PATHS: 0`）之署名（第 1 行 `模型：gpt-6-luna` 僅多一全形冒號，四欄資訊正確，不重跑、不竄改原文）；② 同意比照 `SHINUAN-TEST-288` 慣例不動共用 `run-two-part-qa.ps1`，改以現行 `settings.json` 基準 SHA-256 `9EABC021B637D298811CD5F7C6DB9608416E054D639637E29CE21675DC49E0A0`（`sandbox="on"`、`defaultModel="auto"`）之 `try/finally` 協調腳本執行 Copilot QA R1（僅 Part A，`mai-code-2-flash`），啟動前先張貼 QA 主單與 Part A 派工單全文至 PR #293，結束後還原並核對 SHA-256 一致。（**狀態：APPROVED｜PO 2026-12-19 00:16 原文：`（推薦）1. 採認 Codex R3 署名（僅多全形冒號，不重跑）；2. 同意比照 SHINUAN-TEST-288 以 9EABC021... 為基準啟動 Copilot QA R1（僅 Part A），請先貼上 QA 派工單再背景執行`**）

- [x] **D12（例外採認僅 Part A 與 R3-A 合併授權）：** PO 具名採認 PR #293（Head `9dff0b6492307fef711b8ffba99478f0b0481c86`）僅執行 Part A 之 QA 證據（免 Part B 例外，整體 `PARTIALLY VERIFIED`），並授權合併 PR #293。Gemini 已於 2026-12-19 11:25 上鏈 Merge 執行紀錄（`#issuecomment-7860028876`）並以 `--merge --match-head-commit` 完成合併，merge commit `36facb77cbac47464a2a1ad0c2b01b4c8190c53f`，Issue #289 已自動 `CLOSED`。（**狀態：EXECUTED｜PO 2026-12-19 11:24 原文：`我作為 PO 具名採認 PR #293 僅執行 Part A 的 QA 證據（免 Part B 例外），並授權合併 PR #293 9dff0b6`**）
