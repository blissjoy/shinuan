> **署名：** 獨立 QA｜GitHub Copilot｜模型 mai-code-2｜2026-12-11 21:51（台北時間）

# SHINUAN-ART-INTAKE-01 PR #208 獨立 QA 報告（第 1 輪・第二部分）

- **判定：PASS**
- **Base：** `e5f2a21247a7149a1a37d8f6d73d4278171d4c4e`
- **Head：** `1f9fc5c3f3071b5d5d7a86627d60cdc5906b435b`
- **Issue：** #179
- **Blocking：** 0
- **Non-blocking：** 0
- **驗證狀態：** `VERIFIED`

模型揭露：本對話的執行環境未另提供可供工具自讀的 runtime model 識別欄位，因此「自身觀察值」為 `UNAVAILABLE`；派工端在 `orchestrator.log` 記錄 Part B `model=mai-code-2（指定 mai-code-2）`，故依派工指示將署名欄寫為 `mai-code-2`。

Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO

## 第 0 步與環境

終端機工具名稱為 `powershell`；全部參數名稱為 `command`、`description`、`shellId`、`mode`、`detach`、`initial_wait`。

| 檢查 | 執行位置 | 實際指令 | 結果 |
| --- | --- | --- | --- |
| Part B 沙盒 | 沙盒內 | `echo $env:LOCALAPPDATA` | `C:\Users\Joy\AppData\Local\Packages\sandbox.{...}\AC`，含 `Packages\sandbox.`；退出碼 0，`VERIFIED` |
| Part A 完成標記 | 沙盒內 | `Test-Path`／`ReadAllText` | `PART-A-DONE.txt` 存在，內容含 `QA-RESULT: DONE`；`VERIFIED` |
| digest | 沙盒內 | `Test-Path` | `digest\diff-stat.txt` 存在；`VERIFIED` |
| Part A 沙盒 | 沙盒外（第一部分） | `echo $env:LOCALAPPDATA` | `C:\Users\Joy\AppData\Local`，退出碼 0；符合派工指定的 Part A 沙盒外階段 |
| PRD | 沙盒外（第一部分） | 讀取 PRD 前 3 行 | Master PRD v2.1.32；退出碼 0，`VERIFIED` |

## AC 驗收

| AC | 結果 | 獨立 QA 證據 |
| --- | --- | --- |
| AC-1 檔案清冊 | PASS | 獨立 PNG 探針實際列出 47 張 PNG + `manifest.json`、無子目錄；`qa-digest` 顯示 51 個新增檔。 |
| AC-2 位元組與像素 | PASS | Part A 真實來源 `verify` 退出碼 0，輸出「35 張來源、47 張輸出與 manifest 一致」；Part B 自寫解碼器重新計算 47/47 SHA-256、bytes、RGBA 像素、bbox 與成對左右半。 |
| AC-3 manifest | PASS | 自寫探針核對 47 筆排序、頂層契約、來源/輸出計數、格式、逐筆 hash/bytes/bbox；`manifest.json:2-55` 與實物一致。 |
| AC-4 命名與契約 | PASS | 逐筆 ID、檔名與 `part/variant/layer` 均由獨立探針核對；定點閱讀 `tests/unit/shared-variants-assets.test.ts:176-288` 確認 contracts 列舉、`OUTPUT_NAME_PATTERN`、exotic 重複檢查。 |
| AC-5 格式 | PASS | 47/47 由 Node 內建 `zlib` 解碼，IHDR 均為 1024×1024、bitDepth 8、colorType 6；四角 Alpha 全為 0；12 對 `_L`/`_R` 像素半邊位置正確。 |
| AC-6 資產測試 | PASS | Part A 全量測試包含本檔並退出碼 0；定點閱讀確認獨立期望清冊、逐筆 key 集合、D5 路徑、成對件與 D12 斷言均有實作。 |
| AC-7 入庫正／負向 | PASS | `tests/unit/art-intake.test.ts:97-351` 涵蓋中線、重組、bbox、空件、格式、檔名、雜湊、CLI 與可重現；Part B 另外以四種真實竄改副本重跑 `verify`，4/4 皆退出碼 1。 |
| AC-8 零影響 | PASS | PR 清冊 51 檔、全為 `ADDED`；修改／刪除既有檔 0；Part A typecheck、全量 test、integrity 均退出碼 0，`verify` 退出碼 0。 |
| AC-9 不接線 | PASS | 51 筆清冊中沒有 Web、Android loader、Node loader 或 fixture；僅 47 PNG、manifest、入庫腳本與兩支新增測試。 |
| D12 | PASS | `manifest.json:1595`、`manifest.json:1634` 兩件 mouth expression 的 `targetAnchor.placement` 為 `in_place`；獨立探針確認其餘 45 筆未套 D12 例外。 |

