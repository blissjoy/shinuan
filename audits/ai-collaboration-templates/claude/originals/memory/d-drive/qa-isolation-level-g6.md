---
name: qa-isolation-level-g6
description: PO G-6：每份 QA 派工單必填「執行隔離等級」，依 runbook §0.5 Q1～Q4 客觀檢查表判定，QA 開工前複核
metadata:
  type: feedback
---

PO 於 2026-12-07 裁決 G-6（紀錄在 `SHINUAN-STRATEGY-01\po-decisions.md`）：

- 每份 QA 派工單都必須填寫「執行隔離等級」：`一般 worktree` 或 `OS 沙盒`。派工人不論是 Manager、Gemini 或 PO，都依 `GUIDE-copilot-qa-runbook.md` §0.5 的 Q1～Q4 檢查表作答：
  - Q1：執行外來或不受信任的內容；
  - Q2：破壞性檔案系統測試；
  - Q3：結束程序、開網路埠或連實機；
  - Q4：受測對象為守門或清理腳本。
- 任一題為「是」，就用 OS 沙盒，並寫明依賴處理方式：先在一般環境裝依賴、跑完底線回歸，只把相關測項放進沙盒。
- QA 讀完 diff 後須以同一張表複核。若本欄缺漏、結果不一致，或與實際執行環境不符，QA 一律停止並請 PO 裁決，判定標 `INCOMPLETE`。

**Why:** QA 派工單不一定由 Manager 撰寫，因此改用客觀規則判斷，不依賴派工人；QA 本身也不會自行判斷是否需要沙盒。

**How to apply:**
- 產生 QA 派工單時，填寫範本的 `{{QA_ISOLATION_LEVEL}}`、`{{QA_ISOLATION_CHECKLIST}}`、`{{QA_SANDBOX_DEPENDENCY_PLAN}}`。
- Gemini 的派工包會附「QA 隔離建議」，只能作為參考，須依最終 diff 重新作答。
- 給 Gemini 的交接文字：`SHINUAN-STRATEGY-01\gemini-handoff-g6.md`。

相關：[[use-dropbox-templates-for-dispatch]]、[[dispatch-quality-rules-g1-g3]]
