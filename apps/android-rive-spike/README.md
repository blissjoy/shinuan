# android-rive-spike：S21 實機 Hello App、Android 工具鏈與 Rive Runtime Spike

> 任務：`SHINUAN-ENV-ANDROID-RIVE`（Issue #122）階段 B（B1～B3）與階段 C（Rive Runtime Spike）。
> 第 1～4 節是階段 B 的環境與建置紀錄（Hello App：「本機建置 → 無線 ADB 安裝 → Logcat → 熱重載」）；
> 目前 App 主畫面已是階段 C 的 Rive 驗證畫面，加入 `@rive-app/react-native@0.5.18`、`react-native-nitro-modules@0.36.5`（PO 決策 G1、H1），重現步驟見第 5 節。
> 不含 Overlay、ForegroundService、存檔寫入。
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
- 手機畫面上方為階段 C 的 Rive 驗證畫面（見 5.4）；最下方一列顯示「Hello 拾暖伴伴｜App：ShinuanRiveSpike｜React Native：0.88.1｜Android API：35」，以及「點我 +1」與「拋出 JS 錯誤（B2 測試）」兩個按鈕。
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

點「拋出 JS 錯誤（B2 測試）」按鈕（直向時約在 `adb shell input tap 686 2200`，S21 螢幕 1080x2400；位置以截圖為準），預期：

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

## 5. 階段 C：Rive Runtime Spike（預設 backend，PO 決策 H1）

> 任務：`SHINUAN-ENV-ANDROID-RIVE`（Issue #122）階段 C。依 PO 決策 H1，只用預設 backend（`experimental`）完成 C0、C2、C3（評估）、C5、C7、C8、C9；C1、C4、C6 已於 Issue #170（第 2b 單）改以 ViewModel Data Binding 在 S21 補驗，見 5.9。legacy backend 只做過 C0 探測，不用於驗收。
> **舊 State Machine Input 路線已移除**：Android `experimental` backend 不支援 SMI Input（`UnsupportedOperationException: SMI inputs not supported in experimental API`）；現行 App 以 `CatMainVM` ViewModel（`dataBind`）驅動 12 個屬性，並提供 `probe`／`vmset`／`vmget`／`vmtrig` 命令與觸控／拖曳手勢處理（見 5.6、5.9）。
> 本節為開發自測紀錄與 QA 重現步驟，不等於 QA 驗收。

### 5.1 套件與建置設定

| 項目 | 內容 |
| --- | --- |
| Rive Runtime | `@rive-app/react-native@0.5.18`（內含 Rive Android SDK `app.rive:rive-android:11.16.3`，由 Gradle 下載） |
| Nitro | `react-native-nitro-modules@0.36.5` |
| workspace 依賴 | `@shinuan/cat-compositor`、`@shinuan/cat-rive-bridge`（`workspace:*`，只供電腦端腳本使用，故放在 `devDependencies`；H1 ④、H2 N-2） |
| 未安裝 | `@rive-app/canvas`（選用 peer；`pnpm-lock.yaml` 只在 peer 宣告中出現此名稱） |
| Rive backend | 預設 `experimental`（新 CommandQueue Runtime，OpenGL）；畫面上方與 `LOAD_BEGIN` 事件會顯示 |

`android/build.gradle` 對所有 Android Library 子專案加了兩項設定（不新增 SDK 元件）：

1. `ndkVersion` 沿用根專案的 `27.1.12297006`。`@rive-app/react-native` 未指定 NDK 版本，AGP 9.2 會改要 `28.2.13676358`（未安裝，且已關閉自動下載），建置失敗於 `NDK not configured`。
   注意這是**全域覆寫**：所有 Library 子專案（不只 Rive）都會改用此 NDK 版本。Spike 範圍內可接受；正式專案（#124）應只對需要的子專案設定，或改安裝對應 NDK。
2. 原生建置暫存目錄（`.cxx`）改放到 `java.io.tmpdir\shinuan-cxx\<rootDir 短雜湊>\<子專案>`（本機 F7 設定下為 `D:\Dev\tmp\shinuan-cxx\<8 碼>\<子專案>`）。短雜湊是 `rootProject.rootDir` 絕對路徑的 SHA-1 前 8 碼，讓不同 worktree（例如 Dev 與 QA）不會共用 CMake 快取。也可用 `-PshinuanCxxDir=<短路徑>` 指定其他位置（此時不加雜湊，由指定者自行區分 worktree）。原因：本 worktree 下 `@rive-app/react-native` 的 `.cxx` 工作目錄長達 264 字元，CMake 3.22.1 隨附的 ninja 會回報 `manifest 'build.ninja' still dirty after 100 tries`；移到 App 內 `build/cxx` 仍因物件目錄超過 248 字元而 `mkdir` 失敗。

