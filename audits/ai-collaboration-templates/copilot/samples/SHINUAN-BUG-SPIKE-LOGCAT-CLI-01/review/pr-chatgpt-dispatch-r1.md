## ChatGPT 外部工程審查派工單（Code Review R1 — PR `#157`）

- **專案：** `blissjoy/shinuan`（拾暖伴伴）
- **PR / Issue：** PR `#157`（`Closes #155`，Refs `#143` D-07、D-08）
- **分支：** `fix/issue-155-spike-logcat-cli` → `master`
- **Base SHA：** `0bbce3a0ec64381fe8a76b43110822c4eba7c798`
- **待審 Head SHA：** `89792cd072a93c12bc5d847c788ff6b3fed9bd03`
- **角色分工（MOS3-07）：** `Dev=Claude Code（developer 子代理，Sonnet 5.5） / Reviewer=ChatGPT（本次） / QA=待 Code Review APPROVED 後執行 / Merge 授權=PO`
- **對應規格／設計路徑：** Issue `#155` 內文；`apps/android-rive-spike/scripts/spike-c-lib.ts` 檔頭說明（階段 C 電腦端工具，所有 adb 指令一律帶 `-s <序號>`）
- **前置審查／實測留言連結：** 內部預審 r1 APPROVED（Blocking 0）；開發自測見 PR 內文（開發自測不等於獨立 QA 驗收）

### 變更範圍
- `apps/android-rive-spike/scripts/spike-c-lib.ts`（+34/-15）：
  - `argValue(name, argv = process.argv)`：找不到旗標回 `undefined`；缺值或下一個 token 以 `--` 開頭時拋「`--<name> 缺少值`」。
  - 新增匯出純函式 `parseSpikeLogLine(line)`：JSON payload 不是非 null、非陣列的一般物件時，`data` 為 `{ unparsed: <原始字串> }`；`LogcatWatcher.onLine()` 改為呼叫它，`raw` 仍保留所有原始行。
  - 呼叫端（`serial()`、`spike-c.ts`）程式碼未改。
- `tests/unit/android-rive-spike-cli-lib.test.ts`（新增，14 項）：只測純函式，不呼叫 adb、不啟動子行程。

### 審查重點與紅線邊界
1. 確認實際 diff 與 Issue `#155` 預期一致，既有呼叫端行為除「缺值改為拋錯」外不變。
2. 確認紅線零觸及（`docs/PO-step-by-step/`、`docs/PRD/`、`packages/**`、`apps/android-rive-spike/src/**`、`apps/android-rive-spike/android/**`、`pnpm-lock.yaml`、`GEMINI.md` 等未授權檔案均 0 筆異動）。
3. 請判斷已知取捨是否可接受：只把 `--` 開頭的 token 視為缺值，單破折號開頭的值（如 `--soak-ms -1`）仍視為合法值，以免誤擋負數。

### 請 ChatGPT 審查輸出格式
- **審查報告與 PR 留言一律使用繁體中文（台灣用語）**（程式碼、路徑、命令、SHA 與狀態值 `APPROVED` / `READY TO MERGE` / `CHANGES REQUESTED` 保留原文）。
- 請針對 Head SHA `89792cd072a93c12bc5d847c788ff6b3fed9bd03` 進行獨立審查，並**直接將完整審查結論回覆於本 PR `#157` 留言區**。
- 請明確標示判定結果（`APPROVED` / `READY TO MERGE` 或 `CHANGES REQUESTED`）與 `Blocking` 數量（須為 `0` 始得進入下一關）。
