# ADR-008：Android 原生背景像素合成（Kotlin Nitro 背景執行緒池）

- **狀態：** `ACCEPTED（實作 PR #245 已於 2026-12-15 合併，本文件由純文件 PR 定版；獨立 QA 與實機量化數據待後續補齊）`
- **決策日期：** 2026-12-15（PO 裁定並完成合併）
- **任務：** `SHINUAN-PERF-01`（實作 Issue `#244`、PR `#245`，Merge Commit `15315ae`；本文件立案 Issue `#246`）
- **關聯規格：** [ADR-005](./ADR-005-android-native-png-codec.md)；[ADR-002](./ADR-002-mobile-native-bridge-architecture.md)；`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §1.1、§2.3、§3.1、§3.3、§4；`docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md`；Master PRD v2.1.33
- **PO 裁定依據：** `SHINUAN-PERF-01` `po-decisions.md` D1～D12
- **性質：** 本 ADR 記錄已由 PO 裁定並於 PR `#245` 落實之架構事實，不新增未授權決策。

---

## 1. 背景與問題根因

在完成 [ADR-005](./ADR-005-android-native-png-codec.md)（Android 原生 PNG 解編碼）後，於實機（Samsung Galaxy S21 `SM_G9980`、`master` 基準 `1ede647` 之 Release APK）驗證多貓畫面（中控台、爸爸／媽媽候選貓房、育兒房）時，仍出現嚴重卡頓與點擊無回應：

- **育兒房：** 約 28 s 出圖。
- **中控台：** 約 20 s 出圖。
- **爸爸候選貓房：** 約 59 s 才出現第一隻貓，期間觸控與切頁明顯阻塞。

根因拆解為三項：

1. **重複重建 `TintPlan`：** 每次 `composeFor`／`getAppearanceCardUri` 皆重建 `createKittenCompositor(pool)`，重複計算 14 份 `1024×1024` `TintPlan`。
2. **卡片過度合成（16 倍運算量）：** 多貓頁面僅需輸出 `256×256` 靜態卡片圖，卻在 Hermes JS 主執行緒執行滿版 `1024×1024` 的 17 槽像素合成再縮圖。
3. **主執行緒阻塞與缺取消機制：** 多隻貓並發合成占滿 JS 主執行緒，且使用者切頁後未取消過期任務，舊頁面工作持續拖慢新頁面。

---

## 2. 核心決策與 ADR-005 之演進關係

### 2.1 核心決策（D4、D5、D6、D8、D9、D10）

1. **像素合成下沉至 Kotlin 原生背景執行緒池：** 複用既有 Nitro 模組 `apps/android-vertical-slice/nitro-png-codec` 與 `ShinuanPngCodec`（不新增 npm 執行期依賴），將 3 層動態著色合成與卡片快照拼裝以純 JVM Kotlin 核心（`com.shinuan.pngcodec.compositor`）於原生背景執行緒池執行，徹底釋放 Hermes JS 主執行緒。
2. **維持 TS 合成器為單一演算法規格與黃金基準（D5、D6）：** `packages/cat-compositor`（TypeScript）**零修改**，持續作為唯一正式演算法規格來源與自動化黃金像素驗證基準；Kotlin 原生核心必須通過黃金像素比對，每 RGBA 通道最大誤差 `<= 1`（實測為 `0`）。
3. **雙解析度管線（D6 方案 C）：**
   - **靜態卡片（`composeCard`）：** 於原生直接以 `256×256` 母片池（`CARD_RESOLUTION = 256`）合成並以 `slotResolution = 256` 串流拼裝輸出 `256×256` PNG。
   - **Rive 動態舞台（`composeStageSlots`）：** 於原生以 `1024×1024` 母片池（`STAGE_RESOLUTION = 1024`，對齊契約 §2.3）逐槽串流合成 17 槽並寫入檔案。
4. **單例快取＋協作取消＋訂閱者計數：** 原生層對 256／1024 各自延遲建立母片池與單例 `TintPlan`；支援 `cancelGroup(groupId)` 雙態取消；JS 層對共享快取配置專屬原生組別並以訂閱者計數管理，避免單一畫面 unmount 誤殺其他畫面共用中的合成任務。