App 的原生設定：

- `android/app/src/debug/AndroidManifest.xml`：`shinuanspike://c?...` 深層連結只放在 debug 專用 manifest，由 manifest merge 併入 `MainActivity`；release 合併後的 manifest 不含此入口（電腦端以 `adb shell am start -a android.intent.action.VIEW -d ...` 下指令；App 已開啟時走 `onNewIntent`，不重建 Activity）。`variant` 參數須在白名單（`VARIANT_IDS`）內，URL 百分比編碼錯誤只寫 `CMD_PARSE_ERROR`，不拋出例外（H2 N-7）。
- `MainApplication.kt`：啟動時呼叫 `getExternalFilesDir(null)`，讓系統以 App 的 uid 建立 `Android/data/com.shinuan.rivespike/files`（若先由 `adb` 建立，擁有者會是 `shell`，App 讀不到推送的檔案）；`SpikeFileCheckPackage` 只在 debug 建置註冊（以 `FLAG_DEBUGGABLE` 判斷）。`getExternalFilesDir` 的呼叫與 release 共用同一份程式，未做 debug 專用拆分（Spike 範圍內可接受）。
- `SpikeFileCheckModule.kt`：換圖失敗偵測用的原生檢查（只讀檔），見 5.4。

### 5.2 模式 A：預合成與推送

```powershell
# 1. 預合成 4 組外觀 × 24 槽、備妥 9 張嘴線與閉眼線（皆 1024），並複製 .riv 與負向測試用的損毀 PNG
corepack pnpm android-spike:assets precompose
# 2. 先安裝並啟動一次 App（建立 App 專屬目錄），再推送到 S21
corepack pnpm android-spike:assets push --serial <S21 序號>
```

預期：

- `precompose`：第一行 `契約比對通過：53 槽（assetId／uniqueName）、14 VM 屬性（CatMainVM）、ShinuanCatRoot／CatMainSM、4 組外觀、.riv SHA-256 …`，接著 4 行 `<外觀> @1024: 24 槽（合成 … ms，PNG 編碼 … ms…）`、一行 `嘴線、閉眼線 9 張（原圖 1024）`，最後一行含完整 `.riv SHA-256`（以 `assets/rive/shinuan_cat_core.manifest.json` 為準）。
- 產物在 `apps/android-rive-spike/build/spike-c/device/`（已被本 App `.gitignore` 的 `build/` 忽略，不入庫）。
- `push`：`已推送到 /storage/emulated/0/Android/data/com.shinuan.rivespike/files/spike-c（112 個檔案）`。若顯示「擁有者是 shell」或「不存在」，先執行 `adb -s <序號> shell rm -rf /storage/emulated/0/Android/data/com.shinuan.rivespike`，再啟動一次 App 後重推。

合成與契約比對透過套件名稱匯入 `@shinuan/cat-compositor`、`@shinuan/cat-compositor/node`、`@shinuan/cat-rive-bridge` 的公開匯出。外觀參數由 `@shinuan/cat-compositor/fixtures` 公開匯出讀取（Web／Android 共用單一來源，#134）；`check-contract` 會檢核 `VARIANT_IDS` 與其順序及內容一致。

### 5.3 槽位鍵值（uniqueName）對照

新 Runtime 以 uniqueName（`<名稱>-<assetId>`）比對 referenced assets；以資產名稱（`slot_head`）為鍵值時，Runtime 會顯示 registered 但**不套用、也不報錯**（C0 實測）。本 `.riv`（SHA-256 `de14d503…1624c`，以 manifest 為準）的對照：

| 槽位 | 鍵值 | 槽位 | 鍵值 |
| --- | --- | --- | --- |
| `slot_head` | `slot_head-1` | `slot_chest_ruff` | `slot_chest_ruff-10` |
| `slot_ear_L` | `slot_ear_L-2` | `slot_arm_L` | `slot_arm_L-11` |
| `slot_ear_R` | `slot_ear_R-3` | `slot_arm_R` | `slot_arm_R-12` |
| `slot_eye_socket_L` | `slot_eye_socket_L-4` | `slot_paw_pad_L` | `slot_paw_pad_L-13` |
| `slot_eye_socket_R` | `slot_eye_socket_R-5` | `slot_paw_pad_R` | `slot_paw_pad_R-14` |
| `slot_eye_iris_L` | `slot_eye_iris_L-6` | `slot_leg_L` | `slot_leg_L-15` |
| `slot_eye_iris_R` | `slot_eye_iris_R-7` | `slot_leg_R` | `slot_leg_R-16` |
| `slot_nose` | `slot_nose-8` | `slot_tail` | `slot_tail-17` |
| `slot_body_torso` | `slot_body_torso-9` | | |

