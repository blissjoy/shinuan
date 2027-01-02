<a id="top"></a>

# Phase B / C 美術與 UI 產圖 Prompt 總彙整技術文件

> **導覽與追溯：** [← 回到規格入口](README.md#phase-b) ｜ [參考圖集中目錄（`docs/art-references/`）](../art-references/README.md) ｜ [2D 美術管線規格書](PHASE-B-2D-ART-PIPELINE-SPEC.md) ｜ [手機 UI/UX 與桌面 App 跳台設計](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md) ｜ [領養繁育 UX 規格書](SPEC-ADOPT-01-adoption-breeding-ux.md)
>
> **文件性質：** Phase B / C 美術與 UI 產圖 Prompt 單一總表。定稿批次依 Master PRD **v2.1.38** 於 2026-12-29 整編。2026-12-31 整併工具紀錄時的主線基準為 `f3d26c1`（Master PRD **v2.1.42**）。
>
> **路徑約定：** 本文件已移除所有本機絕對路徑；`docs/...` 與 `assets/...` 為本 Repo 相對路徑，`art-assets/...` 與 `tasks/...` 為內部交接目錄相對路徑。

> **[Antigravity 產圖與資產對照（#423）](#agy-index)**　2026-12-31 補入工具呼叫紀錄。定稿批次與歷史候選分列，候選紀錄不代表採用或授權通過。

---

## 一、盤點總覽與索引

本文件整編 `blissjoy/shinuan` 所有現行有效之美術與 UI 產圖（Image Generation）定稿批次（依批次由新到舊排列），逐字保留完整英文 Prompt、參考圖（Reference Anchors）與負面排除規則（Negative / Removal Rules）；已廢棄之舊版草案（例如 `#250` 舊 `batch-08`/`batch-09`）已由正式重繪版取代，不重複收錄。

| 章節 | 來源 Issue / 規格 | 狀態 | 主題與產出範圍 | Prompt 數量 |
| --- | --- | --- | --- | --- |
| [附錄｜Antigravity 索引](#agy-index) | [#423](https://github.com/blissjoy/shinuan/issues/423) | 查核紀錄 | 161 項資產，含候選及母圖對照 | 120 段工具指令（與定稿批次有重疊，不另加總） |
| [二十二、`#437`（`SHINUAN-SHOP-01`）](#sec-437) | [#437](https://github.com/blissjoy/shinuan/issues/437) | 定稿收錄（2027-01-02 入庫，`D-437-09` 完成 `#423` 商業化登錄） | 商店與背包美術（`SHOP-01`～`SHOP-14`）：拾暖小舖 Logo／橫幅、免費糧水、空貨架／空背包、工具列圖示、積分／探索／分類／籌備預告／免費徽章圖示 | 14 張（14 段完整英文 Prompt） |
| [二十一、`#434`（`#431`）](#sec-434) | [#434](https://github.com/blissjoy/shinuan/issues/434) | 定稿收錄（2026-12-31 入庫） | 理毛動作三款身體姿勢 `pose_groom_face`／`pose_groom_chest`／`pose_groom_leg`：毛底、線稿與 5 款花色遮罩（`batch-431-groom`） | 21 張（21 段 Prompt） |
| [二十、`#419`（`#410`）](#sec-419) | [#419](https://github.com/blissjoy/shinuan/issues/419) | 定稿收錄（2026-12-29 入庫） | 貓家「貓砂鏟」按鈕圖示（`batch-410-litter-scoop`） | 1 張（1 段 Prompt） |
| [十九、`#411`（`#410`）](#sec-411) | [#411](https://github.com/blissjoy/shinuan/issues/411) | 定稿收錄（2026-12-29 入庫） | 貓家「貓砂盆（乾淨／便便／尿塊／便便＋尿塊）」4 態家具圖（`batch-410-litter-box`） | 4 張（4 段 Prompt） |
| [十八、`#402`（`#395`）](#sec-402) | [#402](https://github.com/blissjoy/shinuan/issues/402) | 定稿收錄（2026-12-28 入庫） | 貓家「倒掉飼料／倒掉水」按鈕圖示（`batch-395-bowl-pour`） | 2 張（2 段 Prompt） |
| [十七、`#371`（`#292`／`#370`）](#sec-371) | [#371](https://github.com/blissjoy/shinuan/issues/371) | `CLOSED` / 定稿（2026-12-25 入庫） | 無耳標準圓頭（2 張，`batch-292-stage3-variants`）＋小貓門開／關與桌面小房子（3 張，`batch-370-door-house`） | 5 張（5 段 Prompt） |
| [十六、`#347`（`SHINUAN-ART-ROOM-02`）](#sec-347) | [#347](https://github.com/blissjoy/shinuan/issues/347) | `CLOSED` / 定稿（2026-12-24 入庫） | 房間生活道具零件：水碗 3 態＋飼料碗 3 態＋毛線球（微立體繪本風，`batch-347-room-props`） | 7 張（7 段 Prompt） |
| [十五、`#335`（`#333`）](#sec-335) | [#335](https://github.com/blissjoy/shinuan/issues/335) | `CLOSED` / 定稿（2026-12-24 入庫） | 房間背景重畫（日／夜）＋5 種家具零件化（微立體繪本風，`batch-335-room-3d`） | 7 張（7 段 Prompt） |
| [十四、`#331`（`#292` 階段 3）](#sec-331) | [#331](https://github.com/blissjoy/shinuan/issues/331) | `CLOSED` / 定稿（2026-12-25 入庫） | 側面走路全品種變體補圖（頭型／耳型／眼型／體型／短腿／尾型，`batch-292-stage3-variants`） | 28 張（28 段 Prompt） |
| [十三、`#314`（`#292` 階段 2）](#sec-314) | [#314](https://github.com/blissjoy/shinuan/issues/314) | `CLOSED` / 定稿（2026-12-23 入庫） | 側面走路＋轉身切換 階段 2 花色 Mask 補完（含追加 `pose_turn_15`，`batch-292-stage2-masks`） | 31 張（31 段 Prompt） |
| [十二、`#313`（`#292` 階段 1）](#sec-313) | [#313](https://github.com/blissjoy/shinuan/issues/313) | `CLOSED` / 定稿（2026-12-23 入庫） | 側面走路＋轉身切換 階段 1 母片與轉身過渡幀（含 Comment #3 追加 `pose_turn_15` 與 `side_tail` v2，`batch-292-stage1`） | 25 張（1 基準貓＋24 張生圖，含 Comment #3 追加／重抽 Prompt） |
| [十一、`#262`（`#308`／`#309`）](#sec-262) | [#308](https://github.com/blissjoy/shinuan/issues/308) / [#309](https://github.com/blissjoy/shinuan/issues/309) | 定稿收錄（2026-12-22 入庫） | PR-B 新身體姿勢 `pose_loaf`／`pose_play`／`pose_side_sleep`（#308）與 `pose_stretch`（#309）：毛底、線稿與 5 款花色遮罩（沿用 `#260` 第 8／9 批流程；`batch-262`） | 28 張（28 段 Prompt） |
| [二、`#260`](#sec-260) | [#260](https://github.com/blissjoy/shinuan/issues/260) | 定稿收錄 | 三大桌面姿勢重繪毛底／線稿（`batch-08-redraw`，6 張）與花色遮罩（`batch-09-redraw`，15 張）；**正式取代已廢棄之 `#250` 舊 `batch-08`/`batch-09`** | 21 張（含 3 組 Step 1→Step 2 完整譜系，共 24 段 Prompt） |
| [三、`#275`](#sec-275) | [#275](https://github.com/blissjoy/shinuan/issues/275) | `CLOSED` / 定稿 | 全系統耳／四肢／尾補齊花色遮罩（`batch-11` 前肢 12 ＋ `batch-12` 耳朵 24 ＋ `batch-13` 後肢 12 ＋ `batch-14` 尾巴 20） | 68 張（68 段 Prompt） |
| [四、`#250`](#sec-250) | [#250](https://github.com/blissjoy/shinuan/issues/250) | 定稿沿用 | 四肢三花遮罩（`batch-10`，`standard` 8 ＋ `short_legs` 8；註：同 Issue 舊 `batch-08`/`batch-09` 已廢棄並由 `#260` 取代） | 16 張（16 段 Prompt） |
| [五、`#230`/`#231`](#sec-230) | [#230](https://github.com/blissjoy/shinuan/issues/230) / [#231](https://github.com/blissjoy/shinuan/issues/231) | `CLOSED` / 定稿 | 領養與育種 UI 背景與 14 Icon（唯一來源：`docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md` §5） | 7 項清冊（6 段 Prompt，`P-05` 原 §5.4 未附全文） |
| [六、`#215`](#sec-215) | [#215](https://github.com/blissjoy/shinuan/issues/215) | `CLOSED` / 定稿 | 爸爸／媽媽候選房與育兒房純背景圖（`batch-07`，`768×1376` 9:16 滿版） | 3 張（3 段 Prompt） |
| [七、`#211`](#sec-211) | [#211](https://github.com/blissjoy/shinuan/issues/211) | `CLOSED` / 定稿 | 第 6 批（`batch-06`）新頭型（3×6）與新體型（4×5）花色遮罩 `mask_*`（`6-38` 已原地採用 `v2` 定版） | 38 張（38 段 Prompt） |
| [八、`#165`](#sec-165) | [#165](https://github.com/blissjoy/shinuan/issues/165) | 定稿收錄 | Phase B/C 分批產圖通用鐵律與 `batch-01`～`batch-05`（含第 5 批 21 張完整 Prompt；第 6 批已併入第七章 `#211`） | 21 張（21 段 Prompt） |
| [九、`#127`](#sec-127) | [#127](https://github.com/blissjoy/shinuan/issues/127) | `CLOSED` / 基準 | 拾暖手機 App 畫面視覺基準與貓房場景（含 `01`～`03`、`4A`/`4B`、`05_father_room_v1`、`06_litter_room_v1`） | 7 組（7 段 Prompt） |
| [十、`#87`](#sec-87) | [#87](https://github.com/blissjoy/shinuan/issues/87) | `CLOSED` / 定稿 | `SHINUAN-B1-01` 測試貓補圖清單（選項 A ＋ 選配 ＋ 單件眼皮 `1.0x`） | 20 組清單（18 段 Prompt） |

> **進行中備註（2026-12-27）：** [#397](https://github.com/blissjoy/shinuan/issues/397)（側面杏仁眼、垂垂萌眼重畫 2 張）目前尚在 `OPEN` 且待 PO 目視驗收，定稿入庫後再補入本文件。
>
> **附註 — 其餘曾於早期索引命中 `prompt` 但不含產圖指令之 Issue（僅供稽核追溯）：**
> `#143`（QA 歷史紀錄稽核派工範本 `TEMPLATE-prompt-copilot-qa.md`）、`#120`（Phase A 後架構決策引用 `#127`/`#165`）、`#109`（純文件補錄 `leg_L/R` 追蹤單，Prompt 本體已入 `PHASE-B-2D-ART-PIPELINE-SPEC.md` §5.4）、`#104`（提及 `prompt-claude-dev.md`）、`#86`（`SHINUAN-B1-01` 主單，引用 `#87`）、`#59`／`#19`／`#18`／`#17`（僅提及開發或 QA 派工檔名）。

---

## 核心產圖共通鐵律速查（跨 Issue 彙整）

1. **背景色三分法（嚴禁寫 `transparent background` 或棋盤格）：**
   - **毛底灰階（`fur_base`）／純線稿（`linework`）／深色表情件：** 使用純白底 `#FFFFFF`。
   - **含白色區域之零件（如白眼高光、含白毛區域、UI 小 Icon）：** 使用純綠幕 `#00FF00`（或依批次指定）。
   - **花色遮罩（`mask_*`）：** 使用純黑底 `#000000` ＋ 純白柔邊毛觸 `#FFFFFF`（0% 飽和度純灰階，禁止外框線與灰底光暈）。
2. **毛皮兩段分離法（像素鎖定）：**
   - 先產 A 版 `fur_base`（純無彩色灰階，0% 飽和度，無外框線），再將 A 版作為參考圖回傳 AI 產出 B 版 `linework`（像素鎖定輪廓，僅暖深棕 `#3A281E` 細線稿）。
3. **柔和粉彩厚塗去排線規範（`#260` 定版）：**
   - 統一採柔和粉彩與水粉厚塗繪本質感（`soft velvety painterly dry-pastel and gouache storybook rendering`），毛底灰階落於中高明度中灰調（`#9E9E9E`～`#E2E2E2`，平均約 `#C8C8C8`，確保動態著色飽和度豐富不死白），線稿採極細暖深棕 `#3A281E` 輪廓。
   - **嚴禁**素描排線（`NO pen-and-ink`、`NO colored-pencil hatching`、`NO cross-hatching`）、過粗黑框與過白亮毛底。
4. **姿勢構造與部位純淨鐵律（`#260` 定版）：**
   - **實心圓潤肩頸：** 頭部重疊處（如 `sleep_curl`）必須為閉合實心圓潤蓬鬆肩頸輪廓，嚴禁雙層中空領口、圓筒領圈或毛外浮動橢圓線。
   - **圓潤無尾屁股：** 所有身體姿勢（含 `jump_leap`、`belly_roll`）須維持平滑圓潤無尾臀部，嚴禁畫出短球尾、尾樁或毛球（尾巴由獨立圖層組裝）。
   - **無裸露灰白肉球：** 貓掌一律採蓬鬆毛絨團狀或側面／背面視角呈現，嚴禁畫出裸露掌墊與灰白肉球（`NO exposed bare soles`、`NO paw pads`、`NO toe beans`）。
5. **三花 Patch B 雙圖上傳防重疊鐵律（`#275` / `#260`）：**
   - 產製 `mask_calico_patch_b` 時，**必須同時上傳 2 張參考圖**：`上傳 1` 為該部位最終定稿 `fur_base`，`上傳 2` 為同部位剛定稿之 `mask_calico_patch_a` 作為互斥遮罩（`EXCLUSION mask`），確保 A/B 色塊維持純黑 `#000000` 間隙不重疊（`B` 同時供玳瑁深色斑共用）。
6. **手機 UI 與場景圖防呆：**
   - 若 AI 誤畫出手機外框、桌面或手部，需加註 `Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.`；純空房背景須明定 `ZERO cats / kittens / animals` 與 `ZERO UI text / icons / buttons`。

---

<a id="sec-260"></a>

## 二、#260｜三大桌面姿勢重繪毛底／線稿（`batch-08-redraw`）與花色遮罩（`batch-09-redraw`）

- **來源 Issue：** [#260](https://github.com/blissjoy/shinuan/issues/260)（整合定稿留言）
- **替代聲明：** 本章正式取代已廢棄之 `#250` 舊 `batch-08`（姿勢毛底／線稿）與舊 `batch-09`（姿勢花色遮罩）。

### 2.1 第 8 批重繪（`batch-08-redraw`）完整產圖與局部修圖 Prompt（單一權威清單，2026-12-19 18:06 整合）

- **關聯裁定：** 依 PO 2026-12-18 裁定重繪 `sleep_curl`、`jump_leap`、`belly_roll` 三組毛底與線稿，修正：① 畫風統一為柔和粉彩厚塗（去除素描排線、過粗黑框、過白亮毛底）；② `sleep_curl` 實心圓潤肩頸（去除雙層中空領口與毛外浮動橢圓線）；③ `jump_leap` 圓潤無尾屁股（去除短球尾）；④ 貓掌採蓬鬆毛絨團狀、不畫裸露灰白肉球。
- **規則：** 全部 `1024×1024`（1:1 正方形，若工具產 `2048×2048` 由管線無損降採樣）、**純白底 `#FFFFFF`**（不需綠幕）；下載若為 `.jpg` 直接以同主檔名存 `.jpg` 即可。
- **產出譜系：** 下方保留全部 6 張 **初版（v1）基礎 Prompt**，並於有局部修圖之 3 張下方緊接附上 **第二段局部修圖（v2）Prompt**，確保每張定稿皆可完整追溯重現。
- **連動提醒：** 本批 3 組全數定稿後，對應之 `batch-09` 15 張姿勢花色遮罩須依最終 `fur_base` 輪廓同步重製。

---

#### 8R-1-A｜側面蜷縮趴睡身體 — 灰階毛底（v1 定稿 ✅）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated cozy curled-up side-lying sleeping cat BODY torso with softly tucked plump furry paws (warm chubby rounded loaf-curl silhouette seen from a gentle 3/4 side view, ready for a separate head layer to overlap on the upper-left shoulder and a separate tail layer to wrap at the lower-right). STYLE MATCH: Match the soft velvety painterly dry-pastel and gouache storybook rendering and chubby plush proportions of mom_exotic_cream.jpg and ANCHOR_01_master_grayscale_cat.jpg—smooth blended fur volume with soft cloudy shading and delicate fluffy edge softness. STRICTLY NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. STRICT ANATOMY RULES: Include ONLY the solid curled furry body and tucked fluffy paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. At the upper-left neck/shoulder area, render a CLOSED, SOLID, softly rounded fluffy fur shoulder contour (like a plush doll body—STRICTLY NO hollow neck opening, NO cylindrical collar rim, NO double-layered neck ring, NO dark inner cavity, NO floating oval line above the fur). Tucked paws must be fluffy fur-covered rounded mittens with NO exposed bare soles or paw pads. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

---

#### 8R-1-B｜側面蜷縮趴睡身體 — 純線稿（v1 定稿 ✅）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__linework.png`

```text
Using the uploaded grayscale curled sleeping cat body (pose_sleep_curl_body__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle tucked-paw crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO floating oval line above the shoulder, NO paw pads. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

---

#### 8R-2-A｜側身躍起／飛躍身體 — 灰階毛底（向右飛躍；向左由 Rive `scaleX=-1` 鏡像共用）

##### Step 1（v1 基礎產圖）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated mid-leap jumping cat BODY torso with 4 outstretched fluffy legs/paws in a playful 3/4 side view leaping toward the right (front paws reaching forward and slightly upward, hind legs stretched smoothly behind, chubby body gently arched in mid-air, ready for a separate head layer to overlap at the front-right shoulder). STYLE MATCH: Match the soft velvety painterly dry-pastel and gouache storybook rendering and chubby plush proportions of mom_exotic_cream.jpg and ANCHOR_01_master_grayscale_cat.jpg—smooth blended fur volume with soft cloudy shading and delicate fluffy edge softness. STRICTLY NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. STRICT ANATOMY RULES: Include ONLY the leaping furry torso and 4 outstretched legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. At the front-right shoulder, render a CLOSED, SOLID softly rounded fluffy fur contour (NO hollow neck opening or collar rim). At the rear-left hip/rump, render a SMOOTH, CLEAN, ROUND fluffy rump curve with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom, ZERO nub (a separate modular tail will be placed behind the rump). All 4 paws (especially the front-right paw) must be plump fluffy fur-covered rounded paws viewed from the side/dorsal angle—STRICTLY NO exposed bare soles, NO visible paw pads, NO toe beans. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8—NO washed-out pure white fur interior, NO pure black). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

##### Step 2（v2 局部修圖：移除右前掌 5 顆灰色肉球）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base_v2.png`

```text
Perform a STRICTLY pixel-locked surgical edit on the uploaded grayscale leaping cat body (pose_jump_leap_body__fur_base.png). Keep 99% of the image—pose, outer silhouette, proportions, neck contour, smooth tail-free rump, hind legs, closer front paw, soft velvety neutral grayscale fur shading, and 100% pure solid flat white background (#FFFFFF)—EXACTLY IDENTICAL without shifting, scaling, or redrawing. Edit ONLY the underside of the extended far/upper front-right paw: completely remove the 5 small gray paw pads / toe beans and seamlessly replace that area with soft, smooth, fluffy neutral grayscale fur (#A8A8A8 to #DEDEDE) matching the surrounding paw fur texture. Keep the outer contour of that paw 100% unchanged so it remains perfectly pixel-aligned with the existing linework. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), NO dark outline, NO shadows, NO text.
```

---

#### 8R-2-B｜側身躍起／飛躍身體 — 純線稿（v1 定稿 ✅）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__linework.png`

```text
Using the uploaded grayscale leaping cat body (pose_jump_leap_body__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle limb/toe-divider hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy belly/fur strokes, NO thick black ink outlines, NO tail stub or pom-pom at the rump, NO paw pads or toe beans on any paw. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

---

#### 8R-3-A｜仰躺翻肚撒嬌身體 — 灰階毛底

##### Step 1（v1 基礎產圖）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated playful belly-up lying cat BODY torso with 4 cute plump curled paws tucked softly near the round fluffy belly (cozy supine roll silhouette ready for a separate head layer to overlap at the upper-center/slightly tilted shoulder). STYLE MATCH: Match the soft velvety painterly dry-pastel and gouache storybook rendering and chubby plush proportions of mom_exotic_cream.jpg and ANCHOR_01_master_grayscale_cat.jpg—smooth blended fur volume with soft cloudy shading and delicate fluffy edge softness. STRICTLY NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. STRICT ANATOMY RULES: Include ONLY the fluffy belly-up torso and 4 curled paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. At the upper neck/shoulder area, render a CLOSED, SOLID softly rounded fluffy fur contour (NO hollow neck opening or collar rim). All 4 curled paws (especially both hind paws) must be plump fluffy fur-covered rounded mittens curled inward so the furry backs/sides of the paws face the viewer—STRICTLY NO exposed bare paw soles, NO visible paw pads, NO gray toe beans. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8—NO washed-out pure white fur interior, NO pure black). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

##### Step 2（v2 局部修圖：移除右下圓球短尾＋移除雙後腳灰色肉球）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`

```text
Perform a STRICTLY pixel-locked surgical edit on the uploaded grayscale belly-up cat body (pose_belly_roll_body__fur_base.png). Keep the torso, upper neck contour, both curled front paws, overall proportions, soft velvety neutral grayscale fur shading, and 100% pure solid flat white background (#FFFFFF) EXACTLY IDENTICAL without shifting, scaling, or redrawing. Make ONLY TWO clean surgical edits: (1) COMPLETELY REMOVE the round stubby bobtail / fluffy ball protruding behind the lower-right rump, leaving a smooth, clean, continuous rounded furry rump/hip curve against pure solid white (#FFFFFF) with ZERO tail, ZERO stub, and ZERO nub; (2) on BOTH hind paws, completely remove the exposed gray paw pads / toe beans and seamlessly replace them with soft, smooth, fluffy neutral grayscale fur (#A8A8A8 to #DEDEDE) matching the surrounding paw fur texture, keeping the outer contours of both hind paws unchanged. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), NO dark outline, NO shadows, NO text.
```

---

#### 8R-3-B｜仰躺翻肚撒嬌身體 — 純線稿

##### Step 1（v1 基礎產圖）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__linework.png`

```text
Using the uploaded grayscale belly-up cat body (pose_belly_roll_body__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle curled-paw crease/toe-divider hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy belly tuft lines, NO thick black ink outlines, NO paw pads or toe-bean outlines on any paw. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

##### Step 2（v2 局部修圖：移除右下圓球短尾並對齊 `v2` 毛底）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__linework.png`
- **上傳 3：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__linework_v2.png`

```text
Perform a STRICTLY pixel-locked surgical edit on the uploaded linework layer (pose_belly_roll_body__linework.png), aligned 100% identically to pose_belly_roll_body__fur_base_v2.png. Keep all existing ultra-thin warm dark-brown (#3A281E) outer contours of the torso, front paws, hind paws, and open top neck area EXACTLY IDENTICAL without moving, resizing, or thickening any stroke (matching mom_exotic_cream.jpg's finest soft stroke weight). Make ONLY ONE edit: COMPLETELY REMOVE the round stubby bobtail / ball outline at the lower-right rump and smoothly continue the rump's thin outer contour to match pose_belly_roll_body__fur_base_v2.png's tail-free rounded hip curve exactly. Leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shading, NO paw pads, NO extra lines, NO shadows, NO checkerboard.
```


---

### 2.2 第 9 批重繪（`batch-09-redraw`）：三大桌面姿勢體型花色遮罩（5 款 × 3 姿勢 ＝ 15 張，2026-12-19 18:10 補入）

- **規則（對齊 `#211`、`#250` 與 `#275` 最新遮罩規範；體型不含 `mask_colorpoint`）：**
  - 全部 `1024×1024`（1:1 正方形，若工具產 `2048×2048` 由管線無損降採樣）、**純黑底 `#000000` ＋ 純白柔邊毛觸 `#FFFFFF`**（0% 飽和度純灰階，嚴禁外框線、灰霧溢邊、五官與文字；白色區域嚴格限定在 `fur_base` 輪廓內）。
  - 一般花色（`tabby_mackerel`、`bicolor_tuxedo`、`calico_patch_a`、`starry_rare`）只上傳對應的 **1 張定稿 `fur_base`**。
  - **三花副色塊 B（`calico_patch_b`）依 `#275` 規範同時上傳 2 張**：`上傳 1` 為定稿 `fur_base`、`上傳 2` 為同姿勢剛產出的 `mask_calico_patch_a.png`，確保 A/B 色塊維持純黑間隙不重疊。
  - 下載若為 `.jpg` 直接以同主檔名存 `.jpg` 即可。

---

#### 9R-1-1｜趴睡身體 — 虎斑遮罩（`pose_sleep_curl_body__mask_tabby_mackerel.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_sleep_curl_body__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale curled sleeping cat body (pose_sleep_curl_body__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the curled back, flank, and tucked legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

---

#### 9R-1-2｜趴睡身體 — 賓士白塊遮罩（`pose_sleep_curl_body__mask_bicolor_tuxedo.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_sleep_curl_body__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale curled sleeping cat body (pose_sleep_curl_body__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (chest bib, lower belly, and tucked front/hind paws) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the back, upper sides, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-1-3｜趴睡身體 — 三花主色塊 A（`pose_sleep_curl_body__mask_calico_patch_a.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_sleep_curl_body__mask_calico_patch_a.png`

```text
Using the uploaded grayscale curled sleeping cat body (pose_sleep_curl_body__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 large organic rounded calico patches (Patch A: one on the upper-left shoulder/back and one on the rear-right haunch) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the mid-back saddle and lower flank for Patch B. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-1-4｜趴睡身體 — 三花副色塊 B（`pose_sleep_curl_body__mask_calico_patch_b.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **上傳 2：** `art-assets/batches/batch-09-redraw/pose_sleep_curl_body__mask_calico_patch_a.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_sleep_curl_body__mask_calico_patch_b.png`

```text
Using pose_sleep_curl_body__fur_base.png as an EXACT pixel-locked silhouette guide and pose_sleep_curl_body__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: positioned on the mid-back saddle and lower flank) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-1-5｜趴睡身體 — 星空微光遮罩（`pose_sleep_curl_body__mask_starry_rare.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_sleep_curl_body__mask_starry_rare.png`

```text
Using the uploaded grayscale curled sleeping cat body (pose_sleep_curl_body__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally across the curled back and flank in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-2-1｜飛躍身體 — 虎斑遮罩（`pose_jump_leap_body__mask_tabby_mackerel.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_jump_leap_body__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale leaping cat body (pose_jump_leap_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the arched back, flank, and outstretched legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

---

#### 9R-2-2｜飛躍身體 — 賓士白塊遮罩（`pose_jump_leap_body__mask_bicolor_tuxedo.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_jump_leap_body__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale leaping cat body (pose_jump_leap_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (chest bib, underside belly strip, and all 4 paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the arched back, upper sides, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-2-3｜飛躍身體 — 三花主色塊 A（`pose_jump_leap_body__mask_calico_patch_a.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_jump_leap_body__mask_calico_patch_a.png`

```text
Using the uploaded grayscale leaping cat body (pose_jump_leap_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 large organic rounded calico patches (Patch A: one on the front-right shoulder/upper back and one on the rear-left hip/thigh) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the mid-back and lower flank for Patch B. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-2-4｜飛躍身體 — 三花副色塊 B（`pose_jump_leap_body__mask_calico_patch_b.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base_v2.png`
- **上傳 2：** `art-assets/batches/batch-09-redraw/pose_jump_leap_body__mask_calico_patch_a.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_jump_leap_body__mask_calico_patch_b.png`

```text
Using pose_jump_leap_body__fur_base_v2.png as an EXACT pixel-locked silhouette guide and pose_jump_leap_body__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: positioned on the mid-back saddle and lower-mid flank) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-2-5｜飛躍身體 — 星空微光遮罩（`pose_jump_leap_body__mask_starry_rare.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_jump_leap_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_jump_leap_body__mask_starry_rare.png`

```text
Using the uploaded grayscale leaping cat body (pose_jump_leap_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally along the arched back and flank in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-3-1｜翻肚身體 — 虎斑遮罩（`pose_belly_roll_body__mask_tabby_mackerel.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_belly_roll_body__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale belly-up cat body (pose_belly_roll_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes along the outer sides/flanks, legs, and subtle soft spotted belly markings in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

---

#### 9R-3-2｜翻肚身體 — 賓士白塊遮罩（`pose_belly_roll_body__mask_bicolor_tuxedo.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_belly_roll_body__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale belly-up cat body (pose_belly_roll_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (large soft central chest and round fluffy belly plus all 4 paws/socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the outer side flanks and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-3-3｜翻肚身體 — 三花主色塊 A（`pose_belly_roll_body__mask_calico_patch_a.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_belly_roll_body__mask_calico_patch_a.png`

```text
Using the uploaded grayscale belly-up cat body (pose_belly_roll_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 organic rounded calico patches (Patch A: one wrapping onto the upper-left side/arm and one on the lower-right hip) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the upper-right shoulder and lower-left flank for Patch B. Keep the rest of the belly and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-3-4｜翻肚身體 — 三花副色塊 B（`pose_belly_roll_body__mask_calico_patch_b.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`
- **上傳 2：** `art-assets/batches/batch-09-redraw/pose_belly_roll_body__mask_calico_patch_a.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_belly_roll_body__mask_calico_patch_b.png`

```text
Using pose_belly_roll_body__fur_base_v2.png as an EXACT pixel-locked silhouette guide and pose_belly_roll_body__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: wrapping onto the upper-right shoulder and lower-left flank) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the belly and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

#### 9R-3-5｜翻肚身體 — 星空微光遮罩（`pose_belly_roll_body__mask_starry_rare.png`）
- **上傳 1：** `art-assets/batches/batch-08-redraw/pose_belly_roll_body__fur_base_v2.png`
- **存檔：** `art-assets/batches/batch-09-redraw/pose_belly_roll_body__mask_starry_rare.png`

```text
Using the uploaded grayscale belly-up cat body (pose_belly_roll_body__fur_base_v2.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered softly across the outer flanks and lower belly in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

<a id="sec-275"></a>

## 三、#275｜全系統耳／四肢／尾補齊花色遮罩（`batch-11`～`batch-14`，68 張）

- **來源 Issue：** [#275](https://github.com/blissjoy/shinuan/issues/275)（狀態：`CLOSED`）

> 關聯 #257、#259、PR #274。沿用 #250 的生圖格式。編號與 [#259 缺件清單](https://github.com/blissjoy/shinuan/issues/259#issuecomment-7796678551) 及 `gaps.md` 一致。

### 3.1 工作範圍

本單收集 68 張花色遮罩原稿。只需生圖、存檔、勾選，工程端另在 #259 處理轉 Alpha、登錄、接入與整貓驗收。#250 的 batch-08～10 全部沿用，無須重畫。（註：此為 `#275` 立案時狀態；後續 `#250` 舊 `batch-08`/`batch-09` 已由 `#260` 重繪版取代，見第二章；`batch-10` 仍沿用，見第四章。）

| 批次 | #259 編號 | 部位 | 張數 |
|---|---|---|---:|
| batch-11 | 01–12 | 左右前肢，標準及短腿 | 12 |
| batch-12 | 13–36 | 左右耳，四種耳型 | 24 |
| batch-13 | 37–48 | 左右後肢，標準及短腿 | 12 |
| batch-14 | 49–68 | 四種尾型 | 20 |

### 3.2 每張操作方式

1. 先建立下列各批的輸出資料夾。這次以每題的 Dropbox 存檔完整路徑為準，取代 `gaps.md` 原先暫列的 `ART-02/raw/`。請勿覆蓋 Repo 毛底。
2. 每次只生成一張。上傳該題列出的圖片，再複製該題的英文 Prompt。56 題只傳毛底，12 題三花 B 需依序傳毛底及同組 A。A 尚未生成時先完成上一題。
3. 輸出 **1024 × 1024、純黑底、純白毛觸**，僅柔邊及漸層可含灰階。橘斑、深色斑是日後程式上色的用途，兩張遮罩都用白色畫。禁止鏡射、位移、裁切、透明底或畫出整隻貓。
4. 優先下載 PNG。若下載為 JPG，保留真實副檔名並使用相同主檔名，後續 B 題請上傳實際存下的 A。確認尺寸、方向、輪廓及 A/B 互斥後勾選本單。#259 的核取方塊留待工程驗收。

### 3.3 第 11 批（`batch-11`）｜前肢遮罩，共 12 張

**輸出目錄**　`art-assets/batches/batch-11/`  
左右件及兩種腿型分開產出。雙色白襪用清楚的毛邊，重點色用漸層，虎斑保留條紋間距。四肢三花沿用 #250 batch-10。

#### 11-01｜左前肢・短腿・雙色白襪（#259 第 01 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/arm_L__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_L__short_legs__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_L (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-02｜左前肢・短腿・重點色（#259 第 02 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/arm_L__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_L__short_legs__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_L (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-03｜左前肢・短腿・虎斑（#259 第 03 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/arm_L__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_L__short_legs__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_L (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-04｜左前肢・標準・雙色白襪（#259 第 04 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/arm_L__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_L__standard__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_L (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-05｜左前肢・標準・重點色（#259 第 05 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/arm_L__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_L__standard__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_L (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-06｜左前肢・標準・虎斑（#259 第 06 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/arm_L__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_L__standard__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_L (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-07｜右前肢・短腿・雙色白襪（#259 第 07 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/arm_R__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_R__short_legs__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_R (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-08｜右前肢・短腿・重點色（#259 第 08 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/arm_R__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_R__short_legs__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_R (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-09｜右前肢・短腿・虎斑（#259 第 09 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/arm_R__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_R__short_legs__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_R (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-10｜右前肢・標準・雙色白襪（#259 第 10 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/arm_R__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_R__standard__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_R (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-11｜右前肢・標準・重點色（#259 第 11 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/arm_R__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_R__standard__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_R (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 11-12｜右前肢・標準・虎斑（#259 第 12 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/arm_R__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-11/arm_R__standard__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for arm_R (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

### 3.4 第 12 批（`batch-12`）｜耳朵遮罩，共 24 張

**輸出目錄**　`art-assets/batches/batch-12/`  
三花 A、B 依序製作。B 須上傳該組毛底及剛存好的 A，兩片白色區域不得重疊。B 同時供玳瑁使用。

#### 12-01｜左耳・折耳・三花 A（橘斑）（#259 第 13 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__folded_tip__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__folded_tip__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (folded_tip). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-02｜左耳・折耳・三花 B（深色斑，玳瑁共用）（#259 第 14 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__folded_tip__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_L__folded_tip__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__folded_tip__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (folded_tip). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-03｜左耳・折耳・重點色（#259 第 15 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__folded_tip__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__folded_tip__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (folded_tip). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-04｜左耳・中尖耳・三花 A（橘斑）（#259 第 16 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__pointed_medium__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__pointed_medium__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (pointed_medium). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-05｜左耳・中尖耳・三花 B（深色斑，玳瑁共用）（#259 第 17 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__pointed_medium__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_L__pointed_medium__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__pointed_medium__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (pointed_medium). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-06｜左耳・中尖耳・重點色（#259 第 18 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__pointed_medium__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__pointed_medium__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (pointed_medium). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-07｜左耳・小圓耳・三花 A（橘斑）（#259 第 19 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/ear_L__small_round__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__small_round__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (small_round). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-08｜左耳・小圓耳・三花 B（深色斑，玳瑁共用）（#259 第 20 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/ear_L__small_round__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_L__small_round__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__small_round__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (small_round). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. On the 1024x1024 canvas, leave at least 12 pixels of pure black (#000000) between the outermost feathered edges of Patch A and Patch B. If space is tight, paint a smaller Patch B while keeping it entirely inside the ear silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-09｜左耳・小圓耳・重點色（#259 第 21 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/ear_L__small_round__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__small_round__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (small_round). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-10｜左耳・大簇毛耳・三花 A（橘斑）（#259 第 22 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__tufted_large__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__tufted_large__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (tufted_large). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-11｜左耳・大簇毛耳・三花 B（深色斑，玳瑁共用）（#259 第 23 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__tufted_large__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_L__tufted_large__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__tufted_large__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (tufted_large). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-12｜左耳・大簇毛耳・重點色（#259 第 24 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_L__tufted_large__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_L__tufted_large__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_L (tufted_large). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-13｜右耳・折耳・三花 A（橘斑）（#259 第 25 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__folded_tip__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__folded_tip__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (folded_tip). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-14｜右耳・折耳・三花 B（深色斑，玳瑁共用）（#259 第 26 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__folded_tip__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_R__folded_tip__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__folded_tip__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (folded_tip). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-15｜右耳・折耳・重點色（#259 第 27 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__folded_tip__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__folded_tip__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (folded_tip). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-16｜右耳・中尖耳・三花 A（橘斑）（#259 第 28 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__pointed_medium__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__pointed_medium__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (pointed_medium). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-17｜右耳・中尖耳・三花 B（深色斑，玳瑁共用）（#259 第 29 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__pointed_medium__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_R__pointed_medium__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__pointed_medium__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (pointed_medium). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-18｜右耳・中尖耳・重點色（#259 第 30 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__pointed_medium__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__pointed_medium__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (pointed_medium). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-19｜右耳・小圓耳・三花 A（橘斑）（#259 第 31 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/ear_R__small_round__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__small_round__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (small_round). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-20｜右耳・小圓耳・三花 B（深色斑，玳瑁共用）（#259 第 32 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/ear_R__small_round__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_R__small_round__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__small_round__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (small_round). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. On the 1024x1024 canvas, leave at least 12 pixels of pure black (#000000) between the outermost feathered edges of Patch A and Patch B. If space is tight, paint a smaller Patch B while keeping it entirely inside the ear silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-21｜右耳・小圓耳・重點色（#259 第 33 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/ear_R__small_round__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__small_round__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (small_round). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-22｜右耳・大簇毛耳・三花 A（橘斑）（#259 第 34 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__tufted_large__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__tufted_large__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (tufted_large). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch along the outer ear edge, leaving room for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-23｜右耳・大簇毛耳・三花 B（深色斑，玳瑁共用）（#259 第 35 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__tufted_large__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-12/ear_R__tufted_large__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__tufted_large__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (tufted_large). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary white patch toward the inner tip, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 12-24｜右耳・大簇毛耳・重點色（#259 第 36 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/ear_R__tufted_large__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-12/ear_R__tufted_large__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for ear_R (tufted_large). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft dark-point gradient represented in white, strongest at the ear tip and fading toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

### 3.5 第 13 批（`batch-13`）｜後肢遮罩，共 12 張

**輸出目錄**　`art-assets/batches/batch-13/`  
左右件及兩種腿型分開產出。雙色白襪用清楚的毛邊，重點色用漸層，虎斑保留條紋間距。四肢三花沿用 #250 batch-10。

#### 13-01｜左後肢・短腿・雙色白襪（#259 第 37 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/leg_L__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_L__short_legs__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_L (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-02｜左後肢・短腿・重點色（#259 第 38 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/leg_L__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_L__short_legs__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_L (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-03｜左後肢・短腿・虎斑（#259 第 39 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/leg_L__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_L__short_legs__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_L (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-04｜左後肢・標準・雙色白襪（#259 第 40 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/leg_L__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_L__standard__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_L (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-05｜左後肢・標準・重點色（#259 第 41 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/leg_L__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_L__standard__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_L (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-06｜左後肢・標準・虎斑（#259 第 42 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/leg_L__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_L__standard__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_L (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-07｜右後肢・短腿・雙色白襪（#259 第 43 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/leg_R__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_R__short_legs__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_R (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-08｜右後肢・短腿・重點色（#259 第 44 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/leg_R__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_R__short_legs__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_R (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-09｜右後肢・短腿・虎斑（#259 第 45 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/leg_R__short_legs__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_R__short_legs__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_R (short_legs). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Fit the markings to this short limb without stretching it. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-10｜右後肢・標準・雙色白襪（#259 第 46 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/leg_R__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_R__standard__mask_bicolor_tuxedo.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_R (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a clean white sock over the paw with an irregular soft fur edge at the ankle inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-11｜右後肢・標準・重點色（#259 第 47 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/leg_R__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_R__standard__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_R (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a graduated white point over the paw and lower limb, fading upward toward the body inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 13-12｜右後肢・標準・虎斑（#259 第 48 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/leg_R__standard__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-13/leg_R__standard__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for leg_R (standard). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint two tapered curved white mackerel bands wrapping the limb above the paw, with open gaps inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

### 3.6 第 14 批（`batch-14`）｜尾巴遮罩，共 20 張

**輸出目錄**　`art-assets/batches/batch-14/`  
三花 A、B 依序製作。B 須上傳該組毛底及剛存好的 A，兩片白色區域不得重疊。B 同時供玳瑁使用。

#### 14-01｜尾巴・蓬鬆羽尾・三花 A（橘斑）（#259 第 49 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__fluffy_plume__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__fluffy_plume__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (fluffy_plume). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch near the tail root, leaving the distal area free for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-02｜尾巴・蓬鬆羽尾・三花 B（深色斑，玳瑁共用）（#259 第 50 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__fluffy_plume__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-14/tail__fluffy_plume__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__fluffy_plume__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (fluffy_plume). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary distal white patch, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-03｜尾巴・蓬鬆羽尾・重點色（#259 第 51 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__fluffy_plume__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__fluffy_plume__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (fluffy_plume). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft white gradient strongest at the distal tail tip, fading along its curve toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-04｜尾巴・蓬鬆羽尾・星空（#259 第 52 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__fluffy_plume__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__fluffy_plume__mask_starry_rare.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (fluffy_plume). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a sparse trail of delicate white four-point stars and tiny specks along the tail curve, leaving clear space between stars inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-05｜尾巴・蓬鬆羽尾・虎斑（#259 第 53 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__fluffy_plume__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__fluffy_plume__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (fluffy_plume). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint three tapered, separated white tabby bands perpendicular to the local tail curve, fitting the available length inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-06｜尾巴・麒麟尾・三花 A（橘斑）（#259 第 54 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__kinked_kirin__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__kinked_kirin__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (kinked_kirin). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch near the tail root, leaving the distal area free for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-07｜尾巴・麒麟尾・三花 B（深色斑，玳瑁共用）（#259 第 55 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__kinked_kirin__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-14/tail__kinked_kirin__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__kinked_kirin__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (kinked_kirin). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary distal white patch, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-08｜尾巴・麒麟尾・重點色（#259 第 56 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__kinked_kirin__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__kinked_kirin__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (kinked_kirin). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft white gradient strongest at the distal tail tip, fading along its curve toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-09｜尾巴・麒麟尾・星空（#259 第 57 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__kinked_kirin__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__kinked_kirin__mask_starry_rare.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (kinked_kirin). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a sparse trail of delicate white four-point stars and tiny specks along the tail curve, leaving clear space between stars inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-10｜尾巴・麒麟尾・虎斑（#259 第 58 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__kinked_kirin__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__kinked_kirin__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (kinked_kirin). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint three tapered, separated white tabby bands perpendicular to the local tail curve, fitting the available length inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-11｜尾巴・長直尾・三花 A（橘斑）（#259 第 59 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__long_straight__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__long_straight__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (long_straight). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch near the tail root, leaving the distal area free for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-12｜尾巴・長直尾・三花 B（深色斑，玳瑁共用）（#259 第 60 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__long_straight__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-14/tail__long_straight__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__long_straight__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (long_straight). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary distal white patch, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-13｜尾巴・長直尾・重點色（#259 第 61 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__long_straight__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__long_straight__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (long_straight). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft white gradient strongest at the distal tail tip, fading along its curve toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-14｜尾巴・長直尾・星空（#259 第 62 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__long_straight__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__long_straight__mask_starry_rare.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (long_straight). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a sparse trail of delicate white four-point stars and tiny specks along the tail curve, leaving clear space between stars inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-15｜尾巴・長直尾・虎斑（#259 第 63 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/shared_variants/tail__long_straight__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__long_straight__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (long_straight). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint three tapered, separated white tabby bands perpendicular to the local tail curve, fitting the available length inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-16｜尾巴・短尾・三花 A（橘斑）（#259 第 64 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/tail__short_bobtail__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__short_bobtail__mask_calico_patch_a.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (short_bobtail). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint one organic white patch near the tail root, leaving the distal area free for patch B inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-17｜尾巴・短尾・三花 B（深色斑，玳瑁共用）（#259 第 65 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/tail__short_bobtail__fur_base.png`
- **上傳 2（同部件 Patch A）：** `art-assets/batches/batch-14/tail__short_bobtail__mask_calico_patch_a.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__short_bobtail__mask_calico_patch_b.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (short_bobtail). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a complementary distal white patch, strictly outside the second reference patch A including feathered edges inside the silhouette. Show only B. Leave a black gap from A. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-18｜尾巴・短尾・重點色（#259 第 66 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/tail__short_bobtail__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__short_bobtail__mask_colorpoint.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (short_bobtail). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a soft white gradient strongest at the distal tail tip, fading along its curve toward the root inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-19｜尾巴・短尾・星空（#259 第 67 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/tail__short_bobtail__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__short_bobtail__mask_starry_rare.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (short_bobtail). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint a sparse trail of delicate white four-point stars and tiny specks along the tail curve, leaving clear space between stars inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

#### 14-20｜尾巴・短尾・虎斑（#259 第 68 張）

- [x] 已產出並存檔
- **上傳 1（毛底）：** `assets/cats/exotic_flat_face/tail__short_bobtail__fur_base.png`
- **存檔完整路徑：** `art-assets/batches/batch-14/tail__short_bobtail__mask_tabby_mackerel.png`
- **Prompt：**

```text
Create ONE 1024x1024 grayscale fur mask for tail (short_bobtail). Pixel-lock the silhouette to reference 1. No shifting, resizing, mirroring, rotation or cropping. Paint three tapered, separated white tabby bands perpendicular to the local tail curve, fitting the available length inside the silhouette. Pure white (#FFFFFF) marks on opaque black (#000000), grayscale only for soft fur edges or gradients. Keep all other pixels black. No base art, color, outline, text or transparency.
```

---

<a id="sec-250"></a>

## 四、#250｜四肢三花遮罩（`batch-10`，16 張）

- **來源 Issue：** [#250](https://github.com/blissjoy/shinuan/issues/250)（有效保留部分：`batch-10` 留言）
- **保留範圍聲明：** 同 Issue 舊版 `batch-08`（姿勢毛底／線稿）與舊版 `batch-09`（姿勢花色遮罩）已廢棄，並由 `#260`（見[第二章](#sec-260)）正式取代；本節僅保留現行有效之 `batch-10` 四肢三花遮罩（16 張）。

- **用途：** 解決三花貓（`calico`）在站／坐姿四肢（`arm_L`、`arm_R`、`leg_L`、`leg_R`，含 `standard` 與 `short_legs` 兩變體）無遮罩導致與趴睡／翻肚手腳花色不一致的問題。
- **規範（對齊 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`）：**
  - 一律 **純黑底 `#000000` ＋ 柔和白色毛刷 `#FFFFFF`**（不畫線稿、不畫陰影、不畫肉球、不溢出輪廓）。
  - 每一組的 **`patch_a`（橘斑）** 與 **`patch_b`（黑／藍灰斑）** 區域互補不重疊，且四隻手腳的腳掌下緣保持純黑（留白毛襪子），上方臂／腿外側帶自然柔和斑塊。
- **輸出目錄：** `art-assets/batches/batch-10/`

---

### 4.1 標準四肢 `standard`（8 張）

#### 10-1-A `arm_L__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/exotic_flat_face/arm_L__standard__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_L__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded left front cat arm silhouette (arm_L__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000) everywhere outside the painted patch. Paint ONE organic soft-edged calico ginger patch in pure white (#FFFFFF) using soft feathery colored-pencil fur brush strokes on the upper-outer shoulder/forearm area only, covering about 35% of the arm. Leave the lower paw and toes completely pure black (#000000) for a cute white sock. No outlines, no grayscale shading, no paw pads, no text, strictly #000000 and #FFFFFF only, exact silhouette alignment.
```

#### 10-1-B `arm_L__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/exotic_flat_face/arm_L__standard__fur_base.png`
  - `art-assets/batches/batch-10/arm_L__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_L__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded arm_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-inner side of the forearm (about 20% area), strictly NOT overlapping the white area of the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-2-A `arm_R__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/exotic_flat_face/arm_R__standard__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_R__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded right front cat arm silhouette (arm_R__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-outer forearm (about 28% area, asymmetric from the left arm). Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-2-B `arm_R__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/exotic_flat_face/arm_R__standard__fur_base.png`
  - `art-assets/batches/batch-10/arm_R__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_R__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded arm_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper shoulder area (about 25% area), strictly NOT overlapping the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-3-A `leg_L__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/exotic_flat_face/leg_L__standard__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_L__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded left hind cat leg silhouette (leg_L__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper-outer thigh (about 38% area). Leave the lower foot and toes completely pure black (#000000) for a white sock. No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-3-B `leg_L__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/exotic_flat_face/leg_L__standard__fur_base.png`
  - `art-assets/batches/batch-10/leg_L__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_L__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded leg_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh/knee area (about 20% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-4-A `leg_R__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/exotic_flat_face/leg_R__standard__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_R__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded right hind cat leg silhouette (leg_R__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh/hip curve (about 30% area, asymmetric from leg_L). Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-4-B `leg_R__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/exotic_flat_face/leg_R__standard__fur_base.png`
  - `art-assets/batches/batch-10/leg_R__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_R__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded leg_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper thigh/hip area (about 28% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

---

### 4.2 短腿四肢 `short_legs`（8 張）

#### 10-5-A `arm_L__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/shared_variants/arm_L__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_L__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged left front cat arm silhouette (arm_L__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper-outer arm (about 35% area). Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-5-B `arm_L__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/shared_variants/arm_L__short_legs__fur_base.png`
  - `art-assets/batches/batch-10/arm_L__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_L__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged arm_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-inner side (about 20% area), strictly NOT overlapping the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-6-A `arm_R__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/shared_variants/arm_R__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_R__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged right front cat arm silhouette (arm_R__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-outer arm (about 28% area). Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-6-B `arm_R__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/shared_variants/arm_R__short_legs__fur_base.png`
  - `art-assets/batches/batch-10/arm_R__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/arm_R__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged arm_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper shoulder area (about 25% area), strictly NOT overlapping the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-7-A `leg_L__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/shared_variants/leg_L__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_L__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged left hind cat leg silhouette (leg_L__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper-outer thigh (about 35% area). Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-7-B `leg_L__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/shared_variants/leg_L__short_legs__fur_base.png`
  - `art-assets/batches/batch-10/leg_L__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_L__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged leg_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh (about 20% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-8-A `leg_R__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `assets/cats/shared_variants/leg_R__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_R__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged right hind cat leg silhouette (leg_R__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh (about 30% area). Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-8-B `leg_R__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `assets/cats/shared_variants/leg_R__short_legs__fur_base.png`
  - `art-assets/batches/batch-10/leg_R__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `art-assets/batches/batch-10/leg_R__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged leg_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper thigh/hip area (about 28% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

---

<a id="sec-230"></a>

## 五、#230／#231｜領養與育種 UI 背景與 14 Icon（`SPEC-ADOPT-01` §5）

- **唯一來源：** [`docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md`](SPEC-ADOPT-01-adoption-breeding-ux.md) §5（追蹤總單 [#230](https://github.com/blissjoy/shinuan/issues/230)／美術入庫與規格歸檔 [#231](https://github.com/blissjoy/shinuan/issues/231)，狀態：`CLOSED`）

**規格對齊：** 本章比照 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`（含 `#215`、`#165`、`#127` 產圖鐵律）整理 `SPEC-ADOPT-01` 領養繁育流程所需 AI 產圖項目與英文 Prompt。  
**免產圖項目說明：** `CAT-01`～`CAT-03` 複用全專案 7 層 2D 貓咪渲染器（Batch 01–06 資產）；`UI-01`～`UI-08` 卡片／按鈕／膠囊／機率條／頭像實虛線框及 `VFX-01`（光圈）、`VFX-03`（過場）、`VFX-04`（彩蛋粒子）、`VFX-05`（柔霧／微馬賽克濾鏡）由前端 CSS/SVG/Canvas 實作，均不額外消耗生圖額度。

### 5.1 產圖共通鐵律

1. **背景色規範（嚴禁寫 `transparent background` 或棋盤格）：**
   - **純空房／配對中控台背景（`BG-01`～`BG-04`）：** `768 × 1376 px` 8-bit RGB PNG（9:16 滿版，無透明通道），嚴禁出現任何貓咪、動物、UI 文字、按鈕或手機外框。
   - **手繪小 Icon 與微互動貼紙（`P-05` / `P-06`）：** 採純綠幕 `#00FF00` 單色無陰影背景，以利批次去背切割為 `512 × 512` 透明 RGBA PNG。
2. **固定畫風錨點（`docs/art-references/`）：**
   - `4A.png`（色鉛筆／乾粉彩繪本筆觸、暖深棕 `#3A281E` 線稿、午後暖光基準）
   - `05_father_room_v1.png`、`06_litter_room_v1.png`、`01_adoption_select_parents_v2.png`（構圖與配色基準）
3. **防鎖額度節奏：** 嚴格單張生成、每 10 分鐘最多 1 張、絕不並行。

### 5.2 產圖總覽清冊（進度：7/7 ✅ 全部完成並入庫）

| 編號 | 對應 Spec 項目 | 目標檔名／入庫路徑 | 規格 | 狀態／來源 |
| :--- | :--- | :--- | :--- | :--- |
| `P-01` | `BG-01` 配對中控台底紋 | `assets/scene/backgrounds/room_bg__breeding_hub.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-08`／`#231`） |
| `P-02` | `BG-02` 爸爸貓屋 | `assets/scene/backgrounds/room_bg__father_room.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-07`／`#215`） |
| `P-03` | `BG-03` 媽媽貓屋 | `assets/scene/backgrounds/room_bg__mother_room.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-07`／`#215`） |
| `P-04` | `BG-04` 暖暖育兒房背景 | `assets/scene/backgrounds/room_bg__litter_room.png` | `768×1376` 8-bit RGB | ✅ 已入庫（`batch-07`／`#215`） |
| `P-05` | `ICO-06`～`ICO-12`＋`VFX-02`（8 顆） | `assets/scene/adoption-icons/`（8 張獨立 PNG） | `512×512` 8-bit RGBA | ✅ 已入庫（`batch-08`／`#231`） |
| `P-06` | `ICO-01`～`ICO-05`（6 顆導覽與性別徽章） | `assets/scene/adoption-icons/`（6 張獨立 PNG） | `512×512` 8-bit RGBA | ✅ 已入庫（`batch-08`／`#231`） |
| `P-07` | 方案 B 中控台基準圖 | `docs/art-references/01_adoption_select_parents_v2.png` | 9:19.5 UI 視覺基準 | ✅ 已入庫（`#231`） |

### 5.3 場景與背景純底圖（`P-01`～`P-04`）

#### `P-01`｜`BG-01` 拾起你我緣分暖奶油底紋（`room_bg__breeding_hub.png`｜`batch-08`）

- **來源素材：** `art-assets/batches/batch-08/room_bg__breeding_hub.png`（`768 × 1376` 8-bit RGB PNG）
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__breeding_hub.png`
- **參考圖：** `01_adoption_select_parents_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile app background illustration (9:16 aspect ratio) for the cozy virtual pet cat app's breeding hub screen, matching the exact warm hand-drawn colored-pencil and dry-pastel picture-book texture of the uploaded reference images (01_adoption_select_parents_v1.png and 4A.png).

CRITICAL REMOVAL RULES (CLEAN PAPER BACKDROP ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals.
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO cards, ZERO probability bars, ZERO circles, ZERO buttons, ZERO icons, ZERO arrows, and ZERO borders.
- Full-bleed background texture ONLY: NO smartphone frame, NO desk, NO hands.

VISUAL DESIGN:
- Warm soft cream watercolor-paper background (#FBF4EA) with subtle organic fine paper grain and very gentle sunlit warmth glowing softly from the upper corners.
- Very sparse, delicate, low-contrast hand-drawn colored-pencil corner doodles along the outer margins ONLY (keeping the entire central 85% area completely clean and uncluttered for app UI cards and buttons): two tiny soft pastel-pink cat paw prints (#E8A6A0) near the mid-right and lower-left edges, and a few tiny hand-drawn butter-yellow four-pointed sparkle stars near the lower-right edge, outlined gently in warm dark brown (#3A281E) at low visual weight.
```

#### `P-02`｜`BG-02` 爸爸貓屋純背景（`room_bg__father_room.png`｜`batch-07` 沿用 `#215`）

- **來源素材：** `art-assets/batches/batch-07/room_bg__father_room.png`
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__father_room.png`
- **參考圖：** `docs/art-references/05_father_room_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, strictly based on the room layout, perspective, furniture placement, and warm hand-drawn colored-pencil picture-book art style of the uploaded reference image (05_father_room_v1.png and 4A.png).

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals anywhere in the room (leave the window cushion, the cardboard box, the cat tree, and the round rug completely empty).
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO top bar, ZERO back arrow, ZERO pill badges, ZERO left/right navigation arrows, ZERO bottom avatar circles, ZERO bottom info sheet, ZERO buttons, ZERO pink glowing ring, ZERO floating hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (slightly elevated front dollhouse view, matching 05_father_room_v1.png):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), creamy honey and warm wooden tones, soft afternoon sunlight streaming in, subtle floating dust sparkles.
- Left side: a tall wooden window with soft cream-colored tied-back curtains, warm sunlit garden foliage softly visible outside, and a cozy built-in window seat with a light cream tufted cushion and soft pastel coral/butter-yellow throw pillows.
- Lower-left corner: an open brown cardboard box sitting empty on the floor, plus a small feather-wand toy lying nearby.
- Center: warm honey-toned wooden plank floor with a large soft round butter-yellow fluffy rug in the center, and a small yarn ball + pom-pom toy resting near the right edge of the rug.
- Right side: a tall multi-tier wooden and sisal-rope cat tree with cozy platforms, an empty cubby house, and a hanging fuzzy ball toy.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

#### `P-03`｜`BG-03` 媽媽貓屋純背景（`room_bg__mother_room.png`｜`batch-07` 沿用 `#215`）

- **來源素材：** `art-assets/batches/batch-07/room_bg__mother_room.png`
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__mother_room.png`
- **參考圖：** `docs/art-references/05_father_room_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, matching the exact same hand-drawn colored-pencil picture-book art style and slightly elevated front dollhouse perspective of the uploaded reference images (05_father_room_v1.png and 4A.png), designed as a gentle, cozy "mother cats' lounge room" companion to the father cats' room.

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals anywhere in the room.
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO characters, ZERO top bar, ZERO arrows, ZERO buttons, ZERO avatar circles, ZERO info cards, ZERO pink glowing rings, ZERO hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (warm, gentle pastel-accented variation of the same cozy room structure):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), soft cream paper walls, warm light-oak wooden floor, gentle afternoon sunlight, subtle floating dust sparkles.
- Left side: a tall sunlit window with soft sheer cream-and-blush curtains, a small potted green plant on the sill, and a cozy window seat with a soft pastel pink-cream cushion and round floral/pastel throw pillows.
- Lower-left corner: a cozy round woven wicker basket lined with a soft sage-green folded blanket (empty, ready for a cat to nap in), plus a pastel feather toy nearby.
- Center: warm light wooden plank floor with a large soft round pastel blush-cream fluffy rug in the center, and a small pastel yarn ball resting near the edge.
- Right side: a cozy multi-tier rounded wooden and sisal-rope cat tree with soft plush platforms, an empty round nest bed on top, and a hanging pastel pom-pom toy.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

#### `P-04`｜`BG-04` 暖暖育兒房純背景（`room_bg__litter_room.png`｜`batch-07` 沿用 `#215`）

- **來源素材：** `art-assets/batches/batch-07/room_bg__litter_room.png`
- **Repo 路徑：** `assets/scene/backgrounds/room_bg__litter_room.png`
- **參考圖：** `docs/art-references/06_litter_room_v1.png`、`docs/art-references/4A.png`

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, strictly based on the nursery room layout, perspective, furniture placement, and warm hand-drawn colored-pencil picture-book art style of the uploaded reference image (06_litter_room_v1.png and 4A.png).

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO adult cats, ZERO kittens, and ZERO animals anywhere in the room (leave the fluffy round nest bed, the low cat perch, and the entire wooden floor completely empty).
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO top bar, ZERO back arrow, ZERO pill badges, ZERO sparkles around text, ZERO bottom kitten avatar circles, ZERO bottom info sheet, ZERO buttons, ZERO pink glowing ring, ZERO floating hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (slightly elevated front dollhouse view, matching 06_litter_room_v1.png):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), creamy paper walls, warm honey-toned wooden plank floor, soft afternoon sunlight streaming diagonally from the window, subtle floating dust sparkles.
- Upper-center/right wall: a sunlit wooden window with soft cream tied-back curtains and a potted green leafy plant in a terracotta pot resting on the windowsill.
- Left side: a large, plush, fluffy round cream-white cat nest bed sitting empty against the wall.
- Center-back along the wall: a pastel pink ceramic food bowl and a soft light-blue water bowl sitting neatly side by side.
- Right side: a low single-tier sisal-rope cat scratching post with a round wooden top perch (empty), next to a small low wooden cubby box with a small fabric toy mouse resting on top.
- Center/foreground wooden floor: clean open warm wooden plank floor with a small round yarn ball resting gently near the lower-right floor area, leaving ample uncluttered floor space for cats/kittens and bottom UI overlays.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

### 5.4 手繪小 Icon、徽章與微互動貼紙（`P-05`～`P-06`，純綠幕 `#00FF00`）

#### `P-05`｜`ICO-06`～`ICO-12`＋`VFX-02` 繪本特色徽章與特效 8 合 1（`batch-08`）

- **來源素材：** `art-assets/batches/batch-08/cutouts/`（8 張獨立 `512×512` 透明 RGBA PNG）
- **Repo 路徑：** `assets/scene/adoption-icons/`（`ico_06_cat_paw.png`、`ico_07_double_heart.png`、`ico_08_sparkle_stars.png`、`ico_09_mystery_question.png`、`ico_10_easter_egg_crown.png`、`ico_11_random_dice.png`、`ico_12_guide_book.png`、`vfx_02_sleep_zzz.png`）
- **參考圖：** `docs/art-references/06_litter_room_v1.png`、`docs/art-references/4A.png`
- **Prompt 備註：** `docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md` §5.4 原文未附 `P-05` 英文 Prompt 段落，僅載明上述素材、Repo 入庫路徑與參考圖。

#### `P-06`｜`ICO-01`～`ICO-05` 導覽與基礎徽章 6 合 1（`batch-08`）

- **來源素材：** `art-assets/batches/batch-08/cutouts/`（6 張獨立 `512×512` 透明 RGBA PNG）
- **Repo 路徑：** `assets/scene/adoption-icons/`（`ico_01_back_arrow.png`、`ico_02_room_chevron_left.png`、`ico_03_breed_dropdown.png`、`ico_04a_gender_male.png`、`ico_04b_gender_female.png`、`ico_05_selected_check.png`）
- **參考圖：** `01_adoption_select_parents_v1.png`、`docs/art-references/4A.png`

```text
Create a 1024x1024 square 2D mobile game UI navigation icon sprite sheet arranged in a clean, evenly spaced 3-column by 2-row grid (6 isolated hand-drawn icons total, with generous empty green space between every icon so each can be cleanly cropped into individual sprites).

VISUAL STYLE & CHROMA-KEY RULES:
- Match the exact warm hand-drawn colored-pencil and dry-pastel picture-book style of the uploaded reference images: soft rounded warm dark-brown pencil outlines (#3A281E), subtle cream sticker outer rim, pastel coral-pink (#E8A6A0), soft sky-blue (#A9CBE3), blush pink (#F7C8C4), warm cream (#FBF4EA), and gentle colored-pencil shading.
- Background MUST be 100% flat, uniform, solid bright chroma-key green (#00FF00) everywhere behind and between the icons. NO grid lines, NO borders, NO boxes, NO text labels, NO drop shadows, NO green color spill on the icons, NO checkerboard.

EXACT 6 ICONS (left to right, top row then bottom row):
Row 1:
1. Back arrow (ICO-01): a chunky, friendly hand-drawn left-pointing arrow (←) in warm dark brown (#3A281E) with a subtle cream sticker outer rim.
2. Room switch chevron (ICO-02): a soft cream circular button (#FBF4EA) outlined in warm dark brown (#3A281E) with a hand-drawn left chevron (<) centered inside (can be mirrored for right).
3. Breed dropdown triangle (ICO-03): a small cute rounded downward-pointing triangle caret (▾) in warm dark brown (#3A281E) with a subtle cream sticker outer rim.

Row 2:
4. Male badge (ICO-04a): a soft pastel sky-blue circle (#A9CBE3) outlined in warm dark brown (#3A281E) with a hand-drawn male symbol (♂) centered inside.
5. Female badge (ICO-04b): a soft pastel blush-pink circle (#F7C8C4) outlined in warm dark brown (#3A281E) with a hand-drawn female symbol (♀) centered inside.
6. Selected checkmark badge (ICO-05): a warm pastel coral-pink circle (#E8A6A0) outlined in warm dark brown (#3A281E) with a crisp cream-white hand-drawn checkmark (✓) centered inside.
```

### 5.5 方案 B 視覺基準示意圖更新（`P-07`）

#### `P-07`｜`01_adoption_select_parents_v2.png` 拾起你我緣分方案 B 視覺基準圖（3 實框柔霧＋2 虛線問號）

- **Repo 路徑：** `docs/art-references/01_adoption_select_parents_v2.png`
- **用途：** 更新 `#127` 舊版 4 格鎖頭初稿，作為前端實作 `SPEC-ADOPT-01` 方案 B（5 格橫排：3 實線柔霧花色＋2 虛線問號槽）與定案 UI 名詞之視覺驗收基準（註：圖面底部之「怎麼挑爸媽？」連結於本輪依 PO 2026-12-13 裁定暫時隱藏）。
- **參考圖：** `01_adoption_select_parents_v1.png`、`docs/art-references/4A.png`

```text
Refine the uploaded mobile app UI screen (01_adoption_select_parents_v1.png) for the cozy virtual pet cat app 「拾暖伴伴」 into v2 (tall vertical smartphone screenshot, 9:19.5), keeping the exact same warm colored-pencil / dry-pastel picture-book visual style (#FBF4EA cream paper background, #3A281E warm dark-brown text and lines, #E8A6A0 pastel coral-pink primary button), top bar (「拾起你我緣分」 and 「今日 3/3 胎 🐾」), side-by-side parent cards (「♂ 爸爸 奶油加菲」 and 「♀ 媽媽 玳瑁加菲」), and the three-segment colored-pencil probability bar (「寶寶可能會長這樣」 with 「像爸爸色 0%」 「像媽媽色 26%」 「驚喜新色 74%」).

KEY LAYOUT UPDATE (replace the old 4 locked grey circles below the probability bar):
- Replace the 4 locked circles with ONE clean horizontal row of FIVE equal-sized round preview circles (matching the 5-avatar bottom rhythm of the cat rooms):
  - First 3 circles (left to right): solid warm cream-bordered circles displaying softly blurred / frosted-glass pastel cat-face color silhouettes (cream-orange, tortoiseshell brown-orange, and warm cream) so players can vaguely sense the top 3 likely coat colors without revealing crisp facial details.
  - Last 2 circles (4th and 5th): soft light-brown DASHED-outline empty cream circles, each with a gentle hand-drawn question mark (?) and tiny butter-yellow sparkles inside, visually communicating that each litter guarantees 3 kittens with a chance for a 4th or 5th surprise kitten.
- Keep the bottom pastel coral-pink primary button 「迎接新生命 🐾」 and the text link 「怎麼挑爸媽？」 clean and unchanged.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

---

<a id="sec-215"></a>

## 六、#215｜爸爸／媽媽候選房與育兒房純背景圖（`SHINUAN-ART-CATROOM-BG`）

- **來源 Issue：** [#215](https://github.com/blissjoy/shinuan/issues/215)（狀態：`CLOSED`）
- **規格與用途：** `768 × 1376 px` 8-bit RGB PNG（9:16 直式滿版，無透明通道），供 `U-6a` 候選貓房與 `U-6b` 育兒房純場景底圖使用。

#### 來源與目的

- **承接：** `#201`（`[SHINUAN-CATROOM-01] U-6a 爸爸／媽媽候選貓房`）、`#202`（`[SHINUAN-CATROOM-02] U-6b 產房`）與 `UI-STYLE-01` 已採用之示意圖（`docs/art-references/05_father_room_v1.png`、`docs/art-references/06_litter_room_v1.png`）。
- **交叉連結（原始產圖 Prompt）：** 上述兩張參考示意圖與 `docs/art-references/4A.png` 畫風基準之原始產圖 Prompt 與脈絡，詳見本文件 [§9.4 `05_father_room_v1` 爸爸候選貓房](#sec-127-54) 與 [§9.3 `06_litter_room_v1` 產房場景](#sec-127-53)。
- **目的：** `#201`／`#202` 先行開發時暫用 `assets/scene/backgrounds/room_bg__warm_day.png`；本單產出專屬於「爸爸候選房」、「媽媽候選房」與「育兒房（產房）」的**純淨空房背景圖**（無貓咪、無 UI 文字與按鈕），後續經 `assets/scene/manifest.json` 接線替換。
- **規格依據：** `Master PRD v2.1.32`（§8.A.5、§8.D）、`docs/decisions/ADR-006-phase-b-vertical-slice-delivery-strategy.md`（U-2、U-6）、`assets/scene/manifest.json`（既定場景背景格式）。
- **角色分工（MOS3-07）：** `立案=Gemini（Antigravity，依 PO 指示） / 產圖執行=PO 或 image-generator / 後製裁切與規格檢核=待派工 / 入庫與接線=另立入庫單或併入 #201 後續`

---

#### 產圖規格與驗收標準

1. **存檔位置與命名規範：**
   - **原始生圖（未裁切／未縮放）：** 存至 `art-assets/batches/batch-07/raw/`
     - `room_bg__father_room_raw.png`（爸爸候選房原圖）
     - `room_bg__mother_room_raw.png`（媽媽候選房原圖）
     - `room_bg__litter_room_raw.png`（育兒房／產房原圖）
   - **後製定稿（裁切縮放對齊 `768 × 1376 px` 8-bit RGB PNG）：** 存至 `art-assets/batches/batch-07/`
     - `room_bg__father_room.png`
     - `room_bg__mother_room.png`
     - `room_bg__litter_room.png`
   - **後續入庫目標（對齊 `assets/scene/manifest.json` 現有背景）：**
     - 尺寸：`768 × 1376 px` 直式（比例約 9:16.125；若生圖工具產出 9:16 或 9:19.5 高解析度原圖，後製等比縮放裁切至 `768 × 1376 px`）。
     - 格式：8-bit RGB PNG（`colorType: 2`、`hasAlpha: false`，不透明無透明通道）。
     - Repo 入庫路徑（另立入庫 PR 接線）：
       - `assets/scene/backgrounds/room_bg__father_room.png`（爸爸候選房背景）
       - `assets/scene/backgrounds/room_bg__mother_room.png`（媽媽候選房背景，若 PO 決定兩房共用同一張背景則僅需產製前者）
       - `assets/scene/backgrounds/room_bg__litter_room.png`（育兒房／產房背景）
2. **畫面潔淨度紅線：**
   - **完全無貓咪**（不得出現任何貓咪、小貓或動物）。
   - **完全無 UI 元件**（不得出現標題文字、返回箭頭、`房間 1/2` 標籤、左右切換按鈕、底部頭像列、底部資訊卡、選取光環、愛心、`zzz` 或動態線條）。
   - **滿版純場景**（無手機外框、無桌面、無手、無邊框）。
3. **畫風一致性：**
   - 延續 `4A`／`05_father_room_v1.png` 之**色鉛筆與乾粉彩繪本手繪風格**、暖深棕線稿（`#3A281E`）、溫暖午後陽光與蜂蜜奶油色調，並於上方牆面與下方木地板保留適度留白，供 App 頂部標題列與底部頭像／資訊卡疊加。

---

#### 產圖清冊與完整英文 Prompt（即貼即用）

##### 1. 爸爸候選房背景（`room_bg__father_room.png`）

- **原圖存檔：** `art-assets/batches/batch-07/raw/room_bg__father_room_raw.png`
- **定稿存檔：** `art-assets/batches/batch-07/room_bg__father_room.png`
- **上傳參考圖（Repo 集中目錄 `docs/art-references/`）：**
  1. `docs/art-references/05_father_room_v1.png`（鎖定房間構圖、家具位置與透視角度；原始 Prompt 見 [§9.4](#sec-127-54)）
  2. `docs/art-references/4A.png`（鎖定色鉛筆手繪筆觸與午後暖光氛圍）

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, strictly based on the room layout, perspective, furniture placement, and warm hand-drawn colored-pencil picture-book art style of the uploaded reference image (05_father_room_v1.png and 4A.png).

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals anywhere in the room (leave the window cushion, the cardboard box, the cat tree, and the round rug completely empty).
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO top bar, ZERO back arrow, ZERO pill badges, ZERO left/right navigation arrows, ZERO bottom avatar circles, ZERO bottom info sheet, ZERO buttons, ZERO pink glowing ring, ZERO floating hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (slightly elevated front dollhouse view, matching 05_father_room_v1.png):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), creamy honey and warm wooden tones, soft afternoon sunlight streaming in, subtle floating dust sparkles.
- Left side: a tall wooden window with soft cream-colored tied-back curtains, warm sunlit garden foliage softly visible outside, and a cozy built-in window seat with a light cream tufted cushion and soft pastel coral/butter-yellow throw pillows.
- Lower-left corner: an open brown cardboard box sitting empty on the floor, plus a small feather-wand toy lying nearby.
- Center: warm honey-toned wooden plank floor with a large soft round butter-yellow fluffy rug in the center, and a small yarn ball + pom-pom toy resting near the right edge of the rug.
- Right side: a tall multi-tier wooden and sisal-rope cat tree with cozy platforms, an empty cubby house, and a hanging fuzzy ball toy.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

---

##### 2. 媽媽候選房背景（`room_bg__mother_room.png`）

- **原圖存檔：** `art-assets/batches/batch-07/raw/room_bg__mother_room_raw.png`
- **定稿存檔：** `art-assets/batches/batch-07/room_bg__mother_room.png`
- **上傳參考圖（Repo 集中目錄 `docs/art-references/`）：**
  1. `docs/art-references/05_father_room_v1.png`（鎖定相似的娃娃屋透視與安全空間配置；原始 Prompt 見 [§9.4](#sec-127-54)）
  2. `docs/art-references/4A.png`（鎖定色鉛筆手繪筆觸）

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, matching the exact same hand-drawn colored-pencil picture-book art style and slightly elevated front dollhouse perspective of the uploaded reference images (05_father_room_v1.png and 4A.png), designed as a gentle, cozy "mother cats' lounge room" companion to the father cats' room.

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO cats, ZERO kittens, and ZERO animals anywhere in the room.
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO characters, ZERO top bar, ZERO arrows, ZERO buttons, ZERO avatar circles, ZERO info cards, ZERO pink glowing rings, ZERO hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (warm, gentle pastel-accented variation of the same cozy room structure):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), soft cream paper walls, warm light-oak wooden floor, gentle afternoon sunlight, subtle floating dust sparkles.
- Left side: a tall sunlit window with soft sheer cream-and-blush curtains, a small potted green plant on the sill, and a cozy window seat with a soft pastel pink-cream cushion and round floral/pastel throw pillows.
- Lower-left corner: a cozy round woven wicker basket lined with a soft sage-green folded blanket (empty, ready for a cat to nap in), plus a pastel feather toy nearby.
- Center: warm light wooden plank floor with a large soft round pastel blush-cream fluffy rug in the center, and a small pastel yarn ball resting near the edge.
- Right side: a cozy multi-tier rounded wooden and sisal-rope cat tree with soft plush platforms, an empty round nest bed on top, and a hanging pastel pom-pom toy.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

---

##### 3. 育兒房／產房背景（`room_bg__litter_room.png`）

- **原圖存檔：** `art-assets/batches/batch-07/raw/room_bg__litter_room_raw.png`
- **定稿存檔：** `art-assets/batches/batch-07/room_bg__litter_room.png`
- **上傳參考圖（Repo 集中目錄 `docs/art-references/`）：**
  1. `docs/art-references/06_litter_room_v1.png`（鎖定育兒房構圖、家具位置與透視角度；原始 Prompt 見 [§9.3](#sec-127-53)）
  2. `docs/art-references/4A.png`（鎖定色鉛筆手繪筆觸與午後暖光氛圍）

```text
Create a full-bleed vertical mobile game room background illustration (9:16 aspect ratio) for the cozy virtual pet cat app, strictly based on the nursery room layout, perspective, furniture placement, and warm hand-drawn colored-pencil picture-book art style of the uploaded reference image (06_litter_room_v1.png and 4A.png).

CRITICAL REMOVAL RULES (EMPTY ROOM ONLY):
- REMOVE ALL CATS completely. There must be ZERO adult cats, ZERO kittens, and ZERO animals anywhere in the room (leave the fluffy round nest bed, the low cat perch, and the entire wooden floor completely empty).
- REMOVE ALL UI ELEMENTS completely. There must be ZERO text, ZERO Chinese or English characters, ZERO top bar, ZERO back arrow, ZERO pill badges, ZERO sparkles around text, ZERO bottom kitten avatar circles, ZERO bottom info sheet, ZERO buttons, ZERO pink glowing ring, ZERO floating hearts, ZERO "zzz", and ZERO motion lines.
- Full-bleed room scene ONLY: NO smartphone frame, NO desk, NO hands, NO borders.

SCENE & LAYOUT (slightly elevated front dollhouse view, matching 06_litter_room_v1.png):
- Visual style: warm hand-drawn colored-pencil and dry-pastel picture-book texture, warm dark-brown pencil line work (#3A281E), creamy paper walls, warm honey-toned wooden plank floor, soft afternoon sunlight streaming diagonally from the window, subtle floating dust sparkles.
- Upper-center/right wall: a sunlit wooden window with soft cream tied-back curtains and a potted green leafy plant in a terracotta pot resting on the windowsill.
- Left side: a large, plush, fluffy round cream-white cat nest bed sitting empty against the wall.
- Center-back along the wall: a pastel pink ceramic food bowl and a soft light-blue water bowl sitting neatly side by side.
- Right side: a low single-tier sisal-rope cat scratching post with a round wooden top perch (empty), next to a small low wooden cubby box with a small fabric toy mouse resting on top.
- Center/foreground wooden floor: clean open warm wooden plank floor with a small round yarn ball resting gently near the lower-right floor area, leaving ample uncluttered floor space for cats/kittens and bottom UI overlays.
- Keep the upper wall area and the very bottom floor edge clean and uncluttered so app UI overlays can sit naturally over them.
```

---

---

<a id="sec-211"></a>

## 七、#211｜第 6 批（`batch-06`）38 張花色遮罩 `mask_*`（`SHINUAN-ART-BATCH-06`）

- **來源 Issue：** [#211](https://github.com/blissjoy/shinuan/issues/211)（狀態：`CLOSED`）
- **規格與用途：** `1024 × 1024` 8-bit RGB PNG，純黑底 `#000000` ＋ 純白柔邊毛觸 `#FFFFFF`，涵蓋 3 種新頭型 × 6 花色（`6-01`～`6-18`）與 4 種新體型 × 5 花色（`6-19`～`6-38`）；`6-38` 已直接於本節原地採用 `v2` 定版 Prompt，全批 `38 / 38` 完成驗收。

### 7.1 頭型遮罩（`6A`：`6-01`～`6-18`，來源：Issue 主文）

##### 來源與目的

- 承接 `#165`（第 1～5 批美術素材產圖）與 `#179`（Batch 01–05 入庫整合），依 PO 指示記錄 **`batch-06` 全部 38 張花色遮罩（`mask_*`）之實際產圖清單、狀態與完整原始 Prompt**。
- **規格依據：** `Master PRD v2.1.32`（§3.1、§4.3）、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`（§3.1、花色遮罩規範）。
- **角色分工（MOS3-07）：** `立案=Gemini（Antigravity 子代理，依 PO 指示） / 產圖執行=Gemini + image-generator / 後製去背與總覽=Gemini / 品質驗收與入庫授權=PO`

---

##### 批次規格與進度摘要

1. **產出規格：** 全批共 **38 張** `1024×1024` 8-bit RGB PNG 花色遮罩（3 款新頭型 × 6 花色 ＝ 18 張；4 款新體型 × 5 花色 ＝ 20 張，體型不含 `mask_colorpoint`）。
2. **背景與像素規範：** 一律 **純黑底 `#000000` ＋ 純白 `#FFFFFF` 手繪柔邊毛觸**（0% 飽和度純灰階，嚴禁外框線、五官與文字）；每張皆以 `batch-05` 對應已驗收 `fur_base.png` 鎖定像素輪廓。
3. **目前進度（38/38 ✅ 全數完成並通過 PO 驗收，`0` pending）：**
   - `idx 1–38` 全數完成原圖產出、轉檔為 `1024×1024` PNG、透明去背輸出至 `art-assets/batches/batch-06/cutouts/`，並產出 7 張分類預覽總覽圖（`preview-batch-06-*.png`）。
   - `idx 38`（`body_torso__giant_fluffy__mask_starry_rare`）已於配額恢復後補產 `v2` 定版並獲 PO 驗收通過（`1024×1024 RGBA`，`BP=16`、`nz=2697 (0.26%)`、`overflow=0`），已原地取代初版 `v1`。
4. **去背注意事項（供後續接線／入庫參考）：** `6-03`（`head__standard_round__mask_bicolor_tuxedo`）原圖為「白頭＋黑倒 V」反極性結構，已於預覽與去背腳本以 `invert_tuxedo` 反相處理；`calico_patch_b` 預覽時亦扣除對應 `patch_a` 區域（`subtract`）。

---

##### 總覽清冊（38 張）

| idx | 零件（`part`） | 花色遮罩（`mask`） | 狀態 | 採用版本說明 |
| --- | --- | --- | --- | --- |
| 1 | `head__standard_round` | `mask_colorpoint` | ✅ done | v1 採用（嘗試 v2 時遇 HTTP 503 未重試） |
| 2 | `head__standard_round` | `mask_tabby_mackerel` | ✅ done | v1 採用（前兩輪遇 HTTP 503，本輪第 1 次成功） |
| 3 | `head__standard_round` | `mask_bicolor_tuxedo` | ✅ done | 最終採用版（v1；v2 遇 HTTP 503；早期初版後由本版覆寫，為白頭＋黑倒 V 結構，去背採 invert_tuxedo） |
| 4 | `head__standard_round` | `mask_calico_patch_a` | ✅ done | 最終採用版（同輪第 2 次生成；早期初版後由本版覆寫） |
| 5 | `head__standard_round` | `mask_calico_patch_b` | ✅ done | v1 採用（前輪遇 HTTP 429；後續重產嘗試未達標且遇 HTTP 429 未覆寫） |
| 6 | `head__standard_round` | `mask_starry_rare` | ✅ done | v1 採用 |
| 7 | `head__chubby_round` | `mask_colorpoint` | ✅ done | v1 採用 |
| 8 | `head__chubby_round` | `mask_tabby_mackerel` | ✅ done | v1 採用 |
| 9 | `head__chubby_round` | `mask_bicolor_tuxedo` | ✅ done | v1 採用 |
| 10 | `head__chubby_round` | `mask_calico_patch_a` | ✅ done | v1 採用 |
| 11 | `head__chubby_round` | `mask_calico_patch_b` | ✅ done | v1 採用 |
| 12 | `head__chubby_round` | `mask_starry_rare` | ✅ done | v3 採用（早先 2026-12-09 遇 HTTP 429；2026-12-11 經 v1→v2→v3 迭代後採用） |
| 13 | `head__square_muzzle` | `mask_colorpoint` | ✅ done | v3 採用（經 v1→v2→v3 迭代後採用） |
| 14 | `head__square_muzzle` | `mask_tabby_mackerel` | ✅ done | v1 採用（先驅嘗試遇 503/429；本輪產出 3 版後比對採用首版） |
| 15 | `head__square_muzzle` | `mask_bicolor_tuxedo` | ✅ done | v1 採用（本輪產出 v1/v2 兩版後比對採用首版） |
| 16 | `head__square_muzzle` | `mask_calico_patch_a` | ✅ done | v2 採用（第 3 版 final 微調遇 HTTP 503） |
| 17 | `head__square_muzzle` | `mask_calico_patch_b` | ✅ done | v3 採用（先驅嘗試遇 HTTP 429；本輪經 3 次迭代至第 3 版採用） |
| 18 | `head__square_muzzle` | `mask_starry_rare` | ✅ done | v1 採用 |
| 19 | `body_torso__normal` | `mask_tabby_mackerel` | ✅ done | v2 採用 |
| 20 | `body_torso__normal` | `mask_bicolor_tuxedo` | ✅ done | v2 採用 |
| 21 | `body_torso__normal` | `mask_calico_patch_a` | ✅ done | v1 採用 |
| 22 | `body_torso__normal` | `mask_calico_patch_b` | ✅ done | v1 採用（v2 遇 HTTP 429 未完成） |
| 23 | `body_torso__normal` | `mask_starry_rare` | ✅ done | v2 採用（v3 遇 HTTP 503；後續單獨重繪遇 HTTP 429） |
| 24 | `body_torso__short_legs` | `mask_tabby_mackerel` | ✅ done | v3 採用 |
| 25 | `body_torso__short_legs` | `mask_bicolor_tuxedo` | ✅ done | v2 採用 |
| 26 | `body_torso__short_legs` | `mask_calico_patch_a` | ✅ done | v3 採用 |
| 27 | `body_torso__short_legs` | `mask_calico_patch_b` | ✅ done | v2 採用（v3 遇 HTTP 429） |
| 28 | `body_torso__short_legs` | `mask_starry_rare` | ✅ done | v2 採用 |
| 29 | `body_torso__large_fluffy` | `mask_tabby_mackerel` | ✅ done | v1 採用 |
| 30 | `body_torso__large_fluffy` | `mask_bicolor_tuxedo` | ✅ done | v3 採用（同輪第 3 次迭代後採用） |
| 31 | `body_torso__large_fluffy` | `mask_calico_patch_a` | ✅ done | v1 採用 |
| 32 | `body_torso__large_fluffy` | `mask_calico_patch_b` | ✅ done | v2 採用 |
| 33 | `body_torso__large_fluffy` | `mask_starry_rare` | ✅ done | v1 採用 |
| 34 | `body_torso__giant_fluffy` | `mask_tabby_mackerel` | ✅ done | v1 採用 |
| 35 | `body_torso__giant_fluffy` | `mask_bicolor_tuxedo` | ✅ done | v2 採用（同輪第 3 次生成） |
| 36 | `body_torso__giant_fluffy` | `mask_calico_patch_a` | ✅ done | v1 採用 |
| 37 | `body_torso__giant_fluffy` | `mask_calico_patch_b` | ✅ done | v2 採用（第 3 版 final 遇 HTTP 429） |
| 38 | `body_torso__giant_fluffy` | `mask_starry_rare` | ✅ done | v2 採用（2026-12-12 補產完成並獲 PO 驗收；v1 星點過於集中下腹未採用） |

---

##### 6A｜頭型遮罩（18 張：3 頭型 × 6 花色）

###### 6A-1 標準圓臉（`head__standard_round`｜美短／米克斯｜idx 1–6）

- [x] **6-01 `batch-06/head__standard_round__mask_colorpoint.png`**（`head__standard_round` × `mask_colorpoint`｜v1 採用（嘗試 v2 時遇 HTTP 503 未重試））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_colorpoint.jpg`
<a id="agy-source-d12621d3eea8f507"></a>

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first image (head__standard_round__fur_base.png) as the exact position, scale, and outer head silhouette boundary without moving or resizing the head area, and match the exact alpha-mask style and soft feathery hand-drawn fur-tuft edge rendering of the second image (head__flat_face__mask_colorpoint.jpg). Depict a pure white (#FFFFFF) Siamese/Ragdoll colorpoint facial mask centered on the face (covering the nose bridge, muzzle, and inner cheeks as a soft rounded oval/diamond with a subtle soft muzzle tuft at the bottom center), smoothly feathering outward with delicate radiating hand-drawn pastel-fur hair strokes into a completely solid, flat pure black (#000000) background. The entire white mask and all its fur wisps must remain strictly inside the outer head silhouette of the first reference image, leaving clean pure black margin around the outer forehead, sides, and bottom head boundary. Strictly NO color, NO brown or grey outlines, NO eyes, NO nose, NO mouth, NO ears, NO text, NO noise in the black background, and NO checkerboard pattern.
```

- [x] **6-02 `batch-06/head__standard_round__mask_tabby_mackerel.png`**（`head__standard_round` × `mask_tabby_mackerel`｜v1 採用（前兩輪遇 HTTP 503，本輪第 1 次成功））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_tabby_mackerel.jpg`
<a id="agy-source-c510bf620ee9f132"></a>

```text
Create a 1024x1024 2D game modular alpha mask texture (`head__standard_round__mask_tabby_mackerel`) matching the exact style of the second reference image (`head__flat_face__mask_tabby_mackerel.jpg`) while strictly aligned in position, scale, and inner boundary to the cat head silhouette in the first reference image (`head__standard_round__fur_base.png`).

CRITICAL REQUIREMENTS:
1. BACKGROUND & COLOR: Pure solid flat jet-black background (`#000000`) everywhere outside the white tabby markings. Strictly grayscale black-and-white only (`#000000` to `#FFFFFF`, 0% color saturation). DO NOT draw the gray head base, DO NOT draw any head outline, brown lines, shadows, checkerboard, text, ears, eyes, nose, or mouth.
2. PATTERN & STYLE: Pure white (`#FFFFFF`) soft, feathery, hand-drawn pastel-fur-edged alpha mask depicting a classic symmetrical MACKEREL TABBY cat head pattern, matching the exact brush-stroke and fine fur-tuft edge rendering of `head__flat_face__mask_tabby_mackerel.jpg`:
   - Forehead "M" marking centered in the upper forehead area of the head silhouette, with soft feathery fur-tuft tips and subtle crown stripes extending gently upward into the upper crown region (never crossing outside the top silhouette of `head__standard_round__fur_base.png`).
   - Symmetrical gentle radial cheek stripes (3 to 4 curved tapering stripes on each side) sweeping outward and slightly downward across the left and right cheeks, following the rounded contour of `head__standard_round__fur_base.png`.
   - Every stripe has crisp pure white (`#FFFFFF`) cores fading smoothly into fine, delicate hand-drawn fur-strand/pastel-fur-tuft edges into the pure `#000000` black background.
3. EXACT ALIGNMENT & CONTAINMENT: Every single white marking and fur-tuft tip must align 100% identically in position, center, and scale with the round cat head silhouette in `head__standard_round__fur_base.png` without shifting or resizing, and must stay strictly inside that silhouette with generous margin around the canvas edges (no clipping).
```

- [x] **6-03 `batch-06/head__standard_round__mask_bicolor_tuxedo.png`**（`head__standard_round` × `mask_bicolor_tuxedo`｜最終採用版（v1；v2 遇 HTTP 503；早期初版後由本版覆寫，為白頭＋黑倒 V 結構，去背採 invert_tuxedo））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`
<a id="agy-source-b8a02ea30f71848e"></a>

```text
Create a pure black-and-white grayscale alpha mask image strictly locked to the exact earless rounded cat head silhouette, size, proportions, and centered placement of the reference image. CRITICAL: DO NOT draw any ears—keep the top of the head strictly smooth, round, and earless, matching the reference silhouette without exceeding its outer fur boundary. Convert the entire outer background to 100% pure solid black (#000000). Inside the exact head silhouette, render a classic symmetrical bicolor tuxedo cat fur mask in pure white (#FFFFFF): the top crown/forehead cap and both left and right outer cheek areas are pure solid white (#FFFFFF), while the central face area from the nose bridge down through the muzzle and chin forms a clean, symmetrical, natural-width inverted-V (chevron / Λ-shaped) pure solid black (#000000) region connected smoothly to the black background at the bottom chin. All edges—both along the outer head silhouette and along the inner inverted-V fur parting—must feature delicate, soft pastel fur-strand feathered edges transitioning smoothly between #FFFFFF and #000000, matching the fluffy fur texture of the reference. Strictly monochrome grayscale (#000000 and #FFFFFF with soft fur-feathered grayscale transitions only); absolutely no colors, no outlines, no eyes, no nose, no mouth, no whiskers, and no cropping on the 1:1 square canvas.
```

- [x] **6-04 `batch-06/head__standard_round__mask_calico_patch_a.png`**（`head__standard_round` × `mask_calico_patch_a`｜最終採用版（同輪第 2 次生成；早期初版後由本版覆寫））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`
<a id="agy-source-a03fb15e3655f158"></a>

```text
Create a pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly locked to the exact pixel silhouette, scale, and centered position of the earless round cat head in the reference image (head__standard_round__fur_base.png). CRITICAL RULES: 1) NO EARS—the head has a smooth rounded dome top with zero ears. Every single white pixel must stay strictly inside the exact convex outer contour of the reference round head shape, never extending 1 pixel outside it. 2) The background and all uncovered areas must be 100% PURE SOLID BLACK (#000000). 3) The patch areas must be PURE WHITE (#FFFFFF) in the center with soft, hand-drawn pastel fur-strand feathered edges (short delicate furry bristle wisps around the perimeter—no hard vector edges, no sharp pointed tails, no claw/swoosh shapes). 4) Pure grayscale only—NO color, NO outlines, NO facial features (no eyes, nose, mouth, or whiskers). 5) Calico Patch A design: paint a cute, natural, asymmetrical calico cat spot pattern covering about 30% to 35% of the face area. Place one plump, rounded, organic patch on the upper-left crown/forehead smoothly hugging the top-left curve of the reference head down toward the left temple/upper cheek, plus one smaller soft rounded organic spot on the outer left cheek just below it (or smoothly merging along the outer cheek), with the outer edges strictly matching the smooth convex curve of the reference head's left dome and cheek. Leave the entire right forehead, right cheek, center nose bridge, and chin completely pure solid black (#000000) for a complementary patch. Keep the exact same 1:1 framing and margins as the reference image with no cropping.
```

- [x] **6-05 `batch-06/head__standard_round__mask_calico_patch_b.png`**（`head__standard_round` × `mask_calico_patch_b`｜v1 採用（前輪遇 HTTP 429；後續重產嘗試未達標且遇 HTTP 429 未覆寫））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/batches/batch-06/head__standard_round__mask_calico_patch_a.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_b.jpg`
<a id="agy-source-43e9d93a6255f7a7"></a>

```text
Create a 1024x1024 square 2D game modular alpha mask texture for CALICO PATCH B (`head__standard_round__mask_calico_patch_b`). Strictly pure solid flat black background (#000000) everywhere outside the white mask patches. Draw ONLY two pure white (#FFFFFF) asymmetrical organic calico fur patches with soft, feathery, hand-drawn pastel-fur-strand edges, matching the exact painterly feathery fur-edge style and patch area ratio of the third reference image (`head__flat_face__mask_calico_patch_b.jpg`). Position and scale must align 100% identically with the cat head silhouette in the first reference image (`head__standard_round__fur_base.png`) without moving, scaling, or cropping, and every pixel of the white patches must stay strictly inside that head silhouette. Place the two white patches strictly in the complementary opposite corners so they NEVER overlap with the white patches in the second reference image (`head__standard_round__mask_calico_patch_a.png`): place one curved organic feathery patch on the upper-right temple/forehead region inside the silhouette, and place one organic feathery patch on the lower-left cheek region inside the silhouette, leaving a clear black gap between these patches and the areas occupied by Patch A as well as leaving the center muzzle/chin area black. Do NOT include any gray head base fur, do NOT copy Patch A, and do NOT draw any eyes, nose, mouth, ears, outlines, text, checkerboard, or colors. Strictly grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation).
```

- [x] **6-06 `batch-06/head__standard_round__mask_starry_rare.png`**（`head__standard_round` × `mask_starry_rare`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_starry_rare.jpg`
<a id="agy-source-21b532a34c84fc5c"></a>

```text
Create a 2D game modular alpha mask texture on a 1:1 square canvas matching the exact style of the second reference image (head__flat_face__mask_starry_rare.jpg) and strictly pixel-locked in position, scale, and outer boundary to the cat head silhouette in the first reference image (head__standard_round__fur_base.png). Pure solid flat black (#000000) background across the entire canvas, with ONLY pure white (#FFFFFF) soft dreamy hand-drawn starry pattern elements: scattered tiny white star speckles, subtle soft pastel-fur-edged dust clusters, and several delicate soft-glowing four-pointed sparkle stars arranged across the forehead, upper brow, central bridge, and outer cheeks, naturally curving around two empty black eye-zone spaces and staying strictly inside the exact head silhouette of the first reference image without touching or overflowing the outer edge. Do NOT render the grey fur base, do NOT draw any head outline or border, do NOT draw eyes, nose, mouth, ears, text, or checkerboard. Strictly pure grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation, zero color).
```

###### 6A-2 胖圓英短臉（`head__chubby_round`｜英國短毛貓｜idx 7–12）

- [x] **6-07 `batch-06/head__chubby_round__mask_colorpoint.png`**（`head__chubby_round` × `mask_colorpoint`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_colorpoint.jpg`
<a id="agy-source-322cd40735348bfe"></a>

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first reference image (head__chubby_round__fur_base.png) as the exact 1:1 pixel-locked position, scale, and facial anatomy alignment guide for a chubby round British Shorthair cat head, and use the second reference image (head__flat_face__mask_colorpoint.jpg) as the exact visual style reference for a Siamese/Ragdoll colorpoint facial alpha mask. Depict ONLY a pure solid white (#FFFFFF) soft feathery colorpoint cat face mask covering the central facial zone—across the nose bridge, eye area, muzzle pads, chin, and extending partway into the plump chubby cheeks—shaped as a soft horizontal oval/diamond mask that stays strictly inside the cat head silhouette of the first reference image without touching or outlining the outer head border. The edges of the white mask must radiate outward with delicate hand-drawn pastel fur-tuft strokes and soft feathery blending that fade smoothly into a completely pure, solid, flat #000000 black background everywhere outside the mask. Do NOT draw the outer head silhouette, do NOT include any gray outer head halo, NO eyes, NO nose, NO mouth, NO ears, NO brown or colored lines, NO checkerboard, and NO text. Must align 100% identically in center position and scale with the facial features of the first reference image.
```

- [x] **6-08 `batch-06/head__chubby_round__mask_tabby_mackerel.png`**（`head__chubby_round` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_tabby_mackerel.jpg`
<a id="agy-source-424c1da8103c8c81"></a>

```text
Create a 1024x1024 2D game modular alpha mask asset (strictly grayscale black-and-white, #000000 to #FFFFFF, 0% color saturation) for a chubby round cat head mackerel tabby pattern. Use the first image (head__chubby_round__fur_base.png) strictly as the exact pixel-locked head silhouette, position, scale, and facial anatomy guide—do NOT draw the gray fur base or any outer head halo or outline, and keep all markings strictly inside its exact head silhouette with zero shifting or resizing. Match the exact rendering style of the second image (head__flat_face__mask_tabby_mackerel.jpg): pure solid flat black background (#000000) everywhere outside the markings, and pure white (#FFFFFF) soft feathery hand-drawn pastel-fur-tuft alpha stripes fading softly into black at the edges. Depict a classic mackerel tabby cat head mask tailored to the chubby round head proportions: a crisp symmetrical forehead "M" marking centered on the brow/forehead, subtle vertical/radiating crown stripes flowing softly toward the top of the forehead without clipping the silhouette edge, and gentle symmetrical radial cheek stripes curving outward and downward along the plump round cheeks on both sides. NO gray halo around the head, NO head silhouette outline, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard, NO colors.
```

- [x] **6-09 `batch-06/head__chubby_round__mask_bicolor_tuxedo.png`**（`head__chubby_round` × `mask_bicolor_tuxedo`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_bicolor_tuxedo.jpg`
<a id="agy-source-1235102b29a27c45"></a>

```text
Create a 1024x1024 2D game modular alpha mask asset (grayscale black-and-white mask only) for a chubby round cat head bicolor tuxedo pattern, pixel-locked in exact position, scale, and lower silhouette to the first reference image (head__chubby_round__fur_base.png) and matching the exact artistic mask convention of the second reference image (head__flat_face__mask_bicolor_tuxedo.jpg).

- Background: Pure solid flat black (#000000) everywhere outside the white tuxedo mask area. Absolutely NO gray outer head silhouette, NO outer halo, NO shading outside the mask.
- White Mask Shape: Pure white (#FFFFFF) classic BICOLOR / TUXEDO cat head alpha mask covering the lower chin, lower puffy cheeks, muzzle, and tapering upward in a symmetric inverted-V shape between the eyes onto the lower nose bridge, exactly following the pattern convention of the second reference image while fitting and aligning 100% identically to the chubby round head shape and lower jaw curve of the first reference image without moving or resizing.
- Edge Quality: Soft, feathery, hand-drawn pastel-fur-tuft edges with fine delicate fur strands along the inverted-V diagonal slopes, central nose-bridge peak, and bottom curved contour, matching the delicate fur-tuft transitions of the second reference image and staying strictly inside the exact silhouette of the first reference image.
- Strict Color & Content Rules: Strictly grayscale black-and-white only (#000000 to #FFFFFF), 0% saturation, NO color tint, NO outlines, NO eyes, NO nose, NO mouth, NO whiskers, NO ears, NO text, NO checkerboard.
```

- [x] **6-10 `batch-06/head__chubby_round__mask_calico_patch_a.png`**（`head__chubby_round` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_a.jpg`
<a id="agy-source-ed80a70f6465af7d"></a>

```text
Create a 2D game modular fur alpha mask asset (`head__chubby_round__mask_calico_patch_a`) strictly in pure grayscale black-and-white (`#000000` to `#FFFFFF`, 0% saturation). Use the exact chubby round cat head silhouette, position, and scale of Image 1 (`head__chubby_round__fur_base.png`) as a 100% pixel-locked boundary without moving, cropping, or resizing the head, and do NOT render the head base, face features, muzzle, nose, mouth, eyes, ears, outline, or gray outer halo. Instead, render ONLY the pure white (`#FFFFFF`) soft feathery hand-drawn pastel-fur-edged alpha mask for CALICO PATCH A on a completely pure solid flat black (`#000000`) background, directly following the exact style, brushstroke texture, area ratio, and layout convention of Image 2 (`head__flat_face__mask_calico_patch_a.jpg`): an asymmetrical organic feathered fur patch curving along the upper-left forehead/temple contour and a smaller organic feathered fur patch on the lower-right cheek contour, both hugging cleanly inside the exact outer fluffy contour of Image 1's chubby round head silhouette while leaving generous clean black (`#000000`) non-overlapping space on the upper-right forehead/temple, center muzzle, and lower-left cheek for calico patch B. Pure `#FFFFFF` solid white interior within the patches transitioning through delicate feathery fur-strand strokes to pure flat `#000000` black background everywhere else. Strictly monochrome black and white only, no color tint, no brown outline, no text, no checkerboard, no gray head silhouette halo.
```

- [x] **6-11 `batch-06/head__chubby_round__mask_calico_patch_b.png`**（`head__chubby_round` × `mask_calico_patch_b`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_calico_patch_a.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_b.jpg`
<a id="agy-source-c0ef84f364fd4ff4"></a>

```text
Create a 1:1 square 2D game modular alpha mask asset for a chubby round cat head: calico patch B (`head__chubby_round__mask_calico_patch_b`).

REFERENCE ROLES:
- First image (`head__chubby_round__fur_base.png`): Exact pixel-locked head silhouette boundary and fur direction guide. The generated patches MUST fit 100% strictly inside this chubby round cat head silhouette in the exact same position and scale without moving or resizing.
- Second image (`head__chubby_round__mask_calico_patch_a.png`): Existing Patch A (upper-left forehead/temple patch and lower-right cheek patch). The new Patch B MUST NOT overlap with ANY white area of Patch A—leave a clean pure black separation between Patch A and Patch B.
- Third image (`head__flat_face__mask_calico_patch_b.jpg`): Exact style, fur-feathering, and complementary diagonal placement reference for Patch B.

COMPOSITION & MASK DESIGN:
- Pure solid flat black background (`#000000`) everywhere outside the two white patches. NO gray halo, NO head outline, NO muzzle, NO eyes, NO nose, NO mouth, NO ears, NO text.
- Two pure white (`#FFFFFF`) asymmetrical organic fur-textured alpha mask patches placed on the complementary opposite diagonal from Patch A, strictly inside the chubby round head silhouette:
  1. Upper-right forehead/temple patch: nestled in the upper-right crown and temple area (roughly right of center forehead, curving down along the upper-right head edge, clearly separated to the right of Patch A's upper-left patch and well above Patch A's lower-right cheek patch).
  2. Lower-left cheek/chin patch: nestled in the lower-left cheek and lower-left jaw area (clearly below Patch A's left temple edge and well to the left of Patch A's lower-right cheek patch, curving softly along the chubby lower-left cheek contour without extending outside the head silhouette).
- Both patches feature pure `#FFFFFF` solid white centers transitioning into soft, feathery, hand-drawn pastel-fur-edged wispy fur strands following the natural outward and downward fur flow of `head__chubby_round__fur_base.png`, matching the exact feathery fur mask rendering style and area ratio of `head__flat_face__mask_calico_patch_b.jpg`.
- STRICTLY GRAYSCALE BLACK-AND-WHITE ONLY (`#000000` to `#FFFFFF`, 0% color saturation, no color tint, no brown outlines, no checkerboard).
```

- [x] **6-12 `batch-06/head__chubby_round__mask_starry_rare.png`**（`head__chubby_round` × `mask_starry_rare`｜v3 採用（早先 2026-12-09 遇 HTTP 429；2026-12-11 經 v1→v2→v3 迭代後採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`
<a id="agy-source-e7a39e823b16d6e4"></a>

```text
Transform the reference cat head silhouette (head__chubby_round__fur_base.png) into a pure monochrome black-and-white 2D alpha mask texture on a 100% pure solid pitch-black (#000000) background, keeping the EXACT outer contour, wide chubby British Shorthair cheeks, broad rounded crown, scale, and centered pixel position of the reference head.

CRITICAL TRANSFORMATION RULES:
- Replace the white background completely with 100% pure solid pitch black (#000000), zero gray cast, zero noise, zero gradients, zero border.
- Convert the entire cat face interior to deep pure black (#000000), EXCEPT for a very subtle, soft feathery pale gray-white fur halo softly hugging just inside the outer perimeter of the chubby head silhouette (no hard line, no drawn outline, no ears, no eyes, no nose, no mouth).
- On the forehead, upper nose bridge, and both wide rounded upper cheeks ONLY (leaving the two eye socket areas, muzzle puffs, chin, and lower cheeks pure black), paint delicate storybook stardust markings in pure white (#FFFFFF) and soft glowing pale gray-white mist:
  1. Soft misty, feathery glowing stardust clouds and delicate constellation-like stardust freckles (varied tiny soft-glowing white dots and gentle dust specks) gracefully arching across the forehead and flowing onto both wide upper cheeks, with balanced breathing room and never overcrowding the face.
  2. Exactly 4 tiny, delicate four-pointed storybook sparkle stars (classic crisp-centered diamond-cross four-point stars with a soft luminous halo)—two gently placed on opposite sides of the forehead, one near the upper bridge/brow, and one subtle smaller sparkle on an upper cheek. All other specks must be soft round dust dots, not crosses.
- Strictly monochrome grayscale only (#000000 black, #FFFFFF white, soft neutral gray-white feathering). Zero color tint, zero lineart, zero contours, zero facial features, zero text, and zero specks outside the chubby head silhouette.
```

###### 6A-3 緬因方嘴（`head__square_muzzle`｜緬因貓｜idx 13–18）

- [x] **6-13 `batch-06/head__square_muzzle__mask_colorpoint.png`**（`head__square_muzzle` × `mask_colorpoint`｜v3 採用（經 v1→v2→v3 迭代後採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__standard_round__mask_colorpoint.png`
<a id="agy-source-44cbc17e46b34491"></a>

```text
A 1024x1024 grayscale alpha mask on a 100% pure solid black (#000000) background for a square-muzzled Maine Coon cat's concentrated central colorpoint facial mask.

Alignment & Proportions (referencing the central face coordinates of head__square_muzzle__fur_base.png):
- Position the mask strictly over the central face zone ONLY: the central square muzzle, nose bridge, eye area, and center brow (roughly spanning 18% to 82% horizontally and 26% to 74% vertically).
- Do NOT extend out into the outer cheek ruffs, top crown, or lower chin beard—those outer head regions must remain 100% pure solid black (#000000) with zero grey silhouette or halo.
- Give the mask a concentrated, wide central silhouette with a slightly broader, softly squared lower muzzle bottom that aligns naturally with the square-muzzle cat's central face geometry.

Visual Style (matching head__standard_round__mask_colorpoint.png):
- The interior core of the mask must be clean, smooth, uninterrupted pure white (#FFFFFF) with NO internal nose-bridge lines, NO inverted-V muzzle crease, NO shading grooves, and NO facial feature outlines.
- Around the entire perimeter of the mask, render delicate, radiating soft feathery white fur-brush strokes that feather smoothly into pure black (#000000).

Strictly monochrome black and white only; NO color, NO outer head contour, NO facial feature lines, NO ears, NO text, NO borders, NO grey background residue.
```

- [x] **6-14 `batch-06/head__square_muzzle__mask_tabby_mackerel.png`**（`head__square_muzzle` × `mask_tabby_mackerel`｜v1 採用（先驅嘗試遇 503/429；本輪產出 3 版後比對採用首版））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_tabby_mackerel.png`
<a id="agy-source-19c37ff5d4211fae"></a>

```text
A 1024x1024 pure black-and-white alpha mask image for a Rive cat head layer ('head__square_muzzle__mask_tabby_mackerel'). Strictly pixel-locked to the exact head position, width, height, and tufted Maine Coon square-muzzle silhouette of the first reference image (head__square_muzzle__fur_base.png), and rendered in the exact soft-feathered white fur-stroke mask style of the second reference image (head__chubby_round__mask_tabby_mackerel.png). Background is 100% pure solid black (#000000) everywhere outside the stripes, with zero gray background shading. Inside the exact silhouette of the first image's wider square-muzzle cat head (including the wider fluffy lateral cheek tufts), draw in pure bright white (#FFFFFF) with delicate natural fur-strand feathered edges: (1) a classic symmetrical mackerel tabby M-mark centered on the forehead, flanked by soft radiating temple fur-strand streaks curving along the upper crown contour without exceeding the head's top boundary; and (2) 3 graceful curved tabby cheek stripes on each side extending inward from the outer tufted cheeks toward the center, following the wider cheek curvature of the first reference image. The entire lower muzzle, nose area, and chin remain 100% pure solid black (#000000). Strictly NO color, NO outer outline or border line around the head, NO facial features (no eyes, nose, mouth), NO ears, NO text, and NO overflow outside the head silhouette of the first reference image.
```

- [x] **6-15 `batch-06/head__square_muzzle__mask_bicolor_tuxedo.png`**（`head__square_muzzle` × `mask_bicolor_tuxedo`｜v1 採用（本輪產出 v1/v2 兩版後比對採用首版））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_bicolor_tuxedo.png`
<a id="agy-source-1040a7313e48f575"></a>

```text
Create a pure black-and-white alpha mask (1:1 square) for a bicolor tuxedo cat head pattern, pixel-locked in position, scale, and lower jaw contour to the broad square-muzzle Maine Coon cat head in the first reference image, while strictly matching the polarity, painterly fur-edge style, and pure black/white composition of the second reference image. The entire background, top of the head, forehead sides, and outer cheeks MUST be 100% pure solid black (#000000) with zero grey silhouette or ghosting. Only the lower-face inverted-V tuxedo blaze is painted in pure solid white (#FFFFFF): starting as a narrow, soft feathery fur point between the eyebrows at the center of the forehead, flaring smoothly downward and outward in a symmetrical inverted-V shape with delicate, feathery fur wisps along its diagonal edges to cover the broad square muzzle and wide chin, with the bottom edge of the white mask hugging the exact lower chin silhouette of the first reference image. Strictly NO outer head outline, NO grey fur body, NO eyes, nose, or mouth line art, NO color, NO text, NO border, and NO grey haze.
```

- [x] **6-16 `batch-06/head__square_muzzle__mask_calico_patch_a.png`**（`head__square_muzzle` × `mask_calico_patch_a`｜v2 採用（第 3 版 final 微調遇 HTTP 503））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_calico_patch_a.png`
<a id="agy-source-00df76a34b402d7a"></a>

```text
Generate a NEW 1024x1024 square grayscale alpha mask image (`calico_patch_a`) tailored specifically to the wide, square-muzzle Maine Coon cat head silhouette in Image 1. Use Image 1 ONLY as the exact spatial silhouette boundary so that every part of the white patches stays strictly inside Image 1's broad forehead, flared fluffy side cheek ruffs, and square lower jaw. Use Image 2 ONLY as a rendering style reference for the pure #000000 background and soft fur-strand feathered white #FFFFFF edges—DO NOT copy Image 2's exact patch shapes. Create TWO newly shaped, graceful asymmetric white (#FFFFFF) calico fur patches fitted to Image 1's square-muzzle geometry: 1) a larger organic curved patch hugging the upper-left forehead and sweeping down onto the left temple and left upper cheek tuft (roughly spanning upper-left forehead down toward the left eyebrow/temple area, following the broad crown and outward-flaring cheek fur of Image 1), and 2) a medium-sized organic patch on the right lower cheek and right side of the square jaw (following the right fluffy cheek ruff curve inward toward the right side of the square muzzle, without touching the central muzzle). Total white area should be about 22% to 26% of the cat head area. Leave the upper-right forehead, lower-left cheek, and central muzzle completely pure black. Background and all non-patch areas must be 100% solid pure black (#000000) with zero grey silhouette shadow, zero outlines, zero facial features, zero color, and zero text.
```

- [x] **6-17 `batch-06/head__square_muzzle__mask_calico_patch_b.png`**（`head__square_muzzle` × `mask_calico_patch_b`｜v3 採用（先驅嘗試遇 HTTP 429；本輪經 3 次迭代至第 3 版採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__square_muzzle__mask_calico_patch_a.png`
<a id="agy-source-3b8313a0622b5fc3"></a>

```text
A strict 1024x1024 black-and-white alpha mask image for a 2D cat head fur pattern (calico_patch_b), pixel-locked in position and scale to the square-muzzle Maine Coon cat head silhouette in the first reference image, and strictly non-overlapping with the white patches in the second reference image (calico_patch_a).

CRITICAL PLACEMENT & ZERO OVERLAP:
The two white patches in the second reference image occupy the upper-left forehead/far-left cheek and the lower-right cheek/jaw. Leave all of those regions AND the central nose/muzzle bridge completely pure black (#000000). Paint ONLY TWO smaller, sleek, asymmetrical organic white fur patches strictly inside the remaining black spaces of the cat head silhouette, with a wide black gap separating them from the second image's patches:

1. UPPER-RIGHT FOREHEAD PATCH (about 8-10% of face area):
   - Strictly confined to the upper-right forehead/temple region: horizontally between x=57% and x=87%, vertically between y=15% and y=38%.
   - Its bottom edge MUST terminate above y=39% (staying well above the right-cheek patch of the second image).
   - Its left edge MUST stay right of x=56% (leaving a wide black gap from the upper-left patch of the second image).
   - Shaped as an organic, slightly curved fur patch hugging the upper-right forehead curve of the first image.

2. LOWER-LEFT CHEEK / JAW PATCH (about 7-10% of face area):
   - Strictly confined to the lower-left cheek and jaw edge beside the muzzle: horizontally between x=18% and x=41%, vertically between y=63% and y=83%.
   - Its top and left edges MUST stay clear of the far-left cheek tip (do NOT extend left of x=18% or above y=62%) so there is a wide black gap below the upper-left patch of the second image.
   - Its right edge MUST stay left of x=42% so the central nose and muzzle remain 100% pure black.
   - Shaped as a compact, organic asymmetrical fur patch following the lower-left cheek and jaw fur curve of the first image.

Strict visual rules:
- Background: 100% pure solid black (#000000) everywhere else. Strictly NO gray face base shadow, NO outline, NO facial features, NO color, NO text, NO borders.
- Patches: Pure bright white (#FFFFFF) with natural, fine feathery fur-strand edges matching the fur texture and direction of the first reference image. Total combined white area is about 15% to 20% of the face area.
```

- [x] **6-18 `batch-06/head__square_muzzle__mask_starry_rare.png`**（`head__square_muzzle` × `mask_starry_rare`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_starry_rare.png`
<a id="agy-source-3e3ee442650cf6ce"></a>

```text
Create a pure black-and-white 1024x1024 grayscale alpha overlay mask for a Rive cat head synthesizer ("starry_rare" pattern), strictly aligned to the head position, scale, and anatomy of the square-muzzle Maine Coon cat head in Image 1, and matching ONLY the stardust freckle texture and mini 4-point star style of Image 2.

CRITICAL BACKGROUND & EDGE RULE:
- The entire background MUST be 100% pure solid black (#000000).
- DO NOT draw any grey fur outline, glowing silhouette rim, edge halo, or contour around the outer perimeter of the head (unlike Image 2 which has a grey rim—completely omit that rim!). The outer boundary of the cat head and the background must seamlessly be 100% pure solid black (#000000) with zero edge glow.

MASK CONTENT & STRICT PLACEMENT (aligned to Image 1's square-muzzle cat head):
- Pure grayscale ONLY (pure white #FFFFFF, soft feathered grey-white mist, and pure black #000000). Zero color.
- Place delicate, painterly stardust freckles, soft feathered pale grey-white nebulous dust wisps, tiny fine dust pinpoints, and exactly 4 crisp mini four-pointed storybook sparkle stars (like the 4-point diamonds/sparkles in Image 2) strictly INSIDE the forehead and bilateral upper cheek areas of Image 1's head silhouette:
  1. Forehead band (above the eye sockets, roughly 23%–40% from top, 25%–75% horizontally): gentle diagonal wisps of fine stardust freckles arching slightly over the brow, with 2 mini 4-point sparkle stars (one on left brow, one on right/upper-center brow) and delicate scattered pinpoint dust.
  2. Bilateral upper cheeks (outer sides below/beside the eyes, roughly 50%–65% from top, on left cheek 18%–36% and right cheek 64%–82%): soft feathered stardust clouds and tiny freckles tapering inward, with 1–2 smaller mini 4-point sparkle stars tucked naturally into the upper cheek/temple stardust (total 3 to 4 crisp four-pointed stars across the entire mask).
- Leave the eye regions, nose bridge, broad square muzzle, mouth, chin, lower jaw, and entire outer perimeter of the head completely pure black (#000000).
- Keep all stardust strictly inside the invisible interior bounds of Image 1's forehead and upper cheeks—no overflow, no borders, no facial feature line art, no ears, no text, no color.
```

---

> 註：因 GitHub 單則留言 65,536 字元上限，後半部 **6B｜體型遮罩（idx 19–38）** 接續張貼於本 Issue 第 1 則留言。

### 7.2 體型遮罩（`6B`：`6-19`～`6-38`，來源：Issue Comment #1）

##### 6B｜體型遮罩（20 張：4 體型 × 5 花色）

###### 6B-1 標準身形（`body_torso__normal`｜美短／米克斯｜idx 19–23）

- [x] **6-19 `batch-06/body_torso__normal__mask_tabby_mackerel.png`**（`body_torso__normal` × `mask_tabby_mackerel`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_tabby_mackerel.jpg`
<a id="agy-source-27cf2ba370bc5689"></a>

```text
A 1024x1024 square grayscale alpha mask on a 100% pure black (#000000) background, strictly conforming to the exact silhouette, proportions, position, and scale of the normal-build sitting cat torso in the first reference image (body_torso__normal__fur_base.png), using the hand-drawn pastel and colored-pencil fur-stroke style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). Notice the first reference torso is taller and slimmer with smoothly rounded upper shoulders (no pointed tips or horn-like corners at the top) and a gentle pear-shaped lower body. Paint pure white (#FFFFFF) softly curved parallel mackerel tabby stripes along both sides of the torso, the smoothly rounded upper shoulders, upper back rim, and flanks, tapering into delicate feathered fur hairlines as they fade naturally toward the belly and chest. Keep the central chest, central belly, and the neck socket area dark/pure black (#000000), with only very subtle faint fur wisps on the upper chest ruff edge. No solid white outline around the body—only feathered stripe ends forming the silhouette edge cleanly inside the bounds of body_torso__normal__fur_base.png. Strictly pure black and white/grayscale only, no hard vector edges, no color, no head, no ears, no limbs, no tail, no eyes, and no edge cropping.
```

- [x] **6-20 `batch-06/body_torso__normal__mask_bicolor_tuxedo.png`**（`body_torso__normal` × `mask_bicolor_tuxedo`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_bicolor_tuxedo.jpg`
<a id="agy-source-274ff1ad4b6fa93c"></a>

```text
Edit the first reference image (body_torso__normal__fur_base.png) into a 1024x1024 grayscale black-and-white alpha mask for a bicolor tuxedo cat's white chest bib and belly patch, adopting ONLY the fur-stroke mask style of the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg) while strictly reshaping the mask to fit well INSIDE the slimmer, narrower pear-shaped normal cat torso of the first reference image. Do NOT copy the wide chubby silhouette of the second reference. Alignment rules based strictly on the first reference (body_torso__normal__fur_base.png): 1) Background and the entire outer silhouette margin—including the oval neck opening at the top, the slim left and right shoulders, the outer sides, and the lower rim of the torso—must be 100% solid pure black (#000000). 2) The pure white (#FFFFFF) chest bib begins cleanly along the lower front curve of the neck opening (around 22% down from the top, narrower than the second reference so it does not protrude past the slim upper torso shoulders), forms a narrower upper chest tuft (staying strictly inside the middle 40% width at chest height), and smoothly widens downward into an organic pear-shaped mid-belly patch (staying well inside the wider lower torso so generous pure black margins remain on both sides and along the bottom edge). 3) All edges of the white bib and belly patch must have delicate, hand-drawn colored-pencil / pastel feathery fur strands radiating smoothly into the pure black background, matching the fur grain direction of the first reference and the high-contrast black-and-white alpha mask texture of the second reference. Strictly monochrome black and white only, no color, no outlines, no geometric edges, no head, ears, limbs, or tail, and no cropping.
```

- [x] **6-21 `batch-06/body_torso__normal__mask_calico_patch_a.png`**（`body_torso__normal` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_a.jpg`
<a id="agy-source-ef3cab68c5ea8ce4"></a>

```text
A 1:1 square black-and-white alpha mask image for a seated cat's standard torso calico fur patch A, strictly following the exact torso silhouette, position, proportions, and placement of the first reference image (the light gray seated cat torso on white) and matching the exact artistic style, dry-brush pastel and colored-pencil fur-strand texture, and feathered edges of the second reference image (white organic fur patches on pure black). Background must be 100% solid pure pitch black (#000000) everywhere, including all unpatched regions of the torso. Inside ONLY the exact torso boundary of the first reference image, render 2 to 3 asymmetrical, organic cloud-like pure white (#FFFFFF) fur patches covering about 30% to 35% of the torso area: one medium organic patch along the upper-left shoulder and chest side, one small narrow fur-tuft patch along the upper-right shoulder edge, and one larger curved organic patch along the lower-right hip and flank. All patches must hug and align cleanly inside the narrower pear-shaped silhouette of the first reference image without spilling outside it, leaving large pure black areas in the middle chest, lower-left, and top neck region for complementary patches. Edges of every white patch must have delicate, hand-drawn pastel/colored-pencil fur-strand feathering flowing downward along the body contour, with subtle fine hair-strand wisps inside the white patches just like the second reference image. Strictly no torso outline stroke, no gray shading on the background or unpatched torso, no hard geometric edges, no color, no head, no ears, no paws, no legs, no tail, and no cropping at the image edges.
```

- [x] **6-22 `batch-06/body_torso__normal__mask_calico_patch_b.png`**（`body_torso__normal` × `mask_calico_patch_b`｜v1 採用（v2 遇 HTTP 429 未完成））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`intermediate/body_torso_normal_mask_calico_patch_a_1796995777117.jpg`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_b.jpg`
<a id="agy-source-fa7cc6c6ce751e4e"></a>

```text
Create a 1024x1024 pure black-and-white alpha mask image for a sitting cat torso (calico patch B), strictly aligned to the exact torso silhouette, position, and scale of Image 1, while strictly avoiding all white regions of Image 2, and matching the hand-drawn fur-feathered brush style of Image 3.

CRITICAL SPATIAL RULES:
1. Silhouette Lock (Image 1): Every white patch must sit strictly inside the exact pear-shaped sitting cat torso contour and outer boundary of Image 1, matching its exact scale and canvas placement.
2. Zero Overlap with Patch A (Image 2): Image 2 shows the already-occupied white areas (upper-left shoulder, small upper-right shoulder sliver, and large lower-right hip/belly). You MUST leave ALL of those areas from Image 2 100% pure black (#000000). Paint white ONLY in the areas that are pure black in Image 2 and inside the torso of Image 1.
3. Patch Placement & Proportion (about 30% to 35% of the torso area, leaving ~30% untouched black space across the center chest/mid-belly for the white base fur):
   - Patch 1 (large): An asymmetric organic cloud-like fur patch along the lower-left hip and bottom-left belly curve of Image 1, staying strictly below Image 2's upper-left patch and cleanly separated from Image 2's lower-right patch.
   - Patch 2 (medium): An asymmetric organic cloud-like fur patch along the mid-right waist/flank of Image 1, fitting cleanly in the black gap between Image 2's small upper-right sliver and Image 2's lower-right patch.
   - Patch 3 (small optional accent): A small organic tuft/patch near the upper-center chest below the neck curve, cleanly between Image 2's upper-left and upper-right patches, while keeping a generous pure black central area untouched.

COLOR & TEXTURE STYLE (matching Image 3):
- Background: 100% solid pure black (#000000) everywhere outside the patches (no grey background, no faint torso outline, no neck-hole shading).
- Patches: Pure white (#FFFFFF) centers with soft, organic, hand-drawn pastel and colored-pencil fur-strand feathered edges flowing downward/outward naturally along the torso's fur direction.
- No hard geometric edges, no outline strokes, no color, no head, ears, paws, legs, or tail, and no cropping at canvas edges.
```

- [x] **6-23 `batch-06/body_torso__normal__mask_starry_rare.png`**（`body_torso__normal` × `mask_starry_rare`｜v2 採用（v3 遇 HTTP 503；後續單獨重繪遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_starry_rare.jpg`
<a id="agy-source-b629af5d0ee26ea2"></a>

```text
Create a new 1:1 square grayscale black-and-white alpha mask for a slender/normal-build sitting cat torso ('Starry Rare' mask), strictly fitted inside the exact narrower bell-shaped torso silhouette of the FIRST reference image (body_torso__normal__fur_base.png). Use ONLY the rendering style and brush feel of the SECOND reference image (body_torso__chubby__mask_starry_rare.jpg)—do NOT copy its wide chubby shape or exact star coordinates. Align strictly to the first reference's narrower shoulders and chest: keep the top neck opening area (top 20% of canvas) completely black and empty, keep the stardust strictly inside the narrower sloped shoulder contour (roughly central 40% to 55% width across the upper chest and shoulders, softly curving inward at the top shoulders rather than flaring into tall peaks, and tapering gracefully down across the mid-torso sides without extending past the fur edge or down to the very bottom). Background must be 100% pure pitch black (#000000) with ZERO gray silhouette fill, ZERO outline strokes, and ZERO color. Paint only pure white (#FFFFFF) fading softly to light gray and black: a fresh, airy scattering of tiny circular stardust freckles of varying sizes with soft subtle halos, plus 5 mini 4-pointed storybook sparkle stars of varied sizes (with crisp white centers and gentle glow) positioned organically across the left and right shoulders and upper-mid chest. Ensure breathable spacing—never crowded or foggy—and strictly no head, ears, limbs, tail, or edge clipping.
```

###### 6B-2 曼赤肯短腿身形（`body_torso__short_legs`｜曼赤肯｜idx 24–28）

- [x] **6-24 `batch-06/body_torso__short_legs__mask_tabby_mackerel.png`**（`body_torso__short_legs` × `mask_tabby_mackerel`｜v3 採用）
  - **參考圖（`ImagePaths`）：** `intermediate/body_torso_short_legs_mask_tabby_mackerel_v2_1797009871100.jpg`、`art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_tabby_mackerel.jpg`
<a id="agy-source-73f438034ee42a5a"></a>

```text
Refine the alpha mask in the first image (v2) while strictly keeping the exact outer silhouette, scale, width, center position, top neck opening, and wide low-center-of-gravity pear-shaped seated torso contour of the first and second images (short_legs torso). Do NOT copy the narrower torso shape of the third image; ONLY adopt the third image's softer hand-drawn pastel and colored-pencil fur-tuft brushwork and smooth continuous stripe flow. Remove the artificial inner vertical seam/ridge inside the flanks of the first image so that each white (#FFFFFF) mackerel tabby stripe flows as one single, continuous, gently curved band from the outer shoulder and flank edge inward, tapering smoothly and dissolving naturally into soft feathered fur wisps toward the black center chest and belly. Keep the background 100% pure solid black (#000000), the center chest and belly clean black with only subtle delicate fur feathering along the edges, no outline stroke, no hard vector edges, no color, no head, no limbs, no tail, and no cropping.
```

- [x] **6-25 `batch-06/body_torso__short_legs__mask_bicolor_tuxedo.png`**（`body_torso__short_legs` × `mask_bicolor_tuxedo`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_bicolor_tuxedo.jpg`
<a id="agy-source-fd1fc52d36c3c933"></a>

```text
Create a 1024x1024 pure black-and-white alpha mask for the short-legged sitting cat torso (body_torso__short_legs). CRITICAL: You MUST reshape the white mask silhouette to strictly fit inside and align with the FIRST reference image's compact, wide-bottomed pear-shaped sitting torso (body_torso__short_legs__fur_base.png). Do NOT reuse the tall, narrow hourglass shape or high horned top tips of the second reference image; use the second reference image ONLY for its hand-drawn pastel/colored-pencil feathered fur brushstroke texture and pure #000000 / #FFFFFF palette. Exact alignment to the FIRST image: 1) At the top, keep the entire oval neck opening (top 10% to 23% height) completely pure black (#000000); the white bib starts right below the curved front lip of the neck opening at around 23% from the top, spanning only the central chest width (NO tall side horns reaching up). 2) Across the upper chest (23% to 50% height), the white bib stays narrower than the first image's upper shoulders so generous pure black margins remain on the left and right shoulders/back. 3) Across the lower belly (50% to 87% height), the white patch widens into a broader, plumper, low-center-of-gravity rounded belly shape matching the wide lower curve of the first image, while still leaving a clear pure black border along both outer lower sides and along the bottom rim (ending cleanly around 87% height, well inside the canvas). 4) Pure solid #000000 black background, pure #FFFFFF white core, with organic hand-drawn directional fur-strand feathered edges in pastel/pencil texture fading softly into black. No outlines, no gray background, no head, ears, legs, or tail.
```

- [x] **6-26 `batch-06/body_torso__short_legs__mask_calico_patch_a.png`**（`body_torso__short_legs` × `mask_calico_patch_a`｜v3 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_a.jpg`
<a id="agy-source-da45dc62e0085626"></a>

```text
Generate a fresh, original 1024x1024 black-and-white alpha mask image (mask_calico_patch_a) specifically aligned to the sitting short-legged cat torso silhouette in Image 1. Use Image 2 strictly for the hand-drawn pastel and colored-pencil fur-feathering brush texture and pure black/white mask look—invent completely NEW organic cloud-like patch shapes rather than copying the exact heart-lobed or crescent shapes from Image 2. Keep the entire background 100% solid pure black (#000000) with zero grey torso, zero neck circle, and zero outlines. Strictly inside the pear-shaped, narrow-shouldered, wide-bottomed torso silhouette of Image 1, draw 3 asymmetric pure white (#FFFFFF) organic cloud patches covering approximately 30% to 35% of the torso's area: (1) a soft irregular rounded cloud patch on the left shoulder and upper-left chest (staying clearly below the neck opening and well inside Image 1's left shoulder contour, roughly 23% to 52% down from the top), (2) a small soft teardrop-cloud fur patch on the mid-right upper flank (well inside the right torso edge, roughly 28% to 42% down from the top), and (3) a plump, softly scalloped organic cloud patch covering the wide lower-right hip and side of the low-slung belly (staying strictly inside Image 1's wide lower-right curve and stopping cleanly above the bottom edge, roughly 52% to 88% down from the top). Leave generous solid black (#000000) space across the center chest, lower-left belly, and upper-right area for complementary patch B. All patch borders must feature natural, soft hand-drawn colored-pencil fur-strand feathering following the downward-and-outward fur direction of Image 1, with light wispy fur strokes inside. No hard edges, no color, no grey background, no outlines, no head, ears, legs, or tail, and no canvas edge clipping.
```

- [x] **6-27 `batch-06/body_torso__short_legs__mask_calico_patch_b.png`**（`body_torso__short_legs` × `mask_calico_patch_b`｜v2 採用（v3 遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`intermediate/body_torso_short_legs_mask_calico_patch_a_v3_1797009903246.jpg`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_b.jpg`
<a id="agy-source-36733e729558e8bf"></a>

```text
Generate a 1024x1024 square grayscale/black-and-white alpha mask for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso boundary, scale, and position to Image 1 (body_torso__short_legs__fur_base.png). Use Image 2 (calico_patch_a) as an absolute exclusion mask: EVERY pixel that is white in Image 2 MUST be 100% pure black (#000000) here with a clear black gap between all patches—ZERO overlap with Image 2's upper-left patch (x:16%-54%, y:21%-52%), mid-right patch (x:66%-81%, y:29%-47%), or lower-right patch (x:47%-88%, y:52%-86%). Do NOT copy the patch shapes from Image 2 or Image 3; only borrow the hand-drawn pastel fur-edge brushwork style from Image 3. Paint exactly 3 fresh, asymmetric, multi-lobed organic cloud-shaped pure white (#FFFFFF) patches covering ~30%-35% of the torso inside Image 1's silhouette, placed strictly within these 3 empty pure-black zones: (1) Lower-left hip/flank patch strictly inside x=14%-42%, y=57%-86% (hugging Image 1's rounded lower-left hip curve while staying well below y=52% and well left of x=47%); (2) Upper-center-right chest patch strictly inside x=45%-65%, y=13%-24% with a small lower-right lobe dipping only to x=56%-63%, y=24%-31% (well inside Image 1's upper torso, staying cleanly above and right of Image 2's upper-left patch and left of Image 2's mid-right patch); (3) Small central-mid-right gap patch strictly inside x=54%-63%, y=39%-49% (comfortably separated by pure black from all three patches of Image 2). Leave ~30% of the torso as shared pure-black base. Background must be 100% solid pure black (#000000), patch cores pure white (#FFFFFF) with delicate hand-drawn fur-strand feathered edges. No hard geometric shapes, no outlines, no gray background, no colors, no head/ears/limbs/tail, no canvas-edge clipping.
```

- [x] **6-28 `batch-06/body_torso__short_legs__mask_starry_rare.png`**（`body_torso__short_legs` × `mask_starry_rare`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`
<a id="agy-source-7f631dd934347937"></a>

```text
Create a pure black-and-white grayscale alpha mask image matching the exact 1:1 framing and torso placement of the reference image. Completely remove the cat torso, fur, neck opening, and white background, leaving a 100% solid pure black (#000000) background across the entire canvas with zero gray fog, zero outlines, zero silhouette lines, and zero color. Using the reference seated cat torso strictly as an invisible containment guide, place starry markings strictly inside the interior of the chest, shoulders, and upper-middle torso—staying strictly below the neck opening and maintaining a generous 8% inner safety margin away from the outer shoulder and torso boundaries on all sides. The markings consist only of: (1) delicate, soft-edged round storybook stardust freckle dots in varying tiny sizes (soft light-gray to crisp white #FFFFFF, clean and distinct, not muddy or foggy), arranged with natural asymmetric balance across left and right chest/upper-torso areas, and (2) 5 varied-size miniature four-pointed storybook twinkle stars in pure white (#FFFFFF) with a gentle, clean localized radial glow fading smoothly into pure #000000 black. Keep the spacing airy and uncrowded with no large white haze. Strictly monochrome black and white grayscale only. Strictly no head, no ears, no limbs, no tail, no fur strokes, no outlines, and no edge clipping.
```

###### 6B-3 大型蓬鬆布偶身形（`body_torso__large_fluffy`｜布偶貓｜idx 29–33）

- [x] **6-29 `batch-06/body_torso__large_fluffy__mask_tabby_mackerel.png`**（`body_torso__large_fluffy` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
<a id="agy-source-38ae372f34e1a4c5"></a>

```text
Create a 1:1 square black-and-white alpha mask image for a mackerel tabby cat torso pattern, strictly aligned to the exact silhouette position, scale, and outer contour curvature of the large fluffy cat torso in the reference image. Replace the entire background and torso base completely with a solid, completely uniform pure black (#000000) background—do NOT draw any gray torso shape, NO body outline or contour border, NO shading, NO gradients, and NO neck opening oval. Only draw the mackerel tabby stripe markings in pure white (#FFFFFF) with soft, delicate feathery hand-painted fur-stroke edges that blend smoothly into the pure black background. Paint 6 to 7 pairs of natural, slightly organic, roughly symmetrical tabby stripes curving inward from the left and right outer sides of the reference torso silhouette, arcing gently to wrap around the plump fluffy sides toward the front. Leave a wide, continuous pure black (#000000) gap down the center chest and belly so the left and right stripes never connect across the middle. The stripes must follow the reference torso's fluffy outer edge and fur direction, tapering cleanly near the top shoulder/neck area and bottom rounded curve well inside the canvas margins, never touching the edges of the image. Do not include any cat head, face, ears, legs, paws, tail, or text.
```

- [x] **6-30 `batch-06/body_torso__large_fluffy__mask_bicolor_tuxedo.png`**（`body_torso__large_fluffy` × `mask_bicolor_tuxedo`｜v3 採用（同輪第 3 次迭代後採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
<a id="agy-source-408b67fb0dd3b056"></a>

```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, center, and scale to the large fluffy cat torso in the reference image. The entire background and outer body areas MUST be completely uniform pure solid black (#000000) with zero gray tint, zero outer silhouette outline, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking in the center is pure solid white (#FFFFFF): a classic, plump, soft inverted-pear / bib-shaped white chest and big belly patch that is noticeably narrower at the upper chest and smoothly tapers outward downward into a wide, full, rounded lower belly (continuous pear silhouette with NO pinched waist, NO boxy shoulders, and NO raised upper corner peaks). At the top collar just below the reference torso's neck hollow, the upper edge is narrower and gently curved with only a slight, soft shallow concave dip in the middle, leaving wide, balanced pure black (#000000) areas on both the left and right shoulders and side flanks to represent the dark outer coat. The broad, rounded bottom of the white belly aligns cleanly and hugs smoothly along the bottom curve of the reference torso without clipping or touching the bottom canvas edge. All edges feature delicate, natural, soft feathery long-hair fur strokes tapering into pure #000000 black, matching the fine fluffy fur texture of the reference image. No cat face, no head, no limbs, no tail, no outlines, and no text.
```

- [x] **6-31 `batch-06/body_torso__large_fluffy__mask_calico_patch_a.png`**（`body_torso__large_fluffy` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
<a id="agy-source-709b37291fcbc45b"></a>

```text
A pure black and white 1:1 square grayscale alpha mask image aligned strictly to the exact position, scale, and pear-shaped silhouette of the large fluffy cat torso in the reference image, but WITHOUT showing the torso itself, WITHOUT any outline, WITHOUT any gray body fill, and WITHOUT any shading. The entire canvas background and all non-patch areas of the body are 100% uniform flat pure solid black (#000000). Inside the invisible torso silhouette boundaries from the reference image, draw ONLY 3 completely separate, non-touching pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy long-fur feathered brush edges following the downward-and-outward fur direction of the reference torso: (1) one medium-sized fluffy white patch on the upper-left shoulder / upper-left flank area inside the torso; (2) one larger fluffy white patch on the lower-right belly / lower-right flank area inside the torso; (3) one smaller accent fluffy white patch on the upper-middle-right area inside the torso. The three white patches together cover about 25% to 35% of the torso area, leaving wide pure black (#000000) empty regions on the upper-center, top-right, center, and lower-left belly. Strictly no torso outline, no gray background, no drop shadow, no gradients outside the soft fur-feathered edges of the 3 white patches, no cat head, no face, no limbs, no tail, and no text.
```

- [x] **6-32 `batch-06/body_torso__large_fluffy__mask_calico_patch_b.png`**（`body_torso__large_fluffy` × `mask_calico_patch_b`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`、`intermediate/body_torso_large_fluffy_mask_calico_patch_a_1797039520108.jpg`
<a id="agy-source-062b0f96a997645b"></a>

```text
A 1:1 square grayscale black-and-white alpha mask image for a large fluffy calico cat torso texture layer (patch_b), strictly matching the exact canvas framing, torso silhouette boundaries, and downward-flowing long fur direction of the first reference image (body_torso__large_fluffy__fur_base.png).

CRITICAL EXCLUSION INSTRUCTION: The second reference image (patch_a) shows three existing white patches (upper-left ending around 44% width and 52% height; small upper-right at 59%-69% width and 26%-40% height; large bottom-right starting below 53% height at center and extending right). DO NOT draw any of those three patches, and DO NOT let any new patch overlap or touch them. Leave clear black gaps between all new patches and the patches in the second reference image.

STRICT VISUAL REQUIREMENTS:
- Background: 100% uniform pure solid black (#000000) across the entire canvas. NO gray background, NO torso outline or border lines, NO neck shading, NO gradients, NO shadows.
- Foreground patches: ONLY 3 separate, independent pure white (#FFFFFF) cloud-like fur patches with soft, fine, feathered long-fur edges flowing downward matching the fur direction of the first reference image.
- Exact non-overlapping placement inside the torso silhouette:
  1. Lower-left belly: one medium-sized irregular fluffy patch in the lower-left abdomen (20% to 42% from left, 56% to 82% from top), clearly below the upper-left patch of the second reference image and clearly left of its bottom-right patch.
  2. Upper-center / slightly upper-right chest: one medium-small irregular fluffy patch right below the neck rim (46% to 57% from left, 21% to 35% from top), staying strictly between x=46% and x=57% so it leaves clean black gaps from both the upper-left patch and the small upper-right patch of the second reference image.
  3. Center slightly right: one small accent fluffy patch centered around 48% to 56% from left and 41% to 50% from top, compact enough to sit cleanly above the bottom-right patch of the second reference image (staying above y=51%) and below the chest patch.
- Total white area of the 3 patches should be roughly 18% to 25% of the torso silhouette area.
- NO cat face, head, legs, tail, outlines, or text. Pure #000000 black background and #FFFFFF white fur patches only.
```

- [x] **6-33 `batch-06/body_torso__large_fluffy__mask_starry_rare.png`**（`body_torso__large_fluffy` × `mask_starry_rare`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
<a id="agy-source-f58c651bf6b1c63d"></a>

```text
Create a 1:1 square black-and-white alpha mask image based on the spatial silhouette and proportions of the large fluffy cat torso in the reference image. Do NOT render the cat torso, fur, gray shading, silhouette fill, or any outline at all—use the reference torso purely as an invisible safe boundary. The entire background and canvas must be 100% uniform, solid pure black (#000000), with zero gray haze, zero fog, zero gradients, and zero contour lines. Strictly inside the central chest and belly zone of the reference torso (keeping a generous safe inset margin away from the neck opening at the top and the outer fur edges), place a sparse, delicate, ethereal constellation pattern in pure white (#FFFFFF): exactly 4 to 5 small, refined, delicate four-pointed sparkles/stars with tiny, subtle soft halos, accompanied by about 12 to 16 tiny circular glowing star dots of varying small sizes. Keep the arrangement airy, sparse, elegant, and balanced across the chest and lower belly area, never crowded or dense. No cat face, no head, no limbs, no tail, no moon, no text, no frame, no outlines, and no gray background patches—only crisp, luminous pure white stars and tiny dots floating on an absolute pure black (#000000) background.
```

###### 6B-4 巨型蓬鬆緬因身形（`body_torso__giant_fluffy`｜緬因貓｜idx 34–38）

- [x] **6-34 `batch-06/body_torso__giant_fluffy__mask_tabby_mackerel.png`**（`body_torso__giant_fluffy` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
<a id="agy-source-2e00d4ed9ff596fb"></a>

```text
A 1:1 square pure black-and-white alpha mask image strictly aligned to the silhouette position, scale, and wide fluffy proportions of the cat torso in the reference image. Entire background and all non-stripe areas (including the center chest, belly, neck area, and spaces between stripes) are completely flat, uniform pure solid black (#000000) with zero gray fill, zero body silhouette outlines, zero shading, and zero gradients. Only the mackerel tabby stripe pattern is painted in pure white (#FFFFFF), featuring 6 to 7 pairs of soft, slightly curved organic mackerel tabby stripes extending inward from the left and right outer contour boundaries of the giant fluffy torso. The stripes wrap gently around the wide fluffy flanks symmetrically with natural hand-drawn fur variation, ending with delicate soft feathery fur stroke edges pointing inward toward the center. A wide, unbroken pure black (#000000) gap remains down the center chest and belly so left and right stripes never connect. The top neck region and bottom base stay strictly inside the reference torso boundaries with generous pure black margin around the canvas edges and no clipping. No cat head, face, limbs, tail, gray body silhouette, outline strokes, or text.
```

- [x] **6-35 `batch-06/body_torso__giant_fluffy__mask_bicolor_tuxedo.png`**（`body_torso__giant_fluffy` × `mask_bicolor_tuxedo`｜v2 採用（同輪第 3 次生成））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
<a id="agy-source-a6fdf06a57805efe"></a>

```text
A 1:1 square pure black-and-white grayscale alpha mask image strictly aligned in position, scale, and proportions to the giant fluffy cat torso in the reference image (no head, no face, no limbs, no tail, no text). The entire background and all outer body regions are completely uniform pure black (#000000) with zero gray background, zero gradients, and zero body outline lines. Centered inside the torso silhouette is ONLY a single symmetrical pure white (#FFFFFF) tuxedo-cat chest-and-belly fur patch shaped like a soft, full inverted pear / bib (narrower at the upper chest and generously wide across the plump lower belly): at the top below the reference neck collar (around 20% from the top), the upper edge has a gentle concave dip leaving a dark black neck collar rim above it, with softly rounded upper chest corners (do NOT make sharp upward-pointing horns or vest straps at the top); the upper chest stays narrower (leaving generous pure black shoulder fur on both left and right sides), then swells smoothly outward into a large, plump, rounded white belly (leaving clear pure black side flanks on both left and right sides of the torso), and ends in a broad, softly rounded bottom curve that hugs the lower edge of the reference torso without clipping. Every edge of the white patch is finished with fine, delicate, soft feathery long-fur strokes tapering cleanly into the pure black (#000000) background, with a solid pure white (#FFFFFF) interior.
```

- [x] **6-36 `batch-06/body_torso__giant_fluffy__mask_calico_patch_a.png`**（`body_torso__giant_fluffy` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
<a id="agy-source-0b2da5ca9da00f06"></a>

```text
A clean 1:1 square black-and-white grayscale alpha mask image based strictly on the exact torso silhouette position, scale, and proportions of the fluffy cat torso in the reference image. The entire background and all non-patch areas must be completely uniform, flat, pure solid black (#000000) with zero grey tint, zero body outline, zero contour lines, zero shading, and zero gradients. Remove all of the reference torso's grey fur texture, neck opening, and outer outline—do not show the body silhouette itself. Strictly within the invisible bounds of the reference torso's contour, paint exactly 3 separate, independent, pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy, feathered long-fur edges fading gently into the pure black background: (1) one medium-sized patch on the upper-left shoulder and upper-left flank, (2) one larger patch on the lower-right belly and lower-right flank, and (3) one smaller accent patch on the upper-middle-right chest/side area. The 3 white patches together cover only about 25% to 35% of the torso area, leaving wide, clean pure black (#000000) gaps in the upper-center, top-right, center, and lower-left belly. No cat head, no face, no limbs, no tail, no text, no gray body background, only pure white soft-fur-edged patches on a completely flat #000000 black background.
```

- [x] **6-37 `batch-06/body_torso__giant_fluffy__mask_calico_patch_b.png`**（`body_torso__giant_fluffy` × `mask_calico_patch_b`｜v2 採用（第 3 版 final 遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`、`intermediate/body_torso_giant_fluffy_mask_calico_patch_a_1797039906632.jpg`
<a id="agy-source-44c948ecf08bb0f5"></a>

```text
Create a 1:1 square black-and-white alpha mask image for a giant fluffy cat torso's calico patch layer B. Use Image 1 (white fluffy cat torso) strictly for exact body contour, scale, and downward-flowing long fur direction. Use Image 2 ONLY as a strict exclusion map: DO NOT copy Image 2's patches, and DO NOT place any white pixels anywhere that Image 2 already has white pixels. Pure uniform solid black #000000 background only (no gray background, no body outline, no shadows, no gradients, no face, no head, no limbs, no tail, no text). Draw ONLY 3 separate, independent, irregular organic cloud-like patches in pure white #FFFFFF with soft, fine, fluffy long-fur feathered edges (soft fluffy fur-edge patches), strictly inside Image 1's torso contour and completely non-overlapping with Image 2: (1) Lower-left belly: one medium-sized fluffy irregular cloud patch positioned in the lower-left belly area (roughly 20% to 48% from left, 58% to 85% from top), staying strictly below Image 2's upper-left patch and cleanly left of Image 2's lower-right patch; (2) Upper-center / slightly upper-right chest: one small-to-medium horizontally-angled organic fluffy cloud patch tucked high on the upper chest just below the neck rim (roughly 48% to 70% from left, 20% to 30% from top), staying strictly ABOVE Image 2's small mid-right patch (which starts at ~31% from top) and to the right of Image 2's upper-left patch; (3) Center slightly right accent: one smaller rounded organic fluffy accent patch tucked into the empty center pocket (roughly 46% to 56% from left, 47% to 57% from top), cleanly separated from all three patches in Image 2 with natural black gaps around it. Total white area of the 3 patches should be ~18% to 28% of the torso. Pure #000000 black background and #FFFFFF white fur-edged patches only.
```

- [x] **6-38 `batch-06/body_torso__giant_fluffy__mask_starry_rare.png`**（`body_torso__giant_fluffy` × `mask_starry_rare`｜**v2 最終採用，已通過 PO 驗收**）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
  - **後製與版本迭代說明（`v1` → `v2`）：** `1024×1024 RGBA`（`BP=16`、`nz=2697 (0.26%)`、`overflow=0`）；初版 `v1` 星點過於集中下腹呈月牙形故捨棄，`v2` 明確劃分上中胸（`y: 28%–52%, x: 35%–65%`）與中腹（`y: 52%–78%, x: 30%–70%`）雙區配置，均衡疏朗且零溢邊。
<a id="agy-source-21c2647d36b660a0"></a>

```text
Create a 1:1 pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy large gray patches, NO fur texture, and NO body outline or contour lines whatsoever. Distribute the white (#FFFFFF) starry pattern gracefully across BOTH the upper-central chest area (from 28% to 52% from top, 35% to 65% horizontally) AND the central belly area (from 52% to 78% from top, 30% to 70% horizontally) of the reference fluffy cat torso, keeping a safe inward margin from the neck opening and outer fur edges. Place exactly 5 delicate, small pure white four-pointed sparkle stars with very subtle soft white glow/rays, well-spaced across both the chest and belly (for example, 2 on the chest and 3 across the mid-to-lower belly), plus about 14 tiny circular white shimmer dots of varying small sizes scattered sparsely and airily throughout the chest and belly. Keep the whole composition sparse, clean, balanced, and dreamy, never dense or cluttered. Do NOT draw any cat body, fur, outline, face, head, limbs, tail, moon, text, or border.
```

---

Refs `#165`、`#179`、`#120`

---

<a id="sec-165"></a>

## 八、#165｜Phase B/C 美術素材分批產圖通用鐵律與第 1～5 批（`SHINUAN-ART-BATCH-01`）

- **來源 Issue：** [#165](https://github.com/blissjoy/shinuan/issues/165)（狀態：`OPEN`）
- **說明：** Issue 主文包含每批產圖必讀「通用操作鐵律」，以及第 5 批（`batch-05`）共 21 組完整 Prompt（新頭型 A/B × 6、新體型 A/B × 8、曼赤肯短腿前後肢 A/B × 4、Phase C 表情線稿 × 3）。第 1～4 批在原 Issue 僅列進度。第 2 批另依封存工具紀錄補入兩段指令，見下方 2-1 與 2-2。

#### 來源與目的

- 依 PO 2026-12-07 指示立案：因 AI 產圖消耗額度，將 Phase B 垂直切片（`#124` Web、`#125` Android）美化與後續 Phase C 全 6 品種擴充所需之美術素材，拆分為低負擔批次，依每 10 分鐘單張安全節奏分批產圖、逐批驗收。
- **規格依據：** `Master PRD v2.1.31`（§3.1、§4.3、§8.B.1）、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`（§1～§5）、`docs/specs/PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md`（§2.2）、`packages/contracts/src/behavior.ts`（`ICON_IDS`）。
- **角色分工（MOS3-07）：** `立案=Gemini（依 PO 2026-12-07 指示） / 產圖與風格驗收=PO / 後製去背與入庫整合=待各批素材驗收後另派任務`

---

#### 通用操作鐵律（每批產圖必讀）

1. **固定參考圖路徑：**
   - **`Ref A`（風格與線稿基準，暖深棕 `#3A281E` 手繪色鉛筆／乾粉彩繪本風）：** `docs/art-references/mom_exotic_cream.jpg`
   - **`Ref B`（比例與灰階總基準）：** `assets/cats/exotic_flat_face/ANCHOR_01_master_grayscale_cat.png`（原始上傳參考檔另存於 `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`）
2. **防鎖額度節奏：** 嚴格單張生成、每 10 分鐘最多 1 張、絕不並行、絕不重試；遇 `429` 依官方重置時間＋2 分鐘自動續排。
3. **背景色三分法：**
   - 貓咪 `fur_base`、`linework`、深色線條表情件：一律 **純白底 `#FFFFFF`**。
   - 含白色區域件（`eye_socket` 眼白、白色氣泡／小物圖示）：一律 **純綠幕 `#00FF00`**。
   - 花色遮罩（`mask_*`，第 6 批）：一律 **純黑底 `#000000` ＋ 純白柔邊毛觸 `#FFFFFF`**。
4. **毛皮零件兩段分離法：** 先產 **A 版 `fur_base`**（純灰階 `#969696`～`#EFEFEF`、0% 飽和度、無外框）→ 驗收後**將該 A 版回傳 AI** 下 **B 版 `linework`** 指令（像素鎖定輪廓、僅描 `#3A281E` 暖深棕細線稿，嚴禁塗實深棕色塊）。
5. **原圖暫存路徑：** `art-assets/batches/batch-0X/`（透明去背預覽放同層 `cutouts/`）。

---

#### 第 1 批：主房間背景圖（2/2 ✅ 完成）

- [x] **1-1 主房間背景（白天暖陽版）`batch-01/room_bg__warm_day.png`**（`768×1376`，已完成）
- [x] **1-2 主房間背景（夜晚溫馨版）`batch-01/room_bg__cozy_night.png`**（`768×1376`，與白天版像素對齊，已完成）

---

#### 第 2 批：8 種狀態氣泡圖示（`ICON_IDS`）＋ 互動小物（2/2 ✅ 完成 ＋ 12 張透明去背完成）

- [x] **2-1 頭頂狀態氣泡 8 合 1 `batch-02/status_icons_sheet_8.png`**（`1024×1024`，已切出 8 張 `512×512` 透明 PNG 至 `batch-02/cutouts/`）
- [x] **2-2 照護與小窩互動小物 4 合 1 `batch-02/care_props_sheet_4.png`**（`1024×1024`，已切出 4 張 `512×512` 透明 PNG 至 `batch-02/cutouts/`）

本批兩段指令取自 2026-12-07 的 Antigravity 工具呼叫紀錄，補充 #165 原有的進度清單。兩次呼叫各產出一張合圖。解碼後，兩張合圖的 RGB 像素分別與批次母圖完全相同。12 張封存切圖的 SHA-256 均與登錄成品相符。本次未重跑去背與切圖。

下列提示詞以 UTF-8 計算 SHA-256，保留原文換行，不含 Markdown 圍欄及圍欄前的結尾換行。

<a id="batch-02-status-icons"></a>

##### 2-1 狀態氣泡圖示（8 張）

- 母圖檔名 `status_icons_sheet_8.png`
- 工具輸出 SHA-256 `e89db4ebfcd60ffb33760616db78777586494b4dcb58d2d90d16633489f13cb1`
- 批次母圖 SHA-256 `bda60a5f0c88ec9386dce6c54727f9b9452d0ec1a6674bce15e062b6819d5715`
- 提示詞 SHA-256 `89c6b16ff7d2c1ea2a6ccd7f333a596d0975227ee4af3c1c19816eb0378756e2`

```text
Create a 1024x1024 square 2D game UI icon sheet arranged in a clean, evenly spaced 4-column x 2-row grid (8 isolated icons total, with generous empty space between every icon so each can be cleanly cropped into a 256x256 square), strictly matching the cute hand-drawn colored-pencil and dry-pastel storybook art style and warm dark-brown (#3A281E) organic outlines of the reference image (Ref A).

EACH ICON MUST BE INSIDE A SOFT ROUNDED CREAM SPEECH-BUBBLE/CLOUD BADGE OR STANDALONE CHUNKY STICKER (consistent size across all 8 icons), NO text labels, NO grid lines, NO borders around cells:
- Row 1, Col 1 (fish): A cute plump pastel blue-silver little fish (hungry indicator).
- Row 1, Col 2 (water): A cute glossy pastel sky-blue water droplet with a tiny soft highlight (thirsty indicator).
- Row 1, Col 3 (heart): A warm plump pastel coral-pink heart (happy/affection indicator).
- Row 1, Col 4 (angry): A cute classic hand-drawn pastel crimson-red comic anger vein mark (grumpy indicator).
- Row 2, Col 1 (hospital): A cute rounded soft off-white first-aid badge with a warm pastel coral-red cross in the center (health critical indicator).
- Row 2, Col 2 (sleep_zzz): Three floating hand-drawn pastel lavender-blue "Z" letters ascending gently (sleeping indicator).
- Row 2, Col 3 (ball): A cute round pastel warm-yellow and mint yarn ball toy with a tiny loose thread (want to play indicator).
- Row 2, Col 4 (sweat): A cute plump pastel pale-blue comic sweat drop (nervous/uncomfortable indicator).

CRITICAL BACKGROUND & RENDERING RULES:
- Background MUST be 100% uniform pure chroma-key neon green (#00FF00) with ZERO green tint on the icons, ZERO drop shadows, ZERO grid lines, ZERO text labels, ZERO checkerboard.
- Soft dry-pastel texture, warm dark-brown (#3A281E) outlines, flat storybook lighting.
```

| 資產 ID | 切圖與登錄成品 SHA-256 |
| --- | --- |
| `scene:icon_angry` | `36a8ba4e02e758bf1c810eead43dff2959fdf95f1c4130aaed9ecbc71c14e63f` |
| `scene:icon_ball` | `c83ade37ad72386bc8aa983b8fdbd4db28bf3bbece450353e9d31592dfd05cb1` |
| `scene:icon_fish` | `7764bace438adb044834bf071f673907528025fd8e0eb5c01239cf2329a4303e` |
| `scene:icon_heart` | `e6044723d475fa50f73f52140e0bf20acdfd45e08a5cfd0d528353790245a5b7` |
| `scene:icon_hospital` | `8d321dfce7dd4f2f74e959bd2326f908e2aed7f5d41f2740d26ae881de213e67` |
| `scene:icon_sleep_zzz` | `d9ccd50c15282ab7b7e6266c9491fa5f46f58709a3eedeb9eb3c37d2f94f6da6` |
| `scene:icon_sweat` | `abb45a3d7b6333dacf590a42e929173cfe710fceeb716d9dfe032fe8e77247fa` |
| `scene:icon_water` | `a839d3157416179d1ef784a8fe73eededea85b4501dac7fb52192ff27bd14bc6` |

<a id="batch-02-care-props"></a>

##### 2-2 照護與互動道具（4 張）

- 母圖檔名 `care_props_sheet_4.png`
- 工具輸出 SHA-256 `25559d19fb72558f95980afb296825752b2f20a7d9eb76c0033e0a167eaaf781`
- 批次母圖 SHA-256 `23312c97f4727a424c5421fc4ee2a3812bf1af7eebaaf55cc85acb4171d72c9b`
- 提示詞 SHA-256 `2459ab6a4a69ce614370e803ae0c61cb8e4e338d355f83893de5436dba9b2cda`

```text
Create a 1024x1024 square 2D game prop icon sheet arranged in a clean, evenly spaced 2x2 grid (4 isolated cozy cat-care props total, generous empty margin around each item, NO grid lines, NO text), strictly matching the hand-drawn colored-pencil and dry-pastel picture-book texture and warm dark-brown (#3A281E) outlines of the reference image:

- Top-Left (kibble_bowl): A cute ceramic pastel cream-and-peach cat food bowl filled with small warm brown dry kibble pellets, slightly angled front 3/4 view.
- Top-Right (water_bowl): A cute ceramic pastel mint-blue cat water bowl filled with clear soft sky-blue water and a tiny gentle white surface ripple.
- Bottom-Left (feather_wand): A cute wooden cat teaser wand with a soft string and fluffy pastel peach-and-cream feathers plus a tiny golden bell at the tip, angled diagonally.
- Bottom-Right (wet_can): A cute opened small pastel tin cat food can with a curled lid and tasty warm savory pate inside, cozy hand-drawn style.

CRITICAL BACKGROUND & RENDERING RULES:
- Background MUST be 100% uniform pure chroma-key neon green (#00FF00) with ZERO green tint on the props, ZERO ground shadows, ZERO grid lines, ZERO text, ZERO checkerboard.
```

| 資產 ID | 切圖與登錄成品 SHA-256 |
| --- | --- |
| `scene:prop_feather_wand` | `c261d6afaf6e9204398aa276b44ec913fcf5c7e13f8dbdc399eb4bfaa8817830` |
| `scene:prop_kibble_bowl` | `a68e5db56f8517a44b4c40dafa2c79151f288ec1e03a7509b11190f1f5e247c4` |
| `scene:prop_water_bowl` | `e354b15e804de37e16c17bcde21db29efb735aa8348680195e61f115bab119e8` |
| `scene:prop_wet_can` | `63782686b855da5a19153c60e1c0fd40c12635cc32a5225da6ed0d20a02aa980` |

---

#### 第 3 批：其餘 3 款耳朵變體（6/6 ✅ 完成；`3-2-B` v2 去背與總覽圖驗收完成）

- [x] **3-1-A `batch-03/ear_pair__pointed_medium__fur_base.png`**（尖耳毛底）
- [x] **3-1-B `batch-03/ear_pair__pointed_medium__linework.png`**（尖耳線稿）
- [x] **3-2-A `batch-03/ear_pair__tufted_large__fur_base.png`**（緬因大耳毛底）
- [x] **3-2-B v2 `batch-03/ear_pair__tufted_large__linework.png`**（緬因大耳**極細純線稿微調版**，舊版備份 `_v1_thick.png`）
- [x] **3-3-A `batch-03/ear_pair__folded_tip__fur_base.png`**（折耳毛底）
- [x] **3-3-B `batch-03/ear_pair__folded_tip__linework.png`**（折耳線稿）

---

#### 第 4 批：眼眶變體（2 張）＋ 尾巴變體（6 張）（8/8 ✅ 完成；`4-1-B` v2 去背與總覽圖驗收完成）

- [x] **4-1-A `batch-04/eye_socket__almond__linework.png`**（杏仁眼，純綠幕）
- [x] **4-1-B v2 `batch-04/eye_socket__droopy_cute__linework.png`**（無辜下垂眼**無上挑眼尾尖微調版**，舊版備份 `_v1_wing.png`）
- [x] **4-2-A1 `batch-04/tail__long_straight__fur_base.png`**（修長直尾毛底）
- [x] **4-2-A2 `batch-04/tail__long_straight__linework.png`**（修長直尾線稿）
- [x] **4-2-B1 `batch-04/tail__fluffy_plume__fur_base.png`**（蓬鬆長毛大尾毛底）
- [x] **4-2-B2 `batch-04/tail__fluffy_plume__linework.png`**（蓬鬆長毛大尾線稿）
- [x] **4-2-C1 `batch-04/tail__kinked_kirin__fur_base.png`**（稀有麒麟閃電短尾毛底）
- [x] **4-2-C2 `batch-04/tail__kinked_kirin__linework.png`**（稀有麒麟閃電短尾線稿）

---

#### 第 5 批：頭型（3 款）＋ 體型（4 款）＋ 短腿四肢（2 對）＋ 補完表情（3 款）（21/21 ✅ 完成，2026-12-08 PO 驗收核可）

> 對應 `PHASE-B-2D-ART-PIPELINE-SPEC.md` §3.1 全 6 品種剩餘本體零件。全部 `1024×1024`、純白底 `#FFFFFF`（不需綠幕）。註：對應之第 6 批花色遮罩 `mask_*`（`batch-06` 38 張）已完成定稿並收錄於[第七章（#211）](#sec-211)。

##### 5A｜頭型變體 3 款（6 張）

###### 5A-1 標準圓臉（`standard_round`｜美短／米克斯）
- [x] **5A-1-A `batch-05/head__standard_round__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
<a id="agy-source-10e14b14fb7cddb3"></a>

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing classic domestic shorthair / American Shorthair cat HEAD fur base (gently rounded classic cat face silhouette, slightly sleeker and less wide/flat-cheeked than Ref B's chubby Exotic head, soft natural chin contour), matching the soft hand-drawn colored-pencil and dry-pastel fur brush texture of Ref A and Ref B. STRICT ANATOMY EXCLUSIONS: Include ONLY the fluffy head silhouette with soft pastel fur shading and gentle cheek volume. COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5A-1-B `batch-05/head__standard_round__linework.png`**（上傳 `Ref A` ＋ `5A-1-A`）
<a id="agy-source-0175f7bb67afeefa"></a>

```text
Using the uploaded grayscale cat head (head__standard_round__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour and subtle cheek/chin fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO ears, eyes, nose, mouth, or whiskers. NO checkerboard, NO shadows.
```

###### 5A-2 胖圓英短臉（`chubby_round`｜英國短毛貓）
- [x] **5A-2-A `batch-05/head__chubby_round__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing adorable British Shorthair cat HEAD fur base—extra plush, very round, full puffy "marshmallow" chubby cheeks (rounder and fuller lower cheeks than a standard cat, cute storybook chibi proportion matching Ref B's overall scale), in the soft hand-drawn colored-pencil and dry-pastel fur brush texture of Ref A and Ref B. STRICT ANATOMY EXCLUSIONS: Include ONLY the fluffy round head silhouette with soft pastel fur shading and plush cheek volume. COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5A-2-B `batch-05/head__chubby_round__linework.png`**（上傳 `Ref A` ＋ `5A-2-A`）
```text
Using the uploaded grayscale cat head (head__chubby_round__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour and subtle plush cheek fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO ears, eyes, nose, mouth, or whiskers. NO checkerboard, NO shadows.
```

###### 5A-3 緬因方嘴（`square_muzzle`｜緬因貓）
- [x] **5A-3-A `batch-05/head__square_muzzle__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing cute chibi Maine Coon cat HEAD fur base—distinctive gentle lion-like fluffy cheek ruff and subtly broader squared lower muzzle/chin contour (still warm, adorable picture-book chibi proportion matching Ref B's scale, with rich fluffy pastel cheek tufts), in the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. STRICT ANATOMY EXCLUSIONS: Include ONLY the fluffy head silhouette with soft pastel fur shading. COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5A-3-B `batch-05/head__square_muzzle__linework.png`**（上傳 `Ref A` ＋ `5A-3-A`）
```text
Using the uploaded grayscale cat head (head__square_muzzle__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour and fluffy cheek-ruff tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO ears, eyes, nose, mouth, or whiskers. NO checkerboard, NO shadows.
```

##### 5B｜體型變體 4 款（8 張）

###### 5B-1 標準身形（`normal`｜美短／米克斯）
- [x] **5B-1-A `batch-05/body_torso__normal__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi domestic shorthair cat BODY TORSO fur base (balanced slim-cute pear-shaped torso, slightly leaner than Ref B's chubby torso, softly rounded closed neck top and bottom hip edges for 2D bone assembly), matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5B-1-B `batch-05/body_torso__normal__linework.png`**（上傳 `Ref A` ＋ `5B-1-A`）
```text
Using the uploaded grayscale cat body torso (body_torso__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and subtle chest fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO head, NO arms, NO legs, NO tail, NO shadows.
```

###### 5B-2 曼赤肯短腿身形（`short_legs`｜曼赤肯）
- [x] **5B-2-A `batch-05/body_torso__short_legs__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Munchkin cat BODY TORSO fur base—adorable slightly lower-slung, plump compact oval torso shaped for cute short-legged proportions (softly rounded closed neck top and low rounded hip base for 2D bone assembly), matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5B-2-B `batch-05/body_torso__short_legs__linework.png`**（上傳 `Ref A` ＋ `5B-2-A`）
```text
Using the uploaded grayscale Munchkin cat body torso (body_torso__short_legs__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and subtle soft belly/chest fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO head, NO arms, NO legs, NO tail, NO shadows.
```

###### 5B-3 大型蓬鬆布偶身形（`large_fluffy`｜布偶貓）
- [x] **5B-3-A `batch-05/body_torso__large_fluffy__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Ragdoll cat BODY TORSO fur base—plush, soft, extra-fluffy long-haired pear-shaped torso with gentle layered feathery fur wisps around the shoulders and hips (softly rounded closed neck top and hip base for 2D bone assembly), matching the hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5B-3-B `batch-05/body_torso__large_fluffy__linework.png`**（上傳 `Ref A` ＋ `5B-3-A`）
```text
Using the uploaded grayscale fluffy Ragdoll body torso (body_torso__large_fluffy__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and soft feathery fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO head, NO arms, NO legs, NO tail, NO shadows.
```

###### 5B-4 巨型蓬鬆緬因身形（`giant_fluffy`｜緬因貓）
- [x] **5B-4-A `batch-05/body_torso__giant_fluffy__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Maine Coon cat BODY TORSO fur base—broad, majestic, extra-fluffy lion-like long-haired torso with luxurious layered shaggy pastel fur wisps along the sides and chest (softly rounded closed neck top and hip base for 2D bone assembly), matching the hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5B-4-B `batch-05/body_torso__giant_fluffy__linework.png`**（上傳 `Ref A` ＋ `5B-4-A`）
```text
Using the uploaded grayscale Maine Coon body torso (body_torso__giant_fluffy__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and delicate shaggy fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO head, NO arms, NO legs, NO tail, NO shadows.
```

##### 5C｜曼赤肯短腿四肢（4 張）＋ Phase C 補完表情線稿（3 張）

###### 5C-1 短腿前手（`arm_pair__short_legs`）
- [x] **5C-1-A `batch-05/arm_pair__short_legs__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of adorable extra-short chubby Munchkin cat FRONT ARMS/PAWS (left front arm on left half, right front arm on right half, separated by >=200px empty white space; noticeably shorter and stubbier than standard cat legs with cute plump rounded paw tips and closed rounded shoulder tops for 2D bone rotation), matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body, NO pink paw pads. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```
- [x] **5C-1-B `batch-05/arm_pair__short_legs__linework.png`**（上傳 `Ref A` ＋ `5C-1-A`）
```text
Using the uploaded grayscale short Munchkin front arm pair (arm_pair__short_legs__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and tiny cute toe-divider lines (#3A281E) matching Ref A's fine stroke weight. Keep exact position, scale, and spacing; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

###### 5C-2 短腿後腿（`leg_pair__short_legs`）
- [x] **5C-2-A `batch-05/leg_pair__short_legs__fur_base.png`**（上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of adorable extra-short chubby Munchkin cat HIND LEGS/PAWS (left hind leg on left half, right hind leg on right half, separated by >=200px empty white space; compact stubby rounded thighs and tiny plump paws with closed rounded hip tops for 2D bone rotation), matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and Ref B. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```
- [x] **5C-2-B `batch-05/leg_pair__short_legs__linework.png`**（上傳 `Ref A` ＋ `5C-2-A`）
```text
Using the uploaded grayscale short Munchkin hind leg pair (leg_pair__short_legs__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and tiny cute toe-divider lines (#3A281E) matching Ref A's fine stroke weight. Keep exact position, scale, and spacing; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

###### 5C-3 Phase C 補完表情線稿 3 款（皆純白底 `#FFFFFF`、`#3A281E` 細線稿，無毛皮、無填色塊）
- [x] **5C-3-A `batch-05/eyelid_expr__sleepy_half__linework.png`**（打瞌睡半瞇眼皮線稿，上傳 `Ref A` ＋ `Ref B`）
```text
Generate a 1024x1024 square 2D game modular facial linework-only asset: ONE symmetrical pair of cute drowsy half-closed cat upper eyelid line strokes matching Ref B's exact horizontal eye spacing—gentle relaxed drooping straight-to-softly-curved upper eyelid lines in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's stroke weight. STRICTLY LINEWORK ONLY: COMPLETELY REMOVE eyeballs, sclera, pupils, fur, color blocks, head, nose, mouth, and shadows. 100% pure solid flat white background (#FFFFFF). NO checkerboard.
```
- [x] **5C-3-B `batch-05/mouth_expr__hiss_angry__linework.png`**（哈氣生氣嘴型，上傳 `Ref A`）
```text
Generate a 1024x1024 square 2D game modular facial expression asset centered in the canvas: ONE cute hand-drawn storybook cat hissing/angry open mouth expression—wide tiny open cat mouth with two adorable tiny white triangle fangs and a soft pastel muted-pink inner mouth (#E8A6A0), outlined in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A. NO nose, NO whiskers, NO fur, NO face, NO shadows. Centered on 100% pure solid flat white background (#FFFFFF). NO checkerboard.
```
- [x] **5C-3-C `mouth_expr__yawn__linework.png`**（打哈欠嘴型 v4，#262／#306 重畫；上傳 `Ref A` ＋既有 `mouth_expr__hiss_angry__linework.png` 鎖定畫風，**不上傳真實照片**；取代舊版「圓形橢圓嘴」提示詞，舊版實測形狀不像貓打哈欠）
```text
Generate a 1024x1024 square 2D game modular facial expression asset centered in the canvas with generous white margin: ONE cute, minimalist hand-drawn storybook cat sleepy mid-yawn mouth, seen straight from the front. STRICTLY MATCH THE EXACT SIMPLE CHIBI PICTURE-BOOK STYLE, CLEAN LINE WEIGHT, AND FLAT SOFT PASTEL COLORING of the uploaded reference images (mom_exotic_cream.jpg for warm dark-brown colored-pencil #3A281E stroke texture, and mouth_expr__hiss_angry__linework.png for the exact same simple cute mouth style, line thickness, and clean minimal shading). SHAPE (CUTE STYLIZED CAT YAWN): The top edge forms a gentle, soft inverted-V ("人"-shaped) split upper lip that meets softly at a small rounded peak at the top center and slopes smoothly downward into the left and right sides of the mouth—completely smooth and compact, with NO flared corners and NO upturned hooks. Below the upper lip, the mouth opens TALL and deep into a clean, rounded vertical U-shape (clearly taller than it is wide, about 1.35:1 height-to-width ratio). Clean closed outline all around; do NOT draw any separate chin line or floating arc below the mouth. SIMPLE MINIMALIST INTERIOR: Fill the mouth interior with ONE clean, flat-to-gently-soft muted warm rose-brown / plum-brown color (#7A4444)—NO dark throat hole, NO realistic anatomical walls, NO heavy cross-hatching, NO scary shadows. Resting in the lower center of the mouth, draw a long, slender, soft pastel pink tongue (#E8A6A0) gently curving forward and slightly upward at the rounded tip over the bottom edge. Add TWO tiny, cute, stubby white rounded-triangle upper fangs near the upper corners and TWO tiny, cute, stubby white rounded-triangle lower fangs near the lower corners flanking the tongue (same tiny adorable fang scale as mouth_expr__hiss_angry__linework.png). Outlined cleanly in warm dark-brown hand-drawn colored-pencil (#3A281E) with consistent soft stroke weight. STRICT EXCLUSIONS: NO nose, NO philtrum stalk, NO whiskers, NO fur, NO face, NO cheeks, NO eyes, NO floating chin arc or extra lines below the mouth, NO shadows. STRICT STYLE & SHAPE GUARDRAILS: NO flared joker-like lip corners, NO upturned side hooks, NO circular mouth, NO round oval, NO O-shape, NO keyhole shape, NO realistic mouth anatomy, NO throat cavity, NO uvula, NO realistic gums, NO long sharp scary fangs, NO rows of teeth, NO photorealistic shading or heavy hatching. Centered on 100% pure solid flat white background (#FFFFFF). NO checkerboard, NO text.
```

---

#### 第 6 批（已定稿歸檔）：新頭型／新體型之花色遮罩（`mask_*`）

> 第 6 批（`batch-06` 共 38 張花色遮罩）已於 `#211` 完成產製與 PO 驗收，完整清冊與 Prompt 見[第七章（#211）](#sec-211)。

---

Refs `#124`、`#125`、`#120`

### 8.1 驗收與後製補充紀錄（來源：Issue Comment #1）

##### 進度更新（2026-12-08｜Batch 05 驗收歸檔）

- **`batch-05` 完成驗收：** 21/21 張正式素材去背完成（已排除廢案 `head__standard_round__fur_base__v1_with_ears.png`），總覽圖 `art-assets/batches/batch-05/cutouts/preview-batch-05.png` 已獲 PO 驗收核可（2026-12-08）。
- **補齊 `batch-03` / `batch-04` 勾選狀態：** 確認 `3-2-B v2`（`batch-03/cutouts/ear_pair__tufted_large__linework.png`）與 `4-1-B v2`（`batch-04/cutouts/eye_socket__droopy_cute__linework.png`）皆已完成去背並產出總覽圖（`preview-batch-03.png`、`preview-batch-04.png`），同步於內文勾選完成。
- **特殊去背處理紀錄：** `mouth_expr__hiss_angry__linework.png` 與 `mouth_expr__yawn__linework.png` 採外圍 Flood-Fill 去白底，保留白色尖牙與 `#3A281E` 外框 2px 柔邊。
- **入庫整合 Issue 已立案：** Batch 01–05 已驗收之 49 張正式素材已整理開立入庫整合 Issue `#179`（https://github.com/blissjoy/shinuan/issues/179 ）。
- **後續進度：** 第 6 批（`batch-06`）38 張花色遮罩已完成定稿，見[第七章（#211）](#sec-211)。

---

<a id="sec-127"></a>

## 九、#127｜拾暖手機 App 畫面視覺基準與貓房場景 Prompt（`SHINUAN-UI-STYLE-01`）

- **來源 Issue：** [#127](https://github.com/blissjoy/shinuan/issues/127)（狀態：`CLOSED`）
- **說明：** 包含手機 App 畫面基準 3 組（`01` 選父母頁、`02` 一胎結果頁、`03` UI Kit）及留言追加 4 組（`4A` 貓家色鉛筆生動版 [PO 選定畫風]、`4B` 平塗 Q 版對照組、`05` 爸爸候選貓房、`06` 產房場景）。

### 9.1 視覺基準與首批 3 組 Prompt（來源：Issue 主文）

#### SHINUAN-UI-STYLE-01｜拾暖手機 App 畫面視覺基準：3 組即貼即用 Gemini Prompt（選父母頁＋一胎結果頁＋選配 UI Kit）

- **目的：** 產出「拾暖伴伴」手機 App 的**畫面視覺基準（Style Frame）**，讓 PO 先看見產品長相，並作為 #124 瀏覽器垂直切片的**視覺驗收依據**，避免 #124 交出「排版比較整齊的 sandbox」。
- **來源：** [#120 收斂聲明](https://github.com/blissjoy/shinuan/issues/120#issuecomment-7401203574) ；PO 2026-12-04 核准開立（F-1）。
- **製作工具：** Gemini 網頁版生圖（由 PO 操作）；Prompt 由 AI Manager 準備。
- **畫面比例：** 直式手機 9:19.5（基準視口 390×844 pt）。
- **目標存檔目錄：** `tasks/SHINUAN-UI-STYLE-01/raw/`
- **Dropbox 同步檔：** `tasks/SHINUAN-UI-STYLE-01/gemini-ui-style-prompts.md`
- **貓形錨點（`Ref C`）：** `docs/art-references/shinuan_cat_core_idle_f000.png`（實際 Rive 貓的體型與五官：大圓眼、`ω` 嘴、短截尾。**畫面中的貓以這個造型為準**）
- **筆觸錨點（`Ref A`）：** `docs/art-references/mom_exotic_cream.jpg`（色鉛筆、粉彩手繪筆觸與暖棕線稿。**只取筆觸，不取牠的生氣表情**）
- **配色錨點（`Ref D`）：** `docs/art-references/preview_01_cream.png`（奶油毛色、粉紅耳窩與鼻頭、琥珀虹膜的實際色調）

> **實戰注意事項：**
> 1. AI 生圖的中文字可能被畫成亂碼。只要**版面、配色、質感**正確即可採用，文字由 #124 以程式排版，不必為了修字反覆重畫。
> 2. 每組建議生 2～3 個版本，以 `_v1`、`_v2` 區分存檔；每組挑一張最喜歡的。
> 3. 若 Gemini 把畫面畫成電腦網頁，或加上手機外框、桌面、手等雜物，請補一句：`Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.`

---

##### 3 組 Prompt

- [x] **1. `01_adoption_select_parents_v1.png`｜選父母頁**（上傳 `Ref C` `docs/art-references/shinuan_cat_core_idle_f000.png` ＋ `Ref A` `docs/art-references/mom_exotic_cream.jpg` ＋ `Ref D` `docs/art-references/preview_01_cream.png`）
```text
Design a polished mobile app UI screen (tall vertical smartphone screenshot, 9:19.5, iOS/Android modern app quality) for a cozy virtual pet cat app called 「拾暖伴伴」. This is the "pick the parents" screen of the cat breeding & adoption room.

Visual style: warm hand-drawn picture-book feeling matching the uploaded references — soft colored-pencil / dry-pastel texture, warm cream paper background (#FBF4EA with very subtle paper grain), all text and line accents in warm dark brown (#3A281E), soft pastel accent pink (#E8A6A0), gentle butter-yellow and sage-green secondary accents. Large rounded corners (24px), soft diffused shadows, generous white space. Absolutely NOT a flat orange engineering dashboard, NO tables, NO code, NO decimals, NO English technical words.

The cats in the screen must look exactly like the uploaded Ref C cat (round chubby Exotic Shorthair body, big round eyes, small "ω" mouth, short bobtail) rendered with Ref A's colored-pencil pastel texture.

Layout from top to bottom:
1. Top bar: a small back arrow on the left, centered title 「拾暖育種室」, and on the right a small rounded pill badge 「今日免費 1/3 胎」 with a tiny paw icon.
2. Two parent cards side by side, each a tall rounded card on a cream background:
   - Left card labeled 「♂ 爸爸」: a cute sitting cream-tabby Exotic Shorthair cat (soft cream fur with faint orange tabby stripes), name 「奶油加菲」 under it, and 2 tiny soft hint chips 「隱性重點色」 「稀釋奶油色」.
   - Right card labeled 「♀ 媽媽」: a cute sitting tortoiseshell Exotic Shorthair cat (mottled warm orange and dark chocolate-brown patches), name 「玳瑁加菲」, and hint chips 「隱性巧克力」 「隱性長毛」.
   - The selected state is shown with a soft pink glowing outline and a small check mark.
3. Below the cards, a gentle heading 「寶寶可能會長這樣」 and ONE rounded three-segment horizontal probability bar with soft pastel segments and short labels under it: 「像爸爸色 0%」 「像媽媽色 26%」 「驚喜新色 74%」. Keep it friendly and simple, like a children's picture book.
4. A row of small round "other parents" avatars below, greyed-out with a tiny lock and the text 「美術製作中」 (to show more parents are coming).
5. Bottom: one big rounded primary button in warm pastel coral-pink with brown text 「誕生這一胎 🐾」, and a small secondary text link 「怎麼挑爸媽？」.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

- [x] **2. `02_adoption_litter_result_v1.png`｜一胎結果頁**（上傳 `Ref C` `docs/art-references/shinuan_cat_core_idle_f000.png` ＋ `Ref A` `docs/art-references/mom_exotic_cream.jpg` ＋ `Ref D` `docs/art-references/preview_01_cream.png`；若在同一個 Gemini 對話中接續第 1 組，可另外上傳第 1 組選定的圖，以維持風格一致）
```text
Design a polished mobile app UI screen (tall vertical smartphone screenshot, 9:19.5, modern app quality) for the same cozy virtual pet cat app 「拾暖伴伴」, in EXACTLY the same visual style as the previous screen: warm cream paper background (#FBF4EA), warm dark-brown text (#3A281E), pastel pink accent (#E8A6A0), soft colored-pencil / dry-pastel picture-book texture, 24px rounded cards, soft shadows, no engineering look, no decimals, no technical English.

All kittens must use the uploaded Ref C cat shape (round chubby Exotic Shorthair kitten, big round eyes, "ω" mouth, short bobtail), drawn smaller and cuter as babies, with Ref A colored-pencil pastel texture.

Layout from top to bottom:
1. Top bar: back arrow, title 「這一胎的小寶貝」, small pill badge 「今日免費 1/3 胎」.
2. A warm celebratory line with tiny sparkles: 「誕生了 4 隻小貓！」
3. A 2×2 grid of rounded kitten cards. Each card shows one sitting kitten illustration, a small sex tag, and a short friendly trait line:
   - Card 1: cream kitten with faint orange tabby stripes, tag 「♂ 男寶」, line 「奶油虎斑・短毛」.
   - Card 2: tortoiseshell kitten (orange and chocolate-brown patches), tag 「♀ 女寶」, line 「玳瑁・短毛」, plus a tiny sparkle chip 「✨ 有神秘小習慣」.
   - Card 3: solid soft cream kitten, tag 「♀ 女寶」, line 「奶油・短毛」.
   - Card 4: dreamy rare kitten with a soft starry speckle pattern, tag 「♂ 男寶」, line 「星空・罕見」, with a small gold 「罕見」 ribbon.
   - Card 2 is currently selected: soft pink glowing outline and a check mark in the corner.
4. A small soft info strip: 「點小貓看看牠的遺傳小知識」 with a tiny book icon.
5. Bottom: big rounded primary button 「領養這隻 💕」 in pastel coral-pink with brown text, and below it a smaller outlined secondary button 「放棄這胎，再生一胎」.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

- [x] **3.（選配）`03_ui_kit_v1.png`｜精簡 UI Kit 一覽**（上傳 `Ref A` `docs/art-references/mom_exotic_cream.jpg` ＋ `Ref D` `docs/art-references/preview_01_cream.png` ＋ 第 1、2 組選定的設計稿，例如 `tasks/SHINUAN-UI-STYLE-01/raw/01_adoption_select_parents_v1.png`）
```text
Create a clean UI style-guide sheet (landscape 16:9) for the cozy virtual pet cat app 「拾暖伴伴」, in exactly the same visual language as the previous two screens: warm cream paper background (#FBF4EA), warm dark-brown text and lines (#3A281E), pastel pink (#E8A6A0), butter yellow, sage green, soft colored-pencil / pastel picture-book texture, 24px rounded corners, soft shadows.

Arrange neatly in labeled sections:
1. Color palette swatches (5–7 colors) as rounded chips.
2. Buttons: primary (pastel coral-pink), secondary (outlined brown), disabled (faded), each in normal and pressed states.
3. Cards: a parent card, a kitten card (selected and unselected).
4. Small elements: pill badge 「今日免費 1/3 胎」, trait chip, rare ribbon 「罕見」, sparkle chip 「✨ 有神秘小習慣」, locked avatar 「美術製作中」.
5. A three-segment soft probability bar.
6. Four status bars with tiny hand-drawn icons: fish 🐟 (fullness), water drop 💧 (water), heart ❤️ (mood), green heart 💚 (health).
7. Title, body and caption text samples in Traditional Chinese with a rounded friendly font.

No engineering terms, no code, no tables of numbers.
```

---

##### PO 選圖紀錄

挑完後，在 `tasks/SHINUAN-UI-STYLE-01/raw/PO-PICK.md` 寫下：
1. 選哪一張（第 1 組、第 2 組各選一張；第 3 組有做才選）。
2. 「這像不像一個我會想打開的手機 App？」：像／不像，原因一句話。
3. 想調整的地方，例如顏色太淡、按鈕太大、貓太小。

##### 分工

| 角色 | 工作 |
| --- | --- |
| AI Manager | 準備本 Prompt（已完成）；設計稿選定後，整理 UI 基準規格（色票、字級、圓角、間距、元件清單），寫入 `tasks/SHINUAN-UI-STYLE-01/ui-style-tokens.md` |
| PO | 以 Gemini 網頁版產生設計稿、挑選，並寫下簡短喜好 |

##### 限制

- 本單**不修改主 Repo**，不涉及 Git 寫入。設計稿是否納入主 Repo（以及放在哪個目錄），待 PO 另行決定。

##### 完成條件

- [x] PO 選定「選父母頁」與「一胎結果頁」各 1 張設計稿，並寫下「像不像我會想打開的手機 App」的判斷。
- [x] AI Manager 完成 `ui-style-tokens.md`，經 PO 確認。
- [x] #124 驗收條件引用本單核准的設計稿與 `ui-style-tokens.md`。

##### 關聯

- 下游：#124（瀏覽器垂直切片，以本單作為視覺驗收依據）
- 與 #121（Rive Web Spike）、#123（共用流程層）可並行

### 9.2 追加第 4 組：貓家畫風 A/B 比較（`4A`／`4B`，來源：Issue Comment #2）

##### 追加第 4 組：貓家場景 A／B 兩種畫風比較（PO 2026-12-04 要求補充）

**原因：** PO 看完前 3 張，覺得畫風不錯但「呆板」：貓都是正面的證件照姿勢，沒有場景，也沒在做事。第 4 組用同一個「貓家」場景、兩種畫風各畫一張，讓 PO 直接比較。

> **本組只測「感覺」，不是功能規格。** 畫面裡的家具、按鈕和文字都是示意，不代表功能已定案；放養、自主進食等行為仍在 #126 停車場，不在本組範圍。
> 可以借鏡市面療癒經營遊戲「場景化、角色在做事、表情誇張」的手法，但**不得仿照任何特定既有遊戲的角色、配色或構圖**。提示詞裡也不寫任何遊戲名稱。

- **A 與 B 請分開在兩個新的 Gemini 對話中產生**，避免 B 沿用 A 的色鉛筆筆觸。
- 每張建議生 2 版（`_v1`、`_v2`）。這次的重點是「A 和 B 比，喜歡哪個方向」。

---

###### 4A. `04a_cat_home_pencil_v1.png`｜貓家・色鉛筆手繪（延續目前畫風，但要生動）

**上傳：** `Ref C` `docs/art-references/shinuan_cat_core_idle_f000.png` ＋ `Ref A` `docs/art-references/mom_exotic_cream.jpg` ＋ `Ref D` `docs/art-references/preview_01_cream.png` ＋ `tasks/SHINUAN-UI-STYLE-01/raw/01_adoption_select_parents_v1.png`

```text
Design a polished mobile game screen (tall vertical smartphone screenshot, 9:19.5) for the cozy virtual pet cat app 「拾暖伴伴」. This is the "cat's home" main screen, where the player's single cat lives.

Visual style: keep the same warm hand-drawn picture-book look as the uploaded UI screen — soft colored-pencil / dry-pastel texture, warm cream and honey tones, warm dark-brown line work (#3A281E), pastel pink accent (#E8A6A0), butter yellow and sage green. BUT make it feel ALIVE and full of story, not static: a cozy room scene with depth, warm afternoon sunlight through a window, little motion cues (tiny motion lines, floating dust sparkles, a "zzz" or "♪" doodle).

The cat must use the uploaded Ref C body shape (round chubby Exotic Shorthair, big round eyes, small "ω" mouth, short stubby bobtail), cream fur colors from Ref D, colored-pencil texture from Ref A. The cat is NOT sitting front-facing — it is caught mid-action: lying on its back batting a ball of yarn with its paws, with a playful happy expression.

Scene (the room fills most of the screen, viewed from a slightly elevated front angle like a dollhouse room):
- A window with soft curtains and a potted plant, light falling on the floor.
- A round fluffy cat bed in one corner, a ceramic food bowl and a water bowl, a cat scratching post, a small low shelf with a toy mouse.
- Warm wooden floor with a soft round rug.

Light UI floating over the scene (keep it minimal so the room is the star):
- Top: small rounded panel with four tiny status bars and hand-drawn icons: fish (fullness), water drop (water), heart (mood), green heart (health).
- Bottom: a row of 4 round pastel action buttons with icons and short labels 「餵食」 「加水」 「陪玩」 「清貓砂」.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

---

###### 4B. `04b_cat_home_flat_v1.png`｜貓家・平塗粗線條 Q 版（新方向）

**上傳：** `Ref C` `docs/art-references/shinuan_cat_core_idle_f000.png` ＋ `Ref D` `docs/art-references/preview_01_cream.png`（**不要**上傳 `Ref A` 與前 3 張設計稿，以免被色鉛筆筆觸帶走）

```text
Design a polished mobile game screen (tall vertical smartphone screenshot, 9:19.5) for a cozy virtual pet cat app called 「拾暖伴伴」. This is the "cat's home" main screen, where the player's single cat lives.

Visual style: clean FLAT 2D cartoon game art — solid flat color fills with only one simple soft shade tone, bold smooth rounded dark-brown outlines (#3A281E), chibi proportions, very bright and cheerful warm palette (cream, honey orange, pastel pink #E8A6A0, butter yellow, sage green, soft sky blue). NO colored-pencil texture, NO paper grain, NO painterly brush strokes. It should look like a lively, polished casual mobile game that animates well as vector art. The scene must feel ALIVE: exaggerated expressive poses, small motion lines, sparkles, a "♪" doodle.

The cat must use the uploaded Ref C body shape (round chubby Exotic Shorthair, big round eyes, small "ω" mouth, short stubby bobtail) and the cream fur colors from Ref D, redrawn in this flat chibi style. The cat is NOT sitting front-facing — it is caught mid-action: lying on its back batting a ball of yarn with its paws, with a playful happy expression.

Scene (the room fills most of the screen, viewed from a slightly elevated front angle like a dollhouse room):
- A window with soft curtains and a potted plant, sunlight shapes on the floor.
- A round fluffy cat bed in one corner, a ceramic food bowl and a water bowl, a cat scratching post, a small low shelf with a toy mouse.
- Warm wooden floor with a soft round rug.

Light UI floating over the scene (keep it minimal so the room is the star), rounded chunky game-style UI matching the flat art:
- Top: small rounded panel with four short status bars and icons: fish (fullness), water drop (water), heart (mood), green heart (health).
- Bottom: a row of 4 round action buttons with icons and short labels 「餵食」 「加水」 「陪玩」 「清貓砂」.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

---

###### 第 4 組看完後要回答的 2 件事（同樣寫在 `tasks/SHINUAN-UI-STYLE-01/raw/PO-PICK.md`，或直接回覆 AI Manager 代寫）

1. **A 還是 B？** 或者「都不要」，說一句原因。
2. 選定的方向要不要回頭套用到第 1、2 組（選父母、一胎結果頁）。若要，AI Manager 會重寫第 1、2 組的提示詞。

> 技術備註（AI Manager）：Rive 是向量動畫，B 的平塗風格做動態比較容易；A 的色鉛筆紋理動起來容易糊掉，需要另外處理。這只是供 PO 參考的取捨，最後由 PO 決定。

<a id="sec-127-53"></a>

### 9.3 追加第 6 組：產房場景（`06_litter_room_v1`，來源：Issue Comment #3）

##### 追加第 6 組：產房（爸媽和小貓在房間裡玩，從場景中挑小貓）（PO 2026-12-04 同意補充）

**存檔目錄：** `tasks/SHINUAN-UI-STYLE-01/raw/`
**檔名：** `06_litter_room_v1.png`（第二版存成 `06_litter_room_v2.png`）

**背景：** PO 選定第 4 組的 A 方向（色鉛筆手繪、有場景、貓在做事），並決定挑小貓的畫面改成「爸媽和小貓一起在產房裡玩」。本組的產房預定取代第 2 組的卡片版結果頁，作為畫風目標。

> **本組只定畫風目標，不是功能規格。** 第一版（#124）先做哪種版本，見 AI Manager 給 PO 的建議：先做卡片版，場景版待第一版驗收後再上。
> 依 PRD §8.A.5，一胎是 **3～5 隻**。本組故意畫最多的 **5 隻**，確認場景放得下。
> 「05 爸爸候選貓房」暫不出圖：PO 提出的「貓房挑父母」與 PRD §8.A.5、§10「皮克敏式選色球換色選父母」的設計不同，待 PO 裁決後再補。

**上傳：** `Ref C` `docs/art-references/shinuan_cat_core_idle_f000.png` ＋ `Ref A` `docs/art-references/mom_exotic_cream.jpg` ＋ `Ref D` `docs/art-references/preview_01_cream.png` ＋ `docs/art-references/4A.png`（PO 選定的畫風）

```text
Design a polished mobile game screen (tall vertical smartphone screenshot, 9:19.5) for the cozy virtual pet cat app 「拾暖伴伴」. This is the "litter room" (nursery room) screen: a new litter of kittens has just been born, and the player picks ONE kitten to adopt directly from the living scene.

Visual style: EXACTLY the same as the uploaded cat-home screen (4A) — soft colored-pencil / dry-pastel picture-book texture, warm afternoon sunlight, cream and honey tones, warm dark-brown line work (#3A281E), pastel pink accent (#E8A6A0), butter yellow and sage green, floating dust sparkles, tiny motion lines. The room feels alive and full of family warmth, NOT a static grid of cards.

All cats use the uploaded Ref C body shape (round chubby Exotic Shorthair, big round eyes, small "ω" mouth, short stubby bobtail) with Ref A colored-pencil texture. Kittens are clearly BABIES: much smaller than the parents, bigger heads, shorter legs.

Scene (a cozy nursery room viewed from a slightly elevated front angle like a dollhouse room, with a big soft round nest bed, a low cat tree, scattered toys, warm wooden floor):
- Dad: a cream Exotic Shorthair with faint orange tabby stripes, lying relaxed on the low cat tree, one kitten climbing onto his back.
- Mom: a tortoiseshell Exotic Shorthair (mottled warm orange and dark chocolate-brown patches) in the nest bed, gently grooming a kitten.
- FIVE kittens, each doing something different:
  1. cream tabby kitten climbing on dad's back;
  2. tortoiseshell kitten chasing a ball of yarn (THIS ONE IS SELECTED);
  3. solid cream kitten being groomed by mom;
  4. dreamy rare kitten with a soft starry speckle pattern, sleeping curled up with a tiny "zzz";
  5. small cream-and-white kitten batting a feather toy.
- The SELECTED kitten (2) has stopped and looks at the viewer, with a soft pink glowing ring on the floor under it and a tiny heart above its head.

Light UI over the scene (keep the room as the star):
- Top bar: back arrow, title 「這一胎的小寶貝」, small pill badge 「今日免費 1/3 胎」.
- Just under the top bar, a small happy line: 「誕生了 5 隻小貓！」 with tiny sparkles.
- Bottom: a rounded cream info sheet sliding up from the bottom edge, showing the selected kitten: tag 「♀ 女寶」, line 「玳瑁・短毛」, a small chip 「✨ 有神秘小習慣」, a big rounded pastel coral-pink button 「領養這隻 💕」, and a small outlined text button 「放棄這胎，再生一胎」.
- Just above the info sheet: a row of 5 small round kitten face avatars (one per kitten), the selected one with a pink ring, so kittens can also be picked from this row.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

**看完後要回答的：** 這個方向對不對；要調整的地方（例如太擠、小貓太小、資訊卡太大）。

<a id="sec-127-54"></a>

### 9.4 追加第 5 組：爸爸候選貓房（`05_father_room_v1`，來源：Issue Comment #4）

##### 追加第 5 組：爸爸候選貓房（從場景中挑父母）（PO 2026-12-04 核准 U-2）

**存檔目錄：** `tasks/SHINUAN-UI-STYLE-01/raw/`
**檔名：** `05_father_room_v1.png`（第二版存成 `05_father_room_v2.png`）

**背景：** PO 決定不做 PRD §8.A.5、§10 的「皮克敏式選色球」，改以「候選貓房」為目標（決策 U-2，PRD 於下次改版時更新，見 `tasks/SHINUAN-STRATEGY-01/po-decisions.md`）。

**流程：** 選品種 → 進入該品種的「爸爸候選貓房」挑爸爸 → 「媽媽候選貓房」挑媽媽 → 確認配對卡片（第 1 組）→ 產房挑小貓（第 6 組）。
一間房放不下時分成多間房，左右切換，不擠在同一間。媽媽房的畫法相同，不另外出圖。

> **本組只定畫風目標，不是功能規格。** 第一版（#124）先做卡片版（決策 U-6）。
> 目前父母清單裡，加菲公貓實際只有 1 隻（奶油加菲）。本圖**假設清單日後擴充**，畫 5 隻公貓，用來確認房間的擁擠程度與挑選方式。
> 公貓不會是三花或玳瑁（X 染色體遺傳），圖中刻意避開這兩種花色。

**上傳：** `Ref C` `docs/art-references/shinuan_cat_core_idle_f000.png` ＋ `Ref A` `docs/art-references/mom_exotic_cream.jpg` ＋ `Ref D` `docs/art-references/preview_01_cream.png` ＋ `docs/art-references/4A.png`（PO 選定的畫風）

```text
Design a polished mobile game screen (tall vertical smartphone screenshot, 9:19.5) for the cozy virtual pet cat app 「拾暖伴伴」. This is the "father candidates room" screen: the player has picked a breed and now visits a cozy room where all the candidate FATHER cats of that breed live and play, and picks one to be the dad.

Visual style: EXACTLY the same as the uploaded cat-home screen (4A) — soft colored-pencil / dry-pastel picture-book texture, warm afternoon sunlight, cream and honey tones, warm dark-brown line work (#3A281E), pastel pink accent (#E8A6A0), butter yellow and sage green, floating dust sparkles, tiny motion lines. The room feels alive, NOT a static grid of cards.

All cats use the uploaded Ref C body shape (round chubby adult Exotic Shorthair, big round eyes, small "ω" mouth, short stubby bobtail) with Ref A colored-pencil texture.

Scene (a cozy room viewed from a slightly elevated front angle like a dollhouse room, with a tall cat tree, a window seat with cushions, a sunny rug, a cardboard box, scattered toys, warm wooden floor):
FIVE adult male cats, each a different coat color and each doing something different:
  1. cream cat with faint orange tabby stripes, stretching on the sunny rug (THIS ONE IS SELECTED);
  2. solid blue-grey cat napping on the window seat with a tiny "zzz";
  3. black-and-white tuxedo cat peeking out of a cardboard box;
  4. bright orange tabby cat batting a dangling toy on the cat tree;
  5. silver-shaded cat sitting tall on the top of the cat tree, looking proud.
The SELECTED cat (1) has stopped and looks at the viewer, with a soft pink glowing ring on the floor under it and a tiny heart above its head.

Light UI over the scene (keep the room as the star):
- Top bar: back arrow, centered title 「爸爸候選房」 with a small sub-label 「異國短毛（加菲）」, and on the right a small pill 「房間 1/2」.
- Small soft round arrow buttons on the left and right screen edges (to switch to the previous / next room).
- Bottom: a rounded cream info sheet sliding up from the bottom edge, showing the selected cat: tag 「♂ 爸爸候選」, name 「奶油加菲」, two soft hint chips 「隱性重點色」 「稀釋奶油色」, and a big rounded pastel coral-pink button 「選牠當爸爸 🐾」.
- Just above the info sheet: a row of 5 small round cat face avatars (one per cat in this room), the selected one with a pink ring, so cats can also be picked from this row.

Show ONLY the phone screen content, full-bleed, no device frame, no desk, no hands.
```

**看完後要回答的：** 這個方向對不對；要調整的地方（例如太擠、5 隻太多或太少、資訊卡太大）。

---

<a id="sec-87"></a>

## 十、#87｜`SHINUAN-B1-01` 測試貓補圖清單 20 組 Prompt

- **來源 Issue：** [#87](https://github.com/blissjoy/shinuan/issues/87)（狀態：`CLOSED`）
- **說明：** 測試貓（`exotic_flat_face`）補齊項目，含實戰 3 鐵律與 18 組完整即貼即用 Prompt（`#1`、`#2` 標記已完成故未貼 Prompt；`#3`～`#8` 為選項 A 必備、`#9`～`#16` 為選配、`#17`～`#20` 為單件眼皮 `1.0x` 重繪）。

### SHINUAN-B1-01 補圖子任務｜20 組即貼即用 Prompt 清單（選項 A 必備 8 組 ＋ 選配 8 組 ＋ 單件 1.0x 眼皮 4 組）

- **關聯主單：** `#86`（`SHINUAN-B1-01`｜測試貓 `exotic_flat_face` 2D 粉彩透明資產包與後製腳本）｜規格勘誤：`#89` / PR `#90`
- **規格依據：** `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`（§1、§2、§5.2～§5.5、§6）
- **統一輸出尺寸：** `1024 × 1024`（1:1 正方形 `.jpg` 或 `.png`；若模型輸出 `2048×2048` 正方形，階段 2 管線會自動以面積平均降採樣至 `1024×1024`）
- **目標存檔目錄：** `art-assets/phase-b-exotic-flat-face/raw/`
- **固定風格錨點（`Ref A`）：** `docs/art-references/mom_exotic_cream.jpg`
- **固定比例／灰階錨點（`Ref B`）：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **Dropbox 同步檔：** `tasks/SHINUAN-B1-01/ART-PROMPTS-16-MISSING.md`

> **關鍵實戰 3 鐵律（2026-12-02 經驗校正）：**
> 1. **像素鎖定類圖（線稿／遮罩／單件眼皮）優先使用 Gemini（網頁版或內建生圖），嚴禁使用 Python／OpenCV 邊緣偵測濾鏡或向量多邊形平塗假描線。**
> 2. **背景色三分法（嚴禁寫 `transparent background`／假棋盤格）：** 線稿與毛底用純白 `#FFFFFF`、瞳孔高光用純綠幕 `#00FF00`、花色遮罩用純黑 `#000000` ＋ 純白柔邊毛觸 `#FFFFFF`。
> 3. **每張進 `raw/` 前必做疊圖／規格驗證：** 存檔保留實際格式 `.jpg` 或 `.png`（勿產生 `.png.jpg` 雙副檔名；管線會以 Magic Bytes 自動判定格式）。

---

#### 第一批：選項 A 必備 8 組

- [x] **1. `ear_pair__small_round__linework.jpg`** — ✅ **已完成並通過 100.00% 像素疊圖驗證**（Gemini `1024×1024`，已替換進 `raw/`；原 ChatGPT 邊緣濾鏡版已退件移除）

- [x] **2. `eye_iris__standard__pupil_highlight.png`** — ✅ **已完成並通過目視驗證**（Gemini 網頁版 `2048×2048`，已存於 `raw/`；階段 2 管線自動辨識檔頭並降採樣至 `1024×1024`）

- [x] **3. `eyelid_expr__neutral__linework.jpg`**（上傳 `Ref A` ＋ `raw/eye_socket__big_round__linework.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded cat eye sockets (eye_socket__big_round__linework.jpg) as an exact horizontal spacing, width, and upper-curve reference, generate a 1024x1024 square 2D hand-drawn facial linework-only overlay.
Draw ONLY a symmetrical pair of gentle neutral upper eyelid contour lines (softly framing/thickening the upper lash curve of both round eye sockets) in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching Ref A.
Do NOT draw sclera, eye white, iris, pupil, lower eye outline, eyebrows, cat fur, or solid color blocks. Do NOT use any edge-detection filter.
Background MUST be 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

- [x] **4. `nose__standard__linework.jpg`**（上傳 `Ref A` ＋ `raw/nose__standard__base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded grayscale cat nose (nose__standard__base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Draw ONLY the delicate warm dark-brown hand-drawn colored-pencil nose outline (#3A281E) matching Ref A, two tiny nostril curves, and a short vertical philtrum line extending slightly downward.
Keep exact position and size without moving or resizing. Interior and background MUST be 100% pure solid flat white (#FFFFFF). NO mouth, NO fur, NO gray shading, NO color fill, NO edge-detection filter, NO checkerboard.
```

- [x] **5. `body_torso__chubby__linework.jpg`**（上傳 `Ref A` ＋ `raw/body_torso__chubby__fur_base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded grayscale chubby sitting cat torso (body_torso__chubby__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour (#3A281E) matching Ref A and delicate inner chest fur tuft strokes (leave the top neck dome edge softly open for head overlap).
Keep exact position and scale without moving or resizing. Interior and background MUST be 100% pure solid flat white (#FFFFFF). NO gray fill, NO head, NO arms, NO legs, NO tail, NO shadows, NO edge-detection filter, NO checkerboard.
```

- [x] **6. `arm_pair__standard__linework.jpg`**（上傳 `Ref A` ＋ `raw/arm_pair__standard__fur_base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded symmetrical pair of grayscale cat front arms (arm_pair__standard__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour (#3A281E) matching Ref A and two cute tiny paw toe-divider lines on each front paw (leave the top shoulder dome edge softly open).
Keep exact position, scale, and horizontal spacing without moving or resizing. Interior and background MUST be 100% pure solid flat white (#FFFFFF). NO gray fill, NO torso, NO shadows, NO edge-detection filter, NO checkerboard.
```

- [x] **7. `leg_pair__standard__linework.jpg`**（上傳 `Ref A` ＋ `raw/leg_pair__standard__fur_base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded symmetrical pair of grayscale sitting cat hind legs (leg_pair__standard__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour (#3A281E) matching Ref A and cute tiny hind-paw toe lines.
Keep exact position, scale, and horizontal spacing without moving or resizing. Interior and background MUST be 100% pure solid flat white (#FFFFFF). NO gray fill, NO torso, NO arms, NO shadows, NO edge-detection filter, NO checkerboard.
```

- [x] **8. `tail__short_bobtail__linework.jpg`**（上傳 `Ref A` ＋ `raw/tail__short_bobtail__fur_base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded grayscale short fluffy bobtail (tail__short_bobtail__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour (#3A281E) matching Ref A and delicate fluffy fur tuft strokes at the tail tip (leave the left tail root softly open).
Keep exact position and scale without moving or resizing. Interior and background MUST be 100% pure solid flat white (#FFFFFF). NO gray fill, NO body, NO shadows, NO edge-detection filter, NO checkerboard.
```

---

#### 第二批：選配 8 組（#12 須在 #11 完成後上傳；#16 須在 #15 完成後上傳）

- [x] **9. `body_torso__chubby__mask_tabby_mackerel.jpg`**（上傳 `raw/body_torso__chubby__fur_base.jpg`｜⬛ 純黑底 `#000000`）
```text
Using the uploaded grayscale sitting cat torso (body_torso__chubby__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D fur pattern alpha mask.
Background MUST be 100% PURE SOLID BLACK (#000000).
Strictly INSIDE the torso silhouette ONLY, paint soft hand-drawn dry-pastel mackerel tabby stripes along the upper back, shoulders, and outer sides in PURE WHITE (#FFFFFF) with delicate feathery fur-hair edges (NO hard geometric lines, NO color, NO gray torso fill, NO outline).
```

- [x] **10. `body_torso__chubby__mask_bicolor_tuxedo.jpg`**（上傳 `raw/body_torso__chubby__fur_base.jpg`｜⬛ 純黑底 `#000000`）
```text
Using the uploaded grayscale sitting cat torso (body_torso__chubby__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D fur pattern alpha mask.
Background MUST be 100% PURE SOLID BLACK (#000000).
Strictly INSIDE the torso silhouette ONLY, paint a soft fluffy tuxedo white chest bib and belly patch centered on the front chest in PURE WHITE (#FFFFFF) with organic feathery pastel fur-stroke edges fading smoothly into black (NO hard triangle or geometric edge, NO color, NO outline).
```

- [x] **11. `body_torso__chubby__mask_calico_patch_a.jpg`**（上傳 `raw/body_torso__chubby__fur_base.jpg`｜⬛ 純黑底 `#000000`）
```text
Using the uploaded grayscale sitting cat torso (body_torso__chubby__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D calico patch mask (Patch A).
Background MUST be 100% PURE SOLID BLACK (#000000).
Strictly INSIDE the torso silhouette ONLY, paint asymmetrical organic cloud-shaped fur patches covering about 35% of the torso area (primarily upper-left shoulder and lower-right hip) in PURE WHITE (#FFFFFF) with soft feathery pastel fur-hair edges. Leave the remaining 65% pure solid black (#000000). NO hard edges, NO color, NO outline.
```

- [x] **12. `body_torso__chubby__mask_calico_patch_b.jpg`**（上傳 `raw/body_torso__chubby__fur_base.jpg` ＋ 剛完成之 #11 `body_torso__chubby__mask_calico_patch_a.jpg`｜⬛ 純黑底 `#000000`）
```text
Using BOTH the uploaded grayscale cat torso (body_torso__chubby__fur_base.jpg) and Patch A mask (body_torso__chubby__mask_calico_patch_a.jpg) as exact pixel-locked guides, generate a 1024x1024 square 2D complementary calico patch mask (Patch B).
Background MUST be 100% PURE SOLID BLACK (#000000).
Paint asymmetrical organic cloud-shaped fur patches covering about 35% of the torso area (primarily upper-right shoulder and lower-left hip) in PURE WHITE (#FFFFFF) with soft feathery pastel fur-hair edges, STRICTLY ONLY in areas that are pure black in Patch A (ZERO overlap with Patch A white regions). NO hard edges, NO color, NO outline.
```

- [x] **13. `body_torso__chubby__mask_starry_rare.jpg`**（上傳 `raw/body_torso__chubby__fur_base.jpg`｜⬛ 純黑底 `#000000`）
```text
Using the uploaded grayscale sitting cat torso (body_torso__chubby__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D rare starry shimmer mask.
Background MUST be 100% PURE SOLID BLACK (#000000).
Strictly INSIDE the torso silhouette ONLY, scatter delicate soft pastel stardust speckles and 4 to 5 tiny storybook four-point twinkle stars across the chest and shoulders in PURE WHITE (#FFFFFF) with soft glowing feathered edges. NO hard borders, NO color, NO outline.
```

- [x] **14. `paw_pad__standard__mottle_mask.jpg`**（上傳 `raw/paw_pad__standard__base.jpg`｜⬛ 純黑底 `#000000`）
```text
Using the uploaded grayscale cat paw pads (paw_pad__standard__base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D mottled paw-pad pattern mask.
Background MUST be 100% PURE SOLID BLACK (#000000).
Strictly INSIDE the central palm pad and 4 toe beans ONLY, paint organic soft-edged asymmetrical mottled spots covering about 40% of the pad area in PURE WHITE (#FFFFFF) with gentle dry-pastel feathered edges. NO hard geometric shapes, NO color, NO outline.
```

- [x] **15. `chest_ruff__fluffy__fur_base.jpg`**（上傳 `Ref A` ＋ `Ref B` ＋ `raw/body_torso__chubby__fur_base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded grayscale sitting cat torso (body_torso__chubby__fur_base.jpg) for exact neck-and-chest scale and placement, generate a 1024x1024 square 2D modular character part: ONLY an isolated fluffy long-haired cat CHEST RUFF (soft cloud-like mane/collar fur tuft sitting at the upper front chest below the neck), strictly matching the soft hand-drawn colored-pencil and dry-pastel picture book fur texture of Ref A and Ref B.
STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL ACHROMATIC GRAYSCALE ONLY (0% saturation), brightness strictly between #969696 and #EFEFEF. NO dark outer outline border (only soft fluffy fur-hair silhouette edge). COMPLETELY REMOVE head, torso, arms, legs, and tail. Centered at the upper chest position on 100% pure solid flat white background (#FFFFFF). NO shadows, NO checkerboard.
```

- [x] **16. `chest_ruff__fluffy__linework.jpg`**（上傳 `Ref A` ＋ 剛完成之 #15 `chest_ruff__fluffy__fur_base.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded grayscale fluffy cat chest ruff (chest_ruff__fluffy__fur_base.jpg) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Trace ONLY the delicate warm dark-brown hand-drawn colored-pencil outer fluffy fur contour (#3A281E) matching Ref A and a few soft wispy lower-tuft strokes (leave the top edge softly open for neck/chin overlap).
Keep exact position and scale without moving or resizing. Interior and background MUST be 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO edge-detection filter, NO checkerboard.
```

---

#### 第三批：單件眼皮 `1.0x` 重繪 4 組（PO 2026-12-02 核准選項 `(c)`，取代舊 4-pack）

> 全部以 `raw/eye_socket__big_round__linework.jpg` 作為 **1:1 像素鎖定底圖**（左眼中心 `x=250, y=505`、右眼中心 `x=774, y=505`、單眼寬 `~376px`），**嚴禁縮小、嚴禁畫下眼眶圓弧**。

- [x] **17. `eyelid_expr__happy_squint__linework.jpg`**（上傳 `Ref A` ＋ `raw/eye_socket__big_round__linework.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded cat eye sockets (eye_socket__big_round__linework.jpg) as an EXACT 1:1 position, horizontal spacing, and width guide (left eye centered around x=250 y=505, right eye centered around x=774 y=505, each eye ~376px wide), generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Draw ONLY a symmetrical pair of happy smiling closed cat eye arches (warm joyful "^ ^" upward curved upper eyelid strokes matching the exact width and center of each eye socket) in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching Ref A.
Do NOT resize smaller than the eye sockets. NO sclera, NO eye white, NO iris, NO lower eye outline, NO fur, NO shadows, NO edge-detection filter, NO checkerboard. Background MUST be 100% pure solid flat white (#FFFFFF).
```

- [x] **18. `eyelid_expr__sleep_closed__linework.jpg`**（上傳 `Ref A` ＋ `raw/eye_socket__big_round__linework.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded cat eye sockets (eye_socket__big_round__linework.jpg) as an EXACT 1:1 position, horizontal spacing, and width guide (left eye centered around x=250 y=505, right eye centered around x=774 y=505, each eye ~376px wide), generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Draw ONLY a symmetrical pair of peaceful sleeping closed cat eye lines (relaxed downward-curved "u u" closed eyelid strokes matching the exact width and center of each eye socket, with subtle soft lash tips) in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching Ref A.
Do NOT resize smaller than the eye sockets. NO sclera, NO eye white, NO iris, NO upper eye outline, NO fur, NO shadows, NO edge-detection filter, NO checkerboard. Background MUST be 100% pure solid flat white (#FFFFFF).
```

- [x] **19. `eyelid_expr__angry_brow__linework.jpg`**（上傳 `Ref A` ＋ `raw/eye_socket__big_round__linework.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded cat eye sockets (eye_socket__big_round__linework.jpg) as an EXACT 1:1 position, horizontal spacing, and width guide (left eye centered around x=250 y=505, right eye centered around x=774 y=505, each eye ~376px wide), generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Draw ONLY: (1) a symmetrical pair of grumpy slanted straight-to-slightly-curved upper eyelid cut lines cutting across the upper third of each eye socket width, and (2) expressive furrowed V-angled inner brow lines and tiny comic frown creases above the inner corners, strictly in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching Ref A.
CRITICAL EXCLUSION: Do NOT draw the round lower eye socket outline, sclera, eye white, iris, pupil, fur, or any solid color fill block. NO edge-detection filter. Background MUST be 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

- [x] **20. `eyelid_expr__sad_droopy__linework.jpg`**（上傳 `Ref A` ＋ `dad_exotic_seal.jpg` ＋ `raw/eye_socket__big_round__linework.jpg`｜純白底 `#FFFFFF`）
```text
Using the uploaded cat eye sockets (eye_socket__big_round__linework.jpg) as an EXACT 1:1 position, horizontal spacing, and width guide (left eye centered around x=250 y=505, right eye centered around x=774 y=505, each eye ~376px wide), generate a 1024x1024 square 2D hand-drawn linework-only overlay.
Draw ONLY: (1) a symmetrical pair of softly slanted pleading droopy upper eyelid curves matching each eye socket width, and (2) adorable sad droopy eyebrows tilted upward toward the inner bridge of the nose matching dad_exotic_seal.jpg, strictly in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching Ref A.
CRITICAL EXCLUSION: Do NOT draw the round lower eye socket outline, sclera, eye white, iris, pupil, fur, or any solid color fill block. NO edge-detection filter. Background MUST be 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

### 10.1 留言補充說明（來源：Issue Comment #1 & #2）

##### SHINUAN-B1-01｜#1 產製過程紀錄（待使用者核可）

**執行角色：** ChatGPT — 外部圖像資產產製協作者（依本 Issue 的 #1 Prompt 製作並交付檔案）；不是最終驗收者。最終視覺驗收由專案使用者確認。

###### 產製紀錄
1. 依本 Issue #1 規格確認輸出項目：`ear_pair__small_round__linework.png`，1024×1024，純白背景 `#FFFFFF`；線稿暖深棕 `#3A281E`；內耳粉色 `#E8A6A0`，並保留下緣細緻耳毛筆觸。
2. 取得使用者上傳的兩張參考圖：
   - Ref A：`mom_exotic_cream.jpg`（風格參考）
   - 輪廓底圖：`ear_pair__small_round__fur_base.jpg`（耳朵位置、比例及輪廓參考）
3. 第一輪生成結果未符合像素鎖定及底圖限制：耳朵輪廓／尺寸位置未能確認與 fur_base 完全一致，且外耳毛區出現額外填色與陰影。該版判定不合格，未作為交付品。
4. 依使用者要求重新製作 #1，並以指定檔名輸出 PNG。
5. 已將產出檔上傳至本 Issue 指定 Dropbox 目錄：
   `art-assets/phase-b-exotic-flat-face/raw/ear_pair__small_round__linework.png`
   - Dropbox file ID：`id:YR_mO4HBJWQAAAAAAABCyw`
   - Dropbox 回報檔案大小：26,046 bytes
   - 上傳狀態：completed

###### 目前狀態
- **未核可（Pending user approval）**。使用者尚未確認圖像符合專案視覺與像素對齊要求。
- Issue 清單 #1 維持未勾選；本紀錄不代表驗收通過，也不代表 #1 已完成封版。
- 在使用者核可前，不會將 #1 標記完成，亦不會開始 #2。

###### 驗收注意
Dropbox 已確認檔案上傳成功；這只證明檔案已存入指定目錄，**不等於**已完成像素級差異檢查或視覺驗收。仍需依 `fur_base` 檢查 1024×1024 畫布上的耳朵座標、比例、間距及輪廓，以及純白背景與指定色彩要求。

- **交付檔名：** `ear_pair__small_round__linework.png`
- **結論：** 已產製並上傳，等待使用者核可；目前不得勾選 #1。

###### 補圖清單擴充同步（2026-12-02 PO 核准選項 `(c)`：追加 `#17`～`#20` 單件 `1.0x` 眼皮，共 20 組）

- **已完成並通過實測（2/20）：**
  - `#1` `ear_pair__small_round__linework.jpg`（✅ Gemini 生成＋100.00% 疊圖驗證通過，已替換進 `raw/`；原 ChatGPT 邊緣濾鏡版已退件移除）
  - `#2` `eye_iris__standard__pupil_highlight.png`（✅ Gemini 網頁版生成＋目視通過，`2048×2048` 將於階段 2 管線自動平均縮至 `1024×1024`）
- **工具實戰校正：** 凡像素鎖定類線稿／遮罩一律優先使用 **Gemini** 圖像模型，避免觸發邊緣濾鏡假描線。
- **追加第三批 `#17`～`#20`（取代舊 4-pack 縮小眼皮，全部鎖定 `raw/eye_socket__big_round__linework.jpg` 1:1 尺度，不含下眼眶）：**
  - `#17` `eyelid_expr__happy_squint__linework.jpg`
  - `#18` `eyelid_expr__sleep_closed__linework.jpg`
  - `#19` `eyelid_expr__angry_brow__linework.jpg`
  - `#20` `eyelid_expr__sad_droopy__linework.jpg`
- **完整 20 組即貼 Prompt 已更新於：** `tasks/SHINUAN-B1-01/ART-PROMPTS-16-MISSING.md`

<a id="sec-262"></a>

## 十一、#262｜PR-B 新身體姿勢：臥息／玩耍／側睡（#308）與伸懶腰（#309），共 28 張

> 追蹤單：[#308](https://github.com/blissjoy/shinuan/issues/308)（臥息／玩耍／側睡 21 張）、[#309](https://github.com/blissjoy/shinuan/issues/309)（伸懶腰 7 張）；母任務 [#262](https://github.com/blissjoy/shinuan/issues/262)；PO 裁定 D-262-06、D-262-07。以下提示詞原文自交接稿整理入章，未改寫；僅將本機絕對路徑改為相對路徑，並移除交接署名。

### 11.1 來源與目的

- **母任務：** `#262`（`SHINUAN-ART-262` 貓的生命動畫）PR-B（主軌啟用 `cat_loaf`／`play`／`side_sleep`）
- **PO 裁定：** `D-262-06`（2026-12-22）— 由 Gemini 新畫 3 款身體姿勢，沿用 `#260` 第 8 批重繪（毛底／線稿）與第 9 批重繪（5 款花色遮罩）流程，每款 7 張、共 21 張。
- **目前進度（2026-12-22 定稿；#308 三款 21 張＋#309 伸懶腰 `pose_stretch` 7 張，合計 28 張，詳見 11.7）：** **21/21 ✅ 全數完成產圖、去背、1024×1024 RGBA（`colorType 6`）標準化、輪廓裁切、三花 A/B 互斥清零與目視總覽檢核**（Gemini 產圖 8 張 ＋ PO 接手產圖 13 張）；去背成品已輸出至 `tasks/SHINUAN-ART-262/pr-b/art/cutouts/`，預覽總覽圖見 `preview-pose-b-fur-line.png` 與 `preview-pose-b-masks.png`。
- **規格依據：** `Master PRD v2.1.33`（§8.B.3）、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`、`docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`、`assets/cats/poses/manifest.json`
- **角色分工（MOS3-07）：** `立案=Gemini（Antigravity 主對話，依 PO 指示） / 產圖與去背執行=Gemini（8/21）＋PO 接手（13/21） / 入庫、manifest 與 Rive 整合=Claude Code / 驗收與合併授權=PO`

### 11.2 姿勢設計決策與共通鐵律

#### `pose_play` 姿勢選型說明
- **採用方案：** **前身壓低、屁股翹起的「撲擊預備姿勢（play bow / pounce-ready crouch）」**（側面 3/4 視角朝左，必要時由 Rive `scaleX=-1` 鏡像）。
- **選擇理由：**
  1. **剪影辨識度最高：** 在桌面懸浮窗小尺寸下，低前胸＋高翹臀的斜向三角剪影與 `pose_loaf`（圓麵包）、`pose_sleep_curl`（捲球）、`pose_side_sleep`（水平攤平）、`pose_jump_leap`（騰空飛躍）、`pose_belly_roll`（仰躺）皆無混淆。
  2. **Rive 動畫友善且零肉球風險：** 四腳自然著地呈毛絨團掌，天然契合 Rive 翹屁股左右輕擺／蓄力律動，不會像抬掌撥弄那樣容易誤畫出裸露肉球或需要額外可動前掌骨骼。
  3. **頭／尾槽位穩定：** 左前低肩與右後高臀皆為實心圓潤無尾輪廓，便於既定 `slot_head` 與 `slot_tail` 自然銜接。

#### 共通產圖鐵律（對齊 `#260` 第 8／9 批重繪）
1. **尺寸與格式：** 生圖採 `1024×1024`（1:1 正方形）；下載若為 `.jpg` 直接以同主檔名存 `.jpg` 即可；後製去背標準化為 `1024×1024` 8-bit RGBA PNG（`colorType 6`）。
2. **背景三分法（嚴禁透明棋盤格）：**
   - `fur_base` 與 `linework`：純白底 `#FFFFFF`。
   - 5 款花色遮罩 `mask_*`：純黑底 `#000000` ＋ 純白柔邊毛觸 `#FFFFFF`（0% 飽和度，嚴禁外框線與灰霧溢邊）。
3. **模組化解剖鐵律：** 只畫身體與姿勢化四肢，嚴禁頭、臉、耳、五官、鬍鬚、尾巴（含短球尾）；肩頸為實心圓潤輪廓；嚴禁裸露肉球。
4. **三花互斥規則：** `mask_calico_patch_b` 必須同時上傳對應定稿 `fur_base` 與剛產出的 `mask_calico_patch_a` 作為互斥排除遮罩。

### 11.3 產圖與去背成品總覽（21/21 ✅ 全部完成｜`1024×1024` 8-bit RGBA PNG）

#### 品質檢核摘要（全部通過）
- **`pose_loaf`（香箱坐）：** 輪廓對齊誤差 `0.098%`（< 1%）；毛底亮度 `p5=0.671`、`p50=0.871`、`hiRatio=0.238`；5 款遮罩原圖溢邊 `0.00%~0.16%`（已裁切至 `0.00%`）；三花 A/B 重疊 `0 px`。
- **`pose_play`（玩耍・撲擊預備姿）：** 輪廓對齊誤差 `0.586%`（< 1%）；毛底亮度 `p5=0.694`、`p50=0.871`、`hiRatio=0.283`；線稿墨色 `p50d=5.0`、`p95d=12.0`、`warm=1.000`；5 款遮罩原圖溢邊 `0.00%~0.71%`（已裁切至 `0.00%`）；三花 A/B 羽化邊緣交集已清零。
- **`pose_side_sleep`（側睡攤平）：** 輪廓對齊誤差 `0.098%`（< 1%）；毛底亮度 `p5=0.710`、`p50=0.875`、`hiRatio=0.332`；線稿墨色 `p50d=6.0`、`p95d=14.0`、`warm=1.000`；5 款遮罩原圖溢邊 `0.00%~0.65%`（已裁切至 `0.00%`）；三花 A/B 羽化邊緣交集已清零。
- **總覽預覽圖：** `tasks/SHINUAN-ART-262/pr-b/art/preview-pose-b-fur-line.png`、`tasks/SHINUAN-ART-262/pr-b/art/preview-pose-b-masks.png`

| # | 成品檔名（`cutouts\`） | 產圖者 | Bytes | SHA-256 | 狀態 |
|---|---|---|---|---|---|
| 1 | `body_torso__pose_loaf__fur_base.png` | Gemini | 465435 | `401e8ce86d872113f719f5b726443ae91328448716118541ebfbeed1f0329b57` | ✅ done |
| 2 | `body_torso__pose_loaf__linework.png` | Gemini | 84196 | `6a05166c5ef52240b25d165ab035266b2e500b0c8a24f62e83016ee2a5c98321` | ✅ done |
| 3 | `body_torso__pose_loaf__mask_tabby_mackerel.png` | Gemini | 229027 | `41733c89dc194f8f3f75752e5c42a3ad412e5bc053690e8ebce68fd92e5e7333` | ✅ done |
| 4 | `body_torso__pose_loaf__mask_bicolor_tuxedo.png` | Gemini | 47112 | `f0057ad23c26ea84cfaaf1c330f0208cc882c451778de8fdd391704b3e471a28` | ✅ done |
| 5 | `body_torso__pose_loaf__mask_calico_patch_a.png` | Gemini | 43780 | `95de0080e3a8dfa8e00e066b44e3f5b848e67df03e6f94d7748cc7f8ce9bc111` | ✅ done |
| 6 | `body_torso__pose_loaf__mask_calico_patch_b.png` | PO | 27440 | `e4bd792454cdb7c98fd753a3f5ff5ccf9a650ad1faf71b087654cb79ac1cc379` | ✅ done |
| 7 | `body_torso__pose_loaf__mask_starry_rare.png` | Gemini | 158995 | `018371dcebb6e241e008d0000bd53833cac5bf93ebfb4dc9e704ebe79ce91aa9` | ✅ done |
| 8 | `body_torso__pose_play__fur_base.png` | Gemini | 466415 | `b1a08146195268cada998084113dd3db8b8092ad44d90cd683c5b8708b244aaf` | ✅ done |
| 9 | `body_torso__pose_play__linework.png` | PO | 100380 | `b10a47e93216be39b70a9678748d63dfc7c14cf15d60d18effbd5f3b92987964` | ✅ done |
| 10 | `body_torso__pose_play__mask_tabby_mackerel.png` | PO | 215099 | `c9e59daf608ed482b7c26eb8352e45338e5c9952abda9463943c8498a7e4be03` | ✅ done |
| 11 | `body_torso__pose_play__mask_bicolor_tuxedo.png` | PO | 86982 | `fc4ad9237a9be04c6084eda5e85516613132df980b5f31a63c58efb82e968ee8` | ✅ done |
| 12 | `body_torso__pose_play__mask_calico_patch_a.png` | PO | 91855 | `80600aaffa24273872186ac64353cc8fcd223efa7b3b53cd31157abd03de8e07` | ✅ done |
| 13 | `body_torso__pose_play__mask_calico_patch_b.png` | PO | 39362 | `512378e4f76a3a740216b3aa90ce5f1db6a85b1d215ec6556c5969128e2d52d9` | ✅ done |
| 14 | `body_torso__pose_play__mask_starry_rare.png` | PO | 78639 | `33edb6d4ea81ade42bb40736fff1a5fe70c3e6f4f8419fbc12e48f265d00bdcb` | ✅ done |
| 15 | `body_torso__pose_side_sleep__fur_base.png` | Gemini | 346035 | `3331676bbaefb394a94f3a8a5e5213e9f0dc3ea901f5332cf24ecc9d53749f62` | ✅ done |
| 16 | `body_torso__pose_side_sleep__linework.png` | PO | 116152 | `01c3c121e2f99e7d7e8f9efde4d4759dfff21eccdcdd3c9cc0c59b29fe9c9434` | ✅ done |
| 17 | `body_torso__pose_side_sleep__mask_tabby_mackerel.png` | PO | 162664 | `92feabd7ca02ec2b87eb657fb1558af55c3b40597166973db54fe852e5ef16b1` | ✅ done |
| 18 | `body_torso__pose_side_sleep__mask_bicolor_tuxedo.png` | PO | 72795 | `89dd71a36a898b0b7fd46173f9ce8ec2921dbb2037b9e8768778a9faf11825bf` | ✅ done |
| 19 | `body_torso__pose_side_sleep__mask_calico_patch_a.png` | PO | 47304 | `2660ab36c43490937c98eebf8afea15ad61784cde6b51a3fe67578864ffae754` | ✅ done |
| 20 | `body_torso__pose_side_sleep__mask_calico_patch_b.png` | PO | 27842 | `b945fc208b42c37800d10853b0d52537c467bfee0bbf7a7b12c9c6928218c95a` | ✅ done |
| 21 | `body_torso__pose_side_sleep__mask_starry_rare.png` | PO | 48254 | `d9633d9a368ba95c6a481ac8a950f350098e4ee18aec392df1a9c91673a26e00` | ✅ done |

### 11.4 `pose_loaf`（香箱坐｜7/7 ✅ 完成）

#### 1. ✅ `body_torso__pose_loaf__fur_base.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 3：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated cozy cat-loaf sitting cat BODY torso ("cat loaf" / bread-loaf posture seen from a gentle 3/4 side view facing left), matching the exact canvas scale, horizontal span, vertical baseline, and plush chubby proportions of pose_sleep_curl_body__fur_base.png. POSE SILHOUETTE: The cat sits compactly like a round plump loaf of bread facing left, with a smooth high rounded domed back, plump rounded sides, and ALL FOUR LEGS AND PAWS COMPLETELY TUCKED UNDERNEATH THE BODY (only the tiniest soft rounded fluff of tucked front chest/wrists resting flat against the ground—NO extended legs, NO visible paws sticking out in front or back, clearly distinct from a curled sleeping pose by having a taller, prouder upright rounded-loaf chest and back arch). Ready for a separate head layer to overlap on the upper-left shoulder and a separate tail layer to wrap at the lower-right rump. STYLE MATCH: Match the soft velvety painterly dry-pastel and gouache storybook rendering and chubby plush proportions of mom_exotic_cream.jpg, ANCHOR_01_master_grayscale_cat.jpg, and pose_sleep_curl_body__fur_base.png—smooth blended fur volume with soft cloudy shading and delicate fluffy edge softness. STRICTLY NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. STRICT ANATOMY RULES: Include ONLY the solid loaf-shaped furry body. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. At the upper-left neck/shoulder area, render a CLOSED, SOLID, softly rounded fluffy fur shoulder contour (like a plush doll body—STRICTLY NO hollow neck opening, NO cylindrical collar rim, NO double-layered neck ring, NO dark inner cavity, NO floating oval line above the fur). At the rear-right rump, render a SMOOTH, CLEAN, ROUND fluffy rump curve with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom. STRICTLY NO exposed bare paw soles, NO paw pads, NO toe beans. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin matching pose_sleep_curl_body__fur_base.png. NO ground shadow, NO checkerboard, NO text.
```

#### 2. ✅ `body_torso__pose_loaf__linework.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__linework.png`

```text
Using the uploaded grayscale cat-loaf sitting cat body (body_torso__pose_loaf__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle tucked-haunch/chest crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO floating oval line above the shoulder, NO tail stub, NO paw pads. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 3. ✅ `body_torso__pose_loaf__mask_tabby_mackerel.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale cat-loaf sitting cat body (body_torso__pose_loaf__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the domed back, rounded flank, and tucked haunch in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 4. ✅ `body_torso__pose_loaf__mask_bicolor_tuxedo.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale cat-loaf sitting cat body (body_torso__pose_loaf__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (front chest bib, lower underside edge, and tiny tucked front wrist fluff) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the domed back, upper sides, rump, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 5. ✅ `body_torso__pose_loaf__mask_calico_patch_a.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__mask_calico_patch_a.png`

```text
Using the uploaded grayscale cat-loaf sitting cat body (body_torso__pose_loaf__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 large organic rounded calico patches (Patch A: one on the upper-left shoulder/chest side and one on the rear-right haunch) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the mid-back saddle and lower-mid flank for Patch B. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 6. ✅ `body_torso__pose_loaf__mask_calico_patch_b.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__mask_calico_patch_a.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__mask_calico_patch_b.png`

```text
Using body_torso__pose_loaf__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_loaf__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: positioned on the mid-back saddle and lower-mid flank) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 7. ✅ `body_torso__pose_loaf__mask_starry_rare.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_loaf__mask_starry_rare.png`

```text
Using the uploaded grayscale cat-loaf sitting cat body (body_torso__pose_loaf__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally across the domed back and rounded flank in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

### 11.5 `pose_play`（玩耍・撲擊預備姿｜7/7 ✅ 完成）

#### 8. ✅ `body_torso__pose_play__fur_base.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 3：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated playful pounce-ready cat BODY torso ("play bow" / playful crouch posture seen from a gentle 3/4 side view facing left), matching the exact canvas scale, horizontal span, and plush chubby proportions of pose_sleep_curl_body__fur_base.png. POSE SILHOUETTE: Energetic playful pounce-ready crouch facing left—front chest and shoulders pressed low near the ground with both plump fluffy front legs/paws braced forward on the ground, while the back slopes upward toward a cute high-raised rounded rump/hindquarters supported by bent fluffy hind legs ready to wiggle and pounce (very dynamic diagonal silhouette, clearly distinct from sleeping, loafing, or mid-air jumping). Ready for a separate head layer to overlap on the low front-left shoulder and a separate tail layer to attach behind the high rear-right rump. STYLE MATCH: Match the soft velvety painterly dry-pastel and gouache storybook rendering and chubby plush proportions of mom_exotic_cream.jpg, ANCHOR_01_master_grayscale_cat.jpg, and pose_sleep_curl_body__fur_base.png—smooth blended fur volume with soft cloudy shading and delicate fluffy edge softness. STRICTLY NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. STRICT ANATOMY RULES: Include ONLY the solid crouching furry body and 4 grounded fluffy legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. At the low front-left neck/shoulder area, render a CLOSED, SOLID, softly rounded fluffy fur shoulder contour (like a plush doll body—STRICTLY NO hollow neck opening, NO cylindrical collar rim, NO double-layered neck ring, NO dark inner cavity, NO floating oval line above the fur). At the high rear-right hip/rump, render a SMOOTH, CLEAN, ROUND fluffy rump curve with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom, ZERO nub. All 4 grounded paws must be plump fluffy fur-covered rounded mittens viewed from the side/dorsal angle—STRICTLY NO exposed bare soles, NO visible paw pads, NO toe beans. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin matching pose_sleep_curl_body__fur_base.png. NO ground shadow, NO checkerboard, NO text.
```

#### 9. ✅ `body_torso__pose_play__linework.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__linework.png`

```text
Using the uploaded grayscale playful pounce-crouch cat body (body_torso__pose_play__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle limb/paw toe-divider crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO floating oval line above the shoulder, NO tail stub at the raised rump, NO paw pads or toe beans. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 10. ✅ `body_torso__pose_play__mask_tabby_mackerel.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale playful pounce-crouch cat body (body_torso__pose_play__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally along the sloping back, raised haunch, flank, and 4 braced legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 11. ✅ `body_torso__pose_play__mask_bicolor_tuxedo.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale playful pounce-crouch cat body (body_torso__pose_play__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (low chest bib, underside belly strip, and all 4 paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the sloping back, raised rump, upper sides, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 12. ✅ `body_torso__pose_play__mask_calico_patch_a.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__mask_calico_patch_a.png`

```text
Using the uploaded grayscale playful pounce-crouch cat body (body_torso__pose_play__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 large organic rounded calico patches (Patch A: one on the low front-left shoulder/upper foreleg and one on the high rear-right hip/thigh) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the mid-back saddle and lower-mid flank for Patch B. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 13. ✅ `body_torso__pose_play__mask_calico_patch_b.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__mask_calico_patch_a.png`（先產出 #12 再上傳）
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__mask_calico_patch_b.png`

```text
Using body_torso__pose_play__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_play__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: positioned on the mid-back slope and lower-mid flank) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 14. ✅ `body_torso__pose_play__mask_starry_rare.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__mask_starry_rare.png`

```text
Using the uploaded grayscale playful pounce-crouch cat body (body_torso__pose_play__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally across the sloping back, raised rump, and flank in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

### 11.6 `pose_side_sleep`（側睡攤平｜7/7 ✅ 完成）

#### 15. ✅ `body_torso__pose_side_sleep__fur_base.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 3：** `art-assets/batches/batch-08-redraw/pose_sleep_curl_body__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated deeply relaxed flat side-lying sleeping cat BODY torso (stretched-out side sleep sprawl seen from a gentle 3/4 side view facing left), matching the exact canvas scale, horizontal span, and plush chubby proportions of pose_sleep_curl_body__fur_base.png. POSE SILHOUETTE: The cat is lying completely flat on its side in a long, lazy, stretched-out horizontal sprawl facing left—relaxed elongated chubby torso with soft rounded belly resting low, BOTH plump fluffy front legs stretched forward-left in a relaxed limp position, and BOTH plump fluffy hind legs stretched backward-right in a relaxed limp position (dramatically longer, flatter, and more sprawling than the compact tucked pose_sleep_curl_body__fur_base.png—legs extended outward rather than tucked under). Ready for a separate head layer to overlap on the left shoulder and a separate tail layer to extend behind the right rump. STYLE MATCH: Match the soft velvety painterly dry-pastel and gouache storybook rendering and chubby plush proportions of mom_exotic_cream.jpg, ANCHOR_01_master_grayscale_cat.jpg, and pose_sleep_curl_body__fur_base.png—smooth blended fur volume with soft cloudy shading and delicate fluffy edge softness. STRICTLY NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. STRICT ANATOMY RULES: Include ONLY the solid side-lying furry torso and 4 relaxed outstretched fluffy legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. At the left neck/shoulder area, render a CLOSED, SOLID, softly rounded fluffy fur shoulder contour (like a plush doll body—STRICTLY NO hollow neck opening, NO cylindrical collar rim, NO double-layered neck ring, NO dark inner cavity, NO floating oval line above the fur). At the right rump/hip, render a SMOOTH, CLEAN, ROUND fluffy rump curve with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom, ZERO nub. All 4 outstretched paws must be plump fluffy fur-covered rounded paws viewed from the side/dorsal angle—STRICTLY NO exposed bare paw soles, NO visible paw pads, NO toe beans. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin matching pose_sleep_curl_body__fur_base.png. NO ground shadow, NO checkerboard, NO text.
```

#### 16. ✅ `body_torso__pose_side_sleep__linework.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__linework.png`

```text
Using the uploaded grayscale stretched-out side-sleeping cat body (body_torso__pose_side_sleep__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle outstretched limb/paw toe-divider crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO floating oval line above the shoulder, NO tail stub at the right rump, NO paw pads or toe beans. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 17. ✅ `body_torso__pose_side_sleep__mask_tabby_mackerel.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale stretched-out side-sleeping cat body (body_torso__pose_side_sleep__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the long relaxed back, side flank, and 4 outstretched legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 18. ✅ `body_torso__pose_side_sleep__mask_bicolor_tuxedo.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale stretched-out side-sleeping cat body (body_torso__pose_side_sleep__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (chest bib, lower relaxed belly strip, and all 4 outstretched paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the long back, upper flank, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 19. ✅ `body_torso__pose_side_sleep__mask_calico_patch_a.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__mask_calico_patch_a.png`

```text
Using the uploaded grayscale stretched-out side-sleeping cat body (body_torso__pose_side_sleep__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 large organic rounded calico patches (Patch A: one on the left shoulder/upper back and one on the rear-right hip/thigh) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the mid-back and lower-mid flank for Patch B. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 20. ✅ `body_torso__pose_side_sleep__mask_calico_patch_b.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__mask_calico_patch_a.png`（先產出 #19 再上傳）
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__mask_calico_patch_b.png`

```text
Using body_torso__pose_side_sleep__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_side_sleep__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: positioned on the mid-back saddle and lower-mid flank) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 21. ✅ `body_torso__pose_side_sleep__mask_starry_rare.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_side_sleep__mask_starry_rare.png`

```text
Using the uploaded grayscale stretched-out side-sleeping cat body (body_torso__pose_side_sleep__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally along the stretched back and flank in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

### 11.7 `pose_stretch`（伸懶腰｜7/7 ✅ 完成｜D-262-07）

- **關聯裁定：** `D-262-07`（2026-12-22）— 待機伸懶腰改為新畫第 4 款身體姿勢 `pose_stretch`（7/7 ✅ 完成產圖、去背、1024×1024 RGBA `colorType 6` 標準化、輪廓裁切、三花 A/B 互斥確認與目視總覽檢核；關聯追蹤單 `#309`）。
- **品質檢核摘要：** 輪廓對齊誤差 `0.098%`（< 1%）；毛底亮度 `p5=0.694`、`p50=0.871`、`hiRatio=0.253`；線稿墨色 `p50d=5.0`、`p95d=12.0`、`warm=0.997`；5 款遮罩原圖溢邊 `0.00%~0.57%`（已裁切至 `0.00%`）；三花 A/B 重疊 `0 px`。
- **總覽預覽圖：** `tasks/SHINUAN-ART-262/pr-b/art/preview-pose-stretch-fur-line.png`、`tasks/SHINUAN-ART-262/pr-b/art/preview-pose-stretch-masks.png`

| # | 成品檔名（`cutouts\`） | 產圖者 | Bytes | SHA-256 | 狀態 |
|---|---|---|---|---|---|
| 22 | `body_torso__pose_stretch__fur_base.png` | PO | 570534 | `4bf54310d6f02a5a09eeec0b33ddbf0a9fc2544a0b77a6e1d66a1a4c3b47591b` | ✅ done |
| 23 | `body_torso__pose_stretch__linework.png` | PO | 143594 | `d3b5248ba8c33d97390bd944ba73cb18fb6f17177977674fec7be921b1ea0a2c` | ✅ done |
| 24 | `body_torso__pose_stretch__mask_tabby_mackerel.png` | PO | 274366 | `8b218a5643b1fd20ff9214185f16e6fe37f4bb40bbe724dd783efde2f260b241` | ✅ done |
| 25 | `body_torso__pose_stretch__mask_bicolor_tuxedo.png` | PO | 81337 | `91f2608a5e868b384d51adc6f7c6e0983f26b30455ab779591ccea86aae15e1f` | ✅ done |
| 26 | `body_torso__pose_stretch__mask_calico_patch_a.png` | PO | 62841 | `10acfdf4b10246b51e917fc2f9a7862a9be96bf8f4caea7c0df770d207da43ac` | ✅ done |
| 27 | `body_torso__pose_stretch__mask_calico_patch_b.png` | PO | 51074 | `10199c403efe622e8474f02f13ff4541ff89962d95feec20300d24fccfd3e479` | ✅ done |
| 28 | `body_torso__pose_stretch__mask_starry_rare.png` | PO | 58814 | `0252f0147fe00cb39157b3c072dda718de3ddb4d469d4d1cbabb39b96910bd98` | ✅ done |
- **參考照片（姿態參考）：** `tasks/SHINUAN-ART-262/pr-b/art/ref/stretch-reference.png`（正面視角前低後高伸懶腰：兩前腳往前略向兩側拉長貼地、肩胸壓低、背脊往後上方拱起、臀部在頭的後上方翹高、後腳直立；**僅參考姿態，不採用寫實毛髮、不畫爪子、不畫頭與尾巴**）。
- **頭部重疊預留區：** 畫面**下方中央、兩前腳之間**（約畫布水平置中、垂直 55%～68% 處），須留實心圓潤的肩頸供獨立 `slot_head` 疊合。

#### 22. ✅ `body_torso__pose_stretch__fur_base.png`（已完成）
- **上傳 1（畫風基準）：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2（灰階比例基準）：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 3（同系列姿勢尺度基準）：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_play__fur_base.png`
- **上傳 4（僅供參考伸懶腰姿態，勿仿寫實畫風）：** `tasks/SHINUAN-ART-262/pr-b/art/ref/stretch-reference.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated cozy stretching cat BODY torso in a symmetrical slightly-elevated FRONT VIEW ("big downward-dog cat stretch", low front / high rump, using stretch-reference.png ONLY for the front-facing stretching posture while STRICTLY matching the chubby plush storybook proportions, soft velvety neutral-grayscale shading, and canvas scale of mom_exotic_cream.jpg, ANCHOR_01_master_grayscale_cat.jpg, and body_torso__pose_play__fur_base.png). POSE SILHOUETTE (SYMMETRICAL FRONT VIEW): The cat stretches happily forward toward the viewer—front chest and shoulders pressed low near the ground at the lower-center of the canvas, BOTH plump fluffy front legs stretched long forward and slightly outward toward the lower-left and lower-right with paws resting flat palm-down on the floor; behind the low shoulders, the plump rounded back slopes steeply upward into a tall, round, high-raised fluffy rump centered in the upper-middle of the canvas, supported by BOTH sturdy fluffy hind legs standing upright on the left and right sides behind the torso. HEAD OVERLAP ZONE: A separate front-facing head layer will overlap at the lower-center between the two outstretched front legs (roughly horizontally centered, around 55%-68% down from the top edge)—render a CLOSED, SOLID, softly rounded fluffy fur neck/shoulder mound there (like a plush doll body—STRICTLY NO hollow neck opening, NO cylindrical collar rim, NO double-layered neck ring, NO dark inner cavity, NO floating oval line). STRICT ANATOMY RULES: Include ONLY the solid stretching furry torso and 4 fluffy legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail (even though stretch-reference.png has a head and tail, REMOVE them completely). At the high upper-center rump, render a SMOOTH, CLEAN, ROUND fluffy dome with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom. All 4 paws must be plump, soft, fur-covered rounded mittens resting palm-down—STRICTLY NO extended claws, NO sharp nails, NO exposed bare paw soles, NO paw pads, NO toe beans. STYLE MATCH: Soft velvety painterly dry-pastel and gouache storybook rendering with smooth blended fur volume and delicate fluffy edge softness—STRICTLY NO photorealistic fur, NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered symmetrically on 100% pure solid flat white background (#FFFFFF) with generous margin matching body_torso__pose_play__fur_base.png. NO ground shadow, NO floor, NO checkerboard, NO text.
```

#### 23. ✅ `body_torso__pose_stretch__linework.png`（已完成）
- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__linework.png`

```text
Using the uploaded grayscale front-view stretching cat body (body_torso__pose_stretch__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle outstretched front-leg/paw toe-divider and standing hind-leg crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO floating oval line at the lower-center shoulder, NO tail stub at the upper rump, NO claws, NO paw pads or toe beans. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 24. ✅ `body_torso__pose_stretch__mask_tabby_mackerel.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__mask_tabby_mackerel.png`

```text
Using the uploaded grayscale front-view stretching cat body (body_torso__pose_stretch__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving symmetrically across the high rounded rump, sloping back, flanks, outstretched front legs, and standing hind legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 25. ✅ `body_torso__pose_stretch__mask_bicolor_tuxedo.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__mask_bicolor_tuxedo.png`

```text
Using the uploaded grayscale front-view stretching cat body (body_torso__pose_stretch__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (lower-center chest bib beneath the shoulder mound, inner underside of both outstretched front legs, and all 4 paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the high rounded rump, sloping back, upper sides, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 26. ✅ `body_torso__pose_stretch__mask_calico_patch_a.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__mask_calico_patch_a.png`

```text
Using the uploaded grayscale front-view stretching cat body (body_torso__pose_stretch__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 large organic rounded calico patches (Patch A: one on the upper-left side of the high rounded rump/back and one wrapping onto the lower-right outstretched front shoulder/leg) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Leave ample pure black (#000000) space on the upper-right rump/flank and lower-left front leg for Patch B. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 27. ✅ `body_torso__pose_stretch__mask_calico_patch_b.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`
- **上傳 2：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__mask_calico_patch_a.png`（先產出 #26 再上傳）
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__mask_calico_patch_b.png`

```text
Using body_torso__pose_stretch__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_stretch__mask_calico_patch_a.png as an EXCLUSION mask (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask for Calico Patch B on a 100% solid pure black (#000000) background. Paint ONLY 2 secondary organic rounded calico patches (Patch B: positioned on the upper-right rump/flank and lower-left front shoulder/leg) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette and COMPLETELY NON-OVERLAPPING with Patch A—leave a clean pure black (#000000) gap around all white regions of Patch A so Patch A and Patch B NEVER touch or overlap. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 28. ✅ `body_torso__pose_stretch__mask_starry_rare.png`（已完成）
- **上傳 1：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__fur_base.png`
- **存檔：** `tasks/SHINUAN-ART-262/pr-b/art/raw/body_torso__pose_stretch__mask_starry_rare.png`

```text
Using the uploaded grayscale front-view stretching cat body (body_torso__pose_stretch__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally across the high rounded rump and sloping back in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

<a id="sec-313"></a>

## 十二、#313｜側面走路＋轉身切換 階段 1（`batch-292-stage1`，Part of #292）

- **來源 Issue：** [#313](https://github.com/blissjoy/shinuan/issues/313)（狀態：`CLOSED`）

### [SHINUAN-ART-SIDEWALK-01] 側面走路＋轉身切換 階段 1 生圖規格與 Gemini Prompt 清單（Part of #292）

- **母單：** #292（側面走路＋正面↔側面轉身切換，Phase C）
- **基準 SHA：** `1c45036f2ab4f8664352fe4b191ddd590347b2fb`（`master`，Master PRD v2.1.33）
- **策略裁定（PO 2026-12-22 核准）：** 採用「**55 檔精簡規格＋兩階段驗收**」，本單為 **階段 1（Rough／無花色 mask，先驗收轉身與步態）**。
  - 階段 1 只產 `fur_base` 與 `linework`（不含 26 張花色 mask），供 Rive + Android 懸浮窗跑 0.35× 慢動作目視驗收。
  - 待階段 1 目視確認轉身不穿幫（確認不需加第 4 張中間幀）且步態無腳滑後，再於階段 2 以定案輪廓透過拆層／遮罩腳本補完花色 mask。
- **角色分工：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`
  角色變更：產圖=Gemini 網頁版（PO 操作，依 #292）

---

### 0. 共用生圖規則與路徑約定

1. **畫布與格式：** 全部 `1024×1024`（1:1 正方形）、**100% 純白底 `#FFFFFF`**（不需綠幕）；下載若為 `.jpg` 直接以同主檔名存 `.jpg` 即可，進廠腳本會統一轉為 RGBA 8-bit PNG。
2. **方向與對齊：** 一律**朝右（facing right）**，朝左由 Rive `scaleX = -1` 鏡像共用；腳底基準線對齊正面基準貓 `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`。
3. **A/B 兩段分離法（沿用 #250 驗證流程）：**
   - **A 段（`fur_base`）：** 純中性灰階（0% 飽和度，`#969696`～`#EFEFEF`），無純黑、無外框線、無地面陰影。
   - **B 段（`linework`）：** 上傳剛通過的 A 段 `fur_base` 作 pixel-locked 輪廓鎖定，僅描 warm dark-brown `#3A281E` 細色鉛筆線稿，內部與背景全純白 `#FFFFFF`。
4. **免重畫省工項目：**
   - **遠側兩隻腳**（`side_arm_far`、`side_leg_far` 共 4 檔）：**不需用 Gemini 重畫**，由拆層腳本直接取 `side_arm_near`／`side_leg_near` 壓暗一階色階生成，確保比例與線條 100% 一致。
   - **灰塵特效**（`fx_dust_puff`）：建議由 Dev 直接在 Rive 內以向量形狀＋透明度動畫製作（文末仍附 1 組可選 Prompt）。
5. **路徑對照規則：**
   - **參考原圖（Repo 內）：** `docs/art-references/...`
   - **生圖暫存目錄（本機交接區 `ai-bridge/shinuan/` 之下）：** `art-assets/batches/batch-292-stage1/<filename>`
   - **最終入庫目標（Repo 內）：** A 組中間幀進 `assets/cats/poses/`，B 組側面零件進 `assets/cats/side_walk/`。

---

### 階段 1 資產總覽（共 1 基準貓 ＋ 24 張生圖 ＋ 4 檔程式衍生；2026-12-22 追加第 4 張中間幀 `1-0-A/B`）

| 編號 | Slot | 階段 1 生圖暫存路徑（交接區相對路徑） | 最終入庫路徑（Repo 相對路徑） | 來源 |
|---|---|---|---|---|
| 0-0 | Side Anchor（參考） | `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png` | （僅參考，不入 runtime） | Gemini |
| 1-0-A | `pose_turn_15`（追加第 4 張） | `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__fur_base.png` | `assets/cats/poses/body_torso__pose_turn_15__fur_base.png` | Gemini |
| 1-0-B | `pose_turn_15`（追加第 4 張） | `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__linework.png` | `assets/cats/poses/body_torso__pose_turn_15__linework.png` | Gemini |
| 1-1-A | `pose_turn_34` | `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__fur_base.png` | `assets/cats/poses/body_torso__pose_turn_34__fur_base.png` | Gemini |
| 1-1-B | `pose_turn_34` | `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__linework.png` | `assets/cats/poses/body_torso__pose_turn_34__linework.png` | Gemini |
| 1-2-A | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/body_torso__pose_turn_profile__fur_base.png` | `assets/cats/poses/body_torso__pose_turn_profile__fur_base.png` | Gemini |
| 1-2-B | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/body_torso__pose_turn_profile__linework.png` | `assets/cats/poses/body_torso__pose_turn_profile__linework.png` | Gemini |
| 1-3-A | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/body_torso__pose_side_crouch__fur_base.png` | `assets/cats/poses/body_torso__pose_side_crouch__fur_base.png` | Gemini |
| 1-3-B | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/body_torso__pose_side_crouch__linework.png` | `assets/cats/poses/body_torso__pose_side_crouch__linework.png` | Gemini |
| 2-1-A | `side_torso` | `art-assets/batches/batch-292-stage1/side_torso__normal__fur_base.png` | `assets/cats/side_walk/side_torso__normal__fur_base.png` | Gemini |
| 2-1-B | `side_torso` | `art-assets/batches/batch-292-stage1/side_torso__normal__linework.png` | `assets/cats/side_walk/side_torso__normal__linework.png` | Gemini |
| 2-2-A | `side_head` | `art-assets/batches/batch-292-stage1/side_head__normal__fur_base.png` | `assets/cats/side_walk/side_head__normal__fur_base.png` | Gemini |
| 2-2-B | `side_head` | `art-assets/batches/batch-292-stage1/side_head__normal__linework.png` | `assets/cats/side_walk/side_head__normal__linework.png` | Gemini |
| 2-3-A | `side_ear_far` | `art-assets/batches/batch-292-stage1/side_ear_far__normal__fur_base.png` | `assets/cats/side_walk/side_ear_far__normal__fur_base.png` | Gemini |
| 2-3-B | `side_ear_far` | `art-assets/batches/batch-292-stage1/side_ear_far__normal__linework.png` | `assets/cats/side_walk/side_ear_far__normal__linework.png` | Gemini |
| 2-4-A | `side_chest_ruff` | `art-assets/batches/batch-292-stage1/side_chest_ruff__normal__fur_base.png` | `assets/cats/side_walk/side_chest_ruff__normal__fur_base.png` | Gemini |
| 2-4-B | `side_chest_ruff` | `art-assets/batches/batch-292-stage1/side_chest_ruff__normal__linework.png` | `assets/cats/side_walk/side_chest_ruff__normal__linework.png` | Gemini |
| 2-5-A | `side_arm_near` | `art-assets/batches/batch-292-stage1/side_arm_near__normal__fur_base.png` | `assets/cats/side_walk/side_arm_near__normal__fur_base.png` | Gemini |
| 2-5-B | `side_arm_near` | `art-assets/batches/batch-292-stage1/side_arm_near__normal__linework.png` | `assets/cats/side_walk/side_arm_near__normal__linework.png` | Gemini |
| — | `side_arm_far` | （免生圖，由 2-5-A/B 腳本壓暗生成） | `assets/cats/side_walk/side_arm_far__normal__fur_base.png` / `__linework.png` | 腳本衍生 |
| 2-6-A | `side_leg_near` | `art-assets/batches/batch-292-stage1/side_leg_near__normal__fur_base.png` | `assets/cats/side_walk/side_leg_near__normal__fur_base.png` | Gemini |
| 2-6-B | `side_leg_near` | `art-assets/batches/batch-292-stage1/side_leg_near__normal__linework.png` | `assets/cats/side_walk/side_leg_near__normal__linework.png` | Gemini |
| — | `side_leg_far` | （免生圖，由 2-6-A/B 腳本壓暗生成） | `assets/cats/side_walk/side_leg_far__normal__fur_base.png` / `__linework.png` | 腳本衍生 |
| 2-7-A | `side_tail` | `art-assets/batches/batch-292-stage1/side_tail__normal__fur_base.png` | `assets/cats/side_walk/side_tail__normal__fur_base.png` | Gemini |
| 2-7-B | `side_tail` | `art-assets/batches/batch-292-stage1/side_tail__normal__linework.png` | `assets/cats/side_walk/side_tail__normal__linework.png` | Gemini |
| 2-8-A | `side_eye`（虹膜） | `art-assets/batches/batch-292-stage1/side_eye_iris__normal__base.png` | `assets/cats/side_walk/side_eye_iris__normal__base.png` | Gemini |
| 2-8-B | `side_eye`（線稿表） | `art-assets/batches/batch-292-stage1/side_eye_expr_sheet__normal__linework.png` | 腳本四等分切出 `side_eye_open` / `side_eye_closed` / `side_mouth_closed` / `side_mouth_open` | Gemini |
| 3-1（可選） | `fx_dust_puff` | `art-assets/batches/batch-292-stage1/fx_dust_puff__default__base.png` | `assets/cats/side_walk/fx_dust_puff__default__base.png` | Rive 向量優先 |

---

### Step 0｜側面基準錨點（先定這 1 張，後面全部用它鎖定比例與畫風）

#### 0-0｜側面標準站立基準貓（Side Anchor，不入 runtime）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **存檔：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **入庫目標：** 僅作後續批次參考圖，不入 runtime

```text
Generate a 1024x1024 square 2D game character turnaround reference: a full-body chubby storybook cat standing in a natural full SIDE PROFILE facing RIGHT (all 4 paws firmly grounded on the exact same horizontal ground baseline as ANCHOR_01_master_grayscale_cat.jpg, matching the exact head-to-body ratio, plump torso volume, ear size, paw size, and soft hand-drawn colored-pencil / dry-pastel fur brush texture of mom_exotic_cream.jpg and ANCHOR_01_master_grayscale_cat.jpg). Neutral relaxed standing walk-ready posture: head facing right in gentle 3/4 side profile with both ears visible (near ear in front, far ear slightly peeking behind), fluffy chest ruff, near front/hind legs in front and far front/hind legs slightly darker in value behind, relaxed gently raised tail on the left. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF) with subtle warm dark-brown (#3A281E) fine colored-pencil linework matching mom_exotic_cream.jpg. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

---

### Step 1｜A 組：轉身中間幀（整張 pose slot，4 組 × A/B = 8 張；含 2026-12-22 追加橋接幀 `1-0`）

> **注意：** 轉身中間幀為**完整全貓姿勢（含頭、耳、軀幹、四肢、尾）**，非切頭版，以確保正面↔側面空中翻轉剪影連續不穿幫。

#### 1-0-A｜20°～25° 剛起步微轉（`pose_turn_15`，追加第 4 張中間幀）— 灰階毛底

- **上傳 1：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__fur_base.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_15__fur_base.png`

```text
Generate a 1024x1024 square 2D game animation in-between pose: the EXACT same chubby storybook cat strictly halfway between ANCHOR_01_master_grayscale_cat.jpg (0-degree front sit) and body_torso__pose_turn_34__fur_base.png (55-degree turn).
CRITICAL SILHOUETTE & ANGLE (20–25 DEGREE SUBTLE TURN):
- Body is STILL mostly facing front-right (rotated ONLY about 20 to 25 degrees to the right — NOT a horizontal side view yet! Keep the compact, plump, upright-to-slightly-leaning silhouette much closer in width to ANCHOR_01 than to a full side profile).
- Posture: just beginning to rise and shift weight from the front sitting pose; broad fluffy front chest still mostly facing front-right; head turned gently ~25–30 degrees to the right looking forward-right; both front paws grounded/starting to shift slightly right; hind haunches just starting to peek on the left; tail tip barely peeking gently low behind the lower-left (NOT raised high yet).
- Foot baseline must stay strictly aligned with ANCHOR_01 and pose_turn_34 (no jumping up or shrinking).
STRICT COLOR & RENDERING RULES:
- STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), matching the exact soft hand-drawn colored-pencil and dry-pastel fur brush texture of the references.
- NO pure black, NO heavy dark outline border around the outer edge (soft fluffy fur-hair silhouette edge only).
- Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 1-0-B｜20°～25° 剛起步微轉（`pose_turn_15`，追加第 4 張中間幀）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__linework.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_15__linework.png`

```text
Using the uploaded grayscale 20-degree subtly turning cat (body_torso__pose_turn_15__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour, ears, cute front-right facial features (eyes, nose, mouth, whiskers), front paw lines, and soft fluffy fur tuft strokes in light fine warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg's delicate stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO heavy dark outlines, NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 1-1-A｜3/4 面轉身中（`pose_turn_34`）— 灰階毛底

- **上傳 1：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__fur_base.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_34__fur_base.png`

```text
Generate a 1024x1024 square 2D game animation in-between pose: a full-body chubby storybook cat mid-turn in a 3/4 front-right view (body rotated about 45 degrees toward the right, transitioning smoothly between the front view ANCHOR_01_master_grayscale_cat.jpg and the side profile ANCHOR_02_side_walk_normal_grayscale.png). Dynamic little hop-turn action: head already turned toward the right direction of travel, one front paw lifted slightly off the ground as it pushes off, body length and head size strictly intermediate between the front anchor and side anchor, tail starting to swing to the left. Match the exact soft hand-drawn colored-pencil and dry-pastel fur brush texture of the reference images. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), far limbs slightly darker in grayscale value for depth. NO pure black, NO dark outline border around the outer edge (only soft fluffy fur-hair silhouette edge). Keep the foot baseline aligned with the reference anchors. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 1-1-B｜3/4 面轉身中（`pose_turn_34`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__linework.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_34__linework.png`

```text
Using the uploaded grayscale 3/4 turning cat (body_torso__pose_turn_34__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour, ears, simple cute 3/4 facial features (eyes, nose, mouth, whiskers), subtle limb/paw lines, and gentle fluffy fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 1-2-A｜側面空中輪廓（`pose_turn_profile`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_profile__fur_base.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_profile__fur_base.png`

```text
Generate a 1024x1024 square 2D game animation in-between pose: the exact same chubby storybook cat from ANCHOR_02_side_walk_normal_grayscale.png now in full SIDE PROFILE facing RIGHT at the peak of a small turn-hop in mid-air. Body fully turned to side profile, all 4 paws softly tucked/gathered underneath the plump belly, tail lifted gracefully upward behind on the left, head looking forward-right. Head size, torso volume, and proportions must strictly match ANCHOR_02_side_walk_normal_grayscale.png with no size jump. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), far limbs slightly darker in grayscale value. NO pure black, NO dark outline border around the outer edge (only soft fluffy fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 1-2-B｜側面空中輪廓（`pose_turn_profile`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_profile__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_profile__linework.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_profile__linework.png`

```text
Using the uploaded grayscale mid-air side-profile cat (body_torso__pose_turn_profile__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour, ears, cute side-profile facial features (eye, nose, mouth, whiskers), tucked paw outlines, and soft fluffy fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 1-3-A｜側面蹲伏落地（`pose_side_crouch`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_side_crouch__fur_base.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_side_crouch__fur_base.png`

```text
Generate a 1024x1024 square 2D game animation pose: the exact same chubby storybook cat from ANCHOR_02_side_walk_normal_grayscale.png in a soft landing SIDE CROUCH facing RIGHT. All 4 paws firmly planted on the exact same horizontal ground baseline as ANCHOR_02_side_walk_normal_grayscale.png, knees and elbows bent to absorb landing squash, plump torso lowered close to the ground, tail resting low near the floor on the left, head slightly lowered looking right. Head size and body mass must strictly match ANCHOR_02_side_walk_normal_grayscale.png. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), far limbs slightly darker in grayscale value. NO pure black, NO dark outline border around the outer edge (only soft fluffy fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 1-3-B｜側面蹲伏落地（`pose_side_crouch`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_side_crouch__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_side_crouch__linework.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_side_crouch__linework.png`

```text
Using the uploaded grayscale side-crouching cat (body_torso__pose_side_crouch__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour, ears, side-profile facial features, crouched limb creases, paw outlines, and gentle fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

### Step 2｜B 組：側面 Rig 零件（朝右，normal 體型；7 零件 A/B ＋ 2 表情檔 = 16 張）

> **注意：** 所有零件皆以 `ANCHOR_02_side_walk_normal_grayscale.png` 為比例與毛流基準；`side_arm_far` 與 `side_leg_far` 不重畫（由 `near` 壓暗衍生）。

#### 2-1-A｜側面軀幹（`side_torso`）— 灰階毛底

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_torso__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_torso__normal__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated horizontal side-profile cat BODY TORSO facing RIGHT (complete smooth back line, plump soft belly line, rounded shoulder/hip contours ready for Rive Mesh breathing and walking deformation), matching the exact proportions and soft hand-drawn colored-pencil / dry-pastel fur texture of ANCHOR_02_side_walk_normal_grayscale.png and mom_exotic_cream.jpg. STRICT ANATOMY EXCLUSIONS: Include ONLY the torso body. COMPLETELY REMOVE the head, face, ears, chest ruff tuft, all 4 legs/paws, and tail (leave clean soft rounded fur contours at the neck, shoulder, hip, and tail attachment areas). STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-1-B｜側面軀幹（`side_torso`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_torso__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_torso__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_torso__normal__linework.png`

```text
Using the uploaded grayscale side cat torso (side_torso__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour (back line and belly line) and subtle fluffy fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. Keep neck, limb, and tail attachment edges soft/open where separate parts overlap. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-2-A｜側面頭（`side_head`）— 灰階毛底

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_head__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_head__normal__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated 3/4 side-profile cat HEAD facing RIGHT (plump round cheek, gentle short muzzle, and ONLY the near-side ear attached on top), matching the exact head proportions and soft hand-drawn colored-pencil / dry-pastel fur texture of ANCHOR_02_side_walk_normal_grayscale.png and mom_exotic_cream.jpg. STRICT ANATOMY EXCLUSIONS: COMPLETELY REMOVE the body, neck ruff, far-side ear (drawn as a separate layer behind), eyes, mouth, and whiskers (leave a clean smooth furry face surface for modular eye/mouth slots; keep only a soft subtle nose bump contour). STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-2-B｜側面頭（`side_head`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_head__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_head__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_head__normal__linework.png`

```text
Using the uploaded grayscale side cat head (side_head__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer head contour, near-side ear outline, tiny nose tip outline, and fluffy cheek fur tufts in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. Still NO eyes, NO mouth, NO whiskers, NO far-side ear. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-3-A｜遠側耳（`side_ear_far`）— 灰階毛底

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_ear_far__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__normal__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated single FAR-SIDE CAT EAR (peeking behind the head in side profile facing right, rounded triangular fluffy storybook cat ear with slightly extended soft rounded base for layering behind side_head), matching ANCHOR_02_side_walk_normal_grayscale.png and mom_exotic_cream.jpg. STRICT ANATOMY EXCLUSIONS: ONLY this single ear; NO head, NO second ear, NO body. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #888888 to #DFDFDF, slightly darker by one subtle value step than the near ear for depth). NO pure black, NO dark outline border. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-3-B｜遠側耳（`side_ear_far`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_ear_far__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_ear_far__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__normal__linework.png`

```text
Using the uploaded grayscale far-side cat ear (side_ear_far__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer ear contour and subtle inner ear fluff strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-4-A｜側面胸毛（`side_chest_ruff`）— 灰階毛底

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_chest_ruff__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_chest_ruff__normal__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated fluffy SIDE CHEST RUFF (soft cloud-like crescent fur tuft that sits under the chin and curves along the front chest of a right-facing side-profile cat, suitable for secondary Rive Mesh bounce), matching the fluffy fur brush texture of ANCHOR_02_side_walk_normal_grayscale.png and mom_exotic_cream.jpg. STRICT ANATOMY EXCLUSIONS: ONLY the chest fur ruff tuft; NO head, NO torso, NO legs. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #A0A0A0 to #F2F2F2). NO pure black, NO dark outline border. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-4-B｜側面胸毛（`side_chest_ruff`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_chest_ruff__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_chest_ruff__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_chest_ruff__normal__linework.png`

```text
Using the uploaded grayscale side chest ruff (side_chest_ruff__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the delicate fluffy outer ruff curls and soft fur tuft wisps in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-5-A｜近側前腳（`side_arm_near`；`side_arm_far` 由腳本壓暗衍生）— 灰階毛底

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_arm_near__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_arm_near__normal__fur_base.png`（另衍生 `side_arm_far__normal__fur_base.png`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY ONE isolated side-profile cat FRONT LEG facing RIGHT (upper arm + forearm + cute rounded paw facing right as one continuous piece, with a clean rounded shoulder cap at the top for shoulder-pivot rotation and gentle natural straight-to-slightly-curved standing pose for Rive Mesh elbow bending), matching the plump paw proportions and soft hand-drawn colored-pencil / dry-pastel fur texture of ANCHOR_02_side_walk_normal_grayscale.png and mom_exotic_cream.jpg. STRICT ANATOMY EXCLUSIONS: ONLY this single front leg; NO torso, NO head, NO second leg. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border. Centered vertically on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-5-B｜近側前腳（`side_arm_near`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_arm_near__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_arm_near__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_arm_near__normal__linework.png`（另衍生 `side_arm_far__normal__linework.png`）

```text
Using the uploaded grayscale side front cat leg (side_arm_near__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate leg contour, cute toe-division lines on the paw, and subtle fur tufts in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. Keep the top shoulder cap edge light/open so it blends smoothly with the torso. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-6-A｜近側後腳（`side_leg_near`；`side_leg_far` 由腳本壓暗衍生）— 灰階毛底

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_leg_near__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_leg_near__normal__fur_base.png`（另衍生 `side_leg_far__normal__fur_base.png`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY ONE isolated side-profile cat HIND LEG facing RIGHT (plump rounded thigh at the top, subtle feline hock/ankle bend curving slightly backward, lower leg and cute rounded paw pointing right as one continuous piece, ready for hip-pivot rotation and Rive Mesh knee/ankle bending), matching the proportions and soft hand-drawn colored-pencil / dry-pastel fur texture of ANCHOR_02_side_walk_normal_grayscale.png and mom_exotic_cream.jpg. STRICT ANATOMY EXCLUSIONS: ONLY this single hind leg; NO torso, NO tail, NO second leg. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border. Centered vertically on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-6-B｜近側後腳（`side_leg_near`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_leg_near__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_leg_near__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_leg_near__normal__linework.png`（另衍生 `side_leg_far__normal__linework.png`）

```text
Using the uploaded grayscale side hind cat leg (side_leg_near__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate thigh/hock/paw contour, cute toe-division lines on the paw, and subtle fur tufts in warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. Keep the top hip attachment edge light/open so it blends smoothly with the torso. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-7-A｜側面尾巴（`side_tail`，2026-12-22 v2 改為粗短蓬鬆無虎斑版）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `docs/art-references/mom_exotic_cream.jpg`
- **存檔：** `art-assets/batches/batch-292-stage1/side_tail__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_tail__normal__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated fluffy, PLUMP, THICK, SHORT-TO-MEDIUM UPRIGHT S-CURVED CAT TAIL extracted directly from the left side of ANCHOR_02_side_walk_normal_grayscale.png.
CRITICAL SHAPE & PROPORTION MATCH:
- Must be the EXACT same plump, thick, fluffy upright-curving silhouette as the tail in ANCHOR_02_side_walk_normal_grayscale.png (rounded tail base at the lower-right, curving smoothly UPWARD with a thick fluffy plume curving gently to the upper-left tip — NOT a thin long horizontal tail!).
CRITICAL COLOR & TEXTURE RULES:
- SOLID UNIFORM NEUTRAL GRAYSCALE FUR ONLY (#A8A8A8 to #EFEFEF, 0% saturation) with soft subtle volume shading.
- STRICTLY NO TABBY STRIPES, NO BANDS, NO RINGS, NO SPOTS on the tail (must be clean solid-tone grayscale fur so the game compositor can tint any coat color/pattern).
- NO dark outline border around the outer edge (soft fluffy fur-hair silhouette edge only).
- ONLY the isolated tail; NO body, NO legs, NO head.
- Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-7-B｜側面尾巴（`side_tail`，v2）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_tail__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_tail__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_tail__normal__linework.png`

```text
Using the uploaded grayscale upright plump cat tail (side_tail__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer tail contour and soft fluffy fur wisps in light, fine warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. Keep the lower-right attachment base open/light so it blends behind the torso. NO heavy dark outlines, NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-8-A｜側面眼睛虹膜底（`side_eye_iris`）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `assets/cats/exotic_flat_face/eye_iris__standard__base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_eye_iris__normal__base.png`
- **入庫目標：** `assets/cats/side_walk/side_eye_iris__normal__base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY ONE isolated cute slightly-oval 3/4 side-profile CAT EYE IRIS facing RIGHT (soft storybook watercolor/colored-pencil iris gradient with vertical cat pupil and crisp bright white catchlight highlight, matching the style of mom_exotic_cream.jpg and eye_iris__standard__base.png). STRICT COLOR & RENDERING RULES: Neutral grayscale iris base (#707070 to #E8E8E8) with dark pupil and pure white highlight so the game compositor can tint any eye color cleanly. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO fur, NO face, NO eyelid, NO text.
```

#### 2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_eye_expr_sheet__normal__linework.png`
- **入庫目標：** 腳本四等分切出並縮放至 1024×1024：
  - `assets/cats/side_walk/side_eye_open__normal__linework.png`（左上）
  - `assets/cats/side_walk/side_eye_closed__normal__linework.png`（右上）
  - `assets/cats/side_walk/side_mouth_closed__normal__linework.png`（左下）
  - `assets/cats/side_walk/side_mouth_open__normal__linework.png`（右下）

```text
Generate a 1024x1024 square 2D game facial linework sprite sheet neatly arranged in a clean 2x2 invisible grid (NO grid lines, NO borders, NO labels/text) for a right-facing 3/4 side-profile storybook cat matching mom_exotic_cream.jpg's delicate warm dark-brown (#3A281E) colored-pencil linework:
- Top-left quadrant: open side-profile cat eye socket outline (upper/lower lash curve only, empty white center for iris).
- Top-right quadrant: gently closed blinking/relaxed side-profile cat eye arc line.
- Bottom-left quadrant: cute small closed smiling side-profile cat mouth ("w" half-curve) with 3 delicate whisker strokes.
- Bottom-right quadrant: cute small open happy/meowing side-profile cat mouth outline with 3 delicate whisker strokes.
STRICT RENDERING RULES: Warm dark-brown (#3A281E) fine colored-pencil lines ONLY on 100% pure solid flat white background (#FFFFFF). NO fur, NO head outline, NO color fill, NO gray shading, NO grid lines, NO text.
```

---

### Step 3｜C 組：灰塵特效（可選，優先以 Rive 向量製作）

#### 3-1（可選）｜落地／起跳灰塵（`fx_dust_puff`）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **存檔：** `art-assets/batches/batch-292-stage1/fx_dust_puff__default__base.png`
- **入庫目標：** `assets/cats/side_walk/fx_dust_puff__default__base.png`

```text
Generate a 1024x1024 square 2D game VFX sprite: a single soft, fluffy storybook dust puff cloud (gentle hand-drawn dry-pastel / watercolor puff with soft feathered edges, warm light cream-gray #E8E3DC to #D5CEC4) suitable for cat jump takeoff and landing dust animation in Rive (scale + opacity fade). NO hard dark outline, NO face, NO sparkles. Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO checkerboard, NO text.
```

---

### 驗收與後續銜接

1. **階段 1 生圖完成條件：** PO 於交接區 `art-assets/batches/batch-292-stage1/` 存齊上述 0-0、1-0～1-3（含 2026-12-22 追加之 `1-0-A/B` `pose_turn_15`）、2-1～2-8（共 1 基準貓 ＋ 24 張生圖 ＝ 25 張；3-1 可選）後，通知總指揮執行批次品質檢查與總覽圖（`preview-batch-292-stage1.png`）產出。
2. **階段 1 進 Rive 驗證（銜接 #292）：** 拆層去背＋腳本衍生 `side_arm_far`／`side_leg_far` 後，先進 Rive 跑 0.35× 慢動作目視確認轉身順暢度與步態。
3. **階段 2（另行啟動）：** 確認定案輪廓後補齊花色 mask（原訂 26 張，2026-12-22 依 D11 追加 `pose_turn_15` 5 張後合計 31 張，詳見第十三章 `#314`）。

### 追加定稿 Prompt（來源：#313 Comment #3）

### 追加第 4 張轉身橋接中間幀 `pose_turn_15`（`1-0-A` / `1-0-B`）與 `side_tail` v2 重抽 Prompt（比照 #308 格式留存，Part of #292）

因 PO 目視 `turn-4-frames.png` 發現第 1 格（正面 `0°`）到第 2 格（`pose_turn_34` 約 `55°`）剪影跳動過大，依 #292 風險備註於兩者間補入第 4 張中間幀 `pose_turn_15`（約 `20°～25°` 剛起步微轉）；並補錄已重抽之粗短蓬鬆無虎斑 `side_tail` v2 Prompt 以確保完整可追溯。

---

#### 1-0-A｜20°～25° 剛起步微轉（`pose_turn_15`）— 灰階毛底

- **上傳 1：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_34__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__fur_base.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_15__fur_base.png`

```text
Generate a 1024x1024 square 2D game animation in-between pose: the EXACT same chubby storybook cat strictly halfway between ANCHOR_01_master_grayscale_cat.jpg (0-degree front sit) and body_torso__pose_turn_34__fur_base.png (55-degree turn).
CRITICAL SILHOUETTE & ANGLE (20–25 DEGREE SUBTLE TURN):
- Body is STILL mostly facing front-right (rotated ONLY about 20 to 25 degrees to the right — NOT a horizontal side view yet! Keep the compact, plump, upright-to-slightly-leaning silhouette much closer in width to ANCHOR_01 than to a full side profile).
- Posture: just beginning to rise and shift weight from the front sitting pose; broad fluffy front chest still mostly facing front-right; head turned gently ~25–30 degrees to the right looking forward-right; both front paws grounded/starting to shift slightly right; hind haunches just starting to peek on the left; tail tip barely peeking gently low behind the lower-left (NOT raised high yet).
- Foot baseline must stay strictly aligned with ANCHOR_01 and pose_turn_34 (no jumping up or shrinking).
STRICT COLOR & RENDERING RULES:
- STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), matching the exact soft hand-drawn colored-pencil and dry-pastel fur brush texture of the references.
- NO pure black, NO heavy dark outline border around the outer edge (soft fluffy fur-hair silhouette edge only).
- Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 1-0-B｜20°～25° 剛起步微轉（`pose_turn_15`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/body_torso__pose_turn_15__linework.png`
- **入庫目標：** `assets/cats/poses/body_torso__pose_turn_15__linework.png`

```text
Using the uploaded grayscale 20-degree subtly turning cat (body_torso__pose_turn_15__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour, ears, cute front-right facial features (eyes, nose, mouth, whiskers), front paw lines, and soft fluffy fur tuft strokes in light fine warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg's delicate stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO heavy dark outlines, NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

#### 2-7-A（v2 重抽，已完成）｜粗短蓬鬆無虎斑側面尾（`side_tail`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `docs/art-references/mom_exotic_cream.jpg`
- **存檔：** `art-assets/batches/batch-292-stage1/side_tail__normal__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_tail__normal__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated fluffy, PLUMP, THICK, SHORT-TO-MEDIUM UPRIGHT S-CURVED CAT TAIL extracted directly from the left side of ANCHOR_02_side_walk_normal_grayscale.png.
CRITICAL SHAPE & PROPORTION MATCH:
- Must be the EXACT same plump, thick, fluffy upright-curving silhouette as the tail in ANCHOR_02_side_walk_normal_grayscale.png (rounded tail base at the lower-right, curving smoothly UPWARD with a thick fluffy plume curving gently to the upper-left tip — NOT a thin long horizontal tail!).
CRITICAL COLOR & TEXTURE RULES:
- SOLID UNIFORM NEUTRAL GRAYSCALE FUR ONLY (#A8A8A8 to #EFEFEF, 0% saturation) with soft subtle volume shading.
- STRICTLY NO TABBY STRIPES, NO BANDS, NO RINGS, NO SPOTS on the tail (must be clean solid-tone grayscale fur so the game compositor can tint any coat color/pattern).
- NO dark outline border around the outer edge (soft fluffy fur-hair silhouette edge only).
- ONLY the isolated tail; NO body, NO legs, NO head.
- Centered on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO checkerboard, NO text.
```

#### 2-7-B（v2 重抽，已完成）｜粗短蓬鬆側面尾（`side_tail`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/side_tail__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage1/side_tail__normal__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_tail__normal__linework.png`

```text
Using the uploaded grayscale upright plump cat tail (side_tail__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer tail contour and soft fluffy fur wisps in light, fine warm dark-brown hand-drawn colored-pencil (#3A281E) matching mom_exotic_cream.jpg—100% pixel-aligned without moving or resizing. Keep the lower-right attachment base open/light so it blends behind the torso. NO heavy dark outlines, NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

---

<a id="sec-314"></a>

## 十三、#314｜側面走路＋轉身切換 階段 2 花色 Mask 補完（`batch-292-stage2-masks`，31 張，Part of #292）

- **來源 Issue：** [#314](https://github.com/blissjoy/shinuan/issues/314)（狀態：`CLOSED`）

### [SHINUAN-ART-SIDEWALK-02] 側面走路＋轉身切換 階段 2 花色 Mask 補完規格與 Prompt 清單（31 檔，Part of #292）

- **狀態：** `READY`（階段 1 `#313`＋`#316` 已透過 PR `#318` 合併進 `master`，前置條件已滿足）
- **母單：** #292（側面走路＋正面↔側面轉身切換，Phase C）
- **前置單：** #313（階段 1 生圖，已結案）、#316（階段 1 正式入庫與資產登錄，已結案）
- **基準 SHA：** `4d920bf6b0babfba492b950de03fa3a259c7f163`（`master`，Master PRD v2.1.33，PR `#318` 合併點）
- **規格更新（2026-12-23）：** 階段 1 依 D11 追加第 4 張轉身過渡幀 `pose_turn_15`，本單由原估 26 張同步擴充為 **6 個 Slot 共 31 張花色 Mask**（全案達成 31 階段 1 檔 ＋ 31 階段 2 mask ＝ 62 檔正式 PNG）。
- **角色分工：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`

---

### 0. 共用規則、路徑約定與 Mask 規格

1. **格式與像素規範（對齊 `scripts/art-pipeline/algorithms.mjs` `processBlackMask` 與 `TintPlan.kt`）：**
   - **生圖原圖（`raw`）：** `1024×1024`（1:1 正方形），**100% 純黑背景 `#000000`**，花紋區域繪製為**純白 `#FFFFFF`（柔邊手繪水彩／色鉛筆過渡灰階）**；不可有任何外框線、不可有灰霧背景、不可畫出參考圖 `fur_base` 輪廓之外。
   - **正式入庫檔（`cutouts` / Repo）：** 經 `processBlackMask` 後處理為 `1024×1024` RGBA 8-bit PNG（`colorType: 6`），所有可見像素 RGB 統一 `#FFFFFF`、Alpha 由亮度映射，並與對應 `fur_base` 的 Alpha 交集裁切（零溢邊）；`calico_patch_a` 與 `calico_patch_b` 強制互斥不重疊。
2. **轉身連貫性原則（正面 0° → `pose_turn_15` ~25° → `pose_turn_34` ~55° → `pose_turn_profile` 90° → `pose_side_crouch` 90° → 側面站立 `side_torso`＋`side_head`）：**
   - 同一隻貓一律**朝右轉身**，所有花紋隨身體向右轉動自然平移（左半身與背部條紋／色塊隨角度逐漸轉向畫面左側，右臉頰與胸口保持連貫，不得突然左右對調）。
   - 每張生圖**必須上傳對應的階段 1 定案 `fur_base` PNG 作為 pixel-locked 輪廓參考圖**，禁止憑空重畫貓咪外型。
3. **路徑對照（依 PO 2026-12-23 指示明列完整 path+filename）：**
   - **參考母片目錄（階段 1 定案 `fur_base`）：** `art-assets/batches/batch-292-stage1/cutouts/`
   - **階段 2 生圖原圖暫存（`raw`）：** `art-assets/batches/batch-292-stage2/raw/<filename>`
   - **階段 2 後處理正式 PNG（`cutouts`）：** `art-assets/batches/batch-292-stage2/cutouts/<filename>`
   - **最終 Repo 入庫目錄：**
     - A 組（20 檔）：`assets/cats/poses/<filename>`
     - B 組（11 檔）：`assets/cats/side_walk/<filename>`
4. **產製路徑彈性：** 本清單同時適用於「AI 逐張圖生圖＋`processBlackMask`」與「程序化遮罩腳本初版＋局部 AI 補強」；無論採何種方式產製，最終皆須輸出至同一 `cutouts` 路徑並通過 7 花色總覽圖目視驗收。

---

### 1. 階段 2 花色 Mask 總覽表（6 Slots 共 31 檔）

| 編號 | Slot | 參考母片（`fur_base` 完整路徑） | 生圖原圖路徑（`raw`） | 最終入庫路徑（Repo 完整路徑） |
|---|---|---|---|---|
| M-1-1 | `pose_turn_15` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_15__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_tabby_mackerel.png` | `assets/cats/poses/body_torso__pose_turn_15__mask_tabby_mackerel.png` |
| M-1-2 | `pose_turn_15` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_15__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_bicolor_tuxedo.png` | `assets/cats/poses/body_torso__pose_turn_15__mask_bicolor_tuxedo.png` |
| M-1-3 | `pose_turn_15` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_15__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_calico_patch_a.png` | `assets/cats/poses/body_torso__pose_turn_15__mask_calico_patch_a.png` |
| M-1-4 | `pose_turn_15` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_15__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_calico_patch_b.png` | `assets/cats/poses/body_torso__pose_turn_15__mask_calico_patch_b.png` |
| M-1-5 | `pose_turn_15` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_15__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_starry_rare.png` | `assets/cats/poses/body_torso__pose_turn_15__mask_starry_rare.png` |
| M-2-1 | `pose_turn_34` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_34__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_tabby_mackerel.png` | `assets/cats/poses/body_torso__pose_turn_34__mask_tabby_mackerel.png` |
| M-2-2 | `pose_turn_34` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_34__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_bicolor_tuxedo.png` | `assets/cats/poses/body_torso__pose_turn_34__mask_bicolor_tuxedo.png` |
| M-2-3 | `pose_turn_34` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_34__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_calico_patch_a.png` | `assets/cats/poses/body_torso__pose_turn_34__mask_calico_patch_a.png` |
| M-2-4 | `pose_turn_34` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_34__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_calico_patch_b.png` | `assets/cats/poses/body_torso__pose_turn_34__mask_calico_patch_b.png` |
| M-2-5 | `pose_turn_34` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_34__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_starry_rare.png` | `assets/cats/poses/body_torso__pose_turn_34__mask_starry_rare.png` |
| M-3-1 | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_profile__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_tabby_mackerel.png` | `assets/cats/poses/body_torso__pose_turn_profile__mask_tabby_mackerel.png` |
| M-3-2 | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_profile__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_bicolor_tuxedo.png` | `assets/cats/poses/body_torso__pose_turn_profile__mask_bicolor_tuxedo.png` |
| M-3-3 | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_profile__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_calico_patch_a.png` | `assets/cats/poses/body_torso__pose_turn_profile__mask_calico_patch_a.png` |
| M-3-4 | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_profile__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_calico_patch_b.png` | `assets/cats/poses/body_torso__pose_turn_profile__mask_calico_patch_b.png` |
| M-3-5 | `pose_turn_profile` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_profile__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_starry_rare.png` | `assets/cats/poses/body_torso__pose_turn_profile__mask_starry_rare.png` |
| M-4-1 | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_side_crouch__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_tabby_mackerel.png` | `assets/cats/poses/body_torso__pose_side_crouch__mask_tabby_mackerel.png` |
| M-4-2 | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_side_crouch__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_bicolor_tuxedo.png` | `assets/cats/poses/body_torso__pose_side_crouch__mask_bicolor_tuxedo.png` |
| M-4-3 | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_side_crouch__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_calico_patch_a.png` | `assets/cats/poses/body_torso__pose_side_crouch__mask_calico_patch_a.png` |
| M-4-4 | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_side_crouch__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_calico_patch_b.png` | `assets/cats/poses/body_torso__pose_side_crouch__mask_calico_patch_b.png` |
| M-4-5 | `pose_side_crouch` | `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_side_crouch__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_starry_rare.png` | `assets/cats/poses/body_torso__pose_side_crouch__mask_starry_rare.png` |
| M-5-1 | `side_torso` | `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_tabby_mackerel.png` | `assets/cats/side_walk/side_torso__normal__mask_tabby_mackerel.png` |
| M-5-2 | `side_torso` | `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_bicolor_tuxedo.png` | `assets/cats/side_walk/side_torso__normal__mask_bicolor_tuxedo.png` |
| M-5-3 | `side_torso` | `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_calico_patch_a.png` | `assets/cats/side_walk/side_torso__normal__mask_calico_patch_a.png` |
| M-5-4 | `side_torso` | `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_calico_patch_b.png` | `assets/cats/side_walk/side_torso__normal__mask_calico_patch_b.png` |
| M-5-5 | `side_torso` | `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_starry_rare.png` | `assets/cats/side_walk/side_torso__normal__mask_starry_rare.png` |
| M-6-1 | `side_head` | `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_tabby_mackerel.png` | `assets/cats/side_walk/side_head__normal__mask_tabby_mackerel.png` |
| M-6-2 | `side_head` | `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_bicolor_tuxedo.png` | `assets/cats/side_walk/side_head__normal__mask_bicolor_tuxedo.png` |
| M-6-3 | `side_head` | `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_calico_patch_a.png` | `assets/cats/side_walk/side_head__normal__mask_calico_patch_a.png` |
| M-6-4 | `side_head` | `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_calico_patch_b.png` | `assets/cats/side_walk/side_head__normal__mask_calico_patch_b.png` |
| M-6-5 | `side_head` | `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_starry_rare.png` | `assets/cats/side_walk/side_head__normal__mask_starry_rare.png` |
| M-6-6 | `side_head` | `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png` | `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_colorpoint.png` | `assets/cats/side_walk/side_head__normal__mask_colorpoint.png` |

---

### 2. 逐張生圖 Prompt 清單（完整 Path + Filename）

> **共用後綴規範（每張皆已內嵌）：** 純黑底 `#000000`、純白 `#FFFFFF` 柔邊花紋遮罩、pixel-locked 1:1 對齊上傳參考圖、無外框、無背景雜訊、1024×1024 正方形。

---

#### Slot 1：`pose_turn_15`（坐姿微右轉 ~25°，5 檔）
- **上傳參考圖：** `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_15__fur_base.png`

##### M-1-1｜`body_torso__pose_turn_15__mask_tabby_mackerel.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_tabby_mackerel.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_15__mask_tabby_mackerel.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_15__mask_tabby_mackerel.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (sitting, slightly turned ~25 degrees right). Pure solid black #000000 background and non-pattern areas. Paint ONLY the mackerel tabby stripes in pure white #FFFFFF with soft organic storybook watercolor/colored-pencil feathered edges: classic M-mark on the forehead, gentle cheek stripes, curved vertical mackerel stripes wrapping along the left flank, shoulders, upper back, and banded rings on the low-left curled tail. Keep chest center and muzzle pure black. Strict 1:1 pixel alignment with the uploaded silhouette, zero outline, zero gray fog outside the stripes, no extra body parts.
```

##### M-1-2｜`body_torso__pose_turn_15__mask_bicolor_tuxedo.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_bicolor_tuxedo.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_15__mask_bicolor_tuxedo.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_15__mask_bicolor_tuxedo.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (sitting, slightly turned ~25 degrees right). Pure solid black #000000 background and white-fur areas. Paint ONLY the tuxedo bicolor dark-coat region in pure white #FFFFFF with soft organic fur-tuft edges: cap covering the top of the head, both ears, upper cheeks, left flank, back, outer thighs, and tail; leave an inverted-V white muzzle, chin, chest bib, belly, and paws pure black #000000. Strict 1:1 pixel alignment, zero outline, no gray background noise.
```

##### M-1-3｜`body_torso__pose_turn_15__mask_calico_patch_a.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_calico_patch_a.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_15__mask_calico_patch_a.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_15__mask_calico_patch_a.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch A - primary orange/warm patch) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (sitting, turned ~25 degrees right). Pure solid black #000000 background. Paint ONLY 2 to 3 large, smooth, organic cloud-like patches in pure white #FFFFFF with soft feathered edges: one patch over the upper-left forehead and left ear, one large patch across the upper-left shoulder and mid-back, and a small patch on the upper tail base. Leave the right ear, lower-left rump, chest, belly, and paws completely pure black #000000 so Patch B has clear non-overlapping space. Strict 1:1 alignment, zero outline.
```

##### M-1-4｜`body_torso__pose_turn_15__mask_calico_patch_b.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_calico_patch_b.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_15__mask_calico_patch_b.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_15__mask_calico_patch_b.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch B - secondary dark patch, strictly non-overlapping with Patch A) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (sitting, turned ~25 degrees right). Pure solid black #000000 background. Paint ONLY 2 to 3 organic cloud-like patches in pure white #FFFFFF with soft feathered edges: one patch covering the right ear and right temple, one patch on the lower-left hip/rump, and the outer half of the tail tip. Keep the upper-left forehead, upper-left shoulder, chest, belly, and paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-1-5｜`body_torso__pose_turn_15__mask_starry_rare.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_15__mask_starry_rare.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_15__mask_starry_rare.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_15__mask_starry_rare.png`
```text
Pixel-locked coat pattern alpha mask (Starry Rare shimmer overlay) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (sitting, turned ~25 degrees right). Pure solid black #000000 background. Paint ONLY delicate, sparse storybook constellations and soft glowing stardust speckles in white/soft-gray #FFFFFF to #808080 scattered gently across the forehead, upper-left flank, back, and tail: tiny 4-point sparkles, minute dots, and very faint wispy nebula dust concentrated on the upper body. Keep overall coverage light and airy (~15% average luminance inside the body), zero outline, nothing outside the cat silhouette.
```

---

#### Slot 2：`pose_turn_34`（3/4 右轉過渡 ~55°，5 檔）
- **上傳參考圖：** `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_34__fur_base.png`

##### M-2-1｜`body_torso__pose_turn_34__mask_tabby_mackerel.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_tabby_mackerel.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_34__mask_tabby_mackerel.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_34__mask_tabby_mackerel.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (3/4 view turning right ~55 degrees, continuous from pose_turn_15). Pure solid black #000000 background. Paint ONLY mackerel tabby stripes in pure white #FFFFFF with soft watercolor/pencil feathered edges: forehead M-mark rotated 3/4 right, cheek stripes, dorsal spine stripe with 4-5 curved vertical rib stripes cascading down the visible left flank and hindquarter, and banded rings along the raised tail. Keep chest, muzzle, and lower belly pure black. Strict 1:1 alignment, zero outline.
```

##### M-2-2｜`body_torso__pose_turn_34__mask_bicolor_tuxedo.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_bicolor_tuxedo.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_34__mask_bicolor_tuxedo.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_34__mask_bicolor_tuxedo.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (3/4 view turning right ~55 degrees, continuous from pose_turn_15). Pure solid black #000000 background. Paint ONLY the tuxedo bicolor dark saddle in pure white #FFFFFF with soft organic fur edges: covering crown of head, both ears, upper back, entire upper flank/saddle, rump, and tail; leave the lower muzzle, chin, chest, lower belly, and all four paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-2-3｜`body_torso__pose_turn_34__mask_calico_patch_a.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_calico_patch_a.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_34__mask_calico_patch_a.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_34__mask_calico_patch_a.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch A, continuous from pose_turn_15) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (3/4 view turning right ~55 degrees). Pure solid black #000000 background. Paint ONLY 2 to 3 smooth organic patches in pure white #FFFFFF with soft feathered edges: upper-left crown/left ear, a prominent saddle patch over the upper shoulder and mid-back, and a small patch at the tail base. Leave the right ear, lower rump/hip, chest, belly, and paws pure black #000000 for Patch B and white fur. Strict 1:1 alignment, zero outline.
```

##### M-2-4｜`body_torso__pose_turn_34__mask_calico_patch_b.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_calico_patch_b.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_34__mask_calico_patch_b.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_34__mask_calico_patch_b.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch B, strictly non-overlapping with Patch A, continuous from pose_turn_15) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (3/4 view turning right ~55 degrees). Pure solid black #000000 background. Paint ONLY 2 to 3 smooth organic patches in pure white #FFFFFF with soft feathered edges: far-right ear/temple, a broad patch across the rear hip/rump, and the upper half of the raised tail. Keep shoulder/mid-back, left ear, chest, belly, and paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-2-5｜`body_torso__pose_turn_34__mask_starry_rare.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_34__mask_starry_rare.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_34__mask_starry_rare.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_34__mask_starry_rare.png`
```text
Pixel-locked coat pattern alpha mask (Starry Rare shimmer overlay, continuous from pose_turn_15) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (3/4 view turning right ~55 degrees). Pure solid black #000000 background. Paint ONLY delicate sparse white/soft-gray sparkles, tiny 4-point stars, and faint nebula dust drifting along the crown, upper back, left flank, and raised tail. Keep overall luminance subtle (~15% inside silhouette), zero outline, nothing outside the cat silhouette.
```

---

#### Slot 3：`pose_turn_profile`（純側面站立 90°，5 檔）
- **上傳參考圖：** `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_turn_profile__fur_base.png`

##### M-3-1｜`body_torso__pose_turn_profile__mask_tabby_mackerel.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_tabby_mackerel.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_profile__mask_tabby_mackerel.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_profile__mask_tabby_mackerel.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (full 90-degree side profile facing right, continuous from pose_turn_34). Pure solid black #000000 background. Paint ONLY mackerel tabby stripes in pure white #FFFFFF with soft feathered storybook edges: side forehead/crown stripes, two gentle cheek lines curving back from eye, continuous spine stripe along the top back with 5-6 parallel curved vertical mackerel stripes down the side torso and haunch, subtle leg bars, and 4-5 ring bands along the upright tail. Keep chin, chest, and lower belly pure black. Strict 1:1 alignment, zero outline.
```

##### M-3-2｜`body_torso__pose_turn_profile__mask_bicolor_tuxedo.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_bicolor_tuxedo.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_profile__mask_bicolor_tuxedo.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_profile__mask_bicolor_tuxedo.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (full 90-degree side profile facing right, continuous from pose_turn_34). Pure solid black #000000 background. Paint ONLY the tuxedo bicolor dark blanket in pure white #FFFFFF with soft organic fur edges: covering upper head, ears, neck, full upper back/flank saddle, rump, upper thighs, and entire tail; leave the lower muzzle, chin, chest front, underside belly, and lower socks/paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-3-3｜`body_torso__pose_turn_profile__mask_calico_patch_a.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_calico_patch_a.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_profile__mask_calico_patch_a.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_profile__mask_calico_patch_a.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch A, continuous from pose_turn_34) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (full 90-degree side profile facing right). Pure solid black #000000 background. Paint ONLY 2 to 3 smooth organic cloud-like patches in pure white #FFFFFF with soft feathered edges: one patch covering the crown and near ear, one large saddle patch over the shoulder and mid-back flank, and a small patch at the tail base. Leave the cheek/muzzle, rear rump, lower belly, chest, and legs pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-3-4｜`body_torso__pose_turn_profile__mask_calico_patch_b.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_calico_patch_b.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_profile__mask_calico_patch_b.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_profile__mask_calico_patch_b.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch B, strictly non-overlapping with Patch A, continuous from pose_turn_34) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (full 90-degree side profile facing right). Pure solid black #000000 background. Paint ONLY 2 to 3 smooth organic patches in pure white #FFFFFF with soft feathered edges: small patch near the forehead front/far ear edge, a prominent patch over the rear rump and upper hind thigh, and the upper half of the upright tail. Keep shoulder/mid-back, crown/near ear, chest, belly, and paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-3-5｜`body_torso__pose_turn_profile__mask_starry_rare.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_turn_profile__mask_starry_rare.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_turn_profile__mask_starry_rare.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_turn_profile__mask_starry_rare.png`
```text
Pixel-locked coat pattern alpha mask (Starry Rare shimmer overlay, continuous from pose_turn_34) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (full 90-degree side profile facing right). Pure solid black #000000 background. Paint ONLY delicate sparse white/soft-gray sparkles, tiny 4-point stars, and faint nebula wisps drifting along the head crown, upper back, flank, and upright tail. Keep overall coverage subtle (~15% inside silhouette), zero outline, nothing outside the cat silhouette.
```

---

#### Slot 4：`pose_side_crouch`（側面起走／蓄力微蹲 90°，5 檔）
- **上傳參考圖：** `art-assets/batches/batch-292-stage1/cutouts/body_torso__pose_side_crouch__fur_base.png`

##### M-4-1｜`body_torso__pose_side_crouch__mask_tabby_mackerel.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_tabby_mackerel.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_side_crouch__mask_tabby_mackerel.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_side_crouch__mask_tabby_mackerel.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (90-degree side profile crouched low facing right, continuous from pose_turn_profile). Pure solid black #000000 background. Paint ONLY mackerel tabby stripes in pure white #FFFFFF with soft feathered edges: forehead/crown stripes, cheek lines, spine stripe along the lowered back with 5-6 curved vertical mackerel stripes wrapping the compressed flank and crouched haunch, and banded rings on the low sweeping tail. Keep chin, chest, and belly pure black. Strict 1:1 alignment, zero outline.
```

##### M-4-2｜`body_torso__pose_side_crouch__mask_bicolor_tuxedo.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_bicolor_tuxedo.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_side_crouch__mask_bicolor_tuxedo.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_side_crouch__mask_bicolor_tuxedo.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded reference cat (90-degree side profile crouched low facing right, continuous from pose_turn_profile). Pure solid black #000000 background. Paint ONLY the tuxedo bicolor dark blanket in pure white #FFFFFF with soft organic fur edges: upper head, ears, lowered back, upper flank saddle, crouched rump, and entire tail; leave lower muzzle, chin, chest, belly underside, and paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-4-3｜`body_torso__pose_side_crouch__mask_calico_patch_a.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_calico_patch_a.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_side_crouch__mask_calico_patch_a.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_side_crouch__mask_calico_patch_a.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch A, matching pose_turn_profile placement) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (90-degree side profile crouched low facing right). Pure solid black #000000 background. Paint ONLY 2 to 3 smooth organic patches in pure white #FFFFFF with soft feathered edges: crown and near ear, large saddle patch over the shoulder and mid-back, and tail base. Leave rear rump, chest, belly, and paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-4-4｜`body_torso__pose_side_crouch__mask_calico_patch_b.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_calico_patch_b.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_side_crouch__mask_calico_patch_b.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_side_crouch__mask_calico_patch_b.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch B, strictly non-overlapping with Patch A, matching pose_turn_profile placement) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (90-degree side profile crouched low facing right). Pure solid black #000000 background. Paint ONLY 2 to 3 smooth organic patches in pure white #FFFFFF with soft feathered edges: far-ear/brow edge, broad patch over the crouched rear rump/haunch, and outer half of the tail. Keep shoulder/mid-back, crown/near ear, chest, belly, and paws pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-4-5｜`body_torso__pose_side_crouch__mask_starry_rare.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/body_torso__pose_side_crouch__mask_starry_rare.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/body_torso__pose_side_crouch__mask_starry_rare.png`
- **Repo 路徑：** `assets/cats/poses/body_torso__pose_side_crouch__mask_starry_rare.png`
```text
Pixel-locked coat pattern alpha mask (Starry Rare shimmer overlay, continuous from pose_turn_profile) matching the exact 1024x1024 silhouette and position of the uploaded reference cat (90-degree side profile crouched low facing right). Pure solid black #000000 background. Paint ONLY delicate sparse white/soft-gray sparkles, tiny 4-point stars, and faint nebula dust across the head crown, lowered back, flank, and tail. Keep overall luminance subtle (~15% inside silhouette), zero outline, nothing outside the silhouette.
```

---

#### Slot 5：`side_torso`（側面走路拆層軀幹零件，5 檔）
- **上傳參考圖：** `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png`

##### M-5-1｜`side_torso__normal__mask_tabby_mackerel.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_tabby_mackerel.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_torso__normal__mask_tabby_mackerel.png`
- **Repo 路徑：** `assets/cats/side_walk/side_torso__normal__mask_tabby_mackerel.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat torso part (facing right, neck/chest on right, rump on left, seamless match to pose_turn_profile). Pure solid black #000000 background. Paint ONLY mackerel tabby stripes in pure white #FFFFFF with soft feathered storybook edges: dorsal spine stripe along the upper back edge and 5-6 gently curved vertical mackerel stripes cascading down the side ribcage and flank, fading softly before the lower belly. Keep chest front and lower belly pure black. Strict 1:1 alignment, zero outline, no head/legs/tail added.
```

##### M-5-2｜`side_torso__normal__mask_bicolor_tuxedo.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_bicolor_tuxedo.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_torso__normal__mask_bicolor_tuxedo.png`
- **Repo 路徑：** `assets/cats/side_walk/side_torso__normal__mask_bicolor_tuxedo.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat torso part (facing right, neck/chest on right, rump on left, seamless match to pose_turn_profile). Pure solid black #000000 background. Paint ONLY the tuxedo bicolor dark saddle in pure white #FFFFFF with soft organic fur edges: covering the entire upper back, upper flank, and upper rump (~60-65% upper height), sweeping gently upward at the right chest so the chest front and lower belly underside remain pure black #000000. Strict 1:1 alignment, zero outline, no extra body parts.
```

##### M-5-3｜`side_torso__normal__mask_calico_patch_a.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_calico_patch_a.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_torso__normal__mask_calico_patch_a.png`
- **Repo 路徑：** `assets/cats/side_walk/side_torso__normal__mask_calico_patch_a.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch A, matching pose_turn_profile torso placement) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat torso part (facing right). Pure solid black #000000 background. Paint ONLY one large smooth organic cloud-like saddle patch in pure white #FFFFFF with soft feathered edges across the right-side shoulder and mid-back flank. Leave the rear left rump, chest front, and lower belly completely pure black #000000 so Patch B has clear non-overlapping space on the rear rump. Strict 1:1 alignment, zero outline.
```

##### M-5-4｜`side_torso__normal__mask_calico_patch_b.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_calico_patch_b.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_torso__normal__mask_calico_patch_b.png`
- **Repo 路徑：** `assets/cats/side_walk/side_torso__normal__mask_calico_patch_b.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch B, strictly non-overlapping with Patch A, matching pose_turn_profile torso placement) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat torso part (facing right). Pure solid black #000000 background. Paint ONLY one broad smooth organic patch in pure white #FFFFFF with soft feathered edges covering the rear left rump and upper hind flank, plus an optional small accent spot near the lower rear flank. Keep the right shoulder, mid-back, chest front, and lower belly pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-5-5｜`side_torso__normal__mask_starry_rare.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_torso__normal__mask_starry_rare.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_torso__normal__mask_starry_rare.png`
- **Repo 路徑：** `assets/cats/side_walk/side_torso__normal__mask_starry_rare.png`
```text
Pixel-locked coat pattern alpha mask (Starry Rare shimmer overlay) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat torso part (facing right). Pure solid black #000000 background. Paint ONLY delicate sparse white/soft-gray sparkles, tiny 4-point stars, and faint nebula wisps concentrated along the upper back and mid-flank. Keep overall coverage light and airy (~15% inside torso silhouette), zero outline, nothing outside the torso silhouette.
```

---

#### Slot 6：`side_head`（側面走路拆層頭部零件，6 檔，含 `mask_colorpoint`）
- **上傳參考圖：** `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png`

##### M-6-1｜`side_head__normal__mask_tabby_mackerel.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_tabby_mackerel.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_head__normal__mask_tabby_mackerel.png`
- **Repo 路徑：** `assets/cats/side_walk/side_head__normal__mask_tabby_mackerel.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat head part (facing right, muzzle on right, ear on top-left). Pure solid black #000000 background. Paint ONLY mackerel tabby facial stripes in pure white #FFFFFF with soft feathered storybook edges: 3-4 sleek parallel forehead/crown stripes curving back from above the eye toward the back of the head and ear base, plus 2 delicate cheek stripes sweeping back from the outer eye corner. Keep the muzzle tip, chin, and eye socket area pure black #000000. Strict 1:1 alignment, zero outline, no body/neck added.
```

##### M-6-2｜`side_head__normal__mask_bicolor_tuxedo.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_bicolor_tuxedo.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_head__normal__mask_bicolor_tuxedo.png`
- **Repo 路徑：** `assets/cats/side_walk/side_head__normal__mask_bicolor_tuxedo.png`
```text
Pixel-locked coat pattern alpha mask matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat head part (facing right, muzzle on right, ear on top-left). Pure solid black #000000 background. Paint ONLY the tuxedo bicolor dark hood/cap in pure white #FFFFFF with soft organic fur edges: covering the ear, back of head, crown, forehead, and upper cheek down past the eye level; leave the rounded muzzle, nose bridge lower tip, chin, and lower jaw pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-6-3｜`side_head__normal__mask_calico_patch_a.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_calico_patch_a.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_head__normal__mask_calico_patch_a.png`
- **Repo 路徑：** `assets/cats/side_walk/side_head__normal__mask_calico_patch_a.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch A, matching pose_turn_profile head placement) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat head part (facing right). Pure solid black #000000 background. Paint ONLY one smooth organic cap patch in pure white #FFFFFF with soft feathered edges covering the near ear, upper crown, and upper-back of the head. Leave the forehead front, muzzle, cheek, and chin pure black #000000 so Patch B and white face remain clean. Strict 1:1 alignment, zero outline.
```

##### M-6-4｜`side_head__normal__mask_calico_patch_b.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_calico_patch_b.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_head__normal__mask_calico_patch_b.png`
- **Repo 路徑：** `assets/cats/side_walk/side_head__normal__mask_calico_patch_b.png`
```text
Pixel-locked coat pattern alpha mask (Calico Patch B, strictly non-overlapping with Patch A, matching pose_turn_profile head placement) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat head part (facing right). Pure solid black #000000 background. Paint ONLY a small smooth organic accent patch in pure white #FFFFFF with soft feathered edges on the front brow/temple just above the eye and/or lower-back cheek edge, leaving a clear gap from Patch A on the near ear and crown, and keeping muzzle/chin pure black #000000. Strict 1:1 alignment, zero outline.
```

##### M-6-5｜`side_head__normal__mask_starry_rare.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_starry_rare.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_head__normal__mask_starry_rare.png`
- **Repo 路徑：** `assets/cats/side_walk/side_head__normal__mask_starry_rare.png`
```text
Pixel-locked coat pattern alpha mask (Starry Rare shimmer overlay) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat head part (facing right). Pure solid black #000000 background. Paint ONLY delicate sparse white/soft-gray sparkles, tiny 4-point stars, and faint nebula dust gently scattered across the crown, temple, and back of the head. Keep muzzle and eye area uncluttered, overall luminance subtle (~15% inside head silhouette), zero outline.
```

##### M-6-6｜`side_head__normal__mask_colorpoint.png`
- **Raw 存檔路徑：** `art-assets/batches/batch-292-stage2/raw/side_head__normal__mask_colorpoint.png`
- **Cutout 路徑：** `art-assets/batches/batch-292-stage2/cutouts/side_head__normal__mask_colorpoint.png`
- **Repo 路徑：** `assets/cats/side_walk/side_head__normal__mask_colorpoint.png`
```text
Pixel-locked coat pattern alpha mask (Siamese/Ragdoll Colorpoint facial mask and ear points) matching the exact 1024x1024 silhouette and position of the uploaded isolated side-view cat head part (facing right, muzzle on right, ear on top-left). Pure solid black #000000 background. Paint ONLY the soft airbrushed colorpoint zones in pure white #FFFFFF with very smooth, wide feathered radial gradients fading smoothly into pure black: (1) an oval facial mask concentrated on the right muzzle, nose, and around the eye area, fading softly toward the cheek and forehead; (2) the upper ear triangle fading smoothly down into the ear base. Keep the back of the head, crown center, and neck edge pure black #000000. Strict 1:1 alignment, zero outline.
```

---

### 3. 驗收條件

1. **像素與格式：** 31 張正式 PNG 均為 `1024×1024` RGBA 8-bit PNG（`colorType: 6`）、可見像素 RGB 均為 `#FFFFFF`、嚴格裁切於對應 `fur_base` 輪廓內零溢邊、`calico_patch_a` / `calico_patch_b` 互斥不重疊。
2. **視覺總覽驗收（PO 核可）：** 產出 7 花色合成預覽總覽圖（`solid`、`tabby_mackerel`、`bicolor_tuxedo`、`calico`、`tortoiseshell`、`colorpoint`、`starry_rare`），確認正面→轉身→側面斑紋位置連貫不跳位。
3. **工程入庫與守門：**
   - 更新 `assets/cats/poses/manifest.json`（57 → 77 檔）與 `assets/cats/side_walk/manifest.json`（23 → 34 檔）。
   - 更新 `assets/registry/poses.registry.json`、`assets/registry/side_walk.registry.json`、`assets/registry/index.json`（正式 PNG 331 → 362，登錄總數 345 → 376）。
   - 更新 `apps/android-vertical-slice/src/compose/parts-assets.ts`（補上 20 張 pose mask static require）與對應單元測試斷言。
   - `corepack pnpm typecheck`、`corepack pnpm test`、`node scripts/check-shinuan-integrity.mjs`、`corepack pnpm art:verify` 全部退出碼 0。

---

<a id="sec-331"></a>

## 十四、#331｜側面走路全品種變體補圖（`batch-292-stage3-variants`，28 張，Part of #292）

- **來源 Issue：** [#331](https://github.com/blissjoy/shinuan/issues/331)（狀態：`CLOSED`）

### [SHINUAN-ART-SIDEWALK-03-ART] 側面走路全品種變體補圖（28 張）生圖規格與 Gemini Prompt 清單（Part of #292）

- **母單：** #292（側面走路＋正面↔側面轉身切換，Phase C）
- **前置資產單：** #313（階段 1 `normal` 31 檔，已合併）、#314（階段 2 花色 mask 31 檔，已合併）
- **裁定依據：** `D-SW03-07`（「全部的貓都要可以側臉才對」）、`D-SW03-08`（AI Manager 盤點缺圖清單 v2 共 28 張，Gemini 產製 Prompt 與生圖）
- **基準 SHA：** `f0fb9c9`（`origin/master`，Master PRD v2.1.34）
- **角色分工：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`
  角色變更：產圖=Gemini（PO 確認後分批生圖）

---

### 0. 共用生圖規則與路徑約定（比照 #313）

1. **畫布與格式：** 全部 `1024×1024`（1:1 正方形）、**100% 純白底 `#FFFFFF`**（不需綠幕）；入庫前統一去背並轉為 RGBA 8-bit PNG（`colorType: 6`）。
2. **方向與對齊：** 一律**朝右（facing right）**，朝左由 Rive `scaleX = -1` 鏡像共用；畫風、毛流筆觸、線條粗細（`#3A281E` 暖深棕細色鉛筆線稿）與 #313 已入庫之 `normal` 側面零件完全一致。
3. **A/B 兩段分離法（沿用 #313 驗證流程）：**
   - **A 段（`fur_base` 灰階毛底）：** 上傳 `ANCHOR_02_side_walk_normal_grayscale.png` 與對應 `normal` 零件；純中性灰階（0% 飽和度，`#969696`～`#EFEFEF`），無純黑、無外框線、無地面陰影。
   - **B 段（`linework` 純線稿）：** 上傳 `mom_exotic_cream.jpg`（線條風格基準）與剛通過的同組 A 段 `fur_base`（pixel-locked 輪廓鎖定），僅描 warm dark-brown `#3A281E` 細色鉛筆線稿，內部與背景全純白 `#FFFFFF`。
4. **無耳頭鐵律（重要）：** 本批 3 種新側面頭（`chubby_round`、`flat_face`、`square_muzzle`）一律**不含任何耳朵（NO EARS）**，頭頂保持圓順完整，以供 4 種耳型自由組合不穿幫。
5. **免生圖項目（由程式處理）：** 花色 mask（所有新頭／新身體／新耳／四肢）、遠側短腿（`side_arm_far__short_legs`、`side_leg_far__short_legs` 由近側壓暗）、4 張轉身圖裁頭接新頭。
6. **路徑對照規則：**
   - **上傳（參考原圖，已驗證本機存在）：** `docs/art-references/mom_exotic_cream.jpg`、`art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png` 與 `art-assets/batches/batch-292-stage1/cutouts/...`
   - **存檔（本批次生圖存放路徑）：** `art-assets/batches/batch-292-stage3-variants/<filename>`
   - **入庫目標（Repo 相對路徑）：** `assets/cats/side_walk/<filename>`

---

### 補圖資產總覽（共 28 張生圖）

| 進度 | 編號 | Slot | 存檔路徑（本機完整 path + filename） | 入庫目標（Repo 相對路徑） | 來源 |
|---|---|---|---|---|---|
| ✅ | 1-1-A | `side_head__chubby_round` | `art-assets/batches/batch-292-stage3-variants/side_head__chubby_round__fur_base.png` | `assets/cats/side_walk/side_head__chubby_round__fur_base.png` | Gemini |
| ✅ | 1-1-B | `side_head__chubby_round` | `art-assets/batches/batch-292-stage3-variants/side_head__chubby_round__linework.png` | `assets/cats/side_walk/side_head__chubby_round__linework.png` | Gemini |
| ✅ | 1-2-A | `side_head__flat_face` | `art-assets/batches/batch-292-stage3-variants/side_head__flat_face__fur_base.png` | `assets/cats/side_walk/side_head__flat_face__fur_base.png` | Gemini |
| ✅ | 1-2-B | `side_head__flat_face` | `art-assets/batches/batch-292-stage3-variants/side_head__flat_face__linework.png` | `assets/cats/side_walk/side_head__flat_face__linework.png` | Gemini |
| ✅ | 1-3-A | `side_head__square_muzzle` | `art-assets/batches/batch-292-stage3-variants/side_head__square_muzzle__fur_base.png` | `assets/cats/side_walk/side_head__square_muzzle__fur_base.png` | Gemini |
| ✅ | 1-3-B | `side_head__square_muzzle` | `art-assets/batches/batch-292-stage3-variants/side_head__square_muzzle__linework.png` | `assets/cats/side_walk/side_head__square_muzzle__linework.png` | Gemini |
| ✅ | 2-1-A | `side_ear_near__small_round` | `art-assets/batches/batch-292-stage3-variants/side_ear_near__small_round__fur_base.png` | `assets/cats/side_walk/side_ear_near__small_round__fur_base.png` | Gemini |
| ✅ | 2-1-B | `side_ear_near__small_round` | `art-assets/batches/batch-292-stage3-variants/side_ear_near__small_round__linework.png` | `assets/cats/side_walk/side_ear_near__small_round__linework.png` | Gemini |
| ✅ | 2-2-A | `side_ear_far__small_round` | `art-assets/batches/batch-292-stage3-variants/side_ear_far__small_round__fur_base.png` | `assets/cats/side_walk/side_ear_far__small_round__fur_base.png` | Gemini |
| ✅ | 2-2-B | `side_ear_far__small_round` | `art-assets/batches/batch-292-stage3-variants/side_ear_far__small_round__linework.png` | `assets/cats/side_walk/side_ear_far__small_round__linework.png` | Gemini |
| ✅ | 2-3-A | `side_ear_near__tufted_large` | `art-assets/batches/batch-292-stage3-variants/side_ear_near__tufted_large__fur_base.png` | `assets/cats/side_walk/side_ear_near__tufted_large__fur_base.png` | Gemini |
| ✅ | 2-3-B | `side_ear_near__tufted_large` | `art-assets/batches/batch-292-stage3-variants/side_ear_near__tufted_large__linework.png` | `assets/cats/side_walk/side_ear_near__tufted_large__linework.png` | Gemini |
| ✅ | 2-4-A | `side_ear_far__tufted_large` | `art-assets/batches/batch-292-stage3-variants/side_ear_far__tufted_large__fur_base.png` | `assets/cats/side_walk/side_ear_far__tufted_large__fur_base.png` | Gemini |
| ✅ | 2-4-B | `side_ear_far__tufted_large` | `art-assets/batches/batch-292-stage3-variants/side_ear_far__tufted_large__linework.png` | `assets/cats/side_walk/side_ear_far__tufted_large__linework.png` | Gemini |
| ✅ | 2-5-A | `side_ear_near__folded_tip` | `art-assets/batches/batch-292-stage3-variants/side_ear_near__folded_tip__fur_base.png` | `assets/cats/side_walk/side_ear_near__folded_tip__fur_base.png` | Gemini |
| ✅ | 2-5-B | `side_ear_near__folded_tip` | `art-assets/batches/batch-292-stage3-variants/side_ear_near__folded_tip__linework.png` | `assets/cats/side_walk/side_ear_near__folded_tip__linework.png` | Gemini |
| ✅ | 2-6-A | `side_ear_far__folded_tip` | `art-assets/batches/batch-292-stage3-variants/side_ear_far__folded_tip__fur_base.png` | `assets/cats/side_walk/side_ear_far__folded_tip__fur_base.png` | Gemini |
| ✅ | 2-6-B | `side_ear_far__folded_tip` | `art-assets/batches/batch-292-stage3-variants/side_ear_far__folded_tip__linework.png` | `assets/cats/side_walk/side_ear_far__folded_tip__linework.png` | Gemini |
| ✅ | 3-1-B | `side_eye_open__almond` | `art-assets/batches/batch-292-stage3-variants/side_eye_open__almond__linework.png` | `assets/cats/side_walk/side_eye_open__almond__linework.png` | Gemini |
| ✅ | 3-2-B | `side_eye_open__droopy_cute` | `art-assets/batches/batch-292-stage3-variants/side_eye_open__droopy_cute__linework.png` | `assets/cats/side_walk/side_eye_open__droopy_cute__linework.png` | Gemini |
| ✅ | 4-1-A | `side_torso__large_fluffy` | `art-assets/batches/batch-292-stage3-variants/side_torso__large_fluffy__fur_base.png` | `assets/cats/side_walk/side_torso__large_fluffy__fur_base.png` | Gemini |
| ✅ | 4-1-B | `side_torso__large_fluffy` | `art-assets/batches/batch-292-stage3-variants/side_torso__large_fluffy__linework.png` | `assets/cats/side_walk/side_torso__large_fluffy__linework.png` | Gemini |
| ✅ | 4-2-A | `side_torso__giant_fluffy` | `art-assets/batches/batch-292-stage3-variants/side_torso__giant_fluffy__fur_base.png` | `assets/cats/side_walk/side_torso__giant_fluffy__fur_base.png` | Gemini |
| ✅ | 4-2-B | `side_torso__giant_fluffy` | `art-assets/batches/batch-292-stage3-variants/side_torso__giant_fluffy__linework.png` | `assets/cats/side_walk/side_torso__giant_fluffy__linework.png` | Gemini |
| ✅ | 5-1-A | `side_arm_near__short_legs` | `art-assets/batches/batch-292-stage3-variants/side_arm_near__short_legs__fur_base.png` | `assets/cats/side_walk/side_arm_near__short_legs__fur_base.png` | Gemini |
| ✅ | 5-1-B | `side_arm_near__short_legs` | `art-assets/batches/batch-292-stage3-variants/side_arm_near__short_legs__linework.png` | `assets/cats/side_walk/side_arm_near__short_legs__linework.png` | Gemini |
| — | — | `side_arm_far__short_legs` | （免生圖，由 5-1-A/B 腳本壓暗生成） | `assets/cats/side_walk/side_arm_far__short_legs__fur_base.png` / `__linework.png` | 腳本衍生 |
| ✅ | 5-2-A | `side_leg_near__short_legs` | `art-assets/batches/batch-292-stage3-variants/side_leg_near__short_legs__fur_base.png` | `assets/cats/side_walk/side_leg_near__short_legs__fur_base.png` | Gemini |
| ✅ | 5-2-B | `side_leg_near__short_legs` | `art-assets/batches/batch-292-stage3-variants/side_leg_near__short_legs__linework.png` | `assets/cats/side_walk/side_leg_near__short_legs__linework.png` | Gemini |
| — | — | `side_leg_far__short_legs` | （免生圖，由 5-2-A/B 腳本壓暗生成） | `assets/cats/side_walk/side_leg_far__short_legs__fur_base.png` / `__linework.png` | 腳本衍生 |

---

### Step 1｜A 組：3 種側面頭（無耳，3 組 × A/B = 6 張）

#### ✅ 1-1-A｜圓胖臉側面頭（`side_head__chubby_round`，不含耳朵）— 灰階毛底（已重畫）

- **上傳 1：** `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/cutouts/side_head__flat_face__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__chubby_round__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_head__chubby_round__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: STRICT RIGHT-FACING SIDE PROFILE (90-degree side view, looking RIGHT) of a CHUBBY ROUND cat head (British Shorthair / Scottish Fold style), matching the exact right-facing profile orientation, canvas scale, and soft plush fur rendering of the two uploaded earless/side head references.
CRITICAL ANATOMY (STRICT SIDE PROFILE — NEVER FRONT VIEW):
- Smooth rounded back of the head on the LEFT; gentle curved forehead sloping down on the RIGHT into a clearly defined short soft rounded cat muzzle/snout protruding gently to the RIGHT (longer than flat_face, slightly shorter and rounder than normal), with extra plump puffy chubby cheeks/jowls and a soft rounded chin underneath.
- DO NOT draw a front-facing round ball or a center nose dimple! The muzzle silhouette MUST clearly sit on the RIGHT outer edge in clean side profile.
- STRICTLY NO EARS AT ALL (smooth continuous rounded skull dome on top). NO eyes, NO iris, NO mouth lines, NO whiskers, NO neck body below the rounded jaw.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF, soft painterly fur volume). NO black outlines, NO linework, NO stripes/patterns, NO cast shadow.
CANVAS: 1024x1024 square, matching reference head placement, 100% pure solid white #FFFFFF background.
```

#### ✅ 1-1-B｜圓胖臉側面頭（`side_head__chubby_round`，不含耳朵）— 純線稿（已重畫）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_head__chubby_round__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__chubby_round__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_head__chubby_round__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_head__chubby_round__fur_base.png (exact same silhouette, scale, and pixel alignment, facing RIGHT).
Draw ONLY delicate hand-drawn warm dark-brown (#3A281E) organic colored-pencil outer contour line and subtle plush cheek-tuft strokes + tiny nose-bridge hint at the muzzle tip, matching mom_exotic_cream.jpg's delicate stroke weight.
STRICTLY NO EARS, NO eyes, NO mouth, NO whiskers, NO gray shading, NO color fill. Both the interior of the head and the entire background must be 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 1-2-A｜扁臉側面頭（`side_head__flat_face`，加菲極扁短吻、不含耳朵）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__flat_face__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_head__flat_face__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: side-profile PURE EXOTIC SHORTHAIR / PERSIAN FLAT-FACE (Garfield) cat head facing RIGHT, matching the exact canvas scale, neck anchor position, and soft plush fur rendering of the reference side_head__normal__fur_base.png.
CRITICAL ANATOMY (PO-locked flat-face rule): Very round domed skull, forehead dropping almost vertically on the right side, DEEP recessed nose stop aligned horizontally with the eye line (eye and nose on the same plane), ULTRA-FLAT stubby short muzzle with almost zero snout protrusion, plush rounded cheeks and soft tucked chin.
STRICTLY NO EARS AT ALL (smooth rounded skull crown with zero ears). NO eyes, NO iris, NO mouth lines, NO whiskers, NO neck body.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF, soft painterly plush fur volume). NO outlines, NO linework, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 1-2-B｜扁臉側面頭（`side_head__flat_face`，加菲極扁短吻、不含耳朵）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_head__flat_face__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__flat_face__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_head__flat_face__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_head__flat_face__fur_base.png (exact same ultra-flat forehead, deep nose-stop indentation, and plush cheek silhouette, facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line and tiny subtle fur tufts at the cheek and chin, matching mom_exotic_cream.jpg's delicate stroke weight.
STRICTLY NO EARS, NO eyes, NO mouth, NO whiskers, NO gray shading, NO color fill. Both interior and background must be 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 1-3-A｜方吻側面頭（`side_head__square_muzzle`，不含耳朵）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_head__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__square_muzzle__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_head__square_muzzle__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: side-profile SQUARE-MUZZLE cat head (Maine Coon / Norwegian Forest Cat style) facing RIGHT, matching the exact canvas scale, neck anchor position, and soft painterly fur rendering of the reference side_head__normal__fur_base.png.
CRITICAL ANATOMY: Slightly longer noble feline skull, gentle sloped forehead into a distinct strong boxy/square muzzle extending cleanly to the right, well-defined sturdy squared chin, soft fluffy ruff-cheek fur along the lower jaw. Still warm, adorable storybook proportions (not fierce or realistic).
STRICTLY NO EARS AT ALL (smooth continuous rounded skull top with zero ears). NO eyes, NO iris, NO mouth lines, NO whiskers, NO body.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF). NO outlines, NO linework, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 1-3-B｜方吻側面頭（`side_head__square_muzzle`，不含耳朵）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_head__square_muzzle__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__square_muzzle__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_head__square_muzzle__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_head__square_muzzle__fur_base.png (exact same boxy square muzzle, defined chin, and gentle forehead slope, facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line and light cheek-fur strokes, matching mom_exotic_cream.jpg's delicate stroke weight.
STRICTLY NO EARS, NO eyes, NO mouth, NO whiskers, NO gray shading, NO color fill. Both interior and background must be 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

### Step 2｜B 組：3 種側面耳型（近側耳＋遠側耳，6 組 × A/B = 12 張）

#### ✅ 2-1-A｜小圓耳・近側（`side_ear_near__small_round`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_ear_far__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__small_round__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_near__small_round__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE NEAR-SIDE SMALL ROUND cat ear (British Shorthair / Exotic style) seen from side profile facing RIGHT.
ANATOMY: Compact, short, softly rounded triangular ear with a blunt rounded tip and wide sturdy base, showing the outer-back furred surface on the left and a subtle soft inner-ear hollow curving forward-right, with a clean softly tapered bottom base for attaching onto a cat head.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #9E9E9E to #EFEFEF, soft light-gray inner hollow). NO outlines, NO linework, NO head attached, NO patterns, NO shadow.
CANVAS: 1024x1024 square, centered cleanly with generous margin matching side_ear_far__normal__fur_base.png scale, 100% pure solid white #FFFFFF background.
```

#### ✅ 2-1-B｜小圓耳・近側（`side_ear_near__small_round`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__small_round__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__small_round__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_near__small_round__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_ear_near__small_round__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer ear contour and a minimal soft inner-ear ridge + 1-2 tiny ear-tuft strokes, leaving the bottom attachment edge open/soft. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 2-2-A｜小圓耳・遠側（`side_ear_far__small_round`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_ear_far__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__small_round__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__small_round__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE FAR-SIDE SMALL ROUND cat ear (British Shorthair / Exotic style) seen behind the forehead in side profile facing RIGHT, matching the placement and scale of side_ear_far__normal__fur_base.png.
ANATOMY: Compact, short, softly rounded ear tilted slightly forward-right, slightly smaller and one value step darker neutral gray than the near ear to convey depth behind the head.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #8A8A8A to #DCDCDC). NO outlines, NO linework, NO head attached, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 2-2-B｜小圓耳・遠側（`side_ear_far__small_round`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__small_round__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__small_round__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__small_round__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_ear_far__small_round__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line and minimal inner-edge stroke. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 2-3-A｜大簇毛耳・近側（`side_ear_near__tufted_large`）— 灰階毛底（已重畫）

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/cutouts/side_ear_near__small_round__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__tufted_large__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_near__tufted_large__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE FULL NEAR-SIDE LARGE TUFTED cat ear (Maine Coon / Norwegian Forest style) seen from side profile facing RIGHT, following the exact FULL NEAR-EAR structure and wide bottom attachment base of the uploaded side_ear_near__small_round__fur_base.png (NOT a cropped far-side ear!).
CRITICAL ANATOMY:
- Complete broad furred outer ear back on the LEFT sloping down into a full, soft, wide horizontal attachment base at the bottom (matching the full near-ear base of the reference).
- Tall, upright, larger pointed ear silhouette than the reference, with prominent wispy lynx-tip fur tufts sprouting upward from the apex and fluffy feathery inner-ear furnishings along the right-facing inner opening.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF). NO outlines, NO linework, NO head attached, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, centered cleanly, 100% pure solid white #FFFFFF background.
```

#### ✅ 2-3-B｜大簇毛耳・近側（`side_ear_near__tufted_large`）— 純線稿（已重畫）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__tufted_large__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__tufted_large__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_near__tufted_large__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_ear_near__tufted_large__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line including the fine lynx-tip tufts and feathery inner ear wisps, leaving the bottom attachment edge soft/open. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 2-4-A｜大簇毛耳・遠側（`side_ear_far__tufted_large`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_ear_far__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__tufted_large__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__tufted_large__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE FAR-SIDE LARGE TUFTED cat ear (Maine Coon / Norwegian Forest style) seen behind the forehead in side profile facing RIGHT.
ANATOMY: Tall upright pointed ear with clear lynx-tip fur tufts at the tip, tilted slightly forward-right, slightly narrower and one value step darker neutral gray than the near ear to convey depth behind the head.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #888888 to #DCDCDC). NO outlines, NO linework, NO head attached, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 2-4-B｜大簇毛耳・遠側（`side_ear_far__tufted_large`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__tufted_large__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__tufted_large__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__tufted_large__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_ear_far__tufted_large__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line including the lynx-tip tuft strokes. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 2-5-A｜折耳・近側（`side_ear_near__folded_tip`）— 灰階毛底（已重畫）

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/cutouts/side_ear_near__small_round__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__folded_tip__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_near__folded_tip__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE FULL NEAR-SIDE FOLDED-TIP cat ear (Scottish Fold style) seen from side profile facing RIGHT, following the FULL NEAR-EAR outer back and soft bottom attachment base of the uploaded side_ear_near__small_round__fur_base.png (NOT a half-cropped far-side ear!).
CRITICAL ANATOMY:
- Complete furred outer ear base on the LEFT smoothly rising and then folding sharply forward and downward toward the RIGHT into a cozy, plump, rounded ear cap/flap with a soft rounded folded tip pointing downward-right and a gentle crease along the fold.
- Full clean bottom fur base so it sits directly on top of the near side of the cat's head.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF, soft shadow tucked beneath the folded flap). NO outlines, NO linework, NO head attached, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, centered cleanly, 100% pure solid white #FFFFFF background.
```

#### ✅ 2-5-B｜折耳・近側（`side_ear_near__folded_tip`）— 純線稿（已重畫）

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__folded_tip__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_near__folded_tip__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_near__folded_tip__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_ear_near__folded_tip__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil contour line showing the smooth forward-folded flap silhouette and a tiny soft fold crease. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 2-6-A｜折耳・遠側（`side_ear_far__folded_tip`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_ear_far__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__folded_tip__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__folded_tip__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE FAR-SIDE FOLDED-TIP cat ear (Scottish Fold style) seen peeking softly behind the upper forehead contour in side profile facing RIGHT.
ANATOMY: Low, compact forward-bent rounded ear cap tilted toward the right, one value step darker neutral gray than the near folded ear for depth behind the head.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #8A8A8A to #DCDCDC). NO outlines, NO linework, NO head attached, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 2-6-B｜折耳・遠側（`side_ear_far__folded_tip`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__folded_tip__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_ear_far__folded_tip__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_ear_far__folded_tip__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_ear_far__folded_tip__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line of the low folded ear cap. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

### Step 3｜C 組：2 種側面開眼線稿（2 張，無 `fur_base`）

#### ✅ 3-1-B｜杏仁眼・開眼（`side_eye_open__almond`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_eye_open__normal__linework.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_eye_open__almond__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_eye_open__almond__linework.png`

```text
Isolated 2D children's storybook colored-pencil LINEWORK ONLY modular cat part: SINGLE OPEN ALMOND-SHAPED side-profile cat eye outline (Siamese / elegant feline eye) facing RIGHT, matching the exact canvas position, size, and line weight of side_eye_open__normal__linework.png.
ANATOMY: Sleek, gently slanted almond-shaped open eye contour (outer left corner subtly lifted, inner right corner gracefully tapered), with a slightly thicker expressive warm dark-brown (#3A281E) upper eyelid lash curve and a very fine lower lid line.
CRITICAL: Draw ONLY the hollow eyelid outline in warm dark-brown (#3A281E). STRICTLY NO iris, NO pupil, NO eye color, NO highlight dot, NO shading, NO face contour. The inside of the eye and the entire background must be 100% pure solid white #FFFFFF so a separate iris layer can be composited underneath. 1024x1024 square.
```

#### ✅ 3-2-B｜垂垂萌眼・開眼（`side_eye_open__droopy_cute`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_eye_open__normal__linework.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_eye_open__droopy_cute__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_eye_open__droopy_cute__linework.png`

```text
Isolated 2D children's storybook colored-pencil LINEWORK ONLY modular cat part: SINGLE OPEN DROOPY-CUTE side-profile cat eye outline (gentle sweet innocent Ragdoll / Exotic expression) facing RIGHT, matching the exact canvas position, size, and line weight of side_eye_open__normal__linework.png.
ANATOMY: Large, soft, endearing open eye contour whose upper eyelid curves gently downward toward the outer left corner (soft droopy-cute silhouette), with warm dark-brown (#3A281E) hand-drawn upper lid curve and minimal soft lower lid line.
CRITICAL: Draw ONLY the hollow eyelid outline in warm dark-brown (#3A281E). STRICTLY NO iris, NO pupil, NO eye color, NO highlight dot, NO shading, NO face contour. The inside of the eye and the entire background must be 100% pure solid white #FFFFFF so a separate iris layer can be composited underneath. 1024x1024 square.
```

---

### Step 4｜D 組：2 種蓬鬆側面身體（2 組 × A/B = 4 張）

#### ✅ 4-1-A｜蓬鬆大身（`side_torso__large_fluffy`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_torso__large_fluffy__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_torso__large_fluffy__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: side-profile LARGE FLUFFY horizontal cat torso (Ragdoll / Persian semi-longhair style) facing RIGHT, aligned to the exact spine/pelvis anchor and canvas placement of side_torso__normal__fur_base.png.
CRITICAL ANATOMY: Fuller, noticeably fluffier plush body volume than normal, with soft cloud-like layered fur tufts along the back, fuller plush belly fur hanging slightly lower, soft rounded hindquarters, and plush neck/chest front curve ready to receive head, chest ruff, legs, and tail.
STRICTLY NO HEAD, NO EARS, NO LEGS, NO PAWS, NO TAIL. Torso mass only.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF, soft painterly gouache fur volume). NO outlines, NO linework, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 4-1-B｜蓬鬆大身（`side_torso__large_fluffy`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_torso__large_fluffy__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_torso__large_fluffy__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_torso__large_fluffy__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_torso__large_fluffy__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line with soft fluffy fur-tuft breaks along the belly and rump, matching mom_exotic_cream.jpg's delicate stroke weight.
STRICTLY NO HEAD, NO LEGS, NO TAIL, NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 4-2-A｜巨型蓬鬆身（`side_torso__giant_fluffy`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_torso__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_torso__giant_fluffy__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_torso__giant_fluffy__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: side-profile GIANT FLUFFY horizontal cat torso (Maine Coon / Norwegian Forest Cat style) facing RIGHT, aligned to the spine/pelvis anchor of side_torso__normal__fur_base.png.
CRITICAL ANATOMY: Larger-framed, slightly longer and deeper sturdy majestic torso than normal and large_fluffy, featuring a broad deep fluffy chest, long strong backline, and rich shaggy winter-coat fur tufts along the underbelly and rear flanks, while staying cozy and storybook-charming.
STRICTLY NO HEAD, NO EARS, NO LEGS, NO PAWS, NO TAIL. Torso mass only.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF). NO outlines, NO linework, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 4-2-B｜巨型蓬鬆身（`side_torso__giant_fluffy`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_torso__giant_fluffy__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_torso__giant_fluffy__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_torso__giant_fluffy__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_torso__giant_fluffy__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line with expressive shaggy fur-tuft strokes along the deep chest, underbelly, and flanks, matching mom_exotic_cream.jpg's delicate stroke weight.
STRICTLY NO HEAD, NO LEGS, NO TAIL, NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

### Step 5｜E 組：短腿四肢（近側前腳＋近側後腳，2 組 × A/B = 4 張；遠側由腳本壓暗）

#### ✅ 5-1-A｜短腿近側前腳（`side_arm_near__short_legs`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_arm_near__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_arm_near__short_legs__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_arm_near__short_legs__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE NEAR-SIDE SHORT FRONT LEG (Munchkin short_legs variant) in side profile facing RIGHT, matching the shoulder top anchor alignment and soft painterly style of side_arm_near__normal__fur_base.png.
CRITICAL ANATOMY: Adorably stubby, short, plump little front leg (~55-60% of the vertical length of side_arm_near__normal), gently curved soft shoulder top seamlessly rounded for rig pivot attachment, chubby short forearm, and a cute rounded little front paw pointing RIGHT.
STRICTLY NO TORSO, NO OTHER LEGS, NO CLAWS.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF). NO outlines, NO linework, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 5-1-B｜短腿近側前腳（`side_arm_near__short_legs`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_arm_near__short_legs__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_arm_near__short_legs__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_arm_near__short_legs__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_arm_near__short_legs__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line and 1-2 tiny soft toe-division marks on the cute little front paw, leaving the top shoulder edge soft/open for seamless attachment to the torso. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

#### ✅ 5-2-A｜短腿近側後腳（`side_leg_near__short_legs`）— 灰階毛底

- **上傳 1：** `art-assets/batches/batch-292-stage1/ANCHOR_02_side_walk_normal_grayscale.png`
- **上傳 2：** `art-assets/batches/batch-292-stage1/cutouts/side_leg_near__normal__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_leg_near__short_legs__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_leg_near__short_legs__fur_base.png`

```text
Isolated 2D children's storybook watercolor & soft gouache modular cat part: SINGLE NEAR-SIDE SHORT HIND LEG (Munchkin short_legs variant) in side profile facing RIGHT, matching the hip top anchor alignment and soft painterly style of side_leg_near__normal__fur_base.png.
CRITICAL ANATOMY: Adorably stubby, short, chunky hind leg (~55-60% of the vertical length of side_leg_near__normal), plump rounded upper thigh for hip rig attachment, compact bent hock curving backward-left, and a cute tiny rounded hind paw pointing RIGHT.
STRICTLY NO TORSO, NO TAIL, NO OTHER LEGS.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF). NO outlines, NO linework, NO patterns, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

#### ✅ 5-2-B｜短腿近側後腳（`side_leg_near__short_legs`）— 純線稿

- **上傳 1：** `docs/art-references/mom_exotic_cream.jpg`
- **上傳 2：** `art-assets/batches/batch-292-stage3-variants/side_leg_near__short_legs__fur_base.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_leg_near__short_legs__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_leg_near__short_legs__linework.png`

```text
Pixel-locked 2D storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the uploaded side_leg_near__short_legs__fur_base.png (facing RIGHT).
Draw ONLY delicate warm dark-brown (#3A281E) organic colored-pencil outer contour line and 1-2 tiny soft toe-division marks on the cute hind paw, leaving the top hip edge soft/open for seamless attachment to the torso. NO gray shading, NO color fill. Interior and background 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

### 尚未驗證假設（可能追加張數備忘）

依 AI Manager `art-gap-list.md` §四，以下 4 項待程式實測，若不成立則另行追加（不在本批 28 張內）：
1. 胖身／短腿身體用 `normal` 縮放若不自然：每種 +2 張。
2. 鼻子／鬍鬚若無法沿用正面零件：最多 +3 張。
3. 4 張轉身圖裁頭接新頭若露縫：每張姿勢 +2 張。
4. 現有 `side_head__normal` 程式裁掉近側耳若露縫：+2 張（無耳 `standard_round` 頭＋獨立近側尖耳）。

### 驗收條件

1. 28 張圖全數通過 PO 視覺驗收（組裝總覽圖 `preview-stage3-variants-grid.png` 確認各品種頭＋耳＋眼＋身體＋短腿拼裝比例與 `flat_face` 眼鼻成一線）。
2. 全數去背轉為 `1024×1024` RGBA8 PNG（`colorType: 6`），入庫至 `assets/cats/side_walk/`，並由工程端完成 `manifest.json`、`side_walk.registry.json` 與程式衍生遮罩／遠側腳接線。

---

<a id="sec-335"></a>

## 十五、#335｜房間背景重畫＋5 種家具零件化（`batch-335-room-3d`，7 張，Part of #333）

- **來源 Issue：** [#335](https://github.com/blissjoy/shinuan/issues/335)（狀態：`CLOSED`）

### [SHINUAN-ART-ROOM-01] 房間背景重畫＋5 種家具零件化（7 張｜微立體繪本風）生圖規格與 Gemini Prompt 清單（Part of #333）

- **母單：** #333（App 內的貓動作對齊懸浮窗 — 房間家具零件化，PO 裁定 `D-SW03-15`）
- **基準參考圖（本機已驗證存在）：**
  - 白天舊房間：`assets/scene/backgrounds/room_bg__warm_day.png`
  - 晚上舊房間：`assets/scene/backgrounds/room_bg__cozy_night.png`
- **風格升級方向（PO 2026-12-23 指示）：** **維持原本溫馨水彩＋暖深棕細色鉛筆繪本風格與配色，但加強微立體體積感（2.5D 繪本厚實感）**——透過內凹窗台深度、木板三面厚度與倒角、布料立體波浪摺皺、澎潤滾邊坐墊、編織地墊浮雕感與霧面陶盆弧面光影提升層次，同時嚴格遵守 #333「不畫投射到牆上或地上的影子、均勻柔光、跳台上緣水平」之工程規範。

---

### 0. 共用生圖規則與路徑約定（比照 #313／#314）

1. **座標基準與倍數：** 房間邏輯座標為 `768×1376`（左上角 `0,0`）；本批原稿一律為 **2 倍以上高解析度**。
2. **家具零件去背規則（#333 規定）：**
   - 5 張家具零件最終皆為 **透明背景 RGBA8 PNG**（物件填滿畫布並置中，邊緣乾淨）。
   - 若生圖工具無法直接輸出透明背景，請於 Prompt 鎖定 **100% 純洋紅底 `#FF00FF`**（絕對不與暖木／亞麻／植栽同色），再由去背腳本精準去背並轉為目標像素尺寸 RGBA8 PNG。
3. **零投射影／均勻柔光鐵律：**
   - 5 張零件**嚴禁畫出投射在牆上或地板上的影子，也不畫日光光束**（影子由程式統一疊加）。
   - 物件本身的立體感透過**內在體積明暗（ambient occlusion、倒角高光、布摺／木紋厚度）**與**均勻柔光**表現，不得有單側強光。
   - 圖中不得出現文字、浮水印、貓或其他多餘物件。
4. **分批產製順序（依 #333 規定）：**
   - **Step 1（先產 2 張驗收比例與立體畫風）：** `R-01`（白天空房間）＋ `R-04`（跳台），先由程式合成 B 大小貓咪確認比例、位置與立體風格。
   - **Step 2（Step 1 通過後再產其餘 5 張）：** `R-02`（晚上空房間，以 `R-01` 做 1:1 pixel-locked 日夜轉換）、`R-03`（窗簾）、`R-05`（坐墊）、`R-06`（地墊）、`R-07`（盆栽）。
5. **路徑對照規則：**
   - **存檔（本批次生圖存放路徑）：** `art-assets/batches/batch-333-room-parts/<filename>`
   - **去背成品路徑（5 張零件）：** `art-assets/batches/batch-333-room-parts/cutouts/<filename>`
   - **入庫目標（Repo 相對路徑）：** 背景進 `assets/scene/backgrounds/`，家具零件進 `assets/scene/furniture/`（入庫時同步更新 `assets/scene/manifest.json` 與 `assets/registry/scene.registry.json`）。

---

### 房間與家具零件總覽（共 7 張）

| 進度 | 編號 | 名稱 | 原稿尺寸 px | 房間範圍（768×1376 基準：左,上,右,下） | 存檔路徑（本機完整 path + filename） | 入庫目標（Repo 相對路徑） |
|---|---|---|---|---|---|---|
| ✅ | R-01 | 白天空房間 | `1536×2752` | 整張；窗框 `50, 250, 320, 790` | `art-assets/batches/batch-333-room-parts/room_bg__warm_day.png` | `assets/scene/backgrounds/room_bg__warm_day.png` |
| ✅ | R-04 | 跳台（木壁架） | `1480×240` | `370×60`（程式放兩次） | `art-assets/batches/batch-333-room-parts/furn_shelf_wood.png` | `assets/scene/furniture/furn_shelf_wood.png` |
| ✅ | R-02 | 晚上空房間 | `1536×2752` | 與 `R-01` 1:1 像素鎖定 | `art-assets/batches/batch-333-room-parts/room_bg__cozy_night.png` | `assets/scene/backgrounds/room_bg__cozy_night.png` |
| ✅ | R-03 | 窗簾（含桿） | `660×1170` | `20, 235, 350, 820` | `art-assets/batches/batch-333-room-parts/furn_curtain_linen.png` | `assets/scene/furniture/furn_curtain_linen.png` |
| ✅ | R-05 | 坐墊 | `1200×400` | `130, 1110, 430, 1210` | `art-assets/batches/batch-333-room-parts/furn_cushion_cream.png` | `assets/scene/furniture/furn_cushion_cream.png` |
| ✅ | R-06 | 地墊 | `1280×370` | `100, 1160, 740, 1345` | `art-assets/batches/batch-333-room-parts/furn_rug_woven.png` | `assets/scene/furniture/furn_rug_woven.png` |
| ✅ | R-07 | 盆栽 | `480×1120` | `10, 830, 130, 1110` | `art-assets/batches/batch-333-room-parts/furn_plant_potted.png` | `assets/scene/furniture/furn_plant_potted.png` |

---

### Step 1｜先產 2 張驗收比例與立體畫風（白天空房間＋跳台）

#### ✅ R-01｜白天空房間（`room_bg__warm_day.png`）— `1536×2752`（9:16 豎版）

- **上傳 1：** `assets/scene/backgrounds/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-333-room-parts/room_bg__warm_day.png`
- **入庫目標：** `assets/scene/backgrounds/room_bg__warm_day.png`

```text
2D cozy children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil illustration: EMPTY WARM DAYTIME CAT ROOM interior background, faithfully preserving the cozy warm cream wall, honey-oak wood floor, and soft hand-drawn storybook charm of the uploaded room_bg__warm_day.png, UPGRADED WITH RICHER 2.5D ARCHITECTURAL DEPTH AND DIMENSIONALITY.
CRITICAL LAYOUT & PROPORTIONS (strict 9:16 vertical ratio, 1536x2752 target):
- CONTINUOUS CREAM PLASTER WALL from the very top edge (y=0) smoothly all the way down to the floor junction at ~76% of image height (corresponding to y=1045 on a 768x1376 canvas). STRICTLY REMOVE the old horizontal ceiling/line split near the top! Give the wall subtle painterly plaster warmth and gentle vertical ambient light depth so it feels dimensional, not flat.
- RECESSED WOODEN WINDOW on the upper-left wall (spanning roughly x: 6.5%–41.7% from left, y: 18.2%–57.4% from top): double-pane warm honey-wood casement window with REAL 3D RECESSED WALL DEPTH (visible beveled inner window jambs, deep wooden sill lip, subtle soft ambient occlusion inside the recess, small brass/wood center latches). Through the glass, show a softly layered dreamy sunlit garden/soft green foliage and warm morning sky with gentle depth of field. Subtle soft ambient daylight glow near the window is welcome, but NO harsh hard-edged sunbeams cutting across the furniture area.
- COMPLETELY EMPTY RIGHT WALL (x: 47%–100%, y: 11%–76%): completely clean continuous cream wall ready for modular wall shelves to be placed by code.
- DIMENSIONAL WOODEN BASEBOARD at ~76%–77.2% height (y=1045..1062 on 768x1376): sculpted honey-wood molding with a subtle top beveled highlight and crisp floor-contact crease.
- WARM HONEY-OAK WOOD PLANK FLOOR below ~77.2% height to the bottom edge: clear one-point perspective planks widening toward the bottom with rich hand-painted wood grain, subtle beveled plank grooves, and warm soft sheen for strong floor depth.
STRICT EXCLUSIONS (EMPTY ROOM ONLY): STRICTLY NO curtains, NO curtain rod, NO wall shelves/cat trees, NO cushions, NO rugs, NO potted plants, NO cats, NO furniture, NO text, NO watermark.
```

---

#### ✅ R-04｜跳台・原木壁架（`furn_shelf_wood.png`）— `1480×240`（寬長橫幅）

- **上傳 1：** `assets/scene/backgrounds/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-333-room-parts/furn_shelf_wood.png`
- **入庫目標：** `assets/scene/furniture/furn_shelf_wood.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular furniture prop: SINGLE FRONT-FACING WALL-MOUNTED WOODEN CAT SHELF / JUMPING PLATFORM, matching the warm honey-oak wood color and hand-drawn storybook aesthetic of the uploaded room_bg__warm_day.png, UPGRADED WITH SOLID 2.5D WOODWORKING DEPTH AND VOLUME.
CRITICAL GEOMETRY & ENGINEERING RULES:
- Straight-on FRONTAL EYE-LEVEL VIEW, centered and filling a wide horizontal frame (aspect ratio ~6:1, target 1480x240) with both left and right ends completely visible and uncropped.
- STRICTLY HORIZONTAL, LEVEL TOP SURFACE EDGE (so a 2D cat stands cleanly flat on top without tilting).
- RICHER 3D VOLUME: render a thick, sturdy solid honey-oak plank showing a subtle thin top bevel/surface edge (warm light catch), a solid thick front face with delicate wood grain and chamfered corners, a slightly darker recessed underside, and TWO symmetrical angled wooden support brackets tucked underneath on the left and right with realistic bevel shading and soft joint ambient occlusion where the brackets meet the plank underside.
LIGHTING & BACKGROUND: Uniform soft diffused studio lighting (NO harsh directional side light). STRICTLY NO cast shadow on any wall behind or below the shelf, NO wall texture, NO cat, NO text. Isolated cleanly on a 100% pure flat solid magenta (#FF00FF) chroma-key background with crisp clean outer edges for transparent PNG cutout.
```

---

### Step 2｜Step 1 比例與畫風驗收通過後，續產其餘 5 張

#### ✅ R-02｜晚上空房間（`room_bg__cozy_night.png`）— `1536×2752`（與 `R-01` 1:1 像素鎖定）

- **上傳 1：** `art-assets/batches/batch-333-room-parts/room_bg__warm_day.png`（**1:1 像素線條鎖定基準**）
- **上傳 2：** `assets/scene/backgrounds/room_bg__cozy_night.png`（夜晚配色與月光氛圍基準）
- **存檔：** `art-assets/batches/batch-333-room-parts/room_bg__cozy_night.png`
- **入庫目標：** `assets/scene/backgrounds/room_bg__cozy_night.png`

```text
Pixel-locked 1:1 NIGHTTIME LIGHTING CONVERSION of the uploaded empty daytime room (Upload 1: room_bg__warm_day.png), matching the cozy twilight-lavender wall, warm muted wood floor, and peaceful starry night palette of Upload 2 (room_bg__cozy_night.png).
CRITICAL PIXEL-LOCK RULE: EVERY architectural line — wall edges, window frame, recessed sill, mullions, latches, baseboard height, and EVERY wood floor plank seam — MUST stay 100% pixel-identical to Upload 1 without shifting, resizing, or moving a single pixel!
NIGHTTIME ATMOSPHERE & 2.5D DEPTH:
- Transform the continuous wall into a cozy muted twilight purple-slate with soft painterly depth and gentle warm ambient room glow near the lower wall/floor.
- Outside the recessed wooden window, replace the daytime garden with a deep indigo starry night sky featuring a softly glowing golden crescent moon in the upper-left pane and delicate twinkling stars, casting a very soft cool-silver rim highlight along the recessed inner wooden window sill and jambs.
- Keep the honey-oak floor planks richly dimensional with warm cozy low-light shading and subtle moonlight/ambient reflection.
STRICT EXCLUSIONS (EMPTY ROOM ONLY): STRICTLY NO curtains, NO curtain rod, NO wall shelves, NO cushions, NO rugs, NO potted plants, NO cats, NO text.
```

---

#### ✅ R-03｜窗簾含桿（`furn_curtain_linen.png`）— `660×1170`（豎版，中間透明留空）

- **上傳 1：** `assets/scene/backgrounds/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-333-room-parts/furn_curtain_linen.png`
- **入庫目標：** `assets/scene/furniture/furn_curtain_linen.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular furniture prop: PAIR OF CREAM-LINEN CURTAINS HANGING ON A WOODEN CURTAIN ROD (left panel, right panel, and horizontal wooden rod with rounded finial knobs on both ends in ONE complete image), matching the cozy warm palette of the uploaded room_bg__warm_day.png, UPGRADED WITH SCULPTURAL 3D FABRIC FOLDS AND DEPTH.
CRITICAL GEOMETRY & OPAQUE FABRIC RULE:
- Vertical composition (~9:16, target 660x1170), filling the frame cleanly with uncropped left/right rod finials and softly undulating bottom hems.
- WIDE COMPLETELY OPEN EMPTY GAP IN THE CENTER between the left and right curtain panels (the open center space must be 100% pure solid magenta #FF00FF so the window behind shows through cleanly).
- OPAQUE THICK LINEN FABRIC (NOT translucent/see-through): sculpt rich, soft 3D vertical drapery folds, gathered top rod-pocket pleats, natural rounded wave hems, and gentle crevice shading inside the folds to give tactile cloth volume.
- Solid round warm-wood curtain rod across the top with turned spherical wooden end finials showing subtle cylindrical highlight and underside shading.
LIGHTING & BACKGROUND: Uniform soft diffused lighting (NO harsh directional side light). STRICTLY NO window frame, NO wall, NO cast shadows behind the curtains, NO sunlight beams, NO text. 100% pure solid magenta (#FF00FF) background everywhere outside the rod and opaque cloth panels (including the entire open middle gap).
```

---

#### ✅ R-05｜坐墊（`furn_cushion_cream.png`）— `1200×400`（3:1 橫版）

- **上傳 1：** `assets/scene/backgrounds/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-333-room-parts/furn_cushion_cream.png`
- **入庫目標：** `assets/scene/furniture/furn_cushion_cream.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular furniture prop: PLUMP COZY FLOOR CAT CUSHION / PILLOW BED in warm cream-oatmeal linen, matching the warm cozy aesthetic of the uploaded room_bg__warm_day.png, UPGRADED WITH PLUSH 3D VOLUME AND TACTILE SEAM DETAILS.
CRITICAL GEOMETRY & SEATABILITY:
- Wide horizontal 3:1 view (target 1200x400), centered and filling the frame cleanly with slight soft margin, seen from the exact slight-elevated frontal room perspective matching the wooden floor.
- MOSTLY LEVEL, GENTLY PLUSH FLAT TOP SURFACE (so a 2D cat sits comfortably and solidly on top without looking perched on a sharp dome).
- RICHER 3D VOLUME: thick puffy stuffed bolster sides, subtle stitched piping seam around the perimeter, soft organic linen creases/dimples at the corners, and gentle painterly under-curve shading giving a soft marshmallow-like thickness.
LIGHTING & BACKGROUND: Uniform soft diffused lighting (NO harsh single-side light). STRICTLY NO cast floor shadow underneath, NO floor planks, NO cat, NO text. Isolated cleanly on a 100% pure solid magenta (#FF00FF) background.
```

---

#### ✅ R-06｜編織地墊（`furn_rug_woven.png`）— `1280×370`（橢圓平鋪）

- **上傳 1：** `assets/scene/backgrounds/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-333-room-parts/furn_rug_woven.png`
- **入庫目標：** `assets/scene/furniture/furn_rug_woven.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular furniture prop: OVAL BRAIDED WOVEN CREAM-BEIGE COTTON/JUTE FLOOR RUG lying flat in perspective, matching the cozy oval rug and floor perspective of the uploaded room_bg__warm_day.png, UPGRADED WITH TACTILE 3D WOVEN RELIEF AND THICK BOUND EDGE.
CRITICAL GEOMETRY & PERSPECTIVE:
- Wide horizontal oval layout (~3.46:1, target 1280x370), centered and filling the frame cleanly, foreshortened into a smooth horizontal ellipse matching the slight-elevated frontal floor perspective of the room.
- RICHER 3D TEXTURE: concentric braided/coiled woven rope rings with subtle tactile ridge highlights and delicate micro-grooves between coils, plus a gently raised, thick soft-rounded outer braided rim so the rug feels physically plush (~1cm thick) rather than a flat decal.
LIGHTING & BACKGROUND: Uniform soft diffused lighting (NO harsh side glare). STRICTLY NO cast shadow around the outer perimeter, NO floor planks, NO cat, NO text. Isolated cleanly on a 100% pure solid magenta (#FF00FF) background.
```

---

#### ✅ R-07｜盆栽（`furn_plant_potted.png`）— `480×1120`（直長版，完整不裁切）

- **上傳 1：** `assets/scene/backgrounds/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-333-room-parts/furn_plant_potted.png`
- **入庫目標：** `assets/scene/furniture/furn_plant_potted.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular furniture prop: COZY INDOOR POTTED GREEN HOUSEPLANT (soft sage-green matte ceramic pot with lush rounded botanical leaves like a ficus/rubber plant or peperomia), matching the warm gentle aesthetic of the potted plant in the uploaded room_bg__warm_day.png, UPGRADED WITH RICH 2.5D VOLUME AND LAYERED DEPTH.
CRITICAL GEOMETRY:
- Tall vertical framing (~3:7, target 480x1120), centered and filling the frame cleanly with BOTH the entire ceramic pot base and ALL top/side leaves 100% complete and uncropped (zero leaves cut off by canvas edges!).
- RICHER 3D VOLUME:
  - Smooth rounded matte sage-green ceramic planter with a thick rolled rim lip, visible dark rich potting soil recessed inside the opening, and soft cylindrical wrap-around volume shading + subtle ceramic sheen.
  - Lush, overlapping multi-layered oval/heart-shaped sage-and-olive green leaves curving outward at varied angles (brighter foreground leaves, slightly deeper-toned background leaves, delicate center midribs and soft specular touch) for convincing 3D botanical fullness.
LIGHTING & BACKGROUND: Uniform soft diffused lighting (NO strong side spotlight). STRICTLY NO cast floor/wall shadow, NO floor planks, NO cat, NO text. Isolated cleanly on a 100% pure solid magenta (#FF00FF) background.
```

---

<a id="sec-347"></a>

## 十六、#347｜房間生活道具零件：水碗 3 態＋飼料碗 3 態＋毛線球（`batch-347-room-props`，7 張）

- **來源 Issue：** [#347](https://github.com/blissjoy/shinuan/issues/347)（狀態：`CLOSED`）

### [SHINUAN-ART-ROOM-02] 房間生活道具零件（水碗 3 態＋飼料碗 3 態＋毛線球｜7 張｜微立體繪本風）生圖規格與 Gemini Prompt 清單

- **關聯母單：** #333（房間家具零件化延伸）、#335（已合併之微立體繪本風房間與 5 件家具）
- **風格與透視基準圖（本機已驗證存在）：**
  - 白天新空房間：`art-assets/batches/batch-333-room-parts/cutouts/room_bg__warm_day.png`
  - 陶盆材質參考：`art-assets/batches/batch-333-room-parts/cutouts/furn_plant_potted.png`
- **風格方向：** 完全延續 `#335` 微立體繪本風（溫馨水彩＋柔霧不透明水彩＋暖深棕 `#3A281E` 細色鉛筆線稿），具備陶瓷釉面厚度、柔和倒角高光與毛線編織浮雕感，並嚴格遵守「零地板投射影、均勻柔光、純洋紅 `#FF00FF` 去背底」規範。

---

### 0. 共用生圖規則與路徑約定（比照 #313／#335）

1. **座標基準：** 房間邏輯座標為 `768×1376`（左上角 `0,0`），與 `#333`／`#335` 一致。
2. **去背與輸出規格：**
   - 7 張成品皆為 **透明背景 RGBA8 PNG**。
   - 生圖 Prompt 一律鎖定 **100% 純洋紅底 `#FF00FF`**（與鼠尾草綠、暖陶土橘、奶油米白、暖木色完全不重疊），再由去背腳本精準去背並轉為目標像素尺寸。
3. **零地板投射影／均勻柔光鐵律：**
   - 7 張零件**嚴禁畫出投射在地板上的影子**（地面接觸陰影由 App 程式統一繪製在零件下方）。
   - 立體感靠物體自身厚度、內壁柔和環境遮蔽（ambient occlusion）與均勻柔光呈現。
   - **毛線球特別規則：** 必須為 `1:1` 正圓置中（四周留約 8% 均勻透明邊距），球身採柔和環狀微立體明暗、不可有單側強烈高光或底部死黑影，確保程式滾動旋轉時不穿幫。
4. **分批產製順序：**
   - **Step 1（先產 3 張基準圖）：** `P-01`（水碗・空）、`P-04`（飼料碗・空）、`P-07`（毛線玩具球）。
   - **Step 2（以空碗 1:1 像素鎖定延伸 4 張狀態圖）：** `P-02`（水碗・半滿）、`P-03`（水碗・全滿）、`P-05`（飼料碗・半滿）、`P-06`（飼料碗・全滿）。
5. **路徑對照規則：**
   - **存檔（本批次原圖存放路徑）：** `art-assets/batches/batch-room-props-01/<filename>`
   - **去背成品路徑（7 張零件）：** `art-assets/batches/batch-room-props-01/cutouts/<filename>`
   - **入庫目標（Repo 相對路徑）：** `assets/scene/furniture/<filename>`（category 沿用 `"furniture"`，不覆蓋舊 `assets/scene/props/prop_*.png`；入庫時同步更新 `assets/scene/manifest.json` 與 `assets/registry/scene.registry.json`）。

---

### 房間道具零件總覽（共 7 張）

| 進度 | 編號 | 名稱 | 去背檔尺寸 px | 房間擺放範圍（768×1376 基準：左,上,右,下） | 存檔路徑（本機完整 path + filename） | 入庫目標（Repo 相對路徑） |
|---|---|---|---|---|---|---|
| ✅ | P-01 | 水碗・空碗 | `512×320` | `148, 1095, 236, 1150`（寬 88×高 55） | `art-assets/batches/batch-room-props-01/furn_water_bowl__empty.png` | `assets/scene/furniture/furn_water_bowl__empty.png` |
| ✅ | P-02 | 水碗・水一半 | `512×320` | 與 `P-01` 1:1 像素鎖定 | `art-assets/batches/batch-room-props-01/furn_water_bowl__half.png` | `assets/scene/furniture/furn_water_bowl__half.png` |
| ✅ | P-03 | 水碗・水滿 | `512×320` | 與 `P-01` 1:1 像素鎖定 | `art-assets/batches/batch-room-props-01/furn_water_bowl__full.png` | `assets/scene/furniture/furn_water_bowl__full.png` |
| ✅ | P-04 | 飼料碗・空碗 | `512×320` | `248, 1105, 336, 1160`（寬 88×高 55） | `art-assets/batches/batch-room-props-01/furn_food_bowl__empty.png` | `assets/scene/furniture/furn_food_bowl__empty.png` |
| ✅ | P-05 | 飼料碗・飼料一半 | `512×320` | 與 `P-04` 1:1 像素鎖定 | `art-assets/batches/batch-room-props-01/furn_food_bowl__half.png` | `assets/scene/furniture/furn_food_bowl__half.png` |
| ✅ | P-06 | 飼料碗・飼料滿 | `512×320` | 與 `P-04` 1:1 像素鎖定 | `art-assets/batches/batch-room-props-01/furn_food_bowl__full.png` | `assets/scene/furniture/furn_food_bowl__full.png` |
| ✅ | P-07 | 玩具毛線球 | `512×512` | 預設 `570, 1245, 622, 1297`（直徑 52，可滾動） | `art-assets/batches/batch-room-props-01/furn_toy_ball_yarn.png` | `assets/scene/furniture/furn_toy_ball_yarn.png` |

> **圖層順序建議（銜接 `#333`）：** 房間背景 → 盆栽／窗簾／跳台 → 地墊／坐墊 → **道具接觸陰影 → 水碗／飼料碗／毛線球** → 貓接觸陰影 → 貓（貓走到碗前時自然位於碗前方；若未來支援 Y-sort，依底部 y 排序更自然）。

---

### Step 1｜先產 3 張基準圖（空水碗＋空飼料碗＋毛線球）

#### ✅ P-01｜水碗・空碗（`furn_water_bowl__empty.png`）— `512×320`（8:5 橫版）

- **上傳 1：** `art-assets/batches/batch-333-room-parts/cutouts/room_bg__warm_day.png`
- **上傳 2：** `art-assets/batches/batch-333-room-parts/cutouts/furn_plant_potted.png`
- **存檔：** `art-assets/batches/batch-room-props-01/furn_water_bowl__empty.png`
- **入庫目標：** `assets/scene/furniture/furn_water_bowl__empty.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular room prop: EMPTY CERAMIC CAT WATER BOWL, matching the cozy 2.5D hand-drawn storybook aesthetic of Upload 1 (room_bg__warm_day.png) and the matte sage-ceramic glaze quality of Upload 2 (furn_plant_potted.png).
CRITICAL GEOMETRY & PERSPECTIVE (8:5 horizontal framing, target 512x320):
- Centered and filling ~82% of the frame with clean uniform margin, uncropped on all sides.
- SLIGHT ELEVATED 25–30° TOP-DOWN FRONTAL PERSPECTIVE matching the wooden floor in Upload 1, showing a wide, clearly visible elliptical inner bowl opening so water levels will read unmistakably even at small mobile display sizes.
- SHALLOW WIDE CERAMIC BOWL DESIGN WITH SHORT WOODEN FOOT RING:
  - Exterior glaze: soft muted dusty sage-blue / misty celadon ceramic with gentle cylindrical 3D volume shading, a subtle hand-drawn tiny water-droplet emblem embossed gently on the front center, and a thick rounded smooth rim lip.
  - Short sturdy honey-oak wooden base ring neatly supporting the bottom of the ceramic bowl for cozy 2.5D warmth.
  - Interior: clean warm cream-ivory glazed ceramic inside wall with gentle inner ambient-occlusion curve shading, completely EMPTY of water except 1–2 tiny subtle glistening residual water droplets near the bottom center.
LIGHTING & BACKGROUND: Uniform soft diffused studio lighting (NO harsh directional spotlight). STRICTLY NO cast shadow on the floor underneath, NO floor planks, NO cat, NO text. Isolated cleanly on a 100% pure flat solid magenta (#FF00FF) chroma-key background with crisp clean outer edges.
```

---

#### ✅ P-04｜飼料碗・空碗（`furn_food_bowl__empty.png`）— `512×320`（8:5 橫版）

- **上傳 1：** `art-assets/batches/batch-333-room-parts/cutouts/room_bg__warm_day.png`
- **上傳 2：** `art-assets/batches/batch-room-props-01/furn_water_bowl__empty.png`（**等 `P-01` 產出後再上傳，鎖定與水碗成套的尺寸、透視與碗型**）
- **存檔：** `art-assets/batches/batch-room-props-01/furn_food_bowl__empty.png`
- **入庫目標：** `assets/scene/furniture/furn_food_bowl__empty.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular room prop: EMPTY CERAMIC CAT FOOD BOWL designed as the matching companion set to Upload 2 (furn_water_bowl__empty.png), matching the cozy 2.5D storybook style of Upload 1 (room_bg__warm_day.png).
CRITICAL MATCHING GEOMETRY (8:5 horizontal framing, target 512x320):
- MATCH THE EXACT SIZE, POSITION, ELLIPTICAL RIM PERSPECTIVE (25–30° elevated frontal view), AND SHORT HONEY-OAK WOODEN BASE RING of Upload 2 (furn_water_bowl__empty.png) so both bowls look like a cohesive pair on the room floor.
- DISTINCT COLOR & ICON FOR INSTANT RECOGNITION:
  - Exterior glaze: warm muted terracotta-apricot / soft caramel-peach ceramic (distinct from the sage-blue water bowl even when both are empty), with a tiny subtle embossed paw-print or fish emblem on the front center and a thick rounded smooth rim lip.
  - Interior: clean warm cream-ivory glazed ceramic inside wall with soft inner curvature shading, EMPTY of kibble except 2–3 tiny stray warm-brown kibble crumbs resting near the bottom center for charming storytelling.
LIGHTING & BACKGROUND: Uniform soft diffused studio lighting (NO harsh side spotlight). STRICTLY NO cast shadow underneath, NO floor planks, NO cat, NO text. Isolated cleanly on a 100% pure flat solid magenta (#FF00FF) chroma-key background.
```

---

#### ✅ P-07｜玩具毛線球（`furn_toy_ball_yarn.png`）— `512×512`（1:1 正圓置中，可滾動）

- **上傳 1：** `art-assets/batches/batch-333-room-parts/cutouts/room_bg__warm_day.png`
- **存檔：** `art-assets/batches/batch-room-props-01/furn_toy_ball_yarn.png`
- **入庫目標：** `assets/scene/furniture/furn_toy_ball_yarn.png`

```text
Isolated 2D children's storybook watercolor, soft gouache, and delicate warm dark-brown (#3A281E) colored-pencil modular room toy prop: COZY HAND-WOUND YARN BALL CAT TOY, matching the warm 2.5D hand-drawn storybook palette and tactile charm of Upload 1 (room_bg__warm_day.png).
CRITICAL ROLLABLE-SPRITE GEOMETRY (strict 1:1 square, target 512x512):
- PERFECT SYMMETRICAL CIRCLE centered precisely at the exact center (256, 256) of the square canvas, filling ~84% of the width/height with clean uniform ~8% margin all around (NO loose dangling yarn tail sticking outside the circular silhouette, so the sprite can rotate smoothly 360° when rolling across the floor!).
- TACTILE 2.5D YARN TEXTURE: chunky soft hand-wound wool yarn strands wrapping diagonally in overlapping criss-cross bands in a cozy warm mustard-cream and soft terracotta-coral two-tone blend (clear bold wrapping lines so rotation is visually obvious when the ball rolls!).
- ROTATION-SAFE LIGHTING: soft, even RADIAL/CONCENTRIC volume shading (slightly warmer/brighter near the center, gently deeper softly around the entire outer edge) — STRICTLY NO strong directional top-left highlight and NO heavy dark underside shadow baked into the ball (so light never flips upside-down when rotated!).
BACKGROUND: STRICTLY NO cast floor shadow, NO floor planks, NO cat, NO text. Isolated cleanly on a 100% pure flat solid magenta (#FF00FF) chroma-key background with crisp clean circular outer contour.
```

---

### Step 2｜Step 1 三張驗收通過後，以空碗 1:1 像素鎖定延伸 4 張狀態圖

#### ✅ P-02｜水碗・水一半（`furn_water_bowl__half.png`）— `512×320`（與 `P-01` 1:1 像素鎖定）

- **上傳 1：** `art-assets/batches/batch-room-props-01/furn_water_bowl__empty.png`（**1:1 像素外型鎖定基準**）
- **存檔：** `art-assets/batches/batch-room-props-01/furn_water_bowl__half.png`
- **入庫目標：** `assets/scene/furniture/furn_water_bowl__half.png`

```text
Pixel-locked 1:1 STATE VARIANT of Upload 1 (furn_water_bowl__empty.png): HALF-FULL CAT WATER BOWL.
CRITICAL PIXEL-LOCK RULE: Keep the ENTIRE bowl exterior, rim lip, wooden base ring, size, silhouette, camera angle, and canvas position 100% PIXEL-IDENTICAL to Upload 1 without shifting or resizing a single pixel!
WATER LEVEL (HALF-FULL — CLEARLY READABLE AT SMALL SIZE):
- Fill the inside of the bowl cleanly to ~50% depth with clear, translucent pastel sky-blue drinking water.
- Clearly leave a distinct, easily visible band of dry cream-ivory inner ceramic wall exposed above the waterline (occupying the upper ~40–45% of the visible inner back wall) so "half full" is unmistakably different from "full" even at 88px width.
- Render a crisp, delicate translucent water surface line along the inner wall with soft watercolor blue-tint refraction on the submerged lower wall and 1–2 gentle soft white surface ripple highlights.
BACKGROUND: Keep the exact same 100% pure flat solid magenta (#FF00FF) background, NO cast shadow, NO extra objects, NO text.
```

---

#### ✅ P-03｜水碗・水滿（`furn_water_bowl__full.png`）— `512×320`（與 `P-01` 1:1 像素鎖定）

- **上傳 1：** `art-assets/batches/batch-room-props-01/furn_water_bowl__empty.png`（**1:1 像素外型鎖定基準**）
- **存檔：** `art-assets/batches/batch-room-props-01/furn_water_bowl__full.png`
- **入庫目標：** `assets/scene/furniture/furn_water_bowl__full.png`

```text
Pixel-locked 1:1 STATE VARIANT of Upload 1 (furn_water_bowl__empty.png): FULL CAT WATER BOWL.
CRITICAL PIXEL-LOCK RULE: Keep the ENTIRE bowl exterior, rim lip, wooden base ring, size, silhouette, camera angle, and canvas position 100% PIXEL-IDENTICAL to Upload 1 without shifting or resizing a single pixel!
WATER LEVEL (FULL — FRESH & INVITING):
- Fill the inside of the bowl generously up to ~88–92% depth, nearly reaching the inner ceramic rim lip (leaving only a very thin crisp edge of the rim showing above the water).
- Render fresh, clear translucent pastel sky-blue water covering almost the entire elliptical bowl opening, with gentle concentric storybook water shimmer rings, soft white specular highlight arc near the top surface, and subtle cool blue inner-wall reflection so it looks refreshingly full.
BACKGROUND: Keep the exact same 100% pure flat solid magenta (#FF00FF) background, NO cast shadow, NO extra objects, NO text.
```

---

#### ✅ P-05｜飼料碗・飼料一半（`furn_food_bowl__half.png`）— `512×320`（與 `P-04` 1:1 像素鎖定）

- **上傳 1：** `art-assets/batches/batch-room-props-01/furn_food_bowl__empty.png`（**1:1 像素外型鎖定基準**）
- **存檔：** `art-assets/batches/batch-room-props-01/furn_food_bowl__half.png`
- **入庫目標：** `assets/scene/furniture/furn_food_bowl__half.png`

```text
Pixel-locked 1:1 STATE VARIANT of Upload 1 (furn_food_bowl__empty.png): HALF-FULL CAT FOOD BOWL.
CRITICAL PIXEL-LOCK RULE: Keep the ENTIRE bowl exterior, rim lip, wooden base ring, size, silhouette, camera angle, and canvas position 100% PIXEL-IDENTICAL to Upload 1 without shifting or resizing a single pixel!
KIBBLE LEVEL (HALF-FULL — CLEARLY READABLE AT SMALL SIZE):
- Fill the lower half (~45–50% depth) inside the bowl with a flat, slightly uneven layer of cozy hand-drawn warm roasted-brown rounded cat kibble pellets, painted in the same soft watercolor + warm dark-brown (#3A281E) colored-pencil style.
- Clearly leave a wide, unmistakable band of clean cream-ivory inner ceramic wall exposed above the kibble layer (upper ~45% of the visible inner back wall) so "half full" reads immediately even at 88px display width.
- Add gentle soft contact shading where the kibble pellets meet the inner ceramic wall. No kibble rising above the rim.
BACKGROUND: Keep the exact same 100% pure flat solid magenta (#FF00FF) background, NO cast shadow, NO extra objects, NO text.
```

---

#### ✅ P-06｜飼料碗・飼料滿（`furn_food_bowl__full.png`）— `512×320`（與 `P-04` 1:1 像素鎖定）

- **上傳 1：** `art-assets/batches/batch-room-props-01/furn_food_bowl__empty.png`（**1:1 像素外型鎖定基準**）
- **存檔：** `art-assets/batches/batch-room-props-01/furn_food_bowl__full.png`
- **入庫目標：** `assets/scene/furniture/furn_food_bowl__full.png`

```text
Pixel-locked 1:1 STATE VARIANT of Upload 1 (furn_food_bowl__empty.png): FULL HEAPING CAT FOOD BOWL.
CRITICAL PIXEL-LOCK RULE: Keep the ENTIRE bowl exterior, front rim lip, wooden base ring, size, silhouette, camera angle, and canvas position 100% PIXEL-IDENTICAL to Upload 1 without shifting or resizing a single pixel!
KIBBLE LEVEL (FULL — GENEROUS LITTLE MOUND):
- Fill the bowl completely to the brim with cozy hand-drawn warm roasted-brown rounded cat kibble pellets, forming a gentle, appetizing little rounded mound that peeks slightly above the back rim edge while neatly tucked behind the front ceramic rim lip (creating strong 2.5D depth!).
- Keep each pellet chunky and readable in soft storybook watercolor + warm dark-brown (#3A281E) pencil outline, with subtle warm highlights on the top pellets and soft shading between crevices.
BACKGROUND: Keep the exact same 100% pure flat solid magenta (#FF00FF) background, NO cast shadow, NO extra objects, NO text.
```

---

<a id="sec-371"></a>

## 十七、#371｜無耳標準圓頭（2 張）＋小貓門與桌面小房子（3 張）（Part of #292, #370）

- **來源 Issue：** [#371](https://github.com/blissjoy/shinuan/issues/371)（狀態：`CLOSED`）

### [SHINUAN-ART-SIDEWALK-03-ART / HOME-DOOR-01] 無耳標準圓頭（2 張）＋小貓門與小房子（3 張）補圖規格與 Gemini Prompt 清單（Part of #292, #370）

- **母單：** #292（側面走路＋正面↔側面轉身切換，Phase C）、#370（家門上鎖、貓自己出門與回家）
- **前置資產單：** #313（標準體型零件，已合併）、#331（其他造型 28 張，已合併）、#335（房間背景與 5 種家具，已合併）
- **裁定依據：**
  - Part 1：`D-SW03-20`（PO：「補這一張」）；需求規格書 `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/spec.md`（v2）
  - Part 2：PO 2026-12-25（「那就請 gemini 一起畫 門跟房子吧」）；需求規格書 `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/spec.md`
- **基準 SHA：** `8d2549e`（`origin/master`，Master PRD v2.1.34）
- **角色分工：** `Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`
  角色變更：規格與 Prompt＝Gemini；生圖＝PO 確認後執行（Gemini 慢速產圖或網頁版）

---

### Part 1｜#292 無耳標準圓頭側面補圖（2 張，已完成）

### 0. 前因後果與共用生圖規則（比照 #313／#331）

1. **補圖原因：** #313 原版標準圓頭（`side_head__normal`）將近側尖耳直接畫在頭上；實際試拼小圓耳／簇毛耳／摺耳時，程式裁耳會造成頭頂平直切邊與殘留條紋（見 `problem_munchkin.png`）。因此補產「無耳版標準圓頭」供非尖耳基因使用，**不可覆蓋**原版 `side_head__normal__*`。
2. **畫布與格式：** `1024×1024`（1:1 正方形）、**100% 純白底 `#FFFFFF`**（不需綠幕）；去背與轉 RGBA 8-bit PNG（`colorType: 6`）由入庫程式處理。
3. **A/B 兩段分離法（先 A 後 B）：**
   - **A 段（`fur_base` 灰階毛底）：** 以原版 `side_head__normal__fur_base.png` 為底，**只移除左上方近側尖耳**，頭頂到後腦改為連續飽滿的圓弧毛流；純中性灰階（0% 飽和度，`#969696`～`#EFEFEF`），無純黑、無外框線、無花紋、無地面陰影。
   - **B 段（`linework` 純線稿）：** 待 A 段通過後，以 A 段為 1:1 輪廓基準，參考原版 `side_head__normal__linework.png` 與 `mom_exotic_cream.jpg` 的暖深棕 `#3A281E` 細色鉛筆筆觸描線；內部與背景皆為 100% 純白 `#FFFFFF`，**絕不照描原版線稿上的尖耳**。
4. **嚴格禁止變動項目：**
   - **維持原圖位置、大小與 3/4 朝右角度：** 臉頰、額頭陰影、鼻吻、下巴與右側輪廓不可漂移或改臉型（不可變成 `example_earless_chubby_round.png` 的圓胖正側臉，也不可改成扁臉／方吻）。
   - **不可新增：** 眼睛、嘴巴、鬍鬚、脖子、身體、遠側耳，也不可在頭頂留下耳洞、凸起、凹陷或定位記號。
5. **路徑對照規則（全部本機路徑已驗證存在）：**
   - **上傳（參考圖目錄）：** `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/`
   - **存檔（本批次生圖存放路徑）：** `art-assets/batches/batch-292-stage3-variants/<filename>`
   - **入庫目標（Repo 相對路徑）：** `assets/cats/side_walk/<filename>`（由 Claude Code 處理）

---

### Part 1 補圖資產總覽（共 2 張生圖）

| 進度 | 順序 | Slot | 存檔路徑（本機完整 path + filename） | 入庫目標（Repo 相對路徑） | 來源 |
|---|---|---|---|---|---|
| ✅ | A | `side_head__normal_earless` | `art-assets/batches/batch-292-stage3-variants/side_head__normal_earless__fur_base.png` | `assets/cats/side_walk/side_head__normal_earless__fur_base.png` | Gemini（已通過 PO 驗收） |
| ✅ | B | `side_head__normal_earless` | `art-assets/batches/batch-292-stage3-variants/side_head__normal_earless__linework.png` | `assets/cats/side_walk/side_head__normal_earless__linework.png` | Gemini（已通過 PO 驗收） |

---

### Step 1｜A 段：無耳標準圓頭 — 灰階毛底

#### ✅ A｜無耳標準圓頭（`side_head__normal_earless`，不含耳朵）— 灰階毛底

- **上傳 1（主要底圖，像素級對齊）：** `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/side_head__normal__fur_base.png`
- **上傳 2（僅參考無耳頭頂圓弧收尾，不可照抄臉型）：** `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/example_earless_chubby_round.png`
- **上傳 3（選用，整體比例與毛流基準）：** `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/ANCHOR_02_side_walk_normal_grayscale.png`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__normal_earless__fur_base.png`
- **入庫目標：** `assets/cats/side_walk/side_head__normal_earless__fur_base.png`

```text
Edit the first uploaded image (side_head__normal__fur_base.png) into an EARLESS version of the exact same 2D children's storybook watercolor & soft colored-pencil cat head part (facing 3/4 RIGHT).
WHAT TO CHANGE (ONLY THE NEAR-SIDE EAR AT TOP-LEFT):
- Completely remove the pointed cat ear on the upper-left side of the head, including its dark outer rim, inner ear hairs, thick ear-base stroke, ear-root shadow, and tufts.
- Replace the removed ear area with a smooth, full, continuous rounded skull dome connecting naturally from the upper-left back of the head to the crown and forehead.
- Paint soft, delicate dry-pastel / colored-pencil fur strokes following the natural rounded head flow from the forehead toward the back of the head, blending shading seamlessly with the surrounding fur (use the second image example_earless_chubby_round.png ONLY as reference for how an earless rounded crown finishes smoothly — DO NOT copy its rounder side-profile face shape or muzzle).
- Leave ZERO ear holes, ZERO bumps, ZERO dents, ZERO flat cut edges, and ZERO ear-placement marks on the crown.
WHAT TO KEEP PIXEL-LOCKED TO THE FIRST IMAGE (side_head__normal__fur_base.png):
- Keep the EXACT same canvas position, scale, 3/4 right-facing angle, rounded cheeks, forehead shading, central-right nose-bridge shading, muzzle puff, chin, and right-side silhouette. Do NOT shift, resize, or reshape the head into a flat-face, chubby-round, square-muzzle, or strict 90-degree side profile.
- STRICTLY NO ears of any kind (no near ear, no far ear), NO eyes, NO mouth, NO whiskers, NO neck, and NO body.
SHADING & COLOR: Pure neutral grayscale only (0% saturation, #969696 to #EFEFEF, soft warm storybook fur volume matching the first image). NO pure black, NO heavy outline, NO stripes or color tint, NO cast shadow.
CANVAS: 1024x1024 square, 100% pure solid white #FFFFFF background.
```

---

### Step 2｜B 段：無耳標準圓頭 — 純線稿（須待 A 段通過後執行）

#### ✅ B｜無耳標準圓頭（`side_head__normal_earless`，不含耳朵）— 純線稿

- **上傳 1（剛通過的 A 段毛底，1:1 輪廓鎖定）：** `art-assets/batches/batch-292-stage3-variants/side_head__normal_earless__fur_base.png`
- **上傳 2（線條粗細與畫法參考，上面的尖耳絕對不要描）：** `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/side_head__normal__linework.png`
- **上傳 3（選用，整體色鉛筆風格基準）：** `tasks/SHINUAN-ART-SIDEWALK-03/art-request-earless-head/mom_exotic_cream.jpg`
- **存檔：** `art-assets/batches/batch-292-stage3-variants/side_head__normal_earless__linework.png`
- **入庫目標：** `assets/cats/side_walk/side_head__normal_earless__linework.png`

```text
Pixel-locked 2D children's storybook colored-pencil LINEWORK ONLY overlay traced 1:1 over the first uploaded image (side_head__normal_earless__fur_base.png), keeping exact silhouette, scale, and pixel alignment (facing 3/4 RIGHT).
Match the delicate hand-drawn warm dark-brown (#3A281E) organic colored-pencil stroke weight, airy fluffy fur contour, and tiny subtle nose outline placement of the second uploaded image (side_head__normal__linework.png) and mom_exotic_cream.jpg — EXCEPT DO NOT TRACE THE POINTED EAR from the second image!
Instead, along the upper-left back of the head and top crown where the ear was removed, draw ONLY delicate, continuous, lightly textured fur-edge pencil strokes following the smooth rounded dome of the first image (side_head__normal_earless__fur_base.png).
STRICTLY NO ears (no ear outline, no inner ear hairs, no ear-root crease), NO eyes, NO mouth, NO whiskers, NO neck, NO body, NO gray shading, NO color fill, and NO thick black outlines.
Both the interior of the head and the entire background must be 100% pure solid white #FFFFFF. 1024x1024 square.
```

---

### Part 1 收圖檢查條件（Claude Code 執行，見 `art-request-earless-head/spec.md` §六）

1. **A 與原圖對齊：** A 與 `side_head__normal__fur_base.png` 相疊，耳朵以外的輪廓與五官位置一致；輕微整體位移或縮放可由程式校正，臉型改變則須重產。
2. **B 與 A 貼合：** B 與 A 疊合無錯位、無雙重輪廓。
3. **頭頂乾淨度：** 頭頂無平直切邊、無耳朵殘線或模糊補色塊（對照負例 `problem_munchkin.png`）。
4. **多耳實拼驗證：** 接上小圓耳、簇毛耳、摺耳並套上深淺毛色後，耳根無露縫。
5. **不覆蓋原圖：** `assets/cats/side_walk/side_head__normal__fur_base.png` 與 `side_head__normal__linework.png` 維持不變。

---

### Part 2｜#370 小貓門（2 張）與小房子（1 張）補圖（共 3 張）

### 0. 前因後果與共用生圖規則（沿用 #335 房間畫風）

1. **補圖原因（母單 #370）：**
   - **小貓門（關／開 2 張）：** 固定於首頁房間牆角（768×1376 房間座標約左 434、上 914、右 538、下 1050，實顯約 104×136，底部貼齊踢腳板）。玩家點擊原地切換「上鎖（關門）」與「未上鎖（開門）」，因此兩張圖的**門框必須 100% 像素重合**，否則切換會跳動。門刻意小巧精緻（比貓小），不破壞房間美感。
   - **小房子（1 張）：** 玩家於手機桌面拎起貓咪時，底部浮出的「拖進去放手就回家」圖示（約 68～92 dp，拇指大小）。因疊在各種亮、暗、花桌布上，外輪廓須清楚、縮小後仍一眼認得出是家。
2. **畫風鎖定（沿用 #335，不另訂新風格）：**
   - 溫馨水彩、柔和不透明水彩（gouache）加上暖深棕 `#3A281E` 的細色鉛筆線；有厚度的微立體繪本感。
   - 均勻柔光，無單側強光；**嚴禁繪製投射到牆上或地上的陰影**（陰影由程式繪製）。
   - 去背底色一律使用 **100% 純洋紅底 `#FF00FF`**，邊緣乾淨銳利、物件完整不裁切。
   - **嚴禁出現：** 文字、浮水印、貓咪、鎖頭（鎖的狀態由程式另繪）、圓形底框（小房子底框由程式加）。
3. **產製順序：**
   - **先產 D-1（關著的小貓門）**，確認通過後再以 D-1 為 1:1 鎖定底圖編輯產出 **D-2（打開的小貓門）**。
   - **D-3（小房子）** 可獨立產製。
4. **路徑對照規則（參考圖路徑已驗證存在）：**
   - **上傳（參考圖目錄）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/`
   - **存檔（本批次生圖存放路徑）：** `art-assets/batches/batch-370-door-house/<filename>`
   - **入庫目標：** 由 Claude Code 於 #370 統一處理（依房間零件／UI 道具正式目錄規範）。

---

### Part 2 補圖資產總覽（共 3 張生圖）

| 進度 | 順序 | 名稱 | 原稿尺寸 | 存檔路徑（本機完整 path + filename） | 入庫目標 | 來源 |
|---|---|---|---|---|---|---|
| ✅ | D-1 | 關著的小貓門 | `840 × 1100` | `art-assets/batches/batch-370-door-house/furn_cat_door__closed.png` | 由 Claude Code 處理（#370） | Gemini（已通過 PO 驗收＋完成去背） |
| ✅ | D-2 | 打開的小貓門 | `840 × 1100` | `art-assets/batches/batch-370-door-house/furn_cat_door__open.png` | 由 Claude Code 處理（#370） | Gemini（已通過 PO 驗收＋完成去背） |
| ✅ | D-3 | 桌面回家小房子 | `1024 × 1024` | `art-assets/batches/batch-370-door-house/prop_home_house.png` | 由 Claude Code 處理（#370） | Gemini（已通過 PO 驗收＋完成去背） |

---

### Step 3｜D-1：關著的小貓門（先畫此張）

#### ✅ D-1｜關著的小貓門（`furn_cat_door__closed.png`，`840 × 1100`）

- **上傳 1（最核心風格與木色／牆面基準）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/room_bg__warm_day_empty.png`
- **上傳 2（木板厚度、倒角、木紋與色鉛筆線粗細基準）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/furn_shelf_wood.png`
- **上傳 3（選用，僅參考房間中門的位置與小巧比例；切勿照抄暫代圖造型）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/layout_home_door.png`
- **存檔：** `art-assets/batches/batch-370-door-house/furn_cat_door__closed.png`
- **入庫目標：** 由 Claude Code 處理（#370）

```text
2D children's storybook watercolor and soft opaque gouache prop illustration with delicate warm dark-brown (#3A281E) colored-pencil outlines and gentle subtle 3D beveled thickness, matching the exact art style, warm honey-oak wood tones, wood-grain brushwork, and line weight of the uploaded room background (room_bg__warm_day_empty.png) and wooden shelf (furn_shelf_wood.png).
SUBJECT: A single charming, petite arched wooden cat door (CLOSED state), straight-on front elevation view.
- Outer frame: A delicately crafted semicircular-arched wooden door frame with gentle beveled inner and outer edges, warm honey-oak wood grain matching the shelf and window frame, and a completely FLAT, STRAIGHT, HORIZONTAL bottom edge designed to sit flush against a room baseboard.
- Inner door panel (CLOSED): A snug, closed swinging wooden arched door leaf recessed slightly inside the frame, showing warm vertical wooden plank seams, a tiny rounded wooden doorknob on the right side (plus a subtle carved tiny cat-paw motif on the upper center), clearly readable as a SOLID CLOSED door even when scaled down to 104x136 pixels.
- Proportions: Petite, delicate, and refined (aspect ratio approx 840x1100 portrait), NOT chunky or heavy.
LIGHTING & COMPOSITION: Even, soft, diffuse warm indoor light (NO harsh directional side lighting). STRICTLY NO cast shadows on the wall or floor. Centered with generous clean margin on all sides so the entire door is 100% intact and uncropped.
BACKGROUND: 100% pure solid flat magenta chroma-key background (#FF00FF), crisp clean outer silhouette with zero magenta spill on the wood.
STRICTLY NO padlock, NO lock icon, NO wall, NO floor, NO baseboard, NO cat, NO text, NO watermark.
```

---

### Step 4｜D-2：打開的小貓門（須待 D-1 通過後，以 D-1 為底圖編輯）

#### ✅ D-2｜打開的小貓門（`furn_cat_door__open.png`，`840 × 1100`）

- **上傳 1（剛通過的 D-1 關著的小貓門，門框 1:1 像素鎖定）：** `art-assets/batches/batch-370-door-house/furn_cat_door__closed.png`
- **上傳 2（木紋與線條風格參考）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/furn_shelf_wood.png`
- **存檔：** `art-assets/batches/batch-370-door-house/furn_cat_door__open.png`
- **入庫目標：** 由 Claude Code 處理（#370）

```text
Edit the first uploaded image (furn_cat_door__closed.png) from CLOSED state to OPEN state while keeping the ENTIRE outer arched wooden door frame 100% PIXEL-LOCKED.
WHAT TO KEEP 100% IDENTICAL TO THE FIRST IMAGE:
- Keep the exact same canvas size, position, outer silhouette, arched wooden door frame, flat horizontal bottom edge, beveled thickness, warm honey-oak wood grain, highlights, and warm dark-brown (#3A281E) colored-pencil outline. ZERO shift, ZERO resize, ZERO redraw of the outer frame.
WHAT TO CHANGE (ONLY INSIDE THE DOOR FRAME OPENING):
- Swing the inner wooden door panel INWARD (hinged on the left inner edge, angled inward at about 55 to 65 degrees in gentle perspective), staying 100% INSIDE the arched frame opening — do NOT let the door leaf protrude outside the outer frame.
- Fill the dark open doorway space behind the inward-open door with a soft, cozy, uniform warm dark-brown interior watercolor wash (#3B281E to #4E3628), subtly darker toward the back. STRICTLY NO outdoor scenery, NO sky, NO grass, NO sunlight beam, NO exterior objects (this sprite is shared by both day and night rooms).
- Make the contrast between the warm dark-brown open passage and the angled inward-open wooden door leaf unmistakably clear even when scaled down to 104x136 pixels, so players instantly distinguish OPEN from CLOSED.
LIGHTING & BACKGROUND: Same even soft diffuse light, STRICTLY NO cast shadows outside the frame, 100% pure solid flat magenta background (#FF00FF), clean edges. STRICTLY NO padlock, NO lock icon, NO cat, NO text, NO watermark.
```

---

### Step 5｜D-3：桌面回家小房子（可獨立產製）

#### ✅ D-3｜桌面回家小房子（`prop_home_house.png`，`1024 × 1024`）

- **上傳 1（最核心房間牆面、窗框與暖色調基準）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/room_bg__warm_day_empty.png`
- **上傳 2（木質厚度、色鉛筆線與繪本微立體感基準）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/furn_shelf_wood.png`
- **上傳 3（同風格房間物件參考）：** `tasks/SHINUAN-HOME-DOOR-01/design/art-request-door-house/furn_food_bowl__full.png`
- **存檔：** `art-assets/batches/batch-370-door-house/prop_home_house.png`
- **入庫目標：** 由 Claude Code 處理（#370）

```text
2D children's storybook watercolor and soft opaque gouache icon illustration with clear warm dark-brown (#3A281E) colored-pencil outlines and cozy subtle 3D depth, matching the exact warm storybook aesthetic of the uploaded room background (room_bg__warm_day_empty.png), wooden shelf (furn_shelf_wood.png), and ceramic bowl (furn_food_bowl__full.png).
SUBJECT: A single charming, rounded, cozy miniature wooden cottage / home house icon, straight-on front view.
- Roof: A welcoming, softly rounded pitched storybook roof in warm terracotta-cinnamon wood tones with gentle thickness and cozy overhanging eaves, plus a small cute rounded chimney on one side.
- Walls: Warm cream-ivory stucco walls matching the room wall tone, framed by warm honey-oak wooden corner beams.
- Front Door: Centered on the front wall is a matching arched wooden cat door (same arched honey-oak style as the home room's cat door), slightly open and radiating a soft, inviting warm golden-amber indoor glow right inside the doorway — evoking the comforting feeling of "coming home" (keep the glow cleanly contained inside the doorway and house silhouette, no messy outer halo).
- Readability at small size: Keep the overall silhouette clean, simple, rounded, and iconic with a slightly bolder, crisp warm dark-brown (#3A281E) outer contour so the roof and glowing arched doorway stay unmistakably clear even when scaled down to 68 dp over bright, dark, or busy phone wallpapers.
COMPOSITION & BACKGROUND: Centered in a 1024x1024 square canvas with about 6% clean padding around all four edges (uncropped). Even soft diffuse light, STRICTLY NO cast shadow, NO circular badge frame, NO grass patch or ground base, NO emoji flatness, NO cat, NO text, NO watermark.
BACKGROUND: 100% pure solid flat magenta chroma-key background (#FF00FF), crisp clean edges with zero magenta halo.
```

---

### Part 2 收圖檢查條件（Claude Code 執行，見 `art-request-door-house/spec.md` §六）

1. **門框重合：** D-1（關）與 D-2（開）相疊，門框無位移或雙重輪廓。
2. **房間融合：** 放進白天與晚上的房間，門底貼齊踢腳板，畫風與跳台、窗戶一致。
3. **小尺寸辨識：** 縮到實際大小（`104 × 136`），關著、打開可一眼分辨。
4. **桌布適應度：** 小房子縮到 `68～92 dp` 放在亮、暗、花的桌布上皆清楚可辨。
5. **去背乾淨度：** 去背後無洋紅色邊。

---

<a id="sec-402"></a>

## 十八、#402｜貓家「倒掉飼料／倒掉水」按鈕圖示（2 張）（Part of #395）

- **來源 Issue：** [#402](https://github.com/blissjoy/shinuan/issues/402)
- **裁定依據：** D-382-06（PO 2026-12-28）
- **製作紀錄：** `art-assets/batches/batch-395-bowl-pour/final/record.md`
- **成品規格：** `512 × 512` RGBA 去背 PNG

### BP-01｜倒掉飼料（`prop_kibble_pour.png`，`512 × 512`）

- **上傳 1：** `art-assets/batches/batch-395-bowl-pour/ref/furn_food_bowl__full.png`
- **上傳 2：** `art-assets/batches/batch-395-bowl-pour/ref/furn_food_bowl__empty.png`
- **存檔：** `art-assets/batches/batch-395-bowl-pour/final/prop_kibble_pour.png`
- **入庫目標：** `assets/scene/props/prop_kibble_pour.png`

```text
Create a single cozy hand-drawn UI action icon of the EXACT SAME terracotta ceramic cat food bowl from the two reference images, actively tilted downward to the right at about a 50 to 55 degree angle to pour out dry cat kibble.

STRICT BOWL & STYLE MATCH (match reference images 100%):
- Exact same thick-walled round ceramic bowl: warm terracotta / peach-apricot watercolor glaze on the exterior, creamy ivory-white glazed interior, subtle debossed minimalist fish emblem on the front exterior wall (still clearly visible on the tilted bowl), and the exact same light natural warm wood circular base with fine wood grain attached at the bottom-left side due to the tilt.
- Exact same cozy Japanese picture-book illustration style: delicate hand-drawn warm dark brown (#3A281E) colored-pencil outlines, soft watercolor washes, gentle 2.5D volumetric shading, soft warm highlight on the ceramic glaze.
- Exact same kibble pellets as the full-bowl reference: small rounded-cube / pillow-shaped warm medium-to-dark brown dry cat kibble pieces with soft textured shading.

POURING ACTION & SMALL-ICON READABILITY:
- The bowl sits in the upper-left-to-center area, tilted sharply downward toward the lower-right (around 50-55 degrees) so the pouring action is unmistakable even when scaled down to a tiny 36px button icon.
- Partial kibble remains inside the tilted bowl while a clear, dynamic cascade of kibble pellets tumbles and spills out over the lower-right rim, forming a readable diagonal pouring stream from dense near the rim to scattered individual pellets falling toward the lower-right corner.
- Keep a clean, bold silhouette with clear separation between the tilted bowl and the falling kibble stream.

CANVAS & NEGATIVE CONSTRAINTS:
- 1:1 square canvas (1024x1024), centered composition occupying ~80% of the canvas with at least 10% clean white margin on all four sides (no cropped bowl base or falling pellets).
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal.
- NO cast shadow on any floor, NO ground surface, NO hands, NO arrows, NO trash can, NO motion-speed lines, NO text, NO letters, NO numbers, NO sparkles, NO UI border.
```

### BP-02｜倒掉水（`prop_water_pour.png`，`512 × 512`）

- **上傳 1：** `art-assets/batches/batch-395-bowl-pour/ref/furn_water_bowl__full.png`
- **上傳 2：** `art-assets/batches/batch-395-bowl-pour/ref/furn_water_bowl__empty.png`
- **存檔：** `art-assets/batches/batch-395-bowl-pour/final/prop_water_pour.png`
- **入庫目標：** `assets/scene/props/prop_water_pour.png`

```text
Create a single cozy hand-drawn UI action icon of the EXACT SAME sage-teal / celadon ceramic cat water bowl from the reference images, actively tilted downward to the right at about a 50 to 55 degree angle to pour out clean water.

STRICT BOWL & STYLE MATCH (match reference images 100%):
- Exact same thick-walled round ceramic bowl: muted sage-teal / celadon blue-grey watercolor glaze on the exterior, creamy ivory-white glazed interior, subtle embossed minimalist water-droplet emblem on the front exterior wall (still clearly visible on the tilted bowl), and the exact same light natural warm wood circular base with fine wood grain attached at the bottom-left side due to the tilt.
- Exact same cozy Japanese picture-book illustration style: delicate hand-drawn warm dark brown (#3A281E) colored-pencil outlines, soft watercolor washes, gentle 2.5D volumetric shading, soft warm highlight on the ceramic glaze.
- Exact same water appearance as the full-bowl reference: clear, luminous soft sky-blue translucent water with crisp white specular highlights and gentle watercolor blending.

POURING ACTION & SMALL-ICON READABILITY:
- The bowl sits in the upper-left-to-center area, tilted sharply downward toward the lower-right (around 50-55 degrees) so the pouring action is unmistakable even when scaled down to a tiny 36px button icon.
- Softly sloshing sky-blue water remains inside the tilted bowl while a smooth, clearly defined curved ribbon/stream of translucent light-blue water pours out over the lower-right rim, tapering slightly with a few clean falling water droplets separating near the lower-right end.
- Keep a clean, bold silhouette with high contrast between the sage-teal bowl, creamy interior, and bright sky-blue pouring stream.

CANVAS & NEGATIVE CONSTRAINTS:
- 1:1 square canvas (1024x1024), centered composition occupying ~80% of the canvas with at least 10% clean white margin on all four sides (no cropped bowl base, stream, or droplets).
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal.
- NO puddle on any floor, NO cast shadow, NO ground surface, NO hands, NO arrows, NO trash can, NO motion-speed lines, NO text, NO letters, NO numbers, NO sparkles, NO UI border.
```

---

<a id="sec-411"></a>

## 第十九章 #411｜貓家「貓砂盆（乾淨／便便／尿塊／便便＋尿塊）」4 態家具圖（4 張）（Part of #410）

- **來源 Issue：** [#411](https://github.com/blissjoy/shinuan/issues/411)
- **決策依據：** D-UP-14（`SHINUAN-UI-POLISH-01`）、D1／D2／D3（`SHINUAN-ART-LITTER-BOX`，PO 2026-12-29）
- **製作紀錄：** `art-assets/batches/batch-410-litter-box/final/record.md`
- **成品規格：** `1200 × 900` RGBA 8-bit 透明背景 PNG（4 態與 `LB-01` 像素鎖定對齊）

### LB-01｜乾淨貓砂盆（`furn_litter_box__clean.png`，`1200 × 900`）

- **上傳 1：** `art-assets/batches/batch-410-litter-box/ref/furn_food_bowl__full.png`
- **上傳 2：** `art-assets/batches/batch-410-litter-box/ref/furn_water_bowl__full.png`
- **存檔：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__clean.png`
- **入庫目標：** `assets/scene/furniture/furn_litter_box__clean.png`

```text
Create a single cozy hand-drawn 2D room furniture sprite of a clean open-top cat litter box, strictly matching the exact art style, camera angle, lighting, and furniture collection aesthetic of the two uploaded reference images (furn_food_bowl__full.png and furn_water_bowl__full.png).

STRICT STYLE & CAMERA ANGLE MATCH (match reference bowls 100%):
- Exact same cozy Japanese picture-book illustration style: delicate hand-drawn warm dark brown (#3A281E) colored-pencil outlines, soft watercolor washes with gentle paper grain, warm 2.5D volumetric shading, and soft warm highlights.
- Exact same camera perspective as the two reference bowls: centered, symmetrical slightly elevated front-top 2.5D view (about 25 to 30 degrees looking gently downward into the open interior), with the front wall facing straight toward the viewer. Do NOT use an angled isometric corner view or flat side view.

LITTER BOX DESIGN (matching the same home furniture set):
- A cozy minimalist rounded-rectangle open-top cat litter box with thick, softly rounded walls and a gentle dipped low-entry curve along the front rim so even short-legged cats can step in easily.
- Exterior color: soft warm oatmeal-cream / light warm sand-beige matte watercolor glaze that harmonizes naturally with the terracotta food bowl and sage-teal water bowl; creamy ivory-white inner rim.
- Front detail: a subtle, cute minimalist debossed cat paw print emblem centered on the front exterior wall (echoing the debossed fish on the food bowl and water drop on the water bowl).
- Base detail: a matching light natural warm wood trim base with fine hand-drawn wood grain along the bottom edge, matching the wooden bases of the reference bowls.
- Interior content: cleanly filled about 70% full with fresh, clean, smooth natural light beige / pale oatmeal fine clumping cat litter granules, rendered with gentle hand-drawn stippled watercolor grain and a softly level surface. Completely clean — ZERO waste, ZERO poop, ZERO clumps.

CANVAS & NEGATIVE CONSTRAINTS:
- 4:3 horizontal landscape canvas (1200x900 proportion), centered composition occupying ~80% to 84% of the canvas width with clean ~8% to 10% white margin on all four sides (no cropped edges).
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal.
- NO cast shadow on any floor, NO ground surface, NO floor planks, NO cat, NO scoop, NO litter mat, NO sparkles, NO odor lines, NO text, NO letters, NO numbers, NO UI border.
```

### LB-02｜有便便的貓砂盆（`furn_litter_box__poop.png`，`1200 × 900`）

- **上傳 1：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__clean.png`
- **上傳 2：** `art-assets/batches/batch-410-litter-box/ref/furn_food_bowl__full.png`
- **存檔：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__poop.png`
- **入庫目標：** `assets/scene/furniture/furn_litter_box__poop.png`

```text
Create a state-variant furniture sprite of the EXACT SAME open-top cat litter box from the primary reference image (furn_litter_box__clean.png), pixel-locked in identical shape, size, position, camera angle, colors, paw emblem, and wooden base, now showing cute stylized cat poop resting on the cat litter.

STRICT PIXEL-LOCKED CONSISTENCY WITH LB-01:
- Keep the litter box outer silhouette, rounded walls, dipped front entry rim, warm oatmeal-cream exterior, creamy ivory inner rim, centered debossed cat paw emblem, light warm wood base, camera angle, and canvas placement 100% IDENTICAL to furn_litter_box__clean.png.
- Match the exact same cozy Japanese picture-book hand-drawn warm dark brown (#3A281E) colored-pencil outlines and soft watercolor shading.

POOP STATE DETAIL (cute, readable, non-gross picture-book style):
- Inside the light beige cat litter surface, in the center-left area of the litter bed, add a small, cute, cozy picture-book stylized cluster of 2 to 3 neat rounded warm cocoa-brown cat poop pieces nestled partly in a shallow disturbed dip of brushed-up litter granules.
- Keep the poop clearly distinguishable against the pale oatmeal litter even when viewed at small mobile game size, rendered in charming soft watercolor storybook style (warm medium-to-dark cocoa brown with gentle shading and warm dark brown pencil outline — cute and cozy, NOT realistic or gross).
- Keep the rest of the litter bed clean and dry with only subtle natural paw-scratch ripples around the poop. ZERO urine clumps in this variant.

CANVAS & NEGATIVE CONSTRAINTS:
- 4:3 horizontal landscape canvas (1200x900 proportion), identical scale and centered placement as furn_litter_box__clean.png with ~8% to 10% clean white margin on all four sides.
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal.
- NO green stink clouds, NO stink wavy lines, NO flies, NO cast shadow on any floor, NO ground surface, NO cat, NO scoop, NO text, NO UI border.
```

### LB-03｜有尿塊的貓砂盆（`furn_litter_box__pee.png`，`1200 × 900`）

- **上傳 1：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__clean.png`
- **上傳 2：** `art-assets/batches/batch-410-litter-box/ref/furn_water_bowl__full.png`
- **存檔：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__pee.png`
- **入庫目標：** `assets/scene/furniture/furn_litter_box__pee.png`

```text
Create a state-variant furniture sprite of the EXACT SAME open-top cat litter box from the primary reference image (furn_litter_box__clean.png), pixel-locked in identical shape, size, position, camera angle, colors, paw emblem, and wooden base, now showing clumped urine litter lumps on the cat litter.

STRICT PIXEL-LOCKED CONSISTENCY WITH LB-01:
- Keep the litter box outer silhouette, rounded walls, dipped front entry rim, warm oatmeal-cream exterior, creamy ivory inner rim, centered debossed cat paw emblem, light warm wood base, camera angle, and canvas placement 100% IDENTICAL to furn_litter_box__clean.png.
- Match the exact same cozy Japanese picture-book hand-drawn warm dark brown (#3A281E) colored-pencil outlines and soft watercolor shading.

URINE CLUMP STATE DETAIL (cozy, readable, non-gross picture-book style):
- Inside the light beige cat litter surface, in the center-right area of the litter bed, add 1 to 2 distinct, softly rounded damp clumping-litter mounds (urine clumps): colored in noticeably darker warm golden-ochre / wet amber-sand watercolor tones with soft bumpy clumped-sand texture, nestled in a shallow scooped indentation with a subtle darker damp-sand ring right around the clump.
- Ensure clear color and silhouette contrast between the darker warm amber-sand urine clump and the surrounding pale dry oatmeal litter so players immediately recognize a urine clump at mobile game scale, while staying warm, tidy, and storybook-cozy.
- Keep the rest of the litter bed clean and dry. ZERO poop pieces in this variant.

CANVAS & NEGATIVE CONSTRAINTS:
- 4:3 horizontal landscape canvas (1200x900 proportion), identical scale and centered placement as furn_litter_box__clean.png with ~8% to 10% clean white margin on all four sides.
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal.
- NO puddles of yellow liquid, NO stink lines, NO green clouds, NO flies, NO cast shadow on any floor, NO ground surface, NO cat, NO scoop, NO text, NO UI border.
```

### LB-04｜同時有便便＋尿塊的貓砂盆（`furn_litter_box__both.png`，`1200 × 900`）

- **上傳 1：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__clean.png`
- **上傳 2：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__poop.png`
- **上傳 3：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__pee.png`
- **存檔：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__both.png`
- **入庫目標：** `assets/scene/furniture/furn_litter_box__both.png`

```text
Create a combined state-variant furniture sprite of the EXACT SAME open-top cat litter box from the reference images (furn_litter_box__clean.png, furn_litter_box__poop.png, furn_litter_box__pee.png), pixel-locked in identical shape, size, position, camera angle, colors, paw emblem, and wooden base, now showing BOTH the cute cat poop and the clumped urine litter together inside the litter box.

STRICT PIXEL-LOCKED CONSISTENCY WITH LB-01 / LB-02 / LB-03:
- Keep the litter box outer silhouette, rounded walls, dipped front entry rim, warm oatmeal-cream exterior, creamy ivory inner rim, centered debossed cat paw emblem, light warm wood base, camera angle, and canvas placement 100% IDENTICAL to furn_litter_box__clean.png.
- Match the exact same cozy Japanese picture-book hand-drawn warm dark brown (#3A281E) colored-pencil outlines and soft watercolor shading.

COMBINED POOP + URINE CLUMP DETAIL:
- On the center-left side of the pale beige cat litter bed: place the exact same cute, cozy warm cocoa-brown stylized cat poop pieces nestled in a shallow litter dip as in furn_litter_box__poop.png.
- On the center-right side of the pale beige cat litter bed: place the exact same darker warm golden-ochre / wet amber-sand damp clumped urine litter mound with a subtle damp-sand ring as in furn_litter_box__pee.png.
- Keep clear visual separation between the poop on the left and the urine clump on the right, with light natural paw-scratch ripples in the surrounding pale litter so both elements read cleanly at mobile game scale while staying charming and non-gross.

CANVAS & NEGATIVE CONSTRAINTS:
- 4:3 horizontal landscape canvas (1200x900 proportion), identical scale and centered placement as furn_litter_box__clean.png with ~8% to 10% clean white margin on all four sides.
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal.
- NO green stink clouds, NO stink wavy lines, NO flies, NO puddles of liquid, NO cast shadow on any floor, NO ground surface, NO cat, NO scoop, NO text, NO UI border.
```

---

<a id="sec-419"></a>

## 第二十章 #419｜貓家「貓砂鏟」按鈕圖示（1 張）（Part of #410）

- **來源 Issue：** [#419](https://github.com/blissjoy/shinuan/issues/419)
- **決策依據：** D1／D2（`SHINUAN-ART-LITTER-SCOOP`，PO 2026-12-29）
- **製作紀錄：** `art-assets/batches/batch-410-litter-scoop/final/record.md`
- **成品規格：** `512 × 512` RGBA 8-bit 透明背景 PNG（含 5 道濾砂孔洞與握柄掛孔透明去背）

### LS-01｜貓砂鏟圖示（`prop_litter_scoop.png`，`512 × 512`）

- **上傳 1：** `art-assets/batches/batch-395-bowl-pour/final/prop_kibble_pour.png`
- **上傳 2：** `art-assets/batches/batch-410-litter-box/final/furn_litter_box__clean.png`
- **存檔：** `art-assets/batches/batch-410-litter-scoop/final/prop_litter_scoop.png`
- **入庫目標：** `assets/scene/props/prop_litter_scoop.png`

```text
Create a single cozy hand-drawn 2D UI action icon of one complete cat litter scoop, placed at a gentle diagonal tilt, strictly matching the exact art style, linework, shading, and cozy Japanese picture-book aesthetic of the primary reference image (prop_kibble_pour.png) and harmonizing with the cat litter box collection (furn_litter_box__clean.png).

STRICT ART STYLE MATCH (match prop_kibble_pour.png 100%):
- Exact same cozy Japanese picture-book illustration style: delicate hand-drawn warm dark brown (#3A281E) colored-pencil outlines, soft watercolor washes with gentle paper grain, warm 2.5D volumetric shading, and soft warm highlights.
- Clean, bold, immediately readable silhouette even when scaled down to a small 36px to 48px mobile UI button icon.

CAT LITTER SCOOP DESIGN (harmonizing with the litter box & bowls set):
- One complete, cute, rounded-edge cat litter scoop shown in full from scoop tip to handle end, tilted gently diagonally at about a 35 to 45 degree angle (scoop head toward the lower-left and handle extending toward the upper-right).
- Scoop head: wide, softly curved open-slotted sifting scoop with 4 to 5 clearly defined, evenly spaced clean sifting slots (showing pure white #FFFFFF through the slots so they can be cleanly cut out to transparent), colored in warm oatmeal-cream / light warm sand-beige matte watercolor glaze matching the cat litter box.
- Handle: a matching cozy light natural warm wood handle with subtle fine hand-drawn wood grain and a small rounded hanging hole near the end, matching the wooden bases of the bowls and litter box.
- Completely clean scoop — NO litter stuck on it, NO dust, NO poop.

CANVAS & NEGATIVE CONSTRAINTS:
- 1:1 square canvas (1024x1024), centered composition occupying ~78% to 82% of the canvas with clean ~10% white margin on all four sides (nothing cropped).
- Isolated on a 100% pure flat solid white background (#FFFFFF) for clean background removal (including inside the sifting slots).
- NO text, NO letters, NO numbers, NO cast shadow, NO drop shadow, NO UI border, NO frame, NO dust, NO dust clouds, NO litter granules, NO poop, NO cat, NO hands, NO sparkles, NO background objects.
```

---

<a id="sec-434"></a>

## 第二十一章 #434｜理毛動作三款姿勢（`pose_groom_face` / `chest` / `leg`，21 張）（Refs #431）

- **來源 Issue：** [#434](https://github.com/blissjoy/shinuan/issues/434)（關聯母單 [#431](https://github.com/blissjoy/shinuan/issues/431)）
- **決策依據：** `D48`（`SHINUAN-AUDIO-02`，PO 2026-12-31 驗收通過並核准比照 #423 商業化入庫）
- **成品規格：** `1024 × 1024` PNG RGBA 8-bit（`colorType 6`），無頭無尾、輪廓溢邊 `0 px`、三花 A/B 互斥 `0 px` 重疊
- **QC 摘要：** `pose_groom_face`（`p50=0.875`、線稿對齊誤差 `0.0%`、暖色 `1.0`、三花重疊 `34188→0 px`）；`pose_groom_chest`（`p50=0.867`、誤差 `0.0%`、暖色 `1.0`、三花重疊 `582→0 px`）；`pose_groom_leg`（`p50=0.867`、誤差 `0.0%`、暖色 `1.0`、三花重疊 `0→0 px`）

### 21.1 總覽與 21 張資產清冊（`1024×1024` PNG RGBA 8-bit `colorType 6`）

- **共通鐵律：** 無頭、無尾（預留乾淨實心圓潤肩頸與臀部接點供動態套用全品種頭型／尾型）、無外框線（毛底層）、無爪子／肉球、無地面陰影。
- **母片優先原則：** 每款先定稿 `fur_base`（共 3 張），再以像素鎖定方式產出對應的 `linework` 與 5 張花色遮罩（共 18 張）；定稿後完整 Prompt 須同步收錄至 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`。

| # | 姿勢 | 目標路徑與檔名（Repo 相對路徑） | 層級 | 狀態 |
| --- | --- | --- | --- | --- |
| 1 | `pose_groom_face`（3/4 側坐舉前爪舔手洗臉） | `assets/cats/poses/body_torso__pose_groom_face__fur_base.png` | 毛底母片 | ✅ 已入庫（`D48`） |
| 2 | `pose_groom_face` | `assets/cats/poses/body_torso__pose_groom_face__linework.png` | 暖棕線稿 | ✅ 已入庫（`D48`） |
| 3 | `pose_groom_face` | `assets/cats/poses/body_torso__pose_groom_face__mask_tabby_mackerel.png` | 虎斑遮罩 | ✅ 已入庫（`D48`） |
| 4 | `pose_groom_face` | `assets/cats/poses/body_torso__pose_groom_face__mask_bicolor_tuxedo.png` | 雙色遮罩 | ✅ 已入庫（`D48`） |
| 5 | `pose_groom_face` | `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_a.png` | 三花 A 遮罩 | ✅ 已入庫（`D48`） |
| 6 | `pose_groom_face` | `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_b.png` | 三花 B 遮罩 | ✅ 已入庫（`D48`） |
| 7 | `pose_groom_face` | `assets/cats/poses/body_torso__pose_groom_face__mask_starry_rare.png` | 星空遮罩 | ✅ 已入庫（`D48`） |
| 8 | `pose_groom_chest`（3/4 側坐低頭舔胸口） | `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png` | 毛底母片 | ✅ 已入庫（`D48`） |
| 9 | `pose_groom_chest` | `assets/cats/poses/body_torso__pose_groom_chest__linework.png` | 暖棕線稿 | ✅ 已入庫（`D48`） |
| 10 | `pose_groom_chest` | `assets/cats/poses/body_torso__pose_groom_chest__mask_tabby_mackerel.png` | 虎斑遮罩 | ✅ 已入庫（`D48`） |
| 11 | `pose_groom_chest` | `assets/cats/poses/body_torso__pose_groom_chest__mask_bicolor_tuxedo.png` | 雙色遮罩 | ✅ 已入庫（`D48`） |
| 12 | `pose_groom_chest` | `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_a.png` | 三花 A 遮罩 | ✅ 已入庫（`D48`） |
| 13 | `pose_groom_chest` | `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_b.png` | 三花 B 遮罩 | ✅ 已入庫（`D48`） |
| 14 | `pose_groom_chest` | `assets/cats/poses/body_torso__pose_groom_chest__mask_starry_rare.png` | 星空遮罩 | ✅ 已入庫（`D48`） |
| 15 | `pose_groom_leg`（坐姿舉後腿「拉大提琴」） | `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png` | 毛底母片 | ✅ 已入庫（`D48`） |
| 16 | `pose_groom_leg` | `assets/cats/poses/body_torso__pose_groom_leg__linework.png` | 暖棕線稿 | ✅ 已入庫（`D48`） |
| 17 | `pose_groom_leg` | `assets/cats/poses/body_torso__pose_groom_leg__mask_tabby_mackerel.png` | 虎斑遮罩 | ✅ 已入庫（`D48`） |
| 18 | `pose_groom_leg` | `assets/cats/poses/body_torso__pose_groom_leg__mask_bicolor_tuxedo.png` | 雙色遮罩 | ✅ 已入庫（`D48`） |
| 19 | `pose_groom_leg` | `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_a.png` | 三花 A 遮罩 | ✅ 已入庫（`D48`） |
| 20 | `pose_groom_leg` | `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_b.png` | 三花 B 遮罩 | ✅ 已入庫（`D48`） |
| 21 | `pose_groom_leg` | `assets/cats/poses/body_torso__pose_groom_leg__mask_starry_rare.png` | 星空遮罩 | ✅ 已入庫（`D48`） |

---

### 21.2 `pose_groom_face`（3/4 側坐＋舉前爪舔手洗臉｜7 張）

#### 1. `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`
- **參考圖 1：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **參考圖 2：** `assets/cats/poses/body_torso__pose_loaf__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated seated grooming cat BODY torso in a 3/4 view facing slightly left, raising one curved front paw to lick/wash its face. Use ANCHOR_01_master_grayscale_cat.jpg and body_torso__pose_loaf__fur_base.png strictly for soft storybook painterly fur texture, proportions, and canvas margin. POSE: Plump, cozy seated fluffy cat torso leaning very slightly forward; the near front paw (left paw) is gently lifted and bent inward at the wrist/elbow up to upper-chest/chin height like a real cat about to lick its paw, while the far front paw rests steadily palm-down on the ground; hind legs are neatly tucked in a seated posture. Reserve a smooth, solid, rounded fluffy shoulder/neck dome at upper-left-center (no hollow cut hole, no collar ring) for a separate swappable head to overlay. STRICT ANATOMY RULES: Include ONLY the solid furry torso and 4 fluffy legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. Render a smooth, clean, rounded fluffy rump with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom. All 4 paws must be plump, soft, fur-covered rounded mittens—STRICTLY NO extended claws, NO sharp nails, NO bare paw pads, NO toe beans. STYLE MATCH: Soft velvety painterly dry-pastel and gouache storybook rendering with smooth blended fur volume and delicate fluffy edge softness—STRICTLY NO photorealistic fur, NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered cleanly on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO floor, NO checkerboard, NO text.
```

#### 2. `assets/cats/poses/body_torso__pose_groom_face__linework.png`
- **參考圖 1：** `docs/art-references/mom_exotic_cream.jpg`
- **參考圖 2（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`

```text
Using the uploaded grayscale grooming cat body (body_torso__pose_groom_face__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle raised-paw bend, toe-divider, and seated haunch crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO tail stub, NO claws, NO paw pads or toe beans. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 3. `assets/cats/poses/body_torso__pose_groom_face__mask_tabby_mackerel.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`

```text
Using the uploaded grayscale grooming cat body (body_torso__pose_groom_face__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the seated back, flank, tucked haunch, raised front foreleg, and planted front leg in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 4. `assets/cats/poses/body_torso__pose_groom_face__mask_bicolor_tuxedo.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`

```text
Using the uploaded grayscale grooming cat body (body_torso__pose_groom_face__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (chest bib, lower belly, inner side of the raised front paw sock, and planted paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the upper back, flanks, upper haunch, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 5. `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_a.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`

```text
Using the uploaded grayscale grooming cat body (body_torso__pose_groom_face__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 to 3 organic rounded calico Patch-A coat spots (primary color patches placed on the upper shoulder/mid-back and outer side of the raised foreleg) in clean soft-feathered pure white (#FFFFFF), leaving generous black space on the lower rump and side flank for Patch-B. STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 6. `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_b.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`
- **參考圖 2（互斥避讓）：** `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_a.png`

```text
Using body_torso__pose_groom_face__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_groom_face__mask_calico_patch_a.png as a STRICT exclusion map (ZERO overlap with Patch-A white areas), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 to 3 organic rounded calico Patch-B coat spots (secondary color patches placed on the seated rear rump/haunch and lower side flank, cleanly separated from Patch-A) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge and ZERO overlap with Patch-A. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 7. `assets/cats/poses/body_torso__pose_groom_face__mask_starry_rare.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_face__fur_base.png`

```text
Using the uploaded grayscale grooming cat body (body_torso__pose_groom_face__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally along the seated back, flank, and raised foreleg in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

### 21.3 `pose_groom_chest`（3/4 側坐＋微拱背低頭舔胸口｜7 張）

#### 8. `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`
- **參考圖 1：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **參考圖 2：** `assets/cats/poses/body_torso__pose_loaf__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated seated chest-grooming cat BODY torso in a 3/4 view facing slightly left. Use ANCHOR_01_master_grayscale_cat.jpg and body_torso__pose_loaf__fur_base.png strictly for soft storybook painterly fur texture, proportions, and canvas margin. POSE: Cozy upright-seated fluffy cat torso with a gently rounded, forward-hunched upper back and soft puffed-out chest; both plump front legs/paws rest closely together palm-down in front on the ground, hind legs neatly tucked behind; the smooth, solid, rounded fluffy shoulder/neck dome sits slightly lower and forward (upper-left-center, no hollow cut hole, no collar ring) so a separate swappable cat head overlaid there naturally dips down to lick the fluffy chest. STRICT ANATOMY RULES: Include ONLY the solid furry torso and 4 fluffy legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. Render a smooth, clean, rounded fluffy rump with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom. All paws must be plump, soft, fur-covered rounded mittens—STRICTLY NO extended claws, NO sharp nails, NO bare paw pads, NO toe beans. STYLE MATCH: Soft velvety painterly dry-pastel and gouache storybook rendering with smooth blended fur volume and delicate fluffy edge softness—STRICTLY NO photorealistic fur, NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered cleanly on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO floor, NO checkerboard, NO text.
```

#### 9. `assets/cats/poses/body_torso__pose_groom_chest__linework.png`
- **參考圖 1：** `docs/art-references/mom_exotic_cream.jpg`
- **參考圖 2（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`

```text
Using the uploaded grayscale chest-grooming cat body (body_torso__pose_groom_chest__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle front-leg separation, paw toe-divider, and seated haunch crease hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO tail stub, NO claws, NO paw pads or toe beans. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 10. `assets/cats/poses/body_torso__pose_groom_chest__mask_tabby_mackerel.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`

```text
Using the uploaded grayscale chest-grooming cat body (body_torso__pose_groom_chest__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the gently hunched upper back, flank, seated haunch, and front legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 11. `assets/cats/poses/body_torso__pose_groom_chest__mask_bicolor_tuxedo.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`

```text
Using the uploaded grayscale chest-grooming cat body (body_torso__pose_groom_chest__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (puffed front chest bib, lower belly, and front/hind paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the hunched upper back, side flank, haunch, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 12. `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_a.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`

```text
Using the uploaded grayscale chest-grooming cat body (body_torso__pose_groom_chest__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 to 3 organic rounded calico Patch-A coat spots (primary color patches placed on the upper hunched back/shoulder and upper side flank) in clean soft-feathered pure white (#FFFFFF), leaving generous black space on the lower rear haunch and outer front leg for Patch-B. STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 13. `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_b.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`
- **參考圖 2（互斥避讓）：** `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_a.png`

```text
Using body_torso__pose_groom_chest__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_groom_chest__mask_calico_patch_a.png as a STRICT exclusion map (ZERO overlap with Patch-A white areas), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 to 3 organic rounded calico Patch-B coat spots (secondary color patches placed on the seated rear rump/haunch and outer front foreleg, cleanly separated from Patch-A) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge and ZERO overlap with Patch-A. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 14. `assets/cats/poses/body_torso__pose_groom_chest__mask_starry_rare.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png`

```text
Using the uploaded grayscale chest-grooming cat body (body_torso__pose_groom_chest__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally along the hunched back, flank, and haunch in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

---

### 21.4 `pose_groom_leg`（坐姿舉後腿「拉大提琴」理毛｜7 張）

#### 15. `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`
- **參考圖 1：** `docs/art-references/ANCHOR_01_master_grayscale_cat.jpg`
- **參考圖 2：** `assets/cats/poses/body_torso__pose_loaf__fur_base.png`

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated iconic "cello-playing" leg-grooming seated cat BODY torso in a 3/4 front-left view. Use ANCHOR_01_master_grayscale_cat.jpg and body_torso__pose_loaf__fur_base.png strictly for soft storybook painterly fur texture, proportions, and canvas margin. POSE: Plump, round, adorable cat seated comfortably back on its soft rear hip; ONE fluffy chubby hind leg is lifted diagonally upward toward the upper-right in the classic real-cat grooming pose (keep the lifted leg cute, chubby, and compactly proportioned—NOT overly skinny or long—so it looks adorable on both standard and short-legged cat breeds); the other hind leg rests curled softly on the ground, and both plump front paws rest gently down near the belly/ground for balance. Reserve a smooth, solid, rounded fluffy shoulder/neck dome at upper-left-center (no hollow cut hole, no collar ring) for a separate swappable head to overlay. STRICT ANATOMY RULES: Include ONLY the solid furry torso and 4 fluffy legs/paws. COMPLETELY REMOVE the head, face, ears, eyes, nose, mouth, whiskers, and tail. Render a smooth, clean, rounded fluffy rump with ZERO tail, ZERO bobtail, ZERO stub, ZERO pom-pom. All 4 paws must be plump, soft, fur-covered rounded mittens—STRICTLY NO extended claws, NO sharp nails, NO bare paw pads, NO toe beans. STYLE MATCH: Soft velvety painterly dry-pastel and gouache storybook rendering with smooth blended fur volume and delicate fluffy edge softness—STRICTLY NO photorealistic fur, NO pen-and-ink style, NO colored-pencil hatching, NO cross-hatching, NO sketchy hair strokes, NO dark outline border. COLOR & BACKGROUND: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation), medium-light tonal range (#9E9E9E to #E2E2E2, average mid-light gray around #C8C8C8 so coat tinting stays rich—NO washed-out pure white fur interior, NO pure black). Centered cleanly on 100% pure solid flat white background (#FFFFFF) with generous margin. NO ground shadow, NO floor, NO checkerboard, NO text.
```

#### 16. `assets/cats/poses/body_torso__pose_groom_leg__linework.png`
- **參考圖 1：** `docs/art-references/mom_exotic_cream.jpg`
- **參考圖 2（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`

```text
Using the uploaded grayscale leg-grooming cat body (body_torso__pose_groom_leg__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY an ultra-thin, soft, delicate warm dark-brown (#3A281E) storybook outer contour and minimal gentle lifted-hind-leg crease, rounded belly fold, and paw toe-divider hints matching mom_exotic_cream.jpg's finest soft stroke weight—position, scale, and shape must align 100% identically without moving or resizing. STRICTLY NO dense fur hatching, NO cross-hatching, NO sketchy inner hair lines, NO thick black ink outlines, NO hollow neck collar ring, NO tail stub, NO claws, NO paw pads or toe beans. NO fur fill, NO gray shading—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO head, ears, face, or tail. NO checkerboard, NO shadows.
```

#### 17. `assets/cats/poses/body_torso__pose_groom_leg__mask_tabby_mackerel.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`

```text
Using the uploaded grayscale leg-grooming cat body (body_torso__pose_groom_leg__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY soft-edged painterly mackerel tabby stripes curving naturally across the outer shoulder, side flank, lifted chubby hind leg, curled lower hind leg, and front legs in pure white (#FFFFFF) with soft feathered dry-pastel fur brush edges, STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the soft center belly and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray background halo, NO face, NO text.
```

#### 18. `assets/cats/poses/body_torso__pose_groom_leg__mask_bicolor_tuxedo.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`

```text
Using the uploaded grayscale leg-grooming cat body (body_torso__pose_groom_leg__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY the tuxedo/bicolor white fur areas (chest bib, round belly center, inner side and paw sock of the lifted hind leg, and all remaining paw socks) in clean soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the outer back, outer shoulder, outer thigh, and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 19. `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_a.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`

```text
Using the uploaded grayscale leg-grooming cat body (body_torso__pose_groom_leg__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 to 3 organic rounded calico Patch-A coat spots (primary color patches placed on the outer upper shoulder/back and upper-outer part of the lifted hind leg) in clean soft-feathered pure white (#FFFFFF), leaving generous black space on the lower hip and opposite flank for Patch-B. STRICTLY confined inside the body silhouette with ZERO spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 20. `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_b.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`
- **參考圖 2（互斥避讓）：** `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_a.png`

```text
Using body_torso__pose_groom_leg__fur_base.png as an EXACT pixel-locked silhouette guide and body_torso__pose_groom_leg__mask_calico_patch_a.png as a STRICT exclusion map (ZERO overlap with Patch-A white areas), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY 2 to 3 organic rounded calico Patch-B coat spots (secondary color patches placed on the lower hip/curled hind leg and outer front foreleg, cleanly separated from Patch-A) in soft-feathered pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO spillover outside the edge and ZERO overlap with Patch-A. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

#### 21. `assets/cats/poses/body_torso__pose_groom_leg__mask_starry_rare.png`
- **參考圖 1（像素鎖定）：** `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png`

```text
Using the uploaded grayscale leg-grooming cat body (body_torso__pose_groom_leg__fur_base.png) as an EXACT pixel-locked silhouette guide (zero pose, scale, or position change), generate a 1024x1024 pure grayscale pattern mask on a 100% solid pure black (#000000) background. Paint ONLY delicate dreamy starry sparkles, tiny soft nebula flecks, and gentle constellation dots scattered naturally along the outer shoulder, flank, and lifted chubby hind leg in pure white (#FFFFFF), STRICTLY confined inside the body silhouette with ZERO dots or spillover outside the edge. Keep the rest of the body and entire background 100% pure black (#000000). 0% saturation, NO outline border, NO gray halo, NO text.
```

### 21.5 成品 SHA-256 與位元組清冊（`batch-431-groom`）

| # | 成品路徑（Repo 相對） | Bytes | SHA-256 |
| --- | --- | --- | --- |
| 1 | `assets/cats/poses/body_torso__pose_groom_face__fur_base.png` | 263341 | `d20f9f8d05e91d8a40ec6d9eaa21b874683a7b7d72b9c6efe14a68f3b34963c1` |
| 2 | `assets/cats/poses/body_torso__pose_groom_face__linework.png` | 90468 | `5701976bf3e170c7c353e8bcad249b5aeca82a57725bcbd93c90a96abd7f67dd` |
| 3 | `assets/cats/poses/body_torso__pose_groom_face__mask_tabby_mackerel.png` | 162813 | `0b0b1602f0552ba5dbe637937eabb7fab6cad2d2bcd514f15bcd916f7eae0ce9` |
| 4 | `assets/cats/poses/body_torso__pose_groom_face__mask_bicolor_tuxedo.png` | 67630 | `67500b8a849f877007dd164579aca4bd81af458cc7611a8d05c824dfa00c7e4a` |
| 5 | `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_a.png` | 34666 | `9c6532e8e74c209abacc2bdc1350d0b12d3d836e79fb7aa734b7359052094f80` |
| 6 | `assets/cats/poses/body_torso__pose_groom_face__mask_calico_patch_b.png` | 19080 | `988ca5e065c8a25240d07ce7a83c75cd305fc99a3d6edcdd6522dee16012ae9e` |
| 7 | `assets/cats/poses/body_torso__pose_groom_face__mask_starry_rare.png` | 50623 | `1cd2363aab772c8d012439d26380c62eaf794ec1a23231980f9a7632a6dc471b` |
| 8 | `assets/cats/poses/body_torso__pose_groom_chest__fur_base.png` | 311904 | `5b1e933b79d79aaa1c9947b6591922437bce5124d2e5c1d061a5c5668dc83cef` |
| 9 | `assets/cats/poses/body_torso__pose_groom_chest__linework.png` | 98221 | `e6a25a4f4d6a40239a0f4bd38c9fa895537cda779330f0e06f92f012e136ec3a` |
| 10 | `assets/cats/poses/body_torso__pose_groom_chest__mask_tabby_mackerel.png` | 207921 | `7c7232ae14b8526c3963e6ac2d4f37a64653734547c82ebe615c0a4829887841` |
| 11 | `assets/cats/poses/body_torso__pose_groom_chest__mask_bicolor_tuxedo.png` | 48235 | `48fbc7c5dc77b429973031bc2c0b2bb7eceb47fcbcca63617f48f89162e54616` |
| 12 | `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_a.png` | 32685 | `341cb442c4dfd42d291f131df3b0219a9c5f9bdddfaee307a23ef579af05ad3a` |
| 13 | `assets/cats/poses/body_torso__pose_groom_chest__mask_calico_patch_b.png` | 27138 | `a7ec0d2de882b4dea4b49876244fa27c1540ba83208e69665bc4f2fc698acd3a` |
| 14 | `assets/cats/poses/body_torso__pose_groom_chest__mask_starry_rare.png` | 16571 | `e4e050f02ed3690a6c9ba6441d8a4d8b1eb4a623e9643fe8fbba0bbba15953e6` |
| 15 | `assets/cats/poses/body_torso__pose_groom_leg__fur_base.png` | 306193 | `9e6fe43e1e00d8d4afac54abba29a042b9897926ae56f7418341c89dc50af57c` |
| 16 | `assets/cats/poses/body_torso__pose_groom_leg__linework.png` | 87795 | `60c61801916b5579bbfd1a1fdd5e906cb24bd53ec47e4901a6567637251791d4` |
| 17 | `assets/cats/poses/body_torso__pose_groom_leg__mask_tabby_mackerel.png` | 160430 | `c3363972bffeb5e33680eaef5cf3d75f0f80db286fb3fd141e4ce691a643699d` |
| 18 | `assets/cats/poses/body_torso__pose_groom_leg__mask_bicolor_tuxedo.png` | 86522 | `3bbe75d7763660647d26540dea539d693d722ad96ac98c105585de4cbd3fcb4a` |
| 19 | `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_a.png` | 34819 | `c2909aa91984b16497d159b26b99b416f6fdddeb67b8959bb2eb2ab408a11135` |
| 20 | `assets/cats/poses/body_torso__pose_groom_leg__mask_calico_patch_b.png` | 29694 | `d2aac25a4ffd8f248038f1cfda15d158527fea3898a33350579194919c753513` |
| 21 | `assets/cats/poses/body_torso__pose_groom_leg__mask_starry_rare.png` | 46558 | `1fc6e993904f5ac0d4d1d63f3be386d164a823d4223e791a92d5d5d42f00410a` |


---

<a id="sec-437"></a>

## 第二十二章 #437｜SHINUAN-SHOP-01（Issue #437）商店與背包美術 Prompt（SHOP-01～SHOP-14）

- **來源 Issue：** [#437](https://github.com/blissjoy/shinuan/issues/437)
- **規格依據：** [SPEC-SHOP-01-shop-storefront-backpack.md](SPEC-SHOP-01-shop-storefront-backpack.md) §5（美術素材清單 `SHOP-01`～`SHOP-14`）
- **決策與登錄依據：** 已依 `SHINUAN-SHOP-01` PO 決策 `D-437-09` 完成 `#423` 商業化登錄，正式資產移入 `assets/scene/shop/` 並納入 `assets/scene/manifest.json` 與 `assets/registry/scene.registry.json`（`status: "approved"`、`license.status: "verified"`）。
- **統一風格基準：** 2D 手繪溫馨繪本風，延續暖深棕 `#3A281E` 細緻彩鉛線稿、柔和粉彩／水彩填色與暖奶油光影；除 `SHOP-02` 為滿版 16:7 橫幅外，其餘 13 張均以純白底（`#FFFFFF`）生成後，經邊界連通漫水填滿（flood-fill）＋ 孔洞清理 ＋ 抗鋸齒羽化去背為 `512 × 512` RGBA 8-bit 透明 PNG。

### 22.1 資產清冊與檔案規格（14 張）

| 資產 ID | 槽位名稱 | 目標路徑（Repo 相對） | 尺寸 | Bytes | SHA-256 |
| --- | --- | --- | --- | ---: | --- |
| `SHOP-01` | 拾暖小舖 Logo | `assets/scene/shop/shop_store_shinuan_logo.png` | `512 × 512`（RGBA 透明底） | 177726 | `4cefe8eaedb3d2f8d75b9d590bc484054c7a951817aace9e7f7741833c174078` |
| `SHOP-02` | 拾暖小舖橫幅 | `assets/scene/shop/shop_store_shinuan_banner.png` | `1200 × 525`（RGBA 滿版無去背） | 780918 | `6baeb724e7808b670dfc091fb2db3e6f5a11cc302514ab657d6c35c1ecbbd8ce` |
| `SHOP-03` | 基礎日常乾糧商品圖 | `assets/scene/shop/shop_item_free_kibble.png` | `512 × 512`（RGBA 透明底） | 200208 | `4f25e2e8a2c0367660a46e8ee1f9ceb9a9d7fafb562e70ab80f391172161e0e9` |
| `SHOP-04` | 過濾飲用水商品圖 | `assets/scene/shop/shop_item_free_water.png` | `512 × 512`（RGBA 透明底） | 156842 | `ee42bcc0004763d6e3809174323173a30887640903b45b215b2d00b2002476d2` |
| `SHOP-05` | 空貨架籌備中插圖 | `assets/scene/shop/shop_empty_shelf.png` | `512 × 512`（RGBA 透明底） | 218286 | `f1f7a44c38d9deb875cb1b8ddba27a426b1d4df57b80214407c387b42ef281c3` |
| `SHOP-06` | 背包空白庫存插圖 | `assets/scene/shop/shop_empty_backpack.png` | `512 × 512`（RGBA 透明底） | 181775 | `dd34fe0f1c8fa145679373043bb8afadec38eae9cea297a4cccb48bad4d684d2` |
| `SHOP-07` | 小窩工具列「商店」圖示 | `assets/scene/shop/shop_toolbar_shop.png` | `512 × 512`（RGBA 透明底） | 156085 | `5284e01be809b047a9e635bca73052b4608def6b0c227df2ee29401733203ea7` |
| `SHOP-08` | 小窩工具列「背包」圖示 | `assets/scene/shop/shop_toolbar_backpack.png` | `512 × 512`（RGBA 透明底） | 180243 | `f7fd47c607a05b5c98b4d17bd4c03187c550dd308e71758199668d4cc35ecb03` |
| `SHOP-09` | 拾暖積分小金幣圖示 | `assets/scene/shop/shop_ico_coin.png` | `512 × 512`（RGBA 透明底） | 243221 | `af10b86d902f751dcf520240100ffd246fe50a6cfe9560b78fa800810cde087d` |
| `SHOP-10` | 成分探索小本子圖示 | `assets/scene/shop/shop_ico_explore_book.png` | `512 × 512`（RGBA 透明底） | 173331 | `6d2423b264d4574e64bfdc172a28bd7daae911cd3cd8ebe281918e977b727597` |
| `SHOP-11` | 分類「全部」選物小籃子圖示 | `assets/scene/shop/shop_ico_cat_all.png` | `512 × 512`（RGBA 透明底） | 242436 | `7322f43cf0e2db40686e36b4c5a7aa76d9f8c37ce4f97b1501b3610568390d44` |
| `SHOP-12` | 分類「零食肉泥」小魚乾圖示 | `assets/scene/shop/shop_ico_cat_treat.png` | `512 × 512`（RGBA 透明底） | 154953 | `de6ccbce434dec9aaa468ed51dee4ed2d86a92c308a1b499c2fb50d31edfc858` |
| `SHOP-13` | 「合作品牌籌備中」小舖預告圖示 | `assets/scene/shop/shop_store_coming_soon.png` | `512 × 512`（RGBA 透明底） | 207162 | `893cc2833e3a5e4750ec62d9ab9632f151d0e557509bad91a320fe712664df31` |
| `SHOP-14` | 「免費無限」暖心徽章圖示 | `assets/scene/shop/shop_ico_free_heart.png` | `512 × 512`（RGBA 透明底） | 132258 | `f117a27692d79c4fface12e9de8c137aeda953024a886aa85ef443000f7cfa7f` |

### 22.2 參考圖與 Prompt 紀錄（`SHOP-01`～`SHOP-14`）

#### SHOP-01｜拾暖小舖 Logo（`assets/scene/shop/shop_store_shinuan_logo.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`（溫馨木屋／門牌風格）、`docs/art-references/mom_exotic_cream.jpg`（2D 手繪暖深棕 `#3A281E` 線稿與水彩質感）
- **核心 Prompt 摘要：** 1:1 圓形商店徽章，純白外圍背景（`#FFFFFF`）便於去背，深棕線稿閉合圓框內保留暖奶油底色；上方為珊瑚粉波浪遮雨棚，中央為帶貓耳屋頂、貓掌木牌、門鈴與半開木門的溫馨木屋（「拾暖小舖」標誌），無文字與 UI 邊框。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook icon/logo for a cozy virtual cat pet shop named "拾暖小舖", matching the exact illustration style, warm dark-brown outline (#3A281E), and soft pastel colored-pencil/gouache texture of the reference image (assets/scene/props/prop_home_house.png).
Centered circular emblem design suitable for a mobile app store avatar (safe circular margin, nothing clipped at edges). Inside a soft warm cream circular badge (#FFF4E2) with a gentle warm coral-apricot awning/roof trim (#EFA091) at the top, feature a cute cozy wooden cat-shop storefront icon combined with a tiny warm golden cat paw print (#FEE48B) and a small hanging bell. Strictly NO text, NO letters, NO numbers, NO Chinese characters. Clean pure white solid background (#FFFFFF) outside the circular emblem so it can be cleanly masked or cropped. Cozy, friendly, uncluttered, readable even when scaled down to 48x48 px.
```

#### SHOP-02｜拾暖小舖橫幅（`assets/scene/shop/shop_store_shinuan_banner.png`）
- **參考圖：** `assets/scene/backgrounds/room_bg__warm_day.png`（暖奶油牆面、日照窗景與木質層架）、`assets/scene/furniture/furn_shelf_wood.png`
- **核心 Prompt 摘要：** 16:9 生成後置中裁切為 `1200 × 525`（16:7）滿版無去背橫幅；左側為暖光透入的木框窗與米白紗簾、兩層懸浮木架（擺放牛皮紙糧袋、粉陶碗、小盆栽與小銅鈴），中右側預留大片乾淨暖奶油牆面供小舖標題與徽章疊加，無貓咪、無文字、無 UI 元件。
```text
Generate 1 wide landscape banner illustration (aspect ratio 16:7 or 16:9 wide horizontal) for the header banner of a cozy virtual cat pet shop called "拾暖小舖", matching the exact warm storybook 2D hand-drawn illustration style, soft sunlit gouache/colored-pencil texture, and warm dark-brown outlines (#3A281E) of the reference image (assets/scene/backgrounds/room_bg__warm_day.png).
Cozy sunny wooden window sill and warm timber display shelf of a neighborhood cat boutique shop. On the left third of the banner: neat tiny wooden shelves holding a cute kraft-paper cat food pouch, a small ceramic cat water bowl, a potted green plant, and a tiny hanging bell catching soft warm morning sunlight. On the right two-thirds of the banner: softer, calmer, uncluttered warm cream wall and sunlit window light (#FDF6E6 / #FFF4E2) so overlaid dark-brown store title text remains effortlessly legible. Strictly NO text, NO letters, NO numbers, NO watermarks, NO characters/cats blocking the right text area. Warm, peaceful, cohesive with #FDF6E6, #FFF4E2, #EFA091, #FEE48B palette.
```

#### SHOP-03｜基礎日常乾糧商品圖（`assets/scene/shop/shop_item_free_kibble.png`）
- **參考圖：** `assets/scene/furniture/furn_food_bowl__full.png`（珊瑚橘／奶油陶碗與乾糧顆粒質感）、`docs/art-references/mom_exotic_cream.jpg`
- **核心 Prompt 摘要：** 1:1 置中商品圖，純白底（`#FFFFFF`）；左側立放牛皮紙夾鏈貓糧袋（中央奶油色貼紙印有簡約貓頭與小魚圖案），右前方擺放盛滿圓潤棕色乾糧顆粒的珊瑚粉邊奶油陶碗，採 2.5D 繪本手繪水彩與 `#3A281E` 細線稿，無文字標籤。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook product illustration for "基礎日常乾糧" (Basic Daily Cat Kibble) in a cozy virtual pet shop, matching the exact hand-drawn dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference image (assets/scene/props/prop_kibble_bowl.png).
Centered product icon with generous white margin on a 100% pure solid flat white background (#FFFFFF) for easy transparent cutout later. A charming standing kraft-paper cat food pouch (warm tan paper with a subtle cream label featuring ONLY a tiny cute cat-face silhouette and golden fish icon—strictly NO text, NO letters, NO numbers) paired neatly beside/behind a small round cream ceramic bowl filled with crisp golden-brown cat kibble pellets. Soft warm storybook lighting, subtle grounded soft shadow only directly beneath the pouch and bowl (keep outer background clean pure #FFFFFF). Strictly NO text, NO brand words, NO watermarks, NO clipping at canvas edges.
```

#### SHOP-04｜過濾飲用水商品圖（`assets/scene/shop/shop_item_free_water.png`）
- **參考圖：** `assets/scene/furniture/furn_water_bowl__full.png`（奶油陶水碗與清澈天藍水面波紋）、`docs/art-references/mom_exotic_cream.jpg`
- **核心 Prompt 摘要：** 1:1 置中商品圖，純白底（`#FFFFFF`）；左側為附軟木塞的透明圓肚玻璃水壺（盛裝清澈微泛氣泡的天藍飲用水，保留水色與高光），右前方為圓形奶油白陶瓷水碗（盛滿泛起中心水波的純淨天藍飲用水），採 `#3A281E` 細線稿與柔和繪本陰影，無文字。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook product illustration for "過濾飲用水" (Fresh Filtered Cat Drinking Water) in a cozy virtual pet shop, matching the exact hand-drawn dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference image (assets/scene/props/prop_water_bowl.png).
Centered product icon with generous pure white margin on a 100% pure solid flat white background (#FFFFFF) for easy transparent cutout later. A charming clear glass water carafe/pitcher with a wooden lid (filled with crystal-clear soft sky-blue filtered water #B6D3EA and tiny sparkling water droplets) paired neatly beside a matching round cream ceramic cat water bowl filled with fresh glistening water. Soft warm storybook lighting, subtle grounded shadow only directly beneath the pitcher and bowl (keep outer background clean pure #FFFFFF). Strictly NO text, NO letters, NO numbers, NO watermarks, NO clipping at canvas edges.
```

#### SHOP-05｜空貨架籌備中插圖（`assets/scene/shop/shop_empty_shelf.png`）
- **參考圖：** `assets/scene/furniture/furn_shelf_wood.png`（木架質感）、`docs/art-references/mom_exotic_cream.jpg`（橘白小貓比例與手繪質感）
- **核心 Prompt 摘要：** 1:1 空分類插圖，純白底（`#FFFFFF`）；三層空置開放式原木展示架（左下斜靠小黑板立牌），右側一隻繫著珊瑚粉圍裙的可愛橘白小貓正揮動羽毛撢子擦拭閃亮貨架，呈現「主廚籌備中」的溫馨氛圍；開放架層間保留淨空背景，無商品與文字。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook empty-state illustration for an empty pet-shop category shelf ("Coming Soon / Preparing Goodies"), matching the exact warm dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference image (assets/scene/furniture/furn_shelf_wood.png).
Centered vignette with generous pure white margin on a 100% pure solid flat white background (#FFFFFF). A neat, cozy two-tier warm wooden shop shelf that is currently empty and sparkling clean (with two tiny golden twinkle stars #FEE48B), beside a cute small cream-ginger shopkeeper kitten wearing a soft coral-apricot apron (#EFA091) gently dusting the shelf with a fluffy cream feather duster, plus a tiny blank wooden chalkboard sign leaning against the shelf leg. Strictly NO text, NO letters, NO numbers, NO words on the chalkboard. Cozy, hopeful, inviting mood; no clipping at canvas edges.
```

#### SHOP-06｜背包空白庫存插圖（`assets/scene/shop/shop_empty_backpack.png`）
- **參考圖：** `docs/art-references/mom_exotic_cream.jpg`（小貓耳朵花紋與 `#3A281E` 細線稿）
- **核心 Prompt 摘要：** 1:1 空狀態導流插圖，純白底（`#FFFFFF`）；奶油米白搭配珊瑚粉滾邊與貓掌金釦的帆布後背包拉開上蓋，一隻小橘貓藏身包內探出頭頂與雙耳，上方飄出虛線小魚乾的幻想雲朵泡泡，傳達「還沒買過其他好料」的期待感，無文字。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook empty-state illustration for an empty cat treat backpack inventory ("No purchased treats yet"), matching the exact warm dark-brown outline (#3A281E) and soft pastel colored-pencil/gouache texture of the reference image (assets/scene/props/prop_home_house.png).
Centered vignette with generous pure white margin on a 100% pure solid flat white background (#FFFFFF). An open cozy cream-and-coral canvas pet tote backpack (#FFF4E2 body with #EFA091 straps and tiny golden cat-paw clasp) sitting upright and empty, with two cute curious cat ears peeking from behind the bag and a soft floating thought bubble above containing ONLY a simple dashed outline of a little fish treat (suggesting space waiting to be filled). Strictly NO text, NO letters, NO numbers, NO watermarks, NO clipping at canvas edges. Warm, adorable, clean and uncluttered.
```

#### SHOP-07｜小窩工具列「商店」圖示（`assets/scene/shop/shop_toolbar_shop.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`、`docs/art-references/mom_exotic_cream.jpg`
- **核心 Prompt 摘要：** 1:1 小窩工具列功能按鈕圖示，純白底（`#FFFFFF`）；正面微俯視 2.5D 可愛木質小店攤位，頂部為刻有貓掌徽章的原木招牌，搭配珊瑚粉與奶油白相間條紋遮雨棚及木紋櫃台，輪廓飽滿明確以確保縮圖仍具高辨識度，無文字。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI toolbar button icon for "商店" (Pet Shop Stall), matching the exact thick warm dark-brown outline (#3A281E), compact bold silhouette, and soft colored-pencil/gouache texture of the reference toolbar icon (assets/scene/props/prop_home_house.png).
Centered single compact object icon with generous pure white margin on a 100% pure solid flat white background (#FFFFFF) for clean transparent cutout. A charming miniature wooden market shop stall with a scalloped coral-and-cream striped awning (#EFA091 & #FFF4E2), a tiny golden cat-paw wooden signboard on top, and a neat little wooden counter below. Designed to remain super crisp and immediately recognizable as "Shop" inside a 60x60 px circular home-room toolbar button. Strictly NO text, NO letters, NO numbers, NO ground shadow sprawling outward, NO edge clipping.
```

#### SHOP-08｜小窩工具列「背包」圖示（`assets/scene/shop/shop_toolbar_backpack.png`）
- **參考圖：** `SHOP-06_empty_backpack.jpg`（統一帆布材質、珊瑚粉與貓掌釦元素）、`docs/art-references/mom_exotic_cream.jpg`
- **核心 Prompt 摘要：** 1:1 小窩工具列功能按鈕圖示，純白底（`#FFFFFF`）；立體飽滿的 3/4 側面暖卡其棕帆布後背包，配珊瑚粉翻蓋、立體金色貓掌包釦與前側奶油白拉鍊袋，線稿清晰、無商品外露、無文字與地面重影。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI toolbar button icon for "背包" (Pet Care Backpack), matching the exact thick warm dark-brown outline (#3A281E), compact bold silhouette, and soft colored-pencil/gouache texture of the reference toolbar icon (assets/scene/props/prop_home_house.png).
Centered single compact object icon with generous pure white margin on a 100% pure solid flat white background (#FFFFFF) for clean transparent cutout. A charming rounded warm tan-and-coral canvas backpack (#EFA091 flap with #FFF4E2 cream front pocket, tiny golden cat-paw clasp #FEE48B, and neat rounded top handle). Designed to remain super crisp and immediately recognizable as "Backpack" inside a 60x60 px circular home-room toolbar button. Strictly NO text, NO letters, NO numbers, NO ground shadow sprawling outward, NO edge clipping.
```

#### SHOP-09｜拾暖積分小金幣圖示（`assets/scene/shop/shop_ico_coin.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`（厚實暖深棕 `#3A281E` 線稿與水彩／色鉛筆質感）
- **核心 Prompt 摘要：** 1:1 圓形積分金幣圖示，純白底（`#FFFFFF`）；暖奶油金幣面（`#FEE48B`）搭配蜂蜜金立體外框、中央壓印可愛貓掌印與左上方柔和星芒反光，設計於 24×24 縮圖亦保持高辨識度，無文字與地面陰影。
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI icon for "拾暖積分金幣" (Warm Cat-Paw Gold Coin) used in the pet shop header and price pills, matching the exact thick warm dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference icon (assets/scene/props/prop_home_house.png).
Centered single circular golden coin icon with generous pure white margin on a 100% pure solid flat white background (#FFFFFF) for clean transparent cutout. Warm butter-gold coin (#FEE48B) with a slightly deeper honey-gold rim and an embossed cute tiny cat-paw mark in the center, plus a tiny soft sparkle highlight on the upper-left rim. Bold, crisp silhouette designed to stay instantly readable even at 24x24 px in a mobile UI header. Strictly NO text, NO numbers, NO letters, NO cast ground shadow, NO edge clipping.
```

#### SHOP-10｜成分探索小本子圖示（`assets/scene/shop/shop_ico_explore_book.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI icon for "成分探索小本子" (Ingredient Exploration Mini-Book with Magnifying Glass) used in the pet shop exploration progress bar, matching the exact thick warm dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference icon (assets/scene/props/prop_home_house.png).
Centered compact icon with generous pure white margin on a 100% pure solid flat white background (#FFFFFF) for clean transparent cutout. A charming small open cream notebook (#FFF4E2) with a soft sage-green cover (#BFCEAD) and a tiny warm coral magnifying glass (#EFA091) resting diagonally over the right page, suggesting inspecting pet nutrition info. Bold, crisp silhouette designed to remain clearly readable even at 28x28 px. Strictly NO text, NO numbers, NO letters, NO cast ground shadow, NO edge clipping.
```

#### SHOP-11｜分類「全部」選物小籃子圖示（`assets/scene/shop/shop_ico_cat_all.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI icon for "選物小籃子" (Woven Pet Shopping Basket) used for the "All" category tab, matching the exact thick warm dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference icon (assets/scene/props/prop_home_house.png).
Centered compact woven honey-tan picnic/shopping basket with a curved handle, lined with a soft cream cloth (#FFF4E2) and a tiny coral-pink cat-paw tag (#EFA091) hanging on the front. Generous pure flat white margin (#FFFFFF), bold silhouette readable at 28x28 px, strictly NO text, NO numbers, NO cast ground shadow, NO edge clipping.
```

#### SHOP-12｜分類「零食肉泥」小魚乾圖示（`assets/scene/shop/shop_ico_cat_treat.png`）
- **參考圖：** `assets/scene/props/prop_kibble_bowl.png`
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI icon for "貓咪零食小魚乾" (Crispy Cat Fish Treat) used for the Treats category tab, matching the exact thick warm dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference icon (assets/scene/props/prop_kibble_bowl.png).
Centered compact cute dried golden-tan fish biscuit/treat (#FEE48B & warm caramel) paired with a tiny pink-coral treat pouch corner accent (#EFA091), generous pure flat white margin (#FFFFFF), bold silhouette readable at 28x28 px, strictly NO text, NO numbers, NO cast ground shadow, NO edge clipping.
```

#### SHOP-13｜「合作品牌籌備中」小舖預告圖示（`assets/scene/shop/shop_store_coming_soon.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI emblem for "合作品牌籌備中" (Partner Brand Boutique Coming Soon) used in the shop storefront strip, matching the exact warm dark-brown outline (#3A281E) and soft pastel colored-pencil/gouache texture of the reference icon (assets/scene/props/prop_home_house.png).
Centered circular soft cream badge (#FFF4E2) with a muted sage-and-butter striped mini awning (#BFCEAD & #FEE48B) over a cozy closed ribbon-wrapped gift storefront door and two tiny golden twinkle stars, conveying warm anticipation for upcoming partner brands. Pure flat white background (#FFFFFF) outside the badge, strictly NO text, NO letters, NO numbers, NO edge clipping.
```

#### SHOP-14｜「免費無限」暖心徽章圖示（`assets/scene/shop/shop_ico_free_heart.png`）
- **參考圖：** `assets/scene/props/prop_home_house.png`
```text
Generate 1 square (1:1) 2D hand-drawn warm storybook UI badge icon for "免費無限暖心供應" (Free Unlimited Care Heart-Paw Badge) used in the backpack free-supply header, matching the exact thick warm dark-brown outline (#3A281E) and soft colored-pencil/gouache texture of the reference icon (assets/scene/props/prop_home_house.png).
Centered plump sage-green heart-shaped badge (#BFCEAD) with a warm cream inner cat-paw print (#FFF4E2) and a tiny butter-gold sparkle (#FEE48B) at the upper right. Generous pure flat white margin (#FFFFFF), crisp silhouette readable at 24x24 px, strictly NO text, NO numbers, NO cast ground shadow, NO edge clipping.
```


---

<a id="agy-index"></a>

## 附錄｜Antigravity 產圖提示詞與資產索引

> 本附錄為 Issue #423 之補充紀錄，依據基準提交 `f3ef2fa9635dac47e247a1a46e8d2a0599a2b5d4` 與當時的 Master PRD `v2.1.41` 整理歷來 agy（Antigravity）圖檔產圖工具呼叫 Prompt 與登錄清冊對照索引。
>
> 本次整合基準為 `f3d26c1`（Master PRD `v2.1.42`），沿用原始查核時點的分組與證據強度。兩張母圖的指令僅供追溯，未重跑裁切，無法證明每張切圖對應的實際呼叫。
>
> [回到總表](#top) ｜ [依資產分組查找](#grouped-index) ｜ [依指令查找](#prompt-library)

<a id="toc"></a>
### 目錄導覽

- [統計總覽](#summary)
- [證據等級與使用限制](#evidence-limitations)
- [分組索引（149 筆登錄清冊資產）](#grouped-index)
  - [依資產前綴速查](#prefix-index)
  - [群組 A：逐字證據資產（2 筆）](#group-verbatim)
  - [群組 B：按名稱候選資產（80 筆）](#group-candidate)
  - [群組 C：既有總表定位資產（67 筆）](#group-catalog)
- [未綁定之額外工具呼叫（13 筆）](#unbound-calls)
- [實際工具 Prompt 原文庫（118 筆去重）](#prompt-library)
- [資料完整性核對摘要](#integrity-summary)

<a id="summary"></a>
### 統計總覽

本次共涵蓋 **161 項資產**。原分組收錄 149 項，另有 12 張由兩張合圖切出。去重後的工具提示詞共 **120 段**，原分組的 118 段中，40 段與前文完全相同，直接連回原文，另 78 段保留在本附錄。其餘 2 段合圖指令與 12 張切圖的對照見下列章節。

- [2-1 狀態氣泡圖示（8 張）](#batch-02-status-icons)
- [2-2 照護與互動道具（4 張）](#batch-02-care-props)

#### 原分組統計（不含上述 12 張切圖）

| 統計項目 | 數量 | 說明 |
| --- | ---: | --- |
| 原分組資產數 | 149 | 完整涵蓋全部資產 ID，不遺漏、不合併 |
| 群組 A：逐字證據資產 | 2 | 具逐字對應證據之工具 Prompt 綁定 |
| 群組 B：按名稱候選資產 | 80 | 按名稱比對之候選呼叫，含重試所有候選皆保留 |
| 群組 C：既有總表定位資產 | 67 | 以 [定稿批次總覽](#top) 錨點與標題定位 |
| 既有總表項目附有 SHA-256 雜湊 | 67 | 58 筆沿用原紀錄，9 筆由總表原文補算 |
| 程式比對既有總表圍欄命中數 | 67 / 67 | 比對基準提交 `f3ef2fa` 總表的 344 個圍欄區塊之 SHA-256。另增 2 段合圖與附錄 78 段後共 424 個區塊，新增區塊不計入 67 / 67 |
| 清冊與工具呼叫的關聯筆數 | 117 | 含重試候選，同一呼叫可對應多張資產 |
| 未綁定之額外工具呼叫 | 13 | 另列專節，提供名稱候選供查找 |
| 原分組去重 Prompt 數 | 118 | 每段附 SHA-256 與錨點。另 2 段合圖指令見第 2 批，合計 120 段 |

#### 原始分組的 `fidelity` 欄位分布（149 筆）

以下為歷史欄位統計。查核時須分清逐字對應、名稱候選及總表定位。名稱或文件雜湊相符，不能據此認定採用版本或授權通過。

| 原始 `fidelity` 值 | 資產筆數 |
| --- | ---: |
| `name-matched-record` | 147 |
| `verbatim` | 2 |

<a id="evidence-limitations"></a>
### 證據等級與使用限制

1. **證據等級區分**：
   - **逐字證據（2 筆）**：登錄清冊項目與工具呼叫 Prompt 之間具明確逐字證據紀錄。
   - **按名稱候選（80 筆）**：依檔案或呼叫名稱對應之候選工具呼叫。若單一資產曾進行多次重試，**所有候選呼叫皆完整保留**，不臆測或裁決最終採用版本。
   - **既有總表定位（67 筆）**：清冊中無獨立工具 Prompt 綁定，改以 [定稿批次總覽](#top) 之章節錨點（如 `#sec-313`）與標題定位；67 筆均可比對總表原文。
   - **未綁定呼叫（13 筆）**：存在於工具紀錄但未綁定至登錄清冊之呼叫，獨立列於[未綁定之額外工具呼叫](#unbound-calls)。
2. **資料邊界與不推論原則**：
   - 僅收錄已紀錄之 agy 工具呼叫資料，**不推論、不補寫未紀錄之呼叫**。
   - **不混入 Gemini 網頁版**或其他非 agy 工具來源之產圖 Prompt。
   - 不包含私人路徑、機密憑證、完整對話全文或模型內部思考內容。
3. **授權與驗證聲明**：
   - 本附錄僅作技術彙整與索引，**不改變任何既有圖檔或文字之授權條款**。
   - 所有雜湊值與對應關係均由程式依輸入資料直接產生，**不構成人工審核或已驗證之聲明**。

<a id="grouped-index"></a>
### 分組索引（149 筆登錄清冊資產）

<a id="prefix-index"></a>
#### 依資產前綴速查

| 集合 | 總數 | 逐字證據 | 按名稱候選 | 既有總表定位 |
| --- | ---: | ---: | ---: | ---: |
| exotic_flat_face | 8 | 2 | 6 | 0 |
| shared_variants | 72 | 0 | 72 | 0 |
| poses | 8 | 0 | 0 | 8 |
| side_walk | 49 | 0 | 0 | 49 |
| scene | 12 | 0 | 2 | 10 |

<a id="group-verbatim"></a>
#### 群組 A：逐字證據資產（2 筆）

以下資產具逐字對應之 agy 工具呼叫證據，點擊 Prompt Key 可查閱完整 SHA-256 及原文或其頁內連結。

| # | 資產 ID | 檔案 | 證據標記 (`fidelity`) | 呼叫紀錄（`step` / `name` / Prompt Key） |
| ---: | --- | --- | --- | --- |
| 1 | `exotic_flat_face:ear_L__small_round__linework` | assets/cats/exotic_flat_face/ear_L__small_round__linework.png | `verbatim` | step 4｜ear_pair__small_round__linework｜[`Paea89d989fb9`](#prompt-Paea89d989fb9) |
| 2 | `exotic_flat_face:ear_R__small_round__linework` | assets/cats/exotic_flat_face/ear_R__small_round__linework.png | `verbatim` | step 4｜ear_pair__small_round__linework｜[`Paea89d989fb9`](#prompt-Paea89d989fb9) |

<a id="group-candidate"></a>
#### 群組 B：按名稱候選資產（80 筆）

以下資產依名稱對應至 agy 工具呼叫候選；同一資產若有多筆重試紀錄，所有候選皆完整列出並連結至對應的指令紀錄。

| # | 資產 ID | 檔案 | 證據標記 (`fidelity`) | 候選數 | 候選呼叫紀錄（`step` / `name` / Prompt Key） |
| ---: | --- | --- | --- | ---: | --- |
| 1 | `exotic_flat_face:arm_L__standard__linework` | assets/cats/exotic_flat_face/arm_L__standard__linework.png | `name-matched-record` | 1 | step 4｜arm_pair__standard__linework｜[`P31c39c8b314f`](#prompt-P31c39c8b314f) |
| 2 | `exotic_flat_face:arm_R__standard__linework` | assets/cats/exotic_flat_face/arm_R__standard__linework.png | `name-matched-record` | 1 | step 4｜arm_pair__standard__linework｜[`P31c39c8b314f`](#prompt-P31c39c8b314f) |
| 3 | `exotic_flat_face:body_torso__chubby__linework` | assets/cats/exotic_flat_face/body_torso__chubby__linework.png | `name-matched-record` | 1 | step 4｜body_torso__chubby__linework｜[`P1f6719094478`](#prompt-P1f6719094478) |
| 4 | `exotic_flat_face:eye_iris__standard__pupil_highlight` | assets/cats/exotic_flat_face/eye_iris__standard__pupil_highlight.png | `name-matched-record` | 1 | step 4｜eye_iris__standard__pupil_highlight｜[`P226d134be3e7`](#prompt-P226d134be3e7) |
| 5 | `exotic_flat_face:eyelid_expr__neutral__linework` | assets/cats/exotic_flat_face/eyelid_expr__neutral__linework.png | `name-matched-record` | 1 | step 4｜eyelid_expr__neutral__linework｜[`P15a0e056f88d`](#prompt-P15a0e056f88d) |
| 6 | `exotic_flat_face:nose__standard__linework` | assets/cats/exotic_flat_face/nose__standard__linework.png | `name-matched-record` | 1 | step 4｜nose__standard__linework｜[`P5aa1846c79e3`](#prompt-P5aa1846c79e3) |
| 7 | `shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo` | assets/cats/shared_variants/body_torso__giant_fluffy__mask_bicolor_tuxedo.png | `name-matched-record` | 3 | step 3｜body_torso_giant_fluffy_mask_bicolor_tuxedo｜[`P9abb5952c3ab`](#prompt-P9abb5952c3ab)<br>step 5｜body_torso_giant_fluffy_mask_bicolor_tuxedo｜[`Peed18472a861`](#prompt-Peed18472a861)<br>step 7｜body_torso_giant_fluffy_mask_bicolor_tuxedo_v2｜[`Pa6fdf06a5780`](#prompt-Pa6fdf06a5780) |
| 8 | `shared_variants:body_torso__giant_fluffy__mask_calico_patch_a` | assets/cats/shared_variants/body_torso__giant_fluffy__mask_calico_patch_a.png | `name-matched-record` | 1 | step 3｜body_torso_giant_fluffy_mask_calico_patch_a｜[`P0b2da5ca9da0`](#prompt-P0b2da5ca9da0) |
| 9 | `shared_variants:body_torso__giant_fluffy__mask_calico_patch_b` | assets/cats/shared_variants/body_torso__giant_fluffy__mask_calico_patch_b.png | `name-matched-record` | 2 | step 4｜body_torso_giant_fluffy_mask_calico_patch_b｜[`P3a3a6b2d620a`](#prompt-P3a3a6b2d620a)<br>step 6｜body_torso_giant_fluffy_mask_calico_patch_b_v2｜[`P44c948ecf08b`](#prompt-P44c948ecf08b) |
| 10 | `shared_variants:body_torso__giant_fluffy__mask_starry_rare` | assets/cats/shared_variants/body_torso__giant_fluffy__mask_starry_rare.png | `name-matched-record` | 2 | step 3｜body_torso_giant_fluffy_mask_starry_rare｜[`Pbdcd1963e071`](#prompt-Pbdcd1963e071)<br>step 5｜body_torso_giant_fluffy_mask_starry_rare_v2｜[`P21c2647d36b6`](#prompt-P21c2647d36b6) |
| 11 | `shared_variants:body_torso__giant_fluffy__mask_tabby_mackerel` | assets/cats/shared_variants/body_torso__giant_fluffy__mask_tabby_mackerel.png | `name-matched-record` | 1 | step 3｜body_torso_giant_fluffy_mask_tabby_mackerel｜[`P2e00d4ed9ff5`](#prompt-P2e00d4ed9ff5) |
| 12 | `shared_variants:body_torso__large_fluffy__fur_base` | assets/cats/shared_variants/body_torso__large_fluffy__fur_base.png | `name-matched-record` | 1 | step 4｜body_torso_large_fluffy_fur_base｜[`P7879f7ae570d`](#prompt-P7879f7ae570d) |
| 13 | `shared_variants:body_torso__large_fluffy__linework` | assets/cats/shared_variants/body_torso__large_fluffy__linework.png | `name-matched-record` | 1 | step 4｜body_torso__large_fluffy__linework｜[`Pc347d63e29c3`](#prompt-Pc347d63e29c3) |
| 14 | `shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo` | assets/cats/shared_variants/body_torso__large_fluffy__mask_bicolor_tuxedo.png | `name-matched-record` | 3 | step 3｜body_torso_large_fluffy_mask_bicolor_tuxedo｜[`Pe7c23f9e15dc`](#prompt-Pe7c23f9e15dc)<br>step 5｜body_torso_large_fluffy_mask_bicolor_tuxedo｜[`P351904b0cb96`](#prompt-P351904b0cb96)<br>step 7｜body_torso_large_fluffy_mask_bicolor_tuxedo｜[`P408b67fb0dd3`](#prompt-P408b67fb0dd3) |
| 15 | `shared_variants:body_torso__large_fluffy__mask_calico_patch_a` | assets/cats/shared_variants/body_torso__large_fluffy__mask_calico_patch_a.png | `name-matched-record` | 1 | step 3｜body_torso_large_fluffy_mask_calico_patch_a｜[`P709b37291fcb`](#prompt-P709b37291fcb) |
| 16 | `shared_variants:body_torso__large_fluffy__mask_calico_patch_b` | assets/cats/shared_variants/body_torso__large_fluffy__mask_calico_patch_b.png | `name-matched-record` | 2 | step 4｜body_torso_large_fluffy_mask_calico_patch_b｜[`P082dc330d6a4`](#prompt-P082dc330d6a4)<br>step 6｜body_torso_large_fluffy_mask_calico_patch_b_v2｜[`P062b0f96a997`](#prompt-P062b0f96a997) |
| 17 | `shared_variants:body_torso__large_fluffy__mask_starry_rare` | assets/cats/shared_variants/body_torso__large_fluffy__mask_starry_rare.png | `name-matched-record` | 1 | step 3｜body_torso_large_fluffy_mask_starry_rare｜[`Pf58c651bf6b1`](#prompt-Pf58c651bf6b1) |
| 18 | `shared_variants:body_torso__large_fluffy__mask_tabby_mackerel` | assets/cats/shared_variants/body_torso__large_fluffy__mask_tabby_mackerel.png | `name-matched-record` | 1 | step 3｜body_torso_large_fluffy_mask_tabby_mackerel｜[`P38ae372f34e1`](#prompt-P38ae372f34e1) |
| 19 | `shared_variants:body_torso__normal__fur_base` | assets/cats/shared_variants/body_torso__normal__fur_base.png | `name-matched-record` | 1 | step 1｜body_torso__normal__fur_base｜[`P2f9ec560c8b7`](#prompt-P2f9ec560c8b7) |
| 20 | `shared_variants:body_torso__normal__linework` | assets/cats/shared_variants/body_torso__normal__linework.png | `name-matched-record` | 1 | step 5｜body_torso_normal_linework｜[`Pb45bd8409a99`](#prompt-Pb45bd8409a99) |
| 21 | `shared_variants:body_torso__normal__mask_bicolor_tuxedo` | assets/cats/shared_variants/body_torso__normal__mask_bicolor_tuxedo.png | `name-matched-record` | 2 | step 4｜body_torso__normal__mask_bicolor_tuxedo｜[`P87f3d78eb639`](#prompt-P87f3d78eb639)<br>step 6｜body_torso__normal__mask_bicolor_tuxedo_v2｜[`P274ff1ad4b6f`](#prompt-P274ff1ad4b6f) |
| 22 | `shared_variants:body_torso__normal__mask_calico_patch_a` | assets/cats/shared_variants/body_torso__normal__mask_calico_patch_a.png | `name-matched-record` | 1 | step 4｜body_torso__normal__mask_calico_patch_a｜[`Pef3cab68c5ea`](#prompt-Pef3cab68c5ea) |
| 23 | `shared_variants:body_torso__normal__mask_calico_patch_b` | assets/cats/shared_variants/body_torso__normal__mask_calico_patch_b.png | `name-matched-record` | 1 | step 5｜body_torso_normal_mask_calico_patch_b｜[`Pfa7cc6c6ce75`](#prompt-Pfa7cc6c6ce75) |
| 24 | `shared_variants:body_torso__normal__mask_starry_rare` | assets/cats/shared_variants/body_torso__normal__mask_starry_rare.png | `name-matched-record` | 2 | step 4｜body_torso__normal__mask_starry_rare｜[`P58b4e485939f`](#prompt-P58b4e485939f)<br>step 6｜body_torso__normal__mask_starry_rare_v2｜[`Pb629af5d0ee2`](#prompt-Pb629af5d0ee2) |
| 25 | `shared_variants:body_torso__normal__mask_tabby_mackerel` | assets/cats/shared_variants/body_torso__normal__mask_tabby_mackerel.png | `name-matched-record` | 2 | step 4｜body_torso__normal__mask_tabby_mackerel｜[`Pdefb9c35b8f1`](#prompt-Pdefb9c35b8f1)<br>step 6｜body_torso__normal__mask_tabby_mackerel_v2｜[`P27cf2ba370bc`](#prompt-P27cf2ba370bc) |
| 26 | `shared_variants:body_torso__short_legs__fur_base` | assets/cats/shared_variants/body_torso__short_legs__fur_base.png | `name-matched-record` | 1 | step 1｜body_torso_short_legs_fur_base｜[`P58dfe65d4b89`](#prompt-P58dfe65d4b89) |
| 27 | `shared_variants:body_torso__short_legs__linework` | assets/cats/shared_variants/body_torso__short_legs__linework.png | `name-matched-record` | 1 | step 3｜body_torso_short_legs_linework｜[`Pa62ff9ffebe1`](#prompt-Pa62ff9ffebe1) |
| 28 | `shared_variants:body_torso__short_legs__mask_bicolor_tuxedo` | assets/cats/shared_variants/body_torso__short_legs__mask_bicolor_tuxedo.png | `name-matched-record` | 2 | step 4｜body_torso__short_legs__mask_bicolor_tuxedo｜[`Pafea7eeedee2`](#prompt-Pafea7eeedee2)<br>step 6｜body_torso__short_legs__mask_bicolor_tuxedo_v2｜[`Pfd1fc52d36c3`](#prompt-Pfd1fc52d36c3) |
| 29 | `shared_variants:body_torso__short_legs__mask_calico_patch_a` | assets/cats/shared_variants/body_torso__short_legs__mask_calico_patch_a.png | `name-matched-record` | 3 | step 4｜body_torso__short_legs__mask_calico_patch_a｜[`P07824eda4b1c`](#prompt-P07824eda4b1c)<br>step 6｜body_torso__short_legs__mask_calico_patch_a_v2｜[`P2b765fb58e5f`](#prompt-P2b765fb58e5f)<br>step 8｜body_torso__short_legs__mask_calico_patch_a_v3｜[`Pda45dc62e008`](#prompt-Pda45dc62e008) |
| 30 | `shared_variants:body_torso__short_legs__mask_calico_patch_b` | assets/cats/shared_variants/body_torso__short_legs__mask_calico_patch_b.png | `name-matched-record` | 1 | step 7｜body_torso_short_legs_mask_calico_patch_b_v2｜[`P36733e729558`](#prompt-P36733e729558) |
| 31 | `shared_variants:body_torso__short_legs__mask_starry_rare` | assets/cats/shared_variants/body_torso__short_legs__mask_starry_rare.png | `name-matched-record` | 2 | step 3｜body_torso__short_legs__mask_starry_rare｜[`Pc88a42042762`](#prompt-Pc88a42042762)<br>step 5｜body_torso__short_legs__mask_starry_rare_v2｜[`P7f631dd93434`](#prompt-P7f631dd93434) |
| 32 | `shared_variants:body_torso__short_legs__mask_tabby_mackerel` | assets/cats/shared_variants/body_torso__short_legs__mask_tabby_mackerel.png | `name-matched-record` | 3 | step 4｜body_torso__short_legs__mask_tabby_mackerel｜[`P303a28823007`](#prompt-P303a28823007)<br>step 6｜body_torso__short_legs__mask_tabby_mackerel_v2｜[`P779b9c22e344`](#prompt-P779b9c22e344)<br>step 8｜body_torso__short_legs__mask_tabby_mackerel_v3｜[`P73f438034ee4`](#prompt-P73f438034ee4) |
| 33 | `shared_variants:ear_L__folded_tip__fur_base` | assets/cats/shared_variants/ear_L__folded_tip__fur_base.png | `name-matched-record` | 1 | step 1｜ear_pair__folded_tip__fur_base｜[`P4c8e16768a2a`](#prompt-P4c8e16768a2a) |
| 34 | `shared_variants:ear_L__folded_tip__linework` | assets/cats/shared_variants/ear_L__folded_tip__linework.png | `name-matched-record` | 1 | step 1｜ear_pair__folded_tip__linework｜[`Pd93fb1fef547`](#prompt-Pd93fb1fef547) |
| 35 | `shared_variants:ear_L__pointed_medium__fur_base` | assets/cats/shared_variants/ear_L__pointed_medium__fur_base.png | `name-matched-record` | 1 | step 1｜ear_pair__pointed_medium__fur_base｜[`P228516e08ccd`](#prompt-P228516e08ccd) |
| 36 | `shared_variants:ear_L__pointed_medium__linework` | assets/cats/shared_variants/ear_L__pointed_medium__linework.png | `name-matched-record` | 1 | step 1｜ear_pair__pointed_medium__linework｜[`P1d2d63e6f81d`](#prompt-P1d2d63e6f81d) |
| 37 | `shared_variants:ear_L__tufted_large__fur_base` | assets/cats/shared_variants/ear_L__tufted_large__fur_base.png | `name-matched-record` | 1 | step 1｜ear_pair__tufted_large__fur_base｜[`P2a9a69ee7517`](#prompt-P2a9a69ee7517) |
| 38 | `shared_variants:ear_L__tufted_large__linework` | assets/cats/shared_variants/ear_L__tufted_large__linework.png | `name-matched-record` | 2 | step 1｜ear_pair__tufted_large__linework｜[`Pa15ea95c6dce`](#prompt-Pa15ea95c6dce)<br>step 1｜ear_pair__tufted_large__linework｜[`P1cbfc665a63e`](#prompt-P1cbfc665a63e) |
| 39 | `shared_variants:ear_R__folded_tip__fur_base` | assets/cats/shared_variants/ear_R__folded_tip__fur_base.png | `name-matched-record` | 1 | step 1｜ear_pair__folded_tip__fur_base｜[`P4c8e16768a2a`](#prompt-P4c8e16768a2a) |
| 40 | `shared_variants:ear_R__folded_tip__linework` | assets/cats/shared_variants/ear_R__folded_tip__linework.png | `name-matched-record` | 1 | step 1｜ear_pair__folded_tip__linework｜[`Pd93fb1fef547`](#prompt-Pd93fb1fef547) |
| 41 | `shared_variants:ear_R__pointed_medium__fur_base` | assets/cats/shared_variants/ear_R__pointed_medium__fur_base.png | `name-matched-record` | 1 | step 1｜ear_pair__pointed_medium__fur_base｜[`P228516e08ccd`](#prompt-P228516e08ccd) |
| 42 | `shared_variants:ear_R__pointed_medium__linework` | assets/cats/shared_variants/ear_R__pointed_medium__linework.png | `name-matched-record` | 1 | step 1｜ear_pair__pointed_medium__linework｜[`P1d2d63e6f81d`](#prompt-P1d2d63e6f81d) |
| 43 | `shared_variants:ear_R__tufted_large__fur_base` | assets/cats/shared_variants/ear_R__tufted_large__fur_base.png | `name-matched-record` | 1 | step 1｜ear_pair__tufted_large__fur_base｜[`P2a9a69ee7517`](#prompt-P2a9a69ee7517) |
| 44 | `shared_variants:ear_R__tufted_large__linework` | assets/cats/shared_variants/ear_R__tufted_large__linework.png | `name-matched-record` | 2 | step 1｜ear_pair__tufted_large__linework｜[`Pa15ea95c6dce`](#prompt-Pa15ea95c6dce)<br>step 1｜ear_pair__tufted_large__linework｜[`P1cbfc665a63e`](#prompt-P1cbfc665a63e) |
| 45 | `shared_variants:eye_socket_L__almond__linework` | assets/cats/shared_variants/eye_socket_L__almond__linework.png | `name-matched-record` | 1 | step 1｜eye_socket__almond__linework｜[`P28dd990530f4`](#prompt-P28dd990530f4) |
| 46 | `shared_variants:eye_socket_L__droopy_cute__linework` | assets/cats/shared_variants/eye_socket_L__droopy_cute__linework.png | `name-matched-record` | 2 | step 1｜eye_socket__droopy_cute__linework｜[`P186532a7ff5a`](#prompt-P186532a7ff5a)<br>step 1｜eye_socket__droopy_cute__linework｜[`Pd4a1a644941e`](#prompt-Pd4a1a644941e) |
| 47 | `shared_variants:eye_socket_R__almond__linework` | assets/cats/shared_variants/eye_socket_R__almond__linework.png | `name-matched-record` | 1 | step 1｜eye_socket__almond__linework｜[`P28dd990530f4`](#prompt-P28dd990530f4) |
| 48 | `shared_variants:eye_socket_R__droopy_cute__linework` | assets/cats/shared_variants/eye_socket_R__droopy_cute__linework.png | `name-matched-record` | 2 | step 1｜eye_socket__droopy_cute__linework｜[`P186532a7ff5a`](#prompt-P186532a7ff5a)<br>step 1｜eye_socket__droopy_cute__linework｜[`Pd4a1a644941e`](#prompt-Pd4a1a644941e) |
| 49 | `shared_variants:head__chubby_round__fur_base` | assets/cats/shared_variants/head__chubby_round__fur_base.png | `name-matched-record` | 1 | step 4｜head__chubby_round__fur_base｜[`P09a94c49f625`](#prompt-P09a94c49f625) |
| 50 | `shared_variants:head__chubby_round__linework` | assets/cats/shared_variants/head__chubby_round__linework.png | `name-matched-record` | 1 | step 1｜head__chubby_round__linework｜[`Pdda9868df56b`](#prompt-Pdda9868df56b) |
| 51 | `shared_variants:head__chubby_round__mask_bicolor_tuxedo` | assets/cats/shared_variants/head__chubby_round__mask_bicolor_tuxedo.png | `name-matched-record` | 1 | step 4｜head__chubby_round__mask_bicolor_tuxedo｜[`P1235102b29a2`](#prompt-P1235102b29a2) |
| 52 | `shared_variants:head__chubby_round__mask_calico_patch_a` | assets/cats/shared_variants/head__chubby_round__mask_calico_patch_a.png | `name-matched-record` | 1 | step 4｜head__chubby_round__mask_calico_patch_a｜[`Ped80a70f6465`](#prompt-Ped80a70f6465) |
| 53 | `shared_variants:head__chubby_round__mask_calico_patch_b` | assets/cats/shared_variants/head__chubby_round__mask_calico_patch_b.png | `name-matched-record` | 1 | step 5｜head__chubby_round__mask_calico_patch_b｜[`Pc0ef84f364fd`](#prompt-Pc0ef84f364fd) |
| 54 | `shared_variants:head__chubby_round__mask_colorpoint` | assets/cats/shared_variants/head__chubby_round__mask_colorpoint.png | `name-matched-record` | 1 | step 4｜head__chubby_round__mask_colorpoint｜[`P322cd4073534`](#prompt-P322cd4073534) |
| 55 | `shared_variants:head__chubby_round__mask_starry_rare` | assets/cats/shared_variants/head__chubby_round__mask_starry_rare.png | `name-matched-record` | 3 | step 4｜head__chubby_round__mask_starry_rare｜[`Pfc3a468687fb`](#prompt-Pfc3a468687fb)<br>step 6｜head__chubby_round__mask_starry_rare_v2｜[`P1d08d6cbdd8b`](#prompt-P1d08d6cbdd8b)<br>step 8｜head__chubby_round__mask_starry_rare_v3｜[`Pe7a39e823b16`](#prompt-Pe7a39e823b16) |
| 56 | `shared_variants:head__chubby_round__mask_tabby_mackerel` | assets/cats/shared_variants/head__chubby_round__mask_tabby_mackerel.png | `name-matched-record` | 1 | step 4｜head__chubby_round__mask_tabby_mackerel｜[`P424c1da8103c`](#prompt-P424c1da8103c) |
| 57 | `shared_variants:head__square_muzzle__fur_base` | assets/cats/shared_variants/head__square_muzzle__fur_base.png | `name-matched-record` | 1 | step 1｜head__square_muzzle__fur_base｜[`Pf6523d901df1`](#prompt-Pf6523d901df1) |
| 58 | `shared_variants:head__square_muzzle__linework` | assets/cats/shared_variants/head__square_muzzle__linework.png | `name-matched-record` | 1 | step 1｜head__square_muzzle__linework｜[`P28237228fc84`](#prompt-P28237228fc84) |
| 59 | `shared_variants:head__square_muzzle__mask_bicolor_tuxedo` | assets/cats/shared_variants/head__square_muzzle__mask_bicolor_tuxedo.png | `name-matched-record` | 2 | step 4｜head__square_muzzle__mask_bicolor_tuxedo｜[`P1040a7313e48`](#prompt-P1040a7313e48)<br>step 6｜head__square_muzzle__mask_bicolor_tuxedo_v2｜[`P65405b96224d`](#prompt-P65405b96224d) |
| 60 | `shared_variants:head__square_muzzle__mask_calico_patch_a` | assets/cats/shared_variants/head__square_muzzle__mask_calico_patch_a.png | `name-matched-record` | 2 | step 4｜head__square_muzzle__mask_calico_patch_a｜[`P82568a9421a2`](#prompt-P82568a9421a2)<br>step 6｜head__square_muzzle__mask_calico_patch_a_v2｜[`P00df76a34b40`](#prompt-P00df76a34b40) |
| 61 | `shared_variants:head__square_muzzle__mask_calico_patch_b` | assets/cats/shared_variants/head__square_muzzle__mask_calico_patch_b.png | `name-matched-record` | 3 | step 4｜head__square_muzzle__mask_calico_patch_b｜[`P99ecd856369b`](#prompt-P99ecd856369b)<br>step 6｜head__square_muzzle__mask_calico_patch_b｜[`Pf97056fbbd1c`](#prompt-Pf97056fbbd1c)<br>step 8｜head__square_muzzle__mask_calico_patch_b｜[`P3b8313a0622b`](#prompt-P3b8313a0622b) |
| 62 | `shared_variants:head__square_muzzle__mask_colorpoint` | assets/cats/shared_variants/head__square_muzzle__mask_colorpoint.png | `name-matched-record` | 3 | step 4｜head__square_muzzle__mask_colorpoint｜[`P9dce33485369`](#prompt-P9dce33485369)<br>step 6｜head__square_muzzle__mask_colorpoint_v2｜[`P2e6dd7d59315`](#prompt-P2e6dd7d59315)<br>step 8｜head__square_muzzle__mask_colorpoint_v3｜[`P44cbc17e46b3`](#prompt-P44cbc17e46b3) |
| 63 | `shared_variants:head__square_muzzle__mask_starry_rare` | assets/cats/shared_variants/head__square_muzzle__mask_starry_rare.png | `name-matched-record` | 1 | step 4｜head__square_muzzle__mask_starry_rare｜[`P3e3ee442650c`](#prompt-P3e3ee442650c) |
| 64 | `shared_variants:head__square_muzzle__mask_tabby_mackerel` | assets/cats/shared_variants/head__square_muzzle__mask_tabby_mackerel.png | `name-matched-record` | 2 | step 4｜head__square_muzzle__mask_tabby_mackerel｜[`P19c37ff5d421`](#prompt-P19c37ff5d421)<br>step 6｜head__square_muzzle__mask_tabby_mackerel_v2｜[`P74f415edc583`](#prompt-P74f415edc583) |
| 65 | `shared_variants:head__standard_round__fur_base` | assets/cats/shared_variants/head__standard_round__fur_base.png | `name-matched-record` | 2 | step 1｜head__standard_round__fur_base｜[`P10e14b14fb7c`](#prompt-P10e14b14fb7c)<br>step 4｜head__standard_round__fur_base｜[`Pad9453e5e4a9`](#prompt-Pad9453e5e4a9) |
| 66 | `shared_variants:head__standard_round__linework` | assets/cats/shared_variants/head__standard_round__linework.png | `name-matched-record` | 1 | step 1｜head__standard_round__linework｜[`P0175f7bb67af`](#prompt-P0175f7bb67af) |
| 67 | `shared_variants:head__standard_round__mask_bicolor_tuxedo` | assets/cats/shared_variants/head__standard_round__mask_bicolor_tuxedo.png | `name-matched-record` | 3 | step 7｜head__standard_round__mask_bicolor_tuxedo｜[`P93f8dc67de8b`](#prompt-P93f8dc67de8b)<br>step 4｜head__standard_round__mask_bicolor_tuxedo｜[`P6a516e02926d`](#prompt-P6a516e02926d)<br>step 3｜head__standard_round__mask_bicolor_tuxedo｜[`Pb8a02ea30f71`](#prompt-Pb8a02ea30f71) |
| 68 | `shared_variants:head__standard_round__mask_calico_patch_a` | assets/cats/shared_variants/head__standard_round__mask_calico_patch_a.png | `name-matched-record` | 3 | step 4｜head__standard_round__mask_calico_patch_a｜[`Pdc6192728705`](#prompt-Pdc6192728705)<br>step 3｜head__standard_round__mask_calico_patch_a｜[`P04e6920d84f0`](#prompt-P04e6920d84f0)<br>step 5｜head__standard_round__mask_calico_patch_a｜[`Pa03fb15e3655`](#prompt-Pa03fb15e3655) |
| 69 | `shared_variants:head__standard_round__mask_calico_patch_b` | assets/cats/shared_variants/head__standard_round__mask_calico_patch_b.png | `name-matched-record` | 2 | step 5｜head__standard_round__mask_calico_patch_b｜[`P43e9d93a6255`](#prompt-P43e9d93a6255)<br>step 4｜head__standard_round__mask_calico_patch_b｜[`P0f2582adef31`](#prompt-P0f2582adef31) |
| 70 | `shared_variants:head__standard_round__mask_colorpoint` | assets/cats/shared_variants/head__standard_round__mask_colorpoint.png | `name-matched-record` | 1 | step 4｜head__standard_round__mask_colorpoint｜[`Pd12621d3eea8`](#prompt-Pd12621d3eea8) |
| 71 | `shared_variants:head__standard_round__mask_starry_rare` | assets/cats/shared_variants/head__standard_round__mask_starry_rare.png | `name-matched-record` | 1 | step 4｜head__standard_round__mask_starry_rare｜[`P21b532a34c84`](#prompt-P21b532a34c84) |
| 72 | `shared_variants:head__standard_round__mask_tabby_mackerel` | assets/cats/shared_variants/head__standard_round__mask_tabby_mackerel.png | `name-matched-record` | 1 | step 4｜head__standard_round__mask_tabby_mackerel｜[`Pc510bf620ee9`](#prompt-Pc510bf620ee9) |
| 73 | `shared_variants:tail__fluffy_plume__fur_base` | assets/cats/shared_variants/tail__fluffy_plume__fur_base.png | `name-matched-record` | 1 | step 1｜tail__fluffy_plume__fur_base｜[`P2f2e6182b7dc`](#prompt-P2f2e6182b7dc) |
| 74 | `shared_variants:tail__fluffy_plume__linework` | assets/cats/shared_variants/tail__fluffy_plume__linework.png | `name-matched-record` | 1 | step 1｜tail__fluffy_plume__linework｜[`P416506d2b2ac`](#prompt-P416506d2b2ac) |
| 75 | `shared_variants:tail__kinked_kirin__fur_base` | assets/cats/shared_variants/tail__kinked_kirin__fur_base.png | `name-matched-record` | 1 | step 1｜tail__kinked_kirin__fur_base｜[`Pb4587cb31437`](#prompt-Pb4587cb31437) |
| 76 | `shared_variants:tail__kinked_kirin__linework` | assets/cats/shared_variants/tail__kinked_kirin__linework.png | `name-matched-record` | 1 | step 1｜tail__kinked_kirin__linework｜[`Pcbdedd664aa9`](#prompt-Pcbdedd664aa9) |
| 77 | `shared_variants:tail__long_straight__fur_base` | assets/cats/shared_variants/tail__long_straight__fur_base.png | `name-matched-record` | 1 | step 1｜tail__long_straight__fur_base｜[`Pfe8793bb3f26`](#prompt-Pfe8793bb3f26) |
| 78 | `shared_variants:tail__long_straight__linework` | assets/cats/shared_variants/tail__long_straight__linework.png | `name-matched-record` | 1 | step 1｜tail__long_straight__linework｜[`Pdaa1ab29cab7`](#prompt-Pdaa1ab29cab7) |
| 79 | `scene:room_bg__cozy_night` | assets/scene/backgrounds/room_bg__cozy_night.png | `name-matched-record` | 1 | step 1｜room_bg__cozy_night｜[`Pef1e9d85857f`](#prompt-Pef1e9d85857f) |
| 80 | `scene:room_bg__warm_day` | assets/scene/backgrounds/room_bg__warm_day.png | `name-matched-record` | 1 | step 3｜room_bg__warm_day｜[`P9997541e7ff3`](#prompt-P9997541e7ff3) |

<a id="group-catalog"></a>
#### 群組 C：既有總表定位資產（67 筆）

以下資產改以既有總表 [定稿批次總覽](#top) 之章節錨點與標題定位；67 筆均附總表原文雜湊。標示「文件補算」的 9 筆按檔名與章節定位，以 UTF-8、LF 計算文字區塊內容的 SHA-256，排除圍欄和結尾換行。這 9 段與封存的 118 段工具提示詞均無完全相符者，只能核對文件版本，無法證明實際送出的指令或最終採用版本。

| # | 資產 ID | 檔案 | 證據標記 (`fidelity`) | 既有總表定位（標題與錨點） | 雜湊值 (`hash`) | 既有圍欄雜湊比對 |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `poses:body_torso__pose_side_crouch__fur_base` | assets/cats/poses/body_torso__pose_side_crouch__fur_base.png | `name-matched-record` | [1-3-A｜側面蹲伏落地（`pose_side_crouch`）— 灰階毛底（`#sec-313`）](#sec-313) | `ee367cc8cede083c4183f2b455b57fef07363721f3bd22347cf0d8d1e83afd55` | 雜湊相符 |
| 2 | `poses:body_torso__pose_side_crouch__linework` | assets/cats/poses/body_torso__pose_side_crouch__linework.png | `name-matched-record` | [1-3-B｜側面蹲伏落地（`pose_side_crouch`）— 純線稿（`#sec-313`）](#sec-313) | `8e4fa6fdd3c2de5aae8e14bce8721077001a4dfa24a6cd550f2f86467311e275` | 雜湊相符 |
| 3 | `poses:body_torso__pose_turn_15__fur_base` | assets/cats/poses/body_torso__pose_turn_15__fur_base.png | `name-matched-record` | [1-0-A｜20°～25° 剛起步微轉（`pose_turn_15`，追加第 4 張中間幀）— 灰階毛底（`#sec-313`）](#sec-313) | `137b4a1f1a020d16c96795cc42f9bf45d8625f92fae17e2cb32ef4899db68f26` | 雜湊相符 |
| 4 | `poses:body_torso__pose_turn_15__linework` | assets/cats/poses/body_torso__pose_turn_15__linework.png | `name-matched-record` | [1-0-B｜20°～25° 剛起步微轉（`pose_turn_15`，追加第 4 張中間幀）— 純線稿（`#sec-313`）](#sec-313) | `26a786c3b68f4f6ae77f44489d2dcc75571dc00cfe5eacec916eba690d6d8c1c` | 雜湊相符 |
| 5 | `poses:body_torso__pose_turn_34__fur_base` | assets/cats/poses/body_torso__pose_turn_34__fur_base.png | `name-matched-record` | [1-1-A｜3/4 面轉身中（`pose_turn_34`）— 灰階毛底（`#sec-313`）](#sec-313) | `30460ca2f3f173b67d1d93ad16d85916f89ac544a5da0671deed57b68567cc77` | 雜湊相符 |
| 6 | `poses:body_torso__pose_turn_34__linework` | assets/cats/poses/body_torso__pose_turn_34__linework.png | `name-matched-record` | [1-1-B｜3/4 面轉身中（`pose_turn_34`）— 純線稿（`#sec-313`）](#sec-313) | `f519742e15778fc58fe4711243cb43d6596ed89411874f32e4727360f75d56c8` | 雜湊相符 |
| 7 | `poses:body_torso__pose_turn_profile__fur_base` | assets/cats/poses/body_torso__pose_turn_profile__fur_base.png | `name-matched-record` | [1-2-A｜側面空中輪廓（`pose_turn_profile`）— 灰階毛底（`#sec-313`）](#sec-313) | `cdd33b61d61c09171811c9377300e86c39d66ba20b787af5c00cac878d5a8a53` | 雜湊相符 |
| 8 | `poses:body_torso__pose_turn_profile__linework` | assets/cats/poses/body_torso__pose_turn_profile__linework.png | `name-matched-record` | [1-2-B｜側面空中輪廓（`pose_turn_profile`）— 純線稿（`#sec-313`）](#sec-313) | `80aca6711e34921dcec4e992b971836870e90ed910da4624bb0f7fca579d196c` | 雜湊相符 |
| 9 | `side_walk:side_arm_near__normal__fur_base` | assets/cats/side_walk/side_arm_near__normal__fur_base.png | `name-matched-record` | [2-5-A｜近側前腳（`side_arm_near`；`side_arm_far` 由腳本壓暗衍生）— 灰階毛底（`#sec-313`）](#sec-313) | `f1682b2d2b9ee0a074d93520852a558b8692ae02588b1d58d9696afc30d19367` | 雜湊相符 |
| 10 | `side_walk:side_arm_near__normal__linework` | assets/cats/side_walk/side_arm_near__normal__linework.png | `name-matched-record` | [2-5-B｜近側前腳（`side_arm_near`）— 純線稿（`#sec-313`）](#sec-313) | `6b9cd86a6872105bc5d234c73a56ab5235fc9495c60e7dd46b87fced92784c56` | 雜湊相符 |
| 11 | `side_walk:side_arm_near__short_legs__fur_base` | assets/cats/side_walk/side_arm_near__short_legs__fur_base.png | `name-matched-record` | [✅ 5-1-A｜短腿近側前腳（`side_arm_near__short_legs`）— 灰階毛底（`#sec-331`）](#sec-331) | `9d941508b448caa9954e7fd3ea48ce672acf000072dc751a7530543170aa8c68` | 雜湊相符 |
| 12 | `side_walk:side_arm_near__short_legs__linework` | assets/cats/side_walk/side_arm_near__short_legs__linework.png | `name-matched-record` | [✅ 5-1-B｜短腿近側前腳（`side_arm_near__short_legs`）— 純線稿（`#sec-331`）](#sec-331) | `c7fb30bd247ca444d9607b64b691bb972fff8edc4cbb48644b03a719323e74d2` | 雜湊相符 |
| 13 | `side_walk:side_chest_ruff__normal__fur_base` | assets/cats/side_walk/side_chest_ruff__normal__fur_base.png | `name-matched-record` | [2-4-A｜側面胸毛（`side_chest_ruff`）— 灰階毛底（`#sec-313`）](#sec-313) | `a630602c62655291277be120c5109eb3a7f7c4493d262c469ba11c63ff771a91` | 雜湊相符 |
| 14 | `side_walk:side_chest_ruff__normal__linework` | assets/cats/side_walk/side_chest_ruff__normal__linework.png | `name-matched-record` | [2-4-B｜側面胸毛（`side_chest_ruff`）— 純線稿（`#sec-313`）](#sec-313) | `e8baaeaf2a03548d8d97f16147aa3d6c4e674f3fd0dbde15aa8d8c59048145c9` | 雜湊相符 |
| 15 | `side_walk:side_ear_far__folded_tip__fur_base` | assets/cats/side_walk/side_ear_far__folded_tip__fur_base.png | `name-matched-record` | [✅ 2-6-A｜折耳・遠側（`side_ear_far__folded_tip`）— 灰階毛底（`#sec-331`）](#sec-331) | `fb54b2313ecc685a0ab396fda92552645cab0742ef76fa6a2ea3d5ce2d59e28e` | 雜湊相符 |
| 16 | `side_walk:side_ear_far__folded_tip__linework` | assets/cats/side_walk/side_ear_far__folded_tip__linework.png | `name-matched-record` | [✅ 2-6-B｜折耳・遠側（`side_ear_far__folded_tip`）— 純線稿（`#sec-331`）](#sec-331) | `3a0fc13037a8dda690406e1a2487bd0caf59fb83a50f2056ef6288644c960f80` | 雜湊相符 |
| 17 | `side_walk:side_ear_far__normal__fur_base` | assets/cats/side_walk/side_ear_far__normal__fur_base.png | `name-matched-record` | [2-3-A｜遠側耳（`side_ear_far`）— 灰階毛底（`#sec-313`）](#sec-313) | `c349991148c2e70e23b3ecc33179dcee310332d57a1204f40992c49880edb6dc` | 雜湊相符 |
| 18 | `side_walk:side_ear_far__normal__linework` | assets/cats/side_walk/side_ear_far__normal__linework.png | `name-matched-record` | [2-3-B｜遠側耳（`side_ear_far`）— 純線稿（`#sec-313`）](#sec-313) | `cbc6db5854030a966c6bd354676b87463dbc5e5c1eddbf79ec74635bc61e9d35` | 雜湊相符 |
| 19 | `side_walk:side_ear_far__small_round__fur_base` | assets/cats/side_walk/side_ear_far__small_round__fur_base.png | `name-matched-record` | [✅ 2-2-A｜小圓耳・遠側（`side_ear_far__small_round`）— 灰階毛底（`#sec-331`）](#sec-331) | `c57d45e7bad5dece002939b551e552ea2ea86f9958679ac3f26c4a6ba2108784` | 雜湊相符 |
| 20 | `side_walk:side_ear_far__small_round__linework` | assets/cats/side_walk/side_ear_far__small_round__linework.png | `name-matched-record` | [✅ 2-2-B｜小圓耳・遠側（`side_ear_far__small_round`）— 純線稿（`#sec-331`）](#sec-331) | `f754d5b55bc68851817dde86d1f5c16d6477c0307c91e7bed502e5092fba9646` | 雜湊相符 |
| 21 | `side_walk:side_ear_far__tufted_large__fur_base` | assets/cats/side_walk/side_ear_far__tufted_large__fur_base.png | `name-matched-record` | [✅ 2-4-A｜大簇毛耳・遠側（`side_ear_far__tufted_large`）— 灰階毛底（`#sec-331`）](#sec-331) | `873c8dd2b67dfa7e81e77d3789c95c9c6c874f3ba4230ccc80f4708dc457105e` | 雜湊相符 |
| 22 | `side_walk:side_ear_far__tufted_large__linework` | assets/cats/side_walk/side_ear_far__tufted_large__linework.png | `name-matched-record` | [✅ 2-4-B｜大簇毛耳・遠側（`side_ear_far__tufted_large`）— 純線稿（`#sec-331`）](#sec-331) | `d6a50dbdcea3a2e66a76724a56b566083a861f032c5bb3a71d19bb75ff7d8f6a` | 雜湊相符 |
| 23 | `side_walk:side_ear_near__folded_tip__fur_base` | assets/cats/side_walk/side_ear_near__folded_tip__fur_base.png | `name-matched-record` | [✅ 2-5-A｜折耳・近側（`side_ear_near__folded_tip`）— 灰階毛底（已重畫）（`#sec-331`）](#sec-331) | `5c84eab0fb644559dd173e5682b3f54f357198ae0265a1268fdc1e2b31c12f52` | 雜湊相符 |
| 24 | `side_walk:side_ear_near__folded_tip__linework` | assets/cats/side_walk/side_ear_near__folded_tip__linework.png | `name-matched-record` | [✅ 2-5-B｜折耳・近側（`side_ear_near__folded_tip`）— 純線稿（已重畫）（`#sec-331`）](#sec-331) | `08341c8b997ced5f41fe36d4b0b1fb57f353e615089f190f3f6da826ed7a5c19` | 雜湊相符 |
| 25 | `side_walk:side_ear_near__small_round__fur_base` | assets/cats/side_walk/side_ear_near__small_round__fur_base.png | `name-matched-record` | [✅ 2-1-A｜小圓耳・近側（`side_ear_near__small_round`）— 灰階毛底（`#sec-331`）](#sec-331) | `ec27e1ebcb30115952a76089f5d17b570ab7b1ee551640d35167c58fae87f615` | 雜湊相符 |
| 26 | `side_walk:side_ear_near__small_round__linework` | assets/cats/side_walk/side_ear_near__small_round__linework.png | `name-matched-record` | [✅ 2-1-B｜小圓耳・近側（`side_ear_near__small_round`）— 純線稿（`#sec-331`）](#sec-331) | `d36e05d4e8e5640760897bcb63567c51491754d5f998589321ff84208e6ba592` | 雜湊相符 |
| 27 | `side_walk:side_ear_near__tufted_large__fur_base` | assets/cats/side_walk/side_ear_near__tufted_large__fur_base.png | `name-matched-record` | [✅ 2-3-A｜大簇毛耳・近側（`side_ear_near__tufted_large`）— 灰階毛底（已重畫）（`#sec-331`）](#sec-331) | `623ae6073dd65070ccc4bdb0c6df0fa121c37d729bef7b88ae13a16180a6e918` | 雜湊相符 |
| 28 | `side_walk:side_ear_near__tufted_large__linework` | assets/cats/side_walk/side_ear_near__tufted_large__linework.png | `name-matched-record` | [✅ 2-3-B｜大簇毛耳・近側（`side_ear_near__tufted_large`）— 純線稿（已重畫）（`#sec-331`）](#sec-331) | `7f3aed95fd82c66c8e291a32a9d6604180cab13746611c688ac9672534f39ac4` | 雜湊相符 |
| 29 | `side_walk:side_eye_closed__normal__linework` | assets/cats/side_walk/side_eye_closed__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 30 | `side_walk:side_eye_iris__normal__base` | assets/cats/side_walk/side_eye_iris__normal__base.png | `name-matched-record` | [2-8-A｜側面眼睛虹膜底（`side_eye_iris`）（`#sec-313`）](#sec-313) | `0fc3e6e7dd2f4334c102b9f41fb7cbc147597588dc93771c643b59a3c6b7999b` | 雜湊相符 |
| 31 | `side_walk:side_eye_open__almond__linework` | assets/cats/side_walk/side_eye_open__almond__linework.png | `name-matched-record` | [✅ 3-1-B｜杏仁眼・開眼（`side_eye_open__almond`）— 純線稿（`#sec-331`）](#sec-331) | `7bfad81b40a74660d30ef2583ab1e03b025a59d90cf0ffaa15214b7eaa809786` | 雜湊相符 |
| 32 | `side_walk:side_eye_open__droopy_cute__linework` | assets/cats/side_walk/side_eye_open__droopy_cute__linework.png | `name-matched-record` | [✅ 3-2-B｜垂垂萌眼・開眼（`side_eye_open__droopy_cute`）— 純線稿（`#sec-331`）](#sec-331) | `1f49abf767ff08feea0d5679c7fd7a8fb84d71b050fe58b1a2ec4e12e6f1b038` | 雜湊相符 |
| 33 | `side_walk:side_eye_open__normal__linework` | assets/cats/side_walk/side_eye_open__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 34 | `side_walk:side_head__chubby_round__fur_base` | assets/cats/side_walk/side_head__chubby_round__fur_base.png | `name-matched-record` | [✅ 1-1-A｜圓胖臉側面頭（`side_head__chubby_round`，不含耳朵）— 灰階毛底（已重畫）（`#sec-331`）](#sec-331) | `0c027f483c5cfccf55c7ec5be6566a2ada178497c8fcd6fbb2ed6b696a5d2434` | 雜湊相符 |
| 35 | `side_walk:side_head__chubby_round__linework` | assets/cats/side_walk/side_head__chubby_round__linework.png | `name-matched-record` | [✅ 1-1-B｜圓胖臉側面頭（`side_head__chubby_round`，不含耳朵）— 純線稿（已重畫）（`#sec-331`）](#sec-331) | `198f315e0eca992221211e885f669467f6f7937b4b4a0fd1894e3b43236c3632` | 雜湊相符 |
| 36 | `side_walk:side_head__flat_face__fur_base` | assets/cats/side_walk/side_head__flat_face__fur_base.png | `name-matched-record` | [✅ 1-2-A｜扁臉側面頭（`side_head__flat_face`，加菲極扁短吻、不含耳朵）— 灰階毛底（`#sec-331`）](#sec-331) | `11dc2378bfd12dbefa7fa563ae88e01f7c285b5b9acb6a71cd59d96025dadced` | 雜湊相符 |
| 37 | `side_walk:side_head__flat_face__linework` | assets/cats/side_walk/side_head__flat_face__linework.png | `name-matched-record` | [✅ 1-2-B｜扁臉側面頭（`side_head__flat_face`，加菲極扁短吻、不含耳朵）— 純線稿（`#sec-331`）](#sec-331) | `08b3c0d43857aae6ea4125d062d3ff1646ba479e14be8eff489359194ac4b734` | 雜湊相符 |
| 38 | `side_walk:side_head__normal__fur_base` | assets/cats/side_walk/side_head__normal__fur_base.png | `name-matched-record` | [2-2-A｜側面頭（`side_head`）— 灰階毛底（`#sec-313`）](#sec-313) | `e8397b3bdec6df54a3adafffd55d0c59f6a84b1da39fa1ee6bb0ef0d025a8352` | 雜湊相符 |
| 39 | `side_walk:side_head__normal__linework` | assets/cats/side_walk/side_head__normal__linework.png | `name-matched-record` | [2-2-B｜側面頭（`side_head`）— 純線稿（`#sec-313`）](#sec-313) | `90f7e378729037cc0eee8658972220f559f0eb36ae7d2fdc763f2c99f08a70a2` | 雜湊相符 |
| 40 | `side_walk:side_head__normal_earless__fur_base` | assets/cats/side_walk/side_head__normal_earless__fur_base.png | `name-matched-record` | [A｜無耳標準圓頭（side_head__normal_earless，不含耳朵）— 灰階毛底（`#sec-371`）](#sec-371) | `3b8a33e232dd3256d5ebf1ded2f2a0cb40ee99977b5953c9e955f4fd8060616d` | 文件補算 |
| 41 | `side_walk:side_head__normal_earless__linework` | assets/cats/side_walk/side_head__normal_earless__linework.png | `name-matched-record` | [B｜無耳標準圓頭（side_head__normal_earless，不含耳朵）— 純線稿（`#sec-371`）](#sec-371) | `7581fae44e06dcdfc54e0e1f51c251580159a7c1638d9f083db52efc32f6addb` | 文件補算 |
| 42 | `side_walk:side_head__square_muzzle__fur_base` | assets/cats/side_walk/side_head__square_muzzle__fur_base.png | `name-matched-record` | [✅ 1-3-A｜方吻側面頭（`side_head__square_muzzle`，不含耳朵）— 灰階毛底（`#sec-331`）](#sec-331) | `73823fe888821e50efc8f548ba6946134fed14584a9093a0d90af170edeb330b` | 雜湊相符 |
| 43 | `side_walk:side_head__square_muzzle__linework` | assets/cats/side_walk/side_head__square_muzzle__linework.png | `name-matched-record` | [✅ 1-3-B｜方吻側面頭（`side_head__square_muzzle`，不含耳朵）— 純線稿（`#sec-331`）](#sec-331) | `e9da8a7988757e114bb78414bd577e25ad42294edf2d883d2cc88c754f46c4a0` | 雜湊相符 |
| 44 | `side_walk:side_leg_near__normal__fur_base` | assets/cats/side_walk/side_leg_near__normal__fur_base.png | `name-matched-record` | [2-6-A｜近側後腳（`side_leg_near`；`side_leg_far` 由腳本壓暗衍生）— 灰階毛底（`#sec-313`）](#sec-313) | `94678decac7a0a90ec7d713488445c59541db745a01b00e57cd445fb62903624` | 雜湊相符 |
| 45 | `side_walk:side_leg_near__normal__linework` | assets/cats/side_walk/side_leg_near__normal__linework.png | `name-matched-record` | [2-6-B｜近側後腳（`side_leg_near`）— 純線稿（`#sec-313`）](#sec-313) | `38b7236e6f89bb4efc9b7e01330c1eca40d5c16cb100051b01bed90753da7ed4` | 雜湊相符 |
| 46 | `side_walk:side_leg_near__short_legs__fur_base` | assets/cats/side_walk/side_leg_near__short_legs__fur_base.png | `name-matched-record` | [✅ 5-2-A｜短腿近側後腳（`side_leg_near__short_legs`）— 灰階毛底（`#sec-331`）](#sec-331) | `205f65bac256f4ecd29cd9ed7b9facb79b5654be5a3a3e70099ab510ca30bb79` | 雜湊相符 |
| 47 | `side_walk:side_leg_near__short_legs__linework` | assets/cats/side_walk/side_leg_near__short_legs__linework.png | `name-matched-record` | [✅ 5-2-B｜短腿近側後腳（`side_leg_near__short_legs`）— 純線稿（`#sec-331`）](#sec-331) | `52440c9e2ea40e8f0386da594e6d853ea93e7a5b2191900d63fee264a3d53122` | 雜湊相符 |
| 48 | `side_walk:side_mouth_closed__normal__linework` | assets/cats/side_walk/side_mouth_closed__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 49 | `side_walk:side_mouth_open__normal__linework` | assets/cats/side_walk/side_mouth_open__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 50 | `side_walk:side_tail__normal__fur_base` | assets/cats/side_walk/side_tail__normal__fur_base.png | `name-matched-record` | [2-7-A｜側面尾巴（`side_tail`，2026-12-22 v2 改為粗短蓬鬆無虎斑版）— 灰階毛底（`#sec-313`）](#sec-313) | `88f9f93e9f7edf29187f9a62fb29c248df8b9887b50a7c8213f0614f5ad6c165` | 雜湊相符 |
| 51 | `side_walk:side_tail__normal__linework` | assets/cats/side_walk/side_tail__normal__linework.png | `name-matched-record` | [2-7-B｜側面尾巴（`side_tail`，v2）— 純線稿（`#sec-313`）](#sec-313) | `a8a4ff5d879f2f920bd18db3930951be633321834608eca386accc1229f38389` | 雜湊相符 |
| 52 | `side_walk:side_torso__giant_fluffy__fur_base` | assets/cats/side_walk/side_torso__giant_fluffy__fur_base.png | `name-matched-record` | [✅ 4-2-A｜巨型蓬鬆身（`side_torso__giant_fluffy`）— 灰階毛底（`#sec-331`）](#sec-331) | `3028b793ec243b376805dd5796016866200a8ce45518521aad5df35c8db2de36` | 雜湊相符 |
| 53 | `side_walk:side_torso__giant_fluffy__linework` | assets/cats/side_walk/side_torso__giant_fluffy__linework.png | `name-matched-record` | [✅ 4-2-B｜巨型蓬鬆身（`side_torso__giant_fluffy`）— 純線稿（`#sec-331`）](#sec-331) | `7a92a4ef4c28ce3e3ba97b5f38c42ceddc1bbada3829fa8963e2e2b3b0ffb496` | 雜湊相符 |
| 54 | `side_walk:side_torso__large_fluffy__fur_base` | assets/cats/side_walk/side_torso__large_fluffy__fur_base.png | `name-matched-record` | [✅ 4-1-A｜蓬鬆大身（`side_torso__large_fluffy`）— 灰階毛底（`#sec-331`）](#sec-331) | `17ba8f750db3839e9bc120920fe5f33cc40518507b42b5394b4b2a62ae8dc72a` | 雜湊相符 |
| 55 | `side_walk:side_torso__large_fluffy__linework` | assets/cats/side_walk/side_torso__large_fluffy__linework.png | `name-matched-record` | [✅ 4-1-B｜蓬鬆大身（`side_torso__large_fluffy`）— 純線稿（`#sec-331`）](#sec-331) | `943e661c3f5f6754808a777b3e183af2cf2335c9717292f0e0e87184919327d9` | 雜湊相符 |
| 56 | `side_walk:side_torso__normal__fur_base` | assets/cats/side_walk/side_torso__normal__fur_base.png | `name-matched-record` | [2-1-A｜側面軀幹（`side_torso`）— 灰階毛底（`#sec-313`）](#sec-313) | `0f7dfe622dcb66fcf7555b8ad47652f52df705911db6dc86c0c2e014926a8c4d` | 雜湊相符 |
| 57 | `side_walk:side_torso__normal__linework` | assets/cats/side_walk/side_torso__normal__linework.png | `name-matched-record` | [2-1-B｜側面軀幹（`side_torso`）— 純線稿（`#sec-313`）](#sec-313) | `460bea0b9b3d5b9909b58ded508c982522cf8eaf6f35da3a1fa7e74240bad810` | 雜湊相符 |
| 58 | `scene:furn_cat_door__closed` | assets/scene/furniture/furn_cat_door__closed.png | `name-matched-record` | [✅ D-1｜關著的小貓門（`furn_cat_door__closed.png`，`840 × 1100`）（`#sec-371`）](#sec-371) | `c731561e69b91a470ea0b5ff69559da76c494dd87a67a783c7ed1d1d6246aa13` | 雜湊相符 |
| 59 | `scene:furn_cat_door__open` | assets/scene/furniture/furn_cat_door__open.png | `name-matched-record` | [✅ D-2｜打開的小貓門（`furn_cat_door__open.png`，`840 × 1100`）（`#sec-371`）](#sec-371) | `f6b29f9653245e9e33ff5dcedd60e50a60a735589fb566148550037a964c641a` | 雜湊相符 |
| 60 | `scene:furn_litter_box__both` | assets/scene/furniture/furn_litter_box__both.png | `name-matched-record` | [LB-04｜同時有便便＋尿塊的貓砂盆（`#sec-411`）](#sec-411) | `fe656c3d2948d01ca1a4505d290604d1c7fe87c3b7b851c01b8bac71a960134d` | 文件補算 |
| 61 | `scene:furn_litter_box__clean` | assets/scene/furniture/furn_litter_box__clean.png | `name-matched-record` | [LB-01｜乾淨貓砂盆（`#sec-411`）](#sec-411) | `d3618cd6ef113db5604606fd8f95001bd709da8571668c8592e07b6f1cbf07b8` | 文件補算 |
| 62 | `scene:furn_litter_box__pee` | assets/scene/furniture/furn_litter_box__pee.png | `name-matched-record` | [LB-03｜有尿塊的貓砂盆（`#sec-411`）](#sec-411) | `7b3a280b6e7a6b7be191af6b85b8525e740d73d3abf6c292ce2f8067343ba18c` | 文件補算 |
| 63 | `scene:furn_litter_box__poop` | assets/scene/furniture/furn_litter_box__poop.png | `name-matched-record` | [LB-02｜有便便的貓砂盆（`#sec-411`）](#sec-411) | `672506def0ab30b83b032cd13e520aaff9bc005597ba687e79401f0d486d6aa7` | 文件補算 |
| 64 | `scene:prop_home_house` | assets/scene/props/prop_home_house.png | `name-matched-record` | [✅ D-3｜桌面回家小房子（`prop_home_house.png`，`1024 × 1024`）（`#sec-371`）](#sec-371) | `f475f0955d806c754943903caeb99f1ed954d99d77fd64ead637aa43f9e48299` | 雜湊相符 |
| 65 | `scene:prop_kibble_pour` | assets/scene/props/prop_kibble_pour.png | `name-matched-record` | [BP-01｜倒掉飼料（`#sec-402`）](#sec-402) | `1770cdf0e6d8fa7df8d6a1d10c740a2c782af9147a9165d8ed025e1cb5aec7c5` | 文件補算 |
| 66 | `scene:prop_litter_scoop` | assets/scene/props/prop_litter_scoop.png | `name-matched-record` | [LS-01｜貓砂鏟圖示（`#sec-419`）](#sec-419) | `d8ee5e880349b91679670a1bdbdcf97eb8b3d057c2a696c3c9bdb8457d843775` | 文件補算 |
| 67 | `scene:prop_water_pour` | assets/scene/props/prop_water_pour.png | `name-matched-record` | [BP-02｜倒掉水（`#sec-402`）](#sec-402) | `c0a30973e7f6045ae65d4097796f70a2b7ecd18553c66281032ed1ac5b159d3d` | 文件補算 |

<a id="unbound-calls"></a>
### 未綁定之額外工具呼叫（13 筆）

以下為紀錄中存在但未綁定至 149 筆登錄清冊資產之額外工具呼叫。下表移除名稱尾端的版本號或 _final，並將連續底線視為單一底線，再與資產名稱及既有呼叫名稱比對。13 筆呼叫各有一項候選，共涉及 11 項資產。缺少輸出雜湊與採用紀錄，無法確認入庫版本。

| # | `step` | 呼叫名稱 (`name`) | Prompt Key | SHA-256（前 12 碼） | 名稱候選（未確認） |
| ---: | --- | --- | --- | --- | --- |
| 1 | 5 | room_bg__warm_day | [`P2ebc5dfe1e01`](#prompt-P2ebc5dfe1e01) | `2ebc5dfe1e01` | `scene:room_bg__warm_day` |
| 2 | 6 | eyelid_expr__neutral__linework_v2 | [`P935bb9d2518f`](#prompt-P935bb9d2518f) | `935bb9d2518f` | `exotic_flat_face:eyelid_expr__neutral__linework` |
| 3 | 8 | body_torso_giant_fluffy_mask_calico_patch_b_final | [`P7d6deeaff1ba`](#prompt-P7d6deeaff1ba) | `7d6deeaff1ba` | `shared_variants:body_torso__giant_fluffy__mask_calico_patch_b` |
| 4 | 5 | head__standard_round__mask_bicolor_tuxedo_v2 | [`P28ccd1528dcf`](#prompt-P28ccd1528dcf) | `28ccd1528dcf` | `shared_variants:head__standard_round__mask_bicolor_tuxedo` |
| 5 | 6 | head__standard_round__mask_calico_patch_b | [`Pa070d0bcb7d3`](#prompt-Pa070d0bcb7d3) | `a070d0bcb7d3` | `shared_variants:head__standard_round__mask_calico_patch_b` |
| 6 | 5 | body_torso_short_legs_mask_calico_patch_b_v1 | [`Pfba8bf6e001f`](#prompt-Pfba8bf6e001f) | `fba8bf6e001f` | `shared_variants:body_torso__short_legs__mask_calico_patch_b` |
| 7 | 9 | body_torso_short_legs_mask_calico_patch_b_v3 | [`Pcc8aa39e6356`](#prompt-Pcc8aa39e6356) | `cc8aa39e6356` | `shared_variants:body_torso__short_legs__mask_calico_patch_b` |
| 8 | 6 | head__standard_round__mask_colorpoint_v2 | [`P2d9ea4c86275`](#prompt-P2d9ea4c86275) | `2d9ea4c86275` | `shared_variants:head__standard_round__mask_colorpoint` |
| 9 | 8 | head__square_muzzle__mask_calico_patch_a_final | [`P229aeb293919`](#prompt-P229aeb293919) | `229aeb293919` | `shared_variants:head__square_muzzle__mask_calico_patch_a` |
| 10 | 8 | head__square_muzzle__mask_tabby_mackerel_final | [`Pa6ce84f62d35`](#prompt-Pa6ce84f62d35) | `a6ce84f62d35` | `shared_variants:head__square_muzzle__mask_tabby_mackerel` |
| 11 | 7 | body_torso_normal_mask_calico_patch_b_v2 | [`P049d7e8e1aa9`](#prompt-P049d7e8e1aa9) | `049d7e8e1aa9` | `shared_variants:body_torso__normal__mask_calico_patch_b` |
| 12 | 8 | body_torso__normal__mask_starry_rare_v3 | [`Pdfcbb9c3c5d4`](#prompt-Pdfcbb9c3c5d4) | `dfcbb9c3c5d4` | `shared_variants:body_torso__normal__mask_starry_rare` |
| 13 | 9 | head__standard_round__mask_bicolor_tuxedo_v2 | [`P12437070a3fb`](#prompt-P12437070a3fb) | `12437070a3fb` | `shared_variants:head__standard_round__mask_bicolor_tuxedo` |

<a id="prompt-library"></a>
### 實際工具 Prompt 原文庫（118 筆去重）

每筆指令保留英文原文與換行，原文相同者以頁內連結共用。各筆均提供穩定錨點（`#prompt-<key>`）、易查名稱與完整 SHA-256 雜湊值。

#### 原文庫速查索引

| # | Prompt Key | 易查名稱 | SHA-256（前 12 碼） | 清冊引用 | 未綁定引用 |
| ---: | --- | --- | --- | ---: | ---: |
| 1 | [`P31c39c8b314f`](#prompt-P31c39c8b314f) | arm_pair__standard__linework（exotic_flat_face:arm_L__standard__linework, exotic_flat_face:arm_R__standard__linework） | `31c39c8b314f` | 2 | 0 |
| 2 | [`P1f6719094478`](#prompt-P1f6719094478) | body_torso__chubby__linework（exotic_flat_face:body_torso__chubby__linework） | `1f6719094478` | 1 | 0 |
| 3 | [`Paea89d989fb9`](#prompt-Paea89d989fb9) | ear_pair__small_round__linework（exotic_flat_face:ear_L__small_round__linework, exotic_flat_face:ear_R__small_round__linework） | `aea89d989fb9` | 2 | 0 |
| 4 | [`P226d134be3e7`](#prompt-P226d134be3e7) | eye_iris__standard__pupil_highlight（exotic_flat_face:eye_iris__standard__pupil_highlight） | `226d134be3e7` | 1 | 0 |
| 5 | [`P15a0e056f88d`](#prompt-P15a0e056f88d) | eyelid_expr__neutral__linework（exotic_flat_face:eyelid_expr__neutral__linework） | `15a0e056f88d` | 1 | 0 |
| 6 | [`P5aa1846c79e3`](#prompt-P5aa1846c79e3) | nose__standard__linework（exotic_flat_face:nose__standard__linework） | `5aa1846c79e3` | 1 | 0 |
| 7 | [`P9abb5952c3ab`](#prompt-P9abb5952c3ab) | body_torso_giant_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo） | `9abb5952c3ab` | 1 | 0 |
| 8 | [`Peed18472a861`](#prompt-Peed18472a861) | body_torso_giant_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo） | `eed18472a861` | 1 | 0 |
| 9 | [`Pa6fdf06a5780`](#prompt-Pa6fdf06a5780) | body_torso_giant_fluffy_mask_bicolor_tuxedo_v2（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo） | `a6fdf06a5780` | 1 | 0 |
| 10 | [`P0b2da5ca9da0`](#prompt-P0b2da5ca9da0) | body_torso_giant_fluffy_mask_calico_patch_a（shared_variants:body_torso__giant_fluffy__mask_calico_patch_a） | `0b2da5ca9da0` | 1 | 0 |
| 11 | [`P3a3a6b2d620a`](#prompt-P3a3a6b2d620a) | body_torso_giant_fluffy_mask_calico_patch_b（shared_variants:body_torso__giant_fluffy__mask_calico_patch_b） | `3a3a6b2d620a` | 1 | 0 |
| 12 | [`P44c948ecf08b`](#prompt-P44c948ecf08b) | body_torso_giant_fluffy_mask_calico_patch_b_v2（shared_variants:body_torso__giant_fluffy__mask_calico_patch_b） | `44c948ecf08b` | 1 | 0 |
| 13 | [`Pbdcd1963e071`](#prompt-Pbdcd1963e071) | body_torso_giant_fluffy_mask_starry_rare（shared_variants:body_torso__giant_fluffy__mask_starry_rare） | `bdcd1963e071` | 1 | 0 |
| 14 | [`P21c2647d36b6`](#prompt-P21c2647d36b6) | body_torso_giant_fluffy_mask_starry_rare_v2（shared_variants:body_torso__giant_fluffy__mask_starry_rare） | `21c2647d36b6` | 1 | 0 |
| 15 | [`P2e00d4ed9ff5`](#prompt-P2e00d4ed9ff5) | body_torso_giant_fluffy_mask_tabby_mackerel（shared_variants:body_torso__giant_fluffy__mask_tabby_mackerel） | `2e00d4ed9ff5` | 1 | 0 |
| 16 | [`P7879f7ae570d`](#prompt-P7879f7ae570d) | body_torso_large_fluffy_fur_base（shared_variants:body_torso__large_fluffy__fur_base） | `7879f7ae570d` | 1 | 0 |
| 17 | [`Pc347d63e29c3`](#prompt-Pc347d63e29c3) | body_torso__large_fluffy__linework（shared_variants:body_torso__large_fluffy__linework） | `c347d63e29c3` | 1 | 0 |
| 18 | [`Pe7c23f9e15dc`](#prompt-Pe7c23f9e15dc) | body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo） | `e7c23f9e15dc` | 1 | 0 |
| 19 | [`P351904b0cb96`](#prompt-P351904b0cb96) | body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo） | `351904b0cb96` | 1 | 0 |
| 20 | [`P408b67fb0dd3`](#prompt-P408b67fb0dd3) | body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo） | `408b67fb0dd3` | 1 | 0 |
| 21 | [`P709b37291fcb`](#prompt-P709b37291fcb) | body_torso_large_fluffy_mask_calico_patch_a（shared_variants:body_torso__large_fluffy__mask_calico_patch_a） | `709b37291fcb` | 1 | 0 |
| 22 | [`P082dc330d6a4`](#prompt-P082dc330d6a4) | body_torso_large_fluffy_mask_calico_patch_b（shared_variants:body_torso__large_fluffy__mask_calico_patch_b） | `082dc330d6a4` | 1 | 0 |
| 23 | [`P062b0f96a997`](#prompt-P062b0f96a997) | body_torso_large_fluffy_mask_calico_patch_b_v2（shared_variants:body_torso__large_fluffy__mask_calico_patch_b） | `062b0f96a997` | 1 | 0 |
| 24 | [`Pf58c651bf6b1`](#prompt-Pf58c651bf6b1) | body_torso_large_fluffy_mask_starry_rare（shared_variants:body_torso__large_fluffy__mask_starry_rare） | `f58c651bf6b1` | 1 | 0 |
| 25 | [`P38ae372f34e1`](#prompt-P38ae372f34e1) | body_torso_large_fluffy_mask_tabby_mackerel（shared_variants:body_torso__large_fluffy__mask_tabby_mackerel） | `38ae372f34e1` | 1 | 0 |
| 26 | [`P2f9ec560c8b7`](#prompt-P2f9ec560c8b7) | body_torso__normal__fur_base（shared_variants:body_torso__normal__fur_base） | `2f9ec560c8b7` | 1 | 0 |
| 27 | [`Pb45bd8409a99`](#prompt-Pb45bd8409a99) | body_torso_normal_linework（shared_variants:body_torso__normal__linework） | `b45bd8409a99` | 1 | 0 |
| 28 | [`P87f3d78eb639`](#prompt-P87f3d78eb639) | body_torso__normal__mask_bicolor_tuxedo（shared_variants:body_torso__normal__mask_bicolor_tuxedo） | `87f3d78eb639` | 1 | 0 |
| 29 | [`P274ff1ad4b6f`](#prompt-P274ff1ad4b6f) | body_torso__normal__mask_bicolor_tuxedo_v2（shared_variants:body_torso__normal__mask_bicolor_tuxedo） | `274ff1ad4b6f` | 1 | 0 |
| 30 | [`Pef3cab68c5ea`](#prompt-Pef3cab68c5ea) | body_torso__normal__mask_calico_patch_a（shared_variants:body_torso__normal__mask_calico_patch_a） | `ef3cab68c5ea` | 1 | 0 |
| 31 | [`Pfa7cc6c6ce75`](#prompt-Pfa7cc6c6ce75) | body_torso_normal_mask_calico_patch_b（shared_variants:body_torso__normal__mask_calico_patch_b） | `fa7cc6c6ce75` | 1 | 0 |
| 32 | [`P58b4e485939f`](#prompt-P58b4e485939f) | body_torso__normal__mask_starry_rare（shared_variants:body_torso__normal__mask_starry_rare） | `58b4e485939f` | 1 | 0 |
| 33 | [`Pb629af5d0ee2`](#prompt-Pb629af5d0ee2) | body_torso__normal__mask_starry_rare_v2（shared_variants:body_torso__normal__mask_starry_rare） | `b629af5d0ee2` | 1 | 0 |
| 34 | [`Pdefb9c35b8f1`](#prompt-Pdefb9c35b8f1) | body_torso__normal__mask_tabby_mackerel（shared_variants:body_torso__normal__mask_tabby_mackerel） | `defb9c35b8f1` | 1 | 0 |
| 35 | [`P27cf2ba370bc`](#prompt-P27cf2ba370bc) | body_torso__normal__mask_tabby_mackerel_v2（shared_variants:body_torso__normal__mask_tabby_mackerel） | `27cf2ba370bc` | 1 | 0 |
| 36 | [`P58dfe65d4b89`](#prompt-P58dfe65d4b89) | body_torso_short_legs_fur_base（shared_variants:body_torso__short_legs__fur_base） | `58dfe65d4b89` | 1 | 0 |
| 37 | [`Pa62ff9ffebe1`](#prompt-Pa62ff9ffebe1) | body_torso_short_legs_linework（shared_variants:body_torso__short_legs__linework） | `a62ff9ffebe1` | 1 | 0 |
| 38 | [`Pafea7eeedee2`](#prompt-Pafea7eeedee2) | body_torso__short_legs__mask_bicolor_tuxedo（shared_variants:body_torso__short_legs__mask_bicolor_tuxedo） | `afea7eeedee2` | 1 | 0 |
| 39 | [`Pfd1fc52d36c3`](#prompt-Pfd1fc52d36c3) | body_torso__short_legs__mask_bicolor_tuxedo_v2（shared_variants:body_torso__short_legs__mask_bicolor_tuxedo） | `fd1fc52d36c3` | 1 | 0 |
| 40 | [`P07824eda4b1c`](#prompt-P07824eda4b1c) | body_torso__short_legs__mask_calico_patch_a（shared_variants:body_torso__short_legs__mask_calico_patch_a） | `07824eda4b1c` | 1 | 0 |
| 41 | [`P2b765fb58e5f`](#prompt-P2b765fb58e5f) | body_torso__short_legs__mask_calico_patch_a_v2（shared_variants:body_torso__short_legs__mask_calico_patch_a） | `2b765fb58e5f` | 1 | 0 |
| 42 | [`Pda45dc62e008`](#prompt-Pda45dc62e008) | body_torso__short_legs__mask_calico_patch_a_v3（shared_variants:body_torso__short_legs__mask_calico_patch_a） | `da45dc62e008` | 1 | 0 |
| 43 | [`P36733e729558`](#prompt-P36733e729558) | body_torso_short_legs_mask_calico_patch_b_v2（shared_variants:body_torso__short_legs__mask_calico_patch_b） | `36733e729558` | 1 | 0 |
| 44 | [`Pc88a42042762`](#prompt-Pc88a42042762) | body_torso__short_legs__mask_starry_rare（shared_variants:body_torso__short_legs__mask_starry_rare） | `c88a42042762` | 1 | 0 |
| 45 | [`P7f631dd93434`](#prompt-P7f631dd93434) | body_torso__short_legs__mask_starry_rare_v2（shared_variants:body_torso__short_legs__mask_starry_rare） | `7f631dd93434` | 1 | 0 |
| 46 | [`P303a28823007`](#prompt-P303a28823007) | body_torso__short_legs__mask_tabby_mackerel（shared_variants:body_torso__short_legs__mask_tabby_mackerel） | `303a28823007` | 1 | 0 |
| 47 | [`P779b9c22e344`](#prompt-P779b9c22e344) | body_torso__short_legs__mask_tabby_mackerel_v2（shared_variants:body_torso__short_legs__mask_tabby_mackerel） | `779b9c22e344` | 1 | 0 |
| 48 | [`P73f438034ee4`](#prompt-P73f438034ee4) | body_torso__short_legs__mask_tabby_mackerel_v3（shared_variants:body_torso__short_legs__mask_tabby_mackerel） | `73f438034ee4` | 1 | 0 |
| 49 | [`P4c8e16768a2a`](#prompt-P4c8e16768a2a) | ear_pair__folded_tip__fur_base（shared_variants:ear_L__folded_tip__fur_base, shared_variants:ear_R__folded_tip__fur_base） | `4c8e16768a2a` | 2 | 0 |
| 50 | [`Pd93fb1fef547`](#prompt-Pd93fb1fef547) | ear_pair__folded_tip__linework（shared_variants:ear_L__folded_tip__linework, shared_variants:ear_R__folded_tip__linework） | `d93fb1fef547` | 2 | 0 |
| 51 | [`P228516e08ccd`](#prompt-P228516e08ccd) | ear_pair__pointed_medium__fur_base（shared_variants:ear_L__pointed_medium__fur_base, shared_variants:ear_R__pointed_medium__fur_base） | `228516e08ccd` | 2 | 0 |
| 52 | [`P1d2d63e6f81d`](#prompt-P1d2d63e6f81d) | ear_pair__pointed_medium__linework（shared_variants:ear_L__pointed_medium__linework, shared_variants:ear_R__pointed_medium__linework） | `1d2d63e6f81d` | 2 | 0 |
| 53 | [`P2a9a69ee7517`](#prompt-P2a9a69ee7517) | ear_pair__tufted_large__fur_base（shared_variants:ear_L__tufted_large__fur_base, shared_variants:ear_R__tufted_large__fur_base） | `2a9a69ee7517` | 2 | 0 |
| 54 | [`Pa15ea95c6dce`](#prompt-Pa15ea95c6dce) | ear_pair__tufted_large__linework（shared_variants:ear_L__tufted_large__linework, shared_variants:ear_R__tufted_large__linework） | `a15ea95c6dce` | 2 | 0 |
| 55 | [`P1cbfc665a63e`](#prompt-P1cbfc665a63e) | ear_pair__tufted_large__linework（shared_variants:ear_L__tufted_large__linework, shared_variants:ear_R__tufted_large__linework） | `1cbfc665a63e` | 2 | 0 |
| 56 | [`P28dd990530f4`](#prompt-P28dd990530f4) | eye_socket__almond__linework（shared_variants:eye_socket_L__almond__linework, shared_variants:eye_socket_R__almond__linework） | `28dd990530f4` | 2 | 0 |
| 57 | [`P186532a7ff5a`](#prompt-P186532a7ff5a) | eye_socket__droopy_cute__linework（shared_variants:eye_socket_L__droopy_cute__linework, shared_variants:eye_socket_R__droopy_cute__linework） | `186532a7ff5a` | 2 | 0 |
| 58 | [`Pd4a1a644941e`](#prompt-Pd4a1a644941e) | eye_socket__droopy_cute__linework（shared_variants:eye_socket_L__droopy_cute__linework, shared_variants:eye_socket_R__droopy_cute__linework） | `d4a1a644941e` | 2 | 0 |
| 59 | [`P09a94c49f625`](#prompt-P09a94c49f625) | head__chubby_round__fur_base（shared_variants:head__chubby_round__fur_base） | `09a94c49f625` | 1 | 0 |
| 60 | [`Pdda9868df56b`](#prompt-Pdda9868df56b) | head__chubby_round__linework（shared_variants:head__chubby_round__linework） | `dda9868df56b` | 1 | 0 |
| 61 | [`P1235102b29a2`](#prompt-P1235102b29a2) | head__chubby_round__mask_bicolor_tuxedo（shared_variants:head__chubby_round__mask_bicolor_tuxedo） | `1235102b29a2` | 1 | 0 |
| 62 | [`Ped80a70f6465`](#prompt-Ped80a70f6465) | head__chubby_round__mask_calico_patch_a（shared_variants:head__chubby_round__mask_calico_patch_a） | `ed80a70f6465` | 1 | 0 |
| 63 | [`Pc0ef84f364fd`](#prompt-Pc0ef84f364fd) | head__chubby_round__mask_calico_patch_b（shared_variants:head__chubby_round__mask_calico_patch_b） | `c0ef84f364fd` | 1 | 0 |
| 64 | [`P322cd4073534`](#prompt-P322cd4073534) | head__chubby_round__mask_colorpoint（shared_variants:head__chubby_round__mask_colorpoint） | `322cd4073534` | 1 | 0 |
| 65 | [`Pfc3a468687fb`](#prompt-Pfc3a468687fb) | head__chubby_round__mask_starry_rare（shared_variants:head__chubby_round__mask_starry_rare） | `fc3a468687fb` | 1 | 0 |
| 66 | [`P1d08d6cbdd8b`](#prompt-P1d08d6cbdd8b) | head__chubby_round__mask_starry_rare_v2（shared_variants:head__chubby_round__mask_starry_rare） | `1d08d6cbdd8b` | 1 | 0 |
| 67 | [`Pe7a39e823b16`](#prompt-Pe7a39e823b16) | head__chubby_round__mask_starry_rare_v3（shared_variants:head__chubby_round__mask_starry_rare） | `e7a39e823b16` | 1 | 0 |
| 68 | [`P424c1da8103c`](#prompt-P424c1da8103c) | head__chubby_round__mask_tabby_mackerel（shared_variants:head__chubby_round__mask_tabby_mackerel） | `424c1da8103c` | 1 | 0 |
| 69 | [`Pf6523d901df1`](#prompt-Pf6523d901df1) | head__square_muzzle__fur_base（shared_variants:head__square_muzzle__fur_base） | `f6523d901df1` | 1 | 0 |
| 70 | [`P28237228fc84`](#prompt-P28237228fc84) | head__square_muzzle__linework（shared_variants:head__square_muzzle__linework） | `28237228fc84` | 1 | 0 |
| 71 | [`P1040a7313e48`](#prompt-P1040a7313e48) | head__square_muzzle__mask_bicolor_tuxedo（shared_variants:head__square_muzzle__mask_bicolor_tuxedo） | `1040a7313e48` | 1 | 0 |
| 72 | [`P65405b96224d`](#prompt-P65405b96224d) | head__square_muzzle__mask_bicolor_tuxedo_v2（shared_variants:head__square_muzzle__mask_bicolor_tuxedo） | `65405b96224d` | 1 | 0 |
| 73 | [`P82568a9421a2`](#prompt-P82568a9421a2) | head__square_muzzle__mask_calico_patch_a（shared_variants:head__square_muzzle__mask_calico_patch_a） | `82568a9421a2` | 1 | 0 |
| 74 | [`P00df76a34b40`](#prompt-P00df76a34b40) | head__square_muzzle__mask_calico_patch_a_v2（shared_variants:head__square_muzzle__mask_calico_patch_a） | `00df76a34b40` | 1 | 0 |
| 75 | [`P99ecd856369b`](#prompt-P99ecd856369b) | head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b） | `99ecd856369b` | 1 | 0 |
| 76 | [`Pf97056fbbd1c`](#prompt-Pf97056fbbd1c) | head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b） | `f97056fbbd1c` | 1 | 0 |
| 77 | [`P3b8313a0622b`](#prompt-P3b8313a0622b) | head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b） | `3b8313a0622b` | 1 | 0 |
| 78 | [`P9dce33485369`](#prompt-P9dce33485369) | head__square_muzzle__mask_colorpoint（shared_variants:head__square_muzzle__mask_colorpoint） | `9dce33485369` | 1 | 0 |
| 79 | [`P2e6dd7d59315`](#prompt-P2e6dd7d59315) | head__square_muzzle__mask_colorpoint_v2（shared_variants:head__square_muzzle__mask_colorpoint） | `2e6dd7d59315` | 1 | 0 |
| 80 | [`P44cbc17e46b3`](#prompt-P44cbc17e46b3) | head__square_muzzle__mask_colorpoint_v3（shared_variants:head__square_muzzle__mask_colorpoint） | `44cbc17e46b3` | 1 | 0 |
| 81 | [`P3e3ee442650c`](#prompt-P3e3ee442650c) | head__square_muzzle__mask_starry_rare（shared_variants:head__square_muzzle__mask_starry_rare） | `3e3ee442650c` | 1 | 0 |
| 82 | [`P19c37ff5d421`](#prompt-P19c37ff5d421) | head__square_muzzle__mask_tabby_mackerel（shared_variants:head__square_muzzle__mask_tabby_mackerel） | `19c37ff5d421` | 1 | 0 |
| 83 | [`P74f415edc583`](#prompt-P74f415edc583) | head__square_muzzle__mask_tabby_mackerel_v2（shared_variants:head__square_muzzle__mask_tabby_mackerel） | `74f415edc583` | 1 | 0 |
| 84 | [`P10e14b14fb7c`](#prompt-P10e14b14fb7c) | head__standard_round__fur_base（shared_variants:head__standard_round__fur_base） | `10e14b14fb7c` | 1 | 0 |
| 85 | [`Pad9453e5e4a9`](#prompt-Pad9453e5e4a9) | head__standard_round__fur_base（shared_variants:head__standard_round__fur_base） | `ad9453e5e4a9` | 1 | 0 |
| 86 | [`P0175f7bb67af`](#prompt-P0175f7bb67af) | head__standard_round__linework（shared_variants:head__standard_round__linework） | `0175f7bb67af` | 1 | 0 |
| 87 | [`P93f8dc67de8b`](#prompt-P93f8dc67de8b) | head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo） | `93f8dc67de8b` | 1 | 0 |
| 88 | [`P6a516e02926d`](#prompt-P6a516e02926d) | head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo） | `6a516e02926d` | 1 | 0 |
| 89 | [`Pb8a02ea30f71`](#prompt-Pb8a02ea30f71) | head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo） | `b8a02ea30f71` | 1 | 0 |
| 90 | [`Pdc6192728705`](#prompt-Pdc6192728705) | head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a） | `dc6192728705` | 1 | 0 |
| 91 | [`P04e6920d84f0`](#prompt-P04e6920d84f0) | head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a） | `04e6920d84f0` | 1 | 0 |
| 92 | [`Pa03fb15e3655`](#prompt-Pa03fb15e3655) | head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a） | `a03fb15e3655` | 1 | 0 |
| 93 | [`P43e9d93a6255`](#prompt-P43e9d93a6255) | head__standard_round__mask_calico_patch_b（shared_variants:head__standard_round__mask_calico_patch_b） | `43e9d93a6255` | 1 | 0 |
| 94 | [`P0f2582adef31`](#prompt-P0f2582adef31) | head__standard_round__mask_calico_patch_b（shared_variants:head__standard_round__mask_calico_patch_b） | `0f2582adef31` | 1 | 0 |
| 95 | [`Pd12621d3eea8`](#prompt-Pd12621d3eea8) | head__standard_round__mask_colorpoint（shared_variants:head__standard_round__mask_colorpoint） | `d12621d3eea8` | 1 | 0 |
| 96 | [`P21b532a34c84`](#prompt-P21b532a34c84) | head__standard_round__mask_starry_rare（shared_variants:head__standard_round__mask_starry_rare） | `21b532a34c84` | 1 | 0 |
| 97 | [`Pc510bf620ee9`](#prompt-Pc510bf620ee9) | head__standard_round__mask_tabby_mackerel（shared_variants:head__standard_round__mask_tabby_mackerel） | `c510bf620ee9` | 1 | 0 |
| 98 | [`P2f2e6182b7dc`](#prompt-P2f2e6182b7dc) | tail__fluffy_plume__fur_base（shared_variants:tail__fluffy_plume__fur_base） | `2f2e6182b7dc` | 1 | 0 |
| 99 | [`P416506d2b2ac`](#prompt-P416506d2b2ac) | tail__fluffy_plume__linework（shared_variants:tail__fluffy_plume__linework） | `416506d2b2ac` | 1 | 0 |
| 100 | [`Pb4587cb31437`](#prompt-Pb4587cb31437) | tail__kinked_kirin__fur_base（shared_variants:tail__kinked_kirin__fur_base） | `b4587cb31437` | 1 | 0 |
| 101 | [`Pcbdedd664aa9`](#prompt-Pcbdedd664aa9) | tail__kinked_kirin__linework（shared_variants:tail__kinked_kirin__linework） | `cbdedd664aa9` | 1 | 0 |
| 102 | [`Pfe8793bb3f26`](#prompt-Pfe8793bb3f26) | tail__long_straight__fur_base（shared_variants:tail__long_straight__fur_base） | `fe8793bb3f26` | 1 | 0 |
| 103 | [`Pdaa1ab29cab7`](#prompt-Pdaa1ab29cab7) | tail__long_straight__linework（shared_variants:tail__long_straight__linework） | `daa1ab29cab7` | 1 | 0 |
| 104 | [`Pef1e9d85857f`](#prompt-Pef1e9d85857f) | room_bg__cozy_night（scene:room_bg__cozy_night） | `ef1e9d85857f` | 1 | 0 |
| 105 | [`P9997541e7ff3`](#prompt-P9997541e7ff3) | room_bg__warm_day（scene:room_bg__warm_day） | `9997541e7ff3` | 1 | 0 |
| 106 | [`P2ebc5dfe1e01`](#prompt-P2ebc5dfe1e01) | room_bg__warm_day（未綁定呼叫） | `2ebc5dfe1e01` | 0 | 1 |
| 107 | [`P935bb9d2518f`](#prompt-P935bb9d2518f) | eyelid_expr__neutral__linework_v2（未綁定呼叫） | `935bb9d2518f` | 0 | 1 |
| 108 | [`P7d6deeaff1ba`](#prompt-P7d6deeaff1ba) | body_torso_giant_fluffy_mask_calico_patch_b_final（未綁定呼叫） | `7d6deeaff1ba` | 0 | 1 |
| 109 | [`P28ccd1528dcf`](#prompt-P28ccd1528dcf) | head__standard_round__mask_bicolor_tuxedo_v2（未綁定呼叫） | `28ccd1528dcf` | 0 | 1 |
| 110 | [`Pa070d0bcb7d3`](#prompt-Pa070d0bcb7d3) | head__standard_round__mask_calico_patch_b（未綁定呼叫） | `a070d0bcb7d3` | 0 | 1 |
| 111 | [`Pfba8bf6e001f`](#prompt-Pfba8bf6e001f) | body_torso_short_legs_mask_calico_patch_b_v1（未綁定呼叫） | `fba8bf6e001f` | 0 | 1 |
| 112 | [`Pcc8aa39e6356`](#prompt-Pcc8aa39e6356) | body_torso_short_legs_mask_calico_patch_b_v3（未綁定呼叫） | `cc8aa39e6356` | 0 | 1 |
| 113 | [`P2d9ea4c86275`](#prompt-P2d9ea4c86275) | head__standard_round__mask_colorpoint_v2（未綁定呼叫） | `2d9ea4c86275` | 0 | 1 |
| 114 | [`P229aeb293919`](#prompt-P229aeb293919) | head__square_muzzle__mask_calico_patch_a_final（未綁定呼叫） | `229aeb293919` | 0 | 1 |
| 115 | [`Pa6ce84f62d35`](#prompt-Pa6ce84f62d35) | head__square_muzzle__mask_tabby_mackerel_final（未綁定呼叫） | `a6ce84f62d35` | 0 | 1 |
| 116 | [`P049d7e8e1aa9`](#prompt-P049d7e8e1aa9) | body_torso_normal_mask_calico_patch_b_v2（未綁定呼叫） | `049d7e8e1aa9` | 0 | 1 |
| 117 | [`Pdfcbb9c3c5d4`](#prompt-Pdfcbb9c3c5d4) | body_torso__normal__mask_starry_rare_v3（未綁定呼叫） | `dfcbb9c3c5d4` | 0 | 1 |
| 118 | [`P12437070a3fb`](#prompt-P12437070a3fb) | head__standard_round__mask_bicolor_tuxedo_v2（未綁定呼叫） | `12437070a3fb` | 0 | 1 |

<a id="prompt-P31c39c8b314f"></a>
#### P31c39c8b314f — arm_pair__standard__linework（exotic_flat_face:arm_L__standard__linework, exotic_flat_face:arm_R__standard__linework）

- **Prompt Key**：`P31c39c8b314f`
- **SHA-256**：`31c39c8b314fea7917566c6a54312da5be8723d3f0dce0b90bacc86e09af2efd`
- **關聯清冊資產（2 筆呼叫）**：`exotic_flat_face:arm_L__standard__linework`（按名稱候選／`name-matched-record`，step 4，`arm_pair__standard__linework`）；`exotic_flat_face:arm_R__standard__linework`（按名稱候選／`name-matched-record`，step 4，`arm_pair__standard__linework`）

```text
Create a 2D game modular character linework-only overlay on a 100% pure solid flat white (#FFFFFF) background. Use the first reference image (arm_pair__standard__fur_base.jpg, the symmetrical pair of grayscale cat front arms) as an EXACT pixel-locked silhouette guide: keep the exact position, size, proportions, spacing, and contour shape of both arms and paws without moving, resizing, or shifting anything. Use the second reference image (mom_exotic_cream.jpg) ONLY as the line-art style reference for the hand-drawn warm dark-brown colored-pencil stroke texture (#3A281E). Draw ONLY the clean warm dark-brown (#3A281E) colored-pencil outer contour tracing the exact silhouette of the two symmetrical front arms and paws from the first image, plus the two cute curved paw toe-divider lines on each front paw. Leave the top shoulder dome of each arm softly open (taper and fade out the side outlines before closing across the top dome, so the upper shoulder edge remains open). Remove ALL grayscale shading, ALL fur fill, ALL interior pencil strokes, ALL shadows, and ALL gray pixels—both the background AND the entire interior of the arms and paws must be 100% pure solid flat white (#FFFFFF). Clean crisp linework-only overlay, no torso, no cat head, no background texture, no checkerboard.
```

<a id="prompt-P1f6719094478"></a>
#### P1f6719094478 — body_torso__chubby__linework（exotic_flat_face:body_torso__chubby__linework）

- **Prompt Key**：`P1f6719094478`
- **SHA-256**：`1f67190944781435fd10263c7b3b6bffdcbe90e1ea54105247dc61285dc3979d`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:body_torso__chubby__linework`（按名稱候選／`name-matched-record`，step 4，`body_torso__chubby__linework`）

```text
A 2D game modular character linework-only overlay image on a 100% pure solid flat white (#FFFFFF) background. Using the first reference image (the grayscale chubby sitting cat torso) as an EXACT pixel-locked silhouette guide without moving, shifting, or resizing its position or proportions, trace ONLY its outer contour and delicate chest fur tuft strokes, completely removing all gray fill and shading so that both the entire background and the entire interior of the torso are 100% pure solid flat white (#FFFFFF). Match the exact hand-drawn warm dark-brown colored-pencil linework style, fine textured grain, stroke thickness, and short wispy fur edge detailing (#3A281E) of the torso contour in the second reference image (the cream cat illustration). Trace the fluffy outer left slope, rounded left hip, gently curved bottom edge, rounded right hip, and right slope with fine warm dark-brown (#3A281E) colored-pencil fur-tuft strokes, while leaving the top neck dome edge softly open and unlined (no hard top outline) for modular head overlap. Inside the white torso, draw only a few delicate, sparse warm dark-brown (#3A281E) colored-pencil chest fur tuft strokes following the gentle V-shaped chest ruff curve from the first reference image. Strictly NO gray fill, NO fur color, NO shading, NO shadows, NO head, NO arms, NO legs, NO paws, NO tail, NO checkerboard pattern.
```

<a id="prompt-Paea89d989fb9"></a>
#### Paea89d989fb9 — ear_pair__small_round__linework（exotic_flat_face:ear_L__small_round__linework, exotic_flat_face:ear_R__small_round__linework）

- **Prompt Key**：`Paea89d989fb9`
- **SHA-256**：`aea89d989fb9db102a53195fc57a3f3fc391934f050eaf29c2c2fec702dbde4f`
- **關聯清冊資產（2 筆呼叫）**：`exotic_flat_face:ear_L__small_round__linework`（逐字證據／`verbatim`，step 4，`ear_pair__small_round__linework`）；`exotic_flat_face:ear_R__small_round__linework`（逐字證據／`verbatim`，step 4，`ear_pair__small_round__linework`）

```text
Create a 2D game modular character linework-only overlay asset matching the exact pixel-locked positions, scale, shape, and horizontal spacing of the left and right cat ears in the first reference image (ear_pair__small_round__fur_base.jpg), rendered in the hand-drawn colored-pencil style of the ears in the second reference image (mom_exotic_cream.jpg).

Strict pixel-locked alignment and content rules:
- Use the first image (ear_pair__small_round__fur_base.jpg) as an exact 1:1 pixel-locked template: keep the exact position, size, silhouette, angle, and horizontal spacing of both the left ear and right ear completely unchanged.
- Remove ALL gray fur fill, ALL gray shading, and the rounded bottom gray fur base patches completely.
- Draw ONLY two elements on top of a 100% pure solid flat white (#FFFFFF) background:
  1. Warm dark-brown hand-drawn colored-pencil outer ear contour lines (#3A281E) tracing the exact outer ear edges and small lower-outer fur tuft notches from the first image, using the organic, textured, dry colored-pencil stroke quality seen on the cat's ears in the second image (mom_exotic_cream.jpg).
  2. Soft pastel muted-pink inner ear hollows (#E8A6A0) matching the exact inner ear shape and placement from the first image, textured subtly like colored pencil, with delicate hand-drawn warm dark-brown (#3A281E) ear fluff hair strokes curving along the inner ridge and lower inner edge just like the inner ears of the cat in the second image.
- Leave all outer fur areas (between the outer contour and inner pink hollow, and the lower fur flap area) and the entire surrounding background 100% pure solid flat white (#FFFFFF) with zero gray tint, zero cream tint, zero shadows, zero head outline, and no checkerboard pattern. Clean isolated modular ear linework and inner pink ear overlay only.
```

<a id="prompt-P226d134be3e7"></a>
#### P226d134be3e7 — eye_iris__standard__pupil_highlight（exotic_flat_face:eye_iris__standard__pupil_highlight）

- **Prompt Key**：`P226d134be3e7`
- **SHA-256**：`226d134be3e759845d02a635882ba22fe623dd8d9b31f50230d49389a650245a`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:eye_iris__standard__pupil_highlight`（按名稱候選／`name-matched-record`，step 4，`eye_iris__standard__pupil_highlight`）

```text
A flat 1024x1024 2D game modular facial overlay layer on a 100% uniform, solid, flat pure chroma-key neon green (#00FF00) background. Use the grey circular iris disc in the second reference image ONLY as an invisible center and diameter guide, and completely omit the grey iris itself. Match the soft hand-drawn 2D illustration pupil style of the cat in the first reference image, containing ONLY three elements centered in the square canvas: (1) One centered, round, soft-edged charcoal-black cat pupil (#1F1916) whose diameter is approximately 55% of the reference iris disc's diameter (about 41% of the total canvas width), with clean edge separation and zero green color spill; (2) One crisp, small, round pure-white (#FFFFFF) specular catchlight dot at the upper-left edge/inner upper-left quadrant of the pupil (around the 10:30 position); (3) One tiny, crisp, round secondary pure-white (#FFFFFF) sparkle dot at the lower-right of the pupil (around the 4:30 position, much smaller than the primary catchlight). Strictly NO grey iris disc, NO iris ring, NO eye outline, NO eyelids, NO cat face, NO fur, NO shadows, NO textures or gradients in the #00FF00 green background, and NO checkerboard.
```

<a id="prompt-P15a0e056f88d"></a>
#### P15a0e056f88d — eyelid_expr__neutral__linework（exotic_flat_face:eyelid_expr__neutral__linework）

- **Prompt Key**：`P15a0e056f88d`
- **SHA-256**：`15a0e056f88d71185de4fb25bce6d97f91290de4ce07ddcf808a3f2a9b1d883b`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:eyelid_expr__neutral__linework`（按名稱候選／`name-matched-record`，step 4，`eyelid_expr__neutral__linework`）

```text
A minimal 2D game modular facial linework overlay on a 100% pure solid flat white (#FFFFFF) background. Using the exact canvas layout, horizontal spacing, width, vertical position, and upper arch curvature of the two eye sockets in the first reference image (eye_socket__big_round__linework.jpg), draw ONLY a symmetrical pair of gentle, neutral upper eyelid contour lines—two smooth, softly arched upper eyelid linework strokes floating on pure white, matching the exact position and upper curve of the two eye sockets in the first reference image. Render the lines in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching the subtle organic colored-pencil line texture and stroke weight of the second reference image (mom_exotic_cream.jpg). Remove all green background, remove the lower eye socket outlines, and include NO sclera, NO eye white, NO iris, NO pupil, NO cat fur, NO face outline, NO shading, NO solid color blocks, NO shadows, and NO checkerboard pattern—strictly only the two gentle neutral upper eyelid contour lines in warm dark-brown (#3A281E) on a completely clean, uniform pure solid white (#FFFFFF) background.
```

<a id="prompt-P5aa1846c79e3"></a>
#### P5aa1846c79e3 — nose__standard__linework（exotic_flat_face:nose__standard__linework）

- **Prompt Key**：`P5aa1846c79e3`
- **SHA-256**：`5aa1846c79e3c639cac301555dbd4e33249fad259c2ceada252fe4c0acf906a1`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:nose__standard__linework`（按名稱候選／`name-matched-record`，step 4，`nose__standard__linework`）

```text
A square 1:1 2D game modular facial linework-only overlay. Use the first image (grayscale cat nose) as an EXACT pixel-locked silhouette and position guide: do NOT move, shift, scale, or resize the nose shape at all. Use the second image (cream exotic cat) strictly as the line-art style reference for the delicate warm dark-brown (#3A281E) colored-pencil linework around the nose. Replace all grayscale shading and fills from the first image with 100% pure solid flat white (#FFFFFF), leaving ONLY clean, delicate warm dark-brown (#3A281E) colored-pencil linework consisting of: (1) the outer nose contour tracing the exact silhouette of the first image, (2) two tiny curved nostril lines nestled in the left and right nostril recesses, and (3) a short vertical philtrum line at the bottom center tip extending slightly downward. The interior of the nose and the entire background MUST be 100% pure solid flat white (#FFFFFF). Do NOT draw any mouth, lip curves, fur, whiskers, gray shading, color fill, gradients, or checkerboard pattern. Linework-only overlay.
```

<a id="prompt-P9abb5952c3ab"></a>
#### P9abb5952c3ab — body_torso_giant_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`P9abb5952c3ab`
- **SHA-256**：`9abb5952c3ab340d447169477e9c5ba4c29c62520fc5094675a5dfc352389199`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_bicolor_tuxedo`）

```text
A pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, scale, and proportions to the giant fluffy cat torso in the reference image, depicting a tuxedo bicolor cat chest-and-belly white fur mask (no head, no face, no limbs, no tail, no text). The entire background and all non-patterned areas (including the shoulders, outer flanks, upper neck rim, and outer canvas) are completely flat, uniform pure black (#000000) with zero gray shading, zero gradients, and zero body outline or contour lines. Only a single symmetrical pure white (#FFFFFF) chest-and-belly fur patch sits centered inside the torso's chest and plump lower belly area: shaped like a soft, full inverted pear or fluffy bib—narrower at the upper chest with a gentle concave dip below the neck opening to leave a dark black collar rim at the top, widening smoothly across the big round lower belly, and ending in a soft rounded bottom curve that aligns cleanly with the bottom edge of the reference torso without touching or clipping the canvas border. The left and right shoulders and outer flanks of the reference torso remain pure black (#000000) to represent the dark outer coat. All borders of the pure white patch feature fine, delicate, soft feathery long-fur brush strokes (feathery fur tuft edges) tapering cleanly into the pure black background, with solid pure white (#FFFFFF) interior and no gray internal shading or pencil lines.
```

<a id="prompt-Peed18472a861"></a>
#### Peed18472a861 — body_torso_giant_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`Peed18472a861`
- **SHA-256**：`eed18472a861fdc2c576cfff9b08bb5c8c73444b622d0078c7dbcecb313492e4`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 5，`body_torso_giant_fluffy_mask_bicolor_tuxedo`）

```text
A 1:1 square pure black-and-white grayscale alpha mask image strictly aligned to the position and proportions of the giant fluffy cat torso in the reference image (no head, no face, no limbs, no tail, no text). The entire background and outer body areas are completely uniform pure black (#000000) with zero gray shading, zero gradients, and zero outline strokes. Inside the center of the reference torso silhouette, create ONLY the white chest-and-belly fur marking of a bicolor tuxedo cat: a single large, full, symmetrical pure white (#FFFFFF) fluffy inverted-pear / bib-shaped patch. Critically, this white patch MUST be noticeably narrower than the full torso width so that wide bands of pure black (#000000) remain along both the left and right shoulders and both left and right outer flanks (representing the dark tuxedo back and shoulder fur wrapping around the torso—do NOT copy the outer spiky silhouette of the torso's shoulders and sides). At the top, the white chest bib starts just below the reference neck collar with a gentle concave U-shaped dip, leaving a clear pure black collar area at the top of the chest; it stays narrower across the upper chest (occupying roughly the central 40-45% width), then swells smoothly and generously outward into a plump, rounded pear-shaped belly across the lower half (occupying roughly the central 55-65% width, still leaving clear pure black side flanks on both left and right), and its smooth rounded bottom edge aligns cleanly with the lower belly edge of the reference torso without clipping. Every edge around the white inverted-pear patch features delicate, natural, soft feathery long-fur brush strokes (fine soft fur wisps tapering softly into pure black #000000), with a solid pure white (#FFFFFF) center.
```

<a id="prompt-Pa6fdf06a5780"></a>
#### Pa6fdf06a5780 — body_torso_giant_fluffy_mask_bicolor_tuxedo_v2（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`Pa6fdf06a5780`
- **SHA-256**：`a6fdf06a57805efeec93679741b9d5e02e5d31acdc1770e38527e9b5c377ca7b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 7，`body_torso_giant_fluffy_mask_bicolor_tuxedo_v2`）

[查看相同的指令原文](#agy-source-a6fdf06a57805efe)

<a id="prompt-P0b2da5ca9da0"></a>
#### P0b2da5ca9da0 — body_torso_giant_fluffy_mask_calico_patch_a（shared_variants:body_torso__giant_fluffy__mask_calico_patch_a）

- **Prompt Key**：`P0b2da5ca9da0`
- **SHA-256**：`0b2da5ca9da00f06cdad9dfa72f1e014f157a56f011635d7e76b3e99977f9673`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_calico_patch_a`）

[查看相同的指令原文](#agy-source-0b2da5ca9da00f06)

<a id="prompt-P3a3a6b2d620a"></a>
#### P3a3a6b2d620a — body_torso_giant_fluffy_mask_calico_patch_b（shared_variants:body_torso__giant_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P3a3a6b2d620a`
- **SHA-256**：`3a3a6b2d620a711bb6433115ec32865f5dbc43674ac77cd7ce3a6b7b955edf37`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 4，`body_torso_giant_fluffy_mask_calico_patch_b`）

```text
Create a 1:1 square grayscale black-and-white alpha mask image for a giant fluffy cat torso's calico patch layer B. Use the first reference image (the fluffy white cat torso silhouette) strictly for exact body position, scale, and downward-flowing long fur direction. Use the second reference image ONLY as a negative exclusion reference: DO NOT include or copy any of the white patches from the second image—all areas that are white in the second image must remain completely pure solid black #000000 in this output. On a completely uniform pure black #000000 background (no gray background, no body outline, no shadows, no gradients, no cat head, no face, no limbs, no tail, no text), draw ONLY 3 separate, independent, irregular organic cloud-like patches in pure white #FFFFFF with delicate, soft, fluffy long-fur feathered edges (soft fluffy fur-edge patches flowing downward and outward matching the fur texture of the first reference). Position the 3 patches strictly inside the cat torso contour of the first reference image, staggered to complement and completely avoid overlapping the patches in the second image: (1) one medium-sized fluffy patch on the lower-left belly area (roughly lower-left quadrant inside the wide belly contour); (2) one small-to-medium fluffy patch on the upper-center to slightly upper-right chest just below the neck opening (above the small mid-right patch of the second image and to the right of its upper-left patch); (3) one smaller accent fluffy patch near the dead-center slightly to the right (centered around the open middle pocket between the three patches of the second image). The total area of these 3 white patches should be about 18% to 28% of the torso area, with natural black spacing between them. Pure #000000 black background and crisp #FFFFFF white cores with fine furry feathered edges only.
```

<a id="prompt-P44c948ecf08b"></a>
#### P44c948ecf08b — body_torso_giant_fluffy_mask_calico_patch_b_v2（shared_variants:body_torso__giant_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P44c948ecf08b`
- **SHA-256**：`44c948ecf08bb0f52ac88fcf7902204442d10fcdd9c1b7d19e4d9e5e5a3ad133`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 6，`body_torso_giant_fluffy_mask_calico_patch_b_v2`）

[查看相同的指令原文](#agy-source-44c948ecf08bb0f5)

<a id="prompt-Pbdcd1963e071"></a>
#### Pbdcd1963e071 — body_torso_giant_fluffy_mask_starry_rare（shared_variants:body_torso__giant_fluffy__mask_starry_rare）

- **Prompt Key**：`Pbdcd1963e071`
- **SHA-256**：`bdcd1963e0711f8a623c97ae60a708b4e9cdba0c30947241b6d27b1e0e76422a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_starry_rare`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_starry_rare`）

```text
Create a pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire canvas background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy glow, NO fur texture, and NO body outline or silhouette contour lines whatsoever. Strictly inside the safe inner chest and belly region of the reference fluffy cat torso (well inset from the neck opening and outer fur edges, roughly within the central-lower area), scatter a sparse, airy, and dreamy pattern of pure white (#FFFFFF) starry elements: 4 to 5 delicate small white four-pointed sparkle stars with very faint soft glow rays, and approximately 12 to 16 tiny circular white micro-dots of slightly varying small sizes. The distribution must be very sparse, balanced, and ethereal, never dense or messy. Do NOT draw any cat torso, fur, outline, face, head, limbs, tail, moon, text, or border.
```

<a id="prompt-P21c2647d36b6"></a>
#### P21c2647d36b6 — body_torso_giant_fluffy_mask_starry_rare_v2（shared_variants:body_torso__giant_fluffy__mask_starry_rare）

- **Prompt Key**：`P21c2647d36b6`
- **SHA-256**：`21c2647d36b660a030d8edd279becaa99fdd94e8901dc1a7f7cf4394d7ab8e6f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_starry_rare`（按名稱候選／`name-matched-record`，step 5，`body_torso_giant_fluffy_mask_starry_rare_v2`）

[查看相同的指令原文](#agy-source-21c2647d36b660a0)

<a id="prompt-P2e00d4ed9ff5"></a>
#### P2e00d4ed9ff5 — body_torso_giant_fluffy_mask_tabby_mackerel（shared_variants:body_torso__giant_fluffy__mask_tabby_mackerel）

- **Prompt Key**：`P2e00d4ed9ff5`
- **SHA-256**：`2e00d4ed9ff596fb3ccacb1caa5bec679326c5c5863c14910990b23bd5948a62`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_tabby_mackerel`）

[查看相同的指令原文](#agy-source-2e00d4ed9ff596fb)

<a id="prompt-P7879f7ae570d"></a>
#### P7879f7ae570d — body_torso_large_fluffy_fur_base（shared_variants:body_torso__large_fluffy__fur_base）

- **Prompt Key**：`P7879f7ae570d`
- **SHA-256**：`7879f7ae570d4bd0312e0b33e7c01e6870f54df2640e3c61fb0a58984be5831b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__fur_base`（按名稱候選／`name-matched-record`，step 4，`body_torso_large_fluffy_fur_base`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Ragdoll cat BODY TORSO fur base—plush, soft, extra-fluffy long-haired pear-shaped torso with gentle layered feathery fur wisps around the shoulders and hips (softly rounded closed neck top and hip base for 2D bone assembly, matching the headless/limbless modular part format of the second uploaded torso template image), matching the hand-drawn colored-pencil and dry-pastel fur texture of the first uploaded reference image. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pc347d63e29c3"></a>
#### Pc347d63e29c3 — body_torso__large_fluffy__linework（shared_variants:body_torso__large_fluffy__linework）

- **Prompt Key**：`Pc347d63e29c3`
- **SHA-256**：`c347d63e29c38ba22929084eee0344c56ddb00bd256c0497a74b705a0ceb8a34`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__linework`（按名稱候選／`name-matched-record`，step 4，`body_torso__large_fluffy__linework`）

```text
Using the first uploaded image (the grayscale fluffy Ragdoll body torso, body_torso__large_fluffy__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and soft feathery fur-tuft strokes (#3A281E) matching the second image's (Ref A, mom_exotic_cream.jpg) fine stroke weight. Keep exact position, proportions, and scale of the torso silhouette; leave the entire interior and background 100% pure solid flat white (#FFFFFF). Clean black-and-white/linework extraction: NO gray fill, NO shading, NO color fill, NO head, NO arms, NO legs, NO paws, NO tail, NO shadows.
```

<a id="prompt-Pe7c23f9e15dc"></a>
#### Pe7c23f9e15dc — body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`Pe7c23f9e15dc`
- **SHA-256**：`e7c23f9e15dcf36f64b8036d46cb0bd08447d8df5881802345fcee283d8f725a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_bicolor_tuxedo`）

```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, scale, and proportions to the large fluffy cat torso in the reference image. The entire background and all non-white areas MUST be completely uniform pure solid black (#000000) with zero gray background, zero outer torso outline, zero contour lines, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking is pure solid white (#FFFFFF) in the center, forming a large, plump, soft inverted-pear / bib-shaped white chest and big belly patch: narrower at the upper chest just below the neck hollow (slightly indented/concave at the top neck collar edge so the top neck opening remains pure black), widening gracefully into a broad, full, rounded white belly whose lower edge curves smoothly and aligns cleanly along the bottom contour of the reference torso without extending beyond it. Leave substantial, balanced pure black (#000000) areas on both left and right shoulders and side flanks to represent the dark outer coat. Every edge of the white patch features delicate, natural, fluffy long-hair feathery fur strokes tapering cleanly into the pure black background. Strictly pure #FFFFFF white interior and #000000 black background, high contrast alpha mask style. No cat head, no face, no legs, no paws, no tail, no outlines, and no text.
```

<a id="prompt-P351904b0cb96"></a>
#### P351904b0cb96 — body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`P351904b0cb96`
- **SHA-256**：`351904b0cb96be959c378e1f6c10ad83e1f8f0531d975a2c9f570e375fd26574`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 5，`body_torso_large_fluffy_mask_bicolor_tuxedo`）

```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, scale, and proportions to the large fluffy cat torso in the reference image. The entire background and outer body areas MUST be completely uniform pure solid black (#000000) with zero gray tint, zero outer silhouette outline, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking in the center is pure solid white (#FFFFFF): a smooth, plump, soft inverted-pear or bib-shaped white chest and big belly patch, narrower at the upper chest and smoothly widening downward into a broad, round lower belly with NO pinched waist and NO pointed top corners. At the top neck area just below the reference torso's neck hollow, the upper border has soft rounded shoulders and a gentle, shallow concave collar dip in the middle, leaving dark black fur around the neck rim and substantial pure black (#000000) shoulder and flank margins along both the left and right sides of the torso. The rounded bottom edge of the white belly curves smoothly to hug the bottom contour of the reference torso without going past it or touching the bottom edge of the canvas. All edges of the white patch are rendered with delicate, organic, soft feathery long-hair fur strokes tapering smoothly into pure #000000 black, matching the fine fluffy fur direction of the reference image. No cat face, no head, no ear-like peaks, no limbs, no tail, no outlines, and no text.
```

<a id="prompt-P408b67fb0dd3"></a>
#### P408b67fb0dd3 — body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`P408b67fb0dd3`
- **SHA-256**：`408b67fb0dd3b0564cca0efed0d207e96371629a6bfec8e5553d23179286d3e1`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 7，`body_torso_large_fluffy_mask_bicolor_tuxedo`）

[查看相同的指令原文](#agy-source-408b67fb0dd3b056)

<a id="prompt-P709b37291fcb"></a>
#### P709b37291fcb — body_torso_large_fluffy_mask_calico_patch_a（shared_variants:body_torso__large_fluffy__mask_calico_patch_a）

- **Prompt Key**：`P709b37291fcb`
- **SHA-256**：`709b37291fcbc45b029d786e7a87dbdd13064efa81001469a8620665b42ded61`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_calico_patch_a`）

[查看相同的指令原文](#agy-source-709b37291fcbc45b)

<a id="prompt-P082dc330d6a4"></a>
#### P082dc330d6a4 — body_torso_large_fluffy_mask_calico_patch_b（shared_variants:body_torso__large_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P082dc330d6a4`
- **SHA-256**：`082dc330d6a4d5da11b624faaf7bfe60d431d6a0d5551db0fac282592c4daf13`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 4，`body_torso_large_fluffy_mask_calico_patch_b`）

```text
A 1:1 square grayscale black-and-white alpha mask image for a large fluffy calico cat torso texture layer (patch_b), strictly matching the exact canvas framing, torso silhouette boundaries, and downward-flowing long fur direction of the first reference image (body_torso__large_fluffy__fur_base.png).

CRITICAL EXCLUSION INSTRUCTION: The second reference image (patch_a) shows existing white patches on the top-left, upper-right, and bottom-right. DO NOT draw or include any of the white patches from the second reference image. Every pixel occupied by white patches in the second reference image MUST remain pure black #000000 in this output.

STRICT VISUAL REQUIREMENTS:
- Background: 100% uniform pure solid black (#000000) across the entire canvas. NO gray background, NO torso outline or silhouette border, NO neck rim shading, NO gradients, NO shadows.
- Foreground patches: ONLY 3 separate, independent pure white (#FFFFFF) cloud-like fur patches with soft, fine, feathered long-fur edges flowing downward in the exact fur direction of the torso in the first reference image.
- Patch placement (all strictly inside the torso silhouette of the first reference image, and completely avoiding the 3 patch areas of the second reference image):
  1. Lower-left belly: one medium-sized irregular fluffy patch positioned in the lower-left abdomen area (roughly 17% to 43% from the left, 55% to 82% from the top), staying well inside the left/bottom torso boundary and below the upper-left patch of the second reference image.
  2. Upper-center to slightly upper-right chest: one medium-small irregular fluffy patch positioned on the upper chest just below the neck rim (roughly 45% to 58% from the left, 21% to 35% from the top), placed cleanly in the gap between the upper-left and upper-right patches of the second reference image.
  3. Center slightly to the right: one smaller accent fluffy patch positioned near the center-right (roughly 48% to 58% from the left, 42% to 52% from the top), sitting cleanly in the empty central pocket without touching the chest patch or any patch from the second reference image.
- Total white area of the 3 patches should cover roughly 18% to 28% of the torso silhouette area, creating natural complementary calico spacing when combined with patch_a.
- NO cat head, face, ears, legs, paws, tail, outlines, or text. Pure black #000000 and pure white #FFFFFF alpha mask with soft feathered fur-strand edges only.
```

<a id="prompt-P062b0f96a997"></a>
#### P062b0f96a997 — body_torso_large_fluffy_mask_calico_patch_b_v2（shared_variants:body_torso__large_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P062b0f96a997`
- **SHA-256**：`062b0f96a997645bd6c90270255defd5ea07008f46497a203bca530f9b585c90`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 6，`body_torso_large_fluffy_mask_calico_patch_b_v2`）

[查看相同的指令原文](#agy-source-062b0f96a997645b)

<a id="prompt-Pf58c651bf6b1"></a>
#### Pf58c651bf6b1 — body_torso_large_fluffy_mask_starry_rare（shared_variants:body_torso__large_fluffy__mask_starry_rare）

- **Prompt Key**：`Pf58c651bf6b1`
- **SHA-256**：`f58c651bf6b1c63d796a2e4c3e2d471af4b18af1d8486feb494e4c9b224bae39`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_starry_rare`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_starry_rare`）

[查看相同的指令原文](#agy-source-f58c651bf6b1c63d)

<a id="prompt-P38ae372f34e1"></a>
#### P38ae372f34e1 — body_torso_large_fluffy_mask_tabby_mackerel（shared_variants:body_torso__large_fluffy__mask_tabby_mackerel）

- **Prompt Key**：`P38ae372f34e1`
- **SHA-256**：`38ae372f34e1a4c59d20bf4773806435041093b2bdce0ad6e0ce967848fcc3b7`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_tabby_mackerel`）

[查看相同的指令原文](#agy-source-38ae372f34e1a4c5)

<a id="prompt-P2f9ec560c8b7"></a>
#### P2f9ec560c8b7 — body_torso__normal__fur_base（shared_variants:body_torso__normal__fur_base）

- **Prompt Key**：`P2f9ec560c8b7`
- **SHA-256**：`2f9ec560c8b7b8f26cbbb9f22a48015806577fe18d42c01b10fb3308ce277f49`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__fur_base`（按名稱候選／`name-matched-record`，step 1，`body_torso__normal__fur_base`）

```text
Using the uploaded limbless headless grayscale cat torso template (body_torso__chubby__fur_base.png) as the modular-part structural guide, generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi domestic shorthair cat BODY TORSO fur base—a balanced slim-cute pear-shaped torso, slightly leaner and sleeker than the chubby torso template, with softly rounded closed neck top and rounded hip bottom edges for 2D bone assembly, matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and the template.

STRICT ANATOMY EXCLUSIONS (CRITICAL):
- JUST LIKE the template, COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail—ONLY the isolated torso body silhouette!
- STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pb45bd8409a99"></a>
#### Pb45bd8409a99 — body_torso_normal_linework（shared_variants:body_torso__normal__linework）

- **Prompt Key**：`Pb45bd8409a99`
- **SHA-256**：`b45bd8409a999486aab671b8d37d887fa432ec2747738331fd4294a1ea22d6af`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__linework`（按名稱候選／`name-matched-record`，step 5，`body_torso_normal_linework`）

```text
Using the uploaded grayscale cat body torso (body_torso__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and subtle chest fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO thick dark bands, NO head, NO arms, NO legs, NO tail, NO shadows.
```

<a id="prompt-P87f3d78eb639"></a>
#### P87f3d78eb639 — body_torso__normal__mask_bicolor_tuxedo（shared_variants:body_torso__normal__mask_bicolor_tuxedo）

- **Prompt Key**：`P87f3d78eb639`
- **SHA-256**：`87f3d78eb639cf4512a77d7474aebd0512252edbb06cc1dc6f8ec981a3ffc06d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 grayscale black-and-white alpha mask for a bicolor tuxedo cat's white chest bib and belly patch, strictly aligned to the position, scale, neck-opening curve, and slimmer pear-shaped sitting torso proportions of the first reference image (body_torso__normal__fur_base.png), and rendered in the exact mask style and feathery fur-strand brushstroke aesthetic of the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg). Composition and placement: completely solid pure black (#000000) background; the pure white (#FFFFFF) organic furry bib starts right below the front curve of the neck opening from the first reference (leaving the neck opening itself pure black) and flows naturally downward across the center chest fluff and mid-belly, matching the slimmer normal torso alignment while leaving pure black margins along the outer shoulders, sides, back edges, and lower base of the torso so the bib sits neatly inside the normal torso silhouette. Edge and texture style: hand-drawn pastel and colored-pencil feathery fur-strand edges radiating organically outward with soft wispy fur transitions into pure black, matching the second reference image's delicate pencil-like fur strokes and bright white center. Strictly grayscale/monochrome black and white only—no color, no outlines, no hard geometric shapes, no inverted gray background, no head, no ears, no legs, no paws, no tail, and no cropping at the canvas edges.
```

<a id="prompt-P274ff1ad4b6f"></a>
#### P274ff1ad4b6f — body_torso__normal__mask_bicolor_tuxedo_v2（shared_variants:body_torso__normal__mask_bicolor_tuxedo）

- **Prompt Key**：`P274ff1ad4b6f`
- **SHA-256**：`274ff1ad4b6fa93c9306a5d07407d23bab03c8e4eec743d1342901632e8e012a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 6，`body_torso__normal__mask_bicolor_tuxedo_v2`）

[查看相同的指令原文](#agy-source-274ff1ad4b6fa93c)

<a id="prompt-Pef3cab68c5ea"></a>
#### Pef3cab68c5ea — body_torso__normal__mask_calico_patch_a（shared_variants:body_torso__normal__mask_calico_patch_a）

- **Prompt Key**：`Pef3cab68c5ea`
- **SHA-256**：`ef3cab68c5ea8ce42e1e1314bc4fba5a3b046bb30cbc994f4d9b23036ee830c7`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_calico_patch_a`）

[查看相同的指令原文](#agy-source-ef3cab68c5ea8ce4)

<a id="prompt-Pfa7cc6c6ce75"></a>
#### Pfa7cc6c6ce75 — body_torso_normal_mask_calico_patch_b（shared_variants:body_torso__normal__mask_calico_patch_b）

- **Prompt Key**：`Pfa7cc6c6ce75`
- **SHA-256**：`fa7cc6c6ce751e4e746cb7e260f5a8dc4207fa60683980a96099c205bcfa7eb5`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 5，`body_torso_normal_mask_calico_patch_b`）

[查看相同的指令原文](#agy-source-fa7cc6c6ce751e4e)

<a id="prompt-P58b4e485939f"></a>
#### P58b4e485939f — body_torso__normal__mask_starry_rare（shared_variants:body_torso__normal__mask_starry_rare）

- **Prompt Key**：`P58b4e485939f`
- **SHA-256**：`58b4e485939fbef15c5a325e84064dcf4f63c4bb25f6a73410be596a4604bbb6`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_starry_rare`）

```text
Create a 1:1 square grayscale black-and-white alpha mask image for a normal-build sitting cat torso ('Starry Rare' fur overlay mask). Use the exact visual style, pure black background, soft glowing stardust dots, and 4-pointed stars from the second reference image (body_torso__chubby__mask_starry_rare.jpg), while strictly aligning the placement, proportions, and invisible outer boundary to fit neatly inside the normal cat torso silhouette shown in the first reference image (body_torso__normal__fur_base.png). Background must be 100% pure solid pitch black (#000000) everywhere, with NO gray silhouette fill, NO outline strokes, NO borders, and NO color whatsoever—strictly pure monochrome white (#FFFFFF) softly fading to light gray and pure black (#000000). Within the exact torso area of the first reference (concentrated mainly on the shoulders, upper chest, and upper-to-middle torso, gracefully scattered on both left and right sides while leaving the top neck opening area empty and staying well inside the torso edges), paint delicate, airy scattered tiny circular stardust freckles of varying sizes alongside 5 mini storybook 4-pointed sparkle stars of varying sizes, each with a crisp bright white center and gentle soft glow halo, matching the exact brush feel of the second reference. Keep the spacing organic, crisp, and breathable—do not overcrowd or blur into a solid white mist. Strictly no cat head, ears, limbs, paws, tail, or fur outlines, and no edge clipping.
```

<a id="prompt-Pb629af5d0ee2"></a>
#### Pb629af5d0ee2 — body_torso__normal__mask_starry_rare_v2（shared_variants:body_torso__normal__mask_starry_rare）

- **Prompt Key**：`Pb629af5d0ee2`
- **SHA-256**：`b629af5d0ee26ea2d9f19805ebbc0fdd5d1299f1790457f679662d8d79710261`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_starry_rare`（按名稱候選／`name-matched-record`，step 6，`body_torso__normal__mask_starry_rare_v2`）

[查看相同的指令原文](#agy-source-b629af5d0ee26ea2)

<a id="prompt-Pdefb9c35b8f1"></a>
#### Pdefb9c35b8f1 — body_torso__normal__mask_tabby_mackerel（shared_variants:body_torso__normal__mask_tabby_mackerel）

- **Prompt Key**：`Pdefb9c35b8f1`
- **SHA-256**：`defb9c35b8f1783f1ac4775c8b8f9103eeb3d183eebc147a298d1fc452855ed0`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_tabby_mackerel`）

```text
A 1024x1024 square grayscale alpha mask illustration on a 100% solid pure black (#000000) background, strictly aligned to the exact silhouette, position, proportions, and scale of the normal-build sitting cat torso in the first reference image (body_torso__normal__fur_base.png), and rendered in the exact hand-drawn pastel and colored-pencil fur-stroke mask style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). Paint ONLY pure white (#FFFFFF) mackerel tabby stripes onto the cat torso's shoulders, upper sides, flanks, and lower sides, curving gently inward and tapering into fine, feathered, hand-drawn pastel fur wisps that fade naturally toward the center chest and belly. Leave the central chest, central belly, and the entire background outside the torso silhouette 100% pure black (#000000), with at most ultra-subtle faint fur wisps along the upper chest ruff edge as seen in the second reference. No solid outline or border line around the silhouette—the outer edges of the stripes must stop cleanly along the torso's fur boundary with soft feathered hair texture. Strictly no hard vector edges, no color, no inverted gray background, no head, no ears, no limbs, no paws, no tail, no eyes, and no cropping at the frame edges.
```

<a id="prompt-P27cf2ba370bc"></a>
#### P27cf2ba370bc — body_torso__normal__mask_tabby_mackerel_v2（shared_variants:body_torso__normal__mask_tabby_mackerel）

- **Prompt Key**：`P27cf2ba370bc`
- **SHA-256**：`27cf2ba370bc56899e780808e9131e48b7c8adc6bc26859706b9ae553a03829f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 6，`body_torso__normal__mask_tabby_mackerel_v2`）

[查看相同的指令原文](#agy-source-27cf2ba370bc5689)

<a id="prompt-P58dfe65d4b89"></a>
#### P58dfe65d4b89 — body_torso_short_legs_fur_base（shared_variants:body_torso__short_legs__fur_base）

- **Prompt Key**：`P58dfe65d4b89`
- **SHA-256**：`58dfe65d4b89806d8d2b822ef055c0f51889a43229bb741b6012b418aa27738c`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__fur_base`（按名稱候選／`name-matched-record`，step 1，`body_torso_short_legs_fur_base`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Munchkin cat BODY TORSO fur base—adorable slightly lower-slung, plump compact oval torso shaped for cute short-legged proportions (softly rounded closed neck top and low rounded hip base for 2D bone assembly), matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and the uploaded torso template. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pa62ff9ffebe1"></a>
#### Pa62ff9ffebe1 — body_torso_short_legs_linework（shared_variants:body_torso__short_legs__linework）

- **Prompt Key**：`Pa62ff9ffebe1`
- **SHA-256**：`a62ff9ffebe10535e31baa0301e14ab5d31c6e86d924ffedfe29c89804b11e14`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__linework`（按名稱候選／`name-matched-record`，step 3，`body_torso_short_legs_linework`）

```text
Using the uploaded grayscale Munchkin cat body torso (body_torso__short_legs__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and subtle soft belly/chest fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO thick dark bands, NO head, NO arms, NO legs, NO tail, NO shadows.
```

<a id="prompt-Pafea7eeedee2"></a>
#### Pafea7eeedee2 — body_torso__short_legs__mask_bicolor_tuxedo（shared_variants:body_torso__short_legs__mask_bicolor_tuxedo）

- **Prompt Key**：`Pafea7eeedee2`
- **SHA-256**：`afea7eeedee2ba5b7b9f1fe11afdd6422dd88155be2c9dec1348c8109cabc786`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`body_torso__short_legs__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 grayscale alpha mask image for a short-legged sitting cat torso bicolor tuxedo white chest bib and belly patch. Strictly align the exact position, scale, neck opening curve, chest fluff contour, and wide low-center-of-gravity pear-shaped torso proportions to the first reference image (body_torso__short_legs__fur_base.png). Adopt the exact pure black-and-white alpha mask aesthetic and hand-drawn pastel and colored-pencil fur-strand feathered brushwork from the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg). The background must be 100% solid pure black (#000000) everywhere outside the white patch, including the neck socket opening at the top, the outer shoulders and sides, and the bottom outer rim of the torso. The white tuxedo bib mask (#FFFFFF) starts right along the curved lower front edge of the neck opening from the first reference image, covers the central upper chest fluff in a natural downward-sweeping bib, and widens smoothly over the center of the low rounded belly, matching the broader, shorter-torso proportions of the first reference image while leaving a clear black border along both outer sides/shoulders and the bottom base so it sits inside the torso silhouette without touching or clipping the canvas edges. Every edge of the white mask must be feathered with organic, hand-drawn directional fur strands and soft pastel pencil grain transitioning smoothly into pure #000000 black, with a solid pure white core. Strictly monochrome black and white only; no gray background, no outline strokes, no geometric triangles or ovals, and strictly no head, ears, legs, paws, or tail.
```

<a id="prompt-Pfd1fc52d36c3"></a>
#### Pfd1fc52d36c3 — body_torso__short_legs__mask_bicolor_tuxedo_v2（shared_variants:body_torso__short_legs__mask_bicolor_tuxedo）

- **Prompt Key**：`Pfd1fc52d36c3`
- **SHA-256**：`fd1fc52d36c3c9333c3ac0c283e7dc11e88b2d4d0987bcf0e20cc6f48674984f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 6，`body_torso__short_legs__mask_bicolor_tuxedo_v2`）

[查看相同的指令原文](#agy-source-fd1fc52d36c3c933)

<a id="prompt-P07824eda4b1c"></a>
#### P07824eda4b1c — body_torso__short_legs__mask_calico_patch_a（shared_variants:body_torso__short_legs__mask_calico_patch_a）

- **Prompt Key**：`P07824eda4b1c`
- **SHA-256**：`07824eda4b1ccaa4d9d10d769946d381224cd1ef855b1268340230fd959d791b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`body_torso__short_legs__mask_calico_patch_a`）

```text
A 1024x1024 square black-and-white alpha mask image for calico fur patch A on the low-slung chubby short-legged sitting cat torso from the first reference image, strictly matching the alpha mask style, brushwork, and pure black-and-white contrast of the second reference image. The entire background is 100% solid pure pitch-black (#000000) with zero grey shading, zero white background, and zero body outline or contour lines. Strictly aligned within the exact silhouette bounds, position, and wide low-center-of-gravity pear-shaped proportions of the cat torso in the first reference image (without drawing the torso itself or its neck opening), paint 3 asymmetric, organic cloud-shaped pure white (#FFFFFF) calico patches covering about 30% to 35% of the torso area: (1) an organic patch on the upper-left shoulder and left chest side inside the left torso contour below the neck, (2) a small slender fur-tuft patch on the upper-right shoulder inside the right torso contour, and (3) a curved organic patch sweeping along the wide lower-right hip and belly side inside the lower-right torso contour. Every patch has hand-drawn pastel and colored-pencil feathered fur-strand edges and delicate directional fur texture flowing naturally downward and outward along the body's fur direction, just like the second reference image. Strictly no hard geometric edges, no color, no grey background, no contour outline, no head, ears, legs, paws, or tail, and no clipping against the canvas edges.
```

<a id="prompt-P2b765fb58e5f"></a>
#### P2b765fb58e5f — body_torso__short_legs__mask_calico_patch_a_v2（shared_variants:body_torso__short_legs__mask_calico_patch_a）

- **Prompt Key**：`P2b765fb58e5f`
- **SHA-256**：`2b765fb58e5f49b6bc58f0154fa3869eb03dc4f8d7dc6cf8bd7b532c2634f063`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 6，`body_torso__short_legs__mask_calico_patch_a_v2`）

```text
Create a NEW, original 1024x1024 black-and-white alpha mask image for calico patch A tailored specifically to the sitting short-legged cat torso silhouette in Image 1. Use Image 2 ONLY as a brushwork and material style reference (pure #000000 black background, pure #FFFFFF white patches with soft hand-drawn pastel and colored-pencil feathered fur-strand edges)—DO NOT copy or duplicate the patch shapes or layout from Image 2. Instead, lock strictly to the narrow-shouldered, wide-bottomed pear-shaped silhouette and exact position of Image 1 (do not draw Image 1's grey fur, neck opening, or any outline). Inside Image 1's torso bounds, paint 3 new asymmetric organic cloud-shaped pure white (#FFFFFF) patches covering 30%–35% of the torso area: (1) an organic, softly rounded cloud patch on the upper-left shoulder and upper-left chest (strictly inside the narrower upper-left slope below the neck rim, between about 22% and 50% from the top), (2) a small, soft organic fur spot on the right upper-mid flank (strictly inside the right slope between about 28% and 42% from the top), and (3) a wide, plump curved organic patch hugging the broad low-slung lower-right hip and belly curve (between about 50% and 89% from the top, reaching near the wide right belly contour while staying strictly inside Image 1's outer boundary). Leave the center chest, lower-left belly, and upper neck area pure solid black (#000000) for complementary patch B. All edges must have delicate, wispy downward-and-outward fur strands and subtle internal pencil fur-line texture. Pure #000000 black background, pure #FFFFFF white patches, zero grey background, zero outlines, zero head/ears/limbs/tail, no edge clipping.
```

<a id="prompt-Pda45dc62e008"></a>
#### Pda45dc62e008 — body_torso__short_legs__mask_calico_patch_a_v3（shared_variants:body_torso__short_legs__mask_calico_patch_a）

- **Prompt Key**：`Pda45dc62e008`
- **SHA-256**：`da45dc62e0085626fef174c5386bac36148c5a6df857bbcbf0b7d9b866e47f4e`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 8，`body_torso__short_legs__mask_calico_patch_a_v3`）

[查看相同的指令原文](#agy-source-da45dc62e0085626)

<a id="prompt-P36733e729558"></a>
#### P36733e729558 — body_torso_short_legs_mask_calico_patch_b_v2（shared_variants:body_torso__short_legs__mask_calico_patch_b）

- **Prompt Key**：`P36733e729558`
- **SHA-256**：`36733e729558e8bf5dd27be0c4f41ebd172a5fc13fc52b08c2dc9f8ece4032e4`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 7，`body_torso_short_legs_mask_calico_patch_b_v2`）

[查看相同的指令原文](#agy-source-36733e729558e8bf)

<a id="prompt-Pc88a42042762"></a>
#### Pc88a42042762 — body_torso__short_legs__mask_starry_rare（shared_variants:body_torso__short_legs__mask_starry_rare）

- **Prompt Key**：`Pc88a42042762`
- **SHA-256**：`c88a42042762d7ed3cc461bb5d2495243c6774676db10cf2b223557f7b91f44a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_starry_rare`（按名稱候選／`name-matched-record`，step 3，`body_torso__short_legs__mask_starry_rare`）

```text
Create a pure black-and-white grayscale alpha mask image matching the exact canvas framing and torso placement of the provided reference image. Completely remove the gray fur body, neck opening, and background from the reference image, replacing the entire canvas with a 100% solid pure black (#000000) background with zero gray fog, zero outlines, zero silhouette borders, and zero color. Using the reference torso's exact shape and position strictly as an invisible placement boundary, paint ONLY delicate starry markings strictly inside the interior of the seated cat torso—concentrated mainly on the upper-middle chest, shoulders, and upper torso area, balanced naturally across the left and right sides with a generous safe inner margin away from the outer body edge and neck rim. The markings consist solely of: (1) fine, soft powdery grayscale/white tiny circular stardust freckle dots in varying subtle brightnesses and tiny sizes, and (2) 5 varied-size miniature storybook four-pointed twinkle stars in pure white (#FFFFFF) with a very soft, clean localized glow that fades smoothly into the pure #000000 black background. Keep the distribution airy, delicate, and uncrowded, with no large white haze or smeared fog. Strictly monochrome grayscale only (pure black #000000 and pure white #FFFFFF/soft grays). Strictly no cat head, no ears, no legs, no paws, no tail, no fur texture, no torso outline, and no clipped elements.
```

<a id="prompt-P7f631dd93434"></a>
#### P7f631dd93434 — body_torso__short_legs__mask_starry_rare_v2（shared_variants:body_torso__short_legs__mask_starry_rare）

- **Prompt Key**：`P7f631dd93434`
- **SHA-256**：`7f631dd9343479376ea44fccb34bf746e8a519ddd9862861b44bb16fab9c1043`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_starry_rare`（按名稱候選／`name-matched-record`，step 5，`body_torso__short_legs__mask_starry_rare_v2`）

[查看相同的指令原文](#agy-source-7f631dd934347937)

<a id="prompt-P303a28823007"></a>
#### P303a28823007 — body_torso__short_legs__mask_tabby_mackerel（shared_variants:body_torso__short_legs__mask_tabby_mackerel）

- **Prompt Key**：`P303a28823007`
- **SHA-256**：`303a28823007532b226ed3f113b49d322d603850fffa7a7adfc8f4295dbe6270`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`body_torso__short_legs__mask_tabby_mackerel`）

```text
Create a 1024x1024 pure black-and-white grayscale alpha mask image for a seated short-legged cat torso (body_torso__short_legs / mask_tabby_mackerel). Strictly lock the exact torso silhouette, proportions, scale, and centered position to the first reference image (body_torso__short_legs__fur_base.png), which has a low-center-of-gravity, pear-shaped, wide-bottomed seated cat torso contour without head or limbs. Match the exact brushwork, feathered fur-strand texture, and alpha mask rendering style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). The background must be 100% pure solid black (#000000). Paint pure white (#FFFFFF) mackerel tabby stripes strictly confined within the exact silhouette of the first reference image, concentrated along the upper shoulders, left and right flanks, and lower sides. The stripes are gently curved, roughly parallel, hand-drawn with soft pastel and colored-pencil fur-hair strokes that taper and feather softly inward toward the chest and belly, leaving the center chest and belly mostly black. No outline or contour line around the silhouette, no hard vector edges, no color, no gray background inversion. Strictly no head, no ears, no limbs, no paws, no tail, no face, and no cropping at the canvas edges.
```

<a id="prompt-P779b9c22e344"></a>
#### P779b9c22e344 — body_torso__short_legs__mask_tabby_mackerel_v2（shared_variants:body_torso__short_legs__mask_tabby_mackerel）

- **Prompt Key**：`P779b9c22e344`
- **SHA-256**：`779b9c22e3440a3490f69d757718bf116b6a870535d9feefe04c6fbedc55da7e`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 6，`body_torso__short_legs__mask_tabby_mackerel_v2`）

```text
Convert the reference image (body_torso__short_legs__fur_base.png) into a 1024x1024 pure black-and-white grayscale alpha mask showing ONLY mackerel tabby stripes (mask_tabby_mackerel) on this exact seated short-legged cat torso. Strictly preserve the exact pixel-aligned silhouette, scale, center position, top neck rim, sloping shoulders, and wide low-center-of-gravity pear-shaped lower torso contour of the reference image—do not resize, shift, or alter the body shape. Replace the entire white background and the interior gray fur base with 100% pure solid black (#000000). Paint pure white (#FFFFFF) mackerel tabby stripes strictly inside the torso silhouette along the upper shoulders, left and right sides, and wide lower flanks/hips, following the fur direction of the reference image. Each tabby stripe is gently curved, roughly parallel, hand-drawn with dry-brush colored-pencil and soft pastel fur-strand texture, with feathered hair-like edges that taper and fade naturally into fine white hair wisps toward the center chest and belly. Leave the top neck opening, central chest, and central belly black (#000000), with at most very faint delicate hair wisps near the chest ruff edge. Strictly no outline or border line around the body, no gray background, no hard vector edges, no color, no head, no ears, no legs, no tail, and no edge cropping.
```

<a id="prompt-P73f438034ee4"></a>
#### P73f438034ee4 — body_torso__short_legs__mask_tabby_mackerel_v3（shared_variants:body_torso__short_legs__mask_tabby_mackerel）

- **Prompt Key**：`P73f438034ee4`
- **SHA-256**：`73f438034ee42a5a0e1b547b11b6982421b4f8e232f62eb8b8df29ed314138ef`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 8，`body_torso__short_legs__mask_tabby_mackerel_v3`）

[查看相同的指令原文](#agy-source-73f438034ee42a5a)

<a id="prompt-P4c8e16768a2a"></a>
#### P4c8e16768a2a — ear_pair__folded_tip__fur_base（shared_variants:ear_L__folded_tip__fur_base, shared_variants:ear_R__folded_tip__fur_base）

- **Prompt Key**：`P4c8e16768a2a`
- **SHA-256**：`4c8e16768a2aef640788706c9cfac6e4fb46e49e233c5ab4613c71e569b5f754`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__folded_tip__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__fur_base`）；`shared_variants:ear_R__folded_tip__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of cute Scottish Fold cat ears—small soft triangular ears folded gently forward and downward at the tips so they hug the head silhouette with a cozy rounded cap-like crease, left ear on left half, right ear on right half, separated by >=200px empty white space, matching the soft colored-pencil/dry-pastel fur texture of Ref A and Ref B. Include ONLY fluffy folded ear shapes with softly rounded closed base edges for 2D bone rotation. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO pink, NO dark outer outline, NO head. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pd93fb1fef547"></a>
#### Pd93fb1fef547 — ear_pair__folded_tip__linework（shared_variants:ear_L__folded_tip__linework, shared_variants:ear_R__folded_tip__linework）

- **Prompt Key**：`Pd93fb1fef547`
- **SHA-256**：`d93fb1fef5474696621eca982b4819a884da1c76ee7019f50c86dee1f06cafa3`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__folded_tip__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__linework`）；`shared_variants:ear_R__folded_tip__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__linework`）

```text
Using the uploaded grayscale folded ear pair (ear_pair__folded_tip__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY: warm dark-brown hand-drawn colored-pencil outer contour and gentle forward-fold crease line (#3A281E) matching Ref A (mom_exotic_cream.jpg), with just a tiny subtle hint of soft pastel muted-pink (#E8A6A0) tucked beneath the lower folded edge if visible. Keep exact position, scale, and spacing; leave all fur areas and background 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

<a id="prompt-P228516e08ccd"></a>
#### P228516e08ccd — ear_pair__pointed_medium__fur_base（shared_variants:ear_L__pointed_medium__fur_base, shared_variants:ear_R__pointed_medium__fur_base）

- **Prompt Key**：`P228516e08ccd`
- **SHA-256**：`228516e08ccde361b49c1bbf54debb6b530f586929f5fa26fe60d1f403cb4c62`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__pointed_medium__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__fur_base`）；`shared_variants:ear_R__pointed_medium__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of medium-sized gently pointed triangular cat ears (classic domestic shorthair / tabby ear shape, slightly taller and more pointed than Ref B's small round ears, with softly rounded tips), left ear on left half, right ear on right half, separated by >=200px empty white space, matching the soft colored-pencil/dry-pastel fur texture of Ref A and Ref B. Include ONLY fluffy ear shapes with softly rounded closed base edges for 2D bone rotation. Leave inner ear neutral light gray fur (NO pink yet). STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO head. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-P1d2d63e6f81d"></a>
#### P1d2d63e6f81d — ear_pair__pointed_medium__linework（shared_variants:ear_L__pointed_medium__linework, shared_variants:ear_R__pointed_medium__linework）

- **Prompt Key**：`P1d2d63e6f81d`
- **SHA-256**：`1d2d63e6f81d81ca33c8e1244b0b2b809d37b43e9afbcc5d4c8437834c0546ee`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__pointed_medium__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__linework`）；`shared_variants:ear_R__pointed_medium__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__linework`）

```text
Using the uploaded grayscale ear pair (ear_pair__pointed_medium__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY: warm dark-brown hand-drawn colored-pencil outer ear contour (#3A281E) matching Ref A (mom_exotic_cream.jpg), plus soft pastel muted-pink inner ear hollow (#E8A6A0) with delicate hand-drawn ear fluff strokes along the lower inner edge. Keep exact position, scale, and spacing without shifting; leave all outer fur areas and background 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

<a id="prompt-P2a9a69ee7517"></a>
#### P2a9a69ee7517 — ear_pair__tufted_large__fur_base（shared_variants:ear_L__tufted_large__fur_base, shared_variants:ear_R__tufted_large__fur_base）

- **Prompt Key**：`P2a9a69ee7517`
- **SHA-256**：`2a9a69ee75174122474d21f08d956481e9954e4dec2708f21f6c263d40dd35c2`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__tufted_large__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__fur_base`）；`shared_variants:ear_R__tufted_large__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of large tall Maine Coon cat ears with distinct fluffy lynx-like fur tufts at the ear tips and lush fluffy inner-edge ear furnishings, left ear on left half, right ear on right half, separated by >=200px empty white space, matching the soft colored-pencil/dry-pastel fur texture of Ref A and Ref B. Include ONLY fluffy ear shapes with softly rounded closed base edges for 2D bone rotation. Leave inner ear neutral light gray fur (NO pink yet). STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO head. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pa15ea95c6dce"></a>
#### Pa15ea95c6dce — ear_pair__tufted_large__linework（shared_variants:ear_L__tufted_large__linework, shared_variants:ear_R__tufted_large__linework）

- **Prompt Key**：`Pa15ea95c6dce`
- **SHA-256**：`a15ea95c6dce9d48dc950d3a2cf70d5cd10ce4c6035b70406a53aa03c45c19ba`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__tufted_large__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__linework`）；`shared_variants:ear_R__tufted_large__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__linework`）

```text
Using the uploaded grayscale ear pair (ear_pair__tufted_large__fur_base.png, second image) as an EXACT pixel-locked silhouette guide, draw ONLY: warm dark-brown hand-drawn colored-pencil outer ear contour (#3A281E) including delicate fluffy lynx tip tufts matching Ref A (first image, mom_exotic_cream.jpg), plus soft pastel muted-pink inner ear hollow (#E8A6A0) with fluffy hand-drawn ear furnishing strokes along the lower inner edge. Keep exact position, scale, and spacing; leave all outer fur areas and background 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

<a id="prompt-P1cbfc665a63e"></a>
#### P1cbfc665a63e — ear_pair__tufted_large__linework（shared_variants:ear_L__tufted_large__linework, shared_variants:ear_R__tufted_large__linework）

- **Prompt Key**：`P1cbfc665a63e`
- **SHA-256**：`1cbfc665a63e43bbacff2edd052d2557637e6b2fd7dfb7b79e5935a37e7cb7ae`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__tufted_large__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__linework`）；`shared_variants:ear_R__tufted_large__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__linework`）

```text
Using the second uploaded image (the grayscale ear pair ear_pair__tufted_large__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a VERY THIN, DELICATE warm dark-brown hand-drawn colored-pencil linework overlay (#3A281E) matching the first uploaded reference image (Ref A, mom_exotic_cream.jpg)'s fine pencil stroke weight.

CRITICAL CORRECTIONS (STRICT):
1. Trace ONLY thin, crisp, delicate outer ear contour lines and fine feathery lynx tip-tuft lines (#3A281E). DO NOT fill, shade, or thicken the ear tips or outer fur border with solid dark brown—the ear tips and outer fur rim MUST remain hollow pure white (#FFFFFF) inside the thin outline so light-colored coats show through cleanly.
2. Inside the central ear hollow ONLY, add soft pastel muted-pink (#E8A6A0) with delicate thin inner ear furnishing strokes along the lower inner edge.
3. Keep exact position, scale, and spacing of the grayscale ear pair (3-2-A) without shifting. Leave ALL outer fur areas, ear-tip interiors, and background 100% pure solid flat white (#FFFFFF). NO thick dark bands, NO brown fill on outer fur, NO shadows, NO checkerboard.
```

<a id="prompt-P28dd990530f4"></a>
#### P28dd990530f4 — eye_socket__almond__linework（shared_variants:eye_socket_L__almond__linework, shared_variants:eye_socket_R__almond__linework）

- **Prompt Key**：`P28dd990530f4`
- **SHA-256**：`28dd990530f4d8acaa042a2d8d8faacf932e7744f1f809d64a261f4f4230ebc2`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:eye_socket_L__almond__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__almond__linework`）；`shared_variants:eye_socket_R__almond__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__almond__linework`）

```text
Generate a 1024x1024 square 2D game modular facial asset: ONE symmetrical pair of elegant, cute slightly upturned almond-shaped cat eye sockets (matching the second reference image's exact horizontal spacing between left and right eyes, slightly sleeker almond contour than the second reference image's round eyes) with the first reference image's warm dark-brown colored-pencil eye outline (#3A281E, slightly thicker along upper lash line) and clean soft off-white sclera fill (#FBF9F5) inside each eye. COMPLETELY REMOVE iris, pupil, eyelids, eyebrows, fur, head, nose, and shadows. Background: 100% uniform pure chroma-key neon green (#00FF00) so off-white sclera extracts cleanly. NO green tint on the eyes, NO shadows, NO checkerboard.
```

<a id="prompt-P186532a7ff5a"></a>
#### P186532a7ff5a — eye_socket__droopy_cute__linework（shared_variants:eye_socket_L__droopy_cute__linework, shared_variants:eye_socket_R__droopy_cute__linework）

- **Prompt Key**：`P186532a7ff5a`
- **SHA-256**：`186532a7ff5a43aee390a3f65db62348402a013a535408642d0adc66cd05153c`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:eye_socket_L__droopy_cute__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__droopy_cute__linework`）；`shared_variants:eye_socket_R__droopy_cute__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__droopy_cute__linework`）

```text
[Ref A is the first reference image, Ref B is the second reference image.] Generate a 1024x1024 square 2D game modular facial asset: ONE symmetrical pair of adorable, gently droopy innocent round-oval cat eye sockets (outer corners tilted slightly downward for a sweet pleading storybook look, matching Ref B's exact horizontal spacing) with Ref A's warm dark-brown colored-pencil eye outline (#3A281E, slightly thicker along upper lash line) and clean soft off-white sclera fill (#FBF9F5) inside each eye. COMPLETELY REMOVE iris, pupil, eyelids, eyebrows, fur, head, nose, and shadows. Background: 100% uniform pure chroma-key neon green (#00FF00) so off-white sclera extracts cleanly. NO green tint on the eyes, NO shadows, NO checkerboard.
```

<a id="prompt-Pd4a1a644941e"></a>
#### Pd4a1a644941e — eye_socket__droopy_cute__linework（shared_variants:eye_socket_L__droopy_cute__linework, shared_variants:eye_socket_R__droopy_cute__linework）

- **Prompt Key**：`Pd4a1a644941e`
- **SHA-256**：`d4a1a644941e48e63cb986a6960859c85d2ec2e6962b7e27ee9769a1fccafc08`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:eye_socket_L__droopy_cute__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__droopy_cute__linework`）；`shared_variants:eye_socket_R__droopy_cute__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__droopy_cute__linework`）

```text
Generate a 1024x1024 square 2D game modular facial asset: ONE symmetrical pair of adorable, gently droopy innocent round-oval cat eye sockets (matching the exact horizontal spacing between left and right eyes in the second reference image, ANCHOR_01_master_grayscale_cat.png), outlined in the warm dark-brown hand-drawn colored-pencil line style from the first reference image, mom_exotic_cream.jpg (#3A281E, slightly thicker along the smooth curved upper lash line) with clean soft off-white sclera fill (#FBF9F5) inside each eye.

CRITICAL SHAPE CORRECTION (STRICT):
- The outer corners of BOTH eyes must curve smoothly and gently DOWNWARD in a soft rounded tear-drop / puppy-eye droop—STRICTLY NO winged eyeliner flick, NO upturned cat-eye tail, NO sharp pointed wing sticking out at the outer corners! Keep the outer eye contours completely smooth, soft, and gently rounded downward.
- COMPLETELY REMOVE iris, pupil, eyelids, eyebrows, fur, head, nose, and shadows. Only the two empty eye socket outlines filled with clean off-white sclera.
- Background: 100% uniform pure chroma-key neon green (#00FF00) so off-white sclera extracts cleanly. NO green tint on the eyes, NO shadows, NO checkerboard.
```

<a id="prompt-P09a94c49f625"></a>
#### P09a94c49f625 — head__chubby_round__fur_base（shared_variants:head__chubby_round__fur_base）

- **Prompt Key**：`P09a94c49f625`
- **SHA-256**：`09a94c49f62527c105acf42fda1fc01be1ddd3eb388515a18389d0b0557ad1da`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__fur_base`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__fur_base`）

```text
Using the uploaded earless grayscale head template (the second reference image, head__flat_face__fur_base.png) as the modular earless head-ball structural guide, generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing adorable British Shorthair cat HEAD fur base—extra plush, extra wide, super puffy lower "marshmallow" chubby cheeks (visibly plumper and fuller lower cheeks than a standard cat, cute storybook chibi proportion), matching the soft hand-drawn colored-pencil and dry-pastel fur brush texture of the first reference image (Ref A, mom_exotic_cream.jpg) and the grayscale template.

STRICT ANATOMY EXCLUSIONS (CRITICAL):
- JUST LIKE the earless head template, the top of the head MUST be a smooth continuous fluffy rounded dome with ABSOLUTELY ZERO EARS (ears are separate modular attachments!).
- COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body. No facial features at all—only smooth continuous fur across the face with soft volume shading for the super puffy marshmallow lower cheeks and tiny rounded chin.
- STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pdda9868df56b"></a>
#### Pdda9868df56b — head__chubby_round__linework（shared_variants:head__chubby_round__linework）

- **Prompt Key**：`Pdda9868df56b`
- **SHA-256**：`dda9868df56bcb8ee60c115dafe4c9b8cc8a69297ed70a6c6bca323ce5d5ae34`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__linework`（按名稱候選／`name-matched-record`，step 1，`head__chubby_round__linework`）

```text
Using the second uploaded image (the grayscale cat head head__chubby_round__fur_base.png) as an EXACT pixel-locked silhouette guide, and the first uploaded image (Ref A, mom_exotic_cream.jpg) for the linework style and fine stroke weight, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate OUTER head contour and subtle outer plush cheek fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. DO NOT draw any inner mouth line, muzzle crease, nose, eyes, ears, or whiskers in the center of the face. NO fur fill, NO gray shading, NO thick dark bands—the entire interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

<a id="prompt-P1235102b29a2"></a>
#### P1235102b29a2 — head__chubby_round__mask_bicolor_tuxedo（shared_variants:head__chubby_round__mask_bicolor_tuxedo）

- **Prompt Key**：`P1235102b29a2`
- **SHA-256**：`1235102b29a27c45fd67e780551730c176c6d29b379f3527974cb0b640ac4c0b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_bicolor_tuxedo`）

[查看相同的指令原文](#agy-source-1235102b29a27c45)

<a id="prompt-Ped80a70f6465"></a>
#### Ped80a70f6465 — head__chubby_round__mask_calico_patch_a（shared_variants:head__chubby_round__mask_calico_patch_a）

- **Prompt Key**：`Ped80a70f6465`
- **SHA-256**：`ed80a70f6465af7d44a849e24b814fecb9d2f2ac7dbb56e74bf732f768ec1198`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_calico_patch_a`）

[查看相同的指令原文](#agy-source-ed80a70f6465af7d)

<a id="prompt-Pc0ef84f364fd"></a>
#### Pc0ef84f364fd — head__chubby_round__mask_calico_patch_b（shared_variants:head__chubby_round__mask_calico_patch_b）

- **Prompt Key**：`Pc0ef84f364fd`
- **SHA-256**：`c0ef84f364fd4ff4ad548e9a33b51674fee931dce06178a2d3cd3b109f6a37f9`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 5，`head__chubby_round__mask_calico_patch_b`）

[查看相同的指令原文](#agy-source-c0ef84f364fd4ff4)

<a id="prompt-P322cd4073534"></a>
#### P322cd4073534 — head__chubby_round__mask_colorpoint（shared_variants:head__chubby_round__mask_colorpoint）

- **Prompt Key**：`P322cd4073534`
- **SHA-256**：`322cd40735348bfeb9c2646b2a38eef2d0a00d9693ea4d010a5c1d493749df08`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_colorpoint`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_colorpoint`）

[查看相同的指令原文](#agy-source-322cd40735348bfe)

<a id="prompt-Pfc3a468687fb"></a>
#### Pfc3a468687fb — head__chubby_round__mask_starry_rare（shared_variants:head__chubby_round__mask_starry_rare）

- **Prompt Key**：`Pfc3a468687fb`
- **SHA-256**：`fc3a468687fbc0b02e968b83c19d7a5d403ace0b742faef2e256390eef8af381`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_starry_rare`）

```text
Create a 1:1 square grayscale alpha mask texture for a 2D cat character overlay, matching the exact head silhouette, proportions, scale, and centered position of the chubby British Shorthair cat head in the first reference image (head__chubby_round__fur_base.png), while adopting the exact monochrome mask style, painterly soft-glowing stardust brushwork, and aesthetic of the second reference image (head__standard_round__mask_starry_rare.png).

Background: 100% pure solid pitch black (#000000) across the entire canvas, completely clean with zero noise, zero gray tint, zero gradients, and zero border.

Mask Content (strictly confined inside the wider, chubbier rounded silhouette of the first reference image):
- Pure white (#FFFFFF) and soft feathered pale gray-white glowing dust and subtle feathery fur wisps, strictly grayscale/monochrome with zero color.
- Concentrated exclusively on the forehead, upper nose bridge, and both rounded upper cheeks of the chubby cat head, leaving the eye regions, muzzle, chin, and lower face dark/black for clean breathing room.
- Delicate constellation-like stardust freckles: varied tiny soft-glowing white specks and misty translucent glowing stardust clouds drifting gently across the forehead and upper cheeks, matching the delicate storybook density of the second reference image without overcrowding.
- Include exactly 4 tiny, delicate four-pointed storybook sparkle stars (classic crisp-centered, softly glowing four-point stars) nestled harmoniously among the stardust on the forehead and upper cheeks.
- Keep any outer fur edge hints extremely soft, feathery, and fading smoothly into pure black strictly inside the chubby head boundary—do NOT draw any hard outline, contour line, lineart, ears, eyes, nose, mouth, text, watermark, or frame. Everything outside the cat head silhouette must remain 100% pure solid black (#000000).
```

<a id="prompt-P1d08d6cbdd8b"></a>
#### P1d08d6cbdd8b — head__chubby_round__mask_starry_rare_v2（shared_variants:head__chubby_round__mask_starry_rare）

- **Prompt Key**：`P1d08d6cbdd8b`
- **SHA-256**：`1d08d6cbdd8b2e5fafaf234e9bd8417856cb6e51402298b947cb2e5a5607d9b0`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_starry_rare`（按名稱候選／`name-matched-record`，step 6，`head__chubby_round__mask_starry_rare_v2`）

```text
Generate a 1:1 square pure grayscale alpha mask texture for a 2D cat character overlay.

EXACT SILHOUETTE ALIGNMENT:
Strictly align the outer boundary, proportions, scale, and centered coordinates to the wide, chubby British Shorthair cat head silhouette in the first reference image (head__chubby_round__fur_base.png). Do NOT narrow the cheeks or copy the narrower shape or exact dot positions of the second reference image.

STYLE REFERENCE:
Match the painterly storybook mask aesthetic, soft feathery glowing fur texture, and luminous stardust brushwork of the second reference image (head__standard_round__mask_starry_rare.png), but compose a fresh, balanced stardust layout tailored to the wider chubby forehead and broad upper cheeks of the first reference image.

STRICT REQUIREMENTS:
- Background: 100% pure solid pitch black (#000000), completely flat and clean outside the head silhouette, with zero noise, zero gray tint, zero gradients, and zero border.
- Color: Strictly monochrome/grayscale only—pure white (#FFFFFF) and soft pale gray-white feathered glow on pure black (#000000). Zero color tint of any kind.
- Placement: Confine the glowing stardust freckles and soft feathery mist strictly inside the forehead, upper nose bridge, and wide rounded upper cheeks of the chubby cat head. Leave the eye areas, muzzle, and lower face dark/black for graceful breathing room, with only a very subtle, soft feathery fur glow softly defining the outer perimeter just like the second reference image (no hard edge, no drawn outline).
- Elements: Delicate constellation-like stardust freckles, misty soft-glowing specks, and EXACTLY 4 tiny delicate four-pointed storybook sparkle stars total (do not add extra tiny four-point crosses; keep all other specks as soft round dots and misty dust). Spread the 4 tiny four-pointed stars organically across the forehead and upper cheeks.
- Strictly NO drawn outlines, NO contour lineart, NO ears, NO eyes, NO nose, NO mouth, NO text, NO watermarks, and NO stars extending outside the head silhouette.
```

<a id="prompt-Pe7a39e823b16"></a>
#### Pe7a39e823b16 — head__chubby_round__mask_starry_rare_v3（shared_variants:head__chubby_round__mask_starry_rare）

- **Prompt Key**：`Pe7a39e823b16`
- **SHA-256**：`e7a39e823b16d6e4387a3706f8c95f6968356f1e189f3437d1b0d6cd11da5ae2`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_starry_rare`（按名稱候選／`name-matched-record`，step 8，`head__chubby_round__mask_starry_rare_v3`）

[查看相同的指令原文](#agy-source-e7a39e823b16d6e4)

<a id="prompt-P424c1da8103c"></a>
#### P424c1da8103c — head__chubby_round__mask_tabby_mackerel（shared_variants:head__chubby_round__mask_tabby_mackerel）

- **Prompt Key**：`P424c1da8103c`
- **SHA-256**：`424c1da8103c8c81fcb631b6e9f391b658ee2456dc20649030428b4446114a90`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_tabby_mackerel`）

[查看相同的指令原文](#agy-source-424c1da8103c8c81)

<a id="prompt-Pf6523d901df1"></a>
#### Pf6523d901df1 — head__square_muzzle__fur_base（shared_variants:head__square_muzzle__fur_base）

- **Prompt Key**：`Pf6523d901df1`
- **SHA-256**：`f6523d901df1d6f9ba3e17ee4ac020d8d14906075f5e657af25e9a7632e1c3ab`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__fur_base`（按名稱候選／`name-matched-record`，step 1，`head__square_muzzle__fur_base`）

```text
Using the second uploaded image (`head__flat_face__fur_base.png`) as the modular earless grayscale head-ball structural guide and the first uploaded image (`mom_exotic_cream.jpg`, Ref A) for soft hand-drawn colored-pencil and dry-pastel fur brush style, generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing cute chibi Maine Coon cat HEAD fur base—distinctive gentle lion-like fluffy cheek ruff tufts on both sides and a subtly broader squared lower chin contour (still warm, adorable picture-book chibi proportion matching the template's overall scale, with rich fluffy pastel cheek fur), in the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and the template.

STRICT ANATOMY EXCLUSIONS (CRITICAL):
- JUST LIKE the earless head template, the top of the head MUST be a smooth continuous fluffy rounded dome with ABSOLUTELY ZERO EARS!
- COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, mouth-split lines, whiskers, neck, and body—keep the center of the face smooth neutral fur shading with NO nose/mouth creases.
- STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-P28237228fc84"></a>
#### P28237228fc84 — head__square_muzzle__linework（shared_variants:head__square_muzzle__linework）

- **Prompt Key**：`P28237228fc84`
- **SHA-256**：`28237228fc8482b4e4ef011e9c27ea86a68578a84ee3992d1147944c7af93dce`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__linework`（按名稱候選／`name-matched-record`，step 1，`head__square_muzzle__linework`）

```text
Using the uploaded grayscale cat head (head__square_muzzle__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate OUTER head contour and fluffy cheek-ruff tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. DO NOT draw any inner nose, mouth, mouth-split line, eyes, ears, or whiskers in the center of the face. NO fur fill, NO gray shading, NO thick dark bands—the entire interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

<a id="prompt-P1040a7313e48"></a>
#### P1040a7313e48 — head__square_muzzle__mask_bicolor_tuxedo（shared_variants:head__square_muzzle__mask_bicolor_tuxedo）

- **Prompt Key**：`P1040a7313e48`
- **SHA-256**：`1040a7313e48f575fddbd12df1d06aa666e67e8edaa865e15272abdaf6edab11`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_bicolor_tuxedo`）

[查看相同的指令原文](#agy-source-1040a7313e48f575)

<a id="prompt-P65405b96224d"></a>
#### P65405b96224d — head__square_muzzle__mask_bicolor_tuxedo_v2（shared_variants:head__square_muzzle__mask_bicolor_tuxedo）

- **Prompt Key**：`P65405b96224d`
- **SHA-256**：`65405b96224dcb32894e5fd5cf2c86a388b623b1171b61d1dc32c9f2799d2274`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_bicolor_tuxedo_v2`）

```text
Create a 1:1 square pure black-and-white alpha mask for the square-muzzle Maine Coon cat head in the first reference image, using the exact same mask style, soft feathery fur edges, and polarity as the second reference image (do NOT copy the second image's narrow round silhouette verbatim—adapt the mask shape to fit the wider, broader, flatter square-muzzle jaw and chin of the first reference image). Polarity rules: the entire background, top of the head, forehead sides, and upper/outer cheek tufts MUST be 100% pure solid black (#000000). Only the lower-face bicolor tuxedo blaze is pure solid white (#FFFFFF): starting as a narrow feathery flame between the eyebrows, widening downward in a symmetrical soft feathery inverted-V shape across the broad square muzzle and wide cheeks, with the bottom white edge curving broadly and gently flat along the lower chin silhouette of the first reference image (extending wide toward the lower jaw corners). Pure #000000 black and #FFFFFF white only; strictly no head outlines, no grey fur silhouette, no facial features, no grey haze, no text, and no border.
```

<a id="prompt-P82568a9421a2"></a>
#### P82568a9421a2 — head__square_muzzle__mask_calico_patch_a（shared_variants:head__square_muzzle__mask_calico_patch_a）

- **Prompt Key**：`P82568a9421a2`
- **SHA-256**：`82568a9421a2f2a7a817e88feb4136488cd5586fc2fcf732b0ed57eda2728c94`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_calico_patch_a`）

```text
Create a 1024x1024 square grayscale alpha mask image for a Rive cat character synthesizer (`calico_patch_a`). Use the first reference image (the square-muzzle Maine Coon cat head fur base) as the EXACT pixel-locked silhouette guide for position, scale, and outer boundary—the cat head is wide with fluffy side cheek tufts and a broad square muzzle at the bottom. Use the second reference image as the exact style reference for the soft feathered fur-strand calico patches on a pure black background. Draw ONLY two asymmetric organic pure white (#FFFFFF) patches with delicate, natural fur-strand feathered edges strictly confined inside the cat head silhouette from the first image: 1) one larger curved patch covering the upper-left forehead down toward the left upper brow/temple (following the upper-left head contour and fur direction), and 2) one medium-sized patch on the lower-right cheek/jaw area (following the lower-right cheek contour and fur direction). Together, the two white patches cover roughly 20% to 28% of the face area. Leave the upper-right forehead, lower-left cheek, and central muzzle completely pure black. The entire background and all non-patch areas must be 100% pure solid black (#000000) with ZERO grey head shadow, ZERO silhouette outline, ZERO facial features, ZERO color, and ZERO text or borders. Pure black (#000000) and pure white (#FFFFFF) with feathery fur-hair edge transitions only.
```

<a id="prompt-P00df76a34b40"></a>
#### P00df76a34b40 — head__square_muzzle__mask_calico_patch_a_v2（shared_variants:head__square_muzzle__mask_calico_patch_a）

- **Prompt Key**：`P00df76a34b40`
- **SHA-256**：`00df76a34b402d7a07af8c416ee60e06ca65d625b15837e40848fc83613eb9ee`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_calico_patch_a_v2`）

[查看相同的指令原文](#agy-source-00df76a34b402d7a)

<a id="prompt-P99ecd856369b"></a>
#### P99ecd856369b — head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b）

- **Prompt Key**：`P99ecd856369b`
- **SHA-256**：`99ecd856369b71070b49600b4a031f3cc557f6ecf0f164e114383b08b55e7f2d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_calico_patch_b`）

```text
A strict 1024x1024 black-and-white alpha mask image for a 2D cat head fur pattern (calico_patch_b), pixel-locked in exact position, scale, and outer silhouette to the square-muzzle Maine Coon cat head in the first reference image, and strictly complementary with ZERO overlap against the white patches in the second reference image (calico_patch_a).

Background: 100% pure solid pitch black (#000000) everywhere outside the two patches. Strictly NO gray face base shadow, NO cat head outline, NO facial features, NO eyes, NO nose, NO mouth, NO color, NO text, NO borders.

Foreground content: Render ONLY TWO asymmetrical, organic fur patches in pure bright white (#FFFFFF) with soft, finely feathered individual fur-strand edges matching the natural directional fur flow of the first reference image and the exact feathery fur mask style of the second reference image:
1. ONE patch on the UPPER-RIGHT forehead and right temple area (inside the top-right head silhouette of the first image, staying strictly in the empty black space to the right of the upper-left patch and above the lower-right cheek patch of the second image, with a clean black gap separating it from both).
2. ONE patch on the LOWER-LEFT cheek and left jaw area (inside the bottom-left cheek/jaw silhouette of the first image, staying strictly in the empty black space below the upper-left patch and to the left of the lower-right patch of the second image, with a clean black gap separating it from both).

Leave the entire central muzzle area, nose bridge, and all areas occupied by the white patches in the second reference image 100% pure black (#000000). The two white patches together cover roughly 15% to 22% of the cat face area. Pure black and pure white grayscale mask only, with natural wispy fur edges.
```

<a id="prompt-Pf97056fbbd1c"></a>
#### Pf97056fbbd1c — head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b）

- **Prompt Key**：`Pf97056fbbd1c`
- **SHA-256**：`f97056fbbd1c5043f113ecf4afd97df8dded0a754c736dc23dfcbe48bcccc3e3`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_calico_patch_b`）

```text
A strict 1024x1024 black-and-white alpha mask image for a 2D cat head fur pattern (calico_patch_b), pixel-locked in position, scale, and outer silhouette to the cat head in the first reference image, and strictly non-overlapping with the white patches in the second reference image (calico_patch_a).

CRITICAL ANTI-OVERLAP & NON-MIRRORING:
Do NOT mirror or copy the shapes from the second reference image. Notice how in the second reference image, the upper-left patch extends down the far-left cheek to ~61% height, and the lower-right patch covers the right cheek from ~42% height down to ~86% height. Your two new white patches MUST have completely different, smaller, asymmetrical organic shapes that fit ONLY inside the remaining empty black gaps of the cat head silhouette with a visible black margin separating them from the patches in the second image:

1. UPPER-RIGHT FOREHEAD PATCH (compact, ~8-11% of face area): Located ONLY in the upper-right forehead and upper-right temple quadrant (roughly x=55% to 88%, y=15% to 39%). Its bottom edge MUST stop above y=40% so there is a clear black gap above the lower-right cheek patch of the second image. Its left edge MUST stay right of x=54% so there is a clear black gap from the upper-left patch of the second image. Its outer upper-right edge follows the upper-right head curve of the first image.

2. LOWER-LEFT CHEEK & JAW PATCH (compact, ~7-11% of face area): Located ONLY along the lower-left jaw and lower-left cheek (roughly x=16% to 44%, y=60% to 84%). Its upper/left boundary stays clear below and to the right of the lower tip of the upper-left patch in the second image (avoiding the far-left cheek above y=62%). Its right boundary stays clear left of the central muzzle/nose bridge (x<45%) and far from the lower-right patch. Its outer bottom-left edge follows the lower-left jaw curve of the first image.

Style & Color Rules:
- Background: 100% pure solid pitch black (#000000) everywhere else. NO gray face shadow, NO outline, NO facial features, NO color, NO text, NO borders.
- Patches: Pure bright white (#FFFFFF) cores with soft, natural feathery individual fur-strand edges flowing naturally along the fur direction of the first reference image. Total combined area of the two white patches is about 15% to 22% of the face area.
```

<a id="prompt-P3b8313a0622b"></a>
#### P3b8313a0622b — head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b）

- **Prompt Key**：`P3b8313a0622b`
- **SHA-256**：`3b8313a0622b5fc35cdffd5f9d5d62497b2728d53f67bc759161434a99757822`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 8，`head__square_muzzle__mask_calico_patch_b`）

[查看相同的指令原文](#agy-source-3b8313a0622b5fc3)

<a id="prompt-P9dce33485369"></a>
#### P9dce33485369 — head__square_muzzle__mask_colorpoint（shared_variants:head__square_muzzle__mask_colorpoint）

- **Prompt Key**：`P9dce33485369`
- **SHA-256**：`9dce33485369734fa09bba6e4b17f90585cd376c9aaefb8b87658bce7258e305`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_colorpoint`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_colorpoint`）

```text
A 1024x1024 grayscale alpha mask on a 100% pure solid black (#000000) background, matching the exact style of the second reference image (head__standard_round__mask_colorpoint.png) and aligned precisely to the central face coordinates of the first reference image (head__square_muzzle__fur_base.png). Depict ONLY a pure white (#FFFFFF) colorpoint facial mask covering just the central square muzzle, eye area, and center forehead/brow of the cat head from the first image, with soft feathery radiating fur-brush strokes along the edges that fade smoothly into pure black (#000000). The mask should have a slightly wider, subtly squared lower muzzle/chin contour aligned with the prominent square muzzle of the first reference image, while keeping the outer cheeks, top of the head, and area below the chin 100% pure solid black (#000000) with zero grey silhouette or faint outline remaining. Strictly monochrome black and white only; NO color, NO outer head contour line, NO facial feature lines (no eyes, nose, or mouth outlines), NO ears, NO text, NO borders, NO grey shadow of the head perimeter.
```

<a id="prompt-P2e6dd7d59315"></a>
#### P2e6dd7d59315 — head__square_muzzle__mask_colorpoint_v2（shared_variants:head__square_muzzle__mask_colorpoint）

- **Prompt Key**：`P2e6dd7d59315`
- **SHA-256**：`2e6dd7d59315d28df0d5b671fcb8cf875be433c336902cd87c3cdfff3133702d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_colorpoint`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_colorpoint_v2`）

```text
Create a NEW 1024x1024 grayscale alpha mask specifically tailored to the wide, square-muzzled Maine Coon cat head silhouette in the FIRST reference image (head__square_muzzle__fur_base.png), using ONLY the feathery white-on-black brush technique from the SECOND reference image (do NOT copy the exact round shape of the second image).

Background & Purity:
- 100% pure solid black (#000000) across the entire canvas, including the outer cheek ruffs, top of the head, and lower beard/chin perimeter from the first image—leave ZERO grey head silhouette or faint halo anywhere outside the central mask.

Mask Shape & Alignment to First Image:
- Centered on the face plane of the first image (head__square_muzzle__fur_base.png), covering ONLY the central square muzzle, nose bridge, eye region, and center brow/forehead.
- Make the overall mask horizontally wider and slightly broader across the lower muzzle/jaw (spanning roughly 18% to 82% horizontally and 24% to 75% vertically) so its proportions and lower boxy muzzle contour directly match the wide face and prominent square muzzle of the first reference image, rather than a small round oval.
- Rendered in pure white (#FFFFFF) at the solid core, transitioning outward via soft, radiating, feathery fur-brush strokes along the edges into pure black (#000000).

Strictly forbidden: any color, head outline, facial feature lines (no eyes, nose, or mouth drawings), ears, text, borders, or grey perimeter ghosting.
```

<a id="prompt-P44cbc17e46b3"></a>
#### P44cbc17e46b3 — head__square_muzzle__mask_colorpoint_v3（shared_variants:head__square_muzzle__mask_colorpoint）

- **Prompt Key**：`P44cbc17e46b3`
- **SHA-256**：`44cbc17e46b34491438eb16842af25e6ffde35399dab7411e74f45afb9d7f533`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_colorpoint`（按名稱候選／`name-matched-record`，step 8，`head__square_muzzle__mask_colorpoint_v3`）

[查看相同的指令原文](#agy-source-44cbc17e46b34491)

<a id="prompt-P3e3ee442650c"></a>
#### P3e3ee442650c — head__square_muzzle__mask_starry_rare（shared_variants:head__square_muzzle__mask_starry_rare）

- **Prompt Key**：`P3e3ee442650c`
- **SHA-256**：`3e3ee442650cf6ce828c8cb01a4fe3d6a20c10c9c9e0cd05c8dc758873e8cd7e`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_starry_rare`）

[查看相同的指令原文](#agy-source-3e3ee442650cf6ce)

<a id="prompt-P19c37ff5d421"></a>
#### P19c37ff5d421 — head__square_muzzle__mask_tabby_mackerel（shared_variants:head__square_muzzle__mask_tabby_mackerel）

- **Prompt Key**：`P19c37ff5d421`
- **SHA-256**：`19c37ff5d4211fae9cca8a85999dd73294e53f0a3cec09561cb6384f9e4f6092`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_tabby_mackerel`）

[查看相同的指令原文](#agy-source-19c37ff5d4211fae)

<a id="prompt-P74f415edc583"></a>
#### P74f415edc583 — head__square_muzzle__mask_tabby_mackerel_v2（shared_variants:head__square_muzzle__mask_tabby_mackerel）

- **Prompt Key**：`P74f415edc583`
- **SHA-256**：`74f415edc583a2f05e1b413511be030f30e617d8aa1bba3869ad8a326947aa9d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_tabby_mackerel_v2`）

```text
Edit and adapt the tabby mackerel mask from the second image (head__chubby_round__mask_tabby_mackerel.png) so that it is 100% pixel-locked inside the exact Maine Coon square-muzzle head silhouette of the first image (head__square_muzzle__fur_base.png) on a 1024x1024 pure solid black (#000000) background. CRITICAL SILHOUETTE ALIGNMENT: Use the exact silhouette boundary of the first image (head__square_muzzle__fur_base.png) as a hard outer clipping mask—the widest points are the spiky cheek tufts around y=40-48% of the canvas, while below y=50% the lower cheeks taper inward smoothly toward the square chin (do NOT bulge the lower cheek stripes outside the inward-curving lower cheek boundary of the first image). Keep the flat-topped wide Maine Coon crown contour at y=13-15%. Inside this exact silhouette, paint ONLY in pure white (#FFFFFF) with soft fur-strand feathered edges: (1) a centered classic symmetrical tabby M-mark on the broad forehead with gentle fur-textured crown/temple shading along the upper head strictly inside the first image's crown and cheek-tuft contour, and (2) 3 graceful curved cheek stripes on each side starting cleanly inside the tufted cheek edge (between y=43% and y=68%) and curving smoothly inward toward the face center. The background and all non-stripe areas—especially the entire square muzzle, nose area, chin, and everything outside the first image's head silhouette—must be 100% pure solid black (#000000) with zero gray wash or overflow. Strictly NO outline strokes, NO facial features, NO ears, NO color, NO text.
```

<a id="prompt-P10e14b14fb7c"></a>
#### P10e14b14fb7c — head__standard_round__fur_base（shared_variants:head__standard_round__fur_base）

- **Prompt Key**：`P10e14b14fb7c`
- **SHA-256**：`10e14b14fb7cddb3a300bea66196bccdb8511d5ad94985baa4bde7edbd9a77f0`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__fur_base`（按名稱候選／`name-matched-record`，step 1，`head__standard_round__fur_base`）

[查看相同的指令原文](#agy-source-10e14b14fb7cddb3)

<a id="prompt-Pad9453e5e4a9"></a>
#### Pad9453e5e4a9 — head__standard_round__fur_base（shared_variants:head__standard_round__fur_base）

- **Prompt Key**：`Pad9453e5e4a9`
- **SHA-256**：`ad9453e5e4a93ec79b1e44ecd611a5f28275e1f81dfb474d852a53f7512d963f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__fur_base`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__fur_base`）

```text
Using the second reference image (the earless grayscale head template head__flat_face__fur_base.png) as the modular-part structural guide (smooth rounded head ball with ZERO ears and ZERO facial features), and matching the soft hand-drawn colored-pencil and dry-pastel fur brush texture of the first reference image (Ref A) and the grayscale template, generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing classic domestic shorthair / American Shorthair cat HEAD fur base—a gently rounded, slightly sleeker and slightly taller classic cat head silhouette (less wide/flat-cheeked than the chubby Exotic head template, with a gentle tapered chin).

STRICT ANATOMY EXCLUSIONS (CRITICAL):
- JUST LIKE the earless head template (second reference image), the top of the head MUST be a smooth continuous fluffy rounded dome with ABSOLUTELY ZERO EARS (ears are separate modular attachments!).
- COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body.
- STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-P0175f7bb67af"></a>
#### P0175f7bb67af — head__standard_round__linework（shared_variants:head__standard_round__linework）

- **Prompt Key**：`P0175f7bb67af`
- **SHA-256**：`0175f7bb67afeefab67bb14de721206d4102f0c4ae82d47f57e3ac836b730c80`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__linework`（按名稱候選／`name-matched-record`，step 1，`head__standard_round__linework`）

[查看相同的指令原文](#agy-source-0175f7bb67afeefa)

<a id="prompt-P93f8dc67de8b"></a>
#### P93f8dc67de8b — head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo）

- **Prompt Key**：`P93f8dc67de8b`
- **SHA-256**：`93f8dc67de8b4e7c2374f24146b829f0fd4e3270591efc8b828c9d22afbf6419`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 7，`head__standard_round__mask_bicolor_tuxedo`）

```text
Convert the reference cat head silhouette into a pure black-and-white grayscale 2D alpha mask for a bicolor tuxedo cat face pattern, strictly matching the exact head shape, size, scale, and centered position of the reference image on a 1:1 square canvas with zero cropping. Background outside the head silhouette must be 100% pure solid flat black (#000000). Inside the exact head silhouette, create a classic cute tuxedo cat mask distribution: the crown/top of the head extending down both outer left and right cheeks is flat pure solid white (#FFFFFF), while the central lower face from the nose bridge down through the muzzle and chin has a symmetric classic inverted-V shaped (#000000 pure black) cutout opening downward to the bottom edge of the head. The white region must be flat pure white (#FFFFFF) with no 3D shading or gray interior gradients. Both the outer head silhouette edge and the inner inverted-V boundary edge feature soft hand-painted pastel fur-strand feathered transitions (delicate fuzzy fur bristles transitioning smoothly between #FFFFFF and #000000), with no hard geometric or vector edges. Strictly pure grayscale black and white only; completely featureless with no eyes, no nose, no mouth, no ears, no whiskers, no outlines, and no color tinting.
```

<a id="prompt-P6a516e02926d"></a>
#### P6a516e02926d — head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo）

- **Prompt Key**：`P6a516e02926d`
- **SHA-256**：`6a516e02926db7272a8064fcb6ba3a7f0867d37f19100a3b8df10bccf548755a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Using the exact head silhouette, position, and scale of the first reference image (head__standard_round__fur_base.png) as the pixel-locked outer boundary, render a classic cat BICOLOR / TUXEDO head alpha mask matching the exact visual convention, feathery pastel-fur-tuft edge style, and pure black/white contrast of the second reference image (head__flat_face__mask_bicolor_tuxedo.jpg). The background outside the head and the upper/outer cap area of the head must be pure solid flat black (#000000). The white mask (#FFFFFF) covers the lower muzzle, chin, and lower cheeks—hugging the exact bottom and lower-side outer fur contour of the first reference image without exceeding it—and sweeps symmetrically inward and upward in a classic inverted-V tuxedo pattern into a narrow, feathery fur-tufted central blaze rising up the nose bridge toward the center-forehead. Soft, delicate hand-drawn fur-tuft transitions along the diagonal inverted-V edges and blaze tip. Strictly grayscale only: NO colors, NO gray background, NO brown outline, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard. Keep 100% aligned with the first reference image without moving, cropping, or resizing.
```

<a id="prompt-Pb8a02ea30f71"></a>
#### Pb8a02ea30f71 — head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo）

- **Prompt Key**：`Pb8a02ea30f71`
- **SHA-256**：`b8a02ea30f71848e70b849bd358c8b5426ed48f18c48153eb6b17e59dd5efb5a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 3，`head__standard_round__mask_bicolor_tuxedo`）

[查看相同的指令原文](#agy-source-b8a02ea30f71848e)

<a id="prompt-Pdc6192728705"></a>
#### Pdc6192728705 — head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a）

- **Prompt Key**：`Pdc6192728705`
- **SHA-256**：`dc6192728705eea03dc393b9e0258de20eabbd76edde9288d5d0c45289ae332b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_calico_patch_a`）

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% color saturation) for a cat head calico patch A mask. Use the first reference image (head__standard_round__fur_base.png) as the EXACT 100% pixel-locked silhouette guide in position, scale, and outer contour without moving or resizing the head shape, and use the second reference image (head__flat_face__mask_calico_patch_a.jpg) as the exact style, placement, and area ratio guide for Calico Patch A. On a completely flat, pure solid black (#000000) background, paint pure white (#FFFFFF) asymmetrical organic fur patches with soft feathery hand-drawn pastel-fur-brush edges: a sweeping white fur patch along the upper-left forehead and left temple curving down toward the left side of the head, plus a smaller separate white fur patch on the lower-right cheek area, matching the exact asymmetrical convention, soft wispy fur strokes, and area coverage of the second reference image while fitting strictly inside the exact outer silhouette boundary of the first reference image. Leave the upper-right forehead, center face, and lower-left cheek completely solid pure black (#000000) so patch B fits cleanly without overlap. Strictly black and white grayscale only, NO colors, NO gray head outline, NO background shading, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard.
```

<a id="prompt-P04e6920d84f0"></a>
#### P04e6920d84f0 — head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a）

- **Prompt Key**：`P04e6920d84f0`
- **SHA-256**：`04e6920d84f0c64e909e0ef5b6fd8a67afb962656ddacc4abbf2c24128ef34de`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 3，`head__standard_round__mask_calico_patch_a`）

```text
Create a pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly locked to the exact scale, centered position, and earless round head silhouette of the reference image (head__standard_round__fur_base.png). CRITICAL RULES: 1) NO EARS at all—the head is completely earless with a smooth rounded dome top, and every white area must stay strictly inside the exact outer boundary of the reference round head shape without extending 1 pixel outside it. 2) The entire background and all uncovered areas must be 100% PURE SOLID BLACK (#000000), completely dark and flat. 3) The mask patch must be PURE WHITE (#FFFFFF) inside with soft hand-drawn pastel fur-strand feathered edges (delicate furry bristle transitions in grayscale along both the outer head contour and the inner patch border—no hard geometric edges, no vector cutouts). 4) Pure grayscale only—NO colors, NO outlines, NO facial features, NO eyes, NO nose, NO mouth, NO whiskers. 5) Calico Patch A pattern: draw a cute, natural, asymmetrical calico cat patch covering roughly 30% to 35% of the face area, located mainly on the upper-left crown/forehead and sweeping organically down to the outer left cheek, forming 1 to 2 soft organic rounded fur patches. Leave the entire right forehead, right cheek, center muzzle, and chin completely pure solid black (#000000) for a complementary patch later. Keep generous pure black margins around the head silhouette matching the reference framing with zero cropping.
```

<a id="prompt-Pa03fb15e3655"></a>
#### Pa03fb15e3655 — head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a）

- **Prompt Key**：`Pa03fb15e3655`
- **SHA-256**：`a03fb15e3655f1589d7b9f207dd16a2895f8e9aa972a09ce1bbc7387696659cf`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 5，`head__standard_round__mask_calico_patch_a`）

[查看相同的指令原文](#agy-source-a03fb15e3655f158)

<a id="prompt-P43e9d93a6255"></a>
#### P43e9d93a6255 — head__standard_round__mask_calico_patch_b（shared_variants:head__standard_round__mask_calico_patch_b）

- **Prompt Key**：`P43e9d93a6255`
- **SHA-256**：`43e9d93a6255f7a7874e7031a2dc67036693282ec1a7f04d1b8b40cf0f70cb78`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 5，`head__standard_round__mask_calico_patch_b`）

[查看相同的指令原文](#agy-source-43e9d93a6255f7a7)

<a id="prompt-P0f2582adef31"></a>
#### P0f2582adef31 — head__standard_round__mask_calico_patch_b（shared_variants:head__standard_round__mask_calico_patch_b）

- **Prompt Key**：`P0f2582adef31`
- **SHA-256**：`0f2582adef31996ee8ef2fbbe6eb23984d240b2922a3a12ca098217f4cccda6d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_calico_patch_b`）

```text
Create a pure black-and-white grayscale alpha mask image (1:1 square) named head__standard_round__mask_calico_patch_b for a calico cat head, using the two reference images strictly as alignment guides:
- Image 1 (fur_base.png) defines the exact centered earless round head silhouette (NO EARS, smooth dome top, wide round cheeks). Every single white pixel in the output MUST stay strictly inside Image 1's head silhouette and never protrude 1 pixel outside it.
- Image 2 (mask_calico_patch_a.png) defines the existing white calico patches on the left forehead/top-center-left and lower-left cheek. Every area that is white or soft gray feathered edge in Image 2 MUST remain 100% PURE SOLID BLACK (#000000) in this output image—ZERO overlap with Image 2!

What to draw in this output:
- Background is 100% PURE SOLID BLACK (#000000).
- Draw 1 to 2 organic, cute complementary calico patches in PURE WHITE (#FFFFFF) strictly inside the remaining black right-side area of the round head (covering roughly 25% to 30% of the face area total):
  1. An upper-right temple/forehead patch on the right side (strictly to the right of Image 2's top patch with a clear black gap between them, around the upper-right curve of the round head, staying strictly inside Image 1's boundary).
  2. A rounded right outer cheek / lower-right jaw patch on the right side of the face, sitting cleanly inside Image 1's right cheek contour.
- Leave the entire left half, the center forehead/muzzle/nose area, and the lower center chin completely PURE SOLID BLACK (#000000) so three calico colors remain balanced.
- Style: Pure black (#000000) background, pure white (#FFFFFF) solid patch interiors, with soft hand-painted pastel fur-strand feathered edges matching Image 2's exact brush texture and fur-strand length.
- Strictly NO ears, NO facial features (no eyes, nose, mouth), NO outlines, NO colors, NO gradients in background, NO cropping at edges.
```

<a id="prompt-Pd12621d3eea8"></a>
#### Pd12621d3eea8 — head__standard_round__mask_colorpoint（shared_variants:head__standard_round__mask_colorpoint）

- **Prompt Key**：`Pd12621d3eea8`
- **SHA-256**：`d12621d3eea8f5074f05306090e9926d563e348abb05dd00e4c2769a81f39121`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_colorpoint`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_colorpoint`）

[查看相同的指令原文](#agy-source-d12621d3eea8f507)

<a id="prompt-P21b532a34c84"></a>
#### P21b532a34c84 — head__standard_round__mask_starry_rare（shared_variants:head__standard_round__mask_starry_rare）

- **Prompt Key**：`P21b532a34c84`
- **SHA-256**：`21b532a34c84fc5c7f199d1d380543556117244b3e10f8b48692f182ee91c453`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_starry_rare`）

[查看相同的指令原文](#agy-source-21b532a34c84fc5c)

<a id="prompt-Pc510bf620ee9"></a>
#### Pc510bf620ee9 — head__standard_round__mask_tabby_mackerel（shared_variants:head__standard_round__mask_tabby_mackerel）

- **Prompt Key**：`Pc510bf620ee9`
- **SHA-256**：`c510bf620ee9f132d799c3b4f3a0904446c34562d5b37b86205b95b42d772da8`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_tabby_mackerel`）

[查看相同的指令原文](#agy-source-c510bf620ee9f132)

<a id="prompt-P2f2e6182b7dc"></a>
#### P2f2e6182b7dc — tail__fluffy_plume__fur_base（shared_variants:tail__fluffy_plume__fur_base）

- **Prompt Key**：`P2f2e6182b7dc`
- **SHA-256**：`2f2e6182b7dcfe8219d2c8d43c4b2e75ee6a6102afbcd50fe74ba4cf1fa0b561`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__fluffy_plume__fur_base`（按名稱候選／`name-matched-record`，step 1，`tail__fluffy_plume__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE isolated luxurious, extra-fluffy long plume cat tail (like a Ragdoll or Maine Coon feather-duster tail) curving gently upward and to the right with rich layered pastel fur wisps along the outer edge and a softly rounded closed base end for 2D bone rigging, matching the hand-drawn colored-pencil/dry-pastel texture of Ref A and Ref B. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-P416506d2b2ac"></a>
#### P416506d2b2ac — tail__fluffy_plume__linework（shared_variants:tail__fluffy_plume__linework）

- **Prompt Key**：`P416506d2b2ac`
- **SHA-256**：`416506d2b2ac22b342ec4276e3636190edea42d8bb83078200054647e0d18d91`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__fluffy_plume__linework`（按名稱候選／`name-matched-record`，step 1，`tail__fluffy_plume__linework`）

```text
Using the uploaded grayscale fluffy plume tail (tail__fluffy_plume__fur_base.png) as an EXACT pixel-locked silhouette guide, trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour and delicate feathery fur-tuft strokes (#3A281E) matching Ref A (mom_exotic_cream.jpg). Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

<a id="prompt-Pb4587cb31437"></a>
#### Pb4587cb31437 — tail__kinked_kirin__fur_base（shared_variants:tail__kinked_kirin__fur_base）

- **Prompt Key**：`Pb4587cb31437`
- **SHA-256**：`b4587cb31437163be81aa8eedd643b83d55696bedd35a5b4332e0ad7b5d8176a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__kinked_kirin__fur_base`（按名稱候選／`name-matched-record`，step 1，`tail__kinked_kirin__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE isolated adorable medium-short kinked "kirin" cat tail with a charming gentle zig-zag/crooked bend near the upper half and a cute fluffy rounded tip (softly rounded closed base end for 2D bone rigging), matching the hand-drawn colored-pencil/dry-pastel texture of the first and second reference images. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pcbdedd664aa9"></a>
#### Pcbdedd664aa9 — tail__kinked_kirin__linework（shared_variants:tail__kinked_kirin__linework）

- **Prompt Key**：`Pcbdedd664aa9`
- **SHA-256**：`cbdedd664aa93bfc854ed845f0f75764876e50f45cafc21b2bc7d399628063d1`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__kinked_kirin__linework`（按名稱候選／`name-matched-record`，step 1，`tail__kinked_kirin__linework`）

```text
Using the uploaded grayscale kinked kirin tail (tail__kinked_kirin__fur_base.png, second reference image) as an EXACT pixel-locked silhouette guide, trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour and gentle fluff strokes (#3A281E) matching Ref A (mom_exotic_cream.jpg, first reference image). Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

<a id="prompt-Pfe8793bb3f26"></a>
#### Pfe8793bb3f26 — tail__long_straight__fur_base（shared_variants:tail__long_straight__fur_base）

- **Prompt Key**：`Pfe8793bb3f26`
- **SHA-256**：`fe8793bb3f261a11cb4bc0312f33bc3408a6880682da1ba86e31ed782f59f0de`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__long_straight__fur_base`（按名稱候選／`name-matched-record`，step 1，`tail__long_straight__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE isolated graceful long slender smooth-furred cat tail extending gently upward and to the right in a soft natural S-curve (base anchored toward lower-left-center with a softly rounded closed base end for 2D bone rigging), matching the soft colored-pencil/dry-pastel fur texture of Ref A (the first reference image) and Ref B (the second reference image). STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body, NO legs. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pdaa1ab29cab7"></a>
#### Pdaa1ab29cab7 — tail__long_straight__linework（shared_variants:tail__long_straight__linework）

- **Prompt Key**：`Pdaa1ab29cab7`
- **SHA-256**：`daa1ab29cab75e206e46b2bf4f2d654bde925811cc4f931b45b1ce2f2d81c391`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__long_straight__linework`（按名稱候選／`name-matched-record`，step 1，`tail__long_straight__linework`）

```text
Using the uploaded grayscale cat tail (tail__long_straight__fur_base.png) as an EXACT pixel-locked silhouette guide, trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour and subtle soft fur-tuft strokes (#3A281E) matching Ref A (mom_exotic_cream.jpg). Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

<a id="prompt-Pef1e9d85857f"></a>
#### Pef1e9d85857f — room_bg__cozy_night（scene:room_bg__cozy_night）

- **Prompt Key**：`Pef1e9d85857f`
- **SHA-256**：`ef1e9d85857f2083af2a086a23db581d3695880f6a6cc765811718531d56db3a`
- **關聯清冊資產（1 筆呼叫）**：`scene:room_bg__cozy_night`（按名稱候選／`name-matched-record`，step 1，`room_bg__cozy_night`）

```text
Using the uploaded daytime room illustration (room_bg__warm_day.png) as an EXACT layout and camera-angle reference, repaint the exact same cozy room at peaceful nighttime in the hand-drawn colored-pencil and dry-pastel storybook style of Ref A.

REQUIREMENTS:
1. Keep the exact same wall, window, curtains, wooden cat shelves, small potted plant, cushion, wooden floor, and centered round woven rug positions without moving or resizing furniture.
2. Transform the lighting to a serene, warm evening atmosphere: deep muted twilight-indigo sky with a soft crescent moon and tiny gentle stars outside the window; warm golden-amber indoor glow radiating softly inside the cozy room.
3. Keep the top 22% wall area calm and clean for HUD readability, and keep the lower-center floor/rug area unobstructed for the 2D cat character.
4. ABSOLUTELY NO cats, NO animals, NO people, NO text, NO UI elements, NO harsh neon lighting, NO 3D look.
```

<a id="prompt-P9997541e7ff3"></a>
#### P9997541e7ff3 — room_bg__warm_day（scene:room_bg__warm_day）

- **Prompt Key**：`P9997541e7ff3`
- **SHA-256**：`9997541e7ff3b40bcb7a0241ee17435bb239cdd913326a6090f950ab4a43ceff`
- **關聯清冊資產（1 筆呼叫）**：`scene:room_bg__warm_day`（按名稱候選／`name-matched-record`，step 3，`room_bg__warm_day`）

```text
Use the uploaded reference image strictly for its hand-drawn colored-pencil and dry-pastel illustration style, fine pencil grain, soft shading, and warm dark-brown (#3A281E) organic sketch outlines—do NOT include the cat subject or black background.

Create a vertical 9:16 2D children's picture-book background illustration of an empty, cozy, quiet sunlit living room corner for a virtual pet stage.

COMPOSITION & LAYOUT:
1. Front-facing gentle orthographic eye-level view suitable for a 2D pet stage.
2. Top 22% of the frame: Soft warm cream plaster wall (#F6EFE6) kept completely clean, empty, and uncluttered so top UI HUD bars remain highly readable.
3. Middle wall area (below the clean top 22% band): A cozy sunlit wooden-framed window on the left side with soft sheer cream curtains and gentle warm morning sunlight beams slanting diagonally downward, plus 2 simple light-wood floating wall shelves on the right side spaced gently at staggered heights like cozy wooden perches.
4. Bottom 35% of the frame: Warm honey-oak wooden plank floor with a soft round woven pastel-beige rug centered in the lower-middle foreground, leaving a generous, flat, unobstructed open floor area in the lower center.
5. Small cozy details tucked strictly at the far left/right edges only (such as a small muted sage-green potted plant on the far left edge or a soft oatmeal floor cushion tucked near the far right border), keeping the entire center clear and open.

STYLE & STRICT EXCLUSIONS:
- Soft hand-drawn colored-pencil and dry-pastel texture on warm cream paper grain, with delicate warm dark-brown (#3A281E) sketch outlines matching the reference style.
- Soft diffused morning storybook lighting, low-contrast warm pastel palette (warm cream, oatmeal, soft peach, muted sage green, honey wood).
- ABSOLUTELY NO cats, NO kittens, NO animals, NO people, NO text, NO UI elements, NO watermarks, NO speech bubbles.
- NO harsh shadows, NO 3D glossy rendering, NO photorealism, NO black background.
```

<a id="prompt-P2ebc5dfe1e01"></a>
#### P2ebc5dfe1e01 — room_bg__warm_day（未綁定呼叫）

- **Prompt Key**：`P2ebc5dfe1e01`
- **SHA-256**：`2ebc5dfe1e01c5b61ad3f1b86e17521e68bc39a9792efcb5591d5673cff8a730`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #1（step 5，`room_bg__warm_day`）

```text
Use the uploaded reference image strictly for its hand-drawn colored-pencil and dry-pastel illustration style, fine pencil grain, soft shading, and warm dark-brown (#3A281E) organic sketch outlines—do NOT include the cat subject or black background.

Create a vertical 9:16 2D children's picture-book background illustration of an empty, cozy, quiet sunlit living room corner for a virtual pet stage.

COMPOSITION & LAYOUT:
1. Front-facing gentle orthographic eye-level view suitable for a 2D pet stage.
2. Seamless, continuous soft warm cream plaster wall (#F6EFE6) extending smoothly all the way to the top edge of the frame—keep the upper quarter of the wall completely bare, clean, and uninterrupted (NO horizontal lines, NO ceiling trim, NO divider lines across the upper wall) so top UI HUD bars remain highly readable.
3. Middle wall area: On the left side, a cozy sunlit wooden-framed window with soft sheer cream curtains and gentle warm morning sunlight beams slanting diagonally downward; on the right side, 2 simple light-wood floating wall shelves spaced gently at staggered heights like cozy wooden perches.
4. Bottom 35% of the frame: Warm honey-oak wooden plank floor meeting the wall at a simple low wooden baseboard, with a soft round woven pastel-beige rug centered in the lower-middle foreground—leaving a generous, flat, unobstructed open floor area in the lower center.
5. Small cozy details tucked strictly at the far edges only (a small muted sage-green potted plant on the far left edge and a soft oatmeal floor cushion tucked near the far right border), keeping the entire center clear and open.

STYLE & STRICT EXCLUSIONS:
- Soft hand-drawn colored-pencil and dry-pastel texture on warm cream paper grain, with delicate warm dark-brown (#3A281E) sketch outlines matching the reference style.
- Soft diffused morning storybook lighting, low-contrast warm pastel palette (warm cream, oatmeal, soft peach, muted sage green, honey wood).
- ABSOLUTELY NO cats, NO kittens, NO animals, NO people, NO text, NO UI elements, NO watermarks, NO speech bubbles.
- NO harsh shadows, NO 3D glossy rendering, NO photorealism, NO black background.
```

<a id="prompt-P935bb9d2518f"></a>
#### P935bb9d2518f — eyelid_expr__neutral__linework_v2（未綁定呼叫）

- **Prompt Key**：`P935bb9d2518f`
- **SHA-256**：`935bb9d2518f4ef9cff2ff57a7de528a414313dacbdfff3be03f9ea7f8dbde99`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #2（step 6，`eyelid_expr__neutral__linework_v2`）

```text
Edit the first image by completely erasing the entire lower half and side thin outlines of both circles, leaving ONLY the symmetrical pair of upper eyelid contour lines at the top of each arch. Do not draw closed circles, do not draw lower eyelids, do not draw side eye rims or inner corner triangles. Keep ONLY two open, gentle, neutral upper eyelid arch lines in the exact same horizontal spacing, width, vertical height, and upper curvature as the thick upper arcs in the first image, tapering softly at the inner and outer ends into clean, delicate hand-drawn warm dark-brown colored-pencil strokes (#3A281E) matching the stroke texture of the second reference image (mom_exotic_cream.jpg). The lower two-thirds of the canvas and everything inside/below the two upper eyelid arches must be 100% pure solid flat white (#FFFFFF), with NO sclera, NO iris, NO pupil, NO cat fur, NO shadows, NO grey smudges, and NO checkerboard.
```

<a id="prompt-P7d6deeaff1ba"></a>
#### P7d6deeaff1ba — body_torso_giant_fluffy_mask_calico_patch_b_final（未綁定呼叫）

- **Prompt Key**：`P7d6deeaff1ba`
- **SHA-256**：`7d6deeaff1ba6e9542512a6a5936233af2623967b9eca7db50bacdcabb60f632`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #3（step 8，`body_torso_giant_fluffy_mask_calico_patch_b_final`）

```text
Refine Image 1 (calico patch mask B) using Image 2 (the fluffy white cat torso) for exact body contour and Image 3 (calico patch mask A) strictly as a non-overlap exclusion map so ZERO white pixels in the output overlap any white pixels in Image 3. Keep the completely uniform pure black #000000 background and keep ONLY the 3 pure white #FFFFFF fluffy fur-edged cloud patches (with soft downward/outward fur-strand feathering, no gray background, no body outline, no shadows, no face, no limbs, no tail, no text). Adjust the 3 patches from Image 1 as follows: (1) Move the top upper-right-chest patch HIGHER up into the upper chest right below the neck opening of Image 2 (spanning roughly 49% to 71% from left and 19% to 29% from top), making it a sleek horizontally-curved fluffy cloud patch strictly ABOVE Image 3's small mid-right patch (which sits at 31%–45% from top) so there is a clear black gap between them; (2) Shift the small center accent patch slightly LEFT and reshape it into a fresh, rounded organic cloud-like fluffy tuft (roughly 45% to 56% from left and 47% to 58% from top—dead-center slightly right), cleanly separated from all three patches in Image 3 and distinct in shape from Image 3's patches; (3) Keep the medium lower-left belly patch in the lower-left belly of Image 2, nudged slightly lower (roughly 19% to 47% from left and 58% to 84% from top) so it stays strictly below Image 3's upper-left patch and left of Image 3's lower-right patch. Total white area ~18%–28% of the torso. Pure #000000 black background and crisp #FFFFFF furry feathered patches only.
```

<a id="prompt-P28ccd1528dcf"></a>
#### P28ccd1528dcf — head__standard_round__mask_bicolor_tuxedo_v2（未綁定呼叫）

- **Prompt Key**：`P28ccd1528dcf`
- **SHA-256**：`28ccd1528dcf21c222754f6bea00b6b3b6cbcc175f888861692bccae77755a0e`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #4（step 5，`head__standard_round__mask_bicolor_tuxedo_v2`）

```text
Create a clean, production-grade black-and-white grayscale alpha mask strictly locked to the exact earless rounded cat head silhouette, size, proportions, and centered placement of the reference image. CRITICAL: DO NOT draw any ears—the top of the head must remain a smooth, round, earless arc matching the reference silhouette without exceeding its boundary. Make the entire outer background 100% pure solid black (#000000). Inside the exact head silhouette, paint a classic symmetrical bicolor tuxedo cat fur mask in uniform, solid pure white (#FFFFFF) with NO interior gray shading or shadows—the top forehead/crown cap and both left and right cheeks must be clean, solid #FFFFFF. In the center of the face, from the upper nose bridge (between the eyes) down to the mouth and bottom chin, leave a classic, cute, evenly sloped symmetrical inverted-V (chevron / Λ-shaped) pure solid black (#000000) cutout with smooth diagonal sides (not a narrow needle spire), connecting cleanly to the black background at the bottom chin. Both the outer head silhouette edge and the inner inverted-V boundary must feature soft pastel fur-strand feathered edges transitioning naturally from #FFFFFF to #000000, matching the fluffy fur texture of the reference. Strictly monochrome grayscale (#000000 and #FFFFFF with feathered fur-strand edges only); no colors, no outlines, no eyes, no nose, no mouth, no whiskers, and no cropping on the 1:1 square canvas.
```

<a id="prompt-Pa070d0bcb7d3"></a>
#### Pa070d0bcb7d3 — head__standard_round__mask_calico_patch_b（未綁定呼叫）

- **Prompt Key**：`Pa070d0bcb7d3`
- **SHA-256**：`a070d0bcb7d39867570ab32a48c74a741d37307522017200607a9929d85503a9`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #5（step 6，`head__standard_round__mask_calico_patch_b`）

```text
Edit Image 2 (mask_calico_patch_a.png) to create the complementary calico mask head__standard_round__mask_calico_patch_b on a 100% PURE SOLID BLACK (#000000) full canvas—ALL four corners and the entire outer background MUST remain 100% pure solid black (#000000), just like Image 2! Do NOT draw a white background outside the head!

CRITICAL RULES:
1. Reference Image 2 (mask_calico_patch_a.png) shows the exact visual format: a completely pure black (#000000) square canvas with floating pure white (#FFFFFF) fur-feathered patches. Erase/remove all existing white patches from Image 2 (turn all of Image 2's white areas into 100% pure black #000000 so there is ZERO overlap!).
2. Reference Image 1 (fur_base.png) defines the invisible earless round cat head boundary (NO EARS, smooth dome top). Every white pixel of the new patches must lie strictly INSIDE Image 1's round head boundary and never go outside it.
3. Draw 2 cute, complementary PURE WHITE (#FFFFFF) patches strictly on the RIGHT side of the head (where Image 2 was completely black), covering about 25%–30% of the face area total:
   - Patch 1 (upper-right temple patch): positioned strictly to the right of x=65% (well to the right of Image 2's top patch, leaving a clear black gap), nestled smoothly along the inside of the upper-right round head curve (roughly x=65%–89%, y=22%–48%).
   - Patch 2 (lower-right cheek patch): a soft rounded patch on the right cheek/outer jaw (roughly x=62%–90%, y=52%–79%), nestled smoothly inside the right cheek curve of Image 1.
4. Keep the entire left half, the center forehead, the center muzzle/nose area, the bottom chin, AND the entire outer canvas background 100% PURE SOLID BLACK (#000000).
5. Edges of the 2 white patches must have hand-painted soft pastel fur-strand feathering matching Image 2's exact brush texture.
6. NO ears, NO head outline visible against white, NO facial features, NO color, NO cropping.
```

<a id="prompt-Pfba8bf6e001f"></a>
#### Pfba8bf6e001f — body_torso_short_legs_mask_calico_patch_b_v1（未綁定呼叫）

- **Prompt Key**：`Pfba8bf6e001f`
- **SHA-256**：`fba8bf6e001fadba28c71ec6914ae0cac48af061030fddeed9bc6400e874e936`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #6（step 5，`body_torso_short_legs_mask_calico_patch_b_v1`）

```text
Create a 1024x1024 square grayscale/black-and-white alpha mask image for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso silhouette, position, scale, and proportions to the first reference image (body_torso__short_legs__fur_base.png), which is a low-center-of-gravity pear-shaped sitting cat torso with a flat-ish rounded bottom and no head, ears, limbs, or tail. Use the second reference image (calico_patch_a mask) as a strict exclusion zone: EVERY area that is white in the second reference image (the upper-left shoulder/chest patch, the mid-right shoulder patch, and the large lower-right hip/belly patch) MUST remain 100% pure black (#000000) in this output, with ZERO overlap. Paint 3 asymmetric organic cloud-like pure white (#FFFFFF) patches covering roughly 30% to 35% of the torso area ONLY inside the empty pure-black torso regions of the second reference image while staying strictly within the torso boundary of the first reference image: (1) a medium-large organic curved patch on the lower-left hip/flank (roughly 14%-43% horizontally, 57%-86% vertically, following the lower-left rounded hip contour of image 1 without touching image 2's upper-left or lower-right patches), (2) a medium organic patch on the upper-center to upper-right chest (roughly 45%-68% horizontally, 14%-28% vertically, inside the upper chest silhouette of image 1, cleanly above and right of image 2's upper-left patch and above image 2's mid-right patch), and (3) a small organic patch in the center-mid-right black gap (roughly 55%-64% horizontally, 37%-49% vertically, nestled between image 2's patches with clear black spacing around it). Leave ~30% of the torso area as pure black base shared by both masks. Match the exact brushwork and edge texture of the third reference image: 100% solid pure black (#000000) background, pure white (#FFFFFF) patch interiors with delicate hand-drawn pastel/colored-pencil fur-strand feathered soft edges fading naturally into pure black. Strictly NO hard geometric edges, NO outlines or contour lines, NO color, NO gray background, NO inverted colors, NO head, ears, legs, or tail, and NO clipping at canvas edges.
```

<a id="prompt-Pcc8aa39e6356"></a>
#### Pcc8aa39e6356 — body_torso_short_legs_mask_calico_patch_b_v3（未綁定呼叫）

- **Prompt Key**：`Pcc8aa39e6356`
- **SHA-256**：`cc8aa39e6356f21d58f4d33837289398788aaea9afcd66d06c0dedbb00f04227`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #7（step 9，`body_torso_short_legs_mask_calico_patch_b_v3`）

```text
Generate a 1024x1024 square grayscale/black-and-white alpha mask for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso boundary, scale, and position to Image 1 (body_torso__short_legs__fur_base.png). Use Image 2 (calico_patch_a) as an absolute, strict exclusion zone with ZERO pixel overlap and a visible pure-black margin separating all patches from Image 2's white patches (upper-left patch x:16%-54%, y:21%-52%; mid-right patch x:66%-81%, y:29%-47%; lower-right patch x:47%-88%, y:52%-86%). Paint 3 asymmetric organic multi-lobed cloud-like pure white (#FFFFFF) patches with delicate hand-drawn pastel/colored-pencil fur-strand feathered edges (matching the brushwork style of Image 3) on a 100% solid pure black (#000000) background, placed strictly in these 3 safe pure-black torso zones inside Image 1's silhouette: (1) Lower-left hip/flank patch strictly within x=13%-42%, y=56%-86% (hugging Image 1's rounded lower-left belly/hip contour, staying well below y=52% and well left of x=47%); (2) Upper-center-right chest/collar patch placed HIGHER in the upper torso, strictly within x=44%-66%, y=12%-23% on the left side and dipping down only on its right side to x=56%-64%, y=22%-29% (staying strictly inside Image 1's upper torso which starts at y=10%, and staying strictly ABOVE Image 2's upper-left patch and LEFT of Image 2's mid-right patch); (3) Small central-mid-right gap patch strictly within x=54%-64%, y=37%-48% (compact and centered in the black pocket between Image 2's three patches, staying strictly above y=49% so it never touches Image 2's lower-right patch, and strictly left of x=65%). Leave ~30% of the torso as shared pure-black base. No hard geometric edges, no outlines, no gray background, no colors, no head/ears/limbs/tail, no clipping.
```

<a id="prompt-P2d9ea4c86275"></a>
#### P2d9ea4c86275 — head__standard_round__mask_colorpoint_v2（未綁定呼叫）

- **Prompt Key**：`P2d9ea4c86275`
- **SHA-256**：`2d9ea4c86275eeeddfefabee291a402d49909b5dc632a3bc2bd564afefc397d1`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #8（step 6，`head__standard_round__mask_colorpoint_v2`）

```text
Generate a fresh 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% color saturation). Use the first image (head__standard_round__fur_base.png) as the exact position, scale, and outer silhouette guide for a standard round cat head, and use the second image (head__flat_face__mask_colorpoint.jpg) ONLY as a rendering style reference for the soft feathery fur-tuft alpha edges—do NOT copy the flat-face image directly. Paint a pure white (#FFFFFF) Siamese/Ragdoll colorpoint facial mask tailored to the rounder standard-round cat head proportions: a soft rounded diamond/oval center mask covering the nose bridge, muzzle, and rounded cheeks (slightly taller and more gently rounded in the forehead/nose-bridge center than the flat-face reference, tapering smoothly down over the muzzle/chin), with delicate radiating hand-drawn pastel-fur hair strokes fading smoothly into a completely uniform, pure solid flat black (#000000) background. Every white fur wisp must stay strictly inside the exact head silhouette of the first reference image with clean pure black margin around the outer contour, zero clipping at canvas edges, zero smudge artifacts in the black area, NO color, NO outlines, NO eyes, NO nose, NO mouth, NO ears, NO text, and NO checkerboard.
```

<a id="prompt-P229aeb293919"></a>
#### P229aeb293919 — head__square_muzzle__mask_calico_patch_a_final（未綁定呼叫）

- **Prompt Key**：`P229aeb293919`
- **SHA-256**：`229aeb293919b008a498fcd65e5ecb814d0b5e543e2489d332f0e110d67bc8db`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #9（step 8，`head__square_muzzle__mask_calico_patch_a_final`）

```text
Refine the grayscale calico patch mask in Image 2 so that EVERY fur strand of both pure white (#FFFFFF) patches stays strictly INSIDE the exact cat head silhouette boundary of Image 1, with zero protrusion beyond Image 1's outer fur contour. Specifically: 1) keep the overall placement, asymmetric 2-patch layout, pure #000000 background, and soft feathery fur-strand edges from Image 2; 2) gently tuck the lowest left tip of the upper-left patch slightly inward so it follows Image 1's inward-curving left cheek contour above y=55% without sticking past the lower-left edge; 3) gently tuck the right edge of the lower-right patch slightly inward between y=50% and y=70% so it hugs strictly inside Image 1's right cheek and square jaw silhouette without protruding past the right edge; 4) keep the upper-right forehead, lower-left cheek, and central muzzle 100% pure solid black (#000000). Output must be 100% pure solid black (#000000) background and pure white (#FFFFFF) patches with feathered fur edges—no grey head shadow, no outlines, no facial features, no color, no text.
```

<a id="prompt-Pa6ce84f62d35"></a>
#### Pa6ce84f62d35 — head__square_muzzle__mask_tabby_mackerel_final（未綁定呼叫）

- **Prompt Key**：`Pa6ce84f62d35`
- **SHA-256**：`a6ce84f62d35bd3fb984e22ca969e2136112dabf474358f626cc277af51016d6`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #10（step 8，`head__square_muzzle__mask_tabby_mackerel_final`）

```text
Refine the first image (head_square_muzzle_mask_tabby_mackerel_v2) so it keeps its exact Maine Coon square-muzzle cheek tuft width and inward-tapering lower cheek alignment matching the second image (head__square_muzzle__fur_base.png), while fixing the top crown edge to have natural soft fur-strand feathered tips matching the delicate fur-tip ending of the third image (head__chubby_round__mask_tabby_mackerel.png) instead of a hard clipped arc. Ensure the entire background and all non-stripe regions (including the lower muzzle, chin, and everything outside the head silhouette of the second image) are 100% pure solid black (#000000) with zero gray fog or background tint. Keep the pure white (#FFFFFF) symmetrical forehead M-mark, subtle fur-textured temple strokes, and 3 curved cheek stripes on each side cleanly feathered and strictly contained inside the head silhouette of the second image. Strictly NO outer outline stroke, NO hard clipped edge, NO facial features, NO ears, NO color, NO text.
```

<a id="prompt-P049d7e8e1aa9"></a>
#### P049d7e8e1aa9 — body_torso_normal_mask_calico_patch_b_v2（未綁定呼叫）

- **Prompt Key**：`P049d7e8e1aa9`
- **SHA-256**：`049d7e8e1aa9158bbcfadce3eedea50b1f871427df6f070c05a1692e44e5c5f3`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #11（step 7，`body_torso_normal_mask_calico_patch_b_v2`）

```text
Create a 1024x1024 pure black-and-white alpha mask image for a sitting cat torso (calico patch B), strictly aligned to the exact torso silhouette of Image 1, strictly avoiding ALL white areas of Image 2 (ZERO overlap with Image 2), and matching the hand-drawn fur-feathered brush style of Image 3.

STRICT NON-OVERLAP BOUNDARIES (compare Image 1 torso with Image 2 occupied patches):
In Image 2, three areas are ALREADY white: (A) upper-left shoulder down to a tip at ~56% height on the left, (B) a small upper-right shoulder sliver ending at ~31% height on the right, and (C) a large lower-right hip/belly patch starting at ~47% height on the right and curving down to ~39% width at the bottom.
You MUST paint white ONLY inside the remaining PURE BLACK gaps of Image 2 within Image 1's torso silhouette (~30%–35% total torso coverage, leaving ~30% of the central torso pure black in both masks):

1. Patch 1 (Lower-Left Belly & Hip): A medium-large organic cloud-shaped fur patch strictly in the LOWER-LEFT corner of Image 1's torso (from ~58% height down to ~90% height along the left and bottom-left curve, staying strictly BELOW Image 2's upper-left patch tip and staying strictly to the LEFT of Image 2's lower-right patch so it does not cross past ~38% horizontal at the bottom or ~47% horizontal at mid-belly).
2. Patch 2 (Mid-Upper Right Waist/Flank): A medium organic cloud-shaped fur patch tucked strictly into the RIGHT WAIST GAP between ~32% and ~47% height along the right contour of Image 1 (strictly BELOW Image 2's upper-right sliver and strictly ABOVE Image 2's lower-right hip patch, curving slightly inward toward the center-right waist without touching Image 2).
3. Patch 3 (Upper-Center Chest): A small organic cloud-shaped fur tuft in the upper-center chest gap (~18%–30% height, ~46%–59% horizontal), sitting cleanly between Image 2's upper-left patch and upper-right sliver, leaving a clear black margin around it and leaving the central mid-belly black.

COLOR & BRUSH STYLE (matching Image 3):
- 100% solid pure black (#000000) background everywhere outside the 3 white patches (no grey tones outside the patches, no torso outline, no neck shading).
- Pure white (#FFFFFF) patch interiors with delicate hand-drawn pastel / colored-pencil fur-strand feathered edges following the natural downward fur flow of Image 1.
- No hard geometric edges, no outlines, no color, no head, ears, limbs, paws, or tail, and no canvas edge cropping.
```

<a id="prompt-Pdfcbb9c3c5d4"></a>
#### Pdfcbb9c3c5d4 — body_torso__normal__mask_starry_rare_v3（未綁定呼叫）

- **Prompt Key**：`Pdfcbb9c3c5d4`
- **SHA-256**：`dfcbb9c3c5d4c48788db2408c523d121a5c20b462a7fc07b1ebec788e601fc77`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #12（step 8，`body_torso__normal__mask_starry_rare_v3`）

```text
Using the sitting cat torso in the reference image ONLY as an invisible spatial position and silhouette guide, generate a 100% pure pitch-black (#000000) square alpha mask image containing ONLY crisp white-to-light-gray starry markings inside the torso area. Completely remove the white background, completely remove the gray fur texture, and do NOT draw any torso silhouette fill, outline, or border. Keep the top neck oval area and the entire outer background 100% solid pitch black (#000000). Inside the exact narrower shoulder, upper chest, and upper-to-mid torso boundaries of the reference cat body (starting just below the neck oval around 22% from the top, gently widening along the sloped torso sides down to about 65% from the top, with the bottom 30% of the canvas mostly pure black), paint a delicate, airy storybook 'Starry Rare' pattern: (1) finely scattered tiny circular stardust freckle dots of varied small sizes (pinpoint specks to small round dots) with crisp bright white (#FFFFFF) centers and very subtle soft light-gray glow halos, organically denser along the left and right shoulder/chest curves and gently sparser toward the center chest and lower fade-out; and (2) exactly 5 mini 4-pointed storybook twinkle stars (classic four-pointed concave diamond sparkles) in varied small sizes, crisp pure white (#FFFFFF) with a gentle soft halo, asymmetrically balanced on the upper-left, upper-right, and mid-torso areas. Keep spacing crisp, airy, and uncrowded—never blurry or cloudy white fog. Strictly monochrome grayscale (#000000 to #FFFFFF), no color, no extra body parts, no edge clipping.
```

<a id="prompt-P12437070a3fb"></a>
#### P12437070a3fb — head__standard_round__mask_bicolor_tuxedo_v2（未綁定呼叫）

- **Prompt Key**：`P12437070a3fb`
- **SHA-256**：`12437070a3fba7d559f3207d1865176321dfa034fe89d725b561dd3b692355ca`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #13（step 9，`head__standard_round__mask_bicolor_tuxedo_v2`）

```text
Edit the reference image directly into a pure black-and-white grayscale 2D alpha mask while locking the EXACT earless rounded oval fur-ball silhouette, scale, proportions, and centered position of the reference image. CRITICAL: DO NOT ADD EARS — the top of the head must remain a completely smooth, continuous, earless rounded dome matching the reference silhouette pixel-for-pixel, with zero ear protrusions. Convert the white background outside the silhouette into 100% pure solid flat black (#000000). Fill the inside of the exact earless rounded head silhouette with flat pure solid white (#FFFFFF), EXCEPT carve out a classic symmetric inverted-V shaped (Λ) pure black (#000000) cutout in the lower-center face for a bicolor tuxedo cat pattern: the apex of the inverted V begins softly near the center nose-bridge area and flares cleanly outward and downward diagonally across the muzzle and mouth, reaching its widest span at the bottom chin edge (do NOT pinch inward at the bottom). The white region covers the smooth earless top dome of the head and wraps down both left and right outer cheeks in flat pure white (#FFFFFF) with no 3D shading or gray gradients. Both the outer head silhouette edge and the inner inverted-V edges must have soft hand-painted pastel fur-strand feathered transitions between #FFFFFF and #000000, with no hard geometric edges. Pure monochrome black and white only; strictly no ears, no eyes, no nose, no mouth, no whiskers, no line art, and no color.
```

<a id="integrity-summary"></a>
### 資料完整性核對摘要

- 原分組合計：**149** 筆（逐字證據 2 + 按名稱候選 80 + 既有總表定位 67 = 149）。
- 原分組索引的去重工具 Prompt：**118** 筆；SHA-256 與原文重算一致：**118** 筆，不一致：**0** 筆。
- 未綁定額外呼叫總計：**13** 筆。
- 既有總表定位附雜湊值：**67** 筆（58 筆沿用原紀錄，9 筆由文件補算）。

[回到總表](#top)
