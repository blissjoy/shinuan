# 兩部分 Copilot QA 自動派工手冊（交接給 Gemini）

- **撰寫：** AI Manager（Claude Code），2026-12-08
- **首次實測：** PR #172 第 2 輪（`SHINUAN-VS-WEB-01`，PO 裁定 D4），流程 `VERIFIED`；實測紀錄（已移到 `templates\HISTORY.md`）。
- **背景與根因：** `templates\GUIDE-auto-dispatch-copilot-qa.md` §6（本手冊取代該檔 §3 的單次派工方式）

---

## 0. 一句話重點

VS Code 1.149 在 Windows 上做不到「逐條申請沙盒外執行」，所以把 QA 拆成兩部分：

- **第一部分：** 關閉沙盒，只跑固定的指令清單；
- **第二部分：** 重新開啟沙盒，做自主探索、判定與上鏈。

開關沙盒、派工、等待結果都由一個 PowerShell 腳本自動完成，不需要 PO 複製貼上。

> **v5（2026-12-09，PO 核准「第二部分縮小讀取範圍」5 項）：** 第二部分的額度幾乎都花在讀入整份 diff 與證據（R1：第二部分 26＋14 點；R2：第二部分 23 點，且 Copilot 先把整份 diff 存成 266 KB 檔案再讀入）。改為：
> 1. 腳本在第一部分完成後產生 `<Out>\digest\`（`diff-stat.txt`、單檔 diff＋`index.md`、`evidence-summary.md`、`pr-meta.txt`），不經 LLM、不扣點；
> 2. 第二部分派工單一律用 `TEMPLATE-prompt-copilot-qa-partB.md`（精簡版，含 `FIXED-BLOCKS.md` 的 `QA-PARTB-READ` 區塊：先讀摘要、按需開單檔 diff、禁止整份 diff）；
> 3. `-PrevProbes` 沿用先前輪次獨立 QA 自寫的探針；4. 單支探針除錯重跑以 3 次為限；5. 第二部分不必整份讀主派工單。
> 另外：第二部分派工訊息會附上已核對的模型 ID 供署名照抄（R2 署名寫 `UNAVAILABLE`）；派工單檢查改為 `--two-part`，會擋下三份派工單 Head SHA 或輪次不一致。
> 效果以 §2.4.3 的「第二部分用量比較」核對。

## 1. 為什麼要這樣做（踩過的雷）

| # | 雷 | 正確做法 |
| --- | --- | --- |
| 1 | `code chat -m agent` **一律**開成 Copilot（agent host）執行環境。改 `chat.defaultToCopilotHarness: false`、`chat.editor.localAgent.enabled: true` 並重開 VS Code 都沒用（3 次實測） | 接受 Copilot 執行環境，不要再試圖用 `code chat` 開 Local |
| 2 | Local 執行環境在 **Windows 上沒有終端機沙盒**（原始碼 `z0i(os){return s!==1}`），所以 `run_in_terminal` 不會有 `requestUnsandboxedExecution`。runbook D5 的流程在 Windows 上不可能成立 | 不要用 Local 跑 QA，尤其不要搭配 Allow all，否則等於「沒有沙盒＋全部自動執行」 |
| 3 | 在 **Git Bash** 執行 `code chat ... "/sandbox status"`，`/sandbox` 會被轉成 `C:/Program Files/Git/sandbox`，變成一般訊息送給模型，模型還在 Allow all 下執行了一條指令 | 一律用 **PowerShell** 呼叫 `code chat`；必須用 Git Bash 時加 `MSYS_NO_PATHCONV=1` |
| 4–5 | `/sandbox disable` 早期嘗試（已移到 `templates\HISTORY.md`） | 不要使用任何 `/sandbox` 指令，見第 13 點 |
| 6 | `chat.defaultConfiguration` 設成 `allowAll` 後，**每個**由 `code chat` 開的新對話都是 Allow all，連試探用的對話也一樣 | 送出前確認內容正確；第一部分的派工單必須限定「只能逐字執行清單上的指令」 |
| 7 | QA 自述的代理種類不可靠（PR #166、#172 都發生過自稱內建 Agent，實際卻是 CLI） | 以紀錄檔判定：`agenthost.log` 的 `provider:"copilotcli"`／`Session opened in permission mode`；Local 會出現在 `GitHub Copilot Chat.log` 的 `[panel/editAgent]` |
| 8 | agent host 的對話回應**不會**寫進紀錄檔，例如 `/sandbox status` 的輸出只能看畫面 | 用檔案訊號取得結果（`PART-A-DONE.txt`、`QA-DONE.txt`）；沙盒是否關閉，以派工單第 0 步的 `LOCALAPPDATA` 是否含 `Packages\sandbox.` 判定 |
| 9 | Copilot 會把 Repo 的 `.claude/agents/`（architect、developer、qa、reviewer）列成自訂代理 | 用預設的 Agent，**不要**選 `qa` |
| 10 | `COREPACK_HOME=D:\Dev\corepack` 要在 VS Code 重開後才生效；沒生效時 corepack 會把 pnpm 下載到 C 槽 | 不影響判定，QA 報告記錄 `corepack pnpm --version` 的輸出即可 |
| 11 | `gh pr view --json reviews` 是空的，因為 ChatGPT 的 `APPROVED` 是以 PR 留言發布 | 派工單要附上該留言連結作為前提證據 |
| 13 | **（14:21 實測）`/sandbox disable` 對 VS Code 開的 Copilot 對話無效**：檔案已寫成 `enabled:false`，但新對話的 `LOCALAPPDATA` 仍含 `Packages\sandbox.`。原因：agent host 每個對話都會以 VS Code 設定計算沙盒並用 `session.options.update` 覆蓋（`agentHostMain.js` `_computeConfig`／`Applied SDK sandboxConfig`）；`~\.copilot\settings.json` 只影響獨立的 Copilot CLI | 改成暫時修改 VS Code `settings.json` 的 `chat.agent.sandbox.enabled`（`"on"`→`"off"`→`"on"`），結束後以 SHA-256 確認完全還原（腳本 v2） |
| 12 | 模型選 Auto 時，實際會被分派到其他模型（例如 `GPT-6 Luna`、`mai-code-2`；PR #166／#172 各輪 QA 在 `agenthost.log` 都是 `model=mai-code-2`） | **禁止用 Auto**，一律依 §2.4 指定模型，並以紀錄檔核對；報告仍須揭露實際使用的模型 |
| 14 | **（PR #172 R2 實測）Copilot 的 `powershell` 工具每次呼叫都是獨立程序，`Set-Location` 不會保留到下一條指令**：第一部分第 3 條 `Set-Location <worktree>` 之後的 pnpm、git 指令，實際都在**主工作區**執行。當次主工作區剛好與 worktree 是同一個乾淨 Head，結果仍可引用，但不符合「獨立 worktree 實測」（MOS3-06） | 指令清單**不得**依賴 `Set-Location`，每條都要明確寫出目錄：`git -C <worktree> ...`、`corepack pnpm --dir <worktree> ...`、`node <worktree>\scripts\...`；或每條都寫成 `Set-Location <worktree>; <指令>`（屬於清單明列的組合，不算自行改寫）。派工前請確認主工作區乾淨且位於同一 Head，作為保險 |
| 15 | 沙盒內 `git worktree remove --force` 會失敗（exit 255，`Invalid argument`） | 屬於預期情況，由 Manager 在沙盒外執行 `git worktree remove --force` 和 `git worktree prune` |

## 2. 設定檔：執行前、執行中、執行後

### 2.1 一次性設定（目前已設好，不需每輪修改）

| 檔案 | 鍵 | 值 | 用途 | 是否必要 |
| --- | --- | --- | --- | --- |
| `C:\Users\Joy\AppData\Roaming\Code\User\settings.json` | `chat.defaultConfiguration` | `{"mode":"interactive","approvals":"allowAll"}` | 新的 Copilot 對話預設為 Allow all，否則每條指令都要 PO 按確認 | **必要**（自動化的前提；風險見 §1 第 6 點） |
| 同上 | `chat.defaultToCopilotHarness` | `false` | 原本想讓 `code chat` 開成 Local，實測無效 | 不必要，可由 PO 決定是否還原 |
| 同上 | `chat.editor.localAgent.enabled` | `true` | 同上 | 不必要，可由 PO 決定是否還原 |
| 同上 | `chat.tools.terminal.autoApprove` | 既有白名單 | Copilot 執行環境在 Allow all 下用不到，Local 手動派工時才有作用 | 保留 |

- 修改前的備份在 `D:\temp_claude\vscode-settings-backup\settings.json.20261208-before-*`。
- 2026-12-08 21:31 經 PO 授權新增 `"chat.defaultModel": "auto",`（緊接在 `chat.agent.sandbox.enabled` 下一行；備份 `settings.json.20261208-before-defaultModel`）。
- 目前的 SHA-256 為 `3aa48963bf222dfda06a0b96c6a23ba20c523d4a6d915d380b64eb475c2f89cc`（舊值 `08aab58e…0115` 作廢）。**每輪派工前後都要核對，不得變動。**

### 2.2 每輪由腳本自動切換（不要手動改檔）

| 檔案 | 鍵 | 派工前（預期值） | 第一部分 | 第二部分與結束後 |
| --- | --- | --- | --- | --- |
| `C:\Users\Joy\AppData\Roaming\Code\User\settings.json` | `chat.agent.sandbox.enabled` | `"on"`，且整檔 SHA-256 等於 §2.1 的值 | `"off"` | **`"on"`**，且 SHA-256 與派工前完全相同 |

- 每輪都是「**派工前核對 on 與雜湊 → 改成 off → 第一部分 → 一律改回 on → 雜湊驗證**」，所以每輪開始時一定是預期值，不會受上一輪殘留影響。
- 腳本只做唯一字串替換（`"on",` ↔ `"off",`），以 UTF-8（無 BOM）寫回；雜湊不符時，派工前就拒絕執行。
- `~\.copilot\settings.json` 不需要也不應該修改（理由見 §1 第 4、13 點）。

### 2.3 執行後必須還原與確認

1. VS Code `settings.json` 的 `chat.agent.sandbox.enabled` 為 `"on"`，且 SHA-256 等於 §2.1 的值。腳本結束碼為 `9` 時代表沒有還原成功：請立即用 `D:\temp_claude\vscode-settings-backup\` 的備份還原，並重新核對雜湊。
2. `~\.copilot\settings.json` 沒有被改動，內容仍為 `"sandbox": {"enabled": true}`。
3. `git worktree list` 只剩主工作區，`D:\Temp\shinuan-qa-pr172` 已不存在。若第二部分在沙盒內清不掉，由 Manager 在沙盒外執行 `git worktree remove --force D:\Temp\shinuan-qa-pr172` 和 `git worktree prune`。
4. 把訊號檔與紀錄（`PART-A-DONE.txt`、`QA-DONE.txt`、`partA-log.md`、`orchestrator.log`）複製到 Dropbox `tasks\<Task ID>\qa\` 留證，再清空 `D:\Temp\shinuan-qa-pr172-report\`。下一輪開始前，腳本若發現殘留的訊號檔會拒絕執行。

### 2.4 模型與額度（2026-12-08 追加，原本沒有規定）

#### 2.4.1 事實（2026-12-08 查證）

- **方案：** 月費 Copilot Pro，每月 1,500 點、每月 1 日重置；用完就停止，**不另外計費**（Additional usage 未開啟，PO 2026-12-08 截圖確認）。
- **`code chat` 沒有指定模型的參數**（`-m agent` 是模式，不是模型），所以用 §2.4.2 方式甲切換。
- 2026-12-08 的查證細節與可選模型清單（已移到 `templates\HISTORY.md`）。

#### 2.4.2 指定模型

| 部分 | 指定模型 | 理由 |
| --- | --- | --- |
| 第一部分（逐字執行固定指令清單） | **MAI Code 2 Flash**（`mai-code-2-flash`，2026-12-08 時 5 折） | 只照清單執行，不需判斷；有沒有超出清單，事後以 `agenthost.log` 的工具呼叫核對 |
| 第二部分（探索、判定、上鏈） | **MAI Code 2**（`mai-code-2`，2026-12-08 時 5 折） | 不是輕量模型；PR #166、#172（R2 抓到 Blocking 判 FAIL、R3 PASS）、#175 的 QA 實際都由它執行 |
| 高風險任務（Game Core、核心數值、複雜狀態機等） | **Claude Sonnet 5.5**（`claude-sonnet-5.5`） | 判斷品質優先；派工時傳 `-ModelB claude-sonnet-5.5` |

**預設由 PO 2026-12-08 裁定**（選單另有「Copilot Fusion」7 折，但它和 Auto 一樣由系統挑模型、無法核對，不採用）。折扣結束或改版時，比較 `copilot-quota.log` 的每輪用量後再請 PO 決定是否調整。

**指定方式（依序採用，前一種不能用才用下一種）：**

0. **方式甲（正式做法，`VERIFIED` 2026-12-08 21:32／21:33：設 `claude-haiku-5.5`、`claude-sonnet-5.5` 後，`agenthost.log` 分別出現 `model=claude-haiku-5.5`、`model=claude-sonnet-5.5`，還原後雜湊相符）：`run-two-part-qa.ps1` v4 已內建，用 `-ModelA`／`-ModelB` 指定模型 ID，並自動核對實際模型，不符就停止（結束碼 6，建立 `MODEL-MISMATCH.txt`）。** 設計說明（已移到 `templates\HISTORY.md`）。
1. **方式一：自訂代理檔——已試跑失敗（`FAILED`），不採用；設計與試跑紀錄（已移到 `templates\HISTORY.md`）。**
2. **方式二（僅在方式甲失效時使用，例如 VS Code 改版後設定不再生效）——PO 手動在面板選定 Claude Sonnet 5.5，兩部分共用。**
   - Gemini 啟動腳本**之前**，先請 PO 在 Copilot 對話面板的模型選單選 **Claude Sonnet 5.5**（不是 Auto），並等 PO 回覆「已選 Claude Sonnet 5.5」才啟動。
   - 兩部分都用 Sonnet，是因為手動選擇無法在兩部分之間自動切換，而第二部分不能用輕量模型。
   - 「`code chat` 開的新對話會沿用面板最後選的模型」是推定，`UNVERIFIED`，所以每部分派工後都要做下面的紀錄核對。
3. **都不行：** 不得改用 Auto 或其他模型。停止 QA，寫進 `gemini-questions.md`，通知 PO。

**紀錄核對（每部分派工後 1 分鐘內；方式甲由腳本自動做，方式二由派工人手動做）：** 讀最新的 `C:\Users\Joy\AppData\Roaming\Code\logs\<最新時間資料夾>\agenthost.log`，找最後一行 `Creating chat ... model=<模型>`。

- 方式甲：腳本比對第一部分 `-ModelA`、第二部分 `-ModelB`（預設 `mai-code-2-flash`／`mai-code-2`），不符以結束碼 `6` 停止。方式二：要求 `model=` 含 `claude-sonnet-5.5`。紀錄中的格式為小寫加連字號，例如 `model=claude-haiku-4.5`、`model=mai-code-2`。
- 出現 `model=auto` 或其他模型：立即通知 PO，請 PO 按 Copilot 對話的停止鈕。該輪不得作為 QA 證據，PO 改選模型後重跑該輪。
- 實際模型（含核對結果）寫進 `tasks\<Task ID>\qa\copilot-quota.md`，並要求 QA 報告揭露。

**前文壓縮：** Copilot 執行環境會自動壓縮前文，但沒有可調整門檻的使用者設定（查證過程見 `templates\HISTORY.md` H-5）。所以控制 Copilot 用量要靠：派工單範圍小、第一部分只照清單執行、§2.4.3 的額度停止條件。

#### 2.4.3 額度紀錄與停止條件

**查詢指令（PowerShell，唯讀）：**

```powershell
gh api copilot_internal/user --jq '.quota_snapshots.premium_interactions | {percent_remaining, quota_remaining, credits_used, entitlement, overage_permitted}'
```

- 這是 GitHub 的內部端點，日後可能改變。查詢失敗就記 `UNAVAILABLE`，請 PO 看 VS Code 狀態列 Copilot 圖示裡的用量，再把數字告訴你。
- 在 Git Bash 執行時，端點**前面不可加 `/`**，否則路徑會被改寫。

**每輪必做：**

1. **派工前**查一次，記錄到 `tasks\<Task ID>\qa\copilot-quota.md`：時間、`percent_remaining`、`credits_used`、模型。
2. **執行中**每 5 分鐘查一次（可以跟「仍在執行」的定時回報一起做），並在對話中用一行回報本輪已用點數。
   - **第二部分用量比較（v5 起每輪必記）：** 以 `copilot-quota.log` 中 `part A signal` 之後到 `end` 的差額為第二部分用量，寫進 `copilot-quota.md`，並與基準比較：PR #180 R1 第二部分 26＋14 點、R2 第二部分 23 點（皆為 v4，整份讀 diff）。連續兩輪沒有明顯下降就回報 PO。
3. **結束後**再查一次，記錄本輪共用掉多少點。

**停止條件（建議值，PO 可以改）：**

| 情況 | 處理 |
| --- | --- |
| 派工前 `percent_remaining` < 20 | 不派工，通知 PO |
| 執行中本輪已用 > 150 點（約 10%） | 立即通知 PO，建議按停止鈕；等 PO 決定 |
| 一輪結束後共用 > 75 點（約 5%） | 先回報 PO，等 PO 同意才進行下一輪 |
| 腳本還在等，但 5 分鐘內 `credits_used` 沒有增加，`PART-A-DONE.txt`／`QA-DONE.txt` 也沒出現 | 可能額度用完或對話中斷：通知 PO 看畫面，不要等滿 90 分鐘 |
| `percent_remaining` 降到 0 | 停止所有 Copilot 派工，通知 PO（超額是否收費依 §2.4.1） |

#### 2.4.4 月費到期退回 Free 時（PO 2026-12-08 說明：目前只付了一個月，下個月不一定續買）

**每個任務開始前先判斷方案：** 用 §2.4.3 的指令改查 `--jq '{copilot_plan, access_type_sku, premium: .quota_snapshots.premium_interactions}'`。

- `access_type_sku` 仍是 `monthly_subscriber_quota`：照 §2.4.2、§2.4.3 執行。
- 變成其他值（例如含 `free`），或 `entitlement` 明顯變小：視為 **Free 模式**，改用下面的規則，並在 `copilot-quota.md` 記錄當時的原始輸出。
- 查詢失敗：記 `UNAVAILABLE`，請 PO 看 Copilot 狀態列確認方案後再繼續。

**Free 模式的模型選擇（Free 可選的模型較少，可能完全不能選）：**

1. **先請 PO 打開 Copilot 模型選單，把可選的模型清單和倍率告訴你**，寫進 `copilot-quota.md`。Free 實際能選哪些模型，本手冊未查證。
2. **第二部分（判定）：** 從可選模型中，挑**不是輕量版**（名稱不含 Haiku、Flash、mini、lite 等）且倍率最低的一個。優先順序：Claude Sonnet 5.5 → Claude Sonnet 5 → 其他非輕量模型。
3. **第一部分（照清單執行）：** 可以用輕量模型；方式二手動選定時，兩部分共用第 2 點選出的模型。
4. **完全不能選模型（只有 Auto）：** 每個任務要先取得 PO 書面同意（寫進該任務 `po-decisions.md`）才能用 Auto。派工後照 §2.4.2 核對 `model=`：第二部分若被分到輕量模型，該輪**不能**當 QA 證據，停止並通知 PO。
5. **可選模型全是輕量版，或 Free 額度不夠跑完一輪：** 不派 Copilot QA，停止並通知 PO。依 `AGENTS.md` §7，Copilot 滿額時的 Fallback 是 Claude `qa` 子代理，但要不要改派由 PO 決定，Gemini 不得自行改派。

**Free 模式的停止條件（Free 額度點數很少，所以改用百分比）：**

| 情況 | 處理 |
| --- | --- |
| 派工前 `percent_remaining` < 30 | 不派工，通知 PO |
| 執行中本輪已用 > 20% | 立即通知 PO，建議按停止鈕 |
| 一輪結束後共用 > 10% | 先回報 PO，等同意才進行下一輪 |
| 5 分鐘內額度沒有變化，也沒有訊號檔 | 同 §2.4.3 |

## 3. 每輪執行步驟

1. **準備派工單（依任務修改）：**
   - 主派工單 `prompt-copilot-qa.md`：完整規則、AC 與報告格式；**一律用 `TEMPLATE-prompt-copilot-qa.md` 產生**，含 READ-RULES 固定區塊與規格定位表（`GUIDE-gemini-orchestrator.md` §0.2）。腳本 2026-12-08 起**必須傳 `-Main`**，並在派工前自動執行 `check-dispatch-consistency.mjs`（主派工單完整檢查、第一／二部分 `--partial`），不通過就不派工；
   - 第一部分 `prompt-copilot-qa-r2-partA.md`：第 0 步確認 `LOCALAPPDATA` **不含** `Packages\sandbox.`；只能逐字執行固定指令清單；不判定、不留 PR 留言、不清理 worktree；最後建立 `PART-A-DONE.txt`；
   - 第二部分 `prompt-copilot-qa-r2-partB.md`：第 0 步確認 `LOCALAPPDATA` **含** `Packages\sandbox.`，且 `PART-A-DONE.txt` 為 `DONE`；在沙盒內做探索、判定、清理與上鏈，最後建立 `QA-DONE.txt`。**v5 起一律用 `TEMPLATE-prompt-copilot-qa-partB.md` 產生**（含 `QA-PARTB-READ`、`ROLES`、`SIGN` 固定區塊與規格定位表；檔名須含 `partB`）。
   - 三份派工單的輪次（標題「第 N 輪」、`-rN-partA/B.md`、`qa-report-rN.md`、`QA-TASK … RN`）與 Head SHA 必須一致，腳本以 `--two-part` 檢查，不一致就不派工。
   - 新任務只要替換 Task ID、PR 編號、Base/Head SHA、指令清單與路徑。
   - **第一部分的指令清單每條都要明確寫出目錄**（`git -C <worktree>`、`corepack pnpm --dir <worktree>`，或 `Set-Location <worktree>; <指令>`），不得只靠一條 `Set-Location`（§1 第 14 點）。
   - **第一部分不得引用主派工單（2026-12-10，PR #185 檢討）：** 第一部分只附自己這份派工單，寫「依主派工單 READ-RULES 第 N 點」之類的引用，可能讓 QA 去翻主派工單、多花額度。需要的規則直接寫進本單。核對 PRD 版本時，把 `FIXED-BLOCKS.md` 的 `READ-RULES` 區塊逐字複製進第一部分，步驟寫「依本派工單 READ-RULES 第 1 點」（PRD 檔名只能出現在固定區塊內，不能直接寫在指令裡，否則一致性檢查會擋）。`check-dispatch-consistency.mjs --two-part` v3 起自動檢查：第一部分（去除固定區塊後）出現「主派工單」，或提到 READ-RULES 卻沒有該區塊，都不派工。
2. **派工前核對：** 確認 Code Review 已 `APPROVED`、Head SHA 正確；主工作區乾淨且位於同一 Head；VS Code `settings.json` 的 `chat.agent.sandbox.enabled` 為 `"on"` 且雜湊正確；暫存目錄沒有殘留的訊號檔；**依 §2.4 完成模型指定（方式二要等 PO 回覆已選定），並記錄派工前額度**。
3. **執行（PowerShell，背景執行）：** `pwsh -NoProfile -File D:\Dropbox\ai-bridge\shinuan\scripts\run-two-part-qa.ps1 -Main <主派工單檔名> -PartA <第一部分檔名> -PartB <第二部分檔名> -Pr <PR 編號> -Base <Base SHA> -Head <Head SHA> [-PrevProbes <上一輪 QA 歸檔資料夾，例如 tasks\<Task ID>\qa\r1-archive>]`（v5）。腳本會依序（v5 在第 7 步前產生 `digest\`、複製 `prev-probes\`，並核對 PR Head＝`-Head`）：
   1. 核對雜湊與殘留訊號檔，不符就停止；
   2. **把三份派工單原文合併貼到 PR**（防黑箱；張貼失敗就不派工）。PR #172 第 3 輪曾漏貼，事後補貼 `#issuecomment-7509423888`；
   3. 把 `chat.agent.sandbox.enabled` 改成 `"off"`，等 5 秒；
   4. 用 `code chat -m agent -r -a <第一部分派工單> "<一行指示>"` 派工；
   5. 每 15 秒檢查一次 `PART-A-DONE.txt`，最長 90 分鐘；
   6. **一律**（含逾時與錯誤，`try/finally`）改回 `"on"`，並以 SHA-256 確認與派工前完全相同；
   7. 第一部分為 `DONE` 才派第二部分；
   8. 等待 `QA-DONE.txt`，最長 90 分鐘。
   - 結束碼：`0` 完成；`3` 第一部分逾時；`4` 第一部分不是 DONE；`5` 第二部分逾時；`6` **實際模型與指定不符（請 PO 立即按停止鈕，該輪不得作為證據）**；`9` **settings.json 沒有還原，需立即以備份還原**。
   - **v4（2026-12-08）：** 所有參數必填（`-Task -Out -Main -PartA -PartB -Pr`）；`-ModelA`（預設 `mai-code-2-flash`）、`-ModelB`（預設 `mai-code-2`，不得為輕量模型；高風險任務傳 `claude-sonnet-5.5`）；額度自動記錄在 `<Out>\copilot-quota.log`，本輪超過 `-QuotaAlert`（預設 150 點）會建立 `QUOTA-ALERT.txt`，派工人看到就通知 PO。
   - **新任務不需要改腳本內容**，全部用參數指定。`-Task`（任務資料夾）與 `-Out`（暫存與訊號資料夾）的預設值仍是 `SHINUAN-VS-WEB-01` 與 `D:\Temp\shinuan-qa-pr172-report`，**新任務必須明確傳入**，例如 `-Task 'D:\Dropbox\ai-bridge\shinuan\tasks\<Task ID>' -Out 'D:\Temp\shinuan-qa-pr<PR>-report'`；派工單內的訊號檔路徑也要與 `-Out` 一致。
   - 外層用 `pwsh`（Store 版 PowerShell 7）執行沒有問題：Store 版只在 Codex 的受限權杖沙盒內無法啟動（`GUIDE-codex-cli-review.md` §2 第 2 點），一般執行不受影響。
