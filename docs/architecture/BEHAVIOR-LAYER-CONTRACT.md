# 行為三層型別契約與映射表（BEHAVIOR-LAYER-CONTRACT）

- **狀態：** `ACCEPTED`（ADR-009 於 2026-12-25 經 PO 核准，本契約狀態隨 [ADR-009](../decisions/ADR-009-behavior-motion-playback-layers.md) 同步更新，D-263-102；第 2 節的分層與依賴規則一併核准，D-263-103。其他章節仍標「提案」的項目，不因此視為已逐項核准）
- **任務：** `SHINUAN-ART-263`／Issue `#322`；基準 `master` `3fd4a4a`（PR #327 實際 Base 為 `origin/master` `4d920bf`，已含 `3fd4a4a`；下列行號對兩者一致）；**現行規格依據：Master PRD v2.1.45**；本契約內容同步至 v2.1.34（§5.2、§5.4、§10、§11 已於 PR #328 依 D-263-23～29 同步），v2.1.35、v2.1.36 的貓碗與連續照顧增修、v2.1.37 的家門增修，v2.1.38 的側面走路與轉身增修，v2.1.39 的放下後行為、心情愛心與再出門增修，v2.1.42 的貓砂盆增修，以及 v2.1.44、v2.1.45 的貓自主行為增修未回寫本契約，以 PRD 為準；初稿撰寫時之歷史基準為 v2.1.33；改寫 R3（依 D-263-01～18 及 Gemini 內審 R1、R2 修正）
- **性質：** 設計文件，內文保留撰寫當時的「草案」「提案」用語；`#323`～`#325` 已依本契約實作，後續單據另有定案或更新註記的段落以該註記為準。標 `（既有）` 者已對照原始碼；標 `（提案）` 者為新設計；標 `UNVERIFIED` 者未能由原始碼或實驗確認。

---

## 1. 範圍與來源

三層：L1 行為決策（Game Core，**只在 App 的 JS 執行，包含懸浮窗的決策**）、L2 移動物理（提案 `@shinuan/motion-physics`，TS 一份、Kotlin 移植一份）、L3 播放（`cat-rive-bridge`／Kotlin 播放端）。另有「編排」，依 B2 切分為兩部分（見 §2）：(a) 純映射函式（置於 `@shinuan/motion-physics` 子路徑，D-263-15）；(b) 執行迴圈（呼叫 `evaluateBehavior` 與 `stepMotion`，置於 App／橋接宿主層）。

既有型別來源（本表與 §3.2 行號已依 `#325` PR-2b、PR-2c 更新，D-263-76、D-263-81；其餘段落之行號仍為基準 `3fd4a4a`）：

| 型別 | 位置 |
| --- | --- |
| `GameCommand`（11 種聯集） | `packages/contracts/src/commands.ts:80`；`CommandBase`（`type`、`timestamp: number` ms）`:25` |
| `TriggerLandingCommand`（介面宣告 `:56-58`，`dropHeightRatio` 欄位在 `:57`） | `packages/contracts/src/commands.ts:56-58` |
| `BehaviorDecision`、`AnimationId`（24 支）、`TailState`、`IconId`、`SoundId` | `packages/contracts/src/behavior.ts:166`、`:55`、`:72`、`:85`、`:96` |
| `PetViewModel`、`PetViewModelBehavior` | `packages/contracts/src/view-model.ts:38`、`:19` |
| `Clock`、`RandomGenerator` | `packages/contracts/src/ports.ts:11`、`:19` |
| `BehaviorStimulus`、`BehaviorRuntimeState`、`BehaviorEvaluation`、`EvaluateBehaviorInput` | `packages/game-core/src/engine/behavior/behavior-engine.ts:80`、`:91`、`:123`、`:140` |
| `evaluateBehavior`、`BehaviorEngine`、`toBehaviorStimulus`、`isSleepPeriod` | 同檔 `:533`、`:902`、`:404`、`:310` |
| `BEHAVIOR_CONSTANTS` | `packages/game-core/src/engine/behavior/constants.ts:10` |
| `CatMainSMInputs`／`CatMainVMProperties`（14 屬性） | `packages/cat-rive-bridge/src/state-machine.ts:49`、`:66` |
| `LocalInteractionInput` | 同檔 `:28` |
| `CORE_ANIM_INDEX_MAP`（24 支，0～23；理毛另兩種姿勢 24、25 見 `GROOM_CORE_ANIM_INDEX`）、`LOCAL_MOTION_INDEX_MAP`（0～5：none／run_chase／jump_prep／jump_air／land_squash／belly_roll；6～10：側走動作，見合成契約 §3.2） | `packages/cat-rive-bridge/src/constants.ts:219`、`:293` |
| Kotlin `BehaviorOutput`、`BehaviorState`（`#325` PR-2c 起只剩 7 個物理相位名稱）、`PerchPlatform`、`PerchKind` | `.../overlay/DesktopBehaviorEngine.kt:31`、`:41`；`.../overlay/PerchGrid.kt:27`、`:25`（路徑前綴 `apps/android-vertical-slice/android/app/src/main/java/com/shinuan/vslice`） |
| Kotlin L2 型別與步進（`#324` PR-2）：`MotionTypes`、`MotionConstants`、`MotionGeometry`、`MotionState`、`MotionStepper`、`MotionRandom`；L3 播放 `OverlayPlayback` | `.../overlay/motion/*.kt`；`.../overlay/OverlayPlayback.kt` |
| Kotlin `OverlayModule`（`addListener` 空實作、`emitState`、`emitBehaviorRequest` 以 `DeviceEventManagerModule.RCTDeviceEventEmitter` 發事件；`submitBehaviorDecision` 收回覆） | `.../overlay/OverlayModule.kt:285`、`:326`、`:341`、`:279` |
| 橋接訊息與處理器（`#325` PR-2c） | App：`apps/android-vertical-slice/src/overlay/behavior-bridge-{protocol,handler,install}.ts`、`src/game-session/session-host.ts`；Kotlin：`.../overlay/bridge/{BehaviorBridgeClient,BridgeProtocol,BridgeTuning}.kt` |

註（`#324` PR-2）：上表行號為拆層後位置；本文其他段落引用的 `DesktopBehaviorEngine.kt`、`PerchGrid.kt` 行號是移植出處，以 `3e19dc1` 版本為準。

## 2. 分層與依賴規則

```
contracts（型別） <- game-core（L1，僅在 App JS 執行）
contracts（型別） <- motion-physics（L2，僅型別；不依賴 game-core；TS 與 Kotlin 各一份實作）
contracts（型別） <- 編排純映射（`@shinuan/motion-physics` 子路徑；只 import contracts 與 motion-physics 型別，不 import game-core）
App／橋接宿主層（執行迴圈）：import game-core（L1）＋ motion-physics（L2＋純映射）＋ cat-rive-bridge（L3）
Kotlin 懸浮窗：L2（Kotlin 移植）＋ L3 播放 ＋ 橋接客戶端（§7）；不含 L1
```

**編排的切分（回應審查 B2；D-263-103 核准）：** 「純映射」與「執行迴圈」分屬不同位置，以免 `@shinuan/motion-physics` 依賴 `@shinuan/game-core`。下表的放置位置依 D-263-15 裁定；函式清單與「純映射／執行迴圈」切分方式依 D-263-103 核准。

| 部分 | 內容 | 位置 | 依賴 |
| --- | --- | --- | --- |
| 純映射函式 | `BehaviorDecision→MotionIntent`、`MotionEvent→TriggerLandingCommand`、`TouchRegion→BehaviorStimulus`（含 `OverlayStimulus` 轉換）、`drag`／`drop` 顯示覆寫表（O-11） | `@shinuan/motion-physics` 子路徑（D-263-15） | 僅 `@shinuan/contracts` 型別與 `motion-physics` 自身型別；**不得 import `@shinuan/game-core`**（因此函式簽名只用 contracts 型別，不得引用 `BehaviorStimulus` 等 game-core 型別；需要時以 contracts 中結構相同的型別表達或由宿主層轉接） |
| 執行迴圈 | 實際呼叫 `evaluateBehavior`、`stepMotion`；持有 `BehaviorRuntimeState`、`MotionState`、rng；排程 tick；收發橋接請求 | App／橋接宿主層（App 專案內的橋接處理器與 App 場景迴圈；確切檔案由 `#324`／`#325` 定） | game-core、motion-physics、cat-rive-bridge |

此切分未改變 D-263-15（編排純映射仍在 motion-physics 子路徑），只釐清「呼叫 `evaluateBehavior` 的迴圈」不屬該子路徑。執行迴圈歸 App／橋接宿主層，依 D-263-103 核准。

1. L1 不得 import L2、L3；L2 不得 import L1（`@shinuan/game-core`）或 L3。
2. L3 只讀 L1／L2 輸出，不回寫規則狀態。
3. L2 的任何公開型別不得含 `PetState`、需求、人格欄位。
4. L1 的任何公開型別不得含座標、平台、重力。
5. **Kotlin 端不得含任何 L1 決策規則**（優先級、冷卻、戳計數、睡眠時段、閒置機率、互動時長）；懸浮窗的決策一律經橋接取得（D-263-13）。
6. 以上由 `scripts/check-shinuan-integrity.mjs` 擴充檢核（`#324` 實作 TS 邊界；Kotlin 規則殘留以 `#325` 的檢核項處理）。

## 3. L1 行為決策介面

### 3.1 輸入（既有，加上提案之「物理事件」與「觸控」轉換規則）

既有 `EvaluateBehaviorInput`（`behavior-engine.ts:112`）：`state`、`pet: PetState`、`now`（整數 ms）、`timezoneOffsetMinutes`、`rng`、`stimuli?: BehaviorStimulus[]`（時間戳須等於 `now`）。除下方 `affordances` 外 L1 **不新增欄位**；下列轉換由編排完成：

**補充（D-263-61 P-2 A，`#325` PR-2b）：**

