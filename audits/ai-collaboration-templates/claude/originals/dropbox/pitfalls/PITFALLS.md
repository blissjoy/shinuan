# 拾暖伴伴踩雷紀錄（PITFALLS）

- **建立：** AI Manager（Claude Code），2026-12-09，PO 要求（PR #180 來回 8 輪修正後）
- **用途：** 記錄「實際付出代價」的雷點。之後開發或 QA 類似功能時，派工人用關鍵字 grep 本檔，把相關條目原文附進派工單與 PR 留言，提醒 Dev／Reviewer／QA 先避開。
- **公開安全：** 本檔內容可直接貼到公開 PR，**不得寫入本機絕對路徑、帳號、序號、IP**。

## 使用方式

1. **查：** 依功能關鍵字搜尋標籤行，例如：
   `grep -n -i -E "^標籤：.*(截圖|動畫|android)" D:\Dropbox\ai-bridge\shinuan\pitfalls\PITFALLS.md`
   找到後讀該條目整段（從 `### PIT-` 到下一個 `### PIT-`）。
2. **附：** 開發派工單、Code Review 派工單、QA 派工單的「相關踩雷」一節，貼上相關條目的編號、標題與「對策」。**PR 內文另有 `## QA 注意事項（相關踩雷）` 一節**（由建 PR 的 AI Manager 寫），列出條目編號、標題與「驗收時檢查」，讓獨立 QA 一打開 PR 就看到；之後修正輪若新增相關條目，以 `gh pr edit` 同步更新。沒有相關條目時寫「已查 PITFALLS，無相關條目（關鍵字：…）」。
3. **新增：** 任務出現「同一原因退件 ≥ 2 次」或「花了一整輪才查出根因」時，任務結束前由 AI Manager 新增條目；編號遞增，不刪舊條目（過時的標 `已失效` 並說明）。

## 條目格式

```
### PIT-<三位數> <一句話標題>
標籤：<逗號分隔關鍵字>
- 發生：<任務／PR／輪次、代價>
- 原因：
- 對策：
- 驗收時檢查：
```

---

### PIT-001 畫面判定區寫死像素座標，換方向或解析度就整個落在畫面外
標籤：截圖, 像素, 判定區, ROI, 座標, 方向, 直向, 橫向, 解析度, android, rive, 實機驗收
- 發生：PR #180（#170）。C1／C6 判定區照橫向 2400x1080 截圖寫死；手機改直向 1080x2400 後座標超出畫面，QA R2 才發現，多 1 輪審查＋1 輪 QA。
- 原因：判定區用絕對像素；換方向後貓的位置與大小都變了。
- 對策：判定區以 Rive artboard 座標定義，依實際版面配置（`Fit.Contain`、對齊方式）換算到 App 回報的舞台區域；在 `result.json` 記錄截圖尺寸、方向與實際使用的判定區，並輸出一張標出判定區的佐證圖。
- 驗收時檢查：看佐證圖，確認判定區框在貓的正確部位上。

### PIT-002 判定區超出畫面時程式默默算成 0，看起來像「畫面沒變化」
標籤：截圖, 像素, 判定區, fail-fast, 靜默失敗, 驗收腳本
- 發生：PR #180。像素迴圈以 `min(width, x+w)` 截斷，超界區域變成空集合，深色像素 0、差異 0，結果判成「沒變化」而不是報錯。
- 原因：量測工具沒有檢查自身前提（量測區域有效）。
- 對策：判定區超出截圖、面積為 0、截圖方向與預期不符時，直接判 `FAIL` 並寫明原因（fail-fast）。
- 驗收時檢查：刻意給一個超界判定區或錯方向截圖，確認會 `FAIL` 而不是 `PASS`／沒變化。

