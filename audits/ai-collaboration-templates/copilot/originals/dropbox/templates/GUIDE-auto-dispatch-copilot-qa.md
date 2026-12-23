# 自動派工 Copilot 獨立 QA 並取得結果（實作紀錄與操作手冊）

- **撰寫：** AI Manager（Claude Code，Opus 5.5），2026-12-08
- **首次實作：** `SHINUAN-VS-WEB-01`（PR #172）第 2 輪獨立 QA
- **讀者：** Gemini（PO 代理人／派工協調端）。目的是讓之後派 QA 不必由 PO 複製貼上。
- **授權依據：** `SHINUAN-VS-WEB-01\po-decisions.md` D3（PO：「這一輪由你來派工給 qa」）

---

## 0. 一句話重點

**不要經由 Copilot CLI 派 QA。** 用 VS Code 內建的 `code chat` 指令開啟「內建 Agent」對話並附上派工單，再用「完成訊號檔」與 PR 留言取得結果。

---

## 1. 為什麼不能經由 Copilot CLI

| 項目 | VS Code 內建 Agent | Copilot CLI 工作階段 |
| --- | --- | --- |
| 終端機工具 | `run_in_terminal` | `powershell`（參數只有 `command`、`initial_wait`、`mode`） |
| 逐條申請在沙盒外執行 | 有：`requestUnsandboxedExecution=true` | **沒有**；只能用 `/sandbox` 把整個工作階段的沙盒關掉 |
| `chat.tools.terminal.autoApprove` 自動核准 | 適用 | 不適用 |
| runbook「沙盒常開」 | 符合 | 若要跑 W1～W8 就得關沙盒，違反 runbook 與 PO D5 |

實際案例：PR #166 第 2、3 輪、PR #172 第 1 輪，QA 都自稱用內建 Agent，但 `agenthost.log` 記錄的是 `provider:"copilotcli"`，結果全部卡在 `INCOMPLETE`。**不要相信 QA 自稱的代理種類**，要用第 0 步自檢與紀錄檔核對。

---

## 2. 派工前準備（每輪都做）

1. **派工單**依 `templates\TEMPLATE-prompt-copilot-qa.md` 撰寫，並包含以下三節（PR #172 第 2 輪版 `tasks\SHINUAN-VS-WEB-01\prompt-copilot-qa.md` 可作範例）：
   - **第 0 步：代理種類自檢。** 工具必須是 `run_in_terminal` 且有 `requestUnsandboxedExecution`，否則建立 `QA-DONE.txt`（`QA-RESULT: BLOCKED`）後立即停止。
   - **已知事項。** 把開發端已知、QA 不該誤判的事寫清楚，例如官方授權檔的行尾空白、已核准的門檻。但不得夾帶 Developer 自測結果當作通過證據。
   - **完成訊號。** 報告最後 4 行，以及最後一個動作建立 `D:\Temp\shinuan-qa-pr<N>-report\QA-DONE.txt`，格式見 §4。
2. **指令格式：** 每條指令單獨一行、逐字寫出完整路徑。不得用 `;`、`&&`、`cd` 前綴或 `$env:` 前綴；切換目錄另寫一條 `Set-Location <路徑>`。
3. **核對自動核准**（不修改設定，只檢查）：
   ```powershell
   node "D:\temp_claude\vscode-settings-backup\check-dispatch.mjs" "C:\Users\Joy\AppData\Roaming\Code\User\settings.json" "<派工單路徑>"
   ```
   除了派工單中明列為禁止的指令（例如 `git stash` 顯示 `DENY`）以外，全部都要是 `AUTO`。出現 `PROMPT` 時，改寫指令字串或請 PO 裁決，**不得自行修改設定**。
4. **記錄派工前狀態**（日後用來證明沒有偷改設定，並用來找出 QA 的工作階段）：
   ```bash
   sha256sum "/c/Users/Joy/AppData/Roaming/Code/User/settings.json"
   wc -l < "/c/Users/Joy/AppData/Roaming/Code/logs/<最新資料夾>/agenthost.log"
   ```
   同時確認：`D:\Temp\shinuan-qa-pr<N>` 與 `D:\Temp\shinuan-qa-pr<N>-report` 不存在、`git worktree list` 只有主工作區、沒有 E2E／Gradle／全量 vitest 正在執行（避免重負載並行）。

