# SHINUAN-TEST-288｜派工包（GitHub Issue #288）

- **任務 ID：** `SHINUAN-TEST-288`
- **GitHub Issue：** `#288`（`test(art): 補齊 compositing.test.ts 資產目錄清單並補強 pattern-coverage 測試時限（Follow-up of #259）`）
- **來源：** `#259`（`ART-02`）獨立 QA 補測 Part A-補，依 `SHINUAN-ART-02\po-decisions.md` `D06`（2026-12-18 20:49）移交追蹤
- **母單：** `#257`（`SHINUAN-ART-UPGRADE-01`）
- **基準 SHA（`origin/master`）：** `b570e0bbde91ca4b62c7520673d1900350a2ca98`
- **Master PRD 版本核對：** `Master PRD v2.1.33`（僅讀前 3 行核對，不得整份讀入）
- **任務分支：** `test/issue-288-compositing-asset-dirs-timeout`
- **建議獨立 Worktree：** `D:\Temp\shinuan-288`（自 `origin/master` `b570e0bbde91ca4b62c7520673d1900350a2ca98` 切出）

> **⚠️ 授權與工作區前置條件（必讀）：**
> 1. 開始任何寫入前，必須先確認 `po-decisions.md` 已記錄 PO 對 `D01`（R2 授權）與 `D02`（角色分工）之書面裁定；未載明核准前不得修改任何檔案或建立 worktree／分支。
> 2. 主工作區 `D:\Joy codes\shinuan` 目前位於 `exp/3d-filament-overlay-poc` 且含未提交實驗變更，且本機 `master`（`21e6b551889e4dc94c703cb99893d3a31a41439b`）落後於 `origin/master`（`b570e0bbde91ca4b62c7520673d1900350a2ca98`）。**嚴禁**在主工作區切分支、`git checkout`、`git stash` 或更動任何檔案；所有操作必須在獨立 `git worktree` 內完成：
>    ```powershell
>    git -C "D:\Joy codes\shinuan" worktree add -b test/issue-288-compositing-asset-dirs-timeout "D:\Temp\shinuan-288" b570e0bbde91ca4b62c7520673d1900350a2ca98
>    ```

---

## 1. 問題摘要與目標

於 `#259`（`ART-02`）現行 `origin/master`（`b570e0bbde91ca4b62c7520673d1900350a2ca98`）獨立 QA 補測發現 2 項純測試檔缺漏（**不影響正式執行期**）：

1. **`apps/web-vertical-slice/test/compositing.test.ts:28` 漏列資產目錄（14/15 失敗）：**
   - 正式執行期 `apps/web-vertical-slice/src/compositing/asset-urls.ts:26` 已透過 `mergePartUrls(exoticUrls, sharedUrls, poseUrls, limbUrls, patternUrls)` 載入 5 個目錄，但 `compositing.test.ts:28` 的 `ASSET_DIRS` 仍只有 `['exotic_flat_face', 'shared_variants']`。
   - 導致測試 `vs-core-001#kitten-1`（`tortoiseshell`）在執行期多出 `pattern_mask_missing` 警告，與 `packages/adoption-flow/fixtures/fixture-core.v1.json` 的預期 `kittenWarnings` 不一致（`1 failed | 14 passed (15)`）。
2. **`tests/unit/cat-compositor-pattern-coverage.test.ts` 重負載測試時限不足：**
   - 單獨執行（`--no-cache --maxWorkers=1 --no-file-parallelism`）為 `8 passed (8)`，耗時 `58.36s`；於全量並行測試時觸發 `hook timeout`（`8 skipped`，因 `vitest.config.ts` 未設 `hookTimeout`，沿用預設 `10_000` ms，且 `beforeAll` 與多個重負載 `it` 未明定時限）。
   - 依團隊 `PIT-023` 慣例補強時限（`HEAVY_TIMEOUT = 120_000`）。

---

## 2. 授權修改範圍與明確排除

### 2.1 僅授權修改檔案（共 2 檔）
1. `apps/web-vertical-slice/test/compositing.test.ts`
2. `tests/unit/cat-compositor-pattern-coverage.test.ts`

