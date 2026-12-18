# batch-06 美術素材完整 Prompt 紀錄（38 張）

- **整理時間：** 2026-12-12 09:56（台北時間）；**最後更新：** 2026-12-12 10:04（台北時間）
- **整理者：** Gemini（Antigravity 子代理）｜模型 `gemini-4-hydrogen-tiered-high`
- **清冊來源：** `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-06\queue.json`
- **撈取覆蓋率：** 38 / 38 張 `done`（`0` pending），全部皆自本機對話逐字稿（`transcript.jsonl` / `transcript_full.jsonl`）實際 `generate_image` 呼叫還原，無捏造或遺漏。

## 來源與目的

- 承接 `#165`（第 1～5 批美術素材產圖）與 `#179`（Batch 01–05 入庫整合），依 PO 指示記錄 **`batch-06` 全部 38 張花色遮罩（`mask_*`）之實際產圖清單、狀態與完整原始 Prompt**。
- **規格依據：** `Master PRD v2.1.32`（§3.1、§4.3）、`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`（§3.1、花色遮罩規範）。
- **角色分工（MOS3-07）：** `立案=Gemini（Antigravity 子代理，依 PO 指示） / 產圖執行=Gemini + image-generator / 後製去背與總覽=Gemini / 品質驗收與入庫授權=PO`

---

## 批次規格與進度摘要

1. **產出規格：** 全批共 **38 張** `1024×1024` 8-bit RGB PNG 花色遮罩（3 款新頭型 × 6 花色 ＝ 18 張；4 款新體型 × 5 花色 ＝ 20 張，體型不含 `mask_colorpoint`）。
2. **背景與像素規範：** 一律 **純黑底 `#000000` ＋ 純白 `#FFFFFF` 手繪柔邊毛觸**（0% 飽和度純灰階，嚴禁外框線、五官與文字）；每張皆以 `batch-05` 對應已驗收 `fur_base.png` 鎖定像素輪廓。
3. **目前進度（38/38 ✅ 全數完成；0/38 pending）：**
   - `idx 1–38` 已全數完成原圖產出、轉檔為 `1024×1024` PNG、透明去背輸出至 `art-assets/batches/batch-06/cutouts/`，並產出 7 張分類預覽總覽圖（`preview-batch-06-*.png`）。
   - `idx 38`（`body_torso__giant_fluffy__mask_starry_rare.png`）已於配額恢復後補產完成（`v2` 最終採用），`giant_fluffy (5/5)` 總覽圖已獲 PO 驗收通過（`1024×1024 RGBA`、`BP=16`、`nz=2697 (0.26%)`、`overflow=0`）。
4. **去背注意事項（供後續接線／入庫參考）：** `6-03`（`head__standard_round__mask_bicolor_tuxedo`）原圖為「白頭＋黑倒 V」反極性結構，已於預覽與去背腳本以 `invert_tuxedo` 反相處理；`calico_patch_b` 預覽時亦扣除對應 `patch_a` 區域（`subtract`）。

---

## 總覽清冊（38 張）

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
| 38 | `body_torso__giant_fluffy` | `mask_starry_rare` | ✅ done | v2 最終採用（前期 2e4bbb1a 遇 HTTP 429；51cfb6fe 一試集中下腹，調整為 v2 均勻分布胸腹後採用；giant_fluffy 5/5 總覽圖 PO 驗收通過） |

---

## 6A｜頭型遮罩（18 張：3 頭型 × 6 花色）

### 6A-1 標準圓臉（`head__standard_round`｜美短／米克斯｜idx 1–6）

