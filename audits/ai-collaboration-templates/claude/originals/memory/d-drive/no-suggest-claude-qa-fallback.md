---
name: no-suggest-claude-qa-fallback
description: QA 卡關時不要一再建議改派 Claude qa 子代理；PO 要的是讓 Copilot QA 能順利跑
metadata:
  type: feedback
---

PO 於 2026-12-07 明確表示：「不要一直叫我改派 claude qa!!」

**Why:** PR #166 的 Copilot QA 環境卡關（沙盒、Copilot CLI 模式、corepack ENOENT），Manager 在每一輪提出的選項中都列了「改派 Claude qa」，PO 已不耐煩。PO 的目標是修好 Copilot QA 流程，不是換掉 QA 執行者。

**How to apply:**
- Copilot QA 卡關時，只提出讓 Copilot 能跑通的方案，例如設定、沙盒、runbook、派工單的調整。
- 不要把 Fallback Claude `qa` 列為選項。只有 PO 主動提起，或 AGENTS.md 規定 Copilot Free 不可用（額滿）時，才可提及。

相關：[[copilot-quota-and-model]]、[[qa-isolation-level-g6]]
