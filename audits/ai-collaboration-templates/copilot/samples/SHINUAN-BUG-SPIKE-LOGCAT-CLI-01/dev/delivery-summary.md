# 交付摘要｜SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（Issue #155）

- 基準 SHA：`0bbce3a0ec64381fe8a76b43110822c4eba7c798`；分支 `fix/issue-155-spike-logcat-cli`
- 執行者：Developer 子代理（未執行任何 git 寫入；commit／push／PR 由 Manager 執行）

## 異動檔案
- 修改：`apps/android-rive-spike/scripts/spike-c-lib.ts`
- 新增：`tests/unit/android-rive-spike-cli-lib.test.ts`

## 設計說明
- D-08：`argValue(name, argv = process.argv)`；找不到旗標回傳 `undefined`；下一 token 不存在或以 `--` 開頭則拋 `Error("--<name> 缺少值")`。呼叫端未改。以單破折號開頭的值（如負數）仍視為合法值（規則僅擋 `--`），無不可判定情形，未建立 blocked-questions.md。
- D-07：新增匯出純函式 `parseSpikeLogLine(line): SpikeEvent | null`，`LogcatWatcher.onLine()` 改呼叫之（`raw` 仍先保留所有行）。JSON 解析成功但非「非 null、非陣列物件」時 `data = { unparsed: <原始 payload 字串> }`；合法物件、無 payload（`{}`）、非法 JSON 行為維持。

## 驗證（串行，實際結果）
1. `corepack pnpm typecheck`：退出碼 0
2. `corepack pnpm exec tsc -p apps/android-rive-spike/scripts --noEmit`：退出碼 0
3. `corepack pnpm test`：主套件 83 檔／2089 測試全數通過（基準推算 82 檔／2075 測試，新增 1 檔、14 測試：D-07 10 項、D-08 4 項）；另有 2 檔／2 測試的附屬 project 通過
4. `node scripts/check-shinuan-integrity.mjs`：ALL PASS，退出碼 0
5. `git diff --check`：退出碼 0

## 紅線
白名單外零異動（`git status` 僅見上述兩檔與既有未追蹤 `.qwen/`）；未改依賴／lockfile；未存取 `docs/PO-step-by-step/`；未使用暫存檔。

開發自測不等於獨立 QA 驗收。

---

## Manager 交付（2026-12-07）
- 內部預審 r1：APPROVED，Blocking 0（`review\reviewer-prereview-r1.md`）。
- Manager 以 `git diff --numstat 0bbce3a HEAD` 核對：`spike-c-lib.ts +34/-15`、測試檔 `+55/-0`。
- Head：`89792cd072a93c12bc5d847c788ff6b3fed9bd03`；PR： https://github.com/blissjoy/shinuan/pull/157 
- 子代理模型：developer=Sonnet 5.5、reviewer=Sonnet 5.5。
- 開發自測不等於獨立 QA 驗收。
