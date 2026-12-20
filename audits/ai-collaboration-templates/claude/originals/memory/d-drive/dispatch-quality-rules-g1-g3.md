---
name: dispatch-quality-rules-g1-g3
description: PO 2026-12-04 核准 G-1～G-3：派工包寫明完整度、共用套件用 opus、送 ChatGPT 前先派 reviewer 子代理預審
metadata:
  type: feedback
---

PO 於 2026-12-04 核准（紀錄在 `SHINUAN-STRATEGY-01\po-decisions.md` G-1～G-3）：

1. **G-1：** 派工包的驗收條件要寫明完整度：驗證須涵蓋契約全部欄位；出錯路徑須釋放資源並附測試；文件的說法不得超出實作。
2. **G-2：** 新建共用套件或公開 API 用 `opus`；修 bug、擴充、依審查意見修正用 `sonnet`。
3. **G-3：** 程式碼 PR 送外部 Code Review（現為 Codex CLI；額度用盡時 ChatGPT 網頁版）前，先派 `reviewer` 子代理預審（不得用 `haiku`；不告知 Manager 的結論）。預審不取代外部 Code Review，也不取代獨立 QA。

**Why:** PR #128、#131 共被外部審查退回 3 次。原因是派工包的完整度沒有寫清楚，加上錯誤處理路徑有疏漏；自測只能涵蓋開發者想到的情況。

**How to apply:**
- 寫派工包時，檢查 G-1 是否寫入。
- 選模型時，依 G-2 判斷。
- 子代理交付後、送外部 Code Review 前，先跑 G-3 預審。

相關：[[dev-prompt-forbidden-git-ops]]、[[use-dropbox-templates-for-dispatch]]
