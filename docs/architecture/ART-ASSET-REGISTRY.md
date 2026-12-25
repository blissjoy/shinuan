# ART-ASSET-REGISTRY：統一美術資產登錄檔與 JSON Schema 設計（DEV-1）

- **狀態：** 定版（GitHub #270 DEV-1；母單 #258、#257）。本文件隨 schema、fixtures 與驗證入口一併交付。
- **固定基準：** `89afca04480d44e692fc65b365bea267e19e5703`。
- **正式規格：** Master PRD v2.1.33。本設計不涉及 PRD 核心數值、公式、基因、Health、經濟，也不涉及 Game Core（`packages/game-core`）。
- **決策依據：** 本文的「D2」「D3」「D4」「D5」「D6」「D10」「D11」指 SHINUAN-ART-DEV1 的 PO 裁定（D10、D11 為 Antigravity 封存 zip 與其後的 DEV-3 說明勘誤）；「ART-01 D15」「ART-01 D20」等指 SHINUAN-ART-01 的裁定。登錄檔內的依據一律用 `{ "type": "po-decision", "task": "...", "decision": "..." }` 寫出任務代號，避免兩者混淆。
- **配套檔案：** `docs/architecture/asset-registry.schema.json`（單一 schema）、`tests/fixtures/asset-registry/`（valid 12、invalid 48、dev2-only 10，共 70 份）、`tests/unit/asset-registry-schema.test.ts`（驗證入口）。

---

## 1. 設計摘要

1. 新增一層**治理登錄檔（registry）**，和 runtime 清冊分開存放。runtime 清冊的格式、位置、內容都不動，兩邊只靠 asset ID 與 `runtimeRef` 關聯。
2. 登錄檔是 **1 份 index＋11 份 collection（#316 新增 `side_walk`、#292 新增 `side_rig`）＋1 份 evidence-index**，全部放在 `assets/registry/`（D2 Q2）。index 存 schema 版本、集合清單與覆蓋範圍、`source.rawPath` 的核准前綴設定、D12 排除範圍，以及 evidence-index 的位置。
3. asset ID 用 `<collection>:<key>`（D2 Q3）。既有 id／檔名主幹原樣沿用；asset ID 發出後不改、不重用。
4. 缺證一律填 `{ "state": "unknown" | "na", "reason": "…" }`（D2 Q8）。禁止空字串、null、空陣列。
5. `productionEligible` **不存在登錄檔裡**（D2 Q7），schema 只要看到這個欄位就拒絕；由 DEV-2 依第 7 節推導並寫進報告。
6. `source.rawPath` 只准反斜線（D2 Q15）；字面禁止項全部由 schema 擋下；核准前綴比對、大小寫警告（D2 Q9）、realpath、junction、跨機器替換由 DEV-2 檢查（第 8 節）。嚴格路徑規則只套用新登記冊（D2 Q6）。
7. `source.rawPath` 指「最早能驗證的來源檔」，以 `rawStage` 標明階段（D2 Q5）；有沒有「驗證到」由 `processing[].linkage` 說明。
8. 核准紀錄一律帶 `boundSha256`＋`assetVersion`，核准是否有效由 DEV-2 推導。
9. **證據副本：** Prompt 紀錄、裁定紀錄、QA／審查報告、Antigravity 生圖紀錄等文字類證據，原樣複製到 `assets/registry/evidence/`，先做機密掃描，再登記到 evidence-index（第 4.4 節）。證據副本與登錄資料回填屬 DEV-3，不在 DEV-1。

---

## 2. 方案取捨

### 2.1 已由 PO 裁定的方案

| 議題 | 採用 | 依據 |
| --- | --- | --- |
| 登錄檔位置與切分 | L-A：`assets/registry/` 下 index＋每集合一檔 | D2 Q2 |
| asset ID | I-B：`<collection>:<key>` | D2 Q3 |
| unknown／N/A | U3：原生值或 `{state, reason}` | D2 Q8 |
| `productionEligible` | P1：不存，推導，加嚴 | D2 Q7 |
| 驗證工具 | T1：devDependency `ajv`，Draft 2020-12 入口 | D2 Q10 |

### 2.2 證據副本放哪裡（D2 Q4）

| 方案 | 內容 | 優點 | 缺點 |
| --- | --- | --- | --- |
| **E-A（採用）** | `assets/registry/evidence/`，依來源分子目錄 | 在 D2 Q2 已核准的目錄內，不再新增頂層目錄；跟登錄檔一起審查 | `assets/` 下多了文件類檔案；Android 資產準備腳本是否會掃到 `assets/registry/` UNVERIFIED |
| E-B | `docs/art-evidence/` | 文件放 `docs/` 較直覺；不會被資產工具掃到 | 新增頂層文件目錄需另外核准；登錄檔和證據分兩處 |

### 2.3 證據副本怎麼參照

| 方案 | 內容 | 評估 |
| --- | --- | --- |
| **R-A（採用）** | 新增 evidence-index 文件，每份副本一筆（ID、repo 路徑、SHA256、原始位置、掃描結果）；條目用 `{type:"evidence", id}` 參照 | 副本雜湊集中登記，DEV-2 可逐檔重算；條目不必重複寫雜湊 |
| R-B | 條目直接用 `repo-file` 指向副本並加 `sha256` | 少一份文件；但同一副本被多條目引用時雜湊重複，且記不了原始位置與掃描結果 |

採用 R-A 後，schema 禁止 `repo-file` 指向 `assets/registry/evidence/`，避免繞過雜湊登記。

### 2.4 Antigravity 圖怎麼接到既有來源鏈

| 方案 | 內容 | 評估 |
| --- | --- | --- |
| **K-A（採用）** | 依紀錄改 `service`；另以 `processing[].linkage` 記「Antigravity 輸出 → 原圖」的對應強度。只有位元組相同（`byte-identical`）或逐張全圖像素比對差 0（`pixel-identical`）才把 `rawPath` 前移到 Antigravity 輸出、Prompt 等級升成 `verbatim`；`pixel-identical-sampled`、`name-only` 或尚未比對時維持原 rawPath，Prompt 記 `name-matched-record`（D4 R2-Q6） | 符合「依紀錄逐張記」，不把推定寫成事實 |
| K-B | 只改 `service`，其他不動 | 改動少；但 JPG 轉 PNG 後雜湊多不相等，沒有地方記比對方法與結果 |

---

