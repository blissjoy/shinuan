# SHINUAN-TEST-289｜派工包（GitHub Issue #289）

- **任務 ID：** `SHINUAN-TEST-289`
- **GitHub Issue：** `#289`（`fix(test): 修復 master 基準既有測試失敗（source-guard、cat-rive-bridge）並補強 art-lifecycle 測試時限`）
- **來源：** `#259`（`ART-02`）與 `#288`（`SHINUAN-TEST-288` / PR `#290`）依 PO `D05a`、`D06` 裁定追蹤之 `origin/master` 基準既有測試問題
- **基準 SHA（`origin/master`）：** `2677a8bf1a094def72df1d9bafa6f90b5dba792b`
- **Master PRD 版本核對：** `Master PRD v2.1.33`（僅讀前 3 行核對，不得整份讀入；不修改 PRD，核心遊戲數值零更動）
- **任務分支：** `fix/issue-289-baseline-test-fixes`
- **建議獨立 Worktree：** `D:\Temp\shinuan-289`（自 `origin/master` `2677a8bf1a094def72df1d9bafa6f90b5dba792b` 切出）

> **⚠️ 授權與工作區前置條件（必讀）：**
> 1. 開始任何寫入前，必須先確認 `po-decisions.md` 已記錄 PO 對 `D01`～`D07` 之書面裁定；未載明核准前不得修改任何檔案或建立 worktree／分支。
> 2. 主工作區 `D:\Joy codes\shinuan` 目前位於 `exp/3d-filament-overlay-poc` 且含未提交實驗變更。**嚴禁**在主工作區切分支、`git checkout`、`git stash` 或更動任何檔案；所有操作必須在獨立 `git worktree` 內完成：
>    ```powershell
>    git -C "D:\Joy codes\shinuan" worktree add -b fix/issue-289-baseline-test-fixes "D:\Temp\shinuan-289" 2677a8bf1a094def72df1d9bafa6f90b5dba792b
>    ```
> 3. 獨立 worktree 安裝相依套件時，須以 `corepack pnpm --dir "D:\Temp\shinuan-289" install --frozen-lockfile --offline --ignore-scripts` 建立實體 `node_modules` 目錄（**不得**使用 `mklink /J` 將 `node_modules` 指向主工作區，否則 `scripts/art-registry/fs-safe.mjs` 之 `assertRootSafe` 逐段 `lstat` 會拒絕上層 junction）。

---

## 1. 問題摘要與目標

修復 `origin/master`（`2677a8bf1a094def72df1d9bafa6f90b5dba792b`）於全量測試與單測中已確認的 5 項問題（均非單一 PR 引入，目標使 `corepack pnpm test`、`corepack pnpm typecheck`、Web Vertical Slice 建置與 `node scripts/check-shinuan-integrity.mjs` 恢復全綠）：

1. **`apps/web-vertical-slice/test/source-guard.test.ts`（U-9）失敗：**
   - `apps/web-vertical-slice/src/styles/app.css` 新增 `.home-room` 樣式時遺留 3 處寫死值：`L1558`（`540px`、`112px`）、`L1598`（`4.25em`）、`L1621`（`rgb(77 45 25 / 24%)`）。
   - 須抽為 UI token 並以 `var(--...)` 引用，不得放寬 `source-guard.test.ts` 正則。
2. **`tests/unit/cat-rive-bridge.test.ts`（AC-1）失敗：**
   - `packages/cat-rive-bridge/src/index.ts:14` 新增 `export * from './touch'`，但 `cat-rive-bridge.test.ts:397-406` 的 `exported`、`allowedImports` 與掃描檔案陣列未同步納入 `touch`。
   - `packages/cat-rive-bridge/src/touch.ts`（21 行）經查核為零外部匯入、零 Node／DOM API 之純 TypeScript 幾何與常數模組；應同步測試白名單與掃描陣列。
3. **`tests/unit/art-registry-migrate.test.ts` 並行競態導致 `cat-rive-bridge.test.ts` 失敗：**
   - `art-registry-migrate.test.ts:76` 於 Repo 根目錄建立 `.art-registry-migrate-XXXXXX` 暫存目錄，於全量並行測試期間造成 `cat-rive-bridge.test.ts:1202` `repoTopSnapshot()` 前後目錄快照不一致。
   - 改在 `node_modules/.cache/` 下建立暫存目錄，兼顧避開 `C:\Users\...` 保護區（保留 commit `aa03958` 目的）、不修改 `.gitignore`（避開 GOV-003 R3-B）與不污染 Repo 根目錄。
