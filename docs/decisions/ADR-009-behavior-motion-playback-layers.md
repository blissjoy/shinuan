# ADR-009：行為決策／移動物理／播放三層邊界

- **狀態：** `ACCEPTED`（PO 已於 2026-12-25 核准，範圍包含第 2 節全部決策，D-263-102、D-263-103；實作 Issue `#323`、`#324`、`#325`、`#338` 與母 Issue `#263` 均已結案）
- **提案日期：** 2026-12-23（R2 改寫：依 D-263-01～18 及 Gemini 內審 R1 修正）
- **任務：** `SHINUAN-ART-263`（母 Issue `#263`；本文件立案 Issue `#322`，ART-06-D）
- **基準：** `master` `3fd4a4a`（PR #327 實際 Base 為 `origin/master` `4d920bf`，已含 `3fd4a4a`）
- **關聯規格：** Master PRD v2.1.33 §0、§5.1、§5.2、§8.B.1、§8.B.3；[ADR-002](./ADR-002-mobile-native-bridge-architecture.md)；[ADR-008](./ADR-008-android-native-background-compositor.md)；`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`；型別契約與映射表見 [`docs/architecture/BEHAVIOR-LAYER-CONTRACT.md`](../architecture/BEHAVIOR-LAYER-CONTRACT.md)
- **PO 裁定依據：** `SHINUAN-ART-263` `po-decisions.md` D-263-01～18、D-263-102、D-263-103
- **實驗依據：** `#263` S21 橋接延遲實驗（spike，不合併；報告 `spike/spike-report.md`）
- **性質：** 架構決策紀錄。第 2 節為已核准的決策；第 1 節與第 3 節以後保留 2026-12-23 撰寫當時的敘述與基準，其後的實作細節以契約文件為準。原列未決項的處理狀態見契約文件 §10。

---

## 1. 背景與問題

現況（依 `#263` Preflight 盤點，基準 `3fd4a4a`）：

1. Game Core `behavior-engine.ts` 是 PRD §8.B.1 行為仲裁的規格實作，但 **App 與懸浮窗均未呼叫它**。
2. Kotlin `DesktopBehaviorEngine`（`apps/android-vertical-slice/android/app/src/main/java/com/shinuan/vslice/overlay/DesktopBehaviorEngine.kt`）把決策、物理、輸入反應與寫 Rive 屬性混在同一個 class，構成第二套行為規則（睡眠、閒置機率、互動時長與 Game Core 不同）。
3. App 端 `home-actions.ts`、Web 端 `poke-hiss.ts` 另有兩份連戳哈氣與互動計時。
4. 移動物理（重力、跳平台、落地、拖曳、走動）只有 Kotlin 一份；App 日後背景要有可拆卸跳台，貓也要能跳上去（D-263-02）。
5. 無任何 Kotlin 與 TS 的對照測試。
6. App 目前摸貓、餵食只播動畫，不會改變需求值也不計積分（D-263-09 要求接入）。

PO 已裁定：規則只能有一份來源（D-263-01）；採三層分離（D-263-03）；懸浮窗決策經橋接詢問 App 內的 Game Core（D-263-13）。

## 2. 決策

### 2.1 三層職責

| 層 | 負責 | 落點 | 不得做 |
| --- | --- | --- | --- |
| L1 行為決策 | PRD §8.B.1 優先級仲裁、冷卻、戳計數、睡眠時段、閒置機率、互動時長、哈氣；輸出 `BehaviorDecision` | `packages/game-core`（既有 `engine/behavior/`）；**只在 App 的 JS 執行**，懸浮窗經橋接取得結果 | 不得知道座標、平台、重力、Rive 屬性名、`Date.now()`、`Math.random()`；不得因物理細節新增分支 |
| L2 移動物理 | 位置積分、重力、走路、跳平台（拋物線）、單向著陸、拖曳與放開、落地事件；輸入為「畫面範圍＋平台清單＋tick dt＋注入 rng」 | 純 TS 套件 `@shinuan/motion-physics`（`packages/motion-physics`），**不入 Game Core**；Kotlin 為其移植，懸浮窗在本地逐幀執行 | 不得讀取需求／人格／冷卻；不得決定是否哈氣或睡覺；不得 import 任何平台 API、Rive、React；不得讀系統時間 |
| L3 播放 | 把決策與物理輸出寫成 Rive `CatMainVM` 12 屬性或 Kotlin `BehaviorOutput`；本地生命動畫（眨眼、張望）；觸控座標→region；橋接客戶端（懸浮窗） | `packages/cat-rive-bridge`（TS）、Kotlin 播放端（`BehaviorOutput` 實作、`OverlayRiveView`） | 不得重算需求衰退、冷卻、戳計數、睡眠時段（呼應 `state-machine.ts` 檔頭「嚴禁重算…」） |

