---
name: use-dropbox-templates-for-dispatch
description: 所有派工單（Claude 開發、Code Review、Copilot QA 兩部分）一律從 Dropbox templates\ 範本產生，並全文留言到 PR
metadata:
  type: feedback
---
派工單一律從 `D:\Dropbox\ai-bridge\shinuan\templates\` 範本產生，不得自行改結構，並全文留言到 PR：
- Claude 開發／修正：`TEMPLATE-prompt-claude-dev.md`
- Code Review（Codex CLI 與 ChatGPT 網頁版共用）：`TEMPLATE-prompt-code-review.md`（已內建「請以台灣繁體中文回覆」與 `APPROVED`／Blocking 數要求；舊 `TEMPLATE-pr-chatgpt-dispatch.md` 已停用）
- Copilot QA：主派工單 `TEMPLATE-prompt-copilot-qa.md`＋第二部分 `TEMPLATE-prompt-copilot-qa-partB.md`（第一部分仍依前例手寫固定指令清單）

**Why:** PO 2026-12-05 要求（Manager 自寫派工單格式不一致、只放 Dropbox）；2026-12-04 PR #128 審查用英文回覆，PO 閱讀不便。
**How to apply:** 產生後跑 `check-dispatch-consistency.mjs`（兩部分 QA 用 `--two-part`）。範本若改由 ChatGPT 網頁版手動送審，複審留言也要重複「台灣繁體中文回覆」。相關：[[dispatch-fixed-blocks]]、[[dispatch-quality-rules-g1-g3]]
