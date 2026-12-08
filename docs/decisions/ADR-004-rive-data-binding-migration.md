# ADR-004：`CatMainSM` 由 State Machine Inputs 遷移至 Rive Data Binding（ViewModel），併 `#120` 槽位 `uniqueName` 與 `.riv` SHA-256 校驗契約修訂

- **狀態：** `ACCEPTED（PO 2026-12-08 裁決；P-06 暫緩、P-11 屆時再裁）`（本文件原為 `SHINUAN-SPIKE-RIVE-DATABINDING-01`（Issue `#139`）交付之草案，PO 已於 2026-12-08 依 `SHINUAN-SPIKE-RIVE-DATABINDING-01\po-decisions.md` D9 與 Issue `#168` 拍板定案，後續由第 2a／2b 單實作）
- **提案日期：** 2026-12-07
- **裁決日期：** 2026-12-08
- **撰寫者：** `architect` 子代理（Claude Code，依 `po-decisions.md` D2 採 `opus`）；本文件不構成實作、測試通過或獨立 QA 驗收之宣告
- **基準：** `master` @ `c6548c77478fdd2c96fc4af51be1a45993165d3b`；任務分支 `spike/issue-139-rive-databinding-probe`（撰寫時工作樹含本單未 commit 之實驗實作）
- **關聯規格：** `Master PRD v2.1.31`（標題列已核對）、`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`（§3.1 槽位命名表、§3.2 `CatMainSM` 全量 Input 契約、§4 第 3 點安全降級、§5 `TC-B2-01`～`TC-B2-04`）、`ADR-001`（Rive 選型）、`ADR-002`（雙平台原生橋接）
- **關聯 Issue：** `#139`（本單）、`#130` 事項 D、`#122`（C1／C4／C6 待補驗）、`#120`（槽位命名）、`#125`

---

## 0. 證據等級標示與出處慣例

| 標示 | 意義 |
| --- | --- |
| **實測** | 本 Spike 以 `databind_probe` 實際建置／執行，且證據檔可查 |
| **靜態查核** | 讀取已安裝套件原始碼、型別宣告或本機 Rive CLI 1.12.0 文件檔，未實際執行 |
| **僅文件所載、未實測** | 只見於 Rive CLI 1.12.0 本機文件（`C:\Users\Joy\.rive\versions\1.12.0\docs\`，即 `rive docs <topic>` 之內容），本 Spike 未建置也未在任何 Runtime 執行 |
| **推定** | 由上述證據推論，尚無直接證據；不得視為已證實 |

- Dropbox 證據根目錄簡稱 `EVID` ＝ `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-SPIKE-RIVE-DATABINDING-01\dev\evidence\`。
- RML 建置日誌根目錄簡稱 `RMLTMP` ＝ `test-results/_tmp/rive-databind-probe/`（已被既有 `.gitignore` 忽略，不入庫）。
- 本 ADR 之一切實測數據為 **開發自測**（Developer／Manager 執行），**不等於獨立 QA 驗收**。

---

## 1. 背景與問題陳述

1. **正式 `CatMainSM` 目前以 12 個 State Machine Inputs 驅動。** `assets/rive/shinuan-cat-rml/scene.rml` 第 10～21 行宣告 `StateMachineNumber`×9、`StateMachineBool`×2、`StateMachineTrigger`×1，與 `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §3.2 表格一致。
2. **Inputs 已被 Rive 官方標示為 deprecated：**
   - Rive CLI 1.12.0 文件 `state-machines.md` 第 11～21 行：`StateMachineBool`／`StateMachineNumber`／`StateMachineTrigger` 為 deprecated，新作品應改用 ViewModel 屬性＋`TransitionViewModelCondition`（靜態查核）。
   - `@rive-app/webgl2@2.52.0` `rive.d.ts` 第 101～119 行 `StateMachineInputType`／`StateMachineInput` 標 `@deprecated`，第 218～232 行 `DeprecationKeys` 含 `stateMachineInputs: "state-machine-inputs"`（靜態查核）。
3. **Android 新引擎不支援 Inputs：** `@rive-app/react-native@0.5.18` 之 `android/src/new/java/com/margelo/nitro/rive/HybridRiveView.kt` 第 179～195 行 5 個 SMI 方法一律 `throw UnsupportedOperationException("SMI inputs not supported in experimental API")`；`android/src/new/java/com/rive/RiveReactNativeView.kt` 第 613～629 行同（靜態查核）。這正是 PO 裁決 H1（`SHINUAN-ENV-ANDROID-RIVE\po-decisions.md`）把 `#122` C1／C4／C6 延至 Data Binding 完成後補驗的原因。
4. **`#120` 槽位鍵值問題：** Android 新引擎以 `uniqueName`（`<名稱>-<assetId>`）比對 referenced assets，以資產名稱註冊會「不套用也不報錯」（`apps/android-rive-spike/README.md` §5.3 第 283～299 行、`apps/android-rive-spike/src/contract.ts` 第 37～50 行；兩者皆為 PR `#133` 已合併之 C0 實測紀錄）。目前 `assetId` 未在 RML 指定（`assets/rive/shinuan-cat-rml/assets.rml` 第 3～19 行），而是依宣告順序由建置指派，並只針對 SHA-256 `2c7c440c…0082e` 這一版 `.riv` 確認過。

本 ADR 要回答：(a) 三端是否確實能以 Data Binding 驅動 State Machine；(b) 全量 12 Inputs 如何遷移、風險與工時；(c) 第 2 單與 `#122` 補驗如何拆分；(d) `#120` 槽位命名、換圖失敗偵測與 `.riv` SHA-256 校驗之契約修訂草案。

---

## 2. 三端實測結論摘要

### 2.1 最小實驗資產 `databind_probe`（實測）

- 原始碼：`assets/rive/databind-probe-rml/scene.rml`、`rive.yaml`。
- 結構：Artboard `DatabindProbeRoot`（256×256，第 3 行以 `viewModelId="0:40" viewModelInstanceId="0:41"` 綁定）、State Machine `ProbeSM`（單一 Layer）、ViewModel `ProbeVM`（第 141～146 行，單一 `ViewModelPropertyNumber coreAnimIndex`，預設實例 `Default` 初值 0）。
- 驅動方式：`AnyState` 出發 6 條 `duration="0"` 轉換，每條 1 個 `TransitionViewModelCondition opValue="equal"`＋`BindablePropertyNumber`（`propertyKey="636"`）＋`TransitionValueNumberComparator value=0..5`（第 15～74 行）。
- 6 個狀態以不同色塊顏色＋位置區分（第 85～138 行）：0 紅左上、1 綠中上、2 藍右上、3 黃左下、4 紫中下、5 青右下。

### 2.2 RML（Rive CLI 1.12.0）（實測）

