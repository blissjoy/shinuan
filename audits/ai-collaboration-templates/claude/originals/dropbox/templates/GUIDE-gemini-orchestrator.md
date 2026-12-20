# Gemini 總指揮手冊（Antigravity 串接：修正 → Codex 審查 → 兩部分 QA → 通知 PO）

- **撰寫：** AI Manager（Claude Code），2026-12-08
- **依據：** `tasks\SHINUAN-VS-WEB-01\po-decisions.md` D4、D5；入口檔 `D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md`
- **狀態：** 正常路徑 `VERIFIED`（#135／PR #175，2026-12-08：Claude 開發 → Codex R1 `APPROVED` → 兩部分 QA R1 `PASS` → PO 合併，全程由 Gemini 串接，試行紀錄見 `templates\HISTORY.md`）；「QA FAIL → Claude 修正 → 重審」的循環路徑仍 `PARTIALLY VERIFIED`（PR #172 由 AI Manager 手動串接實測，尚未由 Gemini 跑過）。

---

## 0. 角色與總原則

| 角色 | 執行者 | 呼叫方式 |
| --- | --- | --- |
| 總指揮（讀結果、決定下一步、通知 PO） | **Gemini**（VS Code 的 Antigravity 擴充套件） | — |
| 修正（Manager 派 developer 子代理） | Claude Code | `claude.exe -p`（§3.1） |
| 外部 Code Review | Codex CLI | `run-codex-review.ps1`（§3.2） |
| 獨立 QA | GitHub Copilot | `run-two-part-qa.ps1`（§3.3） |
| Merge 核准（R3-A） | **PO 本人**，逐 PR 書面授權 | 在 Gemini 對話中下授權句（§5.1） |
| Merge 執行 | Gemini（僅在收到 PO 授權後） | `gh pr merge`（§5.1） |

1. **Gemini 不寫程式、不審查、不做 QA。** 只負責呼叫、讀結果檔、依 §4 決策、留紀錄、通知 PO。
2. **Merge 只能在 PO 逐 PR 授權後由 Gemini 執行（PO 2026-12-08 裁定，§5.1）；沒有授權句一律不得 Merge。** Gemini 在任何情況下都不得開啟 auto-merge、不得用 `--admin`、不得 push、不得刪分支。授權只對該 PR、該 Head SHA 有效一次，不得延伸到其他 PR 或新 Head（`AGENTS.md` §4.1 R3-A：核准仍由 PO 親自做，Gemini 只是執行者）。
3. **每個任務都要先有 PO 書面裁定**（像 D4、D5 那樣寫在該任務的 `po-decisions.md`），才可以用本流程。裁定內容至少要有：R2 修正授權範圍、Reviewer 為 Codex CLI、循環上限、允許暫時關閉 VS Code 沙盒設定。沒有裁定就停止並提問（§6）。
4. **防汙染：** 給 Claude、Codex、Copilot 的派工內容只能放派工單路徑與一行指示，不得夾帶 Gemini 的推測或結論。
5. **透明：** 修正交付摘要、Codex 審查、QA 派工單、QA 報告都必須全文出現在 PR 上，依序為：「修正交付摘要 → Codex 審查 → QA 派工單 → QA 報告」。兩支腳本會自動張貼審查與派工單；修正交付摘要由 Claude 張貼，Gemini 負責核對有沒有貼。
6. **一次只做一件重工作。** 不得同時跑 QA 和其他 E2E 或建置。

### 0.1 兩種派工方式並存（PO 2026-12-08 要求）

同一個任務可以由 **Gemini 總指揮串接**，也可以由 **PO 直接派工**（PO 在 Claude Code 對話叫 AI Manager，或自己執行腳本）。兩種方式要遵守**同一套**門檻、檔案和 PR 留言：