上表為早期 17 槽紀錄；現行 `uniqueName` 一律以 `src/rivManifest.generated.ts` 為準（姿勢槽 `assetId` 18..24、嘴線與閉眼線 45..53）。

assetId 由 Rive 匯出時指派，並已納入 `assets/rive/shinuan_cat_core.manifest.json`（由 `rivManifest.generated.ts` 核對）。程式見 `src/contract.ts` 的 `slotUniqueName()`、`RIV_SHA256`。

### 5.4 換圖失敗偵測

新 Runtime 對單一 referenced asset 的失敗只寫 Logcat（`AssetLoader`、`Rive/Image: Failed to decode image.`），不通知 JS；鍵值不符時連 Logcat 也沒有錯誤。因此 App 在交給 Runtime **之前**逐槽檢查，結果一律帶原因、不靜默：

| 情況 | 偵測方式 | 狀態 |
| --- | --- | --- |
| 未提供來源 | 參數 | `missing` |
| 檔案不存在 | 原生 `checkPng`：`File.exists()` | `missing` |
| 損毀 PNG | 原生 `checkPng`：簽章、逐 chunk 長度與 CRC-32、IHDR、IEND 後無多餘資料、調色盤 PNG（colorType 3）須有 PLTE、IDAT zlib 解壓長度（含交錯式 Adam7 逐 pass 推算）、zlib 串流結束後無剩餘資料，最後 `BitmapFactory` 實際解碼；任何 `Throwable`（含 `OutOfMemoryError`）都會讓 Promise 完成（`error` 並附原因） | `error` |
| `.riv` 與對照表不符 | 原生 `sha256` 與 `RIV_SHA256` 比對 | 全部 `error`，不注入 |
| 鍵值不是 uniqueName | 參數 `keyMode=name`（只供重現 C0） | 全部 `error` |

一般情況只有 `loaded` 的槽位會交給 Runtime；**唯一例外是 `keyMode=name`**（C0 對照用）：該模式下槽位雖判為 `error`，仍以資產名稱交給 Runtime，用來重現「Runtime 不套用也不報錯」。畫面上方顯示 `槽位 loaded N／missing N／error N`；Logcat 有每槽 `SLOT_PREFLIGHT` 與 `SLOT_SUMMARY`。電腦端 `c2` 另以 Logcat 交叉核對：每個 `loaded` 的鍵值都要有 `Image '<鍵值>' registered`，且不得有解碼失敗或 `Failed to load/update asset`；Logcat 字串格式無法辨識（App 有交出 `loaded` 槽位卻讀不到足量的 registered／Registering 紀錄）時一律判不一致，不會偏向通過。

9 張嘴線、閉眼線（`mouth_expr__*__linework`、`eyelid_expr__*__linework`）為必備：原圖 1024、不換色，四組外觀共用裝置上的 `face-lines/`。`.riv` 雜湊相符時，任一張缺少或損毀即不載入 `.riv`，畫面與 Logcat（`LOAD_FILE_ERROR`）指出缺哪一張。

### 5.5 實機驗證步驟

前置：Metro 已啟動（`corepack pnpm android-spike:start`）、`adb -s <序號> reverse tcp:8081 tcp:8081`、手機解鎖且 App 在前景、已完成 5.2。PowerShell 先設定 `$env:ANDROID_HOME = 'D:\Dev\Android\Sdk'`。

驗證期間請把自動旋轉關閉並固定直向，結束後還原（`c1`、`c4`、`c6`、`slots17` 由腳本自動鎖定並還原，見 5.9.1）：

```powershell
adb -s <序號> shell settings get system accelerometer_rotation   # 記下原值
adb -s <序號> shell settings put system accelerometer_rotation 0
adb -s <序號> shell settings put system user_rotation 0
```

