# 拾暖伴伴 AI 協作入口（從這裡開始）

> 只要記住這個檔案：`D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md`
> 檔名以 `00-` 開頭，在資料夾中永遠排在最上面。找不到東西時，也可以直接問 Claude 或 Gemini：「入口檔在哪？」
> **每個新 session（Gemini、Claude）開工前都要先讀本檔與下方「現行規則總覽」；總覽連結的手冊章節，用到哪一步才讀那一節，不必開工就全部讀完（PO 2026-12-10，節省額度）。** `templates\HISTORY.md` 是歷史與實測紀錄，只在查原因時讀。 本檔與 `GEMINI.md` 等個別 Agent 指引有出入時，以本檔連結的手冊為準。

## 現行規則總覽（2026-12-10 更新，每個新 session 必讀；連結章節用到才讀）

| # | 規則 | 位置 |
| --- | --- | --- |
| 1 | **兩種派工方式並存：** Gemini 總指揮串接，或 PO 直接派工；同一任務同時只能有一個派工人，用 `tasks\<Task ID>\DISPATCHER.txt` 交接 | `templates\GUIDE-gemini-orchestrator.md` §0.1 |
| 2 | **派工單一律從範本產生，固定區塊不得改寫，派工前必須通過一致性檢查**（Codex 審查、兩部分 QA 腳本會自動擋下不合格派工單；叫 Claude 時派工人自己先跑） | `GUIDE-gemini-orchestrator.md` §0.2、`templates\FIXED-BLOCKS.md` |
| 3 | **閱讀範圍（額度紀律）：** Master PRD 只讀前 3 行核對版本；規格只讀派工單「規格定位表」列出的段落，不足時自行展開並在報告說明 | `FIXED-BLOCKS.md` READ-RULES 區塊 |
| 4 | **角色分工標準字串：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`；改派時另加「角色變更」行 | `FIXED-BLOCKS.md` ROLES 區塊 |
| 5 | **Claude 一律 `--model sonnet`、大單分段、前文 15 萬 token 自動壓縮** | `GUIDE-gemini-orchestrator.md` §3.1 |
| 6 | **Copilot QA 模型由腳本自動指定**（暫時切換 VS Code `chat.defaultModel`，自動核對 `agenthost.log`）：預設第一部分 `mai-code-2-flash`、第二部分 `mai-code-2`；高風險任務 `-ModelB claude-sonnet-5.5`；**禁止 Auto 與 Copilot Fusion** | `templates\GUIDE-two-part-copilot-qa.md` §2.4.2 |
| 7 | **Copilot 額度：** 每個任務先判斷是月費還是 Free（月費下個月不一定續買）；腳本自動記錄額度；停止條件與 Free 模式規則 | `GUIDE-two-part-copilot-qa.md` §2.4.3、§2.4.4 |
| 8 | **全自動時的警示：** 模型不符（結束碼 6）、額度超標（`QUOTA-ALERT.txt`）、設定未還原（結束碼 9）時，腳本會發 Windows 桌面通知並在 PR 留言留紀錄。**Gemini 不輪詢**（PO 2026-12-09）：Claude、Codex、QA 一律背景啟動，只等指令結束通知再醒來回報。沒有人能自動按停止鈕，該輪不得作為證據 | `GUIDE-gemini-orchestrator.md` §3.3 |
| 9 | **額度用盡時的備援（PO 每次決定）：** Codex 用盡→急則 PO 手動貼 ChatGPT 網頁版、不急則等重置；Copilot 用盡→等重置或改派 Claude `qa` 子代理。自動流程不得自行改派 | `GUIDE-gemini-orchestrator.md` §4 決策表、`GUIDE-codex-cli-review.md` §3 |
| 10 | **Merge 只有 PO 能核准；** Gemini 只能在 PO 逐 PR 授權後代為執行 | `GUIDE-gemini-orchestrator.md` §5.1 |
| 11 | **署名：** 審查報告、QA 報告、交付摘要，以及 GitHub 的 Issue 主文、PR 內文、PR／Issue 留言（SIGN v3，PO 2026-12-09），第一行都要有署名行（角色｜執行者｜模型｜時間 HH:mm），Gemini 內審、Codex、Copilot、Claude 都適用；缺署名通知 PO，不得代簽 | `FIXED-BLOCKS.md` SIGN 區塊、`GUIDE-gemini-orchestrator.md` §3.3 |
| 12 | **Copilot QA 第二部分縮小讀取範圍（PO 2026-12-09）：** 腳本 v5 先產生 `digest\` 摘要（不扣點）；第二部分派工單一律用 `TEMPLATE-prompt-copilot-qa-partB.md`（`QA-PARTB-READ` 區塊：先讀摘要、按需開單檔 diff、禁止整份 diff、可沿用上輪 QA 探針、除錯 3 次為限）；派工需傳 `-Base -Head [-PrevProbes]`；三份派工單 Head／輪次須一致 | `GUIDE-two-part-copilot-qa.md` 開頭 v5 說明、`FIXED-BLOCKS.md` QA-PARTB-READ 區塊 |
| 13 | **踩雷紀錄（PO 2026-12-09 D10）：** 派工前用功能關鍵字 grep `pitfalls\PITFALLS.md` 的「標籤：」行，把相關條目貼進派工單「相關踩雷」一節並隨派工單上鏈到 PR；範本該欄未填不能通過一致性檢查。同一原因退件 ≥ 2 次或花一整輪查根因時，任務結束前新增條目。**實機畫面驗收另守固定區塊 `ENV-RERUN`**：環境一變，所有畫面項目都重跑 | `pitfalls\PITFALLS.md`、`FIXED-BLOCKS.md` ENV-RERUN 區塊 |
| 14 | **減少反覆退件（PO 2026-12-09，PR #180 9 輪審查檢討）：** 開發交付摘要必附「D 對照表」，修正不得改壞先前已落實的 D 項（`DECISION-TRACE`）；Code Review 一次列完全部 Blocking／Non-blocking，增量審查也要查呼叫端，漏列的要標「前輪漏列」（`REVIEW-COMPLETE`） | `FIXED-BLOCKS.md` DECISION-TRACE、REVIEW-COMPLETE 區塊；`pitfalls\PITFALLS.md` PIT-014 |
| 15 | **待 PO 裁定不得淹沒在揭露裡（PO 2026-12-09，Q6）：** 交付摘要與 PR 內文固定有 `## 待 PO 裁定` 一節（沒有就寫「無」）；總指揮每次送 Codex 前都要檢查這一節，不是「無」就寫進 `gemini-questions.md` 通知 PO，裁定後轉寫 `po-decisions.md` 並在 PR 留言記錄 | `TEMPLATE-prompt-claude-dev.md` 交付要求第 3、4 點；`GUIDE-gemini-orchestrator.md` §6 |
| 16 | **QA 第一部分不得引用主派工單（PO 2026-12-10）**，檢查腳本自動擋 | `GUIDE-two-part-copilot-qa.md` §3 第 1 點 |

