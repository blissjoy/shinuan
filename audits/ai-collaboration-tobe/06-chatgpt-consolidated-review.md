# 四方整合裁定與治理衝突
署名：ChatGPT 網頁版｜2026-12-21｜PO 已裁定方向，尚未正式生效
## 來源
[Gemini](responses/gemini-response.md)、[Claude](responses/claude-response.md)（以 §12 修正優先）、[Copilot](responses/copilot-response.md)、[Codex](responses/codex-response.md)、[PO 裁定](09-po-decisions.md)。回覆 blob 分別為 dbd9c493de086617dd43a2f6f0519bd907d768d6、0c2e68c743d669290149aba6b29aba37b4f1c4e8、179f0960ba1939788278d6404f3f8269123efff1、f6ae4f741aa011c4792ab787d4ee2aba949111a7。
## 收斂矩陣
|來源問題|處置|
|---|---|
|Gemini 1–3：工程分工、規則、質疑|採分級 preflight；Gemini 不兼任 RD，規則先驗證後縮短|
|Gemini 4：Part B、摘要|延後生成不等於免測；PR 公開摘要與私有完整證據分離|
|Gemini 5–6：美術、子代理、換帳號|二階段驗收、真實 license；單視窗 compact，不假設換帳號清空上下文|
|Claude 1–3：Session、核對、交付|採 §12；只讀必要規格，Manager 核證據不重跑無必要全量；DEV 可再阻擋|
|Claude 4–7：載入、模型、交付、usage|Opus 主窗，Script 優先；沿用現有日誌與 git，不強制新增 delivery.json|
|Copilot：CI、Part B、增量、collector、fallback、量測|保留同 Head 獨立實測；能力與額度先查；不以模型名或 CI 代替獨立性|
|Codex 1–5：首審、增量、同 Head、規則、用量|採完整首審及有證據增量；誤判由 Reviewer 更正；禁止任意自動改派|
|ChatGPT 自評|不重複例行外審；重大需求與治理稽核，無本機能力不得聲稱實測|
## 強制治理衝突（先揭露，未解除）
已讀 master AGENTS.md。§6/§7 目前指定 ChatGPT 程式外審及純文件 Gemini→ChatGPT；D08 Rev.1 的彈性外審調度須經正式文件 PR 生效，純文件維持原雙段，作者不得自審。§6 要求同最終 Head 獨立 worktree 實測 PASS，CI reuse 只能補證，不能代替；額度不足不能直接放行。§6/§7 要求完整交接與報告存 Dropbox，故不採 Gemini 所提公開 PR 為唯一完整來源，改私有權威原件＋核准公開摘要/鏡像。§6 子代理只傳核准路徑、SHA、範圍，短派工不得夾帶主窗結論。§1.1 禁區、§4 權限、P-08/GOV-003/MOS 最低標準全部保留。公司私有制度未重新取得原文，正式 PR 前由有權角色核對，若不一致停止。
## 免費方案
Copilot Free 可能連 A 都無法完成；現行 §7 已有 Claude qa fallback，非新增豁免。若同一 Claude 執行環境不能證明獨立性或公司制度不允許，停止 WAITING_PO；不得假定不同子代理必然獨立。ChatGPT Free 不承諾工具、上下文或額度；Codex 也須核能力與額度。詳見 07。
## 結論
採納方向不等於已驗證成效。四方回覆屬自報，未重跑本機測試。三案試行後才決定全面導入；本分支文件不覆蓋 master。

## 外審彈性調度補充（D-TOBE-08 Rev.1）
D08 Rev.1 取代本文 Codex 固定預設表述：Codex CLI 優先、ChatGPT 網頁版備援，依實際能力與額度調度。正式 AGENTS.md PR 應定義必要獨立外審角色而非綁定單一工具。
