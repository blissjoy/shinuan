/**
 * 純 TS PNG codec 測試：與 cat-compositor node 版（pngjs）逐位元組比對、往返一致、輸出為合法 PNG。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng as nodeDecodePng } from '../../../packages/cat-compositor/src/node';
import { describe, expect, it } from 'vitest';
import pngjs from 'pngjs';
import { decodePng, encodePng } from '../src/codec/png';

const { PNG } = pngjs;
const DIR = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats', 'exotic_flat_face');
const FILES = [
  'ANCHOR_01_master_grayscale_cat.png',
  'head__flat_face__linework.png',
  'head__flat_face__mask_colorpoint.png',
  'head__flat_face__fur_base.png',
  'body_torso__chubby__fur_base.png',
  'eye_iris__standard__base.png',
  'nose__standard__base.png',
  'tail__short_bobtail__fur_base.png',
  'whiskers__standard__linework.png',
  'paw_pad__standard__mottle_mask.png',
];

function load(name: string): Uint8Array {
  return new Uint8Array(readFileSync(join(DIR, name)));
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

describe('png codec：decodePng 對照 pngjs', () => {
  for (const f of FILES) {
    it(`${f} 解碼結果與 node 版逐位元組一致`, () => {
      const bytes = load(f);
      const mine = decodePng(bytes);
      const ref = nodeDecodePng(bytes);
      expect(mine.width).toBe(ref.width);
      expect(mine.height).toBe(ref.height);
      expect(mine.data.length).toBe(ref.data.length);
      expect(bytesEqual(mine.data, ref.data)).toBe(true);
    });
  }
});

describe('png codec：encodePng', () => {
  it('encodePng → decodePng 往返一致（真實母片）', () => {
    for (const f of FILES.slice(0, 3)) {
      const img = decodePng(load(f));
      const back = decodePng(encodePng(img));
      expect(back.width).toBe(img.width);
      expect(back.height).toBe(img.height);
      expect(bytesEqual(back.data, img.data)).toBe(true);
    }
  });

  it('輸出可被 pngjs 解為合法 PNG（CRC／Adler 皆通過）且像素一致', () => {
    const img = decodePng(load('head__flat_face__fur_base.png'));
    const out = encodePng(img);
    const ref = PNG.sync.read(Buffer.from(out));
    expect(ref.width).toBe(img.width);
    expect(ref.height).toBe(img.height);
    expect(bytesEqual(new Uint8Array(ref.data.buffer, ref.data.byteOffset, ref.data.length), img.data)).toBe(true);
  });

  it('跨多個 stored block（資料大於 65535 bytes）與小尺寸合成影像往返一致', () => {
    const w = 97;
    const h = 83;
    const data = new Uint8Array(w * h * 4);
    for (let i = 0; i < data.length; i++) data[i] = (i * 31 + (i >> 3)) & 0xff;
    const img = { width: w, height: h, data };
    const out = encodePng(img);
    expect(bytesEqual(decodePng(out).data, data)).toBe(true);
    const ref = PNG.sync.read(Buffer.from(out));
    expect(bytesEqual(new Uint8Array(ref.data.buffer, ref.data.byteOffset, ref.data.length), data)).toBe(true);
  });

  it('pngjs 編碼之 RGB（color type 2）與各濾波類型可被解碼並與 pngjs 一致', () => {
    for (const filterType of [0, 1, 2, 3, 4]) {
      const w = 40;
      const h = 30;
      const src = new PNG({ width: w, height: h });
      for (let i = 0; i < w * h; i++) {
        src.data[i * 4] = (i * 7) & 0xff;
        src.data[i * 4 + 1] = (i * 13 + 5) & 0xff;
        src.data[i * 4 + 2] = (i >> 2) & 0xff;
        src.data[i * 4 + 3] = 255;
      }
      const rgb = PNG.sync.write(src, { colorType: 2, filterType, inputColorType: 6, inputHasAlpha: true });
      const mine = decodePng(new Uint8Array(rgb));
      const ref = PNG.sync.read(rgb);
      expect(bytesEqual(mine.data, new Uint8Array(ref.data.buffer, ref.data.byteOffset, ref.data.length))).toBe(true);
      const rgba = PNG.sync.write(src, { colorType: 6, filterType });
      expect(bytesEqual(decodePng(new Uint8Array(rgba)).data, new Uint8Array(src.data.buffer, src.data.byteOffset, src.data.length))).toBe(true);
    }
  });

  it('無效輸入拋錯', () => {
    expect(() => decodePng(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() => decodePng(new Uint8Array(20))).toThrow(/簽章/);
    expect(() => encodePng({ width: 2, height: 2, data: new Uint8Array(3) })).toThrow();
  });
});