## 自動化流程手冊（`templates\`）

| 手冊 | 用途 | 狀態 |
| --- | --- | --- |
| `templates\GUIDE-gemini-orchestrator.md` | **Gemini 總指揮手冊**：整條「修正 → Codex 審查 → 兩部分 QA → 通知 PO」的串接方式 | 正常路徑 `VERIFIED`（PR #175）；修正循環待實測 |
| `templates\GUIDE-codex-cli-review.md` | Codex CLI 外部 Code Review（安裝、沙盒設定、自動上鏈、安全限制） | `VERIFIED` |
| `templates\GUIDE-codex-dev.md` | Codex（VS Code）擔任 Dev（有免費額度時代替 Claude）；範本 `TEMPLATE-prompt-codex-dev.md`；全域規則在 `D:\Temp\.codex\`（`C:\Users\Joy\.codex\AGENTS.md` 只轉址） | Reviewer 由 PO 每任務擇一（ROLES v2）；未實測 |
| `templates\GUIDE-two-part-copilot-qa.md` | Copilot 兩部分獨立 QA（沙盒切換、模型指定、額度、設定還原） | 流程 `VERIFIED`；v4 模型切換已單獨實測，完整 QA 待下一輪 |
| `templates\GUIDE-copilot-qa-runbook.md` | Copilot QA 執行規則（隔離等級、沙盒外白名單） | 現行 |
| `templates\GUIDE-auto-dispatch-copilot-qa.md` | 早期自動派工嘗試與根因紀錄（已被兩部分 QA 取代，留作背景） | 歷史 |
| `templates\HISTORY.md` | 兩本手冊搬出的歷史與實測紀錄（2026-12-10），開工不必讀 | 歷史 |

## Gemini 提問與討論

- `templates\gemini-questions.md`：Gemini 執行中遇到的問題寫在這裡，由 PO 或 Claude 回覆；PO 的裁定再轉寫進該任務的 `po-decisions.md`。

## 腳本（2026-12-08 起放在 Dropbox `scripts\`，換電腦會跟著同步）

| 腳本 | 用途 |
| --- | --- |
| `D:\Dropbox\ai-bridge\shinuan\scripts\run-codex-review.ps1` | 執行 Codex 審查，並自動把結果全文貼到 PR；派工前自動檢查派工單 |
| `D:\Dropbox\ai-bridge\shinuan\scripts\run-two-part-qa.ps1` | v5：兩部分 Copilot QA。第二部分前產生 `digest\` 摘要、沿用上輪 QA 探針、核對 PR Head、署名模型由派工端提供；另含 v4 功能：張貼派工單、切換沙盒與模型、核對實際模型、記錄額度、PR 留言警示、還原並驗證設定 |
| `D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs` | 派工單一致性檢查：固定區塊逐字比對、規格定位表行號、未填欄位、PRD 引用（`--templates` 檢查所有範本；`--two-part` 檢查兩部分 QA 三份派工單的 Head 與輪次一致） |
| `D:\Dropbox\ai-bridge\shinuan\scripts\settings-fix.json` | Gemini 以 `claude.exe -p` 叫 Claude 修正時用的最小權限設定（`--settings`） |

## 任務資料

- 每個任務：`tasks\<Task ID>\`（`task-package.md`、`po-decisions.md`、`dev\`、`review\`、`qa\`、`DISPATCHER.txt`）
- 派工範本：`templates\TEMPLATE-*.md`（Claude 開發 `TEMPLATE-prompt-claude-dev.md`、Code Review `TEMPLATE-prompt-code-review.md`（Codex 與 ChatGPT 網頁版共用）、Copilot QA `TEMPLATE-prompt-copilot-qa.md`＋第二部分 `TEMPLATE-prompt-copilot-qa-partB.md`；`TEMPLATE-pr-chatgpt-dispatch.md` 已停用）
- 固定區塊唯一來源：`templates\FIXED-BLOCKS.md`。要改共用規則只改這裡（版本號加 1），同步範本後執行 `check-dispatch-consistency.mjs --templates`

## 歷史（不再使用）

- `copilot-agents\shinuan-qa-a.agent.md`、`shinuan-qa-b.agent.md`：2026-12-08 以 Copilot 自訂代理檔指定模型的嘗試，試跑失敗（`code chat` 開的 Copilot 執行環境不套用），已改用規則 6 的做法。

## 不可放在公開處的內容

`blissjoy/shinuan` 是**公開 Repo**。手冊、腳本、本機路徑與安全設定細節只放在這裡（Dropbox），不得貼到 GitHub Issues、Discussions 或 PR。

## 演練

- `templates\trial\TRIAL-01-orchestrator-dryrun.md`：Gemini 總指揮乾跑演練（不改程式碼、不留言），報告寫到 `templates\trial\TRIAL-01-report.md`。