- **`affordances`（選填）：** L1 輸入新增選填欄位 `affordances?: BehaviorAffordances`（`@shinuan/contracts`：`canWalk`、`canJump`、`onPlatform`，皆為 `boolean`），由宿主編排層提供（O-17）；**缺省時視為全部不可**（`DEFAULT_BEHAVIOR_AFFORDANCES`，App 室內舞台沒有平台）。L1 待機抽樣依此篩選選項：無可跳目標（`canJump: false`）時「跳上其他跳台」權重為 `0`（PRD §8.B.1-A「待機抽樣規則」）。`GameEngine` 亦須可帶入此欄位。**生效範圍（D-263-70(5)）：** `canJump` 影響 L1 抽選；v2.1.44 另加選填 `destinations`（目前到得了的地方，見 §7.5），沒列的目的地不會抽到；`canWalk`、`onPlatform` 不影響 L1，不能走時由懸浮窗原地表現。
- **「決定跳」：** `BehaviorDecision` 新增 `locomotion: LocomotionKind`（`'none' | 'walk' | 'run' | 'jump'`，不含座標，符合 §2 第 4 點；型別依 D-263-48(1) 移至 `@shinuan/contracts`，`motion-physics` 編排子路徑轉出保持相容）。L1 決定跳時輸出 `animationId: 'idle'`＋`locomotion: 'jump'`，**持續到落地**：期間任何評估皆維持同一決策、不重抽也不耗用亂數，直到收到 `TriggerLanding` 刺激（**任何** `dropHeightRatio`；自主跳台落地亦須回報，高度比固定 `0`，D-263-81；L2 當下無合格目標而未起跳時，宿主同樣以高度比 `0` 回報，讓 L1 立即改做別的動作，D-263-82）或被更高優先級取代；高度比超過門檻時仍依 Priority 90 規則（D-263-71(2)）。跳躍之蓄力、弧線與落地時序屬 L2，播放屬 L3，不另設 `AnimationId`（PRD §8.B.1-B）。

| 外部事件 | 轉成 L1 刺激 | 說明 |
| --- | --- | --- |
| 點頭部 region | `PetCatCommand`（`type:'PetCat'`） | D-263-09：App 端經 Economy 路徑改變需求並計積分（見 §12）；懸浮窗觸碰同樣計入需求與積分（D-263-17），經橋接由 App 端轉為同一指令。UNVERIFIED：`toBehaviorStimulus` 與 Economy 指令流程的銜接細節（未逐行讀 App 指令流程） |
| 點背部／尾巴 region | `PokePetCommand` | 閉區間 `[now-10000, now]` 內 `> 3` 次觸發（`constants.ts:17-18`）；region 判定在 L3，戳計數在 L1 |
| 餵食／喝水／玩耍 UI | `FeedPetCommand`／`DrinkWaterCommand`／`PlayWithPetCommand` | 既有 |
| L2 事件 `Landed` | `TriggerLandingCommand{ dropHeightRatio }` | 須 `> 0.25`（`constants.ts:19`）才觸發 Priority 90；進行中之跳台決策則於任何高度比之落地結束（D-263-71(2)）。懸浮窗只有拖曳放手與平台消失之落下帶實際高度比；自主跳躍、放養啟動、尺寸變更、錯誤復原之落下一律 `0`（D-263-81、D-263-84） |

### 3.2 輸出（既有）

`BehaviorEvaluation`（`behavior-engine.ts:123`）含 `decision: BehaviorDecision`（`animationId`、`tailState`、`iconIds`、`soundId`、`durationMs`、`interruptible`、`cooldownMs`、`locomotion`）、`variant`、`startedAt`、`endsAt`、`changed`、`negativeTriggered`、`events`。對 L3 暴露的白名單為 `PetViewModel.behavior`（`view-model.ts:19`，剔除 `interruptible`、`cooldownMs`、`locomotion`）。

### 3.3 呼叫節奏

**執行迴圈**（App／橋接宿主層，見 §2；非 motion-physics 子路徑）須在「每個 L1 刺激」與「每個 L2 tick」呼叫 `evaluateBehavior`（`behavior-engine.ts:381` 註解要求含動畫結束時間點附近）。建議 L1 以固定 100 ms 節拍呼叫，而非每幀（提案；UNVERIFIED：`evaluateBehavior` 單次成本與每幀呼叫之影響未量測）。懸浮窗的 L1 呼叫節拍即橋接請求節拍：每 1000 ms 一次，動作結束、觸碰、落地、拖曳放開立即送出（D-263-61 P-9 B；§7.5）。

## 4. L2 移動物理介面（提案）

```ts
// packages/motion-physics/src/types.ts（提案；尚未存在）
export type PlatformKind = 'WIDGET' | 'APP_TILE' | 'DOCK' | 'SCENE';   // 前三者對應 Kotlin PerchKind（PerchGrid.kt:26）；SCENE 為 App 背景跳台預留

export interface Platform {
  readonly id: string;
  readonly kind: PlatformKind;
  readonly x1Norm: number;   // 0..1，左界
  readonly x2Norm: number;   // 0..1，右界
  readonly yNorm: number;    // 0<y<=1，著陸上緣（承襲 PerchPlatform，PerchGrid.kt:28-36）
  readonly enabled: boolean;
}

export interface ScreenBounds {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly catWidthPx: number;      // 承襲 setScreen(widthPx, heightPx, catWidthPx)，DesktopBehaviorEngine.kt:155
}

export interface MotionWorld {
  readonly screen: ScreenBounds;
  readonly platforms: readonly Platform[];  // 可動態增減（App 可拆卸跳台）；變更以整份替換，不就地修改
}

/** L2 唯一的「想做什麼」輸入，由編排自 L1 decision 映射（映射表見 §5.2）。 */
export type MotionIntent =
  | { readonly kind: 'hold' }                                      // 原地（idle/sit/sleep/eat/pet/loaf…）；走路中立即停住
  | { readonly kind: 'stop' }                                      // 走路中先減速，停穩後才轉 grounded；其餘相位等同 hold（#291）
  | { readonly kind: 'walk' }                                      // 在目前平台上走動
  | { readonly kind: 'run' }                                       // 奔跑（run_chase）：1.6 貓寬/s、依注入 rng 折返（O-16，D-263-41）
  | { readonly kind: 'jump_to'; readonly platformId?: string };    // 缺省時由 L2 依注入 rng 自選（D-263-10）

export type PointerInput =
  | { readonly kind: 'drag_start' }
  | { readonly kind: 'drag_move'; readonly xNorm: number; readonly yNorm: number }
  | { readonly kind: 'drag_end' };

export interface MotionStepInput {
  readonly world: MotionWorld;
  readonly dtMs: number;             // 整數 ms，呼叫端須先夾至 [0, MAX_DT_MS]
  readonly intent: MotionIntent;
  readonly pointer?: PointerInput;
  readonly rng: RandomGenerator;     // 注入；L2 內亂數（行走方向、跳台挑選）只用此
  readonly sideWalk?: boolean;       // 走路改用側走時序（#292，說明第 10 點）；未提供或 false 時與原有走路逐值相同
}

export type SideStage = 'rise' | 'turn' | 'crouch' | 'settle' | 'stride' | 'return';

export interface SideFrame {
  readonly stage: SideStage;
  readonly elapsedMs: number;        // 本階段已過時間
  readonly speedCatsPerSec: number;  // 目前實際速度（貓寬/s），恆 >= 0
}

export type MotionPhase =
  | 'grounded' | 'walking' | 'jump_prep' | 'jump_air' | 'landing_squash' | 'falling' | 'dragging';

export interface MotionFrame {
  readonly phase: MotionPhase;
  readonly centerXNorm: number;      // 0..1；螢幕 px 由 L3 乘 widthPx
  readonly footYNorm: number;        // 0..1；向下為正
  readonly facing: -1 | 1;
  readonly platformId: string | null;
  readonly velocityYNormPerSec: number;
  readonly side?: SideFrame;         // 只在側走中（phase='walking'）輸出，其餘不得有此鍵
}

export type MotionEvent =
  | { readonly type: 'JumpStarted'; readonly toPlatformId: string }
  | { readonly type: 'Landed'; readonly platformId: string | null; readonly dropHeightRatio: number; readonly source: 'fall' | 'jump' }
      // dropHeightRatio＝落下垂直距離 / 螢幕高（L2 保留正負號）；source：fall＝拖曳放手／平台消失／初始落下／尺寸變更中止跳躍，jump＝自主跳躍（D-263-42、46）；
      // platformId=null＝缺 dock 時落在保底落點 yNorm=1（D-263-45、47）
  | { readonly type: 'DragStarted' }
  | { readonly type: 'DragEnded'; readonly fell: boolean }
  | { readonly type: 'PlatformLost'; readonly platformId: string }   // 所在平台被移除/停用 → 轉 falling
  | { readonly type: 'WalkReachedEdge' };

export interface MotionStepOutput {
  readonly frame: MotionFrame;
  readonly events: readonly MotionEvent[];
}

// 純函式或可序列化狀態＋step；狀態以不可變物件傳遞，與 Game Core 風格一致
export function stepMotion(state: MotionState, input: MotionStepInput): { state: MotionState; output: MotionStepOutput };

/** O-17（D-263-45）：L2 純查詢，供宿主編排層餵給 L1 待機抽樣；L1 只見抽象布林，不見平台與座標（§2 第 4 點）。 */
export interface MotionAffordances {
  readonly canWalk: boolean;
  readonly canJump: boolean;      // 有可跳目標（L1 跳躍權重 2／0）
  readonly onPlatform: boolean;   // belly_roll 須站在平台上（DesktopBehaviorEngine.kt:510）
}
export function queryAffordances(state: MotionState, world: MotionWorld): MotionAffordances;
```

說明：

