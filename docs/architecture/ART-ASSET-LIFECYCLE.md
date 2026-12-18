# ART-ASSET-LIFECYCLE：美術資產生命週期狀態規則與正式發布閘門（DEV-4）

- **狀態：** 定版草案（GitHub `#273` DEV-4；母單 `#258`、`#257`）。
- **正式規格：** Master PRD v2.1.33。本文件不涉及 PRD 核心數值、公式、基因、Health、經濟，亦不涉及 Game Core（`packages/game-core`）。
- **前置依據：** `docs/architecture/ART-ASSET-REGISTRY.md`（DEV-1、`#270`）、`docs/architecture/asset-registry.schema.json`、`docs/architecture/ART-LEGACY-INVENTORY.md`（DEV-3、`#272`）、`scripts/art-pipeline/verify-all.mjs`（DEV-2、`#271`）。
- **實作位置：** `scripts/art-pipeline/lifecycle.mjs`、`scripts/art-pipeline/verify-all.mjs`、`scripts/art-pipeline/cli.mjs`、`tests/unit/art-lifecycle-release-gate.test.ts`。
- **決策依據：** ART-01 D8（30 張待用）、D12（啟動圖示排除）、D15（AI 素材暫用與發布閘門）、D20（PO 具名事後聲明透明標示）、DEV1 D2 Q7（`productionEligible` 推導不手填）。

---

## 1. 狀態定義與轉換規則（ART-01-21、ART-01-71）

### 1.1 狀態集合（對應 `asset-registry.schema.json`）

| 狀態 | 意義 | 能否進入正式發布（Production） |
| --- | --- | --- |
| `raw` | 原圖已產出或交付，尚未完成後製管線輸出 | 否 |
| `processed` | 已完成後製處理並產出目標檔案與 `output.sha256`，待 QA／審查 | 否 |
| `qa` | 已送交或完成 QA 檢核，待 PO 最終核准 | 否 |
| `approved` | 已獲 PO 有效核准（綁定當前 `output.sha256` 與 `version`）；若同時滿足 `license.status=verified`（R5）與 `classification=formal`，即具 `productionEligible=true` | 視 `productionEligible` 而定 |
| `production` | 已核准且符合正式上架授權條件之正式素材（必滿足 `productionEligible=true`） | 是 |
| `reserved` | 待用素材（D8）：暫未接線至 runtime，保留備用；須附 `reserved` 區塊 | 不適用（未引用） |
| `legacy` | 歷史遺留或已淘汰素材；須附 `legacy` 區塊 | 否（引用中必被發布閘門阻擋） |

### 1.2 合法轉換矩陣（`ALLOWED_TRANSITIONS`）

| 來源狀態 | 允許轉換目標 | 說明 |
| --- | --- | --- |
| `raw` | `processed`、`legacy` | `raw → processed` 須具 `output.sha256` 與 `processing[]` 後製步驟紀錄（ART-01-71） |
| `processed` | `qa`、`reserved`、`legacy` | 進入 QA 檢核、標記待用或淘汰 |
| `qa` | `approved`、`processed`、`raw`、`reserved`、`legacy` | 通過送 PO 核准，或退回重製／重產原圖（ART-01-22） |
| `approved` | `production`、`processed`、`qa`、`reserved`、`legacy` | 升格正式發布，或因改檔／發現問題退回重製／重驗 |
| `production` | `approved`、`processed`、`legacy` | 降回待發狀態、發現問題退回重製，或正式淘汰 |
| `reserved` | `processed`、`qa`、`approved`、`legacy` | 啟用接線重入主線（禁止直接跳 `production`），或放棄淘汰 |
| `legacy` | `processed` | 若日後補齊來源／授權證據欲重新啟用，一律先回到 `processed` 重走 QA 與 PO 核准 |

### 1.3 明確禁止的非法跳轉

以下轉換一律由 `validateStateTransition` 判定 **FAIL**：
- `raw → qa`、`raw → approved`、`raw → production`（跳過後製／QA／PO 核准）
- `processed → approved`、`processed → production`（跳過 QA／PO 核准）
- `qa → production`（跳過 PO 核准）
- `reserved → production`（未經核准或重新檢核直接進正式發布）
- `legacy → qa`、`legacy → approved`、`legacy → production`（跳過重驗直接復活）
- 任何未列於 `LIFECYCLE_STATUSES` 的未知狀態值