4. **`tests/unit/art-lifecycle-release-gate.test.ts`（DEV-4）全量並行逾時：**
   - `L455-468` `DEV-4` 第一個 `it` 時限僅 `60_000` ms，全量並行曾實測逾時（`69,939ms`）；依 `PIT-023` 引入 `HEAVY_TIMEOUT = 120_000` 套用於該案例。
5. **`tests/unit/cat-compositor-shared-variants.test.ts` 重負載測試全量並行逾時：**
   - 全量並行（PR `#290` QA Part A）曾出現 1 項 timeout；除 `L28-31` `beforeAll` 已有 `120_000` 外，`L105-112` `it.each(VARIANT_CASES)`、`L194-201` 與 `L213-219` 皆執行多次真實資產池 `composeCatParts` 迴圈卻未設時限；依 `PIT-023` 統一引入 `HEAVY_TIMEOUT = 120_000`。

---

## 2. 授權修改範圍與明確排除

### 2.1 僅授權修改檔案（白名單）
1. `apps/web-vertical-slice/src/view-model/ui-tokens.ts`
2. `apps/web-vertical-slice/src/styles/app.css`
3. `tests/unit/cat-rive-bridge.test.ts`
4. `tests/unit/art-registry-migrate.test.ts`
5. `tests/unit/art-lifecycle-release-gate.test.ts`
6. `tests/unit/cat-compositor-shared-variants.test.ts`
7. **條件授權（依 `po-decisions.md` `D02` 裁定）：** `content/ui/ui-tokens.v1.json` — **僅於 `po-decisions.md` `D02` 核准選項 A（以 `ui-tokens.v1.json` 維持 U-9 唯一數值正本）時允許修改**；若 PO 核准選項 B（不動共用 JSON），則**嚴禁**修改 `content/ui/ui-tokens.v1.json`。

### 2.2 明確非範圍（嚴禁修改）
- `apps/web-vertical-slice/test/source-guard.test.ts`（嚴禁放寬 U-9 正則或豁免清單）
- `tests/unit/ui-tokens-contrast.test.ts`（嚴禁放寬 `#RRGGBB` 或 WCAG 4.5:1 檢查）
- `apps/web-vertical-slice/src/main.tsx`（已於 `L38` 呼叫 `buildTokenStylesheet()` 注入 `<style id="ui-tokens">`，為唯一注入點，不需改動）
- `packages/cat-rive-bridge/**`、`packages/cat-compositor/**`、`packages/game-core/**`、`scripts/**`
- `apps/android-vertical-slice/**`、`assets/**`、`vitest.config.ts`、`package.json`、`pnpm-lock.yaml`
- `.gitignore`（GOV-003 R3-B，嚴禁修改）
- `docs/PRD/**`、`docs/specs/**`、`docs/PO-step-by-step/**`、`GEMINI.md`

---

## 3. 具體變更要求

### 變更 1：`source-guard`（U-9 token 抽離）
- **現況核對（`2677a8b`）：**
  - `apps/web-vertical-slice/src/main.tsx:36-39` 透過 `buildTokenStylesheet()`（來自 `apps/web-vertical-slice/src/view-model/ui-tokens.ts:104`）注入所有 `:root` CSS 變數，全 App 無其他 CSS 變數注入點。
  - `apps/web-vertical-slice/src/styles/app.css` 違規處：
    - `L1558`（`.home-room`）：`min-height: clamp(540px, calc(100svh - 112px), var(--layout-viewport-height));`
    - `L1598`（`.home-room .nav-row .btn`）：`min-width: 4.25em;`
    - `L1621`（`.home-interaction::before`）：`background: radial-gradient(ellipse, rgb(77 45 25 / 24%), transparent 70%);`
  - 注意 `ui-tokens.ts:83` 對 `dimensions` 一律加上 `px` 後綴（`view-model.test.ts:289` 亦逐項斷言 `${UI_TOKENS.dimensions[k]}px`），且 `tests/unit/ui-tokens-contrast.test.ts:106` 嚴格要求 `ui-tokens.v1.json` 的 `colors` 必須全部為 `#RRGGBB`（不得放入 `rgb(77 45 25 / 24%)`）。