---

## 3. 派工指令（PR #172 實際使用）

於 Repo 根目錄的終端機執行：

```bash
code chat -m agent -r -a "D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-VS-WEB-01\prompt-copilot-qa.md" "請依附件派工單（prompt-copilot-qa.md）擔任 PR #172 獨立 QA，從「第 0 步：代理種類自檢」開始逐步執行，並依「完成訊號」一節建立 QA-DONE.txt。"
```

- `-m agent`：使用 Agent 模式（VS Code 內建 Agent）。
- `-r`：開在最後使用的 VS Code 視窗，不會關閉或打斷該視窗中其他正在進行的工作。
- `-a`：把派工單當附件。
- 退出碼 0 只代表對話已送出，不代表 QA 已開始；要從後續訊號判斷。
- PR #172 實際送出時間：2026-12-08 12:36:53，`exit=0`。

---

## 4. 取得結果的方法

### 4.1 完成訊號（派工單強制要求）

QA 最後一個動作是建立 `D:\Temp\shinuan-qa-pr<N>-report\QA-DONE.txt`，內容如下：

```text
QA-TASK: <Task ID> R<輪次>
QA-HEAD: <Head SHA>
QA-RESULT: <PASS|FAIL|INCOMPLETE|BLOCKED>
QA-REPORT: <報告路徑或 NONE>
QA-PR-COMMENT: <PR 留言網址或 NONE>
QA-NOTE: <一行說明或 NONE>
QA-END
```

報告本身最後 4 行為 `QA-TASK`／`QA-HEAD`／`QA-RESULT`／`QA-END`，所以 PR 留言結尾也看得到判定。

選這個方式的原因：派工端看不到 Copilot 的對話畫面。若 BLOCKED 只回在對話裡，派工端永遠收不到。

### 4.2 背景監看（PR #172 實際使用的腳本）

```bash
L=/c/Users/Joy/AppData/Roaming/Code/logs/<最新資料夾>/agenthost.log
B=<派工前 agenthost.log 行數>
F=/d/Temp/shinuan-qa-pr<N>-report/QA-DONE.txt
end=$(( $(date +%s) + 7200 ))
while [ $(date +%s) -lt $end ]; do
  if [ -f "$F" ]; then cat "$F"; exit 0; fi
  if tail -n +$((B+1)) $L | grep -q 'provider":"copilotcli"'; then echo "警告：出現新的 copilotcli 工作階段"; exit 3; fi
  sleep 20
done; echo "逾時"; exit 2
```

- `exit 0`：拿到完成訊號，進入 §4.3 核對。
- `exit 3`：開成了 CLI 工作階段。停止，請 PO 在 VS Code 手動以內建 Agent 重開；**不要改設定來遷就 CLI**。
- `exit 2`：逾時（120 分鐘）。請 PO 看一下 Copilot 對話是否卡在確認視窗或出錯。

### 4.3 拿到結果後的核對（不得只看 QA 自己說的）

1. `QA-HEAD` 等於待測 Head SHA。
2. 開啟 `QA-REPORT` 的報告，確認最後 4 行與 `QA-DONE.txt` 一致；以 `gh pr view <N> --json comments` 確認 PR 上確實有全文留言。
3. 報告「沙盒常開模式實測紀錄」中列出的終端機工具，必須是 `run_in_terminal`。另外比對 `agenthost.log` 派工後新增的行沒有 `copilotcli`。
4. `git worktree list` 只剩主工作區；`D:\Temp\shinuan-qa-pr<N>` 若有殘留，由派工端在沙盒外清理並記錄。
5. 派工後再算一次 `settings.json` 的 SHA-256，與派工前相同（證明派工端與 QA 都沒有改設定）。
6. 依 AGENTS.md 向 PO 用 3 行回報。`PASS` 才能進入 PO R3-A；`FAIL`／`INCOMPLETE`／`BLOCKED` 依流程處理，不得美化。

