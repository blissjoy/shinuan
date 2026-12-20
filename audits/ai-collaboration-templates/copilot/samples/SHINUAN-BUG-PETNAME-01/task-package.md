# 正式任務派工包｜SHINUAN-BUG-PETNAME-01：game-core 寵物名稱規則與 adoption-flow M7-03 同步

> **狀態：APPROVED / READY FOR EXECUTION（PO 2026-12-06 D1 核准）**
> **PO 決策依據：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\po-decisions.md`

## 0. 基本識別

| 項目 | 內容 |
| --- | --- |
| Task ID | `SHINUAN-BUG-PETNAME-01` |
| GitHub Issue | `#145`（Refs `#144`） |
| 基準 `master` SHA | `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` |
| 任務分支 | `fix/issue-145-pet-name-sync`（Manager 已切出） |
| 授權等級 | GOV-003 **R2** |
| 交付摘要輸出 | `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\dev\delivery-summary.md` |
| 疑問回報 | `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\dev\blocked-questions.md` |

## 1. 允許修改白名單

- `packages/game-core/src/engine/game-engine.ts`
- `packages/game-core/src/index.ts`（及為 export 所必要的 barrel 檔）
- `packages/game-core/test/**`
- `packages/adoption-flow/src/flow.ts`
- `packages/adoption-flow/README.md`（只限同步名稱規則說明）
- `packages/adoption-flow/test/**`（只能新增測試；既有測試預期值不得改變）

## 2. 實作要求