| 項目 | 結果 | 出處 |
| --- | --- | --- |
| `--verify` | `verified (… 0 errors, 0 warnings)` | `RMLTMP/rive.log` 第 1、25、29、30 行 |
| `inspect --json --all` | 封裝腳本判定 `problems: []`；`problems.log` 為 `0 errors, 0 warnings \| OK` | `scripts/rive-databind-probe.mjs` 第 56～62、117～128 行；`RMLTMP/problems.log` 第 1 行 |
| CLI Runtime 依 VM 值切換畫面 | `data: coreAnimIndex = 1／3／5 (mid-run)` 後分別寫出 `s1.png`／`s3.png`／`s5.png`；`s5.png` 目視為右下青色方塊 | `RMLTMP/rive.log` 第 13～24 行；`RMLTMP/s5.png` |
| `--publish` | `published …/databind_probe.riv (14722 bytes … 0 errors, 0 warnings)` | `RMLTMP/rive.log` 第 28 行 |
| 雙份 `.riv` SHA-256 一致 | `cb926c43a51248df3097acf046dff3360b83c656a2200f71ac6cd85433372a90`（Manager 核對紀錄） | `dev/stage1-status.md` 第 11 行；檢核邏輯 `scripts/rive-databind-probe.mjs` 第 43～48、82～89 行 |

**RML 階段的附帶發現（實測）：**

1. **`--publish` 實際寫出「未簽章」`.riv`：** `rive.log` 第 26 行為 `no scripts to sign, writing unsigned riv`。CLI 文件 `publishing.md` 第 117～118 行說明零腳本專案不經簽章服務、寫出未簽章檔是正確行為。派工包 §2.2-1 與 D2 所寫「本機簽章」與實況不符（見 §8 待裁事項 P-08）。
2. **浮水印（Rive 啟動畫面）：** `rive.log` 第 27 行 `watermarked: SHINUAN is on a plan with the Rive splash screen`。同次 `built` 821 bytes（第 2 行），`published` 14722 bytes（第 28 行），差額約 13.9 KB。Android 讀出的 Artboard 清單多出 `NuRiveWordmark01`、`NuRiveBrandmark01`、`Watermark`，ViewModel 清單多出 `RiveCLIBootUp`（`EVID\android\result.json` `load.data.artboardNames`／`viewModelNames`）。Web 實測內容在約 2.17 秒後才出現（`EVID\web\result.json` `contentReadyMs: 2167.7`）。正式 `shinuan_cat_core.riv` 由同一帳號、同一流程產出，**推定**也有浮水印，但本 Spike 未驗證。

**Rive CLI 1.12.0 對 Data Binding 的支援邊界：**

| 能力 | 證據等級 | 依據 |
| --- | --- | --- |
| `ViewModelPropertyNumber`＋`TransitionViewModelCondition`（`equal`）驅動 AnimationState 切換 | **實測** | §2.2～§2.4 |
| `opValue` 其他運算子（`notEqual`、`lessThan`、`lessThanOrEqual`、`greaterThan`、`greaterThanOrEqual`）用於 VM 條件 | 僅文件所載、未實測 | `state-machines.md` 第 205～208 行 |
| `ViewModelPropertyBoolean`＋`BindablePropertyBoolean`（`propertyKey 634`）＋`TransitionValueBooleanComparator` | 僅文件所載、未實測 | `state-machines.md` 第 189～198、244 行；`data.md` 第 126 行 |
| `ViewModelPropertyTrigger`＋`BindablePropertyTrigger`（`propertyKey 686`）＋`TransitionValueTriggerComparator` | 僅文件所載、未實測 | `state-machines.md` 第 248、598～608 行；`data.md` 第 128 行 |
| `BlendState1DViewModel`（以巢狀 `BindablePropertyNumber` 取代 `BlendState1DInput inputId`） | 僅文件所載、未實測 | `easing.md` 第 333～351 行；`format.md` 第 177 行 |
| 非零 `duration` 的 VM 條件轉換、多 Layer 共讀同一 VM | 僅文件所載、未實測 | `state-machines.md` 第 345～348 行 |
| `ViewModelPropertyAssetImage`（以 Data Binding 換圖） | 僅文件所載、未實測 | `data.md` 第 207～254 行 |
| 建置期檢查侷限：`problems` **不會**檢查 Bindable 與 Comparator 型別是否配對 | 僅文件所載、未實測 | `state-machines.md` 第 254～275 行 |
| 建置期檢查侷限：指向不存在屬性的 `sourcePathIds` 仍可建置、執行時無作用；`inspect --json` 會標出未解析路徑 | 僅文件所載、未實測 | `gotchas.md` 第 126～132 行 |

### 2.3 Web（`@rive-app/webgl2@2.52.0`）（實測）

- 程式：`apps/rive-web-spike/src/databind-probe.ts`（`new Rive({ …, autoBind: true })`，第 64～78 行；以 `viewModelInstance.number('coreAnimIndex')` 寫入／讀回，第 49～55、103～111 行）。E2E：`apps/rive-web-spike/e2e/databind-probe.spec.ts`。
- 證據：`EVID\web\result.json`、`step00_v0.png`～`step09_v3.png`。

| 指標 | 結果（`EVID\web\result.json` 欄位） |
| --- | --- |
| Runtime 版本 | `runtimeVersion: "2.52.0"` |
| 寫入序列 | `0,1,2,3,4,5,2,4,0,3`（`rows[].written`），10 步 `readBackImmediate` 與 `readBackSettled` 全部等於寫入值 |
| 像素：中心色 | 10 步 `centerRgb` 全部等於 `expectedRgb`（E2E 容差 12，實際差 0） |
| 像素：兩兩差異 | `pairs` 15 組 `changedRatio` 介於 0.234375～0.28125（門檻 > 0.1） |
| 像素：同值重現 | `repeat.v2`／`repeat.v0` 的 `changedRatio` 皆為 0 |
| deprecated 警告 | `deprecatedWarnings: []` |
| 頁面錯誤 | `pageErrors: []`、`consoleErrors: []` |
| 其他 `console.warn` | 4 筆 Chromium `GPU stall due to ReadPixels`，由測試讀像素觸發，另列於 `readbackNoiseWarnings`；`rivePageWarnings: []` |

**API 行為（實測）：** Web 的 Number 屬性為同步寫入，寫入後立即讀回即得新值（`readBackImmediate`）。

### 2.4 Android（Samsung S21 實機＋`@rive-app/react-native@0.5.18` `experimental` backend）（實測）

- 程式：`apps/android-rive-spike/src/DatabindProbe.tsx`（`RiveFileFactory.fromResource('databind_probe')` → `defaultArtboardViewModelAsync()` → `createDefaultInstanceAsync()` → `numberProperty('coreAnimIndex')`，第 100～116 行；以 `dataBind={loaded.instance}` 綁定 `RiveView`，第 238～249 行）。驅動腳本：`apps/android-rive-spike/scripts/databind-probe.ts`。
- 證據：`EVID\android\result.json`、`logcat-databind-events.jsonl`、`logcat-full.txt`、`step00_v0.png`～`step09_v3.png`。

| 指標 | 結果（`EVID\android\result.json` 欄位，另註明者除外） |
| --- | --- |
| 裝置 | `device.model: "SM-G9980"`、`androidRelease: "15"`、`sdk: "35"`、`abi: "arm64-v8a"`；`powerState: "mWakefulness=Awake"` |
| Backend | `load.data.backend: "experimental"` |
| 載入 | `LOAD_OK`；`properties: [{ name: "coreAnimIndex", type: "number" }]`、`initialValue: 0`；`VIEW_READY ok: true` |
| 寫入／讀回 | 10 步 `steps[].dbSet.ok: true`，`written` 等於 `readBack`；`setValueAsync`→`getValueAsync` 往返 `elapsedMs` 4～8 ms |
| 屬性監聽 | `logcat-databind-events.jsonl` 第 8～32 行，每次值改變都有 `LISTENER` 事件；step 0 寫入與初值相同的 0，未見對應的 `LISTENER`（**推定**：監聽只在值改變時觸發） |
| 畫面切換 | 每步目標色像素 `targetColorPixels: 38416`，`otherColorPixels: []`；`targetBBox` 依值移到 6 個不同位置；同值重現 `repeats` 的 `r` 皆為 0；`pairs` 15 組 `changedRatio` 0.0253～0.0304（以全螢幕計） |
| 例外／崩潰 | `fatalScan`：`unsupportedOperation: 0`、`fatalException: 0`、`androidRuntime: 0`、`fatalSignal: 0`；`riveErrorEvents: []`；`pidBefore`＝`pidAfter`＝19294 |
| 判定 | `verdict: "PASS（開發自測，不等於獨立 QA 驗收）"` |

