---
name: android-cli-redownloads-to-c
description: 執行 android.exe（SDK CLI）會自動下載本體到 C:\Users\Joy\.android\bin、cli，用完要刪；adbkey 等不可刪
metadata:
  type: feedback
---

新版 Android SDK 的 `android.exe`（取代 `sdkmanager`）第一次執行時，會把本體自動下載到 `C:\Users\Joy\.android\bin` 與 `cli`，約 264 MB，無法改放 D 槽。

**Why:** PO 依 E11 要求所有安裝都放在 D 槽。2026-12-05 已刪除過一次。

**How to apply:**
- 只在必要時執行 `android` 指令；用完後刪除 `bin` 與 `cli`，並回報 PO。
- `adbkey`、`adbkey.pub`、`adb_known_hosts.pb` 絕不可刪，那是 S21、S25 的 ADB 授權與無線配對紀錄。
- 查詢已安裝的套件時，改看 `D:\Dev\Android\Sdk` 的目錄內容，避免觸發下載。
