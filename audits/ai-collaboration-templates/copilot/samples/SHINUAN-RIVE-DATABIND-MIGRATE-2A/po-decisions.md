# PO 決策紀錄 — SHINUAN-RIVE-DATABIND-MIGRATE-2A

- **Task ID：** `SHINUAN-RIVE-DATABIND-MIGRATE-2A`
- **GitHub Issue：** `#169`（Refs `#139`、`#168`、`#120`、`#130`；前置 `#168` PR `#171` 與 `#135` PR `#175` 已合併）
- **狀態：** `APPROVED`（PO 於 2026-12-08 裁定採總指揮模式＋選項 A 生效）

---

## D1（2026-12-08，已核准生效）— R2 授權、總指揮模式、選項 A（RML＋Web 探針先行）與兩部分 QA 授權

- **裁定者：** PO（2026-12-08 對話回覆「採總指揮模式」及「s21 已接上，選項 A」）
- **前置條件核對（2026-12-08，由 Gemini 總指揮查核）：**
  - `Master PRD` 標題為 `Master PRD v2.1.31`（`VERIFIED`）
  - 基準 `master` SHA：`72b08f81108d0f433ece41eb785907eeaf3eae8b`（前 7 碼 `72b08f8`），工作區 `git status --short` 為空（`VERIFIED`）
  - 前置 PR `#171`（`#168` ADR-004 `ACCEPTED`）與 PR `#175`（`#135`）均已 `MERGED`（`VERIFIED`）
  - 工具檢核：`codex login status` 為 `Logged in using ChatGPT`、`claude.exe`（`2.1.337`）存在、VS Code `settings.json` `chat.agent.sandbox.enabled = "on"` 且 SHA-256 為 `08aab58e1f116cd0316d8eeb8c45869fb5caea7c1920a0b5b3e7191701c00115`（`VERIFIED`）

### 裁定內容

1. **R2 授權範圍與異動白名單（本任務首次開發與修正循環有效）：**
   - 授權 Claude Code（AI Manager 派遣 `developer` 子代理）自基準 `master` SHA `72b08f8` 切出任務分支 `feat/issue-169-rive-databind-migrate-2a`，僅於以下白名單路徑內新增或修改檔案、`git add <明列檔案>`、commit、`git push -u origin feat/issue-169-rive-databind-migrate-2a`、`gh pr create --base master`，並於後續審查／QA 修正循環在同一分支 commit 與 push（不得新建第二個 PR）：
     1. `assets/rive/`（`shinuan-cat-rml/`、`databind-probe-rml/`、`shinuan_cat_core.riv`、帶版本號之 `.riv` 或 manifest 檔、`databind_probe.riv`）
     2. `scripts/`（`rive-build.mjs`、`rive-databind-probe.mjs`、必要之 RML 產生／轉換／驗證腳本、`check-shinuan-integrity.mjs` 若需加入 manifest SHA 核對）
     3. `packages/cat-compositor/src/`（`constants.ts`、`index.ts` 等，匯出 `SLOT_ASSET_IDS`／`slotUniqueName()` 單一真相來源）
     4. `packages/cat-rive-bridge/src/`（VM 屬性契約常數與換算層調整，不改換算數值邏輯，且維持 `apps/android-rive-spike` 型別相容直到 2b 單）
     5. `packages/cat-rive-web/`（`src/`、`test/`、`README.md`：寫入層改 `viewModelInstance`、契約比對改 VM 屬性）
     6. `apps/rive-web-spike/`（`src/`、`e2e/`、`README.md` 等：Web 擴充版 probe、驅動與 E2E 回歸、SHA 引用更新）
     7. `apps/web-vertical-slice/`（`src/`、`e2e/` 等：同步 `@shinuan/cat-rive-web` 介面與帶版本號 `.riv` 載入，確保 `vs:web:e2e` 全綠）
     8. `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`docs/specs/PHASE-B-SPEC-MAP.md`、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`（依 ADR-004 P-03～P-05、P-09、P-10、§5 修訂正式契約與同步用語）
     9. `tests/`（對應 `cat-compositor`、`cat-rive-bridge`、`rive-build`／manifest 檢核之單元與整合測試）
     10. `package.json`（僅限必要之 script 調整，**嚴禁**增刪或更新任何 `dependencies`／`devDependencies`）
   - **明確禁止：**
     - 嚴禁觸及、讀取、列舉或掃描 `docs/PO-step-by-step/`；
     - 嚴禁修改 `docs/PRD/`、`packages/game-core/**`、`packages/contracts/**`、`.claude/**`、`.gitignore`、`pnpm-lock.yaml`、`GEMINI.md`；
     - 嚴禁修改 `apps/android-rive-spike/**`（留待第 2b 單處理；惟 `corepack pnpm typecheck` 須全專案過關，不得破壞既有匯出相容性）；
     - 嚴禁安裝、移除或更新任何依賴套件；
     - 嚴禁使用 `git add .`／`-A`／`-f`、`git push --force`、`git reset --hard`、`git stash`、`git checkout` 或自行 Merge PR。