**`logcat-full.txt` 補充觀察（實測，非阻斷）：**

- 第 2922 行 `W Rive : rive: no interlock mode supports this frame, drawing it in depthStencil with 4x MSAA`：渲染路徑退回 MSAA 的效能提示，非錯誤。
- 第 1964～1965 行 `E unknown:ReactHost: … ReactNoCrashSoftException …onWindowFocusChange…`：屬 React Native 啟動時序的 SoftException，與 Rive 無關，`NoCrash` 不致閃退。

### 2.5 三端結論

1. **已證實（實測）：** 「Number 型 ViewModel 屬性＋`equal` 條件驅動 State Machine 切換」在 RML 建置、Web 2.52.0、Android 0.5.18 `experimental` 三端皆可運作，寫入／讀回一致、畫面依值切換、0 筆 deprecated 警告（Web）、0 筆 `UnsupportedOperationException`（Android）。
2. **未證實：** Boolean、Trigger、`BlendState1DViewModel`、`equal` 以外的運算子、非零 `duration`、多 Layer、多 VM 屬性同時存在、VM 與 referenced assets 並存、iOS、Kotlin 原生懸浮窗（`WindowManager`）皆不在本 Spike 範圍。
3. **混合方案在 Android 新引擎不可行（靜態查核）：** 新引擎任何 SMI 呼叫都會拋例外（§1 第 3 點），因此無法「離散條件改 VM、BlendState 留 Inputs」。

---

## 3. `CatMainSM` 全量 12 Inputs 遷移評估

### 3.1 計數方法與結果