1. 座標採正規化（0..1），因 Kotlin 現行物理公式皆以 `screenW/screenH` 與平台正規化座標計算（Preflight C，`DesktopBehaviorEngine.kt:612-690`）；px 換算只在 L3。
2. 既有 Kotlin 拋物線與單向著陸（`PerchGrid.computeJumpArc`、`findOneWayLandingPlatform`、`canWalkOnPlatform`）為移植來源；數值常數照搬，不得調整。
3. `Landed.dropHeightRatio` 為提案新增計算（Kotlin 現況無，UNVERIFIED）；定義＝落下起點與著陸點之 `footY` 差除以 `heightPx`，與 `TriggerLandingCommand` 註解（`commands.ts:47`）一致。
4. 「懸浮窗保留 Kotlin 本地計算物理」（D-263-13）：L2 於懸浮窗在 Kotlin 本地逐幀執行，不經橋接；橋接只承載 L1 決策。
5. **螢幕尺寸變更（D-263-19 已核准；回應 NB5）：** 現行 `DesktopBehaviorEngine.kt:166-197` 之 `onScreenResized` 會把位置與 `vy` 依新舊尺寸等比縮放，並中止進行中的跳躍改為落下。契約（R2-B1 修正）：`stepMotion` 偵測 `world.screen` 與前一次不同時，須在該步開頭執行與 Kotlin `onScreenResized` 等價的處理；不產生 `Landed` 以外之新事件類型；此行為須有 L2 fixture 案例，不得調整數值。
   1. **不再縮放：** Kotlin 現行 `centerX *= newW/oldW`、`footY *= newH/oldH`、`vy *= newH/oldH`（`DesktopBehaviorEngine.kt:170-173`、`:177`）作用於像素；換算回正規化單位恰為恆等（`centerXNorm`、`footYNorm`、`velocityYNormPerSec` 皆不變）。因此正規化座標下 `stepMotion` **不得**再乘 `newW/oldW` 或 `newH/oldH`（否則重複縮放），只需把 `centerXNorm`、`footYNorm` 夾至 `[0, 1]`。**等價說明：** Kotlin 的 `vy *= ry` 是因像素速度須隨螢幕高等比換算；換成正規化單位後 `velocityYNormPerSec` 不變，兩者描述同一物理狀態，不是「保留像素速度」。
   2. **等價動作（依 `phase`，對應 `DesktopBehaviorEngine.kt:174-196`）：** (a) `jump_prep`／`jump_air`：中止並轉 `falling`（`vx=0`、`vy=0`、`platformId=null`；若 `footYNorm >= dock.yNorm` 則直接著陸並產出 `Landed`，對應 `startFalling` 之 `:552`）；(b) `falling`：水平速度歸零、`velocityYNormPerSec` 維持不變（若已達 dock 線則同 (a) 直接著陸）；(c) 站立態（`grounded`／`walking` 等）：`footYNorm` 貼齊所在平台 `yNorm`，並依新的 `catWidthPx／widthPx` 重算正規化 `walkRange` 後重新夾值 `centerXNorm`；所在平台已失效則轉 `falling`；(d) `dragging`：僅夾值 `[0, 1]`（以手指為準）。
   3. **狀態需求：** `MotionState` 須保存前次 `ScreenBounds`（至少 `widthPx`、`heightPx`、`catWidthPx`）以偵測 `world.screen` 變更；並須保存水平速度 `velocityXNormPerSec`（對應 Kotlin `vx`，跳躍拋物線用，`DesktopBehaviorEngine.kt:614`、`:631`）。`MotionState` 對呼叫端不透明；`MotionFrame` 是輸出給 L3 的畫面資料，只需位置與垂直速度，故不含水平速度，(a)(b) 所稱「`vx=0`」指 `MotionState` 內的 `velocityXNormPerSec` 歸零。
   4. **等價驗收：** L2 fixture 須含螢幕尺寸變更案例，`falling`、`jump_air`、站立、所在平台消失各至少 1 例；預期值取 Kotlin 現行 `onScreenResized` 跑出的像素結果，除以新螢幕尺寸換成正規化值；TS 版與 Kotlin 移植版的輸出都須在容差 `1e-6` 內相符。
6. **既有 `packages/mobile-overlay-core`（D-263-44）：** 其 `perch-physics.ts`、`perch-grid.ts` 原為另一份 TS 平台物理（px 座標、小寫 kind），`#324` 改為引用 `@shinuan/motion-physics`，px↔正規化與 kind 大小寫轉換留在 mobile-overlay-core 內；其中單向著陸判定改以像素單位直接呼叫 motion-physics（不先換成正規化），以維持與舊版逐位元相同的邊界結果（D-263-51）；依賴方向只允許 mobile-overlay-core → motion-physics。
7. **`jump_to` 為一次性意圖：** L2 於 `grounded` 收到 `jump_to` 即起跳；落地回到 `grounded` 後若仍收到 `jump_to` 會再次起跳。編排層／L1 須在收到 `JumpStarted` 後改送非跳躍意圖（如 `hold`／`walk`），L2 不自行去重（`#324` 預審 N-8）。
8. **輸入前置條件：** `world.screen` 之 `widthPx`／`heightPx`／`catWidthPx` 任一非有限或 ≤0 時，`stepMotion` 沿用前次有效值（比照 Kotlin `setScreen`，`DesktopBehaviorEngine.kt:155-165`）；L2 無 Kotlin 建構預設尺寸，故**首次** `stepMotion` 呼叫端須提供有效螢幕尺寸。`dtMs` 非有限視為 0，並夾至 `[0, MAX_DT_MS]`。
9. **走路與奔跑的加減速（#291）：** 加速度為走路 2.0、奔跑 4.6 貓寬/s²，全速不變；接近平台邊時先減速，剛好停在 `walkRange` 邊界後才產出 `WalkReachedEdge`、轉身並停頓 0.38 秒；奔跑中途折返先減速停下，再轉身並停頓 0.18 秒。速度沿用 `velocityXNormPerSec`，停頓時間存於 `turnPauseSec`。一般換動作由編排層送 `stop`，停穩後才換姿勢；回應觸碰、睡覺或減少動態時送 `hold`，立即停住。第 2 點「數值常數照搬」指 `#324` 移植當時的常數，本點為其後新增。
10. **側走時序（#292 B3；M-292-13、15、16、27；時間依 #405）：** `sideWalk=true` 時，走路依下列規則進行；奔跑一律維持正面。`phase` 全程為 `walking`，不新增事件，不增加亂數抽取，也不改抽取順序。側走進度存於 `MotionState`，不寫存檔。
    1. **進場：** 抽方向後依序為 `turn` 450、`settle` 150 毫秒，共 600 毫秒，位置不變、速度為 0；之後 `stride` 沿用第 9 點的加減速與到邊算法。階段剩餘時間帶到下一階段，包含帶進 `stride` 的移動；減速停住或到邊的那一步，剩餘時間不帶入 `return`。
    2. **起步方向：** 仍照抽一次亂數。抽到的方向與邊界距離在 `1e-9`（正規化）以內、而另一邊超過 `1e-9` 時，改朝另一邊；兩邊都沒有距離時維持抽到的方向。未啟用側走與奔跑時不套用。
    3. **折返：** 到邊送一次 `WalkReachedEdge`，接著 `return` 450、`turn` 450 毫秒，共 900 毫秒，再往回 `stride`；取代第 9 點的 0.38 秒停頓，不相加。`facing` 在 `return` 維持原方向，進入 `turn` 才換。
    4. **`stop`：** `turn` 剛開始（0 毫秒）時直接站立；已過 t 毫秒時，`return` 從第 450−t 毫秒開始，再播 t 毫秒後站立；`settle` 播完整 `return` 後站立；`stride` 減速到 0 或到邊後播 `return` 再站立；折返的 `return` 播完即站立，不再折返。`facing` 在 `return` 期間不變。
    5. **`return` 期間的新動作：** 不受理 `walk`、`run`、`jump_to`；播完站立後，從下一步處理當時的意圖。折返的 `return` 收到 `walk` 時照常折返。
    6. **立即中斷：** 任一階段遇到 `hold`、拖曳、平台消失或平台不能走，以及 `return` 以外的階段直接收到 `run`、`jump_to`，都立即清除側走進度，不播 `return`，再照原有規則處理。
    7. **仍可走的尺寸或平台變更：** 位置照原有規則修正，延續目前階段與已過時間。
    8. **途中 `sideWalk` 變為 false：** 清除側走進度，保留方向與速度，改走原有方式；折返中直接朝新方向走，不補停頓；站立前的 `return` 直接站立。
11. **側走的播放端規則（#292 B4、#405）：** L2 只輸出 `frame.side`（階段、已過時間、速度）與 `facing`；換成 `.riv` 的動作、朝向與播放速度由 L3 的 `SideWalkPlayback` 負責，數值見 `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §3.2。
    1. **判斷取消：** 前一次為 `turn`、這次為 `return`，代表轉身途中取消；播放端立即回正面，不播放 `turn_to_front`，直到這段 `return` 結束。每次推進 L2 後都要更新一次播放端，不可略過。
    2. **中途改為側走：** 呼叫端以 0 毫秒先推進一次，讓 `turn` 與起步在同一格生效。

## 5. L3 播放輸入與映射

### 5.1 播放輸入（提案）

```ts
export interface PlaybackFrame {
  readonly behavior: PetViewModelBehavior;     // 既有，來自 L1（懸浮窗為橋接回覆或本地頂替，見 §7.3）
  readonly isSleeping: boolean;                // = behavior.animationId === 'sleep'（view-model.ts:28）
  readonly isHealthCritical: boolean;          // = (pet.health < 40)（view-model.ts:29-30），無法由 behavior 推導；App 端自 PetViewModel.display 取得，懸浮窗取自 BehaviorReply.isHealthCritical（§7.2）
  readonly motion: MotionFrame;                // 來自 L2（位置、朝向、phase）
  readonly local: LocalInteractionInput;       // 既有，state-machine.ts:28：lookX/lookY/turnDir/petTilt/localMotionIndex/blink/drowsy/yawn
}
// TS 端：mapViewModelToRiveInputs(...) → CatMainVMProperties（既有，state-machine.ts:307）
// Kotlin 端：BehaviorOutput.setNumber/setBoolean/fireTrigger + onPosition（DesktopBehaviorEngine.kt:7-13）
```

`motion.centerXNorm`／`footYNorm` 在 App 為舞台位置、在懸浮窗經 `onPosition(centerX, footY)` 轉為 WindowManager 位置（`CatOverlayService.kt:220` 之 `applyEnginePosition`）；Rive 14 屬性本身不含座標。

### 5.2 事件與狀態映射表（Game Core 行為／Kotlin `BehaviorState`／Rive `CatMainVM`）

Game Core `animationId` 取自 `behavior.ts:12-54` 之 24 支正式清單。Rive 欄對應 `CatMainVM` 屬性（`state-machine.ts:49-63`）；`coreAnimIndex` 的整數值於 `packages/cat-rive-bridge/src/constants.ts:219`（`CORE_ANIM_INDEX_MAP`），本表不重抄（避免第二份來源）。

