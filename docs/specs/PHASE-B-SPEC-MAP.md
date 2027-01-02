<a id="top"></a>

# 拾暖伴伴（SHINUAN）Phase B 規格拆解地圖（B1 ～ B4）

> **導覽：** [← 回到規格入口](README.md#phase-b) ｜ [Master PRD v2.1.45](../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) ｜ [ROADMAP](../../ROADMAP.md) ｜ [Phase A 規格拆解地圖](PHASE-A-SPEC-MAP.md)

- **文件性質：** Phase B（Renderer Proof of Concept，Sprint 4）工程拆單地圖與跨平台驗收藍圖
- **對應基準：** [Master PRD v2.1.45](../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md)（§4.1、§4.3、§5.2、§7 Phase B、§8.A～§8.D）
- **定案設計依據：**
  - [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md)（2D 粉彩 12 零件拆圖 ＋ 3 層動態著色 ＋ 渲染雙鐵律）
  - [PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md)（手機 9:19.5 UI/UX ＋ Android 桌面 App 方塊跳台系統）
  - [ADR-001 動畫引擎 Rive](../decisions/ADR-001-animation-engine-rive.md) ｜ [ADR-002 雙平台原生橋接](../decisions/ADR-002-mobile-native-bridge-architecture.md) ｜ [ADR-006 Phase B 垂直切片交付策略](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)
  - [ADR-007 領養資料來源改為執行期 Game Core，與 R1 本機持久化](../decisions/ADR-007-adoption-live-source-and-r1-persistence.md) ｜ [ADR-008 Android 原生背景像素合成（GitHub 歷史版本，需連網）](https://github.com/blissjoy/shinuan/blob/f3d26c1b866fc04dfe72f13d01010e1ab1ea81d9/docs/decisions/ADR-008-android-native-background-compositor.md)
- **前置門檻：** 原則上待 **Phase A（`SHINUAN-S0-01` ～ `SHINUAN-S4-03`）封版**、且 `PetViewModel` 與 `packages/game-core` 通過 `TC-01`～`TC-10`／`TC-MH-01`～`TC-MH-12` 後正式開工；惟 **B1 美術產圖與 3 層著色離線試跑** 不依賴手機原生環境，可先行推進。
- **追蹤原則：** 全 Phase B 共 **4 大工項 × 6 張精簡施工小單（`SHINUAN-B1-01` ～ `SHINUAN-B4-01`）**，比照 Phase A 落實拾戰 `P-08 v0.3`、`GOV-003 v0.1`、`MOS v0.3`（1 單 = 1 Issue + 1 Branch + 1 PR + 獨立 Code Review → 獨立 QA + PO R3-A 合併）。

- **PO 裁決同步註記：** 依 PO 2026-12-04 裁決（`SHINUAN-STRATEGY-01` S1／S2，見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)），已於 Master PRD v2.1.32 同步。S2：iOS 排在最後做（不是取消），Phase B 結案不必等 iOS；因此 `SHINUAN-B3-02` 標「排最後」、`SHINUAN-B4-01` 標「已由垂直切片部分取代」，下列依賴圖與封版條件已同步。

---

## 快速跳轉目錄

- [一、4 大工項 × 6 張小單大綱總覽](#overview)
  - [B1｜2D 粉彩資產管線與 3 層動態合成器（2 單）](#b1)
  - [B2｜Rive 共用 2D 骨架動畫與渲染雙鐵律（1 單）](#b2)
  - [B3｜雙平台原生橋接與 Android 桌面跳台 PoC（2 單）](#b3)
  - [B4｜9:19.5 靜態 UI Prototype 與 Phase B 結案（1 單）](#b4)
- [二、Phase B 絕對紅線與 Phase C／D 邊界守則](#boundaries)
- [三、Phase B 封版結案門檻](#closeout)

---

<a id="overview"></a>

## 一、4 大工項 × 6 張小單大綱總覽

```text
（依 PO 2026-12-04 裁決，已於 Master PRD v2.1.32 同步：B3-02 排最後、不阻擋 B4-01／Phase B 結案）
SHINUAN-B1-01（12 零件＋5 遮罩透明資產與後製腳本）
   └──▶ SHINUAN-B1-02（3 層動態預合成器＋7 圖層換裝相容驗證）
           └──▶ SHINUAN-B2-01（Rive 共用骨架 .riv ＋ 6 支 P0-B 動作 ＋ 渲染雙鐵律）
                   ├──▶ SHINUAN-B3-01（RN 宿主 ＋ Android Kotlin 懸浮窗與 Virtual Perch Grid 跳台 PoC）──▶ SHINUAN-B4-01（9:19.5 四大頁面固定 Mock 靜態 UI Prototype ＋ Phase B 結案報告；已由垂直切片部分取代）
                   └──▶ SHINUAN-B3-02（iOS SwiftUI WidgetKit ＋ App Groups 快照／App Intents Dry-Run Mock 佇列與三端一致性；排最後，不再是 B4-01 前置）
```

<a id="b1"></a>

### B1｜2D 粉彩資產管線與 3 層動態合成器
- **設計依據：** [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md) §1～§3、§5～§6；[ADR-001](../decisions/ADR-001-animation-engine-rive.md) §3
- **核心目的：** 跑通 1 隻測試貓（`flat_face` 加菲）完整 12 零件透明 PNG 資產與 `< 20 ms` 3 層動態預合成管線，驗證單套底圖即可乾淨呈現粉彩多毛色、重點色／虎斑／三花柔邊花色與純白防發灰效果。
- **包含小單：**
  - **`SHINUAN-B1-01`（前置：無，可與 Phase A 平行先跑）— 測試貓 12 零件 ＋ 花色遮罩透明資產包與自動化後製腳本**
    - **核心交付：**
      1. 依 §5.2～§5.5 產出 Step 0 灰階總基準（`Ref B`）、12 組測試貓零件（`head`、`ear_L/R`、`eye_socket_L/R`、`eye_iris` 雙層、`eyelid_expr`×5 獨立 `1024×1024` 單件鎖定 `eye_socket` `1.0x`、`nose`、`mouth_expr`×4、`whiskers`、`body_torso`、`arm_L/R`＋`paw_pad`〔含選配 `mottle_mask`〕、`leg_L/R`、`tail`、選配長毛 `chest_ruff`）與頭／身柔邊遮罩（`M1`～`M5`）。
      2. 建立 §6 自動化無損後製腳本：純白底外圍 Flood-Fill 柔邊去背＋強制 `Saturation = 0`＋亮度校準 `L ∈ [0.58, 0.94]`、線稿 Color-to-Alpha 反預乘還原暖深棕 `#3A281E`（並清理極微弱背景雜訊以免撐大 `contentBBox`）、綠幕（`eye_socket`/`pupil_highlight`）HSV 去背去綠邊、`ear_pair`/`arm_pair`/`leg_pair`/`eye_socket` 依中線切分獨立左右件，並於 `manifest.json` 輸出全件 `contentBBox` 與 `targetAnchor`。
    - **驗收門檻：** 全套產物皆為 `1024×1024` 32-bit RGBA 透明 PNG、符合 `<part_id>__<variant_id>__<layer>.png` 命名規範、`fur_base` 與 `linework` 輪廓對齊誤差 `< 1%`、5 款 `eyelid_expr` 與 `eye_socket` `1.0x` 吻合、且零棋盤格／殘綠邊。
    - **PO 看得到的成果：** 完整 12 零件透明資產庫與 4 色以上（奶油／海豹重點／藍灰／純白）靜態換色檢核圖（含明確檢核 Color-to-Alpha 線稿低 Alpha 羽化邊與 `ear_L/R` 粉紅耳窩 `#E8A6A0`、`mouth_expr` 粉紅舌頭 `#E67B7B` 於 4 色毛底之顯色品質）。
  - **`SHINUAN-B1-02`（前置：`SHINUAN-B1-01`）— 3 層動態預合成器與 7 大圖層換裝相容驗證**
    - **技術設計書：** [PHASE-B-RIVE-COMPOSITOR-CONTRACT.md](PHASE-B-RIVE-COMPOSITOR-CONTRACT.md#sec-2)（像素公式、快取契約與 `TC-B1-01`～`TC-B1-04`）
    - **核心交付：**
      1. 依 `ADR-001` §3 實作一次性預合成器：讀取 `PetAppearance` 與 `colorParams`，於 `< 20 ms` 內將 `fur_base × primaryHex`、`mask_<pattern> × secondaryHex`（受毛底 Alpha 裁切）、永不染色 `linework` 合成為最終 12 張乾淨 RGBA 零件圖；鼻頭／肉球／虹膜獨立染色，保留純白高光點與左右眼獨立色（支援藍金異色瞳）。
      2. 覆蓋 7 大外觀圖層相容組合測試（含重點色、虎斑、賓士白、三花／玳瑁無重疊雙色塊、星空微光、純白防發灰）。
    - **驗收門檻：** 預合成耗時 `< 20 ms`（基準測試實測）、線稿層 0 像素受毛色染色汙染、純白 `#FAF6F0` 不發灰、異色瞳左右眼色獨立正確；**並延續驗證 Color-to-Alpha 線稿低 Alpha 羽化邊與淺粉紅區（`ear_L/R` `#E8A6A0`、`mouth_expr` `#E67B7B`）於 4 色以上毛底之顯色不過淡、無異常亮邊**。
    - **PO 看得到的成果：** 任選基因參數即時輸出零接縫粉彩零件組，直接對接 Rive 槽位。

[↑ 回到頂部目錄](#top)

---

<a id="b2"></a>

### B2｜Rive 共用 2D 骨架動畫與渲染雙鐵律
- **設計依據：** [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md) §4；[PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md) §4；[ADR-001](../decisions/ADR-001-animation-engine-rive.md)
- **核心目的：** 交付全品種共用之單一 `.riv` 骨骼動畫檔，落實 PoC 驗證鎖定的兩大渲染鐵律與多軌互動狀態機。
- **包含小單：**
  - **`SHINUAN-B2-01`（前置：`SHINUAN-B1-02`）— Rive 共用骨架（`.riv`）、6 支 P0-B 動作、8 種尾巴軌與雙渲染鐵律驗證**
    - **技術設計書：** [PHASE-B-RIVE-COMPOSITOR-CONTRACT.md](PHASE-B-RIVE-COMPOSITOR-CONTRACT.md#sec-3)（`ShinuanCatRoot` 槽位命名、`CatMainSM` 之 `CatMainVM` ViewModel 屬性契約、44 槽 `assetId`／`uniqueName` 與 `TC-B2-01`～`TC-B2-03`；依 [ADR-004](../decisions/ADR-004-rive-data-binding-migration.md)，狀態機改由 Rive Data Binding（ViewModel）驅動）
    - **核心交付：**
      1. 建立 §4.1 單一 2D 骨架樹（`root` → `pelvis` → `tail_1..3` / `leg_L/R` / `torso` → `arm_L/R` / `neck` → `head` → `ear_L/R` / `eye_clip_L/R` / 五官前向視差層 / `status_icon_anchor`），以 `referenced` `ImageAsset`（RML 明寫 `assetId` 1..44）注入零件槽位（Web 以 `asset.name`、Android 以 `uniqueName` 為鍵），並以 Rive Data Binding（`CatMainVM`）驅動狀態機。
      2. 完成 Track 1 主動作（嚴格對齊 `Master PRD v2.1.45` §7 與 §8.B.3：Phase B 僅交付 **6 支 P0-B 動作：`idle`、`walk`、`sit`、`sleep`、`eat`、`pet`**）、Track 2 獨立尾巴軌（8 種情緒狀態）、眼球偏移追蹤 ViewModel 屬性（`lookX`／`lookY`，`±6px`～`±9px`）與摸頭彈性傾斜（Spring Physics）。
      3. 提供渲染層本地移動過渡節點（`jump_prep`、`jump_air`、`land_squash`、`turn_25d_parallax`），嚴格區隔於 `Master PRD v2.1.45` §8.B.3 `AnimationId` 正式枚舉（`run_chase` 自 v2.1.34 起為正式 `AnimationId`，`jump_prep`／`jump_air`／`land_squash` 列為 §8.B.1-B 移動演出）。（**階段歸屬澄清：** 依唯一正式規格 `Master PRD v2.1.45` §8.B.3，`drag`、`drop`、`landing` 屬 **Phase C P1 進階動畫**，`cat_loaf`、`play` 亦屬 Phase C；Phase B 懸浮窗若需驗證拖曳手勢僅採本地手勢／物理座標追蹤，**不將正式 `AnimationId=drag` 列入 Phase B 動畫交付**；若衍生設計文件文字提及 P1 `drag`，衝突時一律以 Master PRD 為準。）另依 `Master PRD v2.1.45` §8.B.1-B，提供三項側走移動演出（屬 L2 物理與 L3 播放，不是 `AnimationId`，§8.B.3 之 24 支不因此增減）：`turn_to_side`（走路前由正面轉為側面：蓄力、小跳轉身、側面蹲伏落地、站穩；四段依序 `350`／`450`／`350`／`350 ms`，共 `1,500 ms`，期間不移動）、`side_walk`（側面走路循環；步伐快慢依實際移動速度調整；移動速度與走路總時間沿用既有規則）、`turn_to_front`（走路停下後由側面轉回正面；`450 ms`，期間不移動）。
    - **驗收門檻：**
      - **鐵律 A 必過：** 眼皮 100% 採眼眶 Clipping Path ＋ `#3A281E` 上眼皮線稿，於重點色／虎斑／三花貓臉上絕無單色塊遮蓋額頭（「眉毛貼膠帶」破綻）。
      - **鐵律 B 必過：** 左右轉身採 2.5D 球面視差（`turnDir ∈ [-1, +1]`），`scaleX` 永不壓扁歸零翻面，且藍金異色瞳（左藍右金）轉身後左右眼色不對調。
      - `packages/game-core` 零修改、`AnimationId` 枚舉零新增，且正式動畫交付嚴格限縮於 6 支 P0-B。
    - **PO 看得到的成果：** 單一 `.riv` 檔可流暢播放 6 支 P0-B 動作、獨立搖尾、追手指與 2.5D 立體轉身，且切換任何毛色均零破綻。

[↑ 回到頂部目錄](#top)

---

<a id="b3"></a>

### B3｜雙平台原生橋接與 Android 桌面跳台 PoC
- **設計依據：** [ADR-002](../decisions/ADR-002-mobile-native-bridge-architecture.md) §2～§4；[PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md) §3～§5.1
- **核心目的：** 驗證 React Native、Android Kotlin 透明懸浮窗與 iOS SwiftUI Widget 三端唯讀消費同一份 `PetViewModel`，並跑通零無障礙權限合規之 Android 桌面 App 方塊跳台物理。
- **包含小單：**
  - **`SHINUAN-B3-01`（前置：`SHINUAN-B2-01` ＋ Phase A `PetViewModel` 契約）— React Native 宿主骨架 ＋ Android Kotlin 懸浮窗與 Virtual Perch Grid 跳台 PoC**
    - **技術設計書：** [PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md](PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md#sec-1)（Virtual Perch Grid JSON Schema、Headless JS Mock Event 契約與 `TC-B3-01`～`TC-B3-02`）
    - **核心交付：**
      1. 建立 React Native 宿主專案接入 `@rive-app/react-native` 與唯讀 `PetViewModel`（先接固定 Mock／Phase A Core Snapshot 驗證）。
      2. 建立 Android Kotlin `ForegroundService` ＋ `WindowManager` 透明懸浮窗（`RiveAnimationView` 繼承 `TextureView`、`PixelFormat.TRANSLUCENT`、視窗緊貼貓咪容器邊界動態位移使窗外透明區天然穿透點擊〔避免 Android 12+ 不受信任觸控封鎖〕、全時 `FLAG_NOT_FOCUSABLE` 不搶鍵盤焦點、螢幕熄滅自動暫停釋放防耗電）。
      3. 實作桌面 **Virtual Perch Grid（App 方塊跳台系統）**：內建 `4×5`／`4×6`／`5×6` 格線＋頂部 Widget＋底部 Dock、5 秒半透明拖拉校正、單向穿過拋物線跳躍、窄方塊防走空（寬 `< 1.35×` 身寬禁長距水平走步）、本地拎起拖曳手勢物理與落地彈性回彈；高空掉落（`> 25%` 螢幕高）於 Phase B **僅驗證短生命週期 Headless JS 喚醒流程與記憶體內 Mock／Snapshot 事件回呼**（**嚴禁於 Phase B 呼叫正式 `GameEngine.dispatch(TriggerLanding)`、不得改變真實遊戲數值、不得寫入任何存檔**；`ADR-002` §3 所述完整 `GameEngine.dispatch` 接線與持久化留待 **Phase C**）。
    - **驗收門檻：**
      - `AndroidManifest.xml` **嚴格零 `BIND_ACCESSIBILITY_SERVICE`／無障礙權限宣告**。
      - 懸浮窗外圍透明區正常穿透點開底層 App；全時維持 `FLAG_NOT_FOCUSABLE`。
      - Android 懸浮窗消費之 `PetViewModel`（含 `behavior.iconIds`）與 RN 主畫面 100% 一致，UI／Kotlin 層零自算需求衰退或健康公式；高空掉落測試僅走 Mock／記憶體內回呼，零真實 `GameEngine.dispatch` 與零存檔寫入。
    - **PO 看得到的成果：** 實機／模擬器 Android 桌面上粉彩貓咪會在 App 方塊與 Dock 間拋物線跳躍停靠、可摸頭追指、可拎起掉落且不擋滑手機。
  - **`SHINUAN-B3-02`（排最後；依 PO 2026-12-04 裁決（`SHINUAN-STRATEGY-01` S1／S2，見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)），已於 Master PRD v2.1.32 同步。前置：`SHINUAN-B2-01` ＋ Phase A `PetViewModel` 契約）— iOS SwiftUI `WidgetKit` ＋ `App Groups` 快照、`App Intents` Dry-Run Mock 佇列與三端一致性驗證**
    - **技術設計書：** [PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md](PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md#sec-2)（`widget-snapshot.json` Schema、`App Intents` Dry-Run Mock 佇列契約、4 組三端一致性夾具與 `TC-B3-03`～`TC-B3-04`）
    - **核心交付：**
      1. 啟用 `App Groups`（`group.com.shizhan.shinuan`），由主 App 遵循「先寫版本化預合成靜態貓咪 PNG → 再原子發布 `widget-snapshot.json`」並呼叫 `WidgetCenter.shared.reloadAllTimelines()`。
      2. 實作 SwiftUI `WidgetKit` Timeline Provider 唯讀展示貓咪外觀、四大血條與狀態圖示（🐟／💧／❤️／💢／💤／🏥 與 Care Pause 標誌）。
      3. 依 `Master PRD v2.1.45` §5.2 驗證 iOS `App Intents` 快捷操作佇列通道（採與 Android Headless JS Mock 對稱之 **Dry-Run Mock 佇列**：寫入 `pending-widget-mock-commands.json` 並標記 `dryRunMockOnly: true`，主 App 讀回並於記憶體內驗證 `commandId` 去重與回呼，**嚴禁呼叫正式 `GameEngine.dispatch` 或寫入真實存檔**）。
      4. 針對同一份標準 `PetViewModel` 測試夾具執行三端（RN / Android Overlay / iOS Widget）顯示一致性檢核。
    - **驗收門檻：** Swift Extension 零重寫任何遊戲數值公式；三端顯示之 `animationId`、`tailState`、`iconIds`、外觀、四數值與 `display` 全欄位 100% 一致；`App Intents` 僅驗證 Dry-Run Mock 佇列跨行程通訊（`persistedToStorage: false`），正式寫入 `pending-widget-commands.json` 並搭配 SQLite 單一交易原子冪等落盤依 `ADR-002` §4 / `ADR-003` 留待 **Phase C** 實作。
    - **PO 看得到的成果：** iOS 桌面小工具與 Android 懸浮窗、主 App 呈現完全一致的粉彩貓咪與狀態圖示，並提前跑通 iOS `App Intents` ＋ `App Groups` 跨行程通道。

[↑ 回到頂部目錄](#top)

---

<a id="b4"></a>

### B4｜9:19.5 靜態 UI Prototype 與 Phase B 結案
- **設計依據：** [PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md) §1～§2、§5.1；[Master PRD v2.1.45](../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) §7 Phase B、§8.D
- **核心目的：** 驗證手機 9:19.5 四大核心頁面的視覺版面、動線、非文字陪伴體驗與雙平台開通教學，並正式彙整 Phase B 驗收報告。
- **包含小單：**
  - **`SHINUAN-B4-01`（前置：`SHINUAN-B3-01`；已由垂直切片部分取代，依 PO 2026-12-04 裁決（`SHINUAN-STRATEGY-01` S1／S2，見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)），已於 Master PRD v2.1.32 同步。不再以 `SHINUAN-B3-02` 為前置，依 S2）— 四大核心頁面固定 Mock 靜態 UI Prototype 與 Phase B 結案報告**
    - **技術設計書：** [PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md](PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md#sec-3)（9:19.5 固定 Mock 禁寫契約與 `TC-B4-01`～`TC-B4-02`）
    - **核心交付：**
      1. 基準視口 `390×844 pt`（相容安全區 Safe Area）實作四頁靜態 UI Prototype（全部採固定 Mock Data）：
         - `AdoptionScreen`（開局領養育種室：左右雙親卡片、精簡版孟德爾 `%` 預覽條與一胎 3～5 隻展示版面）。
         - `HomeScreen`（拾暖小窩：Rive 測試貓舞台、HUD 消費唯讀 `PetViewModel`、非文字圖示氣泡與底部捷徑骨架）。
         - `ShopScreen` / `ProductDetailModal`（商店清單、分類與品牌／測試標籤、商品營養成分抽屜與 3 秒探索倒數視覺骨架）。
         - `SettingsScreen`（顯示尺寸、Android 懸浮窗權限與 5 秒格線校正入口、iOS Widget 教學）。
      2. 撰寫 `docs/acceptance/PHASE-B-CLOSEOUT-REPORT.md`（逐項對照 `PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md` §5.1 驗收清單，附三端實機／模擬器截圖與效能數據，**並正式納入 Color-to-Alpha 線稿低 Alpha 羽化邊與淺粉紅區〔`ear_L/R` `#E8A6A0`、`mouth_expr` `#E67B7B`〕實機顯色驗收項**）。
    - **驗收門檻：** 全數使用固定 Mock Data，**明確不執行**真實領養寫入、帳號名額鎖定、每日簽到（`ClaimDailyCheckIn`）、`BuyItem`、背包經濟結算或 SQLite 存檔；獨立 QA 實測通過 §5.1 全部項目。
    - **PO 看得到的成果：** 手機上完整走完「領養 → 小窩 → 商店成分 → 桌面跳台／小工具」全視覺動線，準備進入 Phase C 正式接通遊戲核心與 SQLite。

[↑ 回到頂部目錄](#top)

---

<a id="boundaries"></a>

## 二、Phase B 絕對紅線與 Phase C／D 邊界守則

1. **Game Core 單一真相與零汙染：** `packages/game-core` 與 `packages/contracts` 維持純 TypeScript、零平台依賴；Phase B 渲染層本地物理過渡片段（`run_chase`、`jump_prep`、`jump_air`、`land_squash`、`turn_25d_parallax`）**嚴禁寫入或擴充 `AnimationId` 正式枚舉**。
2. **嚴禁超前實作 Phase C／D 功能：**
   - **禁止於 Phase B 實作（屬 Phase C）：** 正式 P1 動畫（`drag`、`drop`、`landing`）與 Phase C 動作（`cat_loaf`、`play`）、正式 `GameEngine.dispatch(TriggerLanding)` 指令接線與數值／存檔寫入、正式接通 `generateLitter()` 領養寫入與 R1 每日 3 胎鎖定、SQLite 存檔與遷移（`ADR-003`）、正式 iOS Widget `App Intents` 寫入 `pending-widget-commands.json` 與 SQLite 原子冪等落盤（Phase B 僅做 `pending-widget-mock-commands.json` Dry-Run Mock 佇列通道驗證）、全 6 品種完整外觀擴充。
     - 補註（#212 D19 ②）：垂直切片的 R1 每日 3 胎本機紀錄（非正式存檔）依 [ADR-007](../decisions/ADR-007-adoption-live-source-and-r1-persistence.md)（#212 D1、D2）於 Phase B 實作；正式存檔接線仍屬 Phase C。
   - **禁止於 Phase B 實作（屬 Phase D）：** 正式接通 `EconomyEngine`（`BuyItem`、`InspectProduct` 3 秒真實入帳、`ClaimDailyCheckIn`、背包消耗、Remote Config 商品熱更新）。
3. **Android 零無障礙合規紅線：** 嚴禁申請 `AccessibilityService` 讀取第三方桌面 App 座標；所有桌面跳台一律透過 Virtual Perch Grid ＋ 使用者 5 秒校正實現。
4. **渲染雙鐵律紅線：** 嚴禁眼皮單色塊蓋額頭、嚴禁 `scaleX: +1 → 0 → -1` 紙片翻面（詳見 [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md) §4.3）。
5. **拾暖既有專案紅線沿用：** 嚴禁存取 `docs/PO-step-by-step/`、嚴禁擅改 Master PRD 數值公式、嚴禁未授權安裝依賴或直推 `master`。

[↑ 回到頂部目錄](#top)

---

<a id="closeout"></a>

## 三、Phase B 封版結案門檻

須同時滿足以下全部條件，並經獨立 Code Review `APPROVED`、同一最終 Head SHA 獨立 QA 實測 `PASS` 與 PO 核准，始得宣告 Phase B 封版並啟動 Phase C：

- [ ] `SHINUAN-B1-01` ～ `SHINUAN-B4-01` 之小單對應 PR 均已合併進 `master`；其中 `SHINUAN-B3-02`（iOS）排最後、不列為封版必要條件，`SHINUAN-B4-01` 已由垂直切片（#121～#125）部分取代（依 PO 2026-12-04 裁決（`SHINUAN-STRATEGY-01` S1／S2，見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)），已於 Master PRD v2.1.32 同步）。
- [ ] 單隻測試貓 12 零件透明資產 ＋ 5 組遮罩 ＋ `< 20 ms` 3 層預合成器 ＋ Rive 6 支 P0-B 動作＋8 尾巴軌，**100% 通過渲染雙鐵律 A／B**。
- [ ] React Native、Android Kotlin 透明懸浮窗（含零無障礙權限 Virtual Perch Grid 跳台）唯讀消費同一份 `PetViewModel` 驗證一致；iOS SwiftUI Widget 排最後、不列為封版必要條件（依 PO 2026-12-04 裁決（`SHINUAN-STRATEGY-01` S1／S2，見 [ADR-006](../decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md)），已於 Master PRD v2.1.32 同步）。
- [ ] 四大核心頁面固定 Mock 靜態 UI Prototype 通過動線與邊界檢查（零偷渡真實領養／經濟／SQLite）。
- [ ] `node scripts/check-shinuan-integrity.mjs` 與既有 Phase A 全自動化測試套件（`TC-01`～`TC-10`、`TC-MH-01`～`TC-MH-12`）維持 100% 全綠無回歸。
- [ ] 交付並核准 `docs/acceptance/PHASE-B-CLOSEOUT-REPORT.md`。

[↑ 回到頂部目錄](#top) ｜ [← 回到規格入口](README.md#phase-b)
