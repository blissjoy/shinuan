# 拾暖伴伴 AI 協作改善檢討單｜Claude｜Manager、DEV 與 Subagent

## 現況證據
Claude README §5–12：207 主 Session、440 子代理；cache read 2,915,626,659，約占輸入側 97%；單一長 Session 1,454 次請求、最大前文 964,516。ART-03 R3 主 Session 約 1,891 萬 cache read。首請求中位數互動 55,682／CLI 41,417；專案規則與 Hook 約 12,000 為估算。DEV R0 與範本同文 48%，修正 R2 與 R1 同文 48%。46 次 Opus developer 的 cache read 高於 238 次 Sonnet developer，但任務難度未控制，不代表模型本身較浪費。

## 改善任務
1. 最高優先處理長 Session：以工作階段為界，完成 preflight、實作、修正或驗證後評估是否接續新 Session。不得每次工具呼叫都重開；比較冷啟動與累積成本。試行警示門檻由實測決定，非硬性 token 上限。狀態檔只留 Task/Head、已完成、未完成、裁定、證據路徑、下一步及阻塞；避免重讀全歷史。
2. Manager 在派 DEV 前親自核對 PRD/SPEC/Design、Repo Base、實際技術棧、依賴、素材、測試基準、AC 與授權範圍。沿用 blocked-questions.md；重大疑問未解不得開工。精簡記錄 READY/BLOCKED、證據、待裁定。ART-DEV1、UX-ADOPT-REVAMP、TEST-288 作為回歸案例。
3. DEV 可再次質疑，不得自行補產品決策；Manager 驗證 Subagent 交付、錯誤路徑、測試及 AC，而非只轉貼摘要。保留角色隔離與實際執行者署名。
4. 精簡 CLAUDE.md、AGENTS.md 匯入、.claude/agents、SessionStart Hook、MEMORY 索引及 DEV/FIX 範本；確認 worktree 與主 Repo、互動與 CLI、子代理的載入差異。清理已結案索引與過時 ChatGPT 外審規則；不得刪除未被技術強制的禁區或 Git 紅線。
5. Sonnet 為一般 DEV 候選預設；Opus 用於高難度架構、疑難除錯或經證明需要的任務；Haiku/腳本處理低風險機械工作。記錄覆寫原因，不硬性禁止必要高階模型。避免不必要子代理與重複讀取；工具輸出先定位、限制長度、保留失敗原始日誌路徑。
6. 交付摘要、PR、外審派工共用結構化來源；腳本生成 SHA、diff 清單、命令、退出碼、時間與署名，AI 負責語義分析。每輪修正只交 Blocking 對照與新證據。UI/動畫交付 Windows 可執行成果或影片，工程完成與 PO 體驗驗收分開。
7. 延用 Session usage 解析，分開 cache read/create、未快取輸入、輸出、主/子代理、模型與輪次；帳號涵蓋率及訂閱換算 UNKNOWN。試行比較長短 Session 的總成本與品質。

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