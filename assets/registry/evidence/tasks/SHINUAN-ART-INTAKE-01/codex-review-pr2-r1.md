> **署名：** Code Review 外審｜Codex CLI｜模型 gpt-6-luna｜2026-12-11 20:13（台北時間）

# PR #208 第 1 輪 Code Review

**判定：APPROVED。** 本輪未發現需阻擋的程式碼問題；可由獨立 QA 依派工流程驗收同一 Head `af3d0bd8bdd22ee6b28df841fce7663d63bf8695`。此判定不代表 QA 通過或 PO 核准合併。

## 審查範圍與狀態

- Master PRD 前 3 行標題確認為 `Master PRD v2.1.32`。
- 審查差異為 `e5f2a21247a7149a1a37d8f6d73d4278171d4c4e..af3d0bd8bdd22ee6b28df841fce7663d63bf8695`；HEAD 與派工單一致。差異共 51 個新增檔案，0 修改、0 刪除；既有 `assets/cats/exotic_flat_face/` 無差異。範圍符合派工包第 12 節及 D10。
- 依派工包第 13–14 節、D5、D11，檢視新增腳本、兩支測試與 manifest；指定重用檔案均未修改。未讀取 `docs/PO-step-by-step/`。
- PNG 與新增程式檔的 `git ls-files --eol` 顯示 `i/-text`，符合二進位檔案不套用文字換行處理的狀態。
- 本次依限制只執行唯讀檢視，沒有執行建置或測試。交付摘要記錄 developer 測試通過，但那是開發端證據，不能替代獨立 QA。
- **來源端雜湊：UNVERIFIED**（此環境無 Dropbox）。已依派工要求以 manifest、Repo 檔案與測試斷言檢視；交付摘要另列來源端比對結果，本次未自行重算。

## 審查重點結論

1. **檔案範圍與接線：符合。** 51 個新增檔案均在授權清單；未修改既有管線、contracts、應用程式或 fixture。符合「只入庫、不接線」（D3-P7）。
2. **`intake.mjs`：符合主要要求。** 腳本只匯入核准的既有函式與常數（`scripts/art-pipeline/intake.mjs:14-16`）；檢查來源 PNG 格式與尺寸、中線 `k=2`、無損重組、左右 bbox、檔名碰撞及來源雜湊穩定性；完成計畫檢查後才寫出，並拒絕非空輸出目錄。`--source` 必填，檢查邏輯與 `main(argv)` 可測，且沒有寫死本機來源路徑（同檔 `:90-181`、`:313-400`、`:535-607`）。
3. **manifest：符合派工包第 14 節。** 頂層及逐筆欄位、來源 `path`／`sha256`／`split`／`index`、排序及 JSON 格式均符合約定。測試獨立推導期望清冊，未從 `intake.mjs` 匯入（`tests/unit/shared-variants-assets.test.ts:1-8`、`:32-75`）；逐欄檢查及 D5 路徑斷言涵蓋相對路徑、`..`、反斜線和目錄前綴（同檔 `:218-269`）。
4. **兩支測試：符合主要驗收條件。** 測試使用合成影像，暫存檔位於 `os.tmpdir()` 並在測試後清理；未讀 Dropbox（`tests/unit/art-intake.test.ts:1-4`、`:21-29`）。涵蓋正反向切分、格式、bbox、錯誤路徑、CLI 及輸出重現性；資產測試核對 Repo 內檔案與 manifest 的一致性。
5. **PO 裁定及已揭露事項：** D5 路徑缺口已由測試涵蓋，D10/D11 重用範圍符合授權。交付摘要揭露品質量測未達既有管線部分門檻，以及表情件錨點 placement 的字面差異；派工規格明定前者只報告不阻擋，後者依 `targetAnchorFor` 記錄且 `placement.rule` 為 `none`，本次實作遵循規定。兩項已列入待 PO 裁定，Code Review 不代替 PO 決策。

## Blocking 清單

無。

## Non-blocking 清單

1. **Malformed manifest 的差異摘要可能擲出例外。** `describeManifestDiff` 假設解析結果是物件且 `assets` 可呼叫 `.map()`；若 manifest 是 JSON `null` 或 `assets` 非陣列，`verify` 可能直接拋錯，而不是由 `main(argv)` 回傳受控錯誤碼與摘要（`scripts/art-pipeline/intake.mjs:499-504`）。CLI 仍會以非零結束，但建議補防護。
2. **`if (!halves) continue` 是死碼。** `analyzePair` 固定回傳 `splitMidline` 的兩張影像，不會回傳 `null`（`scripts/art-pipeline/intake.mjs:381`）。
3. **寫入失敗清理分支沒有直接測試。** 腳本有捕捉寫入錯誤並嘗試移除本次輸出，但測試未覆蓋此分支（`scripts/art-pipeline/intake.mjs:585-600`）。
4. **測試有多餘的 `as Img` 型別斷言。** 不影響執行或驗收，但可移除以減少雜訊（`tests/unit/art-intake.test.ts:55,158`）。
5. **重複 CLI 旗標會由後者覆蓋前者。** `parseArgs` 未拒絕重複 `--source` 或 `--out`；派工規格未要求必須拒絕，列為低優先改善（`scripts/art-pipeline/intake.mjs:455-473`）。
6. **素材品質量測待 PO 決策。** 交付摘要記錄多項亮度、墨色與輪廓對齊未達既有量測門檻；依 D3-P5 與派工包第 13 節第 7 點，該量測只報告、不阻擋，本輪不列 Blocking。請 PO 依交付摘要「待 PO 裁定」處理。
7. **表情件 target anchor 的語意差異已揭露待 PO 決策。** manifest 依規格照錄 `targetAnchorFor` 的 `aligned`／`in_place`，而本單不做對齊且 `placement.rule` 為 `none`。本次符合派工包第 14 節的明文要求；語意是否需於後續單調整，交 PO 裁定。

REVIEW-RESULT: APPROVED
REVIEW-HEAD: af3d0bd8bdd22ee6b28df841fce7663d63bf8695
REVIEW-BLOCKING: 0
REVIEW-NONBLOCKING: 7