---

## 5. 設定異動揭露（有沒有偷改 Copilot 參數）

### 5.1 本輪（PR #172 第 2 輪）

**AI Manager 沒有修改任何 Copilot／VS Code 設定或環境變數。**

- `settings.json` 派工前 SHA-256：`43a376e718c1347aa68a8fd4a062fd5fcdaf2103379493aa8a5c3b50d2f81a2e`（最後修改時間 2026-12-08 08:51，早於本輪）
- 派工後 SHA-256：見 §6（QA 完成後重算）

### 5.2 先前已做的異動（2026-12-07～12-08，上一個工作階段，皆經 PO 指示或裁決）

備份都在 `D:\temp_claude\vscode-settings-backup\`。

| 異動 | 內容 | 依據 |
| --- | --- | --- |
| `chat.tools.terminal.autoApprove` 新增 9 條精確規則 | 指定的 `corepack pnpm` 指令、`adb`（唯讀與安裝 APK）、`gh pr view`、`gh pr comment` 上傳 QA 報告、刪除 `D:\Temp\shinuan-qa-pr<N>` | PO D5（`SHINUAN-SPIKE-RIVE-DATABINDING-01\po-decisions.md`） |
| `chat.agent.sandbox.allowUnsandboxedCommands: true` | 由 PO 親自加入。**位置放錯**：在 autoApprove 物件裡面，不是頂層。預設值本來就是 `true`，所以沒有實際影響；是否移到頂層待 PO 決定 | PO 2026-12-07 20:23 |
| 沙盒可寫路徑 `readwritePaths` | 原為 `D:\temp`，新增 `D:\Joy codes\shinuan\.git\worktrees`、`D:\Dev\corepack`、`D:\.pnpm-store` | 沙盒路徑實測（`SHINUAN-SPIKE-RIVE-DATABINDING-01\qa\sandbox-path-test.md`） |
| 使用者環境變數 | 新增 `COREPACK_HOME=D:\Dev\corepack`，刪除 C 槽舊 corepack。**VS Code 尚未重開，所以還沒生效** | 同上 |

### 5.3 第 2 輪之後的異動（2026-12-08，PO 授權）

| 異動 | 內容 | 依據 |
| --- | --- | --- |
| 新增頂層 `"chat.defaultConfiguration": { "mode": "interactive", "approvals": "allowAll" }` | 新 Copilot agent 工作階段預設使用 Interactive＋**Allow all**（不必每次手動從 Manual 切換）。設定鍵依 VS Code 1.149 原始碼與說明查證：`approvals` 可選 `manual`／`assisted`／`allowAll`。備份：`settings.json.20261208-before-defaultConfiguration`；異動後 SHA-256：`8caf71b28932c7db616f5c870b6beb028fc47a96c015e30276dca40565ad59b5` | PO 2026-12-08 於 Claude Code 對話指示「加上 chat.defaultConfiguration」 |

**風險（Manager 已向 PO 說明）：**
- Allow all 會跳過工具確認，`autoApprove` 中的拒絕規則（`gh pr merge`、`git` 寫入類、禁區路徑等）在此模式下是否仍然生效，**未驗證**。
- 套用範圍是所有新的 Copilot 工作階段，不只 QA。
- 它不能解決 CLI 工作階段無法逐條申請沙盒外執行的問題。

派工單仍須保留禁止指令清單，QA 報告也要記錄是否執行過任何寫入類指令。

**注意：** `autoApprove` 在上述異動之前就已有很寬的純字串鍵（`corepack`、`pnpm`、`gh`、`adb`、`node`、`git`、`Stop-Process`、`Set-Content` 等）。所以多數指令本來就會自動核准，新增的 9 條精確規則大多與舊規則重疊。這些寬鬆鍵是否收斂，待 PO 裁決，派工端不得自行修改。

---

## 6. PR #172 第 2 輪實際結果（2026-12-08）

| 時間 | 事件 | 證據 |
| --- | --- | --- |
| 12:36:53 | 執行 §3 的 `code chat` 指令，`exit=0` | — |
| 12:36:55～57 | `agenthost.log` 建立新工作階段 `ahp-session:/69440b91-…`，`provider:"copilotcli"`，模型 `mai-code-2`，權限模式 `manual` | `tasks\SHINUAN-VS-WEB-01\qa\r2-agenthost-excerpt.txt` |
| 12:37:04 | 背景監看腳本偵測到新的 `copilotcli` 工作階段（`exit 3`） | — |
| 12:37:12 | QA 使用的工具為 `view`、`powershell`、`apply_patch`（CLI 工具組）。紀錄另有一行 `Syncing permission mode: source=config-change … configuredLevel=autoApprove, sdkMode=allow-all`，**原因不明**：使用者 `settings.json` 雜湊前後相同，不是設定檔被修改；可能來自聊天面板的權限選單狀態，待查 | 同上 |
| 12:37:53 | QA 依第 0 步建立 `QA-DONE.txt`：`QA-RESULT: BLOCKED`，`QA-NOTE: 代理種類錯誤（終端機工具＝powershell，參數＝command, description, shellId, mode, detach, initial_wait）`；未建立 worktree、未執行任何測試、未留 PR 留言 | `tasks\SHINUAN-VS-WEB-01\qa\r2-QA-DONE-blocked.txt` |
| 派工後 | `settings.json` SHA-256 仍為 `43a376e7…81a2e`（`sha256sum -c` OK，最後修改時間仍是 08:51）；`git worktree list` 只有主工作區；暫存目錄已清空 | — |

### 結論

1. **派工與取得結果的機制可行：** 不需 PO 複製貼上，約 1 分鐘就取得 QA 寫回的完成訊號；第 0 步自檢也正確擋下錯誤的工作階段，沒有浪費一整輪。
2. **但在這台 VS Code（1.149.0）上，`code chat -m agent` 開出來的是 Copilot CLI（agent host）工作階段，不是有 `run_in_terminal` 的內建 Agent。** 先前 3 輪 QA 落入 CLI 模式，很可能不是 PO 選錯，而是這個 VS Code 的 Agent 對話預設就走 agent host。使用者設定與 Repo 的 `.vscode` 中都找不到指定 agent host 的設定鍵。
3. **在找到能開出 `run_in_terminal` 工作階段的方法之前，以這種方式派 QA 都會停在 BLOCKED。** 要怎麼處理需要 PO 裁決，派工端不得自行修改設定或關閉沙盒。

### 待 PO 裁決的選項（Manager 意見見 §6.1）

- A. 由 PO 在 VS Code 聊天面板手動確認是否還有「本機（Local）Agent」可選；若有，查出對應的設定或指令參數後，再更新本手冊。
- B. 接受 CLI 工作階段，並修改 runbook：例如 QA 期間以 CLI 的權限選單開放沙盒外執行，或改用不同的隔離方式（如僅以 detached worktree 隔離）。這屬於放寬 runbook／D5，須 PO 書面裁決。
- C. 改派其他 QA 執行者。

### 6.1 Manager 意見

建議先做 A：花費最少，也不放寬任何規則。若 VS Code 1.149 已沒有可用的 Local Agent，再由 PO 在 B、C 之間裁決。

### 6.2 後續嘗試（2026-12-08 12:48～13:53）

| 時間 | 作法 | 結果 |
| --- | --- | --- |
| 12:48 | PO 授權新增 `"chat.defaultToCopilotHarness": false`，再用 `code chat` 派工 | BLOCKED，仍是 `copilotcli`／`powershell`（`qa\r2b-QA-DONE-blocked.txt`） |
| 12:53～12:56 | PO 授權新增 `"chat.editor.localAgent.enabled": true`，重開 VS Code，再用 `code chat` 派工 | BLOCKED，仍是 `copilotcli`（`qa\r2c-…`）。**結論：1.149 的 `code chat -m agent` 一律開成 Copilot（agent host），設定改不了它** |
| 13:53 | PO 在輸入框下方把執行環境切成 **Local**，手動附加派工單並貼一行指示 | 確實是 Local（紀錄為 `[panel/editAgent]`，紀錄中的工具呼叫為 `read_file`、`create_file`；終端機工具 `run_in_terminal` 是 QA 自述，與原始碼相符）。但 `run_in_terminal` 的參數只有 `command, explanation, goal, mode, isBackground, timeout`，**沒有 `requestUnsandboxedExecution`**，第 0 步判定 BLOCKED（`qa\r2d-QA-DONE-blocked-local.txt`） |

每次 BLOCKED 後都已核對：`git worktree list` 只有主工作區、未留 PR 留言、`settings.json` 只有 PO 授權的 3 個鍵有變動（目前 SHA-256 `08aab58e…0115`）。

### 6.3 根因（VS Code 1.149 原始碼，`VERIFIED`）

來源：`Microsoft VS Code\fd90a6deb0\resources\app\out\vs\workbench\workbench.desktop.main.js`。

1. `run_in_terminal` 只有在終端機沙盒啟用（`sandboxMode` 不是 `off`）且 `allowUnsandboxedCommands` 為 true 時，才會加上 `requestUnsandboxedExecution` 參數。
2. 判斷沙盒是否啟用的 `_isSandboxConfiguredEnabled` 中有一條 `z0i(os)`：`return s!==1`。作業系統代碼 1 是 **Windows**，所以**在 Windows 上，Local 的終端機沙盒一律關閉**，`chat.agent.sandbox.enabled: "on"` 也沒有作用。
3. 另一條件 `isDefaultApprovalPermissionEnabled!==false`：權限設成 Allow all 時沙盒同樣會關閉。

**結論：** 在 Windows 上的 VS Code 1.149，runbook D5 要求的「內建 Agent（Local）＋`requestUnsandboxedExecution`」**不可能成立**。

| 執行環境 | Windows 上的沙盒 | 沙盒外執行的方式 |
| --- | --- | --- |
| Local | **沒有沙盒**，指令直接在主機執行 | 不需申請；保護只剩自動核准白名單與權限設定 |
| Copilot（agent host） | 有沙盒 | 只能用 `/sandbox disable session`，整段工作階段一起開關 |

先前 `SHINUAN-SPIKE-RIVE-DATABINDING-01\qa\sandbox-diagnosis.md` 第 4 項只看了包裝指令的程式碼，沒有看到 Windows 的限制，這次已修正。

**安全提醒：** Local＋Allow all 在 Windows 上等於「沒有沙盒，而且所有指令自動執行」。在 PO 裁決前，不要用這個組合跑 QA。

### 6.4 待 PO 裁決（修改 runbook D5）

- B1. 改用 Copilot（agent host）：沙盒常開，W1／W3／W4 階段由 PO 輸入 `/sandbox disable session`，完成後輸入 `/sandbox enable session`；權限維持 manual。
- B2. 改用 Local（Windows 上沒有沙盒）：權限改回 Default／Assisted，只靠白名單自動核准，白名單以外的指令跳出確認視窗由 PO 核准；以 detached worktree 隔離。
- 自動派工只能做到「PO 在正確的執行環境開對話，附檔並貼一行指示」，之後的監看與核對可以全自動（§4）。

---

## 7. 給 Gemini 的注意事項

- 派工內容只放派工單路徑與 PO 核准範圍，不夾帶派工端的結論或推測（防汙染）。
- 一次只派一個 QA；QA 執行期間，派工端不得跑 E2E、Gradle、全量測試等重負載工作。
- Merge（R3-A）與禁區類操作（R3-B）只能由 PO 本人核准；Gemini 代理 PO 時只轉送已書面授權的事項。
- `code chat` 的行為以本文件 §6 的實測結果為準；若 VS Code 改版導致行為改變，先用只含第 0 步的小派工單試一次。
