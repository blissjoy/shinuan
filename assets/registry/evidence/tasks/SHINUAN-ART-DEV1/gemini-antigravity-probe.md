署名：AI Manager｜Claude Code｜claude-opus-5-5｜2026-12-17 13:52

# Antigravity（Gemini 代理）生圖紀錄初步調查（供 DEV-3 回填與 PO 裁定）

狀態：PARTIALLY VERIFIED（抽樣 1 張像素比對；其餘依圖名對應，未逐張驗證）

## 來源
- `C:\Users\Joy\.gemini\antigravity\brain\<對話ID>\`：313 個對話資料夾，影像 490 張（去重 312）。
- 每個對話 `.system_generated\logs\transcript_full.jsonl` 記錄 `generate_image` 工具呼叫：`Prompt` 全文、`ImageName`、`AspectRatio`、參考圖 `ImagePaths`、呼叫時間；結果列記錄存檔路徑或錯誤。
- 只讀 `brain\`；未開啟 `.gemini` 根目錄的憑證檔（oauth_creds.json、google_accounts.json）。

## 數字
| 項目 | 數 |
| --- | --- |
| `generate_image` 呼叫（配對到結果） | 151（成功 126、失敗 25，多為 503 無容量） |
| 成功且輸出檔仍在 | 115 |
| 生圖模型字樣 | `gemini-3.1-flash-image`（188 處） |
| 呼叫時間 | 2026-12-02 ～ 2026-12-15 |
| 依圖名對應到盤點清冊的呼叫 | 111／126（75 個不同圖名） |
| 輸出檔 SHA256 直接等於清冊檔 | 2（JPG→PNG 轉檔後位元組不同，故雜湊多不相等） |
| 依圖名有生圖紀錄的正式圖 | 62／217（shared_variants 56、exotic 4、scene 背景 2） |
| 上述 62 張目前 Prompt 等級 | PROMPT_TEXT 38、啟發式 24 |
| 對不到清冊的圖名 | 5B-4-A/B、5C-1～3-A/B/C（原型稿） |

## 抽樣驗證
- `room_bg__warm_day`：Gemini 輸出 `brain\f1034287-…\room_bg_warm_day_1796635117991.jpg`（768×1376）vs Dropbox `art-assets\batches\batch-01\room_bg__warm_day.png`（768×1376）：每 4px 取樣 66,048 點，**像素差 0**。判斷 Dropbox 原圖為 Gemini 輸出 JPG 無損轉存 PNG。

## 對既有紀錄的影響（待 PO 裁定）
1. **D9（生成服務記為 Gemini 網頁版）**：至少這批是 Antigravity `generate_image`（模型 `gemini-3.1-flash-image`），不是網頁版。
2. **Prompt／模型／參數證據**：這 62 張可補「當時原始紀錄」等級的 Prompt 全文、模型、比例、參考圖、時間；24 張啟發式可升級。
3. **雜湊鏈**：需以像素比對（非位元組雜湊）建立 Gemini 輸出→Dropbox 原圖的關係；建議 DEV-3 全量執行並記錄比對方法。
4. **保存風險**：證據只在 C 槽 `.gemini`，未同步 Dropbox；Antigravity 清理對話即遺失。建議 PO 核准後備份相關對話的 transcript 與輸出圖到 Dropbox。
5. **公開 Repo**：transcript 含本機路徑與對話內容；依 D2 Q4 複製進 Repo 前須去識別化。

## 檔案
- `gemini-genimg.csv`：151 筆呼叫（含 Prompt 全文、輸出路徑、SHA256）
- `gemini-match.csv`：490 張影像與清冊雜湊比對
- `gemini-genimg.ps1`、`gemini-match.ps1`、`pixel-compare.ps1`：產生上述結果的腳本
