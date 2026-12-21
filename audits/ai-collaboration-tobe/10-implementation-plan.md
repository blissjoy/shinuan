# 實作與驗收計畫
署名：ChatGPT 網頁版｜待逐案立 Issue 及授權
## 工作包（不是已建立 Issue）
|WP|主責|依賴|交付與 AC|
|---|---|---|---|
|01 治理與容量基線|Gemini/Claude Manager|無|核公司制度、master 規則、私有範本版本；確認免費工具能力與 fallback；列衝突及正式文件 PR，未生效沿用舊規則|
|02 Session 與 preflight|Claude Manager/Gemini|01|現有狀態檔短版、compact 觸發、大小單 READY/BLOCKED；測缺依賴、錯規格、基準失敗|
|03 入口與範本|各角色|01|入口載入矩陣、去重前後、負向拒收；未驗證不移除紅線|
|04 派工組裝與檢查|Claude DEV|02,03|08 所列生成器/一致性檢查及 fixture；獨立 Review/QA|
|05 交付與證據|Claude DEV|03|唯一原件、核准鏡像、角色/SHA/結果校驗、既有 usage 解析；無秘密外洩|
|06 Review 與 QA 調整|Codex/Copilot 設計，Claude DEV 實作|01,04,05|增量判定、A/B 延後生成、CI provenance、fallback 演練；錯 Head、必要 B 缺失、額度耗盡拒放行|
|07 產品體驗|Gemini/Claude/Copilot|01,05|Android/Web 適用 AC、錄影、客觀與主觀分離、license|
|08 三案試行|Gemini 協調，全角色|02–07|小型工程、跨模組、美術動畫各一案；完整同 Head 雙門檻及 PO 體驗|
|09 結案|ChatGPT 整合、PO 裁定|08|比較結果、缺陷與負擔、採納/修正/回退；正式全面導入須 PO 核准|
正式治理文件 PR 遵循純文件雙段；程式碼 WP 各自獨立 Review→QA→PO。不得因本計畫跳關。試行前核准具體分支與檔案範圍。
## 試行量測
歷史候選 #290 小單、#285 跨模組、#260 美術；匹配風險、平台、AC、QA 完整度，例外案分列。找不到可比基準只報個案。記錄開工後澄清、首交缺項、Review/QA 輪次及原因、首個可驗成果時間（等待另列）、PO 人工往返、QA 覆蓋/缺陷嚴重度、最終 Head、實際工具及模型。Claude 分列 cache read/write/output、請求數、最大前文；Codex 現有 tokens used；Copilot 有 telemetry 才記 premium interactions；Gemini 字元/子代理次數僅代理指標。UNKNOWN/ESTIMATE/MEASURED 分列，不跨服務相加，不預設節省率；腳本從現有日誌取數，不另派 AI 重讀。
## 免費額度演練
至少驗證 Copilot 可全做、僅 A、連 A 不可用三種情境；使用 fixture 模擬配額而非刻意耗盡。Claude qa 接手須證明獨立 worktree、角色隔離、同 Head 原始證據及實測；無可用 fallback 必須 WAITING_PO。ChatGPT/Codex 不可用也驗拒收及人工裁定。記錄 QA 排隊時間與 fallback 用量，避免把成本移到 Claude 而誤稱節省。
## 放行與回退
零新增重大治理缺口、無錯 Head/虛報/跳關、必要 QA 完成、產品 AC 及 PO 體驗通過；比較返工、時間、各服務用量與 PO 負擔，若任一惡化分析原因，不自動全面導入。重大漏失、隔離失效、規則缺載立即停止縮讀，恢復已驗證舊範本及完整核對，保留歷史，不改寫 Git。三案不能證明普遍節省率。

## 外審彈性調度補充（D-TOBE-08 Rev.1）
WP-01/03/04/06/08 增列 Codex 可用／不可用、ChatGPT Free 可用／不可用、雙入口不可用、跨工具接續證據完整／不足。以 fixture 模擬額度，不刻意耗盡；另驗實際入口能力。雙入口不可用須 WAITING_PO。記錄等待、改派原因、重審成本與 PO 介入，不假設額度獨立。