| 指令 | 時間 | 產出（`<證據目錄>\…`） |
| --- | --- | --- |
| `corepack pnpm android-spike:c c0 --serial <序號> --out <證據目錄>` | 約 1 分鐘 | `c0\c0-result.json`、3 張截圖 |
| `corepack pnpm android-spike:c c2 --serial <序號> --out <證據目錄>` | 約 1 分鐘 | `c2\c2-slots.json`、`c2-slots.csv`、`c2-negative.json`、10 張截圖 |
| `corepack pnpm android-spike:c c5 --serial <序號> --out <證據目錄>` | 約 2 分鐘 | `c5\c5-lifecycle.json`、`c5-meminfo.csv`、`c5-dumpsys-meminfo-*.txt`、截圖 |
| `corepack pnpm android-spike:c c7 --serial <序號> --out <證據目錄>` | 約 19 分鐘 | `c7\c7-perf.json`、`c7-summary.csv`、`c7-soak-rep{1,2,3}.csv` |
| `corepack pnpm android-spike:c c8 --serial <序號> --out <證據目錄> --web-evidence <Web Spike QA ac4 目錄>` | 約 30 秒 | `c8\c8-android-*.png`、`c8-side-*.png`、`c8-pairs.json` |

`c8` 的 `--web-evidence` 指向 Web Spike QA 的 ac4 證據目錄：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-SPIKE-RIVE-WEB\qa\evidence\head-0a58d678\ac4\`。根目錄 `corepack pnpm typecheck` **不涵蓋** `apps/android-rive-spike/scripts/`；電腦端腳本的型別檢查請用 `corepack pnpm android-spike:typecheck`（含 App 與 scripts 兩份 tsconfig）。

驗證 release 合併後的 manifest 不含深層連結（不產生簽章 APK）：`cd apps\android-rive-spike\android && .\gradlew.bat :app:processReleaseManifest`，再檢查 `app\build\intermediates\merged_manifests\release\` 下的 `AndroidManifest.xml` 不應出現 `shinuanspike`。

`c7` 會連續執行約 19 分鐘（3 輪 soak，每輪為 10 段各 30 秒的量測，**不是連續 5 分鐘**；段與段之間有 adb 開銷，實際經過時間記錄在 `c7-perf.json` 的 `soak[].elapsedMs` 與 `c7-summary.csv` 的 `soakElapsedSec`），手機預設螢幕逾時可能較短，請先暫時延長並在結束後還原：`settings get system screen_off_timeout`（記下原值）→ `settings put system screen_off_timeout 1800000` → 結束後改回原值。`c7` 的 `--soak-ms`、`--fps-ms` 可調整單輪播放時間與取樣窗（預設 300000、30000）。

預期（開發自測結果，數值會有差異）：

- `c0`：`positive.backend` 為 `experimental`；`artboardNames` 含 `ShinuanCatRoot`；`positive.riveErrors` 為 `[]`；`badStateMachine` 回報 `Could not create state machine with name "NoSuchSM"…`；`vmProbe` 由單一 `probe` 命令產生，須有 12 筆（`VM_PROBE`；Number／Boolean 寫入後讀回一致、Trigger 觸發）；`vmProbeSummary` 的 `expected`、`reported`、`appTotal` 皆為 12。
- `c2`：4 組外觀皆 `loaded 33`，`logcat.consistent: true`；7 個負向案例皆 `verdict: PASS`（`skip`→`missing`、檔案不存在→`missing`、損毀→`error`、組合案例 29／2／2（loaded／missing／error）、`.riv` 雜湊不符→全部 `error` 且 0 個注入、名稱鍵值→全部 `error`、缺一張必備線稿→拒絕載入 `LOAD_FILE_ERROR`）。
- `c5`：`pidStable: true`、`fatal: []`；背景／恢復與螢幕開關後同一個 PID、不重新載入；轉向不重新載入；重新載入 10 次每輪 `reload[].released` 皆為 `true`（逐輪判定：本輪載入開始後有收到釋放上一個檔案的 `RELEASED`），`totalPssKb` 約持平（不持續上升），`after-unload` 明顯下降。
- `c7`、`c8`：只記錄，不比較門檻；`c8` 的 ①～⑦ 由人工檢視並排圖判定。

### 5.6 驗證畫面與深層連結指令

App 主畫面上方顯示 Runtime 版本與 backend、載入狀態、Artboard 清單、槽位狀態統計，中間為 Rive 畫面，下方「重新載入」按鈕與階段 B 的資訊列。

| 指令 | 參數 | 說明 |
| --- | --- | --- |
| `load` | `variant`、`skip`、`absent`、`corrupt`（逗號分隔槽位）、`keyMode=name`、`expectRivSha`、`artboard`、`sm`、`runId` | 釋放目前的 Rive 檔案後重新載入 |
| `unload` | — | 卸載 RiveView 並 `dispose()` Rive 檔案 |
| `probe` | `tag`（只供電腦端對應結果） | C0 ViewModel 屬性探測：依 `src/contract.ts` 的 12 個 `CatMainVM` 屬性各以安全預設值寫入（Number→0、Boolean→false、Trigger→觸發）並讀回，逐筆以 `VM_PROBE` 事件記錄名稱、型別、寫入值、讀回值、成功與否、錯誤訊息第一行，最後 `VM_PROBE_DONE`。不接受外部指定的屬性名稱或數值 |
| `vmset` | `name`、`value`、`mode`（`raw`／`host`）、`tag` | 寫入單一 ViewModel 屬性並讀回，輸出 `VM_SET`；`host` 模式先經 `hostNormalize`（clamp／回退），`raw` 模式直接寫入 Runtime（C1／C4／C6 補驗用） |
| `vmget` | `name`、`tag` | 讀回單一屬性，輸出 `VM_GET` |
| `vmtrig` | `name`（`blinkTrigger`）、`tag` | 觸發 Trigger 屬性 |
| `rect` | `tag` | 回報舞台區域，輸出 `STAGE_RECT`（供像素比對 ROI 換算） |
| `spikec-mode` | — | 切回 SpikeC 畫面（App 可能停在 Databind Probe 畫面） |

App 結果一律以 `[ShinuanSpikeC] <事件> <JSON>` 寫入 Logcat（tag `ReactNativeJS`），電腦端 `scripts/spike-c.ts` 解析這些事件。App 具備觸控處理：點擊（tap）觸發 `blinkTrigger`，拖曳經宿主換算後寫入 `lookX`／`lookY`／`petTilt`／`turnDir`（start／move／end 串行化，放開後歸零），C1、C4、C6 實測見 5.9。已移除的舊命令（`set`／`get`／`fire`／`pause`／`play`／`ping`）若再收到，App 只回報 `CMD_UNKNOWN`，不執行任何操作。

### 5.7 錯誤處理與資源釋放

- 重新載入、卸載、畫面卸載時：先讓 RiveView 卸載（套件會 `dispose` 原生 View），再對 Rive 檔案呼叫 `dispose()`（釋放 `.riv` 與已註冊的槽位圖）。Nitro 在 `dispose` 後重設內部屬性時可能拋出 `failed to define internal native state property`，套件自己的 `callDispose` 也視為已釋放；App 記為 `RELEASED`（`benign: true`）。
- `.riv` 載入失敗時：釋放已建立的檔案後回報 `LOAD_FILE_ERROR`。
- 換圖檢查失敗的圖片不交給 Runtime；檢查用的點陣圖解碼後立即 `recycle()`。

### 5.8 C0 的 legacy backend 探測（只作退路證據，不用於驗收）

以 Gradle 屬性 `-PUSE_RIVE_LEGACY=true` 建置（同一套件與版本，須先 `:rive-app_react-native:clean :app:clean`，否則舊 dex 殘留、backend 仍為 experimental）時，12 個 Input 可寫入、事後可讀回（當時以 H3 之前的 `set`／`get` 命令實測，寫入下一個影格才生效；H3 已移除這些命令，現行 App 不再提供讀回）。套件文件說明 legacy backend 只供轉換期對照，未來版本會移除。

### 5.9 ViewModel 綁定架構與 S21 補驗（Issue #170，第 2b 單；開發自測，不等於獨立 QA 驗收）

**架構：** `src/SpikeC.tsx` 不再使用 State Machine Input；以 `CatMainVM` 的 `ViewModelInstance` 綁定（`dataBind={instance}`）驅動 12 個 ViewModel 屬性（契約 §3.2）。`src/contract.ts` 的 `uniqueName`（本節為當次紀錄；現行注入 24 個正面槽與 9 張嘴線、閉眼線）與屬性名稱由 `rivManifest.generated.ts`（由 `assets/rive/shinuan_cat_core.manifest.json` 產生）核對，`.riv` SHA-256 於載入前由原生計算、不符即 fail-closed。`hostNormalize`：`lookX`／`lookY`／`turnDir`／`petTilt` clamp 至 [-1,1]（NaN→0）、`coreAnimIndex` 不在 0..5（Phase B 實作範圍，6..14 為 Phase C 保留槽）一律回退 0（idle）。觸控寫入（start／move／end）串行化，避免讀回競態。

**執行指令（一律 S21，`--serial 192.168.0.175:39331`，不得用 Emulator／legacy backend；改 JS 後腳本會冷啟動 App 載入 Metro 最新 bundle）：**

```powershell
corepack pnpm android-spike:c c1 --serial 192.168.0.175:39331 --out <證據目錄>
corepack pnpm android-spike:c c4 --serial 192.168.0.175:39331 --out <證據目錄>
corepack pnpm android-spike:c c6 --serial 192.168.0.175:39331 --out <證據目錄>
corepack pnpm android-spike:c slots17 --serial 192.168.0.175:39331 --out <證據目錄>
```

證據目錄（本次）：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-RIVE-DATABIND-S21-2B\dev\evidence\{c1,c4,c6,slots17}\result.json`。

