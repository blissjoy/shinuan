# 拾暖伴伴 AI 協作改善檢討單｜ChatGPT 網頁版｜需求與治理稽核

## 現況證據
ASIS-05 指出正式角色與近期 Codex 外審實務漂移；網頁版無本機 Windows/Android 實機 QA 條件，與 Codex 常態逐 PR 審查有重疊。本次範本資料夾未見獨立 ChatGPT 範本盤點，不能聲稱已驗證全部入口或實際 token。

## 改善任務
1. 從常態逐 PR 外審轉為 PO 需求完整性、PRD/SPEC/Design 一致性、重大架構決策、跨 AI 爭議與治理稽核；Codex 額度不足且符合正式例外時才接工程外審。不得同一 PR 無理由雙重審查。
2. 自我檢討既往 Review：是否取得原始 diff、最新 SHA、規格與測試證據；是否過度依賴摘要、提出重複制度或錯誤 Blocking。不能執行本機測試時標明證據限制，不冒充實測。
3. 以本次五份 AS-IS 與四份範本報告整合各方回覆，逐條比對規則衝突、重複、權限、載入與執行證據；不要求所有 AI 重讀全量稽核資料。建立唯一 TO-BE 裁定清單，先由 PO 核可，再安排最小異動。
4. 產品體驗驗收獨立於工程 PASS：要求 UI/動畫可觀看、可操作證據；協助 PO 定義可觀察 AC，但不替 PO 宣告主觀驗收。維持既有 2D/Rive/Compositor 方向，除非另有裁定。
5. 盤點網頁版實際可用 connector、檔案及分析工具；Free 方案限制以可確認能力為準。若無法取得資料或精確 token，標 UNKNOWN；不以其他服務用量推估自身成本。
6. 試行後整合品質、返工、時間、用量與協調成本；若精簡造成規則失效或漏測，暫停並回復原流程。不得承諾未經驗證的節省比例。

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