### PIT-003 測試環境改變後只重跑出事的項目，其他依賴畫面的項目靜默失效
標籤：環境變更, 重測, 回歸, 方向, 裝置, 實機驗收, 派工範圍
- 發生：PR #180。R4 起手機改直向，修正派工只要求重跑 C4；C1／C6 沒重跑，直到 QA 才發現。
- 原因：派工只針對「當下退件的那一項」。
- 對策：固定區塊 `ENV-RERUN v1`：環境（方向、裝置、解析度、`.riv`、共用函式）一變，所有依截圖判定的項目都重跑；交付摘要列出環境差異與重跑項目。
- 驗收時檢查：比對上一輪與本輪的截圖尺寸／方向，不同就確認全部畫面項目都有新證據。

### PIT-004 手機方向沒有固定，各輪截圖方向不一致
標籤：方向, 自動旋轉, user_rotation, accelerometer_rotation, android, adb, 實機驗收
- 發生：PR #180。R3 橫向、R4 起直向；鎖方向的決定只寫在派工單，沒進 `po-decisions.md`，事後查不到原因。
- 原因：測試前置條件依賴「手機剛好怎麼擺」。
- 對策：驗收腳本開跑前記下 `accelerometer_rotation`／`user_rotation` 原值，暫時鎖直向並**讀回確認為 0/0**（讀回不符就 `FAIL` 中止），結束時（含例外）還原並讀回比對；全部寫入 `result.json`。**不要在 App 永久鎖方向**：會讓「轉向測試」（#122 C5）失效。環境決定一律寫進 `po-decisions.md`。
- 驗收時檢查：`result.json` 有原值、鎖定讀回、還原讀回、是否相符 4 項。

### PIT-005 `adb screencap` 約 1 秒一張，拍不到幾百毫秒的短暫動畫
標籤：截圖, screencap, 錄影, screenrecord, ffmpeg, 眨眼, Trigger, 短暫動畫, 取樣, 漏拍, android
- 發生：PR #180。C1 眨眼多次漏拍；改錄影後 C1 穩定。C6 點擊眨眼仍用截圖連拍，QA R3 三次中一次漏拍判 FAIL，多 1 輪。
- 原因：截圖頻率（約 1 張/秒）遠低於動畫長度（數百毫秒）。
- 對策：短暫動畫一律用 `screenrecord` 錄影＋`ffmpeg` 逐格取樣（只裁判定區）；同一種動畫在不同測項用同一套取樣方式。電腦端需有 `ffmpeg`，寫進 README 前置需求。
- 驗收時檢查：短暫動畫的測項是否仍有「逐張截圖連拍」；有就要求改錄影或說明理由。

### PIT-006 全畫面像素差被 idle 呼吸、尾巴擺動淹沒，直向放大後更嚴重
標籤：像素, 雜訊, idle, 呼吸, 門檻, 全畫面, 動作切換, 直向, rive
- 發生：PR #180 C4，D4～D6 三次裁定。直向時貓佔畫面更大，idle 雜訊 20.8% 高於部分動作差異 9.6%～19.8%，任何門檻都分不開。
- 原因：像素差異無法區分「動畫切換」與「本來就在動的 idle」。
- 對策：門檻以多組 idle 兩兩差異的**上界**校準（`max(0.05%, 1.2 × 上界)`）；幅度小的動作在**規劃階段**就決定改為「讀回值必過＋截圖或錄影目視佐證」，不要等退件才裁定。
- 驗收時檢查：每個畫面判定項目都要寫明是「自動像素判定」還是「目視佐證」。

### PIT-007 雜訊用最大值、動作差異用最小值，統計量不對稱導致不可重現
標籤：像素, 統計, 門檻, 雜訊, 重現性, 驗收腳本
- 發生：PR #180 R3。雜訊取最大兩兩差異、動作取 burst 最小兩兩差異，門檻偏嚴且每次取樣浮動（1.67%→1.94%）。
- 原因：比較的兩邊統計量方向不同。
- 對策：設計判準時，寫明雜訊與訊號各用哪個統計量及理由，請 Reviewer 專門檢查對稱性。