## 3. 登錄檔位置、切分與關聯

### 3.1 檔案配置

```
assets/registry/index.json                        kind=index
assets/registry/exotic_flat_face.registry.json    對應 assets/cats/exotic_flat_face/manifest.json（50）
assets/registry/shared_variants.registry.json     對應 assets/cats/shared_variants/manifest.json（85）
assets/registry/poses.registry.json               對應 assets/cats/poses/manifest.json（57；含 #316 側面走路轉身／蹲姿 8 張）
assets/registry/limb_masks.registry.json          對應 assets/cats/limb_masks/manifest.json（16）
assets/registry/side_walk.registry.json           對應 assets/cats/side_walk/manifest.json（68；#316 第 10 集合）
assets/registry/side_rig.registry.json            對應 assets/cats/side_rig/manifest.json（325；#292 第 11 集合）
assets/registry/scene.registry.json               對應 assets/scene/manifest.json（32）
assets/registry/art_references.registry.json      對應 docs/art-references/*.png（6；2 張 JPG 不收，D4 R2-Q1）
assets/registry/rive.registry.json                對應 assets/rive/shinuan_cat_core.manifest.json＋全部 .riv（6）
assets/registry/fonts.registry.json               對應全部 .ttf（2）
assets/registry/evidence/index.json               kind=evidence-index
assets/registry/evidence/<來源>/...               證據原樣副本
docs/architecture/asset-registry.schema.json      單一 schema；以 kind 區分三種文件
```

**數量（D3）：** 六份 PNG 集合合計 272（原五份 204 張，加上 ART-02 的 pattern_masks 68 張）；原 S13／#258 的 204 張正式圖分母仍是原始五集合範圍，不因新增遮罩而改寫。原 DEV-3 第一版登記冊基準為 204＋參考圖 6（只收 PNG）＋.riv 6＋字型 2＝218；整合 ART-02 後當時總數為 272＋6＋6＋2＝286。`docs/art-references/` 內的 JPG 2 張（`mom_exotic_cream`、`ANCHOR_01_master_grayscale_cat`）不登錄、不列入 `coverageGlobs`，也不屬 `index.exclusions`；若被其他條目引用，以 `content-hash` 參照記錄（第 12.2 節）。DEV-2 報告要把兩個數字分開列。啟動圖示 20 張依 D12 寫在 `index.exclusions`。

**側面走路 stage1（#316，Part of #292／Refs #313；以下為入庫當時的數量，現行總數見下一段）：** 新增第 10 集合 `side_walk`（23 張，`assetId` 前綴 `side_walk:`），並於 `poses` 補登 8 張（49→57）；七份 PNG 集合合計 331、含參考圖 6＋.riv 6＋字型 2 之當時總數為 331＋14＝345。`collectionName`／`assetId` 前綴與 `collections` `maxItems` 已於 schema 擴充，`pipeline-config.json` 的 `formalPngCollections` 納入 `side_walk`，`verify-all` 一併驗證。此 31 張為 AI 生成暫定授權（比照 ART-01 D9），狀態 `processed`。

**側面零件（#292 階段 A）：** `side_walk` 增補無耳標準圓頭 2 張（#371，66→68）；新增第 11 集合 `side_rig`（325 張，`assetId` 前綴 `side_rig:`），由 `scripts/art-pipeline/build-side-rig.mjs` 以登錄在案的母片換算產出，可逐位元組重現（`--verify`）。`side_walk` 是母片，`side_rig` 是執行期使用的成品。`side_rig` 清冊另記兩種例外：`emptyMasks` 為該零件上本來就沒有花色的遮罩，不產檔；`aliases` 為內容與另一檔完全相同的檔名，只保留一份。登錄冊由 `register-side-rig.mjs` 產生，現行總數為正式 PNG 735＋14＝749。

### 3.2 關聯規則（runtime 清冊不改格式）

| 集合 | runtime 鍵欄位 | `runtimeRef.keyField` | `runtimeRef.key` 例 |
| --- | --- | --- | --- |
| exotic_flat_face | `assets[].id` | `id` | `head__flat_face__fur_base` |
| shared_variants | `assets[].id` | `id` | `arm_L__short_legs__fur_base` |
| poses | `files[].file` | `file` | `body_torso__pose_sleep_curl__fur_base.png` |
| limb_masks | `files[].file` | `file` | `arm_L__short_legs__mask_calico_patch_a.png` |
| scene | `assets[].path` | `path` | `assets/scene/backgrounds/room_bg__cozy_night.png` |
| rive | 頂層 `file`／`versionedFile` | `file`／`versionedFile` | `shinuan_cat_core.riv`、`shinuan_cat_core.db0411993684.riv` |
| art_references | 沒有 JSON 清冊 | `runtimeRef` 填 `na` 標記 | — |
| fonts | 沒有 JSON 清冊 | `runtimeRef` 填 `na` 標記 | — |

- **覆蓋範圍：** index 每個集合都有 `coverageGlobs`。DEV-2 以 glob 列出實檔，要求每個實檔剛好對到 1 筆登錄，每筆登錄的 `output.file` 都在 glob 範圍內。有 runtime 清冊的集合另外做清冊雙向檢查。
- **R6 範圍：** 有 runtime 清冊的 9 個集合（8 份 PNG＋rive），`classification=formal` 的條目 `runtimeRef` 不得為標記；art_references 與 fonts 沒有清冊，不受此限。
- **Rive probe：** `databind_probe*.riv` 不在 Rive 清冊範圍，登錄為 `classification=test`，`runtimeRef` 填 `na`。
- 位元組數、寬高、Anchor 只保留在 runtime 清冊，登錄檔不重複存。

### 3.3 正規序列化（給 DEV-3）

UTF-8 無 BOM、LF、2 空白縮排、檔尾 1 個換行。`assets` 依 `assetId`、evidence-index 的 `files` 依 `id`，以 code point 遞增排序；物件鍵依 schema `properties` 宣告順序；不輸出值為預設的可選欄位。同樣輸入必須產生位元組相同的輸出。**證據副本不適用本節**（原樣副本，不重新序列化）。

### 3.4 證據副本（D2 Q4、D3(2)）

