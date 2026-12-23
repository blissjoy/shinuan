---
name: subagent-cost-fresh-for-small-fixes
description: 依審查意見做小修正時改派新的 sonnet 子代理，不接續原本脈絡龐大的子代理；developer.md 預設模型待加 sonnet
metadata:
  type: feedback
---

依審查意見做的小修正，改派一個**新的** `developer` 子代理，模型用 `sonnet`。只提供派工包路徑、`po-decisions.md`、審查原文、worktree 路徑與檔案範圍，以及禁止的 Git 指令。只有需要原有脈絡的大改動，才用 SendMessage 接續原本的子代理。

**Why:**
- 2026-12-05 的 /usage 顯示 `developer` 子代理占 47% 用量。
- #121 的子代理被接續了 4 輪，每次都帶著約 33 萬到 39 萬 tokens 的累積脈絡。
- 改用更便宜的模型不可行，因為 `haiku` 不適合實作。
- PO 核准 G-5（見 `SHINUAN-STRATEGY-01\po-decisions.md`）。

**How to apply:**
- 收到審查退回時，先判斷修正規模。小修正就派新的子代理。
- G-4 已完成：`.claude/agents/developer.md` 已有 `model: sonnet`（2026-12-09 核對）。

相關：[[dispatch-quality-rules-g1-g3]]、[[dev-prompt-forbidden-git-ops]]
