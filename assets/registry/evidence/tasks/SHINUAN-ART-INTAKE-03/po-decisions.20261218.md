# PO 決策紀錄（`SHINUAN-ART-INTAKE-03`／Issue `#231`）

- **任務 ID：** `SHINUAN-ART-INTAKE-03`
- **GitHub Issue：** `#231`（總單 `#230` 之子單 1／4）
- **日期：** 2026-12-13

## 已核准決策清單

- **D1（batch-08 驗收與入庫授權）：** PO 2026-12-13 驗收通過 `batch-08`（`BG-01` `room_bg__breeding_hub.png` 768×1376 8-bit RGB PNG＋14 張 512×512 透明 RGBA PNG），授權開立獨立 `git worktree` 入庫至 `assets/scene/` 並更新 `assets/scene/manifest.json` 與對應清冊測試 `tests/unit/scene-assets.test.ts`。
- **D2（SPEC-ADOPT-01 規格歸檔與範圍裁定）：** 授權將 `SPEC-ADOPT-01` 去重、移除內嵌大型圖片資料、對齊 Master PRD v2.1.33／`ADR-006`／`ADR-007` 後歸檔至 `docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md`，並明載以下兩項範圍裁定（見 Issue `#230` 留言）：
  - 「怎麼挑爸媽？」教學彈窗（`FEAT-HUB-03`）本輪暫時隱藏，列為後續選配增強；`ico_12_guide_book.png` 先行入庫備用。
  - `MOD-ADOPT-04` 確認領養（`CONFIRM_NAME`）本輪維持垂直切片記憶體結案範圍，正式 SQLite 存檔與 `GameEngine`（`adoptNewPet`）照護接線留待 Phase C。
- **D3（視覺基準圖與文件索引同步）：** 授權將 `01_adoption_select_parents_v2.png` 納入 `docs/art-references/` 並更新 `docs/art-references/README.md`、`docs/specs/README.md` 與 `scripts/build-docs-site.mjs`。
- **D4（純文件／資源入庫雙段審查流程）：** 授權通過守門檢查後建立 PR，依序執行第一段獨立 Gemini 內審（全新 `conversationId`）與第二段 Codex CLI 外審，雙段通過後由 PO 依 R3-A 裁定合併。