1. **game-core 判定函式（單一規則來源）：** 新增並對外 export 一個只判定、不修改輸入的函式（命名依專案慣例，例如 `isValidPetName(name: unknown): boolean`）。規則：
   - 非字串 → 不合法；
   - 任何位置含 C0（U+0000～U+001F）、DEL（U+007F）、C1（U+0080～U+009F）→ 不合法；
   - 任何位置含雙向覆寫／隔離字元（U+202A～U+202E、U+2066～U+2069）→ 不合法；
   - 全部由空白（`\s`）或 `\p{Cf}` 組成 → 不合法；
   - 不 trim：首或尾有空白（`\s`）→ 不合法；
   - 長度（`Array.from` 碼點數）不在 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH` → 不合法。
2. **`assertPetName`：** 改用上述判定函式；不合法時仍以 `fail('INVALID_ADOPTION', ...)` 拋出，錯誤碼不變。
3. **adoption-flow `normalizePetName`：** 非字串回 `null`；`trim()` 後呼叫 game-core 判定函式；刪除 adoption-flow 自己重複的字元規則。沿用既有從 game-core 匯入的方式（`../../game-core/src/index`）。對外行為須與 #144 合併後完全相同。
4. **Game Core 純淨度：** 遵守 `AGENTS.md` §3；`node scripts/check-shinuan-integrity.mjs` 須退出碼 0。
5. **測試：**
   - game-core：新增測試涵蓋判定函式與 `adopt`（或呼叫 `assertPetName` 的公開入口）：合法名稱（含中文、emoji、12 碼點邊界）、13 碼點、空字串、前後空白、C0／DEL／C1、雙向覆寫／隔離字元、純空白、純 ZWJ／ZWNJ／ZWSP、非字串。
   - adoption-flow：既有測試（含 `p1-hardening.test.ts`）不改預期值且全數通過；可新增一則測試確認 adoption-flow 與 game-core 判定一致。
6. **範圍外（發現問題只記錄，不修改）：** 存檔載入／還原路徑的名稱驗證、核心數值、`PET_NAME_*` 常數、錯誤碼。

## 3. 驗證指令（串行執行）

1. `corepack pnpm typecheck`
2. `corepack pnpm test`
3. `node scripts/check-shinuan-integrity.mjs`（退出碼 0）

## 4. 絕對紅線

- 嚴禁修改白名單外檔案，含 `docs/PRD/**`、`docs/PO-step-by-step/**`、`pnpm-lock.yaml`、`GEMINI.md`、`.gitignore`、`.qwen/`。
- 嚴禁存取、列舉或掃描 `docs/PO-step-by-step/`；搜尋一律排除此目錄。
- 嚴禁新增、移除或更新依賴。
- 嚴禁 `git add`、commit、push；嚴禁 `git checkout -- <path>`、`git restore`、`git stash`、`git reset`、`git clean`、`git rebase`（Git 寫入由 Manager 執行）。
- 對規則有疑問或發現矛盾：先停止，寫入 `dev\blocked-questions.md`（質疑點與依據、建議方案、各選項優缺點），回報後等待裁決。

## 5. 補充要求 R1（Manager 核對後追加，2026-12-06）

- **原始碼不得直接寫入不可見或控制字元：** 下列檔案中，凡是 C0／C1 控制字元、雙向覆寫／隔離字元（U+202A～U+202E、U+2066～U+2069）、零寬字元（U+200B～U+200D、U+2060）與其他 `\p{Cf}` 字元，一律改寫成 `\uXXXX`（或 `\u{XXXXX}`）跳脫序列，不得直接以字元本身出現在原始碼中：
  - `packages/game-core/src/engine/game-engine.ts`（`PET_NAME_BIDI_PATTERN` 等）
  - `packages/game-core/test/pet-name.test.ts`
  - `packages/adoption-flow/test/pet-name-sync.test.ts`
- 改寫後語意不得改變（測試案例的實際字串值須相同）。
- 完成後以 Node 掃描上述檔案，確認 U+0080～U+009F、U+200B～U+200D、U+2060、U+202A～U+202E、U+2066～U+2069 與 `\p{Cf}` 都沒有以字元本身出現（emoji 等可見字元不在此限）；並重跑 §3 三項驗證指令。

## 6. 補充要求 R2（PO D2，2026-12-06）— 存檔載入名稱驗證

- **追加白名單：** `packages/game-core/src/save/validate.ts`；`packages/game-core/test/**`（只能新增測試）。
- **實作：** `validatePetState` 對 `pet.name` 改以 `isValidPetName` 判定；不合規時以存檔驗證既有的失敗方式（同檔其他欄位使用的 `fail(path, message)` 與錯誤型別）拒絕，路徑為 `<path>.name`。注意避免循環匯入（`save/` 與 `engine/` 的相依方向須確認）；若必須搬移 `isValidPetName` 或常數位置才能避免循環，先停止回報。
- **不得：** 自動修復名稱、修改 `migrate.ts`、修改 `schemaVersion`、修改既有 fixture 或既有測試預期值。若既有測試因此失敗，停止並寫入 `dev\blocked-questions.md`。
- **測試：** 新增存檔載入測試：合法名稱可載入；含 C0／C1、bidi、前後空白、純零寬、13 碼點、空字串的存檔被拒絕且錯誤路徑指向 `.name`。另補內部預審 N1：首尾為零寬字元（非空白）的名稱為合法的邊界測試。原始碼中不可見字元一律以 `\u` 跳脫序列撰寫。
- **驗證：** 依 §3 串行重跑三項指令，並以 Node 掃描新增／修改檔案，確認不含以字元本身出現的 `\p{Cf}`／控制字元。

## 7. 補充要求 R3（PO D3，2026-12-06）— 葉節點模組

- 依 `po-decisions.md` D3 新增 `packages/game-core/src/engine/pet-name.ts`，搬移名稱規則定義；`game-engine.ts` 匯入並 re-export；`save/validate.ts` 從葉節點匯入後完成 §6。
- 搬移時規則內容與數值逐字不變；不可見字元仍以 `\u` 跳脫序列撰寫。
- 確認 `pet-name.ts` 不匯入 `game-engine.ts` 或 `save/**`；確認 `@shinuan/game-core` 對外 export 名稱不變（`isValidPetName`、`PET_NAME_MIN_LENGTH`、`PET_NAME_MAX_LENGTH`）。

## 8. 補充要求 R4（PO D4，2026-12-06）— ChatGPT R0 N1

- 只修改 `packages/game-core/src/save/validate.ts`：`pet.name` 不合規時的錯誤訊息改以 `PET_NAME_MIN_LENGTH`／`PET_NAME_MAX_LENGTH`（自 `../engine/pet-name` 匯入）組字串，不再寫死 `1..12`。判定邏輯、錯誤路徑、錯誤型別不變。
- 若既有測試斷言了錯誤訊息全文而因此失敗：停止回報，不得改測試預期值。
- 依 §3 串行重跑三項驗證，並以 Node 掃描 `validate.ts` 確認不含以字元本身出現的 `\p{Cf}`／控制字元。

## 9. 補充要求 R5（PO D5，2026-12-06）— QA 守門檢核修正

- `packages/adoption-flow/README.md`：全檔 CRLF 改為 LF，內容逐字不變。完成後須同時符合：
  - `git diff --ignore-cr-at-eol b5577e6455dd9cc66c7d19bdb7977864f7e5d48e -- packages/adoption-flow/README.md` 只顯示 D1 那 1 行的內容差異；
  - `git ls-files --eol packages/adoption-flow/README.md` 工作樹欄位為 `w/lf`；檔案不含任何 `\r`。
- `packages/game-core/test/save-state.test.ts` 第 371 行附近的 U+FEFF 字元改寫為 `\uFEFF` 跳脫序列；不得改動其他行與預期值。
- 驗證（串行）：§3 三項指令；`git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` 須退出碼 0（工作樹對基準）；以 Node 掃描本單 8 個異動檔的全檔內容，C0（tab、LF 除外）、C1、`\p{Cf}`（含 U+FEFF）須為 0 筆。
