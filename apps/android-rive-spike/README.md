# android-rive-spike：S21 實機 Hello App 與 Android 工具鏈

> 任務：`SHINUAN-ENV-ANDROID-RIVE`（Issue #122）階段 B（B1～B3）。
> 本 App 只顯示文字與版本資訊，用來驗證「本機建置 → 無線 ADB 安裝 → Logcat → 熱重載」整條路徑。
> 不含 Rive、Overlay、ForegroundService、存檔寫入（階段 C 才加入 Rive 套件）。
> 宿主方案：React Native 0.88.1（社群版 CLI 範本、New Architecture），本機 Gradle 建置，**不使用 Expo／EAS**。

## 1. 環境清單

### 1.1 必要項目

| 項目 | 版本 | 官方依據 |
| --- | --- | --- |
| Windows | 11 | 開發機 |
| Node.js | 22.13 以上（本機 24.x） | RN 0.88.1 `package.json` `engines`：`^22.13.0 \|\| ^24.3.0 \|\| >= 26.0.0` |
| pnpm（經 Corepack） | 9.15.9 | 根目錄 `package.json` `packageManager` |
| JDK | 17（本機 Microsoft Build of OpenJDK 17.0.21.1） | RN 環境設定頁 https://reactnative.dev/docs/set-up-your-environment?platform=android ；AGP 9.2 發行說明 https://developer.android.com/build/releases/agp-9-2-0-release-notes |
| Android SDK Platform | `platforms/android-37.0`（`compileSdk 37`） | RN 0.88.1 範本 `android/build.gradle` |
| Android SDK Build-Tools | `37.0.0`（AGP 9.2 最低 36.0.0，亦已安裝） | 同上；AGP 9.2 發行說明 |
| Android NDK | `27.1.12297006` | 同上 `ndkVersion` |
| CMake | `3.22.1`（SDK 元件） | AGP 預設值；RNGP 未指定版本（B0 報告 §5） |
| platform-tools（adb） | 37.0.3 | https://developer.android.com/tools/releases/platform-tools |
| Gradle | 9.4.1（由專案內 Gradle Wrapper 下載到 `GRADLE_USER_HOME`，不需另裝） | `android/gradle/wrapper/gradle-wrapper.properties` |
| Android Gradle Plugin／Kotlin | 9.2.1／2.2.0（由 Gradle 建置時下載） | RNGP `libs.versions.toml`；範本 `android/build.gradle` |
| 手機 | Samsung Galaxy S21 Ultra 5G（`SM-G9980`），Android 15（API 35），`arm64-v8a` | 本任務測試裝置 |

本單的 SDK 元件一律安裝在 D 槽 `D:\Dev\Android\Sdk`（PO 決策 E11）。**不得讓 Gradle 或 Android Studio 自動安裝 SDK 元件**；若建置要求下載 SDK 元件，請停止並回報。專案 `android/gradle.properties` 已設定 `android.builder.sdkDownload=false`，關閉 Gradle 自動下載缺少的 SDK 元件；缺少元件時建置會直接失敗，須先由使用者以 SDK Manager／CLI 明確安裝（驗證紀錄見 §1.5）。

### 1.2 選配項目

| 項目 | 說明 |
| --- | --- |
| Android Studio | 只用於檢視／除錯；命令列建置不需要。本機放 `D:\Dev\Android\Android Studio`。 |
| Watchman | RN 官方「強烈建議」，但非必須；未安裝時 Metro 退回 Node 的檔案監看。本機未安裝，熱重載實測正常。 |
| Android Emulator／系統映像 | 本單不安裝（以實機驗證）。 |
| Samsung USB Driver | 僅在改用 USB 連線且 Windows 無法辨識裝置時才需要。本機使用無線偵錯，未安裝。 |

### 1.3 使用者層級環境變數（Windows）

