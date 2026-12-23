# SHINUAN-TEST-288｜#288 PO 決策紀錄

> **狀態：** 已取得 PO 對 `D01`～`D03` 之書面裁定（2026-12-18 21:05；**R2 僅限 2 個測試檔至 PR 建立，不含 Merge**）  
> **對應 Issue：** https://github.com/blissjoy/shinuan/issues/288 （`Follow-up of #259` `D06`）  
> **母單：** `#257`（`SHINUAN-ART-UPGRADE-01`）  
> **基準 SHA（`origin/master`）：** `b570e0bbde91ca4b62c7520673d1900350a2ca98`  
> **環境備註：** 主工作區 `D:\Joy codes\shinuan` 目前位於 `exp/3d-filament-overlay-poc` 並含未提交實驗變更，且本機 `master` 停在 `21e6b551889e4dc94c703cb99893d3a31a41439b`（落後 `origin/master`）。本任務須於**獨立 `git worktree`**（建議 `D:\Temp\shinuan-288`）自 `origin/master` `b570e0bbde91ca4b62c7520673d1900350a2ca98` 切出任務分支，不動主工作區。

---

## 待 PO 裁定項目（未決事項不視為核准）

- [x] **D01（R2 授權範圍與分支）：** 核准自 `origin/master` `b570e0bbde91ca4b62c7520673d1900350a2ca98` 於獨立 `git worktree`（`D:\Temp\shinuan-288`）建立任務分支 `test/issue-288-compositing-asset-dirs-timeout`，僅授權修改下列 **2 個純測試檔**，完成驗證後逐檔 `git add`、commit、push 並開立 `--base master` PR（PR 建立即 R2 授權用盡，不含 Merge）：
  1. `apps/web-vertical-slice/test/compositing.test.ts`
  2. `tests/unit/cat-compositor-pattern-coverage.test.ts`
- [x] **D02（角色分工、派工方式與修正循環）：** 確認 `#288` 角色分工與循環上限（**已採選項 A，Gemini 總指揮背景啟動**）：
  - **選項 A（推薦，對齊 Issue `#288` 預設）：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`；由 Gemini 總指揮（`DISPATCHER.txt` 登記 `Gemini`）或 PO 直接派工（擇一）；授權 Code Review 出現 Blocking／Non-blocking 時自動送 Dev 修正並重審，**最多 3 輪**（Dev 認為不應修改並附理由時停下問 PO）。
  - **選項 B：** `Dev=Codex（VS Code）`（須另指定 `Reviewer` 為 `Claude reviewer 子代理` 或 `ChatGPT 網頁版`，不可同由 Codex 擔任）。
- [x] **D03（獨立 QA 策略與沙盒設定）：** 因 2026-12-18 20:47 實測 Copilot 剩餘額度為 **`15.5%`（`232.5 / 1500` 點，`overage_permitted: false`，低於 `20%` 門檻）**，且 `#288` 僅改動 2 個純測試檔，**已採選項 A（待 Code Review `APPROVED` 後再決定）**：
  - **選項 A（推薦，先開工、過審再決定）：** 暫不預先裁定 QA 執行者，待 `Dev → Code Review APPROVED` 後由 Gemini 重新核對 Copilot 方案與額度再請 PO 裁定。
  - **選項 B：** 預先同意豁免 20% 額度門檻，由 Copilot 執行兩部分獨立 QA，並授權腳本於執行期間暫時將 VS Code `settings.json` 之 `chat.agent.sandbox.enabled` 切為 `"off"`、結束後一律還原為 `"on"`。
  - **選項 C：** 改派 `Claude qa 子代理` 擔任獨立 QA（於 Code Review `APPROVED` 後執行）。

---

## 歷次 PO 裁定紀錄

### 2026-12-18 21:04｜PO（Joy）部分回覆
- **原文：** `D02 - A`
- **已確認：** 採 `D02` 選項 A（`Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`，修正循環最多 3 輪）。
- **尚待補齊：**
  - `D02` 派工方式（Gemini 總指揮背景啟動 vs. PO 手動轉貼）
  - `D01`（R2 授權核准）
  - `D03`（QA 策略）