### PIT-008 單次實跑通過不代表穩定
標籤：重現性, 連跑, 穩定性, 實機驗收, 短暫動畫, flaky
- 發生：PR #180。開發各跑 1～2 次通過，QA 連跑 3 次才出現失敗。
- 原因：取樣與時機有隨機性，次數太少看不出來。
- 對策：凡依時機取樣的畫面判定，開發交付前連跑至少 5 次全過（D10），QA 至少 3 次；失敗次數如實記錄，不得挑選結果。

### PIT-009 App 執行中途偶發重啟（PID 改變），原因未查明
標籤：PID, 重啟, crash, android, react-native, metro, 實機驗收
- 發生：PR #180 R3、R7 各 1 次，`crashFatal=0`，重跑未再出現。
- 原因：未查明（可能與 Metro 重載、記憶體或系統回收有關）。
- 對策：驗收腳本前後比對 PID，不一致就判 `FAIL` 並保留 logcat；交付摘要如實記錄，不得略過。同類 FAIL 重複出現時另開調查。

### PIT-010 結束 Metro 時連帶終止 adb server，手機序號跟著改變
標籤：adb, metro, 序號, 無線偵錯, 程序管理, android
- 發生：PR #180 R7 結束後，序號由 `<IP>:<port>` 變成 mDNS 名稱，下一輪派工寫的序號失效。
- 原因：清理程序範圍過大。
- 對策：只結束自己啟動且確認 PID 的程序，禁止 `adb kill-server`；派工單的序號寫「以 `adb devices` 確認」，並核對型號。

### PIT-011 重用輸出目錄時，舊檔案混進本次判定造成錯誤 PASS
標籤：錄影, ffmpeg, 影格, 輸出目錄, 暫存檔, 證據, 重現性, 驗收腳本, 靜默失敗
- 發生：PR #180 R9 → Codex R8 B1。錄影切出的影格固定寫在同一資料夾，`ffmpeg -y` 只覆寫同名檔，不刪多出來的舊影格；判定時讀取資料夾內全部 PNG，舊的閉眼影格可能讓本次判成 PASS。同一輪開發也曾因輸出路徑變數沒展開，6 次證據寫進同一目錄互相覆蓋。
- 原因：驗收腳本假設輸出目錄一開始是空的。
- 對策：取樣或產生證據前先清空專用目錄，或每次執行使用唯一的新目錄，只讀本次產生的檔案；每次執行的 `--out` 目錄要不同，開跑前確認路徑已正確展開。
- 驗收時檢查：用同一個輸出目錄連跑兩次，確認第二次的判定只用到本次檔案（例如核對影格數、時間戳記）。

### PIT-012 Metro 冷啟動首次打包超過腳本載入等待，第一次實機驗證逾時
標籤：metro, 冷啟動, 逾時, logcat, 實機驗收, android, react-native, 環境
- 發生：PR #180 QA R4。新 worktree 剛啟動 Metro，C1 第 1 次在等 App 載入事件時 30 秒逾時（還沒進入判定）；暖機後重跑都通過。
- 原因：Metro 第一次打包需要較長時間，超過腳本的載入等待。
- 對策：實機驗證前先暖機 Metro（例如先開一次 App 確認載入完成，或查 Metro `/status`），再開始正式計次；逾時造成的失敗要標「環境」並保留紀錄，不得刪除。
- 驗收時檢查：失敗原因是否為「載入逾時、尚未進入判定」；是的話確認暖機後重跑結果。

### PIT-013 覆蓋安裝 APK 時，Google Play 安全防護對話框卡住安裝
標籤：apk, adb install, play protect, 安全防護, 安裝, android, 實機
- 發生：PR #180 QA R4。`adb install -r` 時手機跳出「傳送應用程式進行安全檢查」對話框，沒人按就一直卡住。PR #181 QA R1、R2、R4 又因同一原因 `ETIMEDOUT`，0 輪（2026-12-09）。
- 原因：Play 安全防護會掃描側載的 debug APK。每次 build 的 APK 雜湊都不同，所以每次重裝都會再要求上傳檢查。這跟傳輸速度無關（54 MB 傳 2.5 秒就完成）。
- 對策：無人值守 QA 開工前，先確認 S21 已關閉 Play 安全防護「改善有害應用程式偵測」（讀回 `adb shell settings get global package_verifier_user_consent` 應為 `-1`；PO 已於 2026-12-09 關閉）。沒有關閉時，就要有人在手機旁按掉對話框。沙盒內（QA 第二部分）無法啟動 ADB daemon，不要排在那裡補跑實機。Copilot 看不到手機畫面，不得在報告寫「未觀察到對話框」。
- 驗收時檢查：安裝步驟若逾時，用 `adb logcat -d | grep -E "upload_requested=true|PlayProtectDialogsActivity"` 確認是不是這個對話框造成的。