4. **執行期間：** 不要在任何 Copilot 對話輸入東西，也不要並行跑 E2E 等重負載工作。每部分派工後 1 分鐘內做 §2.4.2 的模型核對；每 5 分鐘依 §2.4.3 查額度並套用停止條件。
5. **結果核對（派工端必做）：**
   - `QA-DONE.txt` 的 `QA-HEAD` 等於鎖定的 Head；
   - 報告最後 4 行符合格式；PR 留言是報告全文；
   - **報告第一行是署名行**（`FIXED-BLOCKS.md` SIGN 區塊：`> **署名：** 獨立 QA｜GitHub Copilot｜模型 …｜…`），且署名的模型與腳本紀錄的 `part B model=` 一致；以 `check-dispatch-consistency.mjs --signature <QA 報告>` 檢查必須是 `SIGNATURE: OK`；缺署名、格式不符或模型不一致就通知 PO；
   - **`agenthost.log` 中第一部分對話（`sendMessage` 帶 1 個附件的那個 session）執行的工具**，只有 `powershell`、`view` 等，沒有超出指令清單的寫檔或刪檔；
   - 依 §2.3 完成還原。
   - 依 §2.4.3 記錄結束後額度與本輪用量；`copilot-quota.md` 寫明兩部分的實際模型。
