/**
 * 瀏覽器 PNG 解碼／編碼（DOM：createImageBitmap、OffscreenCanvas）。
 * 解碼採非預乘 Alpha、不轉色彩空間，與 rive-web-spike 模式 B 相同設定。
 */
import type { RgbaImage } from '@shinuan/cat-compositor';

export async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}（${url}）`);
  return new Uint8Array(await res.arrayBuffer());
}

export async function decodePng(bytes: Uint8Array): Promise<RgbaImage> {
  const blob = new Blob([bytes as BlobPart], { type: 'image/png' });
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  try {
    const oc = new OffscreenCanvas(bmp.width, bmp.height);
    const ctx = oc.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('OffscreenCanvas 2d context 不可用');
    ctx.drawImage(bmp, 0, 0);
    const id = ctx.getImageData(0, 0, oc.width, oc.height);
    return { width: id.width, height: id.height, data: new Uint8Array(id.data.buffer, id.data.byteOffset, id.data.byteLength) };
  } finally {
    bmp.close();
  }
}

function toCanvas(img: RgbaImage): OffscreenCanvas {
  const oc = new OffscreenCanvas(img.width, img.height);
  const ctx = oc.getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2d context 不可用');
  const copy = new Uint8ClampedArray(img.data.length);
  copy.set(img.data);
  ctx.putImageData(new ImageData(copy, img.width, img.height), 0, 0);
  return oc;
}

export async function encodePng(img: RgbaImage): Promise<Uint8Array> {
  const blob = await toCanvas(img).convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

/** 卡片靜態圖 → Object URL（呼叫端負責 `URL.revokeObjectURL`）。 */
export async function rgbaToObjectUrl(img: RgbaImage): Promise<string> {
  const blob = await toCanvas(img).convertToBlob({ type: 'image/png' });
  return URL.createObjectURL(blob);
}