| Game Core（priority／animationId） | L2 `MotionIntent`／`MotionPhase` | Kotlin `BehaviorState`（`#325` PR-2c 前之歷史對照；現已移除非物理狀態，一律依回覆播放） | Rive `CatMainVM` |
| --- | --- | --- | --- |
| 100 CRITICAL（需求危急）`crouch_alert` 等（以 `constants.ts` 決策表為準） | `hold` | 無對應（Kotlin 無 Priority 100） | `coreAnimIndex`、`isHealthCritical`、`tailStateIndex`；眼皮／嘴型由 `deriveExpressionIndices` 派生 |
| 90 NEGATIVE（`turn_back_angry`，`soundId=hiss`，4000 ms） | `hold` | `HISS` | `coreAnimIndex`、`tailStateIndex=fast_whip`、嘴型 `hiss_angry`（`state-machine.ts:333`） |
| 90 LANDING（同 POKE 呈現） | `landing_squash` 後 `hold` | `LAND_SQUASH`、`FALLING` | 同上；落地擠壓為 L3 本地動作 |
| 80 SLEEP（條件持續，`durationMs=0`） | `hold` | `DROWSY`→`SLEEP`→`WAKING`（Kotlin 以動作計數觸發；改為由 L1 睡眠決策觸發） | `isSleeping=true`、`coreAnimIndex(sleep)`、`drowsyTransition`／`yawnRequested`（`LocalInteractionInput`） |
| 60 MODERATE 提醒（5000 ms） | `hold` | 無對應 | `coreAnimIndex`、`tailStateIndex`、圖示（`iconIds`） |
| 40 `pet`（1500 ms，D-263-08） | `hold` | `PET`（`PET_DURATION_SEC=1.5`，`DesktopBehaviorEngine.kt:30`） | `coreAnimIndex(pet)` |
| 40 `eat`（2000 ms，D-263-08） | `hold` | 無對應 | `coreAnimIndex(eat)` |
| 40 喝水（2000 ms，D-263-08；animationId UNVERIFIED，未逐一核對決策表對喝水之 animationId） | `hold` | 無對應 | UNVERIFIED |
| 40 `play`（2000 ms，D-263-08） | `hold` | Kotlin 無獨立的玩家主動 `play` 態（`PLAY` 為追逐，對應 `run_chase`）；`play_pose` 另列於下，非 `play` 別名 | `coreAnimIndex(play)` |
| 40 `sniff_and_turn_away`（傲嬌 2000 ms）→ 接 `eat` | `hold` | 無對應 | `coreAnimIndex(sniff_and_turn_away)` |
| 10 IDLE `idle`／`walk`（IDLE_WALK） | `hold`／`walk` | `IDLE`／`WALK` | `coreAnimIndex(idle|walk)`、`turnDir`（L2 `facing`） |
| 10 IDLE `cat_loaf` | `hold` | `LOAF` | `coreAnimIndex(cat_loaf)` |
| 10 IDLE `side_sleep`（`mood>=80`） | `hold` | 無獨立態（`SIDE_SLEEP_CHANCE`，kt:50，附屬於 rest） | `coreAnimIndex(side_sleep)` |
| `drag`（輸入事件） | `dragging` | `DRAGGING` | `coreAnimIndex(drag)` |
| `drop` | `falling` | `FALLING` | `coreAnimIndex(drop)` |
| `landing` | `landing_squash` | `LAND_SQUASH` | `coreAnimIndex(landing)` |
| 移動演出（§5.4，非 AnimationId）：跳躍 | `MotionIntent` `jump_to`；`MotionPhase` 見 §4（落地為 `landing_squash`） | `JUMP_PREP`／`JUMP_AIR`／`LAND_SQUASH` | L3 移動演出名稱 `jump_prep`／`jump_air`／`land_squash`（PRD §8.B.1-B，`LOCAL_MOTION_INDEX_MAP`）；L1 只決定「跳」 |
| `belly_roll`（v2.1.34） | `hold` | `BELLY_ROLL`（待機輪替；雙擊頭部，kt:63） | `coreAnimIndex(belly_roll)`；Rive 動畫 UNVERIFIED |
| `play_pose`（v2.1.34） | `hold` | `PLAY_POSE` | `coreAnimIndex(play_pose)`；Rive 動畫 UNVERIFIED |
| `run_chase`、`drowsy`、`yawn`、`waking`（v2.1.34） | `run_chase`→`run`（O-16 已結，D-263-41）；其餘 `hold` | 奔跑／`DROWSY`／LOAF 打哈欠／`WAKING` | 由 `#325` PR-2 補 `coreAnimIndex`（D-263-23）；Rive 動畫 UNVERIFIED |

註（D-263-16，O-11 已裁定）：`drag`、`drop`、`landing` 三支在 PRD 屬 P1 AnimationId，但「何時拖曳／落下」由 L2 事件決定；拖曳與放手之顯示由**播放層（L3）覆寫**：L2 phase 為 `dragging`／`falling` 時，L3 將 `animationId` 顯示覆寫為 `drag`／`drop`，此覆寫表屬純映射，不屬於規則，也不是 Game Core 正式行為；**消費邊界（NB2）：** `cat-rive-bridge`（L3）不 import `motion-physics`，故覆寫表以 `@shinuan/motion-physics` 純映射子路徑提供函式，由 App／橋接宿主層在組裝 `PlaybackFrame` 前套用；Kotlin 懸浮窗 L3 不執行 TS，改依同一張 2 條映射表（`dragging→drag`、`falling→drop`）對 `motion.phase` 直接映射，兩端以 fixture 鎖定（`#325` 落實；`#324` PR-2 的 Kotlin 播放沿用現行 `coreAnimIndex` 寫法，未改）；放手後落地時以 L2 `Landed` 事件經 `TriggerLandingCommand` 交 L1。UNVERIFIED：未逐行確認 `behavior-engine.ts` 是否有任何路徑自行輸出 `drag`／`drop`，由 `#323` 核對。

### 5.3 觸控區域

- region（head／back／tail）橢圓與反應表唯一來源為 `packages/cat-rive-bridge/src/touch.ts`（TS，`:4-15`、`:17-21`）；Kotlin `TouchRegion.kt` 為移植並以 fixture 驗證數值相等。**兩端介面差異（NB1）：** TS 簽名為 `touchRegion(x, y, width, height)`（傳入容器座標與寬高，函式內才換算 `u, v`，`touch.ts:4-15`）；Kotlin `TouchRegion.kt:8` 接收已正規化的 0..1 `(x, y)`。fixture 須分別以各端簽名記錄輸入，並斷言換算後之 `(u, v)` 與 region 結果一致。
- region→L1 刺激之規則（head→`PetCat`；back／tail→`PokePet`）現況存在於 `DesktopBehaviorEngine.kt:288`（`touchRegion` 呼叫；`BACK`／`TAIL` 戳判定在 `:294`）、`packages/pet-session/src/home-controller.ts` 的 `pet`（手機與網頁首頁共用；#338 起網頁不再自有一份）兩處且 Game Core 無 region 概念（Preflight B-1 註，UNVERIFIED）。提案將此規則收斂為編排中的一張表，並由 fixture 鎖定。懸浮窗只負責判定 region 並把「region 刺激」放進橋接請求，由 App 端編排轉成 L1 刺激。

### 5.4 AnimationId 擴充（已定版：Master PRD v2.1.34，D-263-25／D-263-26／D-263-28）

原 D-263-11 草案（新增 `jump_prep`、`jump_air` 為 AnimationId；`drowsy`、`waking` 維持 L3 本地過渡）已由 PRD v2.1.34 取代，以 PRD §8.B.1-A、§8.B.3 為準：

| Kotlin `BehaviorState` | v2.1.34 處置 |
| --- | --- |
| `IDLE`、`SIT`、`WALK`、`SLEEP`、`PET`、`LOAF`、`PLAY`、`DRAGGING`、`FALLING`、`LAND_SQUASH`、`HISS` | 既有 AnimationId（`HISS` 沿用 `turn_back_angry`） |
| `BELLY_ROLL`、`PLAY_POSE`、`DROWSY`、`WAKING` | 新增 L1 正式 AnimationId：`belly_roll`、`play_pose`、`drowsy`、`waking` |
| 奔跑（`localMotionIndex` 1）、LOAF 期間打哈欠 | 新增 L1 正式 AnimationId：`run_chase`、`yawn` |
| `JUMP_PREP`、`JUMP_AIR`、`LAND_SQUASH` 的姿勢 | 移動演出 `jump_prep`／`jump_air`／`land_squash`（L2／L3），**不是** AnimationId；L1 只決定「跳」 |

正式清單現為 24 支（P0-B 6、P0-C 2、P1 13、自主行為 3：`nap`、`stretch`、`groom`，PRD v2.1.44 新增）。v2.1.34 當時為 21 支：`behavior.ts`／`CORE_ANIM_INDEX_MAP` 已由 `#325` PR-2b 同步（D-263-23），自主行為 3 支由 `#431` 補上；`ANIMATION_IDS` 排序與 `coreAnimIndex` 數值、`.riv` 是否補齊仍由實作單與美術單處理。L1 待機抽樣含「跳上其他跳台」與 `run_chase`，與 §2 第 4 點、§4 `MotionIntent` 的介面落差列為 O-16、O-17。

## 6. 時間表示與跨語言 PRNG

### 6.1 時間

| 項目 | 規則 |
| --- | --- |
| L1 時間 | 整數 ms（Unix epoch），沿用 `now: number`（`behavior-engine.ts:115`）；L1 內不使用浮點秒。懸浮窗請求帶 `nowMs`，由 App 端 L1 使用 |
| L2 時間 | tick 輸入為整數 `dtMs`，夾值 `[0, MAX_DT_MS]`；內部位置以 `Double`（Kotlin）／`number`（TS）計算，速度單位為「正規化／秒」，積分時以 `dtMs/1000` 換算 |
| Kotlin 轉換 | 公開的 `tick(dtSec: Float, rawDtSec)`（`DesktopBehaviorEngine.kt:313`）仍收浮點秒，相容既有呼叫端（Service 以 Choreographer 幀間隔呼叫）；引擎內以 `quantizeTick` 量化為整數 ms 後交給 L2。量化規則（D-263-52 P-2）：每幀取整數 ms 交給 L2，小數餘數累加到下一幀，不捨棄；同一幀的 L1 計時一律使用量化後的時間，L1 與 L2 時間軸不分岔 |
| 時區 | 請求內帶當下裝置偏移：Kotlin 經 `TimeZone.getDefault().getOffset(nowMs)/60000`；App 端亦可直接用 `Clock.getTimezoneOffsetMinutes()`。以請求值為準 |

