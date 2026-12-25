/**
 * @shinuan/cat-compositor/node — Node.js 專用母片載入與 PNG 輸出（複用根目錄既有 `pngjs`）。
 * 核心演算法不依賴本檔；行動端以各平台原生解碼後呼叫 `createCatAssetPool`。
 */

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import pngjs from 'pngjs';
import {
  createCatAssetPool,
  isCompositorLayerName,
  type CatAssetPool,
  type CreateCatAssetPoolOptions,
} from './asset-pool';
import type { RgbaImage } from './raster';
import { createCatSideAssetPool, type CatSideAssetPool } from './side-assets';

const { PNG } = pngjs;

/** 解碼 PNG 為非預乘 RGBA 8-bit。 */
export function decodePng(bytes: Uint8Array): RgbaImage {
  const png = PNG.sync.read(Buffer.from(bytes));
  return { width: png.width, height: png.height, data: new Uint8Array(png.data.buffer, png.data.byteOffset, png.data.length) };
}

/** 編碼非預乘 RGBA 8-bit 為 PNG。 */
export function encodePng(image: RgbaImage): Buffer {
  const png = new PNG({ width: image.width, height: image.height });
  png.data = Buffer.from(image.data.buffer, image.data.byteOffset, image.data.length);
  return PNG.sync.write(png, { colorType: 6 });
}

export function writePngFile(path: string, image: RgbaImage): void {
  writeFileSync(path, encodePng(image));
}

/** 列出目錄中預合成器需要之母片（`<part>__<variant>__<layer>.png`），依檔名排序以確保確定性。 */
export function listCompositorAssetFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => extname(f).toLowerCase() === '.png' && isCompositorLayerName(basename(f, extname(f))))
    .sort();
}

/** 讀取資產目錄（例如 `assets/cats/exotic_flat_face/`）並建立資產池。 */
export function loadCatAssetPoolFromDirectory(dir: string, options: CreateCatAssetPoolOptions = {}): CatAssetPool {
  const entries: Array<readonly [string, RgbaImage]> = listCompositorAssetFiles(dir).map(
    (f) => [basename(f, extname(f)), decodePng(readFileSync(join(dir, f)))] as const,
  );
  return createCatAssetPool(entries, options);
}

/**
 * 一次讀取多個資產目錄（例如 `exotic_flat_face/` 與 `shared_variants/`）並建立單一資產池。
 * 不同目錄出現同名圖層（`<part>__<variant>__<layer>`，僅限預合成器圖層）時拋出明確錯誤，不靜默覆蓋。
 */
export function loadCatAssetPoolFromDirectories(
  dirs: readonly string[],
  options: CreateCatAssetPoolOptions = {},
): CatAssetPool {
  const seen = new Map<string, string>();
  const entries: Array<readonly [string, RgbaImage]> = [];
  for (const dir of dirs) {
    for (const f of listCompositorAssetFiles(dir)) {
      const name = basename(f, extname(f));
      const previous = seen.get(name);
      if (previous !== undefined) {
        throw new Error(`cat-compositor：圖層 ${name} 在多個資產目錄重複（${previous}、${dir}）`);
      }
      seen.set(name, dir);
      entries.push([name, decodePng(readFileSync(join(dir, f)))] as const);
    }
  }
  return createCatAssetPool(entries, options);
}

/** 讀取 `assets/cats/side_rig/` 建立側面資產池；此時只列檔名，合成用到時才解碼。 */
export function loadCatSideAssetPoolFromDirectory(dir: string, options: CreateCatAssetPoolOptions = {}): CatSideAssetPool {
  return createCatSideAssetPool({
    names: readdirSync(dir)
      .filter((f) => extname(f).toLowerCase() === '.png')
      .map((f) => basename(f, extname(f))),
    load: (name) => decodePng(readFileSync(join(dir, `${name}.png`))),
    ...options,
  });
}
