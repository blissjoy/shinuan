---
name: copilot-quota-and-model
description: Copilot 方案只付一個月（2026-12-06 開通），QA 必須指定模型並記錄額度；code chat 無模型參數
metadata:
  type: project
---
PO 的 Copilot 2026-12-06 開通月費（每月 1500 點高級額度，超額未開啟（$0 預算）），PO 只付了一個月，下個月不一定續買（月費或 Free 都有可能）。`code chat` 沒有指定模型的參數（-m 是模式）；過去 QA 用 Auto，實際被分到 mai-code-2。

**Why:** 2026-12-08 總指揮派工耗用大量額度，手冊原本沒規定 Copilot 模型與額度。
**How to apply:** Copilot QA 依 templates\GUIDE-two-part-copilot-qa.md §2.4（指定模型、禁止 Auto、用 `gh api copilot_internal/user` 記錄額度、停止條件、Free 模式 §2.4.4）。每個任務都要重新判斷方案。自訂代理檔方式 2026-12-08 21:28 試跑失敗（仍為 mai-code-2）。改用腳本暫時切換 VS Code `chat.defaultModel`（PO 授權加入 `"auto"` 基準，新雜湊 3AA4…89CC），21:32／21:33 實測 haiku／sonnet 皆生效；run-two-part-qa.ps1 v4 已內建 -ModelA/-ModelB、模型核對（結束碼 6）、額度紀錄與 PR 留言警示。PO 2026-12-08 裁定預設：第一部分 mai-code-2-flash、第二部分 mai-code-2（當時 5 折）；高風險任務傳 -ModelB claude-sonnet-5.5；不用 Copilot Fusion。手冊 §2.4.2 方式甲。

## 零輪詢（PO 2026-12-09）
- Gemini 總指揮的 60 秒輪詢是 Gemini 額度暴增主因之一 → 改為 Claude/Codex/QA 一律背景啟動、只等 Antigravity 指令結束通知。
- run-two-part-qa.ps1 v4.1：Send-Alert 加 Windows 桌面通知（NotifyIcon 氣球）。原因：gh pr comment 以 PO 本人帳號張貼，GitHub 不通知本人。

## v5（PO D7，2026-12-09）
- 實測：R1 第二部分 26＋14 點、R2 第二部分 23 點（第一部分各約 1～2 點）→ 成本在第二部分整份讀 diff（R2 存成 266 KB）。
- run-two-part-qa.ps1 v5：第一部分後產生 `<Out>\digest\`、`-PrevProbes` 複製上輪 QA 探針、PR Head≠-Head 結束碼 7、摘要失敗結束碼 8；派工訊息附模型 ID 供署名（Copilot 自己讀不到，R2 署名寫 UNAVAILABLE）。新增必填 `-Base -Head`。之後每輪比較第二部分用量（手冊 §2.4.3）。