- **做法（依 `po-decisions.md` `D02` 核定選項執行）：**
  - **若 `D02` 採選項 A（推薦，含 `content/ui/ui-tokens.v1.json`）：**
    1. 於 `content/ui/ui-tokens.v1.json` 的 `dimensions` 加入 `540` 與 `112`（例如 `layout.home.minHeight`、`layout.home.chromeOffset` 並補 `dimensionNotes`）；`4.25em` 與 `rgb(77 45 25 / 24%)` 放入非 `colors`／非 `dimensions` 的專屬欄位（例如 `emDimensions` 或 `effects`／`gradients`，避免觸動 `ui-tokens-contrast.test.ts` 的 `colors` `#RRGGBB` 檢查與 `view-model.test.ts` 的 `dimensions` `px` 檢查）。
    2. 於 `apps/web-vertical-slice/src/view-model/ui-tokens.ts` 擴充 `UiTokens` 介面、`knownTokenNames` 與 `buildCssVariables` 輸出對應 CSS 自訂屬性（維持 `cssVarName` 無衝突檢查），不影響既有 `buildTokenStylesheet` 與 `pairClass` 行為。
    3. 於 `apps/web-vertical-slice/src/styles/app.css` `L1558`、`L1598`、`L1621` 改用 `var(--...)` 引用；不改動任何實際渲染數值、百分比、版面與視覺效果。
  - **若 `D02` 採選項 B（不動 `content/ui/ui-tokens.v1.json`）：**
    - 僅於 `apps/web-vertical-slice/src/view-model/ui-tokens.ts`（`source-guard.test.ts:33` 唯一豁免之 `TOKEN_INJECTOR`）的 `buildCssVariables()` 注入上述 4 個 CSS 自訂屬性（經 `set(...)` 檢查無名稱衝突），並於 `app.css` `L1558`、`L1598`、`L1621` 改以 `var(--...)` 引用。

### 變更 2：`cat-rive-bridge` AC-1（`tests/unit/cat-rive-bridge.test.ts`）
- 核對 `packages/cat-rive-bridge/src/index.ts:10-14` 與 `packages/cat-rive-bridge/src/touch.ts:1-21`：
  - `index.ts:14` 匯出 `export * from './touch';`；`touch.ts` 為純 TypeScript（無任何 `import`、`node:`、`process`、`window`、`document`、`require`）。
- 修改 `tests/unit/cat-rive-bridge.test.ts`：
  - `L397`：`exported.sort()` 預期陣列補入 `'./touch'`（排序後為 `['./constants', './iron-laws', './rive-pack', './state-machine', './touch']`）。
  - `L398–405`：`allowedImports` 補入 `'./touch'`。
  - `L406`：掃描檔案陣列補入 `'touch.ts'`，使純核心禁用 API 掃描一併涵蓋 `touch.ts`。

### 變更 3：`art-registry-migrate` 並行暫存目錄競態（`tests/unit/art-registry-migrate.test.ts`）
- `L4` 已匯入 `mkdirSync`。
- 將 `L76`：
  ```ts
  work = mkdtempSync(join(resolve(__dirname, '..', '..'), '.art-registry-migrate-'));
  ```
  改為在 Repo 的 `node_modules/.cache/` 下建立暫存目錄：
  ```ts
  const cacheDir = resolve(__dirname, '..', '..', 'node_modules', '.cache');
  mkdirSync(cacheDir, { recursive: true });
  work = mkdtempSync(join(cacheDir, 'art-registry-migrate-'));
  ```
- `L83–85` `afterAll` 維持 `rmSync(work, { recursive: true, force: true });` 刪除該暫存目錄（保留 `node_modules/.cache/` 本身即可，不影響其他工具）。
- **禁止做法：** 不得退回 `tmpdir()`（會因落入 `C:\Users\...` 違反 `assertRootSafe` 保護區規則）、不得修改 `.gitignore`、不得放寬 `cat-rive-bridge.test.ts` 的 `repoTopSnapshot()`。

