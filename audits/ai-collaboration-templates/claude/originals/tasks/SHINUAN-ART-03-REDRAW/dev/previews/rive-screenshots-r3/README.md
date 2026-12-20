> **署名：** 證據報告｜Claude Code Developer 子代理｜模型 claude-sonnet-5-5｜2026-12-20（台北時間）

# SHINUAN-ART-03-REDRAW（#260／PR #296）belly_roll Rive 實際執行截圖（R3）

基準：worktree `D:\Temp\shinuan-art-03-redraw`，Head `47c70a951984ec8a3ac16b77d5272384d34d7c79`。未修改 Repo、未重編 `.riv`、未 git 寫入。

## 工具與指令
- 工具：Rive CLI `~/.rive/bin/rive.exe`（Repo 既有 `rive-build.mjs screenshot` 不支援 `--data`，故直接呼叫同一 CLI；無臨時腳本）。
- 來源：CLI 從 RML 專案 `assets/rive/shinuan-cat-rml`（Head）即時建置（built 867632 bytes, 0 errors, 0 warnings）執行，**並非直接載入 `shinuan_cat_core.riv`**（CLI 只接受專案目錄；RML 為該 .riv 的來源）。此點為本證據的限制。
- ViewModel：`CatMainVM.localMotionIndex`；LocalPhysics 層 `localMotionIndex=5` 轉入 `local_belly_roll`（animationId 0:644），回 0 切回 idle（`0:364`）。
- 指令（`P=assets/rive/shinuan-cat-rml`，輸出目錄為本資料夾）：
  - `rive $P --screenshot=belly_f000.png --data=localMotionIndex=5 --advance=0`
  - `rive $P --screenshot=belly_f001.png --data=localMotionIndex=5 --advance=1`
  - `rive $P --screenshot=belly_f060.png --data=localMotionIndex=5 --advance=60`
  - `rive $P --screenshot=idle_after_belly_f030.png --data=localMotionIndex=5 --advance=60 --data=localMotionIndex=0 --advance=30`
  - `rive $P --screenshot=idle_after_belly_f060.png --data=localMotionIndex=5 --advance=60 --data=localMotionIndex=0 --advance=60`
  - `rive $P --screenshot=idle_after_belly_f090.png --data=localMotionIndex=5 --advance=60 --data=localMotionIndex=0 --advance=90`
  - `rive $P --screenshot=idle_control_f060.png --advance=60`
  - `rive $P --screenshot=idle_control_f090.png --advance=90`

## 截圖清單（全部 1024x1024，背景 RGB 29,29,29）
| 檔名 | 狀態 |
| --- | --- |
| belly_f000.png | 進入翻肚、advance 0 |
| belly_f001.png | 進入翻肚、advance 1（與 f000 像素邊界相同） |
| belly_f060.png | 進入翻肚、advance 60 |
| idle_after_belly_f030.png | 翻肚 60 幀後切回 idle，再前進 30 |
| idle_after_belly_f060.png | 同上，前進 60 |
| idle_after_belly_f090.png | 同上，前進 90 |
| idle_control_f060.png | 對照組：未進翻肚 idle，advance 60 |
| idle_control_f090.png | 對照組：未進翻肚 idle，advance 90 |

## 觀察（親自 Read 檢視 belly_f000、belly_f060、idle_after_belly_f030、idle_control_f090；其餘以像素比對）
- 翻肚 frame 0：頭在畫面左上、向左下傾（約 20 度內，臉朝左下），頭中心約 (370,430)；身體往右下斜躺；兩耳皆在畫布內（左耳最左 x=46，距邊 46 px）；尾巴在右下，尾端 x≈917，皆在畫布內；兩隻前爪露在肚子上；兩隻後腳露出；頭與身體相接處（頭下緣）被頭部遮蓋，未見脖子切面外露。
- 翻肚 frame 60：整體略右移上移，頭仍向左傾；耳（左耳 x≥88）、尾（x≤891、y≤963）皆在畫布內；前爪仍露出；無脖子切面外露。
- 非背景像素邊界（x0,y0,x1,y1）：belly_f000 = (46,165,917,915)；belly_f060 = (88,135,891,963)。
- 切回 idle：貓回到坐姿；與對照組比對（差異 >12 灰階）：
  - after_f030 邊界 (191,146,945,907)、中心 x=568.0，對照 idle f090 同為 (191,146,945,907)、568.0；差異像素 6。
  - after_f060 邊界 (192,138,946,912)、中心 x=569.0，對照 idle f060 同；差異像素 1711（約 0.16%，呼吸／眨眼相位細微差）。
  - after_f090 邊界 (191,123,950,916)、中心 x=570.5（對照 f090 為 568.0；因 f090 之外後續相位，邊界差 ≤3 px，屬 idle 呼吸擺動）。
  - 結論：切回 idle 後水平位置與對照組相同（左右邊界差 0 px，f090 僅 ≤3 px 擺動）。
- 另：belly_f000 與 idle 對照差異像素 348747（姿勢確實切換）。

## 限制
- advance 0／1 與 f060 的「frame」以自進入翻肚的 advance 數計，CLI 的 `--advance` 為 60fps 影格。
- 畫面為 CLI 無頭渲染（headless），非 App 實機；來源為 RML 專案而非已發佈 `.riv`。

## 結果分級
**PARTIALLY VERIFIED**（翻肚與切回 idle 的 Rive 執行畫面皆已產生並比對；但執行來源為 Head 上的 RML 專案而非 `.riv` 本體）。本自測不等於 QA PASS。
