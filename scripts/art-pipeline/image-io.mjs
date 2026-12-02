// SHINUAN-B1-01｜影像讀寫（pngjs／jpeg-js，僅限根目錄 devDependencies）。

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import jpeg from 'jpeg-js';
import pngjs from 'pngjs';

const { PNG } = pngjs;

/** 原圖副檔名優先順序：同名優先 `.png`，其次 `.jpg`／`.jpeg`。 */
export const RAW_EXTENSIONS = Object.freeze(['.png', '.jpg', '.jpeg']);

/**
 * @param {string} rawDir
 * @param {string} rawId
 * @returns {string | null}
 */
export function findRawFile(rawDir, rawId) {
  for (const ext of RAW_EXTENSIONS) {
    const p = join(rawDir, rawId + ext);
    if (existsSync(p)) return p;
  }
  return null;
}

/**
 * @param {Uint8Array | Buffer} bytes
 * @returns {string}
 */
export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * 解碼 PNG／JPEG 為非預乘 RGBA（PNG 依檔頭簽章判定，否則視為 JPEG）。
 * @param {Uint8Array | Buffer} bytes
 * @returns {import('./algorithms.mjs').RgbaImage}
 */
export function decodeImage(bytes) {
  const buf = Buffer.from(bytes);
  const isPng = buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47 && buf.readUInt32BE(4) === 0x0d0a1a0a;
  if (isPng) {
    const png = PNG.sync.read(buf);
    return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
  }
  const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 512 });
  return { width: img.width, height: img.height, data: new Uint8Array(img.data) };
}

/**
 * @param {string} path
 * @returns {{ image: import('./algorithms.mjs').RgbaImage, sha256: string }}
 */
export function readImageFile(path) {
  const bytes = readFileSync(path);
  return { image: decodeImage(bytes), sha256: sha256(bytes) };
}

/**
 * 編碼為 32-bit RGBA PNG（colorType 6、bitDepth 8，固定壓縮參數確保位元組確定性）。
 * @param {import('./algorithms.mjs').RgbaImage} img
 * @returns {Buffer}
 */
export function encodePng(img) {
  const png = new PNG({ width: img.width, height: img.height, colorType: 6, inputColorType: 6, bitDepth: 8 });
  png.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
  return PNG.sync.write(png, { colorType: 6, inputColorType: 6, bitDepth: 8, deflateLevel: 9, deflateStrategy: 3, filterType: -1 });
}

/**
 * 讀取 PNG 檔頭（IHDR）資訊，用於驗證 32-bit RGBA。
 * @param {Uint8Array | Buffer} bytes
 * @returns {{ width: number, height: number, bitDepth: number, colorType: number } | null}
 */
export function readPngHeader(bytes) {
  const buf = Buffer.from(bytes);
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47 || buf.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bitDepth: buf[24], colorType: buf[25] };
}

/**
 * @param {string} path
 * @param {import('./algorithms.mjs').RgbaImage} img
 * @returns {Buffer} 寫入之位元組
 */
export function writePngFile(path, img) {
  const bytes = encodePng(img);
  writeFileSync(path, bytes);
  return bytes;
}
