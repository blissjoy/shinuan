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
handle.diagnostics; // Runtime 版本、Artboard／State Machine、Input 清單、契約比對、逐槽報告
handle.writeInputs(inputs); // 12 個 Input 依名稱與型別寫入
handle.dispose();
```

## Runtime 版本必須由宿主傳入

`@rive-app/webgl2` 本身不公開版本字串，因此 `loadWebgl2Runtime()` 在宿主未傳入 `runtimeOptions.version` 時，`diagnostics.runtime.version` 會是 `'unknown'`。
需要在診斷或報告中顯示實際版本時，宿主須自行讀取 `@rive-app/webgl2/package.json` 的 `version` 並以 `runtimeOptions.version` 傳入（如上例）。`runtimeOptions.wasmUrl` 同理由宿主提供；未提供時 Runtime 會改走預設 CDN，離線環境會載入失敗。

## 槽位圖片驗證

注入前先完整驗證 PNG，失敗者回報 `error` 並說明原因，不送交 `decodeImage()`。驗證內容：簽章；逐 chunk 長度、型別字母與 CRC-32；IHDR（bitDepth 與 colorType 合法組合、compression／filter method 必為 0）；**交錯（Adam7）PNG 一律拒絕**（compositor 不產生交錯圖）；colorType 3 必須有 PLTE、PLTE 須在第一個 IDAT 前且項數合法、colorType 0／4 不得有 PLTE；未知的 critical chunk 拒絕；IDAT 連續、IEND 為最後一個 chunk；IDAT 以 zlib 完整解壓、長度須等於 height × (列位元組數 + 1)（超過預期即中止讀取）、且每列 filter byte 須為 0～4。**資源上限（D10）**：寬、高各不得超過 `MAX_SLOT_PNG_DIMENSION`（2048）；絕對最大解壓位元組數 `MAX_INFLATED_BYTES` ＝ 2048 × (2048 × `MAX_PIXEL_BYTES`（8，RGBA 16-bit）+ 1) ＝ 33,556,480，解壓超過 expected 或此上限即取消 reader 並回報 `error`；`rowBytes`、stride、expected 以 `safeMul`／`safeAdd` 計算，超出 `Number.isSafeInteger` 範圍即回報 `error`。以上常數與 `safeMul`、`safeAdd` 皆由套件匯出；超限者均不呼叫 `decodeImage()`。（`validatePng()` 的 `options.maxInflatedBytes` 只能調低預算，供測試使用。）**Fail-Closed**：執行環境沒有 `DecompressionStream` 時無法完整驗證，`prepareSlotInjection()` 一律回報 `error`（原因「執行環境缺少 DecompressionStream，無法完整驗證」）且不呼叫 `decodeImage()`，不會降級為只驗結構。

## 型別檢查範圍

`tsconfig.json` 只涵蓋 `src/`（不含 Node 型別）。`test/` 的型別由根目錄既有的 `tsc -p tests` 檢查（其 `include` 涵蓋 `packages/*/test/**/*.ts` 並載入 Node 型別，測試使用 `node:zlib`）；兩者都包含在根目錄 `pnpm typecheck` 內。zlib 驗證使用標準 `DecompressionStream`。`validatePng()` 在沒有此 API 時只做結構與 CRC 並回傳 `inflateChecked: false`，但轉接層（`prepareSlotInjection()`）會把這種情況視為失敗（見上節）。

## 失敗清理

載入逾時、`onLoadError`、建立後初始化失敗時，會先對已建立的 Rive 實例呼叫 `cleanup()`，再釋放槽位影像；清理冪等（只執行一次）。