---

## 2. 退回重提、版本升級與替換回退（ART-01-22、23、24）

1. **退回重提（ART-01-22）：**
   - 資產自 `qa`、`approved` 或 `production` 退回至 `processed`／`raw` 時，應保留退回依據（`approvals.qa[]` 的 `FAIL`、`approvals.po[]` 的 `rejected`，或於 `notes` 說明原因）。
   - 重新處理產生新檔案時，必須遞增 `version` 並將舊版寫入 `history[]`。
2. **版本升級（ART-01-23）：**
   - 只要 `output.sha256` 改變，`version` 必須**嚴格遞增 1**（`next.version === prev.version + 1`），且 `history[]` 必須包含前版 `{ version, sha256, retiredAt, reason, basis }`。
   - `version === 1` 時 `history` 必須為標記（`na`/`unknown`）；`version > 1` 時 `history` 必須為陣列、長度為 `version - 1`，且版本號由 `1` 至 `version - 1` 嚴格遞增無跳號。
3. **替換與回退（ART-01-24）：**
   - 替換為新圖或**回退至先前版本位元組**時，**`version` 一律單調遞增，嚴禁倒退版本號**（例如 `v2 → v3`，不可寫回 `v1`），並將被替換／被回退之版本記進 `history[]` 保留線性歷史。
   - 即使回退後的 `output.sha256` 與更早某次版本相同，因有效核准同時綁定 `boundSha256` 與 `assetVersion`，仍須補齊對應新 `version` 的 PO 核准紀錄。

---

## 3. 有效核准、自動失效與下游失效標記（ART-01-52、53、73）

### 3.1 有效核准與改檔自動失效（ART-01-53、ART-01-73）

- 有效 PO 核准須同時滿足三項條件（資產 ID + SHA-256 + 版本粒度）：
  1. `approvals.po[]` 存在 `decision === "approved"` 之紀錄；
  2. `boundSha256 === asset.output.sha256`（且與磁碟實檔重算之 SHA-256 相符）；
  3. `assetVersion === asset.version`。
- **核准後改檔自動失效：** 一旦檔案內容被修改（磁碟實檔 SHA-256 改變或 `output.sha256` 更新）或 `version` 升級而未補新核准，既有核准立即自動失效。若資產仍維持 `approved` 或 `production`，`art:verify` 在**任何模式**一律判定 `FAIL`。
- **Production 核准（ART-01-53）：** `status === "production"` 除須具備有效 PO 核准外，必須同時滿足 `classification === "formal"` 與 `productionEligible === true`；否則判定 `FAIL`。

### 3.2 下游失效標記（ART-01-52，涵蓋全部 9 個集合）

- 涵蓋 `exotic_flat_face`、`shared_variants`、`poses`、`limb_masks`、`pattern_masks`、`scene`、`art_references`、`rive`、`fonts` 全部 9 個登錄集合。
- 透過 `verify-all.mjs` 建立的 `dependsOn` 依賴圖與 `reverseImpact` 反向影響索引，由 `computeDownstreamInvalidations` 偵測以下觸發條件並展開**直接（`direct`）與遞移（`transitive`）**受影響下游清單：
  1. `bound-sha-mismatch`：下游 `dependsOn[].boundSha256` 與上游現行 `output.sha256` 不符；
  2. `upstream-approval-invalid`：上游資產核准失效或生命週期檢核失敗；
  3. `upstream-legacy`：上游資產處於 `legacy` 狀態；
  4. `upstream-changed`：版本升級／替換異動時顯式傳入之上游 `changedAssetIds`。
- 所有被標記失效之下游資產均會輸出於 `art:verify` JSON 與 Markdown 報告中，提醒重新執行後製／對齊與驗證。

---

## 4. 正式發布閘門（ART-01-17、28、D15、D20）

### 4.1 推導規則與三種驗證模式

`productionEligible` 禁止手動寫入登錄檔（由 schema 拒絕），一律由 `deriveAssetGovernance` 依 `ART-ASSET-REGISTRY.md` §6.1 即時推導。