### 2.2 明確非範圍（嚴禁修改）
- `apps/web-vertical-slice/src/compositing/asset-urls.ts`（唯讀參照）
- `packages/adoption-flow/fixtures/fixture-core.v1.json`（mock data 唯讀）
- `packages/game-core/**`、`packages/cat-compositor/**`、`packages/adoption-flow/**`
- `vitest.config.ts`、`package.json`、`pnpm-lock.yaml`（不調整全域 `testTimeout`/`hookTimeout`、不安裝依賴）
- 其他檔案中的 `ASSET_DIRS`（如 `live-vs-fixture.test.ts`、`parent-appearance.test.ts`、`cat-compositor-warning-predictor.test.ts`、`generate.ts`）— 本單不擴張範圍
- `assets/**`、`docs/PRD/**`、`docs/specs/**`、`docs/PO-step-by-step/**`、`GEMINI.md`

---

## 3. 具體變更要求

### 變更 A：`apps/web-vertical-slice/test/compositing.test.ts`
1. 將 `L28` 的 `ASSET_DIRS` 補齊為：
   ```ts
   ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks']
   ```
   （與 `apps/web-vertical-slice/src/compositing/asset-urls.ts:19-26` 之 5 個目錄一致）。
2. 同步更新 `L27` 上方註解（原寫「兩個目錄」）與 `L32` 錯誤訊息（「兩目錄資產同名」可改為「跨目錄資產同名」，若無必要則保持最小異動）。
3. **不**修改任何斷言邏輯、`expect(withWarnings).toBe(0)` 或 mock data 比對條件。
4. 留意 `L49` `beforeAll` 已有 `120_000`、`L143` `it` 已有 `300_000`。因 `FILES` 由 2 目錄增至 5 目錄，請在實測中確認 `L61`（`asset-fetch`）、`L80`（`asset-decode`）、`L99`（`asset-pool`）等重複呼叫 `loadAssetPool` 之測試案例在全量並行下是否接近或超過 20 秒；若實測顯示有逾時風險或實際逾時，可依 `PIT-023` 為對應重負載 `it` 補上 `120_000` ms（否則保持最小異動），並於 `delivery-summary.md` 記錄耗時。

### 變更 B：`tests/unit/cat-compositor-pattern-coverage.test.ts`
依 `PIT-023` 慣例於檔頂定義 `const HEAVY_TIMEOUT = 120_000;`，並確保載入步驟與每個重負載測試案例皆明定時限（**不**更動任何測試邏輯、斷言或預期值）：
1. `L13` `beforeAll(..., HEAVY_TIMEOUT)` — 原無時限（沿用預設 10s），**必補**。
2. `L21` `it.each(['chubby', 'short_legs'] as const)(..., ..., HEAVY_TIMEOUT)` — 每組執行約 20 次 `composeCatParts`，原無時限，**必補**（注意 Vitest `it.each` 第 3 參數為 timeout）。
3. `L50` `it('batch-09: ...', ..., HEAVY_TIMEOUT)` — 執行 30 次 `composeCatParts`，原無時限，**必補**。
4. `L73` `it('batch-11 to batch-14: ...', ..., HEAVY_TIMEOUT)` — 原為 `120_000`，統一引用 `HEAVY_TIMEOUT`。
5. `L99` `it('keeps opaque white ink ...', ..., HEAVY_TIMEOUT)` — 掃描 68 張 1024px PNG，原為 `60_000`，調升並統一為 `HEAVY_TIMEOUT`。
6. `L130` `it('rejects missing, corrupted ...', ..., HEAVY_TIMEOUT)` — 複製 5 目錄並多次 `spawnSync`，原為 `120_000`，統一引用 `HEAVY_TIMEOUT`。
7. `L196` `it('warns once ...')` — 僅執行 1 次 `composeCatParts`，原無時限（可維持不改或依實測決定；若不改須確認全量並行下穩定通過）。
8. `L206` `it('all 32 master calico pairs ...', ..., HEAVY_TIMEOUT)` — 掃描 32 組 1024px PNG，原為 `60000`，調升並統一為 `HEAVY_TIMEOUT`。

---

## 4. 驗收條件（Acceptance Criteria）

