# 拾暖伴伴 AI 協作改善檢討單｜GitHub Copilot｜獨立 QA

## 現況證據
Copilot REPORT §3–7：63 份快照、255,235 字元，不代表單次載入；歷史 token、實際讀檔次數 UNKNOWN。單次與兩部分 QA 指南並存；sandbox、依賴、CPU 與計時條件會影響有效性。近期獨立 QA 有豁免，不能視為全案覆蓋。

## 改善任務
1. 保留獨立 QA、探索性與破壞性測試、回歸及異常邊界。CI 負責確定性重複測試，QA 核對同 Head 的 CI 原始證據、環境及覆蓋，再執行必要獨立測試；不得把 DEV 自測直接當 QA PASS。
2. 精簡 .github/copilot-instructions.md、QA Part A/B 範本及 runbook；明確唯一現行指南，舊指南標歷史。驗證自動載入及 sandbox 中規則可見性，未證實則保留必要任務紅線。
3. QA 派工只列 Head、AC、風險、環境、測試範圍、證據與觸發 Part B 條件。Part B 僅在實際需要時生成，不降低現有正式要求。
4. 先驗證依賴、symlink、sandbox、CPU、計時與工具；環境失效標 BLOCKED/INCOMPLETE，停止無效重試。Fallback 需記錄實際模型、角色、獨立性及 PO 授權。不得用讀碼代替實測。
5. 以腳本記錄 Review SHA、QA SHA、命令退出碼、測試證據、環境與結果；Head 改變時依影響重驗，不沿用失效 PASS。UI/動畫需實際畫面或操作證據，主觀產品驗收交 PO。
6. Pro 到期後以實際可用免費額度與工具為準；不得猜測方案限制。提出 CI 可承接項目與必要 fallback；保留 QA 獨立性。記錄可取得點數與模型，無 telemetry 標 UNKNOWN。

## 共通約束與回覆要求

本文件為 ChatGPT 網頁版提出的 TO-BE 改善提案（2026-12-20），不是已生效規範。先檢討、提出反證及最小修改方案；未經 PO 核可不得修改正式規則、程式、權限或自行開工。兩個 Gemini／Claude 帳號各為額度備援，不是平行人力。

- 保留 Protected PO Notes 禁區、Git 授權、獨立性、防污染、正式 Review → QA → PO 合併授權；例外須依現行 PO 書面裁定。不得以節省額度為由跳關。
- 每條規則指定唯一權威來源、適用角色、版本及載入方式。先驗證各入口與子代理確實載入，再刪除重複文字；未驗證則保留必要紅線。不得只把長文移到另一個必讀檔案。
- 保留原始證據；公開資料不得包含公司機密、憑證、隱藏指令或受保護資料。一次性公開授權不得延伸為常態授權。
- 不新增平行管理制度；優先修訂現有文件與腳本。所有新增欄位須說明用途及成本。
- 以三案試行：小型工程修正、跨模組功能、美術動畫。比較相近複雜度的歷史基準：開工後需求問題、返工、審查輪次、首次可用成果時間、QA 完成度、PO 體驗、各服務可取得的用量。區分實測、估算、UNKNOWN；cache read 不等於扣款或訂閱額度。不得預設節省比例。

## 請回覆 PO（繁體中文）

逐項以 ACCEPT / MODIFY / REJECT / UNKNOWN 回覆，附原規則路徑與條文、實際案例、原因、預計修改檔案與具體 before/after、風險、驗證方法及依賴角色。提出可刪、可合併、可自動化、必須保留的條文清單；列出需要 PO 裁定事項。若已存在同等機制，直接引用，不再新增。先交付檢討報告，等待統一裁定，不自行實施。

## 來源
- [AS-IS 自評目錄](https://github.com/blissjoy/shinuan/tree/ai-collaboration/audits/ai-collaboration-asis/)
- [範本稽核目錄](https://github.com/blissjoy/shinuan/tree/ai-collaboration/audits/ai-collaboration-templates/)
- [Claude 實測與重複比對](https://github.com/blissjoy/shinuan/blob/ai-collaboration/audits/ai-collaboration-templates/claude/README.md)
- [Gemini 範本報告](https://github.com/blissjoy/shinuan/blob/ai-collaboration/audits/ai-collaboration-templates/gemini/REPORT.md)
- [Copilot 範本報告](https://github.com/blissjoy/shinuan/blob/ai-collaboration/audits/ai-collaboration-templates/copilot/REPORT.md)