## 底線回歸與 PR 紅線

| 項目 | 執行位置 | 實際結果 |
| --- | --- | --- |
| `corepack pnpm typecheck` | 沙盒外（第一部分） | 退出碼 0 |
| `corepack pnpm test` | 沙盒外（第一部分） | 退出碼 0；第一階段 111 files / 2826 tests 全過，第二階段 2 files / 5 tests 全過 |
| `node scripts/check-shinuan-integrity.mjs` | 沙盒外（第一部分） | 退出碼 0；gitignore、game-core-purity、runtime-deps、master-prd、riv-manifest 全 PASS |
| `node scripts/art-pipeline/intake.mjs verify --source "D:\Dropbox\ai-bridge\shinuan"` | 沙盒外（第一部分） | 退出碼 0；35 張來源、47 張輸出與 manifest 一致 |
| `gh pr view 208 --repo blissjoy/shinuan --json files,changedFiles,headRefOid,baseRefOid` | 沙盒外（第一部分） | changedFiles=51、Head/Base 正確；51 筆全 `ADDED`，0 筆涉及 `docs/PO-step-by-step/` |
| `git diff --name-status --diff-filter=MDRT Base..Head` | 沙盒外（第一部分） | 空輸出、退出碼 0；0 修改／刪除／重新命名 |
| `git diff --check Base..Head` | 沙盒外（第一部分） | 空輸出、退出碼 0 |

效能測試備註：`cat-compositor-perf.test.ts` 位於第二階段 2 files / 5 tests 的全量測試結果，退出碼 0；因未發生超標，依派工未單獨重跑。當時未與其他 QA 重負載工作並行。

## 自主探索與破壞性測試

1. `probe-png-independent.mjs`（新增）— 不重用 Repo PNG/manifest 程式，使用 Node 內建 `crypto`、`fs`、`zlib` 自行驗 PNG signature、IHDR、inflate、五種 PNG filter、RGBA 像素、SHA-256、bytes、四角 Alpha、contentBBox、成對件半邊與 D12。結果：
   - 指令：`node D:\Temp\shinuan-qa-pr208-report\probe-png-independent.mjs`
   - 執行位置：沙盒內
   - 結果：退出碼 0
   - 輸出：`PASS independent PNG probe: 47 PNG, 47 manifest records, hashes/bytes/IHDR/corners/bbox/pair halves/D12 verified`

2. `probe-verify-tamper.mjs`（新增）— 只複製受測目錄到 report 暫存副本，分別竄改 manifest hash、竄改 PNG 末位元組、刪檔與多放檔；每個案例各自執行真實 `intake.mjs verify`。結果：
   - 指令：`node D:\Temp\shinuan-qa-pr208-report\probe-verify-tamper.mjs`
   - 執行位置：沙盒內
   - 皆預期退出碼 1，實際 4/4 為退出碼 1；腳本總退出碼 0
   - 四項錯誤分別為 manifest 欄位不符、PNG 內容不符、缺檔、多餘檔案