**實測摘要（S21，experimental backend）：**

| 項目 | 結果 |
| --- | --- |
| C1 | 12 屬性：11 個 Number／Boolean 讀回全一致；`blinkTrigger` 以 `vmtrig count=24 intervalMs=150` 連續觸發，判準為雙眼區深色像素（瞳孔）數：idle 範圍 38 px、門檻 76 px，觸發後最大減少 376 px（畫面變化成立）；App 範圍 `UnsupportedOperationException` 0、crash／fatal 0、PID 前後一致 |
| C4（PO D4／D6，2026-12-09；S21 直向 `1080x2400`） | `coreAnimIndex` 0..5 × 3 輪 18/18 讀回一致（必過）。畫面判準：全畫面每動作 5 張 burst，與前一動作 burst 全部兩兩組合取最小差異，需大於 `max(0.05%, 45 組 idle 對 idle 兩兩差異上界 × 1.2)`（45 組＝A×B 25＋A、B 組內各 10；共用 `changedThreshold` 仍為 `noise × 2`）。依 PO D6：顯著動作 `coreAnimIndex` 2／3／4（3 輪共 9/9）須全數通過自動視覺判定（`coreSignificantVisual9of9`，必過）；小幅度動作 `coreAnimIndex` 0／1／5 因直向 idle 呼吸／頭部微擺幅度（idle 上界約 6.8%～7.7%）高於或接近動作差，像素指標原理上無法區分，改以 burst 截圖歸檔與 `diffVsPrevPct` 數值記錄於 `c4/result.json` 供目視佐證，不納入自動像素門檻阻擋項（`coreAllScreenChanged18of18` 為 `false` 屬預期、僅供參考）。S21 直向連跑 2 次皆 PASS：run1 idle 上界 6.804%、`burstThresholdPct` 8.1648%，index 2／3／4 差異 9.84%～12.56%（9/9 通過）；run2 idle 上界 7.7174%、`burstThresholdPct` 9.2609%，index 2／3／4 差異 10.31%～12.55%（9/9 通過）；index 0／1／5 差異 run1 3.59%～6.67%、run2 3.69%～7.01%（僅目視佐證）。曾嘗試的核心 ROI（R5 實驗）已移除；舊單張比對受動畫相位影響，故採 burst 且第 1 輪 index 0 前先切到 5 以確保為真正切換。host 模式 6／14／-1 回退 0（idle）；`tailStateIndex` 0..7 讀回一致且主動作維持 walk(1)；Android Runtime（react-native 0.5.18）無 `statechange` 事件，以讀回＋像素差異＋截圖佐證；raw 模式（不經宿主）寫入 6／14／-1 Runtime 原值接受、不 crash，故回退由宿主負責 |
| C6（PO D3 口徑，2026-12-09） | 點擊（連續 8 次 tap，每次皆觸發 `blinkTrigger`）以雙眼區 ROI 深色像素數驗證眨眼：idle 範圍 30 px、門檻 60 px，burst 最大減少 414 px（`tap.screenChanged` 納入 PASS）；4 組水平拖曳（range 內左右＋超界左右）畫面位移納入 PASS（全舞台差異或頭部 ROI／雙眼區深色重心位移任一達門檻；`left-in-range` 重心位移 5.98 px，僅略高於門檻 5.16 px）；2 組純垂直拖曳（`lookY`）依 D3 不以像素差作 PASS 條件，改以讀回一致＋clamp[-1,1]＋`c6-screenrecord.mp4` 認定；6 組拖曳（含 2 組超界）全部讀回一致，超界 clamp 命中 90／96 次、applied 上限 1；直接寫入 ±5／±3／±9／±2 皆 clamp 至 ±1；`adb screenrecord` 已取得 |
| slots17 | 4 組外觀皆 17/17 registered、解碼失敗 0，可見換圖像素差異 1.9–3.4%、外觀間差異 3.0–3.1% |

