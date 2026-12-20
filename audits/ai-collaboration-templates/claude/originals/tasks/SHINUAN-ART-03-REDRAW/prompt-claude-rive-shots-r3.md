> **署名：** 派工單｜Claude Code（AI Manager）｜模型 claude-opus-5-5｜2026-12-20 21:25（台北時間）

# SHINUAN-ART-03-REDRAW（#260／PR #296）補證據：belly_roll Rive 實際執行截圖（只產證據，不改 Repo）

## 基準
- 派工包：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\task-package.md`
- PO 裁定：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`（D06、D10、D11）
- 獨立 worktree：`D:\Temp\shinuan-art-03-redraw`，分支 `art/issue-260-pose-redraw-pawpad`，Head `47c70a951984ec8a3ac16b77d5272384d34d7c79`
- Code Review 首輪意見（Non-blocking 1）：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\review\codex-review-r1.md`

## PO 核准範圍（2026-12-20 對話）
用 Rive 實際執行 `assets/rive/shinuan_cat_core.riv`（Head 上的版本），產生以下截圖，作為 D06 的 Rive 執行畫面證據：
1. 進入翻肚（`local_belly_roll`）狀態後的畫面，至少 frame 0 與 frame 60 各一張。
2. 從翻肚切回 idle 後的畫面（切回後至少前進 30 frame 以上再截）。
3. 對照組：從未進入翻肚的 idle 同 frame 截圖一張。

## 作法限制
- 先查 Repo 既有工具能否達成：`scripts/rive-build.mjs`（`screenshot` 指令）、`scripts/rive-databind-probe.mjs`（以參數設定 ViewModel 後截圖）、`assets/rive/` 的 ViewModel 屬性定義。可以用既有 CLI 參數的話直接用。
- 既有工具做不到時，可在 `D:\temp_claude\` 寫臨時腳本（不入 Repo）呼叫同一個 Rive CLI；**不得修改 Repo 任何檔案**，不得重編 `.riv`。
- 若必須修改 Repo 或安裝任何套件才能做到，停工，把原因與可行選項寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\blocked-questions.md`（新增一節，第一行署名），不得自行繞道。
- 輸出到 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\rive-screenshots-r3\`；不得覆寫 `dev\previews\` 其他既有檔案。

## 判讀（只記錄觀察）
用 Read 工具親自看每張截圖，記錄：截圖尺寸；翻肚畫面中頭的位置與角度、耳朵與尾巴是否在畫布內、前爪是否露出、脖子切面是否外露；切回 idle 後整隻貓的水平位置是否與對照組相同（可用像素邊界比對，寫出數值）。

## 紅線
- 不得 git add、commit、push；不得 `git stash`、`checkout`、`restore`、`reset`、`clean`、`rebase`。
- 不得動主工作區 `D:\Joy codes\shinuan\`；任何搜尋排除 `docs/PO-step-by-step/`。
- Bash 指令一行一個，不用 `;`、`&&`。

## 回報
寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\rive-screenshots-r3\README.md`（第一行署名，模型寫實際模型）：使用的工具與完整指令、每張截圖檔名與對應狀態／frame、尺寸、上述觀察與比對數值、結果分級（`VERIFIED`／`PARTIALLY VERIFIED`／`UNVERIFIED`）。最後回覆 3 行以內。