另需一個薄的 **編排（orchestration）**，負責把 L1 輸出轉成 L2 的意圖、把 L2 事件轉成 L1 的刺激、並把兩者合併給 L3。依 D-263-15（O-8 已裁定）與審查 B2，編排切成兩部分（D-263-103 核准）：(a) **純映射函式**（`BehaviorDecision→MotionIntent`、`MotionEvent→TriggerLandingCommand`、`TouchRegion→BehaviorStimulus`、`drag`／`drop` 顯示覆寫表）置於 `@shinuan/motion-physics` 子路徑，只依賴 `@shinuan/contracts` 型別，**不得 import `@shinuan/game-core`**，無自有規則；(b) **執行迴圈**（實際呼叫 `evaluateBehavior` 與 `stepMotion`、持有 runtime state）留在 App／橋接宿主層，該層可同時依賴 game-core 與 motion-physics。詳見契約 §2。懸浮窗的 L1→L2 意圖映射由 App 端編排完成並隨橋接回覆送回（`motionIntent`），Kotlin 不自行解讀規則。

### 2.2 資料流（單向）

App：

```
觸控/拖曳(L3) --region--> 編排 --BehaviorStimulus--> L1 evaluateBehavior --BehaviorDecision--> 編排
編排 --MotionIntent--> L2 step(dtMs) --MotionFrame+MotionEvent--> 編排
MotionEvent(Landed) --TriggerLanding(dropHeightRatio)--> L1（下一次 evaluate）
編排 --PlaybackFrame--> L3 寫 Rive
```

懸浮窗（D-263-13）：

```
觸控(Kotlin L3) --本地立即反應--> 播放
觸控/tick/落地 --BehaviorRequest(seq)--> OverlayModule 事件通道 --> App JS：編排＋L1 --BehaviorReply(seq)--> Kotlin
逾時(約 150ms)：本地簡單反應頂替；回覆到達：切換為 L1 決定
L2 物理：Kotlin 本地逐幀計算（不經橋接）
```

L1 與 L2 互不引用；只透過編排交換資料。

### 2.3 時間與隨機

- 跨層時間統一為**整數毫秒**（與 Game Core `now: number` 毫秒一致）；L2 的 `dtMs` 為整數毫秒，上限夾值 50 ms（承襲 Kotlin `MAX_DT = 0.05`，`DesktopBehaviorEngine.kt:29`；數值沿用）。
- 隨機一律注入 `RandomGenerator`（`packages/contracts/src/ports.ts:19`）。跨語言共用演算法為既有 `mulberry32-v1`（`packages/game-core/src/domain/genetics-constants.ts:16`，實作 `packages/game-core/src/engine/prng.ts:65`、`:78`）。因 L1 不在 Kotlin 執行，Kotlin 只需移植 L2 用的 PRNG，且不得再使用 `kotlin.random.Random` 於已移植邏輯。
- 執行期種子（D-263-10）：`<petId>:<層名>:<啟動時 Unix ms>`，每次啟動重建，不持久化。
- 詳見契約文件 §6。

### 2.4 Android App 直接引用 Game Core（D-263-05、D-263-09）

- App（RN／TS 端）改以 workspace 套件 `@shinuan/game-core` 引用。Metro 已將 `packages` 加入 `watchFolders`（`apps/android-vertical-slice/metro.config.js:32-36`），且 `@shinuan/adoption-flow` 已以相對路徑引用 `packages/game-core`（同檔 `:11-14` 註解），技術上已有先例，不需新增打包工具。**依賴變更已核准（D-263-14，O-5）：** 授權在 `apps/android-vertical-slice/package.json` 加入 `@shinuan/game-core` 與 `@shinuan/motion-physics` 兩個 workspace 套件並更新 `pnpm-lock.yaml`；**守門條件：`pnpm-lock.yaml` 不得出現任何外部套件新增或版本變動，若出現須停工並回報 PO。**
- **需求與積分一起接（D-263-09）：** 互動（摸、餵、喝、玩）改變需求、計積分並存檔；單一寫入者為 App JS，懸浮窗不寫存檔。涉及模組與存檔邊界見契約 §12；另立新子單。
- 既有 `apps/android-vertical-slice/test/view-model-drift.test.ts` 比對的是 Web／Android **領養 view-model 副本**（檔頭 `:1-5`），不是行為規則。處置：不在本系列單據中刪除；待 App 的 view-model 副本改為直接引用後再另案移除。行為規則的 drift 防護改由 L1／L2 fixture 對照測試取代（`home-actions.ts` 的重述常數被刪除）。

