## ChatGPT 外部工程審查派工單（R0 初審 — PR `#148`）

- **專案：** `blissjoy/shinuan`（拾暖伴伴）
- **PR / Issue：** PR `#148`（`Closes #145`，Refs `#144`）
- **分支：** `fix/issue-145-pet-name-sync` → `master`
- **Base SHA：** `b5577e6455dd9cc66c7d19bdb7977864f7e5d48e`
- **待審 Head SHA：** `3056819063890b75b1dc23f2f139ab606b1c2d4e`
- **角色分工（MOS3-07）：** `Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free（於 Code Review APPROVED 後執行） / Merge 授權=PO`
- **對應規格／設計路徑：** Issue #145；`packages/adoption-flow/README.md`（M7-03 命名規則）；PO 裁決 `SHINUAN-BUG-PETNAME-01` D1（摘要如下）
- **前置審查／實測：** 內部 reviewer 子代理預審（G-3）結論 `APPROVED`，0 Blocking；開發自測見 PR 內文。**開發自測不等於獨立 QA 驗收。**

### PO D1 裁決摘要
1. 授權修改 `packages/game-core`，範圍限於寵物名稱驗證。
2. 名稱規則只在 game-core 維護一份：新增並 export 只判定、不修改名稱的函式。規則：拒絕 C0（U+0000～U+001F）、DEL、C1（U+0080～U+009F）；任何位置含 U+202A～U+202E、U+2066～U+2069 一律拒絕；拒絕純空白／純 `\p{Cf}`；長度 1～12 碼點（`Array.from`）。
3. game-core 不 trim，有前後空白就拒絕；`assertPetName` 改用該函式。
4. adoption-flow `normalizePetName` 維持先 `trim()`，再呼叫 game-core 判定，刪除重複規則；既有測試預期值不得改變。
5. 不得修改 `PET_NAME_*` 常數、`INVALID_ADOPTION` 錯誤碼、存檔載入／還原路徑的驗證。

### 變更範圍（5 檔）
- `packages/game-core/src/engine/game-engine.ts`：新增 `isValidPetName`，`assertPetName` 改用之
- `packages/adoption-flow/src/flow.ts`：`normalizePetName` 改呼叫 `isValidPetName`
- `packages/adoption-flow/README.md`：同步 1 行說明
- `packages/game-core/test/pet-name.test.ts`（新增）
- `packages/adoption-flow/test/pet-name-sync.test.ts`（新增）

### 審查重點與紅線邊界
1. 確認實際 diff 與 PO D1 一致，規則無遺漏、無放寬。
2. 確認紅線零觸及：`docs/PO-step-by-step/`、`docs/PRD/`、`GEMINI.md`、`pnpm-lock.yaml`、`.gitignore` 均 0 筆異動；`packages/game-core/` 本單經 D1 授權，只限名稱驗證。
3. 確認 adoption-flow 對外行為與 #144 合併後相同；原始碼中不得直接出現不可見／控制字元（須為 `\u` 跳脫序列）。
4. 內部預審非 Blocking 意見供參：首尾為零寬字元（非空白）的名稱目前判定為合法，測試尚未固定此邊界；`isValidPetName` 簽名為型別守衛 `name is string`。

### 請 ChatGPT 審查輸出格式
- **審查報告與 PR 留言一律使用繁體中文（台灣用語）**（程式碼、路徑、命令、SHA 與狀態值 `APPROVED` / `READY TO MERGE` / `CHANGES REQUESTED` 保留原文）。
- 請針對 Head SHA `3056819063890b75b1dc23f2f139ab606b1c2d4e` 進行獨立審查，並**直接將完整審查結論回覆於本 PR `#148` 留言區**。
- 請明確標示判定結果（`APPROVED` / `READY TO MERGE` 或 `CHANGES REQUESTED`）與 `Blocking` 數量（須為 `0` 始得進入下一關）。
