# Task Package — SHINUAN-RIVE-DATABIND-MIGRATE-2A

- **Task ID：** `SHINUAN-RIVE-DATABIND-MIGRATE-2A`
- **GitHub Issue：** `#169`（Refs `#139`、`#168`、`#120`、`#130`）
- **基準 `master` SHA：** `72b08f81108d0f433ece41eb785907eeaf3eae8b`（前 7 碼 `72b08f8`）
- **任務分支：** `feat/issue-169-rive-databind-migrate-2a`
- **PO 裁定檔：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-MIGRATE-2A\po-decisions.md`（D1）
- **角色分工（MOS3-07）：** `Dev=Claude Code（developer 子代理） / Reviewer=Codex CLI（試行） / QA=GitHub Copilot（兩部分） / Merge 授權=PO`

---

## 1. 目標與規格依據

依已定案之 `docs/decisions/ADR-004-rive-data-binding-migration.md`（`ACCEPTED`，P-01～P-13）與 `po-decisions.md` D1，完成 **第 2a 單**：將 `CatMainSM` 由 State Machine Inputs 全量遷移至 Rive Data Binding（`CatMainVM`）、落地 `#120` 17 槽位 `assetId`/`uniqueName` 與 `.riv` manifest＋SHA-256 fail-closed 機制、更新 `cat-compositor`/`cat-rive-bridge`/`cat-rive-web`/Web 應用層並修訂正式契約與規格用語。

