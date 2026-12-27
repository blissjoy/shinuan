# rive-web-spike — Rive 貓核心資產 Web Runtime 相容性驗證頁（SHINUAN-SPIKE-RIVE-WEB，Issue #121）

用 **Rive Web Runtime（`@rive-app/webgl2`）** 載入既有 `assets/rive/shinuan_cat_core.riv`，由 `@shinuan/cat-rive-web` 轉接層注入槽位圖片（模式 A 26 槽、模式 B 33 槽，皆含必備的 9 張臉部線稿原圖）並驅動 `CatMainSM` 的 12 個 Input。
本目錄只含驗證頁與自動化；轉接邏輯全部在 `packages/cat-rive-web/`（本頁只 import `@shinuan/cat-rive-web`、`@shinuan/cat-compositor`、`@shinuan/cat-rive-bridge`）。

> 規格依據：Master PRD v2.1.31 §5.2、§7 Phase B、§8.B.3；`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2、§3；`docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md` §4.3；`docs/decisions/ADR-001-animation-engine-rive.md`。
> 本頁與自動化屬開發自測，**不等於獨立 QA 驗收**；效能數字只是「已量測」的基準，沒有 PO 核准的門檻，不代表符合產品效能要求。

## 1. 環境版本（本次開發自測實際使用）

| 項目 | 版本 |
| --- | --- |
| Node.js | `24.22.3`（Vite 8 需要 `^20.19 \|\| >=22.12`） |
| pnpm | `9.15.9`（根目錄 `packageManager`） |
| `@rive-app/webgl2` | `2.52.0`（唯一 Runtime，精確版本） |
| `vite` | `8.3.8` |
| `@playwright/test` | `1.65.1` |
| 瀏覽器 | Playwright 下載的 Chrome Headless Shell `159.0.8154.6`（chromium_headless_shell-1255） |
| Rive CLI（建置 `.riv` 的工具） | `rive 1.12.0`（`rive --version` 輸出） |
| `.riv` SHA-256 | `2c7c440c9b0eb9a2bfed986b9a8f515e32467d1906a400977d38d5dfbfb0082e`（`assets/rive/shinuan_cat_core.riv`） |

已知落差：根目錄 `engines.node` 為 `>=20`，低於 Vite 8 的要求；此落差在本單之前就存在（既有 `vitest@5.1.1` 已間接使用 `vite@8.3.8`），本單不修改，另行提案。

## 2. 在乾淨環境重跑

於 Repo 根目錄（已 checkout 本分支）依序執行：

```bash
# 1. 安裝依賴（以 lockfile 為準）
corepack pnpm install --frozen-lockfile

# 2. 下載 Playwright 的 Chromium（約 124 MB，存在使用者快取目錄，不入 Repo）
corepack pnpm --filter @shinuan/rive-web-spike exec playwright install chromium

# 3.（可選）產生 Rive CLI 基準截圖；需已安裝 Rive CLI。若省略，AC-4 的 e2e 會在缺檔時自動執行同一指令
corepack pnpm rive:screenshot -- --out-dir test-results/_tmp/rive-web-spike/cli-baseline
```

### 2.1 預合成 17 槽 PNG（模式 A）

```bash
corepack pnpm exec tsx apps/rive-web-spike/scripts/precompose-slots.ts
```

預期輸出：8 行 `[precompose] <variant> @512|@1024: 17 槽 → …`（4 組外觀 × 512／1024 兩種解析度）、2 行資產池載入時間、1 行 `警告 0 則`。
產出位置：`test-results/_tmp/rive-web-spike/slots/<variant>/`（512，規格解析度）與 `slots/<variant>__r1024/`（1024），每個目錄含 17 張 `slot_*.png` 與 `manifest.json`（cacheKey、各檔 SHA-256）。

### 2.2 開啟驗證頁（人工操作）

```bash
corepack pnpm spike:rive-web          # 先預合成，再啟動 vite（http://127.0.0.1:5199/）
```

開啟 `http://127.0.0.1:5199/?variant=cream_tabby&mode=A&res=1024`，面板可用按鈕與滑桿驅動全部 12 個 Inputs。
**首次載入後會先看到約 2 秒的黑底「RIVE」標誌動畫，之後才出現貓咪**（Runtime 行為，見 `spike-report`「已知事項」）。

### 2.3 自動化（Playwright）

```bash
corepack pnpm spike:rive-web:e2e            # 全部 e2e（含 AC-5 三輪 × 5 分鐘持續運作，總計約 25～30 分鐘）
corepack pnpm spike:rive-web:e2e ac1 ac2    # 只跑 AC-1、AC-2（約 2 分鐘）
```

可用環境變數：`SPIKE_SOAK_MS`（持續運作毫秒，預設 300000）、`SPIKE_FPS_MS`（FPS 取樣毫秒，預設 30000）、`SPIKE_EVIDENCE_DIR`（證據輸出目錄）、`SPIKE_HEADED=1`（有頭模式，可用實體 GPU）。

預期輸出（全部通過時）：