### PIT-014 修正時只盯著當輪退件項目，漏做 PO 裁定或改壞先前已落實的裁定
標籤：po-decisions, 裁定, D 項, 修正輪, 回歸, 退件, code review, 交付摘要
- 發生：PR #180（#170）共 9 輪 Codex 審查，其中 5 輪退回；每一輪的 Blocking 都出在該輪新改的程式。R4：修 R3 門檻時拿掉 D6 規定的 C4 ROI；R6：D8 要求「讀回不符就判 FAIL」只做了一半。各多 1 輪審查。
- 原因：修正派工只寫當輪退件項目，Developer 沒有對照 `po-decisions.md` 全部 D 項，也沒有檢查修改有沒有影響先前裁定。
- 對策：固定區塊 `DECISION-TRACE v1`：交付摘要附「D 對照表」（D 編號 → 落實位置 → 狀態），修正不得改壞先前 D 項的落實內容，需要改就先請 PO 裁定；審查依 `po-decisions.md` 逐條核對。審查端另有 `REVIEW-COMPLETE v1`：一次列完，增量審查也要檢查呼叫端，漏列的要標「前輪漏列」。
- 驗收時檢查：交付摘要有沒有 D 對照表；抽查標「已做」的 D 項是否真的在指定位置。

### PIT-015 驗收只看讀回值，漏掉 Rive 換圖其實沒有顯示
標籤：rive, 換圖, referenced asset, ImageAsset, 截圖, 目視, 讀回, 實機驗收, android
- 發生：PR #181（#125）。QA R5 判 `PASS`（讀回值、合成比對 `equal:true`、`riveInstances` 全部正常），但截圖上的貓只有 `.riv` 內建臉部線條，17 張槽位 PNG 都沒有顯示；PO 看截圖才發現，多了 R7～R10 共 4 輪修正與審查。
- 原因：`@rive-app/react-native` 0.5.18 新 Runtime 只解析 `sourceUrl`／`sourceAssetId`／`sourceAsset`，傳入 `{ image: RiveImage }` 會被**靜默略過**（沒有警告，`AssetLoader` 也沒有 log）。驗收依 PIT-006／D1 只用讀回值判定，畫面只當佐證，所以沒有任何自動檢查會失敗。
- 對策：①換圖一律採用 spike 已驗證的 `{ sourceUrl: 'file://…', type: 'image' }`。②實機驗收時，以 logcat 的 `Registering IMAGE asset` 行數等於槽位數作為佐證。③Home 截圖**必須目視**確認圖片圖層（毛皮、眼睛、鼻子）有出現，QA 派工單列為必驗項目；若要改成自動門檻（例如舞台區域非底色像素比例），需由 PO 裁定，因為會動到 D1 的判準。
- 驗收時檢查：親自開啟每一輪的 Home 截圖，看得到圖片圖層才算通過；只看得到線條就判 `FAIL`。

### PIT-016 以 CommandLine 路徑判別 Metro，相對路徑啟動時比對不到
標籤：metro, PID, 程序管理, worktree, CommandLine, 實機驗收
- 發生：PR #181 QA R7。派工單要求只結束 CommandLine 含 worktree 路徑的 Metro，但 Metro 主程序是用相對路徑啟動的，比對不到；QA 改用子程序反查，才確認是自己啟動的程序。同一輪，`git worktree remove --force` 遇到 `Filename too long`，磁碟上留下殘留目錄。
- 對策：啟動 Metro 時記錄 PID，並以 `--cwd` 或絕對路徑啟動，讓 CommandLine 帶有 worktree 路徑；QA worktree 放在路徑較短的目錄（例如 `D:\T\qa-181`）。清理失敗時照實記錄，由協調端以支援長路徑的方式刪除。

