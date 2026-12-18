# PO 決策紀錄（`SHINUAN-C-POSE-01`）

- **任務：** `SHINUAN-C-POSE-01` — 21 張專用姿勢資產（`batch-08`＋`batch-09`）接入合成管線、Rive 與桌面行為引擎
- **立案 Issue：** `#252`（`Refs #250, #203`）
- **任務分支：** `feat/issue-252-modular-pose-integration`
- **基準 `master` SHA：** `c152436cc575cba8b8d8b6f5fe76798a842e8c31`
- **設計草案：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-C-POSE-01\design-draft-r1.md`

---

## 決策清單（2026-12-15 PO 裁定：Q1～Q5 全採 A）

| 編號 | 日期 | PO 裁定內容 | 對應題號 |
| --- | --- | --- | --- |
| D1 | 2026-12-15 | 21 張已驗收專用姿勢資產（`batch-08` 6 張＋`batch-09` 15 張）入庫至 `assets/cats/poses/`（含 `manifest.json`），檔名統一採用既有 `<part_id>__<variant_id>__<layer>.png` 規範：`body_torso__pose_{sleep_curl,jump_leap,belly_roll}__<layer>.png`。 | Q1 A |
| D2 | 2026-12-15 | 翻肚撒嬌（`pose_belly_roll`）走 Rive `LocalPhysics` 層 `localMotionIndex = 5`（`local_belly_roll`），不動既有 `CoreMotion` 0～5 契約；桌面行為引擎新增 `BELLY_ROLL` 狀態（由自主撒嬌＋連點摸頭觸發），`JUMP_AIR` 依跳躍方向輸出 `turnDir` 進行左右翻轉。 | Q2 A |
| D3 | 2026-12-15 | 既有的 17 槽預設合成行為不變（育種室小貓卡牌維持 17 槽以保護速度與 `TC-B1-04 < 20ms`）；進入貓窩主舞台與桌面懸浮窗時合成並註冊 17+3=20 槽（新增 `slot_pose_sleep_curl` / `slot_pose_jump_leap` / `slot_pose_belly_roll`，`assetId 18..20`）。 | Q3 A |
| D4 | 2026-12-15 | 先以腳本量測 `batch-08` 頸口像素座標換算寫入 `scene.rml`、重編 `.riv` 並編譯 `measure` APK 安裝至 S21 供 PO 實機試玩微調頭／尾錨點，待 PO 目視滿意後再送審查。 | Q4 A |
| D5 | 2026-12-15 | 授權於 `feat/issue-252-modular-pose-integration` 分支進行資產入庫、`packages/cat-compositor`、`apps/android-vertical-slice`、`apps/android-rive-spike`、`assets/rive/` 實作、commit、push、重編 `.riv` 與建置 `measure` APK 安裝至 S21；後續審查採用 `Codex CLI` 外部獨立審查（修正循環最多 3 輪），是否跑獨立 QA 或直接合併依 S21 試玩與審查後 PO 裁定。 | Q5 A / R2 任務授權 |
| D6 | 2026-12-15 | 絕對紅線：零修改 `packages/game-core/`、`packages/contracts/`、`docs/PRD/`、`docs/PO-step-by-step/`、`pnpm-lock.yaml`；不新增任何 npm 或 Gradle 依賴；桌面互動不寫入遊戲存檔。 | 紅線授權 |
| D7 | 2026-12-16 | 授權同步更新 Web 端（`packages/cat-rive-web`、`apps/rive-web-spike`、`apps/web-vertical-slice`）支援 20 槽專用姿勢相容（含 17/20 槽向後相容）並一併 commit、push、建立正式 PR（`Closes #252`）送 `Codex CLI` 外部獨立 Code Review；PO 具名例外裁決（依 `AGENTS.md` §6 與 GOV-003 R3-A）：Codex CLI 審查 `APPROVED`（Blocking 0 / Non-blocking 0）後豁免獨立 QA，直接合併進 `master`。 | PO 對話裁定（2026-12-16 10:12） |