**計數來源：** `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §3.2 表格（第 199～212 行）與 `assets/rive/shinuan-cat-rml/scene.rml`（State Machine 位於第 9～836 行）。

**計數方法：** 在 `scene.rml` 以文字搜尋計數下列元素出現次數，再依 `inputId` 分群：

- `<StateMachineNumber|StateMachineBool|StateMachineTrigger …>`：Input 宣告
- `<StateMachineLayer …>`：Layer
- `<BlendState1DInput …>`：BlendState
- `<StateTransition …>`：轉換（含無條件轉換）
- `<TransitionNumberCondition|TransitionBoolCondition|TransitionTriggerCondition …>`：條件
- `inputId="0:3xx"`：各 Input 被引用的條件數

| 項目 | 實際計數 | 派工包所述 | 差異說明 |
| --- | :---: | :---: | --- |
| Inputs（契約 §3.2） | 12（Number 9／Boolean 2／Trigger 1） | 12（Trigger 1／Boolean 2／Number 9） | 一致 |
| Inputs（`scene.rml` 第 10～21 行） | 12，名稱與型別與契約逐一相同 | — | 一致 |
| StateMachineLayer | 11（`CoreMotion`、`TailTrack`、`EyelidExpr`、`MouthExpr`、`BlinkSubLayer`、`LookX`、`LookY`、`Turn25D`、`TurnSquash`、`PetTilt`、`LocalPhysics`） | — | 與 `scene.rml` 第 2 行註解「11 Layers」一致 |
| BlendState | 4（`BlendState1DInput`：`lookX` 第 644 行、`lookY` 第 656 行、`turnDir` 第 668 行、`petTilt` 第 717 行） | 4 | 一致 |
| 轉換條件 | **216**（`TransitionNumberCondition` 214＋`TransitionBoolCondition` 1＋`TransitionTriggerCondition` 1） | 約 220 | 實際為 216，派工包為概數 |
| `StateTransition` 總數 | **228**＝無條件 14（每 Layer 的 Entry 轉換 11＋`exitTime` 轉換 3，第 635、702、708 行）＋有條件 214（其中 213 條各 1 個條件，`BlinkSubLayer` 第 628～632 行 1 條有 3 個條件：213＋3＝216） | — | 計數自洽 |

### 3.2 逐一 Input 遷移對照

> VM 屬性名稱建議沿用原 Input 名稱，讓契約 §3.2 的值域與資料來源欄位不用改動；VM 名稱暫定 `CatMainVM`（待 PO 裁決，見 P-03）。「改寫量」為 `scene.rml` 中需要改寫的元素數。

| # | Input（契約 §3.2） | 型別 | 引用位置與改寫量 | Data Binding 對應作法 | 證據等級 | 主要風險 |
| :---: | --- | :---: | --- | --- | --- | --- |
| 1 | `coreAnimIndex` | Number | `CoreMotion` 條件 45（`equal`／`notEqual`／`lessThan`／`greaterThanOrEqual`，含 Phase C `6..14` 與負值回退 `0`） | `ViewModelPropertyNumber`＋`TransitionViewModelCondition`＋`BindablePropertyNumber(636)`＋`TransitionValueNumberComparator` | `equal`：實測；其他運算子：僅文件所載、未實測 | 回退規則（契約 §4 第 3 點、`TC-B2-03`）依賴 `notEqual`／`lessThan`／`greaterThanOrEqual`，須實測確認 |
| 2 | `isSleeping` | Boolean | `BlinkSubLayer` 條件 1（第 630 行，`notEqual`＝為 false 時才眨眼） | `ViewModelPropertyBoolean`＋`BindablePropertyBoolean(634)`＋`TransitionValueBooleanComparator value="false"`（或 `notEqual true`） | 僅文件所載、未實測 | Boolean 比較語意與舊 `TransitionBoolCondition`（無 value）不同，需逐條核對 |
| 3 | `isHealthCritical` | Boolean | **0 處**（`scene.rml` 只有第 12 行宣告；由渲染層 `deriveExpressionIndices` 換算為 `eyelidExprIndex`／`mouthExprIndex`，見 `packages/cat-rive-bridge/src/state-machine.ts` 第 188 行） | 宣告 `ViewModelPropertyBoolean` 以維持契約對等即可，無條件需改 | 不適用 | 屬性存在但 `.riv` 內無作用；是否保留見 P-04 |
| 4 | `tailStateIndex` | Number | `TailTrack` 條件 77 | 同 #1 | 同 #1 | 數量最多，人工改寫易錯，建議用產生器 |
| 5 | `eyelidExprIndex` | Number | `EyelidExpr` 條件 32＋`BlinkSubLayer` 條件 1（第 631 行）＝33 | 同 #1 | 同 #1 | 跨 Layer 共讀（眨眼不得打開 `sleep_closed`，契約 §4 第 1 點），須實測 |
| 6 | `mouthExprIndex` | Number | `MouthExpr` 條件 21 | 同 #1 | 同 #1 | 同 #1 |
| 7 | `blinkTrigger` | Trigger | `BlinkSubLayer` 條件 1（第 629 行，與 #2、#5 同一條轉換） | `ViewModelPropertyTrigger`＋`BindablePropertyTrigger(686)`＋`TransitionValueTriggerComparator`；宿主端 Web `viewModelInstance.trigger(path).trigger()`（`rive.d.ts` 第 1535、1624 行）、RN `triggerProperty(path)`（`ViewModel.nitro.ts` 第 119 行） | 僅文件所載、未實測（宿主 API 為靜態查核） | (a) 文件 `state-machines.md` 第 605～608 行：2026 年 10 月前的 Runtime 只在寫入值非 0 時觸發，建議 `BindablePropertyTrigger` 寫 `propertyValue="1"`；本專案兩個 Runtime 內含的核心版本日期未查核。(b) 無法被轉換接收的觸發會消失（第 598～603 行），與舊 Trigger 相同，須以 3 條件組合實測 |
| 8 | `lookX` | Number | `LookX` BlendState 1（第 644 行） | `BlendState1DInput inputId=…` 改為 `BlendState1DViewModel` 內含 `BindablePropertyNumber(636)`；`BlendAnimation1D` 子節點不變 | 僅文件所載、未實測 | 混合權重與內插須以像素比對確認與舊版一致 |
| 9 | `lookY` | Number | `LookY` BlendState 1（第 656 行） | 同 #8 | 同 #8 | 同 #8 |
| 10 | `turnDir` | Number | `Turn25D` BlendState 1（第 668 行）＋`TurnSquash` 條件 6（`greaterThan`／`lessThan` 0，含 `enableEarlyExit`） | BlendState 同 #8；條件同 #1 | 僅文件所載、未實測 | 鐵律 B 微蹲由跨中線觸發，契約鎖定峰值 `1.07／0.94` 與 `scaleX >= 0.90`（`TC-B2-02`、`TC-B2-04`），須回歸 |
| 11 | `petTilt` | Number | `PetTilt` BlendState 1（第 717 行） | 同 #8 | 同 #8 | 同 #8 |
| 12 | `localMotionIndex` | Number | `LocalPhysics` 條件 32 | 同 #1 | 同 #1 | 同 #1 |
| — | 合計 | — | 條件 45＋1＋0＋77＋33＋21＋1＋0＋0＋6＋0＋32＝**216**；BlendState **4** | — | — | — |

**`.riv` 結構層面的連帶改動：**

- `ShinuanCatRoot` Artboard 須加 `viewModelId`／`viewModelInstanceId`（比照 probe `scene.rml` 第 3 行）；新增 `ViewModel` 與匯出之預設實例（比照 probe 第 141～146 行）；刪除 12 個 `StateMachine*` Input 宣告。
- 改寫後篇幅（推定）：每個條件由 1 行增為約 8 行（probe 第 16～23 行），216 個條件約增加 1,500 行；建議以「確定性產生器」由既有 `scene.rml` 轉出，不手改。
- `problems` 不檢查 Bindable 與 Comparator 是否配對（§2.2 表），所以「verify 全綠」不足以證明遷移正確，必須另做結構計數斷言與三端執行期回歸。

### 3.3 候選方案比較

| 方案 | 內容 | 優點 | 缺點／風險 | 評估 |
| --- | --- | --- | --- | --- |
| **A. 全量 RML Data Binding 遷移【建議】** | 以產生器把 `scene.rml` 的 12 Inputs／216 條件／4 BlendState 一次轉為 ViewModel 形式；宿主端改用 VM API | 維持「純文字 RML 為唯一原始碼」（`scene.rml` 第 2 行），可重現、可 diff；Android 新引擎與 Web 都走同一條已實測路徑；消除 Web deprecated 警告 | Boolean／Trigger／BlendState／其他運算子尚未實測；一次改動面大，須完整回歸 `TC-B2-01`～`TC-B2-04` | 技術前提已有實測支持，剩餘不確定性可在第 2 單一開始以「擴充版 probe」先行排除 |
| B. Rive Editor 協助 | 匯出 `.rev`（`publishing.md` 第 120～133 行，需 `rive login`）於 Editor 內改綁，再匯回 | 視覺化操作，Editor 自動處理 Bindable 配對 | 破壞 RML 單一原始碼；Editor 結果難以回寫成可 diff 的 RML；需人工操作與帳號；可重現性低 | 不建議作主路徑；可作為 A 遇到 RML 語法盲點時的對照工具 |
| C. 短期退路：Legacy backend＋維持 Inputs | Android 改用 legacy backend 繼續呼叫 SMI；Web 維持 Inputs | 不需改 `.riv` | H1 已裁定「不採用 legacy backend 做驗收」；Inputs 已 deprecated，未來大版本會移除（`rive.d.ts` 第 102～105 行）；Web 會持續出現 deprecated 警告（**推定**：`packages/cat-rive-web/src/index.ts` 第 205 行使用 `stateMachineInputs`，本 Spike 未實測其警告輸出） | 只作緊急退路，不得作驗收依據 |
| D. 混合（VM＋Inputs 並存） | 離散條件改 VM，BlendState 留 Inputs | 分段降低風險 | Android 新引擎任何 SMI 呼叫皆拋例外（§1 第 3 點），技術上不可行 | 否決 |

### 3.4 明確退路條件（建議納入第 2 單 Design）

第 2 單須先做「擴充版 probe」（Boolean、Trigger、`BlendState1DViewModel`、`notEqual`／`lessThan`／`greaterThanOrEqual`、非零 `duration`、2 個以上 Layer 共讀）。若結果如下，依列出的路線處理，且每一條都必須先回報 PO 裁決，不得自行切換：

| 觸發條件 | 建議退路（待 PO 裁決） |
| --- | --- |
| Boolean VM 條件在任一端失效 | 改以 Number 0／1＋`equal`（已實測的路徑）表示，契約型別欄位保留 `Boolean` 語意，另註記「`.riv` 內部以 Number 表示」 |
| Trigger VM 條件在任一端失效或不穩定 | 改以 Number 遞增序號＋宿主端重置，或改由 Rive 內部計時（契約 §3.2 原定「渲染層每 3～6 秒隨機觸發」須另裁） |
| `BlendState1DViewModel` 在任一端失效 | 停止遷移，回報 PO；可選路線為 Android 該功能暫用 legacy backend（違反 H1，須 PO 書面例外）或延後該 Track |
| 非 `equal` 運算子失效 | 改以 `equal` 窮舉（例如 Phase C 回退以 `AnyState` 窮舉 6..14 與 `default`），轉換數會增加 |
| 遷移後 `TC-B2-01`～`TC-B2-04` 任一項視覺回歸失敗且兩輪修正仍無法收斂 | 依 `CLAUDE.md` §6 暫停，正式 `.riv` 維持遷移前版本 |

### 3.5 工時估算（估計值，非承諾）

| 工作項 | 估計（人日） | 主要假設 |
| --- | :---: | --- |
| 擴充版 probe（Boolean／Trigger／BlendState／運算子／多 Layer）三端實測 | 1.0～2.0 | 沿用本 Spike 的 probe 骨架與驅動腳本；S21 可即時解鎖 |
| `scene.rml` 產生器＋遷移＋`verify`／`inspect`＋結構計數斷言 | 1.0～2.0 | 產生器只做機械轉換，不調整動畫或數值 |
| `packages/cat-rive-bridge`／`packages/cat-rive-web` 寫入層改為 VM API＋單元測試 | 1.0～2.0 | `mapViewModelToRiveInputs` 等純邏輯換算維持不變，只換寫入層 |
| Web E2E 回歸（既有 ac1～ac5＋`TC-B2-01`～`TC-B2-04` 相關） | 0.5～1.0 | 既有 Playwright 架構可沿用 |
| Android `SpikeC` 改為 VM 綁定＋`#122` C1／C4／C6 S21 補驗 | 1.5～3.0 | 不新增依賴；不涉及 Kotlin 原生懸浮窗 |
| 正式契約修訂（§3.1／§3.2／§4／§5）與 `#120` 槽位／SHA 機制 | 1.0～2.0 | 依 §5 草案，不改核心數值 |
| **合計** | **6.0～12.0** | 不含 Code Review 退回與獨立 QA 往返；不含 iOS |