### PIT-017 verify-s21 的 read 回傳過長被 logcat 截斷，誤判舞台未就緒
標籤：verify-s21, read, logcat, 截斷, 逾時, 舞台未就緒, stageTiming, 實機驗收, android, 環境
- 狀態：**已修正（PR #189，2026-12-10 合併，merge commit `a7773f3`）**。自合併起下方例外流程失效，之後任何 PR 不得再引用；從 `a7773f3` 之後的 master 切出的任務一律照一般標準判定（#186 po-decisions D6，AI Manager 2026-12-10 更新）。
- 發生：PR #185（#183）開發自測，`verify-s21` 連續 3 次逾時 FAIL；手動 deep link 讀回與 sleep／wake 截圖目視都正常，多花一整輪查根因。
- 原因：#182（PR #184）新增的 `stageTiming.duringStageLoad` 輪詢紀錄沒有筆數上限；舞台載入慢時 `read` 整行超過 logcat 單行約 4 KB 上限而被截斷（實測 4101 字元），腳本 `JSON.parse` 失敗。只在慢載入時發生，**偶爾通過不代表已修好**。
- 對策：#186 限制筆數並精簡 `read`。修正合併前，切自 `a15d692`（含）之後、#186 合併前的任務，遇到 `verify-s21` 逾時走以下例外流程。
- 驗收時檢查（#186 合併前）：`verify-s21` 逾時時，先看 logcat 中 `read` 那行是否在約 4 KB 處斷掉；是的話改以 deep link 逐一讀回各動作並附截圖目視佐證，報告標示「環境（PIT-017）」，不判產品 FAIL。斷行特徵不符時照一般 FAIL 處理。

### PIT-018 verify-s21 截 kitten-card 前固定等 800 ms，慢裝置可能截到載入中
標籤：verify-s21, kitten-card, 卡牌, KittenCard, 截圖, 800ms, onLoad, cardsDone, litter, 實機驗收, android
- 狀態：**已修（PR #195 合併，master `0a8c644`，2026-12-11；Issue #194）**。`verify-s21` 改輪詢 `compose.cardsShown`（卡牌 `<Image onLoad>`，以 kittenId 去重）≥ 小貓數，不再固定等 800 ms；基準早於 `0a8c644` 的分支仍適用下方「修正前」檢查。
- 發生：PR #191（#190）D21 新增卡牌截圖；`cardsDone` 只代表卡牌圖已合成寫檔，不代表畫面已顯示，腳本再固定等 800 ms 才截圖（Codex R2 Non-blocking 1）。S21 上開發 5 輪、QA R3 3 輪都通過。
- 風險：較慢裝置或手機忙碌時可能截到載入中轉圈，QA 目視判 FAIL（誤判 FAIL，不會誤判 PASS），白跑一輪。只影響驗收腳本，App 本身沒有這段等待。
- 對策：`KittenCard` 的 `<Image onLoad>` 回報已顯示張數（debug `read` 新增欄位），`verify-s21` 改輪詢該數字 ≥ 小貓數再截圖，移除固定 800 ms。
- 驗收時檢查（修正前）：kitten-card 截圖出現載入中時，先標「環境疑似（PIT-018）」並重跑該輪確認，再決定判定。

