<a id="top"></a>

# Phase A 結案報告（Phase A Closeout Report）

> **導覽：** [Phase A 規格地圖](../specs/PHASE-A-SPEC-MAP.md) ｜ [SPEC-04 設計](../specs/SPEC-04-behavior-cli-simulation/SPEC-04-behavior-cli-simulation-design.md) ｜ [Master PRD v2.1.31](../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md)

> **狀態：開發自測完成，待獨立 QA 覆核（`UNVERIFIED`）。** 本報告所列測試結果均為 `SHINUAN-S4-03`（Issue #19）Developer 階段於本機執行之**開發自測**，**不等於獨立 QA 驗收**；須依 `Dev → Code Review（ChatGPT）APPROVED → 獨立 QA（同一最終 Head SHA、獨立 `git worktree`）PASS → PO R3-A` 流程完成後，始得視為 Phase A 正式封版。
>
> **TC-09 特別標註：** `TC-09` 依 **PO 2026-12-02 TC-09 勘誤基準**（`SHINUAN-S4-03` `po-decisions.md` §4；SPEC-04 設計 §4 第 2 點，經 `SHINUAN-DOC-24` / #79 / PR #80 入庫）執行：情境 A 採 `A-2`、子情境 B-2 採 `B2-2`、子情境 B-3 延長至 Day 60、情境 C 採 `C-1`。`Master PRD v2.1.31` 原檔與版號未更動，Game Core 未修改。

---

## 1. 基本資訊

| 項目 | 內容 |
| --- | --- |
| 規格基準 | `Master PRD v2.1.31`（§8.E.2 `TC-01`～`TC-10`、§8.E.3 `TC-MH-01`～`TC-MH-12`） |
| 結案任務 | `SHINUAN-S4-03` / Issue #19 / 分支 `feat/issue-19-long-simulation-phase-a-closeout` |
| 自測基準 SHA | `28ceeb1ff88df00c7b956e81c70cb10de7ecee13`（`master`，含 PR #80 TC-09 勘誤）＋ 本任務工作區異動 |
| 執行環境 | Windows 11、Node.js（Repo `engines >= 20`）、pnpm 9.15.9（corepack）、Vitest 5.1.1、TypeScript 7 |
| 執行日期 | 2026-12-02 |

---

## 2. Phase A 12 張單總覽

| # | Task ID | Issue / PR | 主題 | 主要自動化驗收 |
| :---: | --- | --- | --- | --- |
| 1 | `SHINUAN-S0-01` | #1 / PR #2 | 治理導入、安全補洞與 Monorepo 骨架 | `check-shinuan-integrity`、`pre-push-guard`、framework smoke |
| 2 | `SHINUAN-S1-01` | #3 / PR #4 | `packages/contracts` 型別與介面契約 | contracts 型別結構／列舉測試 |
| 3 | `SHINUAN-S1-02`（含 `S1-02C`） | #5、#7、#50 / PR #6、#8、#54 | `content/` 靜態 JSON、`config-loader` 與批次匯入驗證 | config-loader Fail-Closed／驗證器／匯入測試 |
| 4 | `SHINUAN-S1-03` | #9 / PR #53 | `GeneticsEngine`（純品種）＋ 領養盲盒看板 | `TC-01`、`TC-02` |
| 5 | `SHINUAN-S1-04` | #12 / PR #55 | 個體父母真實遺傳、一胎 3～5 隻、R1 防盲抽 | `TC-10` |
| 6 | `SHINUAN-S2-01` | #13 / PR #56 | `TimeEngine` 基礎推進與需求衰退 | `TC-03` |
| 7 | `SHINUAN-S2-02` | #14 / PR #57 | 精確交點、`MoodHealthPenalty`、`RecoveryState`、`CarePause` | `TC-04`、`TC-MH-01`～`TC-MH-10`、`TC-MH-12` |
| 8 | `SHINUAN-S3-01` | #15 / PR #58 | `EconomyEngine` 與商品探索／背包 | `TC-07` |
| 9 | `SHINUAN-S3-02` | #16 / PR #61 | 防損 JSON 存檔與 `v1 → v2` 遷移 | `TC-MH-11`、storage-json 測試 |
| 10 | `SHINUAN-S4-01` | #17 / PR #71 | 30 日人格記憶、`QuirkModifiers`、`BehaviorEngine` | `TC-05`、`TC-06` |
| 11 | `SHINUAN-S4-02` | #18 / PR #76 | `GameEngine` 總組裝與 `apps/local-cli` | `tests/integration/game-engine-cli.test.ts` |
| 12 | `SHINUAN-S4-03` | #19 /（本 PR） | 365 天／60 日長時模擬與 Phase A 結案 | `TC-08`、`TC-09`、Tab 4 長時模擬 API 測試 |

---

