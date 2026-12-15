# ADR-005：Android 原生 PNG 解碼／編碼寫檔（Nitro `ShinuanPngCodec`）

- **狀態：** `PROPOSED（隨本 PR 送審；PO R3-A 合併即生效）`
- **決策日期：** 2026-12-10（草案）
- **任務：** `SHINUAN-VS-ANDROID-PERF-03`（Issue #190 第二段；第一段 spike 為 `SHINUAN-VS-ANDROID-PERF-02`）
- **關聯規格：** `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §2.3（效能、快取與三端復用契約）、§3.1（17 個 `referenced` `ImageAsset` 槽位命名）、§3.3（R-2 換圖失敗偵測）、§4（渲染雙鐵律）；`ADR-002` §2（原生橋接分層）
- **PO 裁定依據：** `po-decisions.md` D1～D14（本 ADR 直接落實 D2、D3、D5、D6、D7、D9）
- **撰寫：** Architect 子代理（設計草案；本文件不代表已實作或已測試）

> **補註（2026-12-15，依 [ADR-008](./ADR-008-android-native-background-compositor.md) 部分取代）：** `SHINUAN-PERF-01`（PR `#245`）已依 PO 裁定將 **Android 執行期像素合成**下沉至 `ShinuanPngCodec`（`nitro-png-codec`）之 Kotlin 原生背景執行緒池，**部分取代**本文件 §1 第 3 點與 §11「不得以 Kotlin 重寫合成公式」之限制，同時維持 `packages/cat-compositor`（TS）為單一演算法規格與黃金像素驗證基準（逐通道最大誤差 `<= 1`）。本文件原有之 PNG 解編碼介面、全非同步 Nitro 契約、環形緩衝區協議、`SlotFileSet`、禁用 `largeHeap`／`relief` 及不退回 TS 原則維持不變。

---

## 1. 背景與約束

1. **現況瓶頸（S21 實機，`measure` 建置）：** 首次舞台載入約 46～48 s。主要耗時為 Hermes 上的 TS `decodePng`（49 張約 27.4 s）與 17 槽 TS `encodePng`＋`bytesToBase64`＋`writeBase64`（約 14.1 s）。出處：PERF-02 `dev\spike-report.md`「估算表」。
2. **第一段已驗證：** `BitmapFactory` 解碼 49／49 與 TS 像素一致（約 1.66 s）；`Bitmap.compress(PNG)` 17 槽讀回 17／17 一致（約 2.83 s）；Nitro 原生→JS 非同步 49×4 MiB 約 1.2～1.4 s、maxLag 約 19 ms。
3. **硬性約束：**
   - 合成公式只在 TS `@shinuan/cat-compositor`，不得以 Kotlin／C++ 重寫（D1；AGENTS.md §2）。*（註：Android 執行期像素合成已於 2026-12-15 依 [ADR-008](./ADR-008-android-native-background-compositor.md) 改由 Kotlin 原生背景執行緒池執行，TS 維持唯一規格來源與黃金基準。）*
   - 傳輸採 Nitro，雙向非同步，正式介面不得有同步 `ArrayBuffer` 方法（D2）。
   - 不得帶入 `relief`；原生端不得同時持有 49 份解碼緩衝區；三份 manifest 都不得有 `largeHeap`（D3）。
   - 編碼採 `Bitmap.compress(PNG)`，來源為不預乘 alpha 的 RGBA，讀回必須逐位元組一致（D5）。
   - 不改 `packages/*`、`docs/specs/`、PRD（D11 第 3 點）。
   - `src/codec/png.ts` 保留，只當測試與實機比對基準；執行期不得靜默退回 TS（D7）。
4. **兩個已知限制（決定緩衝區策略）：**
   - **限制①：** spike 的 OOM 根因是每次呼叫都 `ArrayBuffer.allocate`（`ByteBuffer.allocateDirect`，ART 上算 Java heap）後回傳 JS。Hermes 不知道包裝物件背後的原生大小，不會及時 GC，所以原生緩衝區要等到 Hermes 回收包裝物件才釋放。**JS 收到後自行複製一份，並不會釋放原生緩衝區。**
   - **限制②：** JS→原生的非同步呼叫會以 `asOwning()` 複製（`react-native-nitro-modules@0.36.5` `ArrayBuffer.kt` L137–L142：非擁有者就 `ArrayBuffer.copy`）。所以「JS 先配置緩衝區、原生寫進去」無效，因為原生寫到的是副本。

---

## 2. 決策摘要

1. 新增一個 Nitro HybridObject **`ShinuanPngCodec`**（Kotlin 實作），負責：
   - 素材 PNG 解碼：APK 資源走 `decodeResource`；debug 版 Metro 位元組走 `decodeBytes`。
   - RGBA 編碼並直接寫檔（`encodePngToFile`）。17 槽與卡牌靜態圖共用，以 `target` 區分目錄。
   - 自有目錄的清除、刪除與讀回（`clearDir`、`removeFile`、`readOwnFile`；`readOwnFile` 只供實機比對工具使用）。