- [x] **6-01 `batch-06/head__standard_round__mask_colorpoint.png`**（`head__standard_round` × `mask_colorpoint`｜v1 採用（嘗試 v2 時遇 HTTP 503 未重試））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_colorpoint.jpg`
  - **生成溯源：** `conv=5be133f6-72f4-4e1d-b451-47e0c38375f3` / `gen_idx=0` / `res=DONE` / `ImageName=head__standard_round__mask_colorpoint`
```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first image (head__standard_round__fur_base.png) as the exact position, scale, and outer head silhouette boundary without moving or resizing the head area, and match the exact alpha-mask style and soft feathery hand-drawn fur-tuft edge rendering of the second image (head__flat_face__mask_colorpoint.jpg). Depict a pure white (#FFFFFF) Siamese/Ragdoll colorpoint facial mask centered on the face (covering the nose bridge, muzzle, and inner cheeks as a soft rounded oval/diamond with a subtle soft muzzle tuft at the bottom center), smoothly feathering outward with delicate radiating hand-drawn pastel-fur hair strokes into a completely solid, flat pure black (#000000) background. The entire white mask and all its fur wisps must remain strictly inside the outer head silhouette of the first reference image, leaving clean pure black margin around the outer forehead, sides, and bottom head boundary. Strictly NO color, NO brown or grey outlines, NO eyes, NO nose, NO mouth, NO ears, NO text, NO noise in the black background, and NO checkerboard pattern.
```

- [x] **6-02 `batch-06/head__standard_round__mask_tabby_mackerel.png`**（`head__standard_round` × `mask_tabby_mackerel`｜v1 採用（前兩輪遇 HTTP 503，本輪第 1 次成功））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_tabby_mackerel.jpg`
  - **生成溯源：** `conv=e7400b42-1a17-4067-a291-11c5ca5d8304` / `gen_idx=0` / `res=DONE` / `ImageName=head__standard_round__mask_tabby_mackerel`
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
  - **生成溯源：** `conv=35d0cb8e-7217-4259-a98e-098007abeff8` / `gen_idx=0` / `res=DONE` / `ImageName=head__standard_round__mask_bicolor_tuxedo`
```text
Create a pure black-and-white grayscale alpha mask image strictly locked to the exact earless rounded cat head silhouette, size, proportions, and centered placement of the reference image. CRITICAL: DO NOT draw any ears—keep the top of the head strictly smooth, round, and earless, matching the reference silhouette without exceeding its outer fur boundary. Convert the entire outer background to 100% pure solid black (#000000). Inside the exact head silhouette, render a classic symmetrical bicolor tuxedo cat fur mask in pure white (#FFFFFF): the top crown/forehead cap and both left and right outer cheek areas are pure solid white (#FFFFFF), while the central face area from the nose bridge down through the muzzle and chin forms a clean, symmetrical, natural-width inverted-V (chevron / Λ-shaped) pure solid black (#000000) region connected smoothly to the black background at the bottom chin. All edges—both along the outer head silhouette and along the inner inverted-V fur parting—must feature delicate, soft pastel fur-strand feathered edges transitioning smoothly between #FFFFFF and #000000, matching the fluffy fur texture of the reference. Strictly monochrome grayscale (#000000 and #FFFFFF with soft fur-feathered grayscale transitions only); absolutely no colors, no outlines, no eyes, no nose, no mouth, no whiskers, and no cropping on the 1:1 square canvas.
```

- [x] **6-04 `batch-06/head__standard_round__mask_calico_patch_a.png`**（`head__standard_round` × `mask_calico_patch_a`｜最終採用版（同輪第 2 次生成；早期初版後由本版覆寫））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`
  - **生成溯源：** `conv=4d3a44f0-5ade-4cef-8788-bd74dc37984c` / `gen_idx=1` / `res=DONE` / `ImageName=head__standard_round__mask_calico_patch_a`
```text
Create a pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly locked to the exact pixel silhouette, scale, and centered position of the earless round cat head in the reference image (head__standard_round__fur_base.png). CRITICAL RULES: 1) NO EARS—the head has a smooth rounded dome top with zero ears. Every single white pixel must stay strictly inside the exact convex outer contour of the reference round head shape, never extending 1 pixel outside it. 2) The background and all uncovered areas must be 100% PURE SOLID BLACK (#000000). 3) The patch areas must be PURE WHITE (#FFFFFF) in the center with soft, hand-drawn pastel fur-strand feathered edges (short delicate furry bristle wisps around the perimeter—no hard vector edges, no sharp pointed tails, no claw/swoosh shapes). 4) Pure grayscale only—NO color, NO outlines, NO facial features (no eyes, nose, mouth, or whiskers). 5) Calico Patch A design: paint a cute, natural, asymmetrical calico cat spot pattern covering about 30% to 35% of the face area. Place one plump, rounded, organic patch on the upper-left crown/forehead smoothly hugging the top-left curve of the reference head down toward the left temple/upper cheek, plus one smaller soft rounded organic spot on the outer left cheek just below it (or smoothly merging along the outer cheek), with the outer edges strictly matching the smooth convex curve of the reference head's left dome and cheek. Leave the entire right forehead, right cheek, center nose bridge, and chin completely pure solid black (#000000) for a complementary patch. Keep the exact same 1:1 framing and margins as the reference image with no cropping.
```

- [x] **6-05 `batch-06/head__standard_round__mask_calico_patch_b.png`**（`head__standard_round` × `mask_calico_patch_b`｜v1 採用（前輪遇 HTTP 429；後續重產嘗試未達標且遇 HTTP 429 未覆寫））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/batches/batch-06/head__standard_round__mask_calico_patch_a.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_b.jpg`
  - **生成溯源：** `conv=37f337b7-7f50-44ad-be24-06a11dbe094d` / `gen_idx=0` / `res=DONE` / `ImageName=head__standard_round__mask_calico_patch_b`
```text
Create a 1024x1024 square 2D game modular alpha mask texture for CALICO PATCH B (`head__standard_round__mask_calico_patch_b`). Strictly pure solid flat black background (#000000) everywhere outside the white mask patches. Draw ONLY two pure white (#FFFFFF) asymmetrical organic calico fur patches with soft, feathery, hand-drawn pastel-fur-strand edges, matching the exact painterly feathery fur-edge style and patch area ratio of the third reference image (`head__flat_face__mask_calico_patch_b.jpg`). Position and scale must align 100% identically with the cat head silhouette in the first reference image (`head__standard_round__fur_base.png`) without moving, scaling, or cropping, and every pixel of the white patches must stay strictly inside that head silhouette. Place the two white patches strictly in the complementary opposite corners so they NEVER overlap with the white patches in the second reference image (`head__standard_round__mask_calico_patch_a.png`): place one curved organic feathery patch on the upper-right temple/forehead region inside the silhouette, and place one organic feathery patch on the lower-left cheek region inside the silhouette, leaving a clear black gap between these patches and the areas occupied by Patch A as well as leaving the center muzzle/chin area black. Do NOT include any gray head base fur, do NOT copy Patch A, and do NOT draw any eyes, nose, mouth, ears, outlines, text, checkerboard, or colors. Strictly grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation).
```

- [x] **6-06 `batch-06/head__standard_round__mask_starry_rare.png`**（`head__standard_round` × `mask_starry_rare`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__standard_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_starry_rare.jpg`
  - **生成溯源：** `conv=de86457b-59f5-4fd4-a405-5a98cd2ca2b1` / `gen_idx=0` / `res=DONE` / `ImageName=head__standard_round__mask_starry_rare`
```text
Create a 2D game modular alpha mask texture on a 1:1 square canvas matching the exact style of the second reference image (head__flat_face__mask_starry_rare.jpg) and strictly pixel-locked in position, scale, and outer boundary to the cat head silhouette in the first reference image (head__standard_round__fur_base.png). Pure solid flat black (#000000) background across the entire canvas, with ONLY pure white (#FFFFFF) soft dreamy hand-drawn starry pattern elements: scattered tiny white star speckles, subtle soft pastel-fur-edged dust clusters, and several delicate soft-glowing four-pointed sparkle stars arranged across the forehead, upper brow, central bridge, and outer cheeks, naturally curving around two empty black eye-zone spaces and staying strictly inside the exact head silhouette of the first reference image without touching or overflowing the outer edge. Do NOT render the grey fur base, do NOT draw any head outline or border, do NOT draw eyes, nose, mouth, ears, text, or checkerboard. Strictly pure grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation, zero color).
```

### 6A-2 胖圓英短臉（`head__chubby_round`｜英國短毛貓｜idx 7–12）

- [x] **6-07 `batch-06/head__chubby_round__mask_colorpoint.png`**（`head__chubby_round` × `mask_colorpoint`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_colorpoint.jpg`
  - **生成溯源：** `conv=e946e173-d568-46f4-882d-5496902407b7` / `gen_idx=0` / `res=DONE` / `ImageName=head__chubby_round__mask_colorpoint`
```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first reference image (head__chubby_round__fur_base.png) as the exact 1:1 pixel-locked position, scale, and facial anatomy alignment guide for a chubby round British Shorthair cat head, and use the second reference image (head__flat_face__mask_colorpoint.jpg) as the exact visual style reference for a Siamese/Ragdoll colorpoint facial alpha mask. Depict ONLY a pure solid white (#FFFFFF) soft feathery colorpoint cat face mask covering the central facial zone—across the nose bridge, eye area, muzzle pads, chin, and extending partway into the plump chubby cheeks—shaped as a soft horizontal oval/diamond mask that stays strictly inside the cat head silhouette of the first reference image without touching or outlining the outer head border. The edges of the white mask must radiate outward with delicate hand-drawn pastel fur-tuft strokes and soft feathery blending that fade smoothly into a completely pure, solid, flat #000000 black background everywhere outside the mask. Do NOT draw the outer head silhouette, do NOT include any gray outer head halo, NO eyes, NO nose, NO mouth, NO ears, NO brown or colored lines, NO checkerboard, and NO text. Must align 100% identically in center position and scale with the facial features of the first reference image.
```

- [x] **6-08 `batch-06/head__chubby_round__mask_tabby_mackerel.png`**（`head__chubby_round` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_tabby_mackerel.jpg`
  - **生成溯源：** `conv=34294a71-ee61-4aea-92a7-aad482dcab9f` / `gen_idx=0` / `res=DONE` / `ImageName=head__chubby_round__mask_tabby_mackerel`
```text
Create a 1024x1024 2D game modular alpha mask asset (strictly grayscale black-and-white, #000000 to #FFFFFF, 0% color saturation) for a chubby round cat head mackerel tabby pattern. Use the first image (head__chubby_round__fur_base.png) strictly as the exact pixel-locked head silhouette, position, scale, and facial anatomy guide—do NOT draw the gray fur base or any outer head halo or outline, and keep all markings strictly inside its exact head silhouette with zero shifting or resizing. Match the exact rendering style of the second image (head__flat_face__mask_tabby_mackerel.jpg): pure solid flat black background (#000000) everywhere outside the markings, and pure white (#FFFFFF) soft feathery hand-drawn pastel-fur-tuft alpha stripes fading softly into black at the edges. Depict a classic mackerel tabby cat head mask tailored to the chubby round head proportions: a crisp symmetrical forehead "M" marking centered on the brow/forehead, subtle vertical/radiating crown stripes flowing softly toward the top of the forehead without clipping the silhouette edge, and gentle symmetrical radial cheek stripes curving outward and downward along the plump round cheeks on both sides. NO gray halo around the head, NO head silhouette outline, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard, NO colors.
```

- [x] **6-09 `batch-06/head__chubby_round__mask_bicolor_tuxedo.png`**（`head__chubby_round` × `mask_bicolor_tuxedo`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_bicolor_tuxedo.jpg`
  - **生成溯源：** `conv=2b139b98-bd9f-4681-9f31-f1c08b071110` / `gen_idx=0` / `res=DONE` / `ImageName=head__chubby_round__mask_bicolor_tuxedo`
```text
Create a 1024x1024 2D game modular alpha mask asset (grayscale black-and-white mask only) for a chubby round cat head bicolor tuxedo pattern, pixel-locked in exact position, scale, and lower silhouette to the first reference image (head__chubby_round__fur_base.png) and matching the exact artistic mask convention of the second reference image (head__flat_face__mask_bicolor_tuxedo.jpg).

- Background: Pure solid flat black (#000000) everywhere outside the white tuxedo mask area. Absolutely NO gray outer head silhouette, NO outer halo, NO shading outside the mask.
- White Mask Shape: Pure white (#FFFFFF) classic BICOLOR / TUXEDO cat head alpha mask covering the lower chin, lower puffy cheeks, muzzle, and tapering upward in a symmetric inverted-V shape between the eyes onto the lower nose bridge, exactly following the pattern convention of the second reference image while fitting and aligning 100% identically to the chubby round head shape and lower jaw curve of the first reference image without moving or resizing.
- Edge Quality: Soft, feathery, hand-drawn pastel-fur-tuft edges with fine delicate fur strands along the inverted-V diagonal slopes, central nose-bridge peak, and bottom curved contour, matching the delicate fur-tuft transitions of the second reference image and staying strictly inside the exact silhouette of the first reference image.
- Strict Color & Content Rules: Strictly grayscale black-and-white only (#000000 to #FFFFFF), 0% saturation, NO color tint, NO outlines, NO eyes, NO nose, NO mouth, NO whiskers, NO ears, NO text, NO checkerboard.
```

- [x] **6-10 `batch-06/head__chubby_round__mask_calico_patch_a.png`**（`head__chubby_round` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_a.jpg`
  - **生成溯源：** `conv=7c536cb0-bb9d-40d4-a120-2abf76020327` / `gen_idx=0` / `res=DONE` / `ImageName=head__chubby_round__mask_calico_patch_a`
```text
Create a 2D game modular fur alpha mask asset (`head__chubby_round__mask_calico_patch_a`) strictly in pure grayscale black-and-white (`#000000` to `#FFFFFF`, 0% saturation). Use the exact chubby round cat head silhouette, position, and scale of Image 1 (`head__chubby_round__fur_base.png`) as a 100% pixel-locked boundary without moving, cropping, or resizing the head, and do NOT render the head base, face features, muzzle, nose, mouth, eyes, ears, outline, or gray outer halo. Instead, render ONLY the pure white (`#FFFFFF`) soft feathery hand-drawn pastel-fur-edged alpha mask for CALICO PATCH A on a completely pure solid flat black (`#000000`) background, directly following the exact style, brushstroke texture, area ratio, and layout convention of Image 2 (`head__flat_face__mask_calico_patch_a.jpg`): an asymmetrical organic feathered fur patch curving along the upper-left forehead/temple contour and a smaller organic feathered fur patch on the lower-right cheek contour, both hugging cleanly inside the exact outer fluffy contour of Image 1's chubby round head silhouette while leaving generous clean black (`#000000`) non-overlapping space on the upper-right forehead/temple, center muzzle, and lower-left cheek for calico patch B. Pure `#FFFFFF` solid white interior within the patches transitioning through delicate feathery fur-strand strokes to pure flat `#000000` black background everywhere else. Strictly monochrome black and white only, no color tint, no brown outline, no text, no checkerboard, no gray head silhouette halo.
```

- [x] **6-11 `batch-06/head__chubby_round__mask_calico_patch_b.png`**（`head__chubby_round` × `mask_calico_patch_b`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__chubby_round__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_calico_patch_a.png`、`art-assets/phase-b-exotic-flat-face/raw/head__flat_face__mask_calico_patch_b.jpg`
  - **生成溯源：** `conv=aacd30d4-0aaf-40aa-a9e5-ababc187c227` / `gen_idx=0` / `res=DONE` / `ImageName=head__chubby_round__mask_calico_patch_b`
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
  - **生成溯源：** `conv=53e26d36-cca1-40e3-befa-3e712abbcb9b` / `gen_idx=2` / `res=DONE` / `ImageName=head__chubby_round__mask_starry_rare_v3`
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

### 6A-3 緬因方嘴（`head__square_muzzle`｜緬因貓｜idx 13–18）

- [x] **6-13 `batch-06/head__square_muzzle__mask_colorpoint.png`**（`head__square_muzzle` × `mask_colorpoint`｜v3 採用（經 v1→v2→v3 迭代後採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__standard_round__mask_colorpoint.png`
  - **生成溯源：** `conv=5636bc35-7ae0-4d3e-ac9d-d725df6ea4c5` / `gen_idx=2` / `res=DONE` / `ImageName=head__square_muzzle__mask_colorpoint_v3`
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
  - **生成溯源：** `conv=b9202b87-4698-4a06-a9fb-7e982c63db45` / `gen_idx=0` / `res=DONE` / `ImageName=head__square_muzzle__mask_tabby_mackerel`
```text
A 1024x1024 pure black-and-white alpha mask image for a Rive cat head layer ('head__square_muzzle__mask_tabby_mackerel'). Strictly pixel-locked to the exact head position, width, height, and tufted Maine Coon square-muzzle silhouette of the first reference image (head__square_muzzle__fur_base.png), and rendered in the exact soft-feathered white fur-stroke mask style of the second reference image (head__chubby_round__mask_tabby_mackerel.png). Background is 100% pure solid black (#000000) everywhere outside the stripes, with zero gray background shading. Inside the exact silhouette of the first image's wider square-muzzle cat head (including the wider fluffy lateral cheek tufts), draw in pure bright white (#FFFFFF) with delicate natural fur-strand feathered edges: (1) a classic symmetrical mackerel tabby M-mark centered on the forehead, flanked by soft radiating temple fur-strand streaks curving along the upper crown contour without exceeding the head's top boundary; and (2) 3 graceful curved tabby cheek stripes on each side extending inward from the outer tufted cheeks toward the center, following the wider cheek curvature of the first reference image. The entire lower muzzle, nose area, and chin remain 100% pure solid black (#000000). Strictly NO color, NO outer outline or border line around the head, NO facial features (no eyes, nose, mouth), NO ears, NO text, and NO overflow outside the head silhouette of the first reference image.
```

- [x] **6-15 `batch-06/head__square_muzzle__mask_bicolor_tuxedo.png`**（`head__square_muzzle` × `mask_bicolor_tuxedo`｜v1 採用（本輪產出 v1/v2 兩版後比對採用首版））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_bicolor_tuxedo.png`
  - **生成溯源：** `conv=8be83bdf-9999-46aa-8040-3dcf835a228e` / `gen_idx=0` / `res=DONE` / `ImageName=head__square_muzzle__mask_bicolor_tuxedo`
```text
Create a pure black-and-white alpha mask (1:1 square) for a bicolor tuxedo cat head pattern, pixel-locked in position, scale, and lower jaw contour to the broad square-muzzle Maine Coon cat head in the first reference image, while strictly matching the polarity, painterly fur-edge style, and pure black/white composition of the second reference image. The entire background, top of the head, forehead sides, and outer cheeks MUST be 100% pure solid black (#000000) with zero grey silhouette or ghosting. Only the lower-face inverted-V tuxedo blaze is painted in pure solid white (#FFFFFF): starting as a narrow, soft feathery fur point between the eyebrows at the center of the forehead, flaring smoothly downward and outward in a symmetrical inverted-V shape with delicate, feathery fur wisps along its diagonal edges to cover the broad square muzzle and wide chin, with the bottom edge of the white mask hugging the exact lower chin silhouette of the first reference image. Strictly NO outer head outline, NO grey fur body, NO eyes, nose, or mouth line art, NO color, NO text, NO border, and NO grey haze.
```

- [x] **6-16 `batch-06/head__square_muzzle__mask_calico_patch_a.png`**（`head__square_muzzle` × `mask_calico_patch_a`｜v2 採用（第 3 版 final 微調遇 HTTP 503））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__chubby_round__mask_calico_patch_a.png`
  - **生成溯源：** `conv=9780ef1b-c709-46a4-82c6-37efb7aece3f` / `gen_idx=1` / `res=DONE` / `ImageName=head__square_muzzle__mask_calico_patch_a_v2`
```text
Generate a NEW 1024x1024 square grayscale alpha mask image (`calico_patch_a`) tailored specifically to the wide, square-muzzle Maine Coon cat head silhouette in Image 1. Use Image 1 ONLY as the exact spatial silhouette boundary so that every part of the white patches stays strictly inside Image 1's broad forehead, flared fluffy side cheek ruffs, and square lower jaw. Use Image 2 ONLY as a rendering style reference for the pure #000000 background and soft fur-strand feathered white #FFFFFF edges—DO NOT copy Image 2's exact patch shapes. Create TWO newly shaped, graceful asymmetric white (#FFFFFF) calico fur patches fitted to Image 1's square-muzzle geometry: 1) a larger organic curved patch hugging the upper-left forehead and sweeping down onto the left temple and left upper cheek tuft (roughly spanning upper-left forehead down toward the left eyebrow/temple area, following the broad crown and outward-flaring cheek fur of Image 1), and 2) a medium-sized organic patch on the right lower cheek and right side of the square jaw (following the right fluffy cheek ruff curve inward toward the right side of the square muzzle, without touching the central muzzle). Total white area should be about 22% to 26% of the cat head area. Leave the upper-right forehead, lower-left cheek, and central muzzle completely pure black. Background and all non-patch areas must be 100% solid pure black (#000000) with zero grey silhouette shadow, zero outlines, zero facial features, zero color, and zero text.
```

- [x] **6-17 `batch-06/head__square_muzzle__mask_calico_patch_b.png`**（`head__square_muzzle` × `mask_calico_patch_b`｜v3 採用（先驅嘗試遇 HTTP 429；本輪經 3 次迭代至第 3 版採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/head__square_muzzle__fur_base.png`、`art-assets/batches/batch-06/head__square_muzzle__mask_calico_patch_a.png`
  - **生成溯源：** `conv=0e28a649-8b0d-41e1-9f08-9ed4a83e0056` / `gen_idx=2` / `res=DONE` / `ImageName=head__square_muzzle__mask_calico_patch_b`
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
  - **生成溯源：** `conv=36005e92-22eb-4389-87e5-ab890a6c8b15` / `gen_idx=0` / `res=DONE` / `ImageName=head__square_muzzle__mask_starry_rare`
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

## 6B｜體型遮罩（20 張：4 體型 × 5 花色）

### 6B-1 標準身形（`body_torso__normal`｜美短／米克斯｜idx 19–23）

- [x] **6-19 `batch-06/body_torso__normal__mask_tabby_mackerel.png`**（`body_torso__normal` × `mask_tabby_mackerel`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_tabby_mackerel.jpg`
  - **生成溯源：** `conv=b05d3ef4-bcaa-4cae-9c5b-3cdaeade06e8` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso__normal__mask_tabby_mackerel_v2`
```text
A 1024x1024 square grayscale alpha mask on a 100% pure black (#000000) background, strictly conforming to the exact silhouette, proportions, position, and scale of the normal-build sitting cat torso in the first reference image (body_torso__normal__fur_base.png), using the hand-drawn pastel and colored-pencil fur-stroke style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). Notice the first reference torso is taller and slimmer with smoothly rounded upper shoulders (no pointed tips or horn-like corners at the top) and a gentle pear-shaped lower body. Paint pure white (#FFFFFF) softly curved parallel mackerel tabby stripes along both sides of the torso, the smoothly rounded upper shoulders, upper back rim, and flanks, tapering into delicate feathered fur hairlines as they fade naturally toward the belly and chest. Keep the central chest, central belly, and the neck socket area dark/pure black (#000000), with only very subtle faint fur wisps on the upper chest ruff edge. No solid white outline around the body—only feathered stripe ends forming the silhouette edge cleanly inside the bounds of body_torso__normal__fur_base.png. Strictly pure black and white/grayscale only, no hard vector edges, no color, no head, no ears, no limbs, no tail, no eyes, and no edge cropping.
```

- [x] **6-20 `batch-06/body_torso__normal__mask_bicolor_tuxedo.png`**（`body_torso__normal` × `mask_bicolor_tuxedo`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_bicolor_tuxedo.jpg`
  - **生成溯源：** `conv=8113c78f-3304-4b53-8de4-6ca508796cae` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso__normal__mask_bicolor_tuxedo_v2`
```text
Edit the first reference image (body_torso__normal__fur_base.png) into a 1024x1024 grayscale black-and-white alpha mask for a bicolor tuxedo cat's white chest bib and belly patch, adopting ONLY the fur-stroke mask style of the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg) while strictly reshaping the mask to fit well INSIDE the slimmer, narrower pear-shaped normal cat torso of the first reference image. Do NOT copy the wide chubby silhouette of the second reference. Alignment rules based strictly on the first reference (body_torso__normal__fur_base.png): 1) Background and the entire outer silhouette margin—including the oval neck opening at the top, the slim left and right shoulders, the outer sides, and the lower rim of the torso—must be 100% solid pure black (#000000). 2) The pure white (#FFFFFF) chest bib begins cleanly along the lower front curve of the neck opening (around 22% down from the top, narrower than the second reference so it does not protrude past the slim upper torso shoulders), forms a narrower upper chest tuft (staying strictly inside the middle 40% width at chest height), and smoothly widens downward into an organic pear-shaped mid-belly patch (staying well inside the wider lower torso so generous pure black margins remain on both sides and along the bottom edge). 3) All edges of the white bib and belly patch must have delicate, hand-drawn colored-pencil / pastel feathery fur strands radiating smoothly into the pure black background, matching the fur grain direction of the first reference and the high-contrast black-and-white alpha mask texture of the second reference. Strictly monochrome black and white only, no color, no outlines, no geometric edges, no head, ears, limbs, or tail, and no cropping.
```

- [x] **6-21 `batch-06/body_torso__normal__mask_calico_patch_a.png`**（`body_torso__normal` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_a.jpg`
  - **生成溯源：** `conv=dc591cf4-6bad-495c-9864-34c6fb66dfdb` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso__normal__mask_calico_patch_a`
```text
A 1:1 square black-and-white alpha mask image for a seated cat's standard torso calico fur patch A, strictly following the exact torso silhouette, position, proportions, and placement of the first reference image (the light gray seated cat torso on white) and matching the exact artistic style, dry-brush pastel and colored-pencil fur-strand texture, and feathered edges of the second reference image (white organic fur patches on pure black). Background must be 100% solid pure pitch black (#000000) everywhere, including all unpatched regions of the torso. Inside ONLY the exact torso boundary of the first reference image, render 2 to 3 asymmetrical, organic cloud-like pure white (#FFFFFF) fur patches covering about 30% to 35% of the torso area: one medium organic patch along the upper-left shoulder and chest side, one small narrow fur-tuft patch along the upper-right shoulder edge, and one larger curved organic patch along the lower-right hip and flank. All patches must hug and align cleanly inside the narrower pear-shaped silhouette of the first reference image without spilling outside it, leaving large pure black areas in the middle chest, lower-left, and top neck region for complementary patches. Edges of every white patch must have delicate, hand-drawn pastel/colored-pencil fur-strand feathering flowing downward along the body contour, with subtle fine hair-strand wisps inside the white patches just like the second reference image. Strictly no torso outline stroke, no gray shading on the background or unpatched torso, no hard geometric edges, no color, no head, no ears, no paws, no legs, no tail, and no cropping at the image edges.
```

- [x] **6-22 `batch-06/body_torso__normal__mask_calico_patch_b.png`**（`body_torso__normal` × `mask_calico_patch_b`｜v1 採用（v2 遇 HTTP 429 未完成））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__normal__fur_base.png`、`intermediate/body_torso_normal_mask_calico_patch_a_1796995777117.jpg`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_b.jpg`
  - **生成溯源：** `conv=d14d70ab-180d-4e64-a148-983c692032c7` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso_normal_mask_calico_patch_b`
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
  - **生成溯源：** `conv=e33f8a27-55b6-4d60-8af5-9f65f18f7de7` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso__normal__mask_starry_rare_v2`
```text
Create a new 1:1 square grayscale black-and-white alpha mask for a slender/normal-build sitting cat torso ('Starry Rare' mask), strictly fitted inside the exact narrower bell-shaped torso silhouette of the FIRST reference image (body_torso__normal__fur_base.png). Use ONLY the rendering style and brush feel of the SECOND reference image (body_torso__chubby__mask_starry_rare.jpg)—do NOT copy its wide chubby shape or exact star coordinates. Align strictly to the first reference's narrower shoulders and chest: keep the top neck opening area (top 20% of canvas) completely black and empty, keep the stardust strictly inside the narrower sloped shoulder contour (roughly central 40% to 55% width across the upper chest and shoulders, softly curving inward at the top shoulders rather than flaring into tall peaks, and tapering gracefully down across the mid-torso sides without extending past the fur edge or down to the very bottom). Background must be 100% pure pitch black (#000000) with ZERO gray silhouette fill, ZERO outline strokes, and ZERO color. Paint only pure white (#FFFFFF) fading softly to light gray and black: a fresh, airy scattering of tiny circular stardust freckles of varying sizes with soft subtle halos, plus 5 mini 4-pointed storybook sparkle stars of varied sizes (with crisp white centers and gentle glow) positioned organically across the left and right shoulders and upper-mid chest. Ensure breathable spacing—never crowded or foggy—and strictly no head, ears, limbs, tail, or edge clipping.
```

### 6B-2 曼赤肯短腿身形（`body_torso__short_legs`｜曼赤肯｜idx 24–28）

- [x] **6-24 `batch-06/body_torso__short_legs__mask_tabby_mackerel.png`**（`body_torso__short_legs` × `mask_tabby_mackerel`｜v3 採用）
  - **參考圖（`ImagePaths`）：** `intermediate/body_torso_short_legs_mask_tabby_mackerel_v2_1797009871100.jpg`、`art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_tabby_mackerel.jpg`
  - **生成溯源：** `conv=35d690eb-d06e-455c-8f98-588895ab6375` / `gen_idx=2` / `res=DONE` / `ImageName=body_torso__short_legs__mask_tabby_mackerel_v3`
```text
Refine the alpha mask in the first image (v2) while strictly keeping the exact outer silhouette, scale, width, center position, top neck opening, and wide low-center-of-gravity pear-shaped seated torso contour of the first and second images (short_legs torso). Do NOT copy the narrower torso shape of the third image; ONLY adopt the third image's softer hand-drawn pastel and colored-pencil fur-tuft brushwork and smooth continuous stripe flow. Remove the artificial inner vertical seam/ridge inside the flanks of the first image so that each white (#FFFFFF) mackerel tabby stripe flows as one single, continuous, gently curved band from the outer shoulder and flank edge inward, tapering smoothly and dissolving naturally into soft feathered fur wisps toward the black center chest and belly. Keep the background 100% pure solid black (#000000), the center chest and belly clean black with only subtle delicate fur feathering along the edges, no outline stroke, no hard vector edges, no color, no head, no limbs, no tail, and no cropping.
```

- [x] **6-25 `batch-06/body_torso__short_legs__mask_bicolor_tuxedo.png`**（`body_torso__short_legs` × `mask_bicolor_tuxedo`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_bicolor_tuxedo.jpg`
  - **生成溯源：** `conv=54130e07-2f47-45f7-9b4c-5c3056f0506c` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso__short_legs__mask_bicolor_tuxedo_v2`
```text
Create a 1024x1024 pure black-and-white alpha mask for the short-legged sitting cat torso (body_torso__short_legs). CRITICAL: You MUST reshape the white mask silhouette to strictly fit inside and align with the FIRST reference image's compact, wide-bottomed pear-shaped sitting torso (body_torso__short_legs__fur_base.png). Do NOT reuse the tall, narrow hourglass shape or high horned top tips of the second reference image; use the second reference image ONLY for its hand-drawn pastel/colored-pencil feathered fur brushstroke texture and pure #000000 / #FFFFFF palette. Exact alignment to the FIRST image: 1) At the top, keep the entire oval neck opening (top 10% to 23% height) completely pure black (#000000); the white bib starts right below the curved front lip of the neck opening at around 23% from the top, spanning only the central chest width (NO tall side horns reaching up). 2) Across the upper chest (23% to 50% height), the white bib stays narrower than the first image's upper shoulders so generous pure black margins remain on the left and right shoulders/back. 3) Across the lower belly (50% to 87% height), the white patch widens into a broader, plumper, low-center-of-gravity rounded belly shape matching the wide lower curve of the first image, while still leaving a clear pure black border along both outer lower sides and along the bottom rim (ending cleanly around 87% height, well inside the canvas). 4) Pure solid #000000 black background, pure #FFFFFF white core, with organic hand-drawn directional fur-strand feathered edges in pastel/pencil texture fading softly into black. No outlines, no gray background, no head, ears, legs, or tail.
```

- [x] **6-26 `batch-06/body_torso__short_legs__mask_calico_patch_a.png`**（`body_torso__short_legs` × `mask_calico_patch_a`｜v3 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_a.jpg`
  - **生成溯源：** `conv=0d75ad67-46a4-4ebc-8883-1c497ba5947a` / `gen_idx=2` / `res=DONE` / `ImageName=body_torso__short_legs__mask_calico_patch_a_v3`
```text
Generate a fresh, original 1024x1024 black-and-white alpha mask image (mask_calico_patch_a) specifically aligned to the sitting short-legged cat torso silhouette in Image 1. Use Image 2 strictly for the hand-drawn pastel and colored-pencil fur-feathering brush texture and pure black/white mask look—invent completely NEW organic cloud-like patch shapes rather than copying the exact heart-lobed or crescent shapes from Image 2. Keep the entire background 100% solid pure black (#000000) with zero grey torso, zero neck circle, and zero outlines. Strictly inside the pear-shaped, narrow-shouldered, wide-bottomed torso silhouette of Image 1, draw 3 asymmetric pure white (#FFFFFF) organic cloud patches covering approximately 30% to 35% of the torso's area: (1) a soft irregular rounded cloud patch on the left shoulder and upper-left chest (staying clearly below the neck opening and well inside Image 1's left shoulder contour, roughly 23% to 52% down from the top), (2) a small soft teardrop-cloud fur patch on the mid-right upper flank (well inside the right torso edge, roughly 28% to 42% down from the top), and (3) a plump, softly scalloped organic cloud patch covering the wide lower-right hip and side of the low-slung belly (staying strictly inside Image 1's wide lower-right curve and stopping cleanly above the bottom edge, roughly 52% to 88% down from the top). Leave generous solid black (#000000) space across the center chest, lower-left belly, and upper-right area for complementary patch B. All patch borders must feature natural, soft hand-drawn colored-pencil fur-strand feathering following the downward-and-outward fur direction of Image 1, with light wispy fur strokes inside. No hard edges, no color, no grey background, no outlines, no head, ears, legs, or tail, and no canvas edge clipping.
```

- [x] **6-27 `batch-06/body_torso__short_legs__mask_calico_patch_b.png`**（`body_torso__short_legs` × `mask_calico_patch_b`｜v2 採用（v3 遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`、`intermediate/body_torso_short_legs_mask_calico_patch_a_v3_1797009903246.jpg`、`art-assets/phase-b-exotic-flat-face/raw/body_torso__chubby__mask_calico_patch_b.jpg`
  - **生成溯源：** `conv=57bd312d-0d9a-4f44-af99-2d9bf3f6a627` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso_short_legs_mask_calico_patch_b_v2`
```text
Generate a 1024x1024 square grayscale/black-and-white alpha mask for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso boundary, scale, and position to Image 1 (body_torso__short_legs__fur_base.png). Use Image 2 (calico_patch_a) as an absolute exclusion mask: EVERY pixel that is white in Image 2 MUST be 100% pure black (#000000) here with a clear black gap between all patches—ZERO overlap with Image 2's upper-left patch (x:16%-54%, y:21%-52%), mid-right patch (x:66%-81%, y:29%-47%), or lower-right patch (x:47%-88%, y:52%-86%). Do NOT copy the patch shapes from Image 2 or Image 3; only borrow the hand-drawn pastel fur-edge brushwork style from Image 3. Paint exactly 3 fresh, asymmetric, multi-lobed organic cloud-shaped pure white (#FFFFFF) patches covering ~30%-35% of the torso inside Image 1's silhouette, placed strictly within these 3 empty pure-black zones: (1) Lower-left hip/flank patch strictly inside x=14%-42%, y=57%-86% (hugging Image 1's rounded lower-left hip curve while staying well below y=52% and well left of x=47%); (2) Upper-center-right chest patch strictly inside x=45%-65%, y=13%-24% with a small lower-right lobe dipping only to x=56%-63%, y=24%-31% (well inside Image 1's upper torso, staying cleanly above and right of Image 2's upper-left patch and left of Image 2's mid-right patch); (3) Small central-mid-right gap patch strictly inside x=54%-63%, y=39%-49% (comfortably separated by pure black from all three patches of Image 2). Leave ~30% of the torso as shared pure-black base. Background must be 100% solid pure black (#000000), patch cores pure white (#FFFFFF) with delicate hand-drawn fur-strand feathered edges. No hard geometric shapes, no outlines, no gray background, no colors, no head/ears/limbs/tail, no canvas-edge clipping.
```

- [x] **6-28 `batch-06/body_torso__short_legs__mask_starry_rare.png`**（`body_torso__short_legs` × `mask_starry_rare`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__short_legs__fur_base.png`
  - **生成溯源：** `conv=c0a5dee7-e4a6-4eb5-a3b6-3fe6eb875284` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso__short_legs__mask_starry_rare_v2`
```text
Create a pure black-and-white grayscale alpha mask image matching the exact 1:1 framing and torso placement of the reference image. Completely remove the cat torso, fur, neck opening, and white background, leaving a 100% solid pure black (#000000) background across the entire canvas with zero gray fog, zero outlines, zero silhouette lines, and zero color. Using the reference seated cat torso strictly as an invisible containment guide, place starry markings strictly inside the interior of the chest, shoulders, and upper-middle torso—staying strictly below the neck opening and maintaining a generous 8% inner safety margin away from the outer shoulder and torso boundaries on all sides. The markings consist only of: (1) delicate, soft-edged round storybook stardust freckle dots in varying tiny sizes (soft light-gray to crisp white #FFFFFF, clean and distinct, not muddy or foggy), arranged with natural asymmetric balance across left and right chest/upper-torso areas, and (2) 5 varied-size miniature four-pointed storybook twinkle stars in pure white (#FFFFFF) with a gentle, clean localized radial glow fading smoothly into pure #000000 black. Keep the spacing airy and uncrowded with no large white haze. Strictly monochrome black and white grayscale only. Strictly no head, no ears, no limbs, no tail, no fur strokes, no outlines, and no edge clipping.
```

### 6B-3 大型蓬鬆布偶身形（`body_torso__large_fluffy`｜布偶貓｜idx 29–33）

- [x] **6-29 `batch-06/body_torso__large_fluffy__mask_tabby_mackerel.png`**（`body_torso__large_fluffy` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
  - **生成溯源：** `conv=728fb382-8026-4cb4-9816-38d1823eaefe` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso_large_fluffy_mask_tabby_mackerel`
```text
Create a 1:1 square black-and-white alpha mask image for a mackerel tabby cat torso pattern, strictly aligned to the exact silhouette position, scale, and outer contour curvature of the large fluffy cat torso in the reference image. Replace the entire background and torso base completely with a solid, completely uniform pure black (#000000) background—do NOT draw any gray torso shape, NO body outline or contour border, NO shading, NO gradients, and NO neck opening oval. Only draw the mackerel tabby stripe markings in pure white (#FFFFFF) with soft, delicate feathery hand-painted fur-stroke edges that blend smoothly into the pure black background. Paint 6 to 7 pairs of natural, slightly organic, roughly symmetrical tabby stripes curving inward from the left and right outer sides of the reference torso silhouette, arcing gently to wrap around the plump fluffy sides toward the front. Leave a wide, continuous pure black (#000000) gap down the center chest and belly so the left and right stripes never connect across the middle. The stripes must follow the reference torso's fluffy outer edge and fur direction, tapering cleanly near the top shoulder/neck area and bottom rounded curve well inside the canvas margins, never touching the edges of the image. Do not include any cat head, face, ears, legs, paws, tail, or text.
```

- [x] **6-30 `batch-06/body_torso__large_fluffy__mask_bicolor_tuxedo.png`**（`body_torso__large_fluffy` × `mask_bicolor_tuxedo`｜v3 採用（同輪第 3 次迭代後採用））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
  - **生成溯源：** `conv=eec44d2c-b194-4c40-8075-76356ecf91b4` / `gen_idx=2` / `res=DONE` / `ImageName=body_torso_large_fluffy_mask_bicolor_tuxedo`
```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, center, and scale to the large fluffy cat torso in the reference image. The entire background and outer body areas MUST be completely uniform pure solid black (#000000) with zero gray tint, zero outer silhouette outline, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking in the center is pure solid white (#FFFFFF): a classic, plump, soft inverted-pear / bib-shaped white chest and big belly patch that is noticeably narrower at the upper chest and smoothly tapers outward downward into a wide, full, rounded lower belly (continuous pear silhouette with NO pinched waist, NO boxy shoulders, and NO raised upper corner peaks). At the top collar just below the reference torso's neck hollow, the upper edge is narrower and gently curved with only a slight, soft shallow concave dip in the middle, leaving wide, balanced pure black (#000000) areas on both the left and right shoulders and side flanks to represent the dark outer coat. The broad, rounded bottom of the white belly aligns cleanly and hugs smoothly along the bottom curve of the reference torso without clipping or touching the bottom canvas edge. All edges feature delicate, natural, soft feathery long-hair fur strokes tapering into pure #000000 black, matching the fine fluffy fur texture of the reference image. No cat face, no head, no limbs, no tail, no outlines, and no text.
```

- [x] **6-31 `batch-06/body_torso__large_fluffy__mask_calico_patch_a.png`**（`body_torso__large_fluffy` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`
  - **生成溯源：** `conv=357abe8b-cf89-4383-8c66-584777a2c4ca` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso_large_fluffy_mask_calico_patch_a`
```text
A pure black and white 1:1 square grayscale alpha mask image aligned strictly to the exact position, scale, and pear-shaped silhouette of the large fluffy cat torso in the reference image, but WITHOUT showing the torso itself, WITHOUT any outline, WITHOUT any gray body fill, and WITHOUT any shading. The entire canvas background and all non-patch areas of the body are 100% uniform flat pure solid black (#000000). Inside the invisible torso silhouette boundaries from the reference image, draw ONLY 3 completely separate, non-touching pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy long-fur feathered brush edges following the downward-and-outward fur direction of the reference torso: (1) one medium-sized fluffy white patch on the upper-left shoulder / upper-left flank area inside the torso; (2) one larger fluffy white patch on the lower-right belly / lower-right flank area inside the torso; (3) one smaller accent fluffy white patch on the upper-middle-right area inside the torso. The three white patches together cover about 25% to 35% of the torso area, leaving wide pure black (#000000) empty regions on the upper-center, top-right, center, and lower-left belly. Strictly no torso outline, no gray background, no drop shadow, no gradients outside the soft fur-feathered edges of the 3 white patches, no cat head, no face, no limbs, no tail, and no text.
```

- [x] **6-32 `batch-06/body_torso__large_fluffy__mask_calico_patch_b.png`**（`body_torso__large_fluffy` × `mask_calico_patch_b`｜v2 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__large_fluffy__fur_base.png`、`intermediate/body_torso_large_fluffy_mask_calico_patch_a_1797039520108.jpg`
  - **生成溯源：** `conv=bf3484df-1e2b-4cf8-92f4-145227425e3e` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso_large_fluffy_mask_calico_patch_b_v2`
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
  - **生成溯源：** `conv=df3df1ba-14b3-4bec-b732-b431f34299b5` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso_large_fluffy_mask_starry_rare`
```text
Create a 1:1 square black-and-white alpha mask image based on the spatial silhouette and proportions of the large fluffy cat torso in the reference image. Do NOT render the cat torso, fur, gray shading, silhouette fill, or any outline at all—use the reference torso purely as an invisible safe boundary. The entire background and canvas must be 100% uniform, solid pure black (#000000), with zero gray haze, zero fog, zero gradients, and zero contour lines. Strictly inside the central chest and belly zone of the reference torso (keeping a generous safe inset margin away from the neck opening at the top and the outer fur edges), place a sparse, delicate, ethereal constellation pattern in pure white (#FFFFFF): exactly 4 to 5 small, refined, delicate four-pointed sparkles/stars with tiny, subtle soft halos, accompanied by about 12 to 16 tiny circular glowing star dots of varying small sizes. Keep the arrangement airy, sparse, elegant, and balanced across the chest and lower belly area, never crowded or dense. No cat face, no head, no limbs, no tail, no moon, no text, no frame, no outlines, and no gray background patches—only crisp, luminous pure white stars and tiny dots floating on an absolute pure black (#000000) background.
```

### 6B-4 巨型蓬鬆緬因身形（`body_torso__giant_fluffy`｜緬因貓｜idx 34–38，5/5 已完成）

- [x] **6-34 `batch-06/body_torso__giant_fluffy__mask_tabby_mackerel.png`**（`body_torso__giant_fluffy` × `mask_tabby_mackerel`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
  - **生成溯源：** `conv=e803b79e-1a95-4e72-94f7-dcdfd2ad2758` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso_giant_fluffy_mask_tabby_mackerel`
```text
A 1:1 square pure black-and-white alpha mask image strictly aligned to the silhouette position, scale, and wide fluffy proportions of the cat torso in the reference image. Entire background and all non-stripe areas (including the center chest, belly, neck area, and spaces between stripes) are completely flat, uniform pure solid black (#000000) with zero gray fill, zero body silhouette outlines, zero shading, and zero gradients. Only the mackerel tabby stripe pattern is painted in pure white (#FFFFFF), featuring 6 to 7 pairs of soft, slightly curved organic mackerel tabby stripes extending inward from the left and right outer contour boundaries of the giant fluffy torso. The stripes wrap gently around the wide fluffy flanks symmetrically with natural hand-drawn fur variation, ending with delicate soft feathery fur stroke edges pointing inward toward the center. A wide, unbroken pure black (#000000) gap remains down the center chest and belly so left and right stripes never connect. The top neck region and bottom base stay strictly inside the reference torso boundaries with generous pure black margin around the canvas edges and no clipping. No cat head, face, limbs, tail, gray body silhouette, outline strokes, or text.
```

- [x] **6-35 `batch-06/body_torso__giant_fluffy__mask_bicolor_tuxedo.png`**（`body_torso__giant_fluffy` × `mask_bicolor_tuxedo`｜v2 採用（同輪第 3 次生成））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
  - **生成溯源：** `conv=64fcc483-ecb2-4f7a-ac3c-e449819a4300` / `gen_idx=2` / `res=DONE` / `ImageName=body_torso_giant_fluffy_mask_bicolor_tuxedo_v2`
```text
A 1:1 square pure black-and-white grayscale alpha mask image strictly aligned in position, scale, and proportions to the giant fluffy cat torso in the reference image (no head, no face, no limbs, no tail, no text). The entire background and all outer body regions are completely uniform pure black (#000000) with zero gray background, zero gradients, and zero body outline lines. Centered inside the torso silhouette is ONLY a single symmetrical pure white (#FFFFFF) tuxedo-cat chest-and-belly fur patch shaped like a soft, full inverted pear / bib (narrower at the upper chest and generously wide across the plump lower belly): at the top below the reference neck collar (around 20% from the top), the upper edge has a gentle concave dip leaving a dark black neck collar rim above it, with softly rounded upper chest corners (do NOT make sharp upward-pointing horns or vest straps at the top); the upper chest stays narrower (leaving generous pure black shoulder fur on both left and right sides), then swells smoothly outward into a large, plump, rounded white belly (leaving clear pure black side flanks on both left and right sides of the torso), and ends in a broad, softly rounded bottom curve that hugs the lower edge of the reference torso without clipping. Every edge of the white patch is finished with fine, delicate, soft feathery long-fur strokes tapering cleanly into the pure black (#000000) background, with a solid pure white (#FFFFFF) interior.
```

- [x] **6-36 `batch-06/body_torso__giant_fluffy__mask_calico_patch_a.png`**（`body_torso__giant_fluffy` × `mask_calico_patch_a`｜v1 採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
  - **生成溯源：** `conv=930bd81f-2aa0-483a-b623-756e5bb8af05` / `gen_idx=0` / `res=DONE` / `ImageName=body_torso_giant_fluffy_mask_calico_patch_a`
```text
A clean 1:1 square black-and-white grayscale alpha mask image based strictly on the exact torso silhouette position, scale, and proportions of the fluffy cat torso in the reference image. The entire background and all non-patch areas must be completely uniform, flat, pure solid black (#000000) with zero grey tint, zero body outline, zero contour lines, zero shading, and zero gradients. Remove all of the reference torso's grey fur texture, neck opening, and outer outline—do not show the body silhouette itself. Strictly within the invisible bounds of the reference torso's contour, paint exactly 3 separate, independent, pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy, feathered long-fur edges fading gently into the pure black background: (1) one medium-sized patch on the upper-left shoulder and upper-left flank, (2) one larger patch on the lower-right belly and lower-right flank, and (3) one smaller accent patch on the upper-middle-right chest/side area. The 3 white patches together cover only about 25% to 35% of the torso area, leaving wide, clean pure black (#000000) gaps in the upper-center, top-right, center, and lower-left belly. No cat head, no face, no limbs, no tail, no text, no gray body background, only pure white soft-fur-edged patches on a completely flat #000000 black background.
```

- [x] **6-37 `batch-06/body_torso__giant_fluffy__mask_calico_patch_b.png`**（`body_torso__giant_fluffy` × `mask_calico_patch_b`｜v2 採用（第 3 版 final 遇 HTTP 429））
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`、`intermediate/body_torso_giant_fluffy_mask_calico_patch_a_1797039906632.jpg`
  - **生成溯源：** `conv=29d20737-34fd-4603-98dc-2d80d568cb0f` / `gen_idx=1` / `res=DONE` / `ImageName=body_torso_giant_fluffy_mask_calico_patch_b_v2`
```text
Create a 1:1 square black-and-white alpha mask image for a giant fluffy cat torso's calico patch layer B. Use Image 1 (white fluffy cat torso) strictly for exact body contour, scale, and downward-flowing long fur direction. Use Image 2 ONLY as a strict exclusion map: DO NOT copy Image 2's patches, and DO NOT place any white pixels anywhere that Image 2 already has white pixels. Pure uniform solid black #000000 background only (no gray background, no body outline, no shadows, no gradients, no face, no head, no limbs, no tail, no text). Draw ONLY 3 separate, independent, irregular organic cloud-like patches in pure white #FFFFFF with soft, fine, fluffy long-fur feathered edges (soft fluffy fur-edge patches), strictly inside Image 1's torso contour and completely non-overlapping with Image 2: (1) Lower-left belly: one medium-sized fluffy irregular cloud patch positioned in the lower-left belly area (roughly 20% to 48% from left, 58% to 85% from top), staying strictly below Image 2's upper-left patch and cleanly left of Image 2's lower-right patch; (2) Upper-center / slightly upper-right chest: one small-to-medium horizontally-angled organic fluffy cloud patch tucked high on the upper chest just below the neck rim (roughly 48% to 70% from left, 20% to 30% from top), staying strictly ABOVE Image 2's small mid-right patch (which starts at ~31% from top) and to the right of Image 2's upper-left patch; (3) Center slightly right accent: one smaller rounded organic fluffy accent patch tucked into the empty center pocket (roughly 46% to 56% from left, 47% to 57% from top), cleanly separated from all three patches in Image 2 with natural black gaps around it. Total white area of the 3 patches should be ~18% to 28% of the torso. Pure #000000 black background and #FFFFFF white fur-edged patches only.
```

- [x] **6-38 `batch-06/body_torso__giant_fluffy__mask_starry_rare.png`**（`body_torso__giant_fluffy` × `mask_starry_rare`｜**v2 最終採用**；早期 `conv=2e4bbb1a` 遇 HTTP 429 後，由 `conv=51cfb6fe` 產出 v1→v2；一試 v1 星點集中於下腹呈月牙形故未採用，調整 v2 均勻分布於上中胸與中腹後採用）
  - **參考圖（`ImagePaths`）：** `art-assets/batches/batch-05/body_torso__giant_fluffy__fur_base.png`
  - **生成溯源：** `conv=51cfb6fe-b7bc-42a1-83d4-101886b79901` / `gen_idx=1`（v2 最終採用） / `res=DONE` / `ImageName=body_torso_giant_fluffy_mask_starry_rare_v2`
  - **後製與驗收數據：** `1024×1024 RGBA`、`BP=16`、`nz=2697 (0.26%)`、`overflow=0`、`giant_fluffy (5/5)` 總覽圖 PO 驗收通過
  - **最終採用 Prompt（`v2`）：**
```text
Create a 1:1 pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy large gray patches, NO fur texture, and NO body outline or contour lines whatsoever. Distribute the white (#FFFFFF) starry pattern gracefully across BOTH the upper-central chest area (from 28% to 52% from top, 35% to 65% horizontally) AND the central belly area (from 52% to 78% from top, 30% to 70% horizontally) of the reference fluffy cat torso, keeping a safe inward margin from the neck opening and outer fur edges. Place exactly 5 delicate, small pure white four-pointed sparkle stars with very subtle soft white glow/rays, well-spaced across both the chest and belly (for example, 2 on the chest and 3 across the mid-to-lower belly), plus about 14 tiny circular white shimmer dots of varying small sizes scattered sparsely and airily throughout the chest and belly. Keep the whole composition sparse, clean, balanced, and dreamy, never dense or cluttered. Do NOT draw any cat body, fur, outline, face, head, limbs, tail, moon, text, or border.
```
  - **附註 — 同輪一試 Prompt（`v1`｜`gen_idx=0`｜`ImageName=body_torso_giant_fluffy_mask_starry_rare`｜未採用，因星點集中於下腹）：**
```text
Create a pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire canvas background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy glow, NO fur texture, and NO body outline or silhouette contour lines whatsoever. Strictly inside the safe inner chest and belly region of the reference fluffy cat torso (well inset from the neck opening and outer fur edges, roughly within the central-lower area), scatter a sparse, airy, and dreamy pattern of pure white (#FFFFFF) starry elements: 4 to 5 delicate small white four-pointed sparkle stars with very faint soft glow rays, and approximately 12 to 16 tiny circular white micro-dots of slightly varying small sizes. The distribution must be very sparse, balanced, and ethereal, never dense or messy. Do NOT draw any cat torso, fur, outline, face, head, limbs, tail, moon, text, or border.
```

---

Refs `#165`、`#179`、`#120`
