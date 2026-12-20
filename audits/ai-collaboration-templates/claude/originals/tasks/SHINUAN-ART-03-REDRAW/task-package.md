> **署名：** 任務派工包｜Gemini（Antigravity 獨立子代理）｜模型 UNAVAILABLE｜2026-12-19 20:38（台北時間）

# 任務派工包：`SHINUAN-ART-03-REDRAW`（GitHub Issue `#260`）

- **任務 ID：** `SHINUAN-ART-03-REDRAW`
- **關聯 GitHub Issue：** `#260`（母 Issue `#257`；參考 `#250`、`#259`、`#274`、`#276`）
- **基準分支與 SHA：** `origin/master` @ `36facb77cbac47464a2a1ad0c2b01b4c8190c53f`
- **任務分支（獨立 worktree）：** `art/issue-260-pose-redraw-pawpad`
- **建議獨立 worktree 路徑：** `D:\Temp\shinuan-art-03-redraw`（避開 `D:\Joy codes\shinuan\` 主工作區之實驗分支）
- **PO 裁定檔：** `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\po-decisions.md`（D01～D06）

---

## 1. 總目標與關鍵背景

將 PO 於 2026-12-19 定稿之 21 張重繪姿勢原稿（`batch-08-redraw` 6 張毛底／線稿 ＋ `batch-09-redraw` 15 張花色遮罩）無損去背並降採樣入庫至 `assets/cats/poses/`，同時修正標準坐姿與一般姿勢下肚子下方多出 `slot_paw_pad_L`／`slot_paw_pad_R` 的問題，微調 3 姿勢錨點與合成腳點座標，並產出整貓合成驗收預覽圖集供 PO 目視確認。

**工作區安全警語（必讀）：**
本機主工作區 `D:\Joy codes\shinuan\` 目前停留在實驗分支 `exp/3d-filament-overlay-poc`。**嚴禁在主工作區切分支、暫存、修改或重置任何檔案**；所有操作必須透過 `git worktree add -b art/issue-260-pose-redraw-pawpad "D:\Temp\shinuan-art-03-redraw" 36facb77cbac47464a2a1ad0c2b01b4c8190c53f` 建立獨立 worktree 進行（並於該 worktree 內執行 `corepack pnpm install --frozen-lockfile` 還原 `node_modules`，不得改動 `pnpm-lock.yaml`）。

---

## 2. 授權修改範圍與絕對紅線

- **授權修改範圍（R2，僅限獨立 worktree 與任務分支）：**
  - `assets/cats/poses/`（替換 21 張重繪 PNG 與更新 `manifest.json`）
  - `assets/registry/poses.registry.json`（及僅在 `art:verify`／`art:registry:check` 要求時同步之對應登錄項目）
  - `assets/rive/shinuan-cat-rml/`（`scene.rml` 等）與重編產物 `assets/rive/shinuan_cat_core.riv`、`assets/rive/shinuan_cat_core.<sha12>.riv`、`assets/rive/shinuan_cat_core.manifest.json`、對應端點同步之 `rivManifest.generated.ts`／`rive-assets.ts`（請依 `scripts/rive-build.mjs` 與各端 `prepare-assets` 規則核對）
  - `packages/cat-rive-bridge/`、`packages/cat-compositor/`、`scripts/rive-build.mjs`、`scripts/preview-pattern-coverage.ts`、`scripts/check-pattern-coverage.ts`、`scripts/art-pipeline/`（僅在處理重繪姿勢入庫／驗證需要時）、Web／Android 靜態快照與原生合成對應檔（如 `apps/web-vertical-slice/src/view-model/snapshot-layout.ts`、`apps/android-vertical-slice/src/view-model/snapshot-layout.ts`、`apps/android-vertical-slice/nitro-png-codec/.../CatCompositorCore.kt`、`WidgetSnapshot.kt`）
  - 對應單元測試與整合測試（`tests/`、`apps/*/test/`、`apps/android-vertical-slice/nitro-png-codec/src/test/`）
  - 交付預覽與交接檔（僅寫入 Dropbox `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\`，不得入主 Repo）
- **嚴禁修改（觸及即停工）：**
  - 主工作區 `D:\Joy codes\shinuan\` 之 `exp/3d-filament-overlay-poc` 實驗分支
  - `docs/PO-step-by-step/`（嚴禁任何讀取、列目錄、搜尋、掃描或寫入）
  - `docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`、`package.json`（不新增、移除或更新任何套件依賴）
  - 其他已鎖死貓咪資產目錄：`assets/cats/exotic_flat_face/`、`assets/cats/shared_variants/`、`assets/cats/limb_masks/`、`assets/cats/pattern_masks/`
  - 嚴禁將預覽圖集（`dev/previews/`）或任何 Dropbox 交接檔 commit 進主 Repo。

---

## 3. 四項核心交付詳細規格

### 3.1 21 張新原稿管線入庫（D01、D02）

1. **唯一定稿來源清單（全數為 `2048×2048`、檔頭為 JPEG 之 `.png` 檔案）：**
   - **來源 1 — 毛底與線稿 6 張（`D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-08-redraw\`）：**
     - `pose_sleep_curl_body__fur_base.png` → `assets/cats/poses/body_torso__pose_sleep_curl__fur_base.png`
     - `pose_sleep_curl_body__linework.png` → `assets/cats/poses/body_torso__pose_sleep_curl__linework.png`
     - `pose_jump_leap_body__fur_base_v2.png` → `assets/cats/poses/body_torso__pose_jump_leap__fur_base.png`
     - `pose_jump_leap_body__linework.png` → `assets/cats/poses/body_torso__pose_jump_leap__linework.png`
     - `pose_belly_roll_body__fur_base_v2.png` → `assets/cats/poses/body_torso__pose_belly_roll__fur_base.png`
     - `pose_belly_roll_body__linework_v2.png` → `assets/cats/poses/body_torso__pose_belly_roll__linework.png`
   - **來源 2 — 花色遮罩 15 張（`D:\Dropbox\ai-bridge\shinuan\art-assets\batches\batch-09-redraw\`）：**
     - 3 姿勢（`pose_sleep_curl`、`pose_jump_leap`、`pose_belly_roll`）× 5 花色（`mask_tabby_mackerel`、`mask_bicolor_tuxedo`、`mask_calico_patch_a`、`mask_calico_patch_b`、`mask_starry_rare`），對應替換 `assets/cats/poses/body_torso__pose_<pose>__mask_<pattern>.png`。
2. **管線處理規格：**
   - 依檔案實際 Magic Bytes 檔頭解碼（參考 `scripts/art-pipeline/image-io.mjs` 之 `decodeImage`，勿信任 `.png` 副檔名）。
   - 降採樣與無損去背（對齊 `scripts/art-pipeline/algorithms.mjs` 與 `import-pattern-masks.mjs`）：
     - 先對 `2048×2048` 進行 2×2 區塊平均／無損降採樣為 `1024×1024` 8-bit RGBA（`colorType 6`）；
     - `fur_base` 走 `white_fur`（`processWhiteFur`）；
     - `linework` 走 `white_line`（`processWhiteLine`）；
     - `mask_*` 走 `black_mask`（`processBlackMask`），嚴格裁切於同姿勢新 `fur_base` Alpha 範圍內（`mask.alpha <= fur_base.alpha`，零溢邊），且三花 `mask_calico_patch_a` 與 `mask_calico_patch_b` 走 `scripts/art-pipeline/calico-alpha.mjs`（`separateCalico`）確保 A/B 雙邊非零 Alpha 零交集（並清理孤立低 Alpha 噪點）。
   - 核對線稿與新毛底對齊誤差、輪廓無白邊／殘底、21 張 PNG 皆為 `1024×1024` 8-bit RGBA (`colorType 6`)。
3. **清冊與腳點同步：**
   - 更新 `assets/cats/poses/manifest.json`（各檔 `bytes`、`sha256`、`width`/`height`、來源與處理備註；保留 Schema v2 相容欄位）。
   - 更新 `assets/registry/poses.registry.json`（`output.sha256`、`source.rawPath` 採核准前綴 `D:\Dropbox\ai-bridge\shinuan\...`、`source.rawSha256` 與處理鏈紀錄，確保 `corepack pnpm art:verify` 全數通過）。
   - **連動檢查重點色／白襪腳部遮罩座標：** 檢查 `packages/cat-compositor/src/compositor.ts` 之 `POSE_PAWS`、`apps/android-vertical-slice/nitro-png-codec/src/main/java/com/shinuan/pngcodec/compositor/CatCompositorCore.kt` 之 `posePaws`，以及對應測試 `tests/unit/cat-compositor-pose-slots.test.ts` 與 `PosePointTest.kt`——依新 21 張重繪輪廓重新量測並雙端同步 300 單位座標，確保 `colorpoint` 姿勢腳部著色準確命中新爪部、無錯位或胸頸誤染。

### 3.2 修正標準坐姿／一般姿勢肚子多出 `slot_paw_pad_L`／`slot_paw_pad_R`（D03）

1. **問題根因：**
   - `packages/cat-rive-bridge/src/rive-pack.ts:77-78` 將 `slot_paw_pad_L`／`slot_paw_pad_R` 定義為 `closeup`（特寫／舉掌互動用），但：
     - `assets/rive/shinuan-cat-rml/scene.rml` 中 `slot_paw_pad_L`（`id="0:54"`）與 `slot_paw_pad_R`（`id="0:57"`）預設可見且在 `idle`、`walk`、`sit`、`eat`、`pet`、`local_run_chase`、`local_jump_prep`、`local_land_squash` 等一般動畫設為 `opacity="1"`（僅 `sleep`、`local_jump_air`、`local_belly_roll` 設為 `0`）；
     - Web 與 Android 共用之 `snapshot-layout.ts`（`REST_POSE_SLOTS`）及 `WidgetSnapshot.kt` 亦於靜態坐姿快照中繪製 `slot_paw_pad_L`／`slot_paw_pad_R`，導致標準坐姿貓咪已顯示 4 隻獨立四肢，肚子下方卻仍疊出兩顆粉紅肉球。
2. **修正要求：**
   - 明定在標準坐姿、站姿、行走、吃飯、撫摸、追逐、起跳預備、落地緩衝、蜷睡、飛躍、翻肚等**所有一般姿勢與靜態坐姿預覽快照下，`slot_paw_pad_L` 與 `slot_paw_pad_R` 一律預設隱藏**；僅在明確特寫／舉掌互動狀態才顯示（保留 17/20 槽 `EXPECTED_SLOTS` 資產契約與 `closeup` 語意不變）。
   - 同步檢查並更新 `assets/rive/shinuan-cat-rml/scene.rml`（調整後執行 `corepack pnpm rive:build` 重編 `.riv` 與 manifest，並確認 `rive:verify` 與各端 `rivManifest.generated.ts` 同步）、`packages/cat-rive-bridge/`、`scripts/rive-build.mjs`、Web／Android `snapshot-layout.ts`（注意維持雙端 `view-model-drift.test.ts` 位元組一致）與 `WidgetSnapshot.kt`、預覽腳本及對應測試（如 `snapshot-layout.test.ts`、`view-model.test.ts`、`cat-rive-core.test.ts` 等）。
   - **批判性審查提醒：** 若發現特寫／舉掌觸發介面（如 `CatMainVM` 是否有既定屬性或動畫軌）在既有規格中有未明確處，**先於動工前寫入 `blocked-questions.md` 呈請 PO 裁定**，不得自行新增未核准之 ViewModel 屬性致破壞 `EXPECTED_VM_PROPERTIES` 12 屬性契約。

### 3.3 姿勢錨點微調與整貓合成驗收圖集（D06）

1. **幾何與錨點檢查：**
   - 依新入庫的 3 組重繪軀幹輪廓，實測其在 `1024×1024` 與 Rive Artboard 下的頸口、耳部遮擋、尾根銜接與身體中心座標，檢查 `assets/rive/shinuan-cat-rml/scene.rml` 中 `sleep`、`local_jump_air`、`local_belly_roll` 與 `pose_adjust_*` 之頭／耳／尾錨點、縮放與繪製順序：
     - `sleep_curl`：頭與實心肩頸領口自然銜接（無舊版中空黑縫與浮動橢圓線）、尾尖不破圖。
     - `jump_leap`：向右與向左（`turnDir < 0` 鏡像）皆自然、無短尾屁股能正確接合獨立尾巴。
     - `belly_roll`：翻肚遮擋順序自然、無斷肢穿插或假短尾殘留。
2. **整貓合成驗收預覽圖集（存於 Dropbox，嚴禁入主 Repo）：**
   - 於 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\` 產出整貓合成驗收預覽圖集（建議可使用 `scripts/preview-pattern-coverage.ts` 或獨立暫存檢視腳本產圖，產後勿留未清理之臨時腳本於主 Repo）：
     - 涵蓋 `sleep_curl`、`jump_leap`（正向與水平鏡像）、`belly_roll` 3 種姿勢 × 多花色（至少含純色 `solid`、重點色 `colorpoint`、虎斑 `tabby_mackerel`、賓士 `bicolor_tuxedo`、三花 `calico`、星空 `starry_rare`）；
     - 涵蓋標準坐姿整貓預覽（含靜態快照與 Rive 基準截圖 `pnpm rive:screenshot`），目視確認肚子下方已完全無多餘肉球。
   - 開發端須親自檢視所有產出預覽圖並於 `delivery-summary.md` 如實回報目視檢查結果與各檔檔名。

### 3.4 交付與雙門檻規範

- 全程遵守 `TEMPLATE-prompt-claude-dev.md` 指示：AI Manager 切出獨立 worktree 後派遣 `developer` 子代理實作（防汙染、額度紀律、模型選擇記於 `PROGRESS.md`），開工前先做批判性審查（有疑義即寫 `blocked-questions.md` 停工回報 PO），完成後執行全套驗證、寫完整 `dev/delivery-summary.md`（含 D01～D06 對照表與 `## 待 PO 裁定` 一節）、建立 PR 並將 `delivery-summary.md` 全文以 `gh pr comment` 貼成 PR 留言，對話視窗僅回報 3 行以內。

---

## 4. 驗收條件（AC）

- [ ] **AC-1（21 張重繪姿勢入庫與像素品質）：**
  - `assets/cats/poses/` 21 張 PNG 全數替換為由 `batch-08-redraw`（6 張）＋ `batch-09-redraw`（15 張）經 JPEG 解碼、無損去背、降採樣產出之 `1024×1024` 8-bit RGBA (`colorType 6`) PNG。
  - `check-pattern-coverage.ts` 驗證零缺漏、零溢邊（`mask alpha <= fur_base alpha`）、三花 A/B 雙邊非零 Alpha 零交集；`assets/cats/poses/manifest.json` 與 `assets/registry/poses.registry.json` 同步更新且 `corepack pnpm art:verify` 退出碼 `0`。
  - 雙端（TS `POSE_PAWS` 與 Kotlin `posePaws`）及測試已依新輪廓同步更新且一致。
- [ ] **AC-2（隱藏一般姿勢 `slot_paw_pad_L`／`slot_paw_pad_R`）：**
  - 標準坐姿／站姿／行走／蜷睡／飛躍／翻肚等一般姿勢與靜態坐姿快照皆預設隱藏 `slot_paw_pad_L`／`slot_paw_pad_R`，不重疊於 4 隻腳的肚子下方；`closeup` 契約與 17/20 槽命名不變。
  - 若更新 `scene.rml`，已完成 `corepack pnpm rive:build` 並同步 `.riv`／manifest／generated files，且 `corepack pnpm rive:verify` 退出碼 `0`；Web／Android `view-model-drift.test.ts` 全綠通過。
- [ ] **AC-3（錨點微調與整貓預覽圖集）：**
  - 3 種姿勢之頭／耳／尾錨點與遮擋自然；`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\` 產出完整預覽圖集（含 3 姿勢 × 多花色、雙向飛躍鏡像、標準坐姿無肉球驗證），且未將預覽圖集 commit 進主 Repo。
- [ ] **AC-4（全套回歸、守門與工作區保護）：**
  - 主工作區 `D:\Joy codes\shinuan\` 維持於原實驗分支 `exp/3d-filament-overlay-poc` 零異動；所有變更僅位於獨立 worktree 任務分支 `art/issue-260-pose-redraw-pawpad`。
  - `corepack pnpm typecheck`、`corepack pnpm test`、`corepack pnpm art:verify`、`corepack pnpm exec tsx scripts/check-pattern-coverage.ts`、`corepack pnpm rive:verify`、`node scripts/check-shinuan-integrity.mjs` 全部退出碼 `0`。
  - 零修改 `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`、`assets/cats/{exotic_flat_face,shared_variants,limb_masks,pattern_masks}/`。
- [ ] **AC-5（交付紀錄與上鏈合規）：**
  - `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\delivery-summary.md` 附完整 `SIGN v3` 署名、D01～D06 對照表、`## 待 PO 裁定` 一節（無則寫「無」）、PR 附角色分工與 `## QA 注意事項（相關踩雷）` 及外部 Code Review 派工單，並將 `delivery-summary.md` 全文以 `gh pr comment` 貼上 PR。

---

## 5. 相關踩雷提醒（`pitfalls\PITFALLS.md`）

- **`PIT-014`（修正時只盯當輪項目，漏做 PO 裁定或改壞先前已落實裁定）：** 交付摘要必附 D01～D06 對照表，核對每條落實位置與狀態。
- **`PIT-015`（驗收只看讀回值，漏掉 Rive 換圖其實沒顯示或未更新）：** 不可只看測試與 JSON 讀回；必須實際檢視預覽合成圖與 `pnpm rive:screenshot` 輸出圖檔確認肉球已隱藏、新姿勢圖層正確顯示。
- **`PIT-021`（QA 執行中並行重負載導致 `TC-B1-04` 超標）：** 本單改動 `packages/cat-compositor` 或 `poses` 資產池時，`corepack pnpm test` 已採 `--maxWorkers=1` 分跑效能測試；交付自測不可並行其他重負載工作。
- **`PIT-022`（worktree 清理與 `.claude/agents/` 異常）：** 獨立 worktree 建議使用短路徑（如 `D:\Temp\shinuan-art-03-redraw`），結束前核對 `git status --short` 確認無多餘檔案或意外刪除。
- **`PIT-023`（重負載測試未設時限逾時 20s）：** 凡載入完整資產池（`loadCatAssetPoolFromDirectories`）或大量合成的測試，`beforeAll` 與每個重負載 `it` 均須明定 `HEAVY_TIMEOUT = 120_000`。

---

## 6. 停工條件

遇以下任一情況立即停止並寫入 `D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\blocked-questions.md` 回報 PO，不得自行拍板：
1. `slot_paw_pad_L`／`slot_paw_pad_R` 特寫／舉掌顯示觸發機制需要新增 `CatMainVM` 屬性或改動狀態機契約，或發現 17/20 槽與快照測試存在規格衝突須裁定取捨。
2. 實作需要修改 `packages/game-core/`、`docs/PRD/`、其他鎖死資產集（`exotic_flat_face`／`shared_variants`／`limb_masks`／`pattern_masks`）或安裝／更新任何依賴套件（`pnpm-lock.yaml`）。
3. 21 張定稿原稿經無損去背或降採樣後發現無法滿足 `check-pattern-coverage.ts`（如原稿殘缺導致遮罩無內容、線稿與毛底嚴重錯位）。