### 6.2 PRNG

1. 共用演算法：`mulberry32-v1`，種子由字串經 FNV-1a 32 位元雜湊（`prng.ts:54` `fnv1a32`、`:65` `createMulberry32`、`:78` `createSeededRandom`）。**L1 只在 App JS 執行**，故 L1 的 PRNG 無需 Kotlin 移植；**L2 的 Kotlin 移植**須逐位元移植（32 位元無號整數運算），不得改用 `kotlin.random.Random`。
2. **抽取順序為契約的一部分**：L2 每個決策點的 `rng.next()` 呼叫次數與順序須與 TS 完全一致，fixture 中記錄每步預期的累計抽取次數（`rngDraws`）。L1 fixture 同樣記錄，但只在 TS 執行。
3. **產品執行期種子（D-263-10，依 Architect 提案）：** L1 與 L2 各持獨立 `RandomGenerator`，以 `createSeededRandom` 建立；種子字串＝`<petId>:<層名 L1|L2>:<啟動時 Unix ms>`；懸浮窗服務不持有寵物狀態（D-263-13），其 L2 種子字串改為 `overlay:L2:<服務啟動時 Unix ms>`（D-263-52 P-6）；每次 App 進程或懸浮窗服務啟動時重新建立（不持久化種子，也不要求跨啟動重現）。對照測試一律使用固定字串種子，不受影響。

### 6.3 對照案例（fixture）格式與位置

- 位置：`tests/fixtures/behavior-layer/`（提案；`tests/fixtures/` 為 `AGENTS.md` §7 既定位置）。TS 於 `tests/unit/` 以 vitest 讀取；Kotlin 於 Gradle test 以相對路徑讀取同一目錄（`#324` PR-2 處理路徑與建置設定）。
- **範圍（D-263-13）：** L2 fixture 為 TS／Kotlin 雙端共用對照；L1 fixture 只在 TS 執行（L1 不在 Kotlin）。另加「橋接契約 fixture」（§7.2 的請求／回覆 JSON 範例），TS 端驗證 App 側處理器、Kotlin 端驗證序列化／反序列化。
- 一檔一案例，JSON，UTF-8、LF：

```jsonc
{
  "schemaVersion": 1,
  "layer": "L1" | "L2" | "BRIDGE",
  "name": "poke-4-times-triggers-hiss",
  "seed": "fixture-seed-001",                 // 餵給 createSeededRandom；L2 可為 null，改用 rngSequence
  "constantsRef": "behavior-constants@1",     // 見 §8，斷言與 BEHAVIOR_CONSTANTS 一致
  "initial": { /* L1: pet 快照＋BehaviorRuntimeState；L2: MotionState＋world */ },
  "timezoneOffsetMinutes": 480,               // 僅 L1
  "steps": [
    {
      "atMs": 1000,                            // L1: now；L2: 累計時間（輸入 dtMs 另列）
      "dtMs": 16,                              // 僅 L2
      "input": { /* L1: stimuli[]；L2: intent、pointer、world 變更 */ },
      "expect": {
        /* L1: decision(animationId,tailState,iconIds,soundId,durationMs)、priority、changed、negativeTriggered、rngDraws
           L2: frame（容差比對）、events（精確比對）、rngDraws */
      }
    }
  ],
  "tolerance": { "normalizedPosition": 1e-6 }  // 僅浮點欄位
}
```

- **L2 實際欄位（`#324` PR-2 同步）：** `seed` 與 `rngSequence`（腳本化亂數序列，依抽取順序逐一取用）二擇一，`seed` 為 `null` 時使用 `rngSequence`；`provenance` 記錄來源（`kotlin-junit`＠`3e2d6fb` 產生的檔案凍結、可於該 commit 重現，其中 3 檔因 `#291` 加減速改由 TS 重算；`ts-motion-physics` 為 TS `stepMotion` 以種子產生，D-263-52 P-3／P-5）；各步 `expect` 另含 `affordances`（`canWalk`／`canJump`／`onPlatform`）；L2 不使用 `constantsRef`，物理常數改以 §8 的常數 JSON 比對。
- 比對規則：離散欄位（animationId、事件序列、priority、`rngDraws`）精確相等；浮點座標以 `tolerance` 比對。
- 必備案例（提案）：L1—優先級仲裁表、連戳 4 次與冷卻不延長、睡眠時段邊界（23:00／07:00，含時區）、閒置機率隨人格、互動時長（pet 1500／eat 2000／water 2000／play 2000，D-263-08）、時鐘倒退；L2—走路到邊界、跳上平台、單向著陸（穿透不著陸）、拖曳放開落下與 `Landed.dropHeightRatio`、平台被移除（`PlatformLost`）、PRNG 抽取次數；BRIDGE—序號對應、逾時後遲到回覆、未知欄位忽略。

## 7. 懸浮窗決策：經橋接請求 App 內的 Game Core（D-263-13）

### 7.1 方案比較與結論

| 方案 | 說明 | 評估 |
| --- | --- | --- |
| K1（**已否決為 L1 做法**） | Kotlin 移植 L1 決策與常數 | 規則會有兩份程式碼，需持續以 fixture 鎖定；D-263-13 改採橋接。**L2 物理仍採 Kotlin 移植** |
| K2（**已否決**） | 懸浮窗服務內嵌 Hermes 執行 TS | 服務常駐記憶體與看門狗成本未評估；且 D-263-13 已定橋接 |
| K3（**採用，即 D-263-13 做法 3**） | 懸浮窗經既有 `OverlayModule` 事件通道向 App JS 的 Game Core 請求決策；點擊本地先反應、逾時以本地簡單反應頂替 | 規則只有 Game Core 一份；懸浮窗不需寵物狀態快照；依賴 App JS 可用性，故需降級（§9） |

### 7.2 契約型別（提案；最終欄位見 §7.5）

通道：Kotlin→JS 沿用 `DeviceEventManagerModule.RCTDeviceEventEmitter` 事件（`OverlayModule.kt:319-327` 之 `emitState` 已採此法，`addListener`／`removeListeners` 於 `:279-282`）；JS→Kotlin 以新增 `@ReactMethod`（spike 以 `probeReply(seq)` 驗證可行）。事件名與方法名為提案。

```ts
// Kotlin -> JS：事件 'ShinuanBehaviorRequest'（提案）
export interface BehaviorRequest {
  readonly schemaVersion: 1;
  readonly seq: number;                    // Kotlin 單調遞增整數，從 1 起，每個請求一個
  readonly nowMs: number;                  // Unix ms，L1 的 now
  readonly timezoneOffsetMinutes: number;  // 當下裝置偏移（§6.1）
  readonly reason: 'tick' | 'touch' | 'landed' | 'anim_end' | 'drag_end';
  readonly stimuli: readonly OverlayStimulus[];   // 可為空（tick）
  readonly motion: { readonly phase: MotionPhase; readonly platformId: string | null };  // 僅供編排判斷，不含座標
}

export type OverlayStimulus =
  | { readonly kind: 'touch'; readonly region: 'head' | 'back' | 'tail' }
  | { readonly kind: 'double_tap' }
  | { readonly kind: 'landed'; readonly dropHeightRatio: number };
// D-263-17（O-14）：懸浮窗不提供餵食／喝水／玩耍入口，故無 'ui_action' 刺激；觸碰（touch）計入需求與積分，由 App 端轉成 PetCat／PokePet 指令（§12）。
// 'double_tap'：PRD v2.1.34 已定為一次有效 PetCat、動畫 belly_roll（§8.B.1-A）；L1 刺激型別由 #325 PR-2 實作（D-263-23）。

// JS -> Kotlin：@ReactMethod submitBehaviorDecision(replyJson: string)（提案）
export interface BehaviorReply {
  readonly schemaVersion: 1;
  readonly seq: number;                    // 回報對應的請求序號
  readonly decision: PetViewModelBehavior; // 既有型別，來自 L1（view-model.ts:19）
  readonly isHealthCritical: boolean;      // = (pet.health < 40)（view-model.ts:29-30）；L3 驅動 Rive CatMainVM 所需，無法由 decision 推導（B3）
  readonly startedAt: number;
  readonly endsAt: number | null;          // 與 BehaviorEvaluation.endsAt（behavior-engine.ts:103）一致；Priority 100 CRITICAL 與 80 SLEEP 為條件持續型，endsAt === null
  readonly changed: boolean;
  readonly motionIntent: 'hold' | 'walk' | 'run' | 'jump_to';   // 由 App 端編排表映射（§5.2），Kotlin 不自行解讀規則
}
```

序號規則：

1. Kotlin 持有「最新已送出序號」`latestSeq`。回覆 `seq < latestSeq` 一律丟棄（過時），除非屬下條。
2. 含 `stimuli` 非空的請求（觸碰、落地）其回覆即使逾時才到，只要 `seq` 是「最後一個含刺激的請求」、距送出 `<= 1500 ms`（提案）**且 `reply.seq > lastAppliedSeq`**（Kotlin 持有「最近已套用回覆序號」，防止較舊的遲到回覆覆蓋已套用的較新回覆；NB4），仍套用（因 L1 狀態已被該刺激推進，丟棄會令 Game Core 與畫面不一致）；超過則丟棄並於診斷輸出記錄。
   **例：** 依序送出 s5（觸碰）、s6（tick）、s7（觸碰），s5、s7 都逾時。只有 s7 是「最後一個含刺激的請求」：s7 回覆在送出後 1500 ms 內到達、且 `7 > lastAppliedSeq` 就套用；s5 回覆不論何時到都丟棄（App 端 L1 狀態已被 s5 的刺激推進，s7 的回覆是在其後算出，已含其效果）。若 s7 回覆先套用（`lastAppliedSeq = 7`），之後才到的 s5、s6 回覆一律丟棄。若之後又送出 s8（觸碰），s7 不再是最後一個含刺激的請求，其遲到回覆也改為丟棄。
