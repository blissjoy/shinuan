---
name: po-pending-section-in-delivery
description: 交付摘要／PR 內文固定「## 待 PO 裁定」一節；總指揮送審前必查，否則 PO 會漏裁（#181 Q6、D4）
metadata:
  type: feedback
---
2026-12-09 PO 發現 #181 交付摘要寫「是否另案優化請 PO 決定」（debug 首次舞台載入 140 s），但 Gemini 沒問就連跑 Codex R1～R4，PO 也不知道要裁決。

**Why:** 待裁事項只寫在「揭露」段落，總指揮手冊 §6 停止條件也沒涵蓋這種情況，所以就漏掉了。
**How to apply:** 開發範本交付要求已加入固定的 `## 待 PO 裁定` 一節（沒有寫「無」），PR 內文照抄。總指揮手冊 §6：這一節不是「無」就寫進 gemini-questions 並通知 PO。我自己當 Manager 交付或轉述 Subagent 結果時，也要主動把「請 PO 決定」的事項提到 PO 面前，不可埋在摘要裡。PO 裁定後寫進該任務 po-decisions.md，並在 PR 留言記錄。相關：[[dispatch-fixed-blocks]]
