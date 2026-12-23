# 全域規則主檔（`D:\temp\.gemini\GEMINI.md`）

> **使用者明確規定（2026-11-24；2026-12-06 強化）：**
> 禁止再寫入或擴充 `C:\Users\Joy\.gemini\`（包含其 `GEMINI.md` 與 `antigravity\brain\...\scratch\`），以減少 C 槽空間負擔。所有全域規則更新（`/learn`）、暫存檔、scratch 檔、UTF-8 `--body-file`／`-F` 訊息暫存檔、草稿與分析檔一律寫入 `D:\temp\.gemini\`。

## 1. 路徑與 C 槽保護
1. **禁止寫入 `C:\Users\Joy\.gemini\`：** 不得建立任何 Agent 暫存／草稿檔，也不得再修改或擴充 `C:\Users\Joy\.gemini\GEMINI.md`（該檔僅保留極簡指標）。
2. **一律改寫入 `D:\temp\.gemini\`：**
   - 全域規則更新：本檔 `D:\temp\.gemini\GEMINI.md`
   - 暫存／訊息／草稿檔：`D:\temp\.gemini\scratch\`
3. **請勿移動或刪除** `C:\Users\Joy\.gemini\` 內系統程式與登入憑證檔（`antigravity\`、`bin\`、`config\`、`oauth_creds.json`、`google_accounts.json`、`settings.json`、`state.json` 等）。

---

## 2. 省額度子代理模型分流規則（`/learn`，2026-12-03；2026-12-06 擴充）
- **大量唯讀掃描／大檔查核／整理 log：** 主動以 `invoke_subagent` 派遣 `flash_lite`（或 `flash`）子代理分擔，節省主模型額度與上下文。
- **例行 PR／Issue 查核＋套範本產派工／交接檔：** 凡查核 PR／Issue 狀態與長留言（如 `gh pr view`）、核對交付摘要或 QA 報告，以及依既有範本填空產出標準流程交接檔，預設主動派遣 **`flash` 子代理**（`self`）執行，避免大量輸出汙染主模型上下文。
- **核心規格決策與純文件 PR 獨立內審：** 一律維持原模型（`inherit`）不降級，確保品質。

## 3. PO 溝通詞彙偏好（2026-12-13）
- 與 PO 溝通測試用固定資料（fixture）時，一律稱呼為 **mock data**，**不要說「夾具」**。
