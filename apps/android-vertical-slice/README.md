# 拾暖伴伴 Android 垂直切片（android-vertical-slice）

SHINUAN-VS-ANDROID-01（Issue #125）。RN 0.88.1 + `@rive-app/react-native` 0.5.18，套件名 `com.shinuan.vslice`。
流程：配對預覽 → 生一胎 → 看小貓 → 命名領養 → Home（Rive 舞台：摸頭／餵食／睡眠／喝水）。

## 前置需求

- Node 與 `corepack pnpm`（先在 repo 根目錄 `corepack pnpm install --frozen-lockfile`）。
- Android SDK 的 `adb`（需在 PATH）；一支實機（腳本預期型號 `SM_G9980`，S21），開啟 USB／無線偵錯並已授權。
- `ffmpeg`（PATH 內；驗證腳本用它從錄影擷取影格）。
- debug APK：`corepack pnpm --filter @shinuan/android-vertical-slice build:debug`，產物在 `android/app/build/outputs/apk/debug/app-debug.apk`。

## 啟動

debug APK 的 JS 由 Metro 提供：

```
corepack pnpm --filter @shinuan/android-vertical-slice start --port 8081
```

腳本會自動執行 `adb reverse tcp:8081 tcp:8081`。

## S21 實機驗證腳本

```
node apps/android-vertical-slice/scripts/verify-s21.mjs --runs 5 --out <輸出基底目錄> [--apk <路徑>] [--skip-install] [--metro-port 8081]
```

- 每輪輸出到獨立目錄 `<out>/run-NN/`（`result.json`、截圖、錄影、影格），另有 `<out>/summary.json`；失敗輪另存 `logcat-on-failure.txt`。
- 流程：偵測裝置（必須恰好一台 `SM_G9980`）→ 檢查 Metro → 暫鎖直向並讀回、結束時還原 → 安裝 → 每輪冷啟動，依序驗證 reset／配對／領養／舞台載入／摸頭=5／餵食=4／睡眠=3／醒來=0／喝水（文字回饋、維持 0）／重置釋放，並比對前後 PID。
- 小貓卡牌截圖（`kitten-card`）前不使用固定等待：App 於卡牌 `<Image>` 真正 `onLoad` 後回報 `read` 的 `compose.cardsShown`（以 kittenId 去重、`reset` 歸零、`onError` 不計入），腳本輪詢至其 ≥ 小貓數才截圖，60 秒逾時判 FAIL（#194）。
- 結束碼：0 全部通過、1 有驗證項失敗、2 前置條件不足。
- 不會呼叫 `adb kill-server`。

## 已知限制

- 驗證腳本用 deep link `shinuanvslice://c?cmd=...`（seed、pair、reset、adopt、home-*、read、rect）驅動配對與領養捷徑，不是模擬手指點擊。
- debug 版為開發模式 JS（Hermes）。首次舞台載入需純 JS 解 39 張 PNG，實測約 100 秒、期間 JS 執行緒被佔用（深連結指令暫時無回應）；此為 debug 版效能，release 版未量測（見交付摘要）。
- 喝水為純文字回饋（D1 選項 1），沒有 Rive 動畫。
- debug APK 必須連 Metro 才能開啟。
