> **署名：** Issue 留言｜Gemini（Antigravity 主對話）｜模型 Gemini 4 Neon｜2026-12-16 11:44（台北時間）

## `batch-10` 四肢三花遮罩（16 張）完整路徑 Prompt（`mask_calico_patch_a` ＋ `mask_calico_patch_b`）

- **用途：** 解決三花貓（`calico`）在站／坐姿四肢（`arm_L`、`arm_R`、`leg_L`、`leg_R`，含 `standard` 與 `short_legs` 兩變體）無遮罩導致與趴睡／翻肚手腳花色不一致的問題。
- **規範（對齊 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`）：**
  - 一律 **純黑底 `#000000` ＋ 柔和白色毛刷 `#FFFFFF`**（不畫線稿、不畫陰影、不畫肉球、不溢出輪廓）。
  - 每一組的 **`patch_a`（橘斑）** 與 **`patch_b`（黑／藍灰斑）** 區域互補不重疊，且四隻手腳的腳掌下緣保持純黑（留白毛襪子），上方臂／腿外側帶自然柔和斑塊。
- **輸出目錄：** `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\`

---

### 一、標準四肢 `standard`（8 張）

#### 10-1-A `arm_L__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\arm_L__standard__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_L__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded left front cat arm silhouette (arm_L__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000) everywhere outside the painted patch. Paint ONE organic soft-edged calico ginger patch in pure white (#FFFFFF) using soft feathery colored-pencil fur brush strokes on the upper-outer shoulder/forearm area only, covering about 35% of the arm. Leave the lower paw and toes completely pure black (#000000) for a cute white sock. No outlines, no grayscale shading, no paw pads, no text, strictly #000000 and #FFFFFF only, exact silhouette alignment.
```

#### 10-1-B `arm_L__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\arm_L__standard__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_L__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_L__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded arm_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-inner side of the forearm (about 20% area), strictly NOT overlapping the white area of the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-2-A `arm_R__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\arm_R__standard__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_R__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded right front cat arm silhouette (arm_R__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-outer forearm (about 28% area, asymmetric from the left arm). Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-2-B `arm_R__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\arm_R__standard__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_R__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_R__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded arm_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper shoulder area (about 25% area), strictly NOT overlapping the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-3-A `leg_L__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\leg_L__standard__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_L__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded left hind cat leg silhouette (leg_L__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper-outer thigh (about 38% area). Leave the lower foot and toes completely pure black (#000000) for a white sock. No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-3-B `leg_L__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\leg_L__standard__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_L__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_L__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded leg_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh/knee area (about 20% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-4-A `leg_R__standard__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\leg_R__standard__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_R__standard__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded right hind cat leg silhouette (leg_R__standard__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh/hip curve (about 30% area, asymmetric from leg_L). Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-4-B `leg_R__standard__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\exotic_flat_face\leg_R__standard__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_R__standard__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_R__standard__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded leg_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper thigh/hip area (about 28% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

---

### 二、短腿四肢 `short_legs`（8 張）

#### 10-5-A `arm_L__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\arm_L__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_L__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged left front cat arm silhouette (arm_L__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper-outer arm (about 35% area). Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-5-B `arm_L__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\arm_L__short_legs__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_L__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_L__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged arm_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-inner side (about 20% area), strictly NOT overlapping the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-6-A `arm_R__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\arm_R__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_R__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged right front cat arm silhouette (arm_R__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the mid-outer arm (about 28% area). Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-6-B `arm_R__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\arm_R__short_legs__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_R__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\arm_R__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged arm_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper shoulder area (about 25% area), strictly NOT overlapping the uploaded patch_a mask. Leave the lower paw completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-7-A `leg_L__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\leg_L__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_L__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged left hind cat leg silhouette (leg_L__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper-outer thigh (about 35% area). Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-7-B `leg_L__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\leg_L__short_legs__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_L__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_L__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged leg_L silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE small organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh (about 20% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-8-A `leg_R__short_legs__mask_calico_patch_a.png`
- **上傳圖片（1 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\leg_R__short_legs__fur_base.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_R__short_legs__mask_calico_patch_a.png`
- **Prompt：**
```text
Create a strict black-and-white fur pattern mask aligned pixel-for-pixel to the uploaded short-legged right hind cat leg silhouette (leg_R__short_legs__fur_base.png), 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged calico patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the lower-outer thigh (about 30% area). Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```

#### 10-8-B `leg_R__short_legs__mask_calico_patch_b.png`
- **上傳圖片（2 張）：**
  - `D:\Joy codes\shinuan\assets\cats\shared_variants\leg_R__short_legs__fur_base.png`
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_R__short_legs__mask_calico_patch_a.png`
- **存檔完整路徑：**
  - `D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-10\leg_R__short_legs__mask_calico_patch_b.png`
- **Prompt：**
```text
Create a strict black-and-white complementary calico patch B mask aligned pixel-for-pixel to the uploaded short-legged leg_R silhouette, 1:1 square canvas. Pure solid black background (#000000). Paint ONE organic soft-edged patch in pure white (#FFFFFF) using soft feathery fur brush strokes on the upper thigh/hip area (about 28% area), strictly NOT overlapping the uploaded patch_a mask. Leave the foot completely pure black (#000000). No outlines, no shading, strictly #000000 and #FFFFFF only.
```