| 變數 | 值 |
| --- | --- |
| `JAVA_HOME` | `D:\Dev\Java\jdk-17` |
| `ANDROID_HOME` | `D:\Dev\Android\Sdk` |
| `GRADLE_USER_HOME` | `D:\Dev\Android\.gradle` |
| `ANDROID_USER_HOME` | `D:\Dev\Android\.android` |
| `PATH` 追加 | `%JAVA_HOME%\bin`、`%ANDROID_HOME%\platform-tools` |

### 1.4 建置用的 D 槽暫存與 Gradle 使用者設定（PO 決策 F7）

建置前，在該次 shell 暫時設定（不修改系統層級變數）：

```powershell
$env:TEMP = 'D:\Dev\tmp'
$env:TMP  = 'D:\Dev\tmp'
New-Item -ItemType Directory -Force D:\Dev\tmp | Out-Null
```

`D:\Dev\Android\.gradle\gradle.properties`（Repo 外的使用者層級檔案）內容：

```properties
kotlin.compiler.execution.strategy=in-process
org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m -Djava.io.tmpdir=D:/Dev/tmp
```

> 這個檔案會覆寫專案 `android/gradle.properties` 的 `org.gradle.jvmargs`，所以已把記憶體設定一併寫入。

專案 `android/gradle.properties` 另將 `reactNativeArchitectures` 限縮為 `arm64-v8a`（S21 只需要此 ABI，縮短建置時間）。

### 1.5 關閉 SDK 自動下載的驗證紀錄（F11，ChatGPT Code Review R1 B1）

設定：`android/gradle.properties` 加入 `android.builder.sdkDownload=false`（AGP 9.2.1、Gradle 9.4.1）。

- **正向（既有 SDK `D:\Dev\Android\Sdk`）：** `corepack pnpm android-spike:build` 結果為 `BUILD SUCCESSFUL`。
- **反向（暫存 SDK）：** 另建 `D:\Dev\tmp\sdk-probe`，只放入從正式 SDK 複製的 `licenses`，並在 shell 暫設 `ANDROID_HOME`／`ANDROID_SDK_ROOT` 指向它後執行 `.\gradlew.bat assembleDebug --console=plain`。結果為 `BUILD FAILED`，錯誤為 `A problem occurred configuring project ':app'. > NDK not configured. Download it with SDK manager. Preferred NDK version is '28.2.13676358'.`，要求使用者自行以 SDK Manager 安裝，Gradle 未自動下載。
- 失敗後 `sdk-probe` 內仍只有 `licenses\android-sdk-license`，無任何下載內容；驗證完成後已刪除整個 `sdk-probe`，正式 SDK 未做任何寫入。
- 反向驗證在第一個缺少的元件（NDK）即停止，未逐一列出其餘缺少元件。

## 2. 從乾淨的 worktree 重現建置

以下指令在新的 `git worktree`（路徑含空白亦可，已實測 `D:\Joy codes\...` 可建置）執行。

### 2.1 安裝依賴

```powershell
corepack pnpm install --frozen-lockfile
```

預期：`Lockfile is up to date`，無錯誤；`apps/android-rive-spike/node_modules` 內有 `react`、`react-native`、`@react-native/*` 等連結。

### 2.2 型別檢查（選配）

```powershell
corepack pnpm exec tsc -p apps/android-rive-spike
```

預期：無輸出、退出碼 0（使用根目錄 TypeScript 7）。

### 2.3 建置 debug APK

```powershell
# 先設定 JAVA_HOME／ANDROID_HOME／GRADLE_USER_HOME／ANDROID_USER_HOME（見 1.3）與 TEMP／TMP（見 1.4）
cd apps\android-rive-spike\android
.\gradlew.bat assembleDebug --console=plain
```

也可在 Repo 根目錄以等效的根指令建置（Windows 實測可用，環境變數設定同上）：

```powershell
corepack pnpm android-spike:build
```

注意：根指令 `android-spike:build` 內容為 Windows cmd 語法（`cd apps\android-rive-spike\android && .\gradlew.bat assembleDebug`），只能在 Windows 執行。非 Windows 環境（macOS／Linux）請改用：

