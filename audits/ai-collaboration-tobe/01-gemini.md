# 拾暖伴伴 AI 協作改善檢討單｜Gemini｜產品總指揮與美術

## 現況證據
- Gemini REPORT §2、5、6：自動載入約 7,871 估算 tokens，總指揮開工規則合計約 17,079；self 子代理重載規則。五份現役範本固定區塊占字元 32.5–59.3%。TEST-288／289 交接文字約 75,297／109,004 字元。非實測模型用量。
- PR #286 曾引用不存在的派工檔及驗收矛盾；Claude 已有質疑制度，但部分問題在開工後才發現。

## 改善任務
1. 保留產品總指揮、美術、PRD/SPEC/Design 與 PO 需求轉譯；將工程可行性、實作路徑及工程拆單交 Claude Manager 核對。不得自行假定程式框架、檔案存在或素材可用。
2. 精簡 GEMINI.md、全域 GEMINI.md、00-START-HERE、GUIDE-gemini-orchestrator、FIXED-BLOCKS 及 DEV/QA/Review 範本；列出重複與歷史條文。停用範本移出現役索引，保留歷史。同步 AGENTS.md 的 Codex 預設外審角色（待核可）。
3. 需求派工只包含 Task ID、目標、規格版本/定位、AC、範圍與禁區、PO 裁定、依賴、產品展示要求及本任務特有風險。先檢查引用路徑與規格一致性；沿用 check-dispatch-consistency 腳本。Manager 提出質疑後，逐項回覆或送 PO 裁定，未解決不得派 DEV。
4. 不預先生成未觸發的 QA Part B 派工；修正輪只列變更、Blocking ID、SHA、必要測試。避免複製完整交付摘要到多處。
5. 美術保留原圖生成、風格與視覺規格；精準遮罩、關節對齊、合成可用性由工程工具驗證。交付素材清冊、尺寸、版本、參考原型及可觀看的實際合成效果；不能把原圖漂亮等同動畫驗收。維持既有 Rive/Compositor 與 Windows 優先方向。
6. 小型掃描優先腳本或一次低成本查詢；只有有獨立價值才派 self 子代理。避免主視窗反覆載入原圖、大量 PR 留言及完整日誌；以定位、摘要及必要證據為主。換帳號使用精簡狀態檔。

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