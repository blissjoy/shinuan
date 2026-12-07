import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { MAX_INFLATED_BYTES, MAX_PNG_INPUT_BYTES, parsePngInfo, validatePng } from '../src/index';
import { SIG, chunk, concat, expectRejected, idatFor, ihdr, ihdrRaw, tagChunk } from './helpers';

// 解壓炸彈（真實常數）測項：自 cat-rive-web.test.ts 原樣搬出，由根目錄 package.json 第二階段（單 worker、不做檔案併行）執行。
describe('PNG 語意驗證（B-01-R2，D9 ①～⑤）', () => {
  const iend = (): Uint8Array => chunk('IEND', new Uint8Array(0));

  it('D10 ② 解壓輸出超過預算 → 取消讀取、拒絕、不呼叫 decodeImage（真實常數）', async () => {
    // 宣告 2048×2048 RGBA16（expected 恰為 MAX_INFLATED_BYTES），實際解壓資料為其超過 MAX_INFLATED_BYTES 之多
    const bomb = chunk('IDAT', new Uint8Array(deflateSync(Buffer.alloc(MAX_INFLATED_BYTES + 4 * 1024 * 1024))));
    await expectRejected(concat(SIG, ihdrRaw(2048, 2048, 16, 6), tagChunk('bomb'), bomb, iend()), /超過解壓預算 33556480/);
  });

  // NB-1：輸入總位元組上限（36 MiB）。大型配置只放在此單 worker 階段執行。
  /** 組出總長恰為 total 位元組、結構合法的 PNG（以一個大型 ancillary chunk 補足長度）。 */
  function pngOfSize(total: number, tag: string): Uint8Array {
    const head = concat(SIG, ihdr(1, 1), tagChunk(tag));
    const tail = concat(idatFor(1, 1), iend());
    const fillLen = total - head.length - tail.length - 12;
    return concat(head, chunk('teXt', new Uint8Array(fillLen)), tail);
  }

  it('NB-1 輸入恰為 MAX_PNG_INPUT_BYTES 可通過（validatePng／parsePngInfo）', async () => {
    const bytes = pngOfSize(MAX_PNG_INPUT_BYTES, 'atmax');
    expect(bytes.length).toBe(MAX_PNG_INPUT_BYTES);
    expect(await validatePng(bytes)).toMatchObject({ ok: true, width: 1, height: 1, inflateChecked: true });
    expect(parsePngInfo(bytes)).toEqual({ width: 1, height: 1 });
  });

  it('NB-1 輸入超過 MAX_PNG_INPUT_BYTES 1 位元組 → 拒絕、不呼叫 decodeImage', async () => {
    const bytes = pngOfSize(MAX_PNG_INPUT_BYTES + 1, 'overmax');
    expect(bytes.length).toBe(MAX_PNG_INPUT_BYTES + 1);
    expect(parsePngInfo(bytes)).toBeNull();
    await expectRejected(bytes, /輸入大小 37748737 位元組超過上限 37748736/);
  });

  it('NB-1 位元組上限的檢查先於走訪 chunk 與 CRC：首個 chunk CRC 損毀，原因仍為大小超限', async () => {
    const bytes = pngOfSize(MAX_PNG_INPUT_BYTES + 1, 'overcrc').slice();
    bytes[8 + 8 + 13] = bytes[8 + 8 + 13]! ^ 0xff; // IHDR 的 CRC 第 1 位元組；若被走訪到會回報 CRC 不符
    const v = await validatePng(bytes);
    expect(v.ok).toBe(false);
    expect(v.reason).toMatch(/超過上限 37748736/);
    expect(v.reason).not.toMatch(/CRC/);
    expect(v.width).toBeNull();
  });
});
