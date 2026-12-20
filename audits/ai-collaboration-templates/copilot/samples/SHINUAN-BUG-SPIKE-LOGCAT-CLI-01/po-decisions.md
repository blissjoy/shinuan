# PO Decisions — SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（GitHub Issue #155）

- **Task ID：** `SHINUAN-BUG-SPIKE-LOGCAT-CLI-01`
- **GitHub Issue：** `#155`（ https://github.com/blissjoy/shinuan/issues/155 ，Refs `#143` D-07、D-08）
- **任務分支：** `fix/issue-155-spike-logcat-cli`
- **基準 `master` SHA：** `0bbce3a0ec64381fe8a76b43110822c4eba7c798`（PR #156 合併後）
- **授權等級：** GOV-003 **R2**（只限任務分支修改授權檔案、commit、push、`gh pr create --base master`；嚴禁直推 `master` 或自行 Merge）

---

## D1（2026-12-07）— 開工與範圍

- **裁定者：** PO（對話中指示「PR #156 merge to master，接著修下一張」；延續 SHINUAN-BUG-SANDBOX-CHARSET-01 D1「逐張修、影響最小者優先」與 D2「正確修好為目標」）
- **裁定內容：**
  1. Manager 依「影響最小、修最快」選定 `#155`：只動 Spike 電腦端腳本工具 `apps/android-rive-spike/scripts/spike-c-lib.ts`，不影響產品程式。
  2. R2 授權檔案：`apps/android-rive-spike/scripts/spike-c-lib.ts`（只限 `argValue()`、`LogcatWatcher.onLine()` 及為測試抽出的純函式）；新增測試檔 `tests/unit/android-rive-spike-cli-lib.test.ts`。
  3. 禁止事項：不得新增依賴；不得修改 `packages/**`、`apps/android-rive-spike/src/**`、`apps/android-rive-spike/android/**`、其他腳本、`scripts/**`、`docs/PRD/**`、`docs/PO-step-by-step/**`、`pnpm-lock.yaml`、`GEMINI.md`、`.gitignore`。
  4. 合併屬 R3-A，於 Code Review `APPROVED` 與獨立 QA `PASS`（同一 Head）後由 PO 親自核准。

## D2（2026-12-07）— Copilot QA 受沙盒阻擋，改由 Claude `qa` 子代理 Fallback 代測並完整記錄

- **裁定者：** PO（對話中指示「請 manager 接手此 QA，指派 Claude QA 子代理團隊代測此部份，並且將每一個執行步驟及回應都記錄下來，以供 Copilot 學習」）
- **依據：** ChatGPT R1 `APPROVED`（Blocking 0， https://github.com/blissjoy/shinuan/pull/157#issuecomment-7469387213 ，Head `89792cd`）；Copilot QA 兩次因 OS 沙盒無法執行（ https://github.com/blissjoy/shinuan/pull/157#issuecomment-7469595952 、 https://github.com/blissjoy/shinuan/pull/157#issuecomment-7469720754 ），`LOCALAPPDATA` 指向 `...\Packages\sandbox.{...}\AC`，pnpm symlink `EPERM`。
- **裁定內容：**
  1. 依 `CLAUDE.md` §4，Copilot 不可用時由 Claude `qa` 子代理執行 Fallback 獨立 QA，對同一 Head `89792cd072a93c12bc5d847c788ff6b3fed9bd03` 在獨立 `git worktree` 實測。
  2. 分兩個 `qa` 子代理依序執行（不並行重負載）：QA-A 負責環境、底線回歸與紅線核對；QA-B 負責自主探索與破壞性測試及收尾清理。兩者皆不得讀取 `dev\`，也不接收 Developer 自測結果或 Manager 結論。
  3. 每一步的指令、目的、完整輸出摘要、退出碼與判斷理由都要寫入執行紀錄，供 Copilot 日後學習；Manager 另整理一份 Copilot 用 QA 操作手冊。
  4. Copilot 遺留的 `D:\Temp\shinuan-qa-pr157`（未完成安裝的暫存 worktree）由 QA-A 先移除再重建，並記錄。
  5. QA 子代理模型不得低於 `sonnet`，並揭露實際使用模型。
