## Codex CLI 外部 Code Review（R1）

- **判定（自動擷取）：** `CHANGES REQUESTED`
- **Reviewer：** Codex CLI 0.174.0，模型 指定 `gpt-6-luna`、實際 `gpt-6-luna`，唯讀沙盒 `unelevated`，不留存對話
- **報告署名行：** OK（Code Review 外審｜Codex CLI｜模型 gpt-6-luna｜2026-12-18 22:19）；本機路徑：4 行含本機路徑（第 12、13、14、15 行）
- **審查時的 Repo HEAD：** `9dff0b6492307fef711b8ffba99478f0b0481c86`
- **派工單：** `prompt-code-review-r1.md`（任務資料夾 `review\`）
- **執行紀錄：** `codex-review-r1.log`（結束碼 0，耗時 134 秒）
- **上鏈方式：** 由 `run-codex-review.ps1` 在審查結束後自動原文張貼，不論判定為何一律張貼，內容未經人工修改。

---
> **署名：** Code Review 外審｜Codex CLI｜模型 gpt-6-luna｜2026-12-18 22:19（台北時間）

# SHINUAN-TEST-289／PR #293 首輪 Code Review

## 判定：CHANGES REQUESTED

待審 Head 與本機 `HEAD` 相同（`9dff0b6492307fef711b8ffba99478f0b0481c86`），分支為 `fix/issue-289-baseline-test-fixes`，工作目錄乾淨。相對 Base `2677a8bf1a094def72df1d9bafa6f90b5dba792b` 的差異共 7 個檔案、`+35/-12`，都在 `D01` 白名單內。`git diff --check <Base>..<Head>` 已執行並通過。

### 審查重點

1. **異動範圍：符合。** 7 個異動檔案皆在授權白名單；未見派工單列出的禁改檔案出現在差異中。
2. **U-9 token 抽離：符合。** [app.css](/D:/Temp/shinuan-289/apps/web-vertical-slice/src/styles/app.css:1558) 將 540、112、`4.25em` 與 `rgb(77 45 25 / 24%)` 改為 CSS 變數；對應數值位於 [ui-tokens.v1.json](/D:/Temp/shinuan-289/content/ui/ui-tokens.v1.json:61)，[ui-tokens.ts](/D:/Temp/shinuan-289/apps/web-vertical-slice/src/view-model/ui-tokens.ts:42) 將 `literals` 納入 token 名稱及 CSS 變數產生，仍經既有 `set()` 衝突檢查（`:80-88`）。Android 目前只取用 JSON 的 `colors`（[ui.tsx](/D:/Temp/shinuan-289/apps/android-vertical-slice/src/screens/ui.tsx:6)），新增欄位不影響該讀取。現有對比度測試只檢查 `colors` 與其色碼格式（[ui-tokens-contrast.test.ts](/D:/Temp/shinuan-289/tests/unit/ui-tokens-contrast.test.ts:97)）；view-model 的既有測試未見會排斥新增 token 的斷言（`:287-300`）。未執行測試，故執行結果未驗證。
3. **cat-rive-bridge AC-1：符合。** [cat-rive-bridge.test.ts](/D:/Temp/shinuan-289/tests/unit/cat-rive-bridge.test.ts:397) 將 `./touch` 加入 exports 預期與 `allowedImports`，並將 `touch.ts` 加入掃描陣列（`:406`）；禁用 API 檢查仍保留。
4. **art-registry-migrate 暫存目錄與換行：符合。** [art-registry-migrate.test.ts](/D:/Temp/shinuan-289/tests/unit/art-registry-migrate.test.ts:76) 改在 `node_modules/.cache/` 建目錄後建立暫存項目，`afterAll` 仍清理（`:85-86`）。檔案維持混合換行；差異僅新增三行，`git diff --check` 通過，未見其他換行內容變動。
5. **PIT-023：符合。** [art-lifecycle-release-gate.test.ts](/D:/Temp/shinuan-289/tests/unit/art-lifecycle-release-gate.test.ts:16) 定義 `HEAVY_TIMEOUT = 120_000` 並套用於指定案例（`:471`）。[cat-compositor-shared-variants.test.ts](/D:/Temp/shinuan-289/tests/unit/cat-compositor-shared-variants.test.ts:26) 定義同一常數，套用於 `beforeAll`、`it.each` 第三參數與兩個指定重負載案例（`:34,115,204,222`）；相關斷言未見改動。
6. **D 對照表與略過測試：部分符合。** 交付摘要列出 D01–D07 對照（`delivery-summary.md:44-53`），其中 D02 各項落實位置與差異相符。摘要如實揭露全量測試有 1 項 skipped，但未定位觸發項目（`:34,38`）。派工包 AC-6 明定全量測試需 **0 skipped**（`task-package.md:135`），因此目前交付證據未滿足該驗收條件。

### 驗證狀態

- **VERIFIED：** 本機 `HEAD`、分支、乾淨狀態、差異檔案清單與統計、`git diff --check`。
- **PARTIALLY VERIFIED：** 交付摘要所列測試結果僅作為開發回報；本次依派工限制未執行安裝、建置或測試。全量測試記錄中的 skipped 項目未定位，無法確認 AC-6 的 0 skipped 條件。
- **未執行：** 派工單禁止測試、建置、`gh` 與網路指令。

### 閱讀範圍說明

派工單限定 PRD 只讀前三行。先前批次讀取時曾意外輸出整份 PRD，超出此限制；後續已停止讀取全文，並按規則核對前三行確認 v2.1.33。全文內容未用作審查判斷。未存取 `docs/PO-step-by-step/`。

### Blocking 清單

1. **全量測試未符合 AC-6 的 0 skipped 條件，且無法確認跳過項目。** 開發摘要記錄 `1 skipped`，並說明尚未定位是哪一項；派工包要求全量 `corepack pnpm test` 為 0 failed、0 skipped。請釐清並提供符合條件的證據。位置：`task-package.md:135`、`dev/delivery-summary.md:34,38`。

### Non-blocking 清單

1. **`literals` 欄位名稱尚列為待 PO 裁定。** 實作符合 D02 將非 `px`／非 `#RRGGBB` 值放入專屬欄位的要求；交付摘要仍將欄位名稱列為待裁定，建議 PO 確認後更新決策紀錄。位置：`content/ui/ui-tokens.v1.json:65`、`dev/delivery-summary.md:63-64`。

REVIEW-RESULT: CHANGES REQUESTED
REVIEW-HEAD: 9dff0b6492307fef711b8ffba99478f0b0481c86
REVIEW-BLOCKING: 1
REVIEW-NONBLOCKING: 1