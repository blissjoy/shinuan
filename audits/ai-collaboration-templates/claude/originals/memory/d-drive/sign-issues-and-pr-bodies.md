---
name: sign-issues-and-pr-bodies
description: 我建立的 GitHub Issue 主文、PR 內文、PR 留言，第一行都要加署名行（不只審查／QA 報告與交付摘要）
metadata:
  type: feedback
---
2026-12-09 我開 #182 時沒加署名，PO 問「為什麼沒署名」，之後補上了。

**Why:** PO 在 Q5 的指示是 GitHub 上的留言都要能一眼看出是誰寫的（多個模型共用 blissjoy 帳號）。SIGN v2 只列了報告類，但 PO 要的範圍是所有 GitHub 產出。
**How to apply:** 已正式納入 FIXED-BLOCKS SIGN v3。時間要 HH:mm，用 Git Bash `date "+%Y-%m-%d %H:%M"`（本機即台北時間；不要設 TZ=Asia/Taipei，Git Bash 不認得，會變 UTC）。Issue 主文、PR 內文、PR 留言第一行寫 `> **署名：** <角色>｜Claude Code（AI Manager）｜模型 <實際模型>｜<時間>（台北時間）`，角色例如「Issue 立案」「PO 裁定紀錄」；PR 內文結尾另加 Claude Code 產生標記。相關：[[dispatch-fixed-blocks]]
