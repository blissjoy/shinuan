> **署名：** PR 建立｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-20 12:35（台北時間）

Closes #260

## 摘要
- 21 張重繪姿勢原稿（`batch-08-redraw`＋`batch-09-redraw`）經管線無損去背降採樣為 1024×1024 RGBA 入庫，更新 `assets/cats/poses/manifest.json` 與 `assets/registry/poses.registry.json`。
- D07 方案 A：`scene.rml` 與兩端靜態快照一律隱藏 `slot_paw_pad_L/R`（保留 17/20 槽與 `closeup` 契約，不新增 VM 屬性），重編 `.riv`。
- `POSE_PAWS`／`posePaws` 雙端依新輪廓重新量測；同步實作測試預期值與 `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §3.1 備註（D07 Q3 豁免）。
- 預覽圖集存 Dropbox，未入 Repo；完整交付摘要見首則留言。

Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO

**開發自測不等於獨立 QA 驗收。** 驗證：`typecheck`、`art:verify`、`check-pattern-coverage`、`rive:verify`、`check-shinuan-integrity` 皆 0；`pnpm test` 首次 4 項失敗（3 逾時、1 預期值邊界）修正後單獨重跑全過，未再重跑一次完整全量；Kotlin 測試未執行。

## QA 注意事項（相關踩雷）
- `PIT-015`：驗收只看讀回值會漏掉 Rive 換圖未顯示。驗收時檢查：親自開啟預覽合成圖與 Rive 截圖，確認新姿勢圖層正確顯示且標準坐姿肚子無多餘肉球。
- `PIT-021`：QA 並行重負載導致 `TC-B1-04` 超標。驗收時檢查：報告寫明效能測試是全量中跑或單獨重跑及當時有無其他重負載。
- `PIT-022`：worktree `.claude/agents/` 被刪。驗收時檢查：交接時記錄 `git status --short`，無非預期刪除。
- `PIT-023`：重負載測試未設時限逾 20 秒。驗收時檢查：載入資產池／全量合成的 `beforeAll`／`it` 帶 `HEAVY_TIMEOUT`（本單 `art-pipeline` 等全量資產驗證測試在並行全量時曾逾時，單獨執行通過）。
- `PIT-014`：見交付摘要 D 對照表。

## 待 PO 裁定
1. jump_leap 水平鏡像尾巴：預覽模擬疑似在頭側；建議先由 PO 目視預覽／實機，必要時另開小單（選項見交付摘要）。
2. `assets/registry/rive.registry.json` 超出派工包列舉範圍，`.riv` 重編後為通過 `art:verify` 最小同步，請確認接受。
3. `poses.registry.json`：15 筆 `approved` 因雜湊變更降為 `processed`，`processing` 標 `unknown`；是否重新核准。
4. `POSE_PAWS` 為目視近似，建議 QA 以 colorpoint 再確認。
5. 特寫／舉掌觸發顯示留待後續獨立 Issue。

🤖 Generated with [Claude Code](https://claude.com/claude-code)