透過 `node scripts/art-pipeline/cli.mjs verify --mode <dev|internal|production>`（或 `pnpm art:verify -- --mode production`）執行：

| 模式 | 對象 | `productionEligible=false` 或引用中 `legacy` 行為 | 結束碼 |
| --- | --- | --- | --- |
| `dev`（預設） | 所有引用中正式／遺留素材 | **不阻擋**，於報告與終端輸出警告摘要 | `0`（若無其他錯誤） |
| `internal` | 所有引用中正式／遺留素材 | **不阻擋**，於報告與終端輸出警告摘要 | `0`（若無其他錯誤） |
| `production` | 所有引用中正式／遺留素材 | **立即阻擋建置**，逐筆列出 `assetId`、`status`、`license.status` 與原因 | `1`（阻擋） |

- **未引用素材不誤擋：** `status === "reserved"`（D8 待用）以及非 `formal` 且無 `runtimeRef` 的 `reference`／`preview`／`test`／`historical` 資產不觸發發布閘門阻擋。
- **事後聲明透明化（ART-01 D20）：** 凡 `licenseBasis === "includes-after-the-fact-statement"` 之引用素材，皆會獨立列出於 `releaseGate.afterTheFactAssets` 與 Markdown 報告專節，供 PO 發布前逐筆確認。

### 4.2 已知授權待處理事項（正式上架前必清）

依 `ART-ASSET-REGISTRY.md` §11.3，以下兩項須於正式上架（Production 發布）前完成處理：
1. **Rive `.riv` 清冊疑點：** 既有 `shinuan_cat_core.manifest.json` 記錄 `watermarked=true`、`signed=false`，正式上架前須確認商用授權方案並產出無浮水印正式版本。
2. **第三方字型（`jf-openhuninn-2.1`）：** 採 SIL Open Font License 1.1，正式上架打包時須確保 App 內「開源授權／關於」畫面或隨附套件包含 `assets/fonts/jf-openhuninn-2.1/LICENSE` 全文。

---

## 5. GitHub 與 Dropbox 責任分工（ART-01-25）

