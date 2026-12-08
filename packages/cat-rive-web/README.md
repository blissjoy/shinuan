# @shinuan/cat-rive-web

Rive Web Runtime（`@rive-app/webgl2@2.52.0`）轉接套件（SHINUAN-SPIKE-RIVE-WEB，Issue #121）。

只接收外部傳入的 `<canvas>` 與 `.riv` 位元組；不假設頁面 DOM 結構、不 import `apps/*`，只使用 `@shinuan/cat-compositor`、`@shinuan/cat-rive-bridge` 的公開匯出。

## 用法

```ts
import { createCatRiveWeb } from '@shinuan/cat-rive-web';
import wasmUrl from '@rive-app/webgl2/rive.wasm?url'; // 由宿主（例如 Vite）取得
import runtimePackage from '@rive-app/webgl2/package.json';

const handle = await createCatRiveWeb({
  canvas,
  rivBytes,
  slotImages: { sources: { slot_head: { pngBytes, origin: '...' } /* 17 槽 */ } },
  runtimeOptions: { wasmUrl, version: runtimePackage.version },
});
handle.diagnostics; // Runtime 版本、Artboard／State Machine、ViewModel 屬性清單、契約比對、逐槽報告
handle.writeProperties(values); // 12 個 ViewModel 屬性依名稱與型別寫入
handle.dispose(); // 冪等；dispose 之後 writeProperties 一律拋 CatRiveDisposedError
```

## Runtime 版本必須由宿主傳入

`@rive-app/webgl2` 本身不公開版本字串，因此 `loadWebgl2Runtime()` 在宿主未傳入 `runtimeOptions.version` 時，`diagnostics.runtime.version` 會是 `'unknown'`。
需要在診斷或報告中顯示實際版本時，宿主須自行讀取 `@rive-app/webgl2/package.json` 的 `version` 並以 `runtimeOptions.version` 傳入（如上例）。`runtimeOptions.wasmUrl` 同理由宿主提供；未提供時 Runtime 會改走預設 CDN，離線環境會載入失敗。

## 槽位圖片驗證

注入前先完整驗證 PNG，失敗者回報 `error` 並說明原因，不送交 `decodeImage()`。驗證內容：**輸入總位元組數不得超過 `MAX_PNG_INPUT_BYTES`（36 MiB ＝ 37,748,736，於走訪 chunk 與計算 CRC 之前檢查）、chunk 總數（含 IHDR、IEND）不得超過 `MAX_PNG_CHUNKS`（8192，超過即停止走訪）**；簽章；逐 chunk 長度、型別字母（**第 3 個字元必須為大寫，即 reserved bit＝0，小寫者拒絕**）與 CRC-32；IHDR（bitDepth 與 colorType 合法組合、compression／filter method 必為 0）；**交錯（Adam7）PNG 一律拒絕**（compositor 不產生交錯圖）；colorType 3 必須有 PLTE、PLTE 須在第一個 IDAT 前且項數合法、colorType 0／4 不得有 PLTE；未知的 critical chunk 拒絕；IDAT 連續、IEND 為最後一個 chunk；IDAT 以 zlib 完整解壓、長度須等於 height × (列位元組數 + 1)（超過預期即中止讀取）、且每列 filter byte 須為 0～4。**資源上限（D10）**：寬、高各不得超過 `MAX_SLOT_PNG_DIMENSION`（2048）；絕對最大解壓位元組數 `MAX_INFLATED_BYTES` ＝ 2048 × (2048 × `MAX_PIXEL_BYTES`（8，RGBA 16-bit）+ 1) ＝ 33,556,480，解壓超過 expected 或此上限即取消 reader 並回報 `error`；`rowBytes`、stride、expected 以 `safeMul`／`safeAdd` 計算，超出 `Number.isSafeInteger` 範圍即回報 `error`。以上常數與 `safeMul`、`safeAdd` 皆由套件匯出；超限者均不呼叫 `decodeImage()`。（`validatePng()` 的 `options.maxInflatedBytes` 只能調低預算，供測試使用。）**Fail-Closed**：執行環境沒有 `DecompressionStream` 時無法完整驗證，低階 `validatePng()` 回傳 `ok: false`、`inflateChecked: false`（`reason` 註明缺少 `DecompressionStream`、無法完整驗證；`width`／`height` 仍為結構解析所得），`prepareSlotInjection()` 一律回報 `error`（原因「執行環境缺少 DecompressionStream，無法完整驗證 PNG，未送交 decodeImage」）且不呼叫 `decodeImage()`，不會降級為只驗結構。只需要結構與 CRC 檢查的呼叫端請改用 `parsePngInfo()`（同樣套用位元組與 chunk 數上限）。

