## 獨立 QA 派工單（主派工單）— `SHINUAN-RIVE-DATABIND-MIGRATE-2A`（Issue `#169` / PR `#178`）

- **任務 ID：** `SHINUAN-RIVE-DATABIND-MIGRATE-2A`
- **GitHub Issue / PR：** Issue `#169` / PR `#178`（`https://github.com/blissjoy/shinuan/pull/178`）
- **任務分支：** `feat/issue-169-rive-databind-migrate-2a`
- **Base SHA：** `72b08f81108d0f433ece41eb785907eeaf3eae8b`
- **受測最終 Head SHA（鎖定）：** `ba6036386df9b39ce934639e68188febc86fad15`
- **前置審查證據（已 `APPROVED`，0 Blocking / 0 Non-blocking）：**
  - Codex CLI R2 審查留言：`https://github.com/blissjoy/shinuan/pull/178#issuecomment-7515905432`
  - （註：外部獨立審查以 PR 留言發布，故 `gh pr view --json reviews` 為空屬正常）
- **角色分工：** `Dev=Claude Code (sonnet) / Reviewer=Codex CLI (R2 APPROVED, 0/0) / QA=GitHub Copilot Free（兩部分獨立 worktree 實測） / Merge 授權=PO`
- **獨立 worktree 路徑：** `D:\Temp\shinuan-qa-pr178`
- **訊號與暫存目錄：** `D:\Temp\shinuan-qa-pr178-report`
- **正式報告輸出路徑：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\qa\qa-report-r1.md`

---

### 1. 必讀依據與防汙染禁令

- **必讀：**
  1. `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md`（核對標題列版本為 `Master PRD v2.1.31`）
  2. `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\task-package.md`（核對 AC-1～AC-8）
  3. `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\po-decisions.md`（核對 D1 白名單與禁止範圍）
  4. `docs/decisions/ADR-004-rive-data-binding-migration.md`、`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`
- **防汙染與禁區（嚴格遵守）：**
  - **嚴禁讀取 `dev\` 目錄**（包含 `dev\delivery-summary.md`、`stage-*-status.md` 等）；所有與 `dev\delivery-summary.md` 相關的核對項屬 **PO／協調端核對項、非獨立 QA 範圍**，不得因未讀 `dev\` 而判 `INCOMPLETE`。
  - **嚴禁以任何方式存取、列出、搜尋或掃描 `docs/PO-step-by-step/`**。驗證「0 筆涉及 `docs/PO-step-by-step/`」一律以唯讀 PR 清冊 `gh pr view 178 --json files,changedFiles,headRefOid,baseRefOid` 搭配 `git diff --name-only <base>..<head>` 與 `node scripts/check-shinuan-integrity.mjs` 驗證；**嚴禁對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`**。
  - **嚴禁修改任何專案程式碼、執行 commit / push / merge**，也不得修改 `docs/PRD/`、`.gitignore`、`pnpm-lock.yaml`、`GEMINI.md`。

---

### 2. 驗收條件（AC-1～AC-8）與已知事項

