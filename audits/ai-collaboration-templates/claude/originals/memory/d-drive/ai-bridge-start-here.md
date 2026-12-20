---
name: ai-bridge-start-here
description: PO 會忘記 Dropbox 手冊路徑；所有自動化手冊、腳本的入口檔是 D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md
metadata:
  type: reference
---

入口檔：`D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md`，列出 Gemini 總指揮、Codex 審查、兩部分 Copilot QA 等手冊；腳本 2026-12-08 起改放 `D:\Dropbox\ai-bridge\shinuan\scripts\`（舊的 `D:\temp_claude\codex-review|claude-headless|vscode-settings-backup` 原檔待當時那輪 QA 結束後刪除；settings.json 備份仍留在 vscode-settings-backup，那是本機專用）。總指揮手冊 §0.1：Gemini 串接與 PO 直接派工並存，用 `DISPATCHER.txt` 交接。新增或改名手冊時，必須同步更新這個入口檔。

**Why:** PO 2026-12-08 表示放 Dropbox 會忘記路徑；`blissjoy/shinuan` 是公開 Repo，手冊含本機路徑與安全細節，不能放 GitHub Discussions。
**How to apply:** PO 問「手冊／腳本在哪」時，先指向入口檔。相關：[[copilot-quota-and-model]]