**估算不確定性：** 擴充版 probe 若觸發 §3.4 任一退路，工時與範圍須重估。上表人日為粗估工作量（含 Agent 執行及等待 PO 裁決、S21 實機排程的時間），未經量測。

---

## 4. 第 2 單（正式遷移）與 `#122` 補驗之建議拆分與驗收門檻

### 4.1 建議拆分

D1 特別裁示第 1 點將「全量遷移＋正式契約修訂＋`#122` C1／C4／C6 補驗」合稱為「第 2 單」。本 ADR 建議拆成以下兩張單（是否拆分見 P-02）：

| 單 | 範圍 | 前置 | 理由 |
| --- | --- | --- | --- |
| **第 2a 單：正式 Data Binding 遷移與契約修訂** | 擴充版 probe → `scene.rml`／`assets.rml` 遷移 → 重建 `shinuan_cat_core.riv` → `cat-rive-bridge`／`cat-rive-web` 寫入層 → `PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` 修訂 → `#120` 槽位與 SHA 機制 → Web 回歸 | ADR-004 由 PO 改為 `ACCEPTED` | 主要在 PC／Web 驗證，可在 S21 不在線時推進 |
| **第 2b 單：`#122` C1／C4／C6 Android S21 補驗** | `apps/android-rive-spike` `SpikeC` 改為 VM 綁定，於 S21 `experimental` backend 補驗 C1／C4／C6 | 第 2a 單 R3-A 合併（正式 `.riv` 與契約已定） | 依賴實機，獨立成單可避免實機排程卡住遷移；也讓 `#122` 可單獨關閉 |

### 4.2 第 2a 單建議驗收門檻

1. **擴充版 probe 先行：** Boolean、Trigger、`BlendState1DViewModel`、`notEqual`／`lessThan`／`greaterThanOrEqual`、非零 `duration`、多 Layer，於 RML／Web／Android 三端各有寫入與畫面證據；任一失效即依 §3.4 暫停回報 PO。
   > **勘誤（2026-12-08，見 §11 E-1）：** 本點與 §4.1 互相矛盾。依 §11 E-1，第 2a 單只做 RML 與 Web 兩端；Android 端擴充版 probe 移到第 2b 單的第一步。
2. **建置：** `rive assets/rive/shinuan-cat-rml --verify` 為 `0 errors, 0 warnings`；`rive inspect … --json --all` 為 `problems: []` 且無未解析的 bind 路徑。
3. **結構計數斷言（腳本可重現）：** `StateMachineNumber`／`StateMachineBool`／`StateMachineTrigger` 0 個；`BlendState1DInput` 0 個；`TransitionNumberCondition`／`TransitionBoolCondition`／`TransitionTriggerCondition` 0 個；`TransitionViewModelCondition` 216 個（或說明增減原因）；`BlendState1DViewModel` 4 個；ViewModel 屬性 12 個，名稱與型別與修訂後契約一致；每個 `TransitionViewModelCondition` 的 Bindable 與 Comparator 依 `state-machines.md` 第 240～263 行配對表檢查（補足 `problems` 不檢查的缺口）。
4. **Web：** 12 個 VM 屬性逐一寫入／讀回一致（Trigger 以畫面效果判定）；整個 E2E 流程 `deprecated` 警告 0 筆、`pageerror` 0 筆；既有 ac1～ac5 與 `TC-B2-01`～`TC-B2-04` 相關測試全綠。
5. **契約斷言：** `TC-B2-03` 的 Phase C 保留值 `6..14` 與負值、超界值確定回退 `0 (idle)`，以 VM 寫入重新驗證。
6. **`#120`：** 符合 §5 草案之建置期與執行期檢查。
7. **零異動：** `packages/game-core/**`、`packages/contracts/**`、核心數值、§4 鐵律鎖定值不變。

### 4.3 第 2b 單（`#122` C1／C4／C6 補驗）建議驗收門檻

> C1（Inputs）、C4（動作）、C6（觸控）的原始定義在 `#122` 階段 C 派工包內，本 ADR 撰寫時未讀取該派工包。以下為依名稱擬的建議門檻，正式門檻以 `#122` 原定義及 PO 屆時裁決為準。

| 項目 | 建議門檻 |
| --- | --- |
| C1（改為 VM 屬性） | S21 `experimental` backend 對 12 個 VM 屬性逐一寫入；Number／Boolean 讀回一致；Trigger 以畫面判定；logcat `UnsupportedOperationException` 0 筆、crash／fatal 0 筆，PID 前後一致 |
| C4（動作） | `coreAnimIndex` 0..5 畫面逐一切換且有像素證據；`6..14` 與負值回退 `idle`；`tailStateIndex` 0..7 與主動作平行運作 |
| C6（觸控） | 觸控手勢經宿主換算後寫入 `lookX`／`lookY`／`petTilt`（及 `turnDir`），畫面有對應位移，且值超出範圍時 clamp |
| 共通 | 一律 S21 實機，不得以 Emulator 混充；證據存 Dropbox `dev/evidence/` |

---

## 5. 併案：`#120` 17 槽位帶編號 `uniqueName` 與 `.riv` SHA-256 校驗契約修訂草案

> 本節為**契約修訂草案**，不直接修改 `docs/specs/**`。PO 拍板後，由第 2a 單依本節修訂正式契約與程式。

### 5.1 現況與問題（證據）

