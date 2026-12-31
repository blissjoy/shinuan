# Antigravity 產圖提示詞與資產索引

> 本文件為 Issue #423 之補充紀錄，依據基準提交 `f3ef2fa9635dac47e247a1a46e8d2a0599a2b5d4` 與當時的 Master PRD `v2.1.41` 整理歷來 agy（Antigravity）圖檔產圖工具呼叫 Prompt 與登錄清冊對照索引。
>
> 本次整合基準為 `f3d26c1`（Master PRD `v2.1.42`），沿用原始查核時點的分組與證據強度。兩張母圖的指令僅供追溯，未重跑裁切，無法證明每張切圖對應的實際呼叫。
>
> 既有總表連結：[PHASE-B-ART-PROMPTS-CATALOG.md](./PHASE-B-ART-PROMPTS-CATALOG.md)。本文件僅如實彙整已紀錄之資料，**不改變任何資產授權條款，亦不聲稱內容已通過人工驗證**。

<a id="toc"></a>
## 目錄導覽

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
## 統計總覽

本次共涵蓋 **161 項資產**。原分組收錄 149 項，另有 12 張由兩張合圖切出。去重後的工具提示詞共 **120 段**，本文收錄 118 段，另兩段原文與切圖對照僅收錄在既有總表。

- [2-1 狀態氣泡圖示（8 張）](./PHASE-B-ART-PROMPTS-CATALOG.md#batch-02-status-icons)
- [2-2 照護與互動道具（4 張）](./PHASE-B-ART-PROMPTS-CATALOG.md#batch-02-care-props)

### 原分組統計（不含上述 12 張切圖）

| 統計項目 | 數量 | 說明 |
| --- | ---: | --- |
| 原分組資產數 | 149 | 完整涵蓋全部資產 ID，不遺漏、不合併 |
| 群組 A：逐字證據資產 | 2 | 具逐字對應證據之工具 Prompt 綁定 |
| 群組 B：按名稱候選資產 | 80 | 按名稱比對之候選呼叫，含重試所有候選皆保留 |
| 群組 C：既有總表定位資產 | 67 | 以 [PHASE-B-ART-PROMPTS-CATALOG.md](./PHASE-B-ART-PROMPTS-CATALOG.md) 錨點與標題定位 |
| 既有總表項目附有 SHA-256 雜湊 | 67 | 58 筆沿用原紀錄，9 筆由總表原文補算 |
| 程式比對既有總表圍欄命中數 | 67 / 67 | 比對基準提交 `f3ef2fa` 總表的 344 個圍欄區塊之 SHA-256。加上本次兩個合圖區塊後共 346 個，新增區塊不計入 67 / 67 |
| 清冊與工具呼叫的關聯筆數 | 117 | 含重試候選，同一呼叫可對應多張資產 |
| 未綁定之額外工具呼叫 | 13 | 另列專節，提供名稱候選供查找 |
| 本文原文庫去重 Prompt 數 | 118 | 每段附 SHA-256 與錨點。另 2 段只收錄在總表，兩份文件合計 120 段 |

### 原始分組的 `fidelity` 欄位分布（149 筆）

以下為歷史欄位統計。查核時須分清逐字對應、名稱候選及總表定位。名稱或文件雜湊相符，不能據此認定採用版本或授權通過。

| 原始 `fidelity` 值 | 資產筆數 |
| --- | ---: |
| `name-matched-record` | 147 |
| `verbatim` | 2 |

<a id="evidence-limitations"></a>
## 證據等級與使用限制

1. **證據等級區分**：
   - **逐字證據（2 筆）**：登錄清冊項目與工具呼叫 Prompt 之間具明確逐字證據紀錄。
   - **按名稱候選（80 筆）**：依檔案或呼叫名稱對應之候選工具呼叫。若單一資產曾進行多次重試，**所有候選呼叫皆完整保留**，不臆測或裁決最終採用版本。
   - **既有總表定位（67 筆）**：清冊中無獨立工具 Prompt 綁定，改以 [PHASE-B-ART-PROMPTS-CATALOG.md](./PHASE-B-ART-PROMPTS-CATALOG.md) 之章節錨點（如 `#sec-313`）與標題定位；67 筆均可比對總表原文。
   - **未綁定呼叫（13 筆）**：存在於工具紀錄但未綁定至登錄清冊之呼叫，獨立列於[未綁定之額外工具呼叫](#unbound-calls)。
2. **資料邊界與不推論原則**：
   - 僅收錄已紀錄之 agy 工具呼叫資料，**不推論、不補寫未紀錄之呼叫**。
   - **不混入 Gemini 網頁版**或其他非 agy 工具來源之產圖 Prompt。
   - 不包含私人路徑、機密憑證、完整對話全文或模型內部思考內容。
3. **授權與驗證聲明**：
   - 本文件僅作技術彙整與索引，**不改變任何既有圖檔或文字之授權條款**。
   - 所有雜湊值與對應關係均由程式依輸入資料直接產生，**不構成人工審核或已驗證之聲明**。

<a id="grouped-index"></a>
## 分組索引（149 筆登錄清冊資產）

<a id="prefix-index"></a>
### 依資產前綴速查

| 集合 | 總數 | 逐字證據 | 按名稱候選 | 既有總表定位 |
| --- | ---: | ---: | ---: | ---: |
| exotic_flat_face | 8 | 2 | 6 | 0 |
| shared_variants | 72 | 0 | 72 | 0 |
| poses | 8 | 0 | 0 | 8 |
| side_walk | 49 | 0 | 0 | 49 |
| scene | 12 | 0 | 2 | 10 |

<a id="group-verbatim"></a>
### 群組 A：逐字證據資產（2 筆）

以下資產具逐字對應之 agy 工具呼叫證據，點擊 Prompt Key 可跳至原文圍欄與完整 SHA-256。

| # | 資產 ID | 檔案 | 證據標記 (`fidelity`) | 呼叫紀錄（`step` / `name` / Prompt Key） |
| ---: | --- | --- | --- | --- |
| 1 | `exotic_flat_face:ear_L__small_round__linework` | assets/cats/exotic_flat_face/ear_L__small_round__linework.png | `verbatim` | step 4｜ear_pair__small_round__linework｜[`Paea89d989fb9`](#prompt-Paea89d989fb9) |
| 2 | `exotic_flat_face:ear_R__small_round__linework` | assets/cats/exotic_flat_face/ear_R__small_round__linework.png | `verbatim` | step 4｜ear_pair__small_round__linework｜[`Paea89d989fb9`](#prompt-Paea89d989fb9) |

<a id="group-candidate"></a>
### 群組 B：按名稱候選資產（80 筆）

以下資產依名稱對應至 agy 工具呼叫候選；同一資產若有多筆重試紀錄，所有候選皆完整列出並連結至對應原文圍欄。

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
### 群組 C：既有總表定位資產（67 筆）

以下資產改以既有總表 [PHASE-B-ART-PROMPTS-CATALOG.md](./PHASE-B-ART-PROMPTS-CATALOG.md) 之章節錨點與標題定位；67 筆均附總表原文雜湊。標示「文件補算」的 9 筆按檔名與章節定位，以 UTF-8、LF 計算文字區塊內容的 SHA-256，排除圍欄和結尾換行。這 9 段與封存的 118 段工具提示詞均無完全相符者，只能核對文件版本，無法證明實際送出的指令或最終採用版本。

| # | 資產 ID | 檔案 | 證據標記 (`fidelity`) | 既有總表定位（標題與錨點） | 雜湊值 (`hash`) | 既有圍欄雜湊比對 |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `poses:body_torso__pose_side_crouch__fur_base` | assets/cats/poses/body_torso__pose_side_crouch__fur_base.png | `name-matched-record` | [1-3-A｜側面蹲伏落地（`pose_side_crouch`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `ee367cc8cede083c4183f2b455b57fef07363721f3bd22347cf0d8d1e83afd55` | 雜湊相符 |
| 2 | `poses:body_torso__pose_side_crouch__linework` | assets/cats/poses/body_torso__pose_side_crouch__linework.png | `name-matched-record` | [1-3-B｜側面蹲伏落地（`pose_side_crouch`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `8e4fa6fdd3c2de5aae8e14bce8721077001a4dfa24a6cd550f2f86467311e275` | 雜湊相符 |
| 3 | `poses:body_torso__pose_turn_15__fur_base` | assets/cats/poses/body_torso__pose_turn_15__fur_base.png | `name-matched-record` | [1-0-A｜20°～25° 剛起步微轉（`pose_turn_15`，追加第 4 張中間幀）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `137b4a1f1a020d16c96795cc42f9bf45d8625f92fae17e2cb32ef4899db68f26` | 雜湊相符 |
| 4 | `poses:body_torso__pose_turn_15__linework` | assets/cats/poses/body_torso__pose_turn_15__linework.png | `name-matched-record` | [1-0-B｜20°～25° 剛起步微轉（`pose_turn_15`，追加第 4 張中間幀）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `26a786c3b68f4f6ae77f44489d2dcc75571dc00cfe5eacec916eba690d6d8c1c` | 雜湊相符 |
| 5 | `poses:body_torso__pose_turn_34__fur_base` | assets/cats/poses/body_torso__pose_turn_34__fur_base.png | `name-matched-record` | [1-1-A｜3/4 面轉身中（`pose_turn_34`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `30460ca2f3f173b67d1d93ad16d85916f89ac544a5da0671deed57b68567cc77` | 雜湊相符 |
| 6 | `poses:body_torso__pose_turn_34__linework` | assets/cats/poses/body_torso__pose_turn_34__linework.png | `name-matched-record` | [1-1-B｜3/4 面轉身中（`pose_turn_34`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `f519742e15778fc58fe4711243cb43d6596ed89411874f32e4727360f75d56c8` | 雜湊相符 |
| 7 | `poses:body_torso__pose_turn_profile__fur_base` | assets/cats/poses/body_torso__pose_turn_profile__fur_base.png | `name-matched-record` | [1-2-A｜側面空中輪廓（`pose_turn_profile`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `cdd33b61d61c09171811c9377300e86c39d66ba20b787af5c00cac878d5a8a53` | 雜湊相符 |
| 8 | `poses:body_torso__pose_turn_profile__linework` | assets/cats/poses/body_torso__pose_turn_profile__linework.png | `name-matched-record` | [1-2-B｜側面空中輪廓（`pose_turn_profile`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `80aca6711e34921dcec4e992b971836870e90ed910da4624bb0f7fca579d196c` | 雜湊相符 |
| 9 | `side_walk:side_arm_near__normal__fur_base` | assets/cats/side_walk/side_arm_near__normal__fur_base.png | `name-matched-record` | [2-5-A｜近側前腳（`side_arm_near`；`side_arm_far` 由腳本壓暗衍生）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `f1682b2d2b9ee0a074d93520852a558b8692ae02588b1d58d9696afc30d19367` | 雜湊相符 |
| 10 | `side_walk:side_arm_near__normal__linework` | assets/cats/side_walk/side_arm_near__normal__linework.png | `name-matched-record` | [2-5-B｜近側前腳（`side_arm_near`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `6b9cd86a6872105bc5d234c73a56ab5235fc9495c60e7dd46b87fced92784c56` | 雜湊相符 |
| 11 | `side_walk:side_arm_near__short_legs__fur_base` | assets/cats/side_walk/side_arm_near__short_legs__fur_base.png | `name-matched-record` | [✅ 5-1-A｜短腿近側前腳（`side_arm_near__short_legs`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `9d941508b448caa9954e7fd3ea48ce672acf000072dc751a7530543170aa8c68` | 雜湊相符 |
| 12 | `side_walk:side_arm_near__short_legs__linework` | assets/cats/side_walk/side_arm_near__short_legs__linework.png | `name-matched-record` | [✅ 5-1-B｜短腿近側前腳（`side_arm_near__short_legs`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `c7fb30bd247ca444d9607b64b691bb972fff8edc4cbb48644b03a719323e74d2` | 雜湊相符 |
| 13 | `side_walk:side_chest_ruff__normal__fur_base` | assets/cats/side_walk/side_chest_ruff__normal__fur_base.png | `name-matched-record` | [2-4-A｜側面胸毛（`side_chest_ruff`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `a630602c62655291277be120c5109eb3a7f7c4493d262c469ba11c63ff771a91` | 雜湊相符 |
| 14 | `side_walk:side_chest_ruff__normal__linework` | assets/cats/side_walk/side_chest_ruff__normal__linework.png | `name-matched-record` | [2-4-B｜側面胸毛（`side_chest_ruff`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `e8baaeaf2a03548d8d97f16147aa3d6c4e674f3fd0dbde15aa8d8c59048145c9` | 雜湊相符 |
| 15 | `side_walk:side_ear_far__folded_tip__fur_base` | assets/cats/side_walk/side_ear_far__folded_tip__fur_base.png | `name-matched-record` | [✅ 2-6-A｜折耳・遠側（`side_ear_far__folded_tip`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `fb54b2313ecc685a0ab396fda92552645cab0742ef76fa6a2ea3d5ce2d59e28e` | 雜湊相符 |
| 16 | `side_walk:side_ear_far__folded_tip__linework` | assets/cats/side_walk/side_ear_far__folded_tip__linework.png | `name-matched-record` | [✅ 2-6-B｜折耳・遠側（`side_ear_far__folded_tip`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `3a0fc13037a8dda690406e1a2487bd0caf59fb83a50f2056ef6288644c960f80` | 雜湊相符 |
| 17 | `side_walk:side_ear_far__normal__fur_base` | assets/cats/side_walk/side_ear_far__normal__fur_base.png | `name-matched-record` | [2-3-A｜遠側耳（`side_ear_far`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `c349991148c2e70e23b3ecc33179dcee310332d57a1204f40992c49880edb6dc` | 雜湊相符 |
| 18 | `side_walk:side_ear_far__normal__linework` | assets/cats/side_walk/side_ear_far__normal__linework.png | `name-matched-record` | [2-3-B｜遠側耳（`side_ear_far`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `cbc6db5854030a966c6bd354676b87463dbc5e5c1eddbf79ec74635bc61e9d35` | 雜湊相符 |
| 19 | `side_walk:side_ear_far__small_round__fur_base` | assets/cats/side_walk/side_ear_far__small_round__fur_base.png | `name-matched-record` | [✅ 2-2-A｜小圓耳・遠側（`side_ear_far__small_round`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `c57d45e7bad5dece002939b551e552ea2ea86f9958679ac3f26c4a6ba2108784` | 雜湊相符 |
| 20 | `side_walk:side_ear_far__small_round__linework` | assets/cats/side_walk/side_ear_far__small_round__linework.png | `name-matched-record` | [✅ 2-2-B｜小圓耳・遠側（`side_ear_far__small_round`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `f754d5b55bc68851817dde86d1f5c16d6477c0307c91e7bed502e5092fba9646` | 雜湊相符 |
| 21 | `side_walk:side_ear_far__tufted_large__fur_base` | assets/cats/side_walk/side_ear_far__tufted_large__fur_base.png | `name-matched-record` | [✅ 2-4-A｜大簇毛耳・遠側（`side_ear_far__tufted_large`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `873c8dd2b67dfa7e81e77d3789c95c9c6c874f3ba4230ccc80f4708dc457105e` | 雜湊相符 |
| 22 | `side_walk:side_ear_far__tufted_large__linework` | assets/cats/side_walk/side_ear_far__tufted_large__linework.png | `name-matched-record` | [✅ 2-4-B｜大簇毛耳・遠側（`side_ear_far__tufted_large`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `d6a50dbdcea3a2e66a76724a56b566083a861f032c5bb3a71d19bb75ff7d8f6a` | 雜湊相符 |
| 23 | `side_walk:side_ear_near__folded_tip__fur_base` | assets/cats/side_walk/side_ear_near__folded_tip__fur_base.png | `name-matched-record` | [✅ 2-5-A｜折耳・近側（`side_ear_near__folded_tip`）— 灰階毛底（已重畫）（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `5c84eab0fb644559dd173e5682b3f54f357198ae0265a1268fdc1e2b31c12f52` | 雜湊相符 |
| 24 | `side_walk:side_ear_near__folded_tip__linework` | assets/cats/side_walk/side_ear_near__folded_tip__linework.png | `name-matched-record` | [✅ 2-5-B｜折耳・近側（`side_ear_near__folded_tip`）— 純線稿（已重畫）（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `08341c8b997ced5f41fe36d4b0b1fb57f353e615089f190f3f6da826ed7a5c19` | 雜湊相符 |
| 25 | `side_walk:side_ear_near__small_round__fur_base` | assets/cats/side_walk/side_ear_near__small_round__fur_base.png | `name-matched-record` | [✅ 2-1-A｜小圓耳・近側（`side_ear_near__small_round`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `ec27e1ebcb30115952a76089f5d17b570ab7b1ee551640d35167c58fae87f615` | 雜湊相符 |
| 26 | `side_walk:side_ear_near__small_round__linework` | assets/cats/side_walk/side_ear_near__small_round__linework.png | `name-matched-record` | [✅ 2-1-B｜小圓耳・近側（`side_ear_near__small_round`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `d36e05d4e8e5640760897bcb63567c51491754d5f998589321ff84208e6ba592` | 雜湊相符 |
| 27 | `side_walk:side_ear_near__tufted_large__fur_base` | assets/cats/side_walk/side_ear_near__tufted_large__fur_base.png | `name-matched-record` | [✅ 2-3-A｜大簇毛耳・近側（`side_ear_near__tufted_large`）— 灰階毛底（已重畫）（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `623ae6073dd65070ccc4bdb0c6df0fa121c37d729bef7b88ae13a16180a6e918` | 雜湊相符 |
| 28 | `side_walk:side_ear_near__tufted_large__linework` | assets/cats/side_walk/side_ear_near__tufted_large__linework.png | `name-matched-record` | [✅ 2-3-B｜大簇毛耳・近側（`side_ear_near__tufted_large`）— 純線稿（已重畫）（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `7f3aed95fd82c66c8e291a32a9d6604180cab13746611c688ac9672534f39ac4` | 雜湊相符 |
| 29 | `side_walk:side_eye_closed__normal__linework` | assets/cats/side_walk/side_eye_closed__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 30 | `side_walk:side_eye_iris__normal__base` | assets/cats/side_walk/side_eye_iris__normal__base.png | `name-matched-record` | [2-8-A｜側面眼睛虹膜底（`side_eye_iris`）（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `0fc3e6e7dd2f4334c102b9f41fb7cbc147597588dc93771c643b59a3c6b7999b` | 雜湊相符 |
| 31 | `side_walk:side_eye_open__almond__linework` | assets/cats/side_walk/side_eye_open__almond__linework.png | `name-matched-record` | [✅ 3-1-B｜杏仁眼・開眼（`side_eye_open__almond`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `7bfad81b40a74660d30ef2583ab1e03b025a59d90cf0ffaa15214b7eaa809786` | 雜湊相符 |
| 32 | `side_walk:side_eye_open__droopy_cute__linework` | assets/cats/side_walk/side_eye_open__droopy_cute__linework.png | `name-matched-record` | [✅ 3-2-B｜垂垂萌眼・開眼（`side_eye_open__droopy_cute`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `1f49abf767ff08feea0d5679c7fd7a8fb84d71b050fe58b1a2ec4e12e6f1b038` | 雜湊相符 |
| 33 | `side_walk:side_eye_open__normal__linework` | assets/cats/side_walk/side_eye_open__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 34 | `side_walk:side_head__chubby_round__fur_base` | assets/cats/side_walk/side_head__chubby_round__fur_base.png | `name-matched-record` | [✅ 1-1-A｜圓胖臉側面頭（`side_head__chubby_round`，不含耳朵）— 灰階毛底（已重畫）（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `0c027f483c5cfccf55c7ec5be6566a2ada178497c8fcd6fbb2ed6b696a5d2434` | 雜湊相符 |
| 35 | `side_walk:side_head__chubby_round__linework` | assets/cats/side_walk/side_head__chubby_round__linework.png | `name-matched-record` | [✅ 1-1-B｜圓胖臉側面頭（`side_head__chubby_round`，不含耳朵）— 純線稿（已重畫）（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `198f315e0eca992221211e885f669467f6f7937b4b4a0fd1894e3b43236c3632` | 雜湊相符 |
| 36 | `side_walk:side_head__flat_face__fur_base` | assets/cats/side_walk/side_head__flat_face__fur_base.png | `name-matched-record` | [✅ 1-2-A｜扁臉側面頭（`side_head__flat_face`，加菲極扁短吻、不含耳朵）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `11dc2378bfd12dbefa7fa563ae88e01f7c285b5b9acb6a71cd59d96025dadced` | 雜湊相符 |
| 37 | `side_walk:side_head__flat_face__linework` | assets/cats/side_walk/side_head__flat_face__linework.png | `name-matched-record` | [✅ 1-2-B｜扁臉側面頭（`side_head__flat_face`，加菲極扁短吻、不含耳朵）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `08b3c0d43857aae6ea4125d062d3ff1646ba479e14be8eff489359194ac4b734` | 雜湊相符 |
| 38 | `side_walk:side_head__normal__fur_base` | assets/cats/side_walk/side_head__normal__fur_base.png | `name-matched-record` | [2-2-A｜側面頭（`side_head`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `e8397b3bdec6df54a3adafffd55d0c59f6a84b1da39fa1ee6bb0ef0d025a8352` | 雜湊相符 |
| 39 | `side_walk:side_head__normal__linework` | assets/cats/side_walk/side_head__normal__linework.png | `name-matched-record` | [2-2-B｜側面頭（`side_head`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `90f7e378729037cc0eee8658972220f559f0eb36ae7d2fdc763f2c99f08a70a2` | 雜湊相符 |
| 40 | `side_walk:side_head__normal_earless__fur_base` | assets/cats/side_walk/side_head__normal_earless__fur_base.png | `name-matched-record` | [A｜無耳標準圓頭（side_head__normal_earless，不含耳朵）— 灰階毛底（`#sec-371`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-371) | `3b8a33e232dd3256d5ebf1ded2f2a0cb40ee99977b5953c9e955f4fd8060616d` | 文件補算 |
| 41 | `side_walk:side_head__normal_earless__linework` | assets/cats/side_walk/side_head__normal_earless__linework.png | `name-matched-record` | [B｜無耳標準圓頭（side_head__normal_earless，不含耳朵）— 純線稿（`#sec-371`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-371) | `7581fae44e06dcdfc54e0e1f51c251580159a7c1638d9f083db52efc32f6addb` | 文件補算 |
| 42 | `side_walk:side_head__square_muzzle__fur_base` | assets/cats/side_walk/side_head__square_muzzle__fur_base.png | `name-matched-record` | [✅ 1-3-A｜方吻側面頭（`side_head__square_muzzle`，不含耳朵）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `73823fe888821e50efc8f548ba6946134fed14584a9093a0d90af170edeb330b` | 雜湊相符 |
| 43 | `side_walk:side_head__square_muzzle__linework` | assets/cats/side_walk/side_head__square_muzzle__linework.png | `name-matched-record` | [✅ 1-3-B｜方吻側面頭（`side_head__square_muzzle`，不含耳朵）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `e9da8a7988757e114bb78414bd577e25ad42294edf2d883d2cc88c754f46c4a0` | 雜湊相符 |
| 44 | `side_walk:side_leg_near__normal__fur_base` | assets/cats/side_walk/side_leg_near__normal__fur_base.png | `name-matched-record` | [2-6-A｜近側後腳（`side_leg_near`；`side_leg_far` 由腳本壓暗衍生）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `94678decac7a0a90ec7d713488445c59541db745a01b00e57cd445fb62903624` | 雜湊相符 |
| 45 | `side_walk:side_leg_near__normal__linework` | assets/cats/side_walk/side_leg_near__normal__linework.png | `name-matched-record` | [2-6-B｜近側後腳（`side_leg_near`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `38b7236e6f89bb4efc9b7e01330c1eca40d5c16cb100051b01bed90753da7ed4` | 雜湊相符 |
| 46 | `side_walk:side_leg_near__short_legs__fur_base` | assets/cats/side_walk/side_leg_near__short_legs__fur_base.png | `name-matched-record` | [✅ 5-2-A｜短腿近側後腳（`side_leg_near__short_legs`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `205f65bac256f4ecd29cd9ed7b9facb79b5654be5a3a3e70099ab510ca30bb79` | 雜湊相符 |
| 47 | `side_walk:side_leg_near__short_legs__linework` | assets/cats/side_walk/side_leg_near__short_legs__linework.png | `name-matched-record` | [✅ 5-2-B｜短腿近側後腳（`side_leg_near__short_legs`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `52440c9e2ea40e8f0386da594e6d853ea93e7a5b2191900d63fee264a3d53122` | 雜湊相符 |
| 48 | `side_walk:side_mouth_closed__normal__linework` | assets/cats/side_walk/side_mouth_closed__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 49 | `side_walk:side_mouth_open__normal__linework` | assets/cats/side_walk/side_mouth_open__normal__linework.png | `name-matched-record` | [2-8-B｜側面眼／嘴表情線稿表（2×2 四格，腳本切 4 檔）（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `62d467384e6a1e36431ceee6992ae1d3cfb32f1e2b9d325c5c979d4dc286cfbe` | 雜湊相符 |
| 50 | `side_walk:side_tail__normal__fur_base` | assets/cats/side_walk/side_tail__normal__fur_base.png | `name-matched-record` | [2-7-A｜側面尾巴（`side_tail`，2026-12-22 v2 改為粗短蓬鬆無虎斑版）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `88f9f93e9f7edf29187f9a62fb29c248df8b9887b50a7c8213f0614f5ad6c165` | 雜湊相符 |
| 51 | `side_walk:side_tail__normal__linework` | assets/cats/side_walk/side_tail__normal__linework.png | `name-matched-record` | [2-7-B｜側面尾巴（`side_tail`，v2）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `a8a4ff5d879f2f920bd18db3930951be633321834608eca386accc1229f38389` | 雜湊相符 |
| 52 | `side_walk:side_torso__giant_fluffy__fur_base` | assets/cats/side_walk/side_torso__giant_fluffy__fur_base.png | `name-matched-record` | [✅ 4-2-A｜巨型蓬鬆身（`side_torso__giant_fluffy`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `3028b793ec243b376805dd5796016866200a8ce45518521aad5df35c8db2de36` | 雜湊相符 |
| 53 | `side_walk:side_torso__giant_fluffy__linework` | assets/cats/side_walk/side_torso__giant_fluffy__linework.png | `name-matched-record` | [✅ 4-2-B｜巨型蓬鬆身（`side_torso__giant_fluffy`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `7a92a4ef4c28ce3e3ba97b5f38c42ceddc1bbada3829fa8963e2e2b3b0ffb496` | 雜湊相符 |
| 54 | `side_walk:side_torso__large_fluffy__fur_base` | assets/cats/side_walk/side_torso__large_fluffy__fur_base.png | `name-matched-record` | [✅ 4-1-A｜蓬鬆大身（`side_torso__large_fluffy`）— 灰階毛底（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `17ba8f750db3839e9bc120920fe5f33cc40518507b42b5394b4b2a62ae8dc72a` | 雜湊相符 |
| 55 | `side_walk:side_torso__large_fluffy__linework` | assets/cats/side_walk/side_torso__large_fluffy__linework.png | `name-matched-record` | [✅ 4-1-B｜蓬鬆大身（`side_torso__large_fluffy`）— 純線稿（`#sec-331`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-331) | `943e661c3f5f6754808a777b3e183af2cf2335c9717292f0e0e87184919327d9` | 雜湊相符 |
| 56 | `side_walk:side_torso__normal__fur_base` | assets/cats/side_walk/side_torso__normal__fur_base.png | `name-matched-record` | [2-1-A｜側面軀幹（`side_torso`）— 灰階毛底（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `0f7dfe622dcb66fcf7555b8ad47652f52df705911db6dc86c0c2e014926a8c4d` | 雜湊相符 |
| 57 | `side_walk:side_torso__normal__linework` | assets/cats/side_walk/side_torso__normal__linework.png | `name-matched-record` | [2-1-B｜側面軀幹（`side_torso`）— 純線稿（`#sec-313`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-313) | `460bea0b9b3d5b9909b58ded508c982522cf8eaf6f35da3a1fa7e74240bad810` | 雜湊相符 |
| 58 | `scene:furn_cat_door__closed` | assets/scene/furniture/furn_cat_door__closed.png | `name-matched-record` | [✅ D-1｜關著的小貓門（`furn_cat_door__closed.png`，`840 × 1100`）（`#sec-371`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-371) | `c731561e69b91a470ea0b5ff69559da76c494dd87a67a783c7ed1d1d6246aa13` | 雜湊相符 |
| 59 | `scene:furn_cat_door__open` | assets/scene/furniture/furn_cat_door__open.png | `name-matched-record` | [✅ D-2｜打開的小貓門（`furn_cat_door__open.png`，`840 × 1100`）（`#sec-371`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-371) | `f6b29f9653245e9e33ff5dcedd60e50a60a735589fb566148550037a964c641a` | 雜湊相符 |
| 60 | `scene:furn_litter_box__both` | assets/scene/furniture/furn_litter_box__both.png | `name-matched-record` | [LB-04｜同時有便便＋尿塊的貓砂盆（`#sec-411`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-411) | `fe656c3d2948d01ca1a4505d290604d1c7fe87c3b7b851c01b8bac71a960134d` | 文件補算 |
| 61 | `scene:furn_litter_box__clean` | assets/scene/furniture/furn_litter_box__clean.png | `name-matched-record` | [LB-01｜乾淨貓砂盆（`#sec-411`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-411) | `d3618cd6ef113db5604606fd8f95001bd709da8571668c8592e07b6f1cbf07b8` | 文件補算 |
| 62 | `scene:furn_litter_box__pee` | assets/scene/furniture/furn_litter_box__pee.png | `name-matched-record` | [LB-03｜有尿塊的貓砂盆（`#sec-411`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-411) | `7b3a280b6e7a6b7be191af6b85b8525e740d73d3abf6c292ce2f8067343ba18c` | 文件補算 |
| 63 | `scene:furn_litter_box__poop` | assets/scene/furniture/furn_litter_box__poop.png | `name-matched-record` | [LB-02｜有便便的貓砂盆（`#sec-411`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-411) | `672506def0ab30b83b032cd13e520aaff9bc005597ba687e79401f0d486d6aa7` | 文件補算 |
| 64 | `scene:prop_home_house` | assets/scene/props/prop_home_house.png | `name-matched-record` | [✅ D-3｜桌面回家小房子（`prop_home_house.png`，`1024 × 1024`）（`#sec-371`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-371) | `f475f0955d806c754943903caeb99f1ed954d99d77fd64ead637aa43f9e48299` | 雜湊相符 |
| 65 | `scene:prop_kibble_pour` | assets/scene/props/prop_kibble_pour.png | `name-matched-record` | [BP-01｜倒掉飼料（`#sec-402`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-402) | `1770cdf0e6d8fa7df8d6a1d10c740a2c782af9147a9165d8ed025e1cb5aec7c5` | 文件補算 |
| 66 | `scene:prop_litter_scoop` | assets/scene/props/prop_litter_scoop.png | `name-matched-record` | [LS-01｜貓砂鏟圖示（`#sec-419`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-419) | `d8ee5e880349b91679670a1bdbdcf97eb8b3d057c2a696c3c9bdb8457d843775` | 文件補算 |
| 67 | `scene:prop_water_pour` | assets/scene/props/prop_water_pour.png | `name-matched-record` | [BP-02｜倒掉水（`#sec-402`）](./PHASE-B-ART-PROMPTS-CATALOG.md#sec-402) | `c0a30973e7f6045ae65d4097796f70a2b7ecd18553c66281032ed1ac5b159d3d` | 文件補算 |

<a id="unbound-calls"></a>
## 未綁定之額外工具呼叫（13 筆）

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
## 實際工具 Prompt 原文庫（118 筆去重）

所有實際工具 Prompt 皆以去重方式收錄於下，**逐字保留原始英文內容與換行於獨立圍欄**，並提供穩定錨點（`#prompt-<key>`）、易查名稱與完整 SHA-256 雜湊值。

### 原文庫速查索引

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
### P31c39c8b314f — arm_pair__standard__linework（exotic_flat_face:arm_L__standard__linework, exotic_flat_face:arm_R__standard__linework）

- **Prompt Key**：`P31c39c8b314f`
- **SHA-256**：`31c39c8b314fea7917566c6a54312da5be8723d3f0dce0b90bacc86e09af2efd`
- **關聯清冊資產（2 筆呼叫）**：`exotic_flat_face:arm_L__standard__linework`（按名稱候選／`name-matched-record`，step 4，`arm_pair__standard__linework`）；`exotic_flat_face:arm_R__standard__linework`（按名稱候選／`name-matched-record`，step 4，`arm_pair__standard__linework`）

```text
Create a 2D game modular character linework-only overlay on a 100% pure solid flat white (#FFFFFF) background. Use the first reference image (arm_pair__standard__fur_base.jpg, the symmetrical pair of grayscale cat front arms) as an EXACT pixel-locked silhouette guide: keep the exact position, size, proportions, spacing, and contour shape of both arms and paws without moving, resizing, or shifting anything. Use the second reference image (mom_exotic_cream.jpg) ONLY as the line-art style reference for the hand-drawn warm dark-brown colored-pencil stroke texture (#3A281E). Draw ONLY the clean warm dark-brown (#3A281E) colored-pencil outer contour tracing the exact silhouette of the two symmetrical front arms and paws from the first image, plus the two cute curved paw toe-divider lines on each front paw. Leave the top shoulder dome of each arm softly open (taper and fade out the side outlines before closing across the top dome, so the upper shoulder edge remains open). Remove ALL grayscale shading, ALL fur fill, ALL interior pencil strokes, ALL shadows, and ALL gray pixels—both the background AND the entire interior of the arms and paws must be 100% pure solid flat white (#FFFFFF). Clean crisp linework-only overlay, no torso, no cat head, no background texture, no checkerboard.
```

<a id="prompt-P1f6719094478"></a>
### P1f6719094478 — body_torso__chubby__linework（exotic_flat_face:body_torso__chubby__linework）

- **Prompt Key**：`P1f6719094478`
- **SHA-256**：`1f67190944781435fd10263c7b3b6bffdcbe90e1ea54105247dc61285dc3979d`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:body_torso__chubby__linework`（按名稱候選／`name-matched-record`，step 4，`body_torso__chubby__linework`）

```text
A 2D game modular character linework-only overlay image on a 100% pure solid flat white (#FFFFFF) background. Using the first reference image (the grayscale chubby sitting cat torso) as an EXACT pixel-locked silhouette guide without moving, shifting, or resizing its position or proportions, trace ONLY its outer contour and delicate chest fur tuft strokes, completely removing all gray fill and shading so that both the entire background and the entire interior of the torso are 100% pure solid flat white (#FFFFFF). Match the exact hand-drawn warm dark-brown colored-pencil linework style, fine textured grain, stroke thickness, and short wispy fur edge detailing (#3A281E) of the torso contour in the second reference image (the cream cat illustration). Trace the fluffy outer left slope, rounded left hip, gently curved bottom edge, rounded right hip, and right slope with fine warm dark-brown (#3A281E) colored-pencil fur-tuft strokes, while leaving the top neck dome edge softly open and unlined (no hard top outline) for modular head overlap. Inside the white torso, draw only a few delicate, sparse warm dark-brown (#3A281E) colored-pencil chest fur tuft strokes following the gentle V-shaped chest ruff curve from the first reference image. Strictly NO gray fill, NO fur color, NO shading, NO shadows, NO head, NO arms, NO legs, NO paws, NO tail, NO checkerboard pattern.
```

<a id="prompt-Paea89d989fb9"></a>
### Paea89d989fb9 — ear_pair__small_round__linework（exotic_flat_face:ear_L__small_round__linework, exotic_flat_face:ear_R__small_round__linework）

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
### P226d134be3e7 — eye_iris__standard__pupil_highlight（exotic_flat_face:eye_iris__standard__pupil_highlight）

- **Prompt Key**：`P226d134be3e7`
- **SHA-256**：`226d134be3e759845d02a635882ba22fe623dd8d9b31f50230d49389a650245a`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:eye_iris__standard__pupil_highlight`（按名稱候選／`name-matched-record`，step 4，`eye_iris__standard__pupil_highlight`）

```text
A flat 1024x1024 2D game modular facial overlay layer on a 100% uniform, solid, flat pure chroma-key neon green (#00FF00) background. Use the grey circular iris disc in the second reference image ONLY as an invisible center and diameter guide, and completely omit the grey iris itself. Match the soft hand-drawn 2D illustration pupil style of the cat in the first reference image, containing ONLY three elements centered in the square canvas: (1) One centered, round, soft-edged charcoal-black cat pupil (#1F1916) whose diameter is approximately 55% of the reference iris disc's diameter (about 41% of the total canvas width), with clean edge separation and zero green color spill; (2) One crisp, small, round pure-white (#FFFFFF) specular catchlight dot at the upper-left edge/inner upper-left quadrant of the pupil (around the 10:30 position); (3) One tiny, crisp, round secondary pure-white (#FFFFFF) sparkle dot at the lower-right of the pupil (around the 4:30 position, much smaller than the primary catchlight). Strictly NO grey iris disc, NO iris ring, NO eye outline, NO eyelids, NO cat face, NO fur, NO shadows, NO textures or gradients in the #00FF00 green background, and NO checkerboard.
```

<a id="prompt-P15a0e056f88d"></a>
### P15a0e056f88d — eyelid_expr__neutral__linework（exotic_flat_face:eyelid_expr__neutral__linework）

- **Prompt Key**：`P15a0e056f88d`
- **SHA-256**：`15a0e056f88d71185de4fb25bce6d97f91290de4ce07ddcf808a3f2a9b1d883b`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:eyelid_expr__neutral__linework`（按名稱候選／`name-matched-record`，step 4，`eyelid_expr__neutral__linework`）

```text
A minimal 2D game modular facial linework overlay on a 100% pure solid flat white (#FFFFFF) background. Using the exact canvas layout, horizontal spacing, width, vertical position, and upper arch curvature of the two eye sockets in the first reference image (eye_socket__big_round__linework.jpg), draw ONLY a symmetrical pair of gentle, neutral upper eyelid contour lines—two smooth, softly arched upper eyelid linework strokes floating on pure white, matching the exact position and upper curve of the two eye sockets in the first reference image. Render the lines in warm dark-brown hand-drawn colored-pencil strokes (#3A281E) matching the subtle organic colored-pencil line texture and stroke weight of the second reference image (mom_exotic_cream.jpg). Remove all green background, remove the lower eye socket outlines, and include NO sclera, NO eye white, NO iris, NO pupil, NO cat fur, NO face outline, NO shading, NO solid color blocks, NO shadows, and NO checkerboard pattern—strictly only the two gentle neutral upper eyelid contour lines in warm dark-brown (#3A281E) on a completely clean, uniform pure solid white (#FFFFFF) background.
```

<a id="prompt-P5aa1846c79e3"></a>
### P5aa1846c79e3 — nose__standard__linework（exotic_flat_face:nose__standard__linework）

- **Prompt Key**：`P5aa1846c79e3`
- **SHA-256**：`5aa1846c79e3c639cac301555dbd4e33249fad259c2ceada252fe4c0acf906a1`
- **關聯清冊資產（1 筆呼叫）**：`exotic_flat_face:nose__standard__linework`（按名稱候選／`name-matched-record`，step 4，`nose__standard__linework`）

```text
A square 1:1 2D game modular facial linework-only overlay. Use the first image (grayscale cat nose) as an EXACT pixel-locked silhouette and position guide: do NOT move, shift, scale, or resize the nose shape at all. Use the second image (cream exotic cat) strictly as the line-art style reference for the delicate warm dark-brown (#3A281E) colored-pencil linework around the nose. Replace all grayscale shading and fills from the first image with 100% pure solid flat white (#FFFFFF), leaving ONLY clean, delicate warm dark-brown (#3A281E) colored-pencil linework consisting of: (1) the outer nose contour tracing the exact silhouette of the first image, (2) two tiny curved nostril lines nestled in the left and right nostril recesses, and (3) a short vertical philtrum line at the bottom center tip extending slightly downward. The interior of the nose and the entire background MUST be 100% pure solid flat white (#FFFFFF). Do NOT draw any mouth, lip curves, fur, whiskers, gray shading, color fill, gradients, or checkerboard pattern. Linework-only overlay.
```

<a id="prompt-P9abb5952c3ab"></a>
### P9abb5952c3ab — body_torso_giant_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`P9abb5952c3ab`
- **SHA-256**：`9abb5952c3ab340d447169477e9c5ba4c29c62520fc5094675a5dfc352389199`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_bicolor_tuxedo`）

```text
A pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, scale, and proportions to the giant fluffy cat torso in the reference image, depicting a tuxedo bicolor cat chest-and-belly white fur mask (no head, no face, no limbs, no tail, no text). The entire background and all non-patterned areas (including the shoulders, outer flanks, upper neck rim, and outer canvas) are completely flat, uniform pure black (#000000) with zero gray shading, zero gradients, and zero body outline or contour lines. Only a single symmetrical pure white (#FFFFFF) chest-and-belly fur patch sits centered inside the torso's chest and plump lower belly area: shaped like a soft, full inverted pear or fluffy bib—narrower at the upper chest with a gentle concave dip below the neck opening to leave a dark black collar rim at the top, widening smoothly across the big round lower belly, and ending in a soft rounded bottom curve that aligns cleanly with the bottom edge of the reference torso without touching or clipping the canvas border. The left and right shoulders and outer flanks of the reference torso remain pure black (#000000) to represent the dark outer coat. All borders of the pure white patch feature fine, delicate, soft feathery long-fur brush strokes (feathery fur tuft edges) tapering cleanly into the pure black background, with solid pure white (#FFFFFF) interior and no gray internal shading or pencil lines.
```

<a id="prompt-Peed18472a861"></a>
### Peed18472a861 — body_torso_giant_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`Peed18472a861`
- **SHA-256**：`eed18472a861fdc2c576cfff9b08bb5c8c73444b622d0078c7dbcecb313492e4`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 5，`body_torso_giant_fluffy_mask_bicolor_tuxedo`）

```text
A 1:1 square pure black-and-white grayscale alpha mask image strictly aligned to the position and proportions of the giant fluffy cat torso in the reference image (no head, no face, no limbs, no tail, no text). The entire background and outer body areas are completely uniform pure black (#000000) with zero gray shading, zero gradients, and zero outline strokes. Inside the center of the reference torso silhouette, create ONLY the white chest-and-belly fur marking of a bicolor tuxedo cat: a single large, full, symmetrical pure white (#FFFFFF) fluffy inverted-pear / bib-shaped patch. Critically, this white patch MUST be noticeably narrower than the full torso width so that wide bands of pure black (#000000) remain along both the left and right shoulders and both left and right outer flanks (representing the dark tuxedo back and shoulder fur wrapping around the torso—do NOT copy the outer spiky silhouette of the torso's shoulders and sides). At the top, the white chest bib starts just below the reference neck collar with a gentle concave U-shaped dip, leaving a clear pure black collar area at the top of the chest; it stays narrower across the upper chest (occupying roughly the central 40-45% width), then swells smoothly and generously outward into a plump, rounded pear-shaped belly across the lower half (occupying roughly the central 55-65% width, still leaving clear pure black side flanks on both left and right), and its smooth rounded bottom edge aligns cleanly with the lower belly edge of the reference torso without clipping. Every edge around the white inverted-pear patch features delicate, natural, soft feathery long-fur brush strokes (fine soft fur wisps tapering softly into pure black #000000), with a solid pure white (#FFFFFF) center.
```

<a id="prompt-Pa6fdf06a5780"></a>
### Pa6fdf06a5780 — body_torso_giant_fluffy_mask_bicolor_tuxedo_v2（shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`Pa6fdf06a5780`
- **SHA-256**：`a6fdf06a57805efeec93679741b9d5e02e5d31acdc1770e38527e9b5c377ca7b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 7，`body_torso_giant_fluffy_mask_bicolor_tuxedo_v2`）

```text
A 1:1 square pure black-and-white grayscale alpha mask image strictly aligned in position, scale, and proportions to the giant fluffy cat torso in the reference image (no head, no face, no limbs, no tail, no text). The entire background and all outer body regions are completely uniform pure black (#000000) with zero gray background, zero gradients, and zero body outline lines. Centered inside the torso silhouette is ONLY a single symmetrical pure white (#FFFFFF) tuxedo-cat chest-and-belly fur patch shaped like a soft, full inverted pear / bib (narrower at the upper chest and generously wide across the plump lower belly): at the top below the reference neck collar (around 20% from the top), the upper edge has a gentle concave dip leaving a dark black neck collar rim above it, with softly rounded upper chest corners (do NOT make sharp upward-pointing horns or vest straps at the top); the upper chest stays narrower (leaving generous pure black shoulder fur on both left and right sides), then swells smoothly outward into a large, plump, rounded white belly (leaving clear pure black side flanks on both left and right sides of the torso), and ends in a broad, softly rounded bottom curve that hugs the lower edge of the reference torso without clipping. Every edge of the white patch is finished with fine, delicate, soft feathery long-fur strokes tapering cleanly into the pure black (#000000) background, with a solid pure white (#FFFFFF) interior.
```

<a id="prompt-P0b2da5ca9da0"></a>
### P0b2da5ca9da0 — body_torso_giant_fluffy_mask_calico_patch_a（shared_variants:body_torso__giant_fluffy__mask_calico_patch_a）

- **Prompt Key**：`P0b2da5ca9da0`
- **SHA-256**：`0b2da5ca9da00f06cdad9dfa72f1e014f157a56f011635d7e76b3e99977f9673`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_calico_patch_a`）

```text
A clean 1:1 square black-and-white grayscale alpha mask image based strictly on the exact torso silhouette position, scale, and proportions of the fluffy cat torso in the reference image. The entire background and all non-patch areas must be completely uniform, flat, pure solid black (#000000) with zero grey tint, zero body outline, zero contour lines, zero shading, and zero gradients. Remove all of the reference torso's grey fur texture, neck opening, and outer outline—do not show the body silhouette itself. Strictly within the invisible bounds of the reference torso's contour, paint exactly 3 separate, independent, pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy, feathered long-fur edges fading gently into the pure black background: (1) one medium-sized patch on the upper-left shoulder and upper-left flank, (2) one larger patch on the lower-right belly and lower-right flank, and (3) one smaller accent patch on the upper-middle-right chest/side area. The 3 white patches together cover only about 25% to 35% of the torso area, leaving wide, clean pure black (#000000) gaps in the upper-center, top-right, center, and lower-left belly. No cat head, no face, no limbs, no tail, no text, no gray body background, only pure white soft-fur-edged patches on a completely flat #000000 black background.
```

<a id="prompt-P3a3a6b2d620a"></a>
### P3a3a6b2d620a — body_torso_giant_fluffy_mask_calico_patch_b（shared_variants:body_torso__giant_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P3a3a6b2d620a`
- **SHA-256**：`3a3a6b2d620a711bb6433115ec32865f5dbc43674ac77cd7ce3a6b7b955edf37`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 4，`body_torso_giant_fluffy_mask_calico_patch_b`）

```text
Create a 1:1 square grayscale black-and-white alpha mask image for a giant fluffy cat torso's calico patch layer B. Use the first reference image (the fluffy white cat torso silhouette) strictly for exact body position, scale, and downward-flowing long fur direction. Use the second reference image ONLY as a negative exclusion reference: DO NOT include or copy any of the white patches from the second image—all areas that are white in the second image must remain completely pure solid black #000000 in this output. On a completely uniform pure black #000000 background (no gray background, no body outline, no shadows, no gradients, no cat head, no face, no limbs, no tail, no text), draw ONLY 3 separate, independent, irregular organic cloud-like patches in pure white #FFFFFF with delicate, soft, fluffy long-fur feathered edges (soft fluffy fur-edge patches flowing downward and outward matching the fur texture of the first reference). Position the 3 patches strictly inside the cat torso contour of the first reference image, staggered to complement and completely avoid overlapping the patches in the second image: (1) one medium-sized fluffy patch on the lower-left belly area (roughly lower-left quadrant inside the wide belly contour); (2) one small-to-medium fluffy patch on the upper-center to slightly upper-right chest just below the neck opening (above the small mid-right patch of the second image and to the right of its upper-left patch); (3) one smaller accent fluffy patch near the dead-center slightly to the right (centered around the open middle pocket between the three patches of the second image). The total area of these 3 white patches should be about 18% to 28% of the torso area, with natural black spacing between them. Pure #000000 black background and crisp #FFFFFF white cores with fine furry feathered edges only.
```

<a id="prompt-P44c948ecf08b"></a>
### P44c948ecf08b — body_torso_giant_fluffy_mask_calico_patch_b_v2（shared_variants:body_torso__giant_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P44c948ecf08b`
- **SHA-256**：`44c948ecf08bb0f52ac88fcf7902204442d10fcdd9c1b7d19e4d9e5e5a3ad133`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 6，`body_torso_giant_fluffy_mask_calico_patch_b_v2`）

```text
Create a 1:1 square black-and-white alpha mask image for a giant fluffy cat torso's calico patch layer B. Use Image 1 (white fluffy cat torso) strictly for exact body contour, scale, and downward-flowing long fur direction. Use Image 2 ONLY as a strict exclusion map: DO NOT copy Image 2's patches, and DO NOT place any white pixels anywhere that Image 2 already has white pixels. Pure uniform solid black #000000 background only (no gray background, no body outline, no shadows, no gradients, no face, no head, no limbs, no tail, no text). Draw ONLY 3 separate, independent, irregular organic cloud-like patches in pure white #FFFFFF with soft, fine, fluffy long-fur feathered edges (soft fluffy fur-edge patches), strictly inside Image 1's torso contour and completely non-overlapping with Image 2: (1) Lower-left belly: one medium-sized fluffy irregular cloud patch positioned in the lower-left belly area (roughly 20% to 48% from left, 58% to 85% from top), staying strictly below Image 2's upper-left patch and cleanly left of Image 2's lower-right patch; (2) Upper-center / slightly upper-right chest: one small-to-medium horizontally-angled organic fluffy cloud patch tucked high on the upper chest just below the neck rim (roughly 48% to 70% from left, 20% to 30% from top), staying strictly ABOVE Image 2's small mid-right patch (which starts at ~31% from top) and to the right of Image 2's upper-left patch; (3) Center slightly right accent: one smaller rounded organic fluffy accent patch tucked into the empty center pocket (roughly 46% to 56% from left, 47% to 57% from top), cleanly separated from all three patches in Image 2 with natural black gaps around it. Total white area of the 3 patches should be ~18% to 28% of the torso. Pure #000000 black background and #FFFFFF white fur-edged patches only.
```

<a id="prompt-Pbdcd1963e071"></a>
### Pbdcd1963e071 — body_torso_giant_fluffy_mask_starry_rare（shared_variants:body_torso__giant_fluffy__mask_starry_rare）

- **Prompt Key**：`Pbdcd1963e071`
- **SHA-256**：`bdcd1963e0711f8a623c97ae60a708b4e9cdba0c30947241b6d27b1e0e76422a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_starry_rare`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_starry_rare`）

```text
Create a pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire canvas background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy glow, NO fur texture, and NO body outline or silhouette contour lines whatsoever. Strictly inside the safe inner chest and belly region of the reference fluffy cat torso (well inset from the neck opening and outer fur edges, roughly within the central-lower area), scatter a sparse, airy, and dreamy pattern of pure white (#FFFFFF) starry elements: 4 to 5 delicate small white four-pointed sparkle stars with very faint soft glow rays, and approximately 12 to 16 tiny circular white micro-dots of slightly varying small sizes. The distribution must be very sparse, balanced, and ethereal, never dense or messy. Do NOT draw any cat torso, fur, outline, face, head, limbs, tail, moon, text, or border.
```

<a id="prompt-P21c2647d36b6"></a>
### P21c2647d36b6 — body_torso_giant_fluffy_mask_starry_rare_v2（shared_variants:body_torso__giant_fluffy__mask_starry_rare）

- **Prompt Key**：`P21c2647d36b6`
- **SHA-256**：`21c2647d36b660a030d8edd279becaa99fdd94e8901dc1a7f7cf4394d7ab8e6f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_starry_rare`（按名稱候選／`name-matched-record`，step 5，`body_torso_giant_fluffy_mask_starry_rare_v2`）

```text
Create a 1:1 pure black-and-white grayscale alpha mask image using the reference image strictly as a hidden spatial boundary guide for placement. The entire background MUST be 100% uniform, flat, solid pure black (#000000) with NO gray background, NO foggy large gray patches, NO fur texture, and NO body outline or contour lines whatsoever. Distribute the white (#FFFFFF) starry pattern gracefully across BOTH the upper-central chest area (from 28% to 52% from top, 35% to 65% horizontally) AND the central belly area (from 52% to 78% from top, 30% to 70% horizontally) of the reference fluffy cat torso, keeping a safe inward margin from the neck opening and outer fur edges. Place exactly 5 delicate, small pure white four-pointed sparkle stars with very subtle soft white glow/rays, well-spaced across both the chest and belly (for example, 2 on the chest and 3 across the mid-to-lower belly), plus about 14 tiny circular white shimmer dots of varying small sizes scattered sparsely and airily throughout the chest and belly. Keep the whole composition sparse, clean, balanced, and dreamy, never dense or cluttered. Do NOT draw any cat body, fur, outline, face, head, limbs, tail, moon, text, or border.
```

<a id="prompt-P2e00d4ed9ff5"></a>
### P2e00d4ed9ff5 — body_torso_giant_fluffy_mask_tabby_mackerel（shared_variants:body_torso__giant_fluffy__mask_tabby_mackerel）

- **Prompt Key**：`P2e00d4ed9ff5`
- **SHA-256**：`2e00d4ed9ff596fb3ccacb1caa5bec679326c5c5863c14910990b23bd5948a62`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__giant_fluffy__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 3，`body_torso_giant_fluffy_mask_tabby_mackerel`）

```text
A 1:1 square pure black-and-white alpha mask image strictly aligned to the silhouette position, scale, and wide fluffy proportions of the cat torso in the reference image. Entire background and all non-stripe areas (including the center chest, belly, neck area, and spaces between stripes) are completely flat, uniform pure solid black (#000000) with zero gray fill, zero body silhouette outlines, zero shading, and zero gradients. Only the mackerel tabby stripe pattern is painted in pure white (#FFFFFF), featuring 6 to 7 pairs of soft, slightly curved organic mackerel tabby stripes extending inward from the left and right outer contour boundaries of the giant fluffy torso. The stripes wrap gently around the wide fluffy flanks symmetrically with natural hand-drawn fur variation, ending with delicate soft feathery fur stroke edges pointing inward toward the center. A wide, unbroken pure black (#000000) gap remains down the center chest and belly so left and right stripes never connect. The top neck region and bottom base stay strictly inside the reference torso boundaries with generous pure black margin around the canvas edges and no clipping. No cat head, face, limbs, tail, gray body silhouette, outline strokes, or text.
```

<a id="prompt-P7879f7ae570d"></a>
### P7879f7ae570d — body_torso_large_fluffy_fur_base（shared_variants:body_torso__large_fluffy__fur_base）

- **Prompt Key**：`P7879f7ae570d`
- **SHA-256**：`7879f7ae570d4bd0312e0b33e7c01e6870f54df2640e3c61fb0a58984be5831b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__fur_base`（按名稱候選／`name-matched-record`，step 4，`body_torso_large_fluffy_fur_base`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Ragdoll cat BODY TORSO fur base—plush, soft, extra-fluffy long-haired pear-shaped torso with gentle layered feathery fur wisps around the shoulders and hips (softly rounded closed neck top and hip base for 2D bone assembly, matching the headless/limbless modular part format of the second uploaded torso template image), matching the hand-drawn colored-pencil and dry-pastel fur texture of the first uploaded reference image. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pc347d63e29c3"></a>
### Pc347d63e29c3 — body_torso__large_fluffy__linework（shared_variants:body_torso__large_fluffy__linework）

- **Prompt Key**：`Pc347d63e29c3`
- **SHA-256**：`c347d63e29c38ba22929084eee0344c56ddb00bd256c0497a74b705a0ceb8a34`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__linework`（按名稱候選／`name-matched-record`，step 4，`body_torso__large_fluffy__linework`）

```text
Using the first uploaded image (the grayscale fluffy Ragdoll body torso, body_torso__large_fluffy__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and soft feathery fur-tuft strokes (#3A281E) matching the second image's (Ref A, mom_exotic_cream.jpg) fine stroke weight. Keep exact position, proportions, and scale of the torso silhouette; leave the entire interior and background 100% pure solid flat white (#FFFFFF). Clean black-and-white/linework extraction: NO gray fill, NO shading, NO color fill, NO head, NO arms, NO legs, NO paws, NO tail, NO shadows.
```

<a id="prompt-Pe7c23f9e15dc"></a>
### Pe7c23f9e15dc — body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`Pe7c23f9e15dc`
- **SHA-256**：`e7c23f9e15dcf36f64b8036d46cb0bd08447d8df5881802345fcee283d8f725a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_bicolor_tuxedo`）

```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, scale, and proportions to the large fluffy cat torso in the reference image. The entire background and all non-white areas MUST be completely uniform pure solid black (#000000) with zero gray background, zero outer torso outline, zero contour lines, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking is pure solid white (#FFFFFF) in the center, forming a large, plump, soft inverted-pear / bib-shaped white chest and big belly patch: narrower at the upper chest just below the neck hollow (slightly indented/concave at the top neck collar edge so the top neck opening remains pure black), widening gracefully into a broad, full, rounded white belly whose lower edge curves smoothly and aligns cleanly along the bottom contour of the reference torso without extending beyond it. Leave substantial, balanced pure black (#000000) areas on both left and right shoulders and side flanks to represent the dark outer coat. Every edge of the white patch features delicate, natural, fluffy long-hair feathery fur strokes tapering cleanly into the pure black background. Strictly pure #FFFFFF white interior and #000000 black background, high contrast alpha mask style. No cat head, no face, no legs, no paws, no tail, no outlines, and no text.
```

<a id="prompt-P351904b0cb96"></a>
### P351904b0cb96 — body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`P351904b0cb96`
- **SHA-256**：`351904b0cb96be959c378e1f6c10ad83e1f8f0531d975a2c9f570e375fd26574`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 5，`body_torso_large_fluffy_mask_bicolor_tuxedo`）

```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, scale, and proportions to the large fluffy cat torso in the reference image. The entire background and outer body areas MUST be completely uniform pure solid black (#000000) with zero gray tint, zero outer silhouette outline, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking in the center is pure solid white (#FFFFFF): a smooth, plump, soft inverted-pear or bib-shaped white chest and big belly patch, narrower at the upper chest and smoothly widening downward into a broad, round lower belly with NO pinched waist and NO pointed top corners. At the top neck area just below the reference torso's neck hollow, the upper border has soft rounded shoulders and a gentle, shallow concave collar dip in the middle, leaving dark black fur around the neck rim and substantial pure black (#000000) shoulder and flank margins along both the left and right sides of the torso. The rounded bottom edge of the white belly curves smoothly to hug the bottom contour of the reference torso without going past it or touching the bottom edge of the canvas. All edges of the white patch are rendered with delicate, organic, soft feathery long-hair fur strokes tapering smoothly into pure #000000 black, matching the fine fluffy fur direction of the reference image. No cat face, no head, no ear-like peaks, no limbs, no tail, no outlines, and no text.
```

<a id="prompt-P408b67fb0dd3"></a>
### P408b67fb0dd3 — body_torso_large_fluffy_mask_bicolor_tuxedo（shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo）

- **Prompt Key**：`P408b67fb0dd3`
- **SHA-256**：`408b67fb0dd3b0564cca0efed0d207e96371629a6bfec8e5553d23179286d3e1`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 7，`body_torso_large_fluffy_mask_bicolor_tuxedo`）

```text
Create a strictly black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly aligned in position, center, and scale to the large fluffy cat torso in the reference image. The entire background and outer body areas MUST be completely uniform pure solid black (#000000) with zero gray tint, zero outer silhouette outline, and zero shading gradients. Only the tuxedo cat chest-and-belly fur marking in the center is pure solid white (#FFFFFF): a classic, plump, soft inverted-pear / bib-shaped white chest and big belly patch that is noticeably narrower at the upper chest and smoothly tapers outward downward into a wide, full, rounded lower belly (continuous pear silhouette with NO pinched waist, NO boxy shoulders, and NO raised upper corner peaks). At the top collar just below the reference torso's neck hollow, the upper edge is narrower and gently curved with only a slight, soft shallow concave dip in the middle, leaving wide, balanced pure black (#000000) areas on both the left and right shoulders and side flanks to represent the dark outer coat. The broad, rounded bottom of the white belly aligns cleanly and hugs smoothly along the bottom curve of the reference torso without clipping or touching the bottom canvas edge. All edges feature delicate, natural, soft feathery long-hair fur strokes tapering into pure #000000 black, matching the fine fluffy fur texture of the reference image. No cat face, no head, no limbs, no tail, no outlines, and no text.
```

<a id="prompt-P709b37291fcb"></a>
### P709b37291fcb — body_torso_large_fluffy_mask_calico_patch_a（shared_variants:body_torso__large_fluffy__mask_calico_patch_a）

- **Prompt Key**：`P709b37291fcb`
- **SHA-256**：`709b37291fcbc45b029d786e7a87dbdd13064efa81001469a8620665b42ded61`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_calico_patch_a`）

```text
A pure black and white 1:1 square grayscale alpha mask image aligned strictly to the exact position, scale, and pear-shaped silhouette of the large fluffy cat torso in the reference image, but WITHOUT showing the torso itself, WITHOUT any outline, WITHOUT any gray body fill, and WITHOUT any shading. The entire canvas background and all non-patch areas of the body are 100% uniform flat pure solid black (#000000). Inside the invisible torso silhouette boundaries from the reference image, draw ONLY 3 completely separate, non-touching pure white (#FFFFFF) irregular cloud-like calico fur patches with delicate, soft, fluffy long-fur feathered brush edges following the downward-and-outward fur direction of the reference torso: (1) one medium-sized fluffy white patch on the upper-left shoulder / upper-left flank area inside the torso; (2) one larger fluffy white patch on the lower-right belly / lower-right flank area inside the torso; (3) one smaller accent fluffy white patch on the upper-middle-right area inside the torso. The three white patches together cover about 25% to 35% of the torso area, leaving wide pure black (#000000) empty regions on the upper-center, top-right, center, and lower-left belly. Strictly no torso outline, no gray background, no drop shadow, no gradients outside the soft fur-feathered edges of the 3 white patches, no cat head, no face, no limbs, no tail, and no text.
```

<a id="prompt-P082dc330d6a4"></a>
### P082dc330d6a4 — body_torso_large_fluffy_mask_calico_patch_b（shared_variants:body_torso__large_fluffy__mask_calico_patch_b）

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
### P062b0f96a997 — body_torso_large_fluffy_mask_calico_patch_b_v2（shared_variants:body_torso__large_fluffy__mask_calico_patch_b）

- **Prompt Key**：`P062b0f96a997`
- **SHA-256**：`062b0f96a997645bd6c90270255defd5ea07008f46497a203bca530f9b585c90`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 6，`body_torso_large_fluffy_mask_calico_patch_b_v2`）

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

<a id="prompt-Pf58c651bf6b1"></a>
### Pf58c651bf6b1 — body_torso_large_fluffy_mask_starry_rare（shared_variants:body_torso__large_fluffy__mask_starry_rare）

- **Prompt Key**：`Pf58c651bf6b1`
- **SHA-256**：`f58c651bf6b1c63d796a2e4c3e2d471af4b18af1d8486feb494e4c9b224bae39`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_starry_rare`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_starry_rare`）

```text
Create a 1:1 square black-and-white alpha mask image based on the spatial silhouette and proportions of the large fluffy cat torso in the reference image. Do NOT render the cat torso, fur, gray shading, silhouette fill, or any outline at all—use the reference torso purely as an invisible safe boundary. The entire background and canvas must be 100% uniform, solid pure black (#000000), with zero gray haze, zero fog, zero gradients, and zero contour lines. Strictly inside the central chest and belly zone of the reference torso (keeping a generous safe inset margin away from the neck opening at the top and the outer fur edges), place a sparse, delicate, ethereal constellation pattern in pure white (#FFFFFF): exactly 4 to 5 small, refined, delicate four-pointed sparkles/stars with tiny, subtle soft halos, accompanied by about 12 to 16 tiny circular glowing star dots of varying small sizes. Keep the arrangement airy, sparse, elegant, and balanced across the chest and lower belly area, never crowded or dense. No cat face, no head, no limbs, no tail, no moon, no text, no frame, no outlines, and no gray background patches—only crisp, luminous pure white stars and tiny dots floating on an absolute pure black (#000000) background.
```

<a id="prompt-P38ae372f34e1"></a>
### P38ae372f34e1 — body_torso_large_fluffy_mask_tabby_mackerel（shared_variants:body_torso__large_fluffy__mask_tabby_mackerel）

- **Prompt Key**：`P38ae372f34e1`
- **SHA-256**：`38ae372f34e1a4c59d20bf4773806435041093b2bdce0ad6e0ce967848fcc3b7`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__large_fluffy__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 3，`body_torso_large_fluffy_mask_tabby_mackerel`）

```text
Create a 1:1 square black-and-white alpha mask image for a mackerel tabby cat torso pattern, strictly aligned to the exact silhouette position, scale, and outer contour curvature of the large fluffy cat torso in the reference image. Replace the entire background and torso base completely with a solid, completely uniform pure black (#000000) background—do NOT draw any gray torso shape, NO body outline or contour border, NO shading, NO gradients, and NO neck opening oval. Only draw the mackerel tabby stripe markings in pure white (#FFFFFF) with soft, delicate feathery hand-painted fur-stroke edges that blend smoothly into the pure black background. Paint 6 to 7 pairs of natural, slightly organic, roughly symmetrical tabby stripes curving inward from the left and right outer sides of the reference torso silhouette, arcing gently to wrap around the plump fluffy sides toward the front. Leave a wide, continuous pure black (#000000) gap down the center chest and belly so the left and right stripes never connect across the middle. The stripes must follow the reference torso's fluffy outer edge and fur direction, tapering cleanly near the top shoulder/neck area and bottom rounded curve well inside the canvas margins, never touching the edges of the image. Do not include any cat head, face, ears, legs, paws, tail, or text.
```

<a id="prompt-P2f9ec560c8b7"></a>
### P2f9ec560c8b7 — body_torso__normal__fur_base（shared_variants:body_torso__normal__fur_base）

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
### Pb45bd8409a99 — body_torso_normal_linework（shared_variants:body_torso__normal__linework）

- **Prompt Key**：`Pb45bd8409a99`
- **SHA-256**：`b45bd8409a999486aab671b8d37d887fa432ec2747738331fd4294a1ea22d6af`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__linework`（按名稱候選／`name-matched-record`，step 5，`body_torso_normal_linework`）

```text
Using the uploaded grayscale cat body torso (body_torso__normal__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and subtle chest fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO thick dark bands, NO head, NO arms, NO legs, NO tail, NO shadows.
```

<a id="prompt-P87f3d78eb639"></a>
### P87f3d78eb639 — body_torso__normal__mask_bicolor_tuxedo（shared_variants:body_torso__normal__mask_bicolor_tuxedo）

- **Prompt Key**：`P87f3d78eb639`
- **SHA-256**：`87f3d78eb639cf4512a77d7474aebd0512252edbb06cc1dc6f8ec981a3ffc06d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 grayscale black-and-white alpha mask for a bicolor tuxedo cat's white chest bib and belly patch, strictly aligned to the position, scale, neck-opening curve, and slimmer pear-shaped sitting torso proportions of the first reference image (body_torso__normal__fur_base.png), and rendered in the exact mask style and feathery fur-strand brushstroke aesthetic of the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg). Composition and placement: completely solid pure black (#000000) background; the pure white (#FFFFFF) organic furry bib starts right below the front curve of the neck opening from the first reference (leaving the neck opening itself pure black) and flows naturally downward across the center chest fluff and mid-belly, matching the slimmer normal torso alignment while leaving pure black margins along the outer shoulders, sides, back edges, and lower base of the torso so the bib sits neatly inside the normal torso silhouette. Edge and texture style: hand-drawn pastel and colored-pencil feathery fur-strand edges radiating organically outward with soft wispy fur transitions into pure black, matching the second reference image's delicate pencil-like fur strokes and bright white center. Strictly grayscale/monochrome black and white only—no color, no outlines, no hard geometric shapes, no inverted gray background, no head, no ears, no legs, no paws, no tail, and no cropping at the canvas edges.
```

<a id="prompt-P274ff1ad4b6f"></a>
### P274ff1ad4b6f — body_torso__normal__mask_bicolor_tuxedo_v2（shared_variants:body_torso__normal__mask_bicolor_tuxedo）

- **Prompt Key**：`P274ff1ad4b6f`
- **SHA-256**：`274ff1ad4b6fa93c9306a5d07407d23bab03c8e4eec743d1342901632e8e012a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 6，`body_torso__normal__mask_bicolor_tuxedo_v2`）

```text
Edit the first reference image (body_torso__normal__fur_base.png) into a 1024x1024 grayscale black-and-white alpha mask for a bicolor tuxedo cat's white chest bib and belly patch, adopting ONLY the fur-stroke mask style of the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg) while strictly reshaping the mask to fit well INSIDE the slimmer, narrower pear-shaped normal cat torso of the first reference image. Do NOT copy the wide chubby silhouette of the second reference. Alignment rules based strictly on the first reference (body_torso__normal__fur_base.png): 1) Background and the entire outer silhouette margin—including the oval neck opening at the top, the slim left and right shoulders, the outer sides, and the lower rim of the torso—must be 100% solid pure black (#000000). 2) The pure white (#FFFFFF) chest bib begins cleanly along the lower front curve of the neck opening (around 22% down from the top, narrower than the second reference so it does not protrude past the slim upper torso shoulders), forms a narrower upper chest tuft (staying strictly inside the middle 40% width at chest height), and smoothly widens downward into an organic pear-shaped mid-belly patch (staying well inside the wider lower torso so generous pure black margins remain on both sides and along the bottom edge). 3) All edges of the white bib and belly patch must have delicate, hand-drawn colored-pencil / pastel feathery fur strands radiating smoothly into the pure black background, matching the fur grain direction of the first reference and the high-contrast black-and-white alpha mask texture of the second reference. Strictly monochrome black and white only, no color, no outlines, no geometric edges, no head, ears, limbs, or tail, and no cropping.
```

<a id="prompt-Pef3cab68c5ea"></a>
### Pef3cab68c5ea — body_torso__normal__mask_calico_patch_a（shared_variants:body_torso__normal__mask_calico_patch_a）

- **Prompt Key**：`Pef3cab68c5ea`
- **SHA-256**：`ef3cab68c5ea8ce42e1e1314bc4fba5a3b046bb30cbc994f4d9b23036ee830c7`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_calico_patch_a`）

```text
A 1:1 square black-and-white alpha mask image for a seated cat's standard torso calico fur patch A, strictly following the exact torso silhouette, position, proportions, and placement of the first reference image (the light gray seated cat torso on white) and matching the exact artistic style, dry-brush pastel and colored-pencil fur-strand texture, and feathered edges of the second reference image (white organic fur patches on pure black). Background must be 100% solid pure pitch black (#000000) everywhere, including all unpatched regions of the torso. Inside ONLY the exact torso boundary of the first reference image, render 2 to 3 asymmetrical, organic cloud-like pure white (#FFFFFF) fur patches covering about 30% to 35% of the torso area: one medium organic patch along the upper-left shoulder and chest side, one small narrow fur-tuft patch along the upper-right shoulder edge, and one larger curved organic patch along the lower-right hip and flank. All patches must hug and align cleanly inside the narrower pear-shaped silhouette of the first reference image without spilling outside it, leaving large pure black areas in the middle chest, lower-left, and top neck region for complementary patches. Edges of every white patch must have delicate, hand-drawn pastel/colored-pencil fur-strand feathering flowing downward along the body contour, with subtle fine hair-strand wisps inside the white patches just like the second reference image. Strictly no torso outline stroke, no gray shading on the background or unpatched torso, no hard geometric edges, no color, no head, no ears, no paws, no legs, no tail, and no cropping at the image edges.
```

<a id="prompt-Pfa7cc6c6ce75"></a>
### Pfa7cc6c6ce75 — body_torso_normal_mask_calico_patch_b（shared_variants:body_torso__normal__mask_calico_patch_b）

- **Prompt Key**：`Pfa7cc6c6ce75`
- **SHA-256**：`fa7cc6c6ce751e4e746cb7e260f5a8dc4207fa60683980a96099c205bcfa7eb5`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 5，`body_torso_normal_mask_calico_patch_b`）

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

<a id="prompt-P58b4e485939f"></a>
### P58b4e485939f — body_torso__normal__mask_starry_rare（shared_variants:body_torso__normal__mask_starry_rare）

- **Prompt Key**：`P58b4e485939f`
- **SHA-256**：`58b4e485939fbef15c5a325e84064dcf4f63c4bb25f6a73410be596a4604bbb6`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_starry_rare`）

```text
Create a 1:1 square grayscale black-and-white alpha mask image for a normal-build sitting cat torso ('Starry Rare' fur overlay mask). Use the exact visual style, pure black background, soft glowing stardust dots, and 4-pointed stars from the second reference image (body_torso__chubby__mask_starry_rare.jpg), while strictly aligning the placement, proportions, and invisible outer boundary to fit neatly inside the normal cat torso silhouette shown in the first reference image (body_torso__normal__fur_base.png). Background must be 100% pure solid pitch black (#000000) everywhere, with NO gray silhouette fill, NO outline strokes, NO borders, and NO color whatsoever—strictly pure monochrome white (#FFFFFF) softly fading to light gray and pure black (#000000). Within the exact torso area of the first reference (concentrated mainly on the shoulders, upper chest, and upper-to-middle torso, gracefully scattered on both left and right sides while leaving the top neck opening area empty and staying well inside the torso edges), paint delicate, airy scattered tiny circular stardust freckles of varying sizes alongside 5 mini storybook 4-pointed sparkle stars of varying sizes, each with a crisp bright white center and gentle soft glow halo, matching the exact brush feel of the second reference. Keep the spacing organic, crisp, and breathable—do not overcrowd or blur into a solid white mist. Strictly no cat head, ears, limbs, paws, tail, or fur outlines, and no edge clipping.
```

<a id="prompt-Pb629af5d0ee2"></a>
### Pb629af5d0ee2 — body_torso__normal__mask_starry_rare_v2（shared_variants:body_torso__normal__mask_starry_rare）

- **Prompt Key**：`Pb629af5d0ee2`
- **SHA-256**：`b629af5d0ee26ea2d9f19805ebbc0fdd5d1299f1790457f679662d8d79710261`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_starry_rare`（按名稱候選／`name-matched-record`，step 6，`body_torso__normal__mask_starry_rare_v2`）

```text
Create a new 1:1 square grayscale black-and-white alpha mask for a slender/normal-build sitting cat torso ('Starry Rare' mask), strictly fitted inside the exact narrower bell-shaped torso silhouette of the FIRST reference image (body_torso__normal__fur_base.png). Use ONLY the rendering style and brush feel of the SECOND reference image (body_torso__chubby__mask_starry_rare.jpg)—do NOT copy its wide chubby shape or exact star coordinates. Align strictly to the first reference's narrower shoulders and chest: keep the top neck opening area (top 20% of canvas) completely black and empty, keep the stardust strictly inside the narrower sloped shoulder contour (roughly central 40% to 55% width across the upper chest and shoulders, softly curving inward at the top shoulders rather than flaring into tall peaks, and tapering gracefully down across the mid-torso sides without extending past the fur edge or down to the very bottom). Background must be 100% pure pitch black (#000000) with ZERO gray silhouette fill, ZERO outline strokes, and ZERO color. Paint only pure white (#FFFFFF) fading softly to light gray and black: a fresh, airy scattering of tiny circular stardust freckles of varying sizes with soft subtle halos, plus 5 mini 4-pointed storybook sparkle stars of varied sizes (with crisp white centers and gentle glow) positioned organically across the left and right shoulders and upper-mid chest. Ensure breathable spacing—never crowded or foggy—and strictly no head, ears, limbs, tail, or edge clipping.
```

<a id="prompt-Pdefb9c35b8f1"></a>
### Pdefb9c35b8f1 — body_torso__normal__mask_tabby_mackerel（shared_variants:body_torso__normal__mask_tabby_mackerel）

- **Prompt Key**：`Pdefb9c35b8f1`
- **SHA-256**：`defb9c35b8f1783f1ac4775c8b8f9103eeb3d183eebc147a298d1fc452855ed0`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`body_torso__normal__mask_tabby_mackerel`）

```text
A 1024x1024 square grayscale alpha mask illustration on a 100% solid pure black (#000000) background, strictly aligned to the exact silhouette, position, proportions, and scale of the normal-build sitting cat torso in the first reference image (body_torso__normal__fur_base.png), and rendered in the exact hand-drawn pastel and colored-pencil fur-stroke mask style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). Paint ONLY pure white (#FFFFFF) mackerel tabby stripes onto the cat torso's shoulders, upper sides, flanks, and lower sides, curving gently inward and tapering into fine, feathered, hand-drawn pastel fur wisps that fade naturally toward the center chest and belly. Leave the central chest, central belly, and the entire background outside the torso silhouette 100% pure black (#000000), with at most ultra-subtle faint fur wisps along the upper chest ruff edge as seen in the second reference. No solid outline or border line around the silhouette—the outer edges of the stripes must stop cleanly along the torso's fur boundary with soft feathered hair texture. Strictly no hard vector edges, no color, no inverted gray background, no head, no ears, no limbs, no paws, no tail, no eyes, and no cropping at the frame edges.
```

<a id="prompt-P27cf2ba370bc"></a>
### P27cf2ba370bc — body_torso__normal__mask_tabby_mackerel_v2（shared_variants:body_torso__normal__mask_tabby_mackerel）

- **Prompt Key**：`P27cf2ba370bc`
- **SHA-256**：`27cf2ba370bc56899e780808e9131e48b7c8adc6bc26859706b9ae553a03829f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__normal__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 6，`body_torso__normal__mask_tabby_mackerel_v2`）

```text
A 1024x1024 square grayscale alpha mask on a 100% pure black (#000000) background, strictly conforming to the exact silhouette, proportions, position, and scale of the normal-build sitting cat torso in the first reference image (body_torso__normal__fur_base.png), using the hand-drawn pastel and colored-pencil fur-stroke style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). Notice the first reference torso is taller and slimmer with smoothly rounded upper shoulders (no pointed tips or horn-like corners at the top) and a gentle pear-shaped lower body. Paint pure white (#FFFFFF) softly curved parallel mackerel tabby stripes along both sides of the torso, the smoothly rounded upper shoulders, upper back rim, and flanks, tapering into delicate feathered fur hairlines as they fade naturally toward the belly and chest. Keep the central chest, central belly, and the neck socket area dark/pure black (#000000), with only very subtle faint fur wisps on the upper chest ruff edge. No solid white outline around the body—only feathered stripe ends forming the silhouette edge cleanly inside the bounds of body_torso__normal__fur_base.png. Strictly pure black and white/grayscale only, no hard vector edges, no color, no head, no ears, no limbs, no tail, no eyes, and no edge cropping.
```

<a id="prompt-P58dfe65d4b89"></a>
### P58dfe65d4b89 — body_torso_short_legs_fur_base（shared_variants:body_torso__short_legs__fur_base）

- **Prompt Key**：`P58dfe65d4b89`
- **SHA-256**：`58dfe65d4b89806d8d2b822ef055c0f51889a43229bb741b6012b418aa27738c`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__fur_base`（按名稱候選／`name-matched-record`，step 1，`body_torso_short_legs_fur_base`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing sitting chibi Munchkin cat BODY TORSO fur base—adorable slightly lower-slung, plump compact oval torso shaped for cute short-legged proportions (softly rounded closed neck top and low rounded hip base for 2D bone assembly), matching the soft hand-drawn colored-pencil and dry-pastel fur texture of Ref A and the uploaded torso template. COMPLETELY REMOVE head, ears, front arms, back legs, paws, and tail. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline. Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pa62ff9ffebe1"></a>
### Pa62ff9ffebe1 — body_torso_short_legs_linework（shared_variants:body_torso__short_legs__linework）

- **Prompt Key**：`Pa62ff9ffebe1`
- **SHA-256**：`a62ff9ffebe10535e31baa0301e14ab5d31c6e86d924ffedfe29c89804b11e14`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__linework`（按名稱候選／`name-matched-record`，step 3，`body_torso_short_legs_linework`）

```text
Using the uploaded grayscale Munchkin cat body torso (body_torso__short_legs__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY a thin delicate warm dark-brown hand-drawn colored-pencil outer contour and subtle soft belly/chest fur-tuft strokes (#3A281E) matching Ref A's fine stroke weight. Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO thick dark bands, NO head, NO arms, NO legs, NO tail, NO shadows.
```

<a id="prompt-Pafea7eeedee2"></a>
### Pafea7eeedee2 — body_torso__short_legs__mask_bicolor_tuxedo（shared_variants:body_torso__short_legs__mask_bicolor_tuxedo）

- **Prompt Key**：`Pafea7eeedee2`
- **SHA-256**：`afea7eeedee2ba5b7b9f1fe11afdd6422dd88155be2c9dec1348c8109cabc786`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`body_torso__short_legs__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 grayscale alpha mask image for a short-legged sitting cat torso bicolor tuxedo white chest bib and belly patch. Strictly align the exact position, scale, neck opening curve, chest fluff contour, and wide low-center-of-gravity pear-shaped torso proportions to the first reference image (body_torso__short_legs__fur_base.png). Adopt the exact pure black-and-white alpha mask aesthetic and hand-drawn pastel and colored-pencil fur-strand feathered brushwork from the second reference image (body_torso__chubby__mask_bicolor_tuxedo.jpg). The background must be 100% solid pure black (#000000) everywhere outside the white patch, including the neck socket opening at the top, the outer shoulders and sides, and the bottom outer rim of the torso. The white tuxedo bib mask (#FFFFFF) starts right along the curved lower front edge of the neck opening from the first reference image, covers the central upper chest fluff in a natural downward-sweeping bib, and widens smoothly over the center of the low rounded belly, matching the broader, shorter-torso proportions of the first reference image while leaving a clear black border along both outer sides/shoulders and the bottom base so it sits inside the torso silhouette without touching or clipping the canvas edges. Every edge of the white mask must be feathered with organic, hand-drawn directional fur strands and soft pastel pencil grain transitioning smoothly into pure #000000 black, with a solid pure white core. Strictly monochrome black and white only; no gray background, no outline strokes, no geometric triangles or ovals, and strictly no head, ears, legs, paws, or tail.
```

<a id="prompt-Pfd1fc52d36c3"></a>
### Pfd1fc52d36c3 — body_torso__short_legs__mask_bicolor_tuxedo_v2（shared_variants:body_torso__short_legs__mask_bicolor_tuxedo）

- **Prompt Key**：`Pfd1fc52d36c3`
- **SHA-256**：`fd1fc52d36c3c9333c3ac0c283e7dc11e88b2d4d0987bcf0e20cc6f48674984f`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 6，`body_torso__short_legs__mask_bicolor_tuxedo_v2`）

```text
Create a 1024x1024 pure black-and-white alpha mask for the short-legged sitting cat torso (body_torso__short_legs). CRITICAL: You MUST reshape the white mask silhouette to strictly fit inside and align with the FIRST reference image's compact, wide-bottomed pear-shaped sitting torso (body_torso__short_legs__fur_base.png). Do NOT reuse the tall, narrow hourglass shape or high horned top tips of the second reference image; use the second reference image ONLY for its hand-drawn pastel/colored-pencil feathered fur brushstroke texture and pure #000000 / #FFFFFF palette. Exact alignment to the FIRST image: 1) At the top, keep the entire oval neck opening (top 10% to 23% height) completely pure black (#000000); the white bib starts right below the curved front lip of the neck opening at around 23% from the top, spanning only the central chest width (NO tall side horns reaching up). 2) Across the upper chest (23% to 50% height), the white bib stays narrower than the first image's upper shoulders so generous pure black margins remain on the left and right shoulders/back. 3) Across the lower belly (50% to 87% height), the white patch widens into a broader, plumper, low-center-of-gravity rounded belly shape matching the wide lower curve of the first image, while still leaving a clear pure black border along both outer lower sides and along the bottom rim (ending cleanly around 87% height, well inside the canvas). 4) Pure solid #000000 black background, pure #FFFFFF white core, with organic hand-drawn directional fur-strand feathered edges in pastel/pencil texture fading softly into black. No outlines, no gray background, no head, ears, legs, or tail.
```

<a id="prompt-P07824eda4b1c"></a>
### P07824eda4b1c — body_torso__short_legs__mask_calico_patch_a（shared_variants:body_torso__short_legs__mask_calico_patch_a）

- **Prompt Key**：`P07824eda4b1c`
- **SHA-256**：`07824eda4b1ccaa4d9d10d769946d381224cd1ef855b1268340230fd959d791b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`body_torso__short_legs__mask_calico_patch_a`）

```text
A 1024x1024 square black-and-white alpha mask image for calico fur patch A on the low-slung chubby short-legged sitting cat torso from the first reference image, strictly matching the alpha mask style, brushwork, and pure black-and-white contrast of the second reference image. The entire background is 100% solid pure pitch-black (#000000) with zero grey shading, zero white background, and zero body outline or contour lines. Strictly aligned within the exact silhouette bounds, position, and wide low-center-of-gravity pear-shaped proportions of the cat torso in the first reference image (without drawing the torso itself or its neck opening), paint 3 asymmetric, organic cloud-shaped pure white (#FFFFFF) calico patches covering about 30% to 35% of the torso area: (1) an organic patch on the upper-left shoulder and left chest side inside the left torso contour below the neck, (2) a small slender fur-tuft patch on the upper-right shoulder inside the right torso contour, and (3) a curved organic patch sweeping along the wide lower-right hip and belly side inside the lower-right torso contour. Every patch has hand-drawn pastel and colored-pencil feathered fur-strand edges and delicate directional fur texture flowing naturally downward and outward along the body's fur direction, just like the second reference image. Strictly no hard geometric edges, no color, no grey background, no contour outline, no head, ears, legs, paws, or tail, and no clipping against the canvas edges.
```

<a id="prompt-P2b765fb58e5f"></a>
### P2b765fb58e5f — body_torso__short_legs__mask_calico_patch_a_v2（shared_variants:body_torso__short_legs__mask_calico_patch_a）

- **Prompt Key**：`P2b765fb58e5f`
- **SHA-256**：`2b765fb58e5f49b6bc58f0154fa3869eb03dc4f8d7dc6cf8bd7b532c2634f063`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 6，`body_torso__short_legs__mask_calico_patch_a_v2`）

```text
Create a NEW, original 1024x1024 black-and-white alpha mask image for calico patch A tailored specifically to the sitting short-legged cat torso silhouette in Image 1. Use Image 2 ONLY as a brushwork and material style reference (pure #000000 black background, pure #FFFFFF white patches with soft hand-drawn pastel and colored-pencil feathered fur-strand edges)—DO NOT copy or duplicate the patch shapes or layout from Image 2. Instead, lock strictly to the narrow-shouldered, wide-bottomed pear-shaped silhouette and exact position of Image 1 (do not draw Image 1's grey fur, neck opening, or any outline). Inside Image 1's torso bounds, paint 3 new asymmetric organic cloud-shaped pure white (#FFFFFF) patches covering 30%–35% of the torso area: (1) an organic, softly rounded cloud patch on the upper-left shoulder and upper-left chest (strictly inside the narrower upper-left slope below the neck rim, between about 22% and 50% from the top), (2) a small, soft organic fur spot on the right upper-mid flank (strictly inside the right slope between about 28% and 42% from the top), and (3) a wide, plump curved organic patch hugging the broad low-slung lower-right hip and belly curve (between about 50% and 89% from the top, reaching near the wide right belly contour while staying strictly inside Image 1's outer boundary). Leave the center chest, lower-left belly, and upper neck area pure solid black (#000000) for complementary patch B. All edges must have delicate, wispy downward-and-outward fur strands and subtle internal pencil fur-line texture. Pure #000000 black background, pure #FFFFFF white patches, zero grey background, zero outlines, zero head/ears/limbs/tail, no edge clipping.
```

<a id="prompt-Pda45dc62e008"></a>
### Pda45dc62e008 — body_torso__short_legs__mask_calico_patch_a_v3（shared_variants:body_torso__short_legs__mask_calico_patch_a）

- **Prompt Key**：`Pda45dc62e008`
- **SHA-256**：`da45dc62e0085626fef174c5386bac36148c5a6df857bbcbf0b7d9b866e47f4e`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 8，`body_torso__short_legs__mask_calico_patch_a_v3`）

```text
Generate a fresh, original 1024x1024 black-and-white alpha mask image (mask_calico_patch_a) specifically aligned to the sitting short-legged cat torso silhouette in Image 1. Use Image 2 strictly for the hand-drawn pastel and colored-pencil fur-feathering brush texture and pure black/white mask look—invent completely NEW organic cloud-like patch shapes rather than copying the exact heart-lobed or crescent shapes from Image 2. Keep the entire background 100% solid pure black (#000000) with zero grey torso, zero neck circle, and zero outlines. Strictly inside the pear-shaped, narrow-shouldered, wide-bottomed torso silhouette of Image 1, draw 3 asymmetric pure white (#FFFFFF) organic cloud patches covering approximately 30% to 35% of the torso's area: (1) a soft irregular rounded cloud patch on the left shoulder and upper-left chest (staying clearly below the neck opening and well inside Image 1's left shoulder contour, roughly 23% to 52% down from the top), (2) a small soft teardrop-cloud fur patch on the mid-right upper flank (well inside the right torso edge, roughly 28% to 42% down from the top), and (3) a plump, softly scalloped organic cloud patch covering the wide lower-right hip and side of the low-slung belly (staying strictly inside Image 1's wide lower-right curve and stopping cleanly above the bottom edge, roughly 52% to 88% down from the top). Leave generous solid black (#000000) space across the center chest, lower-left belly, and upper-right area for complementary patch B. All patch borders must feature natural, soft hand-drawn colored-pencil fur-strand feathering following the downward-and-outward fur direction of Image 1, with light wispy fur strokes inside. No hard edges, no color, no grey background, no outlines, no head, ears, legs, or tail, and no canvas edge clipping.
```

<a id="prompt-P36733e729558"></a>
### P36733e729558 — body_torso_short_legs_mask_calico_patch_b_v2（shared_variants:body_torso__short_legs__mask_calico_patch_b）

- **Prompt Key**：`P36733e729558`
- **SHA-256**：`36733e729558e8bf5dd27be0c4f41ebd172a5fc13fc52b08c2dc9f8ece4032e4`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 7，`body_torso_short_legs_mask_calico_patch_b_v2`）

```text
Generate a 1024x1024 square grayscale/black-and-white alpha mask for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso boundary, scale, and position to Image 1 (body_torso__short_legs__fur_base.png). Use Image 2 (calico_patch_a) as an absolute exclusion mask: EVERY pixel that is white in Image 2 MUST be 100% pure black (#000000) here with a clear black gap between all patches—ZERO overlap with Image 2's upper-left patch (x:16%-54%, y:21%-52%), mid-right patch (x:66%-81%, y:29%-47%), or lower-right patch (x:47%-88%, y:52%-86%). Do NOT copy the patch shapes from Image 2 or Image 3; only borrow the hand-drawn pastel fur-edge brushwork style from Image 3. Paint exactly 3 fresh, asymmetric, multi-lobed organic cloud-shaped pure white (#FFFFFF) patches covering ~30%-35% of the torso inside Image 1's silhouette, placed strictly within these 3 empty pure-black zones: (1) Lower-left hip/flank patch strictly inside x=14%-42%, y=57%-86% (hugging Image 1's rounded lower-left hip curve while staying well below y=52% and well left of x=47%); (2) Upper-center-right chest patch strictly inside x=45%-65%, y=13%-24% with a small lower-right lobe dipping only to x=56%-63%, y=24%-31% (well inside Image 1's upper torso, staying cleanly above and right of Image 2's upper-left patch and left of Image 2's mid-right patch); (3) Small central-mid-right gap patch strictly inside x=54%-63%, y=39%-49% (comfortably separated by pure black from all three patches of Image 2). Leave ~30% of the torso as shared pure-black base. Background must be 100% solid pure black (#000000), patch cores pure white (#FFFFFF) with delicate hand-drawn fur-strand feathered edges. No hard geometric shapes, no outlines, no gray background, no colors, no head/ears/limbs/tail, no canvas-edge clipping.
```

<a id="prompt-Pc88a42042762"></a>
### Pc88a42042762 — body_torso__short_legs__mask_starry_rare（shared_variants:body_torso__short_legs__mask_starry_rare）

- **Prompt Key**：`Pc88a42042762`
- **SHA-256**：`c88a42042762d7ed3cc461bb5d2495243c6774676db10cf2b223557f7b91f44a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_starry_rare`（按名稱候選／`name-matched-record`，step 3，`body_torso__short_legs__mask_starry_rare`）

```text
Create a pure black-and-white grayscale alpha mask image matching the exact canvas framing and torso placement of the provided reference image. Completely remove the gray fur body, neck opening, and background from the reference image, replacing the entire canvas with a 100% solid pure black (#000000) background with zero gray fog, zero outlines, zero silhouette borders, and zero color. Using the reference torso's exact shape and position strictly as an invisible placement boundary, paint ONLY delicate starry markings strictly inside the interior of the seated cat torso—concentrated mainly on the upper-middle chest, shoulders, and upper torso area, balanced naturally across the left and right sides with a generous safe inner margin away from the outer body edge and neck rim. The markings consist solely of: (1) fine, soft powdery grayscale/white tiny circular stardust freckle dots in varying subtle brightnesses and tiny sizes, and (2) 5 varied-size miniature storybook four-pointed twinkle stars in pure white (#FFFFFF) with a very soft, clean localized glow that fades smoothly into the pure #000000 black background. Keep the distribution airy, delicate, and uncrowded, with no large white haze or smeared fog. Strictly monochrome grayscale only (pure black #000000 and pure white #FFFFFF/soft grays). Strictly no cat head, no ears, no legs, no paws, no tail, no fur texture, no torso outline, and no clipped elements.
```

<a id="prompt-P7f631dd93434"></a>
### P7f631dd93434 — body_torso__short_legs__mask_starry_rare_v2（shared_variants:body_torso__short_legs__mask_starry_rare）

- **Prompt Key**：`P7f631dd93434`
- **SHA-256**：`7f631dd9343479376ea44fccb34bf746e8a519ddd9862861b44bb16fab9c1043`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_starry_rare`（按名稱候選／`name-matched-record`，step 5，`body_torso__short_legs__mask_starry_rare_v2`）

```text
Create a pure black-and-white grayscale alpha mask image matching the exact 1:1 framing and torso placement of the reference image. Completely remove the cat torso, fur, neck opening, and white background, leaving a 100% solid pure black (#000000) background across the entire canvas with zero gray fog, zero outlines, zero silhouette lines, and zero color. Using the reference seated cat torso strictly as an invisible containment guide, place starry markings strictly inside the interior of the chest, shoulders, and upper-middle torso—staying strictly below the neck opening and maintaining a generous 8% inner safety margin away from the outer shoulder and torso boundaries on all sides. The markings consist only of: (1) delicate, soft-edged round storybook stardust freckle dots in varying tiny sizes (soft light-gray to crisp white #FFFFFF, clean and distinct, not muddy or foggy), arranged with natural asymmetric balance across left and right chest/upper-torso areas, and (2) 5 varied-size miniature four-pointed storybook twinkle stars in pure white (#FFFFFF) with a gentle, clean localized radial glow fading smoothly into pure #000000 black. Keep the spacing airy and uncrowded with no large white haze. Strictly monochrome black and white grayscale only. Strictly no head, no ears, no limbs, no tail, no fur strokes, no outlines, and no edge clipping.
```

<a id="prompt-P303a28823007"></a>
### P303a28823007 — body_torso__short_legs__mask_tabby_mackerel（shared_variants:body_torso__short_legs__mask_tabby_mackerel）

- **Prompt Key**：`P303a28823007`
- **SHA-256**：`303a28823007532b226ed3f113b49d322d603850fffa7a7adfc8f4295dbe6270`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`body_torso__short_legs__mask_tabby_mackerel`）

```text
Create a 1024x1024 pure black-and-white grayscale alpha mask image for a seated short-legged cat torso (body_torso__short_legs / mask_tabby_mackerel). Strictly lock the exact torso silhouette, proportions, scale, and centered position to the first reference image (body_torso__short_legs__fur_base.png), which has a low-center-of-gravity, pear-shaped, wide-bottomed seated cat torso contour without head or limbs. Match the exact brushwork, feathered fur-strand texture, and alpha mask rendering style of the second reference image (body_torso__chubby__mask_tabby_mackerel.jpg). The background must be 100% pure solid black (#000000). Paint pure white (#FFFFFF) mackerel tabby stripes strictly confined within the exact silhouette of the first reference image, concentrated along the upper shoulders, left and right flanks, and lower sides. The stripes are gently curved, roughly parallel, hand-drawn with soft pastel and colored-pencil fur-hair strokes that taper and feather softly inward toward the chest and belly, leaving the center chest and belly mostly black. No outline or contour line around the silhouette, no hard vector edges, no color, no gray background inversion. Strictly no head, no ears, no limbs, no paws, no tail, no face, and no cropping at the canvas edges.
```

<a id="prompt-P779b9c22e344"></a>
### P779b9c22e344 — body_torso__short_legs__mask_tabby_mackerel_v2（shared_variants:body_torso__short_legs__mask_tabby_mackerel）

- **Prompt Key**：`P779b9c22e344`
- **SHA-256**：`779b9c22e3440a3490f69d757718bf116b6a870535d9feefe04c6fbedc55da7e`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 6，`body_torso__short_legs__mask_tabby_mackerel_v2`）

```text
Convert the reference image (body_torso__short_legs__fur_base.png) into a 1024x1024 pure black-and-white grayscale alpha mask showing ONLY mackerel tabby stripes (mask_tabby_mackerel) on this exact seated short-legged cat torso. Strictly preserve the exact pixel-aligned silhouette, scale, center position, top neck rim, sloping shoulders, and wide low-center-of-gravity pear-shaped lower torso contour of the reference image—do not resize, shift, or alter the body shape. Replace the entire white background and the interior gray fur base with 100% pure solid black (#000000). Paint pure white (#FFFFFF) mackerel tabby stripes strictly inside the torso silhouette along the upper shoulders, left and right sides, and wide lower flanks/hips, following the fur direction of the reference image. Each tabby stripe is gently curved, roughly parallel, hand-drawn with dry-brush colored-pencil and soft pastel fur-strand texture, with feathered hair-like edges that taper and fade naturally into fine white hair wisps toward the center chest and belly. Leave the top neck opening, central chest, and central belly black (#000000), with at most very faint delicate hair wisps near the chest ruff edge. Strictly no outline or border line around the body, no gray background, no hard vector edges, no color, no head, no ears, no legs, no tail, and no edge cropping.
```

<a id="prompt-P73f438034ee4"></a>
### P73f438034ee4 — body_torso__short_legs__mask_tabby_mackerel_v3（shared_variants:body_torso__short_legs__mask_tabby_mackerel）

- **Prompt Key**：`P73f438034ee4`
- **SHA-256**：`73f438034ee42a5a0e1b547b11b6982421b4f8e232f62eb8b8df29ed314138ef`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:body_torso__short_legs__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 8，`body_torso__short_legs__mask_tabby_mackerel_v3`）

```text
Refine the alpha mask in the first image (v2) while strictly keeping the exact outer silhouette, scale, width, center position, top neck opening, and wide low-center-of-gravity pear-shaped seated torso contour of the first and second images (short_legs torso). Do NOT copy the narrower torso shape of the third image; ONLY adopt the third image's softer hand-drawn pastel and colored-pencil fur-tuft brushwork and smooth continuous stripe flow. Remove the artificial inner vertical seam/ridge inside the flanks of the first image so that each white (#FFFFFF) mackerel tabby stripe flows as one single, continuous, gently curved band from the outer shoulder and flank edge inward, tapering smoothly and dissolving naturally into soft feathered fur wisps toward the black center chest and belly. Keep the background 100% pure solid black (#000000), the center chest and belly clean black with only subtle delicate fur feathering along the edges, no outline stroke, no hard vector edges, no color, no head, no limbs, no tail, and no cropping.
```

<a id="prompt-P4c8e16768a2a"></a>
### P4c8e16768a2a — ear_pair__folded_tip__fur_base（shared_variants:ear_L__folded_tip__fur_base, shared_variants:ear_R__folded_tip__fur_base）

- **Prompt Key**：`P4c8e16768a2a`
- **SHA-256**：`4c8e16768a2aef640788706c9cfac6e4fb46e49e233c5ab4613c71e569b5f754`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__folded_tip__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__fur_base`）；`shared_variants:ear_R__folded_tip__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of cute Scottish Fold cat ears—small soft triangular ears folded gently forward and downward at the tips so they hug the head silhouette with a cozy rounded cap-like crease, left ear on left half, right ear on right half, separated by >=200px empty white space, matching the soft colored-pencil/dry-pastel fur texture of Ref A and Ref B. Include ONLY fluffy folded ear shapes with softly rounded closed base edges for 2D bone rotation. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO pink, NO dark outer outline, NO head. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pd93fb1fef547"></a>
### Pd93fb1fef547 — ear_pair__folded_tip__linework（shared_variants:ear_L__folded_tip__linework, shared_variants:ear_R__folded_tip__linework）

- **Prompt Key**：`Pd93fb1fef547`
- **SHA-256**：`d93fb1fef5474696621eca982b4819a884da1c76ee7019f50c86dee1f06cafa3`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__folded_tip__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__linework`）；`shared_variants:ear_R__folded_tip__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__folded_tip__linework`）

```text
Using the uploaded grayscale folded ear pair (ear_pair__folded_tip__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY: warm dark-brown hand-drawn colored-pencil outer contour and gentle forward-fold crease line (#3A281E) matching Ref A (mom_exotic_cream.jpg), with just a tiny subtle hint of soft pastel muted-pink (#E8A6A0) tucked beneath the lower folded edge if visible. Keep exact position, scale, and spacing; leave all fur areas and background 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

<a id="prompt-P228516e08ccd"></a>
### P228516e08ccd — ear_pair__pointed_medium__fur_base（shared_variants:ear_L__pointed_medium__fur_base, shared_variants:ear_R__pointed_medium__fur_base）

- **Prompt Key**：`P228516e08ccd`
- **SHA-256**：`228516e08ccde361b49c1bbf54debb6b530f586929f5fa26fe60d1f403cb4c62`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__pointed_medium__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__fur_base`）；`shared_variants:ear_R__pointed_medium__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of medium-sized gently pointed triangular cat ears (classic domestic shorthair / tabby ear shape, slightly taller and more pointed than Ref B's small round ears, with softly rounded tips), left ear on left half, right ear on right half, separated by >=200px empty white space, matching the soft colored-pencil/dry-pastel fur texture of Ref A and Ref B. Include ONLY fluffy ear shapes with softly rounded closed base edges for 2D bone rotation. Leave inner ear neutral light gray fur (NO pink yet). STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO head. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-P1d2d63e6f81d"></a>
### P1d2d63e6f81d — ear_pair__pointed_medium__linework（shared_variants:ear_L__pointed_medium__linework, shared_variants:ear_R__pointed_medium__linework）

- **Prompt Key**：`P1d2d63e6f81d`
- **SHA-256**：`1d2d63e6f81d81ca33c8e1244b0b2b809d37b43e9afbcc5d4c8437834c0546ee`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__pointed_medium__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__linework`）；`shared_variants:ear_R__pointed_medium__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__pointed_medium__linework`）

```text
Using the uploaded grayscale ear pair (ear_pair__pointed_medium__fur_base.png) as an EXACT pixel-locked silhouette guide, draw ONLY: warm dark-brown hand-drawn colored-pencil outer ear contour (#3A281E) matching Ref A (mom_exotic_cream.jpg), plus soft pastel muted-pink inner ear hollow (#E8A6A0) with delicate hand-drawn ear fluff strokes along the lower inner edge. Keep exact position, scale, and spacing without shifting; leave all outer fur areas and background 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

<a id="prompt-P2a9a69ee7517"></a>
### P2a9a69ee7517 — ear_pair__tufted_large__fur_base（shared_variants:ear_L__tufted_large__fur_base, shared_variants:ear_R__tufted_large__fur_base）

- **Prompt Key**：`P2a9a69ee7517`
- **SHA-256**：`2a9a69ee75174122474d21f08d956481e9954e4dec2708f21f6c263d40dd35c2`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__tufted_large__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__fur_base`）；`shared_variants:ear_R__tufted_large__fur_base`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE symmetrical pair of large tall Maine Coon cat ears with distinct fluffy lynx-like fur tufts at the ear tips and lush fluffy inner-edge ear furnishings, left ear on left half, right ear on right half, separated by >=200px empty white space, matching the soft colored-pencil/dry-pastel fur texture of Ref A and Ref B. Include ONLY fluffy ear shapes with softly rounded closed base edges for 2D bone rotation. Leave inner ear neutral light gray fur (NO pink yet). STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO head. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pa15ea95c6dce"></a>
### Pa15ea95c6dce — ear_pair__tufted_large__linework（shared_variants:ear_L__tufted_large__linework, shared_variants:ear_R__tufted_large__linework）

- **Prompt Key**：`Pa15ea95c6dce`
- **SHA-256**：`a15ea95c6dce9d48dc950d3a2cf70d5cd10ce4c6035b70406a53aa03c45c19ba`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:ear_L__tufted_large__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__linework`）；`shared_variants:ear_R__tufted_large__linework`（按名稱候選／`name-matched-record`，step 1，`ear_pair__tufted_large__linework`）

```text
Using the uploaded grayscale ear pair (ear_pair__tufted_large__fur_base.png, second image) as an EXACT pixel-locked silhouette guide, draw ONLY: warm dark-brown hand-drawn colored-pencil outer ear contour (#3A281E) including delicate fluffy lynx tip tufts matching Ref A (first image, mom_exotic_cream.jpg), plus soft pastel muted-pink inner ear hollow (#E8A6A0) with fluffy hand-drawn ear furnishing strokes along the lower inner edge. Keep exact position, scale, and spacing; leave all outer fur areas and background 100% pure solid flat white (#FFFFFF). NO shadows, NO checkerboard.
```

<a id="prompt-P1cbfc665a63e"></a>
### P1cbfc665a63e — ear_pair__tufted_large__linework（shared_variants:ear_L__tufted_large__linework, shared_variants:ear_R__tufted_large__linework）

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
### P28dd990530f4 — eye_socket__almond__linework（shared_variants:eye_socket_L__almond__linework, shared_variants:eye_socket_R__almond__linework）

- **Prompt Key**：`P28dd990530f4`
- **SHA-256**：`28dd990530f4d8acaa042a2d8d8faacf932e7744f1f809d64a261f4f4230ebc2`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:eye_socket_L__almond__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__almond__linework`）；`shared_variants:eye_socket_R__almond__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__almond__linework`）

```text
Generate a 1024x1024 square 2D game modular facial asset: ONE symmetrical pair of elegant, cute slightly upturned almond-shaped cat eye sockets (matching the second reference image's exact horizontal spacing between left and right eyes, slightly sleeker almond contour than the second reference image's round eyes) with the first reference image's warm dark-brown colored-pencil eye outline (#3A281E, slightly thicker along upper lash line) and clean soft off-white sclera fill (#FBF9F5) inside each eye. COMPLETELY REMOVE iris, pupil, eyelids, eyebrows, fur, head, nose, and shadows. Background: 100% uniform pure chroma-key neon green (#00FF00) so off-white sclera extracts cleanly. NO green tint on the eyes, NO shadows, NO checkerboard.
```

<a id="prompt-P186532a7ff5a"></a>
### P186532a7ff5a — eye_socket__droopy_cute__linework（shared_variants:eye_socket_L__droopy_cute__linework, shared_variants:eye_socket_R__droopy_cute__linework）

- **Prompt Key**：`P186532a7ff5a`
- **SHA-256**：`186532a7ff5a43aee390a3f65db62348402a013a535408642d0adc66cd05153c`
- **關聯清冊資產（2 筆呼叫）**：`shared_variants:eye_socket_L__droopy_cute__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__droopy_cute__linework`）；`shared_variants:eye_socket_R__droopy_cute__linework`（按名稱候選／`name-matched-record`，step 1，`eye_socket__droopy_cute__linework`）

```text
[Ref A is the first reference image, Ref B is the second reference image.] Generate a 1024x1024 square 2D game modular facial asset: ONE symmetrical pair of adorable, gently droopy innocent round-oval cat eye sockets (outer corners tilted slightly downward for a sweet pleading storybook look, matching Ref B's exact horizontal spacing) with Ref A's warm dark-brown colored-pencil eye outline (#3A281E, slightly thicker along upper lash line) and clean soft off-white sclera fill (#FBF9F5) inside each eye. COMPLETELY REMOVE iris, pupil, eyelids, eyebrows, fur, head, nose, and shadows. Background: 100% uniform pure chroma-key neon green (#00FF00) so off-white sclera extracts cleanly. NO green tint on the eyes, NO shadows, NO checkerboard.
```

<a id="prompt-Pd4a1a644941e"></a>
### Pd4a1a644941e — eye_socket__droopy_cute__linework（shared_variants:eye_socket_L__droopy_cute__linework, shared_variants:eye_socket_R__droopy_cute__linework）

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
### P09a94c49f625 — head__chubby_round__fur_base（shared_variants:head__chubby_round__fur_base）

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
### Pdda9868df56b — head__chubby_round__linework（shared_variants:head__chubby_round__linework）

- **Prompt Key**：`Pdda9868df56b`
- **SHA-256**：`dda9868df56bcb8ee60c115dafe4c9b8cc8a69297ed70a6c6bca323ce5d5ae34`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__linework`（按名稱候選／`name-matched-record`，step 1，`head__chubby_round__linework`）

```text
Using the second uploaded image (the grayscale cat head head__chubby_round__fur_base.png) as an EXACT pixel-locked silhouette guide, and the first uploaded image (Ref A, mom_exotic_cream.jpg) for the linework style and fine stroke weight, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate OUTER head contour and subtle outer plush cheek fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. DO NOT draw any inner mouth line, muzzle crease, nose, eyes, ears, or whiskers in the center of the face. NO fur fill, NO gray shading, NO thick dark bands—the entire interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

<a id="prompt-P1235102b29a2"></a>
### P1235102b29a2 — head__chubby_round__mask_bicolor_tuxedo（shared_variants:head__chubby_round__mask_bicolor_tuxedo）

- **Prompt Key**：`P1235102b29a2`
- **SHA-256**：`1235102b29a27c45fd67e780551730c176c6d29b379f3527974cb0b640ac4c0b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 2D game modular alpha mask asset (grayscale black-and-white mask only) for a chubby round cat head bicolor tuxedo pattern, pixel-locked in exact position, scale, and lower silhouette to the first reference image (head__chubby_round__fur_base.png) and matching the exact artistic mask convention of the second reference image (head__flat_face__mask_bicolor_tuxedo.jpg).

- Background: Pure solid flat black (#000000) everywhere outside the white tuxedo mask area. Absolutely NO gray outer head silhouette, NO outer halo, NO shading outside the mask.
- White Mask Shape: Pure white (#FFFFFF) classic BICOLOR / TUXEDO cat head alpha mask covering the lower chin, lower puffy cheeks, muzzle, and tapering upward in a symmetric inverted-V shape between the eyes onto the lower nose bridge, exactly following the pattern convention of the second reference image while fitting and aligning 100% identically to the chubby round head shape and lower jaw curve of the first reference image without moving or resizing.
- Edge Quality: Soft, feathery, hand-drawn pastel-fur-tuft edges with fine delicate fur strands along the inverted-V diagonal slopes, central nose-bridge peak, and bottom curved contour, matching the delicate fur-tuft transitions of the second reference image and staying strictly inside the exact silhouette of the first reference image.
- Strict Color & Content Rules: Strictly grayscale black-and-white only (#000000 to #FFFFFF), 0% saturation, NO color tint, NO outlines, NO eyes, NO nose, NO mouth, NO whiskers, NO ears, NO text, NO checkerboard.
```

<a id="prompt-Ped80a70f6465"></a>
### Ped80a70f6465 — head__chubby_round__mask_calico_patch_a（shared_variants:head__chubby_round__mask_calico_patch_a）

- **Prompt Key**：`Ped80a70f6465`
- **SHA-256**：`ed80a70f6465af7d44a849e24b814fecb9d2f2ac7dbb56e74bf732f768ec1198`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_calico_patch_a`）

```text
Create a 2D game modular fur alpha mask asset (`head__chubby_round__mask_calico_patch_a`) strictly in pure grayscale black-and-white (`#000000` to `#FFFFFF`, 0% saturation). Use the exact chubby round cat head silhouette, position, and scale of Image 1 (`head__chubby_round__fur_base.png`) as a 100% pixel-locked boundary without moving, cropping, or resizing the head, and do NOT render the head base, face features, muzzle, nose, mouth, eyes, ears, outline, or gray outer halo. Instead, render ONLY the pure white (`#FFFFFF`) soft feathery hand-drawn pastel-fur-edged alpha mask for CALICO PATCH A on a completely pure solid flat black (`#000000`) background, directly following the exact style, brushstroke texture, area ratio, and layout convention of Image 2 (`head__flat_face__mask_calico_patch_a.jpg`): an asymmetrical organic feathered fur patch curving along the upper-left forehead/temple contour and a smaller organic feathered fur patch on the lower-right cheek contour, both hugging cleanly inside the exact outer fluffy contour of Image 1's chubby round head silhouette while leaving generous clean black (`#000000`) non-overlapping space on the upper-right forehead/temple, center muzzle, and lower-left cheek for calico patch B. Pure `#FFFFFF` solid white interior within the patches transitioning through delicate feathery fur-strand strokes to pure flat `#000000` black background everywhere else. Strictly monochrome black and white only, no color tint, no brown outline, no text, no checkerboard, no gray head silhouette halo.
```

<a id="prompt-Pc0ef84f364fd"></a>
### Pc0ef84f364fd — head__chubby_round__mask_calico_patch_b（shared_variants:head__chubby_round__mask_calico_patch_b）

- **Prompt Key**：`Pc0ef84f364fd`
- **SHA-256**：`c0ef84f364fd4ff4ad548e9a33b51674fee931dce06178a2d3cd3b109f6a37f9`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 5，`head__chubby_round__mask_calico_patch_b`）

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

<a id="prompt-P322cd4073534"></a>
### P322cd4073534 — head__chubby_round__mask_colorpoint（shared_variants:head__chubby_round__mask_colorpoint）

- **Prompt Key**：`P322cd4073534`
- **SHA-256**：`322cd40735348bfeb9c2646b2a38eef2d0a00d9693ea4d010a5c1d493749df08`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_colorpoint`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_colorpoint`）

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first reference image (head__chubby_round__fur_base.png) as the exact 1:1 pixel-locked position, scale, and facial anatomy alignment guide for a chubby round British Shorthair cat head, and use the second reference image (head__flat_face__mask_colorpoint.jpg) as the exact visual style reference for a Siamese/Ragdoll colorpoint facial alpha mask. Depict ONLY a pure solid white (#FFFFFF) soft feathery colorpoint cat face mask covering the central facial zone—across the nose bridge, eye area, muzzle pads, chin, and extending partway into the plump chubby cheeks—shaped as a soft horizontal oval/diamond mask that stays strictly inside the cat head silhouette of the first reference image without touching or outlining the outer head border. The edges of the white mask must radiate outward with delicate hand-drawn pastel fur-tuft strokes and soft feathery blending that fade smoothly into a completely pure, solid, flat #000000 black background everywhere outside the mask. Do NOT draw the outer head silhouette, do NOT include any gray outer head halo, NO eyes, NO nose, NO mouth, NO ears, NO brown or colored lines, NO checkerboard, and NO text. Must align 100% identically in center position and scale with the facial features of the first reference image.
```

<a id="prompt-Pfc3a468687fb"></a>
### Pfc3a468687fb — head__chubby_round__mask_starry_rare（shared_variants:head__chubby_round__mask_starry_rare）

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
### P1d08d6cbdd8b — head__chubby_round__mask_starry_rare_v2（shared_variants:head__chubby_round__mask_starry_rare）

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
### Pe7a39e823b16 — head__chubby_round__mask_starry_rare_v3（shared_variants:head__chubby_round__mask_starry_rare）

- **Prompt Key**：`Pe7a39e823b16`
- **SHA-256**：`e7a39e823b16d6e4387a3706f8c95f6968356f1e189f3437d1b0d6cd11da5ae2`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_starry_rare`（按名稱候選／`name-matched-record`，step 8，`head__chubby_round__mask_starry_rare_v3`）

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

<a id="prompt-P424c1da8103c"></a>
### P424c1da8103c — head__chubby_round__mask_tabby_mackerel（shared_variants:head__chubby_round__mask_tabby_mackerel）

- **Prompt Key**：`P424c1da8103c`
- **SHA-256**：`424c1da8103c8c81fcb631b6e9f391b658ee2456dc20649030428b4446114a90`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__chubby_round__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`head__chubby_round__mask_tabby_mackerel`）

```text
Create a 1024x1024 2D game modular alpha mask asset (strictly grayscale black-and-white, #000000 to #FFFFFF, 0% color saturation) for a chubby round cat head mackerel tabby pattern. Use the first image (head__chubby_round__fur_base.png) strictly as the exact pixel-locked head silhouette, position, scale, and facial anatomy guide—do NOT draw the gray fur base or any outer head halo or outline, and keep all markings strictly inside its exact head silhouette with zero shifting or resizing. Match the exact rendering style of the second image (head__flat_face__mask_tabby_mackerel.jpg): pure solid flat black background (#000000) everywhere outside the markings, and pure white (#FFFFFF) soft feathery hand-drawn pastel-fur-tuft alpha stripes fading softly into black at the edges. Depict a classic mackerel tabby cat head mask tailored to the chubby round head proportions: a crisp symmetrical forehead "M" marking centered on the brow/forehead, subtle vertical/radiating crown stripes flowing softly toward the top of the forehead without clipping the silhouette edge, and gentle symmetrical radial cheek stripes curving outward and downward along the plump round cheeks on both sides. NO gray halo around the head, NO head silhouette outline, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard, NO colors.
```

<a id="prompt-Pf6523d901df1"></a>
### Pf6523d901df1 — head__square_muzzle__fur_base（shared_variants:head__square_muzzle__fur_base）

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
### P28237228fc84 — head__square_muzzle__linework（shared_variants:head__square_muzzle__linework）

- **Prompt Key**：`P28237228fc84`
- **SHA-256**：`28237228fc8482b4e4ef011e9c27ea86a68578a84ee3992d1147944c7af93dce`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__linework`（按名稱候選／`name-matched-record`，step 1，`head__square_muzzle__linework`）

```text
Using the uploaded grayscale cat head (head__square_muzzle__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate OUTER head contour and fluffy cheek-ruff tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. DO NOT draw any inner nose, mouth, mouth-split line, eyes, ears, or whiskers in the center of the face. NO fur fill, NO gray shading, NO thick dark bands—the entire interior and background must be 100% pure solid flat white (#FFFFFF). NO checkerboard, NO shadows.
```

<a id="prompt-P1040a7313e48"></a>
### P1040a7313e48 — head__square_muzzle__mask_bicolor_tuxedo（shared_variants:head__square_muzzle__mask_bicolor_tuxedo）

- **Prompt Key**：`P1040a7313e48`
- **SHA-256**：`1040a7313e48f575fddbd12df1d06aa666e67e8edaa865e15272abdaf6edab11`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_bicolor_tuxedo`）

```text
Create a pure black-and-white alpha mask (1:1 square) for a bicolor tuxedo cat head pattern, pixel-locked in position, scale, and lower jaw contour to the broad square-muzzle Maine Coon cat head in the first reference image, while strictly matching the polarity, painterly fur-edge style, and pure black/white composition of the second reference image. The entire background, top of the head, forehead sides, and outer cheeks MUST be 100% pure solid black (#000000) with zero grey silhouette or ghosting. Only the lower-face inverted-V tuxedo blaze is painted in pure solid white (#FFFFFF): starting as a narrow, soft feathery fur point between the eyebrows at the center of the forehead, flaring smoothly downward and outward in a symmetrical inverted-V shape with delicate, feathery fur wisps along its diagonal edges to cover the broad square muzzle and wide chin, with the bottom edge of the white mask hugging the exact lower chin silhouette of the first reference image. Strictly NO outer head outline, NO grey fur body, NO eyes, nose, or mouth line art, NO color, NO text, NO border, and NO grey haze.
```

<a id="prompt-P65405b96224d"></a>
### P65405b96224d — head__square_muzzle__mask_bicolor_tuxedo_v2（shared_variants:head__square_muzzle__mask_bicolor_tuxedo）

- **Prompt Key**：`P65405b96224d`
- **SHA-256**：`65405b96224dcb32894e5fd5cf2c86a388b623b1171b61d1dc32c9f2799d2274`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_bicolor_tuxedo_v2`）

```text
Create a 1:1 square pure black-and-white alpha mask for the square-muzzle Maine Coon cat head in the first reference image, using the exact same mask style, soft feathery fur edges, and polarity as the second reference image (do NOT copy the second image's narrow round silhouette verbatim—adapt the mask shape to fit the wider, broader, flatter square-muzzle jaw and chin of the first reference image). Polarity rules: the entire background, top of the head, forehead sides, and upper/outer cheek tufts MUST be 100% pure solid black (#000000). Only the lower-face bicolor tuxedo blaze is pure solid white (#FFFFFF): starting as a narrow feathery flame between the eyebrows, widening downward in a symmetrical soft feathery inverted-V shape across the broad square muzzle and wide cheeks, with the bottom white edge curving broadly and gently flat along the lower chin silhouette of the first reference image (extending wide toward the lower jaw corners). Pure #000000 black and #FFFFFF white only; strictly no head outlines, no grey fur silhouette, no facial features, no grey haze, no text, and no border.
```

<a id="prompt-P82568a9421a2"></a>
### P82568a9421a2 — head__square_muzzle__mask_calico_patch_a（shared_variants:head__square_muzzle__mask_calico_patch_a）

- **Prompt Key**：`P82568a9421a2`
- **SHA-256**：`82568a9421a2f2a7a817e88feb4136488cd5586fc2fcf732b0ed57eda2728c94`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_calico_patch_a`）

```text
Create a 1024x1024 square grayscale alpha mask image for a Rive cat character synthesizer (`calico_patch_a`). Use the first reference image (the square-muzzle Maine Coon cat head fur base) as the EXACT pixel-locked silhouette guide for position, scale, and outer boundary—the cat head is wide with fluffy side cheek tufts and a broad square muzzle at the bottom. Use the second reference image as the exact style reference for the soft feathered fur-strand calico patches on a pure black background. Draw ONLY two asymmetric organic pure white (#FFFFFF) patches with delicate, natural fur-strand feathered edges strictly confined inside the cat head silhouette from the first image: 1) one larger curved patch covering the upper-left forehead down toward the left upper brow/temple (following the upper-left head contour and fur direction), and 2) one medium-sized patch on the lower-right cheek/jaw area (following the lower-right cheek contour and fur direction). Together, the two white patches cover roughly 20% to 28% of the face area. Leave the upper-right forehead, lower-left cheek, and central muzzle completely pure black. The entire background and all non-patch areas must be 100% pure solid black (#000000) with ZERO grey head shadow, ZERO silhouette outline, ZERO facial features, ZERO color, and ZERO text or borders. Pure black (#000000) and pure white (#FFFFFF) with feathery fur-hair edge transitions only.
```

<a id="prompt-P00df76a34b40"></a>
### P00df76a34b40 — head__square_muzzle__mask_calico_patch_a_v2（shared_variants:head__square_muzzle__mask_calico_patch_a）

- **Prompt Key**：`P00df76a34b40`
- **SHA-256**：`00df76a34b402d7a07af8c416ee60e06ca65d625b15837e40848fc83613eb9ee`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_calico_patch_a_v2`）

```text
Generate a NEW 1024x1024 square grayscale alpha mask image (`calico_patch_a`) tailored specifically to the wide, square-muzzle Maine Coon cat head silhouette in Image 1. Use Image 1 ONLY as the exact spatial silhouette boundary so that every part of the white patches stays strictly inside Image 1's broad forehead, flared fluffy side cheek ruffs, and square lower jaw. Use Image 2 ONLY as a rendering style reference for the pure #000000 background and soft fur-strand feathered white #FFFFFF edges—DO NOT copy Image 2's exact patch shapes. Create TWO newly shaped, graceful asymmetric white (#FFFFFF) calico fur patches fitted to Image 1's square-muzzle geometry: 1) a larger organic curved patch hugging the upper-left forehead and sweeping down onto the left temple and left upper cheek tuft (roughly spanning upper-left forehead down toward the left eyebrow/temple area, following the broad crown and outward-flaring cheek fur of Image 1), and 2) a medium-sized organic patch on the right lower cheek and right side of the square jaw (following the right fluffy cheek ruff curve inward toward the right side of the square muzzle, without touching the central muzzle). Total white area should be about 22% to 26% of the cat head area. Leave the upper-right forehead, lower-left cheek, and central muzzle completely pure black. Background and all non-patch areas must be 100% solid pure black (#000000) with zero grey silhouette shadow, zero outlines, zero facial features, zero color, and zero text.
```

<a id="prompt-P99ecd856369b"></a>
### P99ecd856369b — head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b）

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
### Pf97056fbbd1c — head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b）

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
### P3b8313a0622b — head__square_muzzle__mask_calico_patch_b（shared_variants:head__square_muzzle__mask_calico_patch_b）

- **Prompt Key**：`P3b8313a0622b`
- **SHA-256**：`3b8313a0622b5fc35cdffd5f9d5d62497b2728d53f67bc759161434a99757822`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 8，`head__square_muzzle__mask_calico_patch_b`）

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

<a id="prompt-P9dce33485369"></a>
### P9dce33485369 — head__square_muzzle__mask_colorpoint（shared_variants:head__square_muzzle__mask_colorpoint）

- **Prompt Key**：`P9dce33485369`
- **SHA-256**：`9dce33485369734fa09bba6e4b17f90585cd376c9aaefb8b87658bce7258e305`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_colorpoint`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_colorpoint`）

```text
A 1024x1024 grayscale alpha mask on a 100% pure solid black (#000000) background, matching the exact style of the second reference image (head__standard_round__mask_colorpoint.png) and aligned precisely to the central face coordinates of the first reference image (head__square_muzzle__fur_base.png). Depict ONLY a pure white (#FFFFFF) colorpoint facial mask covering just the central square muzzle, eye area, and center forehead/brow of the cat head from the first image, with soft feathery radiating fur-brush strokes along the edges that fade smoothly into pure black (#000000). The mask should have a slightly wider, subtly squared lower muzzle/chin contour aligned with the prominent square muzzle of the first reference image, while keeping the outer cheeks, top of the head, and area below the chin 100% pure solid black (#000000) with zero grey silhouette or faint outline remaining. Strictly monochrome black and white only; NO color, NO outer head contour line, NO facial feature lines (no eyes, nose, or mouth outlines), NO ears, NO text, NO borders, NO grey shadow of the head perimeter.
```

<a id="prompt-P2e6dd7d59315"></a>
### P2e6dd7d59315 — head__square_muzzle__mask_colorpoint_v2（shared_variants:head__square_muzzle__mask_colorpoint）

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
### P44cbc17e46b3 — head__square_muzzle__mask_colorpoint_v3（shared_variants:head__square_muzzle__mask_colorpoint）

- **Prompt Key**：`P44cbc17e46b3`
- **SHA-256**：`44cbc17e46b34491438eb16842af25e6ffde35399dab7411e74f45afb9d7f533`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_colorpoint`（按名稱候選／`name-matched-record`，step 8，`head__square_muzzle__mask_colorpoint_v3`）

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

<a id="prompt-P3e3ee442650c"></a>
### P3e3ee442650c — head__square_muzzle__mask_starry_rare（shared_variants:head__square_muzzle__mask_starry_rare）

- **Prompt Key**：`P3e3ee442650c`
- **SHA-256**：`3e3ee442650cf6ce828c8cb01a4fe3d6a20c10c9c9e0cd05c8dc758873e8cd7e`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_starry_rare`）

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

<a id="prompt-P19c37ff5d421"></a>
### P19c37ff5d421 — head__square_muzzle__mask_tabby_mackerel（shared_variants:head__square_muzzle__mask_tabby_mackerel）

- **Prompt Key**：`P19c37ff5d421`
- **SHA-256**：`19c37ff5d4211fae9cca8a85999dd73294e53f0a3cec09561cb6384f9e4f6092`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`head__square_muzzle__mask_tabby_mackerel`）

```text
A 1024x1024 pure black-and-white alpha mask image for a Rive cat head layer ('head__square_muzzle__mask_tabby_mackerel'). Strictly pixel-locked to the exact head position, width, height, and tufted Maine Coon square-muzzle silhouette of the first reference image (head__square_muzzle__fur_base.png), and rendered in the exact soft-feathered white fur-stroke mask style of the second reference image (head__chubby_round__mask_tabby_mackerel.png). Background is 100% pure solid black (#000000) everywhere outside the stripes, with zero gray background shading. Inside the exact silhouette of the first image's wider square-muzzle cat head (including the wider fluffy lateral cheek tufts), draw in pure bright white (#FFFFFF) with delicate natural fur-strand feathered edges: (1) a classic symmetrical mackerel tabby M-mark centered on the forehead, flanked by soft radiating temple fur-strand streaks curving along the upper crown contour without exceeding the head's top boundary; and (2) 3 graceful curved tabby cheek stripes on each side extending inward from the outer tufted cheeks toward the center, following the wider cheek curvature of the first reference image. The entire lower muzzle, nose area, and chin remain 100% pure solid black (#000000). Strictly NO color, NO outer outline or border line around the head, NO facial features (no eyes, nose, mouth), NO ears, NO text, and NO overflow outside the head silhouette of the first reference image.
```

<a id="prompt-P74f415edc583"></a>
### P74f415edc583 — head__square_muzzle__mask_tabby_mackerel_v2（shared_variants:head__square_muzzle__mask_tabby_mackerel）

- **Prompt Key**：`P74f415edc583`
- **SHA-256**：`74f415edc583a2f05e1b413511be030f30e617d8aa1bba3869ad8a326947aa9d`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__square_muzzle__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 6，`head__square_muzzle__mask_tabby_mackerel_v2`）

```text
Edit and adapt the tabby mackerel mask from the second image (head__chubby_round__mask_tabby_mackerel.png) so that it is 100% pixel-locked inside the exact Maine Coon square-muzzle head silhouette of the first image (head__square_muzzle__fur_base.png) on a 1024x1024 pure solid black (#000000) background. CRITICAL SILHOUETTE ALIGNMENT: Use the exact silhouette boundary of the first image (head__square_muzzle__fur_base.png) as a hard outer clipping mask—the widest points are the spiky cheek tufts around y=40-48% of the canvas, while below y=50% the lower cheeks taper inward smoothly toward the square chin (do NOT bulge the lower cheek stripes outside the inward-curving lower cheek boundary of the first image). Keep the flat-topped wide Maine Coon crown contour at y=13-15%. Inside this exact silhouette, paint ONLY in pure white (#FFFFFF) with soft fur-strand feathered edges: (1) a centered classic symmetrical tabby M-mark on the broad forehead with gentle fur-textured crown/temple shading along the upper head strictly inside the first image's crown and cheek-tuft contour, and (2) 3 graceful curved cheek stripes on each side starting cleanly inside the tufted cheek edge (between y=43% and y=68%) and curving smoothly inward toward the face center. The background and all non-stripe areas—especially the entire square muzzle, nose area, chin, and everything outside the first image's head silhouette—must be 100% pure solid black (#000000) with zero gray wash or overflow. Strictly NO outline strokes, NO facial features, NO ears, NO color, NO text.
```

<a id="prompt-P10e14b14fb7c"></a>
### P10e14b14fb7c — head__standard_round__fur_base（shared_variants:head__standard_round__fur_base）

- **Prompt Key**：`P10e14b14fb7c`
- **SHA-256**：`10e14b14fb7cddb3a300bea66196bccdb8511d5ad94985baa4bde7edbd9a77f0`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__fur_base`（按名稱候選／`name-matched-record`，step 1，`head__standard_round__fur_base`）

```text
Generate a 1024x1024 square 2D game modular character part: ONLY the isolated front-facing classic domestic shorthair / American Shorthair cat HEAD fur base (gently rounded classic cat face silhouette, slightly sleeker and less wide/flat-cheeked than Ref B's chubby Exotic head, soft natural chin contour), matching the soft hand-drawn colored-pencil and dry-pastel fur brush texture of Ref A and Ref B. STRICT ANATOMY EXCLUSIONS: Include ONLY the fluffy head silhouette with soft pastel fur shading and gentle cheek volume. COMPLETELY REMOVE ears, eyes, eyelids, nose, mouth, whiskers, neck, and body. STRICT COLOR & RENDERING RULES: STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF). NO pure black, NO dark outline border around the outer edge (only soft fluffy hand-drawn fur-hair silhouette edge). Centered on 100% pure solid flat white background (#FFFFFF). NO ground shadow, NO checkerboard, NO text.
```

<a id="prompt-Pad9453e5e4a9"></a>
### Pad9453e5e4a9 — head__standard_round__fur_base（shared_variants:head__standard_round__fur_base）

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
### P0175f7bb67af — head__standard_round__linework（shared_variants:head__standard_round__linework）

- **Prompt Key**：`P0175f7bb67af`
- **SHA-256**：`0175f7bb67afeefab67bb14de721206d4102f0c4ae82d47f57e3ac836b730c80`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__linework`（按名稱候選／`name-matched-record`，step 1，`head__standard_round__linework`）

```text
Using the uploaded grayscale cat head (head__standard_round__fur_base.png) as an EXACT pixel-locked silhouette guide, generate a 1024x1024 2D linework-only overlay layer. Trace ONLY the thin delicate outer contour and subtle cheek/chin fur tuft strokes in warm dark-brown hand-drawn colored-pencil (#3A281E) matching Ref A's fine stroke weight—position, scale, and shape must align 100% identically without moving or resizing. NO fur fill, NO gray shading, NO thick dark bands—interior and background must be 100% pure solid flat white (#FFFFFF). Still NO ears, eyes, nose, mouth, or whiskers. NO checkerboard, NO shadows.
```

<a id="prompt-P93f8dc67de8b"></a>
### P93f8dc67de8b — head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo）

- **Prompt Key**：`P93f8dc67de8b`
- **SHA-256**：`93f8dc67de8b4e7c2374f24146b829f0fd4e3270591efc8b828c9d22afbf6419`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 7，`head__standard_round__mask_bicolor_tuxedo`）

```text
Convert the reference cat head silhouette into a pure black-and-white grayscale 2D alpha mask for a bicolor tuxedo cat face pattern, strictly matching the exact head shape, size, scale, and centered position of the reference image on a 1:1 square canvas with zero cropping. Background outside the head silhouette must be 100% pure solid flat black (#000000). Inside the exact head silhouette, create a classic cute tuxedo cat mask distribution: the crown/top of the head extending down both outer left and right cheeks is flat pure solid white (#FFFFFF), while the central lower face from the nose bridge down through the muzzle and chin has a symmetric classic inverted-V shaped (#000000 pure black) cutout opening downward to the bottom edge of the head. The white region must be flat pure white (#FFFFFF) with no 3D shading or gray interior gradients. Both the outer head silhouette edge and the inner inverted-V boundary edge feature soft hand-painted pastel fur-strand feathered transitions (delicate fuzzy fur bristles transitioning smoothly between #FFFFFF and #000000), with no hard geometric or vector edges. Strictly pure grayscale black and white only; completely featureless with no eyes, no nose, no mouth, no ears, no whiskers, no outlines, and no color tinting.
```

<a id="prompt-P6a516e02926d"></a>
### P6a516e02926d — head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo）

- **Prompt Key**：`P6a516e02926d`
- **SHA-256**：`6a516e02926db7272a8064fcb6ba3a7f0867d37f19100a3b8df10bccf548755a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_bicolor_tuxedo`）

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Using the exact head silhouette, position, and scale of the first reference image (head__standard_round__fur_base.png) as the pixel-locked outer boundary, render a classic cat BICOLOR / TUXEDO head alpha mask matching the exact visual convention, feathery pastel-fur-tuft edge style, and pure black/white contrast of the second reference image (head__flat_face__mask_bicolor_tuxedo.jpg). The background outside the head and the upper/outer cap area of the head must be pure solid flat black (#000000). The white mask (#FFFFFF) covers the lower muzzle, chin, and lower cheeks—hugging the exact bottom and lower-side outer fur contour of the first reference image without exceeding it—and sweeps symmetrically inward and upward in a classic inverted-V tuxedo pattern into a narrow, feathery fur-tufted central blaze rising up the nose bridge toward the center-forehead. Soft, delicate hand-drawn fur-tuft transitions along the diagonal inverted-V edges and blaze tip. Strictly grayscale only: NO colors, NO gray background, NO brown outline, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard. Keep 100% aligned with the first reference image without moving, cropping, or resizing.
```

<a id="prompt-Pb8a02ea30f71"></a>
### Pb8a02ea30f71 — head__standard_round__mask_bicolor_tuxedo（shared_variants:head__standard_round__mask_bicolor_tuxedo）

- **Prompt Key**：`Pb8a02ea30f71`
- **SHA-256**：`b8a02ea30f71848e70b849bd358c8b5426ed48f18c48153eb6b17e59dd5efb5a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_bicolor_tuxedo`（按名稱候選／`name-matched-record`，step 3，`head__standard_round__mask_bicolor_tuxedo`）

```text
Create a pure black-and-white grayscale alpha mask image strictly locked to the exact earless rounded cat head silhouette, size, proportions, and centered placement of the reference image. CRITICAL: DO NOT draw any ears—keep the top of the head strictly smooth, round, and earless, matching the reference silhouette without exceeding its outer fur boundary. Convert the entire outer background to 100% pure solid black (#000000). Inside the exact head silhouette, render a classic symmetrical bicolor tuxedo cat fur mask in pure white (#FFFFFF): the top crown/forehead cap and both left and right outer cheek areas are pure solid white (#FFFFFF), while the central face area from the nose bridge down through the muzzle and chin forms a clean, symmetrical, natural-width inverted-V (chevron / Λ-shaped) pure solid black (#000000) region connected smoothly to the black background at the bottom chin. All edges—both along the outer head silhouette and along the inner inverted-V fur parting—must feature delicate, soft pastel fur-strand feathered edges transitioning smoothly between #FFFFFF and #000000, matching the fluffy fur texture of the reference. Strictly monochrome grayscale (#000000 and #FFFFFF with soft fur-feathered grayscale transitions only); absolutely no colors, no outlines, no eyes, no nose, no mouth, no whiskers, and no cropping on the 1:1 square canvas.
```

<a id="prompt-Pdc6192728705"></a>
### Pdc6192728705 — head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a）

- **Prompt Key**：`Pdc6192728705`
- **SHA-256**：`dc6192728705eea03dc393b9e0258de20eabbd76edde9288d5d0c45289ae332b`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_calico_patch_a`）

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% color saturation) for a cat head calico patch A mask. Use the first reference image (head__standard_round__fur_base.png) as the EXACT 100% pixel-locked silhouette guide in position, scale, and outer contour without moving or resizing the head shape, and use the second reference image (head__flat_face__mask_calico_patch_a.jpg) as the exact style, placement, and area ratio guide for Calico Patch A. On a completely flat, pure solid black (#000000) background, paint pure white (#FFFFFF) asymmetrical organic fur patches with soft feathery hand-drawn pastel-fur-brush edges: a sweeping white fur patch along the upper-left forehead and left temple curving down toward the left side of the head, plus a smaller separate white fur patch on the lower-right cheek area, matching the exact asymmetrical convention, soft wispy fur strokes, and area coverage of the second reference image while fitting strictly inside the exact outer silhouette boundary of the first reference image. Leave the upper-right forehead, center face, and lower-left cheek completely solid pure black (#000000) so patch B fits cleanly without overlap. Strictly black and white grayscale only, NO colors, NO gray head outline, NO background shading, NO eyes, NO nose, NO mouth, NO ears, NO text, NO checkerboard.
```

<a id="prompt-P04e6920d84f0"></a>
### P04e6920d84f0 — head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a）

- **Prompt Key**：`P04e6920d84f0`
- **SHA-256**：`04e6920d84f0c64e909e0ef5b6fd8a67afb962656ddacc4abbf2c24128ef34de`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 3，`head__standard_round__mask_calico_patch_a`）

```text
Create a pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly locked to the exact scale, centered position, and earless round head silhouette of the reference image (head__standard_round__fur_base.png). CRITICAL RULES: 1) NO EARS at all—the head is completely earless with a smooth rounded dome top, and every white area must stay strictly inside the exact outer boundary of the reference round head shape without extending 1 pixel outside it. 2) The entire background and all uncovered areas must be 100% PURE SOLID BLACK (#000000), completely dark and flat. 3) The mask patch must be PURE WHITE (#FFFFFF) inside with soft hand-drawn pastel fur-strand feathered edges (delicate furry bristle transitions in grayscale along both the outer head contour and the inner patch border—no hard geometric edges, no vector cutouts). 4) Pure grayscale only—NO colors, NO outlines, NO facial features, NO eyes, NO nose, NO mouth, NO whiskers. 5) Calico Patch A pattern: draw a cute, natural, asymmetrical calico cat patch covering roughly 30% to 35% of the face area, located mainly on the upper-left crown/forehead and sweeping organically down to the outer left cheek, forming 1 to 2 soft organic rounded fur patches. Leave the entire right forehead, right cheek, center muzzle, and chin completely pure solid black (#000000) for a complementary patch later. Keep generous pure black margins around the head silhouette matching the reference framing with zero cropping.
```

<a id="prompt-Pa03fb15e3655"></a>
### Pa03fb15e3655 — head__standard_round__mask_calico_patch_a（shared_variants:head__standard_round__mask_calico_patch_a）

- **Prompt Key**：`Pa03fb15e3655`
- **SHA-256**：`a03fb15e3655f1589d7b9f207dd16a2895f8e9aa972a09ce1bbc7387696659cf`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_a`（按名稱候選／`name-matched-record`，step 5，`head__standard_round__mask_calico_patch_a`）

```text
Create a pure black-and-white grayscale alpha mask image on a 1:1 square canvas, strictly locked to the exact pixel silhouette, scale, and centered position of the earless round cat head in the reference image (head__standard_round__fur_base.png). CRITICAL RULES: 1) NO EARS—the head has a smooth rounded dome top with zero ears. Every single white pixel must stay strictly inside the exact convex outer contour of the reference round head shape, never extending 1 pixel outside it. 2) The background and all uncovered areas must be 100% PURE SOLID BLACK (#000000). 3) The patch areas must be PURE WHITE (#FFFFFF) in the center with soft, hand-drawn pastel fur-strand feathered edges (short delicate furry bristle wisps around the perimeter—no hard vector edges, no sharp pointed tails, no claw/swoosh shapes). 4) Pure grayscale only—NO color, NO outlines, NO facial features (no eyes, nose, mouth, or whiskers). 5) Calico Patch A design: paint a cute, natural, asymmetrical calico cat spot pattern covering about 30% to 35% of the face area. Place one plump, rounded, organic patch on the upper-left crown/forehead smoothly hugging the top-left curve of the reference head down toward the left temple/upper cheek, plus one smaller soft rounded organic spot on the outer left cheek just below it (or smoothly merging along the outer cheek), with the outer edges strictly matching the smooth convex curve of the reference head's left dome and cheek. Leave the entire right forehead, right cheek, center nose bridge, and chin completely pure solid black (#000000) for a complementary patch. Keep the exact same 1:1 framing and margins as the reference image with no cropping.
```

<a id="prompt-P43e9d93a6255"></a>
### P43e9d93a6255 — head__standard_round__mask_calico_patch_b（shared_variants:head__standard_round__mask_calico_patch_b）

- **Prompt Key**：`P43e9d93a6255`
- **SHA-256**：`43e9d93a6255f7a7874e7031a2dc67036693282ec1a7f04d1b8b40cf0f70cb78`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_calico_patch_b`（按名稱候選／`name-matched-record`，step 5，`head__standard_round__mask_calico_patch_b`）

```text
Create a 1024x1024 square 2D game modular alpha mask texture for CALICO PATCH B (`head__standard_round__mask_calico_patch_b`). Strictly pure solid flat black background (#000000) everywhere outside the white mask patches. Draw ONLY two pure white (#FFFFFF) asymmetrical organic calico fur patches with soft, feathery, hand-drawn pastel-fur-strand edges, matching the exact painterly feathery fur-edge style and patch area ratio of the third reference image (`head__flat_face__mask_calico_patch_b.jpg`). Position and scale must align 100% identically with the cat head silhouette in the first reference image (`head__standard_round__fur_base.png`) without moving, scaling, or cropping, and every pixel of the white patches must stay strictly inside that head silhouette. Place the two white patches strictly in the complementary opposite corners so they NEVER overlap with the white patches in the second reference image (`head__standard_round__mask_calico_patch_a.png`): place one curved organic feathery patch on the upper-right temple/forehead region inside the silhouette, and place one organic feathery patch on the lower-left cheek region inside the silhouette, leaving a clear black gap between these patches and the areas occupied by Patch A as well as leaving the center muzzle/chin area black. Do NOT include any gray head base fur, do NOT copy Patch A, and do NOT draw any eyes, nose, mouth, ears, outlines, text, checkerboard, or colors. Strictly grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation).
```

<a id="prompt-P0f2582adef31"></a>
### P0f2582adef31 — head__standard_round__mask_calico_patch_b（shared_variants:head__standard_round__mask_calico_patch_b）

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
### Pd12621d3eea8 — head__standard_round__mask_colorpoint（shared_variants:head__standard_round__mask_colorpoint）

- **Prompt Key**：`Pd12621d3eea8`
- **SHA-256**：`d12621d3eea8f5074f05306090e9926d563e348abb05dd00e4c2769a81f39121`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_colorpoint`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_colorpoint`）

```text
Create a 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% saturation). Use the first image (head__standard_round__fur_base.png) as the exact position, scale, and outer head silhouette boundary without moving or resizing the head area, and match the exact alpha-mask style and soft feathery hand-drawn fur-tuft edge rendering of the second image (head__flat_face__mask_colorpoint.jpg). Depict a pure white (#FFFFFF) Siamese/Ragdoll colorpoint facial mask centered on the face (covering the nose bridge, muzzle, and inner cheeks as a soft rounded oval/diamond with a subtle soft muzzle tuft at the bottom center), smoothly feathering outward with delicate radiating hand-drawn pastel-fur hair strokes into a completely solid, flat pure black (#000000) background. The entire white mask and all its fur wisps must remain strictly inside the outer head silhouette of the first reference image, leaving clean pure black margin around the outer forehead, sides, and bottom head boundary. Strictly NO color, NO brown or grey outlines, NO eyes, NO nose, NO mouth, NO ears, NO text, NO noise in the black background, and NO checkerboard pattern.
```

<a id="prompt-P21b532a34c84"></a>
### P21b532a34c84 — head__standard_round__mask_starry_rare（shared_variants:head__standard_round__mask_starry_rare）

- **Prompt Key**：`P21b532a34c84`
- **SHA-256**：`21b532a34c84fc5c7f199d1d380543556117244b3e10f8b48692f182ee91c453`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_starry_rare`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_starry_rare`）

```text
Create a 2D game modular alpha mask texture on a 1:1 square canvas matching the exact style of the second reference image (head__flat_face__mask_starry_rare.jpg) and strictly pixel-locked in position, scale, and outer boundary to the cat head silhouette in the first reference image (head__standard_round__fur_base.png). Pure solid flat black (#000000) background across the entire canvas, with ONLY pure white (#FFFFFF) soft dreamy hand-drawn starry pattern elements: scattered tiny white star speckles, subtle soft pastel-fur-edged dust clusters, and several delicate soft-glowing four-pointed sparkle stars arranged across the forehead, upper brow, central bridge, and outer cheeks, naturally curving around two empty black eye-zone spaces and staying strictly inside the exact head silhouette of the first reference image without touching or overflowing the outer edge. Do NOT render the grey fur base, do NOT draw any head outline or border, do NOT draw eyes, nose, mouth, ears, text, or checkerboard. Strictly pure grayscale black-and-white only (#000000 to #FFFFFF, 0% saturation, zero color).
```

<a id="prompt-Pc510bf620ee9"></a>
### Pc510bf620ee9 — head__standard_round__mask_tabby_mackerel（shared_variants:head__standard_round__mask_tabby_mackerel）

- **Prompt Key**：`Pc510bf620ee9`
- **SHA-256**：`c510bf620ee9f132d799c3b4f3a0904446c34562d5b37b86205b95b42d772da8`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:head__standard_round__mask_tabby_mackerel`（按名稱候選／`name-matched-record`，step 4，`head__standard_round__mask_tabby_mackerel`）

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

<a id="prompt-P2f2e6182b7dc"></a>
### P2f2e6182b7dc — tail__fluffy_plume__fur_base（shared_variants:tail__fluffy_plume__fur_base）

- **Prompt Key**：`P2f2e6182b7dc`
- **SHA-256**：`2f2e6182b7dcfe8219d2c8d43c4b2e75ee6a6102afbcd50fe74ba4cf1fa0b561`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__fluffy_plume__fur_base`（按名稱候選／`name-matched-record`，step 1，`tail__fluffy_plume__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE isolated luxurious, extra-fluffy long plume cat tail (like a Ragdoll or Maine Coon feather-duster tail) curving gently upward and to the right with rich layered pastel fur wisps along the outer edge and a softly rounded closed base end for 2D bone rigging, matching the hand-drawn colored-pencil/dry-pastel texture of Ref A and Ref B. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-P416506d2b2ac"></a>
### P416506d2b2ac — tail__fluffy_plume__linework（shared_variants:tail__fluffy_plume__linework）

- **Prompt Key**：`P416506d2b2ac`
- **SHA-256**：`416506d2b2ac22b342ec4276e3636190edea42d8bb83078200054647e0d18d91`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__fluffy_plume__linework`（按名稱候選／`name-matched-record`，step 1，`tail__fluffy_plume__linework`）

```text
Using the uploaded grayscale fluffy plume tail (tail__fluffy_plume__fur_base.png) as an EXACT pixel-locked silhouette guide, trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour and delicate feathery fur-tuft strokes (#3A281E) matching Ref A (mom_exotic_cream.jpg). Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

<a id="prompt-Pb4587cb31437"></a>
### Pb4587cb31437 — tail__kinked_kirin__fur_base（shared_variants:tail__kinked_kirin__fur_base）

- **Prompt Key**：`Pb4587cb31437`
- **SHA-256**：`b4587cb31437163be81aa8eedd643b83d55696bedd35a5b4332e0ad7b5d8176a`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__kinked_kirin__fur_base`（按名稱候選／`name-matched-record`，step 1，`tail__kinked_kirin__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE isolated adorable medium-short kinked "kirin" cat tail with a charming gentle zig-zag/crooked bend near the upper half and a cute fluffy rounded tip (softly rounded closed base end for 2D bone rigging), matching the hand-drawn colored-pencil/dry-pastel texture of the first and second reference images. STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pcbdedd664aa9"></a>
### Pcbdedd664aa9 — tail__kinked_kirin__linework（shared_variants:tail__kinked_kirin__linework）

- **Prompt Key**：`Pcbdedd664aa9`
- **SHA-256**：`cbdedd664aa93bfc854ed845f0f75764876e50f45cafc21b2bc7d399628063d1`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__kinked_kirin__linework`（按名稱候選／`name-matched-record`，step 1，`tail__kinked_kirin__linework`）

```text
Using the uploaded grayscale kinked kirin tail (tail__kinked_kirin__fur_base.png, second reference image) as an EXACT pixel-locked silhouette guide, trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour and gentle fluff strokes (#3A281E) matching Ref A (mom_exotic_cream.jpg, first reference image). Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

<a id="prompt-Pfe8793bb3f26"></a>
### Pfe8793bb3f26 — tail__long_straight__fur_base（shared_variants:tail__long_straight__fur_base）

- **Prompt Key**：`Pfe8793bb3f26`
- **SHA-256**：`fe8793bb3f261a11cb4bc0312f33bc3408a6880682da1ba86e31ed782f59f0de`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__long_straight__fur_base`（按名稱候選／`name-matched-record`，step 1，`tail__long_straight__fur_base`）

```text
Generate a 1024x1024 square 2D game modular asset: ONE isolated graceful long slender smooth-furred cat tail extending gently upward and to the right in a soft natural S-curve (base anchored toward lower-left-center with a softly rounded closed base end for 2D bone rigging), matching the soft colored-pencil/dry-pastel fur texture of Ref A (the first reference image) and Ref B (the second reference image). STRICTLY NEUTRAL GRAYSCALE ONLY (0% saturation, #969696 to #EFEFEF), NO dark outer outline, NO body, NO legs. Pure solid flat white background (#FFFFFF), NO shadows, NO checkerboard.
```

<a id="prompt-Pdaa1ab29cab7"></a>
### Pdaa1ab29cab7 — tail__long_straight__linework（shared_variants:tail__long_straight__linework）

- **Prompt Key**：`Pdaa1ab29cab7`
- **SHA-256**：`daa1ab29cab75e206e46b2bf4f2d654bde925811cc4f931b45b1ce2f2d81c391`
- **關聯清冊資產（1 筆呼叫）**：`shared_variants:tail__long_straight__linework`（按名稱候選／`name-matched-record`，step 1，`tail__long_straight__linework`）

```text
Using the uploaded grayscale cat tail (tail__long_straight__fur_base.png) as an EXACT pixel-locked silhouette guide, trace ONLY the warm dark-brown hand-drawn colored-pencil outer contour and subtle soft fur-tuft strokes (#3A281E) matching Ref A (mom_exotic_cream.jpg). Keep exact position and scale; leave interior and background 100% pure solid flat white (#FFFFFF). NO gray fill, NO shadows, NO checkerboard.
```

<a id="prompt-Pef1e9d85857f"></a>
### Pef1e9d85857f — room_bg__cozy_night（scene:room_bg__cozy_night）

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
### P9997541e7ff3 — room_bg__warm_day（scene:room_bg__warm_day）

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
### P2ebc5dfe1e01 — room_bg__warm_day（未綁定呼叫）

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
### P935bb9d2518f — eyelid_expr__neutral__linework_v2（未綁定呼叫）

- **Prompt Key**：`P935bb9d2518f`
- **SHA-256**：`935bb9d2518f4ef9cff2ff57a7de528a414313dacbdfff3be03f9ea7f8dbde99`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #2（step 6，`eyelid_expr__neutral__linework_v2`）

```text
Edit the first image by completely erasing the entire lower half and side thin outlines of both circles, leaving ONLY the symmetrical pair of upper eyelid contour lines at the top of each arch. Do not draw closed circles, do not draw lower eyelids, do not draw side eye rims or inner corner triangles. Keep ONLY two open, gentle, neutral upper eyelid arch lines in the exact same horizontal spacing, width, vertical height, and upper curvature as the thick upper arcs in the first image, tapering softly at the inner and outer ends into clean, delicate hand-drawn warm dark-brown colored-pencil strokes (#3A281E) matching the stroke texture of the second reference image (mom_exotic_cream.jpg). The lower two-thirds of the canvas and everything inside/below the two upper eyelid arches must be 100% pure solid flat white (#FFFFFF), with NO sclera, NO iris, NO pupil, NO cat fur, NO shadows, NO grey smudges, and NO checkerboard.
```

<a id="prompt-P7d6deeaff1ba"></a>
### P7d6deeaff1ba — body_torso_giant_fluffy_mask_calico_patch_b_final（未綁定呼叫）

- **Prompt Key**：`P7d6deeaff1ba`
- **SHA-256**：`7d6deeaff1ba6e9542512a6a5936233af2623967b9eca7db50bacdcabb60f632`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #3（step 8，`body_torso_giant_fluffy_mask_calico_patch_b_final`）

```text
Refine Image 1 (calico patch mask B) using Image 2 (the fluffy white cat torso) for exact body contour and Image 3 (calico patch mask A) strictly as a non-overlap exclusion map so ZERO white pixels in the output overlap any white pixels in Image 3. Keep the completely uniform pure black #000000 background and keep ONLY the 3 pure white #FFFFFF fluffy fur-edged cloud patches (with soft downward/outward fur-strand feathering, no gray background, no body outline, no shadows, no face, no limbs, no tail, no text). Adjust the 3 patches from Image 1 as follows: (1) Move the top upper-right-chest patch HIGHER up into the upper chest right below the neck opening of Image 2 (spanning roughly 49% to 71% from left and 19% to 29% from top), making it a sleek horizontally-curved fluffy cloud patch strictly ABOVE Image 3's small mid-right patch (which sits at 31%–45% from top) so there is a clear black gap between them; (2) Shift the small center accent patch slightly LEFT and reshape it into a fresh, rounded organic cloud-like fluffy tuft (roughly 45% to 56% from left and 47% to 58% from top—dead-center slightly right), cleanly separated from all three patches in Image 3 and distinct in shape from Image 3's patches; (3) Keep the medium lower-left belly patch in the lower-left belly of Image 2, nudged slightly lower (roughly 19% to 47% from left and 58% to 84% from top) so it stays strictly below Image 3's upper-left patch and left of Image 3's lower-right patch. Total white area ~18%–28% of the torso. Pure #000000 black background and crisp #FFFFFF furry feathered patches only.
```

<a id="prompt-P28ccd1528dcf"></a>
### P28ccd1528dcf — head__standard_round__mask_bicolor_tuxedo_v2（未綁定呼叫）

- **Prompt Key**：`P28ccd1528dcf`
- **SHA-256**：`28ccd1528dcf21c222754f6bea00b6b3b6cbcc175f888861692bccae77755a0e`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #4（step 5，`head__standard_round__mask_bicolor_tuxedo_v2`）

```text
Create a clean, production-grade black-and-white grayscale alpha mask strictly locked to the exact earless rounded cat head silhouette, size, proportions, and centered placement of the reference image. CRITICAL: DO NOT draw any ears—the top of the head must remain a smooth, round, earless arc matching the reference silhouette without exceeding its boundary. Make the entire outer background 100% pure solid black (#000000). Inside the exact head silhouette, paint a classic symmetrical bicolor tuxedo cat fur mask in uniform, solid pure white (#FFFFFF) with NO interior gray shading or shadows—the top forehead/crown cap and both left and right cheeks must be clean, solid #FFFFFF. In the center of the face, from the upper nose bridge (between the eyes) down to the mouth and bottom chin, leave a classic, cute, evenly sloped symmetrical inverted-V (chevron / Λ-shaped) pure solid black (#000000) cutout with smooth diagonal sides (not a narrow needle spire), connecting cleanly to the black background at the bottom chin. Both the outer head silhouette edge and the inner inverted-V boundary must feature soft pastel fur-strand feathered edges transitioning naturally from #FFFFFF to #000000, matching the fluffy fur texture of the reference. Strictly monochrome grayscale (#000000 and #FFFFFF with feathered fur-strand edges only); no colors, no outlines, no eyes, no nose, no mouth, no whiskers, and no cropping on the 1:1 square canvas.
```

<a id="prompt-Pa070d0bcb7d3"></a>
### Pa070d0bcb7d3 — head__standard_round__mask_calico_patch_b（未綁定呼叫）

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
### Pfba8bf6e001f — body_torso_short_legs_mask_calico_patch_b_v1（未綁定呼叫）

- **Prompt Key**：`Pfba8bf6e001f`
- **SHA-256**：`fba8bf6e001fadba28c71ec6914ae0cac48af061030fddeed9bc6400e874e936`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #6（step 5，`body_torso_short_legs_mask_calico_patch_b_v1`）

```text
Create a 1024x1024 square grayscale/black-and-white alpha mask image for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso silhouette, position, scale, and proportions to the first reference image (body_torso__short_legs__fur_base.png), which is a low-center-of-gravity pear-shaped sitting cat torso with a flat-ish rounded bottom and no head, ears, limbs, or tail. Use the second reference image (calico_patch_a mask) as a strict exclusion zone: EVERY area that is white in the second reference image (the upper-left shoulder/chest patch, the mid-right shoulder patch, and the large lower-right hip/belly patch) MUST remain 100% pure black (#000000) in this output, with ZERO overlap. Paint 3 asymmetric organic cloud-like pure white (#FFFFFF) patches covering roughly 30% to 35% of the torso area ONLY inside the empty pure-black torso regions of the second reference image while staying strictly within the torso boundary of the first reference image: (1) a medium-large organic curved patch on the lower-left hip/flank (roughly 14%-43% horizontally, 57%-86% vertically, following the lower-left rounded hip contour of image 1 without touching image 2's upper-left or lower-right patches), (2) a medium organic patch on the upper-center to upper-right chest (roughly 45%-68% horizontally, 14%-28% vertically, inside the upper chest silhouette of image 1, cleanly above and right of image 2's upper-left patch and above image 2's mid-right patch), and (3) a small organic patch in the center-mid-right black gap (roughly 55%-64% horizontally, 37%-49% vertically, nestled between image 2's patches with clear black spacing around it). Leave ~30% of the torso area as pure black base shared by both masks. Match the exact brushwork and edge texture of the third reference image: 100% solid pure black (#000000) background, pure white (#FFFFFF) patch interiors with delicate hand-drawn pastel/colored-pencil fur-strand feathered soft edges fading naturally into pure black. Strictly NO hard geometric edges, NO outlines or contour lines, NO color, NO gray background, NO inverted colors, NO head, ears, legs, or tail, and NO clipping at canvas edges.
```

<a id="prompt-Pcc8aa39e6356"></a>
### Pcc8aa39e6356 — body_torso_short_legs_mask_calico_patch_b_v3（未綁定呼叫）

- **Prompt Key**：`Pcc8aa39e6356`
- **SHA-256**：`cc8aa39e6356f21d58f4d33837289398788aaea9afcd66d06c0dedbb00f04227`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #7（step 9，`body_torso_short_legs_mask_calico_patch_b_v3`）

```text
Generate a 1024x1024 square grayscale/black-and-white alpha mask for a short-legged sitting cat torso (calico patch B mask). Strictly lock the torso boundary, scale, and position to Image 1 (body_torso__short_legs__fur_base.png). Use Image 2 (calico_patch_a) as an absolute, strict exclusion zone with ZERO pixel overlap and a visible pure-black margin separating all patches from Image 2's white patches (upper-left patch x:16%-54%, y:21%-52%; mid-right patch x:66%-81%, y:29%-47%; lower-right patch x:47%-88%, y:52%-86%). Paint 3 asymmetric organic multi-lobed cloud-like pure white (#FFFFFF) patches with delicate hand-drawn pastel/colored-pencil fur-strand feathered edges (matching the brushwork style of Image 3) on a 100% solid pure black (#000000) background, placed strictly in these 3 safe pure-black torso zones inside Image 1's silhouette: (1) Lower-left hip/flank patch strictly within x=13%-42%, y=56%-86% (hugging Image 1's rounded lower-left belly/hip contour, staying well below y=52% and well left of x=47%); (2) Upper-center-right chest/collar patch placed HIGHER in the upper torso, strictly within x=44%-66%, y=12%-23% on the left side and dipping down only on its right side to x=56%-64%, y=22%-29% (staying strictly inside Image 1's upper torso which starts at y=10%, and staying strictly ABOVE Image 2's upper-left patch and LEFT of Image 2's mid-right patch); (3) Small central-mid-right gap patch strictly within x=54%-64%, y=37%-48% (compact and centered in the black pocket between Image 2's three patches, staying strictly above y=49% so it never touches Image 2's lower-right patch, and strictly left of x=65%). Leave ~30% of the torso as shared pure-black base. No hard geometric edges, no outlines, no gray background, no colors, no head/ears/limbs/tail, no clipping.
```

<a id="prompt-P2d9ea4c86275"></a>
### P2d9ea4c86275 — head__standard_round__mask_colorpoint_v2（未綁定呼叫）

- **Prompt Key**：`P2d9ea4c86275`
- **SHA-256**：`2d9ea4c86275eeeddfefabee291a402d49909b5dc632a3bc2bd564afefc397d1`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #8（step 6，`head__standard_round__mask_colorpoint_v2`）

```text
Generate a fresh 1024x1024 2D game modular alpha mask asset in strictly pure grayscale black-and-white (#000000 to #FFFFFF, 0% color saturation). Use the first image (head__standard_round__fur_base.png) as the exact position, scale, and outer silhouette guide for a standard round cat head, and use the second image (head__flat_face__mask_colorpoint.jpg) ONLY as a rendering style reference for the soft feathery fur-tuft alpha edges—do NOT copy the flat-face image directly. Paint a pure white (#FFFFFF) Siamese/Ragdoll colorpoint facial mask tailored to the rounder standard-round cat head proportions: a soft rounded diamond/oval center mask covering the nose bridge, muzzle, and rounded cheeks (slightly taller and more gently rounded in the forehead/nose-bridge center than the flat-face reference, tapering smoothly down over the muzzle/chin), with delicate radiating hand-drawn pastel-fur hair strokes fading smoothly into a completely uniform, pure solid flat black (#000000) background. Every white fur wisp must stay strictly inside the exact head silhouette of the first reference image with clean pure black margin around the outer contour, zero clipping at canvas edges, zero smudge artifacts in the black area, NO color, NO outlines, NO eyes, NO nose, NO mouth, NO ears, NO text, and NO checkerboard.
```

<a id="prompt-P229aeb293919"></a>
### P229aeb293919 — head__square_muzzle__mask_calico_patch_a_final（未綁定呼叫）

- **Prompt Key**：`P229aeb293919`
- **SHA-256**：`229aeb293919b008a498fcd65e5ecb814d0b5e543e2489d332f0e110d67bc8db`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #9（step 8，`head__square_muzzle__mask_calico_patch_a_final`）

```text
Refine the grayscale calico patch mask in Image 2 so that EVERY fur strand of both pure white (#FFFFFF) patches stays strictly INSIDE the exact cat head silhouette boundary of Image 1, with zero protrusion beyond Image 1's outer fur contour. Specifically: 1) keep the overall placement, asymmetric 2-patch layout, pure #000000 background, and soft feathery fur-strand edges from Image 2; 2) gently tuck the lowest left tip of the upper-left patch slightly inward so it follows Image 1's inward-curving left cheek contour above y=55% without sticking past the lower-left edge; 3) gently tuck the right edge of the lower-right patch slightly inward between y=50% and y=70% so it hugs strictly inside Image 1's right cheek and square jaw silhouette without protruding past the right edge; 4) keep the upper-right forehead, lower-left cheek, and central muzzle 100% pure solid black (#000000). Output must be 100% pure solid black (#000000) background and pure white (#FFFFFF) patches with feathered fur edges—no grey head shadow, no outlines, no facial features, no color, no text.
```

<a id="prompt-Pa6ce84f62d35"></a>
### Pa6ce84f62d35 — head__square_muzzle__mask_tabby_mackerel_final（未綁定呼叫）

- **Prompt Key**：`Pa6ce84f62d35`
- **SHA-256**：`a6ce84f62d35bd3fb984e22ca969e2136112dabf474358f626cc277af51016d6`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #10（step 8，`head__square_muzzle__mask_tabby_mackerel_final`）

```text
Refine the first image (head_square_muzzle_mask_tabby_mackerel_v2) so it keeps its exact Maine Coon square-muzzle cheek tuft width and inward-tapering lower cheek alignment matching the second image (head__square_muzzle__fur_base.png), while fixing the top crown edge to have natural soft fur-strand feathered tips matching the delicate fur-tip ending of the third image (head__chubby_round__mask_tabby_mackerel.png) instead of a hard clipped arc. Ensure the entire background and all non-stripe regions (including the lower muzzle, chin, and everything outside the head silhouette of the second image) are 100% pure solid black (#000000) with zero gray fog or background tint. Keep the pure white (#FFFFFF) symmetrical forehead M-mark, subtle fur-textured temple strokes, and 3 curved cheek stripes on each side cleanly feathered and strictly contained inside the head silhouette of the second image. Strictly NO outer outline stroke, NO hard clipped edge, NO facial features, NO ears, NO color, NO text.
```

<a id="prompt-P049d7e8e1aa9"></a>
### P049d7e8e1aa9 — body_torso_normal_mask_calico_patch_b_v2（未綁定呼叫）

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
### Pdfcbb9c3c5d4 — body_torso__normal__mask_starry_rare_v3（未綁定呼叫）

- **Prompt Key**：`Pdfcbb9c3c5d4`
- **SHA-256**：`dfcbb9c3c5d4c48788db2408c523d121a5c20b462a7fc07b1ebec788e601fc77`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #12（step 8，`body_torso__normal__mask_starry_rare_v3`）

```text
Using the sitting cat torso in the reference image ONLY as an invisible spatial position and silhouette guide, generate a 100% pure pitch-black (#000000) square alpha mask image containing ONLY crisp white-to-light-gray starry markings inside the torso area. Completely remove the white background, completely remove the gray fur texture, and do NOT draw any torso silhouette fill, outline, or border. Keep the top neck oval area and the entire outer background 100% solid pitch black (#000000). Inside the exact narrower shoulder, upper chest, and upper-to-mid torso boundaries of the reference cat body (starting just below the neck oval around 22% from the top, gently widening along the sloped torso sides down to about 65% from the top, with the bottom 30% of the canvas mostly pure black), paint a delicate, airy storybook 'Starry Rare' pattern: (1) finely scattered tiny circular stardust freckle dots of varied small sizes (pinpoint specks to small round dots) with crisp bright white (#FFFFFF) centers and very subtle soft light-gray glow halos, organically denser along the left and right shoulder/chest curves and gently sparser toward the center chest and lower fade-out; and (2) exactly 5 mini 4-pointed storybook twinkle stars (classic four-pointed concave diamond sparkles) in varied small sizes, crisp pure white (#FFFFFF) with a gentle soft halo, asymmetrically balanced on the upper-left, upper-right, and mid-torso areas. Keep spacing crisp, airy, and uncrowded—never blurry or cloudy white fog. Strictly monochrome grayscale (#000000 to #FFFFFF), no color, no extra body parts, no edge clipping.
```

<a id="prompt-P12437070a3fb"></a>
### P12437070a3fb — head__standard_round__mask_bicolor_tuxedo_v2（未綁定呼叫）

- **Prompt Key**：`P12437070a3fb`
- **SHA-256**：`12437070a3fba7d559f3207d1865176321dfa034fe89d725b561dd3b692355ca`
- **關聯清冊資產**：無（僅見於未綁定呼叫或獨立原文）
- **未綁定呼叫（1 筆）**：未綁定 #13（step 9，`head__standard_round__mask_bicolor_tuxedo_v2`）

```text
Edit the reference image directly into a pure black-and-white grayscale 2D alpha mask while locking the EXACT earless rounded oval fur-ball silhouette, scale, proportions, and centered position of the reference image. CRITICAL: DO NOT ADD EARS — the top of the head must remain a completely smooth, continuous, earless rounded dome matching the reference silhouette pixel-for-pixel, with zero ear protrusions. Convert the white background outside the silhouette into 100% pure solid flat black (#000000). Fill the inside of the exact earless rounded head silhouette with flat pure solid white (#FFFFFF), EXCEPT carve out a classic symmetric inverted-V shaped (Λ) pure black (#000000) cutout in the lower-center face for a bicolor tuxedo cat pattern: the apex of the inverted V begins softly near the center nose-bridge area and flares cleanly outward and downward diagonally across the muzzle and mouth, reaching its widest span at the bottom chin edge (do NOT pinch inward at the bottom). The white region covers the smooth earless top dome of the head and wraps down both left and right outer cheeks in flat pure white (#FFFFFF) with no 3D shading or gray gradients. Both the outer head silhouette edge and the inner inverted-V edges must have soft hand-painted pastel fur-strand feathered transitions between #FFFFFF and #000000, with no hard geometric edges. Pure monochrome black and white only; strictly no ears, no eyes, no nose, no mouth, no whiskers, no line art, and no color.
```

<a id="integrity-summary"></a>
## 資料完整性核對摘要

- 原分組合計：**149** 筆（逐字證據 2 + 按名稱候選 80 + 既有總表定位 67 = 149）。
- 本文收錄的去重工具 Prompt：**118** 筆；SHA-256 與原文重算一致：**118** 筆，不一致：**0** 筆。
- 未綁定額外呼叫總計：**13** 筆。
- 既有總表定位附雜湊值：**67** 筆（58 筆沿用原紀錄，9 筆由文件補算）。
