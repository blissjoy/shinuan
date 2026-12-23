# Copilot 獨立 QA 操作手冊（Windows 本機）

> 來源：PR #157（SHINUAN-BUG-SPIKE-LOGCAT-CLI-01）。Copilot 兩次被 OS 沙盒擋下，後由 Claude `qa` 子代理代測並完整記錄。
> 完整逐步紀錄：`tasks\SHINUAN-BUG-SPIKE-LOGCAT-CLI-01\qa\claude-qa-A-execution-log.md`、`claude-qa-B-execution-log.md`
> 整理者：Claude Code（AI Manager），2026-12-07
> 修訂：2026-12-07 依 `SHINUAN-QA-AUDIT-01` PO D7 第 5 項，改為「沙盒常開＋白名單指令經 PO 確認後在沙盒外執行」，取代 D6 的分階段切換沙盒做法（§0、§0.5、§0.6、§1）。
> 修訂：2026-12-07 依 `SHINUAN-SPIKE-RIVE-DATABINDING-01` PO D5（常設）：QA 一律用 VS Code **內建 Agent**（不得用 Copilot CLI 代理模式）；白名單指令以 `requestUnsandboxedExecution=true` 申請沙盒外執行，符合 `chat.tools.terminal.autoApprove` 規則者自動核准，不需 PO 逐次核准；D4 的 W9～W13 改為常設白名單（§0、§0.6）。診斷依據：`tasksSHINUAN-SPIKE-RIVE-DATABINDING-01qasandbox-diagnosis.md`。

## 0. 沙盒常開模式與環境確認（第一步，30 秒內完成）

**預設狀態：** PO 的 VS Code 一律開著 Copilot 終端機沙盒（使用者設定 `chat.agent.sandbox.enabled` 為 `on`，PO 於 2026-12-07 開啟）。`D:\temp` 已列入沙盒可讀寫路徑（`chat.agent.sandbox.fileSystem.userConfiguredPaths.readwritePaths`）。「允許模型申請沙盒外執行」（`chat.agent.sandbox.allowUnsandboxedCommands`）未另外設定，採 VS Code 預設值 `true`，且無群組原則鎖定（2026-12-07 查證）。白名單指令的自動核准規則寫在 `chat.tools.terminal.autoApprove`（PO D5）。派工人派發前須實際讀設定確認 `enabled` 的值。

- **QA 必須在 VS Code 內建 Agent 聊天中執行，不得使用 Copilot CLI 代理模式**：Copilot CLI 模式沒有逐條沙盒外確認機制（只有整段 session 的 `/sandbox` 開關），白名單指令會一律在沙盒內失敗（PR #166 實例）。開工時若發現自己在 Copilot CLI 模式（例如可用 `/sandbox` 指令），立即停止並請 PO 改開內建 Agent。
- 終端機指令**預設都在沙盒內**執行。
- 只有 §0.6 白名單內的指令，可以申請在沙盒外執行：呼叫終端機工具時設定 `requestUnsandboxedExecution=true`，並在 `requestUnsandboxedExecutionReason` 寫明白名單編號。指令須**單獨一條、逐字照白名單形式**（不得用 `;`、`&&`、`cd` 前綴或變數組合），才會命中自動核准規則而自動執行（PO D5，不需 PO 逐次核准）。
- 不符合自動核准規則的指令仍會跳出確認視窗；PO 不在場、拒絕，或確認視窗沒有出現時，該指令標 `UNAVAILABLE`，依 §4 決定整體判定，不得改寫指令繞過。實機上的系統對話框（Play 安全防護等）與裝置解鎖仍需 PO 手動處理。
- 申請時須在理由中寫明對應的白名單編號，例如「白名單 W3：pnpm 安裝需建立 symlink」。
- 白名單以外的指令，不得申請在沙盒外執行；在沙盒內執行失敗時，標 `UNAVAILABLE（沙盒限制）`，不得改寫成其他指令繞過。

開工時先在沙盒內執行：

```powershell
echo $env:LOCALAPPDATA
```