| 事實 | 證據等級 | 出處 |
| --- | --- | --- |
| 17 個槽位：`slot_head`、`slot_ear_L`、`slot_ear_R`、`slot_eye_socket_L`、`slot_eye_socket_R`、`slot_eye_iris_L`、`slot_eye_iris_R`、`slot_nose`、`slot_body_torso`、`slot_chest_ruff`、`slot_arm_L`、`slot_arm_R`、`slot_paw_pad_L`、`slot_paw_pad_R`、`slot_leg_L`、`slot_leg_R`、`slot_tail` | 靜態查核（計數） | 契約 §3.1 表格第 180～190 行（11 列：6 列以 `/` 合併左右兩槽共 12 槽，另 5 列單槽 `slot_head`、`slot_nose`、`slot_body_torso`、`slot_chest_ruff`、`slot_tail`，合計 17）；`assets.rml` 第 3～19 行 17 個 `exportTypeValue="referenced"`；`packages/cat-compositor/src/constants.ts` 第 63～79 行 |
| `referenced` 資產的執行期檔名為「名稱-`assetId`」；`assetId` **可在 RML 指定**，指定後一律保留，重複即建置錯誤；未指定則由建置自動挑選 | 僅文件所載、未實測 | `assets.md` 第 76～100 行 |
| 目前 `assets.rml` 未指定 `assetId` | 靜態查核 | `assets.rml` 第 3～19 行 |
| Android 新引擎以 `uniqueName` 比對；用資產名稱註冊會「不套用也不報錯」 | 已合併之 C0 實測紀錄 | `apps/android-rive-spike/README.md` 第 283～299 行；`contract.ts` 第 37～44 行 |
| 現行 `uniqueName` 對照（`slot_head-1`～`slot_tail-17`）只對 SHA-256 `2c7c440c9b0eb9a2bfed986b9a8f515e32467d1906a400977d38d5dfbfb0082e` 確認過；App 載入前比對 SHA，不符即全部判 `error` 不注入 | 已合併之實作 | `contract.ts` 第 45～50 行；`SpikeC.tsx` 第 146～179、231～237 行 |
| Web 轉接層以 `asset.name`（不帶編號）比對，並逐槽回報 `requestedByRiv`／`loaded`／`missing`／`error`，不靜默 | 靜態查核 | `packages/cat-rive-web/src/slots.ts` 第 175～199、202～217 行 |
| Android 新引擎對單一資產載入失敗只寫 logcat、不通知 JS；鍵值不符時 logcat 也沒有錯誤 | 已合併之 C0 實測紀錄 | `apps/android-rive-spike/README.md` 第 301～313 行 |
| 發佈時注入的浮水印內容（額外 Artboard 與 `RiveCLIBootUp` ViewModel）是否改變 `assetId` 編號 | **未驗證** | §2.2 附帶發現第 2 點 |

**問題核心：** 同一槽位在 Web 以 `slot_head` 為鍵，在 Android 新引擎以 `slot_head-1` 為鍵，而 `-1` 是建置時隱性指派的值。只要 RML 宣告順序、資產數量、浮水印內容或 CLI 版本改變，編號就可能漂移。漂移時 Android 會靜默不換圖，畫面上卻沒有任何錯誤。

### 5.2 草案條款 R-1：17 槽位 `uniqueName` 單一真相來源

1. **在 RML 明定 `assetId`（建議）：** `assets/rive/shinuan-cat-rml/assets.rml` 的 17 個 `referenced` `ImageAsset` 依契約 §3.1 順序明寫 `assetId="1"`～`"17"`，讓 `uniqueName` 由原始碼決定，不再依賴建置指派。依據為 `assets.md` 第 91～100 行（**僅文件所載、未實測**；第 2a 單須先以擴充版 probe 驗證「明寫 `assetId` 在發佈加浮水印後仍保留」）。
2. **契約 §3.1 表格新增兩欄：** `assetId`（1..17）與 `uniqueName`（`slot_head-1`～`slot_tail-17`，規則為 `<槽位名稱>-<assetId>`）。槽位名稱、`assetId`、`uniqueName` 三者一起鎖定，任何異動都屬契約變更。
3. **程式唯一常數：** 由 `@shinuan/cat-compositor`（現有 `SLOT_NAMES` 的單一真相來源）或 `@shinuan/cat-rive-bridge` 匯出 `SLOT_ASSET_IDS`／`slotUniqueName()`（放在哪個套件待第 2a 單 Design 決定）。`apps/android-rive-spike/src/contract.ts` 現有的字面值 `slotUniqueName()`（第 48～50 行）改由 `check-contract` 與公開匯出逐項比對，不得各自推算。
4. **各端鍵值規則寫入契約：** Web（`@rive-app/webgl2` `assetLoader`）以 `asset.name` 比對；Android 新引擎以 `uniqueName` 比對；iOS 待 Phase C 實測後補入。三端鍵值都由同一份常數產生。

### 5.3 草案條款 R-2：換圖失敗偵測（消除靜默失敗）

| 階段 | 檢查 | 失敗處理 |
| --- | --- | --- |
| **建置期**（`scripts/rive-build.mjs` 延伸） | (a) `rive inspect --json --all` 解析 `ImageAsset`：`referenced` 恰 17 個，名稱與 `assetId` 與 R-1 常數逐一相同；(b) 建置輸出目錄的 sidecar 檔恰為 `slot_<…>-<assetId>.png` 17 個（依 `assets.md` 第 85 行，**僅文件所載、未實測**）；(c) 不得出現契約外的 `referenced` 資產 | 任一不符即 exit 非 0，不得複製產物到 `assets/rive/` |
| **載入前**（各端） | `.riv` SHA-256 與鎖定值相同（R-3）；槽位圖片存在且 PNG 結構有效（沿用 Web `validatePngDetailed`、Android 原生 `checkPng`） | SHA 不符時全部槽位判 `error` 且不注入（沿用 `SpikeC.tsx` 第 171～173 行行為）；單一槽位失敗回報 `missing`／`error` 並附原因 |
| **載入後**（各端） | Web：`finalize()` 要求 17 槽皆 `requestedByRiv: true` 且 `status: 'loaded'`（`chest_ruff` 短毛可為 `fallback`）；Android：每個交給 Runtime 的鍵值都要有 logcat `Image '<鍵值>' registered`，且不得有解碼失敗紀錄（沿用 README 第 313 行既有交叉核對） | 任一不符即判換圖失敗，且須在 UI 或日誌明確呈現，不得只靠肉眼 |
| **測試期** | 單元測試鎖定 R-1 常數與契約表格一致；E2E／實機以像素探針確認至少 1 個高對比槽位實際換圖 | 測試失敗即阻擋合併 |

### 5.4 草案條款 R-3：`.riv` SHA-256 校驗機制

1. **建置產物 manifest：** `scripts/rive-build.mjs` 在 `--publish` 成功後輸出 manifest（建議路徑與格式由第 2a 單 Design 決定，例如 `assets/rive/shinuan_cat_core.manifest.json`），內容至少包括：`file`、`sha256`、`size`、`riveCliVersion`、`watermarked`（依 `rive.log` 是否出現 `watermarked:` 判定）、`signed`（依是否出現 `writing unsigned riv` 判定）、17 槽 `{ name, assetId, uniqueName }`，以及 12 個 VM 屬性 `{ name, type }`。
2. **鎖定與比對：**
   - 程式內的 SHA 鎖定值（取代 `apps/android-rive-spike/src/contract.ts` 第 46 行與 `apps/rive-web-spike/README.md` 第 20 行的手寫值）一律由 manifest 產生或由測試逐字比對，不得只在一處手改。
   - 有多份 `.riv` 副本時（例如 Android `res/raw`），建置與 `verify` 須檢核所有副本 SHA-256 一致；本 Spike 的 `checkRivPair()`／`judgeSha256Match()`（`scripts/rive-databind-probe.mjs` 第 43～48、82～89 行，fail-closed）可作為參考實作。
3. **啟動期與測試期核對：**
   - Android：沿用現行「載入前原生計算 SHA，不符即不注入」（`SpikeC.tsx` 第 231～237 行）。
   - Web：是否在正式執行期也計算 SHA-256（需 `crypto.subtle`，會增加載入時間）或只在測試期核對，待 PO 裁決（P-10）。
   - `node scripts/check-shinuan-integrity.mjs` 或對應單元測試核對 manifest 與實際檔案的 SHA 一致。