### PIT-019 pnpm 結構下 React Native Gradle 外掛找不到 hermesc，measure／release 建置失敗
標籤：hermesc, hermes, gradle, pnpm, assembleRelease, assembleDebug, debug, measure, release, 建置, android, 環境, QA, AC 設計
- 狀態：**已修（PR #193 合併，master `018f789`，2026-12-11）**。兩個 App 的 `app/build.gradle` 建置時以 node 從 react-native 解析它自己的 hermes-compiler，Windows 傳相對路徑（避開含空白路徑被 `cmd /c` 截斷）。**合併後的 master 建置 measure／release 一律不得再加 `-I` init 腳本**；派工單與 QA 指令不要再寫下方「修正前」對策。
- 合併後仍要注意：建置需要 node 在 PATH（PIT-020）；建置輸出應出現 `hermesc resolved:` 一行，路徑版本要等於 react-native 宣告的 hermes-compiler 版本。**`hermesc resolved:` 只會出現在 measure／release 建置**（`hermesCommand` 延遲求值，只有打包 JS 才解析）；debug 建置沒有這行是正常的，派工單不得把它列為 debug 建置的預期（PR #195 QA R1 因此誤判 `INCOMPLETE`、多跑 1 輪，D9）。基準早於 `018f789` 的分支仍需舊對策。
- 發生：PR #191 QA R1 判 INCOMPLETE：派工單的 Gradle 指令漏加初始化腳本，measure 版在打包 JS 時找不到 hermesc。主工作區不加腳本實跑同樣失敗，master 本來就有此問題（非該 PR 造成）。
- 對策（修正前，已停用；只適用基準早於 `018f789` 的分支）：建置 measure／release 版的派工單，Gradle 指令一律加 `-I D:/Temp/shinuan-perf-182-dev/hermes-init.gradle`（PERF-02 PO 核准的 Repo 外腳本）。debug 版不需要。
- 根治：在 Repo 的 Android 建置設定明定 hermesc 路徑，乾淨 checkout 不靠外部腳本就能建置。

### PIT-020 Android 建置在 settings.gradle 就需要 node（autolinking），無 node 模擬測試會提早失敗
標籤：node, autolinking, settings.gradle, gradle, android, 建置, AC 設計, QA, 失敗路徑
- 狀態：既有限制（PO 2026-12-11 D9 接受，不處理）。
- 發生：PR #193 Copilot QA R1 判 INCOMPLETE。QA 在全新 worktree 先以 PATH 不含 node 建置，`settings.gradle` 的 `autolinkLibrariesFromCommand()` 沒有 autolinking 快取時會先呼叫 node，在 `settings.gradle:3` 就失敗，沒走到 `app/build.gradle` 要驗的錯誤路徑；連 debug 也失敗。開發自測先成功建置過（已有快取）才跑，所以結果不同。
- 對策：要驗 `build.gradle` 內「找不到 node」的錯誤路徑時，先以 PATH 含 node 完成一次建置產生 autolinking 快取，再拿掉 node 建置；派工單要寫明這個順序。不得把「全新 checkout 無 node 時 debug 成功」當預期值。
- 驗收時檢查：失敗訊息的位置（`settings.gradle` 還是 `app/build.gradle`）要寫進報告，位置不對不能當作錯誤路徑已驗證。

### PIT-021 Copilot QA 執行中跑效能測試，CPU 被佔用導致 TC-B1-04 超過門檻
標籤：效能, perf, cat-compositor-perf, TC-B1-04, CPU, Copilot, QA, 誤判
- 狀態：環境限制（PO 2026-12-11 #179 D8 例外裁決，不修改門檻）。
- 發生：PR #207 Copilot QA R1 跑全量測試時，既有 `tests/integration/cat-compositor-perf.test.ts` TC-B1-04 中位數 23.6 ms（門檻 < 20 ms）判 FAIL；該檔與受測實作都不在 PR 異動內。QA 結束後於主工作區與同一 worktree 各重跑 2 次皆通過，研判為 Copilot 本身佔用 CPU。
- 對策：PR 未改動合成器／效能相關程式時，派工單要註明 TC-B1-04 屬既有效能測試；QA 遇到只有此項超標時，先單獨重跑該檔 2 次（不並行其他工作），兩次結果都寫進報告，再判定。不得自行放寬門檻。
- 驗收時檢查：報告要寫出效能測試是在全量測試中跑還是單獨重跑，以及當時有無其他重負載工作（見重負載不可並行規則）。