2. **解碼緩衝區採原生自有的固定環形緩衝區（R = 2 個、每個 4 MiB，重複回傳同一塊記憶體）**，搭配 TS 端「同步消費回呼」協定：每張解碼結果在回呼內立即交給 `createCatAssetPool`（素材池會深拷貝），回呼返回之後 JS 不得再讀該緩衝區。詳見 §4。
3. 素材池在 App 端**逐張建立後合併**：每張呼叫 `createCatAssetPool([[name, img]], { resolution })`，把回傳的 `layers` 併入同一個 `Map`，最後組成 `CatAssetPool`（`{ resolution, layers }`）。不改 `packages/*`。
4. 槽位 PNG 改在 `getStageSlots` 階段**由原生編碼並直接寫入** `cacheDir/rive-slots/`，舞台只拿 `file://` URI（PIT-015 的 `{ sourceUrl, type: 'image' }` 不變）。取消 `bytesToBase64`／`writeBase64` 往返，也不再在 JS 保留 17 槽 PNG 位元組。
5. 卡牌靜態圖由同一個 `encodePngToFile` 寫入**獨立目錄** `cacheDir/card-snapshots/`，`getCardImageUri` 改回傳 `file://` URI（D9）。槽位目錄清除不影響卡牌。
6. 原生失敗一律拋出帶錯誤碼的錯誤，TS 對應到 `CompositingError` 與契約 §3.3 的 `missing`／`error`；**不退回 TS 編解碼**（D7）。

---

## 3. 原生模組介面（Nitro 規格）

### 3.1 `*.nitro.ts` 規格（全部非同步）

檔案：`apps/android-vertical-slice/src/native/ShinuanPngCodec.nitro.ts`

```ts
import type { HybridObject } from 'react-native-nitro-modules';

/** 寫檔目標：slot → cacheDir/rive-slots/；card → cacheDir/card-snapshots/ */
export type CodecFileTarget = 'slot' | 'card';

/** 解碼結果。data 為「借用」的原生環形緩衝區，生命週期見 ADR-005 §4。 */
export interface DecodedRgba {
  width: number;   // 必為 1024
  height: number;  // 必為 1024
  data: ArrayBuffer; // byteLength === width*height*4；RGBA、不預乘 alpha
  seq: number;     // 原生端遞增序號（第幾次解碼呼叫，從 0 起算）；ring 位置 = seq % R
}

export interface ShinuanPngCodec extends HybridObject<{ android: 'kotlin' }> {
  /** 以 APK 資源名（release／measure 的 Metro 資產 URI，/^[a-z0-9_]+$/）讀原始 PNG 並解碼。 */
  decodeResource(resName: string): Promise<DecodedRgba>;
  /** 解碼 JS 提供的 PNG 位元組（debug 版 Metro http 資產；JS→原生以 asOwning 複製 1 次）。 */
  decodeBytes(png: ArrayBuffer): Promise<DecodedRgba>;
  /** 放掉環形緩衝區的強參照（素材池建好後呼叫；之後若再解碼會重新配置）。 */
  releaseDecodeBuffers(): Promise<void>;

  /**
   * RGBA（不預乘）→ Bitmap.compress(PNG) → 寫入 target 目錄的 fileName，回傳 `file://` 絕對路徑。
   * 寫入時先寫暫存檔再改名，並在改名前以 inJustDecodeBounds 驗證寬高。
   */
  encodePngToFile(rgba: ArrayBuffer, width: number, height: number,
                  target: CodecFileTarget, fileName: string): Promise<string>;
  /** 清空 target 目錄（只清該目錄）。 */
  clearDir(target: CodecFileTarget): Promise<void>;
  /** 刪除 target 目錄內單一檔案；檔案不存在視為成功。 */
  removeFile(target: CodecFileTarget, fileName: string): Promise<void>;
  /** 實機比對工具專用：讀回 App 自己在 target 目錄寫出的 PNG 原始位元組（借用讀取緩衝區，見 §4.4）。 */
  readOwnFile(target: CodecFileTarget, fileName: string): Promise<ArrayBuffer>;
}
```

- **AC-4 對應：** 規格中沒有任何同步方法；所有接收或回傳 `ArrayBuffer` 的方法都回傳 `Promise`。
- **待實作時確認（`UNVERIFIED`）：** `nitrogen@0.36.5` 對「`Promise<struct>`，且 struct 內含 `ArrayBuffer`」的產生結果。若不支援，改為 `decodeResource(): Promise<ArrayBuffer>`，寬高固定 1024，由 TS 驗證 `byteLength === 4 MiB`，`seq` 改由 TS 自行計數。這只是型別外形的調整，語意與 §4 協定不變，不構成 D 項衝突。實作採用哪一種，要在交付摘要說明並回寫本 ADR。
- **檔名規則（沿用 `SlotFilesModule.kt` L27、L102）：** `fileName` 必須符合 `^[A-Za-z0-9_-]+\.png$`，否則回 `E_FILE_NAME`。原生端只解析 `target` 對應的固定目錄，不接受任何路徑字元。
  - 槽位：`s<seq>-<uniqueName 正規化>.png`，沿用 `rive-factory.ts` L57；`uniqueName` 來自 `slotUniqueName()`，契約 §3.1.1。
  - 卡牌：`c<seq>-<kittenId 正規化>.png`。
- **`readOwnFile` 的限制：** 只能讀 `slot`／`card` 兩個目錄，只供 debug／measure 的比對工具呼叫（§9）。正式流程不呼叫它。

### 3.2 錯誤碼

原生端一律以 `Error("<CODE>: <原因>")` 拒絕 Promise。原因字串在原生端截斷到 160 字元以內，避免超過 #186 的 log 上限。

| 錯誤碼 | 發生情境 | 契約 §3.3 槽位狀態 |
| --- | --- | --- |
| `E_RES_NOT_FOUND` | `decodeResource` 找不到 drawable／raw 資源 | `missing` |
| `E_FILE_NOT_FOUND` | `readOwnFile` 檔案不存在 | `missing` |
| `E_PNG_DECODE` | `BitmapFactory` 回傳 null，或 config 不是 `ARGB_8888` | `error` |
| `E_PNG_SIZE` | 解碼結果不是 1024×1024，或 `rgba.byteLength !== w*h*4` | `error` |
| `E_PNG_ENCODE` | `Bitmap.compress` 回傳 false 或拋例外 | `error` |
| `E_FILE_WRITE` | 寫檔、改名或寫後寬高驗證失敗 | `error` |
| `E_FILE_NAME` | 檔名不合法 | `error` |
| `E_READ_TOO_LARGE` | `readOwnFile` 的檔案超過讀取緩衝區容量（§4.4） | `error` |
| `E_INTERNAL` | 其他例外（含 `OutOfMemoryError` 轉換） | `error` |

TS 端另定義 `E_MODULE_MISSING`：`NitroModules.createHybridObject('ShinuanPngCodec')` 失敗時使用，狀態為 `error`，代表 APK 沒有內含模組。

---

## 4. 緩衝區重用策略與生命週期（D3 第 2 點）

### 4.1 解碼：原生自有環形緩衝區（R = 2）

**原生端：**

1. 第一次解碼時，以 `ByteBuffer.allocateDirect(1024*1024*4)` 配置 `R = 2` 塊緩衝區 `ring[0..1]`。整個行程內重複使用，不再為每張圖配置。
2. 呼叫時，在 JS 執行緒同步取得 `seq = nextSeq++`，然後把工作排入單一背景執行緒（§7）。背景工作把 RGBA 寫入 `ring[seq % R]`，再以 `ArrayBuffer.wrap(ring[seq % R])` 回傳。
   - `wrap` 只建立一個新的小型包裝物件（`ArrayBufferView` 的 `duplicate()`），**不複製、不配置 4 MiB**（`ArrayBuffer.kt` L275–L277）。
3. **原生端保證：** `ring[k]` 只會被 `seq ≡ k (mod R)` 的呼叫寫入；佇列先進先出；第 `n` 號結果的記憶體，最早在第 `n+R` 號呼叫**開始執行**時才會被覆寫。
4. `releaseDecodeBuffers()` 把 `ring` 的強參照設為 null。之後若比對工具再次解碼，會重新配置。

**TS 端協定**（`src/native/png-codec-core.ts`，純 TS，可單元測試）：

```ts
/** 依序解碼；consume 必須「同步」用完 img（例如交給 createCatAssetPool 深拷貝），返回後不得再讀 img.data。 */
decodeEach(
  items: ReadonlyArray<{ readonly layerName: string; readonly source: AssetSource }>,
  consume: (layerName: string, img: RgbaImage) => void,
): Promise<DecodeEachTimings>;