**必讀規格參照：**
1. `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md`（僅核對標題為 `Master PRD v2.1.31`）
2. `docs/decisions/ADR-004-rive-data-binding-migration.md`（特別是 §3.4、§4.1、§4.2、§5、§10）
3. `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`
4. `docs/specs/PHASE-B-SPEC-MAP.md`、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`

---

## 2. 執行階段與詳細交付範圍

### 階段 1：擴充版 Probe 先行（RML ＋ Web 兩端，依 D1 選項 A）
- 擴充 `assets/rive/databind-probe-rml/`、`scripts/rive-databind-probe.mjs` 與 Web probe 驗證（`apps/rive-web-spike/`），實測以下全部項目並留存可重現證據：
  1. `Boolean` VM 屬性條件
  2. `Trigger` VM 屬性條件（含觸發與畫面變化）
  3. `BlendState1DViewModel`
  4. 比較運算子：`notEqual`、`lessThan`、`greaterThanOrEqual`
  5. 非零 `duration` 過渡
  6. 2 個以上 Layer 共讀同一 ViewModel 屬性
  7. `referenced` `ImageAsset` 於 RML 明寫 `assetId="1"`～`"17"` 經 `--publish`（零腳本專案寫出未簽章 `.riv`，含浮水印）後，`rive inspect --json --all` 與輸出 sidecar 檔名仍精確保留 `1..17` 不漂移
- **強制中斷條件（ADR-004 §3.4 ＋ P-11）：** 上述任一項在 RML 或 Web 失敗、不穩定或 `assetId` 漂移，**立即中斷實作**，寫入 `dev\blocked-questions.md`（含實測證據與退路比較）並回報 `DEV-RESULT: BLOCKED`，嚴禁自行切換退路。

### 階段 2：RML 全量遷移與 `.riv` 重建（P-01、P-03～P-05、P-07～P-10）
- 撰寫可重現之轉換／檢核腳本，將 `assets/rive/shinuan-cat-rml/scene.rml` 由 `StateMachineInputs`／`Transition*Condition`／`BlendState1DInput` 全量遷移至 `CatMainVM`（ViewModel 名稱 `CatMainVM`，沿用 12 個原屬性名，保留 `isHealthCritical`，索引類屬性型別沿用 `Number`）。
- 更新 `assets/rive/shinuan-cat-rml/assets.rml`：17 個 `referenced` 資產依契約 §3.1 順序明寫 `assetId="1"`～`"17"`（P-09，R-1）。
- 更新 `scripts/rive-build.mjs`：
  - 使用 `--publish`（零腳本專案寫出未簽章 `.riv`，P-08）；
  - 建置後自動跑 `rive verify`（`0 errors, 0 warnings`）與 `rive inspect --json --all`（`problems: []`、無未解析 bind 路徑）；
  - 結構計數斷言（腳本可重現）：`StateMachineNumber`/`StateMachineBool`/`StateMachineTrigger` = `0`、`BlendState1DInput` = `0`、`TransitionNumberCondition`/`TransitionBoolCondition`/`TransitionTriggerCondition` = `0`、`TransitionViewModelCondition` = `216`（精確基準 P-07；若有增減須明確說明原因）、`BlendState1DViewModel` = `4`、ViewModel 屬性 = `12`（名稱與型別逐一比對），並依 RML `state-machines.md` 配對表檢查每個 `TransitionViewModelCondition` 之 Bindable 與 Comparator；
  - 檢查 `referenced` `ImageAsset` 恰 17 個且 `name`/`assetId`/`uniqueName`（`<name>-<assetId>`）與單一真相來源常數逐一相符、無契約外 `referenced` 資產；
  - 產出 `assets/rive/shinuan_cat_core.manifest.json`（含 `file`、`versionedFile` 或版本識別、`sha256`、`size`、`riveCliVersion`、`watermarked`、`signed`、17 槽 `{ name, assetId, uniqueName }`、12 個 VM 屬性 `{ name, type }`），任何不符一律 fail-closed（exit 非 0，不覆寫正式產物）。
- 依 P-10 實作 Web 防快取檔名帶版本號機制（例如於建置／載入端採用帶版本號或內容雜湊之 `.riv` 檔名／URL，同時確保 manifest 與測試期 SHA-256 校驗 fail-closed）。

### 階段 3：套件與 Web 應用層遷移（維持 `apps/android-rive-spike` 型別相容）
- `packages/cat-compositor/src/constants.ts`（及 `index.ts`）：匯出 `SLOT_ASSET_IDS` 與 `slotUniqueName()` 作為 17 槽 `assetId`/`uniqueName` 單一真相來源（R-1）。
- `packages/cat-rive-bridge/src/`：更新 VM 屬性契約常數（`CatMainVM` 12 屬性）；不修改既有換算數值邏輯；**不得破壞 `apps/android-rive-spike` 之現有 import 編譯**（可保留 deprecated alias 或相容匯出，留待第 2b 單移除）。
- `packages/cat-rive-web/src/`：寫入層由 `stateMachineInputs` 全量遷移至 `viewModelInstance`（支援 Number/Boolean/Trigger）；契約比對改為 VM 屬性；確保整個流程 `deprecated` 警告 `0` 筆、`pageerror` `0` 筆。
- `apps/rive-web-spike/` 與 `apps/web-vertical-slice/`：同步接上更新後之 `@shinuan/cat-rive-web` 與新版 `.riv`（含帶版本號防快取載入），確保 `spike:rive-web:e2e`（含 `ac1`～`ac5`、`TC-B2-01`～`TC-B2-04`、`TC-B2-03` Phase C 保留值 `6..14`／負值／超界值回退 `0 (idle)`）與 `vs:web:e2e` 全綠。
- 更新 `tests/unit/` 與 `packages/cat-rive-web/test/`（含 manifest 與實體 `.riv` SHA-256 fail-closed 校驗、R-1 常數與契約一致性測試、結構計數斷言測試）；如適合亦納入 `scripts/check-shinuan-integrity.mjs`。

### 階段 4：正式契約與規格用語修訂
- `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`：
  - §3.1 表格新增 `assetId`（1..17）與 `uniqueName`（`slot_head-1`～`slot_tail-17`）欄及各端鍵值規則（Web：`asset.name`；Android：`uniqueName`；iOS：待 Phase C 實測）；
  - §3.2「12 個標準 Input」改為「`CatMainVM` 12 個 ViewModel 屬性」（保留 `isHealthCritical`、索引沿用 Number、名稱／值域／來源不變）；
  - §4 第 3 點與 §5 `TC-B2-01`～`TC-B2-04` 驅動用語改為 ViewModel 屬性；
  - 新增 R-2（換圖失敗偵測）與 R-3（`.riv` manifest＋SHA-256 fail-closed，Web 建置／測試期核對＋檔名帶版號防快取、Android 載入前原生核對）條款。
- `docs/specs/PHASE-B-SPEC-MAP.md` 與 `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`：同步 Rive Data Binding（ViewModel 驅動）與 referenced asset 注入用語（`ADR-001` 已於 `#168` 補註完成，不需重複修改）。