3. App 端對同一 `seq` 重複送達須冪等（同回覆）；`seq` 倒退（Kotlin 服務重啟）時 App 端以啟動識別 `sessionId` 重置（§7.5）。

### 7.3 逾時、頂替與節拍

- **逾時門檻：約 150 ms**（D-263-13）。依 spike（Galaxy S21、release、Hermes，空運算）：前景閒置 p50 1.88／p95 3.00／max 4.11 ms；背景 5 分鐘 324 筆 p50 2.66／p95 5.66／max 43.63 ms；螢幕關閉 45 秒 38 筆 p50 2.11／p95 7.79／max 8.51 ms；以上各情境 timeout（2 秒）均為 0。JS 被 300 ms 同步迴圈佔住時 p95 54.71 ms、max 213.18 ms（超過 150 ms 門檻，故逾時頂替必須存在）。
- **本地先反應：** 觸碰發生當下，Kotlin 立即播放本地反應（沿用現有 L3 本地生命動畫與觸控反應，例如傾斜、看向觸點），不等回覆；回覆到達後才切換為 L1 決定的動畫。
- **本地頂替：** 請求逾時（150 ms 內無對應回覆）時，Kotlin 以「本地簡單反應」頂替：維持目前 `animationId`，觸碰類刺激播放本地輕反應（例如 `pet` 動畫的視覺部分）但**不得**改變需求、積分或視為已觸發哈氣；頂替結果不寫入任何 Game Core 狀態。遲到回覆依 §7.2 第 2 條處理。
- **節拍：** `reason='tick'` 每 1000 ms 一次，自最近一次送出任何請求起算（D-263-61 P-9 B，取代原 100 ms 提案）；`reason='anim_end'` 於 `endsAt` 到期送出一次。背景時 JS 計時器會被暫停（spike 觀察 2：背景下 JS `setInterval` 忙迴圈 0 次），因此 App 端處理器**不得依賴 JS 計時器**，只在收到請求事件時求值；時間推進以請求的 `nowMs` 為準，並經下列「時鐘容錯」夾值後傳入 L1。
- **`endsAt === null`：** 回覆 `endsAt` 為 `null`（條件持續型，如 CRITICAL、SLEEP）時，Kotlin 不排程 `reason='anim_end'` 請求，只靠 `tick` 與刺激請求更新。
- **共用 runtime state 與時鐘容錯（回應 B4；已依 D-263-20、D-263-61 P-3 B 採用並於 `#325` PR-2c 落地；大幅回退之後續處理見 §7.5）：**
  1. **單一實例：** App 前景 UI 與橋接處理器**共用同一個** `BehaviorRuntimeState`（由 §2 執行迴圈持有，不分持兩份），所有 `evaluateBehavior` 呼叫（前景 UI 刺激、橋接請求、tick）都經同一個串行入口（App JS 單執行緒，以呼叫順序串行；不得並行）。
  2. **判斷順序與 `now` 的決定（R2-B2 修正）：** 處理器先判第 3 點（真實校時回退），未成立才夾值。`behavior-engine.ts:392-394` 在 `now < state.lastEvaluatedAt` 時拋 `BehaviorEngineError('CLOCK_ROLLBACK')`；小幅倒退以 `effectiveNow = max(來源時間, state.lastEvaluatedAt)` 夾值（前景來源時間用 `Clock.now()`，橋接用 `req.nowMs`），使「跨執行緒晚到數毫秒」不觸發該例外。**所有傳入 `evaluateBehavior` 的 `stimuli[].timestamp` 必須同步改用 `effectiveNow`**（含經 Economy 路徑轉入之 `PetCatCommand` 等指令，不得保留早於 `effectiveNow` 的原始時間戳），因 `assertStimuli` 要求 `timestamp === now`（`behavior-engine.ts:190`；不符拋 `INVALID_STIMULUS`），否則觸碰或落地刺激會被第 4 點 `try/catch` 吞掉而靜默遺失。夾值後的時間只用於呼叫 L1，不寫回懸浮窗；`BehaviorReply` 不因夾值新增任何欄位，`endsAt` 依夾值後的時間計算。
  3. **真實校時回退（優先於第 2 點判斷）：** 若 `state.lastEvaluatedAt !== null` 且 `lastEvaluatedAt - 來源時間 > ROLLBACK_RESET_MS`（提案初值 **5000 ms**，Manager 提案，`#325` 實機調校；初值取小以免 5～59 秒 NTP 回撥使 `effectiveNow` 凍結過久而計時型動畫不結束），視為裝置時鐘被調整：處理器以 `createBehaviorRuntimeState()`（`behavior-engine.ts:260`）重建整份 `BehaviorRuntimeState`：全部欄位回到初始值（`lastEvaluatedAt`、`activeDecision`、`activeCategory`、`activePriority`、`activeVariant`、`activeStartedAt`、`activeEndsAt`、`pendingFollowUp`、`negativeCooldownEndsAt`、`moderateReminderCooldownEndsAt` 為 `null`，`pokeTimestampsMs` 為空陣列）；`PetState` 不重建、不改動。代價（明示接受）：進行中的動作、`pendingFollowUp` 接續、負面冷卻與提醒冷卻、戳窗口都會遺失，由本次呼叫以重建後的 state 重新決策，以**來源時間**作為 `effectiveNow`（`stimuli[].timestamp` 亦同），記診斷輸出，並照常回覆；**不得**讓 `CLOCK_ROLLBACK` 例外傳出至事件通道。未超過門檻者才進入第 2 點夾值（代價：夾值期間 `effectiveNow` 凍結於 `lastEvaluatedAt`，最長 `ROLLBACK_RESET_MS`）。
  4. **最後防線：** 處理器對 `evaluateBehavior` 包 `try/catch`；任何 `BehaviorEngineError` 以「不改變目前動畫」的回覆（`changed:false`，沿用上一個有效 `decision`）回應並記診斷，不得令請求無回覆。**冷啟動退路：** 若尚無上一個有效 `decision`（首次呼叫即失敗），一律回覆安全 `idle` 的 `decision`（`changed:false`），不得以省略回覆代替；Kotlin 端的逾時本地頂替只作為通道異常時的保險，不是這裡的正常路徑。
  5. 須有 `BRIDGE`（宿主層橋接處理器）fixture：晚到數 ms（夾值，含 `stimuli[].timestamp` 對齊）、回退超過門檻（重建）、例外回覆（含冷啟動）。Game Core L1（`evaluateBehavior`）本身**維持嚴格 Fail-Closed 不變**（`now < lastEvaluatedAt` 必拋 `CLOCK_ROLLBACK`，屬 §6.3 之 L1 時鐘倒退案例）；`#323` 不得為此修改 Game Core 守衛。
- **App 端處理器：** 於 App JS 啟動時註冊（如同 spike 之 `bridge-probe.ts` 在 `index.js` 安裝），持有 L1 的 `BehaviorRuntimeState`、`PetState`（由 App 自身的存檔／Game Core 提供）與 L1 的 `RandomGenerator`；不需要懸浮窗提供任何寵物狀態。

### 7.4 未測項（列為 `#325` 實機驗收，見 D-263-13）

spike 為空運算，下列均 UNVERIFIED：長時間（>5 分鐘）背景、Doze／省電模式、廠商殺背景程序、真實 Game Core 決策的 JS 耗時、背景＋JS 忙碌組合（背景計時器暫停，無法以 `setInterval` 製造負載）、螢幕有 PIN 鎖定、背景閒置 43.63 ms 離群值成因。這些在 `#325` 以實機項目驗收；若實機驗收發現不可接受（例如 p95 持續逾 150 ms），須回報 PO 重新裁定（回到 K1 或調整門檻），不得由實作端自行改方案。

### 7.5 `#325` PR-2c 落地之定案

與 §7.2、§7.3 之提案文字不同時，以本節為準。

- **請求新增欄位：** `sessionId`（懸浮窗啟動識別）、`affordances{ canWalk, canJump, onPlatform }`、`reason: 'probe'`。Kotlin 只送 `touch`、`landed` 與 `destination` 刺激；雙擊 0～800 ms 由 App 端判斷（D-263-61 P-4 B）。
- **回覆新增欄位：** `sessionId`、`clockState: 'ok' | 'rollback_frozen'`、`rive`（App 端算好的 6 個 `CatMainVM` 數值，Kotlin 照寫，並一併寫入回覆既有的 `isHealthCritical`；P-5 E1）、選填 `riveFollowUp{ atMs, rive }`（`waking` 由半瞇眼轉哈欠，D-263-83）。格式或版本不符的請求不回覆，由逾時降級處理。
- **自己吃喝即回家（#370，PRD §8.B.4 第 6、7 點）：** 放養開始後任一結算讓貓自己吃喝，回覆即帶選填 `returnHome: 'now' | 'after_action'`，直到服務停止前每筆都帶（回覆遺失由下一筆補上）；下次放養開始時清除。缺少此欄視為不回家，`schemaVersion` 不變。`after_action` 表示正在播放 Priority 90，等到 `endsAt`；其餘（含 Priority 100）為 `now`。Kotlin 另等玩家放開手指與拖曳結束，成立時以原因 `self-feeding` 停止服務一次；App 端以收到停止事件的時間記為 `self_feeding`。重置、換貓、系統停止不記錄。
- **回來玩球與回家通知（PRD v2.1.42 §8.B.4、§8.D）：** 放養中貓答應玩球等同叫牠回家，原因為 `toy`，記日記、不發通知，且不佔用、不改變任何出門時段。玩家手動放養也記入日記（由畫面端記錄）。回家通知只在貓自己回家吃喝且 App 不在前景時發送。
- **自主行為（PRD v2.1.44 §8.B.5、D-CB-11）：** 請求新增 `affordances.destinations`（桌面只有 `favorite`；貓收起、減少動態或不能走時不列）、`touching`（手指按著或拖曳中）、`appForeground`（App 在前景、貓已收起）；回覆新增 `deskSide: 'left' | 'right'`（最愛的半邊）與 `returnReason: 'self_toy'`（自己回家玩球）。走到或走不到時各回報一次 `destination` 刺激；走到後先轉回正面再換姿勢。缺少新欄位時不判定自己回家玩球，`schemaVersion` 不變。減少動態時 `canWalk`、`canJump` 都送 `false`。
- **決策識別：** `animationId`＋`startedAt`。同一識別重複到達時不重抽走路方向、不重複起跳。拖曳、落下、蓄力、空中、落地擠壓期間畫面由 L2／L3 負責，回覆保留最新一筆，站穩後才套用。
- **跳台：** 收到 `jump_to` 起跳一次。未能起跳時立即以高度比 `0` 回報落地，且該請求 `canJump` 為 `false`；落地回報遺失時補送一次（D-263-82、D-263-84）。
- **時鐘大幅回退：** 重建行為狀態後，來源時間仍早於寵物時間超過 5000 ms 者回 `rollback_frozen`：不推進、不計分；懸浮窗改走簡易模式並照常每 1000 ms 詢問，時間追上後自動恢復（D-263-61 P-3 B）。
- **存檔：** 觸碰結算照既有互動路徑寫檔；橋接推進時間不逐次寫檔，只在跨日結算後寫一次（D-263-82 Q1）。
- **Session：** App 畫面與橋接共用同一個 Game Session 與寫入佇列，畫面卸載不清除；重置與換貓須等進行中的寫入結束才清除存檔（P-6 A'）。

