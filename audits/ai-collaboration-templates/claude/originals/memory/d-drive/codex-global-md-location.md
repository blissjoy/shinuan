---
name: codex-global-md-location
description: Codex 全域 md 規則一律放 D:\Temp\.codex\，C:\Users\Joy\.codex\AGENTS.md 只轉址
metadata:
  type: feedback
---

Codex（VS Code／CLI）的全域 md 規則放在 `D:\Temp\.codex\`；`C:\Users\Joy\.codex\AGENTS.md` 只是轉址檔，要求 Codex 開工先讀 `D:\Temp\.codex\` 底下所有 .md。

**Why:** PO 2026-12-18 指示，以後要加的 Codex 規則直接加在 D 槽。
**How to apply:** 新增或修改 Codex 全域規則只改 `D:\Temp\.codex\`，不得把規則內容寫回 C 槽轉址檔。Codex Dev 手冊見 Dropbox `templates\GUIDE-codex-dev.md`。