| 項目 | 兩種方式都一樣 |
| --- | --- |
| 順序 | `Dev → Code Review APPROVED → 獨立 QA PASS → PO R3-A`（`AGENTS.md` §6） |
| 腳本 | 同一套 Dropbox `scripts\`，同樣的參數 |
| 派工單與結果檔 | 同樣放在 `tasks\<Task ID>\`，訊號檔格式相同（`DEV-DONE`／`FIX-DONE`／`REVIEW-*`／`QA-DONE`） |
| PR 留言順序 | 交付摘要 → 審查派工單 → 審查結果 → QA 派工單 → QA 報告 |
| Copilot 模型與額度 | `GUIDE-two-part-copilot-qa.md` §2.4 |
| Merge | 只有 PO 能核准；Gemini 只在 PO 逐 PR 授權後代為執行 |

**PO 直接派工時：** 本手冊中「Gemini 定時回報、讀結果檔、依 §4 決策」的工作，由 PO 或 AI Manager 自己做；其餘規則不變。

**交接規則（避免兩邊同時動同一個任務）：**

1. **同一時間只能有一個派工人。** 誰在派工，就寫在 `tasks\<Task ID>\DISPATCHER.txt`，內容一行：`<Gemini|PO|AI Manager> <開始時間>`。
2. Gemini 開工前，先看 `DISPATCHER.txt` 和暫存目錄有沒有尚未結束的訊號檔。如果已經有其他派工人，就停止並問 PO。
3. 交接時，原派工人先停在一個完整的檢查點（某個訊號檔已經產生），在 `DISPATCHER.txt` 記下交接時間和目前停在哪一步，下一個派工人從那一步接續。
4. PO 在任何時候都可以直接接手，Gemini 一收到 PO 說要接手，就停止所有呼叫。

### 0.2 派工單一律從範本產生，派工前必須通過一致性檢查（PO 2026-12-08）

起因：範本寫「Master PRD 僅核對標題」，實際派工單卻寫成「必讀：Master PRD」，QA 可能整份讀入 132 KB 的 PRD，再加上整份規格約 126 KB。

| 派工對象 | 範本 |
| --- | --- |
| Claude 開發／修正 | `TEMPLATE-prompt-claude-dev.md` |
| Code Review（Codex CLI；額度用盡且急時 PO 貼到 ChatGPT 網頁版，同一份） | `TEMPLATE-prompt-code-review.md`（舊的 `TEMPLATE-pr-chatgpt-dispatch.md` 已停用） |
| Copilot 獨立 QA 主派工單 | `TEMPLATE-prompt-copilot-qa.md` |

1. **只填 `{{...}}`，固定區塊（`<!-- FIXED:... -->` 包住的文字）一個字都不改。** 規則內容只定義在 `templates\FIXED-BLOCKS.md`。
2. **規格定位表怎麼填：** 對要寫在表頭的 SHA（QA 與審查用待審 Head，開發用基準 SHA），依 `task-package.md` 的 AC 和引用章節，找出每份規格文件的相關章節，例如：
   `git -C "D:\Joy codes\shinuan" show <SHA>:docs/specs/<檔名>.md | Select-String -Pattern '^#{1,4} '`
   列出標題行號後，每列寫 `| <檔案路徑> | <章節標題> | L<起>–L<迄> |`。只列與本單 AC 有關的章節；不需要引用規格時，把整張表換成一行 `（本任務不需引用規格文件）`。定位表只是指出位置，不得寫入結論或暗示。
3. **派工前檢查：** `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs <派工單路徑>`，結果必須是 `DISPATCH-CHECK: PASS`。`run-codex-review.ps1`、`run-two-part-qa.ps1` 會自動檢查，不通過就不派工；叫 Claude（`claude.exe -p`）沒有包裝腳本，派工人要自己先執行。兩部分 QA 的第一、二部分派工單沒有範本，腳本會用 `--partial` 檢查（不得有未填欄位、不得在固定區塊以外引用 PRD）。
4. **要改規則時**，只改 `FIXED-BLOCKS.md`（版本號加 1），同步所有範本，再執行 `check-dispatch-consistency.mjs --templates` 確認 `PASS`。不得只改某一份派工單或某一份範本。
5. Gemini 串接和 PO 直接派工（§0.1）都適用。

## 1. 開始前檢查（每個任務一次）

1. 讀入口檔、本手冊、`GUIDE-codex-cli-review.md`、`GUIDE-two-part-copilot-qa.md`。
2. 確認該任務 `po-decisions.md` 有 §0 第 3 點要求的裁定。
3. 確認工具存在：
   - `codex login status` 顯示 `Logged in using ChatGPT`；
   - `C:\Users\Joy\.vscode\extensions\anthropic.claude-code-<版本>-win32-x64\resources\native-binary\claude.exe` 存在（版本會變，用 `Get-ChildItem` 找最新的）；
   - VS Code `settings.json` 的 `chat.agent.sandbox.enabled` 為 `"on"`，且 SHA-256 等於 `GUIDE-two-part-copilot-qa.md` §2.1 的值。
   - **Copilot 方案與額度：** 依 `GUIDE-two-part-copilot-qa.md` §2.4.4 判斷是月費還是 Free，並依 §2.4.3 記錄剩餘額度。目前只付了一個月，下個月不一定續買，可能是月費也可能是 Free，**每個任務都要重新判斷，不可沿用上次的結果**。
4. 主工作區 `D:\Joy codes\shinuan` 在任務分支、`git status --short` 為空。

## 2. 流程總覽

```text
        ┌──────────── QA FAIL／INCOMPLETE ─────────────┐
        ▼                                               │
 [A] Claude 修正 ──► [B] Codex 審查 ──APPROVED, 0/0──► [C] 兩部分 QA ──PASS──► [D] 通知 PO ──PO 授權──► [E] Gemini Merge
        ▲                │
        └─ CHANGES REQUESTED（或 Non-blocking > 0）