4. **fail-closed 原則：** SHA 缺漏、格式錯誤或不一致，一律判失敗，不得預設通過（沿用 `#163` 規範）。

### 5.5 ADR-004 拍板後需同步修訂之檔案清單（供第 2a／2b 單派工參考，不在本單授權範圍）

| 類別 | 檔案 | 預計修訂內容 |
| --- | --- | --- |
| 正式契約 | `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` | §3.1 新增 `assetId`／`uniqueName` 欄與各端鍵值規則；§3.2「12 個標準 Input」改為「`CatMainVM` 12 個 ViewModel 屬性」（名稱、值域、資料來源不變）；§4 第 3 點與 §5 `TC-B2-01`～`TC-B2-04` 的驅動用語改為 VM 屬性；新增 R-2／R-3 條款 |
| 相關規格（須逐一確認是否引用 Input 用語） | `docs/specs/PHASE-B-SPEC-MAP.md`、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md` | 用語同步（本 ADR 撰寫時未逐行查核，列為待確認） |
| 決策文件 | `docs/decisions/ADR-001-animation-engine-rive.md` | 是否補註「狀態機驅動改採 Data Binding（見 ADR-004）」，待 PO 裁決（P-13） |
| Rive 原始碼與產物 | `assets/rive/shinuan-cat-rml/scene.rml`、`assets/rive/shinuan-cat-rml/assets.rml`、`assets/rive/shinuan_cat_core.riv`（＋manifest） | VM 遷移、明寫 `assetId`、重建 |
| 建置腳本 | `scripts/rive-build.mjs`（＋其單元測試） | 結構計數斷言、`inspect` 槽位檢核、manifest 輸出 |
| 橋接常數與換算 | `packages/cat-rive-bridge/src/constants.ts`（`CAT_MAIN_SM_INPUTS` 等）、`packages/cat-rive-bridge/src/state-machine.ts`（只調整命名或型別，不改換算邏輯）、`packages/cat-compositor/src/constants.ts`（`SLOT_NAMES` 旁加 `assetId`） | VM 屬性契約常數、槽位 `assetId`／`uniqueName` |
| Web 轉接層 | `packages/cat-rive-web/src/inputs.ts`、`index.ts`、`types.ts`、`runtime-webgl2.ts`、`slots.ts`、`README.md` | 由 `stateMachineInputs` 改為 `viewModelInstance`；契約比對改為 VM 屬性 |
| Android Spike | `apps/android-rive-spike/src/contract.ts`、`SpikeC.tsx`、`README.md`、`scripts/`（`prepare-assets.ts`、`spike-c*.ts`） | VM 綁定、`uniqueName`／SHA 改由公開匯出產生 |
| Web Spike | `apps/rive-web-spike/README.md`、`e2e/`（既有 ac 系列中依賴 Inputs 的部分） | SHA 值與驅動方式 |
| 單元測試 | `tests/unit/` 中針對上述套件與腳本的測試 | 隨實作更新 |

> 上表檔案路徑除已在本 ADR 引用行號者外，第 2a 單 Design 須再以實際檔案核對，不得直接視為完整清單。

---

## 6. 決策（PO 2026-12-08 核准）

PO 已依第 8 節 P-01、P-02、P-09 核准下列建議：

1. 採 **方案 A（全量 RML Data Binding 遷移）**，正式廢止 `CatMainSM` 的 State Machine Inputs；方案 C（legacy backend）僅作書面例外的緊急退路，方案 D 否決。
2. 第 2 單依 §4 拆成第 2a 單（遷移與契約）及第 2b 單（`#122` C1／C4／C6 補驗），第 2a 單以擴充版 probe 開場並適用 §3.4 退路條件。
3. `#120` 採 §5 的 R-1（RML 明定 `assetId`）、R-2（建置期＋載入前後＋測試期換圖失敗偵測）、R-3（manifest＋SHA fail-closed）。

---

## 7. 風險與緩解

| # | 風險 | 證據等級 | 緩解 |
| :---: | --- | --- | --- |
| 1 | Boolean／Trigger／BlendState／非 `equal` 運算子在某一端失效 | 未實測 | 第 2a 單以擴充版 probe 先行；§3.4 退路 |
| 2 | `problems` 不檢查 Bindable／Comparator 配對，`verify` 全綠仍可能藏錯 | 僅文件所載 | §4.2 第 3 點結構計數與配對斷言＋三端執行期回歸 |
| 3 | 浮水印使每次載入先播約 2 秒 Rive 啟動畫面，影響桌寵與懸浮窗體驗；也可能影響資產編號與 VM 清單 | 實測（probe）／推定（正式 `.riv`） | 交 PO 評估帳號方案（P-06）；R-1 明定 `assetId`；契約比對允許或排除浮水印 VM `RiveCLIBootUp` 須明文規定 |
| 4 | Trigger 在 2026 年 10 月前的 Runtime 只在寫入值非 0 時觸發 | 僅文件所載 | `BindablePropertyTrigger propertyValue="1"`；擴充版 probe 實測 |
| 5 | 216 個條件人工改寫易錯 | 推定 | 確定性產生器＋結構計數斷言 |
| 6 | Android 新引擎對資產失敗與鍵值不符靜默 | 已合併實測紀錄 | §5.3 R-2 |
| 7 | iOS 與 Kotlin 原生懸浮窗未涵蓋 | 未實測 | 列入 Phase C 相關任務；本 ADR 不宣稱三端以外平台可行 |
| 8 | Android 渲染退回 4x MSAA（logcat W 訊息） | 實測（僅觀察） | 第 2b 單或效能任務另行量測，不在本 ADR 定案 |

---

## 8. 待 PO 裁決事項