## 8. 規則單一來源（D-263-04／D-263-08／D-263-13）

| 規則類別 | 唯一來源 | 其他端取得方式 |
| --- | --- | --- |
| 行為決策常數（優先級門檻、窗口、冷卻、睡眠時段、閒置機率） | `BEHAVIOR_CONSTANTS`（`constants.ts:10`） | App／Web：直接 import。**Kotlin 不持有也不需要**（L1 經橋接） |
| 互動時長（pet 1500／eat 2000／water 2000／play 2000；D-263-08） | 同上；`INTERACTION_DURATION_MS`（`constants.ts:35`，現為單一值 3000）須改為依指令分欄位 | 其他端不重述；Kotlin 只播放 L1 回覆的 `durationMs`；TC-05 等預期值**僅依此**同步修改，其他預期值不動 |
| 睡眠判定（23:00～07:00） | `isSleepPeriod`（`behavior-engine.ts:310`）＋`SLEEP_START_HOUR`／`SLEEP_END_HOUR` | 僅 App JS；Kotlin 不判斷 |
| 物理常數（重力、跳躍、MAX_DT_MS、行走速度） | `@shinuan/motion-physics`（`#324`） | 兩端各自持有常數（TS：`@shinuan/motion-physics`；Kotlin：`overlay/motion/MotionConstants.kt`），執行期都不讀檔；`tests/fixtures/behavior-layer/constants/motion-constants.json` 為比對基準，TS 與 Kotlin 各以測試核對自身常數與此 JSON 一致（D-263-52 P-4）；來源初值取自 Kotlin 現行常數（`PerchGrid.kt`、`DesktopBehaviorEngine.kt` companion） |
| 觸控橢圓與反應表 | `packages/cat-rive-bridge/src/touch.ts` | Kotlin 移植＋fixture |
| 生命動畫（眨眼、張望、轉身、尾巴）參數 | `packages/cat-rive-bridge/src/life-motion.ts` | Kotlin `LifeMotion.kt` 既有移植，沿用並補 fixture（UNVERIFIED：兩份是否逐行語意一致） |

## 9. App JS 不可用時的降級規則（取代原「寵物狀態快照」）

D-263-13 後決策在 App 執行，懸浮窗不需要也不保存寵物狀態快照；原快照契約（`PetSnapshot`）與 FRESH／STALE／EXPIRED 三態**廢止**。

### 9.1 何謂「不可用」

下列任一成立即視為降級（提案）：(a) `OverlayModule` 無有效 React 實例（spike 的 `NO_REACT_INSTANCE` 情況，實測 0 次但屬可能）；(b) 連續 3 個請求逾時（已由 D-263-18／O-12 採為初值，`#325` 實機調整）；(c) 回覆 `schemaVersion` 不相容。`sessionId` 不符只丟棄該回覆，不降級（D-263-84）。恢復條件：收到任何有效且序號符合的回覆，即離開降級。

### 9.2 降級行為（採本文件提案值為初值，D-263-18／O-12；`#325` 實機調整）

1. **不複製任何 L1 規則：** 不判斷睡眠時段、不判斷閒置機率、不計戳數、不哈氣、不產生需求提醒。
2. 貓維持 L2 本地動作：停在目前平台，`hold` 5 秒、`walk` 3 秒固定交替（不依人格、不抽亂數）；拖曳、落下、落地照常（物理在本地）。不自行跳台（D-263-61 P-8 J1）；站立時仍播眨眼與張望等 L3 生命動畫（D-263-85）。
3. 觸碰只做本地反應（§7.3），不改變需求、不計積分、不寫存檔。
4. 以診斷輸出標示降級狀態（供 QA 驗證），不顯示給使用者。
5. 降級期間不累積待補送的刺激（避免恢復後一次爆發）。
6. **降級期間的探測節拍（已於 `#325` PR-2c 採用；NB4）：** 因 §9.1 恢復條件為「收到任何有效且序號符合的回覆」，降級期間 Kotlin 仍須送出探測請求（`reason='probe'`、`stimuli` 為空）；節拍降頻為每 2000 ms 一次（提案初值，`#325` 調整），避免空轉耗電；收到有效回覆即離開降級並恢復一般節拍（1000 ms）。探測請求不含刺激，故不產生待補送項目。因 §9.1 (c) `schemaVersion` 不相容而降級時，持續探測屬無害空轉；`#325` PR-2c 採統一邏輯，繼續探測。

## 10. 未決事項（需 PO 裁定者標 PO）

| 編號 | 事項 | 狀態 |
| --- | --- | --- |
| O-1 | 懸浮窗 L1 採哪個方案 | **已裁定（D-263-13）**：經橋接詢問 App 內 Game Core；K1（Kotlin 移植 L1）改為只移植 L2；K2（內嵌 JS）已否決 |
| O-2 | `PlayWithPet` 互動時長 | **已裁定（D-263-08）**：2000 ms |
| O-3 | TC-05 等驗收預期值同步修改 | **已裁定（D-263-08）**：僅依新互動時長修改，其他預期值不動 |
| O-4 | 快照過期閾值與降級 | **不適用**：快照廢止（D-263-13）；降級規則改列 O-12 |
| O-5 | `@shinuan/game-core`、`@shinuan/motion-physics` 加入 `apps/android-vertical-slice/package.json` 依賴與 `pnpm-lock.yaml` 更新授權 | **已裁定（D-263-14）**：授權兩個 workspace 套件加入依賴與 lockfile 更新；出現外部套件變動即停止 |
| O-6 | 「跳到哪個平台」由誰決定 | **已裁定（D-263-10）**：未指定平台時由 L2 自選 |
| O-7 | Kotlin 專有行為（`BELLY_ROLL`、`PLAY_POSE`、`JUMP_*`）去留 | **已裁定（D-263-11）**：成為 Game Core 正式行為；已由 PRD v2.1.34 定版（D-263-25／D-263-29），見 §5.4 |
| O-8 | 編排邏輯與 `@shinuan/motion-physics` 同套件（子路徑）或獨立套件；新增套件邊界屬重大架構決策 | **已裁定（D-263-15）**：編排置於 `@shinuan/motion-physics` 子路徑，不另開套件 |
| O-9 | 產品執行期 PRNG 種子來源 | **已裁定（D-263-10）**：依 §6.2 第 3 點之提案 |
| O-10 | App 是否另需 Economy 路徑（計積分） | **已裁定（D-263-09）**：需求與積分一起接，見 §12 |
| O-11 | Game Core 是否有路徑輸出 `drag`／`drop`；若無，覆寫表是否可接受為純映射 | **已裁定（D-263-16）**：拖曳／放手由 L3 覆寫顯示屬純映射；放手後以落地事件交 L1 |
| O-12 | 降級行為（§9.2）、連續逾時次數（3）、遲到回覆採用窗口（1500 ms）、逾時門檻 150 ms 的「約」之精確值 | **已裁定（D-263-18）**：採本文件提案值為初值（150 ms、連續 3 次、1500 ms），`#325` 實機調整 |
| O-13 | 擬新增 AnimationId 清單（§5.4）之最終內容、數值（優先級、機率）與 `.riv` 美術是否補齊 | **已裁定（D-263-25／D-263-26／D-263-28）**：PRD v2.1.34 定版，見 §5.4；`.riv` 美術另由美術單處理 |
| O-14 | 懸浮窗上的互動（觸碰、可能的 UI 動作）是否與 App 一樣改變需求與計積分；及懸浮窗是否提供餵食／喝水／玩耍入口 | **已裁定（D-263-17）**：懸浮窗觸碰計入需求與積分；不加餵食／喝水／玩耍入口 |
| O-15 | App 進程被系統終止或 JS 尚未載入時，Kotlin 能否拉起 JS（headless）；目前視為降級（§9） | **延後（D-263-18）**：`#325` 實機驗證後再議 |
| O-16 | `run_chase` 對應之 L2 移動意圖：`MotionIntent`（§4）現僅 `hold`／`walk`／`jump_to`，缺奔跑 | **已結（D-263-41）：** `MotionIntent` 新增 `{ kind: 'run' }`，速度沿用 Kotlin `PLAY_SPEED_CATS_PER_SEC` 1.6 貓寬/s（PRD v2.1.34 `run_chase` 列：奔跑速度屬 L2），依注入 rng 折返；實作於 `#324` |
| O-17 | L1 待機抽樣須知「有無可跳目標」（權重 2／0）並輸出「決定跳」，但 §2 第 4 點禁 L1 公開型別含平台資訊 | **已結（D-263-45、48）：** L2 提供 `queryAffordances(state, world)` 回傳 `{ canWalk, canJump, onPlatform }`，由宿主編排層餵給 L1；L1 輸出抽象 `locomotion: 'none' \| 'walk' \| 'run' \| 'jump'`（定義於 `@shinuan/contracts`，由 `@shinuan/motion-physics/orchestration` 轉出），`jump` 映射為 `jump_to`（不帶 platformId，由 L2 自選）；L1 端欄位由 `#325` PR-2 落地 |