1. **範圍：** 只複製登記冊實際引用到的證據：Prompt 紀錄、被引用任務的 `po-decisions.md` 快照、被引用的 QA／審查報告、驗證報告與腳本、被引用的 Antigravity 對話紀錄 `transcript_full.jsonl`（只複製登記冊有引用的對話，D4 R2-Q3）。
2. **不複製圖檔：** 原圖仍依 D5 放在核准前綴下的外部原圖區，以 `rawPath` 指過去；證據副本只收文字類檔案。
3. **原樣：** 位元組不改、不去識別化（D3(2)，PO 已知含本機路徑與內部流程）。檔名或目錄層級可以重整，原始位置記在 `sourcePath`。
4. **來源位置：** `sourcePath` 是相對於來源根目錄的路徑，依 `sourceKind` 分根：`dropbox` 為核准前綴；`antigravity-brain-backup` 為封存 brain 根目錄（zip 內頂層 antigravity-brain-20261217 之下）（`.sha256.txt` 所列路徑，`/` 換成 `\`，例：`f1e283c9-5c4c-40fb-b2ee-00f92eb7da28\.system_generated\logs\transcript_full.jsonl`）。只用反斜線，可含以句點開頭的段落，不得有 `..`。Antigravity 封存位於核准前綴外（DEV1 D10）；取證一律從 zip 取出並以封存的 `.sha256.txt` 逐檔核對雜湊，不從使用者目錄直接複製；schema 只接受相對路徑，使用者目錄（`C:\Users\…`）無法表示，自然被擋住。
5. **機密掃描（入庫前，必做）：** 依 AGENTS.md §4.2 第 8 點，掃描金鑰、權杖、憑證樣式（至少：`ghp_`／`gho_`／`ghs_`／`github_pat_`、`xoxb-`／`xoxp-`、`AKIA…`、`-----BEGIN`、`ya29.`、`AIza…`、`refresh_token`、`client_secret`、`access_token`、`.env` 形式的 `*_KEY=`）。有任何發現的檔**不得入庫**，也不得改成遮罩版入庫（會違反「原樣」），要另報 PO。schema 只允許 `secretScan.result = "no-findings"`。
6. **內嵌圖檔：** 掃描時若發現對話紀錄內嵌圖片資料（例如 base64 影像），入庫等於把原圖放進 repo，與 D5 衝突，要停下報 PO。
7. **不可覆寫：** 副本一經入庫不得改寫。原檔之後有增修，另存新快照（檔名帶日期，例如 `po-decisions.20261217.md`），新增一筆 evidence-index。
8. **po-decision 依據的解析：** 登記冊用到的每個 `po-decision{task}`，evidence-index 都要有至少一份 `role=po-decisions` 且 `task` 相同的快照（DEV-2 檢查）。
9. **換行轉換風險：** 原樣副本的雜湊會因 Git 換行轉換改變。建議新增根目錄 `.gitattributes`（`assets/registry/evidence/** -text`，D4 R2-Q7 已核准），隨 DEV-3 證據副本入庫時一併實作，不在 DEV-1。

---

## 4. asset ID 與版本規則

### 4.1 asset ID

- 格式：`^(exotic_flat_face|shared_variants|poses|limb_masks|scene|art_references|rive|fonts):[A-Za-z0-9][A-Za-z0-9_]{0,127}$`。
- key 的來源：
  - exotic／shared：runtime `id`；poses／limb_masks：`file` 去掉 `.png`；scene：`path` 的檔名主幹。
  - art_references：檔名主幹原樣（只收 PNG 6 張，例如 `4A`、`preview_01_cream`；與 exotic 的同名 PNG 因集合前綴不同而不碰撞；JPG 不發 asset ID）。
  - rive、fonts：檔名主幹，把 `[A-Za-z0-9_]` 以外的字元換成 `_`（例如 `shinuan_cat_core.db0411993684` 變成 `shinuan_cat_core_db0411993684`、`jf-openhuninn-2.1` 變成 `jf_openhuninn_2_1`）。
  - 不在正本位置的位元組副本，key 前面加位置前綴＋`__`（例如 `rive:android_rive_spike__databind_probe`），並以 `dependsOn` 的 `byte-identical-copy` 指向正本。
- 唯一性、穩定性、集合一致規則：asset ID 一經發出不得改、不得重用；(assetId, version) 唯一由 DEV-2 檢查，前綴須等於文件 `collection` 由 schema 檢查。字元替換後若碰撞，由 DEV-2 判 FAIL，DEV-3 改以位置前綴區分。

### 4.2 版本

`version` 從 1 起算，`output.sha256` 一變就加 1 並寫 `history`；登錄前歷史不回推（D2 Q11「照實際標，不補寫歷史」）；`registrySchemaVersion` 目前 `const 1`。

---

## 5. 欄位定義

> 列舉值以 `docs/architecture/asset-registry.schema.json` 為準；本文與 schema 不一致時，以 schema 為準。

### 5.1 共通規則

- 不得空字串、`null`、空陣列，不得省略必填欄位。
- 缺證填 `{state:"unknown", reason}`、不適用填 `{state:"na", reason}`，`reason` 必填。
- 所有自由文字（safeText）不得含絕對路徑、UNC、`/home/`、`/Users/`、控制字元、權杖樣式（含 `ya29.` 與 `AIza…`）。
- 所有物件 `additionalProperties: false`。

### 5.2 條目欄位表

| 欄位 | 型別 | 必填 | 說明／對應 |
| --- | --- | --- | --- |
| `assetId` | string（第 4.1 節） | 是 | 8 個集合前綴 |
| `version` | 正整數 | 是 | 第 4.2 節 |
| `status` | `raw`／`processed`／`qa`／`approved`／`production`／`reserved`／`legacy` | 是 | 初始值照實際標（D2 Q11） |
| `classification` | `formal`／`reference`／`preview`／`test`／`historical` | 是 | 參考圖記 `reference`；Rive probe 與 spike 副本記 `test` |
| `runtimeRef` | `{manifest, keyField, key}` 或標記 | 是 | `keyField` ∈ `id`、`file`、`path`、`versionedFile`；R6 範圍見第 3.2 節 |
| `output.file`、`output.sha256` | repo 相對路徑；小寫 hex64 | 是 | |
| `source.origin` | `ai-generated`／`outsourced`／`human-made`／`third-party` 或標記 | 是 | `third-party` 用於字型 |
| `source.rawPath` | absRawPath 或標記 | 是 | 最早能驗證的來源檔（D2 Q5）；只准反斜線（D2 Q15） |
| `source.rawSha256` | hex64 或標記 | 是 | 有 rawPath 字串就必須有雜湊字串 |
| `source.rawStage` | `generated-raw`／`cutout`／`delivered` 或標記 | 是 | D2 Q5、Q14 |
| `source.prompt` | `{fidelity, ref}` 或標記 | 是 | `fidelity` ∈ `verbatim`、`name-matched-record`（原文紀錄存在，但只靠圖名對應）、`catalog-heuristic` |
| `source.generator` | `{service, serviceDetail?, model, parameters, basis[]}` 或標記 | 是 | `service`：`gemini-web`／`antigravity-generate-image`／`other`；G1～G3 見第 5.6 節 |
| `source.references` | evidenceRef[≥1] 或標記 | 是 | 參考輸入若是已登錄資產，改用 `dependsOn` 的 `generation-reference` 並綁雜湊；若是未登錄的檔（例如 JPG 參考圖），用 `content-hash{sha256, label}` 記在這裡 |
| `source.retouch` | 做過＋紀錄／沒做過＋依據 或標記 | 是 | |
| `processing` | step[≥1] 或標記；step=`{stage, tool, parameters, linkage}` | 是 | `stage` ∈ `raw-to-cutout`、`format-convert`、`cutout-to-output`、`raw-to-output`、`import-copy`、`build`；`linkage.method` ∈ `byte-identical`、`pixel-identical`、`pixel-identical-sampled`、`reproducible-rerun`、`name-only` |
| `processing[].linkage` | `{method, basis[≥1], note?}` 或標記 | 是 | method＝`byte-identical`／`pixel-identical`／`pixel-identical-sampled`／`reproducible-rerun`／`name-only` |
| `dependsOn` | `{assetId, relation, boundSha256}`[≥1] 或標記 | 是 | `relation` ∈ `reference-fur-base`、`base-layer`、`paired-layer`、`alignment-reference`、`generation-reference`、`byte-identical-copy` |
| `license.status` | `provisional`／`verified`／`unknown` | 是 | ART-01 D15 |
| `license.evidence` | licenseEvidence[≥1] 或標記 | 是 | `kind` ∈ `terms-version`、`account-plan`、`generation-date`、`prompt-record`、`contract`、`license-text`、`po-statement`、`other`；事後聲明須含 `statedBy`（第 5.6 節） |
| `productionEligible` | **禁止出現** | — | schema 定義為 `false`，出現即拒絕 |
| `approvals.qa`、`approvals.po` | 紀錄陣列或標記 | 是 | |
| `reserved`、`legacy`、`history`、`notes` | — | 依狀態 | 見第 5.6 節跨欄位規則 |

處理步驟可以包含 rawPath 之前的步驟（例如 Antigravity 輸出 JPG 轉為 PNG 的 `format-convert`），用來記錄「還沒驗證到」的候選來源。

### 5.3 參照型別

- **basisRef：** `pr`、`commit`、`issue-comment`、`po-decision`。
- **evidenceRef：** basisRef 4 種，加 `repo-file{path, anchor?, commit?}`（不得指向 `assets/registry/evidence/`）、`content-hash{sha256, label}`、`url{https}`、`evidence{id, anchor?}`。不提供外部手冊路徑型參照（D2 Q4）。

### 5.4 index 文件

`{kind:"index", registrySchemaVersion:1, rawPathPolicy{approvedPrefix, rootEnvVar, comparison}, collections[≤11]{collection, registryFile, runtimeManifest（或標記）, coverageGlobs[≥1]}, evidenceIndexFile, exclusions}`

### 5.5 evidence-index 文件

`{kind:"evidence-index", registrySchemaVersion:1, sourceRoot:"rawPathPolicy.approvedPrefix", files[≥1], notes?}`；`sourceRoot` 是 `sourceKind=dropbox` 條目的根；`sourceKind=antigravity-brain-backup` 條目以封存 brain 根目錄（zip 內頂層 antigravity-brain-20261217 之下）為根（DEV1 D10）。每筆 `files[]`：

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | `^[a-z0-9][a-z0-9_.\-]{2,159}$` | 唯一（DEV-2）。建議 `antigravity.<對話ID>.transcript`、`po-decisions.<task 小寫>.<日期>` |
| `file` | repo 相對路徑，必須在 `assets/registry/evidence/` 下 | |
| `sha256` | hex64 | repo 副本的雜湊 |
| `role` | `prompt-record`／`generation-transcript`／`po-decisions`／`qa-report`／`review-report`／`verification-report`／`verification-script`／`license-text`／`po-statement`／`other` | `po-decisions` 必填 `task` |
| `task` | `SHINUAN-…` | 選填 |
| `sourceKind` | 外部原圖區檔案／Antigravity 封存 zip（DEV1 D10） | ∈ `dropbox`、`antigravity-brain-backup` |
| `sourcePath` | 依 sourceKind：相對核准前綴，或相對封存 brain 根目錄（zip 內頂層 antigravity-brain-20261217 之下）（反斜線） | 不得含 `..` |
| `copyMode` | `const "verbatim"` | D3(2) |
| `copiedAt` | 日期 | |
| `secretScan` | `{result:"no-findings", method, date}` | |
| `notes` | safeText | 選填 |

### 5.6 跨欄位規則

| 編號 | 規則 |
| --- | --- |
| R1 | `status ∈ {approved, production}` 則須有 `decision=approved` 且帶 hex `boundSha256` 的 PO 紀錄 |
| R2 | `status=legacy` 若且唯若有 `legacy` 區塊 |
| R3 | `status=reserved` 若且唯若有 `reserved` 區塊 |
| R4 | `version=1` 則 `history` 為標記；否則為陣列 |
| R5 | `license.status=verified` 則 evidence 為陣列、origin 已知；AI 素材 4 類（條款版本、帳號方案、生成日期、Prompt 紀錄）各至少 1 筆，**可為當時紀錄、存檔副本或已標示的 PO 事後聲明**（ART-01 D20）；`third-party` 要有 `license-text` 或 `contract`（當時紀錄或存檔副本）；外包或人工要有 `contract` |
| R6 | 有 runtime 清冊的 9 個集合中，`classification=formal` 則 `runtimeRef` 不是標記 |
| R7 | `status=production` 則 `classification=formal` |
| L1 | `capturedFrom=after-the-fact-statement` 則必填 `statedBy:"PO"`，且 `ref.type ∈ {po-decision, issue-comment, evidence}`；其他 `capturedFrom` 不得有 `statedBy` |
| G1 | `service=antigravity-generate-image` 則 `model` 為已知字串，且 `basis` 至少 1 筆 `evidence` |
| G2 | `service=gemini-web` 則 `basis` 含 `po-decision{SHINUAN-ART-01, D9}` |
| G3 | `service=other` 則必填 `serviceDetail` |
| source | `rawPath` 為字串則 `rawSha256` 也必須為字串 |
| 文件 | 條目前綴須等於文件 `collection`；7 個有清冊的集合 `runtimeManifest` 必須是字串 |
| 證據 | `role=po-decisions` 則必填 `task` |

`recordedAt` 統一定義為「這份證據內容實際產生的日期」：當時紀錄與存檔副本寫原紀錄日期，事後聲明寫聲明日期，**不得回填成生成當時的日期**（ART-01 D15「不得補寫或捏造」仍有效）。schema 無法檢查日期是否為真，由 DEV-3 驗收與 Code Review 把關。

---

## 6. `productionEligible` 推導規則（D2 Q7、ART-01 D15、D20）

### 6.1 推導式

```
productionEligible(asset) =
     license.status == "verified"
  && R5 證據完整（AI：條款版本＋帳號方案＋生成日期＋Prompt 紀錄，
                 可含已標示的 PO 事後聲明；第三方：license-text 或合約；
                 外包或人工：合約）
  && classification == "formal"
  && status ∈ {"approved", "production"}
  && 存在 approvals.po：decision=="approved"
        且 boundSha256 == output.sha256 且 assetVersion == version
```

- 第 1、2 行來自 #270 與 ART-01 D15（D20 起不再排除事後聲明）；第 3～5 行是 D2 Q7 核准的加嚴條件。
- **透明化：** DEV-2 的 `derived[]` 每筆另外輸出 `licenseBasis`：`records-only`（4 類都是當時紀錄或存檔副本）或 `includes-after-the-fact-statement`（至少 1 類靠 PO 事後聲明），並在 `summary` 統計各有幾筆，使事後聲明不會偽裝成當時紀錄。
- 目前狀態：Gemini 網頁版素材仍依 ART-01 D15 一律 `provisional`。Antigravity 素材有生圖紀錄副本可支撐「Prompt 紀錄」「生成日期」兩類，但「條款版本」「帳號方案」沒有紀錄，所以也是 `provisional`。要轉成 `verified`，需要 PO 提出具名事後聲明（D4 R2-Q8），或改用外包素材。
- ART-01 D9 的 PO 來源聲明（`kind=po-statement`）不屬於 4 類之一，只證明來源。

### 6.2 「不能手填 true」如何保證

1. schema 把 `productionEligible` 定義成 `false`（布林 schema），出現就拒絕。
2. `license.status=verified` 受 R5 與 L1 限制。
3. DEV-4 發布閘門只讀 DEV-2 推導結果。

---

## 7. `source.rawPath` 的格式限制分工（#270 §3.1）

### 7.1 schema 擋下的（`$defs/absRawPath`）

使用者目錄、POSIX 路徑、UNC 與裝置路徑、磁碟機相對、資料流、保留裝置名、8.3 短檔名、段落以句點或空白結尾、NUL、只准反斜線（D2 Q15），以及其他欄位不得寫絕對路徑。evidence-index 的 `sourcePath` 是相對路徑（相對核准前綴或封存 brain 根目錄（zip 內頂層 antigravity-brain-20261217 之下）），不是絕對路徑，因此「只有 rawPath 能寫絕對路徑」仍然成立。

### 7.2 DEV-2 程式檢查的

- 核准前綴比對包含結尾分隔符；**大小寫不同時判定等同、通過但出 WARN**（D2 Q9）。
- 不合格路徑一律 FAIL **只套用新登記冊**（D2 Q6）。5 份既有 runtime 清冊的 117 筆 `source.path` 不套用嚴格規則，只做字面安全檢查（不得是絕對路徑、不得有 `..`）。
- **證據副本的內容不做路徑檢查**：副本原樣含本機路徑（D3(2) 已接受），DEV-2 只檢查 evidence-index 這份文件本身。
- Antigravity 封存位於核准前綴外且為 zip 內檔，`rawPath` 不得指向封存（DEV1 D10）；Antigravity 輸出只以 `processing[].linkage` 與證據副本記錄，不作為 rawPath 重驗對象。

---

## 8. schema 與 DEV-2 程式的驗證分工總表

| 類別 | schema | DEV-2 |
| --- | --- | --- |
| 型別、必填、列舉、禁止空值 | 是 | — |
| `productionEligible` 不得出現 | 是 | 推導、`licenseBasis`、寫報告 |
| rawPath 字面限制 | 是 | 前綴、大小寫 WARN、圍堵、UNAVAILABLE |
| R1～R7、L1、G1～G3 | 是 | 狀態轉換合法性（DEV-4 規則） |
| assetId 前綴＝collection | 是 | — |
| assetId、(assetId, version) 唯一 | — | 是 |
| runtime 清冊雙向一致 | — | 是（7 個有清冊的集合） |
| coverageGlobs 覆蓋（實檔與登錄雙向） | — | 是 |
| `output.sha256`＝清冊＝實檔 | — | 是 |
| rawSha256 重驗 | — | 是，或 UNAVAILABLE |
| 核准有效性 | — | 是 |
| `dependsOn` 目標存在、雜湊相符、循環 | — | 是 |
| `byte-identical-copy`：boundSha256＝本條 output＝目標 output | — | 是 |
| evidence id 存在且唯一、副本實檔雜湊＝`sha256` | — | 是 |
| `po-decision` 依據都有同 task 的 po-decisions 快照 | — | 是 |
| `rawPath` 不得位於 Antigravity 封存或已刪除的舊 Dropbox 備份路徑（路徑含 `antigravity-brain-`），否則 FAIL（DEV1 D10）；`pixel-identical-sampled`、`name-only` 且 rawPath 未前移者只出 WARN | — | 是 |
| 證據副本權杖樣式重掃（第二道防線） | — | 是（建議；結果只報檔名與樣式名稱，不回顯內容） |
| `history` 筆數、版本遞增 | 型別 | 是 |
| 正規序列化 | — | 是（`--check-format`） |

fixtures 的 `dev2-only/` 共 10 份：schema 應通過，由 DEV-2 另行判定（包含前綴假冒、大小寫變體、重複 assetId、核准綁定雜湊不符、自我依賴循環、output 雜湊與清冊不符、evidence id 找不到、po-decision 依據無快照、位元組副本綁定雜湊不符、rawPath 未經全圖比對即前移）。

---

## 9. 對 #270「承接 #258 項目」主責 13 項的逐項說明

勾選時機依 D2 Q12「分兩次勾」：06、13、14、19、20 在 DEV-1 合併並附驗證輸出時勾；其餘 8 項等 DEV-3 回填後勾。

| 項目 | 本設計怎麼滿足 | 勾選時機 |
| --- | --- | --- |
| ART-01-06 Manifest 欄位與驗證 | 8 個集合共用同一個 `assetEntry` 形狀＋單一 schema；runtime 清冊不動 | DEV-1 合併 |
| ART-01-11 穩定 ID | 第 4.1 節涵蓋新集合與位置副本的 key 規則 | DEV-3 後 |
| ART-01-12 檔名映射 | `runtimeRef` 含 `versionedFile`；`rawPath`＋`output.file` 成對；Antigravity 輸出名到原圖名再到正式名由 `processing[].linkage` 串起 | DEV-3 後 |
| ART-01-13 資產與 schema 版本 | `version`＋`history`＋`registrySchemaVersion` | DEV-1 合併 |
| ART-01-14 分類適用欄位 | `classification` 五值；參考圖、Rive probe 實際用到 `reference`／`test` | DEV-1 合併 |
| ART-01-16 後製紀錄 | `processing[]`，含 `format-convert`、`build` 與 `linkage` | DEV-3 後 |
| ART-01-18 雜湊依賴 | `rawSha256`＋`dependsOn[].boundSha256`＋`output.sha256`；`linkage` 記像素比對 | DEV-3 後 |
| ART-01-19 Unknown/Legacy/N/A | 標記＋`legacy` 區塊＋`index.exclusions`；無清冊集合的 `runtimeManifest` 也用 `na` 標記 | DEV-1 合併 |
| ART-01-20 機器可驗證 schema | schema＋70 份正反例；驗證器 ajv（D2 Q10） | DEV-1 合併（前提：ajv 實跑全部樣例） |
| ART-01-34 工具版本參數 | Antigravity 圖填實際模型與比例、規劃模型；Rive 記 `rive-cli 1.12.0` | DEV-3 後 |
| ART-01-35 人工修圖 | `source.retouch` | DEV-3 後 |
| ART-01-36 QA 核准紀錄 | `approvals.qa[]`；QA 報告原樣複製成證據副本 | DEV-3 後 |
| ART-01-72 自動及人工 QA | `result` 四值＋`method` 五值；INTAKE-01 D15 例外記 `EXCEPTION` | DEV-3 後 |

## 10. 協同 12 項：本設計提供給主責單的內容

| 項目（主責） | DEV-1 提供的內容 |
| --- | --- |
| ART-01-04（#272） | 原圖到輸出映射；Antigravity 輸出可作為 `generated-raw`（須 linkage 夠強） |
| ART-01-09（#272） | `status`、`approvals.po`；D13 用 PR #253＋D13 表示 |
| ART-01-15（#272） | `source.prompt` 三級（verbatim／name-matched-record／catalog-heuristic）＋`generator.service` 列舉 |
| ART-01-17（#273） | `license`＋R5＋L1＋第 6 節推導式＋`licenseBasis` |
| ART-01-23（#273） | `version`、`history`、`legacy.replacedBy` |
| ART-01-28（#273） | 標記＋`license.status=unknown`＋推導必為 false；Rive `watermarked=true` 之類的已知疑點可寫進 reason |
| ART-01-33（#271） | `dependsOn[]`，含 `generation-reference`、`byte-identical-copy` |
| ART-01-37（#272） | 追溯分級：L1＝`output.sha256` 一致；L2＝`rawSha256` 已知；L3＝`rawStage=generated-raw`，且之後每一步 linkage 為 `byte-identical`、`pixel-identical` 或 `reproducible-rerun`（`pixel-identical-sampled` 不算）；L4＝`prompt.fidelity=verbatim`；L5＝`generator.model` 與 `parameters` 已知；L6＝`license.status=verified`（另列 `licenseBasis`）；L7＝有效 PO 核准。分母依 D3：S13／#258 維持 204，登記冊另計 |
| ART-01-40（#271） | `rawPath` 規則＋`index.rawPathPolicy` |
| ART-01-41（#271） | 登錄層 schema；runtime 清冊本身的描述用 schema 屬 DEV-2 範圍 |
| ART-01-53（#273） | `status=production`＋R1／R7＋第 6 節 |
| ART-01-73（#273） | 每筆核准帶 `boundSha256`＋`assetVersion` |

---

## 11. 對 DEV-2、DEV-3、DEV-4 的介面與限制

### 11.1 DEV-2（#271）驗證 CLI

- **輸入：** `assets/registry/index.json`、10 份 collection、`assets/registry/evidence/index.json`、證據副本、`docs/architecture/asset-registry.schema.json`、7 份有清冊集合的 runtime 清冊、coverageGlobs 列出的實檔；環境變數 `rootEnvVar`。
- **驗證器：** ajv，使用 Draft 2020-12 入口，`strict: true`、`allErrors: true`（本任務 schema 已通過 strict 編譯）。schema 錯誤訊息會回顯原值，DEV-2 必須自己產生遮罩後的報告。
- **檢查順序：** (1) JSON 解析，(2) schema，(3) 路徑檢查（任何讀檔之前），(4) 跨檔、跨條目、證據副本雜湊，(5) 第 6 節推導。
- **報告：** JSON＋Markdown。JSON 建議 `{reportSchemaVersion, baseSha, summary{registryTotal, formalPngDenominator:204, byCollection{}, pass, fail, warn, unavailable, productionEligibleTrue, licenseBasisAfterTheFact}, findings[{code, severity, assetId|evidenceId, field}], derived[{assetId, productionEligible, licenseBasis, reasons[]}]}`。findings 不放路徑全文、不放證據內容。
- **結束碼：** 0 通過、1 驗證失敗、2 參數錯誤；WARN 不影響結束碼；UNAVAILABLE 依 S14 N-08。
- **限制：** 不得寫入登錄檔或證據副本。

### 11.2 DEV-3（#272）遷移、回填與證據複製

- 輸出必須通過 schema 並符合第 3.3 節；不得產生 `productionEligible`、沒有依據的 `verified` 或 `boundSha256`、捏造的日期或模型。
- **生成服務（D3(3)）逐張判定：**
  1. 以生圖呼叫紀錄（或對封存 zip 解壓的本機暫存副本重跑比對腳本，逐檔核對 `.sha256.txt`）找出圖名對應的 `generate_image` 呼叫。圖名對應規則（`__` 與 `_`、`_v2` 後綴、pair 件拆左右等）要寫成程式並列在交付摘要。
  2. 有呼叫則 `service=antigravity-generate-image`、`model` 取紀錄字樣（`gemini-3.1-flash-image`）、`parameters.values` 至少記 `aspectRatio`、`plannerModel`、`calledAtLocal`；`basis` 放生圖紀錄副本、調查報告副本、`po-decision{SHINUAN-ART-DEV1, D3}`。
  3. 沒有呼叫則 `service=gemini-web`，`basis` 放 `D9`（G2 強制）與 `D3`。
- **Antigravity 來源鏈（K-A）：**
  1. 先比對 Antigravity 輸出與原圖：位元組雜湊相同記 `byte-identical`；否則**逐張做全圖像素比對**，差 0 記 `pixel-identical`。只有抽樣結果者記 `pixel-identical-sampled`，**不得**據此前移（D4 R2-Q6）。
  2. 依比對結果（DEV1 D10 後不再前移 `rawPath`）：`byte-identical` 時 Dropbox 檔即為輸出，免前移；`pixel-identical` 只記 `processing[].linkage`，不前移 `rawPath`（封存在核准前綴外，DEV1 D10；rawPath 不指向封存）。Prompt 等級依生圖呼叫紀錄對應結果記錄，錨點指向產出該檔的那一次呼叫。
  3. 其他情形（只有圖名對應、沒輸出檔、比對不相同、只做過抽樣或尚未比對），`rawPath` 不前移，`rawStage` 填 unknown 標記，Prompt 記 `name-matched-record`，錨點列出所有候選呼叫時間；`format-convert` 步驟 `linkage.method` 為實際做過的 `pixel-identical-sampled` 或 `name-only`，並在 `note` 寫明未達全圖比對。
  4. 一張圖有多次呼叫時，以比對成功那次為準；都不成功就全部列為候選，不自行挑選。
  5. 生圖上傳的參考圖若是已登錄資產，記 `dependsOn generation-reference`；上傳檔是任務副本時，先比對是否與 repo 檔位元組相同，不同或未比對就把 `boundSha256` 填標記。參考圖若是未登錄的 JPG，不得用 `dependsOn`（沒有 asset ID），改在 `source.references` 以 `content-hash` 記 repo 檔 SHA256，`label` 寫明上傳副本是否已比對。
- **證據複製：** 依第 3.4 節。交付摘要要列：複製檔數、總位元組、機密掃描方法與結果、被排除的檔（只列檔名與原因，不列內容）。總量**不設停止門檻**（D4 R2-Q9），但仍須回報實際總位元組。
- **既有回填值：** 30 張 `reserved`＋D8；21 張 poses 用 PR #253＋D13 綁合併當時 blob；Gemini 網頁版與 Antigravity 素材 `license.status` 皆為 `provisional`（ART-01 D15）；D9 來源聲明以 `po-statement`＋`statedBy=PO` 登錄。
- **初始 status：** 照實際標（D2 Q11）。
- **前置條件：** 封存已完成（DEV1 D10），結構為 brain 根目錄下 `<對話ID>/…`（以封存的 `.sha256.txt` 確認）。

### 11.3 DEV-4（#273）生命週期與發布閘門

- 狀態集合以 schema `status` 列舉為準；轉換規則由 DEV-4 定義、DEV-2 實作。
- 發布閘門只讀 DEV-2 的 `derived[].productionEligible`；正式發布模式下，被引用而為 false 的資產讓建置失敗並列清單（ART-01 D15）。
- 建議閘門報告另外列出 `licenseBasis=includes-after-the-fact-statement` 的資產，讓 PO 發布前能逐一看到哪些靠事後聲明（ART-01 D20）。
- 已知授權疑點交 DEV-4 處理，不在 DEV-1 範圍：Rive 清冊 `watermarked=true`、`signed=false`；字型 OFL 要求隨 App 附 LICENSE 全文。

---

## 12. 工具與依賴

- **ajv：** D2 Q10 已授權套件名，作為 devDependency，並鎖定於 `pnpm-lock.yaml`。除 ajv 外不新增任何依賴。
- schema 只用 Draft 2020-12 關鍵字子集、不用 `format`；正規表示式只用 ECMA 基本語法（無 lookbehind）。schema 以 ajv `strict: true` 編譯（D6：補齊嚴格模式所需的 `type` 與同層屬性定義，不改任何資料規則）。
- 不改 Game Core；登錄檔、證據副本與驗證工具都不進 `packages/game-core`。

---

## 13. 風險

| 風險 | 影響 | 緩解 |
| --- | --- | --- |
| 公開 repo 收錄原樣證據（本機路徑、帳號名稱、內部流程、對話內容） | 資訊揭露（D3(2) 已接受） | 入庫前機密掃描；有發現不入庫並報 PO；只複製被引用的檔（D4 R2-Q3） |
| Antigravity 對話紀錄可能含權杖或與本專案無關的對話內容 | 機密外洩或範圍外資訊公開 | 機密掃描；複製範圍限被引用的對話；交付摘要列被排除檔 |
| 對話紀錄內嵌圖片資料 | 與 D5「原圖不進 repo」衝突 | 掃描時偵測，發現即停下報 PO（第 3.4 節第 6 點） |
| 證據副本體積 | repo 變大；PO 已裁定不設停止門檻（D4 R2-Q9） | DEV-3 在交付摘要回報實際總位元組（只回報，不因超過某數字而停工） |
| Git 換行轉換改變副本位元組 | DEV-2 雜湊檢查在部分電腦失敗 | 新增根目錄 `.gitattributes`（D4 R2-Q7，隨 DEV-3） |
| 封存 zip 或雜湊清單遺失／不符 | `sourcePath` 無法回溯取證 | DEV-3 中止；DEV-2 對證據副本仍可重算 repo 內雜湊 |
| 圖名對應錯誤（同名多次呼叫、命名規則不一） | 把錯的 Prompt 掛到錯的圖 | 名稱對應只給 `name-matched-record`；升級到 `verbatim` 必須有位元組或像素比對 |
| 事後聲明大量取代當時紀錄 | 使用權證據強度下降 | L1 強制標示；`licenseBasis` 在報告與發布閘門可見 |
| `pixel-identical-sampled` 被當成全量比對而前移 rawPath | 抽樣漏掉差異，把非原檔寫成最早來源 | sampled 不得前移 rawPath；DEV-2 對「rawPath 位於 Antigravity 封存或舊備份路徑」判 FAIL（DEV1 D10）；DEV-3 須逐張全圖比對才前移 |
| JPG 參考圖不登錄，缺少雜湊綁定的資產 ID | 這 2 張 JPG 的修改不會被登記冊偵測 | `content-hash` 記 SHA256；DEV-2 可選擇性重算 repo 檔雜湊（建議，不列必做） |
| R6 對 art_references／fonts 放寬 | 正式字型沒有清冊對照 | 以 coverageGlobs 與 `output.sha256` 實檔比對替代 |
| 正規表示式在不同驗證器的差異 | 驗證結果不一致 | 統一用 ajv；70 份樣例當回歸測試 |
| `assets/registry/` 被既有工具意外掃到 | 測試或建置失敗、證據副本被打包 | 實作時跑全量測試與 integrity；Android 資產準備腳本 UNVERIFIED |

---

## 14. 待 PO 裁定

無。D2 Q1～Q16、D3(1)～(4)、D4（R2-Q1～R2-Q9）、D5、D6 均已裁定。實作時仍須留意、但不需 PO 另行裁定的事項：`.gitattributes` 新增（D4 R2-Q7 已核准，由 Manager 指定隨 DEV-3 實作）、事後聲明格式（D4 R2-Q8，聲明由 PO 日後提出）。

---

## 15. 可驗收條件（DEV-1 實作階段）

1. `docs/architecture/asset-registry.schema.json` 能被 ajv（Draft 2020-12 入口）載入；ajv 已列入 devDependency 並鎖定 `pnpm-lock.yaml`。
2. `tests/fixtures/asset-registry/valid/*` 全部通過；`invalid/*` 全部失敗，且失敗位置與檔案 `notes` 描述相符；`dev2-only/*` 全部通過 schema。附實際指令與輸出。
3. schema 中 `productionEligible` 只有 `false` 定義。
4. `rawPath` 的 §3.1.4 每個禁止項至少 1 個反例，並對應 S14 §3.4 的 N-xx 編號。
5. L1、G1、G2、R5（AI、第三方）、證據副本規則各至少 1 個反例。
6. runtime 清冊、正式 PNG、.riv、字型的 SHA256 前後不變（`git diff --stat` 只出現授權新增的檔案）。
7. `node scripts/check-shinuan-integrity.mjs` 結束碼 0；全量 `pnpm test` 通過。
8. 設計文件定版於本檔，內容與 D2、D3、ART-01 D20 以及 PO 裁定一致。
9. DEV-1 實作 PR 不含任何證據副本與登錄資料回填（那是 DEV-3 的範圍）；只含 schema、設計文件、fixtures、ajv 依賴與驗證入口。

---

## 16. fixtures 清單

**valid（12 份，應全部通過 schema）：** `index`（8 個集合、`coverageGlobs`、無清冊集合的 `na` 標記、D12 排除）、`evidence-index`（雜湊與掃描結果為示意值，全零雜湊，DEV-2 實跑應判 FAIL）、`exotic_flat_face`、`shared_variants`、`poses`、`limb_masks`、`scene`（含 Antigravity 圖名對應與只做抽樣像素比對而 rawPath 不前移的兩種情形）、`scene-minimal-base`（最小合法基底）、`art_references`、`rive`、`fonts`、`license-verified-after-the-fact`（事後聲明情境；所引用的聲明是假設，實際不存在）。

**invalid（48 份，每份應被 schema 拒絕）：** 涵蓋 `productionEligible` 出現、空值與缺欄位、unknown／na 缺 reason、rawPath 各類禁止格式（使用者目錄、POSIX、UNC、裝置路徑、磁碟機相對、資料流、保留名、8.3、句點或空白結尾、NUL、正斜線）、其他欄位寫絕對路徑、權杖樣式、跨欄位規則 R1～R7、L1、G1～G3、R5（AI 與第三方）、證據副本規則（路徑越界、`..`、機密掃描有發現、`repo-file` 指向證據目錄）、`linkage` 缺漏、index 缺 `coverageGlobs`、`service` 用自由文字。

**dev2-only（10 份，應通過 schema，由 DEV-2 判定）：** 見第 8 節末段。

機器驗證結果與逐檔預期見 `tests/unit/asset-registry-schema.test.ts`。

---

## 17. 未能確認的事項

| 項目 | 狀態 |
| --- | --- |
| Antigravity 封存是否已完成、目錄結構（樣例 `sourcePath` 依 .sha256.txt 所列路徑） | 已確認：DEV1 D10 封存 zip，結構為 brain 根目錄下 `<對話ID>/…`（以 `.sha256.txt` 確認）；舊樣例 `rawPath` 所指舊 Dropbox 備份路徑已不存在 |
| Antigravity 對話紀錄的大小、是否含權杖、是否內嵌圖片資料 | UNKNOWN |
| 生圖呼叫紀錄的呼叫時間時區（樣例記為 `calledAtLocal`） | UNVERIFIED |
| `room_bg__warm_day` 的 Antigravity 輸出與原圖是否全圖像素相同 | UNKNOWN（只有抽樣；依 D4 R2-Q6 在全圖比對前 rawPath 不前移） |
| `shinuan_cat_core.riv` 內嵌圖檔與登錄 PNG 的對應、重新編譯能否得到相同位元組 | UNKNOWN |
| Rive `watermarked=true` 對商用的影響 | 未查證，交 DEV-4／PO |
| 字型 Android 副本與正本位元組相同 | 依 WP-A 記載，未重算 |
| `assets/registry/` 與證據副本對 Android 資產準備腳本、全量測試的影響 | UNVERIFIED |
| 本機 Git `core.autocrlf` 設定 | UNVERIFIED（與 `.gitattributes` 必要性有關） |
| schema 是否需要加機器可驗的「rawPath 不得位於 Antigravity 封存或舊備份路徑」規則 | 目前交 DEV-2 程式檢查，schema 未加；若 PO 或 Reviewer 要求 schema 層擋下，屬後續調整 |