依 runbook §0.5，Q1=否（未執行外來內容）、Q2=否（竄改／刪除只作用於 report 暫存副本，依派工明示不算 Q2）、Q3=否、Q4=否（資產 intake 驗證器不屬治理守門／清理腳本）。結果為`一般 worktree`，與主派工單一致；實際 Part B 仍在更嚴格的 OS 沙盒內完成，`VERIFIED`。

## 實際開啟的檔案與理由

- `digest/diff-stat.txt`、`digest/evidence-summary.md`、`digest/diff/index.md`：依 QA-PARTB-READ 先讀機械摘要與單檔索引，確認 51 筆範圍。
- `partA-log.md`：核對沙盒外底線回歸、真實來源 `verify`、PR 檔案清冊與 Head。
- `scripts/art-pipeline/intake.mjs:24-623`：核對清冊、檢查函式、D12、先檢查後寫出、CLI `verify` 與穩定雜湊。
- `tests/unit/shared-variants-assets.test.ts:125-296`：核對獨立 47 筆清冊、manifest、逐欄、D12、D5 路徑與左右半斷言。
- `tests/unit/art-intake.test.ts:97-351`：核對 AC-7 正／負向、可重現、CLI 與竄改測試。
- `assets/cats/shared_variants/manifest.json:1-1907`：直接核對實際頂層、47 筆資產與 D12。
- `scripts/art-pipeline/algorithms.mjs:591-602`、`scripts/art-pipeline/algorithms.mjs:951-967`：核對重用的中線切分與 bbox 定義。
- `packages/contracts/src/genetics.ts:25-82`：核對 `HEAD_TRAITS`、`EARS_TRAITS`、`EYES_TRAITS`、`TAIL_TRAITS`、`BODY_TRAITS`。
- `scripts/art-pipeline/catalog.mjs:159-204`、`scripts/art-pipeline/catalog.mjs:263-273`：核對輸出名規則、§1 anchors 與 `targetAnchorFor`。
- `templates/GUIDE-copilot-qa-runbook.md` §0.5：執行隔離複核。

未讀取 `dev/`。`evidence-summary.md` 顯示無 S21 證據原檔，符合本任務無 S21 實機項目。

## 沙盒切換實測紀錄

- 第一部分：`LOCALAPPDATA=C:\Users\Joy\AppData\Local`，對照 Part A 指定的沙盒外模型 `mai-code-2-flash`；worktree 建立、frozen install、底線回歸與真實來源 `verify` 均完成。
- 第二部分：`LOCALAPPDATA=C:\Users\Joy\AppData\Local\Packages\sandbox.{...}\AC`，確認目前已開 OS 沙盒；兩支探針與所有 Part B 命令在沙盒內執行。
- `orchestrator.log` 同時記錄 Part B settings restored `hash-ok=True`、指定模型 `mai-code-2`。

## 清理與 PIT-022

清理前執行 `git -C "D:\Temp\shinuan-qa-pr208" status --short`，輸出為空，退出碼 0；未觀察到 `.claude/agents/` 刪除或其他 QA 產生的 worktree 異動。

接著執行 `git -C "D:\Joy codes\shinuan" worktree remove --force D:\Temp\shinuan-qa-pr208`。沙盒內實際失敗，退出碼 255：

```text
error: failed to delete 'D:/Temp/shinuan-qa-pr208': Invalid argument
error: failed to delete '.git/worktrees/shinuan-qa-pr208': Invalid argument
```

依派工，此為沙盒內清理嘗試失敗，交由派工端在沙盒外清理；不改變 PASS 判定。

## 結論

AC-1～AC-9 與 PO D12 全部 `PASS`。PR 變更只包含 D10 授權的 51 個新增檔，0 既有檔修改、0 刪除、0 Protected PO Notes 觸及；獨立 PNG 解碼與四種破壞性副本探針均通過。

QA-RESULT: PASS
QA-HEAD: 1f9fc5c3f3071b5d5d7a86627d60cdc5906b435b
QA-BLOCKING: 0
QA-NONBLOCKING: 0