- **AC-1（擴充版 Probe）：** RML＋Web 兩端 probe 證據完整存在且為本次遷移之技術前提（Android S21 端探針與 `apps/android-rive-spike` 依 PO D1 選項 A 併入第 2b 單，不在本單範圍）。
- **AC-2（RML Data Binding 全量遷移）：** `CatMainSM` 全量改由 `CatMainVM`（12 屬性）驅動；`rive:verify` 與 `rive:build` 退出碼 `0`，無殘留舊 `StateMachineInput`／`BlendState1DInput`／舊條件型別。
- **AC-3（`#120` 17 槽 `assetId`/`uniqueName`）：** 17 槽 `assetId`（`1..17`）與 `uniqueName` 在 RML、`.riv` 與 `cat-compositor`／`cat-rive-bridge`／`cat-rive-web` 一致。
- **AC-4（`.riv` manifest＋SHA-256 fail-closed）：** `shinuan_cat_core.manifest.json` 與實際 `.riv` SHA-256／檔名一致，且 `cat-rive-web` 於 manifest 缺失、SHA 不符或契約不符時確實 fail-closed。
- **AC-5（套件與 Web 應用層）：** `packages/cat-compositor`、`packages/cat-rive-bridge`、`packages/cat-rive-web`、`apps/rive-web-spike`、`apps/web-vertical-slice` 之 `typecheck`、`pnpm test`、`spike:rive-web:e2e`、`vs:web:e2e` 全數通過。
- **AC-6（紅線與白名單）：** 所有異動檔 100% 落於 `po-decisions.md` D1 白名單內；0 筆觸及 `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/**`、`packages/contracts/**`、`apps/android-rive-spike/**`、`.claude/**`、`.gitignore`、`pnpm-lock.yaml`、`GEMINI.md`；`node scripts/check-shinuan-integrity.mjs` 退出碼 `0`。
- **AC-7（契約與文件同步）：** `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`PHASE-B-2D-ART-PIPELINE-SPEC.md`、`PHASE-B-SPEC-MAP.md`、`packages/cat-rive-web/README.md` 與實際 ViewModel API／17 槽／manifest 契約一致。
- **AC-8（工作區乾淨與可追溯）：** 測試完成後 worktree `git status --short` 為空，`pnpm-lock.yaml` 0 異動。

#### 已知事項（不得誤判）
1. **CRLF／空白提示：** `git diff --check` 若僅為既有檔案尾端換行習慣或無實質衝突，請照實記錄並依影響評估；二進位 `.riv` 檔不會顯示文字 diff 屬正常。
2. **Playwright 軟體渲染耗時：** `spike:rive-web:e2e` 整包 17 項在無頭軟體渲染模式下可能耗時 15～30 分鐘，屬正常現象，請耐心等待完成勿中途終止。
3. **`dev\` 交接檔核對項：** 屬 PO／協調端核對項，非獨立 QA 範圍。

---

### 3. 步驟 3：自主探索與邊界實測（第二部分在沙盒內執行）

除第一部分固定底線回歸外，請在沙盒內審閱 `git diff 72b08f81108d0f433ece41eb785907eeaf3eae8b..ba6036386df9b39ce934639e68188febc86fad15`，並於 `D:\Temp\shinuan-qa-pr178-report\` 自主撰寫並執行**至少 2 支獨立 `node` 探針（`.mjs`）**，例如：
1. **Manifest / SHA-256 fail-closed 破壞性探針：** 驗證當 manifest 缺少欄位、SHA-256 竄改 1 字元、或 `versionedFile` 不匹配時，解析／驗證函式確實拒絕（fail-closed）而非靜默放行。
2. **RML／契約結構獨立掃描探針：** 直接解析 `assets/rive/shinuan-cat-rml/` 與 `shinuan_cat_core.manifest.json`，獨立驗證 12 屬性、17 槽 `assetId` 1..17、216 條 `TransitionViewModelCondition`、4 處 `BlendState1DViewModel`、0 筆舊 Input 型別，以及 `shinuan_cat_core.riv` 實算 SHA-256 與 manifest 完全相符。

---

### 4. 報告產出與強制全文上鏈

1. 將完整 QA 報告寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\qa\qa-report-r1.md`（若沙盒內無法寫入 Dropbox，則改寫至 `D:\Temp\shinuan-qa-pr178-report\qa-report-r1.md` 並在 `QA-NOTE` 註明）。
2. 報告必含：
   - 受測環境、實際使用模型（無法得知寫 `UNAVAILABLE`）、「沙盒切換實測紀錄」（分別列出第一／第二部分第 0 步工具名稱、參數與 `LOCALAPPDATA` 結果）；
   - 指令實測總表（含「執行位置」欄：第一部分填 `沙盒外（第一部分）`、第二部分填 `沙盒內`；含退出碼、關鍵數據與耗時）；
   - AC-1～AC-8 逐項驗收判定與證據；
   - 自主探索探針結果與 Blocking／Non-blocking 清單；
   - 紅線與白名單核對表（含 `gh pr view 178` 清冊結果）。
3. **強制全文上鏈：** 使用 `gh pr comment 178 --repo blissjoy/shinuan --body-file <報告完整路徑>` 將完整報告全文直接張貼於 PR `#178`（嚴禁僅貼 3 行簡摘）。
4. **報告最後 4 行必須嚴格採用以下格式（不可包在程式碼區塊內）：**

QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R1
QA-HEAD: ba6036386df9b39ce934639e68188febc86fad15
QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
QA-BLOCKING: <數字>

5. **完成訊號（最後一個動作）：** 建立 `D:\Temp\shinuan-qa-pr178-report\QA-DONE.txt`，格式逐字如下：

```text
QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R1
QA-HEAD: ba6036386df9b39ce934639e68188febc86fad15
QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
QA-REPORT: <報告完整路徑>
QA-PR-COMMENT: <PR 留言 URL；若沙盒內無法連線則寫 NONE>
QA-NOTE: <一行摘要；無則寫 NONE>
QA-END
```
