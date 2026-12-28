# 拾暖伴伴 Android 垂直切片（android-vertical-slice）

SHINUAN-VS-ANDROID-01（Issue #125）。RN 0.88.1 + `@rive-app/react-native` 0.5.18，套件名 `com.shinuan.vslice`。
流程：配對預覽 → 生一胎 → 看小貓 → 命名領養 → Home（Rive 舞台；圖示工具列：換水／放食物／玩具／出門玩，直接點貓摸牠）。

## 前置需求

- Node 與 `corepack pnpm`（先在 repo 根目錄 `corepack pnpm install --frozen-lockfile`）。
- Android SDK 的 `adb`（依序取環境變數 `ADB`、`ANDROID_HOME`／`ANDROID_SDK_ROOT` 下的 `platform-tools`、PATH）；一支實機（腳本預期型號 `SM_G9980`，S21），開啟 USB／無線偵錯並已授權。
- `ffmpeg`（PATH 內，或以環境變數 `FFMPEG` 指定路徑；驗證腳本用它從錄影擷取影格）。
- debug APK：`corepack pnpm --filter @shinuan/android-vertical-slice build:debug`，產物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

## 啟動

debug APK 的 JS 由 Metro 提供：

```
corepack pnpm --filter @shinuan/android-vertical-slice start --port 8081
```

腳本會自動執行 `adb reverse tcp:8081 tcp:8081`。

## S21 實機驗證腳本

```
node apps/android-vertical-slice/scripts/verify-s21.mjs --runs 5 --out <輸出基底目錄> [--apk <路徑>] [--skip-install] [--metro-port 8081] [--stress-reads N]
```

- 參數皆可省略：`--runs` 預設 5，`--out` 預設 `apps/android-vertical-slice/build/verify-s21/<時間戳>`。
- 每輪輸出到獨立目錄 `<out>/run-NN/`（`result.json`、截圖、錄影、影格），另有 `<out>/summary.json`；失敗輪另存 `logcat-on-failure.txt`。
- 流程：偵測裝置（必須恰好一台 `SM_G9980`）→ 檢查 Metro → 暫鎖直向並讀回、結束時還原 → 安裝 → 每輪冷啟動，依序驗證 reset／配對／領養／舞台載入／摸頭=5／餵食=4／睡眠=3／醒來=0／喝水（文字回饋、維持 0）／重置釋放，並比對前後 PID。
- 小貓卡牌截圖（`kitten-card`）前不使用固定等待：App 於卡牌 `<Image>` 真正 `onLoad` 後回報 `read` 的 `compose.cardsShown`（以 kittenId 去重、`reset` 歸零、`onError` 不計入），腳本輪詢至其 ≥ 小貓數才截圖，60 秒逾時判 FAIL（#194）。
- 結束碼：0 全部通過、1 至少一輪失敗、2 前置條件不足（無裝置、型號不符、Metro 未啟動、缺 ffmpeg 等）。
- 不會呼叫 `adb kill-server`。

## R1 每日 3 胎、本機存檔與測試工具（#212 PR-3）

- 領養資料來源為執行期 Game Core（`CORE-SIM`），不再使用夾具；畫面顯示「今日剩餘 n／3 胎」（測試模式時為「今日胎數：不限（測試模式）」），有待領養胎時可由「繼續上次那一胎」接續。
- 育種紀錄存在手機本機（`@react-native-async-storage/async-storage` 2.2.0，鍵值見 `ADOPTION_SESSION_STORAGE_KEY`）。這是垂直切片的 R1 紀錄，不是正式存檔；不改正式存檔格式，與正式存檔的併入留待後續（ADR-007）。
- 時間取樣由 Kotlin `ShinuanClockModule`（`NativeModules.ShinuanClock.sample()`：牆鐘、開機後經過時間、bootId）提供，JS 於 `await sample()` 回來之後才取得時區（非同一 tick，只在夏令時邊界有差，台灣不受影響）；用於調快偵測（ADR-007 §2.4）。
- 測試工具（測試模式、清除育種紀錄；診斷面板的 seed 按鈕只在測試工具旗標開啟、且位於選父母或配對預覽步驟時可按，按下只記住 seed；有待領養胎時直導育兒房，中控台不會同時存在待領養胎）只在 debug 與 measure 建置可用，旗標為 `BuildConfig.SHINUAN_TEST_TOOLS`（release 為 false）；測試模式開啟時全 App 顯示橫幅。不使用 `__DEV__` 判斷。
- 新增 deep link：`r1-status`（唯讀）、`r1-test-mode`（`value=on|off`）、`r1-clear`、`litter-digest`；`r1-test-mode`、`r1-clear` 在測試工具旗標為假時回 `TEST_TOOLS_DISABLED`（deep link 入口只在 debug 與 measure 建置的 manifest 註冊，正式 release 沒有入口）。非測試模式下 deep link 產生的一胎也會消耗當日額度，腳本需先開啟測試模式（`verify-s21.mjs`、`measure-stage-load.mjs` 會自動開啟並於結束還原、回讀）。
- `scripts/verify-r1-s21.mjs`：以 `tsx` 執行的輔助腳本，比對裝置 `litter-digest` 與 Node 重算值並驗證強制停止、重啟後存檔往返（需實機；結束碼 0 通過、1 失敗、2 前置條件不足）。
- 已知限制（ADR-007）：
  - L-1 重開機後無法比對（已接受）；之後調回正確時間會被既有回撥規則鎖住，直到真實時間追上。
  - L-3 解除安裝 App 或清除 App 資料會清空育種紀錄；伺服器時間方案留待日後。
  - L-4 Root 或其他修改儲存內容的手段不在防護範圍內。

## 懸浮窗橋接測試指令（#325 PR-2c，D-263-82 Q2）

只在測試版（debug 與 measure 建置）可用；測試工具旗標為假時一律回 `TEST_TOOLS_DISABLED`，正式版沒有 deep link 入口。兩者只存在記憶體，重開 App 即恢復。

- `bridge-fault`（測斷線）：`value=stop`（處理請求但不送回覆）、`value=delay&ms=<1～1000>`（延遲後才送，以同步忙等實作，期間 App 的 JS 執行緒被佔住）、`value=off`（恢復）。
- `health-test`（測危急表情）：`value=on` 時首頁與懸浮窗的健康顯示視為 39，`value=off` 還原。只改顯示值，不改寵物狀態，不影響結算與存檔。

```
adb shell "am start -a android.intent.action.VIEW -d 'shinuanvslice://c?cmd=bridge-fault&value=delay&ms=300'"
adb shell "am start -a android.intent.action.VIEW -d 'shinuanvslice://c?cmd=health-test&value=on'"
```

## 已知限制

- 驗證腳本用 deep link `shinuanvslice://c?cmd=...`（`verify-s21.mjs` 用 pair、reset、adopt、home-*、read、rect 與 r1-*；`verify-r1-s21.mjs` 另用 seed、litter、litter-digest）驅動配對與領養捷徑，不是模擬手指點擊。
- debug 版為開發模式 JS（Hermes），JS 由 Metro 提供。合成的 PNG 解碼／編碼走原生 codec（ADR-005），沒有 TS 退路。首次舞台載入耗時可用 `scripts/measure-stage-load.mjs --variant debug|measure` 量測；measure 建置繼承 release（非 debuggable）但保留 deep link 入口，正式 release 沒有 deep link 入口，不能用此腳本量測。
- 喝水為純文字回饋（Issue #125 PO 裁定 D1 選項 1），維持 idle，沒有 Rive 動畫。
- debug APK 必須連 Metro 才能開啟。
