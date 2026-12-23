# TO-BE 協作規格 v0.1
署名：ChatGPT 網頁版｜依 2026-12-21 PO D01–D12｜待正式治理 PR 生效
## 1 權責
PO 決定產品、授權、例外及合併。Gemini 總指揮：需求、AC、規格、美術、進度；不得寫程式（含 scripts），逐案 PO 書面例外。Claude Opus Manager：工程可行性、拆單、派 DEV、核交付；Script 優先機械工作，Sonnet 一般工程，Opus 複雜工程；保留既有 Haiku 限機械唯讀、不得 QA/Review。Manager 不得同案兼任獨立 QA/Reviewer。Codex CLI 優先工程外審，ChatGPT 網頁版為彈性備援；ChatGPT 網頁版重大需求、治理、爭議及經授權外審備援。Copilot 為預設 QA 工具，非唯一工具。純文件維持現行結構檢核及 Gemini 獨立內審→ChatGPT 外部複審，作者不得自審；無獨立人選時呈 PO，不自行改派。
## 2 流程
Issue/PO 授權→Gemini 需求→Manager preflight→DEV→獨立 Review APPROVED→同 Head 獨立 worktree QA PASS→PO 體驗驗收及 R3-A。新 Head 重走兩門檻。未完成 BLOCKED/WAITING_PO，禁止普通 PO_REVIEW。現行公司及專案治理優先。
小單：單一風險封閉模組、AC 明確、無跨層/架構/素材依賴，快速核對；其餘在 Design 定稿前工程審查。所有任務記 READY/BLOCKED、Base、規格定位、AC、路徑、依賴、基準測試、素材及未決問題。既存基準失敗不得掩蓋；依影響阻擋或 PO 裁定。只核必要規格原文，DEV 發現新問題仍停止相關工作。Manager 核 diff 對 AC、原始測試日誌及缺口，不無條件重跑全部。
## 3 Session
單一主窗、Opus 不因節省而中途換模型。主動提示 /compact：任務階段完成、上下文接近工具上限、重複工具輸出或明顯膨脹時；先更新既有 PROGRESS/交接狀態（任務、SHA、授權、決策、已驗/未驗、下一步，約30行目標），壓縮後核對原始裁定。門檻試行校準，不強迫 PO 換窗；帳號切換不視為上下文清除。子代理只接核准路徑、SHA、範圍，無主窗心得。
## 4 Review
首審核規格、完整 diff、呼叫端、錯誤路徑、測試證據；區分讀測試與實跑。增量須有可信前次 Head、結論及影響封閉證據，檢查新回歸，不只舊 Blocking。Base/AC/依賴/架構改變或證據不足恢復完整審查。同 Head 純補定位核補件；裁定改變重核相關範圍；誤判由 Reviewer 更正並保留歷史。發布及 QA 前重核遠端 Head。結果與 Blocking 數一致，未完成不得 APPROVED。
## 5 免費額度下的 QA 容量
每案開工預檢 Copilot、Claude qa、Codex、ChatGPT 的實際能力、剩餘額度（不可見 UNKNOWN）、worktree/依賴/裝置/發布能力；預估需求並保留 QA 容量，避免大量開 PR 後才發現無人驗收。Copilot Free 不承諾每 PR 可做 A 或 B；不得用固定月額假設。
A：環境、同 Head、CI provenance、必要獨立實測及客觀證據。B：依風險/未覆蓋 AC/探索與破壞性需要生成；B 必需而無額度不得 PASS。每案保留現行獨立探索與破壞性最低要求（含現行要求的 probe 數），不得降成僅一項。CI 只重用同 SHA、可信環境、非性能確定性證據；QA 必須在獨立 worktree 親自實測，性能/裝置/跨層等按風險驗。初期不激進縮減回歸。
|情況|處置|
|---|---|
|Copilot 可完成|執行 A 與所有必要 B|
|只能完成部分|保存原始證據、未驗清單；依現行 §7 啟用 Claude qa fallback，記錄改派依據，必要時重驗|
|Copilot 連 A 都不能|直接走現行 Claude qa fallback，不浪費一次空派工|
|Claude qa 無額度/隔離不成立|WAITING_PO，排隊等額度或 PO 書面指定符合制度的獨立執行者|
|ChatGPT Free/Codex 外審不可用|保存範圍，PO 裁定等待或合格獨立備援；不以 DEV 自審替代|
Claude qa 必須獨立 session/worktree、未參與該案 DEV、只收原始規格/核准範圍，不收 DEV 結論暗示；若制度要求更嚴遵從。接手者核原始證據、Head、環境、覆蓋並對最終 PASS 負責。無可信證據完整重驗。不得自動跨角色改派或因額度豁免。可在開工前合併高度相關且可驗收的工作包，避免碎片 PR；不得事後合併未驗 PR 或擴大風險範圍。
## 6 產品驗收
Android/Web 為正式平台（依任務適用範圍）；Windows 僅工程預覽。Gemini 提供風格、原圖、總覽、真實 license 狀態；工程驗遮罩、關節、合成及動態。QA 提供操作錄影、裝置/版本、frame/FPS（適用時）、錯誤及 AC 對照；PO 主觀體驗獨立於 QA 客觀 PASS。靜圖不能證明動畫。無裝置則未驗，不宣稱完成。
## 7 生效
本文件是 PO 核准方向的目標規格，不是現行 AGENTS.md 替代品。正式 PR 及試行授權依既有治理；不改 PRD 數值、禁區、權限、獨立門檻。

## 外審彈性調度補充（D-TOBE-08 Rev.1）
本節優先於前文固定預設表述。Gemini 預檢並調度 Codex CLI 優先、ChatGPT 網頁版備援；任一合格入口對最終 Head 完成有效 APPROVED 即可，不需雙重外審。不得假設兩入口額度獨立或 Free 固定可用量。跨工具接續核前輪原始證據、規格、Head、Blocking 與影響範圍；不足則完整重審。兩者不可用則 WAITING_PO，依既有授權及 PO 裁定處理。
