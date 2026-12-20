## 獨立 QA 派工單（R2）— `SHINUAN-BUG-PETNAME-01`（PR `#148`／Issue `#145`）

- **派工輪次：** **R2 獨立 QA 派工**（前次 R1 因 `packages/adoption-flow/README.md` `\r` 行尾空白與 `packages/game-core/test/save-state.test.ts:371` 直接出現 BOM 判 `FAIL`，Developer 已修正並通過 ChatGPT Code Review R2 `APPROVED`）
- **派工對象：** 獨立 QA（GitHub Copilot Free／指定 QA 執行者）
- **派工來源：** 專案規劃協調端（Gemini，依 PO 裁定）
- **摘要：** 針對基準 `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` → R2 Head SHA `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` 於獨立 detached `git worktree`（`D:\temp\qa-pr148`）完整重跑底線回歸＋R2 複檢項目＋自主探索與破壞性測試，並將完整 QA 報告全文留言上鏈。

---

請擔任「拾暖伴伴（blissjoy/shinuan）」**`SHINUAN-BUG-PETNAME-01`（PR `#148`／Issue `#145`，Refs `#144`）** 的 **R2 獨立 QA**（於 ChatGPT Code Review R2 `APPROVED` 後，針對同一最終 PR Head SHA 在獨立 detached `git worktree` 實測）。