### 2.2 對 ADR-005 之部分取代範圍

- **部分取代：** [ADR-005](./ADR-005-android-native-png-codec.md) §1 第 3 點與 §11 原規定「合成公式只在 TS `@shinuan/cat-compositor`，不得以 Kotlin／C++ 重寫」。依 `SHINUAN-PERF-01` PO 裁定 D4、D6，本 ADR 針對 **Android 執行期像素合成**放寬該限制，改由 Kotlin 原生核心執行，同時以自動化黃金像素測試鎖死與 TS 基準的逐像素一致性（最大通道誤差 `<= 1`）。
- **維持不變：** ADR-005 原有之 `ShinuanPngCodec` PNG 解編碼／檔案管理介面、全非同步 Nitro 契約（無同步 `ArrayBuffer`）、原生解碼環形緩衝區協議、`SlotFileSet` 引用計數、禁用 `largeHeap`／`relief`，以及「原生失敗不得靜默退回 TS」紅線，全部維持有效。

---

## 3. 系統分層與 Nitro 非同步介面

### 3.1 Nitro 規格擴充（`apps/android-vertical-slice/src/native/ShinuanPngCodec.nitro.ts`）

所有新增方法皆回傳 `Promise`，不新增任何同步 `ArrayBuffer` 方法：

- **輸入／輸出型別：**
  - `ComposeFeatureColor`：`{ id, hex, secondaryHex? }`
  - `ComposeAppearance`：`{ head, ears, eyes, body, tail, coatPattern, pupilColor, primaryHex, secondaryHex?, lightnessDelta?, saturationDelta?, coatLength?, noseColor?, pawPadColor? }`
  - `ComposeCardResult`：`{ cacheKey, uri, warnings }`（`uri` 為 `file://` 絕對路徑；`warnings` 為 `code:field` 字串陣列）
  - `ComposeStageResult`：`{ cacheKey, slotUris, warnings }`（`slotUris` 為 17 個 `file://` 路徑，順序同 `SLOT_NAMES`）
- **新增 5 個非同步方法：**
  1. `configureComposeMasters(layerFiles: string[], sources: string[]): Promise<void>` — 注入母片檔名與原生可讀來源（APK 資源名、`http(s)://`、`file://`）；重複呼叫時重建引擎並關閉舊實例。
  2. `composeCard(groupId: string, cacheKey: string, appearance: ComposeAppearance): Promise<ComposeCardResult>` — 背景合成 `256×256` 靜態卡片並原子寫入 `cacheDir/card-snapshots/card_<sha256_16B>.png`。
  3. `composeStageSlots(groupId: string, cacheKey: string, appearance: ComposeAppearance): Promise<ComposeStageResult>` — 背景串流合成 `1024×1024` 17 槽並原子寫入 `cacheDir/rive-slots/slot_<sha256_16B>_<slot>.png`。
  4. `cancelGroup(groupId: string): Promise<void>` — 取消指定組別的佇列中或執行中工作。
  5. `prewarmCompose(resolution: number): Promise<void>` — 預熱指定解析度（`256` 或 `1024`）之基準 `TintPlan`。

### 3.2 原生模組分層（`apps/android-vertical-slice/nitro-png-codec/src/main/java/`）

| 層級 | 套件 | 核心檔案與職責 |
| --- | --- | --- |
| **Bridge 層（Android／Nitro）** | `com.margelo.nitro.shinuan.pngcodec` | `HybridShinuanPngCodec.kt`（管理 `@Volatile engine`、單執行緒設定／預熱、委派合成與原子落盤）、`ComposeBridge.kt`（`AndroidMasterDecoder` 以 `BitmapFactory.decodeStream` 不預乘 `ARGB_8888` 解碼、`writePngAtomic` `.part` 改名寫入、例外轉 `<CODE>: <reason>` 截斷至 160 字元） |
| **純 JVM 合成核心（可獨立跑 JUnit）** | `com.shinuan.pngcodec.compositor` | `NativeCompositorEngine.kt`（256／1024 雙解析度引擎與單例池管理）、`CompositorScheduler.kt`（固定並發執行緒池與 `cancelGroup` 調度）、`CatCompositorCore.kt`（3 層著色核心）、`TintPlan.kt`（單例 `TintPlan` 預建）、`AssetPool.kt`（母片載入與快取）、`WidgetSnapshot.kt`（`CardLayout` ＋串流 `SnapshotAccumulator`）、`Raster.kt`、`Options.kt`、`Constants.kt`、`Errors.kt` |