**已知資產限制（D3）：** 現行 `.riv` 的 `lookY` 動畫位移幅度偏小（C1 直接寫入極值時全畫面差異即低於呼吸雜訊底，非程式碼缺陷），純垂直拖曳無法以自動像素差鑑別；本單依 PO D3 以讀回一致、clamp[-1,1] 與錄影佐證認定，建議後續資產優化放大 `lookY` 幅度。

**判準注意：** 全畫面逐像素差異受 idle 呼吸（整隻貓數 px 位移）影響，雜訊底 1% 上下，微小位移（例如 lookX／lookY）可能低於門檻；判定以「讀回一致」為主、畫面為輔，`screenChanged` 欄位如實呈現。Logcat 的 `UnsupportedOperationException` 只計 App 範圍（PID 欄位或 com.shinuan／ReactNativeJS／Rive 相關行），其他程序（例如 Google Play 服務 NearbyMediums）另列於 `unsupportedOperationExceptionOtherProcesses`。

#### 5.9.1 R7：直向固定、判定區換算與 fail-fast（PO D8）

**暫時直向鎖定與還原：** `c1`、`c4`、`c6`、`slots17` 每次執行前由腳本自動讀取 `settings get system accelerometer_rotation` 與 `user_rotation` 的原值，再把兩者設為 `0`（關閉自動旋轉、固定直向），並讀回確認；不論執行成功或失敗，`finally` 都會還原原值（原值為 `null` 時以 `settings delete` 還原）並讀回比對。原值、鎖定值、鎖定讀回、還原結果與 `restoredMatchesOriginal` 寫入各項 `result.json` 的 `rotationLock`；還原失敗則該項判 FAIL。App 與 `AndroidManifest.xml` 皆未修改。