6. **向 PO 回報（3 行）：** 判定／PR 留言連結／Head SHA 與報告路徑。`PASS` 才進入 PO R3-A。

## 4. 治理邊界（Gemini 代理 PO 時）

- 第一部分「無沙盒＋Allow all」屬於放寬 runbook D5，**每個任務都要有 PO 的書面裁定**（例如本單的 D4）才能使用，不得預先授權。
- 派工內容只放派工單路徑與一行指示，不得夾帶派工端的結論（防汙染）。
- Merge（R3-A）與 R3-B 只能由 PO 本人核准。

## 5. 相關檔案

- 串接腳本：`D:\Dropbox\ai-bridge\shinuan\scripts\run-two-part-qa.ps1`（v5）
- 第二部分範本：`templates\TEMPLATE-prompt-copilot-qa-partB.md`；固定區塊：`templates\FIXED-BLOCKS.md` 的 `QA-PARTB-READ`
- 派工單範例：`tasks\SHINUAN-VS-WEB-01\prompt-copilot-qa.md`、`prompt-copilot-qa-r2-partA.md`、`prompt-copilot-qa-r2-partB.md`
- 根因與先前嘗試：`templates\GUIDE-auto-dispatch-copilot-qa.md` §6
- 歷史與實測紀錄：`templates\HISTORY.md`（開工不必讀）