| 編號 | 事項 | 選項（不代表已定案） | PO 裁決（2026-12-08） |
| --- | --- | --- | --- |
| **P-01** | 是否接受方案 A，並廢止 `CatMainSM` State Machine Inputs | A（建議）／B／C 作主路徑 | 採方案 A：全量 RML Data Binding 遷移（產生器自動轉換），廢止 `CatMainSM` State Machine Inputs |
| **P-02** | 第 2 單是否依 §4.1 拆為 2a／2b | 拆分（建議）／維持 D1 原「第 2 單」一張 | 拆分為第 2a 單（遷移與契約修訂）／第 2b 單（`#122` C1／C4／C6 S21 補驗） |
| **P-03** | ViewModel 命名（暫定 `CatMainVM`）與屬性名沿用 12 個 Input 名稱；契約用語「Input」改為「ViewModel 屬性」 | 沿用名稱（建議）／另定 | ViewModel 名稱 `CatMainVM`，12 個屬性沿用原 Input 名稱；契約用語「Input」改為「ViewModel 屬性」 |
| **P-04** | `isHealthCritical` 在 `.riv` 內 0 處被引用（只由渲染層換算表情），遷移後是否仍保留為 VM 屬性 | 保留以維持契約 12 項對等（建議）／移出 `.riv` 契約 | 保留 `isHealthCritical` 為 VM 屬性，維持契約 12 項對等 |
| **P-05** | 索引類屬性（`coreAnimIndex` 等）型別：沿用 Number（已實測）或改用 Enum／Integer（未實測） | Number（建議）／Enum／Integer | 索引類屬性型別沿用 Number |
| **P-06** | Rive 浮水印啟動畫面（約 2 秒）：升級帳號方案或接受；屬商業與成本決策 | 由 PO 決定 | **暫緩**：PO 須先在手機上看到 App 成品再決定是否購買 Rive 付費方案（對應 Issue `#140`）；不擋開發 |
| **P-07** | 派工包「約 220 處轉換條件」與實際計數 216 個條件／228 條轉換（214 條有條件）不同；第 2a 單驗收是否以 216 為精確基準 | 以 216 為準（建議）／保留概數 | 第 2a 單驗收以 216 個轉換條件為精確基準，增減須說明原因 |
| **P-08** | 派工包與 D2 寫「`--publish`（本機簽章）」，實際日誌為 `writing unsigned riv`（零腳本專案的正確行為）；是否更正後續派工用語 | 更正為「`--publish`（零腳本專案寫出未簽章 `.riv`）」（建議）／維持 | 後續派工用語更正為「`--publish`（零腳本專案寫出未簽章 `.riv`）」 |
| **P-09** | `#120` 鍵值策略 | R-1 RML 明定 `assetId`（建議）／執行期由 Runtime 讀取 `uniqueFilename` 動態對照／改用 `ViewModelPropertyAssetImage` 換圖（僅文件所載、未實測） | 採 R-1：`assets.rml` 17 個 referenced 資產明寫 `assetId` 1～17（第 2a 單須先實測加浮水印後仍保留） |
| **P-10** | Web 正式執行期是否強制計算 `.riv` SHA-256 | 只在測試期核對／執行期也強制核對 | Web 只在建置／測試期核對 `.riv` SHA-256，另以「檔名帶版本號」防止瀏覽器快取舊檔；Android 維持載入前原生核對 |
| **P-11** | Trigger 退路（若擴充版 probe 失敗）是否允許改為 Number 序號或改由 Rive 內部計時；後者會影響契約 §3.2「渲染層每 3～6 秒隨機觸發」 | 由 PO 屆時裁決 | 屆時再裁：Trigger 擴充版 probe 若失敗，第 2a 單暫停並附實測結果呈 PO |
| **P-12** | 是否保留 legacy backend 作書面例外的緊急退路（H1 已裁定不得作為驗收依據） | 保留為例外選項／完全排除 | 保留 legacy backend 為須 PO 具名書面特准的緊急例外；不得作驗收依據（H1 不變） |
| **P-13** | `ADR-001` §3 所寫「Image Data Binding／`FileAssetDelegate`」換圖用語是否補註，以區分「referenced asset 注入」與「ViewModel 圖片屬性」兩種機制 | 補註／維持 | `ADR-001` 換圖用語補註，區分「referenced asset 注入」與「ViewModel 圖片屬性」 |

---

## 9. 未涵蓋與限制聲明

- 本 Spike 只實測 **Number 屬性＋`equal` 條件＋`duration="0"`＋單一 Layer**；其餘能力於本 ADR 皆已標示「僅文件所載、未實測」或「推定」。
- 「Rive CLI 文件所載」指本機 `C:\Users\Joy\.rive\versions\1.12.0\docs\` 下的檔案（`rive docs <topic>` 的內容）。撰寫者以唯讀方式閱讀，未執行任何 `rive` 指令。開工前預查紀錄見 Dropbox `dev/blocked-questions.md` §〇（Manager 執行）。
- 三端實測數據取自 Developer／Manager 產出的證據檔，屬開發自測，**不等於獨立 QA 驗收**。
- 本 ADR 未讀取 `#122` 階段 C 派工包與 C0 原始報告；涉及 C1／C4／C6 定義處已註明以原定義為準。

---

## 10. PO 拍板確認紀錄

- [x] P-01：採方案 A：全量 RML Data Binding 遷移（產生器自動轉換），廢止 `CatMainSM` State Machine Inputs
- [x] P-02：第 2 單拆為 2a（遷移與契約修訂）／2b（`#122` C1／C4／C6 S21 補驗）
- [x] P-03：ViewModel 名稱 `CatMainVM`，12 個屬性沿用原 Input 名稱；契約用語「Input」改為「ViewModel 屬性」
- [x] P-04：保留 `isHealthCritical` 為 VM 屬性，維持契約 12 項對等
- [x] P-05：索引類屬性型別沿用 Number
- [ ] P-06：暫緩（PO 須先在手機看到 App 成品再決定是否購買 Rive 付費方案；對應 Issue `#140`；不擋開發）
- [x] P-07：第 2a 單驗收以 216 個轉換條件為精確基準，增減須說明原因
- [x] P-08：後續派工用語更正為「`--publish`（零腳本專案寫出未簽章 `.riv`）」
- [x] P-09：採 R-1：`assets.rml` 17 個 referenced 資產明寫 `assetId` 1～17（第 2a 單須先實測加浮水印後仍保留）
- [x] P-10：Web 只在建置／測試期核對 `.riv` SHA-256，另以「檔名帶版本號」防止瀏覽器快取舊檔；Android 維持載入前原生核對
- [ ] P-11：屆時再裁（擴充版 probe 若 Trigger 失敗，第 2a 單暫停並附實測結果呈 PO）
- [x] P-12：保留 legacy backend 為須 PO 具名書面特准的緊急例外；不得作驗收依據（H1 不變）
- [x] P-13：`ADR-001` 換圖用語補註，區分「referenced asset 注入」與「ViewModel 圖片屬性」
- [x] 核准本 ADR 由 `PROPOSED` 改為 `ACCEPTED`（2026-12-08；P-06 暫緩、P-11 屆時再裁）

裁決來源：`SHINUAN-SPIKE-RIVE-DATABINDING-01\po-decisions.md` D9；文件定案：Issue `#168`

---

## 11. 勘誤紀錄

### E-1（2026-12-08）擴充版 probe 的 Android 端移至第 2b 單

- **發現者：** AI Manager（Claude Code），在 `#169` 派工時核對發現；PO 2026-12-08 指示補記。
- **矛盾：** §4.1 把第 2a 單定為「主要在 PC／Web 驗證，可在 S21 不在線時推進」，而且 `apps/android-rive-spike` 的修改排在第 2b 單；但 §4.2 第 1 點要求第 2a 單的擴充版 probe「RML／Web／Android 三端各有證據」。Android 端的 probe 程式位於 `apps/android-rive-spike`，所以第 2a 單照 §4.1 的範圍做不到 §4.2 第 1 點。這是本 ADR 撰寫時的疏漏。
- **處理（PO 2026-12-08 接受）：**
  1. 第 2a 單（`#169`）：擴充版 probe 只做 RML 與 Web 兩端；任一失效仍依 §3.4 暫停回報 PO（與 `#169` 任務 `po-decisions.md` D1 第 2 點一致）。
  2. 第 2b 單（`#170`）：**第一步**在 S21 `experimental` backend 執行 §4.2 第 1 點的 Android 端擴充版 probe；通過後才進行 `SpikeC` 改寫與 C1／C4／C6 補驗。任一項失效即依 §3.4 暫停回報 PO。
- **殘餘風險：** Android 端若有能力失效，要到第 2b 單才會發現，屆時第 2a 單已合併的 `.riv` 或寫入層可能需要回頭修正。Number＋`equal` 路徑已在 S21 實測可行（§2.4），評估機率不高，但不是零。
- **未變更：** P-01～P-13 的裁決內容與 §4.2 其他門檻都不變。