**判定區（ROI）不寫死像素：** 判定區以 artboard 座標定義（artboard `ShinuanCatRoot` 為 1024x1024，`RiveView` 使用 `Fit.Contain`、預設置中），再依 App 回報的 `STAGE_RECT` 換算為截圖像素：

```
scale  = min(stage.w, stage.h) / 1024
originX = stage.x + (stage.w - 1024 * scale) / 2
originY = stage.y + (stage.h - 1024 * scale) / 2
px.x = originX + roi.x * scale     px.y = originY + roi.y * scale
px.w = roi.w * scale               px.h = roi.h * scale
```

雙眼區 artboard 座標 `x305,y321,w414,h158`、頭部區 `x193,y139,w757,h802`。S21 直向實測：截圖 `1080x2400`、`STAGE_RECT` 為 `x0,y303,w1080,h1606`（scale 約 1.0547），雙眼區換算為 `x322,y905,w436,h166`。各項 `result.json` 的 `testEnvironment` 記錄截圖尺寸、方向、`STAGE_RECT` 與實際使用的 ROI（artboard 與像素）；每項另輸出 `roi-overlay.png`（藍＝舞台、紅＝頭部區、綠＝雙眼區，疊在直向截圖上）供目視核對。

**fail-fast 條件：** ① 截圖不是直向（高 > 寬）；② `STAGE_RECT` 或任何 ROI 超出截圖範圍；③ ROI 換算後面積為 0；④ 暫鎖直向後讀回 `accelerometer_rotation`、`user_rotation` 任一不是 `0`（鎖定讀回失敗，PO D9-1；先還原再中止，不繼續驗收）；⑤ 旋轉設定還原後讀回與原值不符。`result.json` 的 `rotation` 欄位記錄原值、鎖定後讀回值、還原後讀回值與是否相符。任一成立該項直接 FAIL 並於 `result.json` 的 `failFast` 與 `verdict` 寫明原因，不再以其他數值補判。

**眨眼取樣方式（取樣覆蓋調整，判準與門檻公式不變）：** `adb screencap` 單張約 1 秒，而眨眼僅數百毫秒；改版前以逐張連拍抓眨眼，在直向實測有偶發漏拍（見下）。C1 現改為 `screenrecord` 錄影 14 秒（前 3 秒靜止取 idle），送出 `blinkTrigger` 後以 `ffmpeg` 每秒 15 格、僅裁切雙眼區逐格計深色像素（亮度 < 60）；門檻仍為 `max(1, 2 × idle 範圍)`，判定仍為觸發後任一格相對 idle 最小值的減少量 > 門檻。需要電腦端有 `ffmpeg`（本次未安裝任何套件，使用機器既有版本）。C6 水平拖曳改為拖曳 4.5 秒並多取 1 張中段截圖，只增加取樣覆蓋。**C6 點擊眨眼（PO D10，R9）**同樣改為 `screenrecord`＋`ffmpeg` 逐格取樣，與 C1 共用同一個取樣函式（`sampleVideoDark`）：錄影 50 秒（前 3 秒靜止取 idle，之後由裝置端迴圈連續 60 次 tap，每次間隔約 150 ms，皆觸發 `blinkTrigger`），ffmpeg 每秒 15 格、縮放為截圖尺寸後僅裁切雙眼區（artboard 座標依 `STAGE_RECT` 換算，不寫死像素）；idle 與點擊影格取自同一支錄影，不混用截圖 PNG。判定區、深色像素判準、門檻 `max(1, 2 × idle 範圍)` 與判定式皆不變，未放寬、未改多數決。錄影順序：先錄點擊段（`tap-record.mp4`）並結束，再開始 C6 全程錄影（`c6-screenrecord.mp4`，涵蓋拖曳與超界寫入），兩支錄影不同時進行。

