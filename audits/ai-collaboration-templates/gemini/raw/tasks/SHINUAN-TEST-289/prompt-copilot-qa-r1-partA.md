## 獨立 QA 派工單（第 1 輪・第一部分：沙盒外底線回歸與獨立實測）— `SHINUAN-TEST-289`（PR `#293` / Issue `#289`）

- **派工對象：** 獨立 QA（GitHub Copilot，VS Code 聊天的 **Copilot** 執行環境）
- **待測：** PR `#293`（`fix/issue-289-baseline-test-fixes` → `master`），Base `2677a8bf1a094def72df1d9bafa6f90b5dba792b` → Head `9dff0b6492307fef711b8ffba99478f0b0481c86`
- **派工包與裁定參照：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\task-package.md`（僅 `4.1` AC-1～AC-6）、`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\po-decisions.md`（`D01`～`D09`）
- **隔離與禁區：**
  - **嚴禁讀取** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-TEST-289\dev\` 下任何檔案（含 `delivery-summary.md`、`blocked-questions.md`、`PROGRESS.md`）。
  - **非獨立 QA 範圍聲明：** `AC-7`（`dev/delivery-summary.md` 等 Developer 交接檔與 PR 內文／Code Review 派工單核對項）屬 **PO／協調端核對項、非獨立 QA 範圍**，嚴禁讓 QA 讀取 `dev/`。
  - **絕對禁區（`docs/PO-step-by-step/`）：** 嚴禁以任何方式存取、列舉或掃描此目錄；驗證禁區 0 觸及僅透過下方 `gh pr view`、`git diff --name-only` 與 `node scripts/check-shinuan-integrity.mjs`（**嚴禁**對 `git diff` 使用 `:(exclude)docs/PO-step-by-step/**`）。
  - **主工作區保護：** `D:\Joy codes\shinuan` 目前位於 `exp/3d-filament-overlay-poc` 且含未提交實驗變更，嚴禁對主工作區執行任何寫入、切分支或 `git stash`。

<!-- FIXED:READ-RULES v3 BEGIN -->
### 閱讀範圍（額度紀律，PO 2026-12-08，v3 2026-12-13 同步 Master PRD v2.1.33，本區塊不得改寫）
1. **Master PRD 只核對版本：** 只讀 `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 的前 3 行（例如 `Get-Content "<路徑>" -TotalCount 3`，或 Read 工具 `limit: 3`），確認標題為 `Master PRD v2.1.33`。**不得整份讀入 PRD。**
2. **規格與設計文件只讀下方「規格定位表」列出的段落。** 定位表由派工人對表頭寫明的 SHA 搜尋產生；行號對不上時，以章節標題重新定位。
3. **不足時可以自行展開：** 判斷時發現資訊不夠，可以再讀其他段落，但必須在報告（或交付摘要）列出「額外展開的段落與理由」。
4. **可以整份讀的只有：** `task-package.md`、`po-decisions.md`，以及本次 PR 的實際變更（diff）。其他超過約 300 行的檔案，一律先搜尋定位、再分段讀取。
<!-- FIXED:READ-RULES v3 END -->

（本任務不需引用規格文件）

---

### 第 0 步：環境自檢（最先做；不符合就立即停止）

1. 不執行任何指令，先列出你的終端機工具名稱與全部參數名稱（照工具定義原文）。
2. 執行 `echo $env:LOCALAPPDATA`。輸出**不得**含 `Packages\sandbox.`，含有就代表沙盒仍開著。
3. 確認 `D:\Temp\shinuan-qa-pr293-wt` 不存在（若有殘留請停止回報），並建立輸出目錄：`New-Item -ItemType Directory -Force "D:\Temp\shinuan-qa-pr293-report\qa-evidence" | Out-Null`。
4. 不符合時立即停止：建立 `D:\Temp\shinuan-qa-pr293-report\PART-A-DONE.txt`，內容依下方格式，`QA-RESULT: BLOCKED`，`QA-NOTE` 寫明原因；在對話中只回覆一行 `BLOCKED：<原因>`。

### 本部分的硬性限制（因為沙盒已關閉，嚴格遵守）

- **只能執行下方「指令清單」逐字列出的指令**，每次一條、**依序執行勿並行**；不得自行以 `;`、`&&`、管線組合（僅清單中已明寫之 `Set-Location ...; ...`、`2>&1 | Tee-Object ...`、`Write-Output "EXIT=$LASTEXITCODE"` 屬於允許之逐字組合），也不得自行增加、修改或改寫指令。唯一例外是第 0 步的 `echo $env:LOCALAPPDATA` 與建立 `D:\Temp\shinuan-qa-pr293-report\qa-evidence` 目錄。
- **終端機每次呼叫都是新的程序，上一條的工作目錄不會保留**，因此清單每條都已明寫目錄或 `Set-Location "D:\Temp\shinuan-qa-pr293-wt"`，不得省略。
- **實體 `node_modules` 強制規定：** 必須使用清單第 6 條 `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" install --frozen-lockfile --offline --ignore-scripts` 建立實體 `node_modules`，**嚴禁使用 `mklink /J` junction**（`scripts/art-registry/fs-safe.mjs` 會拒絕上層 junction）。
- **不得**寫探針、不得執行 `node <.mjs>` 探針、不得做任何自主探索或破壞性測試。
- **不得**修改、刪除或搬移任何檔案，只能寫入 `D:\Temp\shinuan-qa-pr293-report\` 底下的檔案。
- **不得**留 Issue／PR 留言、不得 commit、push 或 merge、不得執行 `git stash`／`reset`／`clean`／`rebase`／`checkout --`。
- 清單中的指令失敗時，照實記錄並繼續下一條，**不要**嘗試修復或改用其他指令。
- **相關踩雷與已知基準規定（`PIT-023`、`PIT-021`、`PIT-014`、`PIT-022`、`D09`）：**
  - `po-decisions.md` `D09` 修訂 AC-6：全量 `corepack pnpm test` 須為 **0 failed**，允許既有 Windows 無 symlink 權限之 1 項 `skipped`（`tests/unit/art-verify-security.test.ts:376` `N-06`），不得新增其他 skipped；若第 16 條全量測試出現 1 項 skipped，須核對是否為該既有項目。
  - `PIT-021`：若第 16 條全量測試**僅**出現 `tests/integration/cat-compositor-perf.test.ts`（`TC-B1-04`）因 CPU 佔用超過門檻，依清單第 16a、16b 條單獨重跑該檔 2 次並如實記錄，不得修改門檻。
  - `PIT-023`：`art-lifecycle-release-gate.test.ts` 與 `cat-compositor-shared-variants.test.ts` 為重負載測試，單獨執行時已帶 `--no-cache --maxWorkers=1 --no-file-parallelism`，執行期間勿並行任何重負載。
  - `PIT-022`：結束前必須記錄 `git -C "D:\Temp\shinuan-qa-pr293-wt" status --short`。

### 指令清單（依序，串行執行勿並行；每條皆已明寫工作目錄並將輸出導向 `qa-evidence\`）

1. `git -C "D:\Joy codes\shinuan" worktree list 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\01-worktree-list.log"; Write-Output "EXIT=$LASTEXITCODE"`
2. `git -C "D:\Joy codes\shinuan" worktree add --detach "D:\Temp\shinuan-qa-pr293-wt" 9dff0b6492307fef711b8ffba99478f0b0481c86 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\02-worktree-add.log"; Write-Output "EXIT=$LASTEXITCODE"`
3. `git -C "D:\Temp\shinuan-qa-pr293-wt" rev-parse HEAD 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\03-rev-parse.log"; Write-Output "EXIT=$LASTEXITCODE"`（須等於 `9dff0b6492307fef711b8ffba99478f0b0481c86`）
4. `git -C "D:\Temp\shinuan-qa-pr293-wt" status --short 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\04-status-init.log"; Write-Output "EXIT=$LASTEXITCODE"`（須為空）
5. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" --version 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\05-pnpm-version.log"; Write-Output "EXIT=$LASTEXITCODE"`（記錄輸出與是否發生下載）
6. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" install --frozen-lockfile --offline --ignore-scripts 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\06-pnpm-install.log"; Write-Output "EXIT=$LASTEXITCODE"`（建立實體 `node_modules`，禁止 junction）
7. `git -C "D:\Temp\shinuan-qa-pr293-wt" diff --quiet HEAD -- pnpm-lock.yaml; Write-Output "EXIT=$LASTEXITCODE"`（須為 `EXIT=0`）
8. 依 READ-RULES 第 1 點，用檔案讀取工具讀取 `D:\Temp\shinuan-qa-pr293-wt` 內該 PRD 檔案前 3 行，核對標題為 `Master PRD v2.1.33`
9. `git -C "D:\Temp\shinuan-qa-pr293-wt" diff --name-only 2677a8bf1a094def72df1d9bafa6f90b5dba792b..9dff0b6492307fef711b8ffba99478f0b0481c86 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\07-diff-name-only.log"; Write-Output "EXIT=$LASTEXITCODE"`（核對 7 檔皆在 `D01` 白名單且禁區 0 筆）
10. `git -C "D:\Temp\shinuan-qa-pr293-wt" diff --check 2677a8bf1a094def72df1d9bafa6f90b5dba792b..9dff0b6492307fef711b8ffba99478f0b0481c86 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\08-diff-check.log"; Write-Output "EXIT=$LASTEXITCODE"`（退出碼須為 `0`）
11. `gh pr view 293 --repo blissjoy/shinuan --json number,state,files,changedFiles,headRefOid,baseRefOid 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\09-gh-pr-view.log"; Write-Output "EXIT=$LASTEXITCODE"`（核對 `changedFiles = 7`、Head SHA 與禁區 0 筆）
12. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run apps/web-vertical-slice/test/source-guard.test.ts apps/web-vertical-slice/test/view-model.test.ts tests/unit/ui-tokens-contrast.test.ts --no-cache 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\10-source-guard-tokens.log"; Write-Output "EXIT=$LASTEXITCODE"`（記錄通過／失敗數與耗時）
13. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/cat-rive-bridge.test.ts --no-cache 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\11-cat-rive-bridge.log"; Write-Output "EXIT=$LASTEXITCODE"`（記錄通過／失敗數與耗時）
14. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/art-registry-migrate.test.ts --no-cache 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\12-art-registry-migrate.log"; Write-Output "EXIT=$LASTEXITCODE"`（記錄通過／失敗數與耗時）
15. `Get-ChildItem -Force "D:\Temp\shinuan-qa-pr293-wt\node_modules\.cache" -Filter "art-registry-migrate-*" -ErrorAction SilentlyContinue 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\13-migrate-cache-check.log"; Write-Output "EXIT=$LASTEXITCODE"`（須無殘留）
16. `Get-ChildItem -Force "D:\Temp\shinuan-qa-pr293-wt" -Filter ".art-registry-migrate-*" -ErrorAction SilentlyContinue 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\14-migrate-root-check.log"; Write-Output "EXIT=$LASTEXITCODE"`（須無殘留）
17. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/art-lifecycle-release-gate.test.ts --no-cache --maxWorkers=1 --no-file-parallelism 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\15-art-lifecycle-release-gate.log"; Write-Output "EXIT=$LASTEXITCODE"`（記錄通過／失敗數與耗時）
18. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/unit/cat-compositor-shared-variants.test.ts --no-cache --maxWorkers=1 --no-file-parallelism 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\16-cat-compositor-shared-variants.log"; Write-Output "EXIT=$LASTEXITCODE"`（記錄通過／失敗數與耗時）
19. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" typecheck 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\17-typecheck.log"; Write-Output "EXIT=$LASTEXITCODE"`（退出碼須為 `0`）
20. `Set-Location "D:\Temp\shinuan-qa-pr293-wt"; corepack pnpm --filter @shinuan/web-vertical-slice exec vite build 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\18-web-vite-build.log"; Write-Output "EXIT=$LASTEXITCODE"`（退出碼須為 `0`）
21. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" test 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\19-full-test.log"; Write-Output "EXIT=$LASTEXITCODE"`（記下兩階段各自檔數、通過／失敗／skipped 數與總耗時；若僅有 1 skipped 須核對為既有 `tests/unit/art-verify-security.test.ts:376` `N-06`）
    - （僅於第 21 條全量測試**僅**出現 `tests/integration/cat-compositor-perf.test.ts` `TC-B1-04` 超標時依 `PIT-021` 執行以下 21a、21b，否則略過）
    - 21a. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/integration/cat-compositor-perf.test.ts --no-cache 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\19a-perf-rerun-1.log"; Write-Output "EXIT=$LASTEXITCODE"`
    - 21b. `corepack pnpm --dir "D:\Temp\shinuan-qa-pr293-wt" exec vitest run tests/integration/cat-compositor-perf.test.ts --no-cache 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\19b-perf-rerun-2.log"; Write-Output "EXIT=$LASTEXITCODE"`
22. `Set-Location "D:\Temp\shinuan-qa-pr293-wt"; node scripts/check-shinuan-integrity.mjs 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\20-integrity.log"; Write-Output "EXIT=$LASTEXITCODE"`（退出碼須為 `0`）
23. `git -C "D:\Temp\shinuan-qa-pr293-wt" status --short 2>&1 | Tee-Object -FilePath "D:\Temp\shinuan-qa-pr293-report\qa-evidence\21-status-end.log"; Write-Output "EXIT=$LASTEXITCODE"`（結束前記錄 worktree 狀態，`PIT-022`，須為空）

**不要**清理 worktree（留待派工端沙盒外統一清理）。

### 產出

1. 把每條指令的「指令原文／退出碼／輸出摘要／耗時／證據檔路徑」寫入 `D:\Temp\shinuan-qa-pr293-report\partA-log.md`。開頭另寫：
   - 第 0 步取得的工具名稱與參數清單原文、`LOCALAPPDATA` 輸出；
   - 實際使用的模型（無法得知時寫 `UNAVAILABLE`）。
2. 本部分**不做** PASS／FAIL 判定，只記錄事實。
3. **最後一個動作：** 建立 `D:\Temp\shinuan-qa-pr293-report\PART-A-DONE.txt`，內容逐字為以下格式，之後不得再執行任何指令：

   ```text
   QA-TASK: SHINUAN-TEST-289 R1
   QA-HEAD: 9dff0b6492307fef711b8ffba99478f0b0481c86
   QA-RESULT: <DONE|BLOCKED>
   QA-LOG: <partA-log.md 完整路徑；BLOCKED 時寫 NONE>
   QA-NOTE: <一行說明，例如有幾條指令失敗或 skipped 項目核對；無則寫 NONE>
   QA-END
   ```

4. 對話視窗只回覆一行：`PART-A <DONE|BLOCKED>`。