```bash
cd apps/android-rive-spike/android && ./gradlew assembleDebug --console=plain
```

預期：

- 第一次建置會下載 Gradle 9.4.1 與 Maven 依賴到 `D:\Dev\Android\.gradle`，**約需 10 分鐘**（本機實測 `BUILD SUCCESSFUL in 10m 7s`，54 個 task）。
- 結尾為 `BUILD SUCCESSFUL`。
- 輸出 `app\build\outputs\apk\debug\app-debug.apk`，約 38 MB（本機實測 38,470,185 bytes）。
- 建置中可能出現 `android.builtInKotlin`、`applicationVariants` 的棄用警告，以及 `MainActivity.kt` 的 `DefaultReactActivityDelegate` 棄用警告，皆為範本內容，不影響結果。

### 2.4 啟動 Metro 並連線裝置

```powershell
# 終端機 A：啟動 Metro（debug 版 APK 會向電腦的 Metro 要 JS bundle）
cd apps\android-rive-spike
corepack pnpm exec react-native start --port 8081
```

也可在 Repo 根目錄以根指令啟動 Metro（等效於在本 App 目錄執行 `react-native start`，使用預設連接埠 8081）：

```powershell
corepack pnpm android-spike:start
```

預期：顯示 `Welcome to Metro v0.87.3` 與 `Dev server ready`。

```powershell
# 終端機 B：確認裝置、轉接連接埠、安裝、啟動
adb devices -l
adb -s <S21 序號> reverse tcp:8081 tcp:8081
adb -s <S21 序號> install apps\android-rive-spike\android\app\build\outputs\apk\debug\app-debug.apk
adb -s <S21 序號> shell am start -n com.shinuan.rivespike/.MainActivity
```

預期：

- `adb devices -l` 中 S21 為 `device`，型號 `SM_G9980`。
- `install` 輸出 `Success`。
- 手機畫面顯示「Hello 拾暖伴伴」、`App：ShinuanRiveSpike`、`React Native：0.88.1`、`Android API：35`，以及兩個按鈕。
- 手機必須已解鎖（鎖定畫面下 Activity 會被擋住，截圖會是鎖定畫面）。

### 2.5 讀取 Logcat（以 App tag 過濾）

```powershell
adb -s <S21 序號> logcat -c
adb -s <S21 序號> logcat -d -s ReactNativeJS:V
```

預期（時間與 PID 會不同）：

```text
I ReactNativeJS: Running "ShinuanRiveSpike" with {"rootTag":1,"initialProps":{},"fabric":true}
I ReactNativeJS: [ShinuanSpike] App render, pressCount=0
```

App 的自訂 log 都帶 `[ShinuanSpike]` 前綴，可再以 `| findstr ShinuanSpike` 過濾。

### 2.6 JS 錯誤定位

點「拋出 JS 錯誤（B2 測試）」按鈕（`adb shell input tap 540 1557`，S21 螢幕 1080x2400），預期：

- 手機出現 `Uncaught Error` 紅色畫面，標示 `App.tsx (23:20)` 與 Call Stack。
- Logcat 出現：

```text
I ReactNativeJS: [ShinuanSpike] throw button pressed
E ReactNativeJS: [Error: [ShinuanSpike] intentional JS error for B2 logcat check]
```

> 注意：Logcat 的 `E ReactNativeJS` 只含錯誤訊息，**不含檔案與行號**；以訊息字串（含 `[ShinuanSpike]` 前綴）搜尋原始碼即可定位拋出位置。檔案與行號顯示在手機紅色畫面與 Metro 終端機。

### 2.7 修改後重新載入（本 Spike 採用：Metro Fast Refresh 熱重載）

