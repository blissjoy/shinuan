# PO Decisions — SHINUAN-BUG-PETNAME-01（GitHub Issue #145）

- **Task ID：** `SHINUAN-BUG-PETNAME-01`
- **GitHub Issue：** `#145`（ https://github.com/blissjoy/shinuan/issues/145 ，Refs `#144`）
- **任務分支：** `fix/issue-145-pet-name-sync`
- **授權等級：** GOV-003 **R2**（只限在任務分支修改授權檔案、commit、push、`gh pr create --base master`；嚴禁直推 `master` 或自行 Merge）

---

## D1（2026-12-06）— 授權修改 game-core，名稱規則只在 game-core 維護一份

- **裁定者：** PO（對話中回覆「已合併 146，可以開始做了」，並選擇「採用推薦方案」）
- **基準 `master` SHA：** `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e`（#146 合併後）
- **裁定內容：**
  1. 授權修改 `packages/game-core`，範圍限於寵物名稱驗證。
  2. 名稱規則**只在 game-core 維護一份**：game-core 新增並對外 export 一個**只做判定、不修改名稱**的函式，規則與 `SHINUAN-BUG-QA-P1-01` D1 第 3 點、D2 第 3 點（M7-03）相同：
     - 拒絕 C0（U+0000～U+001F）、DEL（U+007F）、C1（U+0080～U+009F）控制字元；
     - 任何位置出現雙向覆寫／隔離字元（U+202A～U+202E、U+2066～U+2069）一律拒絕；
     - 拒絕純空白／純 `\p{Cf}`；
     - 長度 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH`（1～12 Unicode 碼點，`Array.from` 計）。
  3. game-core **不 trim**：名稱有前後空白就拒絕。`assertPetName` 改用上述判定函式。
  4. `packages/adoption-flow` 的 `normalizePetName` 維持先 `trim()`，再呼叫 game-core 的判定，刪除 adoption-flow 自己重複的規則。adoption-flow 既有測試的預期值不得改變。
  5. 授權範圍：`packages/game-core/src/engine/game-engine.ts`、game-core 對外 export（`packages/game-core/src/index.ts` 及必要的 barrel）、`packages/adoption-flow/src/flow.ts`、`packages/adoption-flow/README.md`（若有規則說明需同步）、`packages/game-core/test/**`、`packages/adoption-flow/test/**`。
  6. 禁止事項：不得修改核心數值、`PET_NAME_MIN_LENGTH`／`PET_NAME_MAX_LENGTH`、`INVALID_ADOPTION` 錯誤碼、存檔載入／還原路徑的驗證；不得修改 `docs/PRD/**`、`docs/PO-step-by-step/**`、`pnpm-lock.yaml`、`GEMINI.md`、`.gitignore`；不得新增依賴。

## D2（2026-12-06）— 存檔載入的名稱驗證併入 PR #148

- **裁定者：** PO（對話中選擇「併入 #148，名稱不合規就拒絕載入」）
- **背景：** Manager 回報範圍外發現：`packages/game-core/src/save/validate.ts:350` 對 `pet.name` 只做 `requireString`。
- **裁定內容：**
  1. 本項由 D1 第 6 點的範圍外改為**本單範圍**，併入 PR #148；R2 授權延續至本次修正 push 完成。
  2. 存檔載入驗證 `pet.name` 改用 `isValidPetName`；不合規時沿用存檔驗證既有的 Fail-Closed 方式（與其他欄位相同的錯誤型別與路徑格式），拒絕載入。
  3. 不做自動修復、不改 migrate 行為、不改 `schemaVersion`。
  4. 若既有測試或 fixture 的存檔名稱因此不合規而失敗：停止並回報，不得自行修改既有 fixture 或測試預期值。
  5. 授權檔案追加：`packages/game-core/src/save/validate.ts`、`packages/game-core/test/**`（新增測試）。

## D3（2026-12-06）— 以葉節點模組避免循環匯入

- **裁定者：** PO（對話中選擇「搬到新檔 engine/pet-name.ts」，回覆 `dev\blocked-questions.md`）
- **裁定內容：**
  1. 新增 `packages/game-core/src/engine/pet-name.ts`，搬入 `isValidPetName`、`PET_NAME_MIN_LENGTH`、`PET_NAME_MAX_LENGTH` 與名稱規則正則；此檔不得匯入 `game-engine.ts` 或 `save/**`。
  2. `game-engine.ts` 改為從 `./pet-name` 匯入並 re-export，game-core 對外 API（名稱、型別、值）不變。
  3. `save/validate.ts` 從 `../engine/pet-name` 匯入。
  4. 授權檔案追加：`packages/game-core/src/engine/pet-name.ts`（新增）；`game-engine.ts` 的定義搬移。

## D4（2026-12-06）— 採納 ChatGPT R0 非 Blocking N1、N2

- **裁定者：** PO（對話中回覆「一起改」）
- **依據：** ChatGPT 外部 Code Review（ https://github.com/blissjoy/shinuan/pull/148#issuecomment-7455716727 ）：`APPROVED`，Blocking 0，Non-blocking 2。
- **裁定內容：**
  1. **N1：** `packages/game-core/src/save/validate.ts` 的 `pet.name` 錯誤訊息改以 `PET_NAME_MIN_LENGTH`／`PET_NAME_MAX_LENGTH` 組字串，不再寫死 `1..12`。R2 授權延續至本次修正 push 完成。
  2. **N2：** PR #148 內文的自測數字更新為最終 Head SHA 的實測數字。
  3. Head SHA 變更後須重送 ChatGPT Code Review；`APPROVED` 後才進入獨立 QA。

## D5（2026-12-06）— 獨立 QA FAIL 兩項守門檢核於 #148 修正後重走雙門檻

- **裁定者：** PO（對話中選擇「在 #148 修掉後重走雙門檻」）
- **依據：** Copilot 獨立 QA 報告（ https://github.com/blissjoy/shinuan/pull/148#issuecomment-7456138740 ，Head `357d1c8`）：`FAIL`；功能回歸與邊界探測全部通過，但 ① `git diff --check` 回報 `packages/adoption-flow/README.md:47` 行尾空白（實為該檔 CRLF 的 `\r`）；② `packages/game-core/test/save-state.test.ts:371` 有一個 master 即存在的 U+FEFF 字元。
- **裁定內容：**
  1. `packages/adoption-flow/README.md` 全檔行尾由 CRLF 改為 LF，內容不變（忽略行尾後只有 D1 那 1 行的差異）。
  2. `packages/game-core/test/save-state.test.ts:371` 的 U+FEFF 字元改寫為 `\uFEFF` 跳脫序列，測試語意與預期值不變。授權修改該既有行（只限此改寫）。
  3. 修正後 Head 變更，重走 ChatGPT Code Review → 獨立 QA。R2 授權延續至本次修正 push 完成。
  4. 全 repo 行尾統一（`.gitattributes` 等）不在本單範圍。

## D6（2026-12-06）— 獨立 QA R2 因 TC-B1-04 效能門檻 FAIL 之處置

- **裁定者：** PO（對話中回覆「好」，同意 Manager 建議比照 `SHINUAN-TEST-PERF-B104-01` D3 選項 A）
- **依據：** Copilot 獨立 QA R2（ https://github.com/blissjoy/shinuan/pull/148#issuecomment-7456467276 ，Head `5ae1e51`）：`FAIL`。本單範圍全部 `VERIFIED`；唯一未過為 `corepack pnpm test` 第二段 `tests/integration/cat-compositor-perf.test.ts` TC-B1-04 中位數 20.345 ms／單獨重跑 21.404 ms（門檻 `< 20 ms`）。
- **Manager 分析：** 本 PR 對 `packages/cat-compositor/**` 與該效能測試 0 筆異動；該測試只匯入 `packages/contracts` 型別與 `packages/cat-compositor`，`cat-compositor/src` 未引用 game-core，名稱驗證不在量測路徑上。同一測試曾在 PR #133、#141 因環境負載失敗。
- **裁定內容：**
  1. 程式碼與 Head SHA `5ae1e51` 不變，不重走 Code Review（ChatGPT R2 更正後 `APPROVED`： https://github.com/blissjoy/shinuan/pull/148#issuecomment-7456286545 ）。
  2. 在受控環境對同一 Head 重跑獨立 QA R3：關閉其他重負載程式、電源設為「高效能」、確認 CPU 閒置；`corepack pnpm test` 連續 3 輪；某輪第一段總耗時 > 45 s 判 `INCOMPLETE（環境）`、不判 `FAIL`，待環境恢復後補跑；3 輪皆有效且全部通過才判 `PASS`。
  3. TC-B1-04 門檻 `< 20 ms` 不變，不得放寬、略過或刪減。

## D7（2026-12-06）— 例外豁免 D6 剩餘環境輪次並依 GOV-003 R3-A 核准合併 PR #148

- **裁定者：** PO（2026-12-06 20:04+08:00 對話中明確回覆「b」，採納 `AGENTS.md` §6 例外升級書面裁決路徑）
- **依據：**
  - ChatGPT 外部 Code Review R2（ https://github.com/blissjoy/shinuan/pull/148#issuecomment-7456286545 ，Head `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`）：`APPROVED`，Blocking `0`，Non-blocking `0`。
  - Copilot Free 獨立 QA R3（ https://github.com/blissjoy/shinuan/pull/148#issuecomment-7457035547 ，Head `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`）：判定 `INCOMPLETE（環境）`。所有範圍紅線、葉節點純淨度、`isValidPetName`／`normalizePetName` 一致性、存檔 Fail-Closed、`git diff --check`（退出碼 `0`）、Node 全檔不可見字元掃描（`0` 筆）、`typecheck`、`android-spike:typecheck`、`check-shinuan-integrity.mjs`（4/4 PASS）與 2 項新增破壞性探針皆 `VERIFIED`／`PASS`；`corepack pnpm test` 第 1 輪退出碼 `0`（80 files / 2,035 tests，`44.18 s ≤ 45 s`，TC-B1-04 中位數 `13.856 ms < 20 ms`）為有效 `PASS`，第 2 輪退出碼 `0`（TC-B1-04 中位數 `16.933 ms < 20 ms`），僅因背景其他 `Code` 程序佔用 CPU（16%–39%）致第一段耗時 `48.89 s > 45 s` 而依 D6 停止後續輪次。
- **裁定內容：**
  1. 本 PR 僅改動 `packages/game-core` 與 `packages/adoption-flow`，未觸及 `packages/cat-compositor/**` 或任何渲染／合成效能路徑；且 R3 已取得 1 輪有效 `PASS` 及連續 2 輪 2,035 項測試與 TC-B1-04（13.856 ms / 16.933 ms < 20 ms）全數退出碼 `0`。
  2. 依 `AGENTS.md` §6 例外升級機制，PO 具名書面豁免 D6 第 2 輪重試與第 3 輪，不放寬亦不修改 TC-B1-04 `< 20 ms` 門檻。
  3. 依 GOV-003 **R3-A** 正式核准合併 PR #148（Head `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`）進 `master`。

