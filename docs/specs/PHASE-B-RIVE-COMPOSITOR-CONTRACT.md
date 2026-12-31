<a id="top"></a>

# Phase B 技術設計書｜3 層動態預合成器與 Rive 骨骼介面契約（`SHINUAN-B1-02` ＋ `SHINUAN-B2-01`）

> **導覽與追溯：** [← 回到規格入口](README.md#phase-b) ｜ [Phase B 規格拆解地圖](PHASE-B-SPEC-MAP.md) ｜ [2D 美術與拆圖規範](PHASE-B-2D-ART-PIPELINE-SPEC.md) ｜ [手機 UI/UX 與桌面跳台設計](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md) ｜ [Master PRD v2.1.31](../PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) ｜ [ADR-001 動畫引擎 Rive](../decisions/ADR-001-animation-engine-rive.md) ｜ [ADR-002 雙平台原生橋接](../decisions/ADR-002-mobile-native-bridge-architecture.md)

- **文件性質：** Phase B 實作層細部技術契約設計書，專責鎖定 **`SHINUAN-B1-02`（3 層動態預合成器）** 與 **`SHINUAN-B2-01`（Rive 共用骨骼 `.riv` 與 State Machine 介面契約）** 之精確演算法、資產槽位名稱（含 `assetId`／`uniqueName`）、`CatMainVM` ViewModel 屬性與自動化驗收斷言。
- **對應規格基準：** `Master PRD v2.1.31`（§3.1、§4.3、§5.2 `PetViewModel`、§7 Phase B、§8.A.1～§8.A.5、§8.B.1、§8.B.3）、`packages/contracts`（`view-model.ts`、`genetics.ts`、`behavior.ts`）、[S1-04 真實遺傳設計](SPEC-01-contracts-config-genetics/S1-04-preset-parents-litter-design.md)。
- **核心設計目標：** 確保 **美術 Rive 綁骨**、**React Native 主畫面**、**Android Kotlin 懸浮窗** 與 **iOS SwiftUI Widget 快照** 四端使用完全一致的合成公式、槽位命名與 ViewModel 屬性契約，達到 **「零色差、零魔術字串、一次性合成（`512` 回歸基準 `< 20 ms` ／ `1024` 正式注入 `< 80 ms`）、每影格零著色開銷、100% 遵守渲染雙鐵律」**。

---

## 快速跳轉目錄

- [一、唯讀輸入契約與 Phase B 階段邊界](#sec-1)
- [二、`SHINUAN-B1-02`｜3 層動態預合成器像素公式與快取契約](#sec-2)
- [三、`SHINUAN-B2-01`｜Rive `.riv` 槽位命名與 `CatMainVM` ViewModel 屬性契約](#sec-3)
- [四、渲染雙鐵律（A／B）實作約束與降級防呆](#sec-4)
- [五、獨立 QA 驗收測試清單（`TC-B1-01` ～ `TC-B2-04`）](#sec-5)

---

<a id="sec-1"></a>

## 一、唯讀輸入契約與 Phase B 階段邊界

### 1.1 唯讀消費 `PetViewModel`（單一真相原則）

渲染層與預合成器僅唯讀讀取 `packages/contracts/src/view-model.ts` 定義之 `PetViewModel`，**嚴禁修改 `packages/contracts` 或 `packages/game-core`，亦嚴禁於渲染層重算需求衰退、健康救援或行為冷卻**：

- **外觀依據（`PetViewModel.appearance: PetAppearance`）：**
  - 七大圖層：`head`、`ears`、`eyes`、`pupilColor`、`coatPattern`、`tail`、`body`
  - 色彩參數：`colorParams: { primaryHex, secondaryHex, lightnessDelta, saturationDelta }`
  - **禁止二次微調規則：** `colorParams.primaryHex` 與 `colorParams.secondaryHex` 已由 `packages/game-core` 完成 HSL `±8%` 微調與無彩色保護；預合成器**直接採用該 HEX 著色，嚴禁再次疊加 `lightnessDelta` 或 `saturationDelta`**。
- **可選進階視覺補充參數（向下相容 `S1-04` 增量欄位）：**
  - 預合成器輸入簽章為 `composeCatParts(appearance: PetAppearance, options?: ExtendedVisualOptions)`，其中 `options` 可選傳入 `S1-04` 定義之 `coatLength?: 'short' | 'long'`、`noseColor?: PigmentedFeatureColor`、`pawPadColor?: PigmentedFeatureColor`。
  - **向下相容預設回退（當僅具 `S1-03` 基礎 `PetAppearance` 或 Phase B Mock Data 時）：**
    - `coatLength` 未提供時，若 `body` 為 `'large_fluffy' | 'giant_fluffy'` 或 `tail === 'fluffy_plume'` 視為 `'long'`，否則預設 `'short'`。
    - `noseColor` 未提供時，預設 `{ id: 'default_pink', hex: '#D98E88', secondaryHex: null }`；若 `coatPattern === 'colorpoint'` 預設海豹鼻 `{ id: 'default_seal', hex: '#4A3728', secondaryHex: null }`。
    - `pawPadColor` 未提供時，沿用 `noseColor` 之 `hex` 與 `secondaryHex ?? null`（正規化省略欄位 `undefined` 為 `null`）。

### 1.2 Phase B 嚴格邊界重申（對齊 `Master PRD v2.1.31` §7／§8.B.3 與 `PHASE-B-SPEC-MAP.md`）

1. **正式 `AnimationId` 交付範圍：** Phase B Rive 主動畫軌（Track 1）**實作 6 支 P0-B 正式動作**（`idle`、`walk`、`sit`、`sleep`、`eat`、`pet`）。`P0-C`（`cat_loaf`、`play`）與 `P1` 的 `side_sleep` 已於 #262 PR-B 提前啟用（`coreAnimIndex` 6／7／14，使用專用姿勢槽）；其餘 `P1`（`drag`、`drop`、`landing`、`turn_back_angry`、`sniff_and_turn_away`、`crouch_alert`）共 6 支正式動作留待 **Phase C**。PRD v2.1.34 §8.B.1-A 新增之 P1 6 支（`belly_roll`、`run_chase`、`play_pose`、`drowsy`、`yawn`、`waking`，`coreAnimIndex` 15～20）目前主動畫軌尚無對應狀態，統一安全回退 `0=idle`（見 §3.2）。自主行為（PRD v2.1.44 §8.B.5）由 ViewModel 驅動：`nap`＝`coreAnimIndex` 21、`stretch`＝22（沿用姿勢槽 `slot_pose_stretch`）、`groom`＝23（洗臉）／24（舔胸）／25（舔腿），依 `behavior.groomPose` 換算，缺少時用洗臉；Rive 不再自行計時伸懶腰。
2. **渲染層本地過渡節點分離：** `jump_prep`、`jump_air`、`land_squash` 與 `turn_25d_parallax` 僅透過 `CatMainSM` 的本地物理 ViewModel 屬性（`localMotionIndex`、`turnDir`）驅動，**嚴禁新增或污染 `packages/contracts/src/behavior.ts` 的 `ANIMATION_IDS` 正式枚舉**。`run_chase`、`belly_roll` 依 Master PRD v2.1.34 §8.B.1-A 已為正式 `AnimationId`，不在此限；其 `localMotionIndex` 仍只供渲染層播放。

[↑ 回到頂部](#top)

---

<a id="sec-2"></a>

## 二、`SHINUAN-B1-02`｜3 層動態預合成器像素公式與快取契約

### 2.1 資產命名映射與 Phase B 測試貓變體規則

預合成器依 `<part_id>__<variant_id>__<layer>.png`（`1024 × 1024 px` 32-bit RGBA sRGB）載入底圖：

| 邏輯零件 | `PetAppearance` 決定欄位 | Phase B 測試貓唯一變體 | 所需原始 PNG 圖層 |
| --- | --- | --- | --- |
| `head` | `appearance.head` | `flat_face` | `fur_base` ＋ `mask_<pattern>`（按花色）＋ `linework` |
| `ear_L` / `ear_R` | `appearance.ears` | `small_round` | `fur_base` ＋ `linework`（含粉紅耳窩 `#E8A6A0`） |
| `eye_socket_L` / `R` | `appearance.eyes` | `big_round` | `linework`（含純淨眼白 `#FBF9F5`，不進入毛色管線） |
| `eye_iris_L` / `R` | `appearance.pupilColor` | `standard` | `base`（灰階虹膜）＋ `pupil_highlight`（黑瞳孔＋白高光） |
| `nose` | `options.noseColor` | `standard` | `base`（灰階鼻）＋ `linework` |
| `body_torso` | `appearance.body` | `chubby` | `fur_base` ＋ `mask_<pattern>`（按花色）＋ `linework` |
| `chest_ruff`（選配） | `options.coatLength === 'long'` | `fluffy`（Phase B 可空透明圖） | `fur_base` ＋ `linework` |
| `arm_L` / `arm_R` | `appearance.body` | `standard` | `fur_base` ＋ `linework` |
| `paw_pad_L` / `R` | `options.pawPadColor` | `standard` | `base`（＋花肉球時選疊 `mottle_mask`，完整檔名 `paw_pad__standard__mottle_mask.png`，對應美術規範 §2 簡稱 `paw_pad_mottle_mask.png`） |
| `leg_L` / `leg_R` | `appearance.body` | `standard` | `fur_base` ＋ `linework` |
| `tail` | `appearance.tail` | `short_bobtail` | `fur_base` ＋ `linework` |

> **Phase B 未知變體安全回退：** 在 Phase B 僅具單一測試貓變體期間，若輸入之 `PetAppearance` 指定尚未產圖的品種變體（例如 `square_muzzle`、`folded_tip`、`giant_fluffy`），資產解析器必須記錄警告並**確定性回退至測試貓基準變體**（`flat_face` / `small_round` / `big_round` / `chubby` / `short_bobtail`），絕不拋出未捕捉例外或顯示破圖。

#### 2.1.1 資產母片 `manifest.json` 錨點對照契約（2026-12-02 補錄）

`assets/cats/<variant>/manifest.json` 記錄每筆母片之實質內容框 `contentBBox`（`{ x, y, width, height }`）與 Rive 舞台目標錨點 `targetAnchor`，作為 `B1-02` 與 `B2-01` 之單一座標真相（母片保留各自高解析度原生位置，特寫件標記 `closeup` 不預先縮小）：

| 資產／零件組 | `targetAnchor.name` | Rive §1 舞台座標 | `basis`（對照依據） | `placement`（母片定位語意） |
| --- | --- | :---: | --- | --- |
| `ANCHOR_01`、`body_torso` ＋ `body_torso` 花色遮罩 | `pelvis` | `(512, 690)` | `section1` | `in_place` |
| `arm_L/R`、`leg_L/R`、`chest_ruff` | `pelvis` | `(512, 690)` | `section1_parent_bone`（依 §4.1 骨架樹取最近 §1 祖先骨） | `in_place` |
| `paw_pad` | `pelvis` | `(512, 690)` | `section1_parent_bone` | `closeup`（保留高解析特寫，由 Rive 縮放） |
| `head` ＋ `head` 花色遮罩 | `neck` | `(512, 520)` | `section1` | `in_place` |
| `ear_L` / `ear_R` | `ear_root_L` / `ear_root_R` | `(340, 225)` / `(684, 225)` | `section1` | `in_place` |
| `eye_socket_L` / `eye_socket_R` | `eye_center_L` / `eye_center_R` | `(418, 395)` / `(606, 395)` | `section1` | `in_place`（母片維持 `y≈505` 高解析 `1.0x` 原座標） |
| `eye_iris` | `eye_center_L`（附 `mirror: eye_center_R`） | `(418, 395)` / `(606, 395)` | `section1` | `closeup` |
| `eyelid_expr`（6 款單件） | `eye_center_mid` | `(512, 395)` | `section1_midpoint` | `in_place`（5 款母片與 `eye_socket` `1.0x` 原座標精確重合，未平移，由 `eye_socket_fit` 驗證套合；2026-12-03 Q1 定案） |
| `nose` | `nose_mouth_center` | `(512, 445)` | `section1` | `closeup` |
| `mouth_expr`（6 款） | `nose_mouth_center` | `(512, 445)` | `section1` | `aligned` |
| `whiskers` | `nose_mouth_center` | `(512, 445)` | `section1` | `in_place` |
| `tail` | `tail_root` | `(675, 765)` | `section1` | `in_place` |

### 2.2 跨平台確定性像素混合公式（RN Skia / Android Bitmap / iOS CoreGraphics 唯一標準）

為確保三端渲染色差 `ΔRGB <= 1`（8-bit 通道四捨五入容忍值），全部平台一律實作以下逐像素（sRGB 歸一化至 `[0.0, 1.0]`，非預乘 Alpha 計算後再輸出 RGBA）公式：

#### A. 帶毛零件 3 層合成（`head`、`ear_L/R`、`body_torso`、`chest_ruff`、`arm_L/R`、`leg_L/R`、`tail`）

前置不變量：`fur_base` 必須經 §6 後製為 `Saturation = 0` 且亮度落於 `L_fur ∈ [0.58, 0.94]`，標準高光基準常數鎖定為 **`L_REF = 0.88`**。

1. **步驟 1 — 計算粉彩明暗增益（純白防發灰核心）：**
   ```text
   L_fur = fur_base.r          // 因 Saturation=0，r == g == b ∈ [0, 1]
   a_fur = fur_base.a
   shade = clamp(L_fur / 0.88, 0.0, 1.0)
   ```
   - 當 `primaryHex = #FAF6F0`（顯性純白）且 `L_fur = 0.88~0.93` 時，`shade = 1.0` 完整保留純白透亮，僅在臉頰與下巴陰影（`L_fur ≈ 0.62~0.80`）呈現柔和暖灰繪本立體感，**徹底杜絕純白貓發灰變髒**。
2. **步驟 2 — Layer 1 主毛色著色：**
   ```text
   C_out = primaryRGB * shade
   ```
3. **步驟 3 — Layer 2 花色柔邊遮罩合成（嚴格受 `a_fur` 裁切，零溢出色塊）：**
   - 令 `a_mask(M)` 為遮罩 `M` 之 Alpha 通道（`[0, 1]`），`lerp(A, B, t) = A * (1 - t) + B * t`：

   | `appearance.coatPattern` | 合成公式（僅於 `a_fur > 0` 生效） | 適用零件 |
   | --- | --- | --- |
   | `'solid'` | 不疊遮罩（維持 `C_out`） | 全部 |
   | `'colorpoint'` | `C_sec = (secondaryRGB ?? primaryRGB) * shade`<br>`C_out = lerp(C_out, C_sec, a_mask(colorpoint) * 0.85)` | `head`、`ear_L/R`、`arm_L/R`、`leg_L/R`、`tail` |
   | `'tabby_mackerel'` | `C_stripe = (secondaryRGB ?? primaryRGB * 0.72) * shade`<br>`C_out = lerp(C_out, C_stripe, a_mask(tabby_mackerel) * 0.78)` | `head`、`body_torso`、`arm_L/R`、`leg_L/R`、`tail` |
   | `'bicolor_tuxedo'` | `C_white = hex(#FAF6F0) * shade`<br>`C_out = lerp(C_out, C_white, a_mask(bicolor_tuxedo) * 0.95)` | `head`、`body_torso`、`arm_L/R`、`leg_L/R` |
   | `'calico'` | `C_base_w = hex(#FAF6F0) * shade`<br>`C_a = primaryRGB * shade`；`C_b = (secondaryRGB ?? hex(#2E2E2E)) * shade`<br>`C_out = lerp(C_base_w, C_a, a_mask(calico_patch_a) * 0.92)`<br>`C_out = lerp(C_out, C_b, a_mask(calico_patch_b) * 0.92)`<br>*(註：`patch_a` 與 `patch_b` 依規格互不重疊；未覆蓋處呈現柔和白底 `#FAF6F0`)* | `head`、`body_torso`、`ear_L/R`、`tail`、`arm_L/R`、`leg_L/R`（#259 D01，standard / short_legs） |
   | `'tortoiseshell'` | `C_b = (secondaryRGB ?? hex(#2E2E2E)) * shade`<br>`C_out = lerp(C_out, C_b, a_mask(calico_patch_b) * 0.88)`<br>*(不鋪白底，直接以主色與互補深色交織)* | `head`、`body_torso`、`ear_L/R`、`tail` |
   | `'starry_rare'` | 保留既有底色 `C_out`，疊加星塵微光 `C_star = hex(#FFF7DC)`：<br>`C_out = lerp(C_out, 1 - (1 - C_out) * (1 - C_star), a_mask(starry_rare) * 0.85)`（Screen 濾色） | `head`、`body_torso`、`tail` |

   - 若某次要零件尚未備妥專屬 `mask_<pattern>`，該零件安全略過 Layer 2 維持 `C_out`（不得報錯中斷）。
4. **步驟 4 — Layer 3 線稿與高光覆蓋（永不染色紅線）：**
   ```text
   // 以標準 Porter-Duff SrcOver 將 linework (C_line, a_line) 疊於 (C_out, a_fur) 之上
   a_final = a_line + a_fur * (1 - a_line)
   if (a_final > 0):
     C_final = (C_line * a_line + C_out * a_fur * (1 - a_line)) / a_final
   else:
     C_final = (0, 0, 0)
   ```
   - `linework` 的暖深棕 `#3A281E` 與內耳粉紅 `#E8A6A0` **完全繞過步驟 1～3**，100% 保留手繪繪本溫度。

#### B. 五官專屬合成（虹膜、鼻頭、肉球）

1. **虹膜（`eye_iris_L` / `eye_iris_R`）：**
   - 依 `appearance.pupilColor` 查表取得左右眼色（固定常量，不得隨機漂移）：

   | `appearance.pupilColor` | `eye_iris_L`（左眼 HEX） | `eye_iris_R`（右眼 HEX） |
   | --- | :---: | :---: |
   | `'amber'` | `#D89438` | `#D89438` |
   | `'emerald'` | `#6EA86B` | `#6EA86B` |
   | `'sapphire'` | `#5C95C9` | `#5C95C9` |
   | `'copper'` | `#B86B32` | `#B86B32` |
   | `'heterochromia_blue_gold'` | **`#5C95C9`（藍）** | **`#D89438`（金）** |

   - 以 `shade_iris = clamp(L_iris / 0.88, 0.0, 1.0)` 染 `eye_iris__standard__base.png` 後，再將 `eye_iris__standard__pupil_highlight.png` 以 `SrcOver` 覆蓋於上層，確保黑瞳孔 `#1F1916` 與純白高光點 `#FFFFFF` 永遠純淨不被染黃。
2. **鼻頭（`nose`）與肉球（`paw_pad_L` / `paw_pad_R`）：**
   - 灰階底圖以相同 `shade = clamp(L / 0.88, 0.0, 1.0)` 乘上 `noseColor.hex` / `pawPadColor.hex`；若存在非空 `secondaryHex`（`secondaryHex != null`，即非 `null` 且非 `undefined`，代表花鼻／花肉球），再依花斑遮罩線性混合 `secondaryHex * shade`；鼻頭最後疊上 `nose__standard__linework.png`（`SrcOver`）。

### 2.3 效能、快取與三端復用契約

1. **一次性預合成與快取鍵：**
   - 計算確定性快取鍵：`cacheKey = sha256(canonicalJson({ appearance, coatLength, noseColor, pawPadColor, compositorVersion: 'v1' }))`（強制採固定鍵排序之 canonical JSON 序列化，且 `undefined` 欄位一律先正規化為 `null`，確保 JS / Kotlin / Swift 跨橋接層計算雜湊 100% 一致）。
   - 僅於領養換色、初次啟動或 `cacheKey` 變更時觸發預合成；之後直接重用快取之全部動態零件槽位 RGBA 點陣圖（每影格著色開銷為 **`0 ms`**）。
2. **執行期注入解析度與耗時門檻（2026-12-07 `#136` PO 裁決修訂，對齊 W-1 實測與 `ADR-001` §3）：**
   - **Rive 正式執行期注入解析度：** 由 `512×512` 升級為 **`1024×1024`**（與原始母片同解析度，因 `.riv` 依影像原始像素尺寸排版，注入 `512×512` 會導致角色縮小為一半；短毛 `slot_chest_ruff` 維持 `1×1` 全透明 PNG）。
   - **分層耗時門檻（純像素預合成，不含 PNG 編碼／解碼與磁碟／網路 I/O）：**
     - **`512×512` 演算法回歸基準（保留不放寬）：** 既有 `TC-B1-04` 於 `512×512` 下之單次完整預合成 20 次中位數仍維持 **`< 20 ms`**，作為合成演算法純計算效能回歸門檻。
     - **`1024×1024` 正式注入解析度一次性預合成門檻：** 依 4 倍像素面積線性對齊，於本機 Node／Skia 基準環境下，單次完整預合成（純像素合成 `composeCatParts`，不含 PNG 編碼／解碼 I/O）20 次中位數須 **`< 80 ms`**（僅於領養換色或啟動快取未命中時執行一次，每影格著色開銷仍為 **`0 ms`**；後續行動端與 Web 端若需再壓低總啟動耗時，可於原生 Skia／Bitmap 合成或持久化快取層優化）。
   - **iOS Widget 靜態快照復用：** 預合成完成時同步輸出 1 張組合態靜態貓咪 PNG 至 `App Groups` 共享容器，供 iOS SwiftUI Widget 直接呈現（零重複著色邏輯）。

[↑ 回到頂部](#top)

---

<a id="sec-3"></a>

## 三、`SHINUAN-B2-01`｜Rive `.riv` 槽位命名與 `CatMainVM` ViewModel 屬性契約

> **ADR-004 遷移註記（`#169`，依 [ADR-004](../decisions/ADR-004-rive-data-binding-migration.md) P-03～P-05、P-09、P-10）：** `CatMainSM` 已由 State Machine Inputs 全量遷移至 Rive Data Binding，改由 ViewModel `CatMainVM` 的屬性驅動（遷移當時 12 個，現為 14 個，見 §3.2）；外部圖片槽位（遷移當時 17 個，現為 56 個，見 §3.1、§3.1.2、§3.1.3）改以 `referenced` `ImageAsset` 於 RML 明寫 `assetId` 1..56 注入。本節槽位名稱、屬性名稱、值域與資料來源均維持不變。

### 3.1 Artboard 與 `referenced` `ImageAsset` 資產槽位命名表

- **唯一主檔名：** `shinuan_cat_core.riv`
- **唯一主 Artboard 名稱：** `ShinuanCatRoot`（畫布尺寸 `1024 × 1024`，對齊 [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md) §1 錨點座標：`pelvis (512, 690)`、`neck (512, 520)`、`ear_L/R (340, 225)/(684, 225)`、`eye_L/R (418, 395)/(606, 395)`、`nose/mouth (512, 445)`、`tail (675, 765)`）
- **外部動態替換 Image Asset 槽位命名表（`referenced` `ImageAsset`，由各端 Runtime 於載入時注入，全小寫蛇形嚴格鎖定）：** 槽位名稱、`assetId`、`uniqueName` 三者一起鎖定，任何異動都屬契約變更。`uniqueName` 規則為 `<槽位名稱>-<assetId>`。

| 槽位名稱（Asset Name） | `assetId` | `uniqueName` | 注入來源（來自 `B1-02` 預合成器） | 備註 |
| --- | :---: | --- | --- | --- |
| `slot_head` | `1` | `slot_head-1` | 合成後 `head` RGBA | 掛載於 `head` 骨骼，位於眼眶裁切層下方 |
| `slot_ear_L` / `slot_ear_R` | `2` / `3` | `slot_ear_L-2` / `slot_ear_R-3` | 合成後 `ear_L` / `ear_R` RGBA | 掛載於 `ear_L` / `ear_R` 骨骼（轉身反向視差） |
| `slot_eye_socket_L` / `slot_eye_socket_R` | `4` / `5` | `slot_eye_socket_L-4` / `slot_eye_socket_R-5` | `eye_socket_L` / `R` RGBA | 受 `eye_clip_L` / `eye_clip_R` 動態裁切遮罩控制（鐵律 A） |
| `slot_eye_iris_L` / `slot_eye_iris_R` | `6` / `7` | `slot_eye_iris_L-6` / `slot_eye_iris_R-7` | 染色＋瞳孔高光合成後 `eye_iris_L` / `R` RGBA | 分別掛載於 [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md) §4.1 骨架樹節點 `eye_L_pupil` / `eye_R_pupil`（Node/Bone 層）之下，受 `eye_clip_L` / `eye_clip_R` 裁切並由 `lookX` / `lookY` 驅動；**左右眼獨立槽位永不互換** |
| `slot_nose` | `8` | `slot_nose-8` | 合成後 `nose` RGBA | 掛載於五官前向視差層 |
| `slot_body_torso` | `9` | `slot_body_torso-9` | 合成後 `body_torso` RGBA | 掛載於 `torso` 骨骼 |
| `slot_chest_ruff` | `10` | `slot_chest_ruff-10` | 長毛時注入 `chest_ruff` RGBA；短毛注入 `1×1` 全透明 PNG | 避免短毛模型需維護第二套 `.riv` |
| `slot_arm_L` / `slot_arm_R` | `11` / `12` | `slot_arm_L-11` / `slot_arm_R-12` | 合成後 `arm_L` / `arm_R` RGBA | 掛載於 `arm_L` / `arm_R` 骨骼 |
| `slot_paw_pad_L` / `slot_paw_pad_R` | `13` / `14` | `slot_paw_pad_L-13` / `slot_paw_pad_R-14` | 染色後 `paw_pad_L` / `R` RGBA | 掛載於前掌底部；一般姿勢與靜態快照預設隱藏（`scene.rml` 各動畫 opacity 為 0，`REST_POSE_SLOTS` 不繪製），保留槽位（正面 17／24 槽契約不變）供後續特寫／舉掌互動使用 |
| `slot_leg_L` / `slot_leg_R` | `15` / `16` | `slot_leg_L-15` / `slot_leg_R-16` | 合成後 `leg_L` / `leg_R` RGBA | 掛載於 `leg_L` / `leg_R` 骨骼 |
| `slot_tail` | `17` | `slot_tail-17` | 合成後 `tail` RGBA | 綁定 `tail_1 → tail_2 → tail_3` 3 節骨骼（Track 2 獨立運作） |
| `slot_pose_sleep_curl` | `18` | `slot_pose_sleep_curl-18` | 姿勢母片 `body_torso__pose_sleep_curl` 合成後 RGBA | 專用整身姿勢槽；蜷睡（`sleep` 動作使用）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_jump_leap` | `19` | `slot_pose_jump_leap-19` | 姿勢母片 `body_torso__pose_jump_leap` 合成後 RGBA | 專用整身姿勢槽；跳躍（本地 `local_jump_*` 使用）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_belly_roll` | `20` | `slot_pose_belly_roll-20` | 姿勢母片 `body_torso__pose_belly_roll` 合成後 RGBA | 專用整身姿勢槽；翻肚（本地 `local_belly_roll` 使用）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_loaf` | `21` | `slot_pose_loaf-21` | 姿勢母片 `body_torso__pose_loaf` 合成後 RGBA | 專用整身姿勢槽；臥息（`coreAnimIndex = 6 cat_loaf`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_play` | `22` | `slot_pose_play-22` | 姿勢母片 `body_torso__pose_play` 合成後 RGBA | 專用整身姿勢槽；玩耍（`coreAnimIndex = 7 play`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_side_sleep` | `23` | `slot_pose_side_sleep-23` | 姿勢母片 `body_torso__pose_side_sleep` 合成後 RGBA | 專用整身姿勢槽；側睡（`coreAnimIndex = 14 side_sleep`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_stretch` | `24` | `slot_pose_stretch-24` | 姿勢母片 `body_torso__pose_stretch` 合成後 RGBA | 專用整身姿勢槽；伸懶腰（`coreAnimIndex = 22 stretch`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_groom_face` | `54` | `slot_pose_groom_face-54` | 姿勢母片 `body_torso__pose_groom_face` 合成後 RGBA | 理毛姿勢槽；洗臉（`coreAnimIndex = 23 groom`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_groom_chest` | `55` | `slot_pose_groom_chest-55` | 姿勢母片 `body_torso__pose_groom_chest` 合成後 RGBA | 理毛姿勢槽；舔胸（`coreAnimIndex = 24 groom`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |
| `slot_pose_groom_leg` | `56` | `slot_pose_groom_leg-56` | 姿勢母片 `body_torso__pose_groom_leg` 合成後 RGBA | 理毛姿勢槽；舔腿（`coreAnimIndex = 25 groom`）；選配槽位（全無＝正面 17 槽；有則 18..24 與 54..56 須齊全，共正面 27 槽；另須加 §3.1.3 必備 9 槽） |

- **內建靜態線稿件（直接打包於 `.riv` 內，不走毛色預合成）：** 只剩 4 張：`eyelid_expr` 3 款（`neutral`、`angry_brow`、`sad_droopy`）與 `whiskers` 1 組。`mouth_expr` 6 款與 `eyelid_expr` 閉眼 3 款（`happy_squint`、`sleep_closed`、`sleepy_half`）自 #395 起改為外部圖片，見 §3.1.3。
- **頭頂圖示錨點：** 導出 Bone / Node 名稱 `status_icon_anchor`，供前端依 `PetViewModel.behavior.iconIds`（`ICON_IDS` 8 種）掛載狀態氣泡。

#### 3.1.1 各端鍵值規則與 R-1（`uniqueName` 單一真相來源）

- **各端鍵值規則：** Web（`@rive-app/webgl2` `assetLoader`）以 `asset.name`（即槽位名稱）比對；Android 新引擎以 `uniqueName`（`<槽位名稱>-<assetId>`）比對；iOS 待 Phase C 實測後補入。三端鍵值必須由同一份常數產生。
- **R-1（RML 明定 `assetId`）：** `assets/rive/shinuan-cat-rml/assets.rml` 的 56 個 `referenced` `ImageAsset`（上表 27 個＋§3.1.2 側面 20 個＋§3.1.3 臉部線稿 9 個）逐一明寫 `assetId="1"`～`"56"`，使 `uniqueName` 由原始碼決定、不依賴建置時隱性指派；經 `--publish`（零腳本專案寫出未簽章 `.riv`，含浮水印）後，`rive inspect --json --all` 與輸出 sidecar 檔名須精確保留 `1..56` 不漂移。
- **程式唯一常數：** 56 槽 `assetId`／`uniqueName` 以 `@shinuan/cat-compositor` 匯出之 `STAGE_SLOT_ASSET_IDS`（1..24）、`SIDE_SLOT_ASSET_IDS`（25..44）、`FACE_LINE_SLOT_ASSET_IDS`（45..53）、`GROOM_SLOT_ASSET_IDS`（54..56）、四者合併之 `RIV_SLOT_ASSET_IDS`（1..56）與 `slotUniqueName()` 為單一真相來源；各端不得各自推算，並由單元測試鎖定與本表一致。

#### 3.1.2 側面槽（#292 A-2；選配 20 槽，`assetId` 25～44）

供側面走路、轉身與蹲伏使用。素材為 `assets/cats/side_rig/`（325 張）。`.riv` 已宣告這 20 槽（`SideRig` 畫板，每槽一個 `Image` 加四頂點 `Mesh`，512 與 1024 圖顯示大小相同），只在 `localMotionIndex` 為 `6`～`10` 時顯示；合成器未注入時不影響正面 17／24 槽與臉部線稿 9 槽。

| 槽位名稱 | `assetId` | `uniqueName` | 注入來源 |
| --- | :---: | --- | --- |
| `slot_side_head_right` | `25` | `slot_side_head_right-25` | `side_head`，朝右 |
| `slot_side_head_left` | `26` | `slot_side_head_left-26` | `side_head`，朝左（三花、玳瑁用 `_left` 遮罩） |
| `slot_side_ear_near_right` | `27` | `slot_side_ear_near_right-27` | `side_ear_near`，朝右 |
| `slot_side_ear_near_left` | `28` | `slot_side_ear_near_left-28` | `side_ear_near`，朝左（同上） |
| `slot_side_ear_far_right` | `29` | `slot_side_ear_far_right-29` | `side_ear_far`，朝右 |
| `slot_side_ear_far_left` | `30` | `slot_side_ear_far_left-30` | `side_ear_far`，朝左（同上） |
| `slot_side_eye_open_right` | `31` | `slot_side_eye_open_right-31` | `side_eye_open`，近側左眼色、遠側右眼色 |
| `slot_side_eye_open_left` | `32` | `slot_side_eye_open_left-32` | `side_eye_open`，近側右眼色、遠側左眼色 |
| `slot_side_eye_closed` | `33` | `slot_side_eye_closed-33` | `side_eye_closed` 線稿，不染色；深色毛提亮（見「上色」） |
| `slot_side_torso` | `34` | `slot_side_torso-34` | `side_torso` |
| `slot_side_arm_near` | `35` | `slot_side_arm_near-35` | `side_arm_near` |
| `slot_side_arm_far` | `36` | `slot_side_arm_far-36` | `side_arm_far` |
| `slot_side_leg_near` | `37` | `slot_side_leg_near-37` | `side_leg_near` |
| `slot_side_leg_far` | `38` | `slot_side_leg_far-38` | `side_leg_far` |
| `slot_side_tail` | `39` | `slot_side_tail-39` | `side_tail` |
| `slot_side_pose_turn_15` | `40` | `slot_side_pose_turn_15-40` | `side_torso__pose_turn_15`；長毛再疊 `side_chest_ruff__pose_turn_15` |
| `slot_side_pose_turn_34` | `41` | `slot_side_pose_turn_34-41` | `side_torso__pose_turn_34`；長毛再疊 `side_chest_ruff__pose_turn_34` |
| `slot_side_pose_turn_profile` | `42` | `slot_side_pose_turn_profile-42` | `side_torso__pose_turn_profile`；長毛再疊 `side_chest_ruff__pose_turn_profile` |
| `slot_side_pose_side_crouch` | `43` | `slot_side_pose_side_crouch-43` | `side_torso__pose_side_crouch`；長毛再疊 `side_chest_ruff__pose_side_crouch` |
| `slot_side_chest_ruff` | `44` | `slot_side_chest_ruff-44` | 長毛注入 `side_chest_ruff__side`；短毛注入 `1×1` 全透明圖 |

- **啟用方式：** `includeSideSlots: true` 才輸出，預設 `false`。快取鍵只在 `true` 時多出此欄位，既有快取鍵與像素不變。`SIDE_SLOT_NAMES`、`SIDE_SLOT_ASSET_IDS` 另行匯出，不併入 `ALL_STAGE_SLOT_NAMES`。
- **素材載入：** 側面零件另立清單 `SIDE_LAYER_NAMES`，由 `CatSideAssetPool` 按需載入；既有載入流程不讀取。清單、`aliases`、`emptyMasks` 須與 `side_rig/manifest.json` 一致。
- **預載清單：** 合成時同步取圖，非同步解碼的平台須先以 `listSideLayersToPreload(appearance, mainLayerKeys, options)` 取得這隻貓需要的檔名並解碼。清單等於合成實際讀取的檔案：已解析 `aliases`、排除 `emptyMasks`、不重複；`mainLayerKeys` 為正面資產池的圖層，正面缺變體而回退時清單跟著回退。預載清單不取代整組檢查。
- **整組檢查：** 要求側面槽時，325 張全缺或缺任一張都直接失敗並列出缺檔；空遮罩不算缺檔。未要求時不檢查。
- **輸出尺寸：** 由側面資產池的 `resolution` 決定（`512` 或 `1024`，預設 `512`），與正面槽無關。短毛胸毛固定 `1×1`。
- **方向：** 所有圖都以朝右繪製，`_left` 槽也未鏡射。播放端朝左時選用 `_left` 槽，再把整隻貓水平鏡射。
- **體型：** `short_legs` 用 `normal` 身體與 `short_legs` 四肢；`chubby` 用 `chubby` 四肢；其餘用 `normal` 四肢。
- **短腿（M-292-11）：** 合成器不做平移，短腿與標準體型除四肢外輸出相同。下移由 Rive 依 `bodyShapeIndex` 處理：站立與走路只有上身（身體、頭、耳、眼、尾、胸毛）下移 `75`，四肢不移（M-292-36）；轉身與蹲伏的整身圖不平移，以腳底為基準把高度壓成 `0.87` 倍，頭、尾位置隨之調整（M-292-39）。
- **整身圖腳底對齊（M-292-37，1024 座標，向下為正）：** `turn_15` `-14`、`turn_34` `-4`、`turn_profile` `+38`、`side_crouch` `-1`，對齊側面骨架內的腳底基準 `y = 926`。
- **側面整隻上移（M-292-50，1024 座標）：** `6`～`10` 全程把整隻貓固定上移：一般 `14.5`、短腿 `14.5`（依 `bodyShapeIndex` 分開設定），畫面腳底落在 `y = 911.5`，對齊正面坐姿（`coreAnimIndex = 0`）呼吸中點的腳底。補償已含在 `.riv` 內，播放端不得再加。
- **上色：** 次色、強度與回退值沿用正面規則；側面是否套花色由有無對應遮罩決定，沒有遮罩即為純主色。
  - 三花：白底，`mask_calico_patch_a` 上主色，再以 `mask_calico_patch_b` 上次色。胸毛沒有色塊遮罩，固定白底（M-292-10）。
  - 玳瑁：近側後腳用 `mask_tortoiseshell`，近、遠側前腳比照正面為純主色，其餘（含遠側後腳）用 `mask_calico_patch_b`（M-292-22）。
  - 閉眼線稿：毛底色（三花為白色，其餘為主色）的亮度 `0.2126R + 0.7152G + 0.0722B`（0～255）低於 `50` 時，線稿 RGB 乘 `1.5`、四捨五入、上限 `255`，透明度不變；否則原樣輸出。只影響 `slot_side_eye_closed`（M-292-21）。
  - 頭部在花色之後以 `mask_nose` 換成鼻色；遠側眼以 `mask_iris_far` 換色，只有 `standard_round` 有。
- **Kotlin 原生合成器（Android）：** `NativeCompositorEngine.composeStageSlots`／`submitStageSlots` 的 `includeSideSlots`（預設 `false`）與上述各條行為相同，槽序與編號為 `CompositorConstants.SIDE_SLOT_NAMES`、`SIDE_SLOT_ASSET_IDS`；側面槽排在正面與姿勢槽之後輸出。側面母片由建構時注入或每次呼叫帶入的 `SideAssetPool`（名稱不含副檔名）提供，兩者都沒有時視同整組缺檔；整組檢查在輸出任何槽之前完成。Kotlin 不計算快取鍵，沿用 TS 傳入的字串。Nitro 介面 `composeStageSlots` 的 `side` 參數傳入檔案清單、開關與尺寸，預設關閉；手機與網頁的清單、齊全判斷與快取識別共用 `packages/cat-compositor/src/side-load.ts`（M-292-18）。
- **跨語言比對：** `tests/golden/gen-native-compositor-golden.ts` 另輸出 `side/` 側面基準（10 組，每組 20 槽 PNG 與像素 SHA-256，不入庫），由 `SideGoldenPixelTest.kt` 逐槽比對，每個 RGBA 通道誤差不得超過 1。基準不存在或不完整時測試失敗，不略過。

#### 3.1.3 臉部線稿槽（#395；必備 9 槽，`assetId` 45～53）

6 種嘴線與 3 種閉眼線由各端載入時提供，槽位名稱等於素材檔名去掉 `.png`。

| 槽位名稱 | `assetId` | `uniqueName` | 用途 |
| --- | --- | --- | --- |
| `mouth_expr__smile__linework` | `45` | `mouth_expr__smile__linework-45` | 微笑嘴（`mouthExprIndex = 0`） |
| `mouth_expr__blep_tongue__linework` | `46` | `mouth_expr__blep_tongue__linework-46` | 吐舌（`1`） |
| `mouth_expr__eat_open__linework` | `47` | `mouth_expr__eat_open__linework-47` | 進食張嘴（`2`） |
| `mouth_expr__grumpy_frown__linework` | `48` | `mouth_expr__grumpy_frown__linework-48` | 不悅（`3`） |
| `mouth_expr__hiss_angry__linework` | `49` | `mouth_expr__hiss_angry__linework-49` | 哈氣（`4`） |
| `mouth_expr__yawn__linework` | `50` | `mouth_expr__yawn__linework-50` | 呵欠（`5`） |
| `eyelid_expr__happy_squint__linework` | `51` | `eyelid_expr__happy_squint__linework-51` | 開心瞇眼（`eyelidExprIndex = 1`） |
| `eyelid_expr__sleep_closed__linework` | `52` | `eyelid_expr__sleep_closed__linework-52` | 睡眠閉眼（`2`） |
| `eyelid_expr__sleepy_half__linework` | `53` | `eyelid_expr__sleepy_half__linework-53` | 睏倦半閉（`5`） |

- **永遠必備：** 9 槽不分外觀、姿勢與側面圖是否可用，每次載入都必須提供；缺任一張、讀取失敗或解碼失敗即拒絕載入，不得以透明圖或舊圖暫代。
- **合法注入組合：** `26`（基本 17＋線稿 9）、`36`（再加姿勢 7 與理毛 3，須整組齊全）、`56`（再加側面 20）；其他數量一律拒絕。側面圖失敗退回正面時為 36，9 槽仍須保留。
- **圖片內容：** 1024×1024 PNG；深色貓的嘴線與閉眼線依裁定 M-395-3、M-395-6 換成提亮的主色後重新編碼；不換色的花色交付素材原圖。換色不影響槽位與必備規則。
- **共用常數：** 名稱與 `assetId` 以 `@shinuan/cat-compositor` 的 `FACE_LINE_SLOT_NAMES`、`FACE_LINE_SLOT_ASSET_IDS` 為準，缺圖檢查用 `missingFaceLineSlots()`。

### 3.2 唯一主 State Machine：`CatMainSM` 之 `CatMainVM` ViewModel 屬性契約

全三端（React Native `@rive-app/react-native`、Android Kotlin `rive-android`、iOS `rive-ios`）僅透過 ViewModel `CatMainVM` 的下表 **14 個 ViewModel 屬性**（Rive Data Binding）驅動 `CatMainSM`；`CatMainSM` 不再宣告任何 State Machine Input，Transition 條件與 `BlendState1D` 均以 ViewModel 屬性綁定。索引類屬性型別沿用 `Number`，保留 `isHealthCritical`（供契約 14 項對等，`.riv` 內不引用）。

| 分層 | ViewModel 屬性名稱 | 型別 | 合法值域／枚舉對應 | 資料來源與驅動權責 |
| --- | --- | :---: | --- | --- |
| **Track 1（主動作）** | `coreAnimIndex` | `Number` | **Phase B 實作（P0-B 6 支）：** `0=idle`, `1=walk`, `2=sit`, `3=sleep`, `4=eat`, `5=pet`<br>**#262 PR-B 提前放行（Phase C 款）：** `6=cat_loaf`, `7=play`, `14=side_sleep`（各自使用專用姿勢槽 `slot_pose_loaf`／`slot_pose_play`／`slot_pose_side_sleep`）<br>**自主行為（PRD §8.B.5）：** `21=nap`, `22=stretch`, `23`／`24`／`25=groom`（洗臉／舔胸／舔腿，依 `behavior.groomPose`；缺少時 `23`）<br>**Phase C 保留槽位（統一安全回退 `0=idle`）：** `8=drag`, `9=drop`, `10=landing`, `11=turn_back_angry`, `12=sniff_and_turn_away`, `13=crouch_alert`<br>**PRD v2.1.34 新增（`.riv` 主軌尚無對應狀態，統一安全回退 `0=idle`）：** `15=belly_roll`, `16=play_pose`, `17=run_chase`, `18=drowsy`, `19=yawn`, `20=waking` | 唯讀映射 `PetViewModel.behavior.animationId`（嚴格對齊 `ANIMATION_IDS` 順序） |
| **Track 1（狀態旗標）** | `isSleeping` | `Boolean` | `true` / `false` | 唯讀映射 `PetViewModel.display.isSleeping` |
| **Track 1（狀態旗標）** | `isHealthCritical` | `Boolean` | `true` / `false` | 唯讀映射 `PetViewModel.display.isHealthCritical`（僅切委屈眼皮與嘴型，不自算數值） |
| **Track 2（獨立尾巴）** | `tailStateIndex` | `Number` | `0=neutral`, `1=question_mark`, `2=question_mark_tremble`, `3=slow_sway`, `4=fast_whip`, `5=tucked_drooped`, `6=curled_sleep`, `7=puffed_alert` | 唯讀映射 `PetViewModel.behavior.tailState`（嚴格對齊 `TAIL_STATES` 順序） |
| **Track 3（表情線稿）** | `eyelidExprIndex` | `Number` | `0=neutral`, `1=happy_squint`, `2=sleep_closed`, `3=angry_brow`, `4=sad_droopy`, `5=sleepy_half`（#262 提前之 Phase C 款；開合度參考 `0.35`） | 由渲染層依 **眼皮獨立優先序**（2026-12-03 Q2 定案，由高至低取首次命中）決定：**連動優先（PO D-262-03）：** 嘴型判定為 `5 (yawn)` 時眼皮一律 `1 (happy_squint)`，覆蓋以下各條；其餘依序 `1.` `isSleeping`、`coreAnimIndex === 3 (sleep)` 、`14 (side_sleep)`（PO D-262-09）或 `21 (nap)` → `2 (sleep_closed)`；`2.` `isHealthCritical` → `4 (sad_droopy)`；`3.` `coreAnimIndex === 5 (pet)`、`22 (stretch)` 或 `23`～`25 (groom)` → `1 (happy_squint)`；`4.` 入睡前／剛醒過場（渲染層 `drowsyTransition`）、`coreAnimIndex === 6 (cat_loaf)` → `5 (sleepy_half)`；`5.` 其他 → `0 (neutral)`（`3=angry_brow` 留待 Phase C；超界值回退 `0`） |
| **Track 3（表情線稿）** | `mouthExprIndex` | `Number` | `0=smile`, `1=blep_tongue`, `2=eat_open`, `3=grumpy_frown`, `4=hiss_angry`, `5=yawn`（`4`／`5` 為 #262 提前之 Phase C 款） | 由渲染層依 **嘴型獨立優先序**（2026-12-03 Q2 定案，由高至低取首次命中）決定：`1.` `isSleeping`、`coreAnimIndex === 3 (sleep)` 、`14 (side_sleep)`（PO D-262-09）或 `21 (nap)` → `0 (smile)`；`2.` `viewModel.behavior.soundId === 'hiss'` → `4 (hiss_angry)`；`3.` `coreAnimIndex === 4 (eat)` → `2 (eat_open)`（確保危急進食呈現「委屈眼＋張嘴吃」，不與咀嚼動畫衝突）；`4.` 打哈欠請求（渲染層 `yawnRequested`：睡醒時播一次、臥息時低頻偶發）→ `5 (yawn)`；`5.` `isHealthCritical` 或舔毛（`coreAnimIndex` `24`、`25`） → `1 (blep_tongue)`；`6.` 其他 → `0 (smile)`（`3=grumpy_frown` 留待 Phase C；超界值回退 `0`） |
| **Track 3（自然眨眼）** | `blinkTrigger` | `Trigger` | 單次觸發 | 渲染層於清醒狀態每 `3~6 秒` 隨機觸發（僅驅動眼眶 Clipping Path 收合）；`21 (nap)` 閉眼中不觸發 |
| **Track 4（本地互動）** | `lookX` | `Number` | `[-1.0, +1.0]`（對應眼球水平位移 `±9px`） | 手指／游標追蹤，超出範圍強制 `clamp` |
| **Track 4（本地互動）** | `lookY` | `Number` | `[-1.0, +1.0]`（對應眼球垂直位移 `±6px`） | 手指／游標追蹤，超出範圍強制 `clamp` |
| **Track 4（鐵律 B 轉身）** | `turnDir` | `Number` | `[-1.0, +1.0]`（`-1`=朝左、`0`=正面、`+1`=朝右） | 依本地移動方向平滑插值，驅動 2.5D 球面視差（**非 `scaleX` 翻面**） |
| **Track 4（摸頭彈性）** | `petTilt` | `Number` | `[-1.0, +1.0]` | 摸頭手勢水平位移驅動 `head` Spring Physics 彈性傾斜 |
| **Track 4（本地物理過渡）** | `localMotionIndex` | `Number` | `0=none`, `1=run_chase`, `2=jump_prep`, `3=jump_air`, `4=land_squash`, `5=belly_roll`<br>**#292 側走：** `6=turn_to_side`（450 ms）, `7=side_crouch`（350 ms）, `8=side_stand`（循環）, `9=side_walk`（循環）, `10=turn_to_front`（450 ms）；其他值回退 `0` | 僅供本地座標位移／桌面跳台物理過渡，**不修改也不回寫 `GameCore` `AnimationId`** |
| **體型骨架** | `bodyShapeIndex` | `Number` | `0=一般`, `1=短腿` | 唯讀映射 `appearance.body`（`bodyShapeIndexOf()`）；掛載時寫入一次，整隻姿勢圖動作不套用體型位移（`#349`） |
| **Track 4（側走速度）** | `sideWalkSpeed` | `Number` | `≥ 0`，預設 `1`（原速）；`0` 停格 | 渲染層依實際位移換算，只影響 `localMotionIndex = 9` 的走路循環；改速晚 1 格生效（M-292-35）。橋接層：負數歸 `0`，非有限數字用 `1` |

**側走規則（#292）：**

- `6`～`10` 由獨立圖層 `SideWalk` 播放，期間隱藏所有正面零件、線稿與姿勢圖，並停用正面轉頭；進入、離開與轉身換圖都在同一格切換。
- 朝向由進入 `6`（或由 `7`～`10` 回到 `6`）時的 `turnDir` 正負決定，播放期間鎖定；`turnDir = 0` 維持上次朝向。朝左以 `scaleX = -1` 直接切換，不做漸變。
- 流程（#405）：`6`（播放前先設 `turnDir`） → `8` → `9` → `10` → `0`；折返為 `10` → `6` → `9`。`7` 保留在 `.riv` 內，目前不使用。
- `6` 與 `10` 為原地轉身（#405）：三張圖各播 9 格，腳不離地，不壓扁，也不揚塵。
- 走路原速每循環 60 格（1 秒），前進約 `456`（1024 座標）；腳不滑動的速度為 `sideWalkSpeed = 每秒位移 ÷ (456 × 顯示寬度 ÷ 1024)`。

**側走播放規則（#292 B4；實作 `packages/cat-rive-bridge/src/side-walk.ts`，對照資料 `tests/fixtures/behavior-layer/l3/side-walk.json`）：**

| L2 階段 | `localMotionIndex` | `turnDir` | `sideWalkSpeed` |
| --- | --- | --- | --- |
| `turn` | `6` | 朝向，先於 `6` 寫入 | `1` |
| `settle` | `8` | 朝向 | `1` |
| `stride` | `9` | 朝向 | 依實際速度換算 |
| `return` | `10` | 原朝向 | `1` |
| `return`（轉身途中取消） | `0` | `0` | `1` |

- 側走期間 `coreAnimIndex` 一律寫 `0`，正面與側面動作不會疊在一起；期間不播生命動畫，也不寫視線與歪頭。離開側面時，兩個動作欄位都要以目前姿勢補寫，先寫 `localMotionIndex = 0`，再把 `turnDir` 歸零。
- `sideWalkSpeed = 每秒貓寬數 × 貓寬 ÷ 貓圖顯示邊長 × 1024 ÷ 456`。
- 側走與轉身都沒有外加高度，影子與貓腳維持在地面。
- 側面動作依頭、背、尾範圍判定觸碰，朝左為左右鏡射，短腿另有一組（`touch.ts`；對照資料 `touch-body/cases.json` 的 `sideCases`）。
- 側面圖取圖或載入失敗時，改用正面圖重試一次，並維持正面走路；換貓或離開畫面的取消不算失敗（`runWithSideFallback`）。

`blinkTrigger` 為 `Trigger` 型 ViewModel 屬性，以畫面效果（眼眶收合）判定觸發；其餘屬性寫入後須可逐一讀回一致。

### 3.3 R-2 換圖失敗偵測與 R-3 `.riv` manifest＋SHA-256 fail-closed

**R-2（消除靜默失敗）：**

| 階段 | 檢查 | 失敗處理 |
| --- | --- | --- |
| 建置期（`scripts/rive-build.mjs`） | `rive verify` 為 `0 errors, 0 warnings`；`rive inspect --json --all` 之 `problems` 為 `[]`；`referenced` `ImageAsset` 恰 56 個（基本 17、姿勢 7、側面 20、臉部線稿 9、理毛 3）且 `name`／`assetId`／`uniqueName` 與 R-1 常數逐一相同、無契約外 `referenced` 資產；sidecar 檔恰為 `<槽位名稱>-<assetId>.png` 56 個；結構計數（舊 Input／Condition／`BlendState1DInput` 皆 `0`、`TransitionViewModelCondition` 與 `BlendState1DViewModel` 精確數量、`CatMainVM` 14 屬性名稱與型別）相符 | 任一不符即 exit 非 0，不得覆寫 `assets/rive/` 正式產物 |
| 載入前（各端） | `.riv` SHA-256 與 manifest 相同（R-3）；槽位圖片存在且 PNG 結構有效 | SHA 不符時全部槽位判 `error` 且不注入；單一槽位失敗回報 `missing`／`error` 並附原因 |
| 載入後（各端） | Web：本次注入的 26／36／56 槽皆 `requestedByRiv: true` 且 `status: 'loaded'`（`chest_ruff` 短毛可為 `fallback`；§3.1.3 的 9 槽不得為 `fallback`）；Android：每個交給 Runtime 的鍵值皆有 `registered` 紀錄且無解碼失敗 | 任一不符即判換圖失敗，須於 UI 或日誌明確呈現 |
| 測試期 | 單元測試鎖定 R-1 常數與本契約表格一致；E2E／實機以像素探針確認至少 1 個高對比槽位實際換圖 | 測試失敗即阻擋合併 |

**R-3（manifest＋SHA-256，fail-closed）：**

1. `scripts/rive-build.mjs` 於 `--publish` 成功後輸出 `assets/rive/shinuan_cat_core.manifest.json`，至少含 `file`、`versionedFile`／`version`、`sha256`、`size`、`riveCliVersion`、`watermarked`、`signed`、56 槽 `{ name, assetId, uniqueName }` 與 14 個 ViewModel 屬性 `{ name, type }`。
2. **Web：** 僅於建置／測試期核對 `.riv` SHA-256（manifest 與實體檔逐位元組一致）；正式執行期不強制計算，改以**檔名帶版本號**（`shinuan_cat_core.<SHA-256 前 12 碼>.riv`，內容變動檔名必變）防止瀏覽器快取舊檔。
3. **Android：** 維持載入前原生計算 SHA-256，不符即不注入。
4. 多份 `.riv` 副本之 SHA-256 須一致；SHA 缺漏、格式錯誤或不一致一律判失敗，不得預設通過（fail-closed）。

[↑ 回到頂部](#top)

---

<a id="sec-4"></a>

## 四、渲染雙鐵律（A／B）實作約束與降級防呆

1. **鐵律 A — 眼眶 Clipping Path 裁切（嚴禁單色塊遮額頭）：**
   - `CatMainSM` 中所有眨眼（`blinkTrigger`）、瞇眼（`happy_squint`）、熟睡（`sleep_closed`）、斜眉／委屈眼皮，必須以 Rive **Vector Clipping Path（`eye_clip_L`、`eye_clip_R`）** 動態縮放 `slot_eye_socket_L/R` 與 `slot_eye_iris_L/R` 之可見區域，並於裁切邊緣僅疊加 `#3A281E` 線稿。
   - **眨眼進度語意（跨端鎖定，2026-12-03 P1 定案）：** 眨眼過程以 `blinkProgress ∈ [0, 1]` 表示眼眶裁切的**閉合量**：`0` 為未眨（裁切視窗維持當前 `eyelidExprIndex` 的開合度），`1` 為全閉（`clipScaleY = 0`）；任一表情的實際開合度一律為 `表情開合度 × (1 − blinkProgress)`，超界或非有限值須 clamp 至 `[0, 1]`（`NaN` 歸 `0`）。`blinkProgress` **不是** `CatMainVM` ViewModel 屬性（Rive 端由 `blinkTrigger` 屬性驅動狀態機內部眨眼動畫），僅供渲染層契約模型、預覽工具及不經 Rive 自繪眼眶之平台共用，三端語意必須一致。`eyelidExprIndex === 2 (sleep_closed)` 時開合度恆為 `0`，`blinkTrigger` 不得使其重新張開。
   - **禁止事項：** 嚴禁在額頭或眼眶上方擺放任何填色矩形／弧形遮罩去蓋住眼睛。
2. **鐵律 B — 2.5D 球面視差轉身（嚴禁 `scaleX: +1 → 0 → -1` 紙片翻面）：**
   - 連續調整 `turnDir` 由 `-1.0` 至 `+1.0` 時：
     - `root`、`pelvis`、`torso`、`head` 之水平縮放 `scaleX` 必須恆滿足 **`scaleX >= 0.90`（永不壓扁至 `0` 或翻成負值）**。
     - 五官層依 `turnDir` 朝行進側前向平移（鼻嘴位移略大於眼眶，遠側眼眶寬度微縮約 `9%`）；`ear_L/R` 往反方向微退；`tail` 錨點於軀幹後方平滑繞移。
     - **跨中線微蹲（Squash-Pop，跨端鎖定，2026-12-03 P2 定案）：** 當 `turnDir` 的**有效正負號**改變時觸發一次微蹲事件（有效正負號取 `−1`／`+1`；`turnDir = 0` 時沿用上一個非零正負號，故抵達或停留在 `0` 皆**不**觸發，越過 `0` 至另一側始觸發）。微蹲為**以時間計之單次回彈動畫**（非以影格計），**規格鎖定峰值目標為 `scaleX ≈ 1.07`、`scaleY ≈ 0.94`**，於固定時長內以彈性曲線回到 `1.0 / 1.0`（`.riv` 僅決定微蹲**時長與彈性曲線**，不更動鎖定峰值目標；見第 4 點真相來源規則）。判定與播放由 **Rive `CatMainSM` 內部**依 `turnDir` 變化執行，宿主端僅平滑寫入 `turnDir` ViewModel 屬性，不另送微蹲屬性；微蹲期間再觸發則從頭重播、不疊加，作用於 `root` 疊乘後 `scaleX` 仍恆滿足 `>= 0.90`。
     - **異色瞳不變量：** `slot_eye_iris_L`（左藍）與 `slot_eye_iris_R`（右金）在整個 `turnDir ∈ [-1, +1]` 區間內永遠維持各自槽位與顏色，絕不鏡像對調。
3. **未知與空值安全降級：**
   - 於 ViewModel 寫入未實作之 Phase C `coreAnimIndex`（`8..13`；`6`／`7`／`14` 自 #262 PR-B 起放行）或非法負值／超界值時，狀態機轉移規則必須安全回退至 `0 (idle)`，並保持 `tailStateIndex` 獨立運作不閃退。
   - 若 `PetViewModel.behavior.iconIds` 為空陣列，`status_icon_anchor` 隱藏氣泡；若有值則依陣列順序呈現對應圖示，嚴禁 UI 層自判門檻補塞圖示。
4. **視差與表情幅度之真相來源（2026-12-03 P3 定案）：**
   - 鐵律 B 的五官前向位移量、雙耳反向位移與旋傾、尾巴繞移半徑、`pelvis/torso/head` 透視縮短比例、**微蹲時長與彈性曲線（不含微蹲峰值）**，以及鐵律 A 各 `eyelidExprIndex` 的開合度，**以 `SHINUAN-B2-01b` 目視驗收通過的 `shinuan_cat_core.riv` 為唯一真相來源**，本規格不鎖定這些微調數值。
   - 本規格**明確鎖定之數值門檻與不變量**為：`scaleX >= 0.90`、跨中線微蹲峰值 `scaleX ≈ 1.07 / scaleY ≈ 0.94`（`.riv` 不可偏離此鎖定目標）、鼻嘴位移幅度大於眼眶、遠側眼眶寬度約 `0.91`、雙耳與 `turnDir` 反向、尾巴繞移連續無突跳、異色瞳槽位不互換、線稿 `#3A281E`、`usesForeheadColorBlock = false`。
   - `packages/cat-rive-bridge` 內之 `TURN_REFERENCE_AMPLITUDES` 與 `EYELID_REFERENCE_OPENNESS` 屬預設參考值，不得作為驗收預期值；`SHINUAN-B2-01b` `.riv` 定案後，須另案將實際值回寫為上述常數供預覽與自繪端同步。

[↑ 回到頂部](#top)

---

<a id="sec-5"></a>

## 五、獨立 QA 驗收測試清單（`TC-B1-01` ～ `TC-B2-04`）

> **共用度量與 8-bit 判準（2026-12-03 PO 裁決 `D1`～`D6` 補錄；§2.2 合成公式、`L_REF = 0.88` 與 `[0.58, 0.94]` 前置不變量均零更動）：**
> - **`ΔRGB` 定義：** 8-bit 逐通道最大絕對差 `max(|R1 - R2|, |G1 - G2|, |B1 - B2|)`。
> - **8-bit 判準：** `a_fur === 1.0` 對應 `a_fur8 === 255`；`L_fur >= 0.88` 對應 `L_fur8 >= 225`（因 `224 / 255 ≈ 0.8784 < 0.88 <= 225 / 255 ≈ 0.8824`）。
> - **百分位數定義：** `p5`／`p50`／`p95` 一律以非預乘 8-bit RGBA 解碼值升冪排序後，採固定索引 `idx = clamp(round(q * (N - 1)), 0, N - 1)` 計算。

| 測項 ID | 所屬小單 | 驗證目標與斷言條件 |
| --- | :---: | --- |
| **`TC-B1-01`** | `SHINUAN-B1-02` | **線稿零染色不變量（阻擋）：** 對 `head`、`body_torso`、`ear_L`、`tail` 分別以 `#F7E2BC`（奶油）、`#5C3D2E`（海豹棕）、`#9EABB8`（藍灰）執行預合成，驗證四組斷言（樣本不足即不得判通過）：<br>• **`01-a`**（1024，`a_line8 === 255`，`head` 樣本 ≥ 20）：輸出 RGBA 與線稿緩衝**逐位元組相等**，且三色結果一致；<br>• **`01-b`**（512／1024，`a_fur8 === 0 ∧ a_line8 > 0`，樣本 ≥ 1）：輸出逐位元組相等且三色一致；<br>• **`01-c`**（512／1024，`0 < a_line8 < 255` 全集合，`a_fur` 代入實際值，樣本 ≥ 100）：與 §2.2 步驟 4 非預乘 `SrcOver` 理論值 `ΔRGB <= 1`、`a_final` 誤差 `<= 1`；<br>• **`01-d`**（512，`a_line8 >= 240`，樣本 ≥ 1）：與 `SrcOver` 理論值 `ΔRGB <= 1`。<br>*(註：線稿 `#3A281E` 核心色準分佈屬資產責任，本單僅附非阻擋報告並移交 `SHINUAN-B1-01b`。)* |
| **`TC-B1-02A`** | `SHINUAN-B1-02` | **合成器純白防發灰檢核（阻擋）：** 以 `primaryHex = #FAF6F0`、`coatPattern = 'solid'` 合成 `head` 與 `body_torso`（512 與 1024 皆必測），定義輸出亮度為 **gamma-encoded sRGB luma `L_out = 0.2126 * R + 0.7152 * G + 0.0722 * B`（歸一化 sRGB 通道值）**，令集合 `F = {a_fur8 === 255 ∧ L_fur8 >= 225}`：<br>• **`02A-a`**（疊線稿前毛色層，樣本下限 `head` 512≥50 / 1024≥500、`body` 512≥10 / 1024≥200）：`F` 內每像素皆等於 `(250, 246, 240)` 且 **`L_out >= 0.94`**（門檻 0.94 不變）；<br>• **`02A-b`**（最終輸出無線稿覆蓋之 `F` 像素）：恰為 `(250, 246, 240, 255)`；<br>• **`02A-c`**（最終輸出有線稿覆蓋之 `F` 像素）：與 `SrcOver` 理論值 `ΔRGB <= 1`；<br>• **`02A-d`**（最終輸出全部純毛底 `a_fur8 === 255 ∧ a_line8 === 0`，每零件每解析度 ≥ 10,000）：等於 `round(primary × clamp(L_fur / 0.88))`（`ΔRGB <= 1`）且 `R >= G >= B`；<br>• **`02A-e`**（全輸出）：`lightnessDelta`/`saturationDelta` 設非零與設為 0 時輸出逐位元組相同（未二次套用）；<br>• **`02A-f`**（合成 fixture，每解析度 ≥ 256）：`L8 ∈ {225, 230, 240}` 輸出恰為 `#FAF6F0`，`L8 = 219` 滿足 `L_out >= 0.94`。 |
| **`TC-B1-02B`** | `SHINUAN-B1-01b`（`B1-02` 只報告） | **白貓整體視覺效果（正式上線阻擋門檻，2026-12-03 PO 裁決定案）：** 量測純白（`#FAF6F0`、`coatPattern = 'solid'`）合成後內部純毛底像素（`a_fur8 === 255 ∧ a_line8 === 0` 且距邊緣 ≥ 羽化寬度；512／1024 分開量，每零件分母 ≥ 1,000，不足判 `INCONCLUSIVE`），於 `SHINUAN-B1-02` 僅輸出非阻擋報告；於 **`SHINUAN-B1-01b`（升級為自動化測試阻擋斷言）及所有玩家可見版本（`B2-01` 視覺驗收、Beta、商店截圖）為正式阻擋門檻**：純白輸出 `luma p50 >= 0.94`、`L_fur p50 ∈ [0.86, 0.88]`、`L_fur >= 0.88`（`L_fur8 >= 225`）面積比 `15%～35%`、`L_fur p5 ∈ [0.62, 0.72]`、`min / max ∈ [0.58, 0.94]`。*(註：線稿 `#3A281E` 核心色準門檻同步定案於 [PHASE-B-2D-ART-PIPELINE-SPEC.md](PHASE-B-2D-ART-PIPELINE-SPEC.md) §6：針對 `1024×1024` 原始母片 `*_linework.png` 逐件取樣 `{a_line8 === 255 ∧ luma8 <= 0.25}` 排除抗鋸齒與非墨色區，每零件分母 `N >= 20`、不足判 `INCONCLUSIVE` 不得判 PASS；通過門檻為 `ΔRGB` `p50 <= 10`、`p95 <= 25`、暖色序 `R >= G >= B >= 95%`。)* |
| **`TC-B1-03`** | `SHINUAN-B1-02` | **七大圖層與異色瞳相容合成：** 依序合成 `solid`、`colorpoint`、`tabby_mackerel`、`bicolor_tuxedo`、`calico`、`tortoiseshell`、`starry_rare` 共 7 種花色與 `heterochromia_blue_gold`，驗證 `slot_eye_iris_L` 主色為 `#5C95C9`、`slot_eye_iris_R` 主色為 `#D89438`、高光點維持純白 `#FFFFFF`，且所有遮罩像素嚴格裁切於 `a_fur > 0` 範圍內。 |
| **`TC-B1-04`** | `SHINUAN-B1-02` | **效能與快取基準（2026-12-07 `#136` PO 裁決對齊 §2.3）：** 完成單隻測試貓全部需合成之動態零件槽位（對齊 §2.1／§3.1 完整組裝組，純像素合成不含 PNG 編碼／解碼 I/O）：<br>• **`512×512` 演算法回歸基準（保留不放寬）：** 連續 20 次中位數耗時 **`< 20 ms`**；<br>• **`1024×1024` 正式 Rive 注入基準：** 連續 20 次中位數耗時 **`< 80 ms`**；<br>• 相同 `cacheKey` 重複呼叫命中快取且 `0 ms` 重新計算。 |
| **`TC-B2-01`** | `SHINUAN-B2-01` | **鐵律 A（眼皮 Clipping Path）：** 於重點色、虎斑與三花 3 種多色額頭上以 ViewModel 屬性寫入切換 `eyelidExprIndex = 0..5` 並觸發 `blinkTrigger`，確認額頭花紋連續完整、零單色塊接縫。 |
| **`TC-B2-02`** | `SHINUAN-B2-01` | **鐵律 B（2.5D 轉身＋異色瞳保護）：** 以 ViewModel 屬性連續掃描 `turnDir` 自 `-1.0 → 0.0 → +1.0`，驗證全過程 `scaleX >= 0.90` 無紙片翻面，且藍金異色瞳左藍右金位置始終正確不對調。 |
| **`TC-B2-03`** | `SHINUAN-B2-01` | **Phase B 動作範圍與安全降級：** 驗證 `coreAnimIndex = 0..5`（6 支 P0-B）及 `6／7／14`（#262 PR-B 提前啟用）與 `tailStateIndex = 0..7`（8 種尾巴軌）以 ViewModel 屬性寫入後獨立平行運作流暢；寫入 Phase C 保留值 `8..13`（含 `8=drag`）、負值、超界與非整數時確定性安全回退 `0 (idle)` 零崩潰，且 `packages/contracts` 與 `packages/game-core` 零修改。 |
| **`TC-B2-04`** | `SHINUAN-B2-01b` | **後腿 Rive 舞台實測驗證（2026-12-03 PO 裁決 `B1-01c D8` / `B2-01b D7` 補錄）：** 於 Rive 舞台實測 `leg_L`／`leg_R` 下列 3 項表現，並留存**截圖或錄影**證據（存放於對應任務之 `previews/`，不入主 Repo）：<br>1. **2.5D 轉身：** `turnDir` 變化過程中雙後腿視差與相對位置自然協調；<br>2. **轉身彈性微蹲（Squash-Pop）：** 跨中線觸發微蹲（鎖定峰值 `scaleX ≈ 1.07 / scaleY ≈ 0.94`）時腿部形變與回彈正常；<br>3. **大腿根骨骼旋轉與前手遮蔽：** 大腿根骨骼旋轉時無破口或露縫，且後腿對前手（`arm_L`／`arm_R`）的遮蔽關係合理。 |

[↑ 回到頂部](#top) ｜ [← 回到 Phase B 拆解地圖](PHASE-B-SPEC-MAP.md)
