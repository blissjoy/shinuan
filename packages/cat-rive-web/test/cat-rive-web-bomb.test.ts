import { deflateSync } from 'node:zlib';
import { describe, it } from 'vitest';
import { MAX_INFLATED_BYTES } from '../src/index';
import { SIG, chunk, concat, expectRejected, ihdrRaw, tagChunk } from './helpers';

// 解壓炸彈（真實常數）測項：自 cat-rive-web.test.ts 原樣搬出，由根目錄 package.json 第二階段（單 worker、不做檔案併行）執行。
describe('PNG 語意驗證（B-01-R2，D9 ①～⑤）', () => {
  const iend = (): Uint8Array => chunk('IEND', new Uint8Array(0));

  it('D10 ② 解壓輸出超過預算 → 取消讀取、拒絕、不呼叫 decodeImage（真實常數）', async () => {
    // 宣告 2048×2048 RGBA16（expected 恰為 MAX_INFLATED_BYTES），實際解壓資料為其超過 MAX_INFLATED_BYTES 之多
    const bomb = chunk('IDAT', new Uint8Array(deflateSync(Buffer.alloc(MAX_INFLATED_BYTES + 4 * 1024 * 1024))));
    await expectRejected(concat(SIG, ihdrRaw(2048, 2048, 16, 6), tagChunk('bomb'), bomb, iend()), /解壓資料超過/);
  });
});
