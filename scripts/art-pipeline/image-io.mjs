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
 * @param {{ existsSync?: typeof existsSync, lstatSync?: typeof import('node:fs').lstatSync }} [io]
 * @returns {string | null}
 */
export function findRawFile(rawDir, rawId, io) {
  const exists = io?.existsSync ?? existsSync;
  const lstat = io?.lstatSync;
  for (const ext of RAW_EXTENSIONS) {
    const p = join(rawDir, rawId + ext);
    if (lstat) {
      try {
        lstat(p);
        return p;
      } catch {
        continue;
      }
    }
    if (exists(p)) return p;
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
 * 依 Magic Bytes 判定影像格式（不信任副檔名）：PNG `89 50 4E 47`、JPEG `FF D8 FF`。
 * @param {Uint8Array | Buffer} bytes
 * @returns {'png' | 'jpeg' | null}
 */
export function detectImageFormat(bytes) {
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  return null;
}

/**
 * 解碼 PNG／JPEG 為非預乘 RGBA；格式一律依 Magic Bytes 判定（JPEG 誤存為 `.png` 亦可正確解碼），
 * 無法辨識之檔頭明確拋錯。
 * @param {Uint8Array | Buffer} bytes
 * @returns {import('./algorithms.mjs').RgbaImage}
 */
export function decodeImage(bytes) {
  const buf = Buffer.from(bytes);
  const format = detectImageFormat(buf);
  if (format === 'png') {
    try {
      const png = PNG.sync.read(buf);
      return { width: png.width, height: png.height, data: new Uint8Array(png.data) };
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      throw new Error(`損壞或無效的 PNG 檔案（解碼失敗：${detail}）`);
    }
  }
  if (format === 'jpeg') {
    const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 1024 });
    return { width: img.width, height: img.height, data: new Uint8Array(img.data) };
  }
  const head = Array.from(buf.subarray(0, 4), (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
  throw new Error(`無法辨識之影像格式（Magic Bytes：${head || '空檔'}；僅支援 PNG 89 50 4E 47／JPEG FF D8 FF）`);
}

/**
 * @param {string} path
 * @param {{ readFileSync?: typeof readFileSync }} [io]
 * @returns {{ image: import('./algorithms.mjs').RgbaImage, sha256: string, format: 'png' | 'jpeg' }}
 */
export function readImageFile(path, io) {
  const read = io?.readFileSync ?? readFileSync;
  const bytes = read(path);
  const format = detectImageFormat(bytes);
  let image;
  try {
    image = decodeImage(bytes);
  } catch (e) {
    throw new Error(`${path}: ${/** @type {Error} */ (e).message}`);
  }
  return { image, sha256: sha256(bytes), format: /** @type {'png' | 'jpeg'} */ (format) };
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
