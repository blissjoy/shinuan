# 交付摘要｜SHINUAN-BUG-PETNAME-01（Issue #145）

> **開發自測不等於獨立 QA 驗收。**

| 項目 | 內容 |
| --- | --- |
| Base SHA | `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` |
| Head SHA | `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`（歷程：`3056819` → `6217111`（PO D2、D3）→ `357d1c8`（PO D4）→ `5ae1e51`（PO D5）） |
| 分支 | `fix/issue-145-pet-name-sync` |
| PR | https://github.com/blissjoy/shinuan/pull/148 |
| 角色分工 | Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free（於 Code Review APPROVED 後執行） / Merge 授權=PO |
| 子代理模型 | developer 實作：`opus`（G-2，公開 API）；developer R1、R2/R3：`sonnet`；reviewer 預審四輪：`sonnet` |

## Commits
1. `3056819` fix(game-core): 寵物名稱規則收斂至 game-core isValidPetName，adoption-flow 改為呼叫（PO D1）
2. `6217111` fix(game-core): 存檔載入 pet.name 套用 isValidPetName，名稱規則移至葉節點 pet-name.ts（PO D2、D3）
3. `357d1c8` fix(game-core): 存檔名稱錯誤訊息改以 PET_NAME_* 常數組字串（PO D4）
4. `5ae1e51` fix(qa-gate): README 行尾改 LF、測試 BOM 字元改 ﻿ 跳脫（PO D5）

## 異動檔案（8）
- `packages/game-core/src/engine/pet-name.ts`（新增）：無 import 的葉節點；`PET_NAME_MIN_LENGTH`=1、`PET_NAME_MAX_LENGTH`=12、四個規則正則、`isValidPetName(name: unknown): name is string`（只判定、不 trim）。
- `packages/game-core/src/engine/game-engine.ts`：從 `./pet-name` 匯入並 re-export，對外 API 不變；`assertPetName` 改用 `isValidPetName`，錯誤碼 `INVALID_ADOPTION` 不變，錯誤訊息文字改寫。
- `packages/game-core/src/save/validate.ts`：`validatePetState` 於 `requireString` 後以 `isValidPetName` 判定，不合規以既有 `fail(\`${path}.name\`, …)`（訊息以 `PET_NAME_*` 常數組字串）拋 `GameStateValidationError`；不自動修復，未動 `migrate.ts`、`schemaVersion`、既有 fixture。
- `packages/adoption-flow/src/flow.ts`：`normalizePetName` = 非字串回 `null` → `trim()` → `isValidPetName`；刪除本層三個重複正則。
- `packages/adoption-flow/README.md`：同步 1 行規則說明；全檔行尾由 CRLF 改 LF（D5，忽略行尾後只有該 1 行差異）。
- `packages/game-core/test/pet-name.test.ts`（新增）：判定函式與 `adoptNewPet` 合法／不合法案例。
- `packages/adoption-flow/test/pet-name-sync.test.ts`（新增）：adoption-flow 與 game-core 判定一致性。
- `packages/game-core/test/save-state.test.ts`：檔尾新增存檔載入名稱測試（含首尾零寬字元合法邊界）；既有內容只改第 371 行：master 既有的 U+FEFF 字元改寫為 `﻿` 跳脫序列（D5），語意不變。