- **判斷規則：** 看特徵，不看路徑字面。`LOCALAPPDATA` 含 `Packages\sandbox.{...}\AC`，就是在沙盒裡；否則為一般環境。
- **沙盒內（預期）：** `C:\Users\Joy\AppData\Local\Packages\sandbox.{...}\AC`。往下執行。
- **一般環境（沙盒未開）：** `C:\Users\Joy\AppData\Local`。
  - 派工單隔離等級為 `一般 worktree`：可繼續執行，在報告中記錄「沙盒未開」。這是 §0.5「實際執行環境與本欄不符」的唯一例外，因為一般 worktree 等級本來就不要求沙盒。
  - 派工單隔離等級為 `OS 沙盒`：**立即停止**，在 PR 留一則簡短回報，判定標 `INCOMPLETE`，請 PO 開啟沙盒後再派。
- 參考：2026-12-07 起 PO 已把 `TEMP`／`TMP` 改到 `D:\Temp`，但 `LOCALAPPDATA` 不變。

沙盒內的已知限制（PR #157、#143 P3 實測）：
- `corepack` 會回 `ENOENT ... sandbox...`，所以 `corepack pnpm ...` 一律走白名單在沙盒外執行。
- `pnpm install` 建 symlink 會回 `EPERM`；自訂 `COREPACK_HOME`／`PNPM_HOME` 也無效。
- 另開 `powershell.exe`，或寫成 `.ps1` 再用 `-File` 執行：子行程會繼承同一個沙盒，不能用來繞過。
- 直接呼叫 `node <檔案>` 可以在沙盒內執行（P3 階段 B 實測）。但 `.ts` 檔需要 `tsx` 或 `vitest`，要透過 corepack，所以**沙盒內只能跑 `.mjs`／`.js` 探針**。
- 終端機寫檔只能寫到 `D:\temp` 底下。報告與探針檔請用 VS Code 的檔案編輯工具寫入 Dropbox；若被擋，先寫到 `D:\Temp\shinuan-qa-pr<N>-report\`，以該檔 `gh pr comment`，並在報告註明，由 PO 事後複製到 Dropbox。
- 底線回歸不得用等價指令（直接呼叫 `node_modules\.bin\tsc`、`vitest`）替代；原始指令沒跑成就不得判 `PASS`。

**不要**在沙盒裡建 worktree 或安裝：會留下刪不掉的半成品目錄（PR #157 就因此留下殘留）。`git worktree add` 與安裝一律走白名單。

**給 PO：** 確認視窗中如果出現「Disable sandboxing for this session and in settings」，**不要選它**，它會把沙盒整個關掉。只核准單一指令。

## 0.5 執行隔離等級檢查表（PO G-6，2026-12-07）

本表由**任何撰寫 QA 派工單的人**（Manager、Gemini、PO）填入派工單的「執行隔離等級」欄；QA 讀完 diff 後須以同一張表自行複核。派工包若已附「QA 隔離建議」，派工人須依最終 diff 重新作答，不得直接照抄。

| # | 問題（依本次 PR 最終 diff 與 QA 預計執行的內容作答） | 是／否 |
| --- | --- | --- |
| Q1 | 是否要執行外來或不受信任的內容，例如下載的 `.riv`、APK、第三方腳本，或外部 AI 提供的探針？ | |
| Q2 | 是否有破壞性的檔案系統測試，例如刪除、覆寫、存檔還原失敗、路徑穿越（`../`）、symlink？ | |
| Q3 | 是否會結束程序、開網路埠，或連接實機（adb）？ | |
| Q4 | 受測對象本身是否為守門或清理腳本，例如 `check-shinuan-integrity`、`pre-push-guard`、worktree 或暫存清理？ | |

- **Q4 的範圍（`SHINUAN-BUG-RIVE-VERIFY-01` PO D3）：** 限定為保護 repo 或流程的治理守門／清理腳本，例如 `check-shinuan-integrity`、`pre-push-guard`、worktree 或暫存清理。`rive-build.mjs` 這類資產建置與驗證工具不屬 Q4。QA 複核 Q4 時以本裁定為準，除非發現具體事實錯誤。（D3 原為單案裁定，PO 已於 2026-12-07 核可一般化套用到所有派工，見 `SHINUAN-QA-AUDIT-01` D8。）
- **判定：**
  - 任一題為「是」，等級填 `OS 沙盒`，並寫明哪些測項必須留在沙盒內（見下）。
  - 四題皆「否」，等級填 `一般 worktree`。
- **依賴處理（G-6 要求）：** 兩種等級都一樣：安裝依 W3、底線回歸依 W4／W5 在沙盒外完成。
- **兩種等級在沙盒常開模式下的差別：**
  - `一般 worktree`：§0.6 白名單全部可用，包括 W6（QA 暫存測試與探針）。
  - `OS 沙盒`：**所有自主探索測項**（不只 Q1～Q4 為「是」的測項）一律留在沙盒內，以 `node <.mjs／.js 探針檔>` 執行，不得申請 W6。可用的白名單只有 W1～W5、W7、W8。
  - 需要測 `.ts` 原始碼時，探針只能 import 已經建置好的 `.js`／`.mjs` 輸出；做不到就標 `UNAVAILABLE（沙盒限制）`。
  - 派工單須寫明哪些測項必須留在沙盒內。若某測項在沙盒內無法執行，標 `UNAVAILABLE（沙盒限制）`，不得移到沙盒外。
- **不一致時：**
  - 派工人與 QA 的作答不同、本欄缺漏，或實際執行環境與本欄不符時，QA 一律停止，請 PO 裁決，判定標 `INCOMPLETE`。唯一例外見 §0（`一般 worktree` 等級遇到沙盒未開）。
  - 未經 PO 裁決，不得自行改用另一種等級繼續測試。

## 0.6 沙盒外執行白名單（PO D7 第 5 項）

只有下表指令可以申請在沙盒外執行。符合 `chat.tools.terminal.autoApprove` 規則者自動核准（PO D5）；其餘仍須 PO 在確認視窗核准。W9～W13 只在派工單明列時可用。

- `<N>`：PR 編號。
- `<WT>`：QA worktree 路徑，一律為 `D:\Temp\shinuan-qa-pr<N>`（派工單的 `QA_WORKTREE_PATH` 欄）。
- `<BASE>`、`<HEAD>`：派工單寫明的比對基準 SHA 與待測 Head SHA。

| 編號 | 指令（只限這些形式） | 為什麼要在沙盒外 |
| --- | --- | --- |
| W1 | `git worktree add --detach <WT> <HEAD>`、`git worktree remove <WT>`、`git worktree prune`；`git worktree list` 先在沙盒內試，失敗才申請 | 要寫入主 repo 的 `.git` |
| W2 | 在 `<WT>` 或主 repo 執行的唯讀 git：`git rev-parse`、`git status`、`git diff`、`git log`、`git show`、`git merge-base`、`git ls-files` | 沙盒內可能讀不到主 repo 的 `.git`；**先在沙盒內試，失敗才申請** |
| W3 | `corepack pnpm install --frozen-lockfile`（在 `<WT>`） | 建 symlink 會被沙盒擋下（`EPERM`） |
| W4 | `corepack pnpm --version`、`corepack pnpm typecheck`、`corepack pnpm test`，以及派工單明列的 `corepack pnpm <script>`（派工包要求的額外型別檢查，也須寫成 `corepack pnpm <script>` 或 `corepack pnpm exec tsc -p <tsconfig>` 並逐條列在派工單） | corepack 在沙盒內回 `ENOENT` |
| W5 | `node scripts/check-shinuan-integrity.mjs`（在 `<WT>`） | 底線守門，須與一般環境結果一致；**先在沙盒內試，失敗才申請** |
| W6 | `corepack pnpm exec vitest run <QA 暫存測試檔>`、`corepack pnpm exec tsx <QA 探針或受測腳本>`、`node <QA 探針檔>` | 只限等級為 `一般 worktree` 的派工單；`OS 沙盒` 等級不得申請 |
| W7 | `gh pr view <N> ...`、`gh pr comment <N> --body-file <報告>`、`gh issue view ...` | 需要網路與 GitHub 憑證 |
| W8 | `Remove-Item -Recurse -Force <WT>`、`cmd /c rmdir /s /q <WT>` | §2 清理；只限 `<WT>`，不得指向其他路徑。發現其他舊殘留（不是本次 `<WT>`）時，只在報告記錄，請 PO 處理 |
| W9 | adb（序號 `<S>` 由派工單指定）：`adb devices -l`、`adb -s <S> get-state`、`adb -s <S> shell dumpsys power`、`adb -s <S> shell getprop <key>`、`adb -s <S> shell am force-stop <派工單指定套件>`、`adb -s <S> reverse tcp:8081 tcp:8081`、`adb -s <S> reverse --remove tcp:8081`、`adb -s <S> reverse --list`、`adb -s <S> install -r <WT>appsandroid-rive-spikeandroidappuildoutputsapkdebugapp-debug.apk` | 連實機；不得 uninstall、`pm clear`、變更裝置設定或其他 `adb shell` |
| W10 | 於 `<WT>` 執行 `corepack pnpm android-spike:build` | Gradle 建置 |
| W11 | 於 `<WT>` 執行 `corepack pnpm android-spike:start`（Metro，8081 埠）；結束以 VS Code 終端機工具對該背景終端機送 Ctrl+C 或關閉，不另用 `Stop-Process`／`taskkill` | 開網路埠 |
| W12 | 於 `<WT>` 執行派工單指定的實機實測 script，輸出只寫 `D:\Temp\shinuan-qa-pr<N>-report\<子目錄>` | 連實機 |
| W13 | 於 `<WT>` 執行派工單指定的 `.riv` 重建 script（如 `corepack pnpm rive:probe:build`），之後以 W2 `git status --short` 核對 | 需 Rive CLI 登入憑證 |

- 白名單**不得**包含：任何寫入主工作區的指令、`git stash`／`restore`／`clean`／`checkout --`、安裝新套件、`rive:build`／`rive:screenshot`、W9～W13 以外的 `android-spike:*`／adb／Gradle 形式、存取 `docs/PO-step-by-step/`。
- 派工單可以**縮減**白名單，或寫明本次需要的 `corepack pnpm <script>`；不得自行擴充其他類別。需要擴充時，派工人先請 PO 裁決。
- 報告的指令表須加一欄「執行位置」，逐條寫 `沙盒內` 或 `沙盒外（W<編號>，PO 核准）`。
- **首次以本模式執行的 QA**（含 D5 後首次），須在報告中另列一節「沙盒常開模式實測紀錄」：使用的代理種類（內建 Agent／Copilot CLI）、哪些指令在沙盒內成功、哪些走了白名單且是否自動核准、哪些仍跳出確認視窗、哪些不在白名單卻被沙盒擋下。這是正式 QA 的附帶紀錄，不另做試跑。Manager 依此修訂本表。
- **PO 核可：** W1～W8 的內容、「先沙盒內試，失敗才申請」規則、D3 的一般化套用、首次實測紀錄要求，已由 PO 於 2026-12-07 核可（`SHINUAN-QA-AUDIT-01` `po-decisions.md` D8）。擴充或修改須再經 PO 裁決。W9～W13 常設化與自動核准，由 PO 於 2026-12-07 核可（`SHINUAN-SPIKE-RIVE-DATABINDING-01` `po-decisions.md` D5）。

## 1. 標準流程（環境正常時）

每一步都記錄：目的、指令、執行位置、退出碼、輸出關鍵行、判讀。執行位置欄依 §0.6 填寫。

| # | 目的 | 指令（範例） | 執行位置 | 通過條件 |
| --- | --- | --- | --- | --- |
| 1 | 清掉舊殘留 | `git worktree list` | 先沙盒內，失敗才 W1 | 只剩主工作區；否則見第 2 節 |
| 2 | 建立隔離環境 | `git worktree add --detach D:\Temp\shinuan-qa-pr<N> <HEAD>`；再 `git rev-parse HEAD`、`git status --short` | add：沙盒外 W1；rev-parse／status：先沙盒內，失敗才 W2 | `rev-parse HEAD`＝待測 Head；`status --short` 為空 |
| 3 | 核對規格版本 | 讀 `docs/PRD/...Master PRD).md` 前 3 行 | 沙盒內 | 標題 `v2.1.33` |
| 4 | 安裝 | `corepack pnpm install --frozen-lockfile`；再 `git diff --quiet HEAD -- pnpm-lock.yaml` | install：沙盒外 W3；diff：先沙盒內，失敗才 W2 | 退出碼 0；`git diff --quiet` 為 0 |
| 5 | 型別檢查 | `corepack pnpm typecheck`（及派工單逐條列出的額外型別檢查） | 沙盒外 W4 | 退出碼 0 |
| 6 | 全量測試 | `corepack pnpm test` | 沙盒外 W4 | 兩階段都 0；分別記錄檔數／測試數／skipped／失敗 |
| 7 | 守門 | `node scripts/check-shinuan-integrity.mjs` | 先沙盒內，失敗才 W5 | `ALL PASS` |
| 8 | 空白檢查 | `git diff --check <BASE>..<HEAD>` | 先沙盒內，失敗才 W2 | 無輸出 |
| 9 | 範圍與紅線 | `gh pr view <N> --json files,changedFiles,headRefOid,baseRefOid`、`git diff --name-only <BASE>..<HEAD>` | 沙盒外 W7；git 同第 8 步 | 只含白名單檔；禁區 0 筆。**不要**用 `:(exclude)docs/PO-step-by-step/**` |
| 10 | 逐行讀 diff 對 AC | `git diff <BASE>..<HEAD>` | 先沙盒內，失敗才 W2 | 逐項標 PASS／FAIL |
| 11 | 自主探索 | 在 worktree 內寫暫存測試（如 `tests/unit/qa-tmp-*.test.ts`），以 `corepack pnpm exec vitest run <檔>` 執行；或以 `node <探針檔>` 執行 | `一般 worktree`：W6；`OS 沙盒`：所有探索測項只能沙盒內 `node <.mjs／.js 探針檔>` | 每項寫動機、指令、結果；測畢刪檔，`status` 為空 |
| 12 | 收尾 | `git worktree remove D:\Temp\shinuan-qa-pr<N>` | 沙盒外 W1／W8 | 見第 2 節 |

PR #157 實測參考值：安裝約 7 秒；階段 1 共 83 檔、2089 項，約 32 秒；階段 2 共 2 檔、2 項，約 3 秒。

## 2. Windows 清理陷阱

- `git worktree remove` 常失敗，訊息是 `Filename too long` 或 `Directory not empty`，原因是 pnpm 的深層 `node_modules`。
- 處理順序（**只對該 QA worktree 路徑**）：
  1. `git worktree prune`
  2. `Remove-Item -Recurse -Force D:\Temp\shinuan-qa-pr<N>`；若仍失敗，改用 `cmd /c rmdir /s /q D:\Temp\shinuan-qa-pr<N>`
  3. 再 `git worktree list` 與 `Test-Path`，確認登記與目錄都消失
- 絕不對主工作區或其他路徑執行刪除。

## 3. 探索測試點子（PR #157 實際用過）

- CLI 參數：空字串值、`--`、負數 `-1`、`--x=value`、重複旗標、旗標放最後。
- 解析器：前綴後無空白、Tab、雙空白、空 payload、前綴出現兩次、`__proto__` 鍵、深層巢狀（10 萬層）、5 MB 長行、中文／emoji／NUL。
- 實際啟動：`corepack pnpm exec tsx <腳本> <負向參數>`（W6，只限 `一般 worktree` 等級），在無裝置、已清除相關環境變數的情況下，確認在呼叫外部工具（adb）**之前**就以明確訊息中止。
- 發現舊有行為（與 Base 逐字相同）時，記為「觀察」，不算本 PR 缺陷。

## 4. 報告

- 判定只能是 `PASS` / `FAIL` / `INCOMPLETE`；原始指令沒跑成功就是 `UNAVAILABLE`，不得以替代指令判 `PASS`。
- 底線回歸（§1 第 2～10 步）或派工單 AC 要求的項目有任何一項 `UNAVAILABLE`，整體判定為 `INCOMPLETE`。自主探索的單一測項 `UNAVAILABLE` 不影響整體判定，但至少要有 2 項實際完成。
- 揭露實際模型；無法取得就寫 `UNAVAILABLE`。
- 報告全文以 `gh pr comment <N> --body-file <qa-report.md>` 上鏈。
