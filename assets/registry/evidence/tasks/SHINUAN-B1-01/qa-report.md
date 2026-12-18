# 獨立 QA 報告 — SHINUAN-B1-01 / PR #88

- **結論：PASS**（AC-1～AC-6 全部 VERIFIED）
- **Issue / PR：** #86 / [#88](https://github.com/blissjoy/shinuan/pull/88)
- **鎖定 Head SHA：** `2b4091829ea6b1d3953757f0a7d074701434aa43`
- **Base：** `master`，派工指定 Base SHA `f56bbea612badd3135b69d1184b83014bc83f64c`
- **測試隔離：** detached worktree `D:\temp\wt-qa-pr88`；測試前 `git rev-parse HEAD` 與指定 SHA 完全相同。worktree 測試後 `git status --short` 無輸出（乾淨）。
- **前置條件：** 派工指示載明 ChatGPT 外部 Code Review 已 `APPROVED`（0 Blocking）。

## AC-1 — 資產完整性、命名與錨點契約：VERIFIED
- 指令：`corepack pnpm art:verify`
- 退出碼：`0`
- 輸出摘要：嚴格完整模式通過，50 張、`complete=true`。驗證流程核對清冊／命名、manifest SHA-256、32-bit RGBA PNG 格式、`contentBBox` 與重算值、`targetAnchor`、完整性及表情套合規則；眼皮與眼眶、嘴部錨點檢核隨驗證通過。

## AC-2 — 去背與色彩校準：VERIFIED
- 指令：`corepack pnpm art:verify`
- 退出碼：`0`
- 輸出摘要：50 張全數通過品質檢核：尺寸 1024×1024、非空、四角 Alpha 為 0、殘綠為 0；灰階層 maxChroma 為 0，前景亮度檢查界限為 148–240。驗證流程檢查上述條件後無錯誤。

## AC-3 — 輪廓對齊：VERIFIED
- 指令：`corepack pnpm art:verify`
- 退出碼：`0`；11 組均通過，誤差均小於 1%。
- 封閉件：head `0.098%`、nose `0.293%`。
- 開放件封閉側誤差／線稿覆蓋率：ear_L `0.000%` / `100.000%`；ear_R `0.000%` / `100.000%`；body_torso `0.098%` / `100.000%`；arm_L `0.195%` / `100.000%`；arm_R `0.195%` / `100.000%`；leg_L `0.098%` / `100.000%`；leg_R `0.098%` / `100.000%`；tail `0.391%` / `100.000%`；chest_ruff `0.391%` / `99.904%`。

## AC-4 — 四色預覽可重現：VERIFIED
- 指令：`corepack pnpm art:preview -- --out-dir 'D:\temp\qa-pr88-previews'`
- 退出碼：`0`；產出四張非空 RGBA PNG，均為 2560×2048：
  - `preview_01_cream.png` — 3,386,080 bytes
  - `preview_02_seal_colorpoint.png` — 3,522,864 bytes
  - `preview_03_blue_gray.png` — 3,181,084 bytes
  - `preview_04_pure_white.png` — 3,473,650 bytes
- 對四張實際輸出各自以 `pngjs` 解碼，確認皆為非空 RGBA、2560×2048；預覽產生目錄不在 Repo。未人工逐張肉眼檢視。
- 全量測試包含 `preview 產出 4 張非空 RGBA PNG`（對四張輸出逐張檢查格式與非空），以及 `純白 #FAF6F0` 公式測試（高光維持 `#FAF6F0`、SrcOver 線稿維持 `#3A281E`）。
- 人工目視檢核屬 `AC-PO-2` PO／協調端範圍，不屬本次獨立 QA 項目；本次 AC-4 的結論限於自動化產出、檔案格式及公式測試證據。

## AC-5 — 型別、全量測試與守門：VERIFIED
- `corepack pnpm typecheck` — 退出碼 `0`。
- `corepack pnpm test` — 退出碼 `0`；63 個測試檔、1,327 項測試全數通過。
- `node scripts/check-shinuan-integrity.mjs` — 退出碼 `0`；`gitignore`、`game-core-purity`、`game-core-runtime-deps`、`master-prd` 均 PASS。

## AC-6 — 紅線與依賴隔離：VERIFIED
- 指令：`gh pr view 88 --json headRefOid,baseRefName,changedFiles,files`
- 退出碼：`0`；`headRefOid` 為 `2b4091829ea6b1d3953757f0a7d074701434aa43`、`baseRefName=master`、清冊回報 60 個變更檔案。
- PR 清冊受限路徑命中數：`docs/PO-step-by-step/` 0、`docs/PRD/` 0、`packages/game-core/` 0、`packages/contracts/` 0、`packages/config-loader/` 0、`packages/storage-json/` 0、`.gitignore` 0、`GEMINI.md` 0。
- 對照 Base SHA 與 Head SHA 的 `packages/game-core/package.json` 依賴區段：新增外部依賴 `0`。

## 隔離、清理與範圍
- 執行 `corepack pnpm install --frozen-lockfile` 成功，退出碼 `0`；lockfile up to date，未改鎖定檔。
- 測試後 worktree 狀態乾淨。`git worktree remove` 因 Windows 回報目錄非空（退出碼 `255`）未能完成實體目錄刪除；worktree 註冊已解除，確認剩餘目錄為本次建立的 QA worktree 後，移除精確路徑 `D:\temp\wt-qa-pr88`，並移除 `D:\temp\qa-pr88-previews`。兩路徑均確認不存在，`git worktree list --porcelain` 僅列出原工作目錄。
- 原工作目錄既有未追蹤 `.qwen/` 未修改、未納入 QA worktree。
- `AC-PO-1`～`AC-PO-3` 為 PO／協調端核對項，不屬本次獨立 QA 範圍，未據此判定 `INCOMPLETE`。
- 本次未修改 Repo、未合併 PR。
- **角色分工：** `Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free / Merge 授權=PO`
- **PR QA 結論留言：** https://github.com/blissjoy/shinuan/pull/88#issuecomment-7349750799
