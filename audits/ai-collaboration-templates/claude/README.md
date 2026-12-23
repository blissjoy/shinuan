> **署名：** AS-IS 補充盤點（派工範本、角色指令與 Token 消耗）｜Claude Code（AI Manager，VS Code 擴充套件主視窗）｜模型 claude-opus-5-5｜2026-12-20 22:36（台北時間）

# Claude Code 派工範本、角色指令與 Token 消耗 AS-IS 盤點

| 項目 | 內容 |
| --- | --- |
| 依據 | [#297 補充盤點留言](https://github.com/blissjoy/shinuan/issues/297#issuecomment-7888500385 )（派工建議者 ChatGPT 網頁版，PO 核可） |
| 涵蓋對象 | Claude Code 的 AI Manager（互動主視窗、`claude.exe -p` 無人互動）及其全部子代理 |
| 提交基準 | `origin/ai-collaboration` = `2b506c5701331b765c4c49ef9de3ef5281261f66`；`origin/master` = `fb137888956c002e099f4a75f31e758de40e451e` |
| PO 本次裁定（2026-12-20，Claude 主視窗提問） | ① **原文全文提交到公開 Repo**（解除 Dropbox 入口檔「手冊不得貼到 GitHub」的限制，僅限本次）；② 案例採「**最後收到的 3 個派工單**」 |
| 性質 | 唯讀 AS-IS；**未修改**任何正式範本、角色指令、治理文件或程式碼；`originals/` 下是複本 |

## 1. 目錄結構

```text
audits/ai-collaboration-templates/claude/
  README.md                      本報告（清冊＋分析）
  originals/
    user-global/CLAUDE.md        使用者全域規則
    memory/d-drive/              專案記憶（索引＋40 條）
    memory/auto-memory/          Claude Code 內建自動記憶（舊，4 檔）
    dropbox/                     00-START-HERE、FIXED-BLOCKS、Claude 相關範本與手冊、settings-fix.json、PITFALLS
    tasks/SHINUAN-ART-03-REDRAW/ 最近派工任務的全部 .md 派工單與各輪交接文件
    subagent-prompts/            Manager 派遣子代理時實際傳入的 Prompt（從 Session 紀錄擷取）
```

**沒有複製的部分與原因：**

| 項目 | 原因 |
| --- | --- |
| `CLAUDE.md`、`AGENTS.md`、`.claude/agents/*.md` | 已在 Repo 版控內，原文即同分支上的檔案（見 §3），複製一份只會產生版本漂移 |
| 使用者層 `settings.json` | 只有權限允許清單（398 條），沒有 Hook 或規則；其中大量是**另一個非本專案 Repo** 的指令，與拾暖無關 |
| Claude Code 系統提示與工具定義 | 留言 §7 禁止揭露隱藏系統指令；只回報其實測 Token 量（§5） |
| Session 原始紀錄（`*.jsonl`） | 內含系統提示、工具輸出與完整對話，體積 1 MB～16 MB；只提交擷取出的子代理 Prompt 與統計 |
| `.claude/settings.local.json`（SessionStart Hook） | 該檔名被 Repo `.gitignore` 排除；`AGENTS.md` §4.2 禁止以 `-f` 或任何其他方式繞過，因此**未提交**。內容：單一 `SessionStart` Hook，以 bash 依序輸出 D 槽 `MEMORY.md` 全文與 Dropbox `00-START-HERE.md` 全文，逾時 15 秒，失敗時提示手動讀取（711 字元，SHA-256 前 12 碼 `f948993aeee1`）。是否另行提交原文，待 PO 裁定（R3-B 相關） |
| ART-03 的 `.log`、`.png` 預覽圖 | Codex 審查日誌屬 Codex 的盤點範圍；圖片不是派工或交接文字 |
| `TEMPLATE-prompt-codex-dev.md`、`GUIDE-codex-*`、`GUIDE-*copilot*` 等 | 屬其他 AI 的範本，由各 AI 自行提交；Claude 不使用 |
| `TEMPLATE-pr-chatgpt-dispatch.md` | 入口檔已標示停用 |

**掃描結果：** 提交前以正規式掃描 `originals/` 全部檔案的 GitHub／OpenAI／AWS／Slack 權杖、私鑰、電子郵件、`api_key`／`token`／`password` 賦值，**0 筆命中**。原文含本機絕對路徑（例如 `D:\Dropbox\...`、`D:\Temp\...`），依 PO 裁定保留。

## 2. 三種狀態的定義

| 狀態 | 本報告的判定方式 |
| --- | --- |
| **文件存在** | 檔案在 Repo、Dropbox 或本機存在（附 SHA-256 前 12 碼） |
| **實際載入** | ① 自動載入：由 Claude Code 機制或 Hook 在每個 Session 開頭放進前文；② 工具載入：Session 紀錄中有以 Read／Bash／Grep 等工具碰到該檔名 |
| **實際執行** | 有對應產出（PR、留言、`PROGRESS.md`、`blocked-questions.md` 等）可證明規則被照做；本報告只對 §8 的案例逐項判定 |

**計數來源（實測）：** 本機 Claude Code Session 紀錄，涵蓋 4 個專案目錄（主 Repo 及 3 個 `D:\Temp\shinuan-*` 工作樹），期間 **2026-11-20 12:13 ～ 2026-12-20 14:35（UTC）**，主 Session **207 個**（`claude-vscode` 95、`sdk-cli`＝`claude.exe -p` 112），子代理 **440 個**。不在本機的紀錄（例如其他電腦、另一帳號在其他裝置）不在統計內，`UNKNOWN`。

**「工具呼叫提及次數」的限制：** 是工具參數（檔案路徑或指令字串）中出現該**檔名**的次數，含讀、寫、搜尋；不同任務的同名檔（例如所有任務的 `po-decisions.md`）會合併計算。所以它是「接觸次數」的上限，**不等於實際讀入次數**。ART-03 欄只算 ART-03 的 6 個 Session，較準確。

**Token 估算公式（估算，非實測）：** 中日韓全形字元 × 1.2 ＋ 其他字元 ÷ 3.5。只用來比較檔案大小；實測值見 §5、§12。

## 3. Repo 內已版控的角色與專案指令（原文在本分支）

| 檔案 | 用途 | 載入時機 | 強制 | 行數 | 字元數 | Token 估算 | 工具呼叫提及次數（全部 Session） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [`CLAUDE.md`](../../../CLAUDE.md) | AI Manager 專屬規則；開頭以 `@AGENTS.md` 匯入共用規範 | 每個 Session 自動載入（Claude Code 機制） | 強制 | 76 | 3,449 | 2,277 | 189 |
| [`AGENTS.md`](../../../AGENTS.md) | 全部 Agent 共用工程規範 | 經 `CLAUDE.md` 的 `@AGENTS.md` 自動載入 | 強制 | 124 | 6,383 | 4,035 | 296 |
| [`.claude/agents/developer.md`](../../../.claude/agents/developer.md) | developer 子代理角色；`model: sonnet`、`autoCompactWindow: 150000` | 派遣該子代理時作為其系統指示 | 強制 | 56 | 1,839 | 1,316 | 142 |
| [`.claude/agents/qa.md`](../../../.claude/agents/qa.md) | qa 子代理角色 | 同上 | 強制 | 56 | 1,656 | 1,208 | 115 |
| [`.claude/agents/reviewer.md`](../../../.claude/agents/reviewer.md) | reviewer 子代理角色（唯讀工具） | 同上 | 強制 | 52 | 1,690 | 1,206 | 93 |
| [`.claude/agents/architect.md`](../../../.claude/agents/architect.md) | architect 子代理角色 | 同上 | 強制 | 43 | 1,349 | 913 | 83 |

維護者：PO 核可，Claude Manager 起草（`.claude/` 在無人互動模式不能寫，只能由互動主視窗修改，見 `GUIDE-gemini-orchestrator.md` §3.1）。子代理是否也自動載入 `CLAUDE.md`／`AGENTS.md`：`UNVERIFIED`（Session 紀錄不含系統提示內容）。

## 4. 文件清冊（`originals/` 全部 81 檔＋子代理 Prompt 7 檔）

欄位說明：「修改日」為檔案系統修改日；版本以 SHA-256 前 12 碼識別（這些檔案多數沒有版本號；有版本號者見檔內，例如 FIXED-BLOCKS 各區塊 `v1`～`v3`）。「預計讀取次數」見 §6、§8。

| # | 檔案（originals/ 之下） | 原始位置 | 修改日 | SHA-256 前 12 碼 | 用途 | 維護者 | 使用角色 | 載入時機 | 強制 | 行數 | 字元數 | Token 估算 | 工具呼叫提及次數：全部 Session／ART-03 Session |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `user-global/CLAUDE.md` | `~/.claude/CLAUDE.md` | 2026-11-24 | `b2aee9451da6` | 使用者全域規則：記憶位置 | PO | Claude 全部 Session | 每個 Session 自動（系統內容） | 強制 | 5 | 211 | 122 | 189／0 |
| 2 | （未提交，見 §1）`.claude/settings.local.json` | `D:/Joy codes/shinuan/.claude/settings.local.json` | 2026-12-09 | `f948993aeee1` | SessionStart Hook 設定 | Claude（PO 核可） | Claude 主視窗 | 每個 Session 自動（只在主 Repo 目錄生效） | 強制 | 18 | 711 | 254 | 9／0 |
| 3 | `memory/d-drive/MEMORY.md` | `D:/temp_claude/shinuan-memory\MEMORY.md` | 2026-12-18 | `8ba7cd660978` | 專案記憶索引 | Claude | Claude 主視窗 | Hook 自動輸出全文 | 強制 | 40 | 3844 | 2086 | 215／0 |
| 4 | `memory/d-drive/ai-bridge-start-here.md` | `D:/temp_claude/shinuan-memory\ai-bridge-start-here.md` | 2026-12-09 | `26133c95206c` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 12 | 705 | 359 | 7／0 |
| 5 | `memory/d-drive/always-traditional-chinese.md` | `D:/temp_claude/shinuan-memory\always-traditional-chinese.md` | 2026-12-11 | `30d39b7551f1` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 18 | 652 | 483 | 5／0 |
| 6 | `memory/d-drive/android-cli-redownloads-to-c.md` | `D:/temp_claude/shinuan-memory\android-cli-redownloads-to-c.md` | 2026-12-09 | `1f86c1b32fde` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 16 | 532 | 282 | 4／0 |
| 7 | `memory/d-drive/codex-global-md-location.md` | `D:/temp_claude/shinuan-memory\codex-global-md-location.md` | 2026-12-18 | `a0d45a08f207` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 12 | 453 | 207 | 2／0 |
| 8 | `memory/d-drive/copilot-quota-and-model.md` | `D:/temp_claude/shinuan-memory\copilot-quota-and-model.md` | 2026-12-09 | `2aa8eacdce35` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 19 | 1381 | 810 | 18／0 |
| 9 | `memory/d-drive/deliver-right-first-time.md` | `D:/temp_claude/shinuan-memory\deliver-right-first-time.md` | 2026-12-13 | `f9006f98fee7` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 23 | 1181 | 896 | 5／0 |
| 10 | `memory/d-drive/design-pending-first.md` | `D:/temp_claude/shinuan-memory\design-pending-first.md` | 2026-12-17 | `c686894085e0` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 12 | 415 | 294 | 2／0 |
| 11 | `memory/d-drive/dev-prompt-forbidden-git-ops.md` | `D:/temp_claude/shinuan-memory\dev-prompt-forbidden-git-ops.md` | 2026-12-09 | `001fe650b296` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 25 | 737 | 414 | 16／0 |
| 12 | `memory/d-drive/dispatch-fixed-blocks.md` | `D:/temp_claude/shinuan-memory\dispatch-fixed-blocks.md` | 2026-12-10 | `b14a974936b2` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 22 | 2036 | 1221 | 20／0 |
| 13 | `memory/d-drive/dispatch-quality-rules-g1-g3.md` | `D:/temp_claude/shinuan-memory\dispatch-quality-rules-g1-g3.md` | 2026-12-09 | `fa8aa47438d5` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 22 | 758 | 465 | 23／0 |
| 14 | `memory/d-drive/dispatch-self-check-against-reality.md` | `D:/temp_claude/shinuan-memory\dispatch-self-check-against-reality.md` | 2026-12-09 | `32042cd45e5f` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 25 | 979 | 654 | 12／0 |
| 15 | `memory/d-drive/env-change-rerun-all-visual.md` | `D:/temp_claude/shinuan-memory\env-change-rerun-all-visual.md` | 2026-12-09 | `23c19b1fa8ea` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 19 | 606 | 408 | 2／0 |
| 16 | `memory/d-drive/frozen-install-after-base-sync.md` | `D:/temp_claude/shinuan-memory\frozen-install-after-base-sync.md` | 2026-12-13 | `efd16a1e876f` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 15 | 790 | 433 | 9／0 |
| 17 | `memory/d-drive/issue-body-expand-and-sync.md` | `D:/temp_claude/shinuan-memory\issue-body-expand-and-sync.md` | 2026-12-09 | `7c2426139b6c` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 13 | 644 | 359 | 1／0 |
| 18 | `memory/d-drive/minimize-tool-output-context.md` | `D:/temp_claude/shinuan-memory\minimize-tool-output-context.md` | 2026-12-13 | `6d554d094b38` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 20 | 716 | 504 | 3／0 |
| 19 | `memory/d-drive/no-concurrent-heavy-jobs.md` | `D:/temp_claude/shinuan-memory\no-concurrent-heavy-jobs.md` | 2026-12-09 | `c70674490659` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 20 | 621 | 388 | 6／0 |
| 20 | `memory/d-drive/no-suggest-claude-qa-fallback.md` | `D:/temp_claude/shinuan-memory\no-suggest-claude-qa-fallback.md` | 2026-12-09 | `09d1ef2cb704` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 17 | 558 | 306 | 3／0 |
| 21 | `memory/d-drive/pending-perf-a1-after-184.md` | `D:/temp_claude/shinuan-memory\pending-perf-a1-after-184.md` | 2026-12-11 | `7ab4b3e0eb65` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 18 | 1560 | 811 | 23／0 |
| 22 | `memory/d-drive/pitfalls-grep-into-dispatch.md` | `D:/temp_claude/shinuan-memory\pitfalls-grep-into-dispatch.md` | 2026-12-09 | `f35d3785ee0e` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 19 | 738 | 498 | 4／0 |
| 23 | `memory/d-drive/po-art-outsource-later.md` | `D:/temp_claude/shinuan-memory\po-art-outsource-later.md` | 2026-12-09 | `e1744c3b9839` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 14 | 651 | 476 | 3／0 |
| 24 | `memory/d-drive/po-pending-section-in-delivery.md` | `D:/temp_claude/shinuan-memory\po-pending-section-in-delivery.md` | 2026-12-09 | `52c6a1086d99` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 11 | 543 | 364 | 2／0 |
| 25 | `memory/d-drive/po-platform-intent-2026-12-04.md` | `D:/temp_claude/shinuan-memory\po-platform-intent-2026-12-04.md` | 2026-12-09 | `0f73db030607` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 15 | 569 | 365 | 5／0 |
| 26 | `memory/d-drive/po-roam-mode-decisions-2026-12-04.md` | `D:/temp_claude/shinuan-memory\po-roam-mode-decisions-2026-12-04.md` | 2026-12-09 | `716319acef92` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 27 | 1216 | 1010 | 9／0 |
| 27 | `memory/d-drive/qa-isolation-level-g6.md` | `D:/temp_claude/shinuan-memory\qa-isolation-level-g6.md` | 2026-12-09 | `a550cc71682d` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 26 | 940 | 578 | 5／0 |
| 28 | `memory/d-drive/session-efficiency-212-pr3.md` | `D:/temp_claude/shinuan-memory\session-efficiency-212-pr3.md` | 2026-12-13 | `517f8361e60f` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 24 | 1070 | 749 | 2／0 |
| 29 | `memory/d-drive/sign-issues-and-pr-bodies.md` | `D:/temp_claude/shinuan-memory\sign-issues-and-pr-bodies.md` | 2026-12-09 | `d8ac2af3592a` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 11 | 596 | 360 | 4／0 |
| 30 | `memory/d-drive/sign-time-from-clock.md` | `D:/temp_claude/shinuan-memory\sign-time-from-clock.md` | 2026-12-11 | `76b95e978b52` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 13 | 579 | 344 | 2／0 |
| 31 | `memory/d-drive/subagent-cost-fresh-for-small-fixes.md` | `D:/temp_claude/shinuan-memory\subagent-cost-fresh-for-small-fixes.md` | 2026-12-09 | `59f1b449524c` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 21 | 701 | 402 | 13／0 |
| 32 | `memory/d-drive/summary-must-state-spec-design-changes.md` | `D:/temp_claude/shinuan-memory\summary-must-state-spec-design-changes.md` | 2026-12-09 | `d65667dfe152` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 13 | 433 | 278 | 11／0 |
| 33 | `memory/d-drive/task-120-closeout.md` | `D:/temp_claude/shinuan-memory\task-120-closeout.md` | 2026-12-11 | `235243e8e231` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 27 | 3111 | 1600 | 24／0 |
| 34 | `memory/d-drive/task-179-art-intake.md` | `D:/temp_claude/shinuan-memory\task-179-art-intake.md` | 2026-12-12 | `073bb2818b4e` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 21 | 2320 | 1214 | 26／0 |
| 35 | `memory/d-drive/task-200-preset-parents.md` | `D:/temp_claude/shinuan-memory\task-200-preset-parents.md` | 2026-12-11 | `4ca20c6599c3` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 13 | 523 | 253 | 4／0 |
| 36 | `memory/d-drive/task-212-adopt-live.md` | `D:/temp_claude/shinuan-memory\task-212-adopt-live.md` | 2026-12-13 | `0f1d1c772098` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 22 | 1885 | 905 | 28／0 |
| 37 | `memory/d-drive/task-258-art01.md` | `D:/temp_claude/shinuan-memory\task-258-art01.md` | 2026-12-18 | `621265b776cc` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 65 | 7811 | 4006 | 58／0 |
| 38 | `memory/d-drive/task-267-web-e2e.md` | `D:/temp_claude/shinuan-memory\task-267-web-e2e.md` | 2026-12-18 | `38926b8a87b4` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 20 | 1663 | 877 | 13／0 |
| 39 | `memory/d-drive/task-cardload-01-pit018.md` | `D:/temp_claude/shinuan-memory\task-cardload-01-pit018.md` | 2026-12-11 | `bbbea02fdf62` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 5 | 412 | 194 | 7／0 |
| 40 | `memory/d-drive/url-must-be-followed-by-space.md` | `D:/temp_claude/shinuan-memory\url-must-be-followed-by-space.md` | 2026-12-09 | `8bab6d54b388` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 13 | 426 | 258 | 3／0 |
| 41 | `memory/d-drive/use-dropbox-templates-for-dispatch.md` | `D:/temp_claude/shinuan-memory\use-dropbox-templates-for-dispatch.md` | 2026-12-09 | `fdf23d6ccf13` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 14 | 833 | 423 | 18／0 |
| 42 | `memory/d-drive/value-check-before-large-work.md` | `D:/temp_claude/shinuan-memory\value-check-before-large-work.md` | 2026-12-18 | `6a35213f1c4e` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 13 | 506 | 393 | 2／0 |
| 43 | `memory/auto-memory/MEMORY.md` | `~/.claude/projects/d--Joy-codes-shinuan/memory\MEMORY.md` | 2026-11-22 | `73bdf153a2cd` | Claude Code 內建自動記憶索引（舊） | Claude | Claude 主視窗 | 每個 Session 自動（系統內容） | 強制 | 4 | 347 | 136 | 215／0 |
| 44 | `memory/auto-memory/always-traditional-chinese.md` | `~/.claude/projects/d--Joy-codes-shinuan/memory\always-traditional-chinese.md` | 2026-11-22 | `7697eec98bf3` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 16 | 567 | 400 | 5／0 |
| 45 | `memory/auto-memory/chatgpt-review-handoff-md.md` | `~/.claude/projects/d--Joy-codes-shinuan/memory\chatgpt-review-handoff-md.md` | 2026-11-21 | `6c2f92fc44a0` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 16 | 965 | 282 | 1／0 |
| 46 | `memory/auto-memory/temp-files-on-d-drive.md` | `~/.claude/projects/d--Joy-codes-shinuan/memory\temp-files-on-d-drive.md` | 2026-11-21 | `0b6740e275c9` | 單條記憶 | Claude | Claude 主視窗 | 按需讀取 | 否 | 16 | 848 | 242 | 1／0 |
| 47 | `dropbox/00-START-HERE.md` | `Dropbox ai-bridge/shinuan/00-START-HERE.md` | 2026-12-18 | `55d72d39ce25` | 交接區入口與現行規則總覽 | Claude／Gemini（PO 核可） | 全部 AI | Claude：Hook 自動輸出全文；其他 AI 依各自指引 | 強制 | 70 | 5998 | 3378 | 113／0 |
| 48 | `dropbox/templates/FIXED-BLOCKS.md` | `Dropbox ai-bridge/shinuan/templates/FIXED-BLOCKS.md` | 2026-12-18 | `9d49bb1995d4` | 固定區塊唯一來源 | Claude／Gemini（PO 核可） | 派工人 | 改範本時讀；內容已嵌入各範本 | 派工人改規則時 | 78 | 5419 | 3787 | 80／1 |
| 49 | `dropbox/templates/TEMPLATE-prompt-claude-dev.md` | `Dropbox ai-bridge/shinuan/templates/TEMPLATE-prompt-claude-dev.md` | 2026-12-18 | `c80755debeec` | 派工範本 | Claude／Gemini（PO 核可） | 派工人（Gemini 或 Manager） | 產生派工單時讀 | 派工時強制 | 93 | 8062 | 5455 | 103／0 |
| 50 | `dropbox/templates/TEMPLATE-prompt-code-review.md` | `Dropbox ai-bridge/shinuan/templates/TEMPLATE-prompt-code-review.md` | 2026-12-18 | `115d160c2ca0` | 派工範本 | Claude／Gemini（PO 核可） | 派工人（Gemini 或 Manager） | 產生派工單時讀 | 派工時強制 | 100 | 5491 | 3502 | 123／1 |
| 51 | `dropbox/templates/TEMPLATE-prompt-copilot-qa.md` | `Dropbox ai-bridge/shinuan/templates/TEMPLATE-prompt-copilot-qa.md` | 2026-12-18 | `a09020dccd68` | 派工範本 | Claude／Gemini（PO 核可） | 派工人（Gemini 或 Manager） | 產生派工單時讀 | 派工時強制 | 90 | 7348 | 4601 | 78／3 |
| 52 | `dropbox/templates/TEMPLATE-prompt-copilot-qa-partB.md` | `Dropbox ai-bridge/shinuan/templates/TEMPLATE-prompt-copilot-qa-partB.md` | 2026-12-18 | `1122613c65ce` | 派工範本 | Claude／Gemini（PO 核可） | 派工人（Gemini 或 Manager） | 產生派工單時讀 | 派工時強制 | 111 | 6325 | 4004 | 33／4 |
| 53 | `dropbox/templates/GUIDE-gemini-orchestrator.md` | `Dropbox ai-bridge/shinuan/templates/GUIDE-gemini-orchestrator.md` | 2026-12-10 | `27d73aa73c44` | 總指揮手冊（含叫 Claude 的規則 §3.1） | Gemini／Claude（PO 核可） | Gemini；Claude 被叫時受其約束 | 按需 | 否 | 265 | 16763 | 9862 | 152／0 |
| 54 | `dropbox/scripts/settings-fix.json` | `Dropbox ai-bridge/shinuan/scripts/settings-fix.json` | 2026-12-15 | `38b249be2808` | claude.exe -p 最小權限設定 | Claude（PO 核可） | 無人互動 Claude | 每次 claude.exe -p 自動 | 強制 | 138 | 4257 | 1216 | 44／0 |
| 55 | `dropbox/pitfalls/PITFALLS.md` | `Dropbox ai-bridge/shinuan/pitfalls/PITFALLS.md` | 2026-12-20 | `843db1473402` | 踩雷紀錄 | 全部 AI | 派工人、Dev、QA | 派工前 grep | 派工時強制 | 190 | 12651 | 8981 | 182／4 |
| 56 | `tasks/SHINUAN-ART-03-REDRAW/po-decisions.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/po-decisions.md` | 2026-12-20 | `0e77da59cd3c` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 28 | 7783 | 4130 | 1498／21 |
| 57 | `tasks/SHINUAN-ART-03-REDRAW/prompt-claude-candidates-r3.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-claude-candidates-r3.md` | 2026-12-20 | `e632ad1bf540` | 派給 Claude 的派工單 | Gemini 或 Manager | Claude Manager／developer | 每輪 1 次（必讀） | 是 | 42 | 2436 | 1299 | 2／2 |
| 58 | `tasks/SHINUAN-ART-03-REDRAW/prompt-claude-dev.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-claude-dev.md` | 2026-12-20 | `ecfe06b6f6e1` | 派給 Claude 的派工單 | Gemini 或 Manager | Claude Manager／developer | 每輪 1 次（必讀） | 是 | 121 | 11733 | 7382 | 174／2 |
| 59 | `tasks/SHINUAN-ART-03-REDRAW/prompt-claude-fix-r1.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-claude-fix-r1.md` | 2026-12-20 | `ee80883e347c` | 派給 Claude 的派工單 | Gemini 或 Manager | Claude Manager／developer | 每輪 1 次（必讀） | 是 | 126 | 9587 | 5426 | 12／1 |
| 60 | `tasks/SHINUAN-ART-03-REDRAW/prompt-claude-fix-r2.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-claude-fix-r2.md` | 2026-12-20 | `debfd1929836` | 派給 Claude 的派工單 | Gemini 或 Manager | Claude Manager／developer | 每輪 1 次（必讀） | 是 | 83 | 6683 | 3909 | 15／4 |
| 61 | `tasks/SHINUAN-ART-03-REDRAW/prompt-claude-fix-r3.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-claude-fix-r3.md` | 2026-12-20 | `3b64b6208b2f` | 派給 Claude 的派工單 | Gemini 或 Manager | Claude Manager／developer | 每輪 1 次（必讀） | 是 | 88 | 7792 | 4360 | 13／6 |
| 62 | `tasks/SHINUAN-ART-03-REDRAW/prompt-claude-rive-shots-r3.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-claude-rive-shots-r3.md` | 2026-12-20 | `7dfc9a024508` | 派給 Claude 的派工單 | Gemini 或 Manager | Claude Manager／developer | 每輪 1 次（必讀） | 是 | 33 | 1928 | 1044 | 4／4 |
| 63 | `tasks/SHINUAN-ART-03-REDRAW/prompt-copilot-qa-r1-partA.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-copilot-qa-r1-partA.md` | 2026-12-20 | `3f31d53371bb` | QA 派工單 | 派工人 | Copilot | 每輪 | 是 | 86 | 5610 | 2748 | 64／7 |
| 64 | `tasks/SHINUAN-ART-03-REDRAW/prompt-copilot-qa-r1-partB.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-copilot-qa-r1-partB.md` | 2026-12-20 | `84e18398e540` | QA 派工單 | 派工人 | Copilot | 每輪 | 是 | 125 | 7437 | 4733 | 59／4 |
| 65 | `tasks/SHINUAN-ART-03-REDRAW/prompt-copilot-qa.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/prompt-copilot-qa.md` | 2026-12-20 | `0a95cfed90b9` | QA 派工單 | 派工人 | Copilot | 每輪 | 是 | 118 | 9603 | 5808 | 144／8 |
| 66 | `tasks/SHINUAN-ART-03-REDRAW/task-package.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/task-package.md` | 2026-12-19 | `e85a9f4b1476` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 134 | 11036 | 5496 | 827／8 |
| 67 | `tasks/SHINUAN-ART-03-REDRAW/dev/blocked-questions.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/blocked-questions.md` | 2026-12-20 | `fca14eec8f6a` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 56 | 3286 | 1992 | 216／8 |
| 68 | `tasks/SHINUAN-ART-03-REDRAW/dev/code-review-dispatch.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/code-review-dispatch.md` | 2026-12-20 | `d70ca64a1211` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 116 | 7379 | 4214 | 24／7 |
| 69 | `tasks/SHINUAN-ART-03-REDRAW/dev/delivery-summary.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/delivery-summary.md` | 2026-12-20 | `aefeaf27facd` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 163 | 11771 | 5584 | 889／20 |
| 70 | `tasks/SHINUAN-ART-03-REDRAW/dev/pr-body.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/pr-body.md` | 2026-12-20 | `8409920ec8e5` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 30 | 1594 | 945 | 85／2 |
| 71 | `tasks/SHINUAN-ART-03-REDRAW/dev/previews/candidates-r3/README.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/previews/candidates-r3/README.md` | 2026-12-20 | `020375797305` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 45 | 1948 | 1123 | 619／6 |
| 72 | `tasks/SHINUAN-ART-03-REDRAW/dev/previews/rive-screenshots-r3/README.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/dev/previews/rive-screenshots-r3/README.md` | 2026-12-20 | `bcd292cf4b4b` | 任務交接文件 | 派工人／Claude | 全部角色 | 每輪 | 是 | 50 | 3022 | 1469 | 619／6 |
| 73 | `tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/partA-log.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/partA-log.md` | 2026-12-20 | `0d2e3a3915aa` | Copilot QA 封存 | 腳本／Copilot | Copilot、Gemini | 每輪 | 是 | 140 | 5339 | 2333 | 37／5 |
| 74 | `tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/qa-dispatch-comment.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/qa-dispatch-comment.md` | 2026-12-20 | `77728ccc473f` | Copilot QA 封存 | 腳本／Copilot | Copilot、Gemini | 每輪 | 是 | 224 | 15641 | 8764 | 0／0 |
| 75 | `tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/digest/evidence-summary.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/digest/evidence-summary.md` | 2026-12-20 | `5119a1d37fad` | Copilot QA 封存 | 腳本／Copilot | Copilot、Gemini | 每輪 | 是 | 6 | 114 | 90 | 7／2 |
| 76 | `tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/digest/diff/index.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/qa/r1-partA-archive/digest/diff/index.md` | 2026-12-20 | `0310e104abec` | Copilot QA 封存 | 腳本／Copilot | Copilot、Gemini | 每輪 | 是 | 47 | 6205 | 1785 | 7／0 |
| 77 | `tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r1.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r1.md` | 2026-12-20 | `8d70b13b580b` | Codex 審查派工單／報告 | 派工人／Codex | Codex、Gemini、Claude | 每輪 | 是 | 38 | 3246 | 1618 | 71／7 |
| 78 | `tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r1.pr-comment.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r1.pr-comment.md` | 2026-12-20 | `4fe6d3e6b7b5` | Codex 審查派工單／報告 | 派工人／Codex | Codex、Gemini、Claude | 每輪 | 是 | 49 | 3735 | 1870 | 0／0 |
| 79 | `tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r2.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r2.md` | 2026-12-20 | `3c5d8d1f44e2` | Codex 審查派工單／報告 | 派工人／Codex | Codex、Gemini、Claude | 每輪 | 是 | 29 | 1245 | 752 | 18／3 |
| 80 | `tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r2.pr-comment.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/review/codex-review-r2.pr-comment.md` | 2026-12-20 | `29f409dd885b` | Codex 審查派工單／報告 | 派工人／Codex | Codex、Gemini、Claude | 每輪 | 是 | 40 | 1830 | 1068 | 0／0 |
| 81 | `tasks/SHINUAN-ART-03-REDRAW/review/prompt-codex-review-r1.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/review/prompt-codex-review-r1.md` | 2026-12-20 | `972ffe27f1f6` | Codex 審查派工單／報告 | 派工人／Codex | Codex、Gemini、Claude | 每輪 | 是 | 119 | 8089 | 4648 | 65／7 |
| 82 | `tasks/SHINUAN-ART-03-REDRAW/review/prompt-codex-review-r2.md` | `Dropbox ai-bridge/shinuan/tasks/SHINUAN-ART-03-REDRAW/review/prompt-codex-review-r2.md` | 2026-12-20 | `3cedebe367e8` | Codex 審查派工單／報告 | 派工人／Codex | Codex、Gemini、Claude | 每輪 | 是 | 115 | 7187 | 4300 | 11／5 |

## 5. Session 啟動時自動載入的內容

| 項目 | 原文位置 | 載入條件 | 狀態 |
| --- | --- | --- | --- |
| Claude Code 系統提示＋工具定義 | 不公開（隱藏系統指令） | 每次請求 | 實際載入（量見下） |
| `CLAUDE.md` ＋ `@AGENTS.md` | Repo 根目錄 | 工作目錄為 Repo 或其 worktree | 實際載入 |
| 使用者全域 `CLAUDE.md` | `originals/user-global/CLAUDE.md` | 每個 Session | 實際載入 |
| 內建自動記憶 `MEMORY.md`（舊，3 條） | `originals/memory/auto-memory/MEMORY.md` | 主 Repo 目錄的 Session | 實際載入（本次 Session 的系統內容可見） |
| SessionStart Hook：輸出 D 槽 `MEMORY.md` 全文＋`00-START-HERE.md` 全文 | 本機 `.claude/settings.local.json`（未提交，見 §1） | **只在主 Repo 目錄**生效（檔案未入版控，worktree 沒有這個檔） | 實際載入 |
| 子代理角色檔 | `.claude/agents/*.md` | 派遣時 | 實際載入 |

**實測：每個 Session 第一次請求的前文大小**（`input` ＋ `cache_creation` ＋ `cache_read`，即開工前固定成本加第一句話）：

| 入口 | Session 數 | 中位數 | 最小 | 最大 |
| --- | --- | --- | --- | --- |
| VS Code 互動主視窗（`claude-vscode`） | 95 | **55,682** | 44,854 | 60,219 |
| 無人互動（`sdk-cli`，`claude.exe -p`） | 112 | **41,417** | 34,644 | 52,693 |

**拆解（估算）：** `CLAUDE.md`＋`AGENTS.md` ≈ 6,300；Hook 輸出（MEMORY.md＋00-START-HERE）≈ 5,500；全域與自動記憶 ≈ 300。合計約 12,000，其餘約 30,000～44,000 是 Claude Code 系統提示、工具定義與第一句話（無法拆解，`UNKNOWN`）。兩種入口差約 14,000，推論來自 Hook（無人互動多在 worktree 執行，無 Hook）與 VS Code 擴充的額外系統內容，`UNVERIFIED`。

## 6. Manager 派遣子代理時實際傳入的 Prompt

**原文：** `originals/subagent-prompts/`（ART-03 的 7 次派遣，從 Session 紀錄的 Agent 工具呼叫逐字擷取，檔頭註明 Session、時間、類型、模型）。

**兩種實際寫法（實測）：**

| 寫法 | 例子 | Prompt 長度 |
| --- | --- | --- |
| A. 路徑指標：只給派工單路徑、worktree、Head、排除禁區、回報格式 | `ART-03-04`～`07`（R3，互動主視窗，Manager 另外先寫好 `prompt-claude-*-r3.md` 派工單檔） | 286～347 字元 |
| B. 直接寫範圍：給派工包與 po-decisions 路徑、D 項編號、範圍、紅線、驗證指令、指令寫法 | `ART-03-01`～`03`（R0 復工，`claude.exe -p`） | 1,101～1,574 字元 |

**全部 Session 統計（實測）：** Agent 工具呼叫 443 次，Prompt 中位數 1,314 字元、最大 15,406 字元。寫法 A 的實際成本在子代理自己讀的派工單檔（例如 `prompt-claude-fix-r3.md` 7,792 字元），不在 Prompt 本身。

**沒有固定範本：** Manager→子代理沒有範本，每次由 Manager 依 `CLAUDE.md` §4「防汙染」與記憶 `dev-prompt-forbidden-git-ops.md` 自行撰寫。

**子代理實際使用模型（實測，440 個子代理）：**

| 類型 | sonnet | opus（含 `claude-opus-5-5`） | haiku | 未記錄 |
| --- | --- | --- | --- | --- |
| developer | 238 | **46** | 4 | 10 |
| reviewer | 63 | 6 | 0 | 13 |
| qa | 7 | 4 | 0 | 2 |
| architect | 4 | 10 | 0 | 5 |
| general-purpose／Explore | 12 | 1 | 0 | 6 |
| 內建網頁擷取／說明 | 0 | 0 | 9 | 0 |

`developer.md` 固定 `model: sonnet`，但 Manager 呼叫時可覆寫；46 次 opus developer 的 cache 讀取量（3.57 億）**高於** 238 次 sonnet developer（3.16 億）。

## 7. 交付摘要、測試報告、Review 報告及 PR 內文範本

| 文件 | 有無獨立範本 | 實際規格位置 |
| --- | --- | --- |
| 交付摘要 `delivery-summary.md` | **無** | `TEMPLATE-prompt-claude-dev.md`「Manager 派工、交付與上鏈強制要求」第 3 點（必含項目清單）＋ FIXED-BLOCKS `DECISION-TRACE`、`SIGN` |
| PR 內文 | **無** | 同上第 4 點（`Closes`、角色分工、`## QA 注意事項（相關踩雷）`、`## 待 PO 裁定`） |
| Code Review 派工單 | 有 | `dropbox/templates/TEMPLATE-prompt-code-review.md` |
| Review 報告格式 | 嵌在派工單內 | 同上，固定區塊 `REVIEW-COMPLETE`、`SIGN` |
| QA 派工單（第一部分／第二部分） | 有 | `TEMPLATE-prompt-copilot-qa.md`、`TEMPLATE-prompt-copilot-qa-partB.md` |
| 測試報告 | **無**（QA 報告格式嵌在 QA 派工單內；Dev 自測只要求寫進交付摘要） | 同上 |
| 美術範本 | Claude 側**不存在** | — |
| 交接範本（Session 之間） | **無**；只有 `stage-<N>-status.md`、`FIX-DONE.txt`／`DEV-DONE.txt` 的格式規定 | `GUIDE-gemini-orchestrator.md` §3.1 |

## 8. 最近三個派工單：SHINUAN-ART-03-REDRAW（#260／PR #296）

PO 指定「最後收到的 3 個派工單」。依檔案修改時間，最後 6 張 `prompt-claude-*.md` 全屬本任務，分兩類：

| 派工單 | 誰寫的 | 誰執行 | 對應 Session（實測） |
| --- | --- | --- | --- |
| `prompt-claude-dev.md`（R0） | Gemini（無署名行） | `claude.exe -p` Manager | `a94d1ba2`（7 次請求即停工寫 `blocked-questions.md`）→ PO 裁定 D07 後 `e752a5d4` 復工（Prompt 非檔案，為一段文字指示） |
| `prompt-claude-fix-r1.md`（R1 目視退件） | Gemini（無署名行） | `claude.exe -p` Manager | `2108bc62` |
| `prompt-claude-fix-r2.md`（R2 目視退件） | Gemini（無署名行） | `claude.exe -p` Manager | `058c0624` |
| `prompt-claude-candidates-r3.md`、`prompt-claude-fix-r3.md`、`prompt-claude-rive-shots-r3.md` | **Claude Manager**（署名行） | developer 子代理（sonnet） | `8e83e519`（互動主視窗，PO 直接對話） |

**因此「Claude 最後收到的 3 個外部派工單」是 R0、R1、R2；R3 三張是 Manager 寫給子代理的。** 兩類全文都已提交。

**涵蓋性：** 本任務同時是**返工案例**（R1、R2、R3 共 3 次目視退件）與**跨 AI 交接案例**（Gemini 派工→Claude→Codex R1、R2→Copilot QA Part A→PO 目視）。**順利完成案例未涵蓋**（依 PO 指定範圍；可參考 ASIS-02 §8.1 的 #288／PR #290）。任務尚未結案。

**各輪實測用量（Token；cache 讀取＝每次請求重送前文中已快取的部分）：**

| 輪次 | Session | 入口 | 請求數 | 第一次前文 | 最大前文 | cache 建立 | cache 讀取 | 輸出 | 子代理 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R0 開工即停工 | `a94d1ba2` | sdk-cli | 7 | 38,244 | 72,786 | 54,808 | 374,503 | 5,191 | 0 |
| R0 裁定後復工 | `e752a5d4` | sdk-cli | 33 | 38,476 | 112,964 | 132,730 | 2,616,959 | 24,019 | 3（sonnet；cache 讀取合計 3,878,113） |
| R1 | `2108bc62` | sdk-cli | 63 | 38,370 | 116,979 | 174,358 | 5,014,853 | 29,641 | 0（Manager 親自修） |
| R2 | `058c0624` | sdk-cli | 38 | 37,704 | 96,653 | 78,675 | 2,696,870 | 16,717 | 0 |
| R3（候選圖、修正×2、Rive 截圖） | `8e83e519` | claude-vscode（opus） | 112 | 58,548 | 276,663 | 236,879 | **18,910,250** | 77,377 | 4（sonnet；cache 讀取合計 1,614,328） |

**合計：** 主 Session cache 讀取 29,613,435 ＋ 子代理 5,492,441 ≈ **3,510 萬**；輸出 152,945 ＋ 70,578。**互動主視窗 R3 一個 Session 佔全任務 cache 讀取的 54%**：它在同一個前文裡連續處理 4 件事，前文最高到 27.7 萬，每次請求都重送。

**各檔在本任務的工具接觸次數（實測，ART-03 Session）：** `po-decisions.md` 21、`delivery-summary.md` 20、`task-package.md` 8、`blocked-questions.md` 8、`prompt-copilot-qa.md` 8；每份派工單 1～6。

## 9. 重複情況（實測：逐行比對，計入長度 > 15 字元的行，以字元加權）

| 文件 A | 與文件 B 相同的比例 | 意義 |
| --- | --- | --- |
| `prompt-claude-dev.md` | 48% 與 `TEMPLATE-prompt-claude-dev.md` 相同 | 每張派工單約一半是範本固定文字 |
| `prompt-claude-fix-r1.md` | 31% 與範本相同；32% 與 R0 派工單相同 | 修正單重複帶入固定規則 |
| `prompt-claude-fix-r2.md` | 48% 與 R1 相同 | 每輪幾乎重送一半前一輪內容 |
| `prompt-claude-fix-r3.md` | 38% 與 R2 相同 | 同上（R3 由 Manager 寫，仍沿用） |
| `review/prompt-codex-review-r2.md` | **84%** 與 R1 相同 | 審查派工單每輪大致整份重送 |
| `dev/code-review-dispatch.md` | **91%** 與 `review/prompt-codex-review-r1.md` 相同 | 同一份派工單存了兩份 |
| `prompt-codex-review-r1.md` | 48% 與範本相同 | 同 A |
| `prompt-copilot-qa.md` | 37% 與範本相同 | 同 A |
| `TEMPLATE-prompt-code-review.md` | 60% 與 `FIXED-BLOCKS.md` 相同 | 固定區塊嵌入範本（設計如此，FIXED-BLOCKS 是唯一來源） |
| `TEMPLATE-prompt-claude-dev.md` | 36% 與 `FIXED-BLOCKS.md` 相同 | 同上 |
| `prompt-claude-dev.md` | 0% 與 `task-package.md` 逐行相同 | 派工單不貼派工包，只給路徑（但 Claude 仍要兩份都讀） |

**規則層面的重複（人工比對）：**

| 規則 | 出現位置 |
| --- | --- |
| 禁止存取 `docs/PO-step-by-step/` | `AGENTS.md` §1.1、`CLAUDE.md` §4／§6、`developer.md`、派工範本紅線第 1～2 點、`settings-fix.json` 拒絕清單、每次子代理 Prompt |
| 禁止 `git add .`／force push／stash 等 | `AGENTS.md` §4.2、派工範本紅線第 3 點、記憶 `dev-prompt-forbidden-git-ops.md`、`settings-fix.json`、子代理 Prompt |
| 防汙染 | `AGENTS.md` §6、`CLAUDE.md` §4、派工範本「Manager 派工」第 1 點、`GUIDE-gemini-orchestrator.md` §0 第 4 點 |
| 模型分流 | `CLAUDE.md` §4、派工範本「額度紀律」第 4 點、`GUIDE` §3.1、記憶 `dispatch-quality-rules-g1-g3.md`（G-2） |
| 額度紀律（大檔先定位） | `developer.md`、派工範本、FIXED-BLOCKS `READ-RULES`、記憶 `minimize-tool-output-context.md` |
| 3 行回報 | `AGENTS.md` §6、`CLAUDE.md` §7、派工範本第 6 點 |
| 繁體中文 | 兩處記憶（D 槽與自動記憶各一份）、各派工單 |

## 10. 過時、矛盾或已被取代的規則（`VERIFIED` 為逐字核對過）

| # | 規則位置 | 內容 | 現行做法 | 狀態 |
| --- | --- | --- | --- | --- |
| 1 | `CLAUDE.md` §4、§5 | 程式碼 PR 預設外部 Code Reviewer 為 ChatGPT；「ChatGPT 外部 Code Review 派工單」 | ROLES v2：Codex CLI | 過時，VERIFIED |
| 2 | `AGENTS.md` §7 角色表 | 程式碼 PR 外部 Code Reviewer＝ChatGPT | 同上 | 過時，VERIFIED |
| 3 | `developer.md` 拾暖附加規則 | 「不得修改 `tasks/` 狀態或搬移任務文件；這是 Manager 職責」 | `AGENTS.md` §6：舊 `tasks/` 五狀態資料夾已停用 | 過時，VERIFIED |
| 4 | 自動記憶 `chatgpt-review-handoff-md.md` | 審查材料給 ChatGPT 用 .md | Codex CLI 腳本自動化 | 過時，仍每 Session 載入索引 |
| 5 | 使用者全域 `CLAUDE.md` | 記憶不得寫入使用者家目錄 `.claude` | 自動記憶目錄仍存在且被載入 | 矛盾 |
| 6 | `GUIDE` §3.1 「Manager 一律 sonnet」 | 只規範 `claude.exe -p` | 互動主視窗多用 opus（ART-03 R3、PR #277、#268） | 範圍未定義（互動模式無規定） |
| 7 | `developer.md` `model: sonnet` vs `CLAUDE.md` §4 Manager 自主分流 | 角色檔固定 sonnet，但 Manager 可覆寫 | 實測 46 次 opus developer | 兩處並存，無優先順序 |
| 8 | `CLAUDE.md` §7 3 行回報 | — | 實務上常超過（例如 ASIS-02 回報） | 執行不一致 |
| 9 | 記憶索引中的任務狀態條目（`task-258-art01.md` 7,811 字元等） | 已結案任務仍列在索引 | — | 已過時資訊每 Session 載入 |
| 10 | 派工範本「指令寫法」第 3 點「讀檔不要用 cat、head、ls」 | 互動主視窗與本次盤點大量用 Bash 讀檔 | 只針對無人互動模式，但範本未寫明範圍 | 範圍模糊 |

## 11. 可由 Script、CI、Hook 或結構化資料取代的部分

| 項目 | 目前做法 | 可取代方式 | 預期效果 |
| --- | --- | --- | --- |
| 派工單中的固定區塊（約一半篇幅） | 每張派工單整段貼入 | 派工單只寫「固定區塊 v3 適用」，由 Hook 或角色檔載入一次 | 每張派工單少約 3,000～5,000 Token（估算），每輪重讀都省 |
| 禁區、禁止 Git 指令 | 6 處文字重複 | `settings-fix.json`／權限 deny 清單已能技術強制；文字只留一處 | 減少重複載入 |
| 交付摘要中的 SHA、異動清單、指令輸出、署名時間 | LLM 撰寫 | 腳本從 `git`、測試輸出產生 | 減少返工與重寫（ASIS-02 §8.2 #212 案例） |
| Code Review 派工單兩份副本（91% 相同） | 存兩份 | 只留一份 | 小 |
| 每輪 Codex 派工單（84% 與前輪相同） | 每輪重寫 | 腳本由前輪複製並只改 Head／輪次 | 中 |
| 角色字串與實際執行者 | 固定字串 | 腳本比對 commit trailer | 可追溯性 |
| 記憶索引中的任務狀態 | 手動維護 | 結案時由腳本移除 | 每 Session 少約 1,000～2,000 Token（估算） |
| 子代理模型選擇紀錄 | 手寫 `PROGRESS.md` | Session 紀錄已有 `meta.json`（本報告即由此取得） | 無需人工 |
| 每任務用量 | 無紀錄 | 本報告的解析腳本方式（讀 Session `usage`） | 從 UNKNOWN 變實測 |

**不建議以省 Token 為由取代的：** 獨立 Code Review、獨立 QA、PO 裁定流程、禁區保護（留言 §7）。

## 12. 額度消耗分析（實測，除非另註）

**期間與範圍：** 2026-11-20 ～ 2026-12-20（UTC），本機 207 個主 Session＋440 個子代理。**是否涵蓋兩個 Claude 帳號的全部用量：`UNKNOWN`**（紀錄依本機目錄，不分帳號）。

| 類別 | 主 Session | 子代理 | 合計 |
| --- | --- | --- | --- |
| 未快取輸入 | 26,406 | 20,598 | 47,004 |
| cache 建立 | 37,364,797 | 45,819,751 | 83,184,548 |
| cache 讀取 | 2,010,208,232 | 905,418,427 | **2,915,626,659** |
| 輸出 | 10,470,569 | 11,089,142 | 21,559,711 |

**依留言 §5 的分類：**

| 分類 | 數據 | 狀態 |
| --- | --- | --- |
| 初始 Prompt 與固定指令 | 每 Session 第一次請求 41,417（無人互動）／55,682（互動）中位數；其中專案規則＋Hook 約 12,000（估算） | 實測＋估算 |
| 派工單與規格文件 | 單份派工單 1,928～11,733 字元（§4）；每輪必讀派工單＋派工包＋po-decisions 合計約 3～4 萬字元（ART-03 R0：11,733＋11,036＋7,783） | 字元實測；Token 估算 |
| 程式碼及工具輸出 | 無法從紀錄中單獨拆出 | `UNKNOWN` |
| 歷史 Context | **cache 讀取佔輸入側 97%**：每次請求把整段前文重送。前文越長、請求越多，用量越大 | 實測 |
| Subagent 呼叫及重複載入 | 子代理佔 cache 讀取 31%、cache 建立 55%、輸出 51%；每個子代理從約 3 萬～4 萬的固定前文起跳並重讀派工單 | 實測 |
| 首輪 vs 修正、複審 | ART-03：R0 約 299 萬（含停工＋復工主 Session）＋子代理 388 萬；R1 501 萬；R2 270 萬；R3 1,891 萬＋子代理 161 萬（cache 讀取） | 實測 |
| Cache 使用 | 1 小時快取為主（`ephemeral_1h`）；cache 讀取 29.2 億、cache 建立 0.83 億、未快取輸入僅 4.7 萬 | 實測 |

**最耗用的 5 個 Session（cache 讀取，含子代理）：**

| Session | 日期 | 入口 | 請求數 | 最大前文 | cache 讀取 | 開頭內容 |
| --- | --- | --- | --- | --- | --- | --- |
| `f7f441e6` | 11-20 | 互動 | 1,454 | **964,516** | **720,255,617**（佔全期 25%） | 設定子代理（`/agents`）起的長 Session |
| `f024ed4a` | 12-05 | 互動 | 293 | 478,061 | 161,324,960 | 「剛剛的工作做到哪了」（接續） |
| `acba4753` | 12-08 | 互動 | 493 | 365,831 | 122,680,475 | SHINUAN-VS-WEB-01 派工 |
| `691f6903` | 12-04 | 互動 | 282 | 408,305 | 110,059,222 | #127 美術圖 |
| `665510ef` | 12-17 | 互動 | 288 | 286,281 | 106,875,818 | 開工 #272 |

**觀察（實測數據支持）：**

1. 前 5 名全是**互動主視窗的長 Session**。用量主要由「Session 長度 × 前文長度」決定，派工單本身的大小是次要因素。
2. 互動主視窗的前文會一路長到 28 萬～96 萬；`claude.exe -p` 分段呼叫的前文多停在 10 萬左右（ART-03 R0～R2）。
3. opus developer 子代理次數只有 sonnet 的五分之一，cache 讀取卻更多。
4. **訂閱額度如何計算 cache 讀取、與 API 計價的換算：`UNKNOWN`**。上表是 Token 數，不是額度百分比；額度百分比只有零星紀錄（#169「11 分鐘用掉 5 小時額度 38%」、#293「週額度已達上限」，見 ASIS-02 §9）。

## 13. 限制與未確認事項

- 本機以外的 Session、另一帳號在其他裝置的用量：`UNKNOWN`。
- 系統提示與工具定義的 Token 拆分：`UNKNOWN`（不揭露）。
- 子代理是否自動載入 `CLAUDE.md`／`AGENTS.md`：`UNVERIFIED`。
- 「工具呼叫提及次數」不等於讀入次數（見 §2）。
- Token 估算公式未經實測校正，只用於比較大小。
- ART-03 任務尚未結案，R3 之後若有新輪次不在本報告內。
- 解析腳本放在本機暫存區，未提交；方法：讀取 Session `*.jsonl` 中 `assistant` 訊息的 `usage`（以訊息 id 去重）、`Agent` 工具呼叫參數與子代理 `meta.json`。
