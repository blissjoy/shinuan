# 獨立 QA 報告 R1 — SHINUAN-RIVE-DATABIND-MIGRATE-2A

- **Issue / PR：** `#169` / `#178`
- **PR：** https://github.com/blissjoy/shinuan/pull/178
- **Base SHA：** `72b08f81108d0f433ece41eb785907eeaf3eae8b`
- **受測 Head SHA：** `ba6036386df9b39ce934639e68188febc86fad15`
- **角色：** 獨立 QA（GitHub Copilot，兩部分 detached worktree 實測）
- **最終結果：** `FAIL`
- **Blocking：** 1
- **Non-blocking：** 1（另有 1 項不影響判定之清理失敗）
- **實際使用模型：** `UNAVAILABLE`
- **規格版本：** `Master PRD v2.1.31`（已核對）
- **前置 Review：** Codex CLI R2 `APPROVED`，Blocking 0 / Non-blocking 0；https://github.com/blissjoy/shinuan/pull/178#issuecomment-7515905432

## 1. 受測環境與隔離狀態

- OS：Windows
- 主 Repo：`D:\Joy codes\shinuan`
- 獨立 detached worktree：`D:\Temp\shinuan-qa-pr178`
- 第一部分實測紀錄：`D:\Temp\shinuan-qa-pr178-report\partA-log.md`
- pnpm：`9.15.9`
- Node：依專案契約 `>=22.12`
- Rive CLI：`1.12.0`
- 第一部分安裝：`corepack pnpm install --frozen-lockfile`，退出碼 0，486 packages reused、0 downloaded
- Head：第二部分再次確認為 `ba6036386df9b39ce934639e68188febc86fad15`
- 清理前 worktree `git status --short`：空白
- `pnpm-lock.yaml` 對 Head 的 diff：空白，退出碼 0
- 隔離狀態：`VERIFIED`（測試均以 detached worktree `D:\Temp\shinuan-qa-pr178` 執行）

## 2. 沙盒切換實測紀錄

### 2.1 第一部分（沙盒外）

- 終端工具名稱：`functions.powershell`
- 參數名稱（工具定義順序）：`command`, `description`, `shellId`, `mode`, `detach`, `initial_wait`
- 指令：`echo $env:LOCALAPPDATA`
- 退出碼：0
- 輸出：`C:\Users\Joy\AppData\Local`
- 結果：不含 `Packages\sandbox.`，符合第一部分由 PO 裁定之沙盒外執行前提
- 第一部分完成訊號：`PART-A-DONE.txt` 存在，含 `QA-RESULT: DONE`

### 2.2 第二部分（沙盒內）

- 終端工具名稱：`functions.powershell`
- 參數名稱（工具定義順序）：`command`, `description`, `shellId`, `mode`, `detach`, `initial_wait`
- 指令：`echo $env:LOCALAPPDATA`
- 退出碼：0
- 輸出：`C:\Users\Joy\AppData\Local\Packages\sandbox.{87591997-3824-4f53-81b4-9993ba5cd5a1}\AC`
- 結果：含 `Packages\sandbox.`，第 0 步通過
- 第一部分完成訊號內容：含 `QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R1-A`、`QA-HEAD: ba6036386df9b39ce934639e68188febc86fad15`、`QA-RESULT: DONE`

## 3. 指令實測總表

> 第一部分命令與輸出直接取自同一獨立 QA 產出的 `partA-log.md`；第二部分命令由本回合在沙盒內實際執行。