2. **擴充版 Probe 範圍裁定（選項 A）：**
   - 第 2a 單（`#169`）之擴充版 probe（Boolean、Trigger、`BlendState1DViewModel`、`notEqual`／`lessThan`／`greaterThanOrEqual`、非零 `duration`、2 個以上 Layer 共讀、以及明寫 `assetId` 1..17 加浮水印後仍保留）於本單先行驗證 **RML 與 Web（`@rive-app/webgl2`）兩端**。
   - **任一探針項目在 RML 或 Web 失敗／不穩定，必須立即依 `ADR-004` §3.4（含 P-11）中斷實作**，寫入 `dev\blocked-questions.md` 並回報 PO 裁決，不得自行切換退路。
   - Android 端（S21 實機）之擴充版 probe 連同 `apps/android-rive-spike` 遷移，併入第 2b 單一併驗證。

3. **外部 Code Reviewer 改為 Codex CLI（試行，僅限本任務）：**
   - 由 Gemini 總指揮依 `templates\GUIDE-codex-cli-review.md` 呼叫 `D:\temp_claude\codex-review\run-codex-review.ps1`（Windows `unelevated` 唯讀沙盒、強制 `--disable apps` 關閉連接器）審查 PR Head SHA，並由腳本自動將審查報告全文張貼於 PR（不論結果）。
   - `AGENTS.md` §7 之正式修訂另案處理，本裁定僅適用本任務試行。

4. **審查通過門檻、Non-blocking 處理與修正循環上限：**
   - 進入獨立 QA 的門檻為：Codex 判定 `APPROVED`、Blocking `0`、Non-blocking `0`，且 `REVIEW-HEAD` 等於目前 PR Head。
   - 若 Codex 判定 `CHANGES REQUESTED` 或出現任何 **Non-blocking > 0**，不送 QA，一律由總指揮呼叫 `claude.exe -p --settings D:\temp_claude\claude-headless\settings-fix.json` 依審查意見修正並推上同一分支後重審；僅當 Claude 認為某項 Non-blocking 不應修改並附具理由時，停止並寫入 `templates\gemini-questions.md` 呈 PO 裁決（不得自行略過）。
   - 「審查 → 修正」最多 **3 輪**（首次開發不計入輪數；QA `FAIL`／`INCOMPLETE` 回修亦計入總上限）。超過 3 輪、Codex 額度用盡、Codex 連續 2 次 `UNVERIFIED`，或修正需超出 R2 白名單時，立即停止並通知 PO（`WAITING_PO`）。

5. **允許 QA 第一部分暫時關閉 VS Code 沙盒設定：**
   - 審查通過（`APPROVED`、0/0）後，授權 Gemini 總指揮依 `templates\GUIDE-two-part-copilot-qa.md` 執行 `D:\temp_claude\vscode-settings-backup\run-two-part-qa.ps1` 進行兩部分獨立 worktree QA（自動張貼三份派工單於 PR）。
   - PO 接受第一部分執行固定指令清單期間暫時放寬 runbook D5，允許腳本暫時將 `C:\Users\Joy\AppData\Roaming\Code\User\settings.json` 之 `chat.agent.sandbox.enabled` 由 `"on"` 改為 `"off"`；第一部分結束後（無論成功、失敗或逾時）**一律**改回 `"on"` 並以 SHA-256（`08aab58e1f116cd0316d8eeb8c45869fb5caea7c1920a0b5b3e7191701c00115`）驗證完全還原；事後核對 `agenthost.log` 第一部分未超出清單，並於沙盒外清理暫存 worktree。若結束碼為 `9` 或雜湊不符，立即停止並通知 PO。

6. **Merge（R3-A）仍由 PO 逐 PR 親自授權：**
   - 嚴禁任何 Agent 自行 Merge 或開啟 auto-merge。
   - 獨立 QA 針對已審同一 Head SHA 實測 `PASS` 且完成設定還原與 worktree 清理後，由 Gemini 總指揮回報 PO 等候完整授權句（`授權合併 PR #<編號> <Head 前 7 碼>`），始依 `GUIDE-gemini-orchestrator.md` §5.1 執行。

7. **流程與角色標示（MOS3-07）：**
   - `Dev=Claude Code（developer 子代理） / Reviewer=Codex CLI（試行） / QA=GitHub Copilot（兩部分） / Merge 授權=PO`