```

- 入口：
  - **全新任務（還沒有 PR）：** 先依 `GEMINI.md` §8A 用 `TEMPLATE-prompt-claude-dev.md` 寫首次開發派工單，以 §3.1 的方式叫 Claude 開發（一律 `--model sonnet`；大單依 §3.1「大單分段呼叫」拆成幾次）；Claude 建 PR 並貼交付摘要後，進入 [B]。首次開發不計入修正輪數。
  - 已有 PR 但還沒有 Code Review：從 [B] 開始。
  - 已有 QA 報告且非 PASS：從 [A] 開始。
- 「[A]→[B]」循環最多 3 輪；整體「[A]→[C]」的 QA 失敗也算一輪。超過上限就停止（§6）。

## 3. 各步驟怎麼呼叫

所有指令都在 **PowerShell** 執行（不要用 Git Bash，`/` 開頭的參數會被改寫）。

### 3.1 [A] 叫 Claude 修正

1. 先寫修正派工單 `tasks\<Task ID>\prompt-claude-fix-r<N>.md`（須包含 `FIXED-BLOCKS.md` 的 READ-RULES 區塊與規格定位表，送出前依 §0.2 執行一致性檢查），只放：
   - 任務資料路徑（`task-package.md`、`po-decisions.md`）；
   - 要修的問題來源：QA 報告或 Codex 審查的**檔案路徑與 PR 留言連結**（不要摘要，也不要寫你的看法）；
   - 目前 Head SHA、分支、PR 編號；
   - 要求：依 `CLAUDE.md` 派 developer 子代理修正、驗證、commit、push；在 `dev\delivery-summary.md` 追加一節，**並把該節全文貼到 PR**；完成後建立 `D:\Temp\<task>-fix\FIX-DONE.txt`（格式見下）。
2. 執行：
   ```powershell
   $claude = (Get-ChildItem "$env:USERPROFILE\.vscode\extensions\anthropic.claude-code-*-win32-x64\resources\native-binary\claude.exe" | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
   Set-Location 'D:\Joy codes\shinuan'
   $null | & $claude -p "請讀取 <修正派工單完整路徑> 並依其執行。" `
     --model sonnet `
     --max-budget-usd 5 `
     --settings 'D:\Dropbox\ai-bridge\shinuan\scripts\settings-fix.json' `
     --output-format stream-json --verbose |
     Tee-Object -FilePath "D:\Temp\<task>-fix\claude-stream.jsonl"
   ```
   - **`--settings settings-fix.json`（必要，TRIAL-01 Q1）：** 無人互動模式下，沒有核准規則的工具一律被拒。這個設定檔是最小權限白名單：
     - 放行：讀寫檔、子代理；`git status/diff/log/show/rev-parse/branch/ls-remote/fetch/add/commit/push origin/push -u origin/switch/switch -c`；`gh pr create/view/diff/comment`、`gh issue view`；`corepack pnpm`、`node`；可寫入 `D:\Temp`、`D:\Dropbox\ai-bridge\shinuan\tasks`、`D:\temp_claude`。
     - 拒絕：`docs/PO-step-by-step/**` 的任何存取；改 `docs/PRD/`、`.gitignore`、`GEMINI.md`；`git push --force/-f/+`（含 `-u`）、推 `master`、`git switch -f/--discard-changes`、`git add .`／`-A`／`-f`、`reset`、`clean`、`stash`、`rebase`、`checkout`、`restore`；`gh pr merge`、`gh api`。
     - 刻意**不放行 `git -C`**：它可以把任何 git 子指令接在後面，繞過拒絕規則。工作目錄固定為 `D:\Joy codes\shinuan`。
     - **不得**改用 `--dangerously-skip-permissions`，也不得自行擴充白名單；需要新指令時寫進 `gemini-questions.md`。
     - **`.claude/` 目錄在非互動模式一律不能寫**（Claude Code 內建保護，白名單也無法放行；`#135` Q3 實測）。任務若要改 `.claude/agents/*.md` 等檔案，派工前就把該項排給 AI Manager 的互動視窗處理（需 PO 指示），其餘項目再交 `claude.exe -p`。
   - **模型選擇（PO 2026-12-08 裁定，通用規則，不必逐案問 PO）：** 起因是 #169 額度失控（經過與根因見 `templates\HISTORY.md` H-8）。分工如下：
     1. **Manager 一律 `sonnet`：** 指令加 `--model sonnet`（`settings-fix.json` 也已預設 `"model": "sonnet"`，漏加仍是 Sonnet）。Manager 主要做派工、核對、git 操作，不需要 Opus；真正難的思考交給子代理，子代理的前文是新的、範圍小，比較省。
     2. **developer 子代理的模型由 Manager 決定，Gemini 不指定：** 派工單不寫模型。Manager 依 `CLAUDE.md` §4「子代理模型自主分流」（PO 2026-12-03 已核准）自行判斷：機械腳本或唯讀查核用 `haiku`，一般實作、修 bug、測試、驗證用 `sonnet`，高複雜度架構、核心演算法、複雜狀態機轉換才用 `opus`。
     3. **Manager 開工時必須先做「模型適配檢查」：** 派工單要求 Manager 在 `PROGRESS.md` 寫一行 `HH:mm 模型選擇：developer=<模型>，理由：<一句話>`，交付摘要也要註記。如果一段裡有難有易，就分成幾個子代理分別派（例如轉換器用 `opus`，測試與驗證用 `sonnet`），不要整段都用 `opus`。
     4. **Gemini 只做事後核對：** 看到 `opus` 時，確認理由屬於上述高複雜度類別；不符合就寫進 `gemini-questions.md`，不必中斷執行。Manager 本身要改用 `opus`（`--model opus`）才需要 PO 同意。
     5. **每段花費上限 `--max-budget-usd 5`：** 依 API 價格估算，一段超過 US$5 就自動停止（#169 失控的那一段約 US$6.5）。被上限擋下時，串流最後的 `result` 會顯示超出預算；Gemini 停下來告訴 PO，不要自行提高上限重跑。
     5a. **前文上限 15 萬 token：** `settings-fix.json` 的 `env` 已設 `CLAUDE_CODE_AUTO_COMPACT_WINDOW=150000`，Manager 與所有子代理前文到 15 萬就自動壓縮（Opus／Sonnet 5.5 前文上限 100 萬，預設約 40 萬才壓縮；#169 子代理到 34 萬都沒觸發）。`developer.md` 也設了 `autoCompactWindow: 150000`（PR #177）。子代理同一項交付壓縮過仍未完成，就該回報拆小，代表派工範圍太大。
     6. **派工單一律套用 `TEMPLATE-prompt-claude-dev.md` 的「額度紀律」4 點**（大檔先定位再讀、長輸出導到檔案、子代理小而專、模型適配檢查）。修正派工單也要附上這 4 點。
   - **背景子代理 10 分鐘上限（#186 Q9，2026-12-10）：** `claude.exe -p` 的子代理都在背景執行；Manager 結束回應後，程式最多再等約 10 分鐘就結束並中止所有背景工作（結束碼仍是 `0`，看起來像正常結束）。派工單須套用開發範本「指令寫法」第 6 點：實機驗證、長時間建置由 Manager 自己前景逐次執行。Gemini 醒來時若結束碼 `0` 卻沒有 `DEV-DONE.txt`／PR，先查串流最後的 `task_updated` 是否有 `"status":"killed"`，是的話寫接續派工單從工作區現況接續，不要整單重跑。
   - **大單分段呼叫（必要，PO 2026-12-08 裁定）：** 同一次 `claude.exe -p` 的前文會一路變長，Claude 每做一步都要把前文重讀一次，越後面越耗額度。所以：
     1. 派工包的範圍超過「一次修正」的大小（例如有多個階段、預估超過 1 人日、或 ADR 有分階段門檻），要**拆成幾次呼叫**，每次一張派工單，只做一個階段。例如 #169 這類：① probe → ② 主要實作 → ③ 驗證、commit、push、建 PR、貼交付摘要。
     2. 每段結束時，Claude 要把該段結果寫進 `dev\stage-<N>-status.md`（做了什麼、異動檔案、驗證結果、下一段要注意什麼），並寫 `DEV-DONE.txt`（`DEV-RESULT: STAGE-DONE` 或 `BLOCKED`）。
     3. 下一段用**新的** `claude.exe -p`（不要加 `--resume`／`--continue`），派工單寫明「先讀 `dev\stage-<N>-status.md`，以工作區實際檔案為準」。這樣每段都從乾淨的前文開始。
     4. 中間各段不 commit 也可以（工作區保留在任務分支）；最後一段才建 PR。各段之間 Gemini 要用 `git status --short` 確認異動檔案都在白名單內。
     5. 某一段中途額度用完（串流最後的 `result` 出現 `hit your … limit`）：停下來告訴 PO 重置時間，不要自行換帳號或重複呼叫。
   - **`$null |`（TRIAL-01 Q2）：** Antigravity 的終端機不會關閉 stdin，不加的話 `claude.exe -p` 會先等 3 秒，`codex exec` 則會無限期卡住。
   - **進度可見（PO 要求）：** `claude.exe -p` 是獨立的背景程序，**不會**出現在 PO 的 Claude Code 對話窗。所以：
     1. 修正派工單必須要求 Claude 每完成一個步驟，就在 `D:\Temp\<task>-fix\PROGRESS.md` 追加一行 `HH:mm 步驟名稱：結果`。PO 用 VS Code 開著這個檔案，內容會自動更新。
     2. `stream-json` 會把 Claude 的每個動作寫進 `claude-stream.jsonl`（Antigravity 的終端機面板也看得到，但那個面板預設收合，PO 通常不會看到）。
     3. **不要用「等指令跑完」的方式呼叫 `claude.exe -p`**（#135 實測：Gemini 在指令結束前完全不會說話，PO 在對話窗只看到空等）。改為：以非同步／背景方式啟動指令，**之後不輪詢，只等 Antigravity 的指令結束通知再醒來**（PO 2026-12-09：定時讀檔每一輪都耗 Gemini 額度，是 2026-12-08 額度暴增的主因之一）。啟動時在對話中用一行告訴 PO「已背景啟動，進度看 `PROGRESS.md`」，PO 自己在 VS Code 開著看；醒來後檢查結束碼與 `DEV-DONE.txt`／`FIX-DONE.txt`，3 行回報。Codex 審查與兩部分 QA 腳本也照此方式：背景啟動、等結束通知、不輪詢。
   - 事後要看完整對話：Claude Code 的歷史紀錄會保留這次工作階段，可用 `claude --resume` 開啟。
3. 完成訊號 `FIX-DONE.txt`：
   ```text
   FIX-TASK: <Task ID> R<N>
   FIX-RESULT: <DONE|BLOCKED>
   FIX-HEAD: <新 Head SHA；BLOCKED 時寫 NONE>
   FIX-PR-COMMENT: <交付摘要的 PR 留言網址>
   FIX-NOTE: <一行說明>
   FIX-END
   ```
4. 核對：`git -C 'D:\Joy codes\shinuan' rev-parse HEAD` 與 `git ls-remote origin <分支>` 都等於 `FIX-HEAD`；PR 上有交付摘要留言。

### 3.2 [B] 叫 Codex 審查

依 `GUIDE-codex-cli-review.md` §3，用 `TEMPLATE-prompt-code-review.md` 寫審查派工單（§0.2），再執行：

```powershell
pwsh -NoProfile -File D:\Dropbox\ai-bridge\shinuan\scripts\run-codex-review.ps1 `
  -Prompt '<審查派工單完整路徑>' -Out '<tasks\<Task ID>\review\codex-review-r<N>.md>' -Pr <PR 編號> -Round 'R<N>'
```

- 讀輸出的 `REVIEW-RESULT=`、`REVIEW-PR-COMMENT=`，再讀報告最後 4 行。
- 腳本會用 `--disable apps` 關閉連接器，**不得拿掉**（理由見 `GUIDE-codex-cli-review.md` §2 第 8 點）。

### 3.3 [C] 叫 Copilot 跑兩部分 QA

依 `GUIDE-two-part-copilot-qa.md` §3 準備三份派工單（主單、第一部分、第二部分；第一部分每條指令都要寫明目錄）。

第一部分不得引用主派工單（入口檔規則 16，細節見 `GUIDE-two-part-copilot-qa.md` §3 第 1 點）。

三份派工單準備好後執行：

```powershell
pwsh -NoProfile -File D:\Dropbox\ai-bridge\shinuan\scripts\run-two-part-qa.ps1 `
  -Task 'D:\Dropbox\ai-bridge\shinuan\tasks\<Task ID>' -Out 'D:\Temp\shinuan-qa-pr<PR 編號>-report' `
  -Main <主派工單檔名> -PartA <第一部分檔名> -PartB <第二部分檔名> -Pr <PR 編號>
```

- `-Task`、`-Out` **一定要傳**（預設值是 PR #172 的路徑）；派工單裡的訊號檔路徑要與 `-Out` 一致。
- **模型與額度（2026-12-08 追加，必做）：** 腳本的 `-m agent` 是模式不是模型，`code chat` 也**沒有**指定模型的參數。過去 QA 都用 Auto，實際被分到 `mai-code-2`，用了多少額度也沒人控管。所以：
  1. **模型由腳本自動指定（v4，`VERIFIED`）：** 腳本暫時切換 VS Code 的 `chat.defaultModel`，第一部分 `-ModelA`、第二部分 `-ModelB`，並自動核對 `agenthost.log`，不符就以結束碼 `6` 停止。**不需要 PO 手動選模型；禁止 Auto。** Free 模式依 §2.4.4 改傳可用的模型 ID。
  2. **額度由腳本自動查**（啟動前、執行中每 5 分鐘、結束後，寫入 `<Out>\copilot-quota.log`）。Gemini 結束後讀這個檔，記錄到 `tasks\<Task ID>\qa\copilot-quota.md`，並在對話中一行回報本輪用量。
  3. 模型由腳本在每部分派工後 1 分鐘內自動核對 `agenthost.log` 的 `model=`；不符時腳本自己發桌面通知並以結束碼 `6` 結束，Gemini 不需另外檢查。
  4. 符合 §2.4.3／§2.4.4 的停止條件就停止並通知 PO，不得自行換模型、換帳號或改派其他 QA。

- 約 15～30 分鐘。結束碼：`0` 完成、`3`／`5` 逾時、`4` 第一部分非 DONE、`6` **模型不符（腳本已發桌面通知），回報第一行寫明**、`9` **設定沒還原（腳本已發桌面通知），回報第一行寫明**。執行中的額度超標由腳本發桌面通知，Gemini 不需輪詢。
- **執行中怎麼盯（全自動必做，PO 2026-12-09 改為零輪詢）：** 以背景方式啟動腳本後，**不要定時讀 `orchestrator.log`**，只等 Antigravity 的指令結束通知。執行中的監控全由腳本自己做：模型核對（不符→結束碼 `6`）、每 5 分鐘查額度（超標→`QUOTA-ALERT.txt`）、兩部分各 90 分鐘逾時（→結束碼 `3`／`5`）、設定還原核對（失敗→結束碼 `9`）。
  1. 警示由腳本直接發 **Windows 桌面通知**（右下角）並在 PR 留言留紀錄。PR 留言是以 PO 本人帳號張貼，GitHub **不會**通知本人，所以桌面通知才是主要提醒；PO 不在電腦前時，回來會在通知中心看到。
  2. 醒來後：讀結束碼、`<Out>\orchestrator.log` 最後幾行、`copilot-quota.log`，以及是否有 `MODEL-MISMATCH.txt`／`QUOTA-ALERT.txt`。結束碼 `6`／`9` 或有警示檔時，在回報第一行寫明，並提醒 PO「若 Copilot 對話仍在執行，請按停止鈕」。
  3. **Gemini 與腳本都無法替 PO 按停止鈕**（`code chat` 沒有停止參數，目前也沒找到可以從外部安全停止單一 Copilot 對話的方法）。PO 不在時，該對話會跑到它自己結束；這一輪的結果不得作為 QA 證據，等 PO 回來再決定是否重跑。Gemini 不得自行重跑或改派。
- 結束後依 `GUIDE-two-part-copilot-qa.md` §2.3 收尾。沙盒內刪不掉的 worktree，在沙盒外執行 `git worktree remove --force`，仍殘留就 `cmd /c rmdir /s /q <路徑>`，再 `git worktree prune`。
- 讀 `QA-DONE.txt` 的 `QA-RESULT`。
- **署名核對（PO 2026-12-08）：** 所有審查與 QA 報告第一行都要有署名行（`FIXED-BLOCKS.md` SIGN 區塊）。Codex 審查看腳本輸出的 `REVIEW-SIGNATURE=OK／MALFORMED／MISSING`；QA 報告與 Gemini 內審報告，由派工人執行 `node D:\Dropbox\ai-bridge\shinuan\scripts\check-dispatch-consistency.mjs --signature <報告路徑>`，結果要是 `SIGNATURE: OK`，同時看 `LOCAL-PATHS`（公開 Repo 不得出現本機路徑）。不是 OK 就通知 PO，不得自行補簽、代簽或改報告。

## 4. 決策表

| 情況 | 下一步 |
| --- | --- |
| Codex `APPROVED`，Blocking 0、Non-blocking 0，且 `REVIEW-HEAD` 等於目前 Head | → [C] |
| Codex `CHANGES REQUESTED` 或 Non-blocking > 0 | → [A]（輪數 +1）。若 Claude 回報某項 Non-blocking 不應修改並附理由，**停止並問 PO**（§6），不得自行略過 |
| Codex 額度用完（`.log` 出現 usage limit／rate limit 等字樣） | 不計輪數；停止並告訴 PO 額度重置時間。由 PO 決定（PO 2026-12-08 裁定）：**急**就由 PO 手動把同一份 Codex 派工單貼到 ChatGPT 網頁版，再把結果全文貼回 PR（派工單與結尾格式不變）；**不急**就等額度重置（約 5～6 小時）後重跑腳本。Gemini 不得自行改用網頁版或其他審查者 |
| Copilot 額度用完、或退回 Free 不夠跑完一輪 | 停止並通知 PO，**每次由 PO 決定**等重置或改派 Claude `qa` 子代理（PO 2026-12-08 裁定）；Gemini 不得自行改派 |
| Codex `UNVERIFIED`（沒產出標準結尾） | 不計輪數；查 `.log` 找原因。屬設定問題就記錄到 `gemini-questions.md` 並停止；不得自行改腳本安全設定 |
| QA `PASS` 且 `QA-HEAD` 等於 Codex 已審 Head | → [D] |
| QA `FAIL`／`INCOMPLETE` | → [A]（輪數 +1） |
| QA `BLOCKED` 或腳本結束碼非 0 | 停止，通知 PO |
| Head 在 Codex 審查後又變了 | 回到 [B]，對新 Head 重審 |

## 5. [D] 通知 PO

在對話中用 3 行回報：

```text
狀態：PR #<編號> 獨立 QA PASS，等待 PO R3-A（Merge）
連結：<QA 報告 PR 留言>／<Codex 審查 PR 留言>
Head：<SHA>；循環 <N> 輪；設定雜湊已還原、worktree 已清理
```

第 4 行加上：`如要合併，請回覆：授權合併 PR #<編號> <Head 前 7 碼>`

**到此為止，等 PO 回覆。** PO 沒有回覆授權句之前不得 Merge，也不得催促。

### 5.1 [E] 收到 PO 授權後 Merge

1. **授權句必須同時含「授權合併」、PR 編號、Head SHA 前 7 碼以上**，例如「授權合併 PR #176 a1b2c3d」。只回「好」「OK」「可以」、或 SHA 對不上，都不算授權；請 PO 重新下完整授權句。
2. Merge 前再核對一次（任一不符就停止並告訴 PO，不得 Merge）：
   - `gh pr view <編號> --repo blissjoy/shinuan --json state,headRefOid,mergeable,baseRefName`：`state=OPEN`、`baseRefName=master`、`mergeable=MERGEABLE`，`headRefOid` 開頭等於授權句的 SHA；
   - 這個 Head 有 Codex `APPROVED` 留言，也有獨立 QA `PASS` 報告（兩者寫的 Head 都是同一個 SHA）。
3. 先在 PR 貼一則留言，原文記錄授權：
   ```text
   ## Merge 執行紀錄
   - PO 授權原文：「<授權句原文>」（<YYYY-MM-DD HH:mm>，Antigravity 對話）
   - Head：<完整 SHA>；Codex：<留言連結>；QA：<留言連結>
   - 執行者：Gemini（依 GUIDE-gemini-orchestrator.md §5.1）
   ```
4. 執行（`--match-head-commit` 讓 Head 在這期間若被改動就自動失敗）：
   ```powershell
   gh pr merge <編號> --repo blissjoy/shinuan --merge --match-head-commit <完整 SHA>
   ```
   不得加 `--admin`、`--auto`、`--squash`、`--rebase`、`--delete-branch`。
5. 核對 `gh pr view <編號> --json state,mergedAt,mergeCommit`：`state=MERGED`。用 1 行回報 PO：`已合併 PR #<編號>，merge commit <前 7 碼>`。
6. Merge 失敗（衝突、檢查未過、Head 不符）：不得重試其他方式，直接回報 PO。

## 6. 必須停止並問 PO 的情況

- 該任務沒有 PO 裁定（§0 第 3 點），或修正需要超出 R2 白名單；
- 循環超過上限、Codex 額度用盡、Codex 連續兩次 `UNVERIFIED`；
- Claude 認為某項審查意見不應修改；
- **交付摘要（含修正交付摘要）的 `## 待 PO 裁定` 一節不是「無」，或這一節不存在；審查報告或 QA 報告寫有「請 PO 決定／裁定」**（PO 2026-12-09，Q6：#181 的效能問題就是這樣被跳過）。每拿到一份交付摘要，送 Codex 前都要先檢查這一節。不擋流程的事項，可以先寫進 `gemini-questions.md` 並通知 PO，再繼續跑下一步；會擋流程或你判斷不出來的，就停止等待裁定。PO 裁定後，轉寫進該任務的 `po-decisions.md`，並在 PR 留言記錄。缺少這一節時，請 Claude 補上；
- 腳本結束碼 `9`，或設定雜湊與預期不同；
- 任何需要存取 `docs/PO-step-by-step/` 的情況（絕對禁區）；
- 遇到本手冊沒寫到的情況。

提問方式：寫進 `templates\gemini-questions.md`（格式見該檔），並在對話中告訴 PO「有待裁定的問題，見 gemini-questions.md 第 Q<編號> 題」。

## 8. 相關檔案

- 入口：`D:\Dropbox\ai-bridge\shinuan\00-START-HERE.md`
- Codex 審查：`templates\GUIDE-codex-cli-review.md`、`D:\Dropbox\ai-bridge\shinuan\scripts\run-codex-review.ps1`
- 兩部分 QA：`templates\GUIDE-two-part-copilot-qa.md`、`D:\Dropbox\ai-bridge\shinuan\scripts\run-two-part-qa.ps1`
- 提問：`templates\gemini-questions.md`
- 實例：`tasks\SHINUAN-VS-WEB-01\`（PR #172：QA R2 FAIL → 修正 → Codex R2 APPROVED → QA R3 PASS）
- 歷史與試行紀錄：`templates\HISTORY.md`（開工不必讀）