## 3. 實測指令與結果（開發自測，2026-12-02）

| 指令 | 退出碼 | 結果摘要 |
| --- | :---: | --- |
| `corepack pnpm typecheck` | `0` | `tsc -p` contracts／config-loader／game-core／local-cli／local-sandbox／tests／storage-json 全數通過 |
| `corepack pnpm test` | `0` | `Test Files 62 passed (62)`、`Tests 1237 passed (1237)` |
| `node scripts/check-shinuan-integrity.mjs` | `0` | `gitignore`、`game-core-purity`、`game-core-runtime-deps`、`master-prd` 全數 `PASS`（`ALL PASS`） |
| `tsx apps/local-sandbox/src/server.ts --once` | `0` | 輸出健康狀態頁 HTML（`--once` 相容保留） |

> 未執行：`corepack pnpm install --frozen-lockfile`（本任務零依賴變更；Developer 階段未授權執行安裝指令，留待獨立 QA 於獨立 `git worktree` 執行）。

---

## 4. 核心驗收測試對照（`TC-01`～`TC-10`）

| 驗收 | 測試檔 | 自測結果 | 備註 |
| --- | --- | --- | --- |
| `TC-01` 基因確定性與 Golden Test | `tests/unit/tc-01-genetics-determinism.test.ts` | 24/24 通過 | Golden Fixture `tests/fixtures/genetics-golden-v1.json` |
| `TC-02` 特殊骨架與跨品種統計 | `tests/unit/tc-02-genetics-statistics.test.ts` | 21/21 通過 | `seed_0001`～`seed_1000` |
| `TC-03` 時間步進與日夜切割 | `tests/unit/tc-03-time-engine-basic.test.ts` | 33/33 通過 | 誤差 `< 1e-9` |
| `TC-04` 健康救援狀態機 | `tests/unit/tc-04-recovery-state-machine.test.ts` | 27/27 通過 | 見 §6 既有測試邊界聲明 |
| `TC-05` 行為仲裁與冷卻 | `tests/unit/tc-05-behavior-arbitration.test.ts` | 35/35 通過 | |
| `TC-06` 傲嬌干預與記憶 | `tests/unit/tc-06-personality-quirks.test.ts` | 19/19 通過 | |
| `TC-07` 商品探索與跨日重置 | `tests/unit/tc-07-economy-shop-inventory.test.ts` | 21/21 通過 | |
| `TC-08` 365 天長時穩定性 | `tests/simulation/tc-08-365day-stability.test.ts` | 4/4 通過 | 本任務新增，見 §5.1 |
| `TC-09` 每日照護負擔 | `tests/simulation/tc-09-60day-care-burden.test.ts` | 6/6 通過 | 本任務新增；**依 PO 2026-12-02 勘誤基準**，見 §5.2 |
| `TC-10` 真實遺傳與一胎 3～5 隻 | `tests/unit/tc-10-real-genetics-litter.test.ts` | 23/23 通過 | |

## 5. Mood-Health 混合模式驗收（`TC-MH-01`～`TC-MH-12`）

| 驗收 | 測試檔 | 自測結果 |
| --- | --- | --- |
| `TC-MH-01`～`TC-MH-10`、`TC-MH-12` | `tests/unit/tc-mh-mood-health-hybrid.test.ts` | 26/26 通過 |
| `TC-MH-11` 存檔與讀檔持久化 | `tests/unit/tc-mh-11-save-persistence.test.ts`（另於 hybrid 檔交叉驗證） | 4/4 通過 |

### 5.1 `TC-08`（365 天長時穩定性）摘要

- 全程只經正式 `GameEngine`（`dispatchBatch`／`advanceTo`）；玩家行為種子 `tc-08-player-v1`、引擎種子 `tc-08-engine-v1`。
- 行為覆蓋（實測）：登入 622 次、長期未登入 12 次（共 44 日）、`CarePause` 開 25 次／關 25 次、免費乾糧 737 份、飲水 986 份、互動 802 次、簽到 182 次、逛商店／探索 123 次、購買並餵食 47 次、連戳 4～6 下 50 次（其後摸頭 50 次皆處於冷卻）、期間曾進入 `CRITICAL` 並由 10 下限保護。
- 每一步（1,519 步）斷言：狀態、`PetViewModel` 與事件內全部數值零 `NaN`／`Infinity`；積分 `>= 0`；`health ∈ [10, 100]`；`needs ∈ [0, 100]`；Boost 累計 `∈ [0, 2]`；低心情計時與背包數量 `>= 0`。
- 第 365 天：`serializeGameState` ➔ `deserializeAndMigrateGameState` 逐欄位一致（`fromVersion = 2`、重新序列化字串相同、全部數值欄位逐一相等），以還原狀態建立新引擎後狀態不變；同種子重跑最終存檔逐位元一致。