### 2.5 懸浮窗決策：經橋接詢問 App 內的 Game Core（D-263-13）

- **做法：** 懸浮窗不執行 L1。決策經既有 `OverlayModule` 的 React 事件通道（Kotlin→JS，`emitState` 已採此法，`OverlayModule.kt:319-327`）送出 `BehaviorRequest`，JS 端 Game Core 求值後以新增 `@ReactMethod` 回 `BehaviorReply`。型別、序號規則、遲到回覆處理見契約 §7.2。
- **逾時與頂替：** 約 150 ms 無回覆即以本地簡單反應頂替（維持目前動畫、觸碰只播本地輕反應，不改變需求／積分、不計入戳數）；觸碰先本地立即反應，不等回覆。見契約 §7.3。
- **App JS 不可用時：** 進入降級（不複製任何 L1 規則；只保留 L2 本地動作與本地觸碰反應；不改需求），見契約 §9。**原「寵物狀態快照」做法廢止**，因為決策在 App 執行，懸浮窗不需要需求、人格或時區快照。
- **實驗依據（Galaxy S21、release、Hermes，空運算探針）：** 前景閒置 p50 1.88／p95 3.00／max 4.11 ms；背景 5 分鐘 324 筆 p50 2.66／p95 5.66／max 43.63 ms；螢幕關閉 45 秒 38 筆 p50 2.11／p95 7.79／max 8.51 ms；全情境 timeout（2 秒）為 0、遲到為 0。JS 被 300 ms 同步迴圈佔住時 p95 54.71 ms、max 213.18 ms，因此必須有逾時頂替。背景時 JS 計時器被暫停，但事件回呼仍正常回覆。
- **未測項（UNVERIFIED，列為 `#325` 實機驗收項）：** 長時間背景、Doze／省電模式、廠商殺背景程序、真實 Game Core 決策耗時、背景＋JS 忙碌組合、螢幕 PIN 鎖定、43.63 ms 離群值成因。若實機驗收不如預期，須回報 PO 重新裁定。
- **物理：** 懸浮窗保留 Kotlin 本地計算 L2，並與 TS 的 `@shinuan/motion-physics` 以共用對照 fixture 鎖定。

### 2.6 互動時長與新增動作（D-263-08、D-263-11）

- **互動時長（D-263-08）：** pet 1500／eat 2000／water 2000／play 2000 ms。TC-05 等驗收預期值**僅依此**同步修改，其他預期值不動。
- **新增動作（D-263-11）：** 露肚、玩耍姿勢、跳躍等成為 Game Core 正式行為，須擴充 PRD 動畫清單。當時擬新增的 AnimationId（`belly_roll`、`play_pose`、`jump_prep`、`jump_air`）及與 Kotlin `BehaviorState`、cat-rive-bridge 常數的對照與 PRD v2.1.34 的定案見契約 §5.4。**PRD 修改須 PO 另行定版授權（指定來源檔與 SHA-256）；本 ADR 不修改 PRD。**

### 2.7 規則單一來源

- 行為決策常數：`BEHAVIOR_CONSTANTS`（`packages/game-core/src/engine/behavior/constants.ts:10`）為唯一來源；Kotlin 不持有 L1 常數，無須匯出。
- 物理常數（重力、跳躍、MAX_DT 等）：唯一來源為 `@shinuan/motion-physics`；Kotlin 讀匯出的 JSON 並以 fixture 斷言一致。
- 觸控橢圓與 region 反應表：唯一來源 `packages/cat-rive-bridge/src/touch.ts`。
- 細節見契約 §8。

## 3. 方案比較