| # | 執行位置 | 指令 | 退出碼 | 耗時 | 關鍵結果 |
|---:|---|---|---:|---:|---|
| 1 | 沙盒外（第一部分） | `git worktree list` | 0 | `UNAVAILABLE` | 主 checkout 與既有 worktrees 清冊；QA target 尚未存在 |
| 2 | 沙盒外（第一部分） | `git worktree add --detach D:\Temp\shinuan-qa-pr178 ba6036386df9b39ce934639e68188febc86fad15` | 0 | `UNAVAILABLE` | detached worktree 建立 |
| 3 | 沙盒外（第一部分） | `git rev-parse HEAD` | 0 | `UNAVAILABLE` | `ba6036386df9b39ce934639e68188febc86fad15` |
| 4 | 沙盒外（第一部分） | `git status --short` | 0 | `UNAVAILABLE` | 空白 |
| 5 | 沙盒外（第一部分） | `corepack pnpm --version` | 0 | `UNAVAILABLE` | `9.15.9` |
| 6 | 沙盒外（第一部分） | `corepack pnpm install --frozen-lockfile` | 0 | 12.3s | 486 reused、0 downloaded；lockfile up to date |
| 7 | 沙盒外（第一部分） | `git diff --quiet HEAD -- pnpm-lock.yaml` | 0 | `UNAVAILABLE` | lockfile 無異動 |
| 8 | 沙盒外（第一部分） | `corepack pnpm rive:verify` | 0 | 1.075s | 0 errors / 0 warnings；216 VM conditions、4 blends、12 properties、220 resolved bindings、17 assets |
| 9 | 沙盒外（第一部分） | `corepack pnpm rive:build` | 0 | 995ms | 877876 bytes、0 errors / 0 warnings；SHA prefix `de14d503cbc0` |
| 10 | 沙盒外（第一部分） | `corepack pnpm typecheck` | **1** | `UNAVAILABLE` | **`tests/unit/cat-rive-core.test.ts(53,7): TS6133 'INPUT_TYPE' is declared but its value is never read.`** |
| 11 | 沙盒外（第一部分） | `corepack pnpm test` | 0 | 約 73.22s | 94 files、2355 tests、0 failed |
| 12 | 沙盒外（第一部分） | `node scripts/check-shinuan-integrity.mjs` | 0 | `UNAVAILABLE` | gitignore / purity / runtime deps / Master PRD / manifest SHA 全 PASS |
| 13 | 沙盒外（第一部分） | `corepack pnpm spike:rive-web:e2e` | 0 | 30.6m | 17 passed、0 failed |
| 14 | 沙盒外（第一部分） | `corepack pnpm vs:web:e2e` | 0 | 1.3m | 9 passed、0 failed |
| 15 | 沙盒外（第一部分） | `git diff --check base..head` | 2 | `UNAVAILABLE` | whitespace diagnostics；第二部分獨立分類為 501 warnings |
| 16 | 沙盒外（第一部分） | `gh pr view 178 --repo blissjoy/shinuan --json files,changedFiles,headRefOid,baseRefOid` | 0 | `UNAVAILABLE` | Base/Head 符合、46 files；無 protected path |
| 17 | 沙盒外（第一部分） | `git diff --name-only base..head` | 0 | `UNAVAILABLE` | 46 paths；全部在 D1 白名單 |
| 18 | 沙盒內 | `node --import tsx D:\Temp\shinuan-qa-pr178-report\qa-probe-manifest-fail-closed.mjs` | 0 | `UNAVAILABLE` | PASS；雙 `.riv` SHA/size 通過，4 種破壞性案例均 fail-closed |
| 19 | 沙盒內 | `node --import tsx D:\Temp\shinuan-qa-pr178-report\qa-probe-rml-contract.mjs` | 0 | `UNAVAILABLE` | PASS；216 conditions、4 blends、220 binds、12 properties、17 slots、forbidden types 0 |
| 20 | 沙盒內 | `git diff --stat` / `git diff --name-status base..head` | 0 | `UNAVAILABLE` | 46 files、4863 insertions / 688 deletions |
| 21 | 沙盒內 | D1 白名單／禁改路徑腳本核對 | 0 | `UNAVAILABLE` | 46/46 在白名單；所有 forbidden paths 0 |
| 22 | 沙盒內 | `git rev-parse HEAD` / `git status --short` | 0 | `UNAVAILABLE` | Head 正確；狀態空白 |
| 23 | 沙盒內 | `git diff --check base..head` | 2 | `UNAVAILABLE` | 501 warnings：500 trailing-whitespace 項目與 1 EOF item；另含 500 成對來源行輸出，總 1001 lines |
| 24 | 沙盒內 | `git -C D:\Joy codes\shinuan worktree remove --force D:\Temp\shinuan-qa-pr178` | **255** | `UNAVAILABLE` | 沙盒回報 `Invalid argument`，無法刪除 worktree 及 `.git/worktrees`；依派工規定不影響 QA 判定 |