另：`behavior-engine.ts` 無「region」概念與 Kotlin 現行行為差異（睡眠、閒置、哈氣細節，Preflight B-3、B-4）不再逐項重列；以 L1 為準（D-263-06）。

## 11. 後續子單切分與驗收要點

子單對應：`#323`＝263-A、`#324`＝263-C、`#325`＝263-B；原暫稱「新子單」兩項已依 D-263-23 併入 `#323` PR-2 與 `#325` PR-1／PR-2，不另立案。

| 單 | 內容 | 驗收要點 |
| --- | --- | --- |
| `#322` | 本文件（ADR-009＋本契約） | 結構檢核＋雙段審查；PO 核准前維持 `PROPOSED` |
| `#323` 規則單一來源 | `INTERACTION_DURATION_MS` 分欄位（pet 1500／eat 2000／water 2000／play 2000，D-263-04、08；TC-05 等預期值僅依此更新並記 PO 核准依據）；L1 fixture 與 TS 對照測試；移除 `home-actions.ts`、`poke-hiss.ts` 的重述常數，改呼叫 L1；**PR-2（D-263-23）**：需求與積分接入，見本表下方「需求與積分接入」列與 §12 | `check-shinuan-integrity.mjs` 退出碼 0；Game Core 無平台 API；L1 fixtures 全過；App／Web 無重述常數；TC-05 預期值更新有 PO 核准紀錄且其他預期值未動；**（D-263-14）** `apps/android-vertical-slice/package.json` 加入 `@shinuan/game-core` 後，`pnpm-lock.yaml` 差異只能含 workspace 套件連結，**不得出現任何外部套件新增或版本變動，否則停工回報 PO**；補 `LifeMotion.kt` 與 `life-motion.ts` 對照案例（§8）歸 `#325`，非本單 |
| `#324` PR-1 物理共用（TS） | 新套件 `@shinuan/motion-physics`：由 Kotlin 現行物理移植成純 TS（座標正規化、整數 ms tick、注入 rng）；L2 fixture；import 邊界檢核腳本；平台清單介面可由 App 傳入（App 不加跳台實作）；未指定平台時由 L2 自選（D-263-10） | L2 fixtures 全過；套件無平台 API；`motion-physics` 不 import `game-core`；浮點容差測試；平台動態增減（含 `PlatformLost`）案例通過；**（D-263-15）** 交付編排純映射子路徑於 `@shinuan/motion-physics`（`BehaviorDecision→MotionIntent`、`MotionEvent→TriggerLandingCommand`、`TouchRegion→BehaviorStimulus`（`#324` 實作回傳 `@shinuan/contracts` 之 `PetCatCommand`／`PokePetCommand`；`OverlayStimulus` 轉換與 `double_tap` 留 `#325` PR-2，D-263-48）、`drag`／`drop` 顯示覆寫表），該子路徑僅 import `@shinuan/contracts`，由 `check-shinuan-integrity.mjs` 檢核其不 import `@shinuan/game-core`；**（D-263-14）** 同 `#323` 之 `pnpm-lock.yaml` 零外部套件變動守門（加入 `@shinuan/motion-physics` 依賴時）；螢幕尺寸變更案例（§4 第 5 點）；螢幕尺寸變更 fixture 依 PO 核准後的 §4 第 5 點規則建立（含第 4 小點等價驗收），核准前不得以本草案作為驗收依據 |
| `#324` PR-2 Kotlin 拆層與物理移植（D-SW03-02，自 `#325` 移入） | `DesktopBehaviorEngine.kt` 拆成決策／物理／播放三部分；Kotlin L2 物理依 `@shinuan/motion-physics` 移植；Kotlin 讀 L2 fixture 與常數 JSON；亂數抽取順序比照 TS（D-263-47）；決策部分只搬移、不改規則 | 同一 L2 fixture 在 JUnit 通過，不放寬容差；既有懸浮窗測試不改預期值；Kotlin 不再使用 `kotlin.random.Random` 於移植之物理邏輯；S21 實機確認行為不變 |
| `#325` 懸浮窗決策改走橋接 | 以 `#324` PR-2 拆層後之程式為基礎，不重做物理移植；`BehaviorOutput` 僅作播放；橋接客戶端（請求／序號／150 ms 逾時／本地頂替／遲到回覆）；App 端橋接處理器（持有 L1 狀態）；降級規則（§9） | `#324` PR-2 之 L2 fixture JUnit 測試不退化；懸浮窗睡眠／閒置／哈氣由 App 端 L1 決定；Kotlin 內無 L1 規則殘留（含睡眠時段、閒置機率、戳計數）；橋接 fixture 兩端通過；逾時與降級有測試；`Landed`→`TriggerLanding` 有測試；Kotlin 決策部分不再使用 `kotlin.random.Random`；§7.4 未測項之實機驗收；實機行為改變獲 PO 於 R3-A 驗收；**（D-263-17）** 懸浮窗觸碰（摸、戳）經橋接由 App 端轉成 `PetCat`／`PokePet` 計入需求與積分（此項依賴`#323` PR-2「需求與積分接入」；若 `#325` 先完成，觸碰先只走 L1 動畫決策，計入需求與積分於 `#323` PR-2 完成後接上，且不得在 `#325` 內自行實作 Economy 路徑），且懸浮窗不新增餵食／喝水／玩耍入口；`TouchRegion.kt`、`LifeMotion.kt` 之對照測試案例歸本單（§5.3、§8）；記錄 O-12 實機調校值（150 ms、連續 3 次、1500 ms、探測節拍）與 O-15 評估結果（D-263-18）；**（D-263-22／D-263-23）** 本單 PR-1 為 PRD v2.1.34 定版（已先於程式完成，故無過渡期動作落差）；PR-2 一併同步 Game Core `ANIMATION_IDS`、`CORE_ANIM_INDEX_MAP`、L1 決策表（6 支新增 AnimationId、雙擊頭部、待機人格權重、自主跳台決策）與 `.riv` 索引，依賴 O-16、O-17 之 `#324` 提案 |
| 已併入 `#323` PR-2：需求與積分接入（D-263-09、D-263-23） | App 接 Game Core 後，摸、餵、喝、玩等互動經 Economy 路徑改變需求、計積分並存檔；見 §12。**接軌（NB3）：** 若 `#325` 已先完成，本單須同步將懸浮窗橋接觸碰（D-263-17）接上 Economy 路徑並驗證 | 互動後需求與積分數值符合 PRD 公式（不改數值）；存檔寫入與讀回一致；每日上限與 Health 保護規則行為不退化；既有 TC 無退化 |
| 已併入 `#325` PR-1／PR-2：PRD 動畫清單擴充（D-263-11、D-263-23） | **兩階段（NB5；`AGENTS.md` §6）：** (1) PRD 定版：純文件，雙段審查（Gemini 內審→ChatGPT 外審），PO 授權後修改 PRD §8.B.3；(2) 程式碼與 `.riv` 同步（`Dev→Code Review→獨立 QA`；不得觸及 `docs/PRD/`，PRD 已於階段 (1) 定版）：同步 Game Core `ANIMATION_IDS`、`CORE_ANIM_INDEX_MAP`、L1 決策表與 `.riv` 索引 | PRD 修改有 PO 定版授權與 SHA-256；順序斷言測試更新；新增動作之 L1 數值有 PO 核准紀錄；PR-1 定版前，L1 與 Rive 端不得新增 v2.1.34 之 6 支 AnimationId |

建議順序：`#322` → `#323`（L1 與 fixtures 基礎）→ `#324` PR-1（TS L2）→ `#323` PR-2（需求與積分，與 `#324` 可並行）→ `#324` PR-2（Kotlin 拆層與物理移植）→ `#325`（依賴 `#323`、`#324` 兩個 PR；橋接處理器須在 App 已引用 Game Core 後；**D-263-17 之「觸碰計入需求與積分」另依賴`#323` PR-2「需求與積分接入」**，若 `#325` 先做則依上表 `#325` 列之接軌規則）。PRD 動畫清單擴充（`#325` PR-1）已先行定版，為新增動作實作（`#325` PR-2）的前置。Game Core 與 L2 不依賴 Kotlin。

## 12. App 接入需求與積分（D-263-09）：涉及模組與存檔邊界（提案）

D-263-09 裁定 App 接 Game Core 時需求值與積分一起接。範圍與邊界（對照原始碼之處標 UNVERIFIED，由 `#323` PR-2 確認）：

1. **涉及模組：** `packages/game-core` 的 Economy 與需求衰退／恢復路徑（`PetCat`／`FeedPet`／`DrinkWater`／`PlayWithPet` 指令處理）、`packages/contracts` 指令與事件型別、App 端互動入口（`home-actions.ts`）、App 端存檔層、橋接處理器（讀同一份 `PetState`）。UNVERIFIED：App 目前的存檔格式與寫入位置、App 是否已有 `PetState` 持久化（未讀 App 存檔層）。
2. **單一寫入者：** 遊戲存檔只由 App JS 寫入；懸浮窗不寫存檔（呼應 `DesktopBehaviorEngine.kt:21`）。懸浮窗經橋接送出的刺激，依 D-263-17，懸浮窗觸碰（摸、戳）由 App 端轉為 `PetCat`／`PokePet` 指令，與 App 內觸碰一樣改變需求並計積分；懸浮窗不提供餵食／喝水／玩耍入口。
3. **時序：** 互動指令先經 Game Core 驗證與結算（可能 `CommandRejected`），結算成功才寫存檔；被拒絕時 L1 不播互動動畫（`toBehaviorStimulus` 的拒絕判斷，`behavior-engine.ts:316`）。
4. **不改數值：** 需求衰退、積分、價格、每日上限、Health 保護等一律沿用 Game Core 既有實作；本接入只改「誰呼叫」，不改公式。
5. **風險：** 存檔版本與遷移（既有 App 存檔無需求／積分欄位時的初始值，UNVERIFIED）、`Clock` 時間回撥對衰退的影響（Game Core 已有倒退處理，UNVERIFIED 未逐行核對）。