| 檔案 | 測試數 | 內容 |
| --- | :---: | --- |
| `e2e/ac1-inputs.spec.ts` | 2 | 載入、Artboard／State Machine、12 Inputs 逐一寫入與讀回、`blinkTrigger` 畫面變化、負向寫入 |
| `e2e/ac2-slots.spec.ts` | 2 | 4 外觀 × 模式 A 26 槽／模式 B 33 槽逐槽 `loaded`（模式 A 不提供的 7 個姿勢槽須為 `missing`）；缺臉部線稿即拒絕載入；移除／損毀／暫代槽位的負向診斷 |
| `e2e/ac3-actions.spec.ts` | 2 | 6 支動作各寫入 3 次：斷言 `coreAnimIndex` 讀回值正確、每次合法狀態切換恰好 1 次 Runtime `statechange` 事件、非法值 6／-1 不觸發事件；另記錄 `isSleeping` 組合與其他非法值，並逐一截取各 Input 極值 |
| `e2e/ac4-visual.spec.ts` | 4 | RAW 與 CLI 基準並排、眼皮／線稿／粉紅區、轉身與異色瞳、尾巴獨立軌 |
| `e2e/ac5-perf.spec.ts` | 4 | 3 輪載入／FPS／持續運作基準與彙整 |
| `e2e/ac5-latency.spec.ts` | 1 | Input 寫入到畫面變化延遲 3 輪 |

**AC-3 判定方式：** 自動斷言只涵蓋讀回值與 `statechange` 事件次數，不以像素差異作為通過門檻。Runtime／RML 無法提供 State 名稱（事件 data 僅為空字串），因此動作身分（walk、sit、sleep、eat、pet 是否正確）以人工檢視截圖判定。

最後一行為 `N passed`（全跑為 15 passed）。證據（截圖、比對圖、JSON、CSV）寫入 `test-results/_tmp/rive-web-spike/evidence/`（已被 `.gitignore` 忽略，不入 Repo）：

| 路徑 | 內容 |
| --- | --- |
| `ac1/ac1-inputs.json` | 12 Input 逐一列表（契約型別、Runtime 型別、值域、寫入與讀回） |
| `ac2/ac2-slots-table.json`、`ac2/ac2-negative.json` | 4 外觀 × 模式 A／B 狀態表（皆列 33 槽；模式 A 為 26 `loaded`＋7 姿勢槽 `missing`）、負向測試 |
| `ac3/ac3-actions.json`、`ac3/ac3-inputs-extremes.json` | `ac3-actions.json`：動作結果（含讀回值與 `statechange` 事件次數、留空的人工判定欄）；`ac3-inputs-extremes.json`：Input 極值寫入結果；`ac3/**/_*-sheet.png` 為總覽圖 |
| `ac4/compare/*.png`、`ac4/ac4-*.json` | 左 CLI 基準、中 Runtime、右差異（紅色，放大 4 倍）；自動量測值 |
| `ac5/ac5-rep{1,2,3}.json`、`ac5/ac5-summary.csv` | 效能原始數據與彙整 |

## 3. URL 參數（供自動化與人工重現）

| 參數 | 說明 |
| --- | --- |
| `variant` | `cream_tabby`（奶油虎斑）、`tortoiseshell`（玳瑁）、`pure_white`（純白 `#FAF6F0`）、`hetero_blue_gold`（藍金異色瞳）；輸入參數見 `@shinuan/cat-compositor/fixtures`（`packages/cat-compositor/src/fixtures.ts`） |
| `mode` | `A`＝Node 預合成 PNG；`B`＝瀏覽器內解碼母片＋`cat-compositor` 合成＋編碼；`RAW`＝注入與 Rive CLI 同源的灰階母片（僅供與 CLI 基準對照） |
| `res` | 注入圖片解析度 `512`（契約 §2.3 規格值，預設）或 `1024`。**本 `.riv` 以影像原始像素尺寸排版，512 會讓貓縮小一半，須用 `1024` 才與 CLI 基準一致** |
| `coreAnimIndex`、`isSleeping`、`isHealthCritical`、`tailStateIndex`、`eyelidExprIndex`、`mouthExprIndex`、`lookX`、`lookY`、`turnDir`、`petTilt`、`localMotionIndex` | 載入後寫入的 Input 初值；布林用 `1`／`true`；`blinkTrigger=1` 載入後 fire 一次 |
| `skipSlot` | 逗號分隔槽位名稱，刻意不提供該槽位圖片（負向測試） |
| `corruptSlot` | 逗號分隔槽位名稱，把該槽位 PNG 換成無效位元組（負向測試） |
| `fallback=1` | 缺圖槽位改用 1×1 全透明暫代圖（回報 `fallback`） |
| `preserve=1` | 保留 WebGL 繪圖緩衝區（含 `stencil`），供畫素讀回、截圖與延遲量測；會降低 FPS，效能量測不使用 |
| `size`、`bg`、`panel=0` | 畫布 CSS 尺寸、背景色（不含 `#`）、隱藏控制面板 |

頁面提供 `window.__spike`（診斷、`apply()`、`measureFps()`、`soak()` 等），由 e2e 呼叫。

## 4. 限制與說明

- 影格取法：Rive CLI 的 `--advance=N` 是離散影格；Web 以真實時間前進，因此 Runtime 影格以「內容幀出現後經過 N/60 秒」近似，與 CLI 基準不會逐像素相同。像素差異只作輔助參考，不設門檻。
- 截圖：WebGL 畫布不使用 Playwright 元素／區域截圖（實測會得到全黑影像），改在頁面內讀取繪圖緩衝區（`preserve=1`）。預先建立 context 時必須要求 `stencil: true`，否則 Rive 會警告「at least 8 bits of stencil precision」且 Clipping Path 失效。
- 預設為 headless Chromium 的 SwiftShader 軟體 WebGL2；FPS 與延遲只代表此環境，不能外推到實機。
- 狀態機 Input 在 `@rive-app/webgl2@2.52.0` 已標示為 deprecated（建議改用 Data Binding）；本單依契約仍以 Input 驅動，並在報告列為對 #124 的風險。