- **JS 端契約：** `cacheKey` 維持由 JS 計算，原生端視為不透明字串原樣回傳（D8 ③）；原生回傳 `warnings`（`code:field`），JS 端沿用既有 `compareWarnings`／`COMPOSE_LOG`（D8 ①）。

---

## 4. 執行緒模型、協作取消與共享快取訂閱者計數

### 4.1 執行緒與並發上限（D8 ②）

- **設定／預熱執行緒：** `HybridShinuanPngCodec` 既有單執行緒 `executor` 負責 `configureComposeMasters` 與 `prewarmCompose`，確保引擎重建與檔案清除序列一致。
- **合成背景執行緒池（`CompositorScheduler`）：** 固定並發上限 `MAX_CONCURRENCY = 2` 條 daemon 執行緒（命名 `shinuan-compositor-N`），避免多貓並發時記憶體峰值倍增或與 UI／Rive 搶佔全部 CPU 核心。

### 4.2 雙態取消語意（D9）

呼叫 `cancelGroup(groupId)` 時：

1. **佇列中尚未開始（`QUEUED`）：** 透過 `AtomicReference<State>` 搶佔狀態並自佇列移除，立即以 `CompositorCancelledException(groupId, wasRunning = false)`（錯誤碼 `ERR_COMPOSE_CANCELLED`）拒絕 Promise。
2. **已開始執行（`RUNNING`）：** 將該工作之 `CancelToken.cancel()` 設為已取消；`CatCompositorCore.composeSlot`、`CatAssetPool.loadLayer` 與 `NativeCompositorEngine.composeCard` 於每張母片層／每個槽位邊界呼叫 `token.throwIfCancelled()` 協作中止（`wasRunning = true`）。
3. **JS 端處理：** 畫面端（`hooks.ts`、`hub-ui.tsx`、`litter-room-ui.tsx`）以 `isComposeCancelled(e)` 辨識取消錯誤並靜默吞掉（`cat-room-ui.tsx` 則以 `alive` 旗標忽略 unmount 後之回傳／錯誤），不顯示錯誤畫面。

### 4.3 共享快取與訂閱者計數（`compose-service.ts`，PR `#245` Codex R1 Blocking #1 修正）

若兩個畫面同時請求同一隻貓（共享同一個 `cacheKey` 的在途 Promise），直接以呼叫端頁面的 `groupId` 作為原生組別會導致「頁面 A unmount 呼叫 `cancelGroup(A)` 時，誤殺仍在等待同一快取的頁面 B」。

現行設計於 `apps/android-vertical-slice/src/compose/compose-service.ts` 採取**專屬原生組別＋訂閱者計數**：

1. `getCardImageUri`、`getAppearanceCardUri`、`getStageSlots` 為每個在途快取建立獨立原生組別（`shared-card#N`／`shared-stage#N`），並於 `inflight: Map<string, Inflight>` 記錄 `{ nativeGroup, subs: Set<string>, abandon() }`。
2. 新請求命中同一 `cacheKey` 之在途工作時，僅將該請求的頁面 `groupId` 加入 `subs`（`subscribeInflight`），不重複派發原生工作。
3. 呼叫 `cancelComposeGroup(groupId)` 時，僅當 `entry.subs.delete(groupId)` 後 `entry.subs.size === 0`（所有訂閱者均已離開），才呼叫 `entry.abandon()` 立即移除快取並對原生發送 `cancelGroup(entry.nativeGroup)`。

---

## 5. 記憶體、單槽位串流與公式對齊策略