### 變更 4：`art-lifecycle-release-gate` 時限（`tests/unit/art-lifecycle-release-gate.test.ts`）
- 依 `PIT-023` 慣例於檔頂定義：
  ```ts
  // PIT-023：重負載測試明定時限
  const HEAVY_TIMEOUT = 120_000;
  ```
- 將 `L455–468` `DEV-4` 第一個 `it`（原 `60_000`）改為 `HEAVY_TIMEOUT`（`120_000`）；`L470–479` 第二個 `it`（CLI `--mode staging` 錯誤檢查）維持不變，亦不改動任何斷言（包含 `checkedCount` `286` 等預期值）。

### 變更 5：`cat-compositor-shared-variants` 時限（`tests/unit/cat-compositor-shared-variants.test.ts`）
- 依 `PIT-023` 慣例於檔頂定義：
  ```ts
  // PIT-023：重負載測試明定時限
  const HEAVY_TIMEOUT = 120_000;
  ```
- 將以下 `beforeAll` 與所有重負載 `composeCatParts` 迴圈測試套用 `HEAVY_TIMEOUT`：
  1. `L28–31`：`beforeAll(..., HEAVY_TIMEOUT)`（原 `120_000`，統一改用常數 `HEAVY_TIMEOUT`）。
  2. `L105–112`：`it.each(VARIANT_CASES)('%s=%s ...', (field, variant, slot) => { ... }, HEAVY_TIMEOUT)`（共 15 組，每組執行 2 次真實 `mergedPool` `composeCatParts`；注意 Vitest `it.each` 第 3 參數為 timeout）。
  3. `L194–201`：`it('真實資產池：B 組頭＋各花色（standard_round／chubby_round）零警告', () => { ... }, HEAVY_TIMEOUT)`（3×6 = 18 次真實 `mergedPool` `composeCatParts` 迴圈）。
  4. `L213–219`：`it('完整池重點色無警告，僅加菲目錄時所有缺件花色皆警告', () => { ... }, HEAVY_TIMEOUT)`（1 次 `mergedPool` + 7 次 `exoticPool` `composeCatParts` 迴圈）。
- 其餘案例（如 `L125`、`L134`、`L147` 僅 2 次真實池合成，`L185`、`L207`、`L229`、`L237`、`L259` 僅使用合成池／單次合成）不涉及多輪迴圈，維持不變（若全量實測仍發現單筆接近 20 秒，須先停報或於 `## 待 PO 裁定` 說明，不得擅自修改白名單外檔案）。

---

## 4. 驗收條件（Acceptance Criteria）