### 必讀與隔離邊界
- **待測 PR / Head SHA：** PR `#148`（`https://github.com/blissjoy/shinuan/pull/148`，分支 `fix/issue-145-pet-name-sync` → `master`；Base `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e` → 已通過 ChatGPT Code Review R2 `APPROVED`〔Blocking `0`、Non-blocking `0`，留言 `issuecomment-7456286545`〕之最終 Head SHA **`5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`**）
- **派工包（僅驗證「自動化與獨立 QA 驗收範圍」AC）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\task-package.md`
- **PO 決策紀錄：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\po-decisions.md`（D1～D4）
- **正式規格參照：** `Master PRD v2.1.31`（僅核對標題）、`packages/adoption-flow/README.md`（規則說明同步核對）；本單依 Issue `#145`（Refs `#144`）與 `po-decisions.md` D1～D4 推進，無獨立新增 `docs/specs/` 設計書
- **防汙染與範圍切割（嚴禁自相矛盾）：**
  - **禁止讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\dev\`（不得引用 Developer 自測作為通過證據）。
  - 凡派工包或決策紀錄內涉及 `dev/delivery-summary.md`、ChatGPT 外部審查派工單、MOS3-07 角色分工格式核對或 D4 N2 PR 內文自測數字更新核對等項目，均屬「**PO／協調端核對項、非獨立 QA 範圍**」，**不列入本輪 QA 判定**，不得因未讀 `dev/` 而判 `INCOMPLETE`。
- **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄。驗證 PR 是否 0 筆涉及禁區時，**一律使用唯讀 PR 檔案清冊 `gh pr view 148 --json files,changedFiles`（或 `git diff --name-only b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`）搭配 `node scripts/check-shinuan-integrity.mjs` 驗證 `.gitignore`，嚴禁對 `git diff` 加 `:(exclude)docs/PO-step-by-step/**`**。
- **暫存路徑限制：** 嚴禁寫入 `C:\Users\Joy\.gemini\`；任何暫存腳本或緩衝檔一律放 `D:\temp\.gemini\scratch\`，測後清理。
- **模型選配與揭露：** 若執行環境支援模型選擇或子代理派遣，請依受測模組與風險複雜度自主指派合適模型（嚴禁降級至輕量／低階模型如 `haiku`／`flash_lite` 執行破壞性與邊界探索），並於 QA 報告誠實揭露實際使用之模型。

### 獨立實測步驟（R2 全量重跑）
1. 建立 detached `git worktree` 指向 `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`（路徑：`D:\temp\qa-pr148`，不得改動主工作區或執行 `git stash`）。
2. **底線回歸檢核（於 `D:\temp\qa-pr148` 對 `5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` 完整重跑，全套必跑串行指令，無須跑 30 分鐘 Web E2E）：** 依序串行執行以下全部檢核，每項均須退出碼 `0`：
   - `corepack pnpm install --frozen-lockfile`
   - `corepack pnpm typecheck`
   - `corepack pnpm android-spike:typecheck`
   - `corepack pnpm test`
   - `node scripts/check-shinuan-integrity.mjs`
   - `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`
3. **R2 複檢重點（驗證前次 R1 `FAIL` 兩項已徹底排除）：**
   1. **空白／行尾檢核（R1 #1 複檢）：** 確認 `git diff --check b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12` 退出碼必須為 `0`，驗證 `packages/adoption-flow/README.md` LF 轉換已徹底消除原第 47 行 `\r` 行尾空白，且無非預期實質內容異動。
   2. **不可見字元全檔掃描（R1 #2 複檢）：** 以 Node 腳本掃描本 PR 異動之全部 8 個檔案（檢查 C0〔tab `0x09`、LF `0x0A` 除外〕、DEL `0x7F`、C1 `0x80..0x9F`、`\p{Cf}` 含 `U+FEFF`），結果必須為 **`0` 筆**；並驗證 `packages/game-core/test/save-state.test.ts:371` 已改為 `\uFEFF` 跳脫序列且 BOM 存檔測試通過。
4. **本單專屬實測要點（依 `task-package.md` ＋ `po-decisions.md` D1～D4）：**
   1. **紅線與範圍：** 確認 PR #148 異動的 8 個檔案皆落於 `packages/game-core/**` 與 `packages/adoption-flow/**`；`0` 筆觸及 `docs/PO-step-by-step/`、`docs/PRD/`、`GEMINI.md`、`pnpm-lock.yaml`、`.gitignore`、`apps/rive-web-spike/**`、`packages/cat-compositor/**`；零新增依賴。
   2. **葉節點與純淨度（D1、D3）：** 確認 `packages/game-core/src/engine/pet-name.ts` 為無匯入葉節點（不 `import` `game-engine.ts` 或 `save/**`），符合 `AGENTS.md` §3 純淨度；`packages/game-core/src/engine/game-engine.ts` re-export `isValidPetName` 與 `PET_NAME_*` 常數，`assertPetName` 改呼叫 `isValidPetName` 且錯誤碼維持 `INVALID_ADOPTION`。
   3. **規則與去重一致性（D1）：** 確認 `isValidPetName` 不 `trim`、不修改輸入（拒絕非字串、首尾空白、C0／DEL／C1、bidi `U+202A..202E`／`U+2066..2069`、純空白／純 `\p{Cf}`、碼點長度不在 `PET_NAME_MIN_LENGTH..PET_NAME_MAX_LENGTH`）；確認 `packages/adoption-flow/src/flow.ts` 的 `normalizePetName` 非字串回 `null`、`trim()` 後委派 `isValidPetName`，已刪除本層重複正則且對外行為與 `#144` 一致；驗證首尾含零寬字元等邊界案例。
   4. **存檔載入 Fail-Closed（D2、D4）：** 確認 `packages/game-core/src/save/validate.ts` 對不合規 `pet.name` 採 Fail-Closed 拒絕（路徑 `<path>.name`），不自動修復、不改 `migrate` 或 `schemaVersion`，且錯誤訊息引用 `PET_NAME_MIN_LENGTH`／`PET_NAME_MAX_LENGTH` 常數而非寫死字面數字。
5. **自主探索與破壞性測試（不可只照 AC 跑）：** 獨立閱讀本次 PR 實際變更 `git diff b5577e6455dd9cc66c7d19bdb7977864f7e5d48e..5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`（不讀 `dev/`），以獨立 QA 工程師視角思考「SPEC 與派工包 AC 可能遺漏的邊界條件、負向輸入、冷啟動／無快取、執行環境相容性或回歸風險」，**自主設計並於 worktree 內實測至少 2 項額外破壞性邊界探測**（例如：不合規 `pet.name` 存檔載入拒絕驗證、首尾空白／零寬／bidi／astral emoji 12 vs 13 碼點在 `isValidPetName` 與 `normalizePetName` 之差異比對等），測後須立即清理所有臨時探針並確認 worktree 乾淨。
6. **紅線與清冊核對：** 以 `gh pr view 148 --json files,changedFiles,headRefOid` 核對 Head SHA（`5ae1e51f81f3e38d12c1c8d9fb86fa427e944a12`）與變更檔清冊，確認 0 筆涉及禁區與紅線路徑。
7. 測試結束後清理臨時檔案並移除暫存 detached worktree（`git worktree remove D:\temp\qa-pr148`）。

### 報告產出與強制上鏈
1. 撰寫完整獨立 QA 報告（R2）至 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\qa\qa-report.md`（須含：判定 `PASS` / `FAIL` / `INCOMPLETE`、Base/Head SHA、每條指令實際執行結果與輸出摘要、R2 複檢結果〔`git diff --check` 與 8 檔不可見字元 Node 掃描 `0` 筆證據〕、逐項 QA AC 核對表、**`## 自主探索與破壞性測試` 專節（記錄至少 2 項你自主設計的測試項目、動機、實測指令與結果，以及是否發現 AC 以外的新風險）**、`VERIFIED` 狀態標記，以及角色分工聲明 `Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free / Merge 授權=PO`）。
2. **【強制全文上鏈】** 必須將完整 `qa-report.md` **全文**直接以 `gh pr comment 148 --body-file "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-BUG-PETNAME-01\qa\qa-report.md"` 留言於 PR `#148` 上，**禁止僅貼 3 行簡摘加本機 Dropbox 路徑**。
3. 對話視窗僅回報 3 行以內（判定結果／PR 留言連結／Head SHA）。

