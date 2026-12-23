<a id="top"></a>

# SPEC-04 技術設計文件（Design Spec）：30 日人格記憶、`QuirkModifiers`、`BehaviorEngine`、`GameEngine` 總組裝、CLI 與長時模擬驗收

> **導覽與追溯：** [← 回到規格入口](../README.md#entry-spec-04) ｜ [所屬規格 SPEC-04](./SPEC.md) ｜ [Phase A 規格地圖](../PHASE-A-SPEC-MAP.md#spec-04) ｜ [Master PRD v2.1.31](../../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) ｜ [GitHub Issue #17](https://github.com/blissjoy/shinuan/issues/17) / [#18](https://github.com/blissjoy/shinuan/issues/18) / [#19](https://github.com/blissjoy/shinuan/issues/19)

> **狀態：APPROVED（PO 已於 2026-11-26 核准 §5 全部 4 項設計決策，並透過 `SHINUAN-DOC-19` / `#67`、`SHINUAN-DOC-20` / `#69`（§2.1～§2.3 Q1-A～Q14-A）、`SHINUAN-DOC-21` / `#72`、`SHINUAN-DOC-22` / `#74`（§3 `S4-02` Q1-A～Q5-A、C-1～C-3-A）與 `SHINUAN-DOC-24` / `#79`（§4 `TC-09` PO 勘誤基準 C-1／B2-2／A-2／B-3 延長至 Day 60）核准補錄全部細部邊界裁示；三張派工單均置頂強制 Claude Design 自我審核與遇疑即停條款）**
> **對應唯一正式規格：** `Master PRD v2.1.31`（§0、§3.2、§4.3、§5.1、§5.2、§8.A.1、§8.B.1～§8.B.3、§8.E.2 `TC-05`／`TC-06`／`TC-08`／`TC-09`）
> **設計產出路徑（Dropbox）：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-S4-01\SPEC-04-behavior-cli-simulation-design.md`
> **Repo 正式路徑：** `docs/specs/SPEC-04-behavior-cli-simulation/SPEC-04-behavior-cli-simulation-design.md`

---

## 1. 目標與三張小單切分邊界（`S4-01` / `S4-02` / `S4-03`）

| 小單 ID | 主題 | 核心實作範圍 | 自動化驗收 | PO 眼睛看得到的成果 |
| --- | --- | --- | --- | --- |
| **`SHINUAN-S4-01`** | 30 日人格記憶、`QuirkModifiers` 與 `BehaviorEngine` | `packages/game-core/src/engine/personality/**`、`packages/game-core/src/engine/behavior/**`（4 維度 30 日滾動公式、4 款 MVP 怪癖修飾器、6 級優先仲裁、10s POKE 滑窗、15s/60s 獨立冷卻、傲嬌 45% 撇頭、輸出唯讀 `PetViewModel`） | **`TC-05`**、**`TC-06`** ＋ 單元測試 | `apps/local-sandbox` Tab 4 互動區：連戳貓咪 4 下觸發背對生氣＋15 秒冷卻倒數條＋四維度人格面板 |
| **`SHINUAN-S4-02`** | `GameEngine` 總組裝與 `apps/local-cli` 互動指令列 | `packages/game-core/src/engine/game-engine.ts`（統一 `dispatch(command)` 串接 Time → Economy → Memory/Personality → RecoveryState → Behavior → ViewModel）＋ `apps/local-cli`（Windows 終端機互動養貓 CLI） | CLI 端對端整合測試（`tests/integration/`） | 終端機與網頁雙介面完整驅動同一套 `GameEngine` |
| **`SHINUAN-S4-03`** | 長時模擬驗收套件與 Phase A 結案報告 | `tests/simulation/tc-08-365day-stability.test.ts`、`tests/simulation/tc-09-60day-care-burden.test.ts`（情境 A / B-1 / B-2 / B-3 / C 逐段對帳）＋ Tab 4 趨勢曲線圖 ＋ Phase A 結案報告 | **`TC-08`**、**`TC-09`**（全子情境逐段對帳） | 看板一鍵跑出 60 天／365 天四大數值曲線圖 → **Phase A 正式封版！** |

---

## 2. `SHINUAN-S4-01`：人格記憶、`QuirkModifiers` 與 `BehaviorEngine` 規格鎖定

### 2.1 30 日滾動人格記憶（`personality-engine.ts`，對齊 PRD §3.2）

- **視窗切分（依注入 `timezoneOffsetMinutes` 之本地日期 `YYYY-MM-DD`）：**
  - `recent7Days`：含當日在內最近 7 個本地日曆日（`[today - 6d, today]`）。
  - `prior23Days`：第 8～30 個本地日曆日（`[today - 29d, today - 7d]`）。
  - 超過 30 日之舊 `dailyBuckets` 鍵值於寫入或跨日時自動滾動清理。
- **無有效歷史回歸規則（Q3-A 鎖定口徑）：** 若某維度於過去 30 日滾動視窗內對應之有效互動次數為 `0`，則 `memoryScore = breedBase[dim]`（使 `round(breedBase * 0.6 + breedBase * 0.4) = breedBase` 精確回歸品種天性基準）：
  - `affection`：30 日 `pets + wetFoods === 0`；
  - `curiosity`：30 日 `plays === 0`；
  - `laziness` 與 `tsundere`：30 日 `totalInteractions === 0`（即 `pets + plays + feeds === 0`）。
- **`DailyMemoryBucket` 欄位計數與有效互動條件（Q1-A、Q2-A 鎖定，維持 `@shinuan/contracts` 零修改）：**
  - **有效寫入條件（Q2-A）：** 僅成功執行且具正常獎勵之互動寫入 `dailyBuckets`；15s 負面冷卻期間之 `PetCat` / `PlayWithPet`（不給 Mood 與積分）及遭 Economy 拒絕之指令**不計入記憶**。
  - **欄位口徑（Q1-A）：** `wetFoods += 1`（`category === 'wet_food'`）；`premiumFoods += 1`（`category ∈ {'wet_food', 'treat'}`）；`totalInteractions = pets + plays + FeedPet 次數`（**不含** `DrinkWater`）；`feeds7d = Σ(totalInteractions − pets − plays)`。
  - **終身統計欄位更新規則（Q14-A）：** `memories.totalPets` 與 `memories.totalPlays` 依上述 Q2-A 有效互動條件累加；`memories.foodCategoryCounts[category]` 於每次成功執行之 `FeedPet` 與 `DrinkWater` 依商品類別累加（含 `water`）。
- **四維度精確公式（當 30 日有效次數 > 0，結果 Clamp `[0, 100]` 並四捨五入）：**
  1. **`affection`（親人）：**
     - `r7 = min(1, (pets7d / 21) * 0.6 + (wetFood7d / 7) * 0.4)`
     - `r23 = min(1, (pets23d / 69) * 0.6 + (wetFood23d / 23) * 0.4)`
     - `memoryScore = (r7 * 0.7 + r23 * 0.3) * 100`
     - `finalAffection = Math.round(breedBase.affection * 0.6 + memoryScore * 0.4)`
  2. **`curiosity`（好奇）：**
     - `r7 = min(1, plays7d / 14)`、`r23 = min(1, plays23d / 46)`
     - `memoryScore = (r7 * 0.7 + r23 * 0.3) * 100`
     - `finalCuriosity = Math.round(breedBase.curiosity * 0.6 + memoryScore * 0.4)`
  3. **`laziness`（慵懶，依 `interactions7d = pets7d + plays7d + feeds7d`）：**
     - `interactions7d <= 3` → `100`；`interactions7d >= 14` → `20`；介於 `3~14` → `100 - ((interactions7d - 3) / 11) * 80`
     - `finalLaziness = Math.round(breedBase.laziness * 0.6 + memoryScore * 0.4)`
  4. **`tsundere`（傲嬌）：**
     - `interactions7d < 3` → `90`；否則 `treatRatio = min(1, premiumFood7d / 7)`、`memoryScore = 60 - treatRatio * 50`（滿標降至 `10`）
     - `finalTsundere = Math.round(breedBase.tsundere * 0.6 + memoryScore * 0.4)`
- **重算時機：** 每次有效 `FeedPet`、`DrinkWater`、`PetCat`、`PlayWithPet` 後立即重算；每次 `advanceTo(now)` 偵測本地跨日時亦重算一次。

### 2.2 小怪癖修飾器（`quirk-modifiers.ts`，對齊 PRD §3.2、§8.B.2）

- **套用順序鐵律：** 同一行為命中多個 Quirk 時，**先套用全部 `additiveProbabilityModifier`，再套用全部 `multiplicativeWeightModifier`，最後嚴格 Clamp 於 `[0.05, 0.95]`**。絕不修改 `BasePersonality`、需求、健康或積分。
- **Phase A 4 款 MVP 白名單：**
  - `cursor_hunter`：`additive +0.30`（畫面點擊靠近基礎機率 `0.20 -> 0.50`）
  - `sun_bather`：`multiplicative * 1.3`（日間 `07:00~23:00` 待機選擇母雞蹲／貴妃躺權重）
  - `treat_lover`：`multiplicative * 1.25`（餵食零食／主食罐後待機親近動作權重）
  - `shy_observer`：`additive -0.15`（待機主動漫步靠近螢幕中央機率）
- **隱藏怪癖揭露（`discoveredQuirks`）與 Phase A 行為掛點（Q4-A 鎖定）：**
  - 本單實作純函式 `applyQuirkModifiers(baseProbability, quirks, target)`（先加後乘再 Clamp `[0.05, 0.95]`）並以 `TC-06` 覆蓋全部 4 款 MVP 數值計算。
  - Phase A `BehaviorEngine` 實際整合 **`sun_bather`**（日間 `07:00~23:00` 直接乘於臥息機率 `30% + laziness * 0.5%` 再 Clamp `[0.05, 0.95]`）；`cursor_hunter`、`shy_observer`、`treat_lover` 保留完整 API 掛點但不於 Phase A 仲裁中硬造未定義觸發源，待 Phase B/C 桌面端事件與動作集合到位後接入。
  - **揭露判定：** 當某持有之 Quirk **參與該次機率擲骰且擲骰結果命中受影響之行為**時，自動加入 `pet.discoveredQuirks`（不重複），供 UI 呈現驚喜解鎖感。

### 2.3 `BehaviorEngine` 6 級優先仲裁與冷卻狀態（`behavior-engine.ts`，對齊 PRD §8.B.1）

維護輕量執行期仲裁狀態 `BehaviorRuntimeState`（不進存檔，含 `activeDecision`、`activeStartedAt`、`activeEndsAt`、`activePriority`、`pendingFollowUp`〔供傲嬌 `sniff_and_turn_away` `2000ms` 後自動接 `eat` `2000ms`〕、`pokeTimestampsMs: number[]`、`negativeCooldownEndsAt`、`moderateReminderCooldownEndsAt`）：

| 優先級 | 類別 | 條件與同級仲裁 | 持續時間與冷卻 |
| :---: | --- | --- | --- |
| **100** | `CRITICAL_NEEDS` | `health < 30 \|\| hunger < 15 \|\| hydration < 15`；`iconIds` 合併全部達標（`hospital`/`water`/`fish`）；主動畫序 **`health < 30 > hydration < 15 > hunger < 15`**；可中斷任何低優先級（含 90 與 40 `eat`） | 持續至三者皆達標 |
| **90** | `NEGATIVE_REACTION` | `TriggerLanding`（`dropHeightRatio > 0.25`）或 `[now - 10000, now]` 內 `PokePet > 3` 次（第 4 次觸發）；同級序 **`LANDING > POKE`**；可暫時喚醒睡眠 | 動畫 `4,000 ms`；結束後進入 **`15,000 ms` 互動無效冷卻**（首次觸發時 `negativeCooldownEndsAt = triggeredAt + 4000 + 15000`，重播不重算；冷卻中再 Poke **不延長**；`PetCat`/`PlayWithPet` 仍播動畫但不給 Mood/積分；`FeedPet`/`DrinkWater` 照常生效） |
| **80** | `SLEEP_MODE` | 本地 `23:00 ~ 07:00` 且無進行中之高優先／Priority 40 互動；`sleep` + `curled_sleep` + `sleep_zzz` | 僅可被 Priority 100/90 或有效玩家互動（40）喚醒，互動畢回歸睡眠。入睡前先播 `drowsy`（`1200 ms`）；07:00 自然醒或被有效互動喚醒時先播 `waking`（`2300 ms`）過場，兩者期間 `isSleeping = false`（PRD §8.B.1-A） |
| **60** | `MODERATE_NEEDS` | `hunger < 40 \|\| hydration < 40 \|\| mood < 45` 且未在 `60,000 ms` 提醒冷卻內；`iconIds` 合併；主動畫序 **`hydration < 40 > hunger < 40 > mood < 45`** | 持續 `5,000 ms`，獨立共用冷卻 `60,000 ms`（自 `startedAt` 起算） |
| **40** | `PLAYER_INTERACTION` | 有效 `FeedPet`/`DrinkWater`/`PetCat`/`PlayWithPet`；同 Tick 佇列序 **`FeedPet > DrinkWater > PlayWithPet > PetCat`**；傲嬌 `tsundere >= 70` 餵 `free_basic_kibble` 時 45% 先播 `sniff_and_turn_away`（`2,000 ms` + `sweat`）再自動接 `eat` | `pet` `1,500 ms`、`eat` 與 `play` 各 `2,000 ms`，不可被待機或 `23:00` 跨夜中斷，可被 100/90 中斷（**動畫中斷絕不回滾已生效之數值與積分**） |
| **10** | `IDLE_AND_PATROL` | 無以上事件；依 `laziness`（`30% + laziness * 0.5%`）與 `QuirkModifiers` 選擇 `walk` / `cat_loaf` / `side_sleep`（需 `mood >= 80`）；另有 `belly_roll`、`run_chase`（接續 `play_pose`）輪替與 `cat_loaf` 期間之 `yawn` 附屬事件（觸發條件見 PRD §8.B.1-A，先決定是否臥息，未臥息再按權重抽樣，權重見 PRD §8.B.1-A「待機抽樣規則」） | `walk` / `cat_loaf` / `side_sleep` 為 `4,000 ~ 8,000 ms`；新增動作時長見 PRD §8.B.1-A；隨時可被高優先級中斷 |

- **仲裁邊界與冷卻細則（Q5-A、Q6-A、Q7-A、Q10-A～Q13-A 鎖定）：**
  1. **Priority 60 提醒 vs. Priority 40 互動競態（Q5-A）：** 進行中之 Priority 40 **僅可被 Priority 100 或 90 中斷**（不被 Priority 60 中斷）；新到之有效 Priority 40 指令**可搶佔進行中之 Priority 60 提醒**（玩家主動照護優先於提醒）；被延後之提醒不消耗 60s 冷卻，待 Priority 40 結束後重新評估。
  2. **POKE 滑窗與冷卻期重觸發（Q6-A、Q13-A）：** 觸發 Priority 90 時立即清空 `pokeTimestampsMs`；4s 負面動畫與後續 15s 冷卻期間之 `PokePet` **不記錄、不重觸發**；冷卻期間或 4s 負面動畫進行中若發生 `TriggerLanding`（`dropHeightRatio > 0.25`），均自當下重播 4s 動畫（更新 `activeEndsAt = now + 4000`），但 **`negativeCooldownEndsAt` 時間戳本身不延長／不重設**。
  3. **Priority 90 負面冷卻與實質無獎勵區間（Q10-A 鎖定）：** `isInNegativeCooldown(ts)` 精確定義為 **`(activePriority === 90 && ts < activeEndsAt) || (ts < negativeCooldownEndsAt)`**。若冷卻末期發生 `TriggerLanding` 導致重播之 4s 動畫超出原 `negativeCooldownEndsAt`，**`negativeCooldownEndsAt` 時間戳維持原值不延長**，但在該 4s 動畫結束前（即 `ts < max(activeEndsAt, negativeCooldownEndsAt)`）仍回傳 `true`、封鎖 `PetCat` / `PlayWithPet` 的 Mood 與積分獎勵（杜絕生氣動畫播放中刷分；此邊界情境列為 `S4-01` 必測單元測試）。
  4. **Priority 40 遭高優先級或同級擋下之處置（Q11-A）：** 新到有效 Priority 40 撞上進行中之 Priority 100 / 90 / 另一個進行中 40 時，已生效之數值絕不回滾，該次互動動畫**直接丟棄（不排隊）**，進行中之動畫不受影響。PRD v2.1.34 新增兩項例外：(a) **雙擊頭部**：摸頭後 `800 ms` 內的第 2 下摸頭撞上進行中之 `pet`（Priority 40）時，以 `belly_roll`（`[4000, 7000]` 均勻整數毫秒）**取代**進行中之 `pet`，數值依一次有效 `PetCat` 結算；(b) **`waking` 過場期間**（Priority `80 → 40`，`2300 ms`）到達之有效互動指令**排隊**至 `waking` 播完立即執行，不丟棄（`PokePet` 仍不能叫醒）。
  5. **Priority 100 與 90 交疊之冷卻記帳（Q12-A）：** 採「刺激事件照常記帳、仲裁決定顯示動畫」：Priority 100 進行中若發生第 4 次 Poke 或 `TriggerLanding`，仍觸發 90 記帳（清空滑窗、冷卻固定為 `觸發時刻 + 4000 + 15000`），畫面仍由 100 壓過顯示；進行中之 90 被 100 中斷時，`negativeCooldownEndsAt` 維持原值不重算。
  6. **Priority 10 待機細部抽樣（Q7-A）：** 命中臥息機率時，若 `mood >= 80` 則 `cat_loaf` 與 `side_sleep` **各 50%**，否則固定 `cat_loaf`；臥息（`cat_loaf`／`side_sleep`）持續時間以注入 `RandomGenerator` 抽 `[4000, 8000]` 均勻整數毫秒。未命中時依 PRD v2.1.34 §8.B.1-A「待機抽樣規則」按權重抽：`walk` `1`、跳上其他跳台 `2`（無可跳目標時 `0`；跳躍屬移動演出，L1 只決定「跳」）、`run_chase` `1 × (0.5 + curiosity/100)`、`belly_roll` `1 × (0.5 + affection/100)`；`walk` 持續時間沿用 `[4000, 8000]`，`run_chase` 為 `[3000, 6000]`（結束接 `play_pose` `2000`），`belly_roll` 為 `[4000, 7000]`，皆為均勻整數毫秒。

- **單一確定性呈現輸出對應表（Q8-A、Q9-A 鎖定，全數落於 `packages/contracts/src/behavior.ts` 白名單，供 `TC-05` 確定性斷言）：**

| 類別 | `animationId` | `durationMs` | `tailState` | `iconIds` | `soundId` | `interruptible` | `cooldownMs` |
| --- | --- | :---: | --- | --- | --- | :---: | ---: |
| **100** (`CRITICAL_NEEDS`) | `crouch_alert` | `0`（條件持續型） | `tucked_drooped` | 合併 `hospital`/`water`/`fish`（依 `health → hydration → hunger` 序） | `alert_meow` | `false` | `0` |
| **90** (`NEGATIVE_REACTION`) | `turn_back_angry` | `4000` | `fast_whip` | `['angry']` | `hiss` | `false` | `15000` |
| **80** (`SLEEP_MODE`) | `sleep` | `0`（條件持續型） | `curled_sleep` | `['sleep_zzz']` | `null` | `true` | `0` |
| **60** (`MODERATE_NEEDS`) | `sit` | `5000` | `slow_sway` | 合併 `water`/`fish`/`ball`（依 `hydration → hunger → mood` 序） | `meow_happy` | `true` | `60000` |
| **40** Feed / Drink | `eat` | `2000` | `question_mark_tremble` | `[]` | `eat_crunch` / `drink_lap` | `false` | `0` |
| **40** Feed 傲嬌前段 | `sniff_and_turn_away` | `2000` | `neutral` | `['sweat']` | `null` | `false` | `0` |
| **40** `PetCat` | `pet` | `1500` | `question_mark` | `['heart']` | `purr` | `false` | `0` |
| **40** `PlayWithPet` | `play` | `2000` | `question_mark` | `['ball']` | `play_chirp` | `false` | `0` |
| **10** (`IDLE_AND_PATROL`) | `walk` / `cat_loaf` / `side_sleep` | `[4000, 8000]` 均勻整數 | `question_mark`（`walk`）/ `neutral`（臥息） | `[]` | `null` | `true` | `0` |
| **10** 待機 | `belly_roll` | `[4000, 7000]` 均勻整數 | `question_mark` | `['heart']` | `purr` | `true` | `0` |
| **40** 雙擊頭部 | `belly_roll` | `[4000, 7000]` 均勻整數 | `question_mark` | `['heart']` | `purr` | `false` | `0` |
| **10** | `run_chase` | `[3000, 6000]` 均勻整數 | `question_mark` | `[]` | `null` | `true` | `0` |
| **10** | `play_pose` | `2000` | `question_mark` | `[]` | `null` | `true` | `0` |
| **80** 入睡前過場 | `drowsy` | `1200` | `curled_sleep` | `[]` | `null` | `true` | `0` |
| **10** `cat_loaf` 附屬 | `yawn` | `1500` | `neutral` | `[]` | `null` | `true` | `0` |
| **80 → 40** 入睡結束過場 | `waking` | `2300` | `neutral` | `[]` | `null` | `false` | `0` |

> 新增動作註（v2.1.34）：`belly_roll`、`run_chase`、`play_pose`、`drowsy`、`yawn`、`waking` 之 `durationMs` 為 `4000~7000`、`3000~6000`、`2000`、`1200`、`1500`、`2300`（來源見 PRD §8.B.1-A）；其表現欄位已列入上表。`belly_roll` 另有「雙擊頭部」版本（Priority 40，摸頭後 800 ms 內再摸頭，第 2 下視為一次有效 `PetCat`，`durationMs` 為 `[4000, 7000]` 均勻整數）。`yawn` 之 `8000 ms` 計時只在 `cat_loaf` 期間累加，跨次 `cat_loaf` 接續累計（不於每次進入時重新起算）；`waking` 期間到達之有效互動指令排隊至播完執行；`drowsy`、`waking` 期間 `isSleeping = false`。`jump_prep`／`jump_air`／`land_squash` 為移動演出（L2／L3），不是 `animationId`，不列入本表。
>
> 註：Priority 100 / 80 屬條件持續型行為（Q9-A），`durationMs` 一律輸出 `0`（仲裁器內部依條件重評結束）；Priority 40 `interruptible = false` 代表不可被待機、跨夜睡眠或提醒中斷，僅可被 Priority 100 / 90 中斷（由仲裁器強制處理）。

### 2.4 唯讀 `PetViewModel` 投影（對齊 PRD §5.2）

- 純函式 `projectPetViewModel(pet, decision, updatedAt): PetViewModel`：
  - **嚴格剔除** `decision.interruptible` 與 `decision.cooldownMs`（禁止出現在 `PetViewModel.behavior`）。
  - `display.isSleeping = (decision.animationId === 'sleep')`、`display.isHealthCritical = (pet.health < 40)`、`display.recoveryState = pet.recoveryState`、`display.isCarePaused = pet.isCarePaused`。

---

## 3. `SHINUAN-S4-02`：`GameEngine` 總組裝與 `apps/local-cli`

1. **`GameEngine` 統一管線（`packages/game-core/src/engine/game-engine.ts`）：**
   - 依賴注入：`{ clock: Clock, rng: RandomGenerator, config: ValidatedGameConfig }`（統一採用 `@shinuan/contracts` 之 `ValidatedGameConfig`，不另設 `LoadedGameConfig` 別名；不直接依賴 `GameRepository` 磁碟 I/O，存檔由上層 App 呼叫 `storage-json` 持久化）。
   - **新領養寵物初始數值與 `adoptNewPet` 確定性規則（`S4-02` C-1、C-2 鎖定）：**
     - **初始數值（C-1）：** 新領養寵物初始 `hunger = hydration = mood = 100`、`health = 100`、帳號初始 `coins = 200`（`ECONOMY_CONSTANTS.INITIAL_COINS`），其餘欄位依 PRD §8.A.1 預設。
     - **名額與確定性 UUID `pet.id`（C-2）：** 純品種與一胎選領 `adoptNewPet` 一律套用帳號免費名額規則（PRD §8.A.5、§8.D，預設 1 隻）；純品種 `pet.id` 依 `Master PRD §8.A.1` 規定為標準 UUID，由 `seed`／注入之 `RandomGenerator` 確定性產生（格式 `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`，零主機亂數），一胎模式沿用 `kittenId`。
   - `dispatch(command: GameCommand)` 固定順序：
     1. 僅當「寵物目前處於暫停中（`pet.isCarePaused === true`）且指令為 `ToggleCarePause(false)`（真正解除暫停）」時跳過補算；若寵物本來就未暫停，`ToggleCarePause(false)` 屬冪等 no-op，照常先執行 `TimeEngine.advancePetStateTo(pet, command.timestamp, tz)`（**`S4-02` Q3-A**）。**待整次 `advancePetStateTo` 完整結束後（`D-B01` 鎖定），只要產出事件陣列含至少 1 筆 `DayRolledOverEvent`（不論跨 1 日或多日產生多筆事件），先以最新本地日執行 `syncDailyLimitsForDate`，再以最終 `PetState` 重算 30 日人格並至多呼叫一次 `EconomyEngine.evaluateDailyHighHealthReward`（嚴禁對每筆 `DayRolledOverEvent` 逐筆重複發放 `+25`）**；
     2. 查詢 `BehaviorEngine.isInNegativeCooldown(command.timestamp)` 傳給 `EconomyEngine`；
     3. 執行對應指令（Economy / CarePause / Poke / Landing），若屬有效照護互動則更新 `pet.memories`（含 `dailyBuckets`、`totalPets`/`totalPlays`、`foodCategoryCounts`）並重算 `basePersonality`；
     4. 若改變需求或健康，立即執行 `evaluateRecoveryState(pet, command.timestamp)`（P1-4）；
     5. 執行 `BehaviorEngine.evaluate(...)` 產生 `BehaviorDecision` 並原樣透傳 `BehaviorDecidedEvent`（僅於行為切換時產出，每 Tick **至多 1 筆**；若本 Tick 屬跨呼叫時鐘回撥則略過 `evaluate`，見 **`S4-02` Q1-A、Q2-A、C-3-A**）；
     6. 產出唯讀 `PetViewModel` 與完整不可變 `GameEvent[]`。
   - `dispatchBatch(commands: readonly GameCommand[])` 完整確定性契約（`D-B02` 鎖定，含 **`S4-02` Q1-A～Q3-A、Q5-A**）：
     1. **時間戳穩定升冪排序與分組：** 允許批次包含相同或不同 `timestamp`；進入執行前先對 `commands` 依 `command.timestamp` 執行**穩定升冪排序**（防止較晚指令先跑導致較早指令誤觸 `TimeEngine` 時鐘回撥），再將相同 `timestamp` 之指令歸併為連續的 Tick 群組（`tickGroup`）逐組處理（空陣列直接回傳當前狀態與空事件陣列）。
     2. **同 Tick 群組內 4 層固定優先序（同層保留原輸入穩定序）：**
        - **優先層 1（控制狀態）：** `ToggleCarePause`（確保同 Tick 開／關暫停先於數值與互動指令生效）；
        - **優先層 2（負面防禦事件）：** `TriggerLanding` > `PokePet`（對齊 PRD §8.B.1 Priority 90 `LANDING > POKE`）；
        - **優先層 3（PRD 明定四大照護互動）：** `FeedPet` > `DrinkWater` > `PlayWithPet` > `PetCat`（嚴格對齊 PRD §8.B.1 Priority 40 同 Tick 序）；
        - **優先層 4（商店與簽到經濟指令）：** `ClaimDailyCheckIn`、`OpenShop`、`InspectProduct`、`BuyItem`（同層多筆依原輸入陣列順序穩定執行）。
     3. **數值結算、冷卻預判與行為仲裁時機（單 Tick 單次仲裁）：**
        - 每個 `tickGroup` 開始時先對該群組統一推進時間一次（依 **Q3-A**，僅當寵物目前暫停中且遇 `ToggleCarePause(false)` 真正解除暫停時跳過補算，其餘情況皆先執行 `advancePetStateTo(tickTs)` 與 `D-B01` 單次跨日結算；同 Tick 後續指令 Δt = 0 不重複補算）。
        - **跨呼叫時鐘回撥處理（Q2-A、C-3-A）：** 凡 `tickTs < max(lastSimulatedAt, lastEvaluatedAt)`（包含暫停中 `lastSimulatedAt` 凍結、但 `tickTs` 早於上次仲裁時間 `lastEvaluatedAt` 之情境，**C-3-A**）一律視為回撥 Tick：該 Tick 由 `TimeEngine`／`EconomyEngine`（或 `GameEngine` 於暫停中補發）產出 `ClockRollbackDetected`／`CommandRejected(CLOCK_OR_DATE_ROLLBACK)`、**狀態完全不變**，並**略過該 Tick 之 `BehaviorEngine.evaluate()`**（不發 `BehaviorDecidedEvent`），`PetViewModel` 維持上一次決策，且回撥 Tick 之 `PokePet`／`TriggerLanding` 不記帳。
        - **同 Tick 負面冷卻預判（Q5-A）：** 優先層 2（`TriggerLanding` / `PokePet`）執行完後，`GameEngine` 以「丟棄型試算」（對 `BehaviorRuntimeState` 副本＋不消耗正式 RNG 之替身亂數，僅帶入本 Tick 之負面刺激）預判是否觸發負面冷卻，並將結果作為同 Tick 優先層 3、4 指令之 `inNegativeCooldown`；正式 `BehaviorEngine.evaluate()` 仍每 Tick 只呼叫一次，不影響正式 RNG 序列。
        - 接著依 4 層順序逐筆完成所有指令之數值結算、記憶更新與 P1-4 `evaluateRecoveryState`（依執行順序累積所有業務事實事件如 `CommandExecuted`/`CommandRejected`/`ItemConsumed`/`CoinsChanged`/`NeedsUpdated`/`RecoveryStateChanged` 等，不在中間指令插入臨時動畫事件）；**待該 `tickGroup` 全部數值結算完成後，僅呼叫一次 `BehaviorEngine.evaluate(...)` 並原樣透傳至多 1 筆該 Tick 之最終 `BehaviorDecidedEvent`（行為確實切換時恰 1 筆、延續中 0 筆，Q1-A）與 `PetViewModel`**（若批次橫跨 `K` 個不同 `timestamp` 群組，則每個非回撥 `tickGroup` 結束各產出至多 1 筆 `BehaviorDecidedEvent`，總計至多 `K` 筆，最終回傳最後一個群組之 `PetViewModel`）。
     4. **強制整合測試覆蓋（`tests/integration/game-engine-cli.test.ts`）：** 必測 ① 一次跨越 2～3 個本地午夜之離線補算最多發 `+25` 一次且不補發舊日（`D-B01`）；② 混合亂序 `timestamp` 自動升冪不誤觸回撥，以及跨呼叫時鐘回撥（含暫停中早於上次仲裁時間）略過仲裁不拋例外且狀態不變（`Q2-A`、`C-3-A`）；③ 同 Tick 多筆指令（含 `PetCat`/`FeedPet`/`DrinkWater`/`PlayWithPet` 與重複命令）嚴格按 4 層序結算、行為切換時恰產出 1 筆 `BehaviorDecidedEvent` 且延續中不重複發送（`Q1-A`）；④ `ToggleCarePause`（含未暫停時 `false` no-op，`Q3-A`）與照護指令同 Tick 批次行為；⑤ 同 Tick `[PokePet×4, PetCat]`（或 `TriggerLanding` + `PetCat`）透過冷卻預判封鎖同 Tick 照護獎勵與記憶（`Q5-A`）。
2. **`apps/local-cli`（Windows 終端機互動養貓 CLI）：**
   - 透過 `@shinuan/game-core`、`@shinuan/config-loader`、`@shinuan/storage-json` 提供互動 REPL 指令：`adopt`、`status`、`feed <itemId>`、`water`、`pet`、`play`、`poke`、`advance <hours>`、`pause on|off`、`shop`、`inspect <itemId> <sec>`、`buy <itemId>`、`save`、`quit`，另支援非互動 `--script` 模式便於自動化端對端整合測試。
3. **`apps/local-sandbox` 統一接軌 `GameEngine` 邊界（`S4-02` Q4-A 鎖定）：**
   - 凡屬 11 種正式 `GameCommand`（餵食、喝水、摸頭、玩耍、戳、掉落、暫停、簽到、開店、探索、購買）與時間推進一律改走 `GameEngine`；
   - 非 `GameCommand` 之測試／除錯工具（如 Tab 2 需求補滿 `/api/care/fill`、3 日救援演練、`traceSegments` 軌跡、虛擬時鐘回撥示範、Tab 4 需求情境預設、Tab 1 遺傳模擬）保留直接呼叫 `game-core` 純函式並於程式註解明確標示；
   - 既有測試之數值斷言不得放寬；若因改走 `GameEngine` 而新增事件（如 `BehaviorDecided`）須調整事件清單斷言時，須於 `delivery-summary.md` 逐項列明。

---

<a id="s4-03"></a>
## 4. `SHINUAN-S4-03`：長時模擬驗收套件與 Phase A 結案

1. **`tests/simulation/tc-08-365day-stability.test.ts`（`TC-08`）：**
   - 固定種子驅動連續 365 天隨機玩家行為（涵蓋正常登入、數日失蹤、`CarePause` 開關、只用免費糧水、偶爾逛商店購買、連戳生氣），每步斷言零 `NaN`/`Infinity`、積分 `>= 0`、`health ∈ [10, 100]`、`needs ∈ [0, 100]`，並驗證第 365 天存檔 JSON 往返還原逐欄位一致。
2. **`tests/simulation/tc-09-60day-care-burden.test.ts`（`TC-09` 全 5 子情境逐段對帳；含 2026-12-02 PO 核准勘誤基準，零修改 `packages/game-core` 並維持 `Master PRD v2.1.31` 原檔不動）：**
   - **情境 A（PO `A-2` 雙點皆驗勘誤）：** 每日早晚 2 糧 + 2 水 + 2 互動，60 日維持 `Health = 100`；驗證每日 `08:00` **照護前**穩態精確為 `Hunger = 74.4`、`Hydration = 74.4`、`Mood >= 90`（`20:00` 補滿後過夜 12h 必衰退 `25.6`，勘誤原 PRD §8.E.2 手算 `>= 80 / >= 85`），且 `08:00` **照護後**為 `Hunger = 100`、`Hydration = 100`、`Mood >= 99`。
   - **子情境 B-1：** 每日 1 次 3 糧 + 4 水 + 3 互動，Day 2～60 照護前精確 `26.4 / 26.4 / 77.0 / 100.0`（零扣血、`NORMAL`）。
   - **子情境 B-2（PO `B2-2` 勘誤）：** `Health=10 CRITICAL` 起手，Day 1 `08:00` 照護後 `Hunger/Hydration` 達 `100/100 >= 50`，依 PRD §8.C.1 P1-4 立即轉為 **`RECOVERY_BOOST`**（勘誤原 PRD 該行括號舊標註 `CRITICAL`）；Day 2 `40.5` → Day 3 `56.0` → Day 4 `71.5` → Day 5 `87.0` → Day 5 `16:00` 精確滿血 `100.0` 重置 `NORMAL`，Day 6～60 維持 `100.0`。
   - **子情境 B-3（PO 核准延長至 Day 60 驗證 40 地板）：** 連續 10 日只餵 3 糧 + 3 水不互動，驗證 Day 6 `09:36` 跌破 40 → Day 9 `09:36 ~ Day 10 08:00`（`22.4h`）啟動 `-0.05/hr` 扣 `1.12`（`Health = 98.88`）→ Day 10 `08:00` 切換 `-0.1/hr`；並沿用同一照護模式延長至 **Day 60**，驗證 **Day 34 `20:48`** 精確觸及 `Health = 40.0` 安全地板且 Day 35～61 恆為 `40.0`、`RecoveryState = NORMAL`。
   - **情境 C（PO `C-1` 勘誤，維持引擎逐筆 Clamp `[0, 100]`）：** 3 日未登入救援起手（`0/0/0/10 CRITICAL`），Day 1 `08:00` 同 Tick `dispatchBatch` 依 D-B02 第 3 層固定序先執行全部 `FeedPet`（3 乾糧＋2 零食 `shop_freeze_dried`）再執行 3 份 `DrinkWater` 與 10 次互動；因起手 `Hydration = 0` 時乾糧／零食扣水受逐筆 Clamp 截斷於 `0`，照護後精確為 **`Hunger 91 / Hydration 96 / Mood 70 / Health 10 / RECOVERY_BOOST`**（勘誤原 PRD §8.E.2 漏計中間 Clamp 之手算 `88`）。後續每日早晚 2 糧 + 2 水 + 2 互動，含夜間持續回血與兩段暫停（Day 1 `15:45 ~ 20:00` 暫停 **`4.25h`**、先觸發者為 `Hunger`；Day 2 `18:00 ~ 20:00` 暫停 **`2.0h`**）→ **Day 3 `12:17:30`** 精確達 `Health = 100.0` 重置 `NORMAL`（`H 82.8333 / W 82.8333 / M 74.6354`）。
   - **TC-09 新勘誤基準之實測狀態與既有測試邊界聲明（防止舊測試誤判）：**
     - **當前主 Repo 驗證狀態：`VERIFIED`（2026-12-02，`SHINUAN-S4-03` / PR `#81` 已合併至 `master` @ `9a1420a37b28d99bfce4f99d9d77d5f14be2c13d`）。** `tests/simulation/tc-09-60day-care-burden.test.ts` 已以正式 `GameEngine.dispatchBatch` 指令流程搭配 `TimeEngine traceSegments` 逐段驗證上述 `A-2`、`B-1`、`B2-2`、`B-3`（延長至 Day 60 觸及 `40.0` 安全地板）與 `C-1`（`Hydration = 96`、`4.25h` 暫停、Day 3 `12:17:30` 滿血）全數對帳通過（容差 `< 1e-9`），並完成 ChatGPT 外部 Code Review `APPROVED`（PR `#81` `#issuecomment-7335979847`）與 GitHub Copilot Free 獨立 `git worktree` QA `PASS`（PR `#81` `#issuecomment-7337414589`，62 檔 / 1,237 項測試全綠）；詳見 [Phase A 結案報告](../../acceptance/PHASE-A-CLOSEOUT-REPORT.md)。
     - **既有單元測試邊界：** 主 Repo 既有之 `tests/unit/tc-04-recovery-state-machine.test.ts`（L486～L560）為目前 `tests/` 中唯一驗證原 PRD Day 3 `12:40` 參考表之 S2 純 `TimeEngine` 單元測試，採用**直接注入照護後 `Hydration = 88` 狀態**（L495）以驗證 `TimeEngine` 回血公式本身（L555 斷言 `at(3, 12, 40)`）；**該測試未經過 `GameEngine` 逐筆 Clamp 指令流，其通過絕不代表 `C-1` 新勘誤基準已獲驗證**。
3. **Phase A 結案報告與看板曲線：**
   - `apps/local-sandbox` Tab 4 加入「一鍵執行 60 天／365 天模擬」並以純原生 SVG 繪製四大數值（`Hunger` / `Hydration` / `Mood` / `Health`）趨勢曲線圖；
   - 產出 `docs/acceptance/PHASE-A-CLOSEOUT-REPORT.md` 彙整 `TC-01 ~ TC-10` 與 `TC-MH-01 ~ TC-MH-12` 實測證據。

---

## 5. 待 PO 核准的 4 項關鍵設計決策

1. **決策 1（`BehaviorRuntimeState` 不進存檔，重啟採安全初始態）：** 對應 PRD §5.1「存檔不儲存動畫影格」，10 秒 POKE 滑窗、15 秒負面冷卻與 60 秒提醒冷卻僅存活於 `GameEngine` 執行期記憶體，重啟 App 時自動歸零並依當下生理狀態與時段重新仲裁。
2. **決策 2（傲嬌撇頭 `sniff_and_turn_away` 數值結算時機）：** 遵守 PRD §8.B.1「數值與動畫解耦」原則，當 `tsundere >= 70` 餵免費乾糧觸發 45% 先撇頭（`2,000 ms`）再接 `eat`（`2,000 ms`）時，飽食度數值已於 `FeedPet` 指令當下生效，後續動畫若被緊急求救中斷絕不回滾數值。
3. **決策 3（`GameEngine` 不直接持有磁碟 `GameRepository`）：** 維持 `packages/game-core` 100% 純淨與同步可測性（`dispatch()` 為純同步方法），由外層 `apps/local-cli`、`apps/local-sandbox` 與未來 Phase B 手機端 App 呼叫 `@shinuan/storage-json`（或 SQLite）負責 `load()` / `save()`。
4. **決策 4（`S4-01`～`S4-03` 全部強制比照加入 Claude Design 自我審核與遇疑即停條款）：** 特別要求 `S4-03` 跑 `TC-09` 逐段對帳時，若與 PRD 參考時間表發現任何偏差（哪怕小數第 6 位），必須立即停工提交 PO 查核，嚴禁調鬆斷言或覆寫預期值。
