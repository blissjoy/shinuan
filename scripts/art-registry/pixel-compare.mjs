// SHINUAN-ART-DEV3（#272）S3b｜全圖像素比對（設計 §6.4；PO 裁定 Q17 A：只用既有 devDependency jpeg-js／pngjs，差異不為 0 不算 pixel-identical）。
//
// 逐像素比較 RGB；JPEG 無 alpha；PNG 若有 alpha 必須全為 255，否則判不同（記為 alphaNot255）。

import { createRequire } from 'node:module';
import { decodeImage, detectImageFormat } from '../art-pipeline/image-io.mjs';
import { sha256Hex } from './fs-safe.mjs';

const require = createRequire(import.meta.url);

/** 解碼器名稱與版本（寫入報告與 note；只由已安裝套件的 package.json 決定）。 */
export function decoderLabel() {
  /** @param {string} name */
  const ver = (name) => {
    try {
      return String(require(`${name}/package.json`).version);
    } catch {
      return 'unknown';
    }
  };
  return `jpeg-js ${ver('jpeg-js')}／pngjs ${ver('pngjs')}`;
}

/**
 * @param {Buffer} a
 * @param {Buffer} b
 * @returns {{ result: 'byte-identical'|'pixel-identical'|'pixel-different'|'size-different'|'undecodable', shaA: string, shaB: string, sizeA: string, sizeB: string, diffPixels: number|null, maxChannelDiff: number|null, alphaNot255: number, formatA: string, formatB: string, decoder: string }}
 */
export function comparePixels(a, b) {
  const shaA = sha256Hex(a);
  const shaB = sha256Hex(b);
  const formatA = detectImageFormat(a) ?? 'unknown';
  const formatB = detectImageFormat(b) ?? 'unknown';
  const base = { shaA, shaB, formatA, formatB, decoder: decoderLabel() };
  if (shaA === shaB) return { ...base, result: 'byte-identical', sizeA: '', sizeB: '', diffPixels: 0, maxChannelDiff: 0, alphaNot255: 0 };
  let ia;
  let ib;
  try {
    ia = decodeImage(a);
    ib = decodeImage(b);
  } catch {
    return { ...base, result: 'undecodable', sizeA: '', sizeB: '', diffPixels: null, maxChannelDiff: null, alphaNot255: 0 };
  }
  const sizeA = `${ia.width}x${ia.height}`;
  const sizeB = `${ib.width}x${ib.height}`;
  if (sizeA !== sizeB) return { ...base, result: 'size-different', sizeA, sizeB, diffPixels: null, maxChannelDiff: null, alphaNot255: 0 };
  let diffPixels = 0;
  let maxChannelDiff = 0;
  let alphaNot255 = 0;
  const da = ia.data;
  const db = ib.data;
  for (let i = 0; i < da.length; i += 4) {
    let px = false;
    for (let c = 0; c < 3; c++) {
      const d = Math.abs(da[i + c] - db[i + c]);
      if (d > 0) px = true;
      if (d > maxChannelDiff) maxChannelDiff = d;
    }
    if (da[i + 3] !== 255 || db[i + 3] !== 255) {
      alphaNot255++;
      px = true;
    }
    if (px) diffPixels++;
  }
  return { ...base, result: diffPixels === 0 ? 'pixel-identical' : 'pixel-different', sizeA, sizeB, diffPixels, maxChannelDiff, alphaNot255 };
}