### 4.1 程式碼與測試 AC（獨立 QA 必驗範圍）
- **AC-1（異動範圍純淨）：** PR 僅包含授權白名單內檔案（視 `po-decisions.md` `D02` 裁定含或不含 `content/ui/ui-tokens.v1.json`），0 筆涉及 `docs/PO-step-by-step/`、`docs/PRD/`、`.gitignore`、`packages/`、`scripts/`、`apps/web-vertical-slice/test/source-guard.test.ts`、`tests/unit/ui-tokens-contrast.test.ts`、`vitest.config.ts`、`pnpm-lock.yaml` 或任何非授權檔案（以 `gh pr view <PR> --json files,changedFiles` 或 `git diff --name-only <base>..<head>` 核對，並附 `node scripts/check-shinuan-integrity.mjs` 退出碼 `0`）。
- **AC-2（`source-guard` U-9 通過與數值等價）：** `app.css` `L1558`、`L1598`、`L1621` 不再含寫死長度／`rgb()`，改以 `var(--...)` 引用 `ui-tokens.ts` 產生之 CSS 變數；未放寬 `source-guard.test.ts`；`apps/web-vertical-slice/test/source-guard.test.ts`、`apps/web-vertical-slice/test/view-model.test.ts`、`tests/unit/ui-tokens-contrast.test.ts` 全部通過、退出碼 `0`。
- **AC-3（`cat-rive-bridge` AC-1 與 `repoTopSnapshot` 通過）：** `cat-rive-bridge.test.ts` 的 `exported`、`allowedImports` 與掃描陣列均納入 `touch`／`touch.ts`；`tests/unit/cat-rive-bridge.test.ts` 單獨執行全部通過、退出碼 `0`。
- **AC-4（`art-registry-migrate` 暫存路徑與清理）：** `art-registry-migrate.test.ts:76` 改在 `node_modules/.cache/` 下建立 `art-registry-migrate-*` 暫存目錄（先 `mkdirSync(cacheDir, { recursive: true })` 再 `mkdtempSync`）；單獨執行 `tests/unit/art-registry-migrate.test.ts` 全部通過、退出碼 `0`，且結束後確認 `node_modules/.cache/` 下無殘留 `art-registry-migrate-*` 目錄、Repo 根目錄無 `.art-registry-migrate-*` 目錄。
- **AC-5（`art-lifecycle-release-gate` 與 `cat-compositor-shared-variants` 時限補強）：** 兩檔皆定義 `HEAVY_TIMEOUT = 120_000` 並套用於上述指定重負載測試（含 `it.each` 第 3 參數），未放寬任何斷言；兩檔單獨執行（`--no-cache`）皆全部通過、退出碼 `0`。
- **AC-6（型別、Web 建置、守門與全量測試全綠）：** `corepack pnpm typecheck`、`corepack pnpm --filter @shinuan/web-vertical-slice exec vite build`、`node scripts/check-shinuan-integrity.mjs`、`git diff --check <base>..<head>` 與無其他重負載程序並行下之全量 `corepack pnpm test` 全部通過、退出碼 `0`（0 failed；依 `po-decisions.md` `D09` PO 2026-12-18 裁定，**允許既有 Windows 無 symlink 權限之 1 項 `skipped`：`tests/unit/art-verify-security.test.ts:376` `N-06`，不得新增其他 skipped**）。若全量測試僅出現 `PIT-021`（`tests/integration/cat-compositor-perf.test.ts` `TC-B1-04` 因 CPU 佔用超標），須單獨重跑該檔 2 次並如實記錄，不得修改門檻。

### 4.2 交接與上鏈 AC（**PO／協調端核對項、非獨立 QA 範圍**）
- **AC-7：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\delivery-summary.md` 已產出並全文張貼為 PR 留言（含 `SIGN v3` 署名行、Base/Head SHA、D 對照表、`## 待 PO 裁定`、實測指令與耗時摘要、開發自測不等於獨立 QA 聲明）；PR 內文含 `Closes #289`、角色分工、`## QA 注意事項（相關踩雷）` 與 `## 待 PO 裁定`，並附通過 `check-dispatch-consistency.mjs` 的外部 Code Review 派工單。

---

## 5. 指定驗證指令（於 worktree 根目錄依序執行，勿並行）

```powershell
corepack pnpm exec vitest run apps/web-vertical-slice/test/source-guard.test.ts apps/web-vertical-slice/test/view-model.test.ts tests/unit/ui-tokens-contrast.test.ts --no-cache
corepack pnpm exec vitest run tests/unit/cat-rive-bridge.test.ts --no-cache
corepack pnpm exec vitest run tests/unit/art-registry-migrate.test.ts --no-cache
Get-ChildItem -Force "node_modules\.cache" -Filter "art-registry-migrate-*" -ErrorAction SilentlyContinue
Get-ChildItem -Force . -Filter ".art-registry-migrate-*" -ErrorAction SilentlyContinue
corepack pnpm exec vitest run tests/unit/art-lifecycle-release-gate.test.ts --no-cache --maxWorkers=1 --no-file-parallelism
corepack pnpm exec vitest run tests/unit/cat-compositor-shared-variants.test.ts --no-cache --maxWorkers=1 --no-file-parallelism
corepack pnpm typecheck
corepack pnpm --filter @shinuan/web-vertical-slice exec vite build
corepack pnpm test
node scripts/check-shinuan-integrity.mjs
git diff --check 2677a8bf1a094def72df1d9bafa6f90b5dba792b..HEAD
```

---

## 6. 交付物路徑

- 開發交付摘要：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\delivery-summary.md`
- 阻擋提問（如有）：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\blocked-questions.md`
- 進度紀錄（無人模式用）：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\PROGRESS.md`
- 完成訊號檔：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\DEV-DONE.txt`