type AssetSource = { kind: 'resource'; resName: string } | { kind: 'bytes'; png: Uint8Array };
```

- **管線深度上限 = R。** 消費第 `n` 號時，最多只有 `n+1` 號在原生端進行中。`n` 號的 `consume` 返回之後，才發出 `n+2` 號（它會重用 `ring[n % 2]`）。
- `img` 只在 `consume` 執行期間有效。`consume` 必須是同步函式；包裝器不保存 `img`、不把 `img` 回傳給呼叫端，**在 API 結構上讓呼叫端拿不到可在之後讀取的參照**。
- 正式流程的 `consume`：`createCatAssetPool([[layerName, img]], { resolution: INJECT_RESOLUTION })`，把回傳的 `layers` 併入共用 `Map`。
  - 依 `packages/cat-compositor/src/asset-pool.ts` L85–L90：1024 時 `image.data.slice()`；512 時 `resampleToResolution` 產生新陣列。
  - 兩種情況都不保留對輸入的參照，所以 `consume` 返回後就可以重用 `ring` 那一塊。
- 任一張失敗：停止發出新請求，等進行中的請求完成（結果丟棄），然後呼叫 `releaseDecodeBuffers()` 並拋錯。**不退回 TS。**
- 只有 `png-codec-core.ts`／`png-codec-rn.ts` 可以直接呼叫 HybridObject（可用 grep 佐證）；其他模組都走包裝器。

### 4.2 為什麼這樣在兩個已知限制下可行

- **限制①（Hermes 不知道原生大小）：** 49 次回傳的 JS `ArrayBuffer` 包裝物件確實可能延遲到 Hermes GC 才回收，但它們全部指向**同兩塊** 4 MiB 記憶體。每個包裝只占數十位元組的 JNI 參照，沒有每張 4 MiB 的新配置。所以不論 Hermes 何時回收，原生／ART 端被釋放前的總量上限是 `R × 4 MiB = 8 MiB`。spike 的「每張配置一塊、等 GC 才釋放」根因被移除，也不需要 `relief` 逼 GC。`releaseDecodeBuffers()` 之後，最後一個包裝被回收時才真正釋放這 8 MiB，延遲釋放的上限也是 8 MiB。
- **限制②（JS→原生是副本）：** 解碼方向是原生→JS，緩衝區由原生配置、原生寫入、以 `wrap` 0 複製交給 JS，**完全不依賴「JS 配置、原生寫入」**，所以限制②不影響解碼。限制②只影響 `decodeBytes`（debug）與 `encodePngToFile` 的輸入，處理方式見 §4.3。
- **「JS 收到後複製」為何在本設計中有效：** 這份副本不是用來讓原生緩衝區釋放的。它只是讓 `ring` 那一塊**可以被下一次呼叫安全重用**。釋放問題由「固定 2 塊」解決，重用安全由「同步消費＋深度上限 R」解決。

### 4.3 編碼：每槽一個在途請求

- `encodePngToFile` 在 JS 執行緒同步階段執行 `rgba.asOwning()`（D2；每槽複製 4 MiB，spike 實測約 1.3 ms／槽），然後排入背景執行緒。
- 這份副本**由 Kotlin 擁有、Hermes 不持有**，背景工作結束後就沒有任何參照，ART GC 可以正常回收（ART 看得到 direct buffer 的大小）。所以限制①不適用於編碼方向。
- **TS 端逐槽 `await`**（在途請求最多 1 個），讓 ART 上同時存在的副本最多約 1～2 份。不得一次發出 17 個請求，否則同步階段會在 JS 執行緒一次複製 17×4 MiB。
- **原生背景工作順序：** 驗證長度 → 建立 `ARGB_8888` Bitmap，**先 `setPremultiplied(false)` 再填入像素** → `compress(PNG, 100, out)` 寫入暫存檔 `.<fileName>.part` → `inJustDecodeBounds` 驗證寬高 → 改名為 `fileName` → `bitmap.recycle()`。
  - 像素填入方式沿用 spike 已驗證、讀回 17／17 一致的做法（可用 `git show 82d6575:` 參考 spike 的 `SpikeCodecModule.kt`）。不預乘是 D5 低 alpha 像素無損的前提。
  - 失敗時刪除暫存檔，**不留下半寫檔案**。這對應契約 §3.3「槽位圖片存在且 PNG 結構有效」。

### 4.4 讀回（比對工具專用）

`readOwnFile` 使用另一塊原生自有、容量固定 8 MiB 的讀取緩衝區（R = 1）：

- 檔案讀入後，以 `slice()` 出長度剛好等於檔案大小的 direct 視圖，再 `ArrayBuffer.wrap` 回傳，使 `byteLength` 等於檔案大小。
- 檔案超過 8 MiB 時回 `E_READ_TOO_LARGE`。1024² 槽位 PNG 實測平均約 4 MB（spike 17 檔合計 67.5 MB）。
- TS 端同樣以同步回呼消費（立即交給 `decodePng`，產生新的 RGBA），回呼返回後才發出下一次讀取。

### 4.5 生命週期總表

| 緩衝區 | 擁有者 | 配置時機 | 可被覆寫／釋放時機 |
| --- | --- | --- | --- |
| `ring[0..1]`（解碼，2×4 MiB） | Kotlin `HybridShinuanPngCodec` | 第一次解碼 | `ring[k]`：第 `n+2` 號開始時覆寫；`releaseDecodeBuffers()` 後，最後一個 JS 包裝被回收時釋放 |
| 解碼結果 `img.data`（JS 視圖） | 借用 | 收到結果 | `consume` 返回後不得再讀 |
| 素材池 `layers` | Hermes（TS） | `consume` 內深拷貝 | 行程內保留（與現況相同） |
| 編碼輸入副本（`asOwning`，4 MiB） | Kotlin | 呼叫的同步階段 | 該槽背景工作結束後由 ART GC 回收 |
| 17 槽合成 RGBA | Hermes（TS） | `composeCatParts` | 17 槽寫檔完成後丟棄（`stageCache` 不保留 RGBA 或 PNG 位元組） |
| 讀取緩衝區（8 MiB） | Kotlin | 第一次 `readOwnFile` | 下一次 `readOwnFile` 時覆寫（只在比對工具中出現） |

---

## 5. 記憶體峰值估算與不使用 `largeHeap` 的理由

以 1024 解析度估算。`L` = `compositorLayerFiles` 篩選後的母片張數（≤ 49，以 `POOL_TIMINGS.layerCount` 實測為準）。每張 RGBA 為 4 MiB。

| 項目 | 所在堆積 | 新設計 | 現況（`master`） |
| --- | --- | --- | --- |
| 解碼緩衝區 | ART（direct） | **8 MiB**（固定 2 塊） | 0（但 TS 解碼結果見下一列） |
| 全部解碼結果同時存在 | Hermes | **0**（逐張消費） | `L × 4 MiB`（≤ 196 MiB），與素材池同時存在 |
| 單張解碼暫存（PNG 原始位元組＋Bitmap 像素＋轉換陣列） | ART／native | ≤ 約 12 MiB，同時只有 1 張 | base64 字串＋位元組（每張數 MB） |
| 素材池 | Hermes | `L × 4 MiB`（≤ 196 MiB） | 相同 |
| 17 槽合成 RGBA | Hermes | 約 68 MiB（短毛 `chest_ruff` 為 1×1，約 64 MiB） | 相同 |
| 單槽編碼暫存（`asOwning` 副本＋Bitmap＋輸出串流） | ART／native | ≤ 約 16 MiB，在途 1 槽 | — |
| 17 槽 PNG 位元組 | Hermes | **0**（寫檔後只留 URI） | 約 67.5 MB，保留在 `stageCache` |
| 17 槽 base64 字串 | Hermes | **0** | 每槽約 5.4 MB，暫時存在 |
| 卡牌靜態圖 | Hermes／ART | 256² RGBA 約 0.25 MiB＋暫存 | data URI 字串 |

**估算結論：**

- Hermes 端高峰約為「素材池＋17 槽 RGBA」，≤ 約 264 MiB，再加上合成器中間產物（與現況相同、本任務未改）。比現況少了「全部解碼結果（≤ 196 MiB）」與「PNG 位元組＋base64（約 67.5 MB＋暫存字串）」兩大塊。
- 編解碼新增的 ART 端用量上限約 `8 + 16 ≈ 24 MiB`。正式流程中解碼與編碼不會同時進行（素材池建好後才合成、編碼）。

**為什麼不用 `largeHeap` 也不會 OOM：**

1. `largeHeap` 只影響 ART Java heap 的上限（`dalvik.vm.heapgrowthlimit` → `heapsize`）。spike 的 OOM 發生在 ART（`allocateDirect` 累積到 512 MiB 上限）。本設計把 ART 端編解碼用量固定在約 24 MiB 以內，且不隨張數成長。
2. Hermes 的 GC heap 與 Android 8 以後的 Bitmap 像素都在 native 記憶體，不受 `heapgrowthlimit` 限制，所以 `largeHeap` 對它們沒有幫助，拿掉也沒有影響。
3. 現況 `master` 的 `measure`／`main` manifest 都沒有 `largeHeap`（派工包「現況定位」），且 Hermes 高峰比新設計高約 260 MB 以上。新設計在兩種堆積上都不高於現況。
4. **第二段實測（`VERIFIED`，2026-12-10，S21 SM_G9980）：** `getprop dalvik.vm.heapgrowthlimit`＝`256m`、`dalvik.vm.heapsize`＝`512m`。AC-6 `--mem` 共 6 輪（D16 後 3 輪＋D17.1 重建後 3 輪），`peakPssKb` 約 599,329～633,542（≈ 585～619 MiB），無 OOM、PID 不變。若日後 OOM，依派工包停工條件回報，不得加回 `largeHeap`／`relief`。

**D16 分段預建（Manager 代決，待 PO 追認）：** AC-5 實測發現 `eventLoop.maxLagMs` 約 2.65 s（超過 1000 ms 上限），根因為合成器預建的 14 個 TintPlan 在同一個同步區塊內建完。`@shinuan/cat-compositor` 新增 `createCatCompositorAsync(pool, options, yieldFn)`，把預建切成 15 步、每步之間 `await yieldFn()`；App 端以 `setTimeout(0)` 讓出事件迴圈。同步版 `createCatCompositor` 行為不變，且測試證明兩者輸出逐位元組相同。改後 AC-5 `maxLagMs` 約 728～783 ms。

**D17.1 比對輸入：** AC-3 編碼比對改用「實際合成出的 17 槽 RGBA＋實際卡牌靜態圖 RGBA」對照原生寫出 PNG 回讀結果，而非母片 RGBA。

---

## 6. TS 端整合設計

### 6.1 注入點（`src/compose/compose-service.ts`，D7）

- 移除 `import ... from '../codec/png'`。
- `ComposeEnv` 新增**必填**的 `codec: ComposeCodec`，並移除 `decodePng`／`encodePng` 兩個選填欄位：

```ts
export interface ComposeCodec {
  /** 依序解碼母片，逐張同步交給 consume（§4.1 協定）。 */
  decodeEach(items: ReadonlyArray<{ layerName: string; source: AssetSource }>,
             consume: (layerName: string, img: RgbaImage) => void): Promise<DecodeEachTimings>;
  /** 編碼並寫入槽位目錄（第一次寫入前清空該目錄）；回傳 file:// URI 與檔名。 */
  writeSlotPng(img: RgbaImage, uniqueName: string): Promise<{ fileUri: string; fileName: string }>;
  /** 編碼並寫入卡牌目錄；回傳 file:// URI。 */
  writeCardPng(img: RgbaImage, kittenId: string): Promise<string>;
  /** 刪除槽位檔（不存在視為成功）。 */
  removeSlotFile(fileName: string): Promise<void>;
}
```

- `configureComposeEnv` 收到的 env 沒有 `codec`（或缺任一方法）時，在第一次使用前拋 `CompositingError`：解碼階段為 `'asset-decode'`，編碼階段為 `'encode'`；訊息註明「未注入原生編解碼器」。要有單元測試（AC-4）。
- Node 單元測試可注入以 `src/codec/png.ts` 實作的假 `ComposeCodec`（`test/` 允許 import `codec/png`）。App 執行期由 `parts-assets.ts`／`installRnComposeEnv` 注入 `png-codec-rn.ts` 建立的原生實作。

### 6.2 素材池（`src/compose/kitten-compositor.ts` `loadAssetPool`）

- `AssetSource` 的判斷：`uri` 符合 `/^[a-z0-9_]+$/`（release／measure 的 drawable 資源名，同 `parts-assets.ts` L87）→ `{ kind: 'resource' }`；否則以 `fetchBytes` 取得位元組（debug 版 Metro）→ `{ kind: 'bytes' }`。
- 診斷故障 `part-missing`（`compose-service.ts` L82–L85）會讓 `uri` 帶 `.__missing__.png`，因此改走 fetch 並失敗，維持 `asset-fetch` 錯誤，行為不變。
- `consume` 內逐張 `createCatAssetPool([[layerName, img]], { resolution })`，把 `layers` 併入同一個 `Map`。全部完成後回傳 `{ pool: { resolution, layers }, timings }`。
- 在所有路徑結束時呼叫 `releaseDecodeBuffers()`，成功或失敗都要（`finally`）。
- 計時：`fetch`（debug 才大於 0）、`nativeDecode`（等待原生解碼的時間總和）、`poolBuild`（`consume` 內深拷貝時間總和）。

### 6.3 17 槽寫檔與擁有權（`getStageSlots`、`stage-controller.ts`、`rive-factory.ts`）

- `encodeSlots` 改為逐槽 `await codec.writeSlotPng(slotRgba, slotUniqueName(slot))`，產出 `EncodedSlot = { slot, fileUri, fileName, origin }`，**不再有 `pngBytes`**。17 槽全部成功後才回傳。
- 若中途失敗：刪除這一批已寫出的檔案，然後拋 `CompositingError('encode', ...)`，附槽位名稱、錯誤碼與 `missing`／`error`。
- **槽位目錄清除：** `writeSlotPng` 包裝器保證「同一行程第一次寫槽位前」先 `await clearDir('slot')`，並以 `STAGE_TIMING` 的 `slotClear` 計時。邏輯由 `rive-factory.ts` 的 `ensureCleared` 移到這裡。清除失敗只記錄警告，不阻擋流程，沿用現況（`rive-factory.ts` L43–L47）。原生端單一佇列先進先出，保證清除排在後續寫檔之前。
- **擁有權（引用計數）：** 一組 17 個檔案以 `SlotFileSet` 表示，提供 `retain()`／`release()`。
  - `stageCache` 持有 1 個參照；每次 `mountStage` 成功建立槽位資產時各持有 1 個參照，資產 `dispose` 時 `release()`。
  - 計數歸零時才 `removeSlotFile` ×17（失敗只警告）。
  - 換新小貓或 `releaseComposeCaches()` 時，`stageCache` 釋放它的參照。
  - 這樣同一隻小貓重新掛載時可以重用同一組檔案，舊實例延後 dispose 也不會刪到新實例正在使用的檔案（現況以 `s<seq>-` 前綴達成同一目的）。
- **`StageFactory.loadImage` 改為接收檔案而非位元組：** `loadImage(slot: EncodedSlot, uniqueName: string): Promise<Img>`。`rive-factory.ts` 不再做 I/O，只回傳 `{ sourceUrl: fileUri, fileName, dispose }`；`fromBytes` 仍轉成 `{ sourceUrl, type: 'image' }`。計時分段 `base64`／`slotWrite` 移除，改在 compose 端記 `encodeWrite`（17 槽累加，含同步 `asOwning`）。
- 修改範圍只在 `apps/android-vertical-slice/src/`，不碰 `packages/*`。

### 6.4 卡牌靜態圖（D9）

- `getCardImageUri` 改為 `await codec.writeCardPng(snap, kittenId)`，回傳 `file://` URI 給 `<Image source={{ uri }}>`；不再使用 `pngToDataUri`。
- `writeCardPng` 包裝器在「同一行程第一次寫卡牌前」只清空 `card` 目錄，用來清掉前一個行程的殘留檔。
- **卡牌不被槽位清除誤刪：**
  - 卡牌與槽位在**不同目錄**，`clearDir('slot')` 在原生端只列舉、刪除 `rive-slots/`，不可能碰到 `card-snapshots/`。
  - 兩個清除各自只在該目錄第一次寫入前執行一次，彼此順序無關。
  - **單元測試（必備）：** 以假原生物件模擬兩個目錄：先寫卡牌，再寫第一個槽位（觸發 `clearDir('slot')`），斷言卡牌檔仍存在且 URI 不變；反向順序也要測。
- `releaseComposeCaches()` 清空 `cardUris` 時，對已寫出的卡牌檔呼叫 `removeFile('card', ...)`（失敗只警告）。

### 6.5 契約 §3.3 對應（失敗時的行為）

| 契約 §3.3 階段 | 本設計檢查 | 失敗時 |
| --- | --- | --- |
| 載入前：槽位圖片存在且 PNG 結構有效 | 原生端先寫暫存檔、驗證寬高後才改名；`EncodedSlot` 只在寫檔成功後產生 | 該槽 `missing`（找不到檔案）或 `error`（編碼、寫檔、驗證失敗），附錯誤碼與原因。整組舞台不掛載（`StageError('slot-injection')`），並記入 log／UI 錯誤狀態 |
| 載入前：素材 | 任一母片解碼失敗即中止建池 | `CompositingError('asset-fetch' \| 'asset-decode')`，附檔名與錯誤碼；**不略過、不退回 TS** |
| 載入前：`.riv` SHA-256（R-3） | 不變（`stage-controller.ts` 既有流程） | 不變 |
| 載入後：每個鍵值都有 `registered` 紀錄 | 不變（PIT-015：`Registering IMAGE asset` 17 行） | 不變 |
| 原生模組不存在 | `createHybridObject` 失敗 → `E_MODULE_MISSING` | `CompositingError`，畫面顯示錯誤；不退回 TS |

錯誤物件：TS 定義 `NativeCodecError { code, slotStatus: 'missing' | 'error', reason }`，放進 `CompositingError.detail`；訊息經既有 `bounded-string` 截斷，符合 #186 上限（D10 第 4 點）。

---

## 7. 執行緒模型

- **JS 執行緒（Hermes）：** 只做 HybridObject 呼叫的同步部分，包括參數驗證、取 `seq`、`asOwning()`（編碼與 `decodeBytes`，每次約 1 ms 級）以及建立 Promise。另外負責 `consume` 內的素材池深拷貝（每張 4 MiB `slice`，毫秒級）與合成（現況不變）。
- **原生背景執行緒：** `HybridShinuanPngCodec` 自有**一條**單執行緒 `Executor`（名稱 `shinuan-png-codec`）。所有解碼、編碼、寫檔、清除、刪除、讀回都在這條執行緒上以先進先出順序執行。
  - 單執行緒的理由：
    1. `ring` 寫入順序與 `seq` 一致，§4.1 的覆寫保證才成立。
    2. `clearDir` 與後續寫檔的先後順序有保證。
    3. 解碼與編碼不會同時配置暫存，記憶體上限可預測。
  - 代價：無法用多核心並行解碼。第一段單執行緒解碼已達約 1.66 s，不是瓶頸。
- **Promise 回到 JS：** 由 Nitro 經 RN `CallInvoker` 排回 JS 執行緒 resolve／reject，沿用 spike 已驗證的非同步路徑。
- **禁止事項：** 不得在 JS 執行緒做解碼、編碼或檔案 I/O；正式流程不得使用 Nitro 同步 `ArrayBuffer` 方法（D2；spike 同步版會阻塞 JS 約 12.7 s）。

---

## 8. Nitro 模組目錄、名稱與 `nitro.json` 配置

| 項目 | 值 |
| --- | --- |
| HybridObject 名稱 | `ShinuanPngCodec` |
| `nitro.json` 位置 | `apps/android-vertical-slice/nitro.json` |
| `cxxNamespace` | `["shinuan", "pngcodec"]` |
| Android `androidNamespace` | `["shinuan", "pngcodec"]`（產生的套件為 `com.margelo.nitro.shinuan.pngcodec`） |
| Android `androidCxxLibName` | `ShinuanPngCodec` |
| autolinking | `ShinuanPngCodec` → Kotlin 類別 `HybridShinuanPngCodec` |
| iOS 欄位 | 本任務不設定（iOS 不實作） |
| 規格檔 | `apps/android-vertical-slice/src/native/ShinuanPngCodec.nitro.ts` |
| 產生碼 | `apps/android-vertical-slice/nitrogen/generated/**`（提交，D8 第 3 點） |
| Gradle 子專案 | `apps/android-vertical-slice/nitro-png-codec/`（`build.gradle`、`CMakeLists.txt`、`src/main/cpp/cpp-adapter.cpp`、`src/main/java/com/margelo/nitro/shinuan/pngcodec/HybridShinuanPngCodec.kt`），由 `android/settings.gradle` 以 `include ':nitro-png-codec'`＋`projectDir` 納入，App `implementation project(':nitro-png-codec')` |
| TS 包裝 | `src/native/png-codec-core.ts`（純 TS，可在 Node 測試）；`src/native/png-codec-rn.ts`（import `react-native-nitro-modules`，建立 HybridObject，Node 測試不載入） |
| `package.json` scripts | 准許新增 `"nitrogen": "nitrogen"`（D8 第 2 點）；devDependency `nitrogen@0.36.5`（鎖定，不用 `^`） |

- `nitro.json` 的實際鍵名與 autolinking 結構以 `nitrogen@0.36.5` 的 schema 為準；上表是語意值。spike 的 `nitro-android/` 做法可用 `git show` 參考，但名稱與位置依本表。
- **停工條件提醒：** 若建置需要 Gradle 自動下載 SDK／NDK／CMake 套件，或需要 `nitrogen@0.36.5` 以外的依賴，依派工包停工回報。spike 以同一環境建置 `nitro-android` 成功（`assembleMeasure` BUILD SUCCESSFUL），預期不需要新增套件。
- 舊模組 `ShinuanSlotFiles`（`SlotFilesModule.kt`）保留不刪：
  - 正式流程不再使用 `clear`、`writeBase64`、`remove`；這三個方法要列在交付摘要 `## 待 PO 裁定`。
  - `readDrawableBase64` 仍會被 §9 比對工具在 measure 版用來取得母片原始位元組，這是 TS 基準解碼的輸入；正式流程不再使用。

---

## 9. 實機比對工具所需的原生方法與流程

- **觸發：** 只能從 debug／measure 的 deep link 觸發，由既有 `src/debug/deeplink-handler.ts` 新增指令。指令名稱 ≤ `MAX_CMD_CHARS`（24）。正式 release manifest 沒有 deep link 入口，沿用現況。
- **原生方法：**
  - 母片：原生解碼走正式的 `decodeEach`（同一個 `ShinuanPngCodec`）。TS 基準用 `fetchBytes`：debug 走 Metro `fetch`，measure 走既有的 `readDrawableBase64`，取得原始位元組後以 `src/codec/png.ts` `decodePng` 解碼。
  - 槽位與卡牌讀回：**只新增 `readOwnFile(target, fileName)`**，限讀 `rive-slots/`、`card-snapshots/`。
- **比對：**
  - 以 `@shinuan/cat-compositor` 匯出的 `sha256Hex` 計算 RGBA SHA-256（已匯出，不需複製 spike 的 `sha256.ts`）。
  - 母片範圍：`PART_ASSETS` 全部（不含 `ANCHOR_01_master_grayscale_cat.png`）。
  - 槽位與卡牌：讀回 `stageCache` 目前那組檔案與 `cardUris` 的卡牌檔，用 TS `decodePng` 解碼；與同一隻小貓重新合成（合成結果固定）得到的編碼前 RGBA 比較。
- **分批：** 每次指令以 `from`／`count` 處理少量檔案。TS 解碼約 0.56 s／張（27.4 s／49），批次大小要讓單次耗時明顯低於 `verify-s21`／deep link 讀回的等待時間（實際值由開發依腳本設定，並寫進交付摘要）。
- **限制：**
  - 舞台載入期間拒絕執行（不計入 `STAGE_TIMING`）。
  - 每行輸出以既有 `bounded-string` 截斷，符合 logcat 單行與 #186 上限。
  - 原生解碼結果依 §4.1 在 `consume` 內立即計算雜湊。

---

## 10. iOS 未來接法（只描述，不在本任務實作）

- 同一份 `ShinuanPngCodec.nitro.ts` 規格加入 `ios: 'swift'`，以 Swift 實作 HybridObject。TS 端的 `png-codec-core.ts` 與 §4 協定原樣共用。
- **解碼：** 以 ImageIO（`CGImageSource`）取得 `CGImage`，以 data provider 取得原始像素。CoreGraphics 的 bitmap context 不支援「不預乘 alpha 的 RGBA」繪製，所以**不得**經 `CGContext` 重繪（會預乘並造成低 alpha 失真）；必要時用 vImage 做反預乘，並以與 Android 相同的 SHA-256 比對工具驗證。
- **編碼：** 以 `CGImage`（`alphaInfo = .last`，不預乘）＋`CGImageDestination`（PNG）寫入 `Caches/rive-slots/` 與 `Caches/card-snapshots/`。
- **資源：** 母片改從 main bundle 讀取。
- **其他：** 環形緩衝區、單一序列佇列與錯誤碼表與 Android 相同。契約 §2.3 的 iOS Widget 靜態快照（App Groups）可沿用 `encodePngToFile`，另增 `target`，屬另案。
- iOS 是否能逐位元組一致屬 `UNVERIFIED`，須於 Phase C 實測；若不一致，比照本任務停工條件由 PO 裁定。

---

## 11. 捨棄的方案與理由

| 方案 | 捨棄理由 |
| --- | --- |
| **T：TurboModule** | RN codegen 0.88.1 拒絕 Android／iOS TurboModule 的 `Promise<ArrayBuffer>`（D2 第 3 點，`VERIFIED`）；spike 建置成功但 `TurboModuleRegistry.get` 回 null。若改用 base64 字串傳輸，會留下本任務要消除的往返成本。 |
| **J：手寫 JSI** | 要自行維護 C++／JNI 綁定、執行緒切換與 `ArrayBuffer` 生命週期，Nitro 已提供相同的原生→JS 0 複製能力且已是直接依賴；D2 第 1 點裁定不做。 |
| **手寫 PNG 編碼（Deflater＋CRC32）** | spike 實測約快 21%（2.24 s 對 2.83 s），但 D5 裁定採 `Bitmap.compress`：平台維護、讀回 17／17 一致，差距約 0.6 s，在 20 s 門檻內不必要。手寫編碼要自行承擔 PNG 格式、CRC、zlib 正確性與維護風險。 |
| 原生每次 `ArrayBuffer.allocate` 回傳（spike 做法） | 限制①造成 OOM（§1 第 4 點）。 |
| `relief`（故意配置 JS 緩衝區逼 GC） | D3 第 1 點禁止；屬於對 GC 時機的猜測，不可靠。 |
| `largeHeap` | D3 第 3 點禁止；而且只放寬 ART 上限，掩蓋問題，不解決 Hermes 端成長。 |
| JS 預先配置緩衝區、原生寫入 | 限制②：非同步呼叫時原生拿到的是 `asOwning()` 副本，寫不回 JS 那一塊。 |
| 同步 Nitro `ArrayBuffer` 方法 | D2 禁止；spike 同步版阻塞 JS 約 12.7 s，違反 maxLag ≤ 1 s。 |
| 原生合成（Kotlin／C++／Skia） | D1 第 1 點：合成公式只有 TS 一個來源（AGENTS.md §2 規格保護）。 |
| 改 `createCatAssetPool` 為串流／非同步介面 | 需要改 `packages/*`（D11 第 3 點禁止）；逐張建池再合併可在 App 端達成同樣效果。 |
| 止血方案 C（分批讓出事件迴圈） | D10 第 3 點不併入。 |

---

## 12. 驗收對應與測試要求（供 Developer／QA）

- **AC-4：**
  - `ShinuanPngCodec.nitro.ts` 只有 `Promise` 回傳的方法。
  - 正式程式 grep 不到 `relief`。
  - 三份 manifest 都沒有 `largeHeap`。
  - `compose-service.ts` 沒有 import `codec/png`；`codec/png` 只被 `test/` 與 §9 比對工具 import。
- **AC-8 單元測試（原生以假物件替代）至少涵蓋：**
  1. 正常流程：解碼 → 建池 → 合成 → 17 槽寫檔 → 舞台拿到 `file://`。
  2. 原生失敗（各錯誤碼）時拋 `CompositingError`，帶正確的 `missing`／`error`，且**沒有呼叫任何 TS 編解碼**。
  3. 未注入 `codec` 時拋錯。
  4. 環形緩衝區協定：假原生物件在第 `n+2` 號呼叫開始時覆寫 `ring[n % 2]`，斷言素材池內容仍與輸入一致，且在途請求數 ≤ 2。
  5. 失敗時仍呼叫 `releaseDecodeBuffers()`。
  6. 編碼逐槽 `await`（在途 ≤ 1）。
  7. 卡牌不被槽位清除誤刪（雙向順序）。
  8. `SlotFileSet` 引用計數歸零才刪檔。
  9. #186 長度測試仍通過。
- **實作與 ADR 不一致時：** 在交付摘要說明，並回寫本 ADR（AC-1）。

---

## 13. 風險

1. `Promise<struct 內含 ArrayBuffer>` 的產生碼支援度：實作階段已執行 `nitrogen@0.36.5` 產碼並完成 measure 建置，**採用原設計（`Promise<DecodedRgba>`，struct 內含 `ArrayBuffer`），不需備案**（`VERIFIED`：產碼與編譯；真機行為待 AC-2／AC-5）。另：`ComposeCodec` 實作新增 `removeCardFile`（清卡片檔）；`clear`／`writeBase64`／`remove` 於本任務後不再使用，`readDrawableBase64` 保留給 measure 比對工具。
2. 母片未來若帶 `gAMA`／`iCCP` 色彩資訊，`BitmapFactory` 可能做色彩轉換，造成與 TS 不一致。由 §9 工具與 AC-2 攔截，屆時依停工條件處理。
3. `Bitmap.compress` 的壓縮層級固定為平台行為（`quality` 對 PNG 無效），檔案大小與 spike 相同（約 67.5 MB／17 槽）；寫檔約 29 ms，不是瓶頸。
4. S21 `heapgrowthlimit`＝256m、`heapsize`＝512m，AC-6 高峰 PSS 約 585～619 MiB 且無 OOM（已實測，見 §5 第 4 點）。
5. 端到端時間：spike 公式估算約 12.1～12.3 s（`Bitmap.compress`）只是粗估，不是目標（D4 第 1 點）；以 AC-5 每輪 ≤ 20 s 實測為準。