1. **單例 `TintPlan` 與母片釋放：** `NativeCompositorEngine` 對 `256` 與 `1024` 兩套解析度各自延遲建立 `CatAssetPool`（內部於 `AssetPool.kt` 以 `synchronized(buildLock)` 雙重檢查 ＋ `ConcurrentHashMap<String, TintPlan>` 快取單例 `TintPlan`）；母片原始 RGBA 像素在建立 `TintPlan` 後立即釋放，常駐記憶體僅保留 `TintPlan` 與眼框線稿。
2. **單槽位串流（D8 ②）：**
   - `composeStageSlots` 逐一合成 17 槽，每槽合成完畢即交由 `ComposeBridge.writePngAtomic` 寫入 `.part` 暫存檔再 `renameTo` 目標檔，不同時在記憶體持有 17 張 `1024×1024` RGBA 大圖；任一槽失敗或被取消時，清除本批已寫入的 `written` 檔案，不留下半套殘檔。
   - `composeCard` 透過 `SnapshotAccumulator` 逐槽合成並即時疊入單張 `256×256` 畫布後寫檔。
3. **`slotResolution` 縮放公式與微調欄位對齊（D10）：**
   - `CardLayout.build`（`WidgetSnapshot.kt`）與 TS `snapshot-layout.ts` 統一修正縮放公式：`resRatio = ARTBOARD_SIZE / slotResolution`、`half = (ARTBOARD_SIZE * p.scale) / 2`、`scale = k * p.scale * resRatio`，確保 `256×256` 直接合成之卡片構圖與 `1024×1024` 等比例一致、無零件偏移解體。
   - 原生 `ComposeAppearance` 補齊 `lightnessDelta`、`saturationDelta` 欄位，並依契約 §1.1 與 TS `compositor.ts` 一致（直接採用上游已套用之 HEX，合成器不再次疊加微調）。
4. **Rive 舞台槽位檔案生命週期：** 沿用 ADR-005 之 `SlotFileSet` 引用計數，`getStageSlots` 僅快取最近 1 隻舞台貓，切換或呼叫 `releaseComposeCaches()` 時透過 `dropStageCache` 釋放引用。

---

## 6. 錯誤處理與 Fail-Fast 邊界

原生合成錯誤一律依 `Errors.kt` 定義之 `CompositorErrorCodes` 拒絕 Promise，並由 `ComposeBridge.toError` 轉為 `<CODE>: <reason>`（訊息截斷至 160 字元以內）：

| 錯誤碼 | 觸發情境 | JS 端處理 |
| --- | --- | --- |
| `ERR_COMPOSE_CANCELLED` | 任務被 `cancelGroup` 取消（佇列中拒絕或執行中中止） | `isComposeCancelled` 辨識後靜默吞掉，不記錄錯誤 UI |
| `ERR_COMPOSE_INVALID_INPUT` | `layerFiles`/`sources` 長度不符、無效解析度或外觀輸入缺漏 | 清除失敗快取，拋 `CompositingError`，畫面顯示降級佔位或錯誤 |
| `ERR_COMPOSE_ASSET_MISSING` | 找不到 APK drawable／檔案母片來源 | 同上 |
| `ERR_COMPOSE_ASSET_DECODE` | 母片解碼失敗或非預期像素格式 | 同上 |
| `ERR_COMPOSE_INTERNAL` | 其他原生內部錯誤或寫檔失敗 | 同上 |

- **嚴禁靜默退回 JS 合成：** `compose-service.ts` 透過 `requireNative` 強制要求原生合成能力；`png-codec-rn.ts` 缺模組時拋 `E_MODULE_MISSING`；保留 `activeFault() === 'compose'` 診斷故障注入點。
- **失敗不汙染快取：** 任何合成或母片設定失敗皆於 `.catch` 移除對應 `cardUris`／`stageCache`／`mastersPromise`，確保後續重試可恢復。

---

## 7. 驗證結果與狀態聲明