### 2026-12-18 21:05｜PO（Joy）正式書面裁定（補齊 D01–D03）
- **原文：** `D01 核准、D02 由 Gemini 總指揮背景啟動、D03 採 A，可以開始派工。`
- **核定內容（僅適用 `#288`／`SHINUAN-TEST-288`）：**
  - **D01（R2）：** 核准自 `origin/master` `b570e0bbde91ca4b62c7520673d1900350a2ca98` 於獨立 `git worktree`（`D:\Temp\shinuan-288`）切出 `test/issue-288-compositing-asset-dirs-timeout`，僅授權修改 `apps/web-vertical-slice/test/compositing.test.ts` 與 `tests/unit/cat-compositor-pattern-coverage.test.ts` 共 2 檔，完成驗證後逐檔 `git add`、commit、push 並開立 `--base master` PR（PR 建立即 R2 授權用盡；**不含 Merge**）。
  - **D02（分工與派工）：** 採選項 A（`Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`），由 **Gemini 總指揮背景啟動**（`DISPATCHER.txt` 登記 `Gemini`），授權 Code Review 出現 Blocking／Non-blocking 時自動送 Dev 修正並重審，最多 3 輪（Dev 認為不應修改並附理由時停下問 PO）。
  - **D03（獨立 QA）：** 採選項 A，待 Code Review `APPROVED` 後由 Gemini 重新核對 Copilot 方案與額度再提請 PO 裁定。

### 2026-12-18 21:17｜PO（Joy）正式書面裁定（D04 擴大授權，處理 7 筆既有 typecheck 錯誤）
- **原文：** `#288 D04 採方案 B：擴大授權本單一併修正這 7 筆 typecheck 錯誤，請更新 po-decisions.md 後續派 Claude`
- **背景：** 基準 SHA `b570e0bbde91ca4b62c7520673d1900350a2ca98` 下 `tsc -p tests --noEmit` 存在 7 筆既有 TS 錯誤（`apps/android-vertical-slice/test/home-actions.test.ts:180` TS6142、`apps/android-vertical-slice/test/stage-controller.test.ts:416-419` TS2550 × 4、`tests/unit/asset-registry-data.test.ts:41` TS6133、`tests/unit/asset-registry-data.test.ts:107` TS18048）。
- **核定內容（僅適用 `#288`／`SHINUAN-TEST-288`）：**
  - **D04（擴大 R2 授權）：** 採方案 B，於原 D01 授權的 2 個測試檔外，**新增授權**僅限修正上述 7 筆既有 `typecheck` 錯誤所需之下列檔案（以最小異動為原則，**嚴禁**修改正式執行期 `src/`、放寬測試斷言或排除測試檔）：
    1. `tests/tsconfig.json`（僅限補齊 `jsx`／必要 `lib` 等設定，不得改壞或排除 `include` 內的測試檔）
    2. `apps/android-vertical-slice/test/home-actions.test.ts`（如需要）
    3. `apps/android-vertical-slice/test/stage-controller.test.ts`（如需要，例如改用 `deferred` helper 取代 `Promise.withResolvers`）
    4. `tests/unit/asset-registry-data.test.ts`（移除未使用變數與修正 `collection` 型別窄化）
  - **驗證門檻維持：** 全量 `corepack pnpm typecheck`、`corepack pnpm test`、`node scripts/check-shinuan-integrity.mjs` 與受影響測試檔全綠退出碼 `0`；若 `corepack pnpm typecheck` 往後跑完其餘子專案時再發現其他基準既有錯誤（超出上述 7 筆與授權檔案），立即停工寫入 `blocked-questions.md` 回報 PO，不得自行擴張修改範圍。
  - **授權期限：** 仍至建立 `--base master` PR 即用盡（**不含 Merge**）。

