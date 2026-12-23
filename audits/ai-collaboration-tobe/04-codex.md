# 拾暖伴伴 AI 協作改善檢討單｜Codex｜預設獨立工程外審

## 現況證據
Claude README §9：Codex R2 派工與 R1 同文 84%，兩份派工副本同文 91%。ASIS-04 五 PR 十輪審查 713,516 tokens，複審 346,690；必要複審不是浪費。PR #286 曾誤讀否定條件，造成同 Head 重審。

## 改善任務
1. 保留獨立工程外審，首輪核對原始需求、正式規格、Base/Head、diff、跨模組影響、錯誤路徑及必要測試。不得只讀 DEV 摘要或受內審結論污染。
2. 設計增量複審範本：前次已審 Head、新 Head、前輪 Blocking ID、修正證據、增量 diff、受影響呼叫端與必要回歸。若 Base、規格、AC、依賴或架構變動，或無法取得前輪可信證據，擴大審查乃至完整重審。不得只確認前輪 Blocking 而漏掉新缺陷。
3. 同 Head 純補件僅驗證新增證據；若改變驗收條件則重驗相關實作。明確區分 Blocking、Non-blocking、超出範圍的新 Issue。審查結論須含 SHA、APPROVED/CHANGES REQUESTED、Blocking 數與證據；未驗證不得宣稱實測。
4. 精簡 CODEX/AGENTS 入口、Review 範本與 FIXED-BLOCKS 重複條文；確認 CLI/worktree 載入。與 Gemini/Claude 協調單一派工來源，腳本生成 SHA 與輪次，不複製整份報告。先定位檔案與 diff，再按需展開；避免完整日誌重讀。
5. 記錄首輪與複審 token、cache（若有）、工具輸出及重審原因；比較增量模式品質與成本。額度不足時依正式例外由 ChatGPT 或其他獨立角色接手，不降低標準。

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