署名：WP-A 資產清冊與雜湊盤點子代理｜Claude Code 子代理｜claude-sonnet-5-5｜2026-12-16 22:55

# SHINUAN-ART-01 WP-A 報告（S01、S02、S03、S04、S05、S12）

固定基準 SHA：`bcc8956699bf85bdcea0a58571950c89adc1c9a4`（origin/master）。全程唯讀；repo 位元組一律以 `git ls-tree`／`git cat-file blob`／`git show bcc8956:<path>` 取得，未動主工作目錄。排除 `docs/PO-step-by-step/`。未寫入 GitHub。
暫存腳本與中間檔在 `D:\temp_claude\art01-work\`。輸出檔：

| 檔案 | 內容 |
| --- | --- |
| `inventory\asset-inventory.csv` | 每資產一列，共 841 列（repo 240＋Dropbox art-assets 365＋tasks 相關影像 236），含 SHA-256、Git blob SHA、解碼結果、清冊比對、來源鏈、Prompt 證據、核准、runtime 引用、重複群組 |
| `inventory\hash-report.json` | 逐檔雜湊與解碼結果、統計、重複群組、#250 逐張鏈（S04）、S05 事實 |
| 本檔 | 報告 |

狀態一律用 VERIFIED／EXISTING／PARTIAL／GAP／UNKNOWN／N/A／DEFERRED。「VERIFIED」只用於我本輪實際算出或解碼的事實。

---

## S01 基準與環境

| 項目 | 結果 |
| --- | --- |
| 基準 | `git rev-parse origin/master` = `bcc8956…`（與 #258 R3–R7、漏盤點補充一致，基準未變） |
| 主工作目錄 | 分支 `exp/3d-filament-overlay-poc`，HEAD `1c45036`（是基準的祖先，落後 2 個 PR），有 PO 未提交修改（3 個 M、4 個未追蹤）。本輪完全不使用主工作目錄檔案，只讀 git 物件 |
| 基準比本機 HEAD 多的內容 | PR #256（姿勢錨點修正，`b61e856`）、PR #266（batch-10 四肢遮罩入庫，`bcc8956`，Closes #250） |
| `gh pr list --state merged` 最新 | #266（2026-12-16 14:03Z）、#256、#255、#253…；無晚於 #266 的合併 PR |
| Issue 狀態 | #257 OPEN（更新 09:28Z）；#258 OPEN（更新 14:25Z，4 則留言：R1 7773504226、R2 7773616612、R3–R7 7773706902、漏盤點 7774080272）；#250 CLOSED／COMPLETED（14:03Z） |
| 工具版本 | node v24.22.3、git 2.53.0.windows.1、gh 2.105.0、python 3.14.5（本輪未使用 python 處理資產）。未安裝任何套件 |
| 影像解碼 | 自製 PNG／JPEG 解析（CRC、IDAT inflate、濾波還原、alpha 掃描），不依賴 repo 內 pngjs，避免被 repo 版本偏誤影響 |
| 唯讀來源 | Git 物件（基準樹 933 個非 PO-step-by-step 檔案）、Dropbox `art-assets\`（365 檔，最舊 2026-11-26、最新 2026-12-16 13:50Z）、Dropbox `tasks\` 內美術相關任務影像 236 張 |
| Dropbox 版本 | 本地同步資料夾快照，**無** Dropbox content_hash：標 UNKNOWN，以本機 SHA-256 取代 |
| 隔離測試目錄 | 本包只算雜湊、不執行管線；隔離執行屬 WP-C |

---

## S02 全域資產清冊

### S02.1 repo 基準樹（VERIFIED）

| 類型 | 數量 | 備註 |
| --- | --- | --- |
| PNG | 230 | 與漏盤點補充一致（188＋16＋20＋6） |
| JPG | 2 | `docs/art-references/` 的 ANCHOR 與 mom_exotic_cream |
| Rive `.riv` | 6 | `assets/rive/` 4（含帶版本號與無版本號副本）＋ spike 的 2 個 probe 副本 |
| 字型 `.ttf` | 2 | `assets/fonts/` 1＋Android 副本 1 |
| SVG／WEBP | 0 | 基準樹內沒有 |
| JSON 清冊 | 6 | exotic 50、shared 85、poses 21、limb_masks 16、scene 32，各一份 PNG manifest；Rive manifest 1（schema 1） |

PNG 依位置分類：

| 位置 | 張數 | 類別 | runtime 引用（靜態證據，未執行） |
| --- | --- | --- | --- |
| `assets/cats/exotic_flat_face/` | 50（含 `ANCHOR_01` 1 張為參考基準） | 正式（ANCHOR 為參考） | Web `import.meta.glob`（`apps/web-vertical-slice/src/compositing/asset-urls.ts:19`）50/50；Android `require` 49（ANCHOR 刻意排除）；Node 目錄掃描 |
| `assets/cats/shared_variants/` | 85 | 正式 | Web glob（`asset-urls.ts:20`）85/85；Android require（`parts-assets.ts:71` 起）85/85 |
| `assets/cats/poses/` | 21 | 正式 | Web glob（`asset-urls.ts:21`）21/21；Android require（`parts-assets.ts:158` 起）21/21 |
| `assets/cats/limb_masks/` | 16 | 正式（已入庫） | **0/16**：Web glob 沒有、Android require 沒有、tests 沒有、docs 之外沒有任何引用（`git grep limb_masks` 只出現在 docs/manifest/PROMPTS）。**已入庫但未接線** |
| `assets/scene/adoption-icons/` | 14 | 正式 | 13/14 有 code 引用；`ico_12_guide_book.png` 無（#231 D2 說明先入庫備用） |
| `assets/scene/backgrounds/` | 6 | 正式 | 5/6；`room_bg__cozy_night.png` 無引用 |
| `assets/scene/props/` | 4 | 正式 | 0/4（只有 manifest 與 tests；`ICON_IDS` 在 `packages/contracts/src/behavior.ts:65` 只是列舉，不載入圖） |
| `assets/scene/status-icons/` | 8 | 正式 | 0/8（同上） |
| `docs/art-references/` | 6 | 參考 | N/A（README 清冊；Ref A–D、畫風、房間構圖） |
| `apps/android-rive-spike/…/mipmap-*` | 10 | 測試（spike 啟動圖示） | `AndroidManifest.xml` 的 `@mipmap/ic_launcher` |
| `apps/android-vertical-slice/…/mipmap-*` | 10 | 正式（啟動圖示，**來源 UNKNOWN**） | 同上 |

合計：正式美術 PNG（`assets/cats`＋`assets/scene`）= **204**；參考 6；啟動圖示 20（含 10 對與 spike 位元組相同，疑似 React Native 範本預設，**未證實**）。
正式但「入庫未被 app 程式載入」共 **30**（limb_masks 16、props 4、status-icons 8、`ico_12`、`room_bg__cozy_night`）。

非 PNG 影像／來源：`assets/rive/shinuan_cat_core.riv` 與 `shinuan_cat_core.db0411993684.riv` 位元組相同（881,981 bytes，SHA-256 `db04119936845944…`，與 Rive manifest `sha256`、`size` 一致，VERIFIED）；`databind_probe*.riv` 在 `assets/rive/` 與 spike 各一份相同副本（測試）；`assets/rive/*-rml/` 為 Rive CLI 原始碼（`.rml`／`rive.yaml`，非影像）；字型 `jf-openhuninn-2.1.ttf` SHA-256 `9d5bf493…`、4,911,464 bytes，與 `SOURCE.md` 記載完全一致，LICENSE 全文 SHA-256 `5df6de36…` 亦一致（VERIFIED）；Android 字型副本與 assets 版本相同。

### S02.2 Dropbox `art-assets\`（VERIFIED，遞迴；無符號連結）

| 子目錄 | 檔案 | PNG | JPG | 其他 | cutouts | 備註 |
| --- | --- | --- | --- | --- | --- | --- |
| 3d-poc | 1 | 1 | 0 | 0 | 0 | 3D 參考，#257 非目標，不納入追溯分母 |
| batch-01 | 2 | 2 | 0 | 0 | 0 | 房間背景，與 repo 位元組相同 |
| batch-02 | 15 | 15 | 0 | 0 | 13 | 狀態圖示 8＋道具 4 的切割來源 sheet 與 cutouts |
| batch-03 | 14 | 14 | 0 | 0 | 7 | 耳朵變體 |
| batch-04 | 19 | 18 | 0 | 1 | 9 | 眼眶／尾巴變體；`.done_4_1_b_v2` 為旗標檔 |
| batch-05 | 44 | 44 | 0 | 0 | 22 | shared_variants 的零件來源 |
| batch-06 | 85 | 83 | 0 | 2 | 45 | 38 張花色遮罩＋`prompts-log.md`、`queue.json` |
| batch-07 | 7 | 4 | 3 | 0 | 0 | 爸／媽／育兒房背景＋raw jpg |
| batch-08 | 35 | 32 | 2 | 1 | 20 | 3 姿勢×2 層、14 圖示＋背景＋`PROMPTS-batch-08.md` |
| batch-09 | 31 | 31 | 0 | 0 | 15 | 3 姿勢×5 遮罩（無 Dropbox 內的 Prompt 檔） |
| batch-10 | 34 | 33 | 0 | 1 | 16 | 16 張四肢遮罩＋`PROMPTS-batch-10.md` |
| phase-b-exotic-flat-face | 78 | 31 | 40 | 7 | 0 | raw 41（40 jpg＋1 副檔名為 png 的 jpeg）、processed 31 張舊後製、原型 html、`process_b1_01.py` |
| 合計 | 365 | 308 | 45 | 12 | | 353 影像＋12 非影像（html 4、json 3、md 3、py 1、旗標 1） |

另掃描 `tasks\` 中 10 個美術相關任務資料夾的影像 236 張（ART-PILOT 65、ART-WIRE-B-01 57、B2-01b 46、B1-01c 20、ADOPT-LIVE-01 13、B1-01b 11、B1-02 11、UI-STYLE-01 8、B1-01 4、ART-POSE-01 1）。其餘 `tasks\` 影像（SPIKE／VS-ANDROID／ENV 等 1,500 餘張，截圖與實測輸出）**不在美術清冊範圍**，未計算（範圍理由：非素材）。

分類結果（Dropbox 365 檔）：原圖 170、後製中間（cutouts）136、預覽 16、歷史 38、文件 4、參考 1。

### S02.3 缺件／孤立／重複（逐項結果）

| 項目 | 數量 | 說明 |
| --- | --- | --- |
| 清冊登錄但檔案不存在 | **0** | 五份 PNG 清冊 204 筆，檔案全在基準樹 |
| 基準樹 `assets/` 內 PNG 未登錄於任何清冊 | **0** | 230 張中 204 在清冊；餘 26 為 docs 參考 6＋啟動圖示 20（不屬 `assets/`） |
| 清冊宣告的來源路徑不存在（Dropbox） | **0** | shared 85、scene 32 的 `source.path` 全部存在且 SHA-256 吻合 |
| 清冊宣告來源雜湊與 `art-assets\` 實體不符 | **4 筆／2 個原圖** | exotic 的 `leg_L/R__standard__fur_base`、`__linework` 的 `rawSha256` 在 `art-assets\phase-b-exotic-flat-face\raw\leg_pair__standard__*.jpg` 對不上；對得上的原圖在 `tasks\SHINUAN-B1-01c\raw\`。與 Manager 附註 `manager-note-leg-raw.md` 一致。屬追溯缺口：`art:verify` 不驗 `rawSha256`（`pipeline.mjs` 只在 464／489 行 process 時算、`verifyAssets`（585 行起）沒有） |
| 孤立（Dropbox 內未入庫且非任何清冊來源） | art-assets：**0** 嚴格孤立；tasks：**4** | art-assets 內另有 3 張 `__v1_*` 被取代草稿（`ear_pair__tufted_large__linework__v1_thick`、`eye_socket__droopy_cute__linework__v1_wing`、`head__standard_round__fur_base__v1_with_ears`）、38 張 `phase-b…\processed` 舊後製（與 repo 版本位元組皆不同，已被取代）。tasks：UI-STYLE-01 的 `01_adoption_select_parents_v1`、`02_adoption_litter_result_v1`、`03_ui_kit_v1`、`4B` 4 張未入庫 |
| 原圖與已入庫後製件「只有名稱鏈」 | **115** | batch 頂層原圖（2048×2048 等）與 `cutouts\` 同名件位元組不同、無雜湊鏈；另 8 張 sheet／raw 總覽圖僅靠文件與命名關聯 |
| 重複（同 SHA-256）群組 | **170** 群 | repo↔Dropbox cutouts 131 群（入庫時位元組原樣複製）、repo↔tasks 6 群（docs 參考圖與 UI-STYLE／B1-01／B2-01b 副本）、**repo 內部 14 群**（10 對啟動圖示 spike＝vertical-slice、2 對 `databind_probe*.riv`、字型 Android 副本、`shinuan_cat_core.riv`＝帶版本號 riv）、tasks 內 19 群（WIRE-B-01 預覽圖互為鏡像） |
| 副檔名與實際格式不符 | **35** | batch-08 3、batch-09 15、batch-10 16 張原圖副檔名為 `.png` 實為 **JPEG**（2048×2048，無 alpha）；`phase-b…\raw\eye_iris__standard__pupil_highlight.png` 實為 JPEG。repo 內 230 PNG＋2 JPG 無此問題。`art:process` 以 Magic Bytes 判格式，不受影響，但人工或腳本以副檔名判斷會誤判 |
| 實際被程式引用 | 見 S02.1 表 | 正式 204 張中 174 有 runtime 引用、30 無 |

---

## S03 來源對照與雜湊

### S03.1 雜湊與解碼（VERIFIED）

- 對基準樹全部 **240** 個影像／二進位資產，用 `git cat-file blob` 取實際位元組算 SHA-256，與 Git blob SHA（SHA-1，來自 `ls-tree`）**分欄**記於 CSV（`sha256_bytes`、`git_blob_sha`）。Dropbox 365 檔與 tasks 236 檔算本機 SHA-256；Dropbox content_hash 為 UNKNOWN。
- 解碼驗證：repo 230 PNG＋2 JPG、Dropbox 353 影像、tasks 236 影像，**損壞／CRC 錯／截斷／尾端多餘位元組＝0**。
- repo PNG 格式分布：`ct6/bd8`（RGBA）224、`ct2/bd8`（RGB）6（6 張場景背景，設計上無 alpha）。尺寸：1024×1024 共 173、512×512 共 26（圖示 14＋道具 4＋狀態圖示 8）、768×1376 共 6、啟動圖示 5 種尺寸各 4、docs 參考圖 4 種尺寸。
- **清冊比對（204 筆）：SHA-256 不符 0、bytes 不符 0、寬高不符 0、bitDepth／colorType 不符 0；scene 的 `hasAlpha`／`hasTrns` 旗標不符 0。** 正式 RGBA 圖沒有「alpha 全不透明」的異常。
- Rive manifest 的 `sha256`、`size` 與兩個 shinuan_cat_core `.riv` 相符；`databind_probe*.riv` 不在該 manifest 範圍（正確）。

### S03.2 逐資產來源鏈（資料在 CSV 欄位 `origin_*`、`prompt_*`、`approval_evidence`）

鏈的定義：原圖（raw 生成檔）→ 後製中間件（cutout）→ 正式輸出（repo）。各類資料實際狀況：

| 資料集 | 張數 | 來源欄位 | 鏈結證據等級 |
| --- | --- | --- | --- |
| exotic_flat_face | 50 | 清冊 `source.rawFile`＋`rawSha256`（原圖 jpg） | **原圖位元組雜湊鏈（raw→repo）VERIFIED**：46 筆在 `art-assets\phase-b…\raw\` 以雜湊找到、4 筆（後腿）只在 `tasks\SHINUAN-B1-01c\raw\` 找到 |
| shared_variants | 85 | `source.path`＋`source.sha256`（指向 Dropbox `cutouts\`） | cutout 位元組鏈 85/85 VERIFIED（路徑存在且雜湊吻合）；cutout 之前的 raw 只有同名檔，雜湊鏈不可驗 |
| scene | 32 | `source.path`＋`source.sha256`（= 自身 sha256，原樣複製） | 26 張來自 `cutouts\`；6 張背景的來源即 batch 頂層成品（位元組相同），無再前一層 raw 的雜湊 |
| poses | 21 | **無來源欄位** | 以輸出 SHA 比對 Dropbox：21/21 與 batch-08／09 `cutouts\` 位元組相同（推導鏈，非清冊記載）；頂層 2048×2048 原圖與 cutout 位元組不同，僅名稱鏈 |
| limb_masks | 16 | **無來源欄位**（只有 `referenceFurBase`） | 16/16 與 batch-10 `cutouts\` 位元組相同（推導）；頂層原圖同上 |
| docs/art-references | 6 | 無 | N/A（參考圖）；位元組與 tasks 暫存副本相同，ANCHOR jpg 與 phase-b raw 相同 |
| 啟動圖示／riv／字型 | 20／6／2 | 字型有 SOURCE.md；其餘無 | 字型 VERIFIED；啟動圖示與 riv 的來源 UNKNOWN |

**raw→cutout 的後製工具：UNKNOWN。** 搜尋範圍：`scripts/art-pipeline/*`（只吃 cutouts 或 exotic raw）、`docs/specs`（描述由 Gemini 後製）、Dropbox `tasks\SHINUAN-ART-INTAKE-0*`／`SHINUAN-ART-POSE-01`、`art-assets` 內 `process_b1_01.py`（僅 Phase B exotic 階段 1，且已被 pipeline 取代）。batch-02～10 的去背、2048→1024 縮放、JPEG→PNG 轉換、遮罩轉 alpha，找不到可重跑的腳本或參數紀錄。

**Prompt 證據（嚴格＝逐圖 Prompt 全文在機器可定位處；啟發式＝catalog 同名後 3000 字內有程式碼區塊，不等於逐圖證實）：**

| 資料集 | 嚴格 | 啟發式 | UNKNOWN | 來源 |
| --- | --- | --- | --- | --- |
| poses 21 | **21** | — | 0 | batch-08：`PROMPTS-batch-08.md`；batch-09：**GitHub #250 留言 7735302315**（Dropbox 內沒有 batch-09 Prompt 檔） |
| limb_masks 16 | **16** | — | 0 | `PROMPTS-batch-10.md`（同 #250 留言 7758433577） |
| shared_variants 85 | 38（batch-06 遮罩，`queue.json` 38/38 done＋`prompts-log.md`） | 47 | 0 | `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md` |
| exotic 50 | 0 | 50 | 0 | catalog（§6 #87 補圖清單等） |
| scene 圖示 14、背景 6 | 0 | 20 | 0 | catalog／SPEC-ADOPT-01 |
| scene 道具 4、狀態圖示 8 | 0 | 0 | **12** | catalog 僅有「2-1／2-2 sheet 已完成」勾選項，無 Prompt 全文（batch-02 sheet 在 Dropbox 但 Prompt 未存檔） |

**模型／版本／生成參數：0/204 為 VERIFIED。** 文件只記「Gemini＋image-generator／`generate_image`」（prompts-log）、`PHASE-B-2D-ART-PIPELINE-SPEC.md:124-129` 的工具選型表，沒有逐圖模型版本與參數欄位，也沒有 seed。全標 UNKNOWN。
**Reference／Anchor 輸入：** 姿勢（batch-08／09）與四肢遮罩（batch-10）在 PROMPTS 文件有「上傳 1／上傳 2」清單（Ref A mom_exotic_cream、Ref B ANCHOR_01、對應 fur_base），為文件記載、非機器欄位；limb_masks 清冊有 `referenceFurBase`（16/16 指向存在的 repo 檔，VERIFIED）。其他資料集逐圖 Reference 欄位 UNKNOWN。
**人工修圖：** 全部 UNKNOWN（沒有人工修圖紀錄欄）。
**授權／使用權：** 字型 OFL 1.1 完整；AI 生成素材 204 張 UNKNOWN（待 PO 裁定）；啟動圖示、riv UNKNOWN。
**核准：** 任務／PR 層級核准可在 PO 決策檔找到 204/204（exotic：B1-01 po-decisions；shared：ART-INTAKE-01 D10/D15、INTAKE-02 D3；poses：C-POSE-01 D1；limb：ART-POSE-01 D1/D2；scene：INTAKE-01 D3/D4、INTAKE-03 D1、CATROOM-BG；引入 PR #88/#98/#108/#207/#208/#214/#217/#233/#253/#266 等，見 CSV `intro_commit`）。**逐資產、逐版本核准紀錄＝0/204**（沒有資產級核准欄）。
**使用狀態：** CSV `runtime_status`（見 S02.1）。

### S03.3 追溯率（分母與分子定義）

**分母：**
- D2 = **204**（正式美術 PNG：`assets/cats` 172＋`assets/scene` 32）。主要追溯率用此分母。
- D1 = 230（repo 全部 PNG，沿用漏盤點口徑）：僅 L1 另列 204/230。
- 排除並另列：docs 參考圖 6、啟動圖示 20（來源 UNKNOWN）、riv 6、ttf 2、jpg 2。

**分子分級（皆為逐檔實際計算）：**

| 等級 | 定義 | 分子／D2 | 比率 |
| --- | --- | --- | --- |
| L1 | 清冊登錄且 SHA-256／bytes／尺寸／格式與實際位元組完全吻合 | 204／204（對 D1：204／230） | 100%（88.7%） |
| L2 | 來源位元組可由雜湊解析（清冊宣告 167＋以輸出 SHA 推導 37） | 204／204（其中清冊明載 167、推導 37；4 件僅在 tasks 暫存找到） | 100%（明載 81.9%） |
| L3 | 原圖（raw 生成檔）位元組雜湊鏈完整 | 50／204 | 24.5%（僅 exotic；其餘 raw→cutout 為名稱鏈） |
| L4 | 逐圖 Prompt 全文證據（嚴格） | 75／204 | 36.8%（啟發式上界 192／204＝94.1%；UNKNOWN 12） |
| L5 | 模型版本＋生成參數 | 0／204 | 0% |
| L6 | 逐資產授權／使用權 | 0／204 | 0% |
| L7 | 逐資產（逐版本）核准 | 0／204 | 0% |
| **核心追溯率** | L1∧L2∧L4（嚴格） | **75／204** | **36.8%** |
| **完整追溯率** | L2(原圖鏈)∧L4∧L5∧L6∧L7 | **0／204** | **0%** |

各資料集：exotic 50（L1 50／L2 50／L3 50／L4 嚴格 0、啟發 50）；shared 85（85／85／0／38、85）；poses 21（21／21／0／21、21）；limb 16（16／16／0／16、16）；scene adoption 14（14／14／0／0、14）、backgrounds 6（6／6／0／0、6）、props 4、status-icons 8（皆 L1／L2 達標，L4 無）。

**歷史資料客觀不可取得／缺證（須 PO 裁定）：** 逐圖模型版本與參數、seed、人工修圖紀錄、AI 素材授權／使用權、逐版本核准、batch-02～10 後製腳本、道具／狀態圖示 12 張的 Prompt、4 張後腿原圖版本鏈（舊原圖未標示被取代）、啟動圖示與 riv 的來源。

---

## S04 #250 batch-08／09／10 逐張鏈（完整 37 列在 `hash-report.json` 的 `s04_batches_08_09_10` 與 CSV）

| 項目 | batch-08（6） | batch-09（15） | batch-10（16） |
| --- | --- | --- | --- |
| repo 位置 | `assets/cats/poses/` | `assets/cats/poses/` | `assets/cats/limb_masks/` |
| 清冊 | `poses/manifest.json`（sha256／bytes／尺寸，無來源欄） | 同左 | `limb_masks/manifest.json`（含 `referenceFurBase`、`contentBBox`，無來源欄） |
| 清冊與實檔雜湊 | 6/6 相符 | 15/15 相符 | 16/16 相符 |
| Dropbox 頂層原圖 | 6/6 存在，**2048×2048**，3 張實為 JPEG（副檔名 .png） | 15/15 存在，**全為 JPEG**（2048×2048） | 16/16 存在，**全為 JPEG**（2048×2048） |
| Dropbox `cutouts\` | 6/6 存在 | 15/15 存在 | 16/16 存在 |
| cutout＝repo 位元組 | **6/6 相同** | **15/15 相同** | **16/16 相同** |
| 原圖＝cutout 位元組 | 0/6（原圖→cutout 僅名稱鏈；2048→1024、JPEG→PNG、去背／轉 alpha 的工具與參數 UNKNOWN） | 0/15 | 0/16 |
| 命名映射 | `pose_<X>_body__<layer>.png` → `body_torso__pose_<X>__<layer>.png`（映射僅見於 C-POSE-01 D1，清冊沒有映射欄） | 同左 | 檔名不變 |
| Prompt | `PROMPTS-batch-08.md` 6/6 | #250 留言 7735302315 15/15（Dropbox 無檔） | `PROMPTS-batch-10.md` 16/16 |
| 遮罩的毛底依賴 | fur_base／linework 為基底；Prompt 上傳參考為 Ref A＋Ref B | 15 張各依賴同姿勢 `…__fur_base.png`（repo 內存在 15/15；依賴雜湊未記於清冊） | 16 張各依賴 `referenceFurBase`（shared 或 exotic 的 fur_base）；**16/16 存在於 repo**；清冊只存路徑、不存依賴雜湊 |
| 核准 | C-POSE-01 D1（21 張已驗收）；PR #253 | 同左 | ART-POSE-01 D1／D2；PR #266 |
| runtime 引用 | Web glob＋Android require 6/6 | 15/15 | **0/16**（Web、Android、tests 皆無；#250 已 Closed，接線留待後續單） |
| 狀態判定 | 入庫、接線、Prompt 全文在 | 入庫、接線；Prompt 只在 GitHub 留言 | 入庫、**未接線**、Prompt 全文在 |

結論：#250 37 張的**輸出 → cutout** 雜湊鏈完整（37/37），**原圖 → cutout** 無雜湊鏈（37/37 缺）；37 張尚無逐資產核准紀錄與模型參數。未重畫任何素材。

---

## S05 ID／Schema 與登錄（ART-01-06／11–14／20／29／33／39／40／41／49／50／55）

事實皆為對基準樹與清冊實際計算或靜態讀碼；未執行工具。

| 編號 | 判定 | 證據 |
| --- | --- | --- |
| 06 Manifest 欄位與驗證 | PARTIAL | 5 份 PNG 清冊 4 種欄位形狀：exotic／shared（`id,file,sha256,bytes,width,height,bitDepth,colorType,part,variant,layer,contentBBox,targetAnchor,placement,source`）、poses（`file,partId,variantId,layer,dims,bytes,sha256`）、limb_masks（同 poses＋`referenceFurBase,contentBBox,bitDepth,colorType`）、scene（`path,category,…hasTrns,hasAlpha,source{path,sha256}`）；Rive manifest schema 1 另有 `slots`。欄位名不一致（`part` vs `partId`、`id` vs 無） |
| 11 穩定 ID | PARTIAL | exotic 50、shared 85：`id`＝檔名主幹且唯一（VERIFIED）。poses 21、limb 16、scene 32＝無 `id` 欄，身分靠檔名／路徑。五份清冊的 204 個檔名**跨清冊零碰撞**（VERIFIED） |
| 12 檔名映射 | PARTIAL | `<part>__<variant>__<layer>.png` 對 poses／limb 的 `partId/variantId/layer` 與檔名 37/37 一致（VERIFIED）；scene 命名不同規則（`ico_*`、`room_bg__*`）。原圖名→repo 名映射：exotic 有（rawFile）、shared／scene 有（source.path）、poses 21 只存在 PO 決策文件、不在清冊 |
| 13 資產與 schema 版本 | PARTIAL（資產版本＝GAP） | `schemaVersion`：exotic／shared／poses／limb 為 2、scene 為 1、Rive 為 1；`pipelineVersion`：exotic `shinuan-art-pipeline/v2`、shared／poses／limb `shinuan-art-intake/v1`、scene 無。**逐資產版本／修訂欄＝0/204**；替換版只靠檔名後綴（`__v1_*` 僅見於 Dropbox 草稿） |
| 14 分類適用欄位 | PARTIAL | scene 有 `category`；cats 以 part/variant/layer 分；**沒有** 正式／參考／預覽／測試／歷史 的狀態分類欄位，本報告分類由我依位置判定 |
| 20 機器可驗證 schema | PARTIAL | repo 沒有 JSON Schema 檔（`git ls-tree` 無 `*.schema.json`）；驗證靠程式與測試：exotic（`verifyAssets`，`pipeline.mjs:585`）、shared（`tests/unit/shared-variants-assets.test.ts:123-290`、`intake.mjs verify`）、scene（`tests/unit/scene-assets.test.ts:88-182`）；poses／limb **無**驗證器也無測試讀其 manifest |
| 29 素材登錄 | PARTIAL | 登錄工具只有 `scripts/art-pipeline/`：exotic（process）、shared（`intake.mjs build`，`package.json` 無對應 script）。poses／limb／scene 共 69 張**沒有 builder／登錄工具**（`scripts/` 內只有 art-pipeline 七個檔），清冊為手工或一次性產生 |
| 33 依賴關係 | PARTIAL | `source.*`（167）、limb `referenceFurBase`（16，路徑 16/16 存在、無依賴雜湊）；poses 遮罩→fur_base 依賴僅靠命名；沒有反向索引（誰用了這張）、沒有跨清冊依賴驗證 |
| 39 防重複覆寫 | PARTIAL | `intake.mjs:636-643` 輸出目錄已存在且內容不同即拒絕覆寫；`checkOutputName`（`intake.mjs:221-225`）擋 exotic／shared 同名；exotic `verifyAssets` 查重複 id 與多餘檔。**沒有** SHA 重複偵測（14 組 repo 內相同位元組、131 組與 Dropbox 相同無警示，其中多數為正常複製）、poses／limb／scene 沒有覆寫防護 |
| 40 可攜路徑 | PARTIAL | 5 份清冊 0 個反斜線／磁碟代號（VERIFIED，`shared`／`scene` 測試也斷言「無本機絕對路徑」）；但 `source.path`＝`art-assets/batches/...` 相對於 Dropbox 根（117 筆）、repo 內無解析規則；`scripts/art-pipeline/cli.mjs:36` 寫死 `DEFAULT_RAW_DIR = 'D:\\Dropbox\\ai-bridge\\shinuan\\art-assets\\phase-b-exotic-flat-face\\raw'`（可由 `SHINUAN_ART_RAW_DIR` 覆寫）；PROMPTS／queue.json／prompts-log 內是 `D:\` 絕對路徑（文件／Dropbox 檔，非程式） |
| 41 schema（驗證面） | PARTIAL | exotic 檢 schemaVersion／catalog 張數／anchors（`pipeline.mjs:585+`）；shared／scene 以測試鎖頂層 key 與欄位；poses／limb 無 |
| 49 ID／版本唯一 | PARTIAL | exotic 檢「manifest 重複條目」（`verifyAssets`）、shared 測試鎖 id 集合；跨清冊唯一性無工具（我的掃描結果 0 碰撞）；版本唯一無概念 |
| 50 引用完整 | PARTIAL | 清冊→檔案：exotic／shared／scene 有測試，poses／limb 無；limb→fur_base 16/16 存在但無工具驗；Android `require` 對齊 156 檔中 155（ANCHOR 刻意排除）、Web glob 全收（VERIFIED，靜態）；清冊→Dropbox 來源只在 `intake.mjs verify`（需 `--source`）與 process 時檢查 |
| 55 雙格式報告 | PARTIAL（偏 GAP） | `art:process／verify／preview` 與 `intake.mjs` 只輸出人類可讀文字＋退出碼 0／1／2（`cli.mjs` 檔頭）；機器可讀的是各自 `manifest.json`。沒有統一 JSON＋Markdown 雙格式驗證報告；本包的 `hash-report.json`＋本報告是一次性替代 |

---

## S12 已勾 10 項的適用資產範圍

覆蓋計算（靜態證據，未執行）。正式 PNG 204＝exotic 50＋shared 85＋poses 21＋limb 16＋scene 32；貓零件（需 Anchor）172＝前四者。

自動化驗證覆蓋：exotic（`art:verify`）、shared（`shared-variants-assets.test.ts`＋`intake.mjs verify`）、scene（`scene-assets.test.ts`）＝**167／204**。poses 21、limb 16＝**37 張沒有任何自動化驗證**（清冊有資料，但無驗證器、無測試）。

| 項目 | 適用且已驗證的範圍 | 缺口 | 建議 |
| --- | --- | --- | --- |
| ART-01-30 尺寸格式 Alpha | exotic 50（`verifyAssets`：colorType 6／bitDepth 8、解碼、alpha 品質）、shared 85（IHDR＝1024×1024／8／6，四角 alpha 0）、scene 32（尺寸、colorType、hasAlpha／hasTrns） | poses 21、limb 16 無自動驗證；scene 背景 6 張無 alpha 為設計 | **取消勾選，標 PARTIAL**（167／204） |
| ART-01-31 原圖 SHA256 | 清冊明載來源雜湊：exotic 50（`rawSha256`）、shared 85、scene 32＝167；process 時（`pipeline.mjs:464,489`）才算 | `verifyAssets` **不重驗 `rawSha256`**；poses 21、limb 16 清冊**無來源雜湊欄**；實證：4 筆後腿原圖雜湊與 `art-assets` 實體不符卻無任何警示 | **取消勾選，標 PARTIAL**（明載 167／204；重驗 0／204 自動化；已見 1 組失配） |
| ART-01-32 輸出 SHA256 | 清冊記錄 204／204（我已逐一重算全符）；自動重驗 exotic 50、shared 85、scene 32＝167 | poses 21、limb 16 無自動重驗 | **取消勾選，標 PARTIAL**（記錄 204，自動驗證 167） |
| ART-01-42 檔案存在 | exotic（缺檔＋多餘檔）、shared（目錄只有 85＋manifest）、scene（path 集合等於實檔） | poses、limb 無清冊↔目錄一致檢查 | **取消勾選，標 PARTIAL**（167／204） |
| ART-01-43 真實格式 | exotic（`readPngHeader`、Magic Bytes）、shared（IHDR）、scene（IHDR） | poses、limb 無；Dropbox 副檔名／實際格式不符 35 件無工具擋（process 以 Magic Bytes 判，不受影響） | **取消勾選，標 PARTIAL** |
| ART-01-44 尺寸 | exotic、shared（斷言 1024×1024）、scene（圖示 512、背景 768×1376） | poses、limb 無自動驗 | **取消勾選，標 PARTIAL**（167／204） |
| ART-01-45 Alpha | exotic（`qualityIssues`＋cornerAlpha 等）、shared（四角 alpha 0）、scene（`hasAlpha`／`hasTrns` 斷言） | poses、limb 無；遮罩類 alpha 語意（黑底白毛轉 alpha）無規格化驗證 | **取消勾選，標 PARTIAL** |
| ART-01-46 SHA256（通則） | 同 32 | 同 32；另 riv 有 `rive:verify`／integrity gate 驗 SHA（不在 PNG 範圍） | **取消勾選，標 PARTIAL**（167／204） |
| ART-01-47 Anchor | exotic 50（`verifyAssets` 對照 §1 錨點）、shared 85（測試鎖 `targetAnchor`、`placement`）＝135／172 貓零件 | poses 21、limb 16 清冊**無 `targetAnchor` 欄**（姿勢錨點存於 Rive `scene.rml`）；scene 32 為 N/A | **取消勾選，標 PARTIAL**（135／172） |
| ART-01-48 BBox | exotic（重算比對）、shared（測試 `contentBBox` 等於重算）＝135／172 | limb 清冊有 `contentBBox` 16 筆但無驗證；poses 清冊**無** bbox 欄；scene N/A | **取消勾選，標 PARTIAL**（135／172；另 16 筆記錄未驗證） |

說明：這 10 項在 exotic／shared／scene 三組的既有管線與測試內**確實存在**（EXISTING，靜態證據），建議理由是**對 204／172 張正式資產並非全覆蓋**，依 #258 S12「僅局部符合完整需求則取消勾選」處理。若 Manager 認為 R1 勾選規則（限既有 pipeline 能力）仍適用，可保留勾選但在每項註明適用範圍＝exotic 50＋shared 85＋scene 32。

---

## 未能完成／限制

1. **Dropbox content_hash：UNKNOWN。** 本機同步資料夾沒有該欄；以 SHA-256 取代。
2. **批次 raw→cutout 後製工具與參數：UNKNOWN**（找不到腳本）；原圖與 cutout 只能以名稱關聯，無法證明為同一內容的處理結果。
3. **Prompt 嚴格證據僅 75／204**；catalog 啟發式命中（117 張）只代表「catalog 內該檔名附近有 Prompt 程式碼區塊」，未逐圖讀全文證實對應；道具／狀態圖示 12 張找不到。
4. 未執行 `art:verify`／測試／建置（屬 WP-C）；runtime 引用皆為靜態讀碼（Web glob、Android require、檔名字串），非實機。
5. 未掃描 `tasks\` 其他 100+ 個非美術任務資料夾內的影像（截圖、測試輸出），已說明排除理由；`tasks\` 內 Prompt／QA 報告文字未逐份通讀，只讀了 po-decisions 與 delivery 檔頭以取得核准證據。
6. 未取得 GitHub 其他 Issue 留言的 Prompt（例如 #231、#211、#165 留言），catalog 啟發式命中可能涵蓋；#250 留言 7735302315 與 7758433577 已用。
7. S05 的「Android 啟動圖示是否為 React Native 範本預設」未證實，僅有 spike 與 vertical-slice 10 對位元組相同這一項事實。