## 4. AC-1～AC-8 逐項判定

| AC | 判定 | 證據摘要 |
|---|---|---|
| **AC-1 擴充版 Probe** | `PASS` | `pnpm test` 全 2355 tests 通過；`spike:rive-web:e2e` 17/17、`vs:web:e2e` 9/9；RML 與 Web 擴充 probe 資產／測試均包含於 46 檔差異並通過固定回歸。 |
| **AC-2 RML Data Binding 全量遷移** | `PASS` | `rive:verify` 0/0；`rive:build` 0/0；獨立 RML probe：216 `TransitionViewModelCondition`、4 `BlendState1DViewModel`、220 bind paths、12 VM properties；7 種舊 Input／Condition／Blend type 均為 0。 |
| **AC-3 17 槽 `assetId` / `uniqueName`** | `PASS` | `assets.rml`、manifest、`cat-compositor`、`cat-rive-bridge` 獨立逐項一致；17 槽為 1..17，`uniqueName` 均為 `<name>-<assetId>`。 |
| **AC-4 manifest＋SHA-256 fail-closed** | `PASS` | manifest 實解析通過；`shinuan_cat_core.riv` 與 versioned file 均為 877876 bytes、SHA `de14d503cbc08647b31717349a6b9c8a0b98c4112ec4135ef3b591c5f8c1624c`；缺欄位、版本檔名不符、SHA 竄改 1 字元、RIV 改 1 byte 均被拒絕。 |
| **AC-5 套件與 Web 應用全量驗證** | **`FAIL`** | `pnpm test`、integrity、兩套 E2E 均通過；但 `corepack pnpm typecheck` 退出碼 1，命中本 PR 的 `tests/unit/cat-rive-core.test.ts:53` 未使用 `INPUT_TYPE`。 |
| **AC-6 紅線與白名單** | `PASS` | 46 檔全部落於 D1 白名單；protected / PRD / game-core / contracts / Android / `.claude` / `.gitignore` / lock / `GEMINI.md` 全部 0；integrity exit 0。 |
| **AC-7 契約與文件同步** | `PASS` | `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`PHASE-B-SPEC-MAP.md`、`PHASE-B-2D-ART-PIPELINE-SPEC.md`、`packages/cat-rive-web/README.md` 均同步 `CatMainVM` 12 properties、17 slots、ViewModel API 與 manifest / SHA fail-closed 用語。 |
| **AC-8 工作區乾淨與可追溯** | `PASS` | 清理前 worktree `git status --short` 空白；`pnpm-lock.yaml` 0 diff；Head / Base / PR 清冊可追溯。清理指令另有沙盒 `Invalid argument`，不改動此 AC 的 source-state 結果。 |

## 5. 自主探索探針

### 5.1 Manifest / SHA-256 破壞性探針

- 探針：`D:\Temp\shinuan-qa-pr178-report\qa-probe-manifest-fail-closed.mjs`
- 執行：`node --import tsx ...`
- 結果：`PASS`
- 驗證實際 `packages/cat-rive-web/src/manifest.ts`：
  - 合法 manifest 可解析，17 slots / 12 VM properties
  - canonical file 與 versioned file 之 size / SHA 均相符
  - 缺 `schemaVersion` 拋 `RivIntegrityError`
  - `versionedFile` 與 `version` 不符拋 `RivIntegrityError`
  - manifest SHA 最後一字元竄改仍維持格式與 prefix，`verifyRivAgainstManifest()` 拒絕並報 `SHA-256 不符`
  - 實體 `.riv` 中間 byte 翻轉後，size 相同但 SHA 驗證拒絕

### 5.2 RML／17 槽契約獨立探針

- 探針：`D:\Temp\shinuan-qa-pr178-report\qa-probe-rml-contract.mjs`
- 執行：`node --import tsx ...`
- 結果：`PASS`
- 獨立文字解析與 TS 常數交叉核對：
  - `TransitionViewModelCondition = 216`
  - `BlendState1DViewModel = 4`
  - `sourcePathIds = 220`
  - `CatMainVM` properties = 12，名稱與型別逐一符合
  - referenced ImageAsset = 17，`assetId = 1..17`
  - manifest slots / RML slots / `cat-compositor` / `cat-rive-bridge` 完全一致
  - `StateMachineNumber`, `StateMachineBool`, `StateMachineTrigger`, 3 種舊 Transition Condition, `BlendState1DInput` 全部 0

## 6. 紅線與 D1 白名單

| 檢核 | 筆數 / 結果 |
|---|---:|
| PR changed files | 46 |
| D1 白名單外 | **0** |
| `docs/PO-step-by-step/` | **0** |
| `docs/PRD/` | **0** |
| `packages/game-core/**` | **0** |
| `packages/contracts/**` | **0** |
| `apps/android-rive-spike/**` | **0** |
| `.claude/**` | **0** |
| `.gitignore` | **0** |
| `pnpm-lock.yaml` | **0** |
| `GEMINI.md` | **0** |
| `scripts/check-shinuan-integrity.mjs` | exit 0 / `ALL PASS` |

白名單核對涵蓋：`assets/rive/`、`scripts/`、`packages/cat-compositor/src/`、`packages/cat-rive-bridge/src/`、`packages/cat-rive-web/`、`apps/rive-web-spike/`、`apps/web-vertical-slice/`、3 份指定 Phase B docs、`tests/`、`package.json`。

## 7. Blocking / Non-blocking

### Blocking 1

1. **`corepack pnpm typecheck` 退出碼 1。**
   - 錯誤：`tests/unit/cat-rive-core.test.ts(53,7): error TS6133: 'INPUT_TYPE' is declared but its value is never read.`
   - PR diff 顯示該測試已從舊 StateMachine Input 斷言遷移至 `ViewModelProperty`，但舊 `INPUT_TYPE` 常數未移除；此錯誤由本 PR 變更後的檔案狀態直接觸發。
   - 影響：AC-5 明示要求全量 `typecheck` 退出碼 0，故本輪判定 `FAIL`。

### Non-blocking 1

1. **`git diff --check` 退出碼 2。**
   - 501 個 whitespace warning，分類為 500 項 `trailing whitespace` 與 1 項 `new blank line at EOF`（工具輸出另含 500 成對來源行，共 1001 lines）。
   - 主要集中於 `scripts/rive-build.mjs` 的 CRLF／空白差異；`apps/web-vertical-slice/src/compositing/asset-urls.ts` 有 1 個 EOF 空行。
   - 未造成執行、type、unit/E2E 或 integrity failure；依派工已知事項列為非阻斷的空白／換行衛生問題。

### 不影響判定的操作事項

- 沙盒內 worktree 清理命令退出碼 255，錯誤為 `failed to delete ...: Invalid argument`；清理前 source worktree 已確認乾淨。派工單明定沙盒內失敗時照實記錄即可，不得因此改判。

## 8. 結論

本 PR 的 Rive Data Binding 主流程、17 槽契約、manifest / SHA fail-closed、Web / RML E2E 與治理紅線均通過獨立實測；但本 PR 在 `tests/unit/cat-rive-core.test.ts` 留下未使用 `INPUT_TYPE`，使全域 `pnpm typecheck` 失敗，因此不得宣告 AC-5 通過。建議修正後建立新 Head SHA，並依雙門檻流程重做 Code Review 與獨立 QA。

QA-TASK: SHINUAN-RIVE-DATABIND-MIGRATE-2A R1
QA-HEAD: ba6036386df9b39ce934639e68188febc86fad15
QA-RESULT: FAIL
QA-BLOCKING: 1