### PIT-022 QA worktree 中 `.claude/agents/` 被刪
標籤：worktree, QA, .claude, agents, Copilot, 清理, git worktree remove
- 狀態：根因線索已出現（#200、#207、#208 各發生一次）。#208（PR-2 QA，2026-12-11）QA 清理前 `git status --short` 為空，第二部分在沙盒內執行 `git worktree remove --force` 回報 `Invalid argument` 失敗後，worktree 才出現 `.claude/agents/` 4 檔刪除。研判是沙盒內的 remove 刪到一半失敗所致，並非 QA 測試本身造成。
- 發生：Copilot QA 結束後，QA worktree 的 `.claude/agents/` 被刪除，`git worktree remove` 因有異動而拒絕，需 PO 核准 `--force`；殘留資料夾因 node_modules 未刪淨，要 PO 手動刪除。
- 對策：QA 結束後先 `git -C <worktree> status --short` 確認異動；只有 `.claude/agents/` 被刪、且無其他異動時，呈報 PO 核准 `git worktree remove --force`，再確認資料夾已清除。不得在主工作區執行還原指令。
- 驗收時檢查：QA 報告要記錄結束時 worktree 的 `git status --short`；出現非 QA 產生的刪除時要揭露，不得當作 PR 內容。

### PIT-023 重負載測試案例沒有明定時限，全量執行時逾預設 20 秒
標籤：vitest, testTimeout, 時限, 逾時, 120_000, beforeAll, cat-compositor, 資產池, 全量測試, 測試撰寫
- 發生：#209（PR #210，修正 commit `5957fc6`）`beforeAll` 載入資產池未設時限；#212（PR #216 Copilot QA R1，2026-12-12）`tests/unit/cat-compositor-warning-predictor.test.ts` 的 `beforeAll` 已設 120 秒，但逐一實際合成的三個測試案例本身沒設，沿用 `vitest.config.ts` 的 `testTimeout: 20_000`；單獨執行約 6 秒可過，全量並行時逾時。開發自測全量剛好在 20 秒內，屬時好時壞，由 QA 抓到。
- 對策：載入完整資產池、逐一合成或掃描大量組合的測試，**`beforeAll` 與每個重負載 `it` 都要明定時限**（慣例常數 `HEAVY_TIMEOUT = 120_000`）。派工包寫測試要求時，要寫「載入步驟與重負載測試案例本身都要設時限」，不能只寫載入步驟。
- 驗收時檢查：新增測試檔中呼叫 `loadCatAssetPoolFromDirectories`、`composeCatParts` 迴圈或夾具全量比對的 `beforeAll`／`it`，是否都帶第二個時限參數；全量測試逾時項目要附單獨執行的耗時。

### PIT-024 組合姿勢只用「有沒有蓋住脖子口」判定頭部位置，頭壓在胸口上也算通過
標籤：Rive, scene.rml, 姿勢, belly_roll, 頭部錨點, neck, 目視驗收, 預覽, 畫布邊界, 美術
- 發生：#260（PR #296）`belly_roll` 頭部連續兩輪目視退件（R1 頭身分離、R2 頭壓胸口像前傾）。R2 以「脖子口完全被頭覆蓋」自評通過，但頭整個疊在胸口與前爪上方，沒有接在身體原稿左上方的脖子平切面；改往左下移後左耳又超出畫布左緣。
- 對策：調整組合姿勢的頭部位置時，先單獨打開該姿勢的身體原稿（`fur_base`）找出脖子切面，以切面中心與斜度當錨點；頭應順著身體軸線接在切面外側，下巴不得壓在胸口。位置大改時先出 2～3 組候選給 PO 挑，不要直接 commit。頭移動後檢查耳朵、尾巴是否超出 1024 畫布；超出時以 `pelvis` x 整體平移置中，不得改頭身相對位置。
- 驗收時檢查：預覽中兩隻前爪完整露出、脖子切面無外露、頭沒有前傾壓胸；6 種花色的耳尖與尾巴都在畫布內。
