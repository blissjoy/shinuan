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

注入前先完整驗證 PNG（簽章、逐 chunk 長度與 CRC-32、IHDR、IDAT、IEND 為最後一個 chunk、IDAT 以 zlib 完整解壓並核對長度），失敗者回報 `error` 並說明原因，不送交 `decodeImage()`。zlib 驗證使用標準 `DecompressionStream`；執行環境沒有此 API 時只做結構與 CRC 驗證（`validatePng()` 回傳 `inflateChecked: false`）。

## 失敗清理

載入逾時、`onLoadError`、建立後初始化失敗時，會先對已建立的 Rive 實例呼叫 `cleanup()`，再釋放槽位影像；清理冪等（只執行一次）。