### 4.1 程式碼與測試 AC（獨立 QA 必驗範圍）
- **AC-1（異動範圍純淨）：** PR 僅包含 `apps/web-vertical-slice/test/compositing.test.ts` 與 `tests/unit/cat-compositor-pattern-coverage.test.ts` 共 2 檔，0 筆涉及 `docs/PO-step-by-step/`、`docs/PRD/`、`packages/`、`assets/`、`vitest.config.ts`、`pnpm-lock.yaml` 或任何非授權檔案（以 `gh pr view <PR> --json files,changedFiles` 或 `git diff --name-only <base>..<head>` 核對，並附 `node scripts/check-shinuan-integrity.mjs` 退出碼 `0`）。
- **AC-2（`compositing.test.ts` 資產目錄與 15/15 PASS）：** `ASSET_DIRS` 包含 `exotic_flat_face`、`shared_variants`、`poses`、`limb_masks`、`pattern_masks` 共 5 個目錄（與 `apps/web-vertical-slice/src/compositing/asset-urls.ts` 一致），未放寬任何斷言或警告比對；單獨執行 `corepack pnpm exec vitest run apps/web-vertical-slice/test/compositing.test.ts --no-cache` 為 **`15 passed (15)`**、退出碼 `0`。
- **AC-3（`cat-compositor-pattern-coverage.test.ts` 時限與 8/8 PASS）：** 檔內使用 `HEAVY_TIMEOUT = 120_000`（或等價 `120_000` 常數），`beforeAll` 與所有重負載 `it`／`it.each`（L13、L21、L50、L73、L99、L130、L206）皆已明定 `120_000` ms 時限，未更動任何斷言或測試覆蓋率；單獨執行 `corepack pnpm exec vitest run tests/unit/cat-compositor-pattern-coverage.test.ts --no-cache --maxWorkers=1 --no-file-parallelism` 為 **`8 passed (8)`**、退出碼 `0`。
- **AC-4（型別與守門通過）：** `corepack pnpm typecheck` 退出碼 `0`；`node scripts/check-shinuan-integrity.mjs` 退出碼 `0`；`git diff --check <base>..<head>` 無空白錯誤、退出碼 `0`。
- **AC-5（全量測試通過）：** 於無其他重負載程序並行下執行 `corepack pnpm test` 全綠退出碼 `0`（含上述 2 檔均無逾時或 `skipped`）。若出現 `PIT-021`（僅 `tests/integration/cat-compositor-perf.test.ts` `TC-B1-04` 超標），須單獨重跑該檔 2 次並如實記錄，不得修改門檻。

### 4.2 交接與上鏈 AC（**PO／協調端核對項、非獨立 QA 範圍**）
- **AC-6：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\delivery-summary.md` 已產出並全文張貼為 PR 留言（含 `SIGN v3` 署名行、Base/Head SHA、D 對照表、`## 待 PO 裁定`、實測指令與耗時摘要、開發自測不等於獨立 QA 聲明）；PR 內文含 `Closes #288`、角色分工、`## QA 注意事項（相關踩雷）` 與 `## 待 PO 裁定`，並附通過 `check-dispatch-consistency.mjs` 的外部 Code Review 派工單。

---

## 5. 指定驗證指令（於 worktree 根目錄依序執行，勿並行）

> 若獨立 worktree 尚未連結 `node_modules`，請先確認 `D:\Temp\shinuan-288\node_modules` 狀態（不可修改 `pnpm-lock.yaml` 或 `package.json`；若需安裝既有鎖定依賴須回報確認）。

```powershell
corepack pnpm exec vitest run apps/web-vertical-slice/test/compositing.test.ts --no-cache
corepack pnpm exec vitest run tests/unit/cat-compositor-pattern-coverage.test.ts --no-cache --maxWorkers=1 --no-file-parallelism
corepack pnpm typecheck
corepack pnpm test
node scripts/check-shinuan-integrity.mjs
git diff --check b570e0bbde91ca4b62c7520673d1900350a2ca98..HEAD
```

---

## 6. 交付物路徑

- 開發交付摘要：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\delivery-summary.md`
- 阻擋提問（如有）：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\blocked-questions.md`
- 進度紀錄（無人模式用）：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\PROGRESS.md`
- 完成訊號檔：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-288\dev\DEV-DONE.txt`