修改 `App.tsx` 的文字並存檔，Metro 會自動推送。實測：標題改字後約 5 秒內畫面更新，`pressCount` 狀態保留（Fast Refresh，不是整頁重載）。需要完整重載時，可在 Metro 終端機按 `r`（互動模式），或重新啟動 App。修改原生程式（`android/` 或 Gradle 設定）則需重新執行 2.3 與安裝。

### 2.8 重新安裝

```powershell
adb -s <S21 序號> install -r <apk>          # 覆蓋安裝，保留資料
adb -s <S21 序號> uninstall com.shinuan.rivespike
adb -s <S21 序號> install <apk>             # 全新安裝
```

預期皆輸出 `Success`。`pm list packages com.shinuan.rivespike` 在解除安裝後應無輸出。

> Google Play 安全防護可能在安裝後跳出「要傳送應用程式進行安全檢查嗎？」對話框，並阻擋 `adb install` 直到按下選項為止（指令看起來像卡住）。本單選「不要傳送」，避免把 debug APK 傳到外部服務。QA 若遇到，請在手機上處理後再繼續。

## 3. 連線排查

S21 的 USB 充電孔資料接點異常（只能充電），故本單以**無線偵錯**為驗收方式（PO 決策 E7）。

### 3.1 無線 ADB

1. 手機與電腦連同一個 Wi-Fi。
2. 手機：設定 → 開發人員選項 → 開啟「無線偵錯」。
3. 首次配對：「使用配對碼配對裝置」，取得配對 IP:埠與 6 位數配對碼，執行 `adb pair <IP>:<配對埠>`。
4. 連線：使用「無線偵錯」頁顯示的 IP:埠，執行 `adb connect <IP>:<連線埠>`。
5. 確認：`adb devices -l` 顯示 `device`，型號 `SM_G9980`。
6. **手機重新開機、關閉再開啟無線偵錯、或換 Wi-Fi 後，連線埠會改變**，須重新 `adb connect`。
7. 同一支手機可能同時出現兩筆（`IP:埠` 與 `adb-<序號>-xxxx._adb-tls-connect._tcp`），指令一律用 `-s <序號>` 指定其中一筆。
8. 若同時連著其他手機（例如 S25 Ultra），務必用 `-s` 指定 S21，避免誤操作。
9. 顯示 `offline` 或 `unauthorized`：`adb disconnect`，手機端關閉再開啟無線偵錯，重新 connect；必要時在手機「開發人員選項」撤銷偵錯授權後重配對。
10. `adb` 的金鑰存放於 `C:\Users\<使用者>\.android\adbkey`，請勿刪除（刪除後所有手機都要重新授權）。

### 3.2 USB（備用）

1. 手機：開啟開發人員選項與「USB 偵錯」。
2. 連線時選擇「檔案傳輸／MTP」模式，並在手機上允許這台電腦的偵錯授權。
3. 先確認線材支援資料傳輸，並以另一支手機交叉驗證（本專案即以此判斷 S21 充電孔異常）。
4. Windows 裝置管理員看不到裝置時，才安裝 Samsung USB Driver（官方：https://developer.samsung.com/android-usb-driver）。
5. Samsung Auto Blocker 若開啟會阻擋 USB 指令與側載，需在設定 → 安全性與隱私 → Auto Blocker 關閉。本機已確認為關閉。

## 4. 已知限制

- 本 App 的 debug APK 不含 JS bundle，執行時必須連上電腦的 Metro（以 `adb reverse` 轉接 8081）。
- Gradle、Kotlin 在 `kotlin.compiler.execution.strategy=in-process` 下運行，需較多記憶體（已設 `-Xmx4096m`）。
- 專案路徑含空白（`D:\Joy codes\shinuan`）時，建置已實測成功。
- `android/app/debug.keystore` 為 RN 範本內建的公開 debug 金鑰（密碼 `android`），僅供 debug 簽章，不是機密。
- release buildType 暫時沿用 debug 簽章（RN 範本原樣），只限 Spike 使用，**不可正式發布**。
- 本 README 為開發自測紀錄，不等於 QA 驗收。