| 項目 | GitHub（公開 Repo：`blissjoy/shinuan`） | Dropbox（私有交接區：`ai-bridge\shinuan\`） |
| --- | --- | --- |
| 正式 runtime 資產（PNG / `.riv` / `.ttf`） | **唯一正式來源（SSOT）**，受 `art:verify` 與 SHA-256 驗證 | 不作為 runtime 來源；僅保留原始交付／原圖備份 |
| 原始生成圖與外包原始檔（`art-assets/`） | **禁止入庫**（依 D5） | **唯一保存區**（以 `source.rawPath` 核准前綴參照並重驗 `rawSha256`） |
| 登錄冊（`assets/registry/*.json`）與治理文件 | **唯一正式來源**，隨 PR 審查與版控 | 僅存放任務草案與派工紀錄 |
| 證據副本（`assets/registry/evidence/`） | 經機密掃描 `no-findings` 後之**唯讀原樣副本**（單向複製） | 原始任務紀錄、派工包、`po-decisions.md`、審查／QA 報告 |
| 檢核預覽圖（`art:preview`）與歷史試產檔 | **禁止入庫**（預覽圖須輸出至系統暫存或 Dropbox） | 保存批次預覽圖與 109 筆歷史 legacy 原檔 |

---

## 6. 純素材 PR 常設 QA 與 PO 權限規則（ART-01-26）

依本專案治理分級，區分兩類美術相關 PR：

1. **純素材 PR（僅異動圖檔、runtime 清冊、`assets/registry/` 或證據副本，不修改任何程式碼／腳本／設定）：**
   - **必過自動門檻：** `pnpm art:verify`（含路徑安全、跨清冊完整性、生命週期與核准檢核）與 `node scripts/check-shinuan-integrity.mjs` 全數退出碼 `0`。
   - **人工與 PO 核准：** 附 `art:preview` 總覽預覽圖於任務交接處，由 **PO 進行目視審核與 R3-A 合併核准**，並於登錄冊寫入綁定新 `output.sha256` 與 `version` 之 `approvals.po`。
   - **獨立軟體 QA：** **免跑常設獨立軟體 QA**（除非 PO 針對高風險／批次替換個案特別指定）。
2. **混合或程式 PR（異動 `scripts/art-pipeline/`、Compositor、Rive 橋接或 App 載入程式）：**
   - 一律維持標準程式碼雙門檻（`Dev → Code Review → 獨立 QA → PO R3-A`，除非 PO 留下具名書面例外）。

---

## 7. Legacy 政策（ART-01-27）

1. **分類範圍：**
   - **未入登錄冊之歷史原檔／試產／廢棄檔：** 不進入 `assets/registry/`，統一登記於 `docs/architecture/ART-LEGACY-INVENTORY.md`（現行 109 筆），實檔僅留存於 Dropbox 歷史區。
   - **登錄冊內 `status === "legacy"` 之資產：** 仍留存於 Repo 供過渡期相容之舊素材，須附 `legacy` 說明區塊（`reason`、`since`、`basis`、`replacedBy`）。
2. **Runtime 與發布規則：**
   - **`dev`／`internal` 建置：** 允許 `legacy` 素材暫留於開發與內部測試環境，不阻擋建置；`art:verify` 輸出警告清單提醒待清理項目。
   - **`production` 正式發布建置：** **一律禁止引用任何 `legacy` 素材**。發布閘門偵測到引用中的 `legacy` 素材時直接回傳失敗並列出清單。
3. **淘汰與補證升級路徑：**
   - **淘汰（主要路徑）：** 正式上架前以外包正式素材替換、解除 runtime 引用並移除舊檔，將舊檔資訊登錄至 `ART-LEGACY-INVENTORY.md`（原檔留存 Dropbox 備查）。
   - **補證升級（例外路徑）：** 若該素材日後補齊完整來源與商用授權證據（含 D20 PO 具名事後聲明），須依 `legacy → processed → qa → approved → production` 完整路徑重新走完驗證與 PO 核准，嚴禁直接跳級啟用。

---

## 8. `#273` 主責 13 項對照總表

| 項目 | 說明 | 落實位置 |
| --- | --- | --- |
| ART-01-17 | 授權推導與 D15 發布阻擋 | `lifecycle.mjs`（`evaluateLicenseCompliance`、`evaluateReleaseGate`）、本文 §4 |
| ART-01-21 | 7 狀態轉換機與非法跳轉擋下 | `lifecycle.mjs`（`ALLOWED_TRANSITIONS`、`validateStateTransition`）、本文 §1 |
| ART-01-22 | 退回重提規則與退回紀錄檢核 | `lifecycle.mjs`（`validateStateTransition`）、本文 §2 |
| ART-01-23 | 重新生成與版本遞增／`history` 驗證 | `lifecycle.mjs`（`validateAssetLifecycleState`、`validateStateTransition`）、本文 §2 |
| ART-01-24 | 替換與回退（版本單調遞增不倒退） | `lifecycle.mjs`（`validateStateTransition`）、本文 §2 |
| ART-01-25 | GitHub／Dropbox 責任分工 | 本文 §5 |
| ART-01-26 | 純素材 PR 常設 QA 與 PO 權限規則 | 本文 §6 |
| ART-01-27 | Legacy 政策與發布阻擋規則 | `lifecycle.mjs`（`evaluateReleaseGate`）、本文 §7 |
| ART-01-28 | 未知來源及授權處理（D15／D20） | `lifecycle.mjs`（`deriveAssetGovernance`、`evaluateReleaseGate`）、本文 §4 |
| ART-01-52 | 全 9 集合下游失效標記 | `lifecycle.mjs`（`computeDownstreamInvalidations`）、`verify-all.mjs`、本文 §3.2 |
| ART-01-53 | Production 核准與前置條件驗證 | `lifecycle.mjs`（`validateAssetLifecycleState`）、本文 §3.1 |
| ART-01-71 | Raw 至 Processed 狀態與紀錄要求 | `lifecycle.mjs`（`validateStateTransition`）、本文 §1.2 |
| ART-01-73 | 有效核准（資產 ID + SHA256 + 版本）與改檔自動失效 | `lifecycle.mjs`（`evaluateEffectiveApproval`）、`verify-all.mjs`、本文 §3.1 |
