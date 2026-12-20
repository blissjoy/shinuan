> **署名：** Developer 子代理｜模型 claude-sonnet-5-5｜2026-12-20（台北時間）

# belly_roll 頭部位置 R3 候選預覽（只出圖，未改 Repo）

基準：worktree `D:\Temp\shinuan-art-03-redraw`，Head `226d8e096cba4f2fffb8437779be81e00bb6e01a`。調整對象：`local_belly_roll` 的 `neck`（`objectId="0:13"`）frame 0。R2 現值 x -40、y -252、rotation -0.45。

## 候選數值與輸出檔
| 候選 | x | y | rotation(rad) | 資料夾 |
| --- | --- | --- | --- | --- |
| A | -120 | -235 | -0.40 | `A\` |
| B | -140 | -250 | -0.37 | `B\` |
| C | -160 | -265 | -0.37 | `C\` |

每個資料夾內檔案：`pose_belly_roll__{solid,colorpoint,tabby_mackerel,bicolor_tuxedo,calico,starry_rare}.png`（6 張）與 `sheet_belly_roll.png`，共 7 檔。對照圖：`compare_belly_roll_r3.png`（3 欄 A/B/C × 2 列 colorpoint/calico，縮 1/2，白底合成顯示）。未追加修正版（無明顯露出切面或被切掉）。

## 觀察（只記錄，不替 PO 選；以 Read 目視，解析度有限）
1. 脖子切面是否被頭完整蓋住
   - A：頭下緣蓋在身體左上，未見明顯縫或階梯；頭下緣與身體交界處在左下側仍可見頭圓弧與身體輪廓的銜接線。
   - B：與 A 相近，頭略往左上，交界處未見露出平切面。
   - C：頭最靠左上；頭下緣與身體之間最「分離」，交界處可見頭圓弧壓在身體上，未見階梯，但頭與身體的重疊量為三組最小。
2. 頭是否壓到兩隻前爪
   - A：頭下緣靠近但未蓋住上方前爪，右上前爪完整可見；左側前爪可見。
   - B：兩隻前爪皆完整可見，頭下緣離爪最近約略相切。
   - C：兩隻前爪皆完整可見，頭離爪最遠。
3. 頭是否接在身體軸線左上端、有無脖子相連感
   - A：頭在身體左上方，頭中心略偏身體軸線的上方（較「疊在胸口上」的感覺仍存在）。
   - B：頭落在軸線左上端，接合感介於 A 與 C。
   - C：頭沿軸線最往左上，視覺上最像頭從身體左上端長出，但因頭與身體重疊較少，頭看起來有點「浮」在身體上。
4. 頭是否超出畫布
   - A、B：左耳完整，距左邊界有餘裕，頂部耳尖完整。
   - C：左耳距畫布左緣最近（單格內約 15px／512 的縮圖座標），未被切掉，但餘裕最小。
   - 三組皆無被切掉的部位。

## 實際執行指令與結果
```
node_modules/.bin/tsx D:/temp_claude/preview-art03.ts <candidates-r3>/A -120 -235 -0.40   -> done
node_modules/.bin/tsx D:/temp_claude/preview-art03.ts <candidates-r3>/B -140 -250 -0.37   -> done
node_modules/.bin/tsx D:/temp_claude/preview-art03.ts <candidates-r3>/C -160 -265 -0.37   -> done
find A B C -type f ! -name 'pose_belly_roll__*.png' ! -name sheet_belly_roll.png -delete  -> 每組剩 7 檔
node_modules/.bin/tsx D:/temp_claude/compare-art03-r3.ts   -> 1024 1024 1536 1024（對照圖 1536x1024）
```
對照圖腳本：`D:\temp_claude\compare-art03-r3.ts`（用 worktree 的 `decodePng`/`encodePng`，未安裝任何套件）。未修改 Repo、未動 git、未覆寫 `dev\previews\` 既有檔案。

開發預覽目視不等於 QA PASS。