### 2026-12-18 21:28｜PO（Joy）正式書面裁定（D05：AC-5 基準既有失敗豁免與追認 R2 AI Manager 親自改檔）
- **原文：** `D05a 採選項 1（豁免 2 項基準既有失敗，授權另開 follow-up Issue 追蹤含 art-lifecycle 逾時）；D05b 追認並授權 AI Manager 親自完成，仍由 Gemini 繼續總指揮背景呼叫建 PR 並送 Codex 審查`
- **核定內容（僅適用 `#288`／`SHINUAN-TEST-288`）：**
  - **D05a（AC-5 豁免與另案追蹤）：** 經比對 `#259` 於同一基準 SHA `b570e0bbde91ca4b62c7520673d1900350a2ca98` 之全量測試紀錄確認為基準既有，豁免 `AC-5` 中下列 2 項失敗（須於交付摘要與 PR 如實揭露）：
    1. `apps/web-vertical-slice/test/source-guard.test.ts`（U-9：`styles/app.css` 寫死長度／rgb）
    2. `tests/unit/cat-rive-bridge.test.ts`（AC-1：純核心入口相依模組預期 3 項、實得 4 項）
    - 已另開追蹤 Issue：**`#289`**（https://github.com/blissjoy/shinuan/issues/289 ，含 `tests/unit/art-lifecycle-release-gate.test.ts` 全量逾時 `69,939ms`、單獨重跑通過之紀錄）。
    - 因 5 個已修改檔案不再更動，允許直接沿用 R2 全量 `corepack pnpm test` 與 `corepack pnpm typecheck` 實測紀錄完成交付摘要與 PR 建立，不重複執行全量測試。
  - **D05b（追認與授權 AI Manager 親自完成）：** 追認 R2 輪 3 個 `D04` 小檔由 AI Manager 親自修改（豁免 `CLAUDE.md` §4 預設必派 `developer` 子代理），並授權後續交付（撰寫 `delivery-summary.md`、逐檔 `git add`、commit、push、建 PR 與上鏈）由 AI Manager 親自完成；派工人維持 `Gemini`（總指揮繼續背景呼叫建 PR 與送 Codex CLI 審查）。

### 2026-12-18 21:36｜PO（Joy）正式書面裁定（D03 補充：獨立 QA 採 Copilot Part A）
- **原文：** `請你自動派工給 Copilot 跑 part A 就好`
- **核定內容（僅適用 `#288`／`SHINUAN-TEST-288` PR `#290` Head `c43f577bc1540d02e1d6f453d2735ff826f01966`）：**
  - **豁免額度門檻：** 同意於 Copilot 剩餘 `15.5%`（`232.5 / 1500` 點，月費、`overage_permitted: false`）下派工。
  - **執行範圍：** 僅執行 **Part A**（獨立 detached `git worktree` `D:\Temp\shinuan-qa-pr290` 實測指令與證據紀錄），**略過 Part B**（結果如實標示為 `PARTIALLY VERIFIED` 或待 PO 最終採認，由 PO 裁定是否 R3-A 合併）。
  - **自動派工與沙盒還原：** 授權 Gemini 透過 `try/finally` 暫時將 VS Code `settings.json` 之 `chat.agent.sandbox.enabled` 由 `"on"` 改為 `"off"`（並於 Part A 期間將 `chat.defaultModel` 設為 `mai-code-2-flash`，避免 Auto／Fusion），以 `code chat -m agent -r -a` 背景啟動 Part A，結束後一律還原原 `settings.json` 並核對 SHA-256 `9EABC021B637D298811CD5F7C6DB9608416E054D639637E29CE21675DC49E0A0`。

### 2026-12-18 21:48｜PO（Joy）正式書面裁定（D06：R3-A 合併 PR #290 與結案）
- **原文：** `採選項一`
- **核定內容（僅適用 `#288`／`SHINUAN-TEST-288` PR `#290` Head `c43f577bc1540d02e1d6f453d2735ff826f01966`）：**
  - **例外採認：** 採認 PR `#290` 已獲 Codex CLI R1 **`APPROVED`（0/0）** 與 Copilot 獨立 QA Part A（17/18 退出碼 `0`，耗用 `2.2` 點，整體 **`PARTIALLY VERIFIED`**，略過 Part B，接受 `dev\PROGRESS.md` 自動帶入註記與全量 5 項非本 PR 失敗）。
  - **R3-A 合併（`--squash`，不刪遠端分支）：** 已以 `gh pr merge 290 --squash --match-head-commit c43f577bc1540d02e1d6f453d2735ff826f01966` 合併進 `master`，合併後 `origin/master` SHA：**`2677a8bf1a094def72df1d9bafa6f90b5dba792b`**；Issue `#288` 已自動 **`CLOSED`**。
  - **後續追蹤：** 已於 `#289`（https://github.com/blissjoy/shinuan/issues/289#issuecomment-7842298786 ）補充 `cat-compositor-shared-variants` 逾時與 `cat-rive-bridge` 細節。
  - **清理與歸檔：** 移除 `D:\Temp\shinuan-288` 與 `D:\Temp\shinuan-qa-pr290` worktree；`DISPATCHER.txt` 標記為 `CLOSED`。