| 方案 | 內容 | 優點 | 缺點 | 結論 |
| --- | --- | --- | --- | --- |
| A（原提案，**已被取代**） | 三層分離；L2 獨立 TS 套件＋Kotlin 移植；Kotlin 亦移植 L1；共用 fixture | 無執行期依賴 | Kotlin 兩份移植碼（L1、L2），L1 需快照與過期降級 | 被 D-263-13 取代 |
| A'（建議，D-263-13） | 三層分離；L2 獨立 TS 套件＋Kotlin 移植；L1 只在 App JS，懸浮窗經橋接請求並有逾時頂替 | 規則只有一份程式碼；不需快照；實測往返個位數 ms；符合 D-263-01～03、05、13 | 依賴 App JS 可用性（需降級）；JS 被長工作佔住時會逾時；未測項需實機驗收 | 建議 |
| B | 物理併入 Game Core | 只有一個 TS 套件 | 違反 D-263-03；Game Core 需引入座標、平台等非 PRD 概念 | 不採用 |
| C | 懸浮窗內嵌 JS 執行環境跑 TS 的 L1／L2（原 K2） | 規則單一程式碼 | 常駐記憶體、啟動與看門狗成本未評估；已有 A' 實測可行 | **已否決** |
| D | 維持現狀＋只加註解對照 | 零改動 | 繼續第二套規則，違反 D-263-01 | 不採用 |

## 4. 後果與風險

1. **App JS 可用性（新）：** 懸浮窗決策依賴 App 進程與 JS 存活。緩解：逾時頂替、降級規則（契約 §9）；未測項（長時間背景、省電、廠商殺程序）於 `#325` 實機驗收；進程被終止時能否拉起 JS 列 O-15。
2. **JS 忙碌造成延遲：** 實測 JS 被 300 ms 同步工作佔住時 max 213.18 ms，超過 150 ms 門檻。緩解：逾時頂替；App 端避免在主 JS 執行緒做長同步工作（真實決策耗時未量測，UNVERIFIED）。
3. **Kotlin 移植一致性風險（僅 L2）：** 浮點差異（Kotlin `Float` vs TS `number`）與 PRNG 消耗順序不同會令對照失敗。緩解：移植碼用 `Double`；PRNG 抽取順序列入契約並由 fixture 驗證。
4. **懸浮窗行為改變（D-263-06）：** 睡眠與閒置改依 Game Core 時段與人格，桌面貓不再「動 3～5 下就打盹」。PO 已接受。
5. **互動時長數值變更（D-263-04、08）：** 屬 PO 核准的核心數值變更；`INTERACTION_DURATION_MS` 為單一 3000（`constants.ts:35`），改為依指令分時長後，TC-05 等驗收預期值僅依此同步更新，並於 `#323` 記錄 PO 核准依據（`AGENTS.md` §2 保護項）。
6. **PRD 動畫清單擴充（D-263-11）：** 新增 AnimationId 影響 `ANIMATION_IDS` 順序斷言、`CORE_ANIM_INDEX_MAP`、`.riv` 索引與 L1 決策表；PRD 定版前不得實作。新動作的優先級與機率屬核心數值，須 PO 核准。
7. **需求與積分接入（D-263-09）：** 觸及存檔格式與 Economy 路徑，風險見契約 §12。
8. **範圍：** App 實際加入可拆卸跳台不在 `#263`，本 ADR 只訂 L2 的平台清單介面。

## 5. 驗收條件（本 ADR 層級）

1. L1、L2、L3 各自的 import 邊界可由腳本檢核（`scripts/check-shinuan-integrity.mjs` 擴充：L2 與編排純映射子路徑均不得 import `@shinuan/game-core`；Game Core 不得 import L2）。
2. L2 fixture 在 TS（vitest）與 Kotlin（JUnit）通過；L1 fixture 在 TS 通過；橋接契約 fixture 兩端通過。
3. Kotlin 端無 L1 規則殘留；懸浮窗睡眠／閒置／戳哈氣由 App 端 L1 決定；逾時與 App JS 不可用降級有測試。
4. App 與 Web 端不再各自持有戳哈氣與互動時長的常數重述。
5. Game Core 純淨度不退化（無新增平台 API；`check-shinuan-integrity.mjs` 退出碼 0）。
6. 橋接未測項（契約 §7.4）於 `#325` 完成實機驗收並記錄。

## 6. 後續單據

`#322`（本文件）、`#323`（規則單一來源）、`#324`（物理共用）、`#325`（懸浮窗決策改走橋接）、新子單「需求與積分接入」（暫稱）、新子單「PRD 動畫清單擴充（PO 定版）」（暫稱）；切分與驗收要點見契約文件 §11。字母編號（263-A／B／C／D）與 Issue 編號的對應為 UNVERIFIED，由 Manager 核對。

## 7. 未決事項

見契約文件 §10（共 15 項）。已裁定：O-1、O-2、O-3、O-5、O-6、O-7、O-8、O-9、O-10、O-11、O-12、O-14（D-263-08～18）；不適用：O-4；延後：O-13（併入 PRD 動畫清單擴充子單，PO 定版時裁定）、O-15（`#325` 實機驗證後再議）。