---

## 3. 驗收條件（AC）

- **AC-1（擴充版 Probe）：** RML 與 Web 兩端完成 7 項探針實測（Boolean、Trigger、`BlendState1DViewModel`、`notEqual`/`lessThan`/`greaterThanOrEqual`、非零 duration、多 Layer、`assetId` 1..17 加浮水印保留），皆有可重現腳本輸出與畫面／狀態證據，無任一失敗。
- **AC-2（RML 建置與結構計數斷言）：** 透過 `corepack pnpm rive:verify` 與 `corepack pnpm rive:build` 輸出 `0 errors, 0 warnings`、`problems: []`；結構計數精確符合 `0` 舊 Input／Condition／BlendState1DInput、`216` `TransitionViewModelCondition`（若有增減須於交付摘要明列原因）、`4` `BlendState1DViewModel`、`12` `CatMainVM` 屬性，且 Bindable/Comparator 配對檢核通過。
- **AC-3（`#120` R-1 / R-2 / R-3）：** `assets.rml` 明寫 `assetId="1"`～`"17"`；單一真相來源常數 `SLOT_ASSET_IDS`/`slotUniqueName()` 已匯出且有單元測試鎖定；`shinuan_cat_core.manifest.json` 已產生且與實體 `.riv` SHA-256 一致（fail-closed 測試通過）；Web 端已落實檔名帶版本號防快取機制（P-10）。
- **AC-4（Web 寫入與契約回歸）：** 12 個 VM 屬性於 Web 逐一寫入／讀回一致（Trigger 以畫面效果判定）；`TC-B2-03` Phase C 保留值 `6..14`、負值與超界值回退 `0 (idle)` 以 VM 寫入驗證通過；整個 E2E 過程 `deprecated` 警告 `0` 筆、`pageerror` `0` 筆。
- **AC-5（全量驗證全綠）：** 以下指令全數退出碼 `0`：
  - `corepack pnpm typecheck`（含 `apps/android-rive-spike` 編譯過關）
  - `corepack pnpm test`
  - `node scripts/check-shinuan-integrity.mjs`
  - `corepack pnpm spike:rive-web:e2e`
  - `corepack pnpm vs:web:e2e`
- **AC-6（契約與規格文件同步）：** `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`PHASE-B-SPEC-MAP.md`、`PHASE-B-2D-ART-PIPELINE-SPEC.md` 已依 ADR-004 P-03～P-05、P-09、P-10、§5 完成修訂。
- **AC-7（紅線零異動）：** `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/**`、`packages/contracts/**`、`apps/android-rive-spike/**`、`.claude/**`、`.gitignore`、`pnpm-lock.yaml`、`GEMINI.md` 皆為 `0` 異動；未安裝／變更依賴套件。
- **AC-8（交接與上鏈，PO／協調端核對項、非獨立 QA 範圍）：** `dev\delivery-summary.md` 完整撰寫並以 `gh pr comment <PR> --body-file` 全文貼上 PR；PR 內文含 `Closes #169` 與正確角色分工。

---

## 4. 非互動環境技術提醒

- 本任務由 Gemini 總指揮透過 `claude.exe -p --settings D:\temp_claude\claude-headless\settings-fix.json` 呼叫。
- **`settings-fix.json` 已放行 `Bash(node:*)` 與 `Bash(corepack pnpm:*)`，未放行裸 `rive` 指令**：請一律透過 `node scripts/...` 或 `corepack pnpm rive:...` 呼叫 Rive CLI，不要在 Bash 直接執行裸 `rive`。
- 建分支請使用 `git switch -c feat/issue-169-rive-databind-migrate-2a`（`git checkout` 在 `settings-fix.json` 中被拒）。
- 不得並行執行重負載測試（請依序執行 `typecheck` → `test` → `spike:rive-web:e2e` → `vs:web:e2e`）。