**影格目錄處理（PO D11，R10）：** `sampleVideoDark` 每次取樣前先刪除並重建專用影格目錄（`blink-frames`、`tap-frames`），確認目錄內 PNG 數為 0，之後才執行 `ffmpeg`，只讀本次產生的影格；刪除、建立失敗或清空後仍有 PNG 即判 `FAIL`（錯誤寫入 `result.json`）。`result.json` 的 C1 `blinkTrigger` 與 C6 `tap` 各記錄 `ffmpegFrames`（ffmpeg 產生的影格數，即清空後目錄內 PNG 數）與 `readFrames`（實際讀取數），兩者不一致或為 0 即判 `FAIL`。重用同一個 `--out` 目錄重跑時，舊影格（含手放的哨兵檔）會被清除。判定區、判準與門檻皆不變。

**直向實測（S21，2026-12-09，開發自測，不等於獨立 QA 驗收）：**

| 項目 | 結果 |
| --- | --- |
| C1 第 1／2 次 | PASS／PASS：idle 範圍 485／461 px、門檻 970／922 px、`dropMax` 4644／4572 px；`pidSame: true` |
| C6 第 1／2 次 | PASS／PASS：點擊 `dropMax` 2282／2386 px（門檻 772／756 px）；水平拖曳 4/4 通過（眼區重心位移 22.4～66.3 px，門檻 10.5／11.3 px）；垂直拖曳不計入（D3） |
| C6 R9（錄影逐格取樣）第 1～5 次 | 5/5 PASS：點擊 idle 範圍 460／465／458／477／484 px、門檻 920／930／916／954／968 px、`dropMax` 4584／4583／4652／4637／4655 px；水平拖曳 4/4；`pidSame: true`；直向 1080×2400；鎖定讀回 `accelerometer_rotation`＝0、`user_rotation`＝0 |
| C1 R9 重跑第 1／2 次 | PASS／PASS：idle 範圍 470／459 px、門檻 940／918 px、`dropMax` 4430／4534 px；`pidSame: true` |
| C4 | PASS：18/18 讀回、顯著動作 index 2/3/4 共 9/9 視覺通過；`burstThresholdPct` 9.287 |
| slots17 | PASS：4 組外觀皆 17/17 registered；可見換圖差異 12.8–25.2%、外觀間差異 23.6–24.4% |

**如實揭露的未通過紀錄（改取樣前）：** 同一程式碼以逐張連拍抓眨眼時，C1 在直向多次未通過（`dropMax` 41、450、320、169、236、244 px 對門檻約 640–800 px；亦有 2407、2589 px 的通過），判定為取樣漏拍而非功能缺陷，因此改為錄影取樣；另有 1 次因 App 程序在執行中途重啟（`pidSame: false`）判 FAIL，重跑後未再出現，原因未查明。C6 第 2 次曾因 `left-in-range` 眼區重心位移 7.21 px 低於門檻 9.19 px 而 3/4 FAIL，改為拖曳 4.5 秒並多取 1 張截圖後重跑 2 次皆 4/4。

## 6. 已知限制（階段 C）

- 每次修改原生設定（`android/`）都要重新建置與安裝；Google Play 安全防護可能再跳出「要傳送應用程式進行安全檢查嗎？」，本單一律選「不要傳送」。
- debug 版：JS 由 Metro 提供，冷啟動時間含 bundle 傳輸；Rive 繪製在原生端，FPS 不受 JS 開發模式影響，但仍只代表 debug 版。
- FPS 是間接指標：量的是 `dumpsys gfxinfo` 的 HWUI 影格數（App 視窗完成的影格，不是 Rive 內部影格），取樣時間點因 adb 延遲有誤差，只能引用為相對量級，不是 Rive 影格率的精確量測。
- `dumpsys gfxinfo` 只計入有新影格的時段；idle 動畫若停止更新（State Machine settled），FPS 會低於顯示器更新率，這是 Runtime 省電行為，不代表卡頓。