| 驗證項目 | 狀態 | 實測摘要（基準：PR `#245` Final Head `e89967f`） |
| --- | --- | --- |
| **黃金像素比對（JVM JUnit）** | `VERIFIED`（開發自測） | `tests/golden/gen-native-compositor-golden.ts` 產生 10 組花色基準（`pure_white`、`cream_solid`、`colorpoint_seal`、`tabby_mackerel`、`calico_long`、`tortoiseshell`、`bicolor_tuxedo`、`starry_hetero`、`delta_plus`、`delta_minus`），`GoldenPixelTest.kt`（10 組 × 4 項）全數通過：17 槽 1024 與 256 卡片逐通道最大誤差 **`0`**（門檻 `<= 1`），`lineworkIsNotTintedByFurColor` 誤差 `0`，`card256BoundingBoxIsSane` 防解體斷言通過。 |
| **原生引擎與 JS 單元測試** | `VERIFIED`（開發自測） | `NativeCompositorEngineTest.kt`（6 項）通過；`apps/android-vertical-slice/test/compose-native.test.ts`（16 項）通過；`corepack pnpm test`（133 檔 3360 測試＋2 檔 5 測試）與 Android／Web `tsc`、`scripts/check-shinuan-integrity.mjs` 全數通過。 |
| **外部獨立 Code Review** | `VERIFIED` | Codex CLI R1 `CHANGES REQUESTED`（`10c3e07`，1 Blocking：共享快取取消安全）→ 修正為專屬原生組別＋訂閱者計數 → Codex CLI R2 `APPROVED`（`e89967f`，Blocking `0`／Non-blocking `0`）。 |
| **S21 Release APK 實機體感** | `PARTIALLY VERIFIED` | PO 於 S21 實測 Release APK v3，多貓頁面流暢度與顯色滿足現階段需求；惟正式量化出圖毫秒數報表尚未補測（標示 `UNVERIFIED`）。 |
| **獨立 QA（worktree 實測）** | `UNVERIFIED`（PO 例外豁免） | 依 `SHINUAN-PERF-01` D2／D12，PO 具名例外豁免 PR `#245` 合併前之獨立 QA，待後續 UI／細節調整收斂後補跑完整獨立 QA。 |

---

## 8. 捨棄的方案與理由

| 方案 | 捨棄理由 |
| --- | --- |
| **僅做 JS 端 `TintPlan` 單例化、不下沉原生** | 即使省去重複建表，多貓 17 槽像素迴圈仍在 Hermes 單執行緒執行，仍會阻塞 UI 互動與切頁；PO 裁定 D4／D9 直接下沉原生背景執行緒池，不做僅 JS 單例化對照版。 |
| **卡片繼續以 `1024×1024` 合成再縮圖至 `256×256`** | 運算量為直接 `256×256` 合成的 16 倍且記憶體壓力大；D6 採方案 C 直接以 `256×256` 母片池合成，並以 D10 修正縮放公式與黃金測試確保構圖一致。 |
| **另建新 npm 依賴或獨立原生套件** | 違反 D4／D5 不新增執行期 npm 依賴與最小變更原則；既有 `nitro-png-codec` 已完成 Nitro 建置與 autolinking，直接擴充 `ShinuanPngCodec` 成本最低且維護單一。 |
| **原生失敗時靜默退回 TS 合成** | 違反 ADR-005 D7 與本案 Fail-Fast 原則，會掩蓋原生異常並讓卡頓無預警重現。 |

---

## 9. 已知限制與後續追蹤

1. **獨立 QA 與實機量化數據待補：** 依 D12，PR `#245` 係以 PO 具名例外豁免合併；後續須補跑完整獨立 `git worktree` QA 並產出 S21 實機量化出圖耗時紀錄。
2. **`App.tsx` 層級未額外接線切頁取消：** 目前取消生命週期由各畫面（中控台、候選貓房、育兒房）之 effect cleanup 觸發 `cancelComposeGroup`，`App.tsx` 層級未另做全域路由攔截；若後續路由結構重構須同步檢視。
3. **雙端演算法同步紀律：** 未來若修改 `packages/cat-compositor` 之著色、遮罩或卡片拼裝公式，**必須**同步更新 `com.shinuan.pngcodec.compositor` 並重新產生基準檔執行 `GoldenPixelTest`，不得只改單邊。
4. **iOS 原生背景合成未實作：** 本 ADR 僅涵蓋 Android（Kotlin）；iOS 端是否比照下沉至 Swift 背景合成留待 Phase C 依實測效能另案評估。
5. **相關 UI 同步（D11）：** 本案同步於 Android／Web 與 `docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md` 取消候選貓房／育兒房未選中貓 `0.78` 半透明（改為 `opacity: 1`），不影響 `tabby_mackerel` 花紋係數 `0.78`。