### 5.2 `TC-09`（60 日照護負擔，PO 2026-12-02 勘誤基準）逐段對帳摘要

全部以正式 `GameEngine.dispatchBatch`（同 Tick D-B02 第 3 層固定序 `FeedPet ➔ DrinkWater ➔ PlayWithPet ➔ PetCat`）執行照護，並以同一 `TimeEngine` `traceSegments` 重放逐段明細、斷言與 `GameEngine` 推進結果逐欄一致；數值容差 `< 1e-9`，時間點容差 `< 1e-9` 小時。

| 子情境 | 依據 | 實測對帳結果 |
| --- | --- | --- |
| A | `A-2` 勘誤 | Day 2～61 `08:00` 照護前 `74.4 / 74.4 / Mood >= 90 / 100`；照護後 `100 / 100 / Mood >= 99`；60 日全程 `Health = 100`、`NORMAL` |
| B-1 | PRD 原文 | Day 1 照護後 `100/100/100/100`；Day 2～60 照護前 `26.4 / 26.4 / 77.0 / 100.0 NORMAL`；每日 H/W `23:00 ~ 08:00` 跌破 40 共 `9.0h`、跌破 20 `0h`、Mood 跌破 40 `0h`；零扣血零回血 |
| B-2 | `B2-2` 勘誤 | Day 1 照護後 `100/100/73/10 RECOVERY_BOOST`；`08:00~10:00` Boost→30、`10:00~10:24`→31、`10:24~18:00`→40.5（當日 `+30.5`）；Day 3 `56.0`、Day 4 `71.5`、Day 5 `87.0`；Day 5 `16:00` 滿血轉 `NORMAL`；Day 6～61 維持 100 |
| B-3 | PRD 原文＋延長至 Day 60 | 照護後 Mood `97/86/75/64/53/42/31/20/12/12`；Day 6 `09:36` 再次跌破 40；Day 9 `09:36` `below40Hours = 72` → 至 Day 10 `08:00`（`22.4h`）扣 `1.12`（`98.88`）；Day 10 `08:00` `below20Hours = 48` 後切換 `-0.1/hr`（每日 `-2.4`）；Day 34 `20:48` 觸及 `40.0` 並維持至 Day 61，全程 `NORMAL` |
| C | `C-1` 勘誤 | 照護後 `91 / 96 / 70 / 10 RECOVERY_BOOST`（逐筆 Clamp）；Day 1 `15:45 ~ 20:00` 暫停 `4.25h`（先觸發者 Hunger；Hydration 自 `17:00` 低於 60）；夜間持續回血；Day 2 `18:00 ~ 20:00` 暫停 `2.0h`；`RecoveryState` 轉換 Day 1 `08:00`→Boost、`10:00`→Natural、**Day 3 `12:17:30`**→`NORMAL`（`H/W 82.8333`、`M 74.6354`） |

---

## 6. 既有測試邊界聲明

- `tests/unit/tc-04-recovery-state-machine.test.ts`（L486～L560）為 S2 純 `TimeEngine` 單元測試，**直接注入照護後 `Hydration = 88`** 驗證回血公式本身並斷言原 PRD Day 3 `12:40`；該測試未經 `GameEngine` 逐筆 Clamp 指令流，不代表情境 C 端對端結果。情境 C 之端對端驗收以本任務 `tests/simulation/tc-09-60day-care-burden.test.ts`（`C-1` 基準）為準。

---

## 7. 看板成果（`apps/local-sandbox` Tab 4）

- 新增「長時模擬趨勢曲線」區塊：一鍵執行 60 天 TC-09 情境 A／B-1／B-2／B-3／C 與 365 天固定種子隨機玩家模擬，前端以純原生 SVG 折線繪製 `Hunger`／`Hydration`／`Mood`／`Health` 四條曲線（零外部圖表套件、前端零規則計算）。
- API：`GET /api/longsim/scenarios`、`POST /api/longsim/run`；路由測試 `apps/local-sandbox/test/sandbox-longsim-api.test.ts`（11/11 通過，沿用 `support/in-process-http.ts`）。既有 Tab 1～4、`--once` 與 `smoke.test.ts` 保留且全數通過。

---

## 8. 未決事項與聲明

- 本報告全部結果為 **Developer 開發自測**，待外部 Code Review（ChatGPT）`APPROVED` 後，由獨立 QA 於同一最終 Head SHA 之獨立 `git worktree` 覆核；QA 不得僅引用本報告作為通過證據。
- `TC-09` 新勘誤基準於本任務入庫自動化測試後，SPEC-04 設計 §4 標註之 `UNVERIFIED` 狀態待獨立 QA `PASS` 後方可改為 `VERIFIED`（由 Manager／PO 另行處理文件狀態，本任務不修改 `docs/specs/**`）。

[↑ 回到頂部](#top)
