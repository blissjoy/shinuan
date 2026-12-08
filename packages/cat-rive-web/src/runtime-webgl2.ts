/**
 * 真實 `@rive-app/webgl2` Runtime 門面（動態 import，避免單元測試在 Node 載入瀏覽器程式碼）。
 */

import type { RiveFileAssetLike, RiveRuntimeFacade } from './types';

export interface LoadWebgl2RuntimeOptions {
  /** `rive.wasm` 的 URL（由宿主以打包工具取得；未提供時 Runtime 會改走預設 CDN，離線環境會失敗）。 */
  readonly wasmUrl?: string;
  /** 宿主讀自 `@rive-app/webgl2/package.json` 的版本字串（Runtime 本身不公開版本）。 */
  readonly version?: string;
}

export async function loadWebgl2Runtime(options: LoadWebgl2RuntimeOptions = {}): Promise<RiveRuntimeFacade> {
  const mod = await import('@rive-app/webgl2');
  if (options.wasmUrl !== undefined) mod.RuntimeLoader.setWasmUrl(options.wasmUrl);
  return {
    packageName: '@rive-app/webgl2',
    version: options.version ?? 'unknown',
    decodeImage: (bytes) => mod.decodeImage(bytes),
    createRive: (params) =>
      new mod.Rive({
        buffer: params.buffer,
        canvas: params.canvas as ConstructorParameters<typeof mod.Rive>[0]['canvas'],
        artboard: params.artboard,
        stateMachine: params.stateMachine,
        autoplay: params.autoplay,
        autoBind: params.autoBind,
        assetLoader: (asset, bytes) =>
          params.assetLoader(asset as unknown as RiveFileAssetLike, bytes),
        onLoad: () => params.onLoad(),
        onLoadError: (e) => params.onLoadError(e),
        ...(params.onAdvance ? { onAdvance: () => params.onAdvance?.() } : {}),
      }) as unknown as ReturnType<RiveRuntimeFacade['createRive']>,
  };
}
