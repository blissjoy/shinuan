# 獨立 QA 報告 R2 — SHINUAN-RIVE-DATABIND-MIGRATE-2A

- Issue：`#169`
- PR：`#178`
- Base SHA：`72b08f81108d0f433ece41eb785907eeaf3eae8b`
- 受測 Head SHA：`960e97670aaa459f5767c9796d47030f5c568e01`
- 前置 Code Review：Codex CLI R3 `APPROVED`，Blocking 0 / Non-blocking 0
- 角色：`Dev=Claude Code (sonnet) / Reviewer=Codex CLI / QA=GitHub Copilot Free / Merge 授權=PO`
- QA 結論：`PASS`
- Blocking：`0`

## 1. QA 獨立性、依據與隔離

- 本輪未修改任何正式程式碼、規格、lockfile 或 PR Head。
- 已核對 [AGENTS.md](D:\Joy codes\shinuan\AGENTS.md) 與 Master PRD 標題 `Master PRD v2.1.31`。
- 已核對 `task-package.md`、`po-decisions.md` D1、ADR-004 與 Phase B Rive 契約。
- 未讀取 `dev\`；所有 `dev\delivery-summary.md` 相關項目均視為「PO／協調端核對項、非獨立 QA 範圍」。
- 未以任何方式存取、列出或掃描 `docs/PO-step-by-step/`。
- 第一部分驗收位置：`沙盒外（第一部分）`
- 第二部分驗收位置：`沙盒內`
- QA worktree：`D:\Temp\shinuan-qa-pr178`（detached，Head 鎖定）
- QA 報告與探針：`D:\Temp\shinuan-qa-pr178-report\`

## 2. 沙盒切換實測紀錄

| 部分 | 執行位置 | 第 0 步結果 | 狀態 |
| --- | --- | --- | --- |
| R2-A | 沙盒外（第一部分） | 終端工具 `functions.powershell`；參數 `command`, `description`, `shellId?`, `mode?`, `detach?`, `initial_wait?`；`echo $env:LOCALAPPDATA` 輸出 `C:\Users\Joy\AppData\Local`，不含 `Packages\sandbox.`，符合第一部分門檻；`PART-A-DONE.txt` 最終寫成 `QA-RESULT: DONE`。 | VERIFIED |
| R2-B | 沙盒內 | 同一工具及參數列；`LOCALAPPDATA=C:\Users\Joy\AppData\Local\Packages\sandbox.{d41d1c8e-4f6f-476e-ae7b-567383982d2d}\AC`，包含 `Packages\sandbox.`；確認 Part A 完成標記內容為 `QA-RESULT: DONE`。 | VERIFIED |

## 3. 第一部分完整回歸結果

Part A 原始紀錄：`D:\Temp\shinuan-qa-pr178-report\partA-log.md`

| 指令 | 實測摘要 |
| --- | --- |
| `git worktree add --detach D:\Temp\shinuan-qa-pr178 960e97670aaa459f5767c9796d47030f5c568e01` | 退出碼 0；detached worktree 建立成功。 |
| `corepack pnpm install --frozen-lockfile` | 退出碼 0；15 workspace、486 packages；無 dependency resolution 變更。 |
| `git diff --quiet HEAD -- pnpm-lock.yaml; $LASTEXITCODE` | `0`；`pnpm-lock.yaml` 無異動。 |
| `corepack pnpm rive:verify` | 退出碼 0；0 errors / 0 warnings；`TransitionViewModelCondition=216`、`BlendState1DViewModel=4`、`CatMainVM=12`；bind paths 220、referenced assets 17；manifest SHA/size 一致。 |
| `corepack pnpm rive:build` | 退出碼 0；發佈 877876 bytes；0 errors / 0 warnings；17 sidecars 與 manifest 一致。 |
| `corepack pnpm typecheck` | 退出碼 0；15 個 TypeScript 專案無錯誤。 |
| `corepack pnpm test` | 退出碼 0；92 files / 2350 tests、第二階段 2 files / 5 tests 全過。 |
| `node scripts/check-shinuan-integrity.mjs` | 退出碼 0；`gitignore`、`game-core-purity`、`game-core-runtime-deps`、`master-prd`、`riv-manifest-sha256` 全 PASS。 |
| `corepack pnpm spike:rive-web:e2e` | 退出碼 0；Playwright 17/17 passed；precompose warnings 0。 |
| `corepack pnpm vs:web:e2e` | 退出碼 0；Playwright 9/9 passed。 |
| `git diff --check 72b08f81108d0f433ece41eb785907eeaf3eae8b..960e97670aaa459f5767c9796d47030f5c568e01` | 退出碼 0；無 whitespace error。 |
| `git status --short` | 無輸出；worktree 乾淨。 |

## 4. 第二部分自主差異審閱

### 4.1 增量差異

已審閱：

`git -C D:\Temp\shinuan-qa-pr178 diff ba6036386df9b39ce934639e68188febc86fad15..960e97670aaa459f5767c9796d47030f5c568e01`

增量僅涉及：

- `apps/web-vertical-slice/src/compositing/asset-urls.ts`：移除 EOF 空白。
- `scripts/rive-build.mjs`：換行格式整理，`--ignore-space-at-eol --ignore-all-space` 檢視未發現額外功能語義。
- `tests/unit/cat-rive-core.test.ts`：移除未使用的 `INPUT_TYPE` 常數。

增量修正未改動 manifest、17 槽、VM 契約或執行數值。

### 4.2 整體 PR 差異

已審閱 Base 到 Head 的 46 個異動檔；全部落於 `po-decisions.md` D1 白名單：

- `assets/rive/`
- `scripts/`
- `packages/cat-compositor/src/`
- `packages/cat-rive-bridge/src/`
- `packages/cat-rive-web/`
- `apps/rive-web-spike/`
- `apps/web-vertical-slice/`
- 指定的 3 份 `docs/specs/`
- `tests/`
- `package.json`（僅 scripts，未變更 dependencies/devDependencies）

## 5. 獨立 Node 探針

### 5.1 Manifest / SHA-256 fail-closed

檔案：`D:\Temp\shinuan-qa-pr178-report\probe-manifest-fail-closed.mjs`

執行：

`node D:\Temp\shinuan-qa-pr178-report\probe-manifest-fail-closed.mjs`

結果：

- 退出碼 0。
- 直接載入受測 `packages/cat-rive-web/src/manifest.ts` 的 `parseRivManifest`、`sha256Hex`、`verifyRivAgainstManifest` 實作。
- 驗證 `.riv` 與帶版本檔名 `.riv` 均為 877876 bytes。
- 兩檔 SHA-256 均為 `de14d503cbc08647b31717349a6b9c8a0b98c4112ec4135ef3b591c5f8c1624c`。
- 9 項破壞測試均被拒絕：缺 manifest、size 不符、同 size 1-byte 竄改、slot assetId、slot uniqueName、VM property 缺少、uppercase SHA、version 不一致、缺少 `crypto.subtle`。

### 5.2 RML / 17 槽契約交叉驗證

檔案：`D:\Temp\shinuan-qa-pr178-report\probe-rml-slot-contract.mjs`

執行：

`node D:\Temp\shinuan-qa-pr178-report\probe-rml-slot-contract.mjs`

結果：

- 退出碼 0。
- RML referenced `ImageAsset` = 17。
- 12 個 `CatMainVM` 屬性名稱／型別與 manifest 一致。
- `TransitionViewModelCondition=216`、`BlendState1DViewModel=4`。
- 七種舊 State Machine Input / Condition / BlendState1DInput 型別皆為 0。
- 17 個 sidecars 名稱、assetId、非空大小與 manifest 完全一致。
- Part A 實際 Rive publish evidence 為 0 errors / 0 warnings、27 個 ImageAsset（17 referenced + 10 embedded）。
- 缺槽與 assetId 漂移破壞測試均 fail-closed。

### 5.3 探針迭代與 sandbox 限制

- 探針第一次執行遇到探針自身的 Node 24 TypeScript 模組載入與 Windows ESM URL 格式問題；已只修正暫存探針後重跑。
- 第二部分不得繞過 sandbox；Rive CLI 嘗試更新 `C:\Users\Joy\.rive\versions\1.12.0\rive.exe.new` 時被 sandbox 以 `Access is denied` 拒絕。未重試或改用繞過方式。
- 因 Part A 已在 sandbox 外完成實際 `rive:verify`、`rive:build`、Playwright E2E，Part B 探針改以實體 RML、manifest、sidecar 與 Part A `build-evidence.json` 進行獨立交叉核對。

## 6. AC 判定

| AC | 判定 | 證據 |
| --- | --- | --- |
| AC-1 擴充版 Probe | PASS | Part A `rive:verify` / `spike:rive-web:e2e` 17/17；探針資產契約成立，Android S21 依 D1 明列不在本單。 |
| AC-2 Data Binding 全量遷移 | PASS | `216` ViewModel conditions、`4` BlendState1DViewModel、12 VM properties；舊 Input/Condition 型別 0；verify/build 0 errors / 0 warnings。 |
| AC-3 17 槽與一致性 | PASS | RML、manifest、Part A publish evidence、17 sidecars 四方一致，assetId 1..17、uniqueName 全相符。 |
| AC-4 manifest / SHA-256 fail-closed | PASS | 實體檔案雜湊一致；9 項獨立破壞測試均拒絕；Web 載入路徑與 E2E/單元測試通過。 |
| AC-5 套件與 Web 應用層 | PASS | `typecheck`、`test`、`spike:rive-web:e2e` 17/17、`vs:web:e2e` 9/9 全部退出碼 0。 |
| AC-6 紅線與 D1 白名單 | PASS | 46 檔全在白名單；0 觸及禁區／禁止路徑；integrity `ALL PASS`。 |
| AC-7 契約與文件同步 | PASS | 3 份指定 docs 已同步 ViewModel、17 槽、manifest / fail-closed 契約；實際常數、RML、manifest、文件逐項一致。 |
| AC-8 乾淨與可追溯 | PASS（清理例外已記錄） | Head 鎖定；測試後 worktree status 空；lockfile 無異動；`git diff --check` 0。cleanup sandbox 中失敗依派工不改判。 |

## 7. 紅線與白名單核對

Part A 已執行：

`gh pr view 178 --repo blissjoy/shinuan --json files,changedFiles,headRefOid,baseRefOid`

與：

`git diff --name-only 72b08f81108d0f433ece41eb785907eeaf3eae8b..960e97670aaa459f5767c9796d47030f5c568e01`

- Head：`960e97670aaa459f5767c9796d47030f5c568e01`
- Base：`72b08f81108d0f433ece41eb785907eeaf3eae8b`
- 46 changed files；兩份清單一致。
- 0 筆涉及 `docs/PO-step-by-step/`。
- 0 筆涉及 `docs/PRD/`、`packages/game-core/**`、`packages/contracts/**`、`apps/android-rive-spike/**`、`.claude/**`、`.gitignore`、`pnpm-lock.yaml`、`GEMINI.md`。
- `node scripts/check-shinuan-integrity.mjs` 再次退出碼 0；`.gitignore` 保護檢核有效。

## 8. 清理結果

已執行派工指定指令：

`git -C "D:\Joy codes\shinuan" worktree remove --force D:\Temp\shinuan-qa-pr178`

退出碼：255

輸出摘要：

- `error: failed to delete 'D:/Temp/shinuan-qa-pr178': Invalid argument`
- `error: failed to delete '.git/worktrees/shinuan-qa-pr178': Invalid argument`

依派工單規則，sandbox 內清理失敗如實記錄，由總指揮於 sandbox 外清理；此項不改變產品 QA 判定。

## 9. 最終判定

所有受測驗收條件均由獨立 worktree 實測或自主探針證實，無 Blocking 缺陷。Part B 的 sandbox 限制只影響 Rive CLI 的重複啟動與 worktree 清理，Part A 已保有同一 Head 的實際 Rive / E2E 證據，且本部分已另行完成獨立 fail-closed 與契約交叉驗證。

QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R2
QA-HEAD: 960e97670aaa459f5767c9796d47030f5c568e01
QA-RESULT: PASS
QA-BLOCKING: 0