## 過程紀錄
1. developer（opus）完成 D1 實作。
2. Manager 核對發現 bidi／零寬字元直接寫入原始碼（Trojan Source 風險）→ 派工包 §5 R1，developer（sonnet）改為 `\u` 跳脫序列。
3. reviewer 預審第 1 輪：`APPROVED`，0 Blocking。
4. Commit `3056819`、建 PR #148、貼 ChatGPT 派工單（ChatGPT 尚未審查）。
5. PO D2：存檔載入路徑併入本單 → developer（sonnet）回報 BLOCKED：`game-engine.ts` 已匯入 `save/validate`，反向匯入會循環（Manager 核對屬實）→ PO D3：新增葉節點 `engine/pet-name.ts`。
6. developer（sonnet）完成 §6、§7；reviewer 預審第 2 輪：`APPROVED`，0 Blocking；觀察 O1 非字串重複判定（可保留）、O2 錯誤訊息將「1..12」寫死未引用常數。
7. Commit `6217111`、push，更新 ChatGPT 派工單（`review\chatgpt-dispatch-r0b.md`）。
8. ChatGPT R0（Head `6217111`）：`APPROVED`，Blocking 0，Non-blocking 2（N1 錯誤訊息寫死 1..12；N2 PR 內文測試數字未更新）→ PO D4：兩項一起改。
9. developer（sonnet）完成 §8；reviewer 預審第 3 輪 `APPROVED`，0 Blocking；Commit `357d1c8`、push；PR 內文改為最終實測數字；送 ChatGPT R1 複審（`review\chatgpt-dispatch-r1.md`）。
10. ChatGPT R1（Head `357d1c8`）：`APPROVED`，Blocking 0。
11. Copilot 獨立 QA（Head `357d1c8`）：`FAIL`。功能回歸與邊界探測全部通過；守門檢核兩項未過：`git diff --check` 回報 README.md:47 行尾空白（實為 CRLF 的 `\r`）；全檔掃描發現 save-state.test.ts:371 的 U+FEFF（master 既有）。→ PO D5：於 #148 修正後重走雙門檻。
12. developer（sonnet）完成 §9；reviewer 預審第 4 輪 `APPROVED`，0 Blocking；Commit `5ae1e51`、push；送 ChatGPT R2 複審（`review\chatgpt-dispatch-r2.md`）。

## 驗證（Manager 於 `5ae1e51` commit 前後串行實測）
| 指令 | 結果 |
| --- | --- |
| `corepack pnpm install --frozen-lockfile` | 完成，lockfile 無變動 |
| `corepack pnpm typecheck` | 退出碼 0 |
| `corepack pnpm test` | 80 檔／2035 則通過；perf 1 檔／1 則通過；退出碼 0（既有 fixture 未因新規則失敗） |
| `node scripts/check-shinuan-integrity.mjs` | ALL PASS，退出碼 0 |
| `git diff --check b5577e6 5ae1e51` | 退出碼 0 |
| `git ls-files --eol packages/adoption-flow/README.md` | `i/lf w/lf` |
| Node 全檔掃描本單 8 個異動檔（C0（tab、LF 除外）、DEL、C1、`\p{Cf}` 含 U+FEFF） | 0 筆 |

## 規格／紅線聲明
- `docs/PRD/`、`docs/specs/`、Design 文件：0 筆異動。
- `docs/PO-step-by-step/`：未存取。`pnpm-lock.yaml`、`GEMINI.md`、`.gitignore`：0 筆異動；未新增依賴；`.qwen/` 未納入 commit。
- `packages/game-core/`：依 D1～D5 授權修改，只限名稱驗證與規則模組搬移。

## 範圍外發現（未修改）
- repo 尚有 12 個 CRLF 檔與 3 個混合行尾檔（`git ls-files --eol`），全 repo 行尾統一不在本單範圍（D5 第 4 點）。

## 後續紀錄
13. ChatGPT R2（Head `5ae1e51`）：初判 `CHANGES REQUESTED`（Blocking 1：README 實質文字）；Manager 查證該文字源自 `3056819`（D1），本輪忽略行尾差異 0 行（`review\chatgpt-r2-response.md`）→ ChatGPT 更正為 `APPROVED`，Blocking 0（`issuecomment-7456286545`）。
14. Copilot 獨立 QA R2（Head `5ae1e51`）：`FAIL`。本單範圍全部 `VERIFIED`；唯一未過為 TC-B1-04（cat-compositor 效能）中位數 20.345／21.404 ms（門檻 `< 20 ms`）。本 PR 對 cat-compositor 與該測試 0 筆異動。→ PO D6：Head 不變，在受控環境重跑 QA R3（`qa\qa-dispatch-r3.md`）。

## 下一步
Copilot Free 獨立 QA R3（受控環境、3 輪）→ `PASS` 後 PO R3-A。
