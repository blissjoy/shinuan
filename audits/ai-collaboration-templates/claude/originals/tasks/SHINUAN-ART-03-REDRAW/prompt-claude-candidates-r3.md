> **署名：** 派工單｜Claude Code（AI Manager）｜模型 claude-opus-5-5｜2026-12-20（台北時間）

# SHINUAN-ART-03-REDRAW（#260／PR #296）R3 前置：belly_roll 頭部位置 3 組候選預覽（只出圖）

## 基準
- 派工包：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\task-package.md`
- PO 裁定：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`（D01～D09）
- 獨立 worktree：`D:\Temp\shinuan-art-03-redraw`，分支 `art/issue-260-pose-redraw-pawpad`，Head `226d8e096cba4f2fffb8437779be81e00bb6e01a`
- PO 標註圖（紅框為 PO 指定的頭部大致位置）：`D:\Temp\claude\9845db857e777eb0\8e83e519-3a08-4872-8744-415448bdfa30\images\1.png`

## PO 核准範圍（2026-12-20 對話）
PO 目視 R2 `sheet_belly_roll.png` 後退件：頭壓在胸口上，沒有接在身體原稿左上方的脖子口（平切面），看起來像沒有脖子。
PO 核准**先出 3 組候選預覽供 PO 挑選，只出圖，不改 Repo**。調整對象只有 `local_belly_roll` 的 `neck`（`scene.rml` `objectId="0:13"`）在 frame 0 的 x／y／rotation。

| 候選 | x | y | rotation（rad） | 說明 |
| --- | --- | --- | --- | --- |
| A | -120 | -235 | -0.40 | 對齊 PO 紅框 |
| B | -140 | -250 | -0.37 | 對齊身體原稿脖子切面的斜度 |
| C | -160 | -265 | -0.37 | 沿身體軸線再往左上 |

（R2 現值：x -40、y -252、rotation -0.45）

## 工作內容
1. 預覽腳本：`D:\temp_claude\preview-art03.ts`（argv：`<輸出資料夾> <x> <y> <rotation>`，第 2～4 個參數套到 belly_roll 的 neck）。在 worktree 目錄以 `node_modules/.bin/tsx` 執行，**不得修改此腳本**。
2. 三組分別輸出到 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\candidates-r3\A\`、`B\`、`C\`。腳本會一併產生其他姿勢的檔案，在這三個資料夾內只保留 `pose_belly_roll__*.png` 與 `sheet_belly_roll.png`，其餘刪掉（只能刪自己這次產生的檔案）。
3. 另寫一支小腳本（放 `D:\temp_claude\`，不入 Repo）產生對照圖 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\candidates-r3\compare_belly_roll_r3.png`：3 欄（左到右 A、B、C）× 2 列（上 `colorpoint`、下 `calico`），每格用各候選的 `pose_belly_roll__<花色>.png`。可用 worktree 內 `packages/cat-compositor/src/node` 的 `encodePng`；需要解碼 PNG 時，只能用 worktree 已安裝的套件，**不得安裝任何套件**。
4. 用 Read 工具親自看對照圖與三張 `sheet_belly_roll.png`，逐組記錄：
   - 脖子切面（身體左上的平面）有沒有被頭完整蓋住、有沒有露出縫或階梯；
   - 頭有沒有壓到兩隻前爪；
   - 頭是否接在身體軸線的左上端，有沒有脖子相連的感覺；
   - 頭有沒有超出畫布被切掉。
   只記錄觀察，不替 PO 選。某組明顯露出切面或被畫布切掉時，可另加一組修正版（例如 `A2`），同樣輸出並寫明實際數值，原本的 A／B／C 也要保留。

## 紅線
- 不得修改 Repo 任何檔案（含 `scene.rml`、`.riv`）；不得 git add、commit、push；不得 `git stash`、`checkout`、`restore`、`reset`、`clean`。
- 不得動主工作區 `D:\Joy codes\shinuan\`；不得存取 `docs/PO-step-by-step/`。
- 不得覆寫 `dev\previews\` 底下既有的檔案（只能寫 `candidates-r3\`）。
- Bash 指令一行一個，不用 `;`、`&&`。

## 回報
寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\candidates-r3\README.md`（第一行署名，模型寫實際模型）：每組的實際 x／y／rotation、輸出檔清單、上述 4 點觀察、實際執行的指令與結果。最後回覆 3 行以內。