## 型別檢查範圍

`tsconfig.json` 只涵蓋 `src/`（不含 Node 型別）。`test/` 的型別由根目錄既有的 `tsc -p tests` 檢查（其 `include` 涵蓋 `packages/*/test/**/*.ts` 並載入 Node 型別，測試使用 `node:zlib`）；兩者都包含在根目錄 `pnpm typecheck` 內。zlib 驗證使用標準 `DecompressionStream`。`validatePng()` 在沒有此 API 時回傳 `ok: false`、`inflateChecked: false`（見上節），轉接層（`prepareSlotInjection()`）同樣視為失敗。

## 失敗清理

載入逾時、`onLoadError`、建立後初始化失敗時，會先對已建立的 Rive 實例呼叫 `cleanup()`，再釋放槽位影像；清理冪等（只執行一次）。釋放槽位影像時逐張獨立 `try/catch`：單張 `unref()` 拋錯不影響其餘影像的釋放、不會往外拋出，因此也不會遮蔽原始錯誤（例如原始的 `CatRiveLoadError`）。

載入完成後、建立診斷的過程（`viewModelInstance` 屬性清單、`stateMachineNames`、`activeArtboard`、契約比對、`finalize()` 等）若拋出任何例外，一樣先執行上述清理，再以 `CatRiveLoadError` 拒絕：訊息為「載入後初始化失敗：<原始訊息>」，`detail` 保留原始例外（`stateMachineNames` 不是陣列時，`detail` 為 `TypeError`）；若原始例外本身已是 `CatRiveLoadError`，則原樣拋出，不重複包裝。

載入時若 `createRive()` 在回傳前就同步觸發 `onLoad`，會等 `createRive()` 回傳後以實際實例完成解析（先到先贏：同一輪內其後的 `onLoadError` 忽略）；若 `createRive()` 回傳 `null`／`undefined`／非物件，則以 `CatRiveLoadError` 拒絕並執行同一套清理。`prepareSlotInjection()` 在逐槽解碼途中拋出任何例外（例如來源物件的 getter 拋錯）時，會先 `unref()` 已解碼完成的影像（`unref()` 本身拋錯不遮蔽原始例外），再把原始例外原樣拋出。

## ViewModel 契約與釋放後保護

- `checkViewModelContract()`：Runtime ViewModel 屬性清單中任何名稱出現 2 次以上（不論是否為契約名稱），`ok` 一律為 `false`。`VmContractReport.duplicateRuntimeProperties` 列出重複的名稱（每個名稱只列一次，依首次出現順序；無重複為空陣列）。契約名稱重複時，該 `entries` 項目 `ok=false`、`runtimeType` 為 `null`、`reason` 指出名稱重複。
- `writeCatMainVMProperties()`：契約名稱在 Runtime 中重複時，該項記為 `error`（不寫入任何一支同名屬性），`strict` 預設時拋出 `CatVmContractError`；非契約名稱重複不影響寫入。
- `handle.dispose()` 之後呼叫 `handle.writeProperties()` 一律拋出 `CatRiveDisposedError`（不論 `strict`），且不觸碰 Runtime ViewModel 屬性；`dispose()` 本身維持冪等。
