---
name: task-120-closeout
description: #120 結案收尾進行中：DoD 表已貼、純文件 PR #196（ADR-006）等 Gemini 內審；之後要給 PO 一句話轉 Gemini 改 PRD
metadata:
  type: project
---

2026-12-11：PO 裁定 C-1～C-4（tasks\SHINUAN-STRATEGY-01\po-decisions.md）：DoD 第 6 項免除；純文件 PR 範圍 ADR-006＋SPEC-MAP／ROADMAP／ADR-002；SPEC-MAP 先依 S1/S2 改並註明 PRD 待同步；拆單（U-6/U-7/F-3）等收尾完再說。PR #196 Head 93095f9，流程 Gemini 內審（PO 轉貼 prompt-gemini-internal-review.md，本機無 gemini CLI）→ Codex 外審 → PO R3-A。

**How to apply:** PR #196 完成後，依 PO 要求給「一句話」讓 PO 貼給 Gemini 修 PRD（同步 S1/S2、B3-02、B4-01、封版條件）。之後再處理拆單提案 closeout\next-split-proposal.md。

2026-12-11 更新：#120 已 CLOSED、PR #196 已合併 bf39e53。拆單討論稿已整理為 closeout\next-split-discussion.md（建議 U-7a/U-7b/U-6a/U-6b，F-3 併 #165/#179），待 PO 裁定 5 題。C-3 已完成：PRD v2.1.32（PR #198 合併 5a7bfb1）。
2026-12-11 PO 裁定 C-5～C-8（寫入 po-decisions.md）：順序 U-7a∥#129→U-7b→U-6a→U-6b；U-7a 由 architect(opus) 擬；B3-01b 開 tracking；F-3 暫緩（Gemini 補產圖中）。Issue 擬稿 closeout\issue-drafts.md 待 PO 確認才開。
2026-12-11 15:26 子代理開立 #199 U-7a、#200 U-7b、#201 U-6a、#202 U-6b、#203 B3-01b tracking；署名時間原寫 UTC 已由 Manager 改正。下一步：U-7a 派 architect(opus)、#129 並行。注意：Git Bash 的 TZ=Asia/Taipei 在本機無效，取台北時間用 PowerShell Get-Date。
2026-12-11 15:34 #199 開工：任務資料夾 tasks\SHINUAN-PARENTS-01；PO D4＝盤點＋增補（preset-parents 已有 14 隻，加菲一對不動）；派工包經 reviewer 預審修正；architect(opus) 撰寫 dev\parents-genetics-draft.md 中。
2026-12-11 #199 草案完成 dev\parents-genetics-draft.md（446 行，選項 A 24 隻）；待 PO 裁定 10 項，其中 7.5（形狀層規格 vs individual-genetics.ts:323）、7.7（compositor 缺遮罩畫單色）Manager 已抽查屬實；7.5～7.10 屬既有規格／實作落差，建議另立單。
2026-12-11 15:59 #199 PO D5～D8：眼色合法任一值、現有 12 隻不調整、形狀層＝品種預設（7.5 另開單）、改『色碼』設計（每色碼自動公＋母，玳瑁／三花只有母，色碼須可擴充，美術不分公母）。architect(opus) 改版中 → dev\parents-genetics-draft-r2.md；完成後給 PO 選單（初始色碼數、擴充機制、7.6～7.10）。
2026-12-11 #199 R2 草案完成（每品種 4 色碼共 42 隻）；PO 裁定 D9～D16 已記。剩：R3 定稿（補公母各自名字 D11、把裁定寫進正文）→ PO 核准名單 7.3 → R2 授權開分支放 docs/specs 建純文件 PR；另開規格落差 Issue（D7 形狀層、D16 彩蛋名／銀白斑）。
2026-12-11 #199 R3 定稿完成 dev\parents-genetics-draft-r3.md（42 隻，暫名不重複，Manager 已核對）；#204 規格落差單已開。待 PO 核准名單＋基因（7.1、7.2），Manager 觀察：加菲重點色 ll 長毛、英短金漸層用 O 橘基因，待 PO 確認。
2026-12-11 16:52 #199 PO 核准 R4＋R2（D19）：分支 docs/issue-199-parents-colorway-design（已建，基準 5a7bfb1），只新增 docs/specs/SPEC-01-contracts-config-genetics/S1-05-preset-parents-colorway-design.md；developer(sonnet) 公開化產出中。之後：Manager 核對→commit/push/PR(Refs #199)→Gemini 內審 prompt→外審。注意 SPEC.md／build-docs-site.mjs 未授權修改，S1-05 可能成孤兒頁。
2026-12-11 17:01 #199 PR #205 已建（Head b68e245），交付摘要 dev\delivery-summary.md；Gemini 內審提示 tasks\SHINUAN-PARENTS-01\prompt-gemini-internal-review.md 待 PO 轉貼；待裁：S1-05 是否登錄 SPEC.md／build-docs-site.mjs。
2026-12-11 17:05 PR #205 Head ca3a8b2（+SPEC.md、build-docs-site.mjs，D20）；D21 Gemini 額度用盡改 Codex 單段外審；交付摘要已貼 PR；Codex 派工單 review\prompt-codex-review-r1.md 已過一致性檢查，reviewer 預審中，之後跑 run-codex-review.ps1 -Round R1。
2026-12-11 17:04 PR #205 Head 7be4fb6（commit3 §7 補 D20/D21）；Codex R1 背景執行中 → review\codex-review-r1.md（.log 查 exec 唯讀）。
2026-12-11 Codex R1 APPROVED（Head 7be4fb6，Blocking 0／Non-blocking 1：機率人工推導未程式驗證，已揭露）；PR 留言 7615547660；log 無禁區存取。待 PO R3-A 合併 #205；本機已切回 master。
2026-12-11 17:11 PR #205 已合併 d37e063（PO R3-A）；#199 狀態待處理；下一步 #200。
2026-12-11 17:11 #199 已關閉。
