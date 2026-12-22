<a id="top"></a>

# Phase B / C 美術與 UI 產圖 Prompt 總彙整技術文件

> **導覽與追溯：** [← 回到規格入口](README.md#phase-b) ｜ [參考圖集中目錄（`docs/art-references/`）](../art-references/README.md) ｜ [2D 美術管線規格書](PHASE-B-2D-ART-PIPELINE-SPEC.md) ｜ [手機 UI/UX 與桌面 App 跳台設計](PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md) ｜ [領養繁育 UX 規格書](SPEC-ADOPT-01-adoption-breeding-ux.md)
>
> **文件性質：** Phase B / C 美術與 UI 產圖 Prompt **單一最終確定版**（涵蓋全部現行有效定稿批次，版本基準：**Master PRD v2.1.33**，最後整編日期：**2026-12-19**）
>
> **路徑約定：** 本文件已移除所有本機絕對路徑；`docs/...` 與 `assets/...` 為本 Repo 相對路徑，`art-assets/...` 與 `tasks/...` 為內部交接目錄相對路徑。

---

## 一、盤點總覽與索引

本文件整編 `blissjoy/shinuan` 所有現行有效之美術與 UI 產圖（Image Generation）定稿批次（依批次由新到舊排列），逐字保留完整英文 Prompt、參考圖（Reference Anchors）與負面排除規則（Negative / Removal Rules）；已廢棄之舊版草案（例如 `#250` 舊 `batch-08`/`batch-09`）已由正式重繪版取代，不重複收錄。

| 章節 | 來源 Issue / 規格 | 狀態 | 主題與產出範圍 | Prompt 數量 |
| --- | --- | --- | --- | --- |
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
```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first image (head__standard_round__fur_base.png) as the exact position, scale, and outer head silhouette boundary without moving or resizing the head area, and match the exact alpha-mask style and soft feathery hand-drawn fur-tuft edge rendering of the second image (head__flat_face__mask_colorpoint.jpg). Depict a pure white (#FFFFFF) Siamese/Ragdoll colorpoint facial mask centered on the face (covering the nose bridge, muzzle, and inner cheeks as a soft rounded oval/diamond with a subtle soft muzzle tuft at the bottom center), smoothly feathering outward with delicate radiating hand-drawn pastel-fur hair strokes into a completely solid, flat pure black (#000000) background. The entire white mask and all its fur wisps must remain strictly inside the outer head silhouette of the first reference image, leaving clean pure black margin around the outer forehead, sides, and bottom head boundary. Strictly NO color, NO brown or grey outlines, NO eyes, NO nose, NO mouth, NO ears, NO text, NO noise in the black background, and NO checkerboard pattern.
```

- [x] **6-02 `batch-06/head__standard_round__mask_tabby_mackerel.png`**（`head__standard_round` × `mask_tabby_mackerel`｜v1 採用（前兩輪遇 HTTP 503，本輪第 1 次成功））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_tabby_mackerel.jpg`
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
```text
Create a pure black-and-white grayscale alpha mask image strictly locked to the exact earless rounded cat head silhouette, size, proportions, and centered placement of the reference image. CRITICAL: DO NOT draw any ears—keep the top of the head strictly smooth, round, and earless, matching the reference silhouette without exceeding its outer fur boundary. Convert the entire outer background to 100% pure solid black (#000000). Inside the exact head silhouette, render a classic symmetrical bicolor tuxedo cat fur mask in pure white (#FFFFFF): the top crown/forehead cap and both left and right outer cheek areas are pure solid white (#FFFFFF), while the central face area from the nose bridge down through the muzzle and chin forms a clean, symmetrical, natural-width inverted-V (chevron / Λ-shaped) pure solid black (#000000) region connected smoothly to the black background at the bottom chin. All edges—both along the outer head silhouette and along the inner inverted-V fur parting—must feature delicate, soft pastel fur-strand feathered edges transitioning smoothly between #FFFFFF and #000000, matching the fluffy fur texture of the reference. Strictly monochrome grayscale (#000000 and #FFFFFF with soft fur-feathered grayscale transitions only); absolutely no colors, no outlines, no eyes, no nose, no mouth, no whiskers, and no cropping on the 1:1 square canvas.
```

- [x] **6-04 `batch-06/head__standard_round__mask_calico_patch_a.png`**（`head__standard_round` × `mask_calico_patch_a`｜最終採用版（同輪第 2 次生成；早期初版後由本版覆寫））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`
```text
Create a pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly locked to the exact pixel silhouette, scale, and centered position of the earless round cat head in the reference image (head__standard_round__fur_base.png). CRITICAL RULES: 1) NO EARS—the head has a smooth rounded dome top with zero ears. Every single white pixel must stay strictly inside the exact convex outer contour of the reference round head shape, never extending 1 pixel outside it. 2) The background and all uncovered areas must be 100% PURE SOLID BLACK (#000000). 3) The patch areas must be PURE WHITE (#FFFFFF) in the center with soft, hand-drawn pastel fur-strand feathered edges (short delicate furry bristle wisps around the perimeter—no hard vector edges, no sharp pointed tails, no claw/swoosh shapes). 4) Pure grayscale only—NO color, NO outlines, NO facial features (no eyes, nose, mouth, or whiskers). 5) Calico Patch A design: paint a cute, natural, asymmetrical calico cat spot pattern covering about 30% to 35% of the face area. Place one plump, rounded, organic patch on the upper-left crown/forehead smoothly hugging the top-left curve of the reference head down toward the left temple/upper cheek, plus one smaller soft rounded organic spot on the outer left cheek just below it (or smoothly merging along the outer cheek), with the outer edges strictly matching the smooth convex curve of the reference head's left dome and cheek. Leave the entire right forehead, right cheek, center nose bridge, and chin completely pure solid black (#000000) for a complementary patch. Keep the exact same 1:1 framing and margins as the reference image with no cropping.
```

- [x] **6-05 `batch-06/head__standard_round__mask_calico_patch_b.png`**（`head__standard_round` × `mask_calico_patch_b`｜v1 採用（前輪遇 HTTP 429；後續重產嘗試未達標且遇 HTTP 429 未覆寫））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/batches/batch-06/head__standard_round__mask_calico_patch_a.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_b.jpg`
```text
Create a 1024x1024 square 2D game modular alpha mask texture for CALICO PATCH B (`head__standard_round__mask_calico_patch_b`). Strictly pure solid flat black background (#000000) everywhere outside the white mask patches. Draw ONLY two pure white (#FFFFFF) asymmetrical organic calico fur patches with soft, feathery, hand-drawn pastel-fur-strand edges, matching the exact painterly feathery fur-edge style and patch area ratio of the third reference image (`head__flat_face__mask_calico_patch_b.jpg`). Position and scale must align 100% identically with the cat head silhouette in the first reference image (`head__standard_round__fur_base.png`) without moving, scaling, or cropping, and every pixel of the white patches must stay strictly inside that head silhouette. Place the two white patches strictly in the complementary opposite corners so they NEVER overlap with the white patches in the second reference image (`head__standard_round__mask_calico_patch_a.png`): place one curved organic feathery patch on the upper-right temple/forehead region inside the silhouette, and place one organic feathery patch on the lower-left cheek region inside the silhouette, leaving a clear black gap between these patches and the areas occupied by Patch A as well as leaving the center muzzle/chin area black. Do NOT include any gray head base fur, do NOT copy Patch A, and do NOT draw any eyes, nose, mouth, ears, outlines, text, checkerboard, or colors. Strictly grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation).
```

- [x] **6-06 `batch-06/head__standard_round__mask_starry_rare.png`**（`head__standard_round` × `mask_starry_rare`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_starry_rare.jpg`
```text
Create a 2D game modular alpha mask texture on a 1:1 square canvas matching the exact style of the second reference image (head__flat_face__mask_starry_rare.jpg) and strictly pixel-locked in position, scale, and outer boundary to the cat head silhouette in the first reference image (head__standard_round__fur_base.png). Pure solid flat black (#000000) background across the entire canvas, with ONLY pure white (#FFFFFF) soft dreamy hand-drawn starry pattern elements: scattered tiny white star speckles, subtle soft pastel-fur-edged dust clusters, and several delicate soft-glowing four-pointed sparkle stars arranged across the forehead, upper brow, central bridge, and outer cheeks, naturally curving around two empty black eye-zone spaces and staying strictly inside the exact head silhouette of the first reference image without touching or overflowing the outer edge. Do NOT render the grey fur base, do NOT draw any head outline or border, do NOT draw eyes, nose, mouth, ears, text, or checkerboard. Strictly pure grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation, zero color).
```

###### 6A-2 胖圓英短臉（`head__chubby_round`｜英國短毛貓｜idx 7–12）

- [x] **6-07 `batch-06/head__chubby_round__mask_colorpoint.png`**（`head__chubby_round` × `mask_colorpoint`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_colorpoint.jpg`
```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first reference image (head__chubby_round__fur_base.png) as the exact 1:1 pixel-locked position, scale, and facial anatomy alignment guide for a chubby round British Shorthair cat head, and use the second reference image (head__flat_face__mask_colorpoint.jpg) as the exact visual style reference for a Siamese/Ragdoll colorpoint facial alpha mask. Depict ONLY a pure solid white (#FFFFFF) soft feathery colorpoint cat face mask covering the central facial zone—across the nose bridge, eye area, muzzle pads, chin, and extending partway into the plump chubby cheeks—shaped as a soft horizontal oval/diamond mask that stays strictly inside the cat head silhouette of the first reference image without touching or outlining the outer head border. The edges of the white mask must radiate outward with delicate hand-drawn pastel fur-tuft strokes and soft feathery blending that fade smoothly into a completely pure, solid, flat #000000 black background everywhere outside the mask. Do NOT draw the outer head silhouette, do NOT include any gray outer head halo, NO eyes, NO nose, NO mouth, NO ears, NO brown or colored lines, NO checkerboard, and NO text. Must align 100% identically in center position and scale with the facial features of the first reference image.
```

- [x] **6-08 `batch-06/head__chubby_round__mask_tabby_mackerel.png`**（`head__chubby_round` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_tabby_mackerel.jpg`
```text
Create a 1024x1024 2D game modular alpha mask asset (strictly grayscale black-and-white, #000000 to #FFFFFF, 0% color saturation) for a chubby round cat head mackerel tabby pattern. Use the first image (head__chubby_round__fur_base.png) strictly as the exact pixel-locked head silhouette, position, scale, and facial anatomy guide—do NOT draw the gray fur base or any outer head halo or outline, and keep all markings strictly inside its exact head silhouette with zero shifting or resizing. Match the exact rendering style of the second image (head__flat_face__mask_tabby_mackerel.jpg): pure solid flat black background (#000000) everywhere outside the markings, and pure white (#FFFFFF) soft feathery hand-drawn pastel-fur-tuft alpha stripes fading softly into black at the edges. Depict a classic mackerel tabby cat head mask tailored to the chubby round head proportions: a crisp symmetrical forehead "M" marking centered on the brow/forehead, subtle vertical/radiating crown stripes flowing softly toward the top of the forehead without clipping the silhouette edge, and gentle symmetrical radial cheek stripes curving outward and downward along the plump round cheeks on both sides. NO gray halo around the head, NO head silhouette outline, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard, NO colors.
```

- [x] **6-09 `batch-06/head__chubby_round__mask_bicolor_tuxedo.png`**（`head__chubby_round` × `mask_bicolor_tuxedo`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_bicolor_tuxedo.jpg`
```text
Create a 1024x1024 2D game modular alpha mask asset (grayscale black-and-white mask only) for a chubby round cat head bicolor tuxedo pattern, pixel-locked in exact position, scale, and lower silhouette to the first reference image (head__chubby_round__fur_base.png) and matching the exact artistic mask convention of the second reference image (head__flat_face__mask_bicolor_tuxedo.jpg).

- Background: Pure solid flat black (#000000) everywhere outside the white tuxedo mask area. Absolutely NO gray outer head silhouette, NO outer halo, NO shading outside the mask.
- White Mask Shape: Pure white (#FFFFFF) classic BICOLOR / TUXEDO cat head alpha mask covering the lower chin, lower puffy cheeks, muzzle, and tapering upward in a symmetric inverted-V shape between the eyes onto the lower nose bridge, exactly following the pattern convention of the second reference image while fitting and aligning 100% identically to the chubby round head shape and lower jaw curve of the first reference image without moving or resizing.
- Edge Quality: Soft, feathery, hand-drawn pastel-fur-tuft edges with fine delicate fur strands along the inverted-V diagonal slopes, central nose-bridge peak, and bottom curved contour, matching the delicate fur-tuft transitions of the second reference image and staying strictly inside the exact silhouette of the first reference image.
- Strict Color & Content Rules: Strictly grayscale black-and-white only (#000000 to #FFFFFF), 0% saturation, NO color tint, NO outlines, NO eyes, NO nose, NO mouth, NO whiskers, NO ears, NO text, NO checkerboard.
```

- [x] **6-10 `batch-06/head__chubby_round__mask_calico_patch_a.png`**（`head__chubby_round` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_a.jpg`
```text
Create a 2D game modular fur alpha mask asset (`head__chubby_round__mask_calico_patch_a`) strictly in pure grayscale black-and-white (`#000000` to `#FFFFFF`, 0% saturation). Use the exact chubby round cat head silhouette, position, and scale of Image 1 (`head__chubby_round__fur_base.png`) as a 100% pixel-locked boundary without moving, cropping, or resizing the head, and do NOT render the head base, face features, muzzle, nose, mouth, eyes, ears, outline, or gray outer halo. Instead, render ONLY the pure white (`#FFFFFF`) soft feathery hand-drawn pastel-fur-edged alpha mask for CALICO PATCH A on a completely pure solid flat black (`#000000`) background, directly following the exact style, brushstroke texture, area ratio, and layout convention of Image 2 (`head__flat_face__mask_calico_patch_a.jpg`): an asymmetrical organic feathered fur patch curving along the upper-left forehead/temple contour and a smaller organic feathered fur patch on the lower-right cheek contour, both hugging cleanly inside the exact outer fluffy contour of Image 1's chubby round head silhouette while leaving generous clean black (`#000000`) non-overlapping space on the upper-right forehead/temple, center muzzle, and lower-left cheek for calico patch B. Pure `#FFFFFF` solid white interior within the patches transitioning through delicate feathery fur-strand strokes to pure flat `#000000` black background everywhere else. Strictly monochrome black and white only, no color tint, no brown outline, no text, no checkerboard, no gray head silhouette halo.
```

- [x] **6-11 `batch-06/head__chubby_round__mask_calico_patch_b.png`**（`head__chubby_round` × `mask_calico_patch_b`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_calico_patch_a.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_b.jpg`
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
```text
A 1024x1024 pure black-and-white alpha mask image for a Rive cat head layer ('head__square_muzzle__mask_tabby_mackerel'). Strictly pixel-locked to the exact head position, width, height, and tufted Maine Coon square-muzzle silhouette of the first reference image (head__square_muzzle__fur_base.png), and rendered in the exact soft-feathered white fur-stroke mask style of the second reference image (head__chubby_round__mask_tabby_mackerel.png). Background is 100% pure solid black (#000000) everywhere outside the stripes, with zero gray background shading. Inside the exact silhouette of the first image's wider square-muzzle cat head (including the wider fluffy lateral cheek tufts), draw in pure bright white (#FFFFFF) with delicate natural fur-strand feathered edges: (1) a classic symmetrical mackerel tabby M-mark centered on the forehead, flanked by soft radiating temple fur-strand streaks curving along the upper crown contour without exceeding the head's top boundary; and (2) 3 graceful curved tabby cheek stripes on each side extending inward from the outer tufted cheeks toward the center, following the wider cheek curvature of the first reference image. The entire lower muzzle, nose area, and chin remain 100% pure solid black (#000000). Strictly NO color, NO outer outline or border line around the head, NO facial features (no eyes, nose, mouth), NO ears, NO text, and NO overflow outside the head silhouette of the first reference image.
```

- [x] **6-15 `batch-06/head__square_muzzle__mask_bicolor_tuxedo.png`**（`head__square_muzzle` × `mask_bicolor_tuxedo`｜v1 採用（本輪產出 v1/v2 兩版後比對採用首版））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_bicolor_tuxedo.png`
```text
Create a pure black-and-white alpha mask (1:1 square) for a bicolor tuxedo cat head pattern, pixel-locked in position, scale, and lower jaw contour to the broad square-muzzle Maine Coon cat head in the first reference image, while strictly matching the polarity, painterly fur-edge style, and pure black/white composition of the second reference image. The entire background, top of the head, forehead sides, and outer cheeks MUST be 100% pure solid black (#000000) with zero grey silhouette or ghosting. Only the lower-face inverted-V tuxedo blaze is painted in pure solid white (#FFFFFF): starting as a narrow, soft feathery fur point between the eyebrows at the center of the forehead, flaring smoothly downward and outward in a symmetrical inverted-V shape with delicate, feathery fur wisps along its diagonal edges to cover the broad square muzzle and wide chin, with the bottom edge of the white mask hugging the exact lower chin silhouette of the first reference image. Strictly NO outer head outline, NO grey fur body, NO eyes, nose, or mouth line art, NO color, NO text, NO border, and NO grey haze.
```

- [x] **6-16 `batch-06/head__square_muzzle__mask_calico_patch_a.png`**（`head__square_muzzle` × `mask_calico_patch_a`｜v2 採用（第 3 版 final 微調遇 HTTP 503））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_calico_patch_a.png`
```text
Generate a NEW 1024x1024 square grayscale alpha mask image (`calico_patch_a`) tailored specifically to the wide, square-muzzle Maine Coon cat head silhouette in Image 1. Use Image 1 ONLY as the exact spatial silhouette boundary so that every part of the white patches stays strictly inside Image 1's broad forehead, flared fluffy side cheek ruffs, and square lower jaw. Use Image 2 ONLY as a rendering style reference for the pure #000000 background and soft fur-strand feathered white #FFFFFF edges—DO NOT copy Image 2's exact patch shapes. Create TWO newly shaped, graceful asymmetric white (#FFFFFF) calico fur patches fitted to Image 1's square-muzzle geometry: 1) a larger organic curved patch hugging the upper-left forehead and sweeping down onto the left temple and left upper cheek tuft (roughly spanning upper-left forehead down toward the left eyebrow/temple area, following the broad crown and outward-flaring cheek fur of Image 1), and 2) a medium-sized organic patch on the right lower cheek and right side of the square jaw (following the right fluffy cheek ruff curve inward toward the right side of the square muzzle, without touching the central muzzle). Total white area should be about 22% to 26% of the cat head area. Leave the upper-right forehead, lower-left cheek, and central muzzle completely pure black. Background and all non-patch areas must be 100% solid pure black (#000000) with zero grey silhouette shadow, zero outlines, zero facial features, zero color, and zero text.
```

- [x] **6-17 `batch-06/head__square_muzzle__mask_calico_patch_b.png`**（`head__square_muzzle` × `mask_calico_patch_b`｜v3 採用（先驅嘗試遇 HTTP 429；本輪經 3 次迭代至第 3 版採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__square_muzzle__mask_calico_patch_a.png`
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
```text
A 1024x1024 square grayscale alpha mask on a 100% pure black (#000000) background, strictly conforming to the exact silhouette, proportions, position, and scale of the normal-build sitting cat torso in the first reference image (body_torso__normal__fur_base.png), using the hand-drawn pastel and colored-pencil fur-stroke style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). Notice the first reference torso is taller and slimmer with smoothly rounded upper shoulders (no pointed tips or horn-like corners at the top) and a gentle pear-shaped lower body. Paint pure white (#FFFFFF) softly curved parallel mackerel tabby stripes along both sides of the torso, the smoothly rounded upper shoulders, upper back rim, and flanks, tapering into delicate feathered fur hairlines as they fade naturally toward the belly and chest. Keep the central chest, central belly, and the neck socket area dark/pure black (#000000), with only very subtle faint fur wisps on the upper chest ruff edge. No solid white outline around the body—only feathered stripe ends forming the silhouette edge cleanly inside the bounds of body_torso__normal__fur_base.png. Strictly pure black and white/grayscale only, no hard vector edges, no color, no head, no ears, no limbs, no tail, no eyes, and no edge cropping.
```

- [x] **6-20 `batch-06/body_torso__normal__mask_bicolor_tuxedo.png`**（`body_torso__normal` × `mask_bicolor_tuxedo`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_bicolor_tuxedo.jpg`
```text
Edit the first reference image (body_torso__normal__fur_base.png) into a 1024x1024 grayscale black-and-white alpha mask for a bicolor tuxedo cat's white chest bib and belly patch, adopting ONLY the fur-stroke mask style of the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg) while strictly reshaping the mask to fit well INSIDE the slimmer, narrower pear-shaped normal cat torso of the first reference image. Do NOT copy the wide chubby silhouette of the second reference. Alignment rules based strictly on the first reference (body_torso__normal__fur_base.png): 1) Background and the entire outer silhouette margin—including the oval neck opening at the top, the slim left and right shoulders, the outer sides, and the lower rim of the torso—must be 100% solid pure black (#000000). 2) The pure white (#FFFFFF) chest bib begins cleanly along the lower front curve of the neck opening (around 22% down from the top, narrower than the second reference so it does not protrude past the slim upper torso shoulders), forms a narrower upper chest tuft (staying strictly inside the middle 40% width at chest height), and smoothly widens downward into an organic pear-shaped mid-belly patch (staying well inside the wider lower torso so generous pure black margins remain on both sides and along the bottom edge). 3) All edges of the white bib and belly patch must have delicate, hand-drawn colored-pencil / pastel feathery fur strands radiating smoothly into the pure black background, matching the fur grain direction of the first reference and the high-contrast black-and-white alpha mask texture of the second reference. Strictly monochrome black and white only, no color, no outlines, no geometric edges, no head, ears, limbs, or tail, and no cropping.
```

- [x] **6-21 `batch-06/body_torso__normal__mask_calico_patch_a.png`**（`body_torso__normal` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_a.jpg`
```text
A 1:1 square black-and-white alpha mask image for a seated cat's standard torso calico fur patch A, strictly following the exact torso silhouette, position, proportions, and placement of the first reference image (the light gray seated cat torso on white) and matching the exact artistic style, dry-brush pastel and colored-pencil fur-strand texture, and feathered edges of the second reference image (white organic fur patches on pure black). Background must be 100% solid pure pitch black (#000000) everywhere, including all unpatched regions of the torso. Inside ONLY the exact torso boundary of the first reference image, render 2 to 3 asymmetrical, organic cloud-like pure white (#FFFFFF) fur patches covering about 30% to 35% of the torso area: one medium organic patch along the upper-left shoulder and chest side, one small narrow fur-tuft patch along the upper-right shoulder edge, and one larger curved organic patch along the lower-right hip and flank. All patches must hug and align cleanly inside the narrower pear-shaped silhouette of the first reference image without spilling outside it, leaving large pure black areas in the middle chest, lower-left, and top neck region for complementary patches. Edges of every white patch must have delicate, hand-drawn pastel/colored-pencil fur-strand feathering flowing downward along the body contour, with subtle fine hair-strand wisps inside the white patches just like the second reference image. Strictly no torso outline stroke, no gray shading on the background or unpatched torso, no hard geometric edges, no color, no head, no ears, no paws, no legs, no tail, and no cropping at the image edges.
```

- [x] **6-22 `batch-06/body_torso__normal__mask_calico_patch_b.png`**（`body_torso__normal` × `mask_calico_patch_b`｜v1 採用（v2 遇 HTTP 429 未完成））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`intermediate/body_torso_normal_mask_calico_patch_a_1796995777117.jpg`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_b.jpg`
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
```text
Create a new 1:1 square grayscale black-and-white alpha mask for a slender/normal-build sitting cat torso ('Starry Rare' mask), strictly fitted inside the exact narrower bell-shaped torso silhouette of the FIRST reference image (body_torso__normal__fur_base.png). Use ONLY the rendering style and brush feel of the SECOND reference image (body_torso__chubby__mask_starry_rare.jpg)—do NOT copy its wide chubby shape or exact star coordinates. Align strictly to the first reference's narrower shoulders and chest: keep the top neck opening area (top 20% of canvas) completely black and empty, keep the stardust strictly inside the narrower sloped shoulder contour (roughly central 40% to 55% width across the upper chest and shoulders, softly curving inward at the top shoulders rather than flaring into tall peaks, and tapering gracefully down across the mid-torso sides without extending past the fur edge or down to the very bottom). Background must be 100% pure pitch black (#000000) with ZERO gray silhouette fill, ZERO outline strokes, and ZERO color. Paint only pure white (#FFFFFF) fading softly to light gray and black: a fresh, airy scattering of tiny circular stardust freckles of varying sizes with soft subtle halos, plus 5 mini 4-pointed storybook sparkle stars of varied sizes (with crisp white centers and gentle glow) positioned organically across the left and right shoulders and upper-mid chest. Ensure breathable spacing—never crowded or foggy—and strictly no head, ears, limbs, tail, or edge clipping.
```

###### 6B-2 曼赤肯短腿身形（`body_torso__short_legs`｜曼赤肯｜idx 24–28）

- [x] **6-24 `batch-06/body_torso__short_legs__mask_tabby_mackerel.png`**（`body_torso__short_legs` × `mask_tabby_mackerel`｜v3 採用）
  - **參考圖（`ImagePaths`）：** `intermediate/body_torso_short_legs_mask_tabby_mackerel_v2_1797009871100.jpg`、`art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_tabby_mackerel.jpg`
```text
Refine the alpha mask in the first image (v2) while strictly keeping the exact outer silhouette, scale, width, center position, top neck opening, and wide low-center-of-gravity pear-shaped seated torso contour of the first and second images (short_legs torso). Do NOT copy the narrower torso shape of the third image; ONLY adopt the third image's softer hand-drawn pastel and colored-pencil fur-tuft brushwork and smooth continuous stripe flow. Remove the artificial inner vertical seam/ridge inside the flanks of the first image so that each white (#FFFFFF) mackerel tabby stripe flows as one single, continuous, gently curved band from the outer shoulder and flank edge inward, tapering smoothly and dissolving naturally into soft feathered fur wisps toward the black center chest and belly. Keep the background 100% pure solid black (#000000), the center chest and belly clean black with only subtle delicate fur feathering along the edges, no outline stroke, no hard vector edges, no color, no head, no limbs, no tail, and no cropping.
```

- [x] **6-25 `batch-06/body_torso__short_legs__mask_bicolor_tuxedo.png`**（`body_torso__short_legs` × `mask_bicolor_tuxedo`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_bicolor_tuxedo.jpg`
```text
Create a 1024x1024 pure black-and-white alpha mask for the short-legged sitting cat torso (body_torso__short_legs). CRITICAL: You MUST reshape the white mask silhouette to strictly fit inside and align with the FIRST reference image's compact, wide-bottomed pear-shaped sitting torso (body_torso__short_legs__fur_base.png). Do NOT reuse the tall, narrow hourglass shape or high horned top tips of the second reference image; use the second reference image ONLY for its hand-drawn pastel/colored-pencil feathered fur brushstroke texture and pure #000000 / #FFFFFF palette. Exact alignment to the FIRST image: 1) At the top, keep the entire oval neck opening (top 10% to 23% height) completely pure black (#000000); the white bib starts right below the curved front lip of the neck opening at around 23% from the top, spanning only the central chest width (NO tall side horns reaching up). 2) Across the upper chest (23% to 50% height), the white bib stays narrower than the first image's upper shoulders so generous pure black margins remain on the left and right shoulders/back. 3) Across the lower belly (50% to 87% height), the white patch widens into a broader, plumper, low-center-of-gravity rounded belly shape matching the wide lower curve of the first image, while still leaving a clear pure black border along both outer lower sides and along the bottom rim (ending cleanly around 87% height, well inside the canvas). 4) Pure solid #000000 black background, pure #FFFFFF white core, with organic hand-drawn directional fur-strand feathered edges in pastel/pencil texture fading softly into black. No outlines, no gray background, no head, ears, legs, or tail.
```

- [x] **6-26 `batch-06/body_torso__short_legs__mask_calico_patch_a.png`**（`body_torso__short_legs` × `mask_calico_patch_a`｜v3 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_a.jpg`
```text
Generate a fresh, original 1024x1024 black-and-white alpha mask image (mask_calico_patch_a) specifically aligned to the sitting short-legged cat torso silhouette in Image 1. Use Image 2 strictly for the hand-drawn pastel and colored-pencil fur-feathering brush texture and pure black/white mask look—invent completely NEW organic cloud-like patch shapes rather than copying the exact heart-lobed or crescent shapes from Image 2. Keep the entire background 100% solid pure black (#000000) with zero grey torso, zero neck circle, and zero outlines. Strictly inside the pear-shaped, narrow-shouldered, wide-bottomed torso silhouette of Image 1, draw 3 asymmetric pure white (#FFFFFF) organic cloud patches covering approximately 30% to 35% of the torso's area: (1) a soft irregular rounded cloud patch on the left shoulder and upper-left chest (staying clearly below the neck opening and well inside Image 1's left shoulder contour, roughly 23% to 52% down from the top), (2) a small soft teardrop-cloud fur patch on the mid-right upper flank (well inside the right torso edge, roughly 28% to 42% down from the top), and (3) a plump, softly scalloped organic cloud patch covering the wide lower-right hip and side of the low-slung belly (staying strictly inside Image 1's wide lower-right curve and stopping cleanly above the bottom edge, roughly 52% to 88% down from the top). Leave generous solid black (#000000) space across the center chest, lower-left belly, and upper-right area for complementary patch B. All patch borders must feature natural, soft hand-drawn colored-pencil fur-strand feathering following the downward-and-outward fur direction of Image 1, with light wispy fur strokes inside. No hard edges, no color, no grey background, no outlines, no head, ears, legs, or tail, and no canvas edge clipping.
```

- [x] **6-27 `batch-06/body_torso__short_legs__mask_calico_patch_b.png`**（`body_torso__short_legs` × `mask_calico_patch_b`｜v2 採用（v3 遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`intermediate/body_torso_short_legs_mask_calico_patch_a_v3_1797009903246.jpg`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_b.jpg`
```text
Generate a 1024x1024 square grayscale/black-and-white alpha mask for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso boundary, scale, and position to Image 1 (body_torso__short_legs__fur_base.png). Use Image 2 (calico_patch_a) as an absolute exclusion mask: EVERY pixel that is white in Image 2 MUST be 100% pure black (#000000) here with a clear black gap between all patches—ZERO overlap with Image 2's upper-left patch (x:16%-54%, y:21%-52%), mid-right patch (x:66%-81%, y:29%-47%), or lower-right patch (x:47%-88%, y:52%-86%). Do NOT copy the patch shapes from Image 2 or Image 3; only borrow the hand-drawn pastel fur-edge brushwork style from Image 3. Paint exactly 3 fresh, asymmetric, multi-lobed organic cloud-shaped pure white (#FFFFFF) patches covering ~30%-35% of the torso inside Image 1's silhouette, placed strictly within these 3 empty pure-black zones: (1) Lower-left hip/flank patch strictly inside x=14%-42%, y=57%-86% (hugging Image 1's rounded lower-left hip curve while staying well below y=52% and well left of x=47%); (2) Upper-center-right chest patch strictly inside x=45%-65%, y=13%-24% with a small lower-right lobe dipping only to x=56%-63%, y=24%-31% (well inside Image 1's upper torso, staying cleanly above and right of Image 2's upper-left patch and left of Image 2's mid-right patch); (3) Small central-mid-right gap patch strictly inside x=54%-63%, y=39%-49% (comfortably separated by pure black from all three patches of Image 2). Leave ~30% of the torso as shared pure-black base. Background must be 100% solid pure black (#000000), patch cores pure white (#FFFFFF) with delicate hand-drawn fur-strand feathered edges. No hard geometric shapes, no outlines, no gray background, no colors, no head/ears/limbs/tail, no canvas-edge clipping.
```

- [x] **6-28 `batch-06/body_torso__short_legs__mask_starry_rare.png`**（`body_torso__short_legs` × `mask_starry_rare`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`
```text
Create a pure black-and-white grayscale alpha mask image matching the exact 1:1 framing and torso placement of the reference image. Completely remove the cat torso, fur, neck opening, and white background, leaving a 100% solid pure black (#000000) background across the entire canvas with zero gray fog, zero outlines, zero silhouette lines, and zero color. Using the reference seated cat torso strictly as an invisible containment guide, place starry markings strictly inside the interior of the chest, shoulders, and upper-middle torso—staying strictly below the neck opening and maintaining a generous 8% inner safety margin away from the outer shoulder and torso boundaries on all sides. The markings consist only of: (1) delicate, soft-edged round storybook stardust freckle dots in varying tiny sizes (soft light-gray to crisp white #FFFFFF, clean and distinct, not muddy or foggy), arranged with natural asymmetric balance across left and right chest/upper-torso areas, and (2) 5 varied-size miniature four-pointed storybook twinkle stars in pure white (#FFFFFF) with a gentle, clean localized radial glow fading smoothly into pure #000000 black. Keep the spacing airy and uncrowded with no large white haze. Strictly monochrome black and white grayscale only. Strictly no head, no ears, no limbs, no tail, no fur strokes, no outlines, and no edge clipping.
```

###### 6B-3 大型蓬鬆布偶身形（`body_torso__large_fluffy`｜布偶貓｜idx 29–33）

- [x] **6-29 `batch-06/body_torso__large_fluffy__mask_tabby_mackerel.png`**（`body_torso__large_fluffy` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
```text
Create a 1:1 square black-and-white alpha mask image for a mackerel tabby cat torso pattern, strictly aligned to the exact silhouette position, scale, and outer contour curvature of the large fluffy cat torso in the reference image. Replace the entire background and torso base completely with a solid, completely uniform pure black (#000000) background—do NOT draw any gray torso shape, NO body outline or contour border, NO shading, NO gradients, and NO neck opening oval. Only draw the mackerel tabby stripe markings in pure white (#FFFFFF) with soft, delicate feathery hand-painted fur-stroke edges that blend smoothly into the pure black background. Paint 6 to 7 pairs of natural, slightly organic, roughly symmetrical tabby stripes curving inward from the left and right outer sides of the reference torso silhouette, arcing gently to wrap around the plump fluffy sides toward the front. Leave a wide, continuous pure black (#000000) gap down the center chest and belly so the left and right stripes never connect across the middle. The stripes must follow the reference torso's fluffy outer edge and fur direction, tapering cleanly near the top shoulder/neck area and bottom rounded curve well inside the canvas margins, never touching the edges of the image. Do not include any cat head, face, ears, legs, paws, tail, or text.
```

- [x] **6-30 `batch-06/body_torso__large_fluffy__mask_bicolor_tuxedo.png`**（`body_torso__large_fluffy` × `mask_bicolor_tuxedo`｜v3 採用（同輪第 3 次迭代後採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, center, and scale to the large fluffy cat torso in the reference image. The entire background and outer body areas MUST be completely uniform pure solid black (#000000) with zero gray tint, zero outer silhouette outline, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking in the center is pure solid white (#FFFFFF): a classic, plump, soft inverted-pear / bib-shaped white chest and big belly patch that is noticeably narrower at the upper chest and smoothly tapers outward downward into a wide, full, rounded lower belly (continuous pear silhouette with NO pinched waist, NO boxy shoulders, and NO raised upper corner peaks). At the top collar just below the reference torso's neck hollow, the upper edge is narrower and gently curved with only a slight, soft shallow concave dip in the middle, leaving wide, balanced pure black (#000000) areas on both the left and right shoulders and side flanks to represent the dark outer coat. The broad, rounded bottom of the white belly aligns cleanly and hugs smoothly along the bottom curve of the reference torso without clipping or touching the bottom canvas edge. All edges feature delicate, natural, soft feathery long-hair fur strokes tapering into pure #000000 black, matching the fine fluffy fur texture of the reference image. No cat face, no head, no limbs, no tail, no outlines, and no text.
```

- [x] **6-31 `batch-06/body_torso__large_fluffy__mask_calico_patch_a.png`**（`body_torso__large_fluffy` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
```text
A pure black and white 1:1 square grayscale alpha mask image aligned strictly to the exact position, scale, and pear-shaped silhouette of the large fluffy cat torso in the reference image, but WITHOUT showing the torso itself, WITHOUT any outline, WITHOUT any gray body fill, and WITHOUT any shading. The entire canvas background and all non-patch areas of the body are 100% uniform flat pure solid black (#000000). Inside the invisible torso silhouette boundaries from the reference image, draw ONLY 3 completely separate, non-touching pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy long-fur feathered brush edges following the downward-and-outward fur direction of the reference torso: (1) one medium-sized fluffy white patch on the upper-left shoulder / upper-left flank area inside the torso; (2) one larger fluffy white patch on the lower-right belly / lower-right flank area inside the torso; (3) one smaller accent fluffy white patch on the upper-middle-right area inside the torso. The three white patches together cover about 25% to 35% of the torso area, leaving wide pure black (#000000) empty regions on the upper-center, top-right, center, and lower-left belly. Strictly no torso outline, no gray background, no drop shadow, no gradients outside the soft fur-feathered edges of the 3 white patches, no cat head, no face, no limbs, no tail, and no text.
```

- [x] **6-32 `batch-06/body_torso__large_fluffy__mask_calico_patch_b.png`**（`body_torso__large_fluffy` × `mask_calico_patch_b`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`、`intermediate/body_torso_large_fluffy_mask_calico_patch_a_1797039520108.jpg`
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
```text
Create a 1:1 square black-and-white alpha mask image based on the spatial silhouette and proportions of the large fluffy cat torso in the reference image. Do NOT render the cat torso, fur, gray shading, silhouette fill, or any outline at all—use the reference torso purely as an invisible safe boundary. The entire background and canvas must be 100% uniform, solid pure black (#000000), with zero gray haze, zero fog, zero gradients, and zero contour lines. Strictly inside the central chest and belly zone of the reference torso (keeping a generous safe inset margin away from the neck opening at the top and the outer fur edges), place a sparse, delicate, ethereal constellation pattern in pure white (#FFFFFF): exactly 4 to 5 small, refined, delicate four-pointed sparkles/stars with tiny, subtle soft halos, accompanied by about 12 to 16 tiny circular glowing star dots of varying small sizes. Keep the arrangement airy, sparse, elegant, and balanced across the chest and lower belly area, never crowded or dense. No cat face, no head, no limbs, no tail, no moon, no text, no frame, no outlines, and no gray background patches—only crisp, luminous pure white stars and tiny dots floating on an absolute pure black (#000000) background.
```

###### 6B-4 巨型蓬鬆緬因身形（`body_torso__giant_fluffy`｜緬因貓｜idx 34–38）

- [x] **6-34 `batch-06/body_torso__giant_fluffy__mask_tabby_mackerel.png`**（`body_torso__giant_fluffy` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
```text
A 1:1 square pure black-and-white alpha mask image strictly aligned to the silhouette position, scale, and wide fluffy proportions of the cat torso in the reference image. Entire background and all non-stripe areas (including the center chest, belly, neck area, and spaces between stripes) are completely flat, uniform pure solid black (#000000) with zero gray fill, zero body silhouette outlines, zero shading, and zero gradients. Only the mackerel tabby stripe pattern is painted in pure white (#FFFFFF), featuring 6 to 7 pairs of soft, slightly curved organic mackerel tabby stripes extending inward from the left and right outer contour boundaries of the giant fluffy torso. The stripes wrap gently around the wide fluffy flanks symmetrically with natural hand-drawn fur variation, ending with delicate soft feathery fur stroke edges pointing inward toward the center. A wide, unbroken pure black (#000000) gap remains down the center chest and belly so left and right stripes never connect. The top neck region and bottom base stay strictly inside the reference torso boundaries with generous pure black margin around the canvas edges and no clipping. No cat head, face, limbs, tail, gray body silhouette, outline strokes, or text.
```

- [x] **6-35 `batch-06/body_torso__giant_fluffy__mask_bicolor_tuxedo.png`**（`body_torso__giant_fluffy` × `mask_bicolor_tuxedo`｜v2 採用（同輪第 3 次生成））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
```text
A 1:1 square pure black-and-white grayscale alpha mask image strictly aligned in position, scale, and proportions to the giant fluffy cat torso in the reference image (no head, no face, no limbs, no tail, no text). The entire background and all outer body regions are completely uniform pure black (#000000) with zero gray background, zero gradients, and zero body outline lines. Centered inside the torso silhouette is ONLY a single symmetrical pure white (#FFFFFF) tuxedo-cat chest-and-belly fur patch shaped like a soft, full inverted pear / bib (narrower at the upper chest and generously wide across the plump lower belly): at the top below the reference neck collar (around 20% from the top), the upper edge has a gentle concave dip leaving a dark black neck collar rim above it, with softly rounded upper chest corners (do NOT make sharp upward-pointing horns or vest straps at the top); the upper chest stays narrower (leaving generous pure black shoulder fur on both left and right sides), then swells smoothly outward into a large, plump, rounded white belly (leaving clear pure black side flanks on both left and right sides of the torso), and ends in a broad, softly rounded bottom curve that hugs the lower edge of the reference torso without clipping. Every edge of the white patch is finished with fine, delicate, soft feathery long-fur strokes tapering cleanly into the pure black (#000000) background, with a solid pure white (#FFFFFF) interior.
```

- [x] **6-36 `batch-06/body_torso__giant_fluffy__mask_calico_patch_a.png`**（`body_torso__giant_fluffy` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
```text
A clean 1:1 square black-and-white grayscale alpha mask image based strictly on the exact torso silhouette position, scale, and proportions of the fluffy cat torso in the reference image. The entire background and all non-patch areas must be completely uniform, flat, pure solid black (#000000) with zero grey tint, zero body outline, zero contour lines, zero shading, and zero gradients. Remove all of the reference torso's grey fur texture, neck opening, and outer outline—do not show the body silhouette itself. Strictly within the invisible bounds of the reference torso's contour, paint exactly 3 separate, independent, pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy, feathered long-fur edges fading gently into the pure black background: (1) one medium-sized patch on the upper-left shoulder and upper-left flank, (2) one larger patch on the lower-right belly and lower-right flank, and (3) one smaller accent patch on the upper-middle-right chest/side area. The 3 white patches together cover only about 25% to 35% of the torso area, leaving wide, clean pure black (#000000) gaps in the upper-center, top-right, center, and lower-left belly. No cat head, no face, no limbs, no tail, no text, no gray body background, only pure white soft-fur-edged patches on a completely flat #000000 black background.
```

- [x] **6-37 `batch-06/body_torso__giant_fluffy__mask_calico_patch_b.png`**（`body_torso__giant_fluffy` × `mask_calico_patch_b`｜v2 採用（第 3 版 final 遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`、`intermediate/body_torso_giant_fluffy_mask_calico_patch_a_1797039906632.jpg`
```text
Create a 1:1 square black-and-white alpha mask image for a giant fluffy cat torso's calico patch layer B. Use Image 1 (white fluffy cat torso) strictly for exact body contour, scale, and downward-flowing long fur direction. Use Image 2 ONLY as a strict exclusion map: DO NOT copy Image 2's patches, and DO NOT place any white pixels anywhere that Image 2 already has white pixels. Pure uniform solid black #000000 background only (no gray background, no body outline, no shadows, no gradients, no face, no head, no limbs, no tail, no text). Draw ONLY 3 separate, independent, irregular organic cloud-like patches in pure white #FFFFFF with soft, fine, fluffy long-fur feathered edges (soft fluffy fur-edge patches), strictly inside Image 1's torso contour and completely non-overlapping with Image 2: (1) Lower-left belly: one medium-sized fluffy irregular cloud patch positioned in the lower-left belly area (roughly 20% to 48% from left, 58% to 85% from top), staying strictly below Image 2's upper-left patch and cleanly left of Image 2's lower-right patch; (2) Upper-center / slightly upper-right chest: one small-to-medium horizontally-angled organic fluffy cloud patch tucked high on the upper chest just below the neck rim (roughly 48% to 70% from left, 20% to 30% from top), staying strictly ABOVE Image 2's small mid-right patch (which starts at ~31% from top) and to the right of Image 2's upper-left patch; (3) Center slightly right accent: one smaller rounded organic fluffy accent patch tucked into the empty center pocket (roughly 46% to 56% from left, 47% to 57% from top), cleanly separated from all three patches in Image 2 with natural black gaps around it. Total white area of the 3 patches should be ~18% to 28% of the torso. Pure #000000 black background and #FFFFFF white fur-edged patches only.
```

- [x] **6-38 `batch-06/body_torso__giant_fluffy__mask_starry_rare.png`**（`body_torso__giant_fluffy` × `mask_starry_rare`｜**v2 最終採用，已通過 PO 驗收**）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
  - **後製與版本迭代說明（`v1` → `v2`）：** `1024×1024 RGBA`（`BP=16`、`nz=2697 (0.26%)`、`overflow=0`）；初版 `v1` 星點過於集中下腹呈月牙形故捨棄，`v2` 明確劃分上中胸（`y: 28%–52%, x: 35%–65%`）與中腹（`y: 52%–78%, x: 30%–70%`）雙區配置，均衡疏朗且零溢邊。
```text
Create a 1:1 pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy large gray patches, NO fur texture, and NO body outline or contour lines whatsoever. Distribute the white (#FFFFFF) starry pattern gracefully across BOTH the upper-central chest area (from 28% to 52% from top, 35% to 65% horizontally) AND the central belly area (from 52% to 78% from top, 30% to 70% horizontally) of the reference fluffy cat torso, keeping a safe inward margin from the neck opening and outer fur edges. Place exactly 5 delicate, small pure white four-pointed sparkle stars with very subtle soft white glow/rays, well-spaced across both the chest and belly (for example, 2 on the chest and 3 across the mid-to-lower belly), plus about 14 tiny circular white shimmer dots of varying small sizes scattered sparsely and airily throughout the chest and belly. Keep the whole composition sparse, clean, balanced, and dreamy, never dense or cluttered. Do NOT draw any cat body, fur, outline, face, head, limbs, tail, moon, text, or border.
```

---

Refs `#165`、`#179`、`#120`

---

<a id="sec-165"></a>

## 八、#165｜Phase B/C 美術素材分批產圖通用鐵律與第 1～5 批（`SHINUAN-ART-BATCH-01`）

- **來源 Issue：** [#165](https://github.com/blissjoy/shinuan/issues/165)（狀態：`OPEN`）
- **說明：** Issue 主文包含每批產圖必讀「通用操作鐵律」，以及第 5 批（`batch-05`）共 21 組完整 Prompt（新頭型 A/B × 6、新體型 A/B × 8、曼赤肯短腿前後肢 A/B × 4、Phase C 表情線稿 × 3）。第 1～4 批為進度清單（未於本 Issue 貼出個別 Prompt）。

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
```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing classic domestic shorthair / American Shorthair cat HEAD fur base (gently rounded classic cat face silhouette, slightly sleeker and less wide/flat-cheeked than Ref B's chubby Exotic head, soft natural chin contour), matching the soft hand-drawn colored-pencil and dry-pastel fur brush texture of Ref A and Ref B. STRICT ANATOMY EXCLUSIONS: Include ONLY the fluffy head silhouette with soft pastel fur shading and gentle cheek volume. COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```
- [x] **5A-1-B `batch-05/head__standard_round__linework.png`**（上傳 `Ref A` ＋ `5A-1-A`）